import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { redisCall } from '../db/redis.js';
import { AppError } from '../utils/AppError.js';

/**
 * Fixed-window login limiter: max N attempts per minute per (IP, email).
 * Key: rl:login:<ip>:<email>, INCR + EXPIRE NX in one MULTI.
 * The 6th attempt inside the window -> 429 + Retry-After (seconds left in the window).
 * If Redis is down the limiter FAILS OPEN (login keeps working) and logs a warning.
 */
export function loginRateLimit(req, res, next) {
  const email = String(req.valid?.body?.email || req.body?.email || '').toLowerCase();
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  const key = `rl:login:${ip}:${email}`;
  const max = env.LOGIN_RATE_LIMIT_MAX;
  const windowSec = env.LOGIN_RATE_LIMIT_WINDOW_SECONDS;

  redisCall((r) => r.multi().incr(key).expire(key, windowSec, 'NX').ttl(key).exec(), 'rate limit')
    .then((replies) => {
      const count = Number(replies[0]);
      const ttl = Math.max(1, Number(replies[2]) || windowSec);
      res.setHeader('X-RateLimit-Limit', max);
      res.setHeader('X-RateLimit-Remaining', Math.max(0, max - count));
      if (count > max) {
        res.setHeader('Retry-After', String(ttl));
        return next(
          new AppError(429, 'TOO_MANY_LOGIN_ATTEMPTS', `Too many login attempts. Try again in ${ttl} seconds.`, {
            retryAfterSeconds: ttl,
          })
        );
      }
      return next();
    })
    .catch((err) => {
      logger.warn({ err: err.message }, 'rate limiter failing open (Redis unavailable)');
      next();
    });
}
