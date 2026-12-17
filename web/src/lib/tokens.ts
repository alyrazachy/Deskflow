import { ACCESS_COOKIE, REFRESH_COOKIE } from './constants';
import { API_URL } from './config';

/**
 * Token storage: BOTH tokens live in httpOnly cookies set by our own Next.js server.
 *  - httpOnly  -> not readable by JavaScript (an XSS cannot steal them), never in localStorage
 *  - secure    -> HTTPS only in production
 *  - sameSite=lax -> not sent on cross-site POSTs (CSRF protection)
 * The browser never talks to the API with these tokens directly; it calls our route
 * handlers / server actions, which attach `Authorization: Bearer` server-side (BFF pattern).
 */
export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  refreshTokenExpiresInDays?: number;
}

const secure = process.env.NODE_ENV === 'production';

export function accessCookie(value: string) {
  return { name: ACCESS_COOKIE, value, httpOnly: true, secure, sameSite: 'lax' as const, path: '/', maxAge: 15 * 60 };
}

export function refreshCookie(value: string, days = 7) {
  return { name: REFRESH_COOKIE, value, httpOnly: true, secure, sameSite: 'lax' as const, path: '/', maxAge: days * 24 * 60 * 60 };
}

export const clearedCookies = [
  { name: ACCESS_COOKIE, value: '', path: '/', maxAge: 0 },
  { name: REFRESH_COOKIE, value: '', path: '/', maxAge: 0 },
];

/** Calls POST /auth/refresh (rotating refresh token). Returns null when the session is over. */
export async function refreshTokens(refreshToken: string): Promise<TokenPair | null> {
  try {
    const res = await fetch(`${API_URL}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as TokenPair;
  } catch {
    return null;
  }
}
