import { describe, expect, it } from 'vitest';
import { generateHall } from '../layout/generateHall';
import { screenFrame, screenSeat } from './frame';

const hall = generateHall({
  id: 'h', name: 'H', theaterName: 'T', seed: 1, rows: 12, blocks: [3, 7, 3], aisleWidth: 1.1, sideAisleWidth: 1, rowSpacing: 1,
  firstRowZ: 5.4, riserStep: 0.38, flatRows: 1, screen: { width: 10.4, height: 4.35, bottomY: 1.2, z: 0.9, format: 'standard' },
  speakerLayout: '5.1', prices: { standard: 10 },
});

describe('the screen in the view from a seat', () => {
  it.each([[2.2], [1.6], [1], [0.51]])('fits the window at %s:1, in the middle, with room below', (aspect) => {
    const f = screenFrame(hall, screenSeat(hall, aspect), aspect);
    expect(f.left).toBeGreaterThan(0);
    expect(f.left + f.width / 2).toBeCloseTo(0.5, 1);
    expect(f.width).toBeLessThan(1);
    expect(f.top).toBeGreaterThan(0.05);
    expect(f.top + f.height).toBeLessThan(0.75);
  });

  it('keeps the shape of the screen', () => {
    const f = screenFrame(hall, screenSeat(hall, 1.6), 1.6);
    expect((f.width * 1.6) / f.height).toBeCloseTo(10.4 / 4.35, 0);
  });

  it('is larger from closer seats', () => {
    const near = hall.seats.find((s) => s.id === 'B7')!;
    const far = hall.seats.find((s) => s.id === 'L7')!;
    expect(screenFrame(hall, near, 1.6).width).toBeGreaterThan(screenFrame(hall, far, 1.6).width);
  });
});
