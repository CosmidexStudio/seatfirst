'use client';

import Link from 'next/link';
import { useState } from 'react';
import { movies, type Movie } from '../data/movies';
import { hallLabel } from '../data/cinemaHalls';
import { formatDay, formatTime } from '../data/showtimes';
import { formatRuntime } from '../format';
import { useToday } from '../hooks';
import { paths } from '../paths';
import { useOnSale } from '../state/cinema';
import { CinemaScreen } from './CinemaScreen';
import { FilmStill } from './FilmStill';

/** The demo cinema's opening: sit in the hall, and see what's on by putting it on the screen. */
export function NowShowing() {
  const [current, setCurrent] = useState(0);
  const film = movies[current]!;

  return (
    <section aria-labelledby="demo-title" className="relative flex h-dvh min-h-[44rem] flex-col justify-end overflow-hidden bg-auditorium md:min-h-[38rem]">
      <CinemaScreen films={movies} current={current} />
      {/* Shade behind the words, so they read over any seat. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[58%] bg-[linear-gradient(to_top,var(--color-auditorium)_18%,rgb(7_5_5/0.8)_50%,rgb(7_5_5/0.45)_72%,transparent)] md:h-[44%]" aria-hidden="true" />

      <div className="relative mx-auto w-full max-w-[96rem] pb-6 sm:pb-8">
        <div className="flex flex-col gap-x-16 gap-y-5 px-5 sm:px-10 lg:flex-row lg:items-end lg:justify-between">
          <div className="lg:shrink-0">
            <h1 id="demo-title" tabIndex={-1} className="text-[0.9375rem] font-medium text-usher outline-none">
              Now showing at Lumen Picture House
            </h1>
            <div aria-live="polite">
              {/* The title is on the cinema screen itself. */}
              <h2 className="sr-only">{film.title}</h2>
              <p className="mt-1.5 text-lg leading-snug font-medium text-screen sm:text-[1.375rem]">{film.tagline}</p>
              <p className="mt-1.5 text-[0.9375rem] text-usher">
                {film.genres.join(' and ')}, {formatRuntime(film.runtime)}, rated {film.certificate}
              </p>
            </div>
          </div>
          <TodaysTimes film={film} />
        </div>

        <ul
          className="mt-6 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:scroll-px-10 sm:gap-4 sm:px-10 lg:mt-7 lg:grid lg:grid-cols-6 lg:overflow-visible"
          aria-label="Films"
        >
          {movies.map((movie, i) => (
            <li key={movie.id} className="w-40 shrink-0 snap-start sm:w-48 lg:w-auto">
              <button type="button" aria-pressed={i === current} onClick={() => setCurrent(i)} className="group block w-full rounded-md py-1 text-left">
                <FilmStill
                  movie={movie}
                  titled={false}
                  className={`rounded-md transition-[opacity,box-shadow] duration-300 ${i === current ? 'shadow-[0_0_0_2px_var(--color-auditorium),0_0_0_4px_var(--color-gold)]' : 'opacity-55 group-hover:opacity-90'}`}
                />
                <span className={`mt-2.5 block truncate text-sm font-medium transition-colors ${i === current ? 'text-screen' : 'text-usher group-hover:text-screen'}`}>
                  {movie.title}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** As many times as fit in one row beside the film's facts; the rest are on its page. */
const MOST_TIMES = 6;

/** The chosen film's next showings, today's or else the next day's that has any, each straight into its hall. */
function TodaysTimes({ film }: { film: Movie }) {
  const today = useToday();
  const onSale = useOnSale()?.filter((s) => s.movieId === film.id);
  const date = onSale?.[0]?.date;
  const shows = onSale?.filter((s) => s.date === date) ?? [];
  return (
    <div className="lg:text-right">
      {date && date !== today && <p className="mb-2 text-[0.9375rem] text-usher">No more today. {formatDay(date)}:</p>}
      {onSale?.length === 0 && <p className="mb-2 text-[0.9375rem] text-usher">No showings planned right now.</p>}
      <ul className="-mx-5 flex min-h-[3.25rem] gap-2 overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 lg:justify-end" aria-label={`Showings of ${film.title}`}>
        {shows.slice(0, MOST_TIMES).map((show) => (
          <li key={show.id} className="shrink-0">
            <Link
              href={paths.seats(show.id)}
              className="block rounded-lg bg-white/[0.08] px-3.5 py-2 text-left leading-tight backdrop-blur-md transition-colors hover:bg-gold hover:text-gold-ink"
            >
              <span className="block font-semibold tabular-nums">{formatTime(show.time)}</span>
              <span className="block text-xs opacity-70">{hallLabel(show.hallKey)}</span>
            </Link>
          </li>
        ))}
        {shows.length > MOST_TIMES && (
          <li className="shrink-0">
            <Link href={paths.movie(film.id)} className="grid h-full place-items-center rounded-lg px-3.5 font-semibold text-usher transition-colors hover:text-screen">
              {shows.length - MOST_TIMES} more
            </Link>
          </li>
        )}
      </ul>
      <Link href={paths.movie(film.id)} className="mt-3 inline-block rounded text-[0.9375rem] font-medium text-gold hover:text-gold-light">
        About the film, and more days
      </Link>
    </div>
  );
}
