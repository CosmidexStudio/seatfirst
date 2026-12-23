import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../types';
import { createWalk, walkTime } from './walk';
import type { WayLeg } from './way';

const path: Vec3[] = [
  [0, 0, 0],
  [4, 0, 0],
  [4, 2, 6],
];
const legs = [{ kind: 'enter', until: 0 }, { kind: 'cross', until: 4 }, { kind: 'row', until: 10 }] as unknown as WayLeg[];
const walk = createWalk({ path, legs });

describe('a walk along a path', () => {
  it('starts at the door and ends at the seat', () => {
    expect(walk.length).toBe(10);
    expect(walk.at(0)).toEqual(path[0]);
    expect(walk.at(10)[2]).toBeCloseTo(6);
    expect(walk.at(7)[1]).toBeCloseTo(1);
  });

  it('cuts the corner a little, without jumping', () => {
    const [x, , z] = walk.at(4);
    expect(4 - x).toBeGreaterThan(0.05);
    expect(Math.hypot(4 - x, z)).toBeLessThan(0.3);
    for (let s = 0; s < 10; s += 0.1) {
      const [a, b] = [walk.at(s), walk.at(s + 0.1)];
      expect(Math.hypot(b[0] - a[0], b[2] - a[2])).toBeLessThan(0.25);
    }
  });

  it('stops short of the seats, to see them', () => {
    expect(walk.stops).toEqual([0, 4, 8.3]);
  });

  it('never walks backwards to do so', () => {
    const short = [legs[0]!, { ...legs[1]!, until: 9.4 }, legs[2]!];
    expect(createWalk({ path, legs: short }).stops[2]).toBeCloseTo(9.7);
  });

  it('never takes long', () => {
    expect(walkTime(0.5)).toBe(1.1);
    expect(walkTime(-40)).toBe(5);
  });
});
