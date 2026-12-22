import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { SeatType } from '../types';
import { SEAT_TEXTURE_TILE } from './surfaces';

export interface SeatModel {
  /** Shells, side standards, plinths: one neutral color for every seat. */
  frame: THREE.BufferGeometry;
  /** Upholstery: tinted per seat by status. */
  fabric: THREE.BufferGeometry;
  /** Small hard parts (cup holders, feet): satin metal. */
  trim: THREE.BufferGeometry;
  /** Width and depth of the soft shadow on the floor, and its center's z. */
  shadow: { width: number; depth: number; z: number } | null;
}

interface Shape {
  /** Subdivisions per side: more for cushions that puff, fewer for flat parts. */
  seg?: number;
  /** How far the top face domes up (m). */
  puffTop?: number;
  /** How far the front face (toward -Z, the sitter) domes out (m). */
  puffFront?: number;
  /** How far the side edges curve forward, wrapping around the sitter (m). */
  bend?: number;
  /** Backward lean in radians, about the part's center. */
  tilt?: number;
}

/**
 * A padded block: a subdivided box with rounded edges whose faces can dome
 * out like stuffed upholstery. Smooth-shaded, centered at (x, y, z).
 */
function soft(w: number, h: number, d: number, r: number, x: number, y: number, z: number, shape: Shape = {}, detail = 1) {
  const seg = Math.max(2, Math.round((shape.seg ?? 4) * detail));
  let g: THREE.BufferGeometry = new THREE.BoxGeometry(1, 1, 1, seg, seg, seg);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g = mergeVertices(g);
  const hx = w / 2;
  const hy = h / 2;
  const hz = d / 2;
  const rr = Math.min(r, hx, hy, hz);
  const ix = hx - rr;
  const iy = hy - rr;
  const iz = hz - rr;
  const pos = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const core = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.set(pos.getX(i) * w, pos.getY(i) * h, pos.getZ(i) * d);
    // Round the edges: push each point out from the inner box by the radius.
    core.set(THREE.MathUtils.clamp(v.x, -ix, ix), THREE.MathUtils.clamp(v.y, -iy, iy), THREE.MathUtils.clamp(v.z, -iz, iz));
    const off = v.clone().sub(core);
    if (off.lengthSq() > 1e-12) v.copy(core).add(off.setLength(rr));
    const fx = 1 - (v.x / hx) ** 2;
    const fy = 1 - (v.y / hy) ** 2;
    const fz = 1 - (v.z / hz) ** 2;
    if (shape.puffTop) v.y += shape.puffTop * Math.max(0, v.y / hy) * fx * fz;
    if (shape.puffFront) v.z -= shape.puffFront * Math.max(0, -v.z / hz) * fx * fy;
    if (shape.bend) v.z -= shape.bend * (v.x / hx) ** 2;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  if (shape.tilt) g.rotateX(shape.tilt);
  g.translate(x, y, z);
  g.computeVertexNormals();
  return g;
}

/** A flat ring lying on the XZ plane (cup holder rim). */
function ring(radius: number, tube: number, x: number, y: number, z: number, detail: number) {
  const g = new THREE.TorusGeometry(radius, tube, 6, Math.round(20 * detail));
  g.rotateX(Math.PI / 2);
  g.translate(x, y, z);
  g.deleteAttribute('uv');
  return g;
}

/** An upright cylinder, optionally open at the ends. */
function post(radius: number, height: number, x: number, y: number, z: number, detail: number, open = false) {
  const g = new THREE.CylinderGeometry(radius, radius, height, Math.round(14 * detail), 1, open);
  g.translate(x, y, z);
  g.deleteAttribute('uv');
  return g;
}

/**
 * UVs projected from the nearest axis, in meters / tile, so fabric and
 * leather grain keep one scale over every part of the seat.
 */
function boxUv(g: THREE.BufferGeometry, tile: number) {
  const pos = g.attributes.position as THREE.BufferAttribute;
  const nor = g.attributes.normal as THREE.BufferAttribute;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nor.getX(i));
    const ay = Math.abs(nor.getY(i));
    const az = Math.abs(nor.getZ(i));
    let u: number;
    let v: number;
    if (ax >= ay && ax >= az) [u, v] = [pos.getZ(i), pos.getY(i)];
    else if (ay >= az) [u, v] = [pos.getX(i), pos.getZ(i)];
    else [u, v] = [pos.getX(i), pos.getY(i)];
    uv[i * 2] = u / tile;
    uv[i * 2 + 1] = v / tile;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  if (!merged) throw new Error('seatModels: geometry merge failed');
  return boxUv(merged, SEAT_TEXTURE_TILE);
}

/**
 * Procedural seat models in local space: base center at the origin, facing
 * -Z (the sitter looks toward -Z, the backrest is at +Z). Each type keeps its
 * own silhouette, so type never relies on color alone. Their sizes match the
 * eye positions in scoring/eye.ts: the head is always clear in front of the
 * backrest. `detail` scales the subdivisions (lower on weak devices).
 */
