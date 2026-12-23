'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { BackIcon } from '../components/icons';
import { PageShell } from '../components/SiteHeader';
import { paths } from '../paths';

/** Every page on the cinema's side: its own two sections, and the word that it is all made up. */
export function CinemaShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const tab = (href: string, active: boolean, text: string) => (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`border-b-2 pb-2 font-semibold transition-colors ${active ? 'border-gold text-screen' : 'border-transparent text-usher hover:text-screen'}`}
    >
      {text}
    </Link>
  );
  return (
    <PageShell>
      <div className="mb-10 flex flex-wrap items-end justify-between gap-x-10 gap-y-3 border-b border-white/10">
        <nav aria-label="Lumen Picture House staff" className="-mb-px flex gap-7">
          {tab(paths.cinema(), !pathname.startsWith(paths.cinemaHalls()), 'Showings')}
          {tab(paths.cinemaHalls(), pathname.startsWith(paths.cinemaHalls()), 'Halls and prices')}
        </nav>
        <p className="pb-2.5 text-sm text-usher max-sm:order-first">The cinema’s side of the demo. Sales are made up; your changes stay in this browser.</p>
      </div>
      {children}
    </PageShell>
  );
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 rounded text-[0.9375rem] font-medium text-usher hover:text-screen">
      <BackIcon />
      {children}
    </Link>
  );
}

/** What was just done, with a way back. */
export interface Done {
  text: string;
  undo?: () => void;
}

export function DoneLine({ done, onUndone }: { done: Done | null; onUndone: () => void }) {
  return (
    <div role="status" className={done ? 'flex items-baseline justify-between gap-4 rounded-lg bg-[#1d1817] px-4 py-3 max-lg:sticky max-lg:bottom-4 max-lg:z-10 lg:mb-6' : 'max-lg:-mb-8'}>
      {done && <p className="text-[0.9375rem] text-screen">{done.text}</p>}
      {done?.undo && (
        <button
          type="button"
          className="rounded font-semibold text-gold hover:text-gold-light"
          onClick={() => {
            done.undo?.();
            onUndone();
          }}
        >
          Undo
        </button>
      )}
    </div>
  );
}

export function Swatch({ color, crossed = false }: { color: string; crossed?: boolean }) {
  return (
    <svg viewBox="0 0 16 16" className="size-4 shrink-0" aria-hidden="true">
      <rect x="1" y="2" width="14" height="12" rx="2.5" fill={color} />
      {crossed && <path d="M1 2L15 14M15 2L1 14" stroke="var(--color-usher)" strokeWidth="1.5" />}
    </svg>
  );
}
