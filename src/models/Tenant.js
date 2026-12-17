import mongoose from 'mongoose';

// Tenant is the root of isolation, so it is NOT tenant-scoped itself.
const tenantSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    plan: { type: String, enum: ['free', 'pro', 'enterprise'], default: 'free' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

tenantSchema.set('toJSON', {
  versionKey: false,
  transform: (_doc, ret) => {
    ret.id = String(ret._id);
    delete ret._id;
    return ret;
  },
});

export const Tenant = mongoose.models.Tenant || mongoose.model('Tenant', tenantSchema);
