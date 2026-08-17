import { ApiError } from '@/src/lib/apiClient';

export function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.body && typeof err.body === 'object') {
    const body = err.body as Record<string, string[] | string>;
    const messages = Object.values(body).flatMap((v) => (Array.isArray(v) ? v : [v]));
    if (messages.length > 0) return messages.join(' ');
  }
  return fallback;
}
