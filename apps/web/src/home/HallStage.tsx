'use client';

import Link from 'next/link';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { hallRows, scoreHall, seatFacts, seatTraits, stopPresence, traitsLine, type Seat } from '@seatfirst/seat-picker/core';
import { HallBoundary } from '../components/HallBoundary';
import { useCanShowHall } from '../hooks';
import { useReducedMotion } from '../motion';
import { paths } from '../paths';
import { SeatPlan } from './SeatPlan';
import { STOPS, tourHall } from './tour';

const HallTour = lazy(() => import('@seatfirst/seat-picker/tour').then((m) => ({ default: m.HallTour })));

const MEDIA = '/media/home/';
/** Page height for each leg of the tour, in window heights. */
const LEG = 1.25;
const LAST = STOPS.length - 1;
/** Scrolling this much of a leg away takes you back to the tour from a seat you chose yourself. */
const LEAVE_SEAT = 0.2;

const LOOK = { background: '#ffb42a', text: '#1b0d05', font: '"Bricolage Grotesque Variable"' };

/**
 * The opening of the home page: a real hall. Scrolling moves you from seat to
 * seat, the screen carries the headlines, and any seat you choose, in the hall
 * or on the plan, is yours to sit in. A still picture stands in until the hall is
 * ready, and stays where 3D can't run.
 */
export function HallStage() {
  const section = useRef<HTMLElement>(null);
  const captions = useRef<(HTMLDivElement | null)[]>([]);
  const reduced = useReducedMotion();
  const live = useCanShowHall();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const loading = live !== false && !ready && !failed;
  const [stop, setStop] = useState(0);
  const [sit, setSit] = useState<string | null>(null);
  const satAt = useRef(0);

  const progress = useCallback(() => {
    const el = section.current;
    if (!el) return 0;
    const leg = (el.offsetHeight - window.innerHeight) / LAST;
    return Math.min(LAST, Math.max(0, -el.getBoundingClientRect().top / Math.max(1, leg)));
  }, []);

  useEffect(() => {
    const update = () => {
      const p = progress();
      captions.current.forEach((el, i) => {
        if (!el) return;
        const k = stopPresence(p, i);
        el.style.opacity = k.toFixed(3);
        el.style.pointerEvents = k > 0.5 ? 'auto' : 'none';
      });
      setStop(Math.round(p));
      if (Math.abs(p - satAt.current) > LEAVE_SEAT) setSit(null);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [progress]);

  const sitIn = useCallback(
    (seat: Seat) => {
      satAt.current = progress();
      setSit(seat.id);
    },
    [progress],
  );

  /** Tabbing to a link in another part of the tour brings that part into view. */
  const show = (index: number) => {
    const el = section.current;
    if (!el || Math.round(progress()) === index) return;
    const leg = (el.offsetHeight - window.innerHeight) / LAST;
    window.scrollTo({ top: el.offsetTop + index * leg, behavior: reduced ? 'auto' : 'smooth' });
  };

  const seatId = sit ?? STOPS[stop]!.seat;
  return (
    <section ref={section} className="relative" style={{ height: `${(LAST * LEG + 1) * 100}vh` }} aria-label="A tour of the hall">
      <div className="sticky top-0 h-dvh overflow-hidden bg-auditorium">
        <picture aria-hidden="true">
          <source media="(max-aspect-ratio: 4/5)" srcSet={`${MEDIA}hall-tall.jpg`} />
          <img src={`${MEDIA}hall-wide.jpg`} alt="" fetchPriority="high" className="absolute inset-0 h-full w-full object-cover" />
        </picture>
        {live && (
          <HallBoundary onFail={() => setFailed(true)}>
            <Suspense fallback={null}>
              <div className={`absolute inset-0 transition-opacity duration-700 ${ready ? '' : 'opacity-0'}`}>
                <HallTour
                  hall={tourHall}
                  stops={STOPS}
                  progress={progress}
                  sit={sit}
                  trailerSrc={'/media/trailer.mp4'}
                  pickable={STOPS[stop]!.seat === null && !sit}
                  onPick={sitIn}
                  onReady={() => setReady(true)}
                  look={LOOK}
                />
              </div>
            </Suspense>
          </HallBoundary>
        )}
        {/* The house lights are down until the hall is ready; the screen's light passes back over the seats. */}
        <div className="house-loading" data-loading={loading} aria-hidden="true">
          <div />
        </div>

        {/* Shade behind the words, so they read over any seat. */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[62%] bg-[linear-gradient(to_top,var(--color-auditorium)_4%,rgb(7_5_5/0.85)_40%,rgb(7_5_5/0.55)_70%,transparent)] md:h-[42%]" aria-hidden="true" />

        <div className="pointer-events-none absolute inset-x-0 bottom-0 mx-auto flex w-full max-w-[96rem] flex-col gap-6 px-5 pb-6 sm:px-10 sm:pb-10 md:flex-row md:items-end md:justify-between">
          <div className="grid items-end md:max-w-[34rem]">
            {STOPS.map((s, i) => {
              const Heading = i === 0 ? 'h1' : 'h2';
              return (
                <div
                  key={s.heading}
                  ref={(el) => {
                    captions.current[i] = el;
                  }}
                  className="[grid-area:1/1]"
                  style={{ opacity: i === 0 ? 1 : 0, pointerEvents: i === 0 ? 'auto' : 'none' }}
                  onFocus={() => show(i)}
                >
                  {/* These words are on the cinema screen itself. */}
                  <Heading className="sr-only">{s.heading}</Heading>
                  <p className="text-lg leading-snug font-medium text-screen sm:text-[1.375rem]">{s.body}</p>
                  {i === 0 && (
                    <div className="mt-5 flex flex-wrap gap-3 sm:mt-6">
                      <Link href={paths.demo()} className="btn btn-primary">
                        Book at the demo cinema
                      </Link>
                      <Link href={paths.import()} className="btn btn-secondary">
                        Use your own hall
                      </Link>
                    </div>
                  )}
                  {i === LAST && (
                    <Link href={paths.demo()} className="btn btn-primary mt-5 sm:mt-6">
                      Book at the demo cinema
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
          <WhereYouAre seatId={seatId} loading={loading} onSit={sitIn} />
        </div>
      </div>
    </section>
  );
}

/** The seat you're in, what it's like, and the plan to move around with. */
function WhereYouAre({ seatId, loading, onSit }: { seatId: string | null; loading: boolean; onSit: (seat: Seat) => void }) {
  const facts = useMemo(() => {
    const rows = hallRows(tourHall);
    const scores = scoreHall(tourHall);
    return new Map(tourHall.seats.map((s) => [s.id, { seat: s, line: traitsLine(seatTraits(s, scores.get(s.id)!, seatFacts(tourHall, rows, s))) }]));
  }, []);
  const here = seatId ? facts.get(seatId) : undefined;
  return (
    <div className="pointer-events-auto flex items-center gap-4 md:flex-row-reverse md:items-end md:gap-5">
      <SeatPlan hall={tourHall} seat={here?.seat ?? null} onSit={onSit} className="h-24 w-auto shrink-0 rounded-md sm:h-36" />
      <div className="md:w-52 md:text-right" aria-live="polite">
        <p className="font-semibold text-screen">{here ? `Row ${here.seat.row}, seat ${here.seat.number}` : loading ? 'Setting up the hall…' : 'Every seat in the house'}</p>
        <p className="mt-0.5 text-sm leading-snug text-usher">{here ? `${here.line}.` : loading ? 'You can sit down in a moment.' : 'Choose one here or in the hall.'}</p>
      </div>
    </div>
  );
}
