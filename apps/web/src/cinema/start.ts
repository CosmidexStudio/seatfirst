import { findMovie } from '../data/movies';
import { LATEST, OPENS, clashOf, endOf, nextFree } from '../data/schedule';
import { TURNAROUND, formatDay, formatTime, minutesOf, timeOf, type Showtime } from '../data/showtimes';

/** Text fields and lists on the staff's forms. */
export const FIELD = 'h-11 w-full rounded-lg border border-white/20 bg-stage px-3 text-screen [color-scheme:dark] focus:border-gold focus:outline-none';

interface Start {
  date: string;
  runtime: number;
  /** What else the hall shows that day. */
  others: readonly Showtime[];
  today: string;
  minute: number;
}

export interface StartCheck {
  ok: boolean;
  text: string;
  /** A start that works, when this one doesn't. */
  instead: string | null;
}

/** How long before the start a new showing goes on sale, at the least: people have to get there. */
const NOTICE = 30;

/** The first start worth suggesting that leaves time to clean, on the quarter hour if nothing is in the way. */
export function freeStart({ date, runtime, others, today, minute }: Start): string | null {
  return nextFree(others, runtime, date === today ? Math.ceil((minute + NOTICE) / 15) * 15 : 0);
}

/** Whether a film can start then, and what the staff should know about it. */
export function checkStart(time: string, start: Start): StartCheck {
  const { date, runtime, others, today, minute } = start;
  if (!/^\d{2}:\d{2}$/.test(time)) return { ok: false, text: 'Enter a start time.', instead: freeStart(start) };
  const from = minutesOf(time);
  if (date < today || (date === today && from <= minute)) return { ok: false, text: 'That time has passed.', instead: freeStart(start) };
  if (from < OPENS || from > LATEST) {
    return { ok: false, text: `Films start between ${formatTime(timeOf(OPENS))} and ${formatTime(timeOf(LATEST))}.`, instead: freeStart(start) };
  }
  const ends = `Ends at ${formatTime(timeOf(from + runtime))}.`;
  const clash = clashOf(others, from, runtime);
  if (!clash) return { ok: true, text: ends, instead: null };
  const { show, gap } = clash;
  const film = findMovie(show.movieId)!.title;
  if (gap < 0) {
    return { ok: false, text: `${film} is on from ${formatTime(show.time)} to ${formatTime(timeOf(endOf(show)))}.`, instead: nextFree(others, runtime, from) ?? freeStart(start) };
  }
  const side = minutesOf(show.time) > from ? 'before' : 'after';
  return { ok: true, text: `${ends} Only ${gap} minutes ${side} ${film}; cleaning usually takes ${TURNAROUND}.`, instead: nextFree(others, runtime, from) };
}

/** "Tomorrow", inside a sentence. */
export const dayInText = (date: string) => formatDay(date).replace(/^T/, 't');
