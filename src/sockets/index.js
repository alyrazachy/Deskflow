import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { verifyAccessToken } from '../utils/tokens.js';
import { runWithTenant } from '../context/tenantContext.js';
import { User } from '../models/index.js';
import { setIo, rooms } from './emitter.js';
import * as ticketService from '../services/ticket.service.js';

const OBJECT_ID = /^[a-f\d]{24}$/i;
const isStaffRole = (role) => role === 'admin' || role === 'agent';

/* ------------------------------------------------------------------ *
 * Presence: online agents/admins per tenant.
 * tenantId -> Map<userId, { id, name, role, sockets, since }>
 * (single instance; with several API instances this would live in Redis
 *  and Socket.IO would use the Redis adapter)
 * ------------------------------------------------------------------ */
const presence = new Map();

function onlineAgents(tenantId) {
  return [...(presence.get(tenantId)?.values() ?? [])].map(({ id, name, role, since }) => ({ id, name, role, since }));
}

function addPresence(auth) {
  if (!isStaffRole(auth.role)) return false;
  if (!presence.has(auth.tenantId)) presence.set(auth.tenantId, new Map());
  const map = presence.get(auth.tenantId);
  const entry = map.get(auth.userId);
  if (entry) {
    entry.sockets += 1;
    return false; // already online on another tab
  }
  map.set(auth.userId, { id: auth.userId, name: auth.name, role: auth.role, sockets: 1, since: new Date().toISOString() });
  return true;
}

function removePresence(auth) {
  const map = presence.get(auth.tenantId);
  const entry = map?.get(auth.userId);
  if (!entry) return false;
  entry.sockets -= 1;
  if (entry.sockets > 0) return false;
  map.delete(auth.userId);
  if (!map.size) presence.delete(auth.tenantId);
  return true;
}

function toAckError(err) {
  return { ok: false, error: { status: err.status || 500, code: err.code || 'INTERNAL_ERROR', message: err.message } };
}

export function createSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(',') },
    pingInterval: 10_000,
    pingTimeout: 5_000,
  });
  setIo(io);

  /* ---------- 1. authenticate EVERY connection during the handshake ---------- */
  io.use(async (socket, next) => {
    const raw =
      socket.handshake.auth?.token ||
      socket.handshake.query?.token ||
      (socket.handshake.headers.authorization || '').replace(/^Bearer /, '');
    let claims;
    try {
      claims = verifyAccessToken(raw, { allowSocket: true });
    } catch (err) {
      const e = new Error('unauthorized');
      e.data = { code: err.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN', message: 'A valid access token is required' };
      logger.warn({ socketId: socket.id, reason: err.message }, 'socket handshake rejected');
      return next(e);
    }
    try {
      const user = await runWithTenant(claims, () => User.findById(claims.userId).lean());
      if (!user || !user.isActive) {
        const e = new Error('unauthorized');
        e.data = { code: 'USER_INACTIVE', message: 'User no longer active' };
        return next(e);
      }
      socket.data.auth = { ...claims, role: user.role, name: user.name };
      return next();
    } catch (err) {
      return next(err);
    }
  });

  io.on('connection', (socket) => {
    const auth = socket.data.auth;
    const log = logger.child({ socketId: socket.id, tenantId: auth.tenantId, userId: auth.userId, role: auth.role });

    /* ---------- 2. base rooms ---------- */
    socket.join(rooms.tenant(auth.tenantId));
    socket.join(rooms.user(auth.userId));
    if (isStaffRole(auth.role)) socket.join(rooms.staff(auth.tenantId));
    log.info('socket connected');

    if (addPresence(auth)) {
      io.to(rooms.tenant(auth.tenantId)).emit('presence:agents', { agents: onlineAgents(auth.tenantId) });
    }

    /** Register a handler that runs inside the tenant context and answers through the ack. */
    const handle = (event, fn) => {
      socket.on(event, (payload, maybeAck) => {
        const ack = typeof maybeAck === 'function' ? maybeAck : typeof payload === 'function' ? payload : () => {};
        const data = typeof payload === 'function' || payload == null ? {} : payload;
        runWithTenant(auth, () => fn(data))
          .then((result) => ack({ ok: true, ...result }))
          .catch((err) => {
            log.warn({ event, err: err.message }, 'socket handler error');
            ack(toAckError(err));
          });
      });
    };

    /** Join ticket:<id> only after the same ownership check as the REST API. */
    async function joinTicket(ticketId) {
      if (!OBJECT_ID.test(String(ticketId))) {
        const e = new Error('Invalid ticket id');
        e.status = 400;
        e.code = 'BAD_REQUEST';
        throw e;
      }
      const ticket = await ticketService.getTicket(auth, ticketId); // 404 for other tenants / other customers
      socket.join(rooms.ticket(ticketId));
      return ticket;
    }

    /* ---------- 3. open / leave a ticket ---------- */
    handle('ticket:join', async ({ ticketId }) => {
      const ticket = await joinTicket(ticketId);
      const comments = await ticketService.listComments(auth, ticketId, { page: 1, limit: 50 });
      return { ticket, comments: comments.data };
    });

    handle('ticket:leave', async ({ ticketId }) => {
      socket.leave(rooms.ticket(ticketId));
      return { ticketId };
    });

    /* ---------- 4. typing indicator (only inside a ticket room you joined) ---------- */
    handle('ticket:typing', async ({ ticketId, isTyping = true }) => {
      const room = rooms.ticket(ticketId);
      if (!socket.rooms.has(room)) {
        const e = new Error('Join the ticket before sending typing events');
        e.status = 403;
        e.code = 'NOT_IN_TICKET_ROOM';
        throw e;
      }
      socket.to(room).emit('ticket:typing', {
        ticketId,
        user: { id: auth.userId, name: auth.name, role: auth.role },
        isTyping: Boolean(isTyping),
        at: new Date().toISOString(),
      });
      return {};
    });

    /* ---------- 5. presence ---------- */
    handle('presence:list', async () => ({ agents: onlineAgents(auth.tenantId) }));

    /* ---------- 6. re-sync after a network drop or server restart ----------
     * Room membership lives in server memory and is lost on restart. On EVERY connect
     * the client emits sync:state with the tickets it had open; we re-join those rooms
     * (re-checking ownership) and answer with a fresh snapshot in the acknowledgement. */
    handle('sync:state', async ({ ticketIds = [] } = {}) => {
      const joined = [];
      const rejected = [];
      for (const id of [...new Set(Array.isArray(ticketIds) ? ticketIds : [])].slice(0, 50)) {
        try {
          await joinTicket(id);
          joined.push(String(id));
        } catch {
          rejected.push(String(id));
        }
      }
      const [tickets, stats] = await Promise.all([
        ticketService.listTickets(auth, { page: 1, limit: 20, sort: '-updatedAt' }),
        ticketService.getStats(auth),
      ]);
      return {
        snapshot: {
          user: { id: auth.userId, name: auth.name, role: auth.role, tenantId: auth.tenantId },
          rooms: [...socket.rooms].filter((r) => r !== socket.id),
          joinedTickets: joined,
          rejectedTickets: rejected,
          onlineAgents: onlineAgents(auth.tenantId),
          tickets: tickets.data,
          stats,
          serverTime: new Date().toISOString(),
        },
      };
    });

    socket.on('disconnect', (reason) => {
      log.info({ reason }, 'socket disconnected');
      if (removePresence(auth)) {
        io.to(rooms.tenant(auth.tenantId)).emit('presence:agents', { agents: onlineAgents(auth.tenantId) });
      }
    });
  });

  return io;
}
