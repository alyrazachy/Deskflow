import type { ReactNode } from 'react';
import { PublicHeader } from '@/components/PublicHeader';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <PublicHeader />
      <main className="mx-auto flex max-w-md flex-col px-4 py-16">{children}</main>
    </>
  );
}
