import { connectMongo, disconnectMongo } from '../src/db/mongo.js';
import { createKafka, ensureTopics, TOPICS } from '../src/kafka/kafka.js';
import { logger } from '../src/config/logger.js';
import { sleep } from '../src/utils/timeout.js';

export const REQUIRED_FIELDS = ['eventId', 'type', 'tenantId', 'ticketId', 'occurredAt', 'payload'];

export function parseEvent(message) {
  const event = JSON.parse(message.value.toString());
  const missing = REQUIRED_FIELDS.filter((f) => event[f] === undefined || event[f] === null);
  if (missing.length) throw new Error(`event is missing fields: ${missing.join(', ')}`);
  return event;
}

/**
 * Boots a consumer process: MongoDB, Kafka (retrying until the broker is up),
 * subscribes to ticket.events in its OWN consumer group, and shuts down cleanly.
 * Each consumer group receives every event independently.
 */
export async function startConsumer({ groupId, eachEvent, extra }) {
  await connectMongo();
  const kafka = createKafka(groupId);

  for (let attempt = 1; ; attempt++) {
    try {
      await ensureTopics(kafka);
      break;
    } catch (err) {
      logger.warn({ attempt, err: err.message }, 'waiting for Kafka...');
      await sleep(Math.min(1000 * attempt, 5000));
    }
  }

  const consumer = kafka.consumer({
    groupId,
    sessionTimeout: 30_000,
    heartbeatInterval: 3_000,
    retry: { retries: 10 },
  });
  const ctx = { kafka, consumer, ...(extra ? await extra(kafka) : {}) };

  await consumer.connect();
  await consumer.subscribe({ topic: TOPICS.events, fromBeginning: true });

  consumer.on(consumer.events.GROUP_JOIN, (e) =>
    logger.info({ groupId, assignment: e.payload.memberAssignment }, 'joined consumer group')
  );

  await consumer.run({
    // offsets are committed after eachMessage resolves -> at-least-once delivery
    eachMessage: async ({ topic, partition, message }) => {
      const meta = { topic, partition, offset: message.offset, key: message.key?.toString() };
      let event;
      try {
        event = parseEvent(message);
      } catch (err) {
        logger.error({ ...meta, err: err.message }, 'invalid event skipped');
        if (ctx.onInvalid) await ctx.onInvalid(message, meta, err);
        return;
      }
      await eachEvent(event, meta, ctx);
    },
  });

  logger.info({ groupId, topic: TOPICS.events }, `${groupId} running`);

  const shutdown = async (signal) => {
    logger.info({ signal }, `${groupId} shutting down`);
    await consumer.disconnect().catch(() => {});
    if (ctx.close) await ctx.close().catch(() => {});
    await disconnectMongo().catch(() => {});
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  return ctx;
}

export { TOPICS };
