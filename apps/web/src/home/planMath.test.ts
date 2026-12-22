import { describe, expect, it } from 'vitest';
import { sampleHalls } from '../data/halls';
import { nearestSeat, planBox } from './planMath';

describe('seat plan', () => {
  const hall = sampleHalls[0];

  it('covers every seat', () => {
    const box = planBox(hall);
    for (const s of hall.seats) {
      expect(s.position[0]).toBeGreaterThan(box.x);
      expect(s.position[0]).toBeLessThan(box.x + box.width);
      expect(s.position[2]).toBeGreaterThan(box.y);
      expect(s.position[2]).toBeLessThan(box.y + box.height);
    }
  });

  it('finds the seat under a point, and none far from any seat', () => {
    const seat = hall.seats.find((s) => s.id === 'G7')!;
    expect(nearestSeat(hall, seat.position[0] + 0.1, seat.position[2] - 0.1)?.id).toBe('G7');
    expect(nearestSeat(hall, 0, hall.screen.z)).toBeNull();
  });
});
