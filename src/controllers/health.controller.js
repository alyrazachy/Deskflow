import { readiness } from '../services/health.service.js';

export function live(_req, res) {
  res.json({ status: 'ok', uptimeSeconds: Math.round(process.uptime()), pid: process.pid });
}

export async function ready(_req, res) {
  const { httpStatus, body } = await readiness();
  res.status(httpStatus).json(body);
}
