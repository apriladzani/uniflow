// Every provider failure is mapped to one of these, so routes never see (or leak) a raw provider response.
export class AiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'AiError';
    this.status = status;
    this.code = code;
  }
}

export const aiErrors = {
  auth: (label) => new AiError(401, 'AI_AUTH_FAILED', `The ${label} API key was rejected. Check the key and try again.`),
  busy: () => new AiError(429, 'AI_RATE_LIMITED', 'The AI is busy. Try again in a moment.'),
  quota: (label) => new AiError(429, 'AI_RATE_LIMITED', `The ${label} API key hit its rate limit or quota. Wait a moment, or check the plan for this key.`),
  credit: (label) => new AiError(402, 'AI_NO_CREDIT', `This ${label} API account has no credit left. Top up in its billing page.`),
  model: (label, model) => new AiError(502, 'AI_MODEL_UNAVAILABLE', `${label} model "${model}" is not available for this API key. Choose another model in Settings.`),
  rejected: (label) => new AiError(502, 'AI_BAD_REQUEST', `${label} rejected the request. Try another model or a shorter brief.`),
  unavailable: () => new AiError(502, 'AI_UNAVAILABLE', 'The AI service is unavailable right now. Try again shortly.'),
  refused: () => new AiError(422, 'AI_REFUSED', 'The AI declined this request. Try rephrasing the topic.'),
  truncated: () => new AiError(502, 'AI_TRUNCATED', 'The AI output was too long. Try a shorter target duration.'),
  badOutput: () => new AiError(502, 'AI_BAD_OUTPUT', 'The AI returned an incomplete answer. Try again.'),
};
