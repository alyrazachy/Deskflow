import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicHeader } from '@/components/PublicHeader';
import { API_URL } from '@/lib/config';
import type { Plan } from '@/lib/types';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Pricing' };

/**
 * Pricing - Incremental Static Regeneration (ISR): built as static HTML, then re-generated
 * in the background at most every 120 s with fresh data from GET /api/v1/plans.
 * Prices change rarely, so visitors get a CDN-fast page that is never more than 2 min stale.
 */
export const revalidate = 120;

const FALLBACK: Plan[] = [
  { id: 'free', name: 'Free', priceMonthly: 0, currency: 'USD', description: 'For small teams getting started.', features: ['2 agents', '100 tickets / month'], highlighted: false },
  { id: 'pro', name: 'Pro', priceMonthly: 29, currency: 'USD', description: 'For growing teams.', features: ['15 agents', 'Live updates'], highlighted: true },
  { id: 'enterprise', name: 'Enterprise', priceMonthly: 99, currency: 'USD', description: 'For large organisations.', features: ['Unlimited agents', 'SSO'], highlighted: false },
];

async function getPlans(): Promise<{ plans: Plan[]; live: boolean }> {
  try {
    const res = await fetch(`${API_URL}/api/v1/plans`, { next: { revalidate: 120 } });
    if (!res.ok) throw new Error(String(res.status));
    return { plans: ((await res.json()) as { data: Plan[] }).data, live: true };
  } catch {
    // API unreachable at build time (e.g. CI): render defaults, ISR retries within 120 s
    return { plans: FALLBACK, live: false };
  }
}

export default async function PricingPage() {
  const { plans, live } = await getPlans();
  const generatedAt = new Date().toISOString();
  return (
    <>
      <PublicHeader />
      <main className="mx-auto max-w-6xl px-4 py-16">
        <h1 className="text-center text-4xl font-bold tracking-tight">Simple, transparent pricing</h1>
        <p className="mt-3 text-center text-slate-600 dark:text-slate-400">Start free. Upgrade when your team grows.</p>
        <ul className="mt-12 grid gap-6 md:grid-cols-3">
          {plans.map((p) => (
            <li
              key={p.id}
              className={cn(
                'flex flex-col rounded-2xl border bg-white p-6 dark:bg-slate-900',
                p.highlighted ? 'border-brand-500 ring-2 ring-brand-500/30' : 'border-slate-200 dark:border-slate-800'
              )}
            >
              {p.highlighted && <span className="mb-3 self-start rounded-full bg-brand-600 px-2.5 py-0.5 text-xs font-medium text-white">Most popular</span>}
              <h2 className="text-xl font-semibold">{p.name}</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{p.description}</p>
              <p className="mt-5">
                <span className="text-4xl font-bold">${p.priceMonthly}</span>
                <span className="text-slate-500 dark:text-slate-400"> / month</span>
              </p>
              <ul className="mt-5 flex-1 space-y-2 text-sm">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2">
                    <span className="text-emerald-600 dark:text-emerald-400" aria-hidden>
                      ✓
                    </span>
                    {f}
                  </li>
                ))}
              </ul>
              <Link
                href="/register"
                className={cn(
                  'mt-6 rounded-lg px-4 py-2 text-center text-sm font-medium',
                  p.highlighted
                    ? 'bg-brand-600 text-white hover:bg-brand-700'
                    : 'border border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800'
                )}
              >
                Choose {p.name}
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-10 text-center text-xs text-slate-500 dark:text-slate-400" data-testid="pricing-generated">
          Page generated at {generatedAt} ({live ? 'live plans from the API' : 'default plans - API unreachable at generation'}) · regenerated at most every 120 s
        </p>
      </main>
    </>
  );
}