export function buildSeatModel(type: SeatType, detail = 1): SeatModel {
  const s = (w: number, h: number, d: number, r: number, x: number, y: number, z: number, shape?: Shape) =>
    soft(w, h, d, r, x, y, z, shape, detail);
  switch (type) {
    case 'recliner': {
      const tilt = 0.18;
      const lean = Math.tan(tilt);
      const backZ = (y: number) => 0.3 + (y - 0.58) * lean;
      return {
        frame: merge([s(0.84, 0.2, 0.76, 0.03, 0, 0.1, 0.03, { seg: 2 })]), // plinth
        // Upholstered all round, so the seat's color reads from behind too.
        fabric: merge([
          s(0.66, 0.84, 0.08, 0.035, 0, 0.84, backZ(0.84) + 0.12, { seg: 4, tilt }), // back panel
          s(0.58, 0.16, 0.66, 0.07, 0, 0.39, -0.03, { seg: 6, puffTop: 0.03 }), // seat cushion
          s(0.56, 0.2, 0.08, 0.035, 0, 0.22, -0.36, { seg: 4, puffFront: 0.012 }), // stowed footrest
          // Channel-stitched back: three stacked rolls and a headrest pillow.
          ...[0.58, 0.8, 1.02].map((y) => s(0.6, 0.23, 0.2, 0.09, 0, y, backZ(y), { seg: 6, puffFront: 0.035, tilt })),
          s(0.5, 0.16, 0.16, 0.07, 0, 1.22, backZ(1.22) + 0.03, { seg: 6, puffFront: 0.03, tilt }),
          // Wide padded arms.
          s(0.15, 0.38, 0.8, 0.065, -0.37, 0.4, 0.02, { seg: 5, puffTop: 0.015 }),
          s(0.15, 0.38, 0.8, 0.065, 0.37, 0.4, 0.02, { seg: 5, puffTop: 0.015 }),
        ]),
        trim: merge([
          ring(0.042, 0.007, 0.37, 0.6, -0.27, detail),
          post(0.036, 0.09, 0.37, 0.56, -0.27, detail, true),
          ring(0.042, 0.007, -0.37, 0.6, -0.27, detail),
          post(0.036, 0.09, -0.37, 0.56, -0.27, detail, true),
        ]),
        shadow: { width: 1.0, depth: 1.0, z: 0.03 },
      };
    }
    case 'couch': {
      const tilt = 0.14;
      return {
        frame: merge([s(0.8, 0.18, 0.82, 0.02, 0, 0.15, 0.02, { seg: 2 })]), // base
        fabric: merge([
          s(0.8, 0.66, 0.1, 0.03, 0, 0.68, 0.41, { seg: 3, tilt }), // upholstered back
          s(0.78, 0.17, 0.7, 0.07, 0, 0.33, -0.04, { seg: 6, puffTop: 0.035 }),
          s(0.74, 0.54, 0.22, 0.1, 0, 0.72, 0.3, { seg: 6, puffFront: 0.05, tilt }),
        ]),
        trim: merge(
          [-0.34, 0.34].flatMap((x) => [-0.34, 0.38].map((z) => post(0.022, 0.06, x, 0.03, z, detail))), // feet
        ),
        shadow: { width: 0.9, depth: 0.96, z: 0.02 },
      };
    }
    case 'wheelchair':
      // An open, flat bay with a raised marker: no chair at all.
      return {
        frame: merge([s(0.05, 0.95, 0.05, 0.02, 0, 0.475, 0.5, { seg: 2 })]),
        fabric: merge([
          s(0.86, 0.025, 1.1, 0.01, 0, 0.0125, 0, { seg: 2 }),
          s(0.36, 0.36, 0.04, 0.03, 0, 1.0, 0.5, { seg: 2 }),
        ]),
        trim: merge([post(0.04, 0.01, 0, 0.005, 0.5, detail)]),
        shadow: null,
      };
    case 'companion':
    case 'standard':
    default: {
      const tilt = 0.14;
      const lean = Math.tan(tilt);
      const backZ = (y: number) => 0.27 + (y - 0.59) * lean;
      return {
        frame: merge([
          // Side standards, shared by neighbours in a real row, and their armrest pads.
          s(0.06, 0.6, 0.56, 0.02, -0.275, 0.3, 0.02, { seg: 2 }),
          s(0.06, 0.6, 0.56, 0.02, 0.275, 0.3, 0.02, { seg: 2 }),
          s(0.09, 0.045, 0.52, 0.02, -0.275, 0.62, -0.01, { seg: 3, puffTop: 0.006 }),
          s(0.09, 0.045, 0.52, 0.02, 0.275, 0.62, -0.01, { seg: 3, puffTop: 0.006 }),
          s(0.46, 0.05, 0.44, 0.02, 0, 0.34, -0.01, { seg: 2 }), // seat pan
        ]),
        fabric: merge([
          // Upholstered back panel, so the seat's color reads from behind too.
          s(0.5, 0.7, 0.04, 0.02, 0, 0.75, backZ(0.75) + 0.08, { seg: 3, bend: 0.03, tilt }),
          s(0.47, 0.12, 0.47, 0.05, 0, 0.42, -0.02, { seg: 7, puffTop: 0.025 }), // seat cushion
          s(0.47, 0.3, 0.12, 0.05, 0, 0.59, backZ(0.59), { seg: 7, puffFront: 0.03, bend: 0.03, tilt }), // lumbar
          s(0.47, 0.34, 0.11, 0.05, 0, 0.91, backZ(0.91), { seg: 7, puffFront: 0.02, bend: 0.03, tilt }), // upper back
        ]),
        trim: merge([
          ring(0.04, 0.006, 0.275, 0.65, -0.2, detail),
          post(0.034, 0.09, 0.275, 0.6, -0.2, detail, true),
        ]),
        shadow: { width: 0.66, depth: 0.7, z: 0.04 },
      };
    }
  }
}
