import 'server-only';
import { cookies } from 'next/headers';
import { API_URL } from './config';
import { ACCESS_COOKIE } from './constants';
import { ApiError } from './errors';

/**
 * Server-side API client (Server Components, Server Actions, Route Handlers).
 * Reads the access token from the httpOnly cookie and sends it as a Bearer token.
 * The tenant is NOT sent: the API takes it from the verified token.
 */
export async function apiFetch<T>(path: string, init: { method?: string; body?: unknown; token?: string } = {}): Promise<T> {
  const token = init.token ?? (await cookies()).get(ACCESS_COOKIE)?.value;
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/v1${path}`, {
      method: init.method ?? 'GET',
      headers: {
        ...(init.body !== undefined && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(503, { error: { status: 503, code: 'API_UNREACHABLE', message: 'The DeskFlow API is not reachable' } });
  }
  if (res.status === 204) return undefined as T;
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, json);
  return json as T;
}
