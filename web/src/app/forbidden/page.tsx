import type { Metadata } from 'next';
import { Forbidden } from '@/components/Forbidden';

export const metadata: Metadata = { title: 'Access denied' };

/** Static 403 page. Middleware rewrites /admin/* to it (with HTTP 403) for non-admins. */
export default function ForbiddenPage() {
  return (
    <main className="px-4">
      <Forbidden />
    </main>
  );
}
