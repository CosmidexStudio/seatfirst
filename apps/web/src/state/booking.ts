import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import type { Seat } from '@seatfirst/seat-picker/core';

/** How long chosen seats are held (mock), matching the seat picker's own hold. */
export const HOLD_MS = 10 * 60 * 1000;
/** Mock booking fee per ticket. */
export const BOOKING_FEE = 1.25;

export type TicketSeat = Pick<Seat, 'id' | 'row' | 'number' | 'type' | 'price'>;

export interface Selection {
  showtimeId: string;
  seats: TicketSeat[];
  holdExpiresAt: number;
}

export interface Booking {
  reference: string;
  showtimeId: string;
  seats: TicketSeat[];
  fees: number;
  total: number;
  bookedAt: number;
}

interface BookingState {
  selection: Selection | null;
  bookings: Record<string, Booking>;
  /** The seats picked for a showtime, as the picker reports them. */
  setSelection(showtimeId: string, seats: readonly Seat[]): void;
  clearSelection(): void;
  /** Mock payment: turns the selection into a booking and returns its reference. */
  pay(): Booking | null;
}

const STORAGE_KEY = 'seatfirst:booking';

export function totals(seats: readonly TicketSeat[]) {
  const subtotal = seats.reduce((sum, s) => sum + s.price, 0);
  const fees = seats.length * BOOKING_FEE;
  return { subtotal, fees, total: subtotal + fees };
}

/** "SF-7KQ2MF": no 0/O or 1/I, so it reads well aloud. */
export function bookingReference(random: () => number = Math.random): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += alphabet[Math.floor(random() * alphabet.length)];
  return `SF-${code}`;
}

/**
 * The demo's checkout state. Kept in sessionStorage, so a refresh mid-checkout
 * (or opening a ticket again) works, and nothing outlives the tab.
 */
export function createBookingStore(now: () => number = Date.now, storage: Storage | undefined = safeSessionStorage()) {
  const store = createStore<BookingState>()((set, get) => ({
    selection: null,
    bookings: {},

    setSelection(showtimeId, seats) {
      if (seats.length === 0) {
        set({ selection: null });
        return;
      }
      const current = get().selection;
      // A hold keeps running while seats are added or removed for the same show.
      const holdExpiresAt =
        current && current.showtimeId === showtimeId && current.holdExpiresAt > now() ? current.holdExpiresAt : now() + HOLD_MS;
      set({
        selection: {
          showtimeId,
          seats: seats.map(({ id, row, number, type, price }) => ({ id, row, number, type, price })),
          holdExpiresAt,
        },
      });
    },

    clearSelection() {
      set({ selection: null });
    },

    pay() {
      const { selection, bookings } = get();
      if (!selection || selection.holdExpiresAt <= now()) return null;
      let reference = bookingReference();
      while (bookings[reference]) reference = bookingReference();
      const { fees, total } = totals(selection.seats);
      const booking: Booking = {
        reference,
        showtimeId: selection.showtimeId,
        seats: selection.seats,
        fees,
        total,
        bookedAt: now(),
      };
      set({ selection: null, bookings: { ...bookings, [reference]: booking } });
      return booking;
    },
  }));

  // Added after the store starts empty: React's first draw then matches the server's, which has
  // no storage to read, and what's saved shows right after.
  store.setState(read(storage));

  store.subscribe(({ selection, bookings }) => {
    try {
      storage?.setItem(STORAGE_KEY, JSON.stringify({ selection, bookings }));
    } catch {
      // Storage full or blocked: the demo keeps working for this page view.
    }
  });
  return store;
}

function safeSessionStorage(): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.sessionStorage;
  } catch {
    return undefined;
  }
}

function read(storage: Storage | undefined): Pick<BookingState, 'selection' | 'bookings'> {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Pick<BookingState, 'selection' | 'bookings'>>;
      return { selection: parsed.selection ?? null, bookings: parsed.bookings ?? {} };
    }
  } catch {
    // Unreadable: start fresh.
  }
  return { selection: null, bookings: {} };
}

export const bookingStore = createBookingStore();

export function useBooking<T>(selector: (state: BookingState) => T): T {
  return useStore(bookingStore, selector);
}

/** Seats booked in this browser for one showtime. */
export function bookedHere(bookings: Record<string, Booking>, showtimeId: string): string[] {
  return Object.values(bookings)
    .filter((b) => b.showtimeId === showtimeId)
    .flatMap((b) => b.seats.map((s) => s.id));
}
