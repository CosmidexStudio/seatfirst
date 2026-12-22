import { describe, expect, it } from 'vitest';
import { generateHall, type HallParams } from '../layout/generateHall';
import { scoreHall } from '../scoring/score';
import { findBestSeats } from './bestSeats';
import { neighborSeat, seatLabel } from './navigation';
import { areNeighbors, hallRows, isAccessible } from './rows';

const base: HallParams = {
  id: 'select-test',
  name: 'Select Test',
  theaterName: 'Test Theater',
  seed: 11,
  rows: 8,
  blocks: [3, 6, 3],
  firstRowZ: 5,
  accessible: [{ row: 0, seat: 1, companion: 'right' }],
  screen: { width: 10, height: 4.2, bottomY: 1.2, z: 1, format: 'standard' },
  speakerLayout: '5.1',
  prices: { standard: 10 },
};

describe('hallRows', () => {
  const hall = generateHall(base);
  const rows = hallRows(hall);

  it('orders rows front to back and seats left to right', () => {
    expect(rows.map((r) => r.label).join('')).toBe('ABCDEFGH');
    for (let i = 1; i < rows.length; i++) expect(rows[i]!.z).toBeGreaterThan(rows[i - 1]!.z);
    for (const row of rows) {
      row.seats.forEach((s, i) => expect(s.number).toBe(i + 1));
    }
  });

  it('treats seats across an aisle as not side by side', () => {
    const row = rows[3]!;
    expect(areNeighbors(row.seats[0]!, row.seats[1]!)).toBe(true);
    expect(areNeighbors(row.seats[2]!, row.seats[3]!)).toBe(false); // aisle after the 3-seat block
    expect(areNeighbors(row.seats[0]!, row.seats[2]!)).toBe(false);
  });
});

describe('findBestSeats', () => {
  const hall = generateHall(base);
  const rows = hallRows(hall);
  const scores = scoreHall(hall);

  it('returns N free seats side by side in one row', () => {
    for (const n of [1, 2, 3, 4]) {
      const block = findBestSeats(rows, scores, n);
      expect(block).not.toBeNull();
      const seats = block!.seats;
      expect(seats).toHaveLength(n);
      expect(new Set(seats.map((s) => s.row)).size).toBe(1);
      seats.forEach((s, i) => {
        expect(s.status).toBe('available');
        expect(isAccessible(s)).toBe(false);
        if (i > 0) expect(areNeighbors(seats[i - 1]!, s)).toBe(true);
      });
    }
  });

  it('finds the highest combined score (checked by brute force)', () => {
    const n = 3;
    const block = findBestSeats(rows, scores, n)!;
    const sum = (ids: string[]) => ids.reduce((t, id) => t + scores.get(id)!.total, 0);
    let bestSum = -1;
    for (const row of rows) {
      for (let i = 0; i + n <= row.seats.length; i++) {
        const run = row.seats.slice(i, i + n);
        const ok =
          run.every((s) => s.status === 'available' && !isAccessible(s)) &&
          run.every((s, k) => k === 0 || areNeighbors(run[k - 1]!, s));
        if (ok) bestSum = Math.max(bestSum, sum(run.map((s) => s.id)));
      }
    }
    expect(sum(block.seats.map((s) => s.id))).toBe(bestSum);
  });

  it('returns null when no row has enough free seats together', () => {
    expect(findBestSeats(rows, scores, 7)).toBeNull(); // the widest block has 6 seats
    expect(findBestSeats(rows, scores, 0)).toBeNull();
  });

  it('skips booked seats', () => {
    const full = generateHall({ ...base, id: 'full', bookedRatio: 1, heldRatio: 0 });
    expect(findBestSeats(hallRows(full), scoreHall(full), 1)).toBeNull();
  });
});

describe('neighborSeat', () => {
  const hall = generateHall(base);
  const rows = hallRows(hall);

  it('moves along the row, across aisles', () => {
    expect(neighborSeat(rows, 'D3', 'right')?.id).toBe('D4');
    expect(neighborSeat(rows, 'D4', 'left')?.id).toBe('D3');
    expect(neighborSeat(rows, 'D1', 'left')).toBeNull();
    expect(neighborSeat(rows, 'D12', 'right')).toBeNull();
  });

  it('moves toward the screen with up and away with down, to the nearest seat', () => {
    expect(neighborSeat(rows, 'D6', 'up')?.id).toBe('C6');
    expect(neighborSeat(rows, 'D6', 'down')?.id).toBe('E6');
    expect(neighborSeat(rows, 'A6', 'up')).toBeNull();
    expect(neighborSeat(rows, 'H6', 'down')).toBeNull();
  });
});

describe('seatLabel', () => {
  it('reads like the 2D map label', () => {
    const hall = generateHall(base);
    const s = hall.seats.find((x) => x.id === 'F12')!;
    expect(seatLabel({ ...s, status: 'available' }, false, 'Big-screen feel')).toBe('Row F, seat 12, standard seat, available. Big-screen feel');
    expect(seatLabel({ ...s, status: 'booked' })).toBe('Row F, seat 12, standard seat, booked');
    expect(seatLabel({ ...s, status: 'available' }, true)).toBe('Row F, seat 12, standard seat, selected');
  });
});
