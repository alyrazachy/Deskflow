'use client';
// client boundary: open/close state of the small-screen menu
import { useState } from 'react';
import type { Role } from '@/lib/types';
import { NavLinks } from './NavLinks';

export function MobileMenu({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="md:hidden">
      <button
        type="button"
        className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800"
        aria-expanded={open}
        aria-controls="mobile-nav"
        aria-label="Toggle navigation"
        onClick={() => setOpen((o) => !o)}
      >
        <span aria-hidden>☰</span>
      </button>
      {open && (
        <nav id="mobile-nav" className="absolute inset-x-0 top-16 z-20 border-b border-slate-200 bg-white p-3 shadow dark:border-slate-800 dark:bg-slate-900">
          <NavLinks role={role} onNavigate={() => setOpen(false)} />
        </nav>
      )}
    </div>
  );
}
