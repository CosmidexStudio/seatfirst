'use client';

import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '../motion';

const MEDIA = '/media/home/';
const START = 78;
const REST = 47;

/** The same film from two seats. Drag the line between them, or move it with the arrow keys. */
export function TwoSeats() {
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(REST);
  const touched = useRef(false);
  const reduced = useReducedMotion();

  // The line crosses once as the picture comes into view, to show that it moves.
  useEffect(() => {
    if (reduced) return;
    let frame = 0;
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry!.isIntersecting) return;
        seen.disconnect();
        const start = performance.now();
        const step = (now: number) => {
          if (touched.current) return;
          const t = Math.min(1, (now - start) / 1600);
          setAt(START + (REST - START) * (1 - (1 - t) ** 4));
          if (t < 1) frame = requestAnimationFrame(step);
        };
        frame = requestAnimationFrame(step);
      },
      { threshold: 0.45 },
    );
    seen.observe(box.current!);
    return () => {
      seen.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [reduced]);

  const move = (value: number) => {
    touched.current = true;
    setAt(Math.min(96, Math.max(4, value)));
  };
  const point = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    move(((e.clientX - r.left) / r.width) * 100);
  };

  return (
    <div
      ref={box}
      className="relative h-[70vh] min-h-[26rem] cursor-ew-resize touch-pan-y overflow-hidden select-none sm:h-[88vh]"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        point(e);
      }}
      onPointerMove={(e) => {
        if (e.buttons) point(e);
      }}
    >
      <img src={`${MEDIA}seat-b12.jpg`} alt="" loading="lazy" decoding="async" draggable={false} className="absolute inset-0 size-full object-cover" />
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - at}% 0 0)` }}>
        <img src={`${MEDIA}seat-j6.jpg`} alt="" loading="lazy" decoding="async" draggable={false} className="absolute inset-0 size-full object-cover" />
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-linear-to-t from-auditorium to-transparent" aria-hidden="true" />

      <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-screen" style={{ left: `${at}%` }} aria-hidden="true">
        <span className="absolute top-1/2 left-1/2 grid size-14 -translate-1/2 place-items-center rounded-full bg-screen text-auditorium">
          <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M8.5 7 3.5 12l5 5M15.5 7l5 5-5 5" />
          </svg>
        </span>
      </div>
      <input
        type="range"
        min={4}
        max={96}
        value={Math.round(at)}
        onChange={(e) => move(Number(e.target.value))}
        className="peer sr-only"
        aria-label="How much of the view from row J you see, against the view from row B"
      />
      <div className="pointer-events-none absolute inset-0 peer-focus-visible:shadow-[inset_0_0_0_3px_var(--color-gold)]" aria-hidden="true" />

      <div className="pointer-events-none absolute inset-x-0 bottom-0 mx-auto flex w-full max-w-[96rem] justify-between gap-6 px-5 pb-6 sm:px-10 sm:pb-10">
        <Label row="Row J" about="In the middle, two thirds back." shown={at > 22} />
        <Label row="Row B" about="Right up close, at the side." shown={at < 78} right />
      </div>
    </div>
  );
}

function Label({ row, about, shown, right = false }: { row: string; about: string; shown: boolean; right?: boolean }) {
  return (
    <p className={`max-w-[16rem] transition-opacity duration-300 ${right ? 'text-right' : ''} ${shown ? '' : 'opacity-0'}`}>
      <span className="block font-display text-4xl leading-none font-extrabold text-screen sm:text-6xl">{row}</span>
      <span className="mt-2 block text-screen/80">{about}</span>
    </p>
  );
}
