import { verifyAccessToken } from '../utils/tokens.js';
import { unauthorized, forbidden } from '../utils/AppError.js';
import { runWithTenant } from '../context/tenantContext.js';
import { User } from '../models/index.js';

/**
 * authenticate:
 *  - verifies the Bearer JWT,
 *  - opens the tenant context (AsyncLocalStorage) with the tenantId FROM THE TOKEN,
 *  - checks the user still exists and is active (this lookup is already tenant-scoped,
 *    so a token whose user does not belong to its tenant is rejected).
 * Everything that runs after this middleware is automatically scoped to that tenant.
 */
export function authenticate(req, _res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return next(unauthorized('Missing Bearer token'));

  let claims;
  try {
    claims = verifyAccessToken(token);
  } catch (err) {
    return next(unauthorized(err.name === 'TokenExpiredError' ? 'Access token expired' : 'Invalid access token'));
  }

  return runWithTenant(claims, async () => {
    try {
      const user = await User.findById(claims.userId).lean();
      if (!user || !user.isActive) return next(unauthorized('User no longer active'));
      req.auth = { ...claims, role: user.role, name: user.name, email: user.email };
      return next();
    } catch (err) {
      return next(err);
    }
  });
}

/** RBAC guard: authorize('admin'), authorize('admin', 'agent') ... */
export function authorize(...roles) {
  return (req, _res, next) => {
    if (!req.auth) return next(unauthorized());
    if (!roles.includes(req.auth.role)) {
      return next(forbidden(`Requires role: ${roles.join(' or ')} (you are ${req.auth.role})`));
    }
    return next();
  };
}

export const isStaff = (auth) => auth?.role === 'admin' || auth?.role === 'agent';
