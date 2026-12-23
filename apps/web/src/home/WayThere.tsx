'use client';

import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { wayTo } from '@seatfirst/seat-picker/core';
import { HallBoundary } from '../components/HallBoundary';
import { useCanShowHall } from '../hooks';
import { useReducedMotion } from '../motion';
import { directions } from '../way/words';
import { SeatPlan } from './SeatPlan';
import { tourHall } from './tour';

const HallWalk = lazy(() => import('@seatfirst/seat-picker/tour').then((m) => ({ default: m.HallWalk })));

const FIRST_SEAT = 'J9';
/** Between two parts of the walk, long enough to read where to go next. In ms. */
const PAUSE = 1100;

/**
 * Find my seat, to try: choose a seat on the plan and the way to it is drawn from the door, with the
 * directions beside it. "Walk there" plays it in 3D in the plan's place; nothing 3D loads before that.
 */
export function WayThere() {
  const [seatId, setSeatId] = useState(FIRST_SEAT);
  const seat = tourHall.seats.find((s) => s.id === seatId)!;
  const way = useMemo(() => wayTo(tourHall, [seat])!, [seat]);
  const steps = useMemo(() => directions(way), [way]);
  const lit = useMemo(() => [seat.id], [seat]);

  const can3d = useCanShowHall();
  const [failed, setFailed] = useState(false);
  const reduced = useReducedMotion();
  const [walking, setWalking] = useState(false);
  const [ready, setReady] = useState(false);
  const [step, setStep] = useState(0);
  /** It goes on by itself until you choose a step. Never for people who asked for less motion. */
  const [auto, setAuto] = useState(true);
  const timer = useRef(0);
  const wait = () => window.clearTimeout(timer.current);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const last = steps.length - 1;

  const goOn = () => {
    wait();
    if (auto && !reduced) timer.current = window.setTimeout(() => setStep((s) => Math.min(s + 1, last)), PAUSE);
  };
  const start = () => {
    setStep(0);
    setAuto(true);
    setReady(false);
    setWalking(true);
  };
  const stop = useCallback(() => {
    window.clearTimeout(timer.current);
    setWalking(false);
    setReady(false);
  }, []);
  const choose = (i: number) => {
    wait();
    setAuto(false);
    setStep(i);
  };

  // The line is first drawn when it can be seen.
  const box = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (!entry!.isIntersecting) return;
        setSeen(true);
        watch.disconnect();
      },
      { threshold: 0.4 },
    );
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);

  const shown = walking && ready;
  return (
    <div className="mx-auto grid w-full max-w-[96rem] gap-x-16 gap-y-8 px-5 sm:px-10 lg:grid-cols-[1.35fr_1fr] lg:items-center">
      <div ref={box} className="relative h-[30rem] max-h-[80svh] overflow-hidden rounded-2xl bg-stage sm:h-[44rem] short:h-[85svh]">
        <div className={`absolute inset-0 transition-opacity duration-500 ${shown ? 'opacity-0' : ''}`} inert={shown}>
          <SeatPlan
            hall={tourHall}
            seat={seat}
            onSit={(s) => {
              stop();
              setSeatId(s.id);
            }}
            way={seen ? way.path : []}
            label={`Row ${seat.row}, seat ${seat.number} is chosen, and the way there is drawn from the door.`}
            className="h-full w-full p-5 sm:p-9"
          />
        </div>
        {walking && (
          <HallBoundary
            onFail={() => {
              setFailed(true);
              stop();
            }}
          >
            <Suspense fallback={null}>
              <div className={`absolute inset-0 transition-opacity duration-500 ${ready ? '' : 'pointer-events-none opacity-0'}`} aria-hidden="true">
                <HallWalk
                  hall={tourHall}
                  way={way}
                  step={step}
                  lit={lit}
                  sitIn={seat.id}
                  screenTitle="Enjoy the film"
                  onReady={() => {
                    setReady(true);
                    goOn();
                  }}
                  onArrive={goOn}
                />
                {/* Like a subtitle. On a wide window the step is lit in the list beside it. */}
                <p className="pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-auditorium/90 to-transparent px-5 pt-14 pb-5 text-center text-lg leading-snug font-semibold text-screen lg:hidden">
                  {steps[step]!.title}
                </p>
              </div>
            </Suspense>
          </HallBoundary>
        )}
      </div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 lg:block">
          <h3 className="font-display text-5xl leading-none font-extrabold text-gold sm:text-6xl">
            Row {seat.row}, seat {seat.number}
          </h3>
          {can3d !== false && !failed && (
            <button type="button" className={`btn btn-lg lg:mt-6 ${shown ? 'btn-secondary' : 'btn-primary'}`} aria-busy={walking && !ready} onClick={walking ? stop : start}>
              {!walking ? 'Walk there' : ready ? 'Back to the plan' : 'Opening the hall…'}
            </button>
          )}
        </div>
        <ol className="mt-7 space-y-1 sm:-mx-3">
          {steps.map((d, i) => {
            const now = shown && i === step;
            const words = (
              <>
                <span className={`w-6 shrink-0 font-display text-3xl leading-none font-extrabold tabular-nums ${now ? 'text-gold' : 'text-usher'}`} aria-hidden="true">
                  {i + 1}
                </span>
                <span>
                  <span className={`block text-xl leading-tight font-semibold ${shown && !now ? 'text-usher' : 'text-screen'}`}>{d.title}</span>
                  <span className={`mt-1 block leading-snug ${now ? 'text-screen' : 'text-usher'}`}>{d.detail}</span>
                </span>
              </>
            );
            const look = `flex w-full gap-3.5 rounded-xl py-2.5 text-left transition-colors sm:px-3 ${now ? 'bg-white/[0.07]' : ''}`;
            return (
              <li key={i}>
                {shown ? (
                  <button type="button" aria-current={now ? 'step' : undefined} onClick={() => choose(i)} className={`${look} ${now ? '' : 'hover:bg-white/[0.04]'}`}>
                    {words}
                  </button>
                ) : (
                  <div className={look}>{words}</div>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
