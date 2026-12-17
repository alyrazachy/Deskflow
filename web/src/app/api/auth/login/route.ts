import { NextResponse } from 'next/server';
import { API_URL } from '@/lib/config';
import { accessCookie, refreshCookie } from '@/lib/tokens';

/**
 * POST /api/auth/login - forwards the credentials to the API and stores the returned
 * tokens in httpOnly cookies. The tokens are NOT returned to the browser.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    });
  } catch {
    return NextResponse.json({ error: { status: 503, code: 'API_UNREACHABLE', message: 'The DeskFlow API is not reachable' } }, { status: 503 });
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const out = NextResponse.json(json, { status: res.status });
    const retry = res.headers.get('retry-after');
    if (retry) out.headers.set('Retry-After', retry);
    return out;
  }
  const out = NextResponse.json({ user: json.user, tenant: json.tenant });
  out.cookies.set(accessCookie(json.accessToken));
  out.cookies.set(refreshCookie(json.refreshToken, json.refreshTokenExpiresInDays));
  return out;
}
