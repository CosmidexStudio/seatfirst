import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { floorYAt } from '../layout/geometry';
import type { Hall } from '../types';

/*
 * What a real hall has on its walls and ceiling: padded acoustic panels,
 * lamps, rafts with downlights. Merged into a few geometries per hall.
 */

/** Height of the wall lamps, as a share of the room height. */
export const LAMP_HEIGHT = 0.76;
/** Width of one acoustic wall panel (one lamp for each). */
const PANEL_WIDTH = 2.4;
const PANEL_DEPTH = 0.055;
const GAP = 0.022;

const merge = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => {
  if (parts.length === 0) return new THREE.BufferGeometry();
  const g = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  if (!g) throw new Error('fittings: joining failed');
  return g;
};

/** A box, placed, with flat sides. */
export function block(w: number, h: number, d: number, x: number, y: number, z: number, turnX = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  if (turnX) g.rotateX(turnX);
  return g.translate(x, y, z);
}

/** Positions of the wall lamps along a side wall, as z in the room. Never at head height. */
export function lampSpots(hall: Hall): { z: number; y: number }[] {
  const { width, depth, height } = hall.room;
  const n = Math.max(2, Math.round(depth / PANEL_WIDTH));
  const y = height * LAMP_HEIGHT;
  const out: { z: number; y: number }[] = [];
  for (let i = 0; i < n; i++) {
    const z = (depth * (i + 0.5)) / n;
    if (y >= floorYAt(hall.risers, width / 2, z) + 2) out.push({ z, y });
  }
  return out;
}

/**
 * Fabric-wrapped panels over a wall `length` by `height`, in the wall's own
 * plane (centered, facing +Z). uv is in meters for the fabric; uv1 covers the
 * wall once, for the light on it. Panels differ a little in tone, as real
 * ones do.
 */
