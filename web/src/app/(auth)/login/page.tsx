import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { LoginForm } from './LoginForm';

export const metadata: Metadata = { title: 'Log in' };

/** Static shell (○); the form itself is a small client component. */
export default function LoginPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">Log in to DeskFlow</h1>
      <p className="mt-1 mb-6 text-sm text-slate-600 dark:text-slate-400">
        Demo accounts: <code>customer1@acme.test</code>, <code>agent1@acme.test</code>, <code>admin@acme.test</code> - password{' '}
        <code>Password123!</code>
      </p>
      <Suspense>
        <LoginForm />
      </Suspense>
      <p className="mt-6 text-sm text-slate-600 dark:text-slate-400">
        New company?{' '}
        <Link href="/register" className="font-medium text-brand-600 underline">
          Create an account
        </Link>
      </p>
    </>
  );
}
