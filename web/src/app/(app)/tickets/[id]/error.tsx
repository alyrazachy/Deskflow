'use client';
// error boundaries must be client components (they receive reset() to retry rendering)
import { useEffect } from 'react';
import { Button } from '@/components/ui/Button';

export default function TicketError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div role="alert" className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-xl font-semibold">Could not load this ticket</h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
        {error.message || 'Something went wrong.'} {error.digest && <span className="font-mono text-xs">({error.digest})</span>}
      </p>
      <Button className="mt-6" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
