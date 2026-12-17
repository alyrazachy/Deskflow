/**
 * audit-service  (consumer group: audit-service)
 *
 * Has its OWN consumer group, so it receives every event independently of the
 * notification-service. Stores each event in the auditLogs collection, which the
 * API exposes through GET /api/v1/audit (admin only, tenant-scoped, paginated).
 * The unique index on eventId makes it idempotent as well.
 */
import { startConsumer } from './common.js';
import { logger } from '../src/config/logger.js';
import { runWithTenant } from '../src/context/tenantContext.js';
import { AuditLog } from '../src/models/index.js';

await startConsumer({
  groupId: 'audit-service',
  eachEvent: async (event, meta) => {
    try {
      await runWithTenant({ tenantId: event.tenantId }, () =>
        AuditLog.create({
          eventId: event.eventId,
          type: event.type,
          ticketId: event.ticketId,
          occurredAt: new Date(event.occurredAt),
          payload: event.payload,
          kafka: { topic: meta.topic, partition: meta.partition, offset: meta.offset },
        })
      );
      logger.info({ eventId: event.eventId, type: event.type, tenantId: event.tenantId, partition: meta.partition, offset: meta.offset }, 'audit log stored');
    } catch (err) {
      if (err?.code === 11000) {
        logger.info({ eventId: event.eventId }, 'duplicate event ignored (already audited)');
        return;
      }
      throw err; // e.g. MongoDB down -> kafkajs retries the message
    }
  },
});
