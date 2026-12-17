import { STATUS_LABEL } from '@/lib/constants';
import type { TicketPriority, TicketStatus } from '@/lib/types';
import { cn } from '@/lib/utils';

const statusStyle: Record<TicketStatus, string> = {
  open: 'bg-sky-100 text-sky-800 ring-sky-600/20 dark:bg-sky-500/15 dark:text-sky-300',
  in_progress: 'bg-amber-100 text-amber-900 ring-amber-600/20 dark:bg-amber-500/15 dark:text-amber-300',
  resolved: 'bg-emerald-100 text-emerald-800 ring-emerald-600/20 dark:bg-emerald-500/15 dark:text-emerald-300',
  closed: 'bg-slate-200 text-slate-700 ring-slate-500/20 dark:bg-slate-500/20 dark:text-slate-300',
};

const priorityStyle: Record<TicketPriority, string> = {
  low: 'text-slate-600 dark:text-slate-400',
  medium: 'text-amber-700 dark:text-amber-300',
  high: 'text-red-700 dark:text-red-400 font-semibold',
};

export function StatusBadge({ status, className }: { status: TicketStatus; className?: string }) {
  return (
    <span
      data-status={status}
      className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset', statusStyle[status], className)}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: TicketPriority }) {
  return (
    <span data-priority={priority} className={cn('text-xs uppercase tracking-wide', priorityStyle[priority])}>
      {priority}
    </span>
  );
}
