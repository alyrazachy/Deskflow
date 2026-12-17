import mongoose from 'mongoose';
import { Ticket, Comment, User, STATUS_TRANSITIONS, canTransition, nextSequence } from '../models/index.js';
import { badRequest, conflict, notFound } from '../utils/AppError.js';
import { paginate, pageMeta } from '../utils/pagination.js';
import { invalidateTenantCache } from './cache.service.js';
import { emitTicketEvent } from '../sockets/emitter.js';
import { buildEvent, publishEvent, EVENT_TYPES } from '../kafka/producer.js';
import { isStaff } from '../middleware/auth.js';

/*
 * Business rules for tickets live here (not in controllers):
 *  - ownership: a customer only ever sees / touches their own tickets
 *  - workflow: open -> in_progress -> resolved -> closed, otherwise 409
 *  - side effects after every successful write, in this order:
 *      1. invalidate the tenant's Redis cache
 *      2. emit the Socket.IO event to the right rooms
 *      3. publish the domain event to Kafka (fire-and-forget, never fails the request)
 * Tenant isolation is NOT handled here - the tenantScope plugin adds tenantId to every query.
 */

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Adds { customer: {id,name}, assignee: {id,name} } to tickets (one tenant-scoped query). */
async function withPeople(tickets) {
  const ids = [...new Set(tickets.flatMap((t) => [t.customerId, t.assigneeId]).filter(Boolean).map(String))];
  if (!ids.length) return tickets;
  const users = await User.find({ _id: { $in: ids } }).select('name email role').lean();
  const byId = new Map(users.map((u) => [String(u._id), { id: String(u._id), name: u.name, role: u.role }]));
  return tickets.map((t) => ({
    ...t,
    customer: byId.get(String(t.customerId)) ?? null,
    assignee: t.assigneeId ? byId.get(String(t.assigneeId)) ?? null : null,
  }));
}

/** Extra filter that limits a customer to their own tickets. */
export function ownershipFilter(auth) {
  return auth.role === 'customer' ? { customerId: auth.userId } : {};
}

async function afterWrite(auth, ticket, socketEvent, socketData, kafkaEvent) {
  await invalidateTenantCache(auth.tenantId);
  emitTicketEvent(socketEvent, ticket, socketData);
  if (kafkaEvent) void publishEvent(kafkaEvent);
}

async function customerInfo(customerId) {
  const c = await User.findById(customerId).select('name email').lean();
  return c ? { customerEmail: c.email, customerName: c.name } : {};
}

async function assertAssignable(assigneeId) {
  if (!assigneeId) return;
  const a = await User.findOne({ _id: assigneeId, role: { $in: ['agent', 'admin'] }, isActive: true }).lean();
  // a user of another tenant simply is not found here
  if (!a) throw badRequest('assigneeId must be an active agent or admin of your tenant', { field: 'assigneeId' });
}

export async function createTicket(auth, input) {
  let customerId = auth.userId;
  let assigneeId = null;

  if (isStaff(auth)) {
    if (!input.customerId) throw badRequest('customerId is required when staff open a ticket', { field: 'customerId' });
    const customer = await User.findOne({ _id: input.customerId, role: 'customer' }).lean();
    if (!customer) throw badRequest('customerId must be a customer of your tenant', { field: 'customerId' });
    customerId = input.customerId;
    if (input.assigneeId) {
      await assertAssignable(input.assigneeId);
      assigneeId = input.assigneeId;
    }
  }

  const ticketNumber = await nextSequence('ticket');
  const ticket = await Ticket.create({
    ticketNumber,
    title: input.title,
    description: input.description,
    priority: input.priority,
    status: 'open',
    customerId,
    assigneeId,
    createdBy: auth.userId,
    statusHistory: [{ from: null, to: 'open', by: auth.userId }],
  });

  const json = ticket.toJSON();
  const event = buildEvent({
    type: EVENT_TYPES.TICKET_CREATED,
    tenantId: auth.tenantId,
    ticketId: ticket._id,
    payload: {
      ticketNumber,
      title: ticket.title,
      priority: ticket.priority,
      status: ticket.status,
      customerId: String(customerId),
      assigneeId: assigneeId ? String(assigneeId) : null,
      actorId: auth.userId,
      actorRole: auth.role,
      ...(await customerInfo(customerId)),
    },
  });
  await afterWrite(auth, ticket, 'ticket:created', { ticket: json, eventId: event.eventId }, event);
  return json;
}

export async function listTickets(auth, query) {
  const p = paginate(query);
  const filter = { ...ownershipFilter(auth) };
  if (query.status) filter.status = query.status;
  if (query.priority) filter.priority = query.priority;
  if (query.assignee === 'unassigned') filter.assigneeId = null;
  else if (query.assignee === 'me') filter.assigneeId = auth.userId;
  else if (query.assignee) filter.assigneeId = query.assignee;
  if (query.q) {
    const rx = new RegExp(escapeRegex(query.q), 'i');
    filter.$or = [{ title: rx }, { description: rx }];
  }

  const sortField = query.sort.replace('-', '');
  const sort = { [sortField]: query.sort.startsWith('-') ? -1 : 1, _id: -1 };

  const [rows, total] = await Promise.all([
    Ticket.find(filter).select('-statusHistory').sort(sort).skip(p.skip).limit(p.limit),
    Ticket.countDocuments(filter),
  ]);
  return { data: await withPeople(rows.map((r) => r.toJSON())), meta: pageMeta(p, total) };
}

/** 404 for: unknown id, another tenant's ticket (plugin), or another customer's ticket (ownership). */
export async function getTicketDoc(auth, id) {
  const ticket = await Ticket.findOne({ _id: id, ...ownershipFilter(auth) });
  if (!ticket) throw notFound('Ticket');
  return ticket;
}

