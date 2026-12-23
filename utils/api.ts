import { getBackendUrl } from './backend';

/**
 * Build full API URL for browser/server fetch.
 * In production on carsure.dz, getBackendUrl() resolves to https://api.carsure.dz at runtime.
 */
export function getApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${getBackendUrl()}${normalized}`;
}

/** Loose JSON object returned by the API (use generic T for typed responses). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ApiJson = Record<string, any>;

/**
 * Parse JSON safely — empty or invalid bodies return null instead of throwing.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function safeJsonResponse<T = any>(res: Response): Promise<T | null> {
  try {
    const text = await res.text();
    if (!text.trim()) return null;
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}
