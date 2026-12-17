'use client';
// client boundary: role <select> per row with a mutation + toast
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { bff } from '@/lib/api-client';
import { useUsers } from '@/hooks/useUsers';
import type { Role, UserRow } from '@/lib/types';
import { Card } from '@/components/ui/Card';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { Alert } from '@/components/ui/Alert';

const ROLES: Role[] = ['admin', 'agent', 'customer'];

export function UsersTable({ currentUserId }: { currentUserId: string }) {
  const qc = useQueryClient();
  const users = useUsers();

  const changeRole = useMutation({
    mutationFn: async ({ id, role }: { id: string; role: Role }) =>
      (await bff<UserRow>(`/users/${id}/role`, { method: 'PATCH', body: { role } })).data,
    onSuccess: (u) => {
      toast.success(`${u.name} is now ${u.role}`);
      qc.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err) => toast.error((err as Error).message),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Users</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">Manage who can work in your company&apos;s workspace.</p>
      </div>
      {users.isError && <Alert>{(users.error as Error).message}</Alert>}
      <Card className="overflow-hidden p-0">
        {users.isPending ? (
          <div className="p-5">
            <TableSkeleton rows={5} />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="hidden px-4 py-3 sm:table-cell">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {users.data?.map((u) => {
                  const self = u.id === currentUserId;
                  return (
                    <tr key={u.id}>
                      <td className="px-4 py-3 font-medium">
                        {u.name} {self && <span className="text-xs text-slate-500">(you)</span>}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{u.email}</td>
                      <td className="px-4 py-3">
                        <label className="sr-only" htmlFor={`role-${u.id}`}>
                          Role of {u.name}
                        </label>
                        <select
                          id={`role-${u.id}`}
                          value={u.role}
                          disabled={self || changeRole.isPending}
                          onChange={(e) => changeRole.mutate({ id: u.id, role: e.target.value as Role })}
                          className="rounded-lg border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-900"
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="hidden px-4 py-3 sm:table-cell">{u.isActive ? 'Active' : 'Disabled'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
