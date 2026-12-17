'use client';
import { useQuery } from '@tanstack/react-query';
import { bff, toQueryString } from '@/lib/api-client';
import type { Paginated, Role, UserRow } from '@/lib/types';

export function useUsers(role?: Role, enabled = true) {
  return useQuery({
    queryKey: ['users', role ?? 'all'],
    queryFn: async () => (await bff<Paginated<UserRow>>(`/users${toQueryString({ role, limit: 100 })}`)).data.data,
    enabled,
  });
}
