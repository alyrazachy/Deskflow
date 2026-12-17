/**
 * Public pricing plans (GET /api/v1/plans). Kept in code because they change with
 * releases, not at runtime; the Next.js pricing page re-reads them every 120 s (ISR).
 */
export const PLANS = Object.freeze([
  {
    id: 'free',
    name: 'Free',
    priceMonthly: 0,
    currency: 'USD',
    description: 'For small teams getting started with support.',
    limits: { agents: 2, ticketsPerMonth: 100 },
    features: ['2 agents', '100 tickets / month', 'Email notifications', 'Community support'],
    highlighted: false,
  },
  {
    id: 'pro',
    name: 'Pro',
    priceMonthly: 29,
    currency: 'USD',
    description: 'For growing teams that need real-time collaboration.',
    limits: { agents: 15, ticketsPerMonth: 5000 },
    features: ['15 agents', '5,000 tickets / month', 'Live updates', 'Audit log', 'Priority email support'],
    highlighted: true,
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    priceMonthly: 99,
    currency: 'USD',
    description: 'For organisations with advanced security and scale needs.',
    limits: { agents: null, ticketsPerMonth: null },
    features: ['Unlimited agents', 'Unlimited tickets', 'SSO & custom roles', 'Dedicated success manager', '99.9% SLA'],
    highlighted: false,
  },
]);
