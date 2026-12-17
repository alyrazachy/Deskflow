'use client';
// client boundary: click handler + client navigation
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from './ui/Button';

export function LogoutButton() {
  const router = useRouter();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="secondary"
      loading={busy}
      onClick={async () => {
        setBusy(true);
        await fetch('/api/auth/logout', { method: 'POST' });
        qc.clear();
        router.replace('/login');
        router.refresh();
      }}
    >
      Log out
    </Button>
  );
}
