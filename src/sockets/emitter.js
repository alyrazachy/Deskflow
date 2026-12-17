/**
 * Thin bridge between the service layer and Socket.IO so services can emit
 * without importing the server. When io is not set (seed script, tests) emits are no-ops.
 *
 * Room naming:
 *   tenant:<tenantId>          every socket of the tenant (presence)
 *   tenant:<tenantId>:staff    admins + agents of the tenant
 *   user:<userId>              all sockets of one user
 *   ticket:<ticketId>          sockets that opened the ticket (ownership-checked)
 */
let io = null;

export const rooms = {
  tenant: (tenantId) => `tenant:${tenantId}`,
  staff: (tenantId) => `tenant:${tenantId}:staff`,
  user: (userId) => `user:${userId}`,
  ticket: (ticketId) => `ticket:${ticketId}`,
};

export function setIo(instance) {
  io = instance;
}

export function getIo() {
  return io;
}

/**
 * Ticket events go to: the tenant's staff, the ticket's customer and the ticket room.
 * Socket.IO de-duplicates sockets that are in several of these rooms.
 * Customers of the same tenant who do not own the ticket, and every other tenant, receive nothing.
 */
export function emitTicketEvent(eventName, ticket, data) {
  if (!io) return;
  const tenantId = String(ticket.tenantId);
  io.to(rooms.staff(tenantId))
    .to(rooms.user(String(ticket.customerId)))
    .to(rooms.ticket(String(ticket._id ?? ticket.id)))
    .emit(eventName, data);
}
