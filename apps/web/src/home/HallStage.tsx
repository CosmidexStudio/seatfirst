'use client';

import Link from 'next/link';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { hallRows, scoreHall, seatFacts, seatTraits, stopPresence, traitsLine, type Seat } from '@seatfirst/seat-picker/core';
import { HallBoundary } from '../components/HallBoundary';
import { useCanShowHall } from '../hooks';
import { useReducedMotion } from '../motion';
import { SeatPlan } from './SeatPlan';
import { STOPS, tourHall, type Stop } from './tour';

const HallTour = lazy(() => import('@seatfirst/seat-picker/tour').then((m) => ({ default: m.HallTour })));

const MEDIA = '/media/home/';
/** Page height for each leg of the tour, in window heights. */
const LEG = 1.2;
const LAST = STOPS.length - 1;
const DRAWING = STOPS.findIndex((s) => s.drawing);
/** Scrolling this much of a leg away takes you back to the tour from a seat you chose yourself. */
const LEAVE_SEAT = 0.2;
/** The page waits for the hall this long, in ms. After that you can scroll past the still picture. */
const LONGEST_WAIT = 10_000;

const LOOK = { background: '#ffb42a', text: '#1b0d05', font: '"Big Shoulders Display Variable"' };

/**
 * The opening of the home page: a real hall. Scrolling moves you from seat to
 * seat, the screen carries the headlines, and any seat you choose, in the hall
 * or on the plan, is yours to sit in. A still picture stands in until the hall is
 * ready, and stays where 3D can't run.
 */
