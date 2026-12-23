import * as THREE from 'three';
import { SEAT_DIMENSIONS } from '../layout/geometry';
import type { SeatType } from '../types';
import { join, pad, piping, type PadShape, type Part } from './padding';
import { SEAT_TEXTURE_TILE } from './surfaces';

export interface SeatModel {
  /** Shells, legs, arm pads, plinths: one neutral color for every seat. */
  frame: THREE.BufferGeometry;
  /** Upholstery: tinted per seat by status. */
  fabric: THREE.BufferGeometry;
  /** Small hard parts (cup holders, feet): satin metal. */
  trim: THREE.BufferGeometry;
  /** Width and depth of the soft shadow on the floor, and its center's z. */
  shadow: { width: number; depth: number; z: number } | null;
}

/** A flat ring lying on the XZ plane (cup holder rim). */
function ring(radius: number, tube: number, x: number, y: number, z: number, detail: number): Part {
  const g = new THREE.TorusGeometry(radius, tube, 6, Math.round(20 * detail));
  g.rotateX(Math.PI / 2);
  g.translate(x, y, z);
  return { geometry: g, block: null };
}

/** An upright cylinder, optionally open at the ends. */
function post(radius: number, height: number, x: number, y: number, z: number, detail: number, open = false): Part {
  const g = new THREE.CylinderGeometry(radius, radius, height, Math.round(14 * detail), 1, open);
  g.translate(x, y, z);
  return { geometry: g, block: null };
}

/**
 * Procedural seat models in local space: base center at the origin, facing
 * -Z (the sitter looks toward -Z, the backrest is at +Z). Each type keeps its
 * own silhouette, so type never relies on color alone. Their sizes match the
 * eye positions in scoring/eye.ts: the head is always clear in front of the
 * backrest. `detail` scales the subdivisions (lower on weak devices and in
 * very large halls).
 */
