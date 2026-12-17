import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { API_URL } from '@/lib/config';
import { ACCESS_COOKIE, REFRESH_COOKIE } from '@/lib/constants';
import { clearedCookies } from '@/lib/tokens';

/** POST /api/auth/logout - revokes the refresh token at the API and deletes both cookies. */
export async function POST() {
  const jar = await cookies();
  const access = jar.get(ACCESS_COOKIE)?.value;
  const refresh = jar.get(REFRESH_COOKIE)?.value;
  if (access && refresh) {
    await fetch(`${API_URL}/api/v1/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${access}` },
      body: JSON.stringify({ refreshToken: refresh }),
      cache: 'no-store',
    }).catch(() => undefined);
  }
  const out = new NextResponse(null, { status: 204 });
  for (const c of clearedCookies) out.cookies.set(c);
  return out;
}
