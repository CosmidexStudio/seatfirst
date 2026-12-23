import { useMemo } from 'react';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { emptyHall, findHall, hallKeys, type HallKey } from '../data/cinemaHalls';
import { NO_SCHEDULE, isAhead, scheduled, type Schedule } from '../data/schedule';
import { NO_CHANGES, openingSetup, showingOf, type HallSetup, type Showing, type ShowingChanges } from '../data/showing';
import { dateOf, findShowtime, upcomingDates, type Showtime } from '../data/showtimes';
import { useMinuteOfDay, useToday } from '../hooks';
import { bookingStore, useBooking, type Booking } from './booking';
import { useSavedHalls } from './savedHalls';

interface CinemaData {
  halls: Partial<Record<HallKey, HallSetup>>;
  showings: Record<string, ShowingChanges>;
  schedule: Schedule;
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
  addShowing(show: Showtime): void;
  /** Start a showing at another time. Its bookings stay. */
  retime(showtimeId: string, time: string): void;
  /** Take a showing out of the program, or put it back in. Everyone who booked is paid back while it is out. */
  setCancelled(showtimeId: string, cancelled: boolean): void;
  /** Put back how things were: `cinemaStore.getState()` from before a change. */
  restore(before: CinemaData): void;
}

const KEY = 'seatfirst:cinema';

const toggled = (list: readonly string[], seats: readonly string[], on: boolean) =>
  on ? [...new Set([...list, ...seats])] : list.filter((id) => !seats.includes(id));

/** What the demo cinema's staff have set. Kept in localStorage, so it reaches other windows and lasts. */
export function createCinemaStore(storage: Storage | undefined = safeLocalStorage(), now: () => number = Date.now) {
  const store = createStore<CinemaState>()((set) => {
    const hall = (key: HallKey, change: (setup: HallSetup) => HallSetup) =>
      set((s) => ({ halls: { ...s.halls, [key]: change(s.halls[key] ?? openingSetup(key)) } }));
    const showing = (id: string, change: (changes: ShowingChanges) => ShowingChanges) =>
      set((s) => ({ showings: { ...s.showings, [id]: change(s.showings[id] ?? NO_CHANGES) } }));

    const schedule = (change: (schedule: Schedule) => Schedule) => set((s) => ({ schedule: change(s.schedule) }));

    return {
      halls: {},
      showings: {},
      schedule: NO_SCHEDULE,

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
      resetHall: (hallKey) =>
        set((s) => {
          const halls = { ...s.halls };
          delete halls[hallKey];
          return { halls };
        }),
      setOffFor: (id, seats, off) => showing(id, (c) => ({ ...c, off: toggled(c.off, seats, off) })),
      move: (id, reference, seats) => showing(id, (c) => ({ ...c, moved: { ...c.moved, [reference]: [...seats] } })),
      refund: (id, reference) => showing(id, (c) => ({ ...c, refunded: toggled(c.refunded, [reference], true) })),
      addShowing: (show) => schedule((s) => ({ ...s, added: [...s.added, show] })),
      retime: (id, time) => schedule((s) => ({ ...s, times: { ...s.times, [id]: { time, at: now() } } })),
      setCancelled: (id, cancelled) => schedule((s) => ({ ...s, cancelled: toggled(s.cancelled, [id], cancelled) })),
      restore: ({ halls, showings, schedule }) => set({ halls, showings, schedule }),
    };
  });

  // Added after the store starts empty: React's first draw then matches the server's.
  store.setState(read(storage));
  store.subscribe(({ halls, showings, schedule }) => {
    try {
      storage?.setItem(KEY, JSON.stringify({ halls, showings, schedule }));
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
    return { halls: parsed.halls ?? {}, showings: parsed.showings ?? {}, schedule: { ...NO_SCHEDULE, ...parsed.schedule } };
  } catch {
    return { halls: {}, showings: {}, schedule: NO_SCHEDULE };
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

/** The keys of every hall the cinema has, imported ones last. */
export function useHallKeys(): HallKey[] {
  const saved = useSavedHalls();
  return useMemo(() => hallKeys(saved), [saved]);
}

/** Everything on the given days as the staff have it, by day and in order of time. */
export function useProgram(dates: readonly string[]): Showtime[] {
  const schedule = useCinema((s) => s.schedule);
  const saved = useSavedHalls();
  // Deleting an imported hall takes its showings with it.
  return useMemo(() => (saved ? scheduled(dates, schedule) : []), [dates, schedule, saved]);
}

const NO_DATES: string[] = [];

/** What moviegoers can still book, over the days on sale. Null in the server's first draft, which doesn't know the time. */
export function useOnSale(): Showtime[] | null {
  const today = useToday();
  const minute = useMinuteOfDay();
  const dates = useMemo(() => (today ? upcomingDates(dateOf(today)) : NO_DATES), [today]);
  const shows = useProgram(dates);
  return useMemo(() => (today && minute !== null ? shows.filter((s) => isAhead(s, today, minute)) : null), [shows, today, minute]);
}

/** One showtime as the staff have it now. `cancelled` also when its hall is no longer in this browser. */
export function useShowtime(id: string) {
  const retimed = useCinema((s) => s.schedule.times[id]);
  const added = useCinema((s) => s.schedule.added.some((a) => a.id === id));
  const cancelled = useCinema((s) => s.schedule.cancelled.includes(id));
  const saved = useSavedHalls();
  const time = retimed?.time;
  // The same object until something about it changes: a new one starts the seat picker over.
  const showtime = useMemo(() => {
    const found = findShowtime(id);
    return found && { ...found, added, time: time ?? found.time };
  }, [id, added, time]);
  const hallGone = useMemo(() => !!saved && !!showtime && !findHall(showtime.hallKey), [saved, showtime]);
  return { showtime, cancelled: cancelled || hallGone, retimedAt: retimed?.at ?? null };
}

/** A showing as it stands, kept up to date. Its hall must be there. */
export function useShowing(show: Showtime): Showing {
  const list = useMemo(() => [show], [show]);
  return useShowings(list)[0]!;
}

/** Many showings at once, in the same order. */
export function useShowings(shows: readonly Showtime[]): Showing[] {
  const halls = useCinema((s) => s.halls);
  const showings = useCinema((s) => s.showings);
  const bookings = useBooking((s) => s.bookings);
  const saved = useSavedHalls();
  return useMemo(() => {
    const list = Object.values(bookings);
    return saved && shows.map((show) => showingOf(show, halls[show.hallKey], showings[show.id], list));
  }, [shows, halls, showings, bookings, saved]);
}

/** Where a booking sits now, or that it was paid back: the cinema may have changed it since. */
export function useBookingNow(booking: Booking | undefined) {
  const changes = useCinema((s) => (booking ? s.showings[booking.showtimeId] : undefined));
  return useMemo(() => {
    if (!booking) return { seats: [], moved: false, refunded: false };
    const { hallKey } = findShowtime(booking.showtimeId) ?? {};
    const hall = hallKey ? findHall(hallKey) : undefined;
    const to = changes?.moved[booking.reference];
    const seats = to && hall ? hall.seats.filter((s) => to.includes(s.id)) : booking.seats;
    return { seats, moved: seats !== booking.seats, refunded: !!changes?.refunded.includes(booking.reference) };
  }, [booking, changes]);
}

/** A showing as it stands this moment. */
export function showingNow(show: Showtime): Showing {
  const { halls, showings } = cinemaStore.getState();
  return showingOf(show, halls[show.hallKey], showings[show.id], Object.values(bookingStore.getState().bookings));
}
