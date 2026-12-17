import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { redisCall } from '../db/redis.js';

/**
 * Read-through cache for GET /tickets and GET /stats.
 *
 * Key layout:   cache:<tenantId>:<resource>:<scope>[:<sorted query string>]
 *   - tenantId  -> tenants never share entries
 *   - scope     -> "staff" or "customer:<userId>" so a customer never gets a staff view
 *                  (or another customer's list)
 *   - query     -> sorted so ?a=1&b=2 and ?b=2&a=1 hit the same entry
 *
 * Every key is also recorded in the set cache:<tenantId>:keys, so a write can delete
 * exactly that tenant's keys (no SCAN over the whole keyspace).
 *
 * All operations FAIL SOFT: if Redis is down, we return a miss and do not cache.
 */

const keysSet = (tenantId) => `cache:${tenantId}:keys`;

export function cacheScope(auth) {
  return auth.role === 'customer' ? `customer:${auth.userId}` : 'staff';
}

export function sortedQueryString(query = {}) {
  return Object.keys(query)
    .filter((k) => query[k] !== undefined && query[k] !== null && query[k] !== '')
    .sort()
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(String(query[k]))}`)
    .join('&');
}

export const ticketsCacheKey = (tenantId, scope, query) =>
  `cache:${tenantId}:tickets:${scope}:${sortedQueryString(query) || '_'}`;

export const statsCacheKey = (tenantId, scope) => `cache:${tenantId}:stats:${scope}`;

export async function cacheGet(key) {
  try {
    const raw = await redisCall((r) => r.get(key), 'cache get');
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    logger.debug({ err: err.message, key }, 'cache get bypassed');
    return null;
  }
}

export async function cacheSet(tenantId, key, value, ttl = env.CACHE_TTL_SECONDS) {
  try {
    await redisCall(
      (r) =>
        r
          .multi()
          .set(key, JSON.stringify(value), { EX: ttl })
          .sAdd(keysSet(tenantId), key)
          .expire(keysSet(tenantId), ttl * 2)
          .exec(),
      'cache set'
    );
  } catch (err) {
    logger.debug({ err: err.message, key }, 'cache set bypassed');
  }
}

/** Delete every cached view of one tenant (called after every ticket/comment write). */
export async function invalidateTenantCache(tenantId) {
  try {
    await redisCall(async (r) => {
      const keys = await r.sMembers(keysSet(tenantId));
      if (keys.length) await r.del([...keys, keysSet(tenantId)]);
    }, 'cache invalidate');
  } catch (err) {
    logger.warn({ err: err.message, tenantId }, 'cache invalidation skipped (Redis unavailable)');
  }
}

/**
 * Helper used by controllers: returns { value, cache: 'HIT' | 'MISS' }.
 * The caller sets the X-Cache response header.
 */
export async function cached(tenantId, key, loader) {
  const hit = await cacheGet(key);
  if (hit !== null) return { value: hit, cache: 'HIT' };
  const value = await loader();
  await cacheSet(tenantId, key, value);
  return { value, cache: 'MISS' };
}
