import * as THREE from 'three';
import { floorYAt } from '../layout/geometry';
import type { Hall } from '../types';

/*
 * Light that lamps throw straight onto the walls and the floor, worked out
 * from where the lamps are. Too many lamps to be real lights, and they never
 * move, so it is kept in small textures.
 */

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function lightTexture(w: number, h: number, at: (u: number, v: number) => number, color: THREE.Color): THREE.DataTexture {
  const data = new Uint16Array(w * h * 4);
  const one = THREE.DataUtils.toHalfFloat(1);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const e = at((x + 0.5) / w, (y + 0.5) / h);
      const i = (y * w + x) * 4;
      data[i] = THREE.DataUtils.toHalfFloat(e * color.r);
      data[i + 1] = THREE.DataUtils.toHalfFloat(e * color.g);
      data[i + 2] = THREE.DataUtils.toHalfFloat(e * color.b);
      data[i + 3] = one;
    }
  }
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.channel = 1;
  t.needsUpdate = true;
  return t;
}

/**
 * Wall lamps shining up and down their wall: a bright scallop each way that
 * widens and fades. `lamps` are [along the wall, height] in meters; u runs
 * along the wall and v up it.
 */
export function wallLight(length: number, height: number, lamps: readonly (readonly [number, number])[], color: THREE.Color): THREE.DataTexture {
  /** How far the bulb stands off the wall, and where in the fitting it sits. */
  const OFF = 0.13;
  const at = (u: number, v: number) => {
    const x = u * length;
    const y = v * height;
    let e = 0;
    for (const [lx, ly] of lamps) {
      const dx = x - lx;
      if (Math.abs(dx) > 2.6) continue;
      const dy = y - ly;
      const r2 = dx * dx + dy * dy + OFF * OFF;
      const r = Math.sqrt(r2);
      // The fitting is open at its ends only.
      const beam = smooth(0.62, 0.93, Math.abs(dy) / r) * smooth(0.1, 0.24, Math.abs(dy));
      e += (beam * OFF) / (r2 * r) + 0.035 / (0.5 + r2);
    }
    return Math.min(e, 9);
  };
  const w = Math.min(512, Math.max(64, Math.round(length * 20)));
  const h = Math.min(256, Math.max(64, Math.round(height * 20)));
  return lightTexture(w, h, at, color);
}

/** Pools of light under the ceiling lamps, on whatever step of the floor is below. u, v cover the room's plan. */
export function floorLight(hall: Hall, lamps: readonly (readonly [number, number])[], color: THREE.Color): THREE.DataTexture {
  const { width, depth, height } = hall.room;
  const at = (u: number, v: number) => {
    const x = (u - 0.5) * width;
    const z = v * depth;
    const drop = Math.max(1, height - floorYAt(hall.risers, x, z));
    let e = 0;
    for (const [lx, lz] of lamps) {
      const flat2 = (x - lx) ** 2 + (z - lz) ** 2;
      const r2 = flat2 + drop * drop;
      const cos = drop / Math.sqrt(r2);
      e += cos ** 9 / r2;
    }
    return e * 9;
  };
  return lightTexture(64, Math.min(192, Math.max(64, Math.round(depth * 6))), at, color);
}
