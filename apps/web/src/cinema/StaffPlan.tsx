'use client';

import { memo, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { SEAT_DIMENSIONS, hallRows, neighborSeat, screenZAt, type Hall, type Seat, type SeatDirection } from '@seatfirst/seat-picker/core';
import { nearestSeat } from '../home/planMath';

const ARROWS: Record<string, SeatDirection> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };

interface StaffPlanProps {
  hall: Hall;
  /** A seat's color. */
  fill: (seat: Seat) => string;
  selected: ReadonlySet<string>;
  /** One seat, a row or everything in a dragged box. `add` never takes seats out of the selection. */
  onPick: (seats: Seat[], add: boolean) => void;
  onClear: () => void;
  /** A seat in words, shown under the plan for the one pointed at. */
  describe: (seat: Seat) => string;
  label: string;
  /** Under the plan while no seat is pointed at. */
  hint: string;
}

type Point = { x: number; z: number };

/**
 * A hall from above for the people who run it. Click seats to select them, a row's letter for the
 * whole row, or drag a box with a mouse. With the keyboard: arrows, Space, R for the row, Escape.
 */
export function StaffPlan({ hall, fill, selected, onPick, onClear, describe, label, hint }: StaffPlanProps) {
  const svg = useRef<SVGSVGElement>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [pointed, setPointed] = useState<string | null>(null);
  const [keys, setKeys] = useState(false);
  const [clicked, setClicked] = useState(false);
  const [box, setBox] = useState<{ from: Point; to: Point } | null>(null);
  const rows = useMemo(() => hallRows(hall), [hall]);
  const byId = useMemo(() => new Map(hall.seats.map((s) => [s.id, s])), [hall]);

  // The empty floor before the first row is long: leave most of it out by moving the screen closer.
  const area = useMemo(() => {
    const zs = hall.seats.map((s) => s.position[2]);
    const seatsHalf = Math.max(...hall.seats.map((s) => Math.abs(s.position[0]))) + 0.4;
    const half = Math.max(hall.screen.width / 2, seatsHalf + 1.1) + 0.2;
    const skip = Math.max(0, Math.min(...zs) - hall.screen.z - 3);
    return { half, letters: seatsHalf + 0.55, skip, top: hall.screen.z - 0.5, bottom: Math.max(...zs) - skip + 0.9 };
  }, [hall]);
  const screen = useMemo(() => {
    const half = hall.screen.width / 2;
    return Array.from({ length: 13 }, (_, i) => {
      const x = -half + (i / 12) * hall.screen.width;
      return `${i ? 'L' : 'M'}${x.toFixed(2)} ${screenZAt(hall, x).toFixed(2)}`;
    }).join('');
  }, [hall]);

  const at = (e: PointerEvent): Point | null => {
    const m = svg.current?.getScreenCTM();
    if (!m) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, z: p.y + area.skip };
  };
  const seatAt = (p: Point | null) => (p ? nearestSeat(hall, p.x, p.z, 0.55) : null);

  const down = (e: PointerEvent<SVGSVGElement>) => {
    setKeys(false);
    setClicked(true);
    if (e.button !== 0 || (e.target as Element).closest('[data-row]')) return;
    const p = at(e);
    if (!p) return;
    if (e.pointerType === 'mouse') svg.current?.setPointerCapture(e.pointerId);
    setBox({ from: p, to: p });
  };
  const move = (e: PointerEvent) => {
    const p = at(e);
    if (e.pointerType === 'mouse') setPointed(seatAt(p)?.id ?? null);
    if (box && p && e.pointerType === 'mouse') setBox({ ...box, to: p });
  };
  const up = () => {
    if (!box) return;
    const { from, to } = box;
    setBox(null);
    if (Math.hypot(to.x - from.x, to.z - from.z) < 0.4) {
      const seat = seatAt(from);
      if (!seat) return;
      setCursor(seat.id);
      setPointed(seat.id);
      onPick([seat], false);
      return;
    }
    const inside = (v: number, a: number, b: number) => v >= Math.min(a, b) && v <= Math.max(a, b);
    const seats = hall.seats.filter((s) => inside(s.position[0], from.x, to.x) && inside(s.position[2], from.z, to.z));
    if (seats.length > 0) onPick(seats, true);
  };

  const key = (e: KeyboardEvent) => {
    const seat = cursor ? byId.get(cursor) : undefined;
    const dir = ARROWS[e.key];
    if (dir) {
      const start = rows[Math.floor(rows.length / 2)]!.seats;
      const next = seat ? neighborSeat(rows, seat.id, dir) : start[Math.floor(start.length / 2)];
      if (next) setCursor(next.id);
    } else if ((e.key === ' ' || e.key === 'Enter') && seat) onPick([seat], false);
    else if (e.key.toLowerCase() === 'r' && seat && !e.ctrlKey && !e.metaKey) onPick(rows.find((r) => r.label === seat.row)!.seats, false);
    else if (e.key === 'Escape') onClear();
    else return;
    e.preventDefault();
    setKeys(true);
    setClicked(false);
    setPointed(null);
  };

  const shown = byId.get((keys ? cursor : pointed) ?? '');
  const ring = keys && cursor ? byId.get(cursor) : undefined;

  return (
    <div>
      <svg
        ref={svg}
        viewBox={`${-area.half} ${area.top} ${area.half * 2} ${area.bottom - area.top}`}
        className={`block max-h-[68vh] w-full cursor-pointer touch-manipulation rounded-lg select-none ${clicked ? 'outline-none' : ''}`}
        role="application"
        aria-roledescription="seat plan"
        aria-label={`${label}. Arrow keys move between seats, Space selects one, R its row, Escape clears.`}
        tabIndex={0}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => setBox(null)}
        onPointerLeave={() => setPointed(null)}
        onKeyDown={key}
        onBlur={() => setClicked(false)}
      >
        <path d={screen} fill="none" stroke="var(--color-screen)" strokeWidth="0.2" strokeLinecap="round" />
        <g transform={`translate(0 ${-area.skip})`}>
          {rows.map((row) =>
            [-1, 1].map((side) => {
              const z = row.seats[side < 0 ? 0 : row.seats.length - 1]!.position[2];
              return (
                <g key={`${row.label}${side}`} data-row={row.label} onClick={() => onPick(row.seats, false)} className="group/row">
                  <rect x={side * area.letters - 0.5} y={z - 0.5} width="1" height="1" rx="0.25" className="fill-transparent group-hover/row:fill-white/10" />
                  <text x={side * area.letters} y={z + 0.19} textAnchor="middle" fontSize="0.52" className="fill-usher font-medium group-hover/row:fill-screen">
                    {row.label}
                  </text>
                </g>
              );
            }),
          )}
          <Seats hall={hall} fill={fill} selected={selected} />
          {ring && <circle cx={ring.position[0]} cy={ring.position[2]} r="0.62" fill="none" stroke="var(--color-gold)" strokeWidth="0.12" />}
          {box && (
            <rect
              x={Math.min(box.from.x, box.to.x)}
              y={Math.min(box.from.z, box.to.z)}
              width={Math.abs(box.to.x - box.from.x)}
              height={Math.abs(box.to.z - box.from.z)}
              className="fill-white/10 stroke-screen"
              strokeWidth="0.05"
            />
          )}
        </g>
      </svg>
      <p className="mt-4 min-h-6 text-center text-[0.9375rem] text-usher" aria-live={keys ? 'polite' : 'off'}>
        {shown ? <span className="text-screen">{`${describe(shown)}${keys && selected.has(shown.id) ? ' Selected.' : ''}`}</span> : hint}
      </p>
    </div>
  );
}

