import { z } from 'zod';
import { email, password, paginationQuery } from './common.js';

export const createUserSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email,
  password,
  role: z.enum(['admin', 'agent', 'customer']),
});

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    role: z.enum(['admin', 'agent', 'customer']).optional(),
    isActive: z.boolean().optional(),
    password: password.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Provide at least one field to update' });

export const roleSchema = z.object({ role: z.enum(['admin', 'agent', 'customer']) });

export const listUsersQuery = z.object({
  ...paginationQuery,
  role: z.enum(['admin', 'agent', 'customer']).optional(),
});
