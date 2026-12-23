'use client';

import { useId, useState, type FormEvent } from 'react';
import { hallTitle, type HallKey } from '../data/cinemaHalls';
import { findMovie, movies } from '../data/movies';
import { newShowing } from '../data/schedule';
import type { Showtime } from '../data/showtimes';
import { formatRuntime } from '../format';
import { cinemaStore } from '../state/cinema';
import { FIELD, checkStart, dayInText, freeStart } from './start';
import { StartField } from './StartField';

interface AddShowingProps {
  date: string;
  /** Everything on that day. */
  shows: readonly Showtime[];
  hallKeys: readonly HallKey[];
  /** The hall to start with. */
  hallKey?: HallKey;
  today: string;
  minute: number;
  onAdd: (show: Showtime) => void;
  onClose: () => void;
}

/** Put a film in a hall. The start follows the hall's next free time until someone sets it. */
export function AddShowing({ date, shows, hallKeys, hallKey: first, today, minute, onAdd, onClose }: AddShowingProps) {
  const id = useId();
  const [movieId, setMovieId] = useState(movies[0]!.id);
  const [picked, setHall] = useState(first && hallKeys.includes(first) ? first : hallKeys.at(-1)!);
  const hallKey = hallKeys.includes(picked) ? picked : hallKeys[0]!;
  const [typed, setTyped] = useState<string | null>(null);

  const { runtime } = findMovie(movieId)!;
  const start = { date, runtime, others: shows.filter((s) => s.hallKey === hallKey), today, minute };
  const free = freeStart(start);
  const time = typed ?? free ?? '';
  const check = typed === null && !free ? { ok: false, text: `No room left in this hall ${dayInText(date)}. Try another hall or day.`, instead: null } : checkStart(time, start);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!check.ok) return;
    onAdd(newShowing(movieId, date, hallKey, time, cinemaStore.getState().schedule));
  };

  return (
    <form onSubmit={submit} aria-labelledby={`${id}-title`} className="mt-8 rounded-xl bg-[#141010] p-5 sm:p-7" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <h2 id={`${id}-title`} className="text-2xl leading-tight font-semibold text-screen">
        Add a showing {/^\w+, /.test(dayInText(date)) ? `on ${dayInText(date)}` : dayInText(date)}
      </h2>
      <div className="mt-5 grid gap-x-6 gap-y-5 md:grid-cols-3">
        <div>
          <label htmlFor={`${id}-film`} className="text-usher">
            Film
          </label>
          <select id={`${id}-film`} autoFocus value={movieId} onChange={(e) => setMovieId(e.target.value)} className={`${FIELD} mt-2`}>
            {movies.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}, {formatRuntime(m.runtime)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-hall`} className="text-usher">
            Hall
          </label>
          <select id={`${id}-hall`} value={hallKey} onChange={(e) => setHall(e.target.value)} className={`${FIELD} mt-2`}>
            {hallKeys.map((key) => (
              <option key={key} value={key}>
                {hallTitle(key)}
              </option>
            ))}
          </select>
        </div>
        <StartField time={time} check={check} onTime={setTyped} />
      </div>
      <p className="mt-5 text-[0.9375rem] text-usher">People can book it as soon as you add it, at the prices set for the hall.</p>
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="submit" disabled={!check.ok} className="btn btn-primary btn-sm">
          Add showing
        </button>
        <button type="button" onClick={onClose} className="btn btn-secondary btn-sm">
          Cancel
        </button>
      </div>
    </form>
  );
}
