import type { SeatScore } from '../scoring/score';
import type { Seat } from '../types';
import { areNeighbors, isAccessible, type SeatRow } from './rows';

export interface SeatBlock {
  /** Left to right. */
  seats: Seat[];
}

/**
 * The best `count` free seats side by side in one row: highest combined score,
 * ties broken toward the center line. Wheelchair spaces and companion seats are
 * left out. Returns null when no row has room.
 */
export function findBestSeats(rows: readonly SeatRow[], scores: ReadonlyMap<string, SeatScore>, count: number): SeatBlock | null {
  if (count < 1) return null;
  let best: { seats: Seat[]; sum: number; offCenter: number } | null = null;
  const free = (s: Seat) => s.status === 'available' && !isAccessible(s);

  for (const row of rows) {
    const seats = row.seats;
    for (let start = 0; start + count <= seats.length; start++) {
      const run = seats.slice(start, start + count);
      if (!run.every(free)) continue;
      if (!run.every((s, i) => i === 0 || areNeighbors(run[i - 1]!, s))) continue;
      const sum = run.reduce((total, s) => total + (scores.get(s.id)?.total ?? 0), 0);
      const offCenter = Math.abs(run.reduce((x, s) => x + s.position[0], 0) / count);
      if (!best || sum > best.sum + 1e-9 || (Math.abs(sum - best.sum) <= 1e-9 && offCenter < best.offCenter)) {
        best = { seats: run, sum, offCenter };
      }
    }
  }
  return best ? { seats: best.seats } : null;
}
