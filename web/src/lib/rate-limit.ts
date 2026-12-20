import 'server-only';

/**
 * Fixed-window rate limiter for Route Handlers (A4).
 *
 * Why here and not only in the API: the API limits login by (IP, email), but every login
 * reaches the API from THIS Next.js server, so the API sees the same IP for all users.
 * Here we still see the real client IP (x-forwarded-for, set by Vercel), so we can cap
 * attempts per client across ALL emails - this stops password spraying.
 *
 * Limitation (documented in the report): the Map lives in one server instance. On Vercel
 * each serverless instance has its own counters, so the real limit is "max per instance".
 * A shared store (Upstash Redis / Vercel KV) removes that gap.
 */
interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
let lastSweep = Date.now();

function sweep(now: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [key, b] of buckets) if (b.resetAt <= now) buckets.delete(key);
}

export interface RateLimitResult {
  ok: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  sweep(now);
  let b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    b = { count: 0, resetAt: now + windowMs };
    buckets.set(key, b);
  }
  b.count += 1;
  return {
    ok: b.count <= limit,
    limit,
    remaining: Math.max(0, limit - b.count),
    retryAfterSeconds: Math.max(1, Math.ceil((b.resetAt - now) / 1000)),
  };
}

/** Client IP as seen by the platform proxy (first entry of x-forwarded-for). */
export function clientIp(req: Request): string {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  return req.headers.get('x-real-ip') ?? 'unknown';
}

export function rateLimitHeaders(r: RateLimitResult): Record<string, string> {
  return {
    'X-RateLimit-Limit': String(r.limit),
    'X-RateLimit-Remaining': String(r.remaining),
    ...(!r.ok && { 'Retry-After': String(r.retryAfterSeconds) }),
  };
}
