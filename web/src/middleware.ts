import { NextResponse, type NextRequest } from 'next/server';
import { ACCESS_COOKIE, REFRESH_COOKIE } from '@/lib/constants';
import { decodeJwt, isExpired } from '@/lib/jwt';
import { accessCookie, clearedCookies, refreshCookie, refreshTokens } from '@/lib/tokens';

/**
 * Route protection (first line of defence - pages check the session on the server too):
 *  1. valid access token          -> continue
 *  2. expired but refresh token   -> rotate tokens, put the new access token on THIS request
 *                                    (so Server Components see it) and on the response cookies
 *  3. nothing usable              -> redirect to /login?next=...
 * /admin/* for a non-admin is rewritten to the 403 page with HTTP status 403.
 */
const PROTECTED = ['/dashboard', '/tickets', '/admin'];
const AUTH_PAGES = ['/login', '/register'];

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const isProtected = PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const isAuthPage = AUTH_PAGES.includes(pathname);

  let access = req.cookies.get(ACCESS_COOKIE)?.value;
  const refresh = req.cookies.get(REFRESH_COOKIE)?.value;
  let rotated: Awaited<ReturnType<typeof refreshTokens>> = null;

  if (isExpired(access) && refresh) {
    rotated = await refreshTokens(refresh);
    if (rotated) {
      access = rotated.accessToken;
      req.cookies.set(ACCESS_COOKIE, rotated.accessToken);
      req.cookies.set(REFRESH_COOKIE, rotated.refreshToken);
    } else {
      access = undefined;
    }
  }
  const loggedIn = !!access && !isExpired(access, 0);

  let res: NextResponse;
  if (isProtected && !loggedIn) {
    const url = new URL('/login', req.url);
    url.searchParams.set('next', pathname + search);
    res = NextResponse.redirect(url);
    for (const c of clearedCookies) res.cookies.set(c);
    return res;
  }

  if (isAuthPage && loggedIn) {
    res = NextResponse.redirect(new URL('/dashboard', req.url));
  } else if (pathname.startsWith('/admin') && decodeJwt(access)?.role !== 'admin') {
    res = NextResponse.rewrite(new URL('/forbidden', req.url), { status: 403 });
  } else {
    // forward the (possibly refreshed) cookies to the Server Components of this request
    res = NextResponse.next({ request: { headers: req.headers } });
  }

  if (rotated) {
    res.cookies.set(accessCookie(rotated.accessToken));
    res.cookies.set(refreshCookie(rotated.refreshToken, rotated.refreshTokenExpiresInDays));
  }
  return res;
}

export const config = {
  matcher: ['/dashboard/:path*', '/tickets/:path*', '/admin/:path*', '/login', '/register'],
};
