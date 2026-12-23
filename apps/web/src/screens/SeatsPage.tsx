'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import type { Seat } from '@seatfirst/seat-picker/core';
import { BackIcon } from '../components/icons';
import { Footer } from '../components/Footer';
import { HallCard } from '../components/HallCard';
import { Logo } from '../components/Logo';
import { Picker } from '../components/Picker';
import { hallLabels } from '../data/halls';
import { hallTitle, hallsByKey, isSample } from '../data/cinemaHalls';
import { closed, showingOf } from '../data/showing';
import { hasStarted } from '../data/schedule';
import { dateOf, formatDay, formatTime } from '../data/showtimes';
import { useHydrated, useToday } from '../hooks';
import { absoluteUrl, paths } from '../paths';
import { bookingStore } from '../state/booking';
import { showingNow, useShowtime } from '../state/cinema';
import { setStartClosed } from '../state/started';
import { CancelledPage } from './CancelledPage';
import { NotFoundPage } from './NotFoundPage';

interface SeatsPageProps {
  showtimeId: string;
  /** A shared seat: open its view straight away. */
  seat?: string;
}

export function SeatsPage({ showtimeId, seat }: SeatsPageProps) {
  const { showtime, cancelled } = useShowtime(showtimeId);
  const router = useRouter();
  const today = useToday();
  const hydrated = useHydrated();
  // Coming back from checkout: the seats held for this show, with their hold.
  const [restore] = useState(() => {
    const selection = bookingStore.getState().selection;
    return selection?.showtimeId === showtimeId ? selection : null;
  });
  const [holding] = useState(() => !!restore && restore.holdExpiresAt > Date.now());
  // The hall as it was on arriving: a new one would start the picker over, seats and all.
  const { hall, started } = useMemo(() => {
    const here = !!showtime && !cancelled && (hydrated || isSample(showtime.hallKey));
    if (!here) return { hall: null, started: false };
    if (!hydrated) return { hall: showingOf(showtime).hall, started: false };
    // Once the film is on, the hall is there to look around (shared links stay good) but not to book.
    // Whoever already holds seats may finish.
    const started = hasStarted(showtime) && !holding;
    const { hall } = showingNow(showtime);
    return { hall: started ? closed(hall) : hall, started };
  }, [showtime, cancelled, hydrated, holding]);

  // The cinema has seen its own hall on sale: that was the last of its first steps.
  const seen = !!hall && !!showtime && !isSample(showtime.hallKey);
  useEffect(() => {
    if (seen) setStartClosed(true);
  }, [seen]);

  const topRef = useRef<HTMLDivElement>(null);
  const topHeight = useElementHeight(topRef);

  if (!showtime) return <NotFoundPage what="showtime" />;
  // The server can't know about imported halls or what the staff changed.
  if (!hydrated && !hall) return <div className="h-dvh" aria-busy="true" />;
  if (cancelled || !hall) return <CancelledPage showtime={showtime} />;
  const number = isSample(showtime.hallKey) ? hallLabels[hallsByKey[showtime.hallKey].id]?.number : undefined;

  const onSelectionChange = (seats: Seat[]) => bookingStore.getState().setSelection(showtime.id, seats);
  const onConfirm = (seats: Seat[]) => {
    bookingStore.getState().setSelection(showtime.id, seats);
    router.push(paths.checkout());
  };

  // Held sideways, a phone has no height to spare: the picker's buttons go up beside the title,
  // and what isn't about picking seats makes way.
  return (
    <div className="flex h-dvh flex-col">
      <main
        id="main"
        className="group/stage relative min-h-0 flex-1 overflow-hidden [--sf-inset-top:var(--below-header)] short:[--sf-inset-top:12px]"
        // Keep the picker's own overlay clear of the header above it.
        style={{ '--below-header': `${topHeight + 8}px` } as CSSProperties}
      >
        {/* Before the picker, so that Tab goes from the title on to the seats. */}
        <div
          ref={topRef}
          className="short:group-has-[[data-pov=true]]/stage:hidden short:group-has-[[data-compare=true]]/stage:hidden pointer-events-none absolute inset-x-0 top-0 z-10 bg-linear-to-b from-auditorium via-auditorium/90 via-65% to-transparent px-4 pt-3 pb-6 sm:px-6 sm:pb-10 short:right-1/2 short:bg-[radial-gradient(ellipse_at_top_left,var(--color-auditorium)_30%,transparent_70%)]"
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
                {started && (
                  <>
                    . Booking has closed.{' '}
                    <Link href={paths.movie(showtime.movieId)} className="pointer-events-auto rounded font-medium text-gold hover:text-gold-light">
                      Other showings
                    </Link>
                  </>
                )}
              </p>
            </div>
            <Link href={paths.demo()} className="pointer-events-auto hidden rounded-md sm:block short:hidden" aria-label="Seatfirst, all movies">
              <Logo />
            </Link>
          </header>
        </div>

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

        {/* The hall card at the bottom left on larger screens; hidden while sitting in a seat or comparing. */}
        <div className="pointer-events-none absolute bottom-0 left-0 hidden h-64 w-[28rem] max-w-full bg-[radial-gradient(ellipse_at_bottom_left,var(--color-auditorium)_10%,transparent_68%)] group-has-[[data-pov=true]]/stage:hidden group-has-[[data-compare=true]]/stage:hidden sm:block short:hidden" />
        <div className="pointer-events-none absolute bottom-0 left-0 hidden p-6 group-has-[[data-pov=true]]/stage:hidden group-has-[[data-compare=true]]/stage:hidden sm:block short:hidden">
          <div className="pointer-events-auto">
            <HallCard hall={hall} number={number} />
          </div>
        </div>
      </main>

      <div className="short:hidden">
        <Footer />
      </div>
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
