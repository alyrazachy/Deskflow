import mongoose from 'mongoose';
import { tenantScopePlugin } from './plugins/tenantScope.js';

// Per-tenant sequence used for human-friendly ticket numbers (ACME-1, ACME-2 ...).
const counterSchema = new mongoose.Schema({
  name: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

counterSchema.plugin(tenantScopePlugin);
counterSchema.index({ tenantId: 1, name: 1 }, { unique: true });

export const Counter = mongoose.models.Counter || mongoose.model('Counter', counterSchema);

/** Atomically get the next value of a per-tenant sequence (tenant comes from context). */
export async function nextSequence(name) {
  const doc = await Counter.findOneAndUpdate(
    { name },
    { $inc: { seq: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  return doc.seq;
}
