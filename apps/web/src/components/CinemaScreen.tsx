'use client';

import { Suspense, lazy, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { screenFrame, screenSeat } from '@seatfirst/seat-picker/core';
import { stillSrc, type Movie } from '../data/movies';
import { tourHall } from '../home/tour';
import { useCanShowHall } from '../hooks';
import { FilmStill } from './FilmStill';
import { HallBoundary } from './HallBoundary';

const HallScreening = lazy(() => import('@seatfirst/seat-picker/tour').then((m) => ({ default: m.HallScreening })));

/**
 * A film on the screen of the stadium hall, seen from a good seat. The picture is
 * there at once, glowing in the dark; the hall appears around it when it has loaded.
 * Fills its (positioned) parent.
 */
export function CinemaScreen({ films, current }: { films: readonly Movie[]; current: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [aspect, setAspect] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setAspect(el.clientWidth / Math.max(1, el.clientHeight));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const live = useCanShowHall();
  const [ready, setReady] = useState(false);
  const slides = useMemo(
    () =>
      films.map((m) => ({
        picture: stillSrc(m),
        title: m.still.title,
        font: '800 {size} "Big Shoulders Display Variable"',
        color: m.still.ink,
        place: m.still.place,
        glow: m.still.glow,
      })),
    [films],
  );
  const seat = useMemo(() => (aspect ? screenSeat(tourHall, aspect) : null), [aspect]);
  const frame = seat && aspect ? screenFrame(tourHall, seat, aspect) : null;
  const film = films[current]!;

  return (
    <div ref={box} className="absolute inset-0 overflow-hidden" aria-hidden="true">
      {frame && (
        <div
          className="absolute"
          style={{ left: `${frame.left * 100}%`, top: `${frame.top * 100}%`, width: `${frame.width * 100}%` }}
        >
          <div className="absolute inset-0 scale-110 opacity-40 blur-[80px] transition-colors duration-500" style={{ background: film.still.glow }} />
          <FilmStill movie={film} />
        </div>
      )}
      {live && seat && (
        <HallBoundary>
          <Suspense fallback={null}>
            <div className={`absolute inset-0 transition-opacity duration-1000 ${ready ? '' : 'opacity-0'}`}>
              <HallScreening hall={tourHall} seat={seat.id} slides={slides} current={current} onReady={() => setReady(true)} />
            </div>
          </Suspense>
        </HallBoundary>
      )}
    </div>
  );
}
