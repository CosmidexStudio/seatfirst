'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { buildHallFromDraft } from '@seatfirst/seat-picker/core';
import { BackIcon } from '../components/icons';
import { Picker } from '../components/Picker';
import { useHydrated, usePageTitle } from '../hooks';
import { paths } from '../paths';
import { savedHalls } from '../state/savedHalls';
import { NotFoundPage } from './NotFoundPage';

/** An imported hall, saved on this device, in the seat picker. */
export function HallPage({ hallId }: { hallId: string }) {
  // Saved halls are in the browser's storage, out of the server's reach.
  return useHydrated() ? <SavedHall hallId={hallId} /> : <div className="h-dvh" aria-busy="true" />;
}

function SavedHall({ hallId }: { hallId: string }) {
  const saved = useMemo(() => savedHalls.get(hallId), [hallId]);
  const hall = useMemo(() => {
    if (!saved) return null;
    try {
      return buildHallFromDraft(saved.draft, saved.settings);
    } catch {
      return null;
    }
  }, [saved]);
  usePageTitle(saved ? saved.name : 'Hall not found');
  if (!saved || !hall) return <NotFoundPage what="hall" />;

  return (
    <div className="flex h-dvh flex-col">
      <main id="main" className="relative min-h-0 flex-1 overflow-hidden" style={{ '--sf-inset-top': '72px' } as React.CSSProperties}>
        <div className="absolute inset-0">
          <Picker hall={hall} />
        </div>
        <header className="pointer-events-none absolute inset-x-0 top-0 flex items-center gap-3 bg-linear-to-b from-auditorium via-auditorium/80 to-transparent px-4 pt-3 pb-8 sm:px-6">
          <Link
            href={paths.importHall(hallId)}
            aria-label="Back to editing the hall"
            className="pointer-events-auto grid size-9 shrink-0 place-items-center rounded-full bg-white/[0.06] text-screen shadow-[inset_0_0_0_1px_rgb(255_255_255/0.12)] backdrop-blur hover:bg-white/[0.12]"
          >
            <BackIcon />
          </Link>
          <div className="min-w-0">
            <h1 tabIndex={-1} className="truncate font-display text-3xl leading-none font-extrabold text-screen outline-none">
              {hall.name}
            </h1>
            <p className="truncate text-xs text-usher">Imported hall, {hall.seats.length} seats. Seats picked here aren’t booked.</p>
          </div>
        </header>
      </main>
    </div>
  );
}
