import Link from 'next/link';

export function Forbidden() {
  return (
    <section className="mx-auto max-w-md py-16 text-center" aria-labelledby="forbidden-title">
      <p className="text-6xl font-bold text-brand-600">403</p>
      <h1 id="forbidden-title" className="mt-4 text-2xl font-semibold">
        Access denied
      </h1>
      <p className="mt-2 text-slate-600 dark:text-slate-400">This page is only available to administrators of your company.</p>
      <Link href="/dashboard" className="mt-6 inline-block rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700">
        Back to dashboard
      </Link>
    </section>
  );
}
