import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { API_URL } from '@/lib/config';
import { ACCESS_COOKIE, REFRESH_COOKIE } from '@/lib/constants';
import { accessCookie, refreshCookie, refreshTokens } from '@/lib/tokens';

/**
 * POST /api/auth/socket-token - gives the browser a 2-minute token that is ONLY valid for
 * the Socket.IO handshake (the API rejects it on REST). The socket client keeps it in memory;
 * the real access/refresh tokens stay in httpOnly cookies.
 */
async function requestSocketToken(access: string | undefined) {
  if (!access) return null;
  return fetch(`${API_URL}/api/v1/auth/socket-token`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${access}` },
    cache: 'no-store',
  }).catch(() => null);
}

export async function POST() {
  const jar = await cookies();
  let res = await requestSocketToken(jar.get(ACCESS_COOKIE)?.value);

  let rotated = null;
  const refresh = jar.get(REFRESH_COOKIE)?.value;
  if ((!res || res.status === 401) && refresh) {
    rotated = await refreshTokens(refresh);
    if (rotated) res = await requestSocketToken(rotated.accessToken);
  }
  if (!res) {
    return NextResponse.json({ error: { status: 401, code: 'UNAUTHORIZED', message: 'Not signed in' } }, { status: 401 });
  }

  const out = NextResponse.json(await res.json().catch(() => null), { status: res.status, headers: { 'Cache-Control': 'no-store' } });
  if (rotated) {
    out.cookies.set(accessCookie(rotated.accessToken));
    out.cookies.set(refreshCookie(rotated.refreshToken, rotated.refreshTokenExpiresInDays));
  }
  return out;
}
