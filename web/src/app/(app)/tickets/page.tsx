import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { TicketsClient } from './TicketsClient';

export const metadata: Metadata = { title: 'Tickets' };

/**
 * Tickets - the page itself is a Server Component that only checks the session (ƒ);
 * the list is fetched in the browser with TanStack Query because it is highly interactive
 * (filters, search, pagination) and must update live from socket events.
 */
export default async function TicketsPage() {
  const session = await getSession();
  if (!session) redirect('/login');
  return <TicketsClient role={session.user.role} />;
}
