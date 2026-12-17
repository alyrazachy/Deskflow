import { listAuditLogs } from '../services/audit.service.js';

export async function list(req, res) {
  res.json(await listAuditLogs(req.valid.query));
}
