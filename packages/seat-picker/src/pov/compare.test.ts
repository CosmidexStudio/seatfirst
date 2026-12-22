import { describe, expect, it } from 'vitest';
import { compareFov, splitAxis, splitViews } from './compareMath';

describe('compare split', () => {
  it('splits wide views side by side, first on the left', () => {
    expect(splitAxis(1200, 700)).toBe('row');
    const [a, b] = splitViews(1201, 700);
    expect(a).toEqual({ x: 0, y: 0, width: 600, height: 700 });
    expect(b).toEqual({ x: 600, y: 0, width: 601, height: 700 });
  });

  it('stacks tall views, first on top (WebGL counts from the bottom)', () => {
    expect(splitAxis(390, 800)).toBe('column');
    const [a, b] = splitViews(390, 801);
    expect(a).toEqual({ x: 0, y: 401, width: 390, height: 400 });
    expect(b).toEqual({ x: 0, y: 0, width: 390, height: 401 });
  });

  it('widens the field of view on narrow halves, within limits', () => {
    expect(compareFov(2)).toBe(42);
    const narrow = compareFov(0.8);
    expect(narrow).toBeGreaterThan(42);
    // About 62 degrees across: tan(h/2) = aspect * tan(v/2).
    const across = (2 * Math.atan(0.8 * Math.tan((narrow * Math.PI) / 360)) * 180) / Math.PI;
    expect(across).toBeCloseTo(62, 5);
    expect(compareFov(0.1)).toBe(80);
  });
});
