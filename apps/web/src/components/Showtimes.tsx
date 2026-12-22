'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  dateOf,
  formatDay,
  formatTime,
  freeSeats,
  hallFeatures,
  hallForShowtime,
  hallTitle,
  hallsByKey,
  showtimesFor,
  upcomingDates,
  type HallKey,
  type Showtime,
} from '../data/showtimes';
import { useToday } from '../hooks';
import { paths } from '../paths';
import { bookedHere, useBooking } from '../state/booking';
import { SeatPlan } from './SeatPlan';

/** A film's showings for the next few days. Which days those are depends on where the visitor is, so the browser fills them in. */
export function Showtimes({ movieId }: { movieId: string }) {
  const today = useToday();
  // Holds the space the three halls will take, so the page doesn't jump.
  if (!today) return <div className="min-h-[60rem]" aria-busy="true" />;
  return <Days movieId={movieId} dates={upcomingDates(dateOf(today))} />;
}

function Days({ movieId, dates }: { movieId: string; dates: string[] }) {
  const [date, setDate] = useState(dates[0]!);

  return (
    <>
      <div role="group" aria-label="Day" className="mt-7 flex gap-2 overflow-x-auto pb-1">
        {dates.map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={d === date}
            onClick={() => setDate(d)}
            className={`shrink-0 rounded-full px-4 py-2 text-[0.9375rem] font-medium transition-colors ${
              d === date ? 'bg-screen text-auditorium' : 'bg-white/[0.06] text-usher hover:text-screen'
            }`}
          >
            {formatDay(d)}
          </button>
        ))}
      </div>
      <Halls movieId={movieId} date={date} />
    </>
  );
}

function Halls({ movieId, date }: { movieId: string; date: string }) {
  const bookings = useBooking((s) => s.bookings);
  const shows = showtimesFor(movieId, date);
  const halls = Object.keys(hallsByKey) as HallKey[];

  return (
    <ul className="mt-10">
      {halls.map((key) => (
        <li key={key} className="grid gap-x-10 gap-y-6 border-t border-white/10 py-8 md:grid-cols-[15rem_1fr] md:py-10">
          <div>
            <h3 className="font-display text-xl font-semibold tracking-[-0.02em] text-screen">{hallTitle(key)}</h3>
            <p className="mt-1 text-[0.9375rem] text-usher">{hallFeatures[key]}</p>
          </div>
          <ul className="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-5">
            {shows
              .filter((s) => s.hallKey === key)
              .map((show) => (
                <li key={show.id}>
                  <Showing show={show} booked={bookedHere(bookings, show.id)} />
                </li>
              ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

/** One showing: its hall from above with the seats still free, and the way in. */
function Showing({ show, booked }: { show: Showtime; booked: string[] }) {
  const hall = hallForShowtime(show, booked);
  const free = freeSeats(hall);
  const nearlyFull = free / hall.seats.length < 0.2;
  return (
    <Link
      href={paths.seats(show.id)}
      aria-label={`${formatTime(show.time)}, ${free} seats free${nearlyFull ? ', nearly full' : ''}`}
      className="group block rounded-xl"
    >
      <span className="block rounded-xl bg-white/[0.035] p-3 transition-colors group-hover:bg-white/[0.08] sm:p-5">
        <SeatPlan hall={hall} className="mx-auto h-28 w-full sm:h-40" />
      </span>
      <span className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="text-lg font-semibold text-screen tabular-nums transition-colors group-hover:text-gold">{formatTime(show.time)}</span>
        <span className={`text-[0.9375rem] ${nearlyFull ? 'text-gold' : 'text-usher'}`}>{nearlyFull ? `Only ${free} left` : `${free} free`}</span>
      </span>
    </Link>
  );
}
