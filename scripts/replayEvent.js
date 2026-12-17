/**
 * Re-sends an event that was ALREADY delivered (same eventId) to ticket.events,
 * to demonstrate that the notification-service is idempotent:
 * the consumer logs "DUPLICATE event ignored" and no second email is sent.
 *
 *   npm run replay                 -> replays the most recent audited event
 *   npm run replay -- <eventId>    -> replays a specific event
 */
import mongoose from 'mongoose';
import { connectMongo } from '../src/db/mongo.js';
import { runUnscoped } from '../src/context/tenantContext.js';
import { AuditLog, ProcessedNotification } from '../src/models/index.js';
import { createKafka, TOPICS } from '../src/kafka/kafka.js';

async function main() {
  await connectMongo();
  const wanted = process.argv[2];
  const log = await runUnscoped(() =>
    wanted ? AuditLog.findOne({ eventId: wanted }).lean() : AuditLog.findOne({ type: 'ticket.status_changed' }).sort({ occurredAt: -1 }).lean()
  );
  if (!log) throw new Error('No audited event found - create/update a ticket with consumer:audit running first');

  const event = {
    eventId: log.eventId,
    type: log.type,
    tenantId: String(log.tenantId),
    ticketId: log.ticketId,
    occurredAt: new Date(log.occurredAt).toISOString(),
    payload: log.payload,
  };
  const before = await runUnscoped(() => ProcessedNotification.findOne({ eventId: event.eventId }).lean());

  const producer = createKafka('deskflow-replay').producer();
  await producer.connect();
  const [meta] = await producer.send({ topic: TOPICS.events, messages: [{ key: event.ticketId, value: JSON.stringify(event) }] });
  await producer.disconnect();

  console.log(`Replayed ${event.type} eventId=${event.eventId} -> ${TOPICS.events} partition ${meta.partition} offset ${meta.baseOffset}`);
  console.log(`Notification record before replay: ${before ? `status=${before.status}, duplicatesIgnored=${before.duplicatesIgnored}` : 'none'}`);
  console.log('Watch the notification-service terminal: it must log "DUPLICATE event ignored" (no second EMAIL SENT).');
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
