import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * Request-scoped tenant context.
 *
 * The auth middleware (REST) and the socket handlers put the *verified* JWT claims
 * in here. The Mongoose tenant plugin reads the tenantId from this store, so a
 * developer never passes tenantId by hand and cannot forget it.
 */
const als = new AsyncLocalStorage();

/** Run fn with the given tenant/user context. */
export function runWithTenant(ctx, fn) {
  if (!ctx || !ctx.tenantId) throw new Error('runWithTenant requires a tenantId');
  return als.run({ tenantId: String(ctx.tenantId), userId: ctx.userId ? String(ctx.userId) : undefined, role: ctx.role, bypass: false }, fn);
}

/**
 * Run fn WITHOUT tenant scoping. Deliberately explicit and greppable.
 * Only used for: login lookup by email, refresh-token lookup by hash,
 * consumer duplicate checks by eventId, and the seed script.
 */
export function runUnscoped(fn) {
  return als.run({ tenantId: undefined, bypass: true }, fn);
}

export function getContext() {
  return als.getStore();
}

export function currentTenantId() {
  return als.getStore()?.tenantId;
}
