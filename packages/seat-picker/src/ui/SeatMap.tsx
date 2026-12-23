import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { SEAT_DIMENSIONS, riserFrontZAt, screenZAt } from '../layout/geometry';
import { seatLabel } from '../selection/navigation';
import { isAccessible } from '../selection/rows';
import { useHallData, usePicker, usePickerStore } from '../state/context';
import { useSeatKeys } from '../state/useSeatKeys';
import { traitsSpoken } from '../selection/traits';
import type { Hall, Seat } from '../types';

/**
 * The flat, top-down seat map: the screen at the top, every seat a real button
 * with a full spoken label. A fallback for devices without WebGL and the
 * accessible way to pick seats. Seat status shows as a glyph as well as a color.
 */
export function SeatMap({ coarse }: { coarse: boolean }) {
  const { hall, rows, traits, palette, formatPrice } = useHallData();
  const store = usePickerStore();
  const selected = usePicker((s) => s.selected);
  const focused = usePicker((s) => s.focused);
  const suggestion = usePicker((s) => s.suggestion);
  const keys = useSeatKeys();
  const scroller = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ w: 0, h: 0 });

  // Fit the plan into the space available; below a readable size, scroll instead.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const measure = () => {
      const cs = getComputedStyle(el);
      const padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
      const padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
      setRoom({ w: el.clientWidth - padX, h: el.clientHeight - padY });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { width: W, depth: D } = hall.room;
  const minScale = coarse ? 52 : 22; // px per meter: keeps seats big enough to hit
  const fit = Math.min(room.w / W, room.h / D);
  const scale = Math.max(minScale, Number.isFinite(fit) ? fit : minScale);

  // When the plan is wider than the view (phones), open it centered on the screen's axis.
  const measured = room.w > 0;
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && measured) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
  }, [hall.id, measured]);

  // Bring your seats, or the suggested ones, into the clear upper part of the view.
  const reveal = useCallback((id: string | undefined, behavior: ScrollBehavior) => {
    const el = scroller.current;
    const seat = id && el?.querySelector<HTMLElement>(`[data-seat="${id}"]`);
    if (!el || !seat) return;
    const box = el.getBoundingClientRect();
    const at = seat.getBoundingClientRect();
    el.scrollBy({
      top: at.top + at.height / 2 - (box.top + box.height * 0.36),
      left: at.left + at.width / 2 - (box.left + box.width / 2),
      behavior,
    });
  }, []);
  useLayoutEffect(() => {
    if (measured) reveal(store.getState().selected[0], 'instant');
  }, [store, hall.id, measured, reveal]);
  const suggestedFirst = suggestion?.ids[0];
  useEffect(() => {
    if (!measured) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    reveal(suggestedFirst, still ? 'instant' : 'smooth');
  }, [suggestedFirst, measured, reveal]);

  // Back from the seat view: keyboard focus returns to the seat you sat in.
  useLayoutEffect(() => {
    const id = store.getState().focused;
    const active = document.activeElement;
    const lost = !active || active === document.body || active.classList.contains('sf-canvas');
    if (id && lost) stage.current?.querySelector<HTMLButtonElement>(`[data-seat="${id}"]`)?.focus({ preventScroll: false });
  }, [store]);

  const selectedSet = new Set(selected);
  const suggested = new Set(suggestion?.ids ?? []);
  const firstFree = useMemo(() => hall.seats.find((s) => s.status === 'available')?.id ?? hall.seats[0]?.id, [hall.seats]);
  const tabStop = focused && hall.seats.some((s) => s.id === focused) ? focused : firstFree;

  const colorOf = (seat: Seat): string => {
    if (selectedSet.has(seat.id)) return palette.seat.selected;
    if (seat.status === 'available' && isAccessible(seat)) return palette.accessible;
    return palette.seat[seat.status];
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const id = keys(e);
    if (id) stage.current?.querySelector<HTMLButtonElement>(`[data-seat="${id}"]`)?.focus();
  };

  return (
    <div className="sf-map" ref={scroller}>
      <div
        className="sf-map-stage"
        ref={stage}
        style={{ width: W * scale, height: D * scale }}
        role="group"
        aria-label={`Seat map of ${hall.name}. The screen is at the top. Use arrow keys to move between seats and Enter to select.`}
        onKeyDown={onKeyDown}
      >
        {/* Scrolled sideways, the row letters stay at the edge. */}
        {coarse && (
          <div className="sf-map-letters" aria-hidden="true">
            {rows.map((row) => (
              <span key={row.label} style={{ top: row.seats[0]!.position[2] * scale }}>
                {row.label}
              </span>
            ))}
          </div>
        )}
        <MapPlan hall={hall} rows={rows} exitColor={palette.exitSign} letters={!coarse} />
        {hall.seats.map((seat) => {
          const isSelected = selectedSet.has(seat.id);
          const free = seat.status === 'available';
          const { width, depth } = SEAT_DIMENSIONS[seat.type];
          return (
            <button
              key={seat.id}
              type="button"
              className="sf-map-seat"
              data-seat={seat.id}
              data-status={seat.status}
              data-selected={isSelected}
              data-suggested={suggested.has(seat.id)}
              tabIndex={seat.id === tabStop ? 0 : -1}
              aria-pressed={free || isSelected ? isSelected : undefined}
              aria-disabled={!free && !isSelected ? true : undefined}
              aria-label={`${seatLabel(seat, isSelected)}, ${formatPrice(seat.price)}. ${traitsSpoken(traits.get(seat.id)!)}`}
              style={
                {
                  left: (seat.position[0] + W / 2) * scale,
                  top: seat.position[2] * scale,
                  width: width * scale * 0.84,
                  height: Math.min(depth, 0.7) * scale * 0.8,
                  transform: `translate(-50%, -50%) rotate(${-seat.rotationY}rad)`,
                  '--sf-seat': colorOf(seat),
                } as CSSProperties
              }
              onClick={() => store.getState().toggleSeat(seat)}
              onFocus={() => store.getState().setFocused(seat.id)}
              onPointerEnter={() => store.getState().setHovered(seat.id)}
              onPointerLeave={() => {
                if (store.getState().hovered === seat.id) store.getState().setHovered(null);
              }}
            >
              <SeatGlyph seat={seat} selected={isSelected} />
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The shape on a seat: check (yours), slash (booked), ring (held), wheelchair, or nothing (free). */
function SeatGlyph({ seat, selected }: { seat: Seat; selected: boolean }) {
  let path: ReactNode = null;
  if (selected) path = <path d="m2.5 5.2 1.8 1.8 3.4-3.6" />;
  else if (seat.status === 'booked' || seat.status === 'blocked') path = <path d="M2.8 7.2 7.2 2.8" />;
  else if (seat.status === 'held') path = <circle cx="5" cy="5" r="2.1" />;
  else if (isAccessible(seat)) {
    path = (
      <>
        <circle cx="5" cy="2.2" r="0.9" fill="currentColor" stroke="none" />
        <path d="M5 3.8v2.6h2.4l1 2" />
        <path d="M3.6 5a2.3 2.3 0 1 0 2.9 3" />
      </>
    );
  }
  if (!path) return null;
  return (
    <svg viewBox="0 0 10 10" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round">
      {path}
    </svg>
  );
}

/** Walls, screen, riser steps, pillars, railings, exits and row letters, drawn in meters. */
function MapPlan({
  hall,
  rows,
  exitColor,
  letters,
}: {
  hall: Hall;
  rows: ReturnType<typeof useHallData>['rows'];
  exitColor: string;
  letters: boolean;
}) {
  const { width: W, depth: D } = hall.room;
  const { screen } = hall;

  const curve = (zAt: (x: number) => number, from: number, to: number) => {
    const steps = 24;
    return Array.from({ length: steps + 1 }, (_, i) => {
      const x = from + ((to - from) * i) / steps;
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(3)} ${zAt(x).toFixed(3)}`;
    }).join(' ');
  };

  return (
    <svg className="sf-map-plan" viewBox={`${-W / 2} 0 ${W} ${D}`} aria-hidden="true">
      <rect x={-W / 2} y={0} width={W} height={D} className="sf-map-floor" />
      {hall.risers.slice(1).map((r) => (
        <path key={r.rowLabel + r.z} d={curve((x) => riserFrontZAt(r, x), -W / 2, W / 2)} className="sf-map-step" />
      ))}
      <path d={curve((x) => screenZAt(hall, x), -screen.width / 2, screen.width / 2)} className="sf-map-screen" />
      <text x={0} y={screen.z + 0.9} className="sf-map-label" textAnchor="middle">
        Screen
      </text>
      {hall.obstructions.map((o, i) => (
        <rect
          key={i}
          x={o.position[0] - o.size[0] / 2}
          y={o.position[2] - Math.max(o.size[2], 0.08) / 2}
          width={o.size[0]}
          height={Math.max(o.size[2], 0.08)}
          className={o.kind === 'pillar' ? 'sf-map-pillar' : 'sf-map-railing'}
        />
      ))}
      {hall.exits.map((exit, i) => {
        const [x, , z] = exit.position;
        const onBack = Math.abs(z - D) < 0.01;
        const tx = onBack ? x : x < 0 ? x + 0.25 : x - 0.25;
        const ty = onBack ? z - 0.3 : z + 0.15;
        return (
          <text key={i} x={tx} y={ty} fill={exitColor} className="sf-map-exit" textAnchor={onBack ? 'middle' : x < 0 ? 'start' : 'end'}>
            Exit
          </text>
        );
      })}
      {letters && rows.map((row) => {
        const first = row.seats[0]!;
        const last = row.seats[row.seats.length - 1]!;
        return (
          <g key={row.label} className="sf-map-row">
            <text x={first.position[0] - 0.75} y={first.position[2] + 0.13} textAnchor="middle">
              {row.label}
            </text>
            <text x={last.position[0] + 0.75} y={last.position[2] + 0.13} textAnchor="middle">
              {row.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
