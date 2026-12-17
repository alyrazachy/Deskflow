'use client';
/**
 * client boundary: live data (socket), optimistic status mutation with rollback, comment form.
 */
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { bff } from '@/lib/api-client';
import { ApiError } from '@/lib/errors';
import { NEXT_STATUS, STATUSES, STATUS_LABEL } from '@/lib/constants';
import { commentSchema } from '@/lib/schemas';
import type { Comment, Role, Ticket, TicketStatus } from '@/lib/types';
import { useComments, useTicket } from '@/hooks/useTicket';
import { useRealtime } from '@/components/RealtimeProvider';
import { StatusBadge, PriorityBadge } from '@/components/StatusBadge';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { TextArea } from '@/components/ui/Field';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatDate, timeAgo, cn } from '@/lib/utils';

function authorOf(c: Comment) {
  if (c.author) return c.author;
  return typeof c.authorId === 'object' ? c.authorId : { id: String(c.authorId), name: 'Unknown' };
}

export function TicketDetail({ initialTicket, role }: { initialTicket: Ticket; role: Role }) {
  const id = initialTicket.id;
  const qc = useQueryClient();
  const { joinTicket, leaveTicket } = useRealtime();
  const { data: ticket = initialTicket } = useTicket(id, initialTicket);
  const comments = useComments(id);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [commentError, setCommentError] = useState<string | null>(null);
  const isStaff = role !== 'customer';

  // join the ticket room for live comment / status events of this ticket
  useEffect(() => {
    joinTicket(id);
    return () => leaveTicket(id);
  }, [id, joinTicket, leaveTicket]);

  /* ---------- optimistic status change with rollback ---------- */
  const statusMutation = useMutation({
    mutationFn: async (status: TicketStatus) => (await bff<Ticket>(`/tickets/${id}`, { method: 'PATCH', body: { status } })).data,
    onMutate: async (status) => {
      setStatusError(null);
      await qc.cancelQueries({ queryKey: ['ticket', id] });
      const previous = qc.getQueryData<Ticket>(['ticket', id]);
      qc.setQueryData<Ticket>(['ticket', id], (old) => (old ? { ...old, status } : old)); // show the new status immediately
      return { previous };
    },
    onError: (err, status, ctx) => {
      if (ctx?.previous) qc.setQueryData(['ticket', id], ctx.previous); // roll back to the server state
      const allowed = (err instanceof ApiError && (err.details as { allowed?: TicketStatus[] } | undefined)?.allowed) || [];
      const hint = allowed.length ? ` Allowed next: ${allowed.map((s) => STATUS_LABEL[s]).join(', ')}.` : ' This ticket is closed.';
      setStatusError(err instanceof ApiError && err.status === 409 ? `Cannot move to "${STATUS_LABEL[status]}".${hint}` : (err as Error).message);
      toast.error('Status change rejected - changes rolled back');
    },
    onSuccess: (updated) => {
      qc.setQueryData<Ticket>(['ticket', id], (old) => ({ ...old, ...updated }));
      toast.success(`Status changed to ${STATUS_LABEL[updated.status]}`);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['tickets'] });
      qc.invalidateQueries({ queryKey: ['stats'] });
    },
  });

  /* ---------- comments ---------- */
  const [body, setBody] = useState('');
  const commentMutation = useMutation({
    mutationFn: async (text: string) => (await bff<Comment>(`/tickets/${id}/comments`, { method: 'POST', body: { body: text } })).data,
    onSuccess: () => {
      setBody('');
      qc.invalidateQueries({ queryKey: ['comments', id] });
      toast.success('Comment added');
    },
    onError: (err) => setCommentError((err as Error).message),
  });

  function onComment(e: FormEvent) {
    e.preventDefault();
    const parsed = commentSchema.safeParse({ body });
    if (!parsed.success) {
      setCommentError(parsed.error.issues[0].message);
      return;
    }
    setCommentError(null);
    commentMutation.mutate(parsed.data.body);
  }

  return (
    <div className="space-y-6">
      <Link href="/tickets" className="text-sm text-brand-600 hover:underline">
        ← All tickets
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">Ticket #{ticket.ticketNumber}</p>
          <h1 className="text-2xl font-semibold">{ticket.title}</h1>
        </div>
        <div className="flex items-center gap-3">
          <PriorityBadge priority={ticket.priority} />
          <span data-testid="ticket-status">
            <StatusBadge status={ticket.status} />
          </span>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Description</h2>
            <p className="whitespace-pre-wrap">{ticket.description}</p>
          </Card>

          <section aria-labelledby="comments-title" className="space-y-3">
            <h2 id="comments-title" className="text-lg font-semibold">
              Comments
            </h2>
            {comments.isPending ? (
              <Skeleton className="h-20" />
            ) : comments.data?.length ? (
              <ul className="space-y-3">
                {comments.data.map((c) => {
                  const a = authorOf(c);
                  return (
                    <li key={c.id}>
                      <Card className={cn('p-4', c.authorRole !== 'customer' && 'border-brand-200 dark:border-brand-500/30')}>
                        <p className="text-xs text-slate-500">
                          <span className="font-medium text-slate-700 dark:text-slate-200">{a.name}</span> · {c.authorRole} · {timeAgo(c.createdAt)}
                        </p>
                        <p className="mt-1 whitespace-pre-wrap text-sm">{c.body}</p>
                      </Card>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">No comments yet.</p>
            )}

            {ticket.status !== 'closed' && (
              <form onSubmit={onComment} className="space-y-2" aria-label="Add a comment" noValidate>
                <TextArea label="Add a comment" name="body" value={body} onChange={(e) => setBody(e.target.value)} error={commentError ?? undefined} />
                <Button type="submit" loading={commentMutation.isPending}>
                  Post comment
                </Button>
              </form>
            )}
          </section>
        </div>

        <aside className="space-y-6">
          <Card className="space-y-3 text-sm">
            <Row label="Customer" value={ticket.customer?.name ?? '-'} />
            <Row label="Assignee" value={ticket.assignee?.name ?? 'Unassigned'} />
            <Row label="Created" value={formatDate(ticket.createdAt)} />
            <Row label="Updated" value={formatDate(ticket.updatedAt)} />
          </Card>

          {/* role-based UI; the API enforces it too (customers get 403) */}
          {isStaff && (
            <Card>
              <h2 className="mb-1 text-sm font-semibold">Change status</h2>
              <p className="mb-3 text-xs text-slate-500">
                Workflow: Open → In progress → Resolved → Closed.
                {NEXT_STATUS[ticket.status].length > 0 && ` Next: ${NEXT_STATUS[ticket.status].map((s) => STATUS_LABEL[s]).join(', ')}.`}
              </p>
              <div className="grid grid-cols-2 gap-2" role="group" aria-label="Ticket status">
                {STATUSES.map((s) => (
                  <Button
                    key={s}
                    variant={s === ticket.status ? 'primary' : 'secondary'}
                    aria-pressed={s === ticket.status}
                    disabled={s === ticket.status || statusMutation.isPending}
                    onClick={() => statusMutation.mutate(s)}
                  >
                    {STATUS_LABEL[s]}
                  </Button>
                ))}
              </div>
              {statusError && (
                <div data-testid="status-error">
                  <Alert className="mt-3">{statusError}</Alert>
                </div>
              )}
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-slate-500">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
}
