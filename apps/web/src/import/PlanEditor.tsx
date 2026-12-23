import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent } from 'react';
import { SEAT_DIMENSIONS, draftRows, fitRowCurve, type HallDraft } from '@seatfirst/seat-picker/core';
import { SEAT_TYPES, TYPE_COLORS } from './seatTypes';

export type PlanTool = 'select' | 'seat' | 'pillar' | 'look';

interface PlanEditorProps {
  draft: HallDraft;
  /** Where the screen will be: its z and width (the builder's, so the plan matches the 3D hall). */
  screen: { z: number; width: number } | null;
  selected: ReadonlySet<number>;
  onSelect: (next: Set<number>) => void;
  /** Double-click: the seat's whole row. */
  onSelectRow: (index: number) => void;
  /** Commit a drag: move the selection by dx, dz meters. */
  onMove: (dx: number, dz: number) => void;
  /** What a click on the plan does: select, add a seat, or add (or, on one, remove) a pillar. With `look`, dragging moves the plan. */
  tool: PlanTool;
  onPlace: (x: number, z: number) => void;
  onRemovePillar: (index: number) => void;
  /** Changes when the plan is replaced (a new source), to fit the view to it again. */
  fitKey: number;
}

type Drag =
  | { kind: 'box'; from: [number, number]; to: [number, number]; additive: boolean }
  | { kind: 'move'; from: [number, number]; to: [number, number] }
  | { kind: 'pan'; client: [number, number]; view: View };

interface View {
  x: number;
  y: number;
  w: number;
  h: number;
}

const SNAP = 0.05;
const snap = (v: number) => Math.round(v / SNAP) * SNAP;

/**
 * The hall seen from above, as a blueprint: the screen at the top, seats drawn
 * to size and turned the way they face, row letters at the left.
 */
