'use client';
import { useQuery } from '@tanstack/react-query';
import { bff } from '@/lib/api-client';
import type { Comment, Paginated, Ticket } from '@/lib/types';

export function useTicket(id: string, initialData?: Ticket) {
  return useQuery({
    queryKey: ['ticket', id],
    queryFn: async () => (await bff<Ticket>(`/tickets/${id}`)).data,
    initialData,
  });
}

export function useComments(ticketId: string) {
  return useQuery({
    queryKey: ['comments', ticketId],
    queryFn: async () => (await bff<Paginated<Comment>>(`/tickets/${ticketId}/comments?limit=100`)).data.data,
  });
}
