import { floorYAt } from '../layout/geometry';
import type { Hall, Vec3 } from '../types';
import type { Way } from './way';

/** Corners are walked round, not on the spot: a point is the average of the path this far to both sides (meters). */
const ROUNDING = 0.4;
/** At the end you stand back this far, to see your seats. */
const STAND_BACK = 1.7;

/** A path you can be partway along. Distances are on the floor plan, as a leg's `until` is. */
export interface Walk {
  length: number;
  /** The point `s` meters along, corners rounded. */
  at(s: number): Vec3;
  /** Where to stop for each leg of the way. */
  stops: number[];
}

export function createWalk({ path, legs }: Pick<Way, 'path' | 'legs'>): Walk {
  const ends = [0];
  for (let i = 1; i < path.length; i++) ends.push(ends[i - 1]! + Math.hypot(path[i]![0] - path[i - 1]![0], path[i]![2] - path[i - 1]![2]));
  const length = ends.at(-1)!;
  const point = (s: number): Vec3 => {
    if (s <= 0) return path[0]!;
    if (s >= length) return path.at(-1)!;
    let i = 1;
    while (ends[i]! < s) i++;
    const [a, b] = [path[i - 1]!, path[i]!];
    const t = (s - ends[i - 1]!) / (ends[i]! - ends[i - 1]!);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  };
  const at = (s: number): Vec3 => {
    // Less rounding toward the ends, so the path still starts at the door and ends at the seat.
    const reach = Math.min(ROUNDING, Math.max(0, s), Math.max(0, length - s));
    const sum: Vec3 = [0, 0, 0];
    const n = 8;
    for (let k = 0; k <= n; k++) {
      const p = point(s + reach * ((2 * k) / n - 1));
      sum[0] += p[0];
      sum[1] += p[1];
      sum[2] += p[2];
    }
    return [sum[0] / (n + 1), sum[1] / (n + 1), sum[2] / (n + 1)];
  };
  return { length, at, stops: legs.map((l, i) => (l.kind === 'row' ? standAt(length, legs[i - 1]?.until ?? 0) : l.until)) };
}

/** Back from the seats, but never back out of the row. */
const standAt = (length: number, rowStart: number) => Math.max(length - STAND_BACK, (rowStart + length) / 2);

/** Seconds a stretch takes: an easy stroll, but never a long wait. */
export const walkTime = (meters: number) => Math.min(5, Math.max(1.1, Math.abs(meters) / 2.4));

/** The trail on the floor as a flat ribbon that drapes over the steps: positions and triangle indices. */
export function trailRibbon(hall: Hall, walk: Walk, width: number): { positions: Float32Array; index: number[] } {
  const n = Math.max(2, Math.ceil(walk.length / 0.06));
  const positions = new Float32Array((n + 1) * 6);
  const index: number[] = [];
  for (let i = 0; i <= n; i++) {
    const s = (i / n) * walk.length;
    const [x, , z] = walk.at(s);
    const a = walk.at(s - 0.1);
    const b = walk.at(s + 0.1);
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    const side = [(-(b[2] - a[2]) / l) * (width / 2), ((b[0] - a[0]) / l) * (width / 2)] as const;
    const y = floorYAt(hall.risers, x, z) + 0.025;
    positions.set([x - side[0], y, z - side[1], x + side[0], y, z + side[1]], i * 6);
    if (i > 0) {
      const k = i * 2;
      index.push(k - 2, k - 1, k, k - 1, k + 1, k);
    }
  }
  return { positions, index };
}
