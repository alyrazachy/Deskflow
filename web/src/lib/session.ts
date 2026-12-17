import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { ACCESS_COOKIE } from './constants';
import { apiFetch } from './api-server';
import { ApiError } from './errors';
import type { Session } from './types';

/**
 * Server-side session check (runs in addition to middleware - never trust the UI alone).
 * Asks the API who the token belongs to, so a forged/expired cookie gives no session.
 * Wrapped in React cache(): called by the layout and the page, executed once per request.
 */
export const getSession = cache(async (): Promise<Session | null> => {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!token) return null;
  try {
    return await apiFetch<Session>('/auth/me', { token });
  } catch (err) {
    if (err instanceof ApiError && (err.status === 401 || err.status === 403)) return null;
    throw err;
  }
});
