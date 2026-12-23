import { useMemo } from 'react';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { emptyHall } from '../data/sales';
import { NO_CHANGES, NO_SETUP, showingOf, type HallSetup, type Showing, type ShowingChanges } from '../data/showing';
import { findShowtime, type HallKey, type Showtime } from '../data/showtimes';
import { bookingStore, useBooking, type Booking } from './booking';

interface CinemaData {
  halls: Partial<Record<HallKey, HallSetup>>;
  showings: Record<string, ShowingChanges>;
}

interface CinemaState extends CinemaData {
  setPrice(hallKey: HallKey, seats: readonly string[], price: number): void;
  /** Take seats off sale in every showing, or put them back. */
  setOff(hallKey: HallKey, seats: readonly string[], off: boolean): void;
  resetHall(hallKey: HallKey): void;
  /** The same for one showing only. */
  setOffFor(showtimeId: string, seats: readonly string[], off: boolean): void;
  move(showtimeId: string, reference: string, seats: readonly string[]): void;
  refund(showtimeId: string, reference: string): void;
  /** Put back how things were: `cinemaStore.getState()` from before a change. */
  restore(before: CinemaData): void;
}

const KEY = 'seatfirst:cinema';

const toggled = (list: readonly string[], seats: readonly string[], on: boolean) =>
  on ? [...new Set([...list, ...seats])] : list.filter((id) => !seats.includes(id));

/** What the demo cinema's staff have set. Kept in localStorage, so it reaches other windows and lasts. */
export function createCinemaStore(storage: Storage | undefined = safeLocalStorage()) {
  const store = createStore<CinemaState>()((set) => {
    const hall = (key: HallKey, change: (setup: HallSetup) => HallSetup) =>
      set((s) => ({ halls: { ...s.halls, [key]: change(s.halls[key] ?? NO_SETUP) } }));
    const showing = (id: string, change: (changes: ShowingChanges) => ShowingChanges) =>
      set((s) => ({ showings: { ...s.showings, [id]: change(s.showings[id] ?? NO_CHANGES) } }));

    return {
      halls: {},
      showings: {},

      setPrice(hallKey, seats, price) {
        const opening = new Map(emptyHall(hallKey).seats.map((s) => [s.id, s.price]));
        hall(hallKey, (setup) => {
          const prices = { ...setup.prices };
          for (const id of seats) {
            if (opening.get(id) === price) delete prices[id];
            else prices[id] = price;
          }
          return { ...setup, prices };
        });
      },
      setOff: (hallKey, seats, off) => hall(hallKey, (setup) => ({ ...setup, off: toggled(setup.off, seats, off) })),
      resetHall: (hallKey) => hall(hallKey, () => NO_SETUP),
      setOffFor: (id, seats, off) => showing(id, (c) => ({ ...c, off: toggled(c.off, seats, off) })),
      move: (id, reference, seats) => showing(id, (c) => ({ ...c, moved: { ...c.moved, [reference]: [...seats] } })),
      refund: (id, reference) => showing(id, (c) => ({ ...c, refunded: toggled(c.refunded, [reference], true) })),
      restore: ({ halls, showings }) => set({ halls, showings }),
    };
  });

  // Added after the store starts empty: React's first draw then matches the server's.
  store.setState(read(storage));
  store.subscribe(({ halls, showings }) => {
    try {
      storage?.setItem(KEY, JSON.stringify({ halls, showings }));
    } catch {
      // Storage full or blocked: the demo keeps working for this page view.
    }
  });
  return store;
}

function safeLocalStorage(): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

function read(storage: Storage | undefined): CinemaData {
  try {
    const parsed = JSON.parse(storage?.getItem(KEY) ?? '{}') as Partial<CinemaData>;
    return { halls: parsed.halls ?? {}, showings: parsed.showings ?? {} };
  } catch {
    return { halls: {}, showings: {} };
  }
}

export const cinemaStore = createCinemaStore();

// A change in one window shows in the others.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) cinemaStore.setState(read(safeLocalStorage()));
  });
}

export function useCinema<T>(selector: (state: CinemaState) => T): T {
  return useStore(cinemaStore, selector);
}

/** A showing as it stands, kept up to date. */
export function useShowing(show: Showtime): Showing {
  const setup = useCinema((s) => s.halls[show.hallKey]);
  const changes = useCinema((s) => s.showings[show.id]);
  const bookings = useBooking((s) => s.bookings);
  return useMemo(() => showingOf(show, setup, changes, Object.values(bookings)), [show, setup, changes, bookings]);
}

/** Many showings at once, in the same order. */
export function useShowings(shows: readonly Showtime[]): Showing[] {
  const halls = useCinema((s) => s.halls);
  const showings = useCinema((s) => s.showings);
  const bookings = useBooking((s) => s.bookings);
  return useMemo(() => {
    const list = Object.values(bookings);
    return shows.map((show) => showingOf(show, halls[show.hallKey], showings[show.id], list));
  }, [shows, halls, showings, bookings]);
}

/** Where a booking sits now, or that it was paid back: the cinema may have changed it since. */
export function useBookingNow(booking: Booking | undefined) {
  const changes = useCinema((s) => (booking ? s.showings[booking.showtimeId] : undefined));
  return useMemo(() => {
    if (!booking) return { seats: [], moved: false, refunded: false };
    const { hallKey } = findShowtime(booking.showtimeId) ?? {};
    const to = changes?.moved[booking.reference];
    const seats = to && hallKey ? emptyHall(hallKey).seats.filter((s) => to.includes(s.id)) : booking.seats;
    return { seats, moved: seats !== booking.seats, refunded: !!changes?.refunded.includes(booking.reference) };
  }, [booking, changes]);
}

/** A showing as it stands this moment. */
export function showingNow(show: Showtime): Showing {
  const { halls, showings } = cinemaStore.getState();
  return showingOf(show, halls[show.hallKey], showings[show.id], Object.values(bookingStore.getState().bookings));
}