export function buildPanels(length: number, height: number, seed: number): THREE.BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const uv1: number[] = [];
  const color: number[] = [];
  const n = Math.max(2, Math.round(length / PANEL_WIDTH));
  const width = length / n;
  /** From a low skirting up to just under the ceiling, in two unequal tiers. */
  const bottom = 0.16;
  const top = height - 0.12;
  const joint = bottom + (top - bottom) * 0.56;
  const bevel = 0.014;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const face = (p: readonly (readonly [number, number, number])[], tone: number) => {
    a.set(p[1]![0] - p[0]![0], p[1]![1] - p[0]![1], p[1]![2] - p[0]![2]);
    b.set(p[2]![0] - p[0]![0], p[2]![1] - p[0]![1], p[2]![2] - p[0]![2]);
    a.cross(b).normalize();
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const [x, y, z] = p[i]!;
      position.push(x - length / 2, y - height / 2, z);
      normal.push(a.x, a.y, a.z);
      uv.push(x + z, y + z);
      uv1.push(x / length, y / height);
      color.push(tone, tone, tone);
    }
  };
  let k = seed;
  for (let i = 0; i < n; i++) {
    for (const [y0, y1] of [
      [bottom, joint],
      [joint, top],
    ] as const) {
      k = (k * 16807 + 11) % 2147483647;
      const tone = 0.9 + 0.16 * (k / 2147483647);
      const [l, r, d, u] = [i * width + GAP / 2, (i + 1) * width - GAP / 2, y0 + GAP / 2, y1 - GAP / 2];
      const rect = (inset: number, z: number) =>
        [
          [l + inset, d + inset, z],
          [r - inset, d + inset, z],
          [r - inset, u - inset, z],
          [l + inset, u - inset, z],
        ] as const;
      const front = rect(bevel, PANEL_DEPTH);
      const edge = rect(0, PANEL_DEPTH - bevel);
      const back = rect(0, 0);
      face(front, tone);
      for (let s = 0; s < 4; s++) {
        const t = (s + 1) % 4;
        face([edge[s]!, edge[t]!, front[t]!, front[s]!], tone);
        face([back[s]!, back[t]!, edge[t]!, edge[s]!], tone * 0.45);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('uv1', new THREE.Float32BufferAttribute(uv1, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return g;
}

/** Wall lamps for one side wall, in room coordinates: a metal tube open at both ends, and what glows inside. */
export function buildLamps(hall: Hall, side: -1 | 1): { metal: THREE.BufferGeometry; glow: THREE.BufferGeometry } {
  const metal: THREE.BufferGeometry[] = [];
  const glow: THREE.BufferGeometry[] = [];
  const wall = (side * hall.room.width) / 2;
  for (const { z, y } of lampSpots(hall)) {
    const x = wall - side * (PANEL_DEPTH + 0.085);
    const tube = new THREE.CylinderGeometry(0.058, 0.058, 0.34, 20, 1, true).translate(x, y, z);
    const lining = new THREE.CylinderGeometry(0.054, 0.054, 0.34, 20, 1, true).scale(-1, 1, 1).translate(x, y, z);
    // Turned inside out: flip its faces so it is seen from within.
    const idx = lining.index!;
    for (let i = 0; i < idx.count; i += 3) {
      const t = idx.getX(i);
      idx.setX(i, idx.getX(i + 2));
      idx.setX(i + 2, t);
    }
    metal.push(tube, lining, block(0.05, 0.1, 0.05, wall - side * (PANEL_DEPTH + 0.012), y, z));
    for (const up of [-1, 1]) {
      glow.push(new THREE.CircleGeometry(0.054, 20).rotateX((-up * Math.PI) / 2).translate(x, y + up * 0.135, z));
    }
  }
  return { metal: merge(metal), glow: merge(glow) };
}

export interface CeilingPlan {
  /** Hanging rafts, in room coordinates. */
  rafts: THREE.BufferGeometry;
  /** Downlights: x and z, and the height they shine from. */
  lamps: (readonly [number, number])[];
  y: number;
}

/** Rows of felt rafts under a black ceiling, with downlights set into them. No lower than the picture's top. */
export function planCeiling(hall: Hall): CeilingPlan {
  const { width, depth, height } = hall.room;
  const { screen } = hall;
  const drop = Math.min(0.5, height - (screen.bottomY + screen.height) - 0.25);
  const lamps: (readonly [number, number])[] = [];
  const cols = Math.max(2, Math.round(width / 3.4));
  const first = Math.max(2.2, screen.z + 1.8);
  const rows = Math.max(2, Math.round((depth - first) / 3));
  const pitch = (depth - first) / rows;
  const hang = drop > 0.16;
  const y = hang ? height - drop : height - 0.004;
  const parts: THREE.BufferGeometry[] = [];
  for (let r = 0; r < rows; r++) {
    const z = first + (r + 0.5) * pitch;
    if (hang) parts.push(block(width * 0.86, 0.07, pitch * 0.68, 0, y + 0.035, z));
    for (let c = 0; c < cols; c++) lamps.push([-width * 0.43 + (width * 0.86 * (c + 0.5)) / cols, z]);
  }
  return { rafts: merge(parts), lamps, y };
}

/** A pair of doors in their frame, 1.3 by 2.2 m, in a wall's plane: base center at the origin, facing +Z. */
export function buildDoor(): { leaf: THREE.BufferGeometry; metal: THREE.BufferGeometry; glass: THREE.BufferGeometry } {
  const out = PANEL_DEPTH + 0.03;
  const leaf = [
    // Frame, standing proud of the panels.
    block(0.09, 2.2, 0.16, -0.62, 1.1, out),
    block(0.09, 2.2, 0.16, 0.62, 1.1, out),
    block(1.33, 0.09, 0.16, 0, 2.2, out),
    // Two leaves with a gap between.
    block(0.57, 2.12, 0.05, -0.29, 1.08, out),
    block(0.57, 2.12, 0.05, 0.29, 1.08, out),
  ];
  const metal = [-1, 1].flatMap((s) => [
    block(0.44, 0.045, 0.035, s * 0.29, 1.02, out + 0.085),
    block(0.03, 0.06, 0.07, s * 0.1, 1.02, out + 0.05),
    block(0.03, 0.06, 0.07, s * 0.48, 1.02, out + 0.05),
    block(0.53, 0.24, 0.006, s * 0.29, 0.15, out + 0.028),
  ]);
  const glass = [-1, 1].map((s) => block(0.13, 0.52, 0.006, s * 0.13, 1.55, out + 0.028));
  return { leaf: merge(leaf), metal: merge(metal), glass: merge(glass) };
}

/** The outer sides of the stepped floor, down to the ground, so it is a solid stand from outside the hall. Faces outward. */
export function buildStandSides(hall: Hall): THREE.BufferGeometry {
  const { width, depth } = hall.room;
  const position: number[] = [];
  const quad = (ax: number, az: number, bx: number, bz: number, h: number) => {
    if (h < 0.01) return;
    position.push(ax, 0, az, bx, 0, bz, bx, h, bz, ax, 0, az, bx, h, bz, ax, h, az);
  };
  const run = (length: number, at: (s: number) => [number, number]) => {
    const n = Math.ceil(length / 0.05);
    for (let i = 0; i < n; i++) {
      const [ax, az] = at((length * i) / n);
      const [bx, bz] = at((length * (i + 1)) / n);
      // Just inside the room, where the height is known.
      quad(ax, az, bx, bz, floorYAt(hall.risers, ((ax + bx) / 2) * 0.999, Math.min(depth - 0.01, (az + bz) / 2)));
    }
  };
  run(depth, (s) => [width / 2, depth - s]);
  run(depth, (s) => [-width / 2, s]);
  run(width, (s) => [s - width / 2, depth]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.computeVertexNormals();
  return g;
}
