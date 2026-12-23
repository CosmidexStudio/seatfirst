import { describe, expect, it } from 'vitest';
import type { Seat } from '@seatfirst/seat-picker/core';
import { bookingReference } from '../data/reference';
import { BOOKING_FEE, HOLD_MS, createBookingStore, totals } from './booking';

const seat = (id: string, price = 12): Seat => ({
  id,
  row: id[0]!,
  number: Number(id.slice(1)),
  position: [0, 0, 0],
  rotationY: 0,
  type: 'standard',
  status: 'available',
  price,
});

class MemoryStorage {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
}

describe('booking store', () => {
  it('keeps one hold running while seats change for the same show', () => {
    let t = 1000;
    const store = createBookingStore(() => t, undefined);
    store.getState().setSelection('show-1', [seat('A1')]);
    const hold = store.getState().selection!.holdExpiresAt;
    expect(hold).toBe(1000 + HOLD_MS);
    t += 60_000;
    store.getState().setSelection('show-1', [seat('A1'), seat('A2')]);
    expect(store.getState().selection!.holdExpiresAt).toBe(hold);
    // Another show starts its own hold.
    store.getState().setSelection('show-2', [seat('B1')]);
    expect(store.getState().selection!.holdExpiresAt).toBe(t + HOLD_MS);
    store.getState().setSelection('show-2', []);
    expect(store.getState().selection).toBeNull();
  });

  it('pays only while the hold lasts, and remembers the booking', () => {
    let t = 1000;
    const store = createBookingStore(() => t, undefined);
    store.getState().setSelection('show-1', [seat('A1', 10), seat('A2', 14)]);
    const booking = store.getState().pay()!;
    expect(booking.total).toBeCloseTo(24 + 2 * BOOKING_FEE);
    expect(booking.reference).toMatch(/^SF-[A-Z2-9]{6}$/);
    expect(store.getState().selection).toBeNull();
    expect(store.getState().bookings[booking.reference]!.seats.map((s) => s.id)).toEqual(['A1', 'A2']);

    store.getState().setSelection('show-1', [seat('A3')]);
    t += HOLD_MS + 1;
    expect(store.getState().pay()).toBeNull();
  });

  it('survives a reload through storage', () => {
    const storage = new MemoryStorage() as unknown as Storage;
    const first = createBookingStore(() => 1000, storage);
    first.getState().setSelection('show-1', [seat('A1')]);
    const again = createBookingStore(() => 1000, storage);
    expect(again.getState().selection?.seats.map((s) => s.id)).toEqual(['A1']);
  });

  it('keeps tickets for the whole browser, for a month', () => {
    const browser = new MemoryStorage() as unknown as Storage;
    const tab = () => new MemoryStorage() as unknown as Storage;
    const first = createBookingStore(() => 1000, tab(), browser);
    first.getState().setSelection('show-1', [seat('A1')]);
    const { reference } = first.getState().pay()!;
    const elsewhere = createBookingStore(() => 2000, tab(), browser);
    expect(elsewhere.getState().bookings[reference]?.showtimeId).toBe('show-1');
    expect(elsewhere.getState().selection).toBeNull();
    expect(createBookingStore(() => 1000 + 31 * 86_400_000, tab(), browser).getState().bookings).toEqual({});
  });

  it('adds up prices and fees, and makes readable references', () => {
    expect(totals([seat('A1', 10), seat('A2', 12.5)])).toEqual({ subtotal: 22.5, fees: 2 * BOOKING_FEE, total: 22.5 + 2 * BOOKING_FEE });
    expect(bookingReference(() => 0)).toBe('SF-AAAAAA');
  });
});
