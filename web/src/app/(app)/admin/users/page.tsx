import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { Forbidden } from '@/components/Forbidden';
import { UsersTable } from './UsersTable';

export const metadata: Metadata = { title: 'Users' };

/**
 * Admin users - SSR (ƒ). Middleware already rewrites non-admins to the 403 page, and this
 * Server Component checks the role AGAIN with the verified session (defence in depth).
 * The API itself also rejects non-admins with 403.
 */
export default async function AdminUsersPage() {
  const session = await getSession();
  if (!session) redirect('/login');
  if (session.user.role !== 'admin') return <Forbidden />;
  return <UsersTable currentUserId={session.user.id} />;
}
