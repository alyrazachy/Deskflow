import * as ticketService from '../services/ticket.service.js';
import { cached, cacheScope, ticketsCacheKey, statsCacheKey } from '../services/cache.service.js';

export async function create(req, res) {
  const ticket = await ticketService.createTicket(req.auth, req.valid.body);
  res.status(201).location(`/api/v1/tickets/${ticket.id}`).json(ticket);
}

/** GET /tickets - cached 60s per tenant + visibility scope + normalised query string. */
export async function list(req, res) {
  const query = { ...req.valid.query };
  if (query.assignee === 'me') query.assignee = req.auth.userId; // "me" differs per agent
  const key = ticketsCacheKey(req.auth.tenantId, cacheScope(req.auth), query);
  const { value, cache } = await cached(req.auth.tenantId, key, () => ticketService.listTickets(req.auth, query));
  res.set('X-Cache', cache).json(value);
}

export async function get(req, res) {
  res.json(await ticketService.getTicket(req.auth, req.valid.params.id));
}

export async function update(req, res) {
  res.json(await ticketService.updateTicket(req.auth, req.valid.params.id, req.valid.body));
}

export async function changeStatus(req, res) {
  res.json(await ticketService.changeStatus(req.auth, req.valid.params.id, req.valid.body.status));
}

export async function remove(req, res) {
  await ticketService.deleteTicket(req.auth, req.valid.params.id);
  res.status(204).end();
}

export async function listComments(req, res) {
  res.json(await ticketService.listComments(req.auth, req.valid.params.id, req.valid.query));
}

export async function addComment(req, res) {
  const comment = await ticketService.addComment(req.auth, req.valid.params.id, req.valid.body);
  res.status(201).json(comment);
}

/** GET /stats - ticket counts per status, cached 60s. */
export async function stats(req, res) {
  const key = statsCacheKey(req.auth.tenantId, cacheScope(req.auth));
  const { value, cache } = await cached(req.auth.tenantId, key, () => ticketService.getStats(req.auth));
  res.set('X-Cache', cache).json(value);
}
