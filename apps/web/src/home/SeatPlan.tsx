import { memo, useMemo, useRef, type KeyboardEvent, type MouseEvent } from 'react';
import { SEAT_DIMENSIONS, hallRows, neighborSeat, type Hall, type Seat, type SeatDirection } from '@seatfirst/seat-picker/core';
import { nearestSeat, planBox } from './planMath';

const ARROWS: Record<string, SeatDirection> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };

/** The hall from above, small: where you are sitting, and a way to sit somewhere else. */
export function SeatPlan({ hall, seat, onSit, className = '' }: { hall: Hall; seat: Seat | null; onSit: (seat: Seat) => void; className?: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const rows = useMemo(() => hallRows(hall), [hall]);
  const box = planBox(hall);

  const click = (e: MouseEvent) => {
    const m = svg.current?.getScreenCTM();
    if (!m) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const hit = nearestSeat(hall, p.x, p.y);
    if (hit) onSit(hit);
  };
  const key = (e: KeyboardEvent) => {
    const dir = ARROWS[e.key];
    if (!dir) return;
    e.preventDefault();
    const middle = rows[Math.floor(rows.length / 2)]?.seats;
    const next = seat ? neighborSeat(rows, seat.id, dir) : middle?.[Math.floor(middle.length / 2)];
    if (next) onSit(next);
  };

  return (
    <svg
      ref={svg}
      viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`}
      className={`cursor-pointer touch-manipulation ${className}`}
      role="application"
      aria-roledescription="seat plan"
      aria-label={`${seat ? `You are in row ${seat.row}, seat ${seat.number}.` : 'The whole hall.'} Arrow keys move to another seat.`}
      tabIndex={0}
      onClick={click}
      onKeyDown={key}
    >
      <rect x={-hall.screen.width / 2} y={hall.screen.z - 0.35} width={hall.screen.width} height={0.28} rx={0.14} fill="var(--color-gold)" />
      <Seats hall={hall} />
      {seat && <circle cx={seat.position[0]} cy={seat.position[2]} r={0.62} fill="var(--color-gold)" stroke="var(--color-auditorium)" strokeWidth={0.22} />}
    </svg>
  );
}

const Seats = memo(function Seats({ hall }: { hall: Hall }) {
  return hall.seats.map((s) => {
    const { width, depth } = SEAT_DIMENSIONS[s.type];
    const w = width * 0.78;
    const d = depth * 0.66;
    return (
      <rect
        key={s.id}
        x={s.position[0] - w / 2}
        y={s.position[2] - d / 2}
        width={w}
        height={d}
        rx={0.12}
        transform={`rotate(${(-s.rotationY * 180) / Math.PI} ${s.position[0]} ${s.position[2]})`}
        className="fill-screen/35 hover:fill-screen"
      />
    );
  });
});
