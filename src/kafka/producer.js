import { randomUUID } from 'node:crypto';
import { kafka, createProducer, ensureTopics, TOPICS } from './kafka.js';
import { logger } from '../config/logger.js';
import { withTimeout } from '../utils/timeout.js';
import { env } from '../config/env.js';

export const EVENT_TYPES = Object.freeze({
  TICKET_CREATED: 'ticket.created',
  TICKET_STATUS_CHANGED: 'ticket.status_changed',
  COMMENT_ADDED: 'comment.added',
});

const producer = createProducer();
const admin = kafka.admin();
let producerConnected = false;
let adminConnected = false;
let connecting = false;
let stopped = false;

producer.on(producer.events.CONNECT, () => {
  producerConnected = true;
  logger.info('Kafka producer connected');
});
producer.on(producer.events.DISCONNECT, () => {
  producerConnected = false;
  logger.warn('Kafka producer disconnected');
  scheduleReconnect();
});

function scheduleReconnect(delay = 5000) {
  if (stopped) return;
  setTimeout(() => connectProducer().catch(() => {}), delay).unref();
}

/** Connect in the background; the API starts and serves requests even when Kafka is down. */
export async function connectProducer() {
  if (!env.KAFKA_ENABLED) {
    logger.warn('KAFKA_ENABLED=false - domain events are not published');
    return;
  }
  if (producerConnected || connecting || stopped) return;
  connecting = true;
  try {
    await withTimeout(ensureTopics(), 8000, 'kafka ensureTopics');
    await withTimeout(producer.connect(), 5000, 'kafka producer connect');
  } catch (err) {
    logger.warn({ err: err.message }, 'Kafka unavailable - events will not be published until it is back');
    scheduleReconnect();
  } finally {
    connecting = false;
  }
}

export function isProducerConnected() {
  return producerConnected;
}

/** Build the event envelope required by the assignment. */
export function buildEvent({ type, tenantId, ticketId, payload }) {
  return {
    eventId: randomUUID(),
    type,
    tenantId: String(tenantId),
    ticketId: String(ticketId),
    occurredAt: new Date().toISOString(),
    payload,
  };
}

/**
 * Publish a domain event to ticket.events.
 * key = ticketId -> every event of one ticket lands on the same partition, so they stay in order.
 * NEVER throws: if Kafka is down the HTTP request still succeeds (the event is logged as lost;
 * a transactional outbox would be the production fix).
 */
export async function publishEvent(event, { topic = TOPICS.events } = {}) {
  if (!producerConnected) {
    if (!env.KAFKA_ENABLED) return false;
    logger.warn({ eventId: event.eventId, type: event.type }, 'Kafka down - event not published');
    return false;
  }
  try {
    await withTimeout(
      producer.send({
        topic,
        messages: [
          {
            key: event.ticketId,
            value: JSON.stringify(event),
            headers: { type: event.type, tenantId: event.tenantId, eventId: event.eventId },
          },
        ],
      }),
      3000,
      'kafka send'
    );
    logger.info({ eventId: event.eventId, type: event.type, ticketId: event.ticketId }, 'event published');
    return true;
  } catch (err) {
    logger.warn({ err: err.message, eventId: event.eventId, type: event.type }, 'event publish failed');
    return false;
  }
}

/** Readiness probe for Kafka (short timeout, never hangs). */
export async function pingKafka() {
  if (!env.KAFKA_ENABLED) return 'disabled';
  if (!adminConnected) {
    await withTimeout(admin.connect(), 1500, 'kafka admin connect');
    adminConnected = true;
  }
  try {
    await withTimeout(admin.listTopics(), 1500, 'kafka listTopics');
    return true;
  } catch (err) {
    adminConnected = false;
    admin.disconnect().catch(() => {});
    throw err;
  }
}

export async function disconnectProducer() {
  stopped = true;
  await Promise.allSettled([producer.disconnect(), admin.disconnect()]);
}
