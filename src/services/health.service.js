import { pingMongo } from '../db/mongo.js';
import { pingRedis } from '../db/redis.js';
import { pingKafka } from '../kafka/producer.js';

async function check(fn) {
  const started = Date.now();
  try {
    const r = await fn();
    return { status: r === 'disabled' ? 'disabled' : 'up', latencyMs: Date.now() - started };
  } catch (err) {
    return { status: 'down', latencyMs: Date.now() - started, error: err.message };
  }
}

/**
 * Readiness:
 *  - MongoDB down            -> "down"      (503) : no data, we cannot serve requests
 *  - Redis or Kafka down     -> "degraded"  (200) : requests still work (cache bypassed / events lost)
 *  - everything up           -> "ok"        (200)
 */
export async function readiness() {
  const [mongodb, redis, kafka] = await Promise.all([check(pingMongo), check(pingRedis), check(pingKafka)]);
  let status = 'ok';
  if (mongodb.status === 'down') status = 'down';
  else if (redis.status === 'down' || kafka.status === 'down') status = 'degraded';
  return {
    httpStatus: status === 'down' ? 503 : 200,
    body: { status, checks: { mongodb, redis, kafka }, timestamp: new Date().toISOString() },
  };
}
