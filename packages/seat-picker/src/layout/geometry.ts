import type { Hall, Riser, SeatType } from '../types';

/** Footprint of a seat (or wheelchair space) in meters: width along the row, depth front-to-back. */
export const SEAT_DIMENSIONS: Record<SeatType, { width: number; depth: number }> = {
  standard: { width: 0.58, depth: 0.6 },
  recliner: { width: 0.95, depth: 0.95 },
  couch: { width: 0.8, depth: 0.95 },
  wheelchair: { width: 0.95, depth: 1.25 },
  companion: { width: 0.58, depth: 0.6 },
};

/** Z of a riser's front edge at a given x (follows the row curve when there is one). */
export function riserFrontZAt(riser: Riser, x: number): number {
  if (!riser.curveRadius) return riser.z;
  const r = riser.curveRadius;
  const centerZ = riser.z - r;
  return centerZ + Math.sqrt(Math.max(0, r * r - x * x));
}

/** Z of a riser's back edge at a given x. */
export function riserBackZAt(riser: Riser, x: number): number {
  if (!riser.curveRadius) return riser.z + riser.depth;
  const r = riser.curveRadius + riser.depth;
  const centerZ = riser.z - riser.curveRadius;
  return centerZ + Math.sqrt(Math.max(0, r * r - x * x));
}

/** Floor height at a point of the hall: the riser under it, or the main floor (0). */
export function floorYAt(risers: readonly Riser[], x: number, z: number): number {
  let y = 0;
  for (const riser of risers) {
    if (z >= riserFrontZAt(riser, x) - 1e-6) y = riser.floorY;
  }
  return y;
}

/** Z of the screen surface at a given x (curved screens bow toward the audience). */
export function screenZAt(hall: Pick<Hall, 'screen'>, x: number): number {
  const { screen } = hall;
  if (!screen.curveRadius) return screen.z;
  const r = screen.curveRadius;
  return screen.z + r - Math.sqrt(Math.max(0, r * r - x * x));
}
