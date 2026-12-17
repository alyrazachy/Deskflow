import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { apiFetch } from '@/lib/api-server';
import { ApiError } from '@/lib/errors';
import type { Ticket } from '@/lib/types';
import { TicketDetail } from './TicketDetail';

export const metadata: Metadata = { title: 'Ticket' };

/**
 * Ticket detail - SSR (ƒ): the ticket is fetched on the server so the first paint already
 * has the content, and notFound() can return a real 404 for unknown / foreign tickets.
 * The interactive part (comments, optimistic status change, live updates) is a client
 * component that starts from this server data (TanStack Query initialData).
 */
export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f\d]{24}$/i.test(id)) notFound();

  const session = await getSession();
  if (!session) redirect('/login');

  let ticket: Ticket;
  try {
    ticket = await apiFetch<Ticket>(`/tickets/${id}`);
  } catch (err) {
    // another tenant's ticket, another customer's ticket or a deleted one: all simply "not found"
    if (err instanceof ApiError && err.status === 404) notFound();
    throw err;
  }

  return <TicketDetail initialTicket={ticket} role={session.user.role} />;
}
