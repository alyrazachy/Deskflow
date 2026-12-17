import type { TicketPriority, TicketStatus } from './types';

export const ACCESS_COOKIE = 'df_access';
export const REFRESH_COOKIE = 'df_refresh';

export const STATUSES: TicketStatus[] = ['open', 'in_progress', 'resolved', 'closed'];
export const PRIORITIES: TicketPriority[] = ['low', 'medium', 'high'];

export const STATUS_LABEL: Record<TicketStatus, string> = {
  open: 'Open',
  in_progress: 'In progress',
  resolved: 'Resolved',
  closed: 'Closed',
};

/** Mirrors the backend workflow - only used for hints; the API is the source of truth. */
export const NEXT_STATUS: Record<TicketStatus, TicketStatus[]> = {
  open: ['in_progress'],
  in_progress: ['resolved'],
  resolved: ['closed'],
  closed: [],
};
