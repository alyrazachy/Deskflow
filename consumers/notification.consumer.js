/**
 * notification-service  (consumer group: notification-service)
 *
 * "Sends" an email to the ticket's customer for every ticket event (a log line).
 *
 * Idempotency: Kafka guarantees at-least-once delivery, so the same event can arrive
 * twice (rebalance, crash before commit, manual replay). Before sending we look the
 * eventId up in processedNotifications; after sending we record it under a UNIQUE
 * index. The same eventId therefore produces exactly one email record.
 *
 * Failure handling: a failed send is retried 3 times with exponential back-off
 * (500ms, 1s, 2s). If it still fails, the event is published to ticket.events.dlq
 * together with the error, and the offset is committed, so one bad message never
 * blocks its partition. FAIL_NOTIFY=true forces every send to fail (demo switch).
 */
import { startConsumer, TOPICS } from './common.js';
import { createProducer } from '../src/kafka/kafka.js';
import { env } from '../src/config/env.js';
import { logger } from '../src/config/logger.js';
import { runUnscoped, runWithTenant } from '../src/context/tenantContext.js';
import { ProcessedNotification } from '../src/models/index.js';
import { sleep } from '../src/utils/timeout.js';

const GROUP_ID = 'notification-service';

function composeEmail(event) {
  const p = event.payload || {};
  const ref = `#${p.ticketNumber ?? event.ticketId}`;
  switch (event.type) {
    case 'ticket.created':
      return { subject: `[DeskFlow] Ticket ${ref} received: ${p.title}`, text: `We received your ticket "${p.title}" (priority ${p.priority}).` };
    case 'ticket.status_changed':
      return { subject: `[DeskFlow] Ticket ${ref} is now ${p.to}`, text: `Status changed from ${p.from} to ${p.to}.` };
    case 'comment.added':
      return { subject: `[DeskFlow] New reply on ticket ${ref}`, text: p.body };
    default:
      return null;
  }
}

/** The "email provider". A log line is the email. */
async function sendEmail({ to, subject, text, eventId }) {
  if (env.FAIL_NOTIFY) throw new Error('SMTP provider unavailable (FAIL_NOTIFY=true)');
  logger.info({ email: { to, subject, preview: String(text || '').slice(0, 80) }, eventId }, `EMAIL SENT to ${to}: ${subject}`);
}

async function sendWithRetry(mail) {
  const maxRetries = env.NOTIFY_MAX_RETRIES;
  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      await sendEmail(mail);
      return { ok: true, attempts: attempt + 1 };
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries) {
        const delay = env.NOTIFY_BACKOFF_MS * 2 ** attempt;
        logger.warn({ eventId: mail.eventId, retry: attempt + 1, of: maxRetries, delayMs: delay, err: err.message }, `send failed, retry ${attempt + 1}/${maxRetries} in ${delay}ms`);
        await sleep(delay);
      }
    }
  }
  return { ok: false, attempts: maxRetries + 1, error: lastError };
}

async function toDlq(producer, { event, rawValue, meta, error, attempts }) {
  const value = {
    originalEvent: event ?? rawValue,
    error: { message: error.message },
    attempts,
    failedAt: new Date().toISOString(),
    failedBy: GROUP_ID,
    source: { topic: meta.topic, partition: meta.partition, offset: meta.offset },
  };
  await producer.send({
    topic: TOPICS.dlq,
    messages: [
      {
        key: event?.ticketId ?? meta.key ?? null,
        value: JSON.stringify(value),
        headers: { 'x-error': error.message, 'x-original-topic': meta.topic, 'x-event-id': event?.eventId ?? '' },
      },
    ],
  });
  logger.error({ eventId: event?.eventId, type: event?.type, dlq: TOPICS.dlq, attempts }, `event moved to DLQ ${TOPICS.dlq}`);
}

async function recordProcessed(event, recipient, status) {
  try {
    await runWithTenant({ tenantId: event.tenantId }, () =>
      ProcessedNotification.create({ eventId: event.eventId, type: event.type, ticketId: event.ticketId, recipient, status })
    );
  } catch (err) {
    if (err?.code === 11000) logger.warn({ eventId: event.eventId }, 'event recorded concurrently by another instance');
    else throw err;
  }
}

await startConsumer({
  groupId: GROUP_ID,
  extra: async (kafka) => {
    const producer = createProducer(kafka);
    await producer.connect();
    return {
      producer,
      close: () => producer.disconnect(),
      onInvalid: (message, meta, err) =>
        toDlq(producer, { rawValue: message.value?.toString(), meta, error: err, attempts: 0 }),
    };
  },
  eachEvent: async (event, meta, { producer }) => {
    const log = logger.child({ eventId: event.eventId, type: event.type, ticketId: event.ticketId, partition: meta.partition, offset: meta.offset });

    // EXPLICIT BYPASS #3: duplicate check by globally unique eventId.
    const duplicate = await runUnscoped(() =>
      ProcessedNotification.findOneAndUpdate({ eventId: event.eventId }, { $inc: { duplicatesIgnored: 1 } }, { new: true })
    );
    if (duplicate) {
      log.info({ duplicatesIgnored: duplicate.duplicatesIgnored }, 'DUPLICATE event ignored - notification already sent');
      return;
    }

    const recipient = event.payload?.customerEmail;
    const mail = composeEmail(event);
    // no email for unknown types, missing recipient, or a comment the customer wrote themselves
    if (!mail || !recipient || (event.type === 'comment.added' && event.payload?.authorRole === 'customer')) {
      await recordProcessed(event, recipient, 'skipped');
      log.info('no notification needed (skipped)');
      return;
    }

    const result = await sendWithRetry({ ...mail, to: recipient, eventId: event.eventId });
    if (!result.ok) {
      await toDlq(producer, { event, meta, error: result.error, attempts: result.attempts });
      return; // offset is committed -> the partition is not blocked
    }
    await recordProcessed(event, recipient, 'sent');
  },
});

if (env.FAIL_NOTIFY) logger.warn('FAIL_NOTIFY=true - every notification will fail and go to the DLQ');
