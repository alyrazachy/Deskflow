export type Role = 'admin' | 'agent' | 'customer';
export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';
export type TicketPriority = 'low' | 'medium' | 'high';

export interface SessionUser {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  role: Role;
}

export interface Session {
  user: SessionUser;
  tenant: { id: string; name: string; slug: string; plan?: string };
}

export interface PersonRef {
  id: string;
  name: string;
  role?: Role;
}

export interface Ticket {
  id: string;
  tenantId: string;
  ticketNumber: number;
  title: string;
  description: string;
  priority: TicketPriority;
  status: TicketStatus;
  customerId: string;
  assigneeId: string | null;
  customer?: PersonRef | null;
  assignee?: PersonRef | null;
  commentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Comment {
  id: string;
  ticketId: string;
  body: string;
  authorRole: Role;
  authorId: string | (PersonRef & { _id?: string });
  author?: PersonRef;
  createdAt: string;
}

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface Paginated<T> {
  data: T[];
  meta: PageMeta;
}

export interface Stats {
  byStatus: Record<TicketStatus, number>;
  byPriority: Record<TicketPriority, number>;
  total: number;
}

export interface UserRow {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  lastLoginAt?: string;
}

export interface Plan {
  id: string;
  name: string;
  priceMonthly: number;
  currency: string;
  description: string;
  features: string[];
  highlighted: boolean;
}

/** The API's single error format. */
export interface ApiErrorBody {
  error: {
    status: number;
    code: string;
    message: string;
    details?: unknown;
    correlationId?: string;
  };
}
