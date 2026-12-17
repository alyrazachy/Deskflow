import type { Metadata } from 'next';
import Link from 'next/link';
import { RegisterForm } from './RegisterForm';

export const metadata: Metadata = { title: 'Create your company' };

export default function RegisterPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">Create your company</h1>
      <p className="mt-1 mb-6 text-sm text-slate-600 dark:text-slate-400">You will be the first admin of your new DeskFlow workspace.</p>
      <RegisterForm />
      <p className="mt-6 text-sm text-slate-600 dark:text-slate-400">
        Already have an account?{' '}
        <Link href="/login" className="font-medium text-brand-600 underline">
          Log in
        </Link>
      </p>
    </>
  );
}
