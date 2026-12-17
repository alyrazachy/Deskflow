import { AuditLog } from '../models/index.js';
import { paginate, pageMeta } from '../utils/pagination.js';

/** Tenant-scoped (plugin), paginated view of the audit trail written by the audit-service consumer. */
export async function listAuditLogs({ page, limit, type, ticketId }) {
  const p = paginate({ page, limit });
  const filter = {};
  if (type) filter.type = type;
  if (ticketId) filter.ticketId = ticketId;
  const [data, total] = await Promise.all([
    AuditLog.find(filter).sort({ occurredAt: -1, _id: -1 }).skip(p.skip).limit(p.limit),
    AuditLog.countDocuments(filter),
  ]);
  return { data: data.map((d) => d.toJSON()), meta: pageMeta(p, total) };
}
