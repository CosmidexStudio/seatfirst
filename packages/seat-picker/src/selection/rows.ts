import { SEAT_DIMENSIONS } from '../layout/geometry';
import type { Hall, Seat } from '../types';

export interface SeatRow {
  label: string;
  /** Left to right as seen facing the screen (by position: imported halls may number from the right). */
  seats: Seat[];
  /** Mean z of the row's seats; rows are ordered front (screen) to back. */
  z: number;
}

/** The hall's rows, front to back, each with its seats left to right. */
export function hallRows(hall: Hall): SeatRow[] {
  const byLabel = new Map<string, Seat[]>();
  for (const seat of hall.seats) {
    const list = byLabel.get(seat.row);
    if (list) list.push(seat);
    else byLabel.set(seat.row, [seat]);
  }
  return [...byLabel.entries()]
    .map(([label, seats]) => ({
      label,
      seats: seats.sort((a, b) => a.position[0] - b.position[0]),
      z: seats.reduce((sum, s) => sum + s.position[2], 0) / seats.length,
    }))
    .sort((a, b) => a.z - b.z);
}

/** Two seats sit side by side, with no aisle, gap or pillar between them. */
export function areNeighbors(a: Seat, b: Seat): boolean {
  if (a.row !== b.row || Math.abs(a.number - b.number) !== 1) return false;
  const reach = (SEAT_DIMENSIONS[a.type].width + SEAT_DIMENSIONS[b.type].width) / 2 + 0.15;
  return Math.hypot(a.position[0] - b.position[0], a.position[2] - b.position[2]) <= reach;
}

/** Wheelchair spaces and companion seats are kept for the people who need them. */
export function isAccessible(seat: Pick<Seat, 'type'>): boolean {
  return seat.type === 'wheelchair' || seat.type === 'companion';
}
