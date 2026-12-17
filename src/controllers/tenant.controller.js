import { Tenant } from '../models/index.js';
import { notFound } from '../utils/AppError.js';

// The tenant id always comes from the token, so "me" is the only tenant a caller can address.
export async function getMyTenant(req, res) {
  const tenant = await Tenant.findById(req.auth.tenantId);
  if (!tenant) throw notFound('Tenant');
  res.json(tenant);
}

export async function updateMyTenant(req, res) {
  const tenant = await Tenant.findByIdAndUpdate(req.auth.tenantId, { $set: req.valid.body }, { new: true, runValidators: true });
  if (!tenant) throw notFound('Tenant');
  res.json(tenant);
}