export async function getTicket(auth, id) {
  const [ticket] = await withPeople([(await getTicketDoc(auth, id)).toJSON()]);
  return ticket;
}

export async function updateTicket(auth, id, changes) {
  const { status, ...fields } = changes;
  const ticket = await getTicketDoc(auth, id);

  if (fields.assigneeId !== undefined && fields.assigneeId !== null) await assertAssignable(fields.assigneeId);

  const before = { title: ticket.title, priority: ticket.priority, assigneeId: ticket.assigneeId };
  for (const [k, v] of Object.entries(fields)) ticket[k] = v;
  if (Object.keys(fields).length) await ticket.save();

  // a status change in a PATCH goes through the same workflow rules
  if (status && status !== ticket.status) return changeStatus(auth, id, status);

  const json = ticket.toJSON();
  await afterWrite(auth, ticket, 'ticket:updated', { ticket: json, changes: fields, before }, null);
  return json;
}

export async function changeStatus(auth, id, to) {
  const ticket = await getTicketDoc(auth, id);
  const from = ticket.status;

  if (!canTransition(from, to)) {
    throw conflict(
      `Invalid status transition ${from} -> ${to}`,
      { from, to, allowed: STATUS_TRANSITIONS[from] },
      'INVALID_STATUS_TRANSITION'
    );
  }

  const set = { status: to };
  if (to === 'resolved') set.resolvedAt = new Date();
  if (to === 'closed') set.closedAt = new Date();

  // optimistic concurrency: only succeeds if nobody changed the status in between
  const updated = await Ticket.findOneAndUpdate(
    { _id: id, status: from },
    { $set: set, $push: { statusHistory: { from, to, by: auth.userId, at: new Date() } } },
    { new: true }
  );
  if (!updated) throw conflict('Ticket status was changed by someone else, reload and retry', { from }, 'STALE_STATUS');

  const json = updated.toJSON();
  const event = buildEvent({
    type: EVENT_TYPES.TICKET_STATUS_CHANGED,
    tenantId: auth.tenantId,
    ticketId: updated._id,
    payload: {
      ticketNumber: updated.ticketNumber,
      title: updated.title,
      from,
      to,
      customerId: String(updated.customerId),
      assigneeId: updated.assigneeId ? String(updated.assigneeId) : null,
      actorId: auth.userId,
      actorRole: auth.role,
      ...(await customerInfo(updated.customerId)),
    },
  });
  await afterWrite(auth, updated, 'ticket:updated', { ticket: json, change: { status: { from, to } }, eventId: event.eventId }, event);
  return json;
}

export async function deleteTicket(auth, id) {
  const ticket = await Ticket.findOneAndDelete({ _id: id, ...ownershipFilter(auth) });
  if (!ticket) throw notFound('Ticket');
  await Comment.deleteMany({ ticketId: ticket._id });
  await afterWrite(auth, ticket, 'ticket:deleted', { ticketId: String(ticket._id), ticketNumber: ticket.ticketNumber }, null);
}

// ------------------------------- comments -------------------------------

export async function listComments(auth, ticketId, query) {
  await getTicketDoc(auth, ticketId); // 404 if not visible to the caller
  const p = paginate(query);
  const [rows, total] = await Promise.all([
    Comment.find({ ticketId }).sort({ createdAt: 1 }).skip(p.skip).limit(p.limit).populate('authorId', 'name role'),
    Comment.countDocuments({ ticketId }),
  ]);
  return { data: rows.map((r) => r.toJSON()), meta: pageMeta(p, total) };
}

export async function addComment(auth, ticketId, { body }) {
  const ticket = await getTicketDoc(auth, ticketId);
  if (ticket.status === 'closed') throw conflict('Cannot comment on a closed ticket', { status: 'closed' }, 'TICKET_CLOSED');

  const comment = await Comment.create({ ticketId: ticket._id, authorId: auth.userId, authorRole: auth.role, body });
  await Ticket.updateOne({ _id: ticket._id }, { $inc: { commentCount: 1 } });

  const json = { ...comment.toJSON(), author: { id: auth.userId, name: auth.name, role: auth.role } };
  const event = buildEvent({
    type: EVENT_TYPES.COMMENT_ADDED,
    tenantId: auth.tenantId,
    ticketId: ticket._id,
    payload: {
      ticketNumber: ticket.ticketNumber,
      title: ticket.title,
      commentId: String(comment._id),
      body: body.slice(0, 280),
      authorId: auth.userId,
      authorRole: auth.role,
      customerId: String(ticket.customerId),
      ...(await customerInfo(ticket.customerId)),
    },
  });
  await afterWrite(auth, ticket, 'comment:added', { ticketId: String(ticket._id), comment: json, eventId: event.eventId }, event);
  return json;
}

// ------------------------------- stats -------------------------------

/** Ticket counts per status (and per priority). The plugin prepends the tenant $match. */
export async function getStats(auth) {
  const match = auth.role === 'customer' ? { customerId: new mongoose.Types.ObjectId(auth.userId) } : {};
  const [byStatus, byPriority] = await Promise.all([
    Ticket.aggregate([{ $match: match }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Ticket.aggregate([{ $match: match }, { $group: { _id: '$priority', count: { $sum: 1 } } }]),
  ]);
  const status = { open: 0, in_progress: 0, resolved: 0, closed: 0 };
  for (const r of byStatus) status[r._id] = r.count;
  const priority = { low: 0, medium: 0, high: 0 };
  for (const r of byPriority) priority[r._id] = r.count;
  const total = Object.values(status).reduce((a, b) => a + b, 0);
  return { byStatus: status, byPriority: priority, total, generatedAt: new Date().toISOString() };
}

