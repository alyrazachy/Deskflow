import Link from 'next/link';

export default function TicketNotFound() {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <p className="text-5xl font-bold text-brand-600">404</p>
      <h1 className="mt-3 text-xl font-semibold">Ticket not found</h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">It does not exist or you do not have access to it.</p>
      <Link href="/tickets" className="mt-6 inline-block text-brand-600 underline">
        Back to tickets
      </Link>
    </div>
  );
}
