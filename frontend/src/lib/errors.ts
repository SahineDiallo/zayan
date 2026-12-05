import { ApiError } from '@/src/lib/apiClient';

export function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.body && typeof err.body === 'object') {
    const body = err.body as Record<string, string[] | string>;
    // Erreurs à code (plan_limit, staff_suspended) : seule la phrase compte.
    if (typeof body.code === 'string' && typeof body.detail === 'string') return body.detail;
    const messages = Object.values(body).flatMap((v) => (Array.isArray(v) ? v : [v]));
    if (messages.length > 0) return messages.join(' ');
  }
  return fallback;
}
