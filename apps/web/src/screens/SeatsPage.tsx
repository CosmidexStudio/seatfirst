'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import type { Seat } from '@seatfirst/seat-picker/core';
import { BackIcon } from '../components/icons';
import { Footer } from '../components/Footer';
import { HallCard } from '../components/HallCard';
import { Logo } from '../components/Logo';
import { Picker } from '../components/Picker';
import { hallLabels } from '../data/halls';
import { dateOf, findShowtime, formatDay, formatTime, hallsByKey, hallTitle } from '../data/showtimes';
import { showingOf } from '../data/showing';
import { useHydrated, useToday } from '../hooks';
import { absoluteUrl, paths } from '../paths';
import { bookingStore } from '../state/booking';
import { showingNow } from '../state/cinema';
import { NotFoundPage } from './NotFoundPage';

interface SeatsPageProps {
  showtimeId: string;
  /** A shared seat: open its view straight away. */
  seat?: string;
}

export function SeatsPage({ showtimeId, seat }: SeatsPageProps) {
  // Memoized: a new showtime object each render would rebuild the hall and reset the picker.
  const showtime = useMemo(() => findShowtime(showtimeId), [showtimeId]);
  const router = useRouter();
  const today = useToday();
  const hydrated = useHydrated();
  // The hall as it was on arriving: a new one would start the picker over, seats and all.
  const hall = useMemo(() => (showtime ? (hydrated ? showingNow(showtime) : showingOf(showtime)).hall : null), [showtime, hydrated]);
  // Coming back from checkout: the seats held for this show, with their hold.
  const [restore] = useState(() => {
    const selection = bookingStore.getState().selection;
    return selection?.showtimeId === showtimeId ? selection : null;
  });

  const topRef = useRef<HTMLDivElement>(null);
  const topHeight = useElementHeight(topRef);

  if (!showtime || !hall) return <NotFoundPage what="showtime" />;
  const number = hallLabels[hallsByKey[showtime.hallKey].id]?.number ?? 1;

  const onSelectionChange = (seats: Seat[]) => bookingStore.getState().setSelection(showtime.id, seats);
  const onConfirm = (seats: Seat[]) => {
    bookingStore.getState().setSelection(showtime.id, seats);
    router.push(paths.checkout());
  };

  return (
    <div className="flex h-dvh flex-col">
      <main
        id="main"
        className="group/stage relative min-h-0 flex-1 overflow-hidden"
        // Keep the picker's own overlay clear of the header above it.
        style={{ '--sf-inset-top': `${topHeight + 8}px` } as CSSProperties}
      >
        <div className="absolute inset-0">
          <Picker
            hall={hall}
            screenTitle={showtime.movie.title}
            openSeat={seat}
            defaultSelected={restore?.seats.map((s) => s.id)}
            holdExpiresAt={restore?.holdExpiresAt}
            getShareUrl={(s) => absoluteUrl(paths.seats(showtime.id, s.id))}
            onSelectionChange={onSelectionChange}
            onConfirm={onConfirm}
          />
        </div>

        <div
          ref={topRef}
          className="pointer-events-none absolute inset-x-0 top-0 bg-linear-to-b from-auditorium via-auditorium/80 to-transparent px-4 pt-3 pb-6 sm:px-6 sm:pb-10"
        >
          <header className="flex items-center gap-3">
            <Link
              href={paths.movie(showtime.movieId)}
              className="pointer-events-auto grid size-9 shrink-0 place-items-center rounded-full bg-white/[0.06] text-screen shadow-[inset_0_0_0_1px_rgb(255_255_255/0.12)] backdrop-blur hover:bg-white/[0.12]"
              aria-label={`Back to ${showtime.movie.title}`}
            >
              <BackIcon />
            </Link>
            <div className="min-w-0 flex-1">
              <h1 tabIndex={-1} className="-mb-1 truncate pb-1 font-display text-3xl leading-none font-extrabold text-screen outline-none">
                {showtime.movie.title}
              </h1>
              <p className="truncate text-sm text-usher">
                {formatDay(showtime.date, today ? dateOf(today) : null)} at {formatTime(showtime.time)}, {hallTitle(showtime.hallKey)}
              </p>
            </div>
            <Link href={paths.demo()} className="pointer-events-auto hidden rounded-md sm:block" aria-label="Seatfirst, all movies">
              <Logo />
            </Link>
          </header>
        </div>

        {/* The hall card at the bottom left on larger screens; hidden while sitting in a seat or comparing. */}
        <div className="pointer-events-none absolute bottom-0 left-0 hidden h-64 w-[28rem] max-w-full bg-[radial-gradient(ellipse_at_bottom_left,var(--color-auditorium)_10%,transparent_68%)] group-has-[[data-pov=true]]/stage:hidden group-has-[[data-compare=true]]/stage:hidden sm:block" />
        <div className="pointer-events-none absolute bottom-0 left-0 hidden p-6 group-has-[[data-pov=true]]/stage:hidden group-has-[[data-compare=true]]/stage:hidden sm:block">
          <div className="pointer-events-auto">
            <HallCard hall={hall} number={number} />
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}

function useElementHeight(ref: RefObject<HTMLElement | null>): number {
  const [height, setHeight] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setHeight(el.offsetHeight));
    observer.observe(el);
    setHeight(el.offsetHeight);
    return () => observer.disconnect();
  }, [ref]);
  return height;
}
