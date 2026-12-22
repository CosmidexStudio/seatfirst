import { eyePosition, type ViewerHeight } from '../scoring/eye';
import { areNeighbors, type SeatRow } from '../selection/rows';
import type { Hall, Seat } from '../types';

export interface SeatFacts {
  /** From the eyes to the screen surface at its center, on the floor plane (meters). */
  screenDistance: number;
  /** Front-to-back spacing between this row and the next one (meters). */
  legroom: number;
  /** Seats between this one and the nearest aisle; 0 means on the aisle. */
  seatsToAisle: number;
  /** Nearest exit: straight-line distance on the floor plane, and where it is from the seat. */
  exit: { distance: number; direction: string } | null;
}

/** Practical facts about a seat for the seat-view panel. */
export function seatFacts(hall: Hall, rows: readonly SeatRow[], seat: Seat, viewer: ViewerHeight = 'average'): SeatFacts {
  const [ex, , ez] = eyePosition(seat, viewer);
  const screenDistance = Math.hypot(ex, ez - hall.screen.z);

  const rowIndex = rows.findIndex((r) => r.label === seat.row);
  const row = rows[rowIndex];
  let legroom = 0;
  if (row) {
    const neighbor = rows[rowIndex - 1] ?? rows[rowIndex + 1];
    legroom = neighbor ? Math.abs(row.z - neighbor.z) : 0;
  }

  let seatsToAisle = 0;
  if (row) {
    const index = row.seats.findIndex((s) => s.id === seat.id);
    let left = 0;
    for (let i = index; i > 0 && areNeighbors(row.seats[i - 1]!, row.seats[i]!); i--) left++;
    let right = 0;
    for (let i = index; i < row.seats.length - 1 && areNeighbors(row.seats[i]!, row.seats[i + 1]!); i++) right++;
    seatsToAisle = Math.min(left, right);
  }

  let exit: SeatFacts['exit'] = null;
  for (const e of hall.exits) {
    const dx = e.position[0] - seat.position[0];
    const dz = e.position[2] - seat.position[2];
    const distance = Math.hypot(dx, dz);
    if (!exit || distance < exit.distance) exit = { distance, direction: exitDirection(dx, dz) };
  }

  return { screenDistance, legroom, seatsToAisle, exit };
}

/** Where a point is for someone facing the screen (-Z): "behind you to the left". */
export function exitDirection(dx: number, dz: number): string {
  const side = dx < 0 ? 'to your left' : 'to your right';
  const along = dz < 0 ? 'ahead' : 'behind you';
  if (Math.abs(dz) > 2 * Math.abs(dx)) return dz < 0 ? 'ahead of you' : 'behind you';
  if (Math.abs(dx) > 2 * Math.abs(dz)) return side;
  return `${along} ${side}`;
}

/** "4.2 m", or "14 m" from ten meters up. */
export const meters = (m: number) => `${m < 10 ? m.toFixed(1) : Math.round(m)} m`;

/** "On the aisle", "1 seat in", "3 seats in". */
export function aisleText(seatsToAisle: number): string {
  if (seatsToAisle === 0) return 'On the aisle';
  return `${seatsToAisle} ${seatsToAisle === 1 ? 'seat' : 'seats'} in`;
}
