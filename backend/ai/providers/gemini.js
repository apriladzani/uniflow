import { ApiError, GoogleGenAI } from '@google/genai';
import { AiError, aiErrors } from '../errors.js';

const label = 'Google Gemini';
const MAX_TOKENS = 16000;
const blockedReasons = new Set(['SAFETY', 'RECITATION', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII']);

// `vertexai: false` keeps the client on the Gemini Developer API that Google AI Studio keys belong to,
// whatever GOOGLE_* variables the host happens to define.
const createClient = (apiKey, timeout = 180_000) => new GoogleGenAI({ apiKey, vertexai: false, httpOptions: { timeout } });

function toAiError(error, model) {
  if (error instanceof AiError) return error;
  if (!(error instanceof ApiError)) return aiErrors.unavailable();
  if (error.status === 401 || error.status === 403 || (error.status === 400 && /API_KEY|API key/i.test(error.message))) return aiErrors.auth(label);
  if (error.status === 402) return aiErrors.credit(label);
  if (error.status === 404) return aiErrors.model(label, model);
  if (error.status === 429) return aiErrors.quota(label);
  if (error.status === 400) return aiErrors.rejected(label);
  return aiErrors.unavailable();
}

async function send(client, params) {
  let result;
  try {
    result = await client.models.generateContent(params);
  } catch (error) { throw toAiError(error, params.model); }
  const candidate = result.candidates?.[0];
  if (result.promptFeedback?.blockReason || blockedReasons.has(candidate?.finishReason)) throw aiErrors.refused();
  if (candidate?.finishReason === 'MAX_TOKENS') throw aiErrors.truncated();
  if (!candidate?.content?.parts?.length || (candidate.finishReason && candidate.finishReason !== 'STOP')) throw aiErrors.badOutput();
  return candidate.content;
}

const textOf = (content) => content.parts.filter((part) => part.text && !part.thought).map((part) => part.text).join('').trim();

export const gemini = {
  label,
  modelSetting: 'geminiModel',

  async testConnection({ apiKey, model }) {
    try {
      await createClient(apiKey, 30_000).models.generateContent({ model, contents: 'Reply with OK.', config: { maxOutputTokens: 64 } });
    } catch (error) { throw toAiError(error, model); }
  },

  async generate({ apiKey, model, system, prompt, schema }) {
    return textOf(await send(createClient(apiKey), {
      model,
      contents: prompt,
      config: {
        systemInstruction: system,
        maxOutputTokens: MAX_TOKENS,
        thinkingConfig: { thinkingLevel: 'LOW' },
        ...(schema ? { responseMimeType: 'application/json', responseJsonSchema: schema } : {}),
      },
    }));
  },

  startConversation({ apiKey, model, system, tools, history = [], signal }) {
    const client = createClient(apiKey);
    const contents = history.map((turn) => ({ role: turn.role === 'assistant' ? 'model' : 'user', parts: [{ text: turn.text }] }));
    return {
      async next(input) {
        contents.push({
          role: 'user',
          parts: typeof input === 'string' ? [{ text: input }] : input.map((result) => ({
            functionResponse: {
              ...(result.id ? { id: result.id } : {}),
              name: result.name,
              response: result.isError ? { error: result.output } : { output: result.output },
            },
          })),
        });
        const content = await send(client, {
          model,
          contents,
          config: {
            systemInstruction: system,
            maxOutputTokens: MAX_TOKENS,
            thinkingConfig: { thinkingLevel: 'MEDIUM' },
            tools: [{ functionDeclarations: tools.map((tool) => ({ name: tool.name, description: tool.description, parametersJsonSchema: tool.parameters })) }],
            abortSignal: signal,
          },
        });
        // Pushed as received: the parts carry the thought signatures Gemini needs back.
        contents.push(content);
        return {
          text: textOf(content),
          toolCalls: content.parts.filter((part) => part.functionCall).map(({ functionCall }) => ({ id: functionCall.id, name: functionCall.name, args: functionCall.args || {} })),
        };
      },
    };
  },
};
