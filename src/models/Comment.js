import mongoose from 'mongoose';
import { tenantScopePlugin } from './plugins/tenantScope.js';

const commentSchema = new mongoose.Schema(
  {
    ticketId: { type: mongoose.Schema.Types.ObjectId, ref: 'Ticket', required: true },
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    authorRole: { type: String, enum: ['admin', 'agent', 'customer'], required: true },
    body: { type: String, required: true, trim: true, maxlength: 5000 },
  },
  { timestamps: true }
);

commentSchema.plugin(tenantScopePlugin);
commentSchema.index({ tenantId: 1, ticketId: 1, createdAt: 1 });

commentSchema.set('toJSON', {
  versionKey: false,
  transform: (_doc, ret) => {
    ret.id = String(ret._id);
    delete ret._id;
    return ret;
  },
});

export const Comment = mongoose.models.Comment || mongoose.model('Comment', commentSchema);
