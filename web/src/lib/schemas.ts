import { z } from 'zod';

/* Client-side validation. Rules mirror the API's zod schemas so users get instant,
 * field-level feedback; the API still validates everything again. */

export const loginSchema = z.object({
  email: z.string().trim().min(1, 'Email is required').email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const registerSchema = z.object({
  companyName: z.string().trim().min(2, 'Company name must be at least 2 characters').max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/, '3-40 characters: lowercase letters, digits and dashes'),
  name: z.string().trim().min(2, 'Your name must be at least 2 characters').max(120),
  email: z.string().trim().min(1, 'Email is required').email('Invalid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Za-z]/, 'Password must contain a letter')
    .regex(/\d/, 'Password must contain a digit'),
});

export const ticketSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(200),
  description: z.string().trim().min(5, 'Description must be at least 5 characters').max(5000),
  priority: z.enum(['low', 'medium', 'high'], { message: 'Choose a priority' }),
  customerId: z
    .string()
    .regex(/^[a-f\d]{24}$/i, 'Choose a customer')
    .optional()
    .or(z.literal('').transform(() => undefined)),
});

export const commentSchema = z.object({
  body: z.string().trim().min(1, 'Write a comment first').max(5000),
});

export type FieldErrors = Partial<Record<string, string[]>>;

/** zod error -> { field: [messages] } */
export function fieldErrors(error: z.ZodError): FieldErrors {
  return error.flatten().fieldErrors as FieldErrors;
}
