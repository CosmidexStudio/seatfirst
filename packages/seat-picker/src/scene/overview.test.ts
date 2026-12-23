import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { generateHall } from '../layout/generateHall';
import type { Vec3 } from '../types';
import { OVERVIEW_FOV, overviewCamera, planeMatrix } from './overview';

const hall = generateHall({
  id: 'test',
  name: 'Test Hall',
  theaterName: 'Test Theater',
  seed: 42,
  rows: 10,
  blocks: [3, 8, 3],
  firstRowZ: 5,
  screen: { width: 10, height: 4.2, bottomY: 1.2, z: 1, format: 'standard' },
  speakerLayout: '5.1',
  prices: { standard: 10 },
});

describe('the overview', () => {
  it.each([
    [1440, 900],
    [820, 1180],
    [375, 740],
    [320, 520],
  ])('shows every seat from side to side, at %i x %i', (width, height) => {
    const wide = generateHall({
      id: 'wide',
      name: 'Wide Hall',
      theaterName: 'Test Theater',
      seed: 7,
      rows: 14,
      blocks: [6, 14, 6],
      firstRowZ: 6,
      screen: { width: 16, height: 6.7, bottomY: 1.2, z: 1, format: 'standard' },
      speakerLayout: '7.1',
      prices: { standard: 10 },
    });
    const { position, target } = overviewCamera(wide, width / height);
    const camera = new THREE.PerspectiveCamera(OVERVIEW_FOV, width / height, 0.1, 250);
    camera.position.set(...position);
    camera.lookAt(...target);
    camera.updateMatrixWorld();
    const across = wide.seats.map((s) => Math.abs(new THREE.Vector3(...s.position).project(camera).x));
    expect(Math.max(...across)).toBeLessThan(1);
  });
});

describe('the loader’s camera', () => {
  it.each([
    [1440, 900],
    [390, 844],
  ])('puts a plane where the 3D camera puts it, at %i x %i', (width, height) => {
    const { position, target } = overviewCamera(hall, width / height);
    const camera = new THREE.PerspectiveCamera(OVERVIEW_FOV, width / height, 0.1, 250);
    camera.position.set(...position);
    camera.lookAt(...target);
    camera.updateMatrixWorld();

    const origin: Vec3 = [-4, 0.8, 5];
    const m = planeMatrix(hall, width, height, { origin, right: [0.02, 0, 0], down: [0, 0.005, 0.02] });
    for (const [u, v] of [
      [0, 0],
      [300, 0],
      [120, 90],
    ] as const) {
      const w = m[3]! * u + m[7]! * v + m[15]!;
      const x = (m[0]! * u + m[4]! * v + m[12]!) / w;
      const y = (m[1]! * u + m[5]! * v + m[13]!) / w;
      const p = new THREE.Vector3(origin[0] + 0.02 * u, origin[1] + 0.005 * v, origin[2] + 0.02 * v).project(camera);
      expect(x).toBeCloseTo(((p.x + 1) / 2) * width, 3);
      expect(y).toBeCloseTo(((1 - p.y) / 2) * height, 3);
    }
  });
});
