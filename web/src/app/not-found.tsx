import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md px-4 py-24 text-center">
      <p className="text-6xl font-bold text-brand-600">404</p>
      <h1 className="mt-4 text-2xl font-semibold">Page not found</h1>
      <Link href="/" className="mt-6 inline-block text-brand-600 underline">
        Go home
      </Link>
    </main>
  );
}
