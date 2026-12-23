import { createRng, hashString, type Hall, type HallParams } from '@seatfirst/seat-picker/core';
import { grandHallParams, hallLabels, premiumHallParams, stadiumHallParams } from './halls';
import { findMovie, movies, type Movie } from './movies';

/** The three halls by the short key used in showtime ids. */
export const hallsByKey = {
  stadium: stadiumHallParams,
  recliners: premiumHallParams,
  grand: grandHallParams,
} as const satisfies Record<string, HallParams>;

export type HallKey = keyof typeof hallsByKey;
export const HALL_KEYS = Object.keys(hallsByKey) as HallKey[];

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

/** Between two films in a hall: trailers before, cleaning after. */
const TURNAROUND = 30;
/** The last film of the day starts by a quarter past ten. */
const LAST_START = 22 * 60 + 15;

/** Minutes since midnight, for a "19:30" time. */
export function minutesOf(time: string): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
}

const programs = new Map<string, Showtime[]>();

/**
 * Everything the cinema shows on one date, hall by hall and in order of time: one film after
 * another in each hall, never two at once. The same every time for the same day.
 */
export function program(date: string): Showtime[] {
  const known = programs.get(date);
  if (known) return known;
  const rng = createRng(hashString(`program|${date}`));
  const order = [...movies];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const shows: Showtime[] = [];
  HALL_KEYS.forEach((hallKey, h) => {
    // The halls start their round of films two apart, so the same film isn't on twice at once.
    let next = h * 2;
    let start = 10 * 60 + 45 + 5 * Math.floor(rng() * 10);
    while (start <= LAST_START) {
      const movie = order[next++ % order.length]!;
      const time = `${String(Math.floor(start / 60)).padStart(2, '0')}:${String(start % 60).padStart(2, '0')}`;
      shows.push({ id: showtimeId(movie.id, date, hallKey, time), movieId: movie.id, date, time, hallKey });
      start = Math.ceil((start + movie.runtime + TURNAROUND) / 5) * 5;
    }
  });
  if (programs.size >= 100) programs.clear();
  programs.set(date, shows);
  return shows;
}

/** A movie's showtimes on one date. */
export function showtimesFor(movieId: string, date: string): Showtime[] {
  return program(date).filter((s) => s.movieId === movieId);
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

/** A hall's first showing today: a quick way into it. */
export function firstShowtime(hallKey: HallKey = 'stadium', now = new Date()): Showtime {
  return program(isoDate(now)).find((s) => s.hallKey === hallKey)!;
}
