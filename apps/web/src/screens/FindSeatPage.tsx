'use client';

import Link from 'next/link';
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { hallDoors, seatGroups, wayTo, type Hall, type Seat } from '@seatfirst/seat-picker/core';
import { HallBoundary } from '../components/HallBoundary';
import { BackIcon } from '../components/icons';
import { SeatPlan } from '../components/SeatPlan';
import { hallTitle } from '../data/cinemaHalls';
import type { Movie } from '../data/movies';
import type { Showtime } from '../data/showtimes';
import { describeSeats } from '../format';
import { useCanShowHall, useHydrated } from '../hooks';
import { useReducedMotion } from '../motion';
import { paths } from '../paths';
import { useBooking } from '../state/booking';
import { useBookingNow, useShowing, useShowtime } from '../state/cinema';
import { directions, doorName, seatNumbers, theDoor } from '../way/words';
import { ConfirmationPage } from './ConfirmationPage';

const HallWalk = lazy(() => import('@seatfirst/seat-picker/tour').then((m) => ({ default: m.HallWalk })));

/** The way from the hall's door to the seats on a ticket. Made for a phone in a dim hall: dark, with large words. */
export function FindSeatPage({ reference }: { reference: string }) {
  const booking = useBooking((s) => s.bookings[reference]);
  const { seats, refunded } = useBookingNow(booking);
  const { showtime, cancelled } = useShowtime(booking?.showtimeId ?? '');
  if (!useHydrated()) return <main className="h-dvh bg-auditorium" />;
  // No seat to find: the ticket's own page says why.
  if (!booking || !showtime || refunded || cancelled) return <ConfirmationPage reference={reference} />;
  return <FindSeat reference={reference} showtime={showtime} ids={seats.map((s) => s.id)} />;
}