const Seats = memo(function Seats({ hall, fill, selected }: Pick<StaffPlanProps, 'hall' | 'fill' | 'selected'>) {
  return hall.seats.map((s) => {
    const { width, depth } = SEAT_DIMENSIONS[s.type];
    const w = width - 0.12;
    const d = Math.min(depth, 0.95) - 0.22;
    const on = selected.has(s.id);
    return (
      <g key={s.id} transform={`translate(${s.position[0]} ${s.position[2]}) rotate(${(-s.rotationY * 180) / Math.PI})`}>
        {on && <rect x={-w / 2 - 0.11} y={-d / 2 - 0.11} width={w + 0.22} height={d + 0.22} rx="0.2" className="fill-screen" />}
        {on && <rect x={-w / 2 - 0.03} y={-d / 2 - 0.03} width={w + 0.06} height={d + 0.06} rx="0.14" className="fill-auditorium" />}
        <rect x={-w / 2} y={-d / 2} width={w} height={d} rx="0.12" fill={fill(s)} />
        {s.status === 'blocked' && <path d={`M${-w / 2} ${-d / 2}L${w / 2} ${d / 2}M${w / 2} ${-d / 2}L${-w / 2} ${d / 2}`} className="stroke-usher" strokeWidth="0.07" />}
      </g>
    );
  });
});
