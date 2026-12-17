import type { TicketStatus } from '@/lib/types';
import { StatusBadge } from './StatusBadge';
import { Card } from './ui/Card';

export function StatCard({ status, value, total }: { status: TicketStatus; value: number; total: number }) {
  const pct = total ? Math.round((value / total) * 100) : 0;
  return (
    <Card className="flex flex-col gap-3" aria-label={`${status} tickets`}>
      <StatusBadge status={status} className="self-start" />
      <p className="text-3xl font-semibold tabular-nums" data-testid={`stat-${status}`}>
        {value}
      </p>
      <p className="text-xs text-slate-500 dark:text-slate-400">{pct}% of all tickets</p>
    </Card>
  );
}
