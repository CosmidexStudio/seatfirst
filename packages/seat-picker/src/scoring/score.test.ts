import { describe, expect, it } from 'vitest';
import { generateHall, type HallParams } from '../layout/generateHall';
import type { Hall, Seat } from '../types';
import { EYE_HEIGHT, eyePosition } from './eye';
import {
  clearViewFactor,
  offAxisScore,
  scoreHall,
  scoreSeat,
  segmentHitsBox,
  verticalScore,
  viewingAngleScore,
} from './score';

const base: HallParams = {
  id: 'score-test',
  name: 'Score Test',
  theaterName: 'Test Theater',
  seed: 7,
  rows: 10,
  blocks: [3, 8, 3],
  firstRowZ: 5,
  riserStep: 0.38,
  screen: { width: 10, height: 4.2, bottomY: 1.2, z: 1, format: 'standard' },
  speakerLayout: '5.1',
  prices: { standard: 10 },
  bookedRatio: 0,
  heldRatio: 0,
};

const seat = (hall: Hall, id: string): Seat => {
  const s = hall.seats.find((x) => x.id === id);
  if (!s) throw new Error(`no seat ${id}`);
  return s;
};

describe('eyePosition', () => {
  const hall = generateHall(base);
  const s = seat(hall, 'E5');

  it('uses the seat type eye height above the riser floor, adjusted by viewer height', () => {
    expect(eyePosition(s)[1]).toBeCloseTo(s.position[1] + EYE_HEIGHT.standard);
    expect(eyePosition(s, 'tall')[1]).toBeCloseTo(s.position[1] + EYE_HEIGHT.standard + 0.08);
    expect(eyePosition(s, 'short')[1]).toBeCloseTo(s.position[1] + EYE_HEIGHT.standard - 0.08);
    expect(eyePosition({ ...s, type: 'recliner' })[1]).toBeCloseTo(s.position[1] + 1.0);
    expect(eyePosition({ ...s, type: 'wheelchair' })[1]).toBeCloseTo(s.position[1] + 1.2);
  });

  it('puts the head behind the seat center, away from the screen', () => {
    const straight = { ...s, rotationY: 0 };
    expect(eyePosition(straight)[2]).toBeGreaterThan(s.position[2]);
    expect(eyePosition(straight)[0]).toBeCloseTo(s.position[0]);
  });
});

describe('part scores', () => {
  it('rates the viewing angle best between 36 and 40 degrees', () => {
    expect(viewingAngleScore(36)).toBe(100);
    expect(viewingAngleScore(40)).toBe(100);
    expect(viewingAngleScore(30)).toBeLessThan(100);
    expect(viewingAngleScore(20)).toBeLessThan(viewingAngleScore(30));
    expect(viewingAngleScore(55)).toBeLessThan(100);
    expect(viewingAngleScore(80)).toBeLessThan(viewingAngleScore(55));
  });

  it('penalizes side seats progressively', () => {
    expect(offAxisScore(0)).toBe(100);
    expect(offAxisScore(15)).toBeLessThan(100);
    expect(offAxisScore(35)).toBeLessThan(offAxisScore(15));
  });

  it('penalizes looking up more than 30 degrees to the top edge', () => {
    expect(verticalScore(5, 20)).toBe(100);
    expect(verticalScore(5, 38)).toBeLessThan(verticalScore(5, 30));
  });

  it('scales the total down with the share of the screen blocked', () => {
    expect(clearViewFactor(0)).toBe(1);
    expect(clearViewFactor(10)).toBeLessThan(1);
    expect(clearViewFactor(100)).toBe(0);
  });
});

describe('scoreSeat', () => {
  const hall = generateHall(base);
  const scores = scoreHall(hall);
  const total = (id: string) => scores.get(id)!.total;

  it('measures the horizontal viewing angle the screen covers', () => {
    const s = seat(hall, 'F7');
    const [ex, , ez] = eyePosition(s);
    const expected =
      (Math.atan2(5 - ex, ez - 1) - Math.atan2(-5 - ex, ez - 1)) * (180 / Math.PI);
    expect(scores.get('F7')!.viewingAngle.degrees).toBeCloseTo(expected, 6);
  });

  it('keeps every total and part within 0-100', () => {
    for (const s of scores.values()) {
      for (const v of [s.total, s.viewingAngle.score, s.offAxis.score, s.vertical.score, s.audio.score, s.obstruction.score]) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(100);
      }
    }
  });

  it('prefers center seats to side seats in the same row', () => {
    expect(total('F7')).toBeGreaterThan(total('F1'));
    expect(total('F7')).toBeGreaterThan(total('F14'));
    expect(scores.get('F1')!.offAxis.degrees).toBeGreaterThan(scores.get('F7')!.offAxis.degrees);
  });

  it('rates the front row below the middle of the hall', () => {
    expect(total('A7')).toBeLessThan(total('F7'));
    expect(scores.get('A7')!.vertical.topDegrees).toBeGreaterThan(30);
  });

  it('is symmetric left to right in an empty hall', () => {
    expect(total('F1')).toBe(total('F14'));
    expect(total('C3')).toBe(total('C12'));
  });

  it('reports a clear view when nothing is in the way', () => {
    for (const s of scores.values()) expect(s.obstruction.blockedPercent).toBe(0);
  });
});

describe('obstruction', () => {
  it('ignores who is sitting where: booked seats never block the view', () => {
    const flat = generateHall({ ...base, id: 'flat', riserStep: 0, flatRows: base.rows });
    const viewer = seat(flat, 'F7');
    const before = scoreSeat(flat, viewer).total;
    for (const s of flat.seats) if (s.row !== 'F') s.status = 'booked';
    expect(scoreSeat(flat, viewer).total).toBe(before);
    expect(scoreSeat(flat, viewer).obstruction.blockedPercent).toBe(0);
  });

  it('counts a pillar in front and lowers the total', () => {
    const pillared = generateHall({ ...base, id: 'pillar', pillars: [{ x: -2.4, row: 5 }] });
    const scores = scoreHall(pillared);
    const blocked = [...scores.values()].filter((s) => s.obstruction.byPillars > 0);
    expect(blocked.length).toBeGreaterThan(0);
    // The same seat on the other side of the hall, with no pillar, scores higher.
    const behind = pillared.seats.find((s) => scores.get(s.id)!.obstruction.byPillars > 5)!;
    const mirror = pillared.seats.find(
      (s) => s.row === behind.row && Math.abs(s.position[0] + behind.position[0]) < 0.05,
    )!;
    expect(scores.get(mirror.id)!.obstruction.byPillars).toBe(0);
    expect(scores.get(behind.id)!.total).toBeLessThan(scores.get(mirror.id)!.total);
  });
});

describe('ray tests', () => {
  it('hits a box crossed by the segment', () => {
    expect(segmentHitsBox([0, 1, 0], [0, 0, -10], [0, 1, -5], [1, 1, 1])).toBe(true);
    expect(segmentHitsBox([0, 3, 0], [0, 0, -10], [0, 1, -5], [1, 1, 1])).toBe(false);
    expect(segmentHitsBox([0, 1, 0], [0, 0, -2], [0, 1, -5], [1, 1, 1])).toBe(false);
  });
});
