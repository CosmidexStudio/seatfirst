import { createRng, generateHall, hashString, type Hall, type HallParams } from '@seatfirst/seat-picker/core';
import { grandHallParams, hallLabels, premiumHallParams, stadiumHallParams } from './halls';
import { findMovie, movies, type Movie } from './movies';

/** The three halls by the short key used in showtime ids. */
export const hallsByKey = {
  stadium: stadiumHallParams,
  recliners: premiumHallParams,
  grand: grandHallParams,
} as const satisfies Record<string, HallParams>;

export type HallKey = keyof typeof hallsByKey;
const HALL_KEYS = Object.keys(hallsByKey) as HallKey[];

export interface Showtime {
  /** "<movie>--<yyyy-mm-dd>--<hall key>--<hhmm>", readable and parseable. */
  id: string;
  movieId: string;
  /** Local date, yyyy-mm-dd. */
  date: string;
  /** 24-hour time, "19:30". */
  time: string;
  hallKey: HallKey;
}

/** How many days ahead the demo shows. */
export const DAYS_AHEAD = 3;

const SLOTS = ['11:15', '13:40', '16:20', '18:45', '20:10', '21:30', '22:45'];

/** yyyy-mm-dd in local time. */
export function isoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Today and the next few days, as yyyy-mm-dd. */
export function upcomingDates(now = new Date(), days = DAYS_AHEAD): string[] {
  return Array.from({ length: days }, (_, i) => isoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i)));
}

export function showtimeId(movieId: string, date: string, hallKey: HallKey, time: string): string {
  return `${movieId}--${date}--${hallKey}--${time.replace(':', '')}`;
}

/** A movie's showtimes on one date: one to three a hall, the same every time for the same day. */
export function showtimesFor(movieId: string, date: string): Showtime[] {
  return HALL_KEYS.flatMap((hallKey) => {
    const rng = createRng(hashString(`${movieId}|${date}|${hallKey}`));
    const count = 1 + Math.floor(rng() * 3);
    const picked = new Set<string>();
    while (picked.size < count) picked.add(SLOTS[Math.floor(rng() * SLOTS.length)]!);
    return [...picked]
      .sort()
      .map((time) => ({ id: showtimeId(movieId, date, hallKey, time), movieId, date, time, hallKey }));
  });
}

/** Reads a showtime id back. Any date parses, so an old shared link still opens. */
export function findShowtime(id: string): (Showtime & { movie: Movie }) | undefined {
  const match = /^([a-z0-9-]+)--(\d{4}-\d{2}-\d{2})--([a-z]+)--(\d{2})(\d{2})$/.exec(id);
  if (!match) return undefined;
  const [, movieId, date, hallKey, hh, mm] = match as unknown as [string, string, string, string, string, string];
  const movie = findMovie(movieId);
  if (!movie || !(hallKey in hallsByKey)) return undefined;
  return { id, movieId, date, time: `${hh}:${mm}`, hallKey: hallKey as HallKey, movie };
}

const hallCache = new Map<string, Hall>();

/**
 * The hall for one showtime: the same layout, with its own bookings (some
 * shows are busier than others). Seats booked in this browser are added on top.
 */
export function hallForShowtime(showtime: Showtime, bookedHere: readonly string[] = []): Hall {
  let base = hallCache.get(showtime.id);
  if (!base) {
    const params = hallsByKey[showtime.hallKey];
    const seed = hashString(showtime.id);
    // Evenings fill up more than mornings.
    const hour = Number(showtime.time.slice(0, 2));
    const busy = 0.22 + (hour >= 18 ? 0.25 : 0.08) + createRng(seed)() * 0.2;
    base = generateHall({ ...params, seed, bookedRatio: Math.min(0.7, busy) });
    // Any date makes a valid showing, so a long-running server would otherwise keep collecting them.
    if (hallCache.size >= 100) hallCache.clear();
    hallCache.set(showtime.id, base);
  }
  if (bookedHere.length === 0) return base;
  const booked = new Set(bookedHere);
  return { ...base, seats: base.seats.map((s) => (booked.has(s.id) ? { ...s, status: 'booked' as const } : s)) };
}

export function freeSeats(hall: Hall): number {
  return hall.seats.filter((s) => s.status === 'available').length;
}

/** The hall's display name and number, e.g. "Hall 2, Premium Recliners". */
export function hallTitle(hallKey: HallKey): string {
  const params = hallsByKey[hallKey];
  return `Hall ${hallLabels[params.id]?.number ?? 1}, ${params.name}`;
}

/** "Hall 2, Recliners", where there is little room. */
export function hallLabel(hallKey: HallKey): string {
  const { number, short } = hallLabels[hallsByKey[hallKey].id]!;
  return `Hall ${number}, ${short}`;
}

/** What sets each hall apart, in a few words. */
export const hallFeatures: Record<HallKey, string> = {
  stadium: 'Stadium seating, 5.1 sound',
  recliners: 'Recliners and couches, curved screen, 7.1 sound',
  grand: 'Largest screen, 7.1 sound',
};

const timeFormat = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const dayFormat = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const longDayFormat = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

const toDate = (date: string, time = '00:00') => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const [hh, mm] = time.split(':').map(Number) as [number, number];
  return new Date(y, m - 1, d, hh, mm);
};

/** "7:30 PM" */
export function formatTime(time: string): string {
  return timeFormat.format(toDate('2000-01-01', time));
}

/** The start of a yyyy-mm-dd day, local time. */
export const dateOf = (date: string) => toDate(date);

/** "Today", "Tomorrow" or "Sat, Dec 21". With `now` null (unknown yet), always the date. */
export function formatDay(date: string, now: Date | null = new Date()): string {
  if (now) {
    const [today, tomorrow] = upcomingDates(now, 2);
    if (date === today) return 'Today';
    if (date === tomorrow) return 'Tomorrow';
  }
  return dayFormat.format(toDate(date));
}

/** "Saturday, December 21" */
export function formatLongDay(date: string): string {
  return longDayFormat.format(toDate(date));
}

/** Every movie's first showtime today in the given hall: a quick way into a hall. */
export function firstShowtime(hallKey: HallKey = 'stadium', now = new Date()): Showtime {
  const [today] = upcomingDates(now, 1) as [string];
  for (const movie of movies) {
    const found = showtimesFor(movie.id, today).find((s) => s.hallKey === hallKey);
    if (found) return found;
  }
  return showtimesFor(movies[0]!.id, today)[0]!;
}