export function HallStage() {
  const section = useRef<HTMLElement>(null);
  const captions = useRef<(HTMLDivElement | null)[]>([]);
  const shade = useRef<HTMLDivElement>(null);
  const where = useRef<HTMLDivElement>(null);
  const ring = useRef<SVGCircleElement>(null);
  const reduced = useReducedMotion();
  const live = useCanShowHall();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const loading = live !== false && !ready && !failed;
  // The tour is nothing without the hall, so the page stays at the top until it's there.
  const [patient, setPatient] = useState(true);
  const waiting = loading && patient;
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
      // On the drawing there is nothing dark to shade, and the plan is the whole window.
      const plan = Math.max(0, 1 - Math.abs(p - DRAWING) * 2.2);
      if (shade.current) shade.current.style.opacity = (1 - plan).toFixed(3);
      if (where.current) {
        where.current.style.opacity = (1 - plan).toFixed(3);
        where.current.style.visibility = plan > 0.5 ? 'hidden' : 'visible';
      }
      if (ring.current) ring.current.style.strokeDashoffset = (1 - p / LAST).toFixed(3);
      setStop(Math.round(p));
      if (Math.abs(p - satAt.current) > LEAVE_SEAT) setSit(null);
      // Only a reload further down, or the keyboard, gets here while the page waits: let them go on.
      if (window.scrollY > 4) setPatient(false);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [progress]);

  useEffect(() => {
    const timer = setTimeout(() => setPatient(false), LONGEST_WAIT);
    return () => clearTimeout(timer);
  }, []);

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
  /** On to the next stop, and after the last one to the rest of the page. */
  const moveOn = () => {
    if (stop < LAST) return show(stop + 1);
    const el = section.current!;
    window.scrollTo({ top: el.offsetTop + el.offsetHeight, behavior: reduced ? 'auto' : 'smooth' });
  };

  const seatId = sit ?? STOPS[stop]!.seat;
  return (
    <section ref={section} className="relative" style={{ height: `${(LAST * LEG + 1) * 100}vh` }} data-waiting={waiting} aria-label="A tour of the hall">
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
                  pickable={(stop === 0 || stop === LAST) && !sit}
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
        <div ref={shade} className="pointer-events-none absolute inset-x-0 bottom-0 h-[62%] bg-[linear-gradient(to_top,var(--color-auditorium)_4%,rgb(7_5_5/0.85)_40%,rgb(7_5_5/0.55)_70%,transparent)] md:h-[42%]" aria-hidden="true" />

        <div className="pointer-events-none absolute inset-x-0 bottom-0 mx-auto grid w-full max-w-[96rem] grid-cols-[1fr_auto] items-end gap-x-4 gap-y-6 px-5 pb-6 sm:px-10 sm:pb-10 md:grid-cols-[minmax(0,25rem)_1fr_auto] md:gap-x-8 xl:grid-cols-[minmax(0,34rem)_1fr_auto]">
          <div className="grid items-end max-md:col-span-2">
            {STOPS.map((s, i) => {
              const Heading = i === 0 ? 'h1' : 'h2';
              return (
                <div
                  key={s.heading}
                  ref={(el) => {
                    captions.current[i] = el;
                  }}
                  // The plan needs the room, so these words go where the seat plan was.
                  className={`[grid-area:1/1] ${s.drawing ? 'max-w-[26rem] max-md:translate-y-28' : ''}`}
                  style={{ opacity: i === 0 ? 1 : 0, pointerEvents: i === 0 ? 'auto' : 'none' }}
                  onFocus={() => show(i)}
                >
                  {/* Most of these words are on the cinema screen itself. */}
                  <Heading className={s.drawing ? 'title mb-6 md:mb-8 md:max-w-[8ch]' : 'sr-only'}>{s.heading}</Heading>
                  <p className="text-lg leading-snug font-medium text-screen sm:text-[1.375rem]">{s.body}</p>
                  {s.links && (
                    <div className="mt-5 flex flex-wrap gap-3 sm:mt-6">
                      {s.links.map((link, n) => (
                        <Link key={link.href} href={link.href} className={`btn ${n === 0 ? 'btn-primary' : 'btn-secondary'}`}>
                          {link.label}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <MoveOn label={STOPS[stop]!.next} first={stop === 0} waiting={waiting} ring={ring} onClick={moveOn} />
          <div ref={where} className="max-md:order-2">
            <WhereYouAre seatId={seatId} place={STOPS[stop]!.place} loading={loading} onSit={sitIn} onStand={sit ? () => setSit(null) : undefined} />
          </div>
        </div>
      </div>
    </section>
  );
}

interface MoveOnProps {
  label: string;
  first: boolean;
  /** The hall isn't ready, so there is nowhere to go yet. */
  waiting: boolean;
  ring: RefObject<SVGCircleElement | null>;
  onClick: () => void;
}

/** Says that the page moves, and moves it. The ring round the arrow fills as the tour goes on, and turns while the hall is set up. */
function MoveOn({ label, first, waiting, ring, onClick }: MoveOnProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={waiting}
      aria-label={waiting ? 'Almost ready' : first ? 'Take a seat' : label}
      className="group pointer-events-auto flex flex-col items-center gap-2 justify-self-center rounded-2xl text-screen max-md:order-3 md:gap-3"
    >
      <span className={`font-semibold md:hidden ${first ? '' : 'invisible'}`}>{waiting ? 'Almost ready' : 'Scroll'}</span>
      <span className="text-center text-lg leading-tight font-semibold text-balance max-md:hidden">{waiting ? 'Almost ready' : label}</span>
      <span className="relative grid size-14 place-items-center rounded-full bg-screen text-auditorium transition-colors duration-500 group-hover:bg-gold group-disabled:bg-auditorium/60 group-disabled:text-screen/40 md:size-16">
        <svg viewBox="0 0 64 64" className={`absolute -inset-1.5 -rotate-90 ${waiting ? 'animate-spin motion-reduce:animate-none' : ''}`} fill="none" strokeWidth="3" aria-hidden="true">
          <circle cx="32" cy="32" r="30" className="stroke-screen/25" />
          <circle ref={ring} cx="32" cy="32" r="30" pathLength={1} strokeDasharray="1" style={{ strokeDashoffset: 1 }} className="stroke-gold" />
          {waiting && <circle cx="32" cy="32" r="30" pathLength={1} strokeDasharray="0.25 0.75" className="stroke-gold" />}
        </svg>
        <svg viewBox="0 0 24 24" className="size-6 data-[first=true]:animate-[move-on_1.6s_ease-in-out_infinite] motion-reduce:animate-none!" data-first={first && !waiting} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 4.5v15M5.5 13l6.5 6.5 6.5-6.5" />
        </svg>
      </span>
    </button>
  );
}

interface WhereProps {
  seatId: string | null;
  place: Stop['place'];
  loading: boolean;
  onSit: (seat: Seat) => void;
  /** Leaves a seat you chose yourself. */
  onStand?: () => void;
}

/** The seat you're in, what it's like, and the plan to move around with. */
function WhereYouAre({ seatId, place, loading, onSit, onStand }: WhereProps) {
  const plan = useRef<HTMLDivElement>(null);
  const facts = useMemo(() => {
    const rows = hallRows(tourHall);
    const scores = scoreHall(tourHall);
    return new Map(tourHall.seats.map((s) => [s.id, { seat: s, line: traitsLine(seatTraits(s, scores.get(s.id)!, seatFacts(tourHall, rows, s))) }]));
  }, []);
  const here = seatId ? facts.get(seatId) : undefined;
  return (
    <div ref={plan} className="pointer-events-auto flex items-center gap-4 md:flex-row-reverse md:items-end md:gap-5">
      <SeatPlan hall={tourHall} seat={here?.seat ?? null} onSit={onSit} className="h-24 w-auto shrink-0 rounded-md sm:h-36" />
      <div className="md:w-52 md:text-right" aria-live="polite">
        <p className="font-semibold text-screen">{here ? `Row ${here.seat.row}, seat ${here.seat.number}` : loading ? 'Setting up the hall…' : place?.name}</p>
        <p className="mt-0.5 text-sm leading-snug text-usher">{here ? `${here.line}.` : loading ? 'You can sit down in a moment.' : place?.about}</p>
        {onStand && (
          <button
            type="button"
            className="btn btn-secondary mt-3 h-10"
            onClick={() => {
              onStand();
              // This button goes away, so the focus goes to the plan beside it.
              plan.current?.querySelector('svg')?.focus({ preventScroll: true });
            }}
          >
            Stand up
          </button>
        )}
      </div>
    </div>
  );
}
