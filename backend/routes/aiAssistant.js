import { Router } from 'express';
import { authenticateSession, requireWorkspacePermission } from '../middleware/workspaceAccess.js';
import { runAgent } from '../ai/agent.js';
import { generators, systemPrompt } from '../ai/content.js';
import { AiError, aiErrors } from '../ai/errors.js';
import { resolveProvider } from '../ai/index.js';
import { sendAiError } from './aiProviders.js';
import { hasPermission } from './settings.js';

export const aiAssistantRouter = Router();
aiAssistantRouter.use(authenticateSession);

const clip = (value, max) => String(value ?? '').trim().slice(0, max);

// People who entered a Claude key in their own browser keep using it until the workspace saves one.
// It arrives per request and is never stored.
const providerFor = (request) => resolveProvider(request.params.workspaceId, {
  requested: request.body?.provider,
  browserClaudeKey: clip(request.get('x-anthropic-api-key'), 500),
});

aiAssistantRouter.post('/:workspaceId/ai-assistant/generate', requireWorkspacePermission('content.read'), async (request, response, next) => {
  const body = request.body || {};
  const generator = Object.hasOwn(generators, body.tool || '') ? generators[body.tool] : null;
  if (!generator) return response.status(400).json({ error: 'INVALID_TOOL', message: 'Unknown AI Assistant tool.' });
  const topic = clip(body.topic, 2000);
  if (!topic) return response.status(400).json({ error: 'TOPIC_REQUIRED', message: 'Enter a topic first.' });

  const details = {
    Platform: clip(body.platform, 60),
    'Content pillar': clip(body.pillar, 120),
    Tone: clip(body.tone, 60),
    'Target duration': generator.usesDuration ? clip(body.duration, 60) : '',
  };
  const prompt = [
    `Task: ${generator.instruction}`,
    `Topic: ${topic}`,
    ...Object.entries(details).filter(([, value]) => value).map(([name, value]) => `${name}: ${value}`),
  ].join('\n');

  try {
    const { id, provider, connection } = await providerFor(request);
    const text = await provider.generate({ ...connection, system: systemPrompt, prompt, schema: generator.schema });
    if (!generator.schema) return response.json({ text, provider: id });
    let items;
    try { items = JSON.parse(text)[generator.key]; } catch { /* handled below */ }
    if (!Array.isArray(items)) throw aiErrors.badOutput();
    response.json({ [generator.key]: items, provider: id });
  } catch (error) { sendAiError(error, response, next); }
});

// Streams one JSON object per line, because a run takes minutes: tool steps, then `done` or `error`.
aiAssistantRouter.post('/:workspaceId/ai-assistant/agent', requireWorkspacePermission('content.read'), async (request, response, next) => {
  const { workspaceId } = request.params;
  const body = request.body || {};
  const goal = clip(body.goal, 4000);
  if (!goal) return response.status(400).json({ error: 'GOAL_REQUIRED', message: 'Describe what the agent should do first.' });
  // Earlier turns of the same conversation, oldest first; providers need them to start with the user.
  const history = (Array.isArray(body.history) ? body.history : []).slice(-10)
    .map((turn) => ({ role: turn?.role === 'assistant' ? 'assistant' : 'user', text: clip(turn?.text, 8000) }))
    .filter((turn) => turn.text);
  while (history[0]?.role === 'assistant') history.shift();

  let resolved;
  const permissions = ['content.read'];
  try {
    resolved = await providerFor(request);
    if (await hasPermission(workspaceId, request.workspaceMembership.role_id, 'content.write')) permissions.push('content.write');
  } catch (error) { return sendAiError(error, response, next); }

  const aborter = new AbortController();
  response.on('close', () => aborter.abort());
  response.set({ 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
  const send = (event) => { if (!response.writableEnded && !response.destroyed) response.write(`${JSON.stringify(event)}\n`); };
  send({ type: 'start', provider: resolved.id, label: resolved.provider.label, model: resolved.connection.model });
  // Keeps proxies from closing the connection while the model is thinking.
  const heartbeat = setInterval(() => send({ type: 'ping' }), 15_000);
  try {
    const result = await runAgent({
      resolved, permissions, workspaceId, userId: request.user.id, goal, history,
      allowOverwrite: body.allowOverwrite === true, signal: aborter.signal, onEvent: send,
    });
    send({ type: 'done', ...result });
  } catch (error) {
    if (!(error instanceof AiError) && !aborter.signal.aborted) console.error('AI agent failed:', error.code || error.name);
    send({ type: 'error', message: error instanceof AiError ? error.message : 'The agent stopped unexpectedly. Try again.' });
  } finally {
    clearInterval(heartbeat);
    response.end();
  }
});
