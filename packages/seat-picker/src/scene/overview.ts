import type { Hall, Vec3 } from '../types';

/** The overview camera, without three.js, so the loader can use it before three.js has arrived. */
export const OVERVIEW_FOV = 42;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * The overview: a three-quarter view from above and behind the last row.
 * Narrow (portrait) viewports pull back and swing toward the center line so
 * the whole width of the hall still fits.
 */
export function overviewCamera(hall: Hall, aspect = 1.6): { position: Vec3; target: Vec3 } {
  const { depth, height, width } = hall.room;
  const narrow = Math.min(1, Math.max(0, (1.4 - aspect) / 0.85)); // 0 at landscape, 1 at phone portrait
  // Aiming higher on narrow screens moves the hall down, below the page's header.
  const target: Vec3 = [0, lerp(1.4, height * 0.75, narrow), depth * 0.48];
  const back = lerp(1, 1.75, narrow);
  return {
    position: [
      target[0] + width * lerp(0.42, 0.12, narrow) * back,
      target[1] + (height * 1.75 - 1.4) * back,
      target[2] + (depth * 1.32 - depth * 0.48) * back,
    ],
    target,
  };
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** A flat piece of the hall: its top-left corner, and one CSS pixel right and down on it, in meters. */
export interface Plane {
  origin: Vec3;
  right: Vec3;
  down: Vec3;
}

/**
 * The CSS matrix3d (for an element at 0,0 with its transform origin there) that
 * lays an element on a plane in the hall, as the overview camera sees it in a
 * view of the given size.
 */
export function planeMatrix(hall: Hall, viewWidth: number, viewHeight: number, plane: Plane): number[] {
  const { position, target } = overviewCamera(hall, viewWidth / viewHeight);
  const forward = unit(sub(target, position));
  const side = unit(cross(forward, [0, 1, 0]));
  const up = cross(side, forward);
  const focal = viewHeight / 2 / Math.tan((OVERVIEW_FOV * Math.PI) / 360);
  // A point (or direction) as screen x, screen y and distance, before dividing by the distance.
  const project = (v: Vec3): Vec3 => {
    const w = dot(v, forward);
    return [focal * dot(v, side) + (viewWidth / 2) * w, -focal * dot(v, up) + (viewHeight / 2) * w, w];
  };
  const o = project(sub(plane.origin, position));
  const r = project(plane.right);
  const d = project(plane.down);
  const n = 1 / o[2];
  return [r[0] * n, r[1] * n, 0, r[2] * n, d[0] * n, d[1] * n, 0, d[2] * n, 0, 0, 1, 0, o[0] * n, o[1] * n, 0, 1];
}
