import { z } from 'zod';
import { objectId, paginationQuery } from './common.js';

const priority = z.enum(['low', 'medium', 'high']);
const status = z.enum(['open', 'in_progress', 'resolved', 'closed']);

// NOTE: unknown keys (e.g. a "tenantId" smuggled into the body) are stripped by zod.
export const createTicketSchema = z.object({
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().min(5).max(5000),
  priority: priority.default('medium'),
  customerId: objectId.optional(), // staff may open a ticket on behalf of a customer
  assigneeId: objectId.optional(),
});

export const updateTicketSchema = z
  .object({
    title: z.string().trim().min(3).max(200).optional(),
    description: z.string().trim().min(5).max(5000).optional(),
    priority: priority.optional(),
    assigneeId: objectId.nullable().optional(),
    status: status.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Provide at least one field to update' });

export const statusSchema = z.object({ status });

export const listTicketsQuery = z.object({
  ...paginationQuery,
  status: status.optional(),
  priority: priority.optional(),
  // an agent/admin id, "me" or "unassigned"
  assignee: z.union([objectId, z.literal('me'), z.literal('unassigned')]).optional(),
  // free-text search in title and description
  q: z.string().trim().max(100).optional().transform((v) => (v ? v : undefined)),
  sort: z.enum(['createdAt', '-createdAt', 'updatedAt', '-updatedAt', 'priority', '-priority']).default('-createdAt'),
});

export const createCommentSchema = z.object({
  body: z.string().trim().min(1).max(5000),
});

export const listCommentsQuery = z.object({ ...paginationQuery });

export const auditQuery = z.object({
  ...paginationQuery,
  type: z.enum(['ticket.created', 'ticket.status_changed', 'comment.added']).optional(),
  ticketId: objectId.optional(),
});
