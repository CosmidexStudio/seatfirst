import { memo, useMemo, useRef, type KeyboardEvent, type MouseEvent } from 'react';
import { SEAT_DIMENSIONS, hallRows, neighborSeat, type Hall, type Seat, type SeatDirection, type Vec3 } from '@seatfirst/seat-picker/core';
import { nearestSeat, planBox } from './planMath';

const ARROWS: Record<string, SeatDirection> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };

interface SeatPlanProps {
  hall: Hall;
  seat: Seat | null;
  onSit: (seat: Seat) => void;
  /** The way to the seat, drawn as a line from the door. */
  way?: readonly Vec3[];
  /** What the plan shows, for screen readers. Default where you are sitting. */
  label?: string;
  className?: string;
}

/** The hall from above, small: where you are sitting, and a way to sit somewhere else. */
export function SeatPlan({ hall, seat, onSit, way, label, className = '' }: SeatPlanProps) {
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
      aria-label={`${label ?? (seat ? `You are in row ${seat.row}, seat ${seat.number}.` : 'The whole hall.')} Arrow keys move to another seat.`}
      tabIndex={0}
      onClick={click}
      onKeyDown={key}
    >
      <rect x={-hall.screen.width / 2} y={hall.screen.z - 0.35} width={hall.screen.width} height={0.28} rx={0.14} fill={way ? 'var(--color-screen)' : 'var(--color-gold)'} />
      <Seats hall={hall} />
      {way && way.length > 0 && <Way way={way} />}
      {seat && <circle cx={seat.position[0]} cy={seat.position[2]} r={0.62} fill="var(--color-gold)" stroke="var(--color-auditorium)" strokeWidth={0.22} />}
    </svg>
  );
}

/** Drawn anew from the door for every new way. */
function Way({ way }: { way: readonly Vec3[] }) {
  const d = `M${way.map(([x, , z]) => `${x.toFixed(2)} ${z.toFixed(2)}`).join('L')}`;
  const [x, , z] = way[0]!;
  return (
    <g className="pointer-events-none">
      <path key={d} d={d} pathLength={1} className="way-line" fill="none" stroke="var(--color-gold)" strokeWidth={0.2} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x} cy={z} r={0.24} fill="var(--color-gold)" />
      <text x={x} y={z - 0.55} textAnchor={x < 0 ? 'start' : 'end'} fontSize={0.62} className="fill-screen font-semibold">
        Door
      </text>
    </g>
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
