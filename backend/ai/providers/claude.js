import Anthropic from '@anthropic-ai/sdk';
import { aiErrors } from '../errors.js';

const label = 'Claude';
const MAX_TOKENS = 16000;

const createClient = (apiKey) => new Anthropic({ apiKey, timeout: 180_000 });

function toAiError(error, model) {
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) return aiErrors.auth(label);
  if (error instanceof Anthropic.RateLimitError) return aiErrors.busy();
  if (error instanceof Anthropic.NotFoundError) return aiErrors.model(label, model);
  if (error instanceof Anthropic.BadRequestError) return /credit balance/i.test(error.message) ? aiErrors.credit(label) : aiErrors.rejected(label);
  return aiErrors.unavailable();
}

async function send(client, params, options) {
  let message;
  try {
    message = await client.messages.create(params, options);
  } catch (error) { throw toAiError(error, params.model); }
  // Checked before any tool call is used: both can cut a tool input short.
  if (message.stop_reason === 'refusal') throw aiErrors.refused();
  if (message.stop_reason === 'max_tokens') throw aiErrors.truncated();
  return message;
}

const textOf = (message) => message.content.filter((block) => block.type === 'text').map((block) => block.text).join('').trim();

export const claude = {
  label,
  modelSetting: 'aiModel',

  async testConnection({ apiKey, model }) {
    try {
      await createClient(apiKey).messages.create(
        { model, max_tokens: 64, messages: [{ role: 'user', content: 'Reply with OK.' }] },
        { timeout: 30_000, maxRetries: 1 },
      );
    } catch (error) { throw toAiError(error, model); }
  },

  /** One-shot text, or JSON matching `schema`. */
  async generate({ apiKey, model, system, prompt, schema }) {
    return textOf(await send(createClient(apiKey), {
      model,
      max_tokens: MAX_TOKENS,
      output_config: { effort: 'low', ...(schema ? { format: { type: 'json_schema', schema } } : {}) },
      system,
      messages: [{ role: 'user', content: prompt }],
    }));
  },

  /** A tool-calling conversation. `next(input)` takes user text or tool results and returns `{ text, toolCalls }`. */
  startConversation({ apiKey, model, system, tools, history = [], signal }) {
    const client = createClient(apiKey);
    const messages = history.map((turn) => ({ role: turn.role, content: turn.text }));
    return {
      async next(input) {
        messages.push({
          role: 'user',
          content: typeof input === 'string' ? input : input.map((result) => ({
            type: 'tool_result',
            tool_use_id: result.id,
            content: JSON.stringify(result.output),
            ...(result.isError ? { is_error: true } : {}),
          })),
        });
        const message = await send(client, {
          model,
          max_tokens: MAX_TOKENS,
          output_config: { effort: 'medium' },
          system,
          tools: tools.map((tool) => ({ name: tool.name, description: tool.description, input_schema: tool.parameters, strict: true })),
          messages,
        }, { signal });
        // The whole turn goes back unchanged, thinking blocks included.
        messages.push({ role: 'assistant', content: message.content });
        return {
          text: textOf(message),
          toolCalls: message.content.filter((block) => block.type === 'tool_use').map(({ id, name, input: args }) => ({ id, name, args })),
        };
      },
    };
  },
};
