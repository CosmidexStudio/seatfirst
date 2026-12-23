'use client';

import { useId, useState } from 'react';
import type { Hall } from '@seatfirst/seat-picker/core';

interface HallCardProps {
  hall: Hall;
  /** Its number in the cinema, if it has one. */
  number?: number;
}

/** The cinema and its free seats, quietly: the film and the hall are named at the top of the page. Details are one click away. */
export function HallCard({ hall, number }: HallCardProps) {
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  const free = hall.seats.filter((s) => s.status === 'available').length;
  const rows = hall.risers.map((r) => r.rowLabel);
  const screenShape = hall.screen.curveRadius ? 'curved' : 'flat';
  const sound = hall.speakers.some((s) => s.channel === 'Lrs') ? '7.1 surround' : '5.1 surround';

  return (
    <section aria-label={`About ${hall.name}`} className="max-w-xs">
      <h2 className="text-lg leading-tight font-semibold text-screen">{hall.theaterName}</h2>
      <p className="mt-0.5 text-sm text-screen">
        <span className="font-semibold tabular-nums">{free}</span>
        <span className="text-usher"> of {hall.seats.length} seats free</span>
      </p>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={detailsId}
        onClick={() => setOpen((v) => !v)}
        className="mt-1 hidden rounded-sm text-sm text-projector underline decoration-projector/40 underline-offset-4 hover:decoration-projector sm:inline-block"
      >
        {open ? 'Hide hall details' : 'Hall details'}
      </button>
      <dl id={detailsId} hidden={!open} className="mt-2 grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm sm:grid">
        <dt className="text-usher">Hall</dt>
        <dd>
          {number && `${number}, `}
          {hall.name}
        </dd>
        <dt className="text-usher">Screen</dt>
        <dd>
          {hall.screen.width} m wide, {screenShape}
        </dd>
        <dt className="text-usher">Sound</dt>
        <dd>{sound}</dd>
        <dt className="text-usher">Rows</dt>
        <dd>
          {rows[0]} to {rows[rows.length - 1]}, front to back
        </dd>
      </dl>
    </section>
  );
}
