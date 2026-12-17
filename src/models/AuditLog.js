import mongoose from 'mongoose';
import { tenantScopePlugin } from './plugins/tenantScope.js';

// Written by the audit-service consumer, read by GET /api/v1/audit (admin only).
const auditLogSchema = new mongoose.Schema(
  {
    eventId: { type: String, required: true, unique: true }, // makes the audit consumer idempotent too
    type: { type: String, required: true },
    ticketId: { type: String, required: true },
    occurredAt: { type: Date, required: true },
    payload: { type: mongoose.Schema.Types.Mixed },
    kafka: {
      topic: String,
      partition: Number,
      offset: String,
    },
    receivedAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

auditLogSchema.plugin(tenantScopePlugin);
auditLogSchema.index({ tenantId: 1, occurredAt: -1 });
auditLogSchema.index({ tenantId: 1, type: 1, occurredAt: -1 });
auditLogSchema.index({ tenantId: 1, ticketId: 1, occurredAt: -1 });

auditLogSchema.set('toJSON', {
  versionKey: false,
  transform: (_doc, ret) => {
    ret.id = String(ret._id);
    delete ret._id;
    return ret;
  },
});

export const AuditLog = mongoose.models.AuditLog || mongoose.model('AuditLog', auditLogSchema, 'auditLogs');
