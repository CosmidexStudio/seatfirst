import type { HallKey } from '../data/cinemaHalls';
import type { Showtime } from '../data/showtimes';

/** What a cinema does to get its first hall on sale, in order. */
export const START_STEPS = [
  { title: 'Bring in your hall', text: 'From a floor plan, a seat list, or rows you type.' },
  { title: 'Check its prices', text: 'Charge more for the best rows, and take broken seats off sale.' },
  { title: 'Put a film in it', text: 'Choose the film and when it starts. It’s on sale at once.' },
  { title: 'See it as a moviegoer', text: 'Open its seat page and sit in a seat.' },
] as const;

export interface StartProgress {
  /** The hall it is about: one that is selling already, or else the newest. */
  hallKey: HallKey | null;
  /** Its next showing. */
  show: Showtime | null;
  /** One for each step. The last one ends the list, so it is never ticked. */
  done: readonly boolean[];
  /** The first step still to do. */
  now: number;
}

/**
 * How far the cinema has come with its own halls. `own` has the newest first, `onSale` is everything
 * people can still book, and `priced` says whether someone has set or looked at a hall's prices.
 */
export function startProgress(own: readonly HallKey[], onSale: readonly Showtime[], priced: (hallKey: HallKey) => boolean): StartProgress {
  const show = onSale.find((s) => own.includes(s.hallKey)) ?? null;
  const hallKey = show?.hallKey ?? own[0] ?? null;
  const done = [hallKey !== null, hallKey !== null && priced(hallKey), show !== null, false];
  return { hallKey, show, done, now: done.indexOf(false) };
}
