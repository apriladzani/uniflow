export class ApiError extends Error {
  status: number;
  code: string;
  /** Form field the server rejected, when it reports one. */
  field?: string;
  /** The full error body, for errors that carry extra details. */
  data: Record<string, unknown>;
  constructor(status: number, code: string, message: string, field?: string, data: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.field = field;
    this.data = data;
  }
}

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');

export function apiUrl(path: string): string {
  return `${apiBaseUrl}${path}`;
}

/** Uploaded photos are stored as "/api/…"; point them at the configured API server. */
export const avatarSrc = (url: string): string => (url.startsWith('/api/') ? apiUrl(url.slice(4)) : url);

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (path.startsWith('/workspaces//')) {
    throw new ApiError(400, 'WORKSPACE_REQUIRED', 'Select a workspace before using this feature.');
  }
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const response = await fetch(apiUrl(path), {
    ...options,
    credentials: 'include',
    headers,
  });
  if (response.status === 204) return undefined as T;
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, payload.error || 'REQUEST_FAILED', payload.message || `Request failed (HTTP ${response.status}).`, payload.field, payload);
  return payload as T;
}

/** Reads a response that sends one JSON object per line, calling `onEvent` as each one arrives. */
export async function streamApi<T>(path: string, body: unknown, options: { headers?: HeadersInit; signal?: AbortSignal; onEvent: (event: T) => void }): Promise<void> {
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');
  const response = await fetch(apiUrl(path), { method: 'POST', credentials: 'include', headers, signal: options.signal, body: JSON.stringify(body) });
  if (!response.ok || !response.body) {
    const payload = await response.json().catch(() => ({}));
    throw new ApiError(response.status, payload.error || 'REQUEST_FAILED', payload.message || `Request failed (HTTP ${response.status}).`);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const lines = buffer.split('\n');
    buffer = done ? '' : lines.pop() || '';
    for (const line of lines) if (line.trim()) options.onEvent(JSON.parse(line) as T);
    if (done) return;
  }
}
