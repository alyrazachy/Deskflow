import 'server-only';
import { z } from 'zod';

/**
 * Server-side schemas for the Route Handlers (A4).
 * The client schemas in schemas.ts are for UX; these are the security boundary:
 *  - .strict(): unknown keys (role, tenantId, isVerified ...) are rejected -> no mass assignment
 *  - z.string(): objects such as { "$ne": null } are rejected -> no NoSQL operator injection
 *  - max lengths: no multi-megabyte strings forwarded to the API
 */
const email = z.string().trim().toLowerCase().email('Invalid email address').max(254);

export const loginBody = z
  .object({
    email,
    password: z.string().min(1, 'Password is required').max(128),
    tenantSlug: z.string().trim().toLowerCase().max(40).optional(),
  })
  .strict();

export const registerBody = z
  .object({
    companyName: z.string().trim().min(2).max(120),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/, '3-40 characters: lowercase letters, digits and dashes'),
    name: z.string().trim().min(2).max(120),
    email,
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128)
      .regex(/[A-Za-z]/, 'Password must contain a letter')
      .regex(/\d/, 'Password must contain a digit'),
  })
  .strict();
