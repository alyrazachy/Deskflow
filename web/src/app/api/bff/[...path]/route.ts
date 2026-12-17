import { NextResponse, type NextRequest } from 'next/server';
import { API_URL } from '@/lib/config';
import { ACCESS_COOKIE, REFRESH_COOKIE } from '@/lib/constants';
import { accessCookie, refreshCookie, refreshTokens, clearedCookies } from '@/lib/tokens';

/**
 * Backend-for-frontend proxy: /api/bff/<path> -> <API_URL>/api/v1/<path>
 * Client components (TanStack Query) call this; it attaches the Bearer token from the
 * httpOnly cookie. If the access token has expired it refreshes once, retries, and sends
 * the rotated cookies back. Auth flows (login/refresh/...) have their own routes.
 */
type Ctx = { params: Promise<{ path: string[] }> };

const BLOCKED = /^auth\/(login|register|refresh|logout)$/;

async function forward(req: NextRequest, path: string, token?: string, body?: string) {
  return fetch(`${API_URL}/api/v1/${path}${req.nextUrl.search}`, {
    method: req.method,
    headers: {
      ...(body && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body,
    cache: 'no-store',
  });
}

async function handler(req: NextRequest, { params }: Ctx) {
  const path = (await params).path.map(encodeURIComponent).join('/');
  if (BLOCKED.test(path)) {
    return NextResponse.json({ error: { status: 404, code: 'NOT_FOUND', message: 'Not found' } }, { status: 404 });
  }
  const body = ['GET', 'HEAD'].includes(req.method) ? undefined : await req.text();
  let access = req.cookies.get(ACCESS_COOKIE)?.value;
  const refresh = req.cookies.get(REFRESH_COOKIE)?.value;

  let res: Response;
  try {
    res = await forward(req, path, access, body || undefined);
  } catch {
    return NextResponse.json({ error: { status: 503, code: 'API_UNREACHABLE', message: 'The DeskFlow API is not reachable' } }, { status: 503 });
  }

  let rotated: Awaited<ReturnType<typeof refreshTokens>> = null;
  if (res.status === 401 && refresh) {
    rotated = await refreshTokens(refresh);
    if (rotated) {
      access = rotated.accessToken;
      res = await forward(req, path, access, body || undefined);
    }
  }

  const text = res.status === 204 ? null : await res.text();
  const out = new NextResponse(text, {
    status: res.status,
    headers: { 'Content-Type': res.headers.get('content-type') ?? 'application/json', 'Cache-Control': 'no-store' },
  });
  const xCache = res.headers.get('x-cache');
  if (xCache) out.headers.set('X-Cache', xCache);
  if (rotated) {
    out.cookies.set(accessCookie(rotated.accessToken));
    out.cookies.set(refreshCookie(rotated.refreshToken, rotated.refreshTokenExpiresInDays));
  } else if (res.status === 401 && refresh) {
    for (const c of clearedCookies) out.cookies.set(c);
  }
  return out;
}

export { handler as GET, handler as POST, handler as PATCH, handler as PUT, handler as DELETE };
