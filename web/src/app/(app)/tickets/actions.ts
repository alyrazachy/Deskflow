'use server';
/**
 * Server Action: create a ticket. Runs on the Next.js server, so the httpOnly access token
 * is attached server-side and never reaches the browser. Input is validated with zod here
 * (the client also validates for instant feedback, but the server never trusts it).
 */
import { revalidatePath } from 'next/cache';
import { apiFetch } from '@/lib/api-server';
import { ApiError } from '@/lib/errors';
import { ticketSchema, fieldErrors, type FieldErrors } from '@/lib/schemas';
import type { Ticket } from '@/lib/types';

export interface CreateTicketState {
  ok: boolean;
  message?: string;
  fieldErrors?: FieldErrors;
  ticket?: Pick<Ticket, 'id' | 'ticketNumber' | 'title'>;
  submittedAt?: number;
}

export async function createTicketAction(_prev: CreateTicketState, formData: FormData): Promise<CreateTicketState> {
  const parsed = ticketSchema.safeParse({
    title: formData.get('title'),
    description: formData.get('description'),
    priority: formData.get('priority'),
    customerId: formData.get('customerId') ?? undefined,
  });
  if (!parsed.success) {
    return { ok: false, message: 'Please fix the highlighted fields', fieldErrors: fieldErrors(parsed.error), submittedAt: Date.now() };
  }
  try {
    const ticket = await apiFetch<Ticket>('/tickets', { method: 'POST', body: parsed.data });
    revalidatePath('/dashboard');
    return { ok: true, ticket: { id: ticket.id, ticketNumber: ticket.ticketNumber, title: ticket.title }, submittedAt: Date.now() };
  } catch (err) {
    if (err instanceof ApiError) {
      const details = err.details as { field?: string } | undefined;
      return {
        ok: false,
        message: err.message,
        fieldErrors: details?.field ? { [details.field]: [err.message] } : undefined,
        submittedAt: Date.now(),
      };
    }
    return { ok: false, message: 'Unexpected error - please try again', submittedAt: Date.now() };
  }
}
