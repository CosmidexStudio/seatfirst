import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DraftSeat } from '@seatfirst/seat-picker/core';
import { findHall, hallKeys, hallTitle } from './cinemaHalls';
import { salesHistory } from './sales';
import { savedHalls, type SavedHall } from './savedHalls';
import { hallAsSet, openingSetup, showingOf, type HallSetup } from './showing';
import type { Showtime } from './showtimes';

const seats: DraftSeat[] = ['A', 'B', 'C'].flatMap((row, r) =>
  Array.from({ length: 6 }, (_, i) => ({ x: (i - 2.5) * 0.62, z: 5 + r * 1.1, row, number: i + 1, type: 'standard' as const, status: 'available' as const })),
);
seats[0] = { ...seats[0]!, status: 'booked' };
seats[1] = { ...seats[1]!, status: 'blocked' };
const own: SavedHall = { id: 'my-hall-ab12c', name: 'My Hall', savedAt: 1, draft: { seats, pillars: [], walkwaysBefore: [] }, settings: { id: 'my-hall-ab12c', name: 'My Hall', simulateBookings: 0.5 } };
const show: Showtime = { id: 'x', movieId: 'lanternfall', date: '2026-12-19', time: '19:30', hallKey: own.id, added: true };

beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) });
  vi.stubGlobal('window', {});
  savedHalls.save(own);
});
afterEach(() => {
  savedHalls.remove(own.id);
  vi.unstubAllGlobals();
});

describe('an imported hall in the cinema', () => {
  it('joins the cinema’s own, under its name', () => {
    expect(hallKeys(savedHalls.list())).toEqual(['stadium', 'recliners', 'grand', own.id]);
    expect(hallTitle(own.id)).toBe('My Hall');
    savedHalls.remove(own.id);
    expect(findHall(own.id)).toBeUndefined();
  });

  it('starts empty, with what its plan marks as not for sale still off', () => {
    const { hall, sold } = showingOf(show);
    expect(sold).toBe(0);
    expect(hall.seats.filter((s) => s.status === 'blocked').map((s) => s.id)).toEqual(['A2']);
    expect(hall.seats.filter((s) => s.status === 'available')).toHaveLength(17);
    expect(salesHistory(own.id, '2026-12-19').size).toBe(0);
  });

  it('takes new prices, and can sell a seat its plan had blocked', () => {
    const setup: HallSetup = { ...openingSetup(own.id), prices: { B1: 20 }, off: [] };
    const hall = hallAsSet(own.id, setup);
    expect(hall.seats.find((s) => s.id === 'B1')?.price).toBe(20);
    expect(hall.seats.every((s) => s.status === 'available')).toBe(true);
  });

  it('says who lost their seats when the hall is edited after they booked', () => {
    const seat = findHall(own.id)!.seats.find((s) => s.id === 'C6')!;
    const booking = { reference: 'SF-TEST22', showtimeId: show.id, seats: [seat], fees: 1.25, total: 13.25, bookedAt: 0 };
    expect(showingOf(show, undefined, undefined, [booking]).stranded).toEqual([]);
    savedHalls.save({ ...own, draft: { ...own.draft, seats: seats.filter((s) => !(s.row === 'C' && s.number === 6)) } });
    expect(showingOf(show, undefined, undefined, [booking]).stranded).toEqual(['C6']);
  });
});
