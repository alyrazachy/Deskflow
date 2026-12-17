import Link from 'next/link';
import { PublicHeader } from '@/components/PublicHeader';

/**
 * Landing page - Static Site Generation (SSG): no request data, no fetch -> rendered once
 * at build time and served from the CDN. Shown as ○ (Static) in `next build`.
 */
const FEATURES = [
  { title: 'Multi-tenant by design', text: 'Every company gets its own isolated workspace. Data never mixes between tenants.' },
  { title: 'Live updates', text: 'New tickets and status changes appear instantly for your whole team - no refresh needed.' },
  { title: 'Roles that make sense', text: 'Admins manage people, agents work every ticket, customers only see their own.' },
  { title: 'Clear workflow', text: 'Open → In progress → Resolved → Closed. Invalid jumps are blocked by the API.' },
];

export default function LandingPage() {
  return (
    <>
      <PublicHeader />
      <main>
        <section className="mx-auto max-w-6xl px-4 py-20 text-center">
          <p className="mb-4 inline-block rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700 dark:bg-brand-500/15 dark:text-brand-100">
            Support ticketing for growing teams
          </p>
          <h1 className="mx-auto max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">
            Resolve customer issues faster, together.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-slate-600 dark:text-slate-400">
            DeskFlow gives every company its own support desk with real-time collaboration, role-based access and a clean
            ticket workflow.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/register" className="rounded-lg bg-brand-600 px-5 py-3 font-medium text-white hover:bg-brand-700">
              Create your company
            </Link>
            <Link
              href="/pricing"
              className="rounded-lg border border-slate-300 px-5 py-3 font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              See pricing
            </Link>
          </div>
        </section>
        <section aria-labelledby="features" className="mx-auto max-w-6xl px-4 pb-24">
          <h2 id="features" className="sr-only">
            Features
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f) => (
              <li key={f.title} className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <h3 className="font-semibold">{f.title}</h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{f.text}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <footer className="border-t border-slate-200 py-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
        © DeskFlow - CSC337 Advanced Web Technologies
      </footer>
    </>
  );
}
