import { describe, expect, it } from 'vitest';
import { FINGER, closeUpDistance, seatPixels } from './closeUp';

describe('moving in on seats', () => {
  it.each([
    [375, 735],
    [320, 500],
    [740, 360],
  ])('leaves a seat big enough to tap on a phone, at %i x %i', (width, height) => {
    expect(seatPixels(closeUpDistance(0, { width, height }), { width, height })).toBeGreaterThan(FINGER);
  });

  it('stands back far enough for a group to fit across a phone', () => {
    const view = { width: 375, height: 735 };
    const meters = 3.4;
    const across = (seatPixels(closeUpDistance(meters, view), view) / 0.56) * meters;
    expect(across).toBeLessThan(view.width);
  });
});
