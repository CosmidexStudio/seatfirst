import { describe, expect, it } from 'vitest';
import { createPaceWatch, slideOpacity, stopPresence, tourDrawing, tourLeg, tourLights, tourLit, type TourStop } from './tourMath';

const stops: TourStop[] = [
  { seat: 'H7', slide: ['One'] },
  { seat: 'B2', slide: ['Two'] },
  { seat: 'H7', slide: null, lights: 0, film: true },
  { seat: null, slide: ['Four'] },
];

describe('tourLeg', () => {
  it('sits still around each stop and travels in between', () => {
    expect(tourLeg(0, 4)).toEqual({ from: 0, to: 1, t: 0 });
    expect(tourLeg(0.15, 4).t).toBe(0);
    expect(tourLeg(0.5, 4).t).toBeCloseTo(0.5);
    expect(tourLeg(0.85, 4).t).toBe(1);
    expect(tourLeg(1.1, 4)).toEqual({ from: 1, to: 2, t: 0 });
  });

  it('stays inside the tour', () => {
    expect(tourLeg(-3, 4)).toEqual({ from: 0, to: 1, t: 0 });
    expect(tourLeg(99, 4)).toEqual({ from: 2, to: 3, t: 1 });
    expect(tourLeg(0.7, 1)).toEqual({ from: 0, to: 0, t: 0 });
  });

  it('never moves backward as you scroll on, and jumps with reduced motion', () => {
    let last = -1;
    for (let p = 0; p <= 3; p += 0.01) {
      const { from, t } = tourLeg(p, 4);
      expect(from + t).toBeGreaterThanOrEqual(last - 1e-9);
      last = from + t;
    }
    expect(tourLeg(0.49, 4, true).t).toBe(0);
    expect(tourLeg(0.51, 4, true).t).toBe(1);
  });
});

describe('what the room does', () => {
  it('dims the lights before the film comes up', () => {
    const { house, film } = tourLights(stops, { from: 1, to: 2, t: 0.5 });
    expect(house).toBeCloseTo(0.5);
    expect(film).toBe(0);
    expect(tourLights(stops, { from: 1, to: 2, t: 1 })).toEqual({ house: 0, film: 1 });
  });

  it('changes the slide over the old one, and leaves the screen to the film', () => {
    const leg = { from: 0, to: 1, t: 0.5 };
    expect(slideOpacity(stops, leg, 0)).toBe(1);
    expect(slideOpacity(stops, leg, 1)).toBe(1);
    expect(slideOpacity(stops, { ...leg, t: 0.49 }, 1)).toBe(0); // a clean cut, never two at once
    expect(slideOpacity(stops, { from: 2, to: 3, t: 0.1 }, 3)).toBe(1); // after the film, there at once
    expect(slideOpacity(stops, leg, 3)).toBe(0);
    expect(slideOpacity(stops, { from: 1, to: 2, t: 1 }, 2)).toBe(0);
  });

  it('never shows the words of two stops at once', () => {
    for (let p = 0; p <= 3; p += 0.02) {
      const shown = stops.filter((_, i) => stopPresence(p, i) > 0.01).length;
      expect(shown).toBeLessThanOrEqual(1);
    }
    expect(stopPresence(2, 2)).toBe(1);
  });
});

describe('pace watch', () => {
  const run = (ms: number, n = 45) => {
    const slow = createPaceWatch();
    return Array.from({ length: n }, () => slow(ms)).some(Boolean);
  };

  it('notices slow drawing, and only after enough frames', () => {
    expect(run(40)).toBe(true);
    expect(run(40, 44)).toBe(false);
    expect(run(16)).toBe(false);
  });

  it('ignores pauses, such as a hidden tab', () => {
    expect(run(1007, 200)).toBe(false);
  });
});

describe('the hall as a drawing', () => {
  const plan: TourStop[] = [{ seat: null, slide: ['One'], lit: ['A1', 'A2', 'A3'] }, { seat: null, slide: null, drawing: true }, { seat: null, slide: ['Two'], lit: ['B1', 'B2'] }];

  it('is the real hall at one stop and only the drawing at the next', () => {
    expect(tourDrawing(plan, { from: 0, to: 1, t: 0 })).toEqual({ flat: 0, drawn: 0, ink: 0, paper: 0 });
    expect(tourDrawing(plan, { from: 0, to: 1, t: 1 })).toEqual({ flat: 1, drawn: 1, ink: 1, paper: 1 });
    expect(tourDrawing(plan, { from: 1, to: 2, t: 0 })).toEqual({ flat: 1, drawn: 1, ink: 1, paper: 1 });
    expect(tourDrawing(plan, { from: 1, to: 2, t: 1 })).toMatchObject({ flat: 0, ink: 0, paper: 0 });
  });

  it('lights seats one by one, after the last ones have gone out', () => {
    expect(tourLit(plan, { from: 0, to: 1, t: 0 })).toEqual(['A1', 'A2', 'A3']);
    expect(tourLit(plan, { from: 0, to: 1, t: 0.6 })).toEqual([]);
    expect(tourLit(plan, { from: 1, to: 2, t: 0.45 })).toEqual([]);
    expect(tourLit(plan, { from: 1, to: 2, t: 0.75 })).toEqual(['B1']);
    expect(tourLit(plan, { from: 1, to: 2, t: 1 })).toEqual(['B1', 'B2']);
  });
});
