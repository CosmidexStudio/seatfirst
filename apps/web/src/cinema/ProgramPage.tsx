'use client';

import Link from 'next/link';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { SeatPlan } from '../components/SeatPlan';
import { findMovie } from '../data/movies';
import type { Showing } from '../data/showing';
import { hallLabel, hallTitle, type HallKey } from '../data/cinemaHalls';
import { endOf } from '../data/schedule';
import { dateOf, findShowtime, formatDay, formatTime, minutesOf, upcomingDates, type Showtime } from '../data/showtimes';
import { describeSeats, formatDollars } from '../format';
import { CodeSample } from '../home/CodeSample';
import { useMinuteOfDay, useToday } from '../hooks';
import { paths } from '../paths';
import { cinemaStore, useCinema, useHallKeys, useProgram, useShowings } from '../state/cinema';
import { setStartClosed, useStarted } from '../state/started';
import { AddShowing } from './AddShowing';
import { noticesFor } from './attention';
import { GettingStarted } from './GettingStarted';
import { CinemaShell, DoneLine, type Done } from './parts';
import { dayInText } from './start';

/** The staff's first page: a day's showings hall by hall, what needs them, and everyone who booked. */
export function ProgramPage({ addTo }: { addTo?: HallKey }) {
  const today = useToday();
  return (
    <CinemaShell>
      {today ? <Program today={today} addTo={addTo} /> : <div className="min-h-[70rem]" aria-busy="true" />}
      <OnYourSite />
    </CinemaShell>
  );
}

