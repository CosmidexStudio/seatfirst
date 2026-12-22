import type { Seat, SeatType, Vec3 } from '../types';

/** The viewer-height toggle used in POV mode. */
export type ViewerHeight = 'short' | 'average' | 'tall';

/** Seated eye height above the riser floor, per seat type (meters). */
export const EYE_HEIGHT: Record<SeatType, number> = {
  standard: 1.15,
  companion: 1.15,
  couch: 1.08,
  recliner: 1.0,
  wheelchair: 1.2,
};

export const VIEWER_HEIGHT_OFFSET: Record<ViewerHeight, number> = {
  short: -0.08,
  average: 0,
  tall: 0.08,
};

/**
 * How far behind the seat's base center the eyes sit (meters): just in front
 * of the backrest (or headrest), so the seated view starts clear of the seat model.
 */
const HEAD_SETBACK: Record<SeatType, number> = {
  standard: 0.22,
  companion: 0.22,
  couch: 0.16,
  recliner: 0.12,
  wheelchair: 0.1,
};

/** Unit vector the seat faces, on the floor plane. rotationY 0 faces the screen (-Z). */
export function seatForward(seat: Pick<Seat, 'rotationY'>): Vec3 {
  return [-Math.sin(seat.rotationY), 0, -Math.cos(seat.rotationY)];
}

/** The seated eye position for a seat, in hall coordinates. */
export function eyePosition(seat: Pick<Seat, 'position' | 'rotationY' | 'type'>, viewer: ViewerHeight = 'average'): Vec3 {
  const [fx, , fz] = seatForward(seat);
  const back = HEAD_SETBACK[seat.type];
  const [x, y, z] = seat.position;
  return [x - fx * back, y + EYE_HEIGHT[seat.type] + VIEWER_HEIGHT_OFFSET[viewer], z - fz * back];
}
