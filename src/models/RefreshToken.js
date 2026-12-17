import mongoose from 'mongoose';
import { tenantScopePlugin } from './plugins/tenantScope.js';

/**
 * Only the SHA-256 hash of a refresh token is stored. A database leak therefore
 * does not leak usable tokens. Tokens are rotated (old one revoked) on every refresh
 * and revoked on logout. `family` lets us revoke a whole chain on token reuse.
 */
const refreshTokenSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    tokenHash: { type: String, required: true, unique: true },
    family: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date },
    replacedByHash: { type: String },
    createdByIp: { type: String },
  },
  { timestamps: true }
);

refreshTokenSchema.plugin(tenantScopePlugin);
refreshTokenSchema.index({ tenantId: 1, userId: 1 });
// MongoDB TTL index removes expired tokens automatically
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RefreshToken =
  mongoose.models.RefreshToken || mongoose.model('RefreshToken', refreshTokenSchema);
