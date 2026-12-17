import type { ReactNode } from 'react';
import type { Session } from '@/lib/types';
import { Logo } from './Logo';
import { NavLinks } from './NavLinks';
import { MobileMenu } from './MobileMenu';
import { ThemeToggle } from './ThemeToggle';
import { LogoutButton } from './LogoutButton';
import { LiveIndicator } from './RealtimeProvider';

/** Shared application shell (Server Component). Only the small interactive pieces are client components. */
export function AppShell({ session, children }: { session: Session; children: ReactNode }) {
  const { user, tenant } = session;
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4">
          <MobileMenu role={user.role} />
          <Logo href="/dashboard" />
          <nav aria-label="Main" className="hidden md:block">
            <NavLinks role={user.role} />
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <LiveIndicator />
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium" data-testid="current-user">
                {user.name}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {tenant.name} · <span data-testid="current-role">{user.role}</span>
              </p>
            </div>
            <ThemeToggle />
            <LogoutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </div>
  );
}