function Program({ today, addTo }: { today: string; addTo?: HallKey }) {
  const minute = useMinuteOfDay() ?? 0;
  const dates = useMemo(() => upcomingDates(dateOf(today)), [today]);
  const [date, setDate] = useState(today);
  const [adding, setAdding] = useState<{ hallKey?: HallKey } | null>(addTo ? { hallKey: addTo } : null);
  const [done, setDone] = useState<Done | null>(null);
  const keys = useHallKeys();
  const shows = useProgram(dates);
  const showings = useShowings(shows);
  const setups = useCinema((s) => s.halls);
  const notices = useMemo(() => noticesFor(keys, shows, showings, setups, today, minute), [keys, shows, showings, setups, today, minute]);

  const day = shows.map((show, i) => ({ show, showing: showings[i]! })).filter(({ show }) => show.date === date);
  const sold = day.reduce((sum, d) => sum + d.showing.sold, 0);
  const seats = day.reduce((sum, d) => sum + d.showing.hall.seats.length, 0);
  const takings = day.reduce((sum, d) => sum + d.showing.takings, 0);

  const addButton = useRef<HTMLButtonElement>(null);
  const closeForm = () => {
    setAdding(null);
    addButton.current?.focus();
    // Reloading shouldn't open the form again.
    if (addTo) window.history.replaceState(null, '', paths.cinema());
  };
  const add = (show: Showtime) => {
    const before = cinemaStore.getState();
    before.addShowing(show);
    closeForm();
    setDone({
      text: `${findMovie(show.movieId)!.title} is on sale: ${dayInText(show.date)} at ${formatTime(show.time)}, ${hallTitle(show.hallKey)}.`,
      undo: () => cinemaStore.getState().restore(before),
    });
  };

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-6">
        <div>
          <h1 tabIndex={-1} className="font-display text-6xl leading-[0.9] font-extrabold text-screen outline-none sm:text-7xl">
            {formatDay(date)}
          </h1>
          <p className="mt-4 text-lg text-usher">
            <span className="font-semibold text-screen">{formatDollars(takings)}</span> from {sold.toLocaleString('en-US')} of{' '}
            {seats.toLocaleString('en-US')} seats, across {day.length} {day.length === 1 ? 'showing' : 'showings'}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div role="group" aria-label="Day" className="flex gap-2">
            {dates.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={d === date}
                onClick={() => setDate(d)}
                className={`rounded-full px-4 py-2 text-[0.9375rem] font-medium transition-colors ${d === date ? 'bg-screen text-auditorium' : 'bg-white/[0.06] text-usher hover:text-screen'}`}
              >
                {formatDay(d)}
              </button>
            ))}
          </div>
          <button ref={addButton} type="button" onClick={() => (adding ? closeForm() : setAdding({}))} aria-expanded={!!adding} className="btn btn-primary btn-sm">
            Add a showing
          </button>
        </div>
      </div>

      {adding ? (
        <AddShowing
          key={adding.hallKey ?? ''}
          date={date}
          shows={day.map((d) => d.show)}
          hallKeys={keys}
          hallKey={adding.hallKey}
          today={today}
          minute={minute}
          onAdd={add}
          onClose={closeForm}
        />
      ) : (
        <>
          <div className={done ? 'mt-8' : 'flow-root'}>
            <DoneLine done={done} onUndone={() => setDone(null)} />
          </div>
          <GettingStarted hallKeys={keys} shows={shows} today={today} minute={minute} onAdd={(hallKey) => setAdding({ hallKey })} />
        </>
      )}

      <Board key={date} keys={keys} day={day} minute={date === today ? minute : null} onAdd={(hallKey) => setAdding({ hallKey })} />
      <Cancelled date={date} />

      <div className="mt-16 grid gap-x-16 gap-y-14 lg:grid-cols-[1.25fr_1fr]">
        <section aria-labelledby="look-title">
          <h2 id="look-title" className="heading">
            Worth a look
          </h2>
          {notices.length === 0 ? (
            <p className="mt-5 text-usher">Nothing needs you right now.</p>
          ) : (
            <ul className="mt-4">
              {notices.map((n) => (
                <li key={n.id} className="border-b border-white/10 last:border-0">
                  <Link href={n.href} className="group block py-3.5">
                    <span className={`font-semibold transition-colors group-hover:text-gold ${n.urgent ? 'text-velvet' : 'text-screen'}`}>{n.title}</span>
                    <span className="mt-0.5 block text-[0.9375rem] text-usher">{n.detail}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <FindBooking shows={shows} showings={showings} />
      </div>
    </>
  );
}

type Day = { show: Showtime; showing: Showing }[];

const hourLabel = (hour: number) => formatTime(`${String(hour % 24).padStart(2, '0')}:00`).replace(':00', '');

/** The day as a timetable: a row for each hall, a showing as wide as its film is long, its seats lit as they sell. */
function Board({ keys, day, minute, onAdd }: { keys: readonly HallKey[]; day: Day; minute: number | null; onAdd: (hallKey: HallKey) => void }) {
  // The day as it usually runs, stretched by anything earlier or later.
  const from = Math.floor(Math.min(11 * 60, ...day.map((d) => minutesOf(d.show.time))) / 60);
  const to = Math.ceil(Math.max(23 * 60, ...day.map((d) => endOf(d.show))) / 60);
  const place = (m: number) => `${(((m - from * 60) / ((to - from) * 60)) * 100).toFixed(3)}%`;
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const over = (show: Showtime) => minute !== null && endOf(show) < minute;

  // Where the timetable doesn't fit, start at what's on now.
  const scroller = useRef<HTMLDivElement>(null);
  const start = useRef(minute === null ? 0 : (minute - from * 60) / ((to - from) * 60));
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = start.current * el.scrollWidth - el.clientWidth / 3;
  }, []);
  const nowShown = minute !== null && minute >= from * 60 && minute <= to * 60;

  return (
    <section aria-label="Showings by hall" className="mt-10">
      <p className="mb-6 text-usher">Lit seats are sold. Open a showing to see who sits where, or to move, refund or cancel.</p>
      {/* Wide screens: the timetable. It scrolls sideways where it doesn't fit. */}
      <div ref={scroller} className="hidden overflow-x-auto pb-2 [scrollbar-width:thin] md:block">
        <div className="min-w-[70rem]">
          <div className="ml-28 text-sm text-usher" aria-hidden="true">
            <div className="relative h-7">
              {hours.map((h) => (
                <span key={h} className="absolute tabular-nums" style={{ left: place(h * 60) }}>
                  {hourLabel(h)}
                </span>
              ))}
            </div>
          </div>
          <div className="relative">
            {nowShown && (
              <div className="pointer-events-none absolute inset-y-0 right-0 left-28" aria-hidden="true">
                <div className="absolute inset-y-0 w-px bg-gold" style={{ left: place(minute) }}>
                  <span className="absolute -top-1 -left-1 size-2.25 rounded-full bg-gold" />
                </div>
              </div>
            )}
            {keys.map((key) => (
              <div key={key} className="flex border-t border-white/10">
                <h2 className="sticky left-0 z-10 w-28 shrink-0 bg-auditorium pt-5 pr-3 leading-snug font-semibold text-screen">
                  <span className="line-clamp-4 break-words">{hallLabel(key)}</span>
                </h2>
                {!day.some((d) => d.show.hallKey === key) && (
                  <p className="flex h-24 flex-1 items-center gap-2 text-usher">
                    Nothing on.
                    <button type="button" onClick={() => onAdd(key)} className="rounded font-medium text-gold hover:text-gold-light">
                      Add a showing<span className="sr-only"> in {hallTitle(key)}</span>
                    </button>
                  </p>
                )}
                <ul className={day.some((d) => d.show.hallKey === key) ? 'relative h-[11.5rem] flex-1' : 'hidden'}>
                  {day
                    .filter((d) => d.show.hallKey === key)
                    .map(({ show, showing }) => (
                      <li
                        key={show.id}
                        className="absolute inset-y-2.5"
                        style={{ left: place(minutesOf(show.time)), width: `calc(${place(endOf(show))} - ${place(minutesOf(show.time))})` }}
                      >
                        <Block show={show} showing={showing} minute={minute} />
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Phones: the same showings in order of time, those that are over last. */}
      <ul className="md:hidden">
        {[...day]
          .sort((a, b) => Number(over(a.show)) - Number(over(b.show)) || a.show.time.localeCompare(b.show.time))
          .map(({ show, showing }) => (
            <li key={show.id} className="border-t border-white/10">
              <Link href={paths.cinemaShowing(show.id)} className={`flex items-center gap-4 py-3.5 ${over(show) ? 'opacity-55' : ''}`}>
                <SeatPlan hall={showing.hall} sales className="h-16 w-20 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-screen">{findMovie(show.movieId)!.title}</span>
                  <span className="block text-sm text-usher">
                    {formatTime(show.time)}, {hallLabel(show.hallKey)}
                  </span>
                </span>
                <Sold showing={showing} />
              </Link>
            </li>
          ))}
        {keys
          .filter((key) => !day.some((d) => d.show.hallKey === key))
          .map((key) => (
            <li key={key} className="border-t border-white/10 py-3.5">
              <span className="block font-semibold break-words text-screen">{hallLabel(key)}</span>
              <span className="text-sm text-usher">
                Nothing on.{' '}
                <button type="button" onClick={() => onAdd(key)} className="rounded py-1.5 font-medium text-gold hover:text-gold-light">
                  Add a showing<span className="sr-only"> in {hallTitle(key)}</span>
                </button>
              </span>
            </li>
          ))}
      </ul>
    </section>
  );
}

/** Showings taken out of the day: still there to put back. */
function Cancelled({ date }: { date: string }) {
  const ids = useCinema((s) => s.schedule.cancelled);
  const shows = ids.flatMap((id) => findShowtime(id) ?? []).filter((s) => s.date === date);
  if (shows.length === 0) return null;
  return (
    <p className="mt-5 text-[0.9375rem] text-usher">
      Cancelled:{' '}
      {shows.map((s, i) => (
        <span key={s.id}>
          {i > 0 && ', '}
          <Link href={paths.cinemaShowing(s.id)} className="rounded font-medium text-gold hover:text-gold-light">
            {s.movie.title}
          </Link>{' '}
          in {hallLabel(s.hallKey)}
        </span>
      ))}
      .
    </p>
  );
}

function Sold({ showing }: { showing: Showing }) {
  return (
    <span className="text-sm text-usher tabular-nums">
      <span className="font-semibold text-screen">{showing.sold}</span>/{showing.hall.seats.length}
      <span className="sr-only"> seats sold</span>
    </span>
  );
}

function Block({ show, showing, minute }: { show: Showtime; showing: Showing; minute: number | null }) {
  const over = minute !== null && endOf(show) < minute;
  const running = minute !== null && !over && minutesOf(show.time) <= minute;
  return (
    <Link
      href={paths.cinemaShowing(show.id)}
      className={`flex h-full flex-col rounded-lg p-2.5 transition-colors hover:bg-[#2c2523] ${running ? 'bg-[#231d1c]' : 'bg-[#141010]'} ${over ? 'opacity-50 hover:opacity-100' : ''}`}
    >
      <span className="truncate text-sm font-semibold text-screen">{findMovie(show.movieId)!.title}</span>
      <SeatPlan hall={showing.hall} sales className="my-1.5 min-h-0 w-full flex-1" />
      <span className="flex items-baseline justify-between gap-2">
        {/* The scale above says whether it's morning or evening. */}
        <span className="text-sm whitespace-nowrap text-usher tabular-nums">
          {running ? 'On now' : formatTime(show.time).slice(0, -3)}
          {!running && <span className="sr-only">{formatTime(show.time).slice(-3)}</span>}
        </span>
        <Sold showing={showing} />
      </span>
    </Link>
  );
}

const MOST_FOUND = 6;

function FindBooking({ shows, showings }: { shows: readonly Showtime[]; showings: readonly Showing[] }) {
  const id = useId();
  const [text, setText] = useState('');
  const query = text.trim().toLowerCase();
  const found = useMemo(() => {
    if (query.length < 2) return [];
    return showings
      .flatMap(({ sales, hall }, i) =>
        sales.filter((s) => s.name.toLowerCase().includes(query) || s.reference.toLowerCase().includes(query)).map((sale) => ({ sale, show: shows[i]!, hall })),
      )
      .sort((a, b) => `${a.show.date}${a.show.time}`.localeCompare(`${b.show.date}${b.show.time}`));
  }, [query, shows, showings]);

  return (
    <section aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="heading">
        Find a booking
      </h2>
      <label htmlFor={id} className="mt-4 block text-usher">
        A name or a booking code, from any of the three days
      </label>
      <input
        id={id}
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Rossi, or SF-7KQ2MF"
        autoComplete="off"
        spellCheck={false}
        className="mt-3 h-12 w-full rounded-lg border border-white/20 bg-stage px-4 text-screen placeholder:text-usher/70 focus:border-gold focus:outline-none"
      />
      <p role="status" className="mt-3 text-sm text-usher">
        {query.length >= 2 && (found.length === 0 ? 'No booking matches that.' : found.length > MOST_FOUND ? `${found.length} bookings match. Type more to narrow them down.` : '')}
      </p>
      <ul>
        {found.slice(0, MOST_FOUND).map(({ sale, show, hall }) => (
          <li key={sale.reference} className="border-b border-white/10 last:border-0">
            <Link href={paths.cinemaShowing(show.id, sale.reference)} className="group block py-3">
              <span className="flex justify-between gap-4">
                <span className="font-semibold text-screen transition-colors group-hover:text-gold">{sale.name}</span>
                <span className="text-sm text-usher tabular-nums">{sale.reference}</span>
              </span>
              <span className="mt-0.5 block text-[0.9375rem] text-usher">
                {formatDay(show.date)} at {formatTime(show.time)}, {findMovie(show.movieId)!.title}. {describeSeats(hall.seats.filter((s) => sale.seats.includes(s.id)))}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The last thing a cinema does: its own website, with our seat picker on it. */
function OnYourSite() {
  const closed = useStarted((s) => s.closed);
  return (
    <section aria-labelledby="site-title" className="mt-28 border-t border-white/10 pt-16 md:mt-36 md:pt-20">
      <div className="grid gap-x-20 gap-y-10 lg:grid-cols-[1fr_1.05fr] lg:items-center">
        <div>
          <h2 id="site-title" className="font-display text-5xl leading-[0.9] font-extrabold text-screen sm:text-6xl">
            Put it on your website
          </h2>
          <p className="mt-5 max-w-[48ch] text-lg leading-relaxed text-usher">
            One component goes on the seat page you already have. It shows your hall, and hands the seats people choose to your own checkout.
          </p>
          <p className="mt-4 max-w-[48ch] text-lg leading-relaxed text-usher">
            On the night, Find my seat on their ticket leads people from your door to their row. Say which door that is when you set up a hall’s room.
          </p>
          {closed && (
            <button
              type="button"
              onClick={() => {
                setStartClosed(false);
                window.scrollTo({ top: 0 });
              }}
              className="mt-6 rounded font-medium text-gold hover:text-gold-light"
            >
              Show the steps to get a hall on sale
            </button>
          )}
        </div>
        <CodeSample />
      </div>
    </section>
  );
}
