import type { SeatType } from '../types';
import { round } from './generateHall';
import { SEAT_DIMENSIONS } from './geometry';
import type { DraftPillar, DraftSeat, HallDraft } from './hallDraft';
import type { PlanSeat, SeatPlan } from './seatPlan';

/** How a grid seat plan is spread out on the floor. Every field has a default. */
export interface GridOptions {
  /** Width of one grid column: the seat-to-seat pitch of standard seats. Default 0.6 m. */
  columnWidth?: number;
  /** Row-to-row distance for standard seats; rows of larger seats get more. Default 1.0 m. */
  rowSpacing?: number;
  /** Depth of a walkway between rows. Default 1.3 m. */
  walkwayDepth?: number;
  /** Rows follow an arc around the screen. */
  curvedRows?: boolean;
}

/** Minimum row spacing for rows holding larger seats. */
const MIN_ROW_SPACING: Partial<Record<SeatType, number>> = { recliner: 1.8, couch: 1.6, wheelchair: 1.45 };
const SEAT_CLEARANCE = 0.08;
const PILLAR_SIZE = 0.6;

interface Item {
  column: number;
  width: number;
  seat?: PlanSeat;
  pillar?: true;
}

/**
 * Lay out one row along its length. Each seat stays on its grid column where
 * it can; wider seats (recliners, wheelchair spaces) push their neighbours
 * outward instead of overlapping. Empty columns keep their width, so aisles
 * stay aisles.
 */
export function placeRow(items: { column: number; width: number }[], gridCenter: number, pitch: number): number[] {
  const desired = items.map((it) => (it.column - gridCenter) * pitch);
  const x = [...desired];
  if (items.length === 0) return x;
  const minGap = (i: number) =>
    (items[i]!.width + items[i + 1]!.width) / 2 + Math.max(0, items[i + 1]!.column - items[i]!.column - 1) * pitch;
  let k = 0;
  desired.forEach((d, i) => {
    if (Math.abs(d) < Math.abs(desired[k]!)) k = i;
  });
  for (let i = k + 1; i < items.length; i++) x[i] = Math.max(desired[i]!, x[i - 1]! + minGap(i - 1));
  for (let i = k - 1; i >= 0; i--) x[i] = Math.min(desired[i]!, x[i + 1]! - minGap(i));
  // Keep the row centered where the plan draws it.
  const shift = (desired[0]! + desired[items.length - 1]!) / 2 - (x[0]! + x[items.length - 1]!) / 2;
  return x.map((v) => v + shift);
}

/** Spread a grid seat plan out into a floor plan (a hall draft). The screen is left to the builder. */
export function draftFromPlan(plan: SeatPlan, options: GridOptions = {}): HallDraft {
  const pitch = options.columnWidth ?? 0.6;
  const baseSpacing = options.rowSpacing ?? 1.0;
  const walkwayDepth = options.walkwayDepth ?? 1.3;
  const columns = [...plan.seats.map((s) => s.column), ...plan.pillars.map((p) => p.column)];
  const gridCenter = (Math.min(...columns) + Math.max(...columns)) / 2;
  const walkways = new Set(plan.walkwaysBefore);

  const rows = plan.rows.map((label) => {
    const items: Item[] = [
      ...plan.seats.filter((s) => s.row === label).map((seat) => ({ column: seat.column, width: SEAT_DIMENSIONS[seat.type].width, seat })),
      ...plan.pillars.filter((p) => p.row === label).map((p) => ({ column: p.column, width: PILLAR_SIZE, pillar: true as const })),
    ].sort((a, b) => a.column - b.column);
    const types = [...new Set(items.flatMap((it) => (it.seat ? [it.seat.type] : [])))];
    return {
      label,
      items,
      s: placeRow(items, gridCenter, pitch),
      spacing: Math.max(baseSpacing, ...types.map((t) => MIN_ROW_SPACING[t] ?? 0)),
    };
  });
  const widest = Math.max(...rows.map((r) => (r.s.length ? r.s[r.s.length - 1]! - r.s[0]! : 0)));
  // The arc's center sits on the center line in front of the first row.
  const radius = options.curvedRows ? Math.max(12, widest * 2.4) : undefined;
  const centerZ = radius === undefined ? undefined : -radius;

  const seats: DraftSeat[] = [];
  const pillars: DraftPillar[] = [];
  let front = 0;
  rows.forEach((row, i) => {
    if (i > 0 && walkways.has(row.label)) front += walkwayDepth;
    row.items.forEach((it, k) => {
      const depth = it.seat ? SEAT_DIMENSIONS[it.seat.type].depth : PILLAR_SIZE;
      const lineZ = it.seat ? front + row.spacing - depth / 2 - SEAT_CLEARANCE : front + row.spacing / 2;
      const s = row.s[k]!;
      let x = s;
      let z = lineZ;
      let rotation = 0;
      if (centerZ !== undefined) {
        const r = lineZ - centerZ;
        rotation = s / r;
        x = r * Math.sin(rotation);
        z = centerZ + r * Math.cos(rotation);
      }
      if (it.pillar) pillars.push({ x: round(x), z: round(z), width: PILLAR_SIZE, depth: PILLAR_SIZE });
      else
        seats.push({
          x: round(x),
          z: round(z),
          rotation: round(rotation, 4),
          row: row.label,
          number: it.seat!.number,
          type: it.seat!.type,
          status: it.seat!.status ?? 'available',
          price: it.seat!.price,
        });
    });
    front += row.spacing;
  });
  return { seats, pillars, walkwaysBefore: plan.walkwaysBefore.filter((r) => plan.rows.indexOf(r) > 0) };
}
