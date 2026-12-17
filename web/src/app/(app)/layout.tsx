import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { AppShell } from '@/components/AppShell';
import { RealtimeProvider } from '@/components/RealtimeProvider';

/**
 * Protected area. Middleware already redirects anonymous users, but we check the session
 * again ON THE SERVER (the API verifies the token) - security never relies on the UI.
 * Reading cookies makes every page below dynamic (ƒ).
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await getSession();
  if (!session) redirect('/login');
  return (
    <RealtimeProvider userId={session.user.id}>
      <AppShell session={session}>{children}</AppShell>
    </RealtimeProvider>
  );
}