export function buildSeatModel(type: SeatType, detail = 1): SeatModel {
  const s = (w: number, h: number, d: number, r: number, x: number, y: number, z: number, shape?: PadShape) => pad(w, h, d, r, x, y, z, shape, detail);
  const hard = (w: number, h: number, d: number, r: number, x: number, y: number, z: number, shape?: PadShape) => s(w, h, d, r, x, y, z, { ...shape, edge: 1 });
  const fine = detail >= 0.9;
  const pitch = SEAT_DIMENSIONS[type].width;
  const build = (groups: { frame: Part[]; fabric: Part[]; trim: Part[] }, shadow: SeatModel['shadow'], beside = pitch): SeatModel => ({
    ...join(groups, SEAT_TEXTURE_TILE, beside),
    shadow,
  });

  switch (type) {
    case 'recliner': {
      const tilt = 0.18;
      const lean = Math.tan(tilt);
      const backZ = (y: number) => 0.3 + (y - 0.58) * lean;
      return build(
        {
          frame: [hard(0.82, 0.16, 0.72, 0.02, 0, 0.09, 0.03)], // plinth
          // Upholstered all round, so the seat's color reads from behind too.
          fabric: [
            s(0.66, 0.84, 0.08, 0.035, 0, 0.84, backZ(0.84) + 0.12, { mid: [4, 3, 1], tilt }), // back panel
            s(0.58, 0.17, 0.66, 0.065, 0, 0.39, -0.03, { mid: [6, 1, 6], puffTop: 0.03, roll: 0.015 }), // seat cushion
            s(0.56, 0.22, 0.08, 0.03, 0, 0.22, -0.36, { mid: [5, 3, 1], puffFront: 0.014 }), // stowed footrest
            // Channel-stitched back: stacked rolls between two side wings, and a headrest pillow.
            ...[0.56, 0.72, 0.88, 1.04].map((y) => s(0.42, 0.158, 0.19, 0.055, 0, y, backZ(y), { mid: [5, 2, 1], puffFront: 0.022, tilt })),
            ...[-1, 1].map((side) => s(0.1, 0.66, 0.22, 0.045, side * 0.262, 0.8, backZ(0.8) - 0.012, { mid: [1, 5, 1], puffFront: 0.018, tilt })),
            s(0.5, 0.17, 0.16, 0.065, 0, 1.22, backZ(1.22) + 0.03, { mid: [6, 2, 1], puffFront: 0.03, tilt }),
            // Wide padded arms: a soft top over a flat side.
            ...[-1, 1].flatMap((side) => [
              s(0.13, 0.32, 0.78, 0.03, side * 0.37, 0.34, 0.02, { mid: [1, 3, 5] }),
              s(0.15, 0.1, 0.8, 0.045, side * 0.37, 0.54, 0.02, { mid: [2, 1, 6], puffTop: 0.016 }),
            ]),
          ],
          trim: [-1, 1].flatMap((side) => [ring(0.042, 0.006, side * 0.37, 0.605, -0.27, detail), post(0.036, 0.09, side * 0.37, 0.565, -0.27, detail, true)]),
        },
        { width: 1.0, depth: 1.0, z: 0.03 },
      );
    }
    case 'couch': {
      const tilt = 0.14;
      return build(
        {
          frame: [hard(0.8, 0.16, 0.82, 0.015, 0, 0.15, 0.02)], // base
          fabric: [
            s(0.8, 0.66, 0.1, 0.03, 0, 0.68, 0.41, { mid: [4, 3, 1], tilt }), // upholstered back
            s(0.785, 0.18, 0.7, 0.06, 0, 0.33, -0.04, { mid: [7, 1, 6], puffTop: 0.035, roll: 0.012 }),
            s(0.37, 0.52, 0.2, 0.075, -0.195, 0.72, 0.3, { mid: [4, 5, 1], puffFront: 0.045, tilt }),
            s(0.37, 0.52, 0.2, 0.075, 0.195, 0.72, 0.3, { mid: [4, 5, 1], puffFront: 0.045, tilt }),
          ],
          trim: [-0.34, 0.34].flatMap((x) => [-0.34, 0.38].map((z) => post(0.02, 0.07, x, 0.035, z, detail))), // feet
        },
        { width: 0.9, depth: 0.96, z: 0.02 },
      );
    }
    case 'wheelchair':
      // An open, flat bay with a raised marker: no chair at all.
      return build(
        {
          frame: [hard(0.05, 0.95, 0.05, 0.02, 0, 0.475, 0.5)],
          fabric: [s(0.86, 0.025, 1.1, 0.01, 0, 0.0125, 0), s(0.36, 0.36, 0.04, 0.018, 0, 1.0, 0.5)],
          trim: [post(0.04, 0.01, 0, 0.005, 0.5, detail)],
        },
        null,
        0,
      );
    case 'companion':
    case 'standard':
    default: {
      const tilt = 0.14;
      const lean = Math.tan(tilt);
      /** Middle of the back's padding at a height. */
      const backZ = (y: number) => 0.275 + (y - 0.59) * lean;
      const bend = 0.022;
      return build(
        {
          frame: [
            // One molded shell behind the lower back, and the pan under the cushion.
            hard(0.5, 0.4, 0.03, 0.013, 0, 0.55, backZ(0.55) + 0.09, { mid: [5, 1, 1], bend, tilt }),
            hard(0.47, 0.05, 0.45, 0.02, 0, 0.345, -0.005, { mid: [1, 1, 1] }),
            // Side standards, shared by neighbors in a real row: a leg, a foot, an arm panel and its pad.
            ...[-1, 1].flatMap((side) => [
              hard(0.034, 0.36, 0.15, 0.012, side * 0.275, 0.2, 0.09),
              hard(0.05, 0.022, 0.34, 0.009, side * 0.275, 0.011, 0.07),
              hard(0.03, 0.26, 0.4, 0.013, side * 0.275, 0.48, 0.03, { mid: [1, 1, 2] }),
              s(0.062, 0.042, 0.46, 0.019, side * 0.275, 0.625, -0.01, { mid: [1, 1, 5], puffTop: 0.006, roll: 0.012 }),
            ]),
          ],
          fabric: [
            // The upholstered back, seen from the row behind: it carries the seat's color.
            s(0.505, 0.5, 0.045, 0.02, 0, 0.83, backZ(0.83) + 0.075, { mid: [6, 3, 1], bend, tilt }),
            // The front: lower and upper back between two side bolsters, and a headrest.
            s(0.35, 0.26, 0.11, 0.035, 0, 0.575, backZ(0.575), { mid: [5, 4, 1], puffFront: 0.026, tilt }),
            s(0.35, 0.235, 0.105, 0.035, 0, 0.822, backZ(0.822) + 0.004, { mid: [5, 4, 1], puffFront: 0.014, tilt }),
            ...[-1, 1].map((side) => s(0.075, 0.5, 0.125, 0.032, side * 0.208, 0.7, backZ(0.7) - 0.012, { mid: [1, 6, 1], puffFront: 0.012, tilt })),
            s(0.485, 0.135, 0.115, 0.045, 0, 1.002, backZ(1.002) - 0.002, { edge: 3, mid: [7, 2, 1], puffFront: 0.014, bend: 0.018, tilt }),
            // The cushion: a flat middle with raised sides, its front edge rolling over the pan.
            s(0.34, 0.105, 0.47, 0.04, 0, 0.415, -0.015, { mid: [5, 1, 7], puffTop: 0.02, roll: 0.016 }),
            ...[-1, 1].map((side) => s(0.066, 0.115, 0.468, 0.03, side * 0.202, 0.42, -0.015, { mid: [1, 1, 7], roll: 0.018 })),
            ...(fine ? [piping(0.5, 0.495, 0.03, 0, 0.83, backZ(0.83) + 0.075, 0.021, { bend, tilt }, detail)] : []),
          ],
          trim: [ring(0.038, 0.005, 0.275, 0.652, -0.19, detail), post(0.033, 0.07, 0.275, 0.62, -0.19, detail, true)],
        },
        { width: 0.66, depth: 0.7, z: 0.04 },
      );
    }
  }
}
