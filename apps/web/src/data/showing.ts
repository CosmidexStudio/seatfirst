import { areNeighbors, hallRows, isAccessible, type Hall, type Seat } from '@seatfirst/seat-picker/core';
import type { Booking } from '../state/booking';
import { emptyHall, type HallKey } from './cinemaHalls';
import { partiesFor } from './sales';
import type { Showtime } from './showtimes';

/** What the cinema has set for a hall, for every showing in it. */
export interface HallSetup {
  /** Seats with a price of their own, by seat id. */
  prices: Record<string, number>;
  /** Seats that aren't sold: broken, or kept for the house. */
  off: string[];
}

/** What staff have changed for a single showing. */
export interface ShowingChanges {
  off: string[];
  /** Bookings that now sit elsewhere, by reference. */
  moved: Record<string, string[]>;
  /** References of bookings paid back. */
  refunded: string[];
}

export const NO_SETUP: HallSetup = { prices: {}, off: [] };
/** How a hall is set before the cinema touches it: seats its plan marks as not for sale stay off. */
export function openingSetup(hallKey: HallKey): HallSetup {
  const off = emptyHall(hallKey).seats.filter((s) => s.status === 'blocked');
  return off.length > 0 ? { prices: {}, off: off.map((s) => s.id) } : NO_SETUP;
}

export const NO_CHANGES: ShowingChanges = { off: [], moved: {}, refunded: [] };

/** One booking, as the cinema sees it. */
export interface Sale {
  reference: string;
  name: string;
  seats: string[];
  /** For the tickets, without the booking fee. A later change of price leaves it alone. */
  paid: number;
  /** Booked by whoever is using this browser. */
  here: boolean;
}

export interface Showing {
  /** The hall for this showing: today's prices, and every seat's status. */
  hall: Hall;
  /** Front row first. */
  sales: Sale[];
  sold: number;
  takings: number;
  /** Sold seats that have since been taken off sale, or out of the hall: someone has to move. */
  stranded: string[];
}

/** One showing with everything that has happened to it. */
export function showingOf(show: Showtime, setup = openingSetup(show.hallKey), changes = NO_CHANGES, bookings: readonly Booking[] = []): Showing {
  const base = emptyHall(show.hallKey);
  const listPrice = new Map(base.seats.map((s) => [s.id, s.price]));
  const order = new Map(base.seats.map((s, i) => [s.id, i]));

  const held = new Set<string>();
  const sales: Sale[] = [];
  for (const { reference, name, seats, holding } of partiesFor(show)) {
    if (holding) seats.forEach((id) => held.add(id));
    else sales.push({ reference, name, seats, paid: seats.reduce((sum, id) => sum + (listPrice.get(id) ?? 0), 0), here: false });
  }
  for (const b of bookings) {
    if (b.showtimeId !== show.id) continue;
    sales.push({ reference: b.reference, name: 'You, in this browser', seats: b.seats.map((s) => s.id), paid: b.total - b.fees, here: true });
  }

  const kept = sales
    .filter((s) => !changes.refunded.includes(s.reference))
    .map((s) => (changes.moved[s.reference] ? { ...s, seats: changes.moved[s.reference]! } : s))
    .sort((a, b) => (order.get(a.seats[0]!) ?? 0) - (order.get(b.seats[0]!) ?? 0));
  const sold = new Set(kept.flatMap((s) => s.seats));
  const off = new Set([...setup.off, ...changes.off]);

  const status = (id: string): Seat['status'] => (sold.has(id) ? 'booked' : off.has(id) ? 'blocked' : held.has(id) ? 'held' : 'available');
  const hall: Hall = { ...base, seats: base.seats.map((s) => ({ ...s, price: setup.prices[s.id] ?? s.price, status: status(s.id) })) };
  return { hall, sales: kept, sold: sold.size, takings: kept.reduce((sum, s) => sum + s.paid, 0), stranded: [...sold].filter((id) => off.has(id) || !order.has(id)) };
}

/** A hall as the cinema has set it up, with nobody in it. */
export function hallAsSet(hallKey: HallKey, setup = openingSetup(hallKey)): Hall {
  const base = emptyHall(hallKey);
  const off = new Set(setup.off);
  return { ...base, seats: base.seats.map((s) => ({ ...s, price: setup.prices[s.id] ?? s.price, status: off.has(s.id) ? 'blocked' : 'available' })) };
}

