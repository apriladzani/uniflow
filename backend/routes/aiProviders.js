import { Router } from 'express';
import { authenticateSession, requireWorkspacePermission } from '../middleware/workspaceAccess.js';
import { AiError } from '../ai/errors.js';
import { aiProviders, deleteCredential, describeProviders, saveCredential, testProvider } from '../ai/index.js';
import { hasPermission } from './settings.js';

export const aiProvidersRouter = Router();
aiProvidersRouter.use(authenticateSession);

export function sendAiError(error, response, next) {
  if (error instanceof AiError) return response.status(error.status).json({ error: error.code, message: error.message });
  next(error);
}

aiProvidersRouter.param('provider', (request, response, next, provider) => {
  if (!Object.hasOwn(aiProviders, provider)) return response.status(404).json({ error: 'UNKNOWN_AI_PROVIDER', message: 'Unknown AI provider.' });
  next();
});

function readKey(value, provider) {
  const { label } = aiProviders[provider];
  const key = typeof value === 'string' ? value.trim() : '';
  if (!/^[\x21-\x7e]{20,500}$/.test(key)) throw new AiError(400, 'INVALID_API_KEY', `That does not look like a ${label} API key. Paste the whole key, without spaces.`);
  const isClaudeKey = key.startsWith('sk-ant-');
  const isGoogleKey = /^(AIza|AQ\.)/.test(key);
  if (provider === 'gemini' ? isClaudeKey : isGoogleKey) {
    throw new AiError(400, 'INVALID_API_KEY', `This key belongs to ${provider === 'gemini' ? 'Claude' : 'Google Gemini'}. Paste it in that provider's field.`);
  }
  return key;
}

aiProvidersRouter.get('/:workspaceId/ai-providers', requireWorkspacePermission('content.read'), async (request, response, next) => {
  const { workspaceId } = request.params;
  try {
    const canManage = await hasPermission(workspaceId, request.workspaceMembership.role_id, 'settings.manage');
    response.json(await describeProviders(workspaceId, { canManage }));
  } catch (error) { next(error); }
});

aiProvidersRouter.put('/:workspaceId/ai-providers/:provider/key', requireWorkspacePermission('settings.manage'), async (request, response, next) => {
  const { workspaceId, provider } = request.params;
  try {
    await saveCredential(workspaceId, provider, readKey(request.body?.apiKey, provider), request.user.id);
    response.json(await describeProviders(workspaceId, { canManage: true }));
  } catch (error) { sendAiError(error, response, next); }
});

aiProvidersRouter.delete('/:workspaceId/ai-providers/:provider/key', requireWorkspacePermission('settings.manage'), async (request, response, next) => {
  const { workspaceId, provider } = request.params;
  try {
    await deleteCredential(workspaceId, provider);
    response.json(await describeProviders(workspaceId, { canManage: true }));
  } catch (error) { next(error); }
});

// A failed test is a normal answer (200 with ok: false), so the page can show the reason.
aiProvidersRouter.post('/:workspaceId/ai-providers/:provider/test', requireWorkspacePermission('settings.manage'), async (request, response, next) => {
  const { workspaceId, provider } = request.params;
  try {
    const typedKey = request.body?.apiKey ? readKey(request.body.apiKey, provider) : '';
    const result = await testProvider(workspaceId, provider, typedKey);
    response.json({ ...result, ...await describeProviders(workspaceId, { canManage: true }) });
  } catch (error) { sendAiError(error, response, next); }
});
