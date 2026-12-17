import { createHash, randomBytes, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

/** Short-lived access token. Claims: sub (userId), tid (tenantId), role. */
export function signAccessToken(user) {
  return jwt.sign(
    { tid: String(user.tenantId), role: user.role, name: user.name },
    env.JWT_ACCESS_SECRET,
    { subject: String(user._id ?? user.id), expiresIn: env.JWT_ACCESS_TTL, issuer: 'deskflow' }
  );
}

/**
 * Very short-lived token used ONLY for the Socket.IO handshake. The web app keeps the
 * real access/refresh tokens in httpOnly cookies, so browser JavaScript never sees them;
 * it asks its own server for one of these instead. REST endpoints reject it.
 */
export function signSocketToken(auth) {
  return jwt.sign(
    { tid: String(auth.tenantId), role: auth.role, name: auth.name, typ: 'socket' },
    env.JWT_ACCESS_SECRET,
    { subject: String(auth.userId), expiresIn: env.SOCKET_TOKEN_TTL, issuer: 'deskflow' }
  );
}

export function verifyAccessToken(token, { allowSocket = false } = {}) {
  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, { issuer: 'deskflow' });
  if (!payload?.sub || !payload?.tid || !payload?.role) throw new Error('malformed token');
  if (payload.typ === 'socket' && !allowSocket) throw new Error('socket token cannot be used for the REST API');
  return { userId: payload.sub, tenantId: payload.tid, role: payload.role, name: payload.name };
}

/** Opaque random refresh token (not a JWT) - only its hash is stored. */
export function generateRefreshToken() {
  return randomBytes(48).toString('base64url');
}

export function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export const newTokenFamily = () => randomUUID();
