import { describe, expect, it } from 'vitest';
import type { Booking } from '../state/booking';
import { createCinemaStore } from '../state/cinema';
import { SAMPLE_KEYS, emptyHall } from './cinemaHalls';
import { partiesFor, salesHistory } from './sales';
import { NO_CHANGES, NO_SETUP, hallAsSet, priceBands, rehouse, rowSales, showingOf, underpriced, type RowSales } from './showing';
import { program } from './showtimes';

const show = program('2026-12-19').find((s) => s.hallKey === 'stadium')!;
const at = (showing: ReturnType<typeof showingOf>, id: string) => showing.hall.seats.find((s) => s.id === id)!;

describe('made-up sales', () => {
  it('never sells a seat twice, and always sells the same ones', () => {
    for (const s of program('2026-12-19')) {
      const seats = partiesFor(s).flatMap((p) => p.seats);
      expect(new Set(seats).size).toBe(seats.length);
      expect(seats.length).toBeGreaterThan(10);
      expect(partiesFor(s)).toEqual(partiesFor(s));
    }
  });

  it('fills the middle of the hall before the front row', () => {
    for (const key of SAMPLE_KEYS) {
      const rows = rowSales(emptyHall(key), salesHistory(key, '2026-12-19'));
      expect(rows[Math.floor(rows.length * 0.6)]!.share).toBeGreaterThan(rows[0]!.share + 0.15);
    }
  });
});

describe('a showing', () => {
  const plain = showingOf(show);

  it('adds up what was sold', () => {
    expect(plain.sold).toBe(plain.hall.seats.filter((s) => s.status === 'booked').length);
    expect(plain.takings).toBeCloseTo(plain.sales.reduce((sum, s) => sum + s.paid, 0));
    expect(plain.stranded).toEqual([]);
  });

  it('charges new prices for free seats but leaves sold tickets alone', () => {
    const free = plain.hall.seats.find((s) => s.status === 'available')!.id;
    const sold = plain.sales[0]!.seats[0]!;
    const dearer = showingOf(show, { ...NO_SETUP, prices: { [free]: 99, [sold]: 99 } });
    expect(at(dearer, free).price).toBe(99);
    expect(dearer.takings).toBeCloseTo(plain.takings);
  });

  it('takes free seats off sale, and says who has to move from sold ones', () => {
    const free = plain.hall.seats.find((s) => s.status === 'available')!.id;
    const sold = plain.sales[0]!.seats[0]!;
    const after = showingOf(show, { ...NO_SETUP, off: [free, sold] });
    expect(at(after, free).status).toBe('blocked');
    expect(at(after, sold).status).toBe('booked');
    expect(after.stranded).toEqual([sold]);
  });

  it('moves and refunds bookings', () => {
    const [first, second] = plain.sales as [(typeof plain.sales)[0], (typeof plain.sales)[0]];
    const free = plain.hall.seats.filter((s) => s.status === 'available').slice(0, first.seats.length).map((s) => s.id);
    const after = showingOf(show, NO_SETUP, { ...NO_CHANGES, moved: { [first.reference]: free }, refunded: [second.reference] });
    expect(at(after, free[0]!).status).toBe('booked');
    expect(at(after, first.seats[0]!).status).toBe('available');
    expect(at(after, second.seats[0]!).status).toBe('available');
    expect(after.takings).toBeCloseTo(plain.takings - second.paid);
  });

  it('finds new seats for everyone who lost theirs', () => {
    const setup = { ...NO_SETUP, off: ['H6', 'H7', 'J6', 'J7'] };
    const lost = showingOf(show, setup);
    expect(lost.stranded.length).toBeGreaterThan(0);
    const found = rehouse(show, setup, NO_CHANGES, []);
    const moved = Object.fromEntries([...found].flatMap(([ref, seats]) => (seats ? [[ref, seats]] : [])));
    expect(Object.keys(moved).length).toBeGreaterThan(0);
    const after = showingOf(show, setup, { ...NO_CHANGES, moved });
    expect(after.sold).toBe(lost.sold);
    const seats = after.sales.flatMap((s) => s.seats);
    expect(new Set(seats).size).toBe(seats.length);
    for (const [ref, ids] of Object.entries(moved)) expect(ids.length, ref).toBe(plain.sales.find((s) => s.reference === ref)!.seats.length);
    if ([...found.values()].every(Boolean)) expect(after.stranded).toEqual([]);
  });

  it('counts tickets bought in this browser', () => {
    const seat = plain.hall.seats.find((s) => s.status === 'available')!;
    const booking: Booking = { reference: 'SF-TEST22', showtimeId: show.id, seats: [seat], fees: 1.25, total: seat.price + 1.25, bookedAt: 0 };
    const after = showingOf(show, NO_SETUP, NO_CHANGES, [booking, { ...booking, reference: 'SF-OTHER2', showtimeId: 'else' }]);
    expect(after.sold).toBe(plain.sold + 1);
    expect(after.sales.find((s) => s.here)).toMatchObject({ reference: 'SF-TEST22', paid: seat.price });
  });
});

describe('the cinema’s settings', () => {
  it('remembers only prices that differ, undoes, and lasts', () => {
    const data = new Map<string, string>();
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) } as unknown as Storage;
    const store = createCinemaStore(storage);
    const seat = emptyHall('stadium').seats[0]!;
    store.getState().setPrice('stadium', [seat.id], seat.price + 3);
    const before = store.getState();
    store.getState().setOff('stadium', [seat.id], true);
    expect(createCinemaStore(storage).getState().halls.stadium).toEqual({ prices: { [seat.id]: seat.price + 3 }, off: [seat.id] });
    store.getState().restore(before);
    expect(store.getState().halls.stadium?.off).toEqual([]);
    store.getState().setPrice('stadium', [seat.id], seat.price);
    expect(store.getState().halls.stadium?.prices).toEqual({});
  });

  it('groups seats by price, dearest first', () => {
    const bands = priceBands(hallAsSet('stadium'));
    expect(bands.map((b) => b.price)).toEqual([14.5, 12.5]);
    expect(bands.reduce((n, b) => n + b.seats.length, 0)).toBe(emptyHall('stadium').seats.length);
  });

  it('points out rows that sell like the dear ones but cost less', () => {
    const row = (name: string, share: number, price: number): RowSales => ({ row: name, seats: [], share, price });
    expect(underpriced([row('A', 0.2, 10), row('F', 0.8, 14), row('G', 0.7, 14), row('H', 0.76, 10)]).map((r) => r.row)).toEqual(['H']);
    expect(underpriced([row('A', 0.2, 10), row('B', 0.9, 10)])).toEqual([]);
  });
});
