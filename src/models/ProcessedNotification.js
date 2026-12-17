import mongoose from 'mongoose';
import { tenantScopePlugin } from './plugins/tenantScope.js';

/**
 * Idempotency record of the notification-service.
 * The unique index on eventId guarantees that one event produces at most one email record,
 * even if Kafka delivers the message twice (at-least-once delivery).
 */
const processedNotificationSchema = new mongoose.Schema(
  {
    eventId: { type: String, required: true, unique: true },
    type: { type: String, required: true },
    ticketId: { type: String, required: true },
    recipient: { type: String },
    status: { type: String, enum: ['sent', 'skipped'], default: 'sent' },
    duplicatesIgnored: { type: Number, default: 0 },
    processedAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

processedNotificationSchema.plugin(tenantScopePlugin);

export const ProcessedNotification =
  mongoose.models.ProcessedNotification ||
  mongoose.model('ProcessedNotification', processedNotificationSchema, 'processedNotifications');
