import { NextResponse } from 'next/server';
import { API_URL } from '@/lib/config';
import { accessCookie, refreshCookie } from '@/lib/tokens';

/** POST /api/auth/register - creates the company (tenant) and its admin, then signs in. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    });
  } catch {
    return NextResponse.json({ error: { status: 503, code: 'API_UNREACHABLE', message: 'The DeskFlow API is not reachable' } }, { status: 503 });
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) return NextResponse.json(json, { status: res.status });

  const out = NextResponse.json({ user: json.user, tenant: json.tenant }, { status: 201 });
  out.cookies.set(accessCookie(json.accessToken));
  out.cookies.set(refreshCookie(json.refreshToken, json.refreshTokenExpiresInDays));
  return out;
}
