import { NextResponse } from 'next/server';
import { API_URL } from '@/lib/config';
import { accessCookie, refreshCookie } from '@/lib/tokens';
import { checkSameOrigin, jsonError, parseJsonBody } from '@/lib/http';
import { clientIp, rateLimit, rateLimitHeaders } from '@/lib/rate-limit';
import { loginBody } from '@/lib/server-schemas';

/**
 * POST /api/auth/login - forwards the credentials to the API and stores the returned
 * tokens in httpOnly cookies. The tokens are NOT returned to the browser.
 *
 * A4 hardening, in order:
 *  1. Origin check (login CSRF)
 *  2. rate limit per client IP: 10 attempts / minute across all emails -> 429
 *  3. strict zod validation -> 400; only the parsed object is forwarded
 */
const LOGIN_LIMIT = 10;
const LOGIN_WINDOW_MS = 60_000;

export async function POST(req: Request) {
  const crossSite = checkSameOrigin(req);
  if (crossSite) return crossSite;

  const rl = rateLimit(`login:${clientIp(req)}`, LOGIN_LIMIT, LOGIN_WINDOW_MS);
  if (!rl.ok) {
    return jsonError(
      429,
      'TOO_MANY_LOGIN_ATTEMPTS',
      `Too many login attempts. Try again in ${rl.retryAfterSeconds} seconds.`,
      { retryAfterSeconds: rl.retryAfterSeconds },
      rateLimitHeaders(rl)
    );
  }

  const { data, response } = await parseJsonBody(req, loginBody);
  if (response) return response;

  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      cache: 'no-store',
    });
  } catch {
    return jsonError(503, 'API_UNREACHABLE', 'The DeskFlow API is not reachable');
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const out = NextResponse.json(json, { status: res.status, headers: rateLimitHeaders(rl) });
    const retry = res.headers.get('retry-after');
    if (retry) out.headers.set('Retry-After', retry);
    return out;
  }
  const out = NextResponse.json({ user: json.user, tenant: json.tenant }, { headers: rateLimitHeaders(rl) });
  out.cookies.set(accessCookie(json.accessToken));
  out.cookies.set(refreshCookie(json.refreshToken, json.refreshTokenExpiresInDays));
  return out;
}
