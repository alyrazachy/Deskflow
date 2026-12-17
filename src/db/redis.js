import { createClient } from 'redis';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { withTimeout } from '../utils/timeout.js';

/**
 * node-redis client configured for resilience:
 *  - disableOfflineQueue: commands fail immediately while disconnected instead of queueing
 *  - every call goes through `redisCall` with a short timeout
 *  - reconnects in the background forever; the API never waits for Redis
 */
export const redis = createClient({
  url: env.REDIS_URL,
  disableOfflineQueue: true,
  socket: {
    connectTimeout: 2000,
    reconnectStrategy: (retries) => Math.min(250 * (retries + 1), 3000),
  },
});

let lastErrorLog = 0;
redis.on('error', (err) => {
  // throttle: when Redis is down this fires on every reconnect attempt
  if (Date.now() - lastErrorLog > 10_000) {
    lastErrorLog = Date.now();
    logger.warn({ err: err.message }, 'Redis unavailable - cache bypassed, rate limiter fails open');
  }
});
redis.on('ready', () => logger.info('Redis connected'));

export function connectRedis() {
  if (redis.isOpen) return;
  redis.connect().catch((err) => {
    logger.warn({ err: err.message }, 'Redis initial connection failed, retrying in 3s');
    setTimeout(connectRedis, 3000).unref();
  });
}

export function isRedisReady() {
  return redis.isReady;
}

/** Execute a Redis command with a hard timeout. Throws if Redis is not ready. */
export async function redisCall(fn, label = 'redis') {
  if (!redis.isReady) throw new Error('redis not ready');
  return withTimeout(fn(redis), env.REDIS_COMMAND_TIMEOUT_MS, label);
}

export async function pingRedis() {
  const res = await redisCall((r) => r.ping(), 'redis ping');
  return res === 'PONG';
}

export async function disconnectRedis() {
  try {
    if (redis.isOpen) await redis.quit();
  } catch {
    /* ignore */
  }
}