export function PlanEditor({ draft, screen, selected, onSelect, onSelectRow, onMove, tool, onPlace, onRemovePillar, fitKey }: PlanEditorProps) {
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  // Null: fit the plan. The view freezes once the plan is worked on, so it doesn't jump as seats are added or moved.
  const [zoom, setZoom] = useState<View | null>(null);
  const [fittedFor, setFittedFor] = useState(fitKey);
  if (fittedFor !== fitKey) {
    setFittedFor(fitKey);
    setZoom(null);
  }

  const rows = useMemo(() => draftRows(draft), [draft]);
  const center = useMemo(() => fitRowCurve(rows), [rows]);
  const extent = useMemo(() => {
    const xs = draft.seats.map((s) => s.x);
    const zs = draft.seats.map((s) => s.z);
    if (xs.length === 0) return { minX: -6, maxX: 6, minZ: -1, maxZ: 10 };
    const half = Math.max(...xs.map(Math.abs), (screen?.width ?? 0) / 2) + 1.6;
    return { minX: -half, maxX: half, minZ: Math.min(...zs, screen?.z ?? Infinity) - 2.2, maxZ: Math.max(...zs) + 1.4 };
  }, [draft.seats, screen]);
  const fit: View = { x: extent.minX, y: extent.minZ, w: extent.maxX - extent.minX, h: extent.maxZ - extent.minZ };
  const view = zoom ?? fit;

  const toPlan = (clientX: number, clientY: number): [number, number] => {
    const el = svg.current;
    const m = el?.getScreenCTM();
    if (!el || !m) return [0, 0];
    const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
    return [p.x, p.y];
  };

  const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    svg.current?.setPointerCapture(e.pointerId);
    if (!zoom) setZoom(view);
    if (tool === 'look' || e.button === 1 || e.altKey) {
      setDrag({ kind: 'pan', client: [e.clientX, e.clientY], view });
      return;
    }
    const at = toPlan(e.clientX, e.clientY);
    if (tool !== 'select') {
      const pillar = (e.target as Element).closest<SVGElement>('[data-pillar]');
      if (tool === 'pillar' && pillar) onRemovePillar(Number(pillar.dataset.pillar));
      else onPlace(snap(at[0]), snap(at[1]));
      return;
    }
    const hit = (e.target as Element).closest<SVGGElement>('[data-seat]');
    if (!hit) {
      setDrag({ kind: 'box', from: at, to: at, additive: e.shiftKey || e.ctrlKey || e.metaKey });
      return;
    }
    const index = Number(hit.dataset.seat);
    if (e.shiftKey || e.ctrlKey || e.metaKey) {
      const next = new Set(selected);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      onSelect(next);
      return;
    }
    if (!selected.has(index)) onSelect(new Set([index]));
    setDrag({ kind: 'move', from: at, to: at });
  };

  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!drag) return;
    if (drag.kind === 'pan') {
      const el = svg.current!;
      const k = drag.view.w / el.clientWidth;
      setZoom({ ...drag.view, x: drag.view.x - (e.clientX - drag.client[0]) * k, y: drag.view.y - (e.clientY - drag.client[1]) * k });
      return;
    }
    setDrag({ ...drag, to: toPlan(e.clientX, e.clientY) });
  };

  const onPointerUp = () => {
    if (drag?.kind === 'move') {
      const dx = snap(drag.to[0] - drag.from[0]);
      const dz = snap(drag.to[1] - drag.from[1]);
      if (dx !== 0 || dz !== 0) onMove(dx, dz);
    } else if (drag?.kind === 'box') {
      const [x0, x1] = [Math.min(drag.from[0], drag.to[0]), Math.max(drag.from[0], drag.to[0])];
      const [z0, z1] = [Math.min(drag.from[1], drag.to[1]), Math.max(drag.from[1], drag.to[1])];
      const tiny = x1 - x0 < 0.05 && z1 - z0 < 0.05;
      const next = new Set(drag.additive ? selected : []);
      if (!tiny) draft.seats.forEach((s, i) => s.x >= x0 && s.x <= x1 && s.z >= z0 && s.z <= z1 && next.add(i));
      onSelect(next);
    }
    setDrag(null);
  };

  const onWheel = (e: WheelEvent<SVGSVGElement>) => {
    const [px, py] = toPlan(e.clientX, e.clientY);
    const k = Math.exp(e.deltaY * 0.0015);
    const w = Math.min(fit.w * 2, Math.max(2, view.w * k));
    const scale = w / view.w;
    setZoom({ x: px - (px - view.x) * scale, y: py - (py - view.y) * scale, w, h: view.h * scale });
  };

  const moveBy = drag?.kind === 'move' ? [snap(drag.to[0] - drag.from[0]), snap(drag.to[1] - drag.from[1])] : [0, 0];
  const gridLines = useMemo(() => {
    const out: { x1: number; y1: number; x2: number; y2: number; major: boolean }[] = [];
    for (let x = Math.ceil(extent.minX); x <= extent.maxX; x++) out.push({ x1: x, y1: extent.minZ, x2: x, y2: extent.maxZ, major: x % 5 === 0 });
    for (let z = Math.ceil(extent.minZ); z <= extent.maxZ; z++) out.push({ x1: extent.minX, y1: z, x2: extent.maxX, y2: z, major: z % 5 === 0 });
    return out;
  }, [extent]);

  return (
    <div className="relative h-full md:min-h-[22rem]">
      <svg
        ref={svg}
        role="img"
        aria-label={`Floor plan with ${draft.seats.length} seats in ${rows.length} rows. ${selected.size} selected.`}
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        preserveAspectRatio="xMidYMid meet"
        className={`h-full w-full touch-none select-none ${drag?.kind === 'pan' ? 'cursor-grabbing' : tool === 'look' ? 'cursor-grab' : tool === 'select' ? 'cursor-default' : 'cursor-copy'}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => setDrag(null)}
        onDoubleClick={(e) => {
          const hit = (e.target as Element).closest<SVGGElement>('[data-seat]');
          if (hit && tool === 'select') onSelectRow(Number(hit.dataset.seat));
        }}
        onWheel={onWheel}
      >
        {gridLines.map(({ major, ...l }, i) => (
          <line
            key={i}
            {...l}
            stroke="#a9dcff"
            strokeOpacity={major ? 0.16 : 0.06}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        ))}

        {screen && (
          <g>
            <line
              x1={-screen.width / 2}
              x2={screen.width / 2}
              y1={screen.z}
              y2={screen.z}
              stroke="#eef0f7"
              strokeWidth={4}
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
            <text x={0} y={screen.z - 0.35} textAnchor="middle" fontSize={0.42} fill="#eef0f7" className="font-sans">
              Screen
            </text>
          </g>
        )}

        {draft.walkwaysBefore.map((label) => {
          const row = rows.find((r) => r.label === label);
          if (!row) return null;
          const z = Math.min(...row.seats.map((s) => s.z)) - 0.75;
          return (
            <line
              key={label}
              x1={row.seats[0]!.x - 0.5}
              x2={row.seats[row.seats.length - 1]!.x + 0.5}
              y1={z}
              y2={z}
              stroke="#9b96b4"
              strokeDasharray="6 5"
              strokeWidth={1.5}
              vectorEffect="non-scaling-stroke"
            />
          );
        })}

        {draft.pillars.map((p, i) => (
          <rect key={i} data-pillar={i} x={p.x - p.width / 2} y={p.z - p.depth / 2} width={p.width} height={p.depth} fill="#3b3458" stroke="#9b96b4" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        ))}

        {draft.seats.map((s, i) => {
          const { width, depth } = SEAT_DIMENSIONS[s.type];
          const rotation = s.rotation ?? (center === undefined ? 0 : Math.atan2(s.x, s.z - center));
          const isSelected = selected.has(i);
          const [dx, dz] = isSelected ? moveBy : [0, 0];
          const color = TYPE_COLORS[s.type];
          const w = width * 0.9;
          const d = depth * 0.86;
          return (
            <g
              key={i}
              data-seat={i}
              transform={`translate(${s.x + dx!} ${s.z + dz!}) rotate(${(-rotation * 180) / Math.PI})`}
              className="cursor-pointer"
            >
              <rect
                x={-w / 2}
                y={-d / 2}
                width={w}
                height={d}
                rx={0.07}
                fill={color}
                fillOpacity={s.status === 'booked' || s.status === 'held' ? 0.7 : s.status === 'blocked' ? 0 : 0.16}
                stroke={isSelected ? '#e0475b' : color}
                strokeWidth={isSelected ? 2.5 : 1.2}
                strokeDasharray={s.status === 'blocked' ? '3 3' : undefined}
                vectorEffect="non-scaling-stroke"
              />
              {/* Backrest, on the side away from the screen. */}
              <rect x={-w / 2} y={d / 2 - 0.13} width={w} height={0.13} rx={0.05} fill={color} fillOpacity={0.55} />
            </g>
          );
        })}

        {rows.map((row) => {
          const first = row.seats[0]!;
          return (
            <text
              key={row.label}
              x={first.x - SEAT_DIMENSIONS[first.type].width / 2 - 0.35}
              y={first.z}
              textAnchor="end"
              dominantBaseline="middle"
              fontSize={0.38}
              fill="#9b96b4"
              className="font-sans"
            >
              {row.label}
            </text>
          );
        })}

        {drag?.kind === 'box' && (
          <rect
            x={Math.min(drag.from[0], drag.to[0])}
            y={Math.min(drag.from[1], drag.to[1])}
            width={Math.abs(drag.to[0] - drag.from[0])}
            height={Math.abs(drag.to[1] - drag.from[1])}
            fill="#a9dcff"
            fillOpacity={0.08}
            stroke="#a9dcff"
            strokeDasharray="4 3"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        )}

        {/* Scale: two meters, bottom left. */}
        <g transform={`translate(${view.x + view.w * 0.03} ${view.y + view.h * 0.96})`}>
          <line x1={0} x2={2} y1={0} y2={0} stroke="#eef0f7" strokeWidth={2} vectorEffect="non-scaling-stroke" />
          <text x={1} y={-0.2} textAnchor="middle" fontSize={Math.max(0.25, view.w * 0.014)} fill="#eef0f7">
            2 m
          </text>
        </g>
      </svg>

      <PlanKey types={new Set(draft.seats.map((s) => s.type))} statuses={new Set(draft.seats.map((s) => s.status))} />
      <div className="absolute right-3 bottom-3 flex gap-1">
        {[
          { label: 'Zoom in', text: '+', k: 0.75 },
          { label: 'Zoom out', text: '−', k: 1.33 },
        ].map((b) => (
          <button
            key={b.label}
            type="button"
            aria-label={b.label}
            className="grid size-8 place-items-center rounded-md border pointer-coarse:size-11 border-seam bg-upholstery text-lg text-screen hover:border-usher"
            onClick={() => {
              const w = Math.min(fit.w * 2, Math.max(2, view.w * b.k));
              const s = w / view.w;
              setZoom({ x: view.x + (view.w - w) / 2, y: view.y + (view.h - view.h * s) / 2, w, h: view.h * s });
            }}
          >
            {b.text}
          </button>
        ))}
        <button
          type="button"
          className="h-8 rounded-md border pointer-coarse:h-11 border-seam bg-upholstery px-2.5 text-sm text-screen hover:border-usher"
          onClick={() => setZoom(null)}
        >
          Fit
        </button>
      </div>
    </div>
  );
}

/** What the colors and outlines mean, for what is on the plan. */
function PlanKey({ types, statuses }: { types: Set<string>; statuses: Set<string> }) {
  const swatch = (fill: number, dashed = false) => (
    <svg viewBox="0 0 14 12" className="h-3 w-3.5" aria-hidden="true">
      <rect x="1" y="1" width="12" height="10" rx="2" fill="#a9dcff" fillOpacity={fill} stroke="#a9dcff" strokeDasharray={dashed ? '2 2' : undefined} />
    </svg>
  );
  return (
    <ul aria-label="Plan key" className="pointer-events-none absolute top-3 left-3 flex max-w-[calc(100%-1.5rem)] flex-wrap gap-x-3 gap-y-1 rounded-md bg-auditorium/80 px-2.5 py-1.5 text-xs text-usher backdrop-blur">
      {SEAT_TYPES.filter((t) => types.has(t.value)).map((t) => (
        <li key={t.value} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: t.color }} aria-hidden="true" />
          {t.label}
        </li>
      ))}
      {(statuses.has('booked') || statuses.has('held')) && <li className="flex items-center gap-1.5">{swatch(0.7)}Booked</li>}
      {statuses.has('blocked') && <li className="flex items-center gap-1.5">{swatch(0, true)}Not for sale</li>}
    </ul>
  );
}
