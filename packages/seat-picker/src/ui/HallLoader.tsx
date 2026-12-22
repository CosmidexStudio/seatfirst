'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { SEAT_DIMENSIONS } from '../layout/geometry';
import { planeMatrix, type Plane } from '../scene/overview';
import { isAccessible } from '../selection/rows';
import { PALETTES, type SeatPickerTheme } from '../theme';
import type { Hall } from '../types';
import { loaderRows } from './loaderPlan';
import './hall-loader.css';

export interface HallLoaderProps {
  hall: Hall;
  theme?: SeatPickerTheme;
  /** Written on the cinema screen, and said by screen readers. */
  label?: string;
  /** The hall is on screen: fade out and get out of the way. */
  done?: boolean;
}

/** Fade-out time; matches .sf-loader in hall-loader.css. */
const FADE_MS = 700;
/** CSS pixels per meter for the pieces, before the camera scales them. */
const PX = 40;
/** Seats are drawn at the height of their cushions. */
const CUSHION_Y = 0.45;

/**
 * What stands in while the 3D hall loads: its seats and screen, drawn flat in
 * the places the 3D camera will show them, so they turn into the real ones.
 * Light from the screen passes back over the rows meanwhile.
 *
 * Building the hall keeps the page's main thread busy, so only opacity is
 * animated, one layer per row: the browser can run that on its own meanwhile.
 * Every loader keeps to the same clock, so a page can show one while the
 * picker's code downloads and the picker's own takes over without a jump.
 */
export function HallLoader({ hall, theme = 'dark', label = 'Setting up the hall', done = false }: HallLoaderProps) {
  const root = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [gone, setGone] = useState(false);
  const palette = PALETTES[theme];
  const rows = useMemo(() => loaderRows(hall), [hall]);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  useLayoutEffect(() => {
    for (const a of root.current?.getAnimations?.({ subtree: true }) ?? []) {
      if (a instanceof CSSAnimation && a.animationName.startsWith('sf-loader')) a.startTime = 0;
    }
  }, [rows, size]);

  useEffect(() => {
    if (!done) return;
    const t = window.setTimeout(() => setGone(true), FADE_MS + 100);
    return () => window.clearTimeout(t);
  }, [done]);

  if (gone) return null;
  const { screen } = hall;
  const lay = (plane: Plane) =>
    size && size.width > 0 && size.height > 0 ? `matrix3d(${planeMatrix(hall, size.width, size.height, plane).join(',')})` : 'scale(0)';
  return (
    <div ref={root} className="sf-loader" data-done={done} style={{ background: palette.background }} role="status">
      <div
        className="sf-loader-screen"
        style={{
          width: screen.width * PX,
          height: screen.height * PX,
          fontSize: screen.height * PX * 0.16,
          color: palette.screenText,
          background: `linear-gradient(${palette.screenTop}, ${palette.screenBottom})`,
          transform: lay({
            origin: [-screen.width / 2, screen.bottomY + screen.height, screen.z],
            right: [1 / PX, 0, 0],
            down: [0, -1 / PX, 0],
          }),
        }}
      >
        {!done && <span>{label}</span>}
      </div>
      {rows.map((row, i) => (
        <svg
          key={row.z}
          className="sf-loader-row"
          aria-hidden="true"
          width={row.width * PX}
          height={row.depth * PX}
          viewBox={`${row.x} ${row.z} ${row.width} ${row.depth}`}
          style={
            {
              transform: lay({ origin: [row.x, row.y + CUSHION_Y, row.z], right: [1 / PX, 0, 0], down: [0, row.slope / PX, 1 / PX] }),
              '--sf-loader-turn': (i + 1) / rows.length,
            } as CSSProperties
          }
        >
          {row.seats.map((s) => {
            const w = SEAT_DIMENSIONS[s.type].width * 0.84;
            const d = SEAT_DIMENSIONS[s.type].depth * 0.7;
            const [x, , z] = s.position;
            return (
              <rect
                key={s.id}
                x={x - w / 2}
                y={z - d / 2}
                width={w}
                height={d}
                rx={0.14}
                fill={s.status === 'available' && isAccessible(s) ? palette.accessible : palette.seat[s.status]}
                transform={`rotate(${(-s.rotationY * 180) / Math.PI} ${x} ${z})`}
              />
            );
          })}
        </svg>
      ))}
    </div>
  );
}
