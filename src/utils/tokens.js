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

export function verifyAccessToken(token) {
  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, { issuer: 'deskflow' });
  if (!payload?.sub || !payload?.tid || !payload?.role) throw new Error('malformed token');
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
