import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { eyePosition } from '../scoring/eye';
import type { SeatType } from '../types';
import { buildSeatModel } from './seatModels';

const TYPES: SeatType[] = ['standard', 'companion', 'recliner', 'couch', 'wheelchair'];

function box(...parts: THREE.BufferGeometry[]) {
  const b = new THREE.Box3();
  for (const p of parts) {
    p.computeBoundingBox();
    b.union(p.boundingBox!);
  }
  return b;
}

describe('seat models', () => {
  it.each(TYPES)('builds a %s with UVs on its upholstery', (type) => {
    const model = buildSeatModel(type);
    for (const g of [model.frame, model.fabric, model.trim]) {
      expect(g.attributes.position!.count).toBeGreaterThan(0);
      expect(g.attributes.normal).toBeDefined();
    }
    expect(model.fabric.attributes.uv!.count).toBe(model.fabric.attributes.position!.count);
  });

  it.each(TYPES)('keeps the %s within its place in the row', (type) => {
    const model = buildSeatModel(type);
    const b = box(model.frame, model.fabric, model.trim);
    expect(b.min.y).toBeGreaterThanOrEqual(-0.001);
    expect(b.max.x - b.min.x).toBeLessThanOrEqual(0.9);
    expect(b.max.z - b.min.z).toBeLessThanOrEqual(1.15); // the wheelchair bay is the deepest
  });

  it.each(TYPES)("leaves room for a %s sitter's head", (type) => {
    const model = buildSeatModel(type);
    const eye = new THREE.Vector3(...eyePosition({ position: [0, 0, 0], rotationY: 0, type }));
    for (const g of [model.frame, model.fabric, model.trim]) {
      const pos = g.attributes.position as THREE.BufferAttribute;
      const p = new THREE.Vector3();
      let nearest = Infinity;
      for (let i = 0; i < pos.count; i++) nearest = Math.min(nearest, p.fromBufferAttribute(pos, i).distanceTo(eye));
      expect(nearest).toBeGreaterThan(0.1);
    }
  });

  it('uses fewer triangles at low detail', () => {
    const tris = (m: ReturnType<typeof buildSeatModel>) => [m.frame, m.fabric, m.trim].reduce((n, g) => n + g.index!.count / 3, 0);
    expect(tris(buildSeatModel('standard', 0.6))).toBeLessThan(tris(buildSeatModel('standard')));
  });
});
