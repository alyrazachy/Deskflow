import { NextResponse } from 'next/server';
import { API_URL } from '@/lib/config';
import { accessCookie, refreshCookie } from '@/lib/tokens';
import { checkSameOrigin, jsonError, parseJsonBody } from '@/lib/http';
import { clientIp, rateLimit, rateLimitHeaders } from '@/lib/rate-limit';
import { registerBody } from '@/lib/server-schemas';

/**
 * POST /api/auth/register - creates the company (tenant) and its admin, then signs in.
 * A4 hardening: Origin check, 5 sign-ups per IP per 10 minutes, strict zod validation.
 */
export async function POST(req: Request) {
  const crossSite = checkSameOrigin(req);
  if (crossSite) return crossSite;

  const rl = rateLimit(`register:${clientIp(req)}`, 5, 10 * 60_000);
  if (!rl.ok) {
    return jsonError(429, 'TOO_MANY_REQUESTS', `Too many sign-ups. Try again in ${rl.retryAfterSeconds} seconds.`, undefined, rateLimitHeaders(rl));
  }

  const { data, response } = await parseJsonBody(req, registerBody);
  if (response) return response;

  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      cache: 'no-store',
    });
  } catch {
    return jsonError(503, 'API_UNREACHABLE', 'The DeskFlow API is not reachable');
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) return NextResponse.json(json, { status: res.status });

  const out = NextResponse.json({ user: json.user, tenant: json.tenant }, { status: 201 });
  out.cookies.set(accessCookie(json.accessToken));
  out.cookies.set(refreshCookie(json.refreshToken, json.refreshTokenExpiresInDays));
  return out;
}
