import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

/*
 * Upholstery: padded blocks with properly rounded edges, piping along their
 * seams, and the soft darkness where parts meet. The darkness is worked out
 * once from the blocks' own shapes and kept in the vertices, so it costs
 * nothing to draw.
 */

/** A rounded block as the shading sees it. */
export interface Block {
  center: THREE.Vector3;
  half: THREE.Vector3;
  radius: number;
  tilt: number;
}

export interface Part {
  geometry: THREE.BufferGeometry;
  block: Block | null;
}

export interface PadShape {
  /** Extra rows of vertices across the flat of each side (x, y, z). More where the surface curves. */
  mid?: [number, number, number];
  /** Steps round each edge. Default 2. */
  edge?: number;
  /** How far the top face domes up (m). */
  puffTop?: number;
  /** How far the front face (toward -Z, the sitter) domes out (m). */
  puffFront?: number;
  /** How far the side edges curve forward, wrapping around the sitter (m). */
  bend?: number;
  /** Backward lean in radians, about the part's center. */
  tilt?: number;
  /** How far the front edge rolls down (m), like the front of a cushion. */
  roll?: number;
}

/** Vertex positions along one side: close together round the edges, spread out over the flat. */
function stations(half: number, radius: number, edge: number, mid: number): number[] {
  const flat = half - radius;
  const out: number[] = [];
  // Equal turns round the edge, so the rounding is smooth.
  for (let i = 0; i < edge; i++) out.push(-flat - radius * Math.cos((i / edge) * (Math.PI / 2)));
  for (let i = 0; i <= mid; i++) out.push(-flat + (2 * flat * i) / mid);
  for (let i = edge - 1; i >= 0; i--) out.push(flat + radius * Math.cos((i / edge) * (Math.PI / 2)));
  return out;
}

/** A padded block with rounded edges, centered at (x, y, z). Smooth-shaded. */
export function pad(w: number, h: number, d: number, r: number, x: number, y: number, z: number, shape: PadShape = {}, detail = 1): Part {
  const edge = Math.max(1, Math.round((shape.edge ?? 2) * detail));
  const mid = (shape.mid ?? [1, 1, 1]).map((n) => Math.max(1, Math.round(n * detail))) as [number, number, number];
  const half = new THREE.Vector3(w / 2, h / 2, d / 2);
  const radius = Math.min(r, half.x * 0.98, half.y * 0.98, half.z * 0.98);
  const axes = [stations(half.x, radius, edge, mid[0]), stations(half.y, radius, edge, mid[1]), stations(half.z, radius, edge, mid[2])] as const;
  let g: THREE.BufferGeometry = new THREE.BoxGeometry(1, 1, 1, axes[0].length - 1, axes[1].length - 1, axes[2].length - 1);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g = mergeVertices(g);

  const pos = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const core = new THREE.Vector3();
  const inner = half.clone().subScalar(radius);
  const snap = (t: number, axis: readonly number[]) => axis[Math.round((t + 0.5) * (axis.length - 1))]!;
  for (let i = 0; i < pos.count; i++) {
    v.set(snap(pos.getX(i), axes[0]), snap(pos.getY(i), axes[1]), snap(pos.getZ(i), axes[2]));
    // Round the edges: push each point out from the inner box by the radius.
    core.copy(v).clamp(inner.clone().negate(), inner);
    const off = v.clone().sub(core);
    if (off.lengthSq() > 1e-12) v.copy(core).add(off.setLength(radius));
    const fx = 1 - (v.x / half.x) ** 2;
    const fy = 1 - (v.y / half.y) ** 2;
    const fz = 1 - (v.z / half.z) ** 2;
    if (shape.puffTop) v.y += shape.puffTop * Math.max(0, v.y / half.y) * fx * fz;
    if (shape.puffFront) v.z -= shape.puffFront * Math.max(0, -v.z / half.z) * fx * fy;
    if (shape.roll) v.y -= shape.roll * Math.max(0, -v.z / half.z) ** 3;
    if (shape.bend) v.z -= shape.bend * (v.x / half.x) ** 2;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  const tilt = shape.tilt ?? 0;
  if (tilt) g.rotateX(tilt);
  g.translate(x, y, z);
  g.computeVertexNormals();
  return { geometry: g, block: { center: new THREE.Vector3(x, y, z), half, radius, tilt } };
}

/** Piping: a thin cord round the front edge of a pad (its XY outline), following its bend and tilt. */
export function piping(w: number, h: number, r: number, x: number, y: number, z: number, depth: number, shape: Pick<PadShape, 'bend' | 'tilt'>, detail: number): Part {
  const points: THREE.Vector3[] = [];
  const ix = w / 2 - r;
  const iy = h / 2 - r;
  for (const [cx, cy, from] of [
    [ix, iy, 0],
    [-ix, iy, 1],
    [-ix, -iy, 2],
    [ix, -iy, 3],
  ] as const) {
    for (let i = 0; i <= 4; i++) {
      const a = (from + i / 4) * (Math.PI / 2);
      const px = cx + r * Math.cos(a);
      points.push(new THREE.Vector3(px, cy + r * Math.sin(a), depth - (shape.bend ?? 0) * (px / (w / 2)) ** 2));
    }
  }
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, true, 'centripetal'), Math.round(44 * detail), 0.0045, 5, true);
  g.deleteAttribute('uv');
  if (shape.tilt) g.rotateX(shape.tilt);
  g.translate(x, y, z);
  return { geometry: g, block: null };
}

