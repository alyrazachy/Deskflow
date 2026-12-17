import mongoose from 'mongoose';
import { tenantScopePlugin } from './plugins/tenantScope.js';

export const TICKET_STATUSES = Object.freeze(['open', 'in_progress', 'resolved', 'closed']);
export const TICKET_PRIORITIES = Object.freeze(['low', 'medium', 'high']);

/**
 * Status workflow: open -> in_progress -> resolved -> closed.
 * Anything else (skipping a step, going backwards, leaving "closed") is rejected with 409.
 */
export const STATUS_TRANSITIONS = Object.freeze({
  open: ['in_progress'],
  in_progress: ['resolved'],
  resolved: ['closed'],
  closed: [],
});

export function canTransition(from, to) {
  return (STATUS_TRANSITIONS[from] || []).includes(to);
}

const ticketSchema = new mongoose.Schema(
  {
    ticketNumber: { type: Number, required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    priority: { type: String, enum: TICKET_PRIORITIES, default: 'medium' },
    status: { type: String, enum: TICKET_STATUSES, default: 'open' },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    assigneeId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    commentCount: { type: Number, default: 0 },
    statusHistory: [
      {
        _id: false,
        from: String,
        to: String,
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        at: { type: Date, default: Date.now },
      },
    ],
    resolvedAt: Date,
    closedAt: Date,
  },
  { timestamps: true }
);

ticketSchema.plugin(tenantScopePlugin);
// ticket numbers are unique PER TENANT (Acme #1 and Globex #1 can both exist)
ticketSchema.index({ tenantId: 1, ticketNumber: 1 }, { unique: true });
// supports the list filters (status / priority / assignee) and "my tickets" for customers
ticketSchema.index({ tenantId: 1, status: 1, priority: 1, createdAt: -1 });
ticketSchema.index({ tenantId: 1, assigneeId: 1, createdAt: -1 });
ticketSchema.index({ tenantId: 1, customerId: 1, createdAt: -1 });

ticketSchema.set('toJSON', {
  versionKey: false,
  transform: (_doc, ret) => {
    ret.id = String(ret._id);
    delete ret._id;
    return ret;
  },
});

export const Ticket = mongoose.models.Ticket || mongoose.model('Ticket', ticketSchema);