/** A hall nobody can book in any more: what was free is no longer for sale. */
export function closed(hall: Hall): Hall {
  return { ...hall, seats: hall.seats.map((s) => (s.status === 'booked' ? s : { ...s, status: 'blocked' as const })) };
}

export interface PriceBand {
  price: number;
  seats: string[];
}

/** The hall's prices, dearest first, with the seats on sale at each. */
export function priceBands(hall: Hall): PriceBand[] {
  const bands = new Map<number, string[]>();
  for (const s of hall.seats) if (s.status !== 'blocked') bands.set(s.price, [...(bands.get(s.price) ?? []), s.id]);
  return [...bands].map(([price, seats]) => ({ price, seats })).sort((a, b) => b.price - a.price);
}

export interface RowSales {
  row: string;
  seats: string[];
  /** How often its seats are sold, on average, 0 to 1. */
  share: number;
  /** What most of its seats cost. */
  price: number;
}

/** How well each row sells, front to back. */
export function rowSales(hall: Hall, history: ReadonlyMap<string, number>): RowSales[] {
  const rows = new Map<string, Seat[]>();
  for (const s of hall.seats) rows.set(s.row, [...(rows.get(s.row) ?? []), s]);
  return [...rows].map(([row, seats]) => {
    const counts = new Map<number, number>();
    for (const s of seats) counts.set(s.price, (counts.get(s.price) ?? 0) + 1);
    return {
      row,
      seats: seats.map((s) => s.id),
      share: seats.reduce((sum, s) => sum + (history.get(s.id) ?? 0), 0) / seats.length,
      price: [...counts].sort((a, b) => b[1] - a[1])[0]![0],
    };
  });
}

/** Rows that sell as well as the average dearest row but cost less: room to charge more. */
export function underpriced(rows: readonly RowSales[]): RowSales[] {
  const top = Math.max(...rows.map((r) => r.price));
  const dear = rows.filter((r) => r.price === top);
  const usual = dear.reduce((sum, r) => sum + r.share, 0) / dear.length;
  return rows.filter((r) => r.price < top && r.share >= usual - 0.02);
}

const middle = (seats: readonly Seat[]) => ({
  x: seats.reduce((sum, s) => sum + s.position[0], 0) / seats.length,
  z: seats.reduce((sum, s) => sum + s.position[2], 0) / seats.length,
});

/** New seats for every booking that lost some, one after another, by reference: null where there's no room together. */
export function rehouse(show: Showtime, setup: HallSetup, changes: ShowingChanges, bookings: readonly Booking[]): Map<string, string[] | null> {
  const found = new Map<string, string[] | null>();
  let moved = changes.moved;
  for (;;) {
    const { hall, sales, stranded } = showingOf(show, setup, { ...changes, moved }, bookings);
    const next = sales.find((s) => !found.has(s.reference) && s.seats.some((id) => stranded.includes(id)));
    if (!next) return found;
    const seats = seatsNearby(hall, next.seats);
    found.set(next.reference, seats);
    if (seats) moved = { ...moved, [next.reference]: seats };
  }
}

/** What has to match for a party to be moved: wheelchair spaces for wheelchair spaces, any seat for a seat. */
const needs = (seats: readonly Seat[]) => seats.map((s) => (isAccessible(s) ? s.type : '')).sort().join();

/** Free seats side by side for a party to move to: close to where they sat, and no cheaper if possible. */
export function seatsNearby(hall: Hall, from: readonly string[]): string[] | null {
  const now = hall.seats.filter((s) => from.includes(s.id));
  // Their seats may be gone from the hall: then near those that are left, or near the middle of the hall.
  const was = middle(now.length > 0 ? now : hall.seats);
  const need = needs(now.length === from.length ? now : []);
  const price = now.reduce((sum, s) => sum + s.price, 0);
  let best: string[] | null = null;
  let least = Infinity;
  for (const { seats } of hallRows(hall)) {
    for (let i = 0; i + from.length <= seats.length; i++) {
      const run = seats.slice(i, i + from.length);
      if (!run.every((s, k) => s.status === 'available' && (k === 0 || areNeighbors(run[k - 1]!, s)))) continue;
      if (now.length === from.length ? needs(run) !== need : run.some(isAccessible)) continue;
      const to = middle(run);
      const cheaper = Math.max(0, price - run.reduce((sum, s) => sum + s.price, 0)) / from.length;
      const cost = Math.hypot(to.x - was.x, to.z - was.z) + cheaper * 3;
      if (cost < least) [best, least] = [run.map((s) => s.id), cost];
    }
  }
  return best;
}