const _p = new THREE.Vector3();

/** Distance from a point to a block's surface; negative inside. */
export function distanceTo(block: Block, point: THREE.Vector3, shiftX = 0): number {
  _p.copy(point).sub(block.center);
  _p.x -= shiftX;
  if (block.tilt) {
    const c = Math.cos(block.tilt);
    const s = Math.sin(block.tilt);
    const { y, z } = _p;
    _p.y = y * c + z * s;
    _p.z = z * c - y * s;
  }
  const qx = Math.abs(_p.x) - block.half.x + block.radius;
  const qy = Math.abs(_p.y) - block.half.y + block.radius;
  const qz = Math.abs(_p.z) - block.half.z + block.radius;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - block.radius;
}

/** How far out to look for something in the way, in meters. */
const REACH = [0.012, 0.035, 0.08, 0.16, 0.3];

/**
 * Shades a part's vertices by how closed in they are: 1 in the open, less in
 * creases, between neighbors `pitch` apart, and near the floor.
 */
function shade(g: THREE.BufferGeometry, blocks: readonly Block[], pitch: number) {
  const pos = g.attributes.position as THREE.BufferAttribute;
  const nor = g.attributes.normal as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const at = new THREE.Vector3();
  const n = new THREE.Vector3();
  const probe = new THREE.Vector3();
  const beside = pitch > 0 ? [0, -pitch, pitch] : [0];
  for (let i = 0; i < pos.count; i++) {
    at.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(nor, i);
    let closed = 0;
    let weight = 0.42;
    for (const reach of REACH) {
      probe.copy(at).addScaledVector(n, reach);
      let free = Math.max(0, probe.y);
      for (const block of blocks) for (const x of beside) free = Math.min(free, distanceTo(block, probe, x));
      closed += weight * Math.min(1, Math.max(0, reach - free) / reach);
      weight *= 0.78;
    }
    const open = Math.max(0.06, 1 - closed / 1.25) ** 1.25;
    colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = open;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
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
}

/** Joins groups of parts into one geometry each, shaded by all of them together. */
export function join<K extends string>(groups: Record<K, Part[]>, tile: number, pitch: number): Record<K, THREE.BufferGeometry> {
  const names = Object.keys(groups) as K[];
  const blocks = names.flatMap((k) => groups[k].flatMap((p) => p.block ?? []));
  const out = {} as Record<K, THREE.BufferGeometry>;
  for (const k of names) {
    const parts = groups[k].map((p) => p.geometry);
    const merged = mergeGeometries(parts);
    parts.forEach((p) => p.dispose());
    if (!merged) throw new Error(`padding: joining ${k} failed`);
    boxUv(merged, tile);
    shade(merged, blocks, pitch);
    out[k] = merged;
  }
  return out;
}
