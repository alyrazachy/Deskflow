import mongoose from 'mongoose';
import { getContext } from '../../context/tenantContext.js';

/**
 * tenantScope - THE single place where multi-tenancy is enforced.
 *
 * Applied to every tenant-owned model. It:
 *  1. adds a required, indexed, immutable `tenantId` field;
 *  2. adds `{ tenantId }` to EVERY query (find/findOne/update/delete/count/distinct...);
 *  3. prepends `{ $match: { tenantId } }` to every aggregation;
 *  4. stamps tenantId on new documents and refuses to save a document of another tenant;
 *  5. THROWS when no tenant is known, instead of silently running an unscoped query.
 *
 * The tenantId comes from AsyncLocalStorage, which is filled from the *verified JWT*
 * by the auth middleware - never from the request body.
 * The only way around it is the explicit `runUnscoped()` helper.
 */

const QUERY_HOOKS = [
  'countDocuments',
  'deleteMany',
  'deleteOne',
  'distinct',
  'find',
  'findOne',
  'findOneAndDelete',
  'findOneAndReplace',
  'findOneAndUpdate',
  'replaceOne',
  'updateMany',
  'updateOne',
];

class TenantContextError extends Error {
  constructor(op, model) {
    super(`Tenant context missing for ${model}.${op} - refusing to run an unscoped query`);
    this.name = 'TenantContextError';
    this.status = 500;
    this.code = 'TENANT_CONTEXT_MISSING';
  }
}

function resolveTenant(op, modelName) {
  const ctx = getContext();
  if (ctx?.bypass) return null; // explicit runUnscoped()
  if (!ctx?.tenantId) throw new TenantContextError(op, modelName);
  return ctx.tenantId;
}

export function tenantScopePlugin(schema) {
  schema.add({
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
      immutable: true,
    },
  });

  // ---- queries ----
  schema.pre(QUERY_HOOKS, function scopeQuery() {
    const tenantId = resolveTenant(this.op, this.model.modelName);
    if (!tenantId) return;
    this.where({ tenantId });
    // never allow an update to move a document to another tenant
    const update = this.getUpdate?.();
    if (update) {
      delete update.tenantId;
      if (update.$set) delete update.$set.tenantId;
    }
  });

  schema.pre('estimatedDocumentCount', function () {
    if (!getContext()?.bypass) {
      throw new Error('estimatedDocumentCount cannot be tenant-scoped; use countDocuments()');
    }
  });

  // ---- aggregations ----
  schema.pre('aggregate', function scopeAggregate() {
    const tenantId = resolveTenant('aggregate', this._model?.modelName || 'Model');
    if (!tenantId) return;
    this.pipeline().unshift({ $match: { tenantId: new mongoose.Types.ObjectId(tenantId) } });
  });

  // ---- new / saved documents ----
  schema.pre('validate', function stampTenant() {
    const ctx = getContext();
    if (ctx?.bypass) return; // seed / consumers set tenantId explicitly
    if (!ctx?.tenantId) throw new TenantContextError('save', this.constructor.modelName);
    if (!this.tenantId) {
      this.tenantId = ctx.tenantId;
    } else if (String(this.tenantId) !== String(ctx.tenantId)) {
      throw new TenantContextError('save (cross-tenant write)', this.constructor.modelName);
    }
  });

  schema.pre('insertMany', function (next, docs) {
    const ctx = getContext();
    if (ctx?.bypass) return next();
    if (!ctx?.tenantId) return next(new TenantContextError('insertMany', this.modelName));
    for (const d of Array.isArray(docs) ? docs : [docs]) {
      if (!d.tenantId) d.tenantId = ctx.tenantId;
      else if (String(d.tenantId) !== String(ctx.tenantId)) {
        return next(new TenantContextError('insertMany (cross-tenant write)', this.modelName));
      }
    }
    return next();
  });
}
