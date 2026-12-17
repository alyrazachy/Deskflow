import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { Tenant, User, RefreshToken } from '../models/index.js';
import { runWithTenant, runUnscoped } from '../context/tenantContext.js';
import { AppError, conflict, unauthorized } from '../utils/AppError.js';
import { signAccessToken, signSocketToken, generateRefreshToken, hashToken, newTokenFamily } from '../utils/tokens.js';

// Used to keep login timing similar whether or not the email exists.
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', 10);

export const hashPassword = (plain) => bcrypt.hash(plain, env.BCRYPT_ROUNDS);

const refreshExpiry = () => new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

/** Issue an access token + a new refresh token (must be called inside the user's tenant context). */
async function issueTokens(user, { ip, family = newTokenFamily() } = {}) {
  const refreshToken = generateRefreshToken();
  await RefreshToken.create({
    userId: user._id,
    tokenHash: hashToken(refreshToken),
    family,
    expiresAt: refreshExpiry(),
    createdByIp: ip,
  });
  return {
    accessToken: signAccessToken(user),
    tokenType: 'Bearer',
    expiresIn: env.JWT_ACCESS_TTL,
    refreshToken,
    refreshTokenExpiresInDays: env.REFRESH_TOKEN_TTL_DAYS,
  };
}

const publicUser = (u) => ({
  id: String(u._id),
  tenantId: String(u.tenantId),
  name: u.name,
  email: u.email,
  role: u.role,
});

/** A company registers itself: creates the tenant and its first admin. */
export async function register({ companyName, slug, name, email, password }, { ip } = {}) {
  const existing = await Tenant.findOne({ slug }).lean();
  if (existing) throw conflict(`Tenant slug "${slug}" is already taken`, { field: 'slug' }, 'TENANT_EXISTS');

  const tenant = await Tenant.create({ name: companyName, slug });
  try {
    return await runWithTenant({ tenantId: tenant._id }, async () => {
      const admin = await User.create({
        name,
        email,
        passwordHash: await hashPassword(password),
        role: 'admin',
      });
      const tokens = await issueTokens(admin, { ip });
      return { tenant: tenant.toJSON(), user: publicUser(admin), ...tokens };
    });
  } catch (err) {
    // compensate: do not leave a tenant without an admin behind
    await Tenant.deleteOne({ _id: tenant._id }).catch(() => {});
    throw err;
  }
}

export async function login({ email, password, tenantSlug }, { ip } = {}) {
  // EXPLICIT BYPASS #1: at login we do not know the tenant yet, we find it from the email.
  let candidates = await runUnscoped(() =>
    User.find({ email, isActive: true }).select('+passwordHash').lean()
  );

  if (tenantSlug) {
    const tenant = await Tenant.findOne({ slug: tenantSlug }).lean();
    candidates = tenant ? candidates.filter((u) => String(u.tenantId) === String(tenant._id)) : [];
  }
  if (candidates.length > 1) {
    throw new AppError(400, 'TENANT_REQUIRED', 'This email exists in several tenants; send tenantSlug as well');
  }

  const user = candidates[0];
  const ok = await bcrypt.compare(password, user?.passwordHash || DUMMY_HASH);
  if (!user || !ok) throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');

  const tenant = await Tenant.findById(user.tenantId).lean();
  if (!tenant?.isActive) throw new AppError(403, 'TENANT_DISABLED', 'This tenant is disabled');

  return runWithTenant({ tenantId: user.tenantId, userId: user._id, role: user.role }, async () => {
    await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } });
    const tokens = await issueTokens(user, { ip });
    return { user: publicUser(user), tenant: { id: String(tenant._id), name: tenant.name, slug: tenant.slug }, ...tokens };
  });
}

/**
 * Rotating refresh: the presented token is revoked and replaced by a new one.
 * Presenting an already-revoked token = token theft/reuse -> the whole family is revoked.
 */
export async function refresh(refreshToken, { ip } = {}) {
  const tokenHash = hashToken(refreshToken);
  // EXPLICIT BYPASS #2: the refresh token itself tells us the tenant.
  const record = await runUnscoped(() => RefreshToken.findOne({ tokenHash }).lean());
  if (!record) throw unauthorized('Invalid refresh token');

  return runWithTenant({ tenantId: record.tenantId, userId: record.userId }, async () => {
    if (record.revokedAt) {
      await RefreshToken.updateMany({ family: record.family, revokedAt: null }, { $set: { revokedAt: new Date() } });
      throw new AppError(401, 'REFRESH_TOKEN_REUSED', 'Refresh token already used - all sessions of this login were revoked');
    }
    if (record.expiresAt < new Date()) throw new AppError(401, 'REFRESH_TOKEN_EXPIRED', 'Refresh token expired');

    const user = await User.findById(record.userId).lean();
    if (!user || !user.isActive) throw unauthorized('User no longer active');

    const newToken = generateRefreshToken();
    // atomic "revoke if still active" protects against two parallel refreshes
    const revoked = await RefreshToken.findOneAndUpdate(
      { _id: record._id, revokedAt: null },
      { $set: { revokedAt: new Date(), replacedByHash: hashToken(newToken) } }
    );
    if (!revoked) throw new AppError(401, 'REFRESH_TOKEN_REUSED', 'Refresh token already used');

    await RefreshToken.create({
      userId: user._id,
      tokenHash: hashToken(newToken),
      family: record.family,
      expiresAt: refreshExpiry(),
      createdByIp: ip,
    });
    return {
      accessToken: signAccessToken(user),
      tokenType: 'Bearer',
      expiresIn: env.JWT_ACCESS_TTL,
      refreshToken: newToken,
      refreshTokenExpiresInDays: env.REFRESH_TOKEN_TTL_DAYS,
    };
  });
}

/** Logout: revoke the given refresh token (runs inside the caller's tenant context). */
export async function logout(auth, refreshToken, { allDevices = false } = {}) {
  const now = new Date();
  if (allDevices) {
    await RefreshToken.updateMany({ userId: auth.userId, revokedAt: null }, { $set: { revokedAt: now } });
    return;
  }
  await RefreshToken.updateOne(
    { tokenHash: hashToken(refreshToken), userId: auth.userId, revokedAt: null },
    { $set: { revokedAt: now } }
  );
}

/** Short-lived token for the Socket.IO handshake (see utils/tokens.js). */
export function socketToken(auth) {
  return { socketToken: signSocketToken(auth), expiresIn: env.SOCKET_TOKEN_TTL };
}

export async function me(auth) {
  const user = await User.findById(auth.userId).lean();
  const tenant = await Tenant.findById(auth.tenantId).lean();
  return { user: publicUser(user), tenant: { id: String(tenant._id), name: tenant.name, slug: tenant.slug, plan: tenant.plan } };
}
