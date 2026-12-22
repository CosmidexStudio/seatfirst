import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { generateHall, type HallParams } from '../layout/generateHall';
import { eyePosition } from '../scoring/eye';
import { createScoringContext, sampleObstructions, scoreSeat } from '../scoring/score';
import { hallRows } from '../selection/rows';
import {
  LOOK_LIMITS,
  clampLook,
  deviceQuaternion,
  headingPitch,
  lookAt,
  lookQuaternion,
  wrapAngle,
} from './orientation';
import { exitDirection, seatFacts } from './seatFacts';

const base: HallParams = {
  id: 'pov-test',
  name: 'POV Test',
  theaterName: 'Test Theater',
  seed: 5,
  rows: 8,
  blocks: [3, 6, 3],
  rowSpacing: 1.0,
  firstRowZ: 5,
  screen: { width: 10, height: 4.2, bottomY: 1.2, z: 1, format: 'standard' },
  speakerLayout: '5.1',
  prices: { standard: 10 },
};

const deg = THREE.MathUtils.radToDeg;

describe('seatFacts', () => {
  const hall = generateHall(base);
  const rows = hallRows(hall);
  const seat = (id: string) => hall.seats.find((s) => s.id === id)!;

  it('measures the distance from the eyes to the screen', () => {
    const s = seat('E6');
    const [ex, , ez] = eyePosition(s);
    expect(seatFacts(hall, rows, s).screenDistance).toBeCloseTo(Math.hypot(ex, ez - 1));
  });

  it('reports the row spacing as legroom', () => {
    expect(seatFacts(hall, rows, seat('E6')).legroom).toBeCloseTo(1.0, 1);
  });

  it('counts seats to the nearest aisle', () => {
    // Blocks of 3 | 6 | 3: seat 4 opens the center block, seat 6 is two in from it.
    expect(seatFacts(hall, rows, seat('E4')).seatsToAisle).toBe(0);
    expect(seatFacts(hall, rows, seat('E6')).seatsToAisle).toBe(2);
    expect(seatFacts(hall, rows, seat('E2')).seatsToAisle).toBe(1);
    expect(seatFacts(hall, rows, seat('E1')).seatsToAisle).toBe(0);
  });

  it('finds the nearest exit and says where it is', () => {
    const facts = seatFacts(hall, rows, seat('A1'));
    expect(facts.exit).not.toBeNull();
    expect(facts.exit!.distance).toBeGreaterThan(0);
    expect(facts.exit!.direction).toMatch(/^ahead/); // the front exits are nearest to the front row
  });

  it('describes directions from a seat facing the screen', () => {
    expect(exitDirection(-5, 0.5)).toBe('to your left');
    expect(exitDirection(4, -0.2)).toBe('to your right');
    expect(exitDirection(0.3, 6)).toBe('behind you');
    expect(exitDirection(-0.3, -6)).toBe('ahead of you');
    expect(exitDirection(-3, 3)).toBe('behind you to your left');
  });
});

describe('look limits', () => {
  it('clamps yaw to 80 degrees each way and pitch to -30..45', () => {
    const c = clampLook({ yaw: 2, pitch: 1.2 });
    expect(c.yaw).toBeCloseTo(LOOK_LIMITS.yaw);
    expect(deg(c.pitch)).toBeCloseTo(45);
    expect(deg(clampLook({ yaw: -2, pitch: -1 }).pitch)).toBeCloseTo(-30);
    expect(clampLook({ yaw: -2, pitch: 0 }).yaw).toBeCloseTo(-LOOK_LIMITS.yaw);
  });

  it('wraps angles', () => {
    expect(Math.abs(wrapAngle(Math.PI * 3))).toBeCloseTo(Math.PI);
    expect(wrapAngle(0.5 + Math.PI * 4)).toBeCloseTo(0.5);
    expect(wrapAngle(-Math.PI * 1.5)).toBeCloseTo(Math.PI / 2);
  });

  it('turns a look into a camera rotation that points where the look says', () => {
    const eye = new THREE.Vector3(2, 3, 10);
    const target = new THREE.Vector3(-1, 4, 1);
    const seatYaw = 0.2;
    const q = lookQuaternion(seatYaw, lookAt(eye, target, seatYaw));
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
    const expected = target.clone().sub(eye).normalize();
    expect(forward.distanceTo(expected)).toBeLessThan(1e-6);
  });
});

describe('deviceQuaternion', () => {
  it('reads a phone held upright in portrait as looking at the horizon', () => {
    const { pitch } = headingPitch(deviceQuaternion(0, 90, 0, 0));
    expect(deg(pitch)).toBeCloseTo(0, 4);
  });

  it('reads tilting the top of the phone back as looking up', () => {
    const { pitch } = headingPitch(deviceQuaternion(0, 120, 0, 0));
    expect(deg(pitch)).toBeCloseTo(30, 4);
  });

  it('reads turning on the spot as a change of heading', () => {
    const a = headingPitch(deviceQuaternion(0, 90, 0, 0)).heading;
    const b = headingPitch(deviceQuaternion(25, 90, 0, 0)).heading;
    expect(deg(wrapAngle(b - a))).toBeCloseTo(25, 4);
  });

  it('accounts for landscape screens', () => {
    // Phone on its side (screen turned 90), held upright: still looking at the horizon.
    const { pitch } = headingPitch(deviceQuaternion(0, 0, -90, 90));
    expect(deg(pitch)).toBeCloseTo(0, 4);
  });
});

describe('sampleObstructions', () => {
  it('marks the sight lines a pillar hides, matching the score', () => {
    const hall = generateHall({ ...base, id: 'pillar', pillars: [{ x: -2.4, row: 3 }] });
    const context = createScoringContext(hall);
    const viewer = hall.seats.find((s) => sampleObstructions(eyePosition(s), context).some(Boolean))!;
    expect(viewer).toBeDefined();
    const hits = sampleObstructions(eyePosition(viewer), context);
    expect(hits).toHaveLength(45);
    const blocked = hits.filter(Boolean).length;
    expect(scoreSeat(hall, viewer, context).obstruction.blockedPercent).toBeCloseTo((blocked / 45) * 100);
    expect(hits.every((h) => h === null || h === 'pillar')).toBe(true);
  });
});
