/**
 * Decodes (does NOT verify) a JWT payload. Works in the Edge runtime (middleware).
 * Used only to read `exp` and `role` for routing decisions; the API verifies the signature
 * on every request, so a forged cookie gets nothing but 401s.
 */
export interface JwtClaims {
  sub: string;
  tid: string;
  role: 'admin' | 'agent' | 'customer';
  name?: string;
  exp: number;
}

export function decodeJwt(token: string | undefined | null): JwtClaims | null {
  if (!token) return null;
  const part = token.split('.')[1];
  if (!part) return null;
  try {
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
    return JSON.parse(atob(b64)) as JwtClaims;
  } catch {
    return null;
  }
}

/** true when the token is missing, unreadable or expires within `skewSeconds`. */
export function isExpired(token: string | undefined | null, skewSeconds = 30): boolean {
  const claims = decodeJwt(token);
  if (!claims?.exp) return true;
  return claims.exp * 1000 <= Date.now() + skewSeconds * 1000;
}
