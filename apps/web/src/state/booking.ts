import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import type { Seat } from '@seatfirst/seat-picker/core';
import { bookingReference } from '../data/reference';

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

const SELECTION_KEY = 'seatfirst:booking';
const BOOKINGS_KEY = 'seatfirst:bookings';
/** Tickets are forgotten after this long. */
const KEEP_MS = 30 * 24 * 60 * 60 * 1000;

export function totals(seats: readonly TicketSeat[]) {
  const subtotal = seats.reduce((sum, s) => sum + s.price, 0);
  const fees = seats.length * BOOKING_FEE;
  return { subtotal, fees, total: subtotal + fees };
}

/**
 * The demo's checkout state. The seats being chosen are the tab's own (sessionStorage), so a refresh
 * mid-checkout works. Tickets are the browser's (localStorage), so the cinema's side sees them, in
 * another window too.
 */
export function createBookingStore(
  now: () => number = Date.now,
  tab: Storage | undefined = safeStorage('sessionStorage'),
  browser: Storage | undefined = safeStorage('localStorage'),
) {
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
  store.setState({ selection: readSelection(tab), bookings: readBookings(browser, now()) });

  store.subscribe(({ selection, bookings }, before) => {
    try {
      if (selection !== before.selection) tab?.setItem(SELECTION_KEY, JSON.stringify({ selection }));
      if (bookings !== before.bookings) browser?.setItem(BOOKINGS_KEY, JSON.stringify(bookings));
    } catch {
      // Storage full or blocked: the demo keeps working for this page view.
    }
  });
  return store;
}

function safeStorage(kind: 'sessionStorage' | 'localStorage'): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window[kind];
  } catch {
    return undefined;
  }
}

function readSelection(storage: Storage | undefined): Selection | null {
  try {
    return (JSON.parse(storage?.getItem(SELECTION_KEY) ?? '{}') as { selection?: Selection | null }).selection ?? null;
  } catch {
    return null;
  }
}

function readBookings(storage: Storage | undefined, now: number): Record<string, Booking> {
  try {
    const all = JSON.parse(storage?.getItem(BOOKINGS_KEY) ?? '{}') as Record<string, Booking>;
    return Object.fromEntries(Object.entries(all).filter(([, b]) => now - b.bookedAt < KEEP_MS));
  } catch {
    return {};
  }
}

export const bookingStore = createBookingStore();

// A ticket bought in one window shows in the others.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === BOOKINGS_KEY) bookingStore.setState({ bookings: readBookings(safeStorage('localStorage'), Date.now()) });
  });
}

export function useBooking<T>(selector: (state: BookingState) => T): T {
  return useStore(bookingStore, selector);
}
