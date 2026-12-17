'use client';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { bff, toQueryString } from '@/lib/api-client';
import type { Paginated, Ticket, TicketPriority, TicketStatus } from '@/lib/types';

export interface TicketFilters {
  status?: TicketStatus | '';
  priority?: TicketPriority | '';
  q?: string;
  page?: number;
  limit?: number;
}

export const ticketsKey = (f: TicketFilters) => ['tickets', f] as const;

/** Client-side data fetching for /tickets (filters, search, pagination). */
export function useTickets(filters: TicketFilters) {
  return useQuery({
    queryKey: ticketsKey(filters),
    queryFn: async () => {
      const { data, cache } = await bff<Paginated<Ticket>>(
        `/tickets${toQueryString({
          status: filters.status,
          priority: filters.priority,
          q: filters.q?.trim(),
          page: filters.page ?? 1,
          limit: filters.limit ?? 10,
        })}`
      );
      return { ...data, cache };
    },
    placeholderData: keepPreviousData, // keep the old page visible while the next one loads
  });
}
