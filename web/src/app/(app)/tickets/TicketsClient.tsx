'use client';
// client boundary: filter/search/pagination state + TanStack Query + live socket invalidation
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useTickets, type TicketFilters } from '@/hooks/useTickets';
import { PRIORITIES, STATUSES, STATUS_LABEL } from '@/lib/constants';
import type { Role } from '@/lib/types';
import { StatusBadge, PriorityBadge } from '@/components/StatusBadge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { Alert } from '@/components/ui/Alert';
import { timeAgo } from '@/lib/utils';
import { NewTicketForm } from './NewTicketForm';

function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

const select =
  'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';

export function TicketsClient({ role }: { role: Role }) {
  const [status, setStatus] = useState<TicketFilters['status']>('');
  const [priority, setPriority] = useState<TicketFilters['priority']>('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [showForm, setShowForm] = useState(false);
  const q = useDebounced(search);

  useEffect(() => setPage(1), [status, priority, q]);

  const { data, isPending, isError, error, isFetching } = useTickets({ status, priority, q, page, limit: 10 });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Tickets</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {role === 'customer' ? 'Tickets you opened' : 'All tickets of your company'}
            {data?.cache && (
              <span className="ml-2 rounded bg-slate-200 px-1.5 py-0.5 font-mono text-[10px] dark:bg-slate-800" title="Redis cache on the API">
                X-Cache: {data.cache}
              </span>
            )}
          </p>
        </div>
        <Button onClick={() => setShowForm((s) => !s)} aria-expanded={showForm} aria-controls="new-ticket">
          {showForm ? 'Close' : 'New ticket'}
        </Button>
      </div>

      {showForm && (
        <Card id="new-ticket">
          <NewTicketForm role={role} onCreated={() => setShowForm(false)} />
        </Card>
      )}

      <div className="flex flex-wrap gap-3" role="search">
        <label className="sr-only" htmlFor="search">
          Search tickets
        </label>
        <input
          id="search"
          type="search"
          placeholder="Search title or description…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={`${select} min-w-60 flex-1`}
        />
        <label className="sr-only" htmlFor="status-filter">
          Filter by status
        </label>
        <select id="status-filter" className={select} value={status} onChange={(e) => setStatus(e.target.value as TicketFilters['status'])}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <label className="sr-only" htmlFor="priority-filter">
          Filter by priority
        </label>
        <select id="priority-filter" className={select} value={priority} onChange={(e) => setPriority(e.target.value as TicketFilters['priority'])}>
          <option value="">All priorities</option>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p[0].toUpperCase() + p.slice(1)}
            </option>
          ))}
        </select>
      </div>

      {isError && <Alert>{(error as Error).message}</Alert>}

      <Card className="overflow-hidden p-0">
        {isPending ? (
          <div className="p-5">
            <TableSkeleton rows={6} />
          </div>
        ) : data && data.data.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">No tickets match your filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm" aria-busy={isFetching}>
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">#</th>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Priority</th>
                  {role !== 'customer' && <th className="hidden px-4 py-3 md:table-cell">Customer</th>}
                  <th className="hidden px-4 py-3 md:table-cell">Assignee</th>
                  <th className="hidden px-4 py-3 sm:table-cell">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800" data-testid="ticket-rows">
                {data?.data.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="px-4 py-3 tabular-nums text-slate-500">{t.ticketNumber}</td>
                    <td className="max-w-80 truncate px-4 py-3 font-medium">
                      <Link href={`/tickets/${t.id}`} className="hover:text-brand-600 hover:underline">
                        {t.title}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={t.status} />
                    </td>
                    <td className="px-4 py-3">
                      <PriorityBadge priority={t.priority} />
                    </td>
                    {role !== 'customer' && <td className="hidden px-4 py-3 md:table-cell">{t.customer?.name ?? '-'}</td>}
                    <td className="hidden px-4 py-3 md:table-cell">{t.assignee?.name ?? <span className="text-slate-400">Unassigned</span>}</td>
                    <td className="hidden px-4 py-3 text-slate-500 sm:table-cell">{timeAgo(t.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {data && data.meta.totalPages > 1 && (
        <nav className="flex items-center justify-between text-sm" aria-label="Pagination">
          <span className="text-slate-600 dark:text-slate-400">
            Page {data.meta.page} of {data.meta.totalPages} · {data.meta.total} tickets
          </span>
          <div className="flex gap-2">
            <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <Button variant="secondary" disabled={page >= data.meta.totalPages} onClick={() => setPage((p) => p + 1)}>
              Next
            </Button>
          </div>
        </nav>
      )}
    </div>
  );
}
