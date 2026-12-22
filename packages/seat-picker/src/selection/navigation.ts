import type { Seat } from '../types';
import type { SeatRow } from './rows';

/** Arrow-key directions. Up moves toward the screen, as on the 2D map. */
export type SeatDirection = 'left' | 'right' | 'up' | 'down';

/**
 * The seat an arrow key moves to from `seatId`: the next seat in the row
 * (across aisles), or the nearest seat sideways in the row in front of or
 * behind. Null at the edge of the hall.
 */
export function neighborSeat(rows: readonly SeatRow[], seatId: string, direction: SeatDirection): Seat | null {
  const rowIndex = rows.findIndex((r) => r.seats.some((s) => s.id === seatId));
  if (rowIndex < 0) return null;
  const row = rows[rowIndex]!;
  const index = row.seats.findIndex((s) => s.id === seatId);
  const seat = row.seats[index]!;

  if (direction === 'left') return row.seats[index - 1] ?? null;
  if (direction === 'right') return row.seats[index + 1] ?? null;

  const next = rows[rowIndex + (direction === 'up' ? -1 : 1)];
  if (!next) return null;
  let nearest: Seat | null = null;
  for (const candidate of next.seats) {
    if (!nearest || Math.abs(candidate.position[0] - seat.position[0]) < Math.abs(nearest.position[0] - seat.position[0])) {
      nearest = candidate;
    }
  }
  return nearest;
}

/** Plain-language status, as a screen reader should hear it. */
export const STATUS_TEXT: Record<Seat['status'], string> = {
  available: 'available',
  booked: 'booked',
  held: 'being booked by someone else',
  blocked: 'not for sale',
};

const TYPE_TEXT: Record<Seat['type'], string> = {
  standard: 'standard seat',
  recliner: 'recliner',
  couch: 'couch seat',
  wheelchair: 'wheelchair space',
  companion: 'companion seat',
};

export function seatTypeText(seat: Pick<Seat, 'type'>): string {
  return TYPE_TEXT[seat.type];
}

/** "Row F, seat 12, recliner, available. Big-screen feel, on the aisle" */
export function seatLabel(seat: Seat, selected = false, about?: string): string {
  const parts = [`Row ${seat.row}, seat ${seat.number}`, TYPE_TEXT[seat.type], selected ? 'selected' : STATUS_TEXT[seat.status]];
  const label = parts.join(', ');
  return about ? `${label}. ${about}` : label;
}
