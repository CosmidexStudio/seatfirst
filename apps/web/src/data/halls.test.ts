import { describe, expect, it } from 'vitest';
import { grandHallParams, premiumHallParams, sampleHalls, stadiumHallParams } from './halls';
import { findBestSeats, generateHall, hallRows, scoreHall } from '@seatfirst/seat-picker/core';

const count = (hall: (typeof sampleHalls)[number], type: string) =>
  hall.seats.filter((s) => s.type === type).length;

describe('sample halls', () => {
  it('stadium hall: ~150 seats in 12 rows, 2 inner aisles, flat screen', () => {
    const hall = generateHall(stadiumHallParams);
    expect(hall.seats.length).toBeGreaterThanOrEqual(140);
    expect(hall.seats.length).toBeLessThanOrEqual(160);
    expect(new Set(hall.seats.map((s) => s.row)).size).toBe(12);
    expect(hall.aisles).toHaveLength(4); // 2 inner + 2 side
    expect(hall.screen.curveRadius).toBeUndefined();
    expect(hall.risers.at(-1)!.floorY).toBeGreaterThan(3);
  });

  it('premium hall: ~60 recliners, couches in the back row, curved screen', () => {
    const hall = generateHall(premiumHallParams);
    expect(count(hall, 'recliner')).toBeGreaterThanOrEqual(54);
    expect(count(hall, 'recliner')).toBeLessThanOrEqual(66);
    const lastRow = hall.risers.at(-1)!.rowLabel;
    const back = hall.seats.filter((s) => s.row === lastRow);
    expect(back.length).toBeGreaterThan(0);
    expect(back.every((s) => s.type === 'couch')).toBe(true);
    expect(hall.screen.curveRadius).toBeGreaterThan(0);
    const spacing = hall.risers[1]!.z - hall.risers[0]!.z;
    expect(spacing).toBeGreaterThanOrEqual(1.6);
  });

  it('grand hall: ~250 seats, 2 pillars, a railed cross aisle', () => {
    const hall = generateHall(grandHallParams);
    expect(hall.seats.length).toBeGreaterThanOrEqual(235);
    expect(hall.seats.length).toBeLessThanOrEqual(265);
    expect(hall.obstructions.filter((o) => o.kind === 'pillar')).toHaveLength(2);
    expect(hall.obstructions.filter((o) => o.kind === 'railing').length).toBeGreaterThan(0);
  });

  it('every hall has exactly 2 wheelchair spaces, each with a companion seat next to it', () => {
    for (const hall of sampleHalls) {
      const wheelchairs = hall.seats.filter((s) => s.type === 'wheelchair');
      expect(wheelchairs).toHaveLength(2);
      for (const w of wheelchairs) {
        const neighbors = hall.seats.filter(
          (s) => s.row === w.row && Math.abs(s.number - w.number) === 1 && s.type === 'companion',
        );
        expect(neighbors.length).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('every hall has ~40% of seats booked and unique ids', () => {
    for (const hall of sampleHalls) {
      const booked = hall.seats.filter((s) => s.status === 'booked').length / hall.seats.length;
      expect(booked).toBeGreaterThan(0.38);
      expect(booked).toBeLessThan(0.42);
      expect(new Set(hall.seats.map((s) => s.id)).size).toBe(hall.seats.length);
    }
  });
});

describe('sample hall scores', () => {
  it('scores every seat 0-100, with the best seats in the middle of the hall', () => {
    for (const hall of sampleHalls) {
      const scores = scoreHall(hall);
      expect(scores.size).toBe(hall.seats.length);
      const rows = hallRows(hall);
      const front = rows[0]!.seats.map((s) => scores.get(s.id)!.total);
      const best = Math.max(...[...scores.values()].map((s) => s.total));
      expect(Math.max(...front)).toBeLessThan(best);
      for (const s of scores.values()) {
        expect(s.total).toBeGreaterThanOrEqual(0);
        expect(s.total).toBeLessThanOrEqual(100);
      }
    }
  });

  it('grand hall: the pillars block part of the screen for some seats', () => {
    const [, , grand] = sampleHalls;
    const blocked = [...scoreHall(grand).values()].filter((s) => s.obstruction.byPillars > 0);
    expect(blocked.length).toBeGreaterThan(4);
  });

  it('every hall can seat a group of 6 together', () => {
    for (const hall of sampleHalls) {
      expect(findBestSeats(hallRows(hall), scoreHall(hall), 6)).not.toBeNull();
    }
  });
});
