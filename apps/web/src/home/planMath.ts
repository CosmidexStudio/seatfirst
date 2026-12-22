import type { Hall, Seat } from '@seatfirst/seat-picker/core';

/** The part of the hall a seat plan shows: screen to back row, wall to wall. */
export function planBox(hall: Hall) {
  const top = hall.screen.z - 0.6;
  const bottom = Math.max(...hall.seats.map((s) => s.position[2])) + 0.8;
  return { x: -hall.room.width / 2, y: top, width: hall.room.width, height: bottom - top };
}

/** The seat nearest a point on the floor, if one is within reach. */
export function nearestSeat(hall: Hall, x: number, z: number, within = 0.9): Seat | null {
  let best: Seat | null = null;
  let d = within;
  for (const s of hall.seats) {
    const dist = Math.hypot(s.position[0] - x, s.position[2] - z);
    if (dist < d) {
      d = dist;
      best = s;
    }
  }
  return best;
}
