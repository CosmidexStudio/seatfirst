import { OVERVIEW_FOV } from './overview';

interface Size {
  width: number;
  height: number;
}

/** A standard seat's width in meters. */
const SEAT = 0.56;
/** CSS pixels a finger needs to hit a seat and not the one beside it. */
export const FINGER = 26;
/** How wide a seat is drawn after moving in, on a phone. */
const COMFORTABLE = 44;

/** CSS pixels per meter, one meter in front of the camera. */
const focal = (height: number) => height / 2 / Math.tan((OVERVIEW_FOV * Math.PI) / 360);

/** How wide a seat is on screen, in CSS pixels, seen from `distance` meters. */
export const seatPixels = (distance: number, view: Size): number => (SEAT * focal(view.height)) / Math.max(0.1, distance);

/**
 * How far to stand from a group of seats `spread` meters wide to pick them
 * out: close on a large screen; on a phone, as far back as leaves the seats
 * easy to tap, so their neighbors show too.
 */
export function closeUpDistance(spread: number, view: Size): number {
  const phone = view.width < 640 || view.height < 480;
  const near = phone ? Math.min(15, Math.max(5, (SEAT * focal(view.height)) / COMFORTABLE)) : 6.5 + spread * 1.2;
  return Math.max(near, ((spread + 1.2) * focal(view.height)) / Math.max(1, view.width));
}
