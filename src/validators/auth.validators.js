import { z } from 'zod';
import { email, password } from './common.js';

export const registerSchema = z.object({
  companyName: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/, 'Slug: 3-40 chars, lowercase letters, digits and dashes'),
  name: z.string().trim().min(2).max(120),
  email,
  password,
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Password is required').max(128),
  // optional: only needed if the same email exists in several tenants
  tenantSlug: z.string().trim().toLowerCase().optional(),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(20, 'refreshToken is required'),
});
