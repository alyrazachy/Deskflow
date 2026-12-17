import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { apiFetch } from '@/lib/api-server';
import { STATUSES } from '@/lib/constants';
import type { Paginated, Stats, Ticket } from '@/lib/types';
import { StatCard } from '@/components/StatCard';
import { StatusBadge, PriorityBadge } from '@/components/StatusBadge';
import { Card } from '@/components/ui/Card';
import { timeAgo } from '@/lib/utils';

export const metadata: Metadata = { title: 'Dashboard' };

/**
 * Dashboard - Server-Side Rendering (SSR, ƒ): personalised, per-tenant numbers that must be
 * fresh on every request, fetched on the server with the user's token (no client JS needed).
 */
export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const session = await getSession();
  if (!session) redirect('/login');

  const [stats, recent] = await Promise.all([
    apiFetch<Stats>('/stats'),
    apiFetch<Paginated<Ticket>>('/tickets?limit=5&sort=-createdAt'),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Welcome back, {session.user.name.split(' ')[0]}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {session.user.role === 'customer' ? 'Your tickets' : `All tickets of ${session.tenant.name}`} · {stats.total} in total
        </p>
      </div>

      <section aria-labelledby="stats-title">
        <h2 id="stats-title" className="sr-only">
          Tickets per status
        </h2>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {STATUSES.map((s) => (
            <StatCard key={s} status={s} value={stats.byStatus[s] ?? 0} total={stats.total} />
          ))}
        </div>
      </section>

      <section aria-labelledby="recent-title">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="recent-title" className="text-lg font-semibold">
            Most recent tickets
          </h2>
          <Link href="/tickets" className="text-sm font-medium text-brand-600 hover:underline">
            View all →
          </Link>
        </div>
        <Card className="p-0">
          {recent.data.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">No tickets yet.</p>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {recent.data.map((t) => (
                <li key={t.id}>
                  <Link href={`/tickets/${t.id}`} className="flex items-center gap-4 px-5 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/60">
                    <span className="w-12 text-sm text-slate-500 tabular-nums">#{t.ticketNumber}</span>
                    <span className="flex-1 truncate font-medium">{t.title}</span>
                    <PriorityBadge priority={t.priority} />
                    <StatusBadge status={t.status} />
                    <span className="hidden w-24 text-right text-xs text-slate-500 sm:block">{timeAgo(t.createdAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>
    </div>
  );
}
