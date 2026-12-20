import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Providers } from '@/components/Providers';
import { SiteFooter } from '@/components/SiteFooter';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'DeskFlow - support tickets for every team', template: '%s · DeskFlow' },
  description: 'Multi-tenant customer-support ticketing with live updates.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // suppressHydrationWarning: next-themes sets the class on <html> before React hydrates
    <html lang="en" suppressHydrationWarning>
      <body className="flex min-h-dvh flex-col">
        <Providers>{children}</Providers>
        <SiteFooter />
      </body>
    </html>
  );
}
