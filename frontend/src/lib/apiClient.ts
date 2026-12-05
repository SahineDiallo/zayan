// frontend/src/lib/apiClient.ts
//
// Centralized fetch client for authenticated (session + CSRF) requests to the
// Django backend. Anonymous/public reads can keep using the plain fetch()
// calls in lib/api.ts — this exists specifically for POST/PUT/PATCH/DELETE
// requests that need the CSRF cookie primed and forwarded.

import { isPlanLimitBody, openPlanPrompt } from '@/src/lib/planLimits';

// Must match the hostname the app itself is served from (localhost), not 127.0.0.1 -
// the browser treats them as different sites, which silently breaks session cookies
// (SameSite=Lax cookies set by a cross-site fetch response never get stored).
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';

function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

async function ensureCsrfCookie(): Promise<string> {
  const existing = getCookie('csrftoken');
  if (existing) return existing;

  const res = await fetch(`${API_URL}/accounts/csrf/`, { credentials: 'include' });
  const data = await res.json();
  return getCookie('csrftoken') || data.csrfToken;
}

export class ApiError extends Error {
  status: number;
  body: unknown;

  constructor(status: number, body: unknown, message?: string) {
    super(message || `API request failed with status ${status}`);
    this.status = status;
    this.body = body;
  }
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/json');

  let body: BodyInit | undefined;
  if (options.body instanceof FormData) {
    // Let the browser set Content-Type itself (multipart boundary) — needed for file uploads.
    body = options.body;
  } else if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(options.body);
  }

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrfToken = await ensureCsrfCookie();
    headers.set('X-CSRFToken', csrfToken);
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    method,
    headers,
    body,
    credentials: 'include',
  });

  if (res.status === 204) return undefined as T;

  const contentType = res.headers.get('content-type') || '';
  const payload = contentType.includes('application/json') ? await res.json() : await res.text();

  if (!res.ok) {
    // Refus de l'offre : le message de montée de l'espace s'ouvre, puis
    // l'appelant reçoit l'erreur comme avant.
    if (res.status === 403 && isPlanLimitBody(payload)) openPlanPrompt(payload);
    throw new ApiError(res.status, payload);
  }

  return payload as T;
}

export const apiClient = {
  get: <T>(path: string, options?: RequestOptions) => request<T>(path, { ...options, method: 'GET' }),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, method: 'POST', body }),
  put: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, method: 'PATCH', body }),
  delete: <T>(path: string, options?: RequestOptions) => request<T>(path, { ...options, method: 'DELETE' }),
};
