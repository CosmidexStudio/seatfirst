import { SEAT_DIMENSIONS } from '../layout/geometry';
import { hallRows, type SeatRow } from '../selection/rows';
import type { Hall, Seat } from '../types';

export interface LoaderRow {
  seats: Seat[];
  /** The part of the floor this row covers, in meters. */
  x: number;
  width: number;
  z: number;
  depth: number;
  /** Floor height at the row's front edge, and how much it rises per meter toward the back. */
  y: number;
  slope: number;
}

/** Each row is a layer of its own in the loader, so a very deep hall lights several rows at once. */
export const MAX_LOADER_ROWS = 14;

const floorOf = (row: SeatRow) => row.seats.reduce((sum, s) => sum + s.position[1], 0) / row.seats.length;

/** The hall's seats, front to back, in the rows the loader lights in turn. */
export function loaderRows(hall: Hall): LoaderRow[] {
  const all = hallRows(hall);
  const per = Math.max(1, Math.ceil(all.length / MAX_LOADER_ROWS));
  const rows: LoaderRow[] = [];
  for (let i = 0; i < all.length; i += per) {
    const group = all.slice(i, i + per);
    const seats = group.flatMap((r) => r.seats);
    const reach = (s: Seat) => Math.hypot(SEAT_DIMENSIONS[s.type].width, SEAT_DIMENSIONS[s.type].depth) / 2;
    const x = Math.min(...seats.map((s) => s.position[0] - reach(s)));
    const z = Math.min(...seats.map((s) => s.position[2] - reach(s)));
    const front = group[0]!;
    const back = group.at(-1)!;
    const slope = back.z > front.z ? (floorOf(back) - floorOf(front)) / (back.z - front.z) : 0;
    rows.push({
      seats,
      x,
      width: Math.max(...seats.map((s) => s.position[0] + reach(s))) - x,
      z,
      depth: Math.max(...seats.map((s) => s.position[2] + reach(s))) - z,
      y: floorOf(front) - slope * (front.z - z),
      slope,
    });
  }
  return rows;
}
