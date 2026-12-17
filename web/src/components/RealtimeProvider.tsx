'use client';
/**
 * client boundary: owns the Socket.IO connection (a browser-only, long-lived resource).
 *
 * Live updates: the API emits ticket:created / ticket:updated / comment:added to the right
 * rooms of the tenant. We react by updating / invalidating TanStack Query caches, so the
 * ticket list and the ticket detail page refresh without a page reload.
 * The handshake uses a 2-minute socket-only token fetched from our server; the real tokens
 * stay in httpOnly cookies. On every (re)connect we send sync:state to rejoin ticket rooms.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { io, type Socket } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { STATUS_LABEL } from '@/lib/constants';
import type { Ticket } from '@/lib/types';

interface RealtimeCtx {
  connected: boolean;
  joinTicket: (id: string) => void;
  leaveTicket: (id: string) => void;
}

const Ctx = createContext<RealtimeCtx>({ connected: false, joinTicket: () => {}, leaveTicket: () => {} });
export const useRealtime = () => useContext(Ctx);

type TicketEvent = { ticket: Ticket & { statusHistory?: { by?: string }[]; createdBy?: string }; change?: { status?: { from: string; to: string } } };

export function RealtimeProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const qc = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  pathRef.current = pathname;
  const socketRef = useRef<Socket | null>(null);
  const joined = useRef(new Set<string>());
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SOCKET_URL ?? 'http://localhost:3000';
    let firstConnect = true;
    const socket = io(url, {
      transports: ['websocket'],
      reconnectionDelay: 500,
      reconnectionDelayMax: 4000,
      auth: (cb) => {
        fetch('/api/auth/socket-token', { method: 'POST' })
          .then((r) => r.json())
          .then((j) => cb({ token: j?.socketToken }))
          .catch(() => cb({}));
      },
    });
    socketRef.current = socket;

    const refreshDashboard = () => {
      if (pathRef.current === '/dashboard') router.refresh(); // SSR page: re-render on the server
    };

    socket.on('connect', () => {
      setConnected(true);
      socket.emit('sync:state', { ticketIds: [...joined.current] }, () => {
        if (!firstConnect) qc.invalidateQueries(); // we may have missed events while offline
        firstConnect = false;
      });
    });
    socket.on('disconnect', () => setConnected(false));

    socket.on('ticket:created', ({ ticket }: TicketEvent) => {
      qc.invalidateQueries({ queryKey: ['tickets'] });
      qc.invalidateQueries({ queryKey: ['stats'] });
      refreshDashboard();
      if (ticket.createdBy !== userId) toast.info(`New ticket #${ticket.ticketNumber}: ${ticket.title}`);
    });

    socket.on('ticket:updated', ({ ticket, change }: TicketEvent) => {
      qc.setQueryData<Ticket>(['ticket', ticket.id], (old) =>
        old ? { ...old, ...ticket, customer: old.customer, assignee: old.assigneeId === ticket.assigneeId ? old.assignee : null } : old
      );
      qc.invalidateQueries({ queryKey: ['ticket', ticket.id] });
      qc.invalidateQueries({ queryKey: ['tickets'] });
      qc.invalidateQueries({ queryKey: ['stats'] });
      refreshDashboard();
      const by = ticket.statusHistory?.at(-1)?.by;
      if (change?.status && by !== userId) {
        toast.info(`Ticket #${ticket.ticketNumber} is now ${STATUS_LABEL[change.status.to as keyof typeof STATUS_LABEL] ?? change.status.to}`);
      }
    });

    socket.on('ticket:deleted', () => {
      qc.invalidateQueries({ queryKey: ['tickets'] });
      qc.invalidateQueries({ queryKey: ['stats'] });
    });

    socket.on('comment:added', ({ ticketId }: { ticketId: string }) => {
      qc.invalidateQueries({ queryKey: ['comments', ticketId] });
      qc.invalidateQueries({ queryKey: ['ticket', ticketId] });
    });

    return () => {
      socket.close();
      socketRef.current = null;
    };
  }, [qc, router, userId]);

  const joinTicket = useCallback((id: string) => {
    joined.current.add(id);
    socketRef.current?.emit('ticket:join', { ticketId: id }, () => {});
  }, []);
  const leaveTicket = useCallback((id: string) => {
    joined.current.delete(id);
    socketRef.current?.emit('ticket:leave', { ticketId: id }, () => {});
  }, []);

  const value = useMemo(() => ({ connected, joinTicket, leaveTicket }), [connected, joinTicket, leaveTicket]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function LiveIndicator() {
  const { connected } = useRealtime();
  return (
    <span
      className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400"
      title={connected ? 'Live updates connected' : 'Live updates reconnecting'}
      data-testid="live-indicator"
      data-connected={connected}
    >
      <span className={`size-2 rounded-full ${connected ? 'bg-emerald-500' : 'bg-slate-400'}`} aria-hidden />
      <span className="hidden lg:inline">{connected ? 'Live' : 'Offline'}</span>
    </span>
  );
}
