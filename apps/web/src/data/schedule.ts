import { findHall, type HallKey } from './cinemaHalls';
import { findMovie } from './movies';
import { TURNAROUND, isoDate, minutesOf, program, showtimeId, timeOf, type Showtime } from './showtimes';

/** What staff have changed in the program. */
export interface Schedule {
  added: Showtime[];
  /** New starts, by showtime id, and when they were set. The id stays, so bookings and links do too. */
  times: Record<string, { time: string; at: number }>;
  cancelled: string[];
}

export const NO_SCHEDULE: Schedule = { added: [], times: {}, cancelled: [] };

/** The earliest and latest a film can start, in minutes since midnight. */
export const OPENS = 8 * 60;
export const LATEST = 23 * 60 + 30;

/** When a showing's film ends, in minutes since midnight (past 24 × 60 after midnight). */
export const endOf = (show: Pick<Showtime, 'movieId' | 'time'>) => minutesOf(show.time) + findMovie(show.movieId)!.runtime;

/** Everything on the given days as the staff have it, by day and in order of time. */
export function scheduled(dates: readonly string[], { added, times, cancelled }: Schedule): Showtime[] {
  return dates.flatMap((date) =>
    [...program(date), ...added.filter((s) => s.date === date && findHall(s.hallKey))]
      .filter((s) => !cancelled.includes(s.id))
      .map((s) => (times[s.id] ? { ...s, time: times[s.id]!.time } : s))
      .sort((a, b) => a.time.localeCompare(b.time)),
  );
}

/** Whether a showing has yet to start. */
export function isAhead(show: Pick<Showtime, 'date' | 'time'>, today: string, minute: number): boolean {
  return show.date > today || (show.date === today && minutesOf(show.time) > minute);
}

/** The same, right now. */
export function hasStarted(show: Pick<Showtime, 'date' | 'time'>, now = new Date()): boolean {
  return !isAhead(show, isoDate(now), now.getHours() * 60 + now.getMinutes());
}

/** What stands in the way of a film in a hall: one that is on at the same time, or too close to clean between. */
export interface Clash {
  show: Showtime;
  /** Minutes between the two; below zero they overlap. */
  gap: number;
}

/** The worst clash for a film starting at `start` among a hall's other showings that day. */
export function clashOf(others: readonly Showtime[], start: number, runtime: number): Clash | null {
  let worst: Clash | null = null;
  for (const show of others) {
    const gap = Math.max(minutesOf(show.time) - (start + runtime), start - endOf(show));
    if (gap < TURNAROUND && (!worst || gap < worst.gap)) worst = { show, gap };
  }
  return worst;
}

/** The first start from `from` on that leaves time to clean before and after; null if the day is full. */
export function nextFree(others: readonly Showtime[], runtime: number, from: number): string | null {
  for (let start = Math.ceil(Math.max(from, OPENS) / 5) * 5; start <= LATEST; start += 5) {
    if (!clashOf(others, start, runtime)) return timeOf(start);
  }
  return null;
}

/** A showing to add, with an id nothing else has: a cancelled one keeps its own. */
export function newShowing(movieId: string, date: string, hallKey: HallKey, time: string, schedule: Schedule): Showtime {
  const taken = new Set([...program(date), ...schedule.added].map((s) => s.id));
  const base = showtimeId(movieId, date, hallKey, time);
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return { id, movieId, date, time, hallKey, added: true };
}

