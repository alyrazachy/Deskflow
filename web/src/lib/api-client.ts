import { ApiError } from './errors';

/**
 * Browser-side API client. It only talks to OUR Next.js server (/api/bff/*), which adds the
 * token from the httpOnly cookie and forwards the call to the DeskFlow API.
 */
export interface ClientResponse<T> {
  data: T;
  cache: string | null;
}

export async function bff<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<ClientResponse<T>> {
  const res = await fetch(`/api/bff${path}`, {
    method: init.method ?? 'GET',
    headers: init.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const json = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && typeof window !== 'undefined') {
      window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
    }
    throw new ApiError(res.status, json);
  }
  return { data: json as T, cache: res.headers.get('x-cache') };
}

export function toQueryString(params: Record<string, string | number | undefined | null>) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  }
  const s = qs.toString();
  return s ? `?${s}` : '';
}