function FindSeat({ reference, showtime, ids }: { reference: string; showtime: Showtime & { movie: Movie }; ids: string[] }) {
  const { hall } = useShowing(showtime);
  const key = ids.join(' ');
  const groups = useMemo(() => seatGroups(hall, key.split(' ')), [hall, key]);
  const doors = useMemo(() => hallDoors(hall), [hall]);
  const known = doors.find((d) => d.entrance);
  const [group, setGroup] = useState(0);
  const [door, setDoor] = useState((known ?? doors[0])?.id);
  const [step, setStep] = useState(0);
  const seats = groups[Math.min(group, groups.length - 1)];

  const found = useMemo(() => {
    if (!seats) return null;
    const way = wayTo(hall, seats, { door });
    if (way) return { way, steps: false };
    // No way without steps: show the one there is, and say so.
    const withSteps = wayTo(hall, seats, { door, stepFree: false });
    return withSteps && { way: withSteps, steps: true };
  }, [hall, seats, door]);
  const list = useMemo(() => (found ? directions(found.way) : []), [found]);
  const last = list.length - 1;
  /** The door asked for, when the way had to start at another. */
  const stepped = found && found.way.door.id !== door ? doors.find((d) => d.id === door) : undefined;

  const items = useRef<(HTMLLIElement | null)[]>([]);
  const [walked, setWalked] = useState(false);
  const reduced = useReducedMotion();
  const go = (to: number) => {
    setWalked(true);
    setStep(to);
  };
  useEffect(() => {
    if (walked) items.current[step]?.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
  }, [step, walked, reduced]);
  const again = () => {
    setStep(0);
    items.current[0]?.parentElement?.parentElement?.scrollTo({ top: 0 });
  };

  return (
    <main className="flex h-dvh flex-col overflow-hidden bg-auditorium lg:flex-row-reverse short:flex-row-reverse">
      <div className="relative h-[38dvh] shrink-0 overflow-hidden lg:h-auto lg:flex-1 short:h-auto short:flex-1" aria-hidden="true">
        {seats && <WayView key={hall.id} hall={hall} ids={ids} seats={seats} way={found?.way ?? null} step={step} title={showtime.movie.title} />}
      </div>

      <div className="flex min-h-0 flex-1 flex-col lg:w-[30rem] lg:flex-none short:w-[54%] short:flex-none">
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-color:var(--color-seam)_transparent] [scrollbar-width:thin] px-5 pt-4 pb-6 sm:px-8 lg:pt-8 short:px-5 short:pt-3">
          <header className="flex items-start gap-3">
            <Link
              href={paths.ticket(reference)}
              aria-label="Back to your ticket"
              className="mt-0.5 grid size-11 shrink-0 place-items-center rounded-full bg-white/[0.06] text-screen shadow-[inset_0_0_0_1px_rgb(255_255_255/0.12)] hover:bg-white/[0.12]"
            >
              <BackIcon />
            </Link>
            <div className="min-w-0">
              <h1 tabIndex={-1} className="font-display text-4xl leading-[0.95] font-extrabold text-gold outline-none sm:text-5xl short:text-3xl">
                {describeSeats(ids.flatMap((id) => hall.seats.find((s) => s.id === id) ?? []))}
              </h1>
              <p className="mt-1.5 text-usher">{hallTitle(showtime.hallKey)}</p>
            </div>
          </header>

          {groups.length > 1 && (
            <div role="group" aria-label="Which seats to find" className="mt-5 flex flex-wrap gap-2">
              {groups.map((g, i) => (
                <button
                  key={g[0]!.id}
                  type="button"
                  aria-pressed={i === group}
                  onClick={() => {
                    setGroup(i);
                    again();
                  }}
                  className={`min-h-11 rounded-full px-4 text-base font-semibold ${i === group ? 'bg-gold text-gold-ink' : 'bg-white/[0.07] text-screen hover:bg-white/[0.12]'}`}
                >
                  Row {g[0]!.row}, {seatNumbers(g).replace('S', 's')}
                </button>
              ))}
            </div>
          )}

          {found ? (
            <>
              <label className="mt-5 block text-usher short:mt-3">
                {known ? 'You come in' : 'Which door did you come in by?'}
                <select
                  className="mt-1.5 block h-12 w-full rounded-lg border border-seam bg-stage px-3 text-base text-screen focus:border-gold focus:outline-none"
                  value={found.way.door.id}
                  onChange={(e) => {
                    setDoor(e.target.value);
                    again();
                  }}
                >
                  {doors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {doorName(d)}
                    </option>
                  ))}
                </select>
              </label>
              {stepped && <p className="mt-3 text-lg leading-snug text-screen">There are steps from {theDoor(stepped)}. This way starts at a door without.</p>}
              {found.steps && <p className="mt-3 text-lg leading-snug text-screen">This way has steps. Ask the staff to show you one without.</p>}

              <ol className="mt-5 space-y-1.5 short:mt-3">
                {list.map((d, i) => (
                  <li key={i} ref={(el) => void (items.current[i] = el)}>
                    <button
                      type="button"
                      aria-current={i === step ? 'step' : undefined}
                      onClick={() => go(i)}
                      className={`flex w-full gap-3.5 rounded-xl px-3 py-3 text-left transition-colors ${i === step ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'}`}
                    >
                      <span className={`w-6 shrink-0 font-display text-3xl leading-none font-extrabold tabular-nums ${i === step ? 'text-gold' : 'text-usher'}`} aria-hidden="true">
                        {i + 1}
                      </span>
                      <span className="min-w-0">
                        <span className={`block text-[1.375rem] leading-tight font-semibold ${i === step ? 'text-screen' : 'text-usher'}`}>{d.title}</span>
                        <span className={`mt-1 block text-lg leading-snug ${i === step ? 'text-screen' : 'text-usher'}`}>{d.detail}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <p className="mt-6 text-lg leading-snug text-screen">This hall’s plan doesn’t say where its doors are. Your seats are lit on it. The row letters are at the end of each row.</p>
          )}
        </div>

        {found && (
          <div className="flex gap-3 border-t border-seam bg-stage px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-8 short:px-5 short:pt-2 short:pb-2">
            <button type="button" className="btn btn-secondary btn-lg short:h-11" disabled={step === 0} onClick={() => go(step - 1)}>
              Back
            </button>
            {step < last ? (
              <button type="button" className="btn btn-primary btn-lg short:h-11 flex-1" onClick={() => go(step + 1)}>
                Next
              </button>
            ) : (
              <button type="button" className="btn btn-primary btn-lg short:h-11 flex-1" onClick={() => go(0)}>
                Start again
              </button>
            )}
          </div>
        )}
        <p role="status" className="sr-only">
          {walked && list[step] ? `${list[step].title}. ${list[step].detail}` : ''}
        </p>
      </div>
    </main>
  );
}

/** The walk in 3D, over the plan of the hall with the way drawn on it. The plan is all there is where 3D can't run. */
function WayView({ hall, ids, seats, way, step, title }: { hall: Hall; ids: string[]; seats: Seat[]; way: ReturnType<typeof wayTo>; step: number; title: string }) {
  const live = useCanShowHall();
  const [ready, setReady] = useState(false);
  const key = ids.join(' ');
  const lit = useMemo(() => key.split(' '), [key]);
  return (
    <>
      <SeatPlan hall={hall} yours={lit} way={way?.path} className={`absolute inset-0 h-full w-full p-4 transition-opacity duration-500 ${ready ? 'opacity-0' : ''}`} />
      {live && way && (
        <HallBoundary onFail={() => setReady(false)}>
          <Suspense fallback={null}>
            <div className={`absolute inset-0 transition-opacity duration-500 ${ready ? '' : 'opacity-0'}`}>
              <HallWalk hall={hall} way={way} step={step} lit={lit} sitIn={seats[Math.floor((seats.length - 1) / 2)]!.id} screenTitle={title} onReady={() => setReady(true)} />
            </div>
          </Suspense>
        </HallBoundary>
      )}
    </>
  );
}
