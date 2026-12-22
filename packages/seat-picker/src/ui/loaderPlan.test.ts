import { describe, expect, it } from 'vitest';
import { generateHall, type HallParams } from '../layout/generateHall';
import { MAX_LOADER_ROWS, loaderRows } from './loaderPlan';

const base: HallParams = {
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
};

describe('hall loader rows', () => {
  it('has every seat once, in rows front to back, on the right step', () => {
    const hall = generateHall(base);
    const rows = loaderRows(hall);
    expect(rows).toHaveLength(10);
    expect(rows.flatMap((r) => r.seats)).toHaveLength(hall.seats.length);
    expect(rows.map((r) => r.z)).toEqual(rows.map((r) => r.z).sort((a, b) => a - b));
    for (const r of rows) {
      for (const s of r.seats) {
        expect(s.position[0]).toBeGreaterThan(r.x);
        expect(s.position[0]).toBeLessThan(r.x + r.width);
        expect(r.y).toBeCloseTo(s.position[1]);
      }
    }
  });

  it('groups rows in a deep hall, so there are never too many layers, and follows its steps', () => {
    const hall = generateHall({ ...base, rows: 26 });
    const rows = loaderRows(hall);
    expect(rows.length).toBeLessThanOrEqual(MAX_LOADER_ROWS);
    expect(rows.flatMap((r) => r.seats)).toHaveLength(hall.seats.length);
    expect(rows.some((r) => r.slope > 0)).toBe(true);
  });
});
