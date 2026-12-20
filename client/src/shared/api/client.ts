export interface ApiErrorPayload {
  readonly code: string;
  readonly message: string;
  readonly fields?: Record<string, string>;
  readonly meta?: Record<string, unknown>;
  readonly requestId: string;
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields?: Record<string, string>;
  readonly meta?: Record<string, unknown>;
  readonly requestId: string;

  constructor(status: number, payload: ApiErrorPayload) {
    super(payload.message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = payload.code;
    this.fields = payload.fields;
    this.meta = payload.meta;
    this.requestId = payload.requestId;
  }
}

const API_BASE = (import.meta.env['VITE_API_BASE_URL'] as string | undefined) ?? '/api/v1';

function readCookie(name: string): string | undefined {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`).exec(document.cookie);
  return match?.[1] ? decodeURIComponent(match[1]) : undefined;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    isFormData?: boolean;
  } = {},
): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {};

  if (!options.isFormData && options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (method !== 'GET') {
    const csrfToken = readCookie('sehatlink_csrf');
    if (csrfToken) {
      headers['X-CSRF-Token'] = csrfToken;
    }
  }

  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    credentials: 'include',
    body: options.isFormData
      ? (options.body as FormData)
      : options.body !== undefined
        ? JSON.stringify(options.body)
        : undefined,
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const data = (await response.json()) as { error?: ApiErrorPayload } & T;

  if (!response.ok) {
    const errorPayload: ApiErrorPayload = data.error ?? {
      code: 'REQUEST_FAILED',
      message: 'Something went wrong. Please try again',
      requestId: 'unknown',
    };
    throw new ApiClientError(response.status, errorPayload);
  }

  return data;
}
