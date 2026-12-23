'use client';

import Link from 'next/link';
import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import type { Hall, Seat } from '@seatfirst/seat-picker/core';
import { emptyHall, findHall, hallTitle, isSample, type HallKey } from '../data/cinemaHalls';
import { HISTORY_DAYS, salesHistory } from '../data/sales';
import { isAhead } from '../data/schedule';
import { NO_CHANGES, hallAsSet, openingSetup, priceBands, rehouse, rowSales, showingOf, underpriced } from '../data/showing';
import { dateOf, formatDay, formatTime, upcomingDates } from '../data/showtimes';
import { findMovie } from '../data/movies';
import { describeSeats, formatDollars, formatMoney } from '../format';
import { useMinuteOfDay, usePageTitle, useToday } from '../hooks';
import { paths } from '../paths';
import { NotFoundPage } from '../screens/NotFoundPage';
import { cinemaStore, useCinema, useHallKeys, useOnSale, useProgram } from '../state/cinema';
import { useBooking } from '../state/booking';
import { markChecked } from '../state/started';
import { rowNames } from './attention';
import { BackLink, CinemaShell, DoneLine, Swatch, type Done } from './parts';
import { DOCKED, PLAN, between, seatCount } from './plan';
import { StaffPlan } from './StaffPlan';

type View = 'prices' | 'sales';

/** Cheap to dear, and seldom to always sold. */
const PRICE = ['#76532b', '#ffe09a'] as const;
const SALES = ['#3a2d29', PLAN.sold] as const;

/** One hall: what its seats cost, which are off sale, and how they sell. */
export function HallSetupPage({ hallKey, view: first }: { hallKey: HallKey; view: View }) {
  const today = useToday();
  // Only the browser knows the imported halls.
  const known = useHallKeys().includes(hallKey);
  if (today && !known) return <NotFoundPage what="hall" />;
  return <CinemaShell>{today ? <Setup hallKey={hallKey} today={today} first={first} /> : <div className="min-h-dvh" aria-busy="true" />}</CinemaShell>;
}

function Setup({ hallKey, today, first }: { hallKey: HallKey; today: string; first: View }) {
  const setup = useCinema((s) => s.halls[hallKey]);
  // An imported hall can be edited in another window: `base` is then a new one.
  const base = findHall(hallKey);
  const hall = useMemo(() => base && hallAsSet(hallKey, setup), [hallKey, setup, base])!;
  const onSale = useOnSale();
  const next = onSale?.find((s) => s.hallKey === hallKey);
  const own = !isSample(hallKey);
  const empty = !!onSale && !next;
  usePageTitle(`Prices, ${hallTitle(hallKey)}`);
  useEffect(() => {
    if (own) markChecked(hallKey);
  }, [own, hallKey]);
  const history = useMemo(() => salesHistory(hallKey, today), [hallKey, today]);
  const [view, setView] = useState<View>(first);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [done, setDone] = useState<Done | null>(null);
  const changed = !!setup && (setup.off.length !== openingSetup(hallKey).off.length || Object.keys(setup.prices).length > 0);

  const bands = useMemo(() => priceBands(hall), [hall]);
  const colorOf = useMemo(() => {
    const colors = new Map(bands.map((b, i) => [b.price, between(PRICE[0], PRICE[1], bands.length > 1 ? 1 - i / (bands.length - 1) : 0.6)]));
    return (price: number) => colors.get(price)!;
  }, [bands]);
  /** The hall's own range fills the scale, so the pattern shows even when everything sells well. */
  const range = useMemo(() => {
    const all = history.size > 0 ? [...history.values()] : [0];
    return { low: Math.min(...all), high: Math.max(...all) };
  }, [history]);
  const fill = useMemo(
    () => (s: Seat) =>
      view === 'prices' ? (s.status === 'blocked' ? PLAN.free : colorOf(s.price)) : between(SALES[0], SALES[1], ((history.get(s.id) ?? 0) - range.low) / Math.max(0.01, range.high - range.low)),
    [view, colorOf, history, range],
  );

  const pick = (ids: readonly string[], add: boolean) => {
    const next = new Set(selected);
    const off = !add && ids.every((id) => next.has(id));
    ids.forEach((id) => (off ? next.delete(id) : next.add(id)));
    setSelected(next);
  };
  const act = (text: string, change: () => void) => {
    const before = cinemaStore.getState();
    change();
    setDone({ text, undo: () => cinemaStore.getState().restore(before) });
    setSelected(new Set());
  };
  const describe = (s: Seat) =>
    `Row ${s.row}, seat ${s.number}. ${s.status === 'blocked' ? 'Off sale' : formatMoney(s.price)}.${history.size > 0 ? ` Sold at ${Math.round(history.get(s.id)! * 100)}% of showings.` : ''}`;

  const chosen = hall.seats.filter((s) => selected.has(s.id));

  return (
    <>
      <BackLink href={paths.cinemaHalls()}>All halls</BackLink>
      <div className="mt-5 flex flex-wrap items-end justify-between gap-x-12 gap-y-5">
        <h1 tabIndex={-1} className="font-display text-6xl leading-[0.9] font-extrabold text-screen outline-none sm:text-7xl">
          {hallTitle(hallKey)}
        </h1>
        <div role="group" aria-label="Show on the plan" className="flex rounded-full bg-white/[0.06] p-1">
          {(['prices', 'sales'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={`rounded-full px-4 py-1.5 text-[0.9375rem] font-medium transition-colors ${view === v ? 'bg-screen text-auditorium' : 'text-usher hover:text-screen'}`}
            >
              {v === 'prices' ? 'Prices' : 'What sells'}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-10 max-lg:flex max-lg:flex-col max-lg:gap-8 lg:grid lg:grid-cols-[1fr_23rem] lg:items-start lg:gap-x-14">
        <StaffPlan
          hall={hall}
          fill={fill}
          selected={selected}
          onPick={(seats, add) => pick(seats.map((s) => s.id), add)}
          onClear={() => setSelected(new Set())}
          describe={describe}
          label={`${hallTitle(hallKey)}, ${view === 'prices' ? 'prices' : 'how often each seat sells'}`}
          hint="Choose seats, or a row’s letter, to change them."
        />
        <div className="max-lg:contents lg:sticky lg:top-24">
          <DoneLine done={done} onUndone={() => setDone(null)} />
          {chosen.length > 0 ? (
            <Chosen
              // A new selection starts with its own price.
              key={[...selected].join()}
              seats={chosen}
              onPrice={(price) =>
                act(`${seatCount(chosen.length)} now ${chosen.length === 1 ? 'costs' : 'cost'} ${formatMoney(price)}. Tickets already sold keep their price.`, () =>
                  cinemaStore.getState().setPrice(hallKey, [...selected], price),
                )
              }
              onOff={(ids, off) => act(off ? `${seatCount(ids.length)} taken off sale.` : `${seatCount(ids.length)} back on sale.`, () => cinemaStore.getState().setOff(hallKey, ids, off))}
              onClear={() => setSelected(new Set())}
            />
          ) : view === 'prices' ? (
            <Prices hall={hall} hallKey={hallKey} bands={bands} colorOf={colorOf} onPick={(ids) => setSelected(new Set(ids))} />
          ) : (
            <Sales hall={hall} history={history} range={range} onPick={(ids) => setSelected(new Set(ids))} />
          )}
          <ToMove hallKey={hallKey} today={today} act={act} />
          {empty && (
            <section aria-labelledby="empty-title" className="mt-8 border-t border-white/10 pt-6">
              <h2 id="empty-title" className="text-xl font-semibold text-screen">
                No films coming up in this hall
              </h2>
              <p className="mt-2 leading-relaxed text-usher">Nobody can book its seats until there’s a showing.</p>
              <Link href={paths.cinema(hallKey)} className="btn btn-primary btn-sm mt-4">
                Add a showing
              </Link>
            </section>
          )}
          <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 border-t border-white/10 pt-5 font-medium">
            <Link href={next ? paths.seats(next.id) : own ? paths.hall(hallKey) : paths.demo()} className="rounded text-gold hover:text-gold-light">
              See it as a moviegoer does
            </Link>
            {!empty && (
              <Link href={paths.cinema(hallKey)} className="rounded text-gold hover:text-gold-light">
                Add a showing
              </Link>
            )}
            {own && (
              <Link href={paths.importHall(hallKey)} className="rounded text-gold hover:text-gold-light">
                Edit the hall
              </Link>
            )}
            {changed && (
              <button
                type="button"
                className="rounded text-usher hover:text-screen"
                onClick={() => act('Prices and seats are back to how they started.', () => cinemaStore.getState().resetHall(hallKey))}
              >
                Start over
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

function Prices({ hall, hallKey, bands, colorOf, onPick }: { hall: Hall; hallKey: HallKey; bands: ReturnType<typeof priceBands>; colorOf: (price: number) => string; onPick: (ids: string[]) => void }) {
  const off = hall.seats.filter((s) => s.status === 'blocked');
  const full = hall.seats.reduce((sum, s) => sum + (s.status === 'blocked' ? 0 : s.price), 0);
  const difference = full - emptyHall(hallKey).seats.reduce((sum, s) => sum + s.price, 0);
  const row = 'group flex w-full items-center gap-3 rounded py-3 text-left';
  return (
    <section aria-labelledby="prices-title">
      <h2 id="prices-title" className="text-xl font-semibold text-screen">
        Prices in every showing
      </h2>
      <p className="mt-2 leading-relaxed text-usher">To change some, choose their price here, or choose seats on the plan.</p>
      <ul className="mt-3 border-y border-white/10">
        {bands.map((b) => (
          <li key={b.price} className="border-b border-white/[0.07] last:border-0">
            <button type="button" className={row} onClick={() => onPick(b.seats)} aria-label={`Select the ${seatCount(b.seats.length)} at ${formatMoney(b.price)}`}>
              <Swatch color={colorOf(b.price)} />
              <span className="font-semibold text-screen tabular-nums transition-colors group-hover:text-gold">{formatMoney(b.price)}</span>
              <span className="ml-auto text-usher">{seatCount(b.seats.length)}</span>
            </button>
          </li>
        ))}
        {off.length > 0 && (
          <li>
            <button type="button" className={row} onClick={() => onPick(off.map((s) => s.id))} aria-label={`Select the ${seatCount(off.length)} off sale`}>
              <Swatch color={PLAN.free} crossed />
              <span className="font-semibold text-screen transition-colors group-hover:text-gold">Off sale</span>
              <span className="ml-auto text-usher">{seatCount(off.length)}</span>
            </button>
          </li>
        )}
      </ul>
      <p className="mt-4 text-usher">
        A full house brings in <span className="font-semibold text-screen">{formatDollars(full)}</span>
        {Math.round(difference) !== 0 && `, ${formatDollars(Math.abs(difference))} ${difference > 0 ? 'more' : 'less'} than before your changes`}.
      </p>
    </section>
  );
}

function Sales({ hall, history, range, onPick }: { hall: Hall; history: ReadonlyMap<string, number>; range: { low: number; high: number }; onPick: (ids: string[]) => void }) {
  const rows = useMemo(() => rowSales(hall, history), [hall, history]);
  if (history.size === 0) {
    return (
      <section aria-labelledby="sales-title">
        <h2 id="sales-title" className="text-xl font-semibold text-screen">
          Nothing to show yet
        </h2>
        <p className="mt-3 leading-relaxed text-usher">This hall is new. Once films have played here, the plan shows how often each seat sells, so you can see which rows are worth more.</p>
      </section>
    );
  }
  const byShare = [...rows].sort((a, b) => b.share - a.share);
  const best = byShare.slice(0, 3).map((r) => r.row).sort();
  const last = byShare.at(-1)!;
  const cheap = underpriced(rows);
  const top = Math.max(...rows.map((r) => r.price));
  const percent = (share: number) => `${Math.round(share * 100)}%`;
  return (
    <section aria-labelledby="sales-title">
      <h2 id="sales-title" className="text-xl font-semibold text-screen">
        Sold in the last {HISTORY_DAYS} days
      </h2>
      <div className="mt-4" aria-hidden="true">
        <div className="h-3 rounded-full" style={{ background: `linear-gradient(to right in oklab, ${SALES[0]}, ${SALES[1]})` }} />
        <div className="mt-1.5 flex justify-between text-sm text-usher tabular-nums">
          <span>{percent(range.low)} of showings</span>
          <span>{percent(range.high)}</span>
        </div>
      </div>
      <p className="mt-5 leading-relaxed text-usher">
        {rowNames(best)} sell best. Row {last.row} sells last: {percent(last.share)} of the time.
      </p>
      {cheap.length > 0 && (
        <div className="mt-6 border-l-2 border-gold pl-4">
          <p className="leading-relaxed text-screen">
            {rowNames(cheap.map((r) => r.row))} {cheap.length === 1 ? 'sells' : 'sell'} as well as your dearest rows, but {cheap.length === 1 ? 'costs' : 'cost'}{' '}
            {formatMoney(Math.min(...cheap.map((r) => top - r.price)))} less.
          </p>
          <button type="button" onClick={() => onPick(cheap.flatMap((r) => r.seats))} className="mt-2 rounded font-semibold text-gold hover:text-gold-light">
            Select {cheap.length === 1 ? 'it' : 'them'} to change the price
          </button>
        </div>
      )}
    </section>
  );
}

function Chosen({ seats, onPrice, onOff, onClear }: { seats: Seat[]; onPrice: (price: number) => void; onOff: (ids: string[], off: boolean) => void; onClear: () => void }) {
  const id = useId();
  const prices = [...new Set(seats.map((s) => s.price))].sort((a, b) => a - b);
  const [text, setText] = useState(prices.length === 1 ? prices[0]!.toFixed(2) : '');
  const price = Math.round(Number(text) * 100) / 100;
  const valid = text.trim() !== '' && Number.isFinite(price) && price >= 0 && price <= 999;
  const same = prices.length === 1 && prices[0] === price;
  const onSale = seats.filter((s) => s.status !== 'blocked').map((s) => s.id);
  const off = seats.filter((s) => s.status === 'blocked').map((s) => s.id);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (valid && !same) onPrice(price);
  };
  const step = (by: number) => setText(Math.max(0, (valid ? price : prices[0]!) + by).toFixed(2));

  return (
    <section aria-labelledby={`${id}-title`} className={DOCKED}>
      <h2 id={`${id}-title`} className="text-2xl leading-tight font-semibold text-screen">
        {seatCount(seats.length)} selected
      </h2>
      <p className="mt-2 max-h-32 overflow-y-auto [scrollbar-width:thin] text-usher max-lg:max-h-12">{describeSeats(seats)}</p>
      <form onSubmit={submit} className="mt-6">
        <label htmlFor={id} className="text-usher">
          {prices.length === 1 ? 'Price' : `Price, now ${formatMoney(prices[0]!)} to ${formatMoney(prices.at(-1)!)}`}
        </label>
        <div className="mt-2 flex items-center gap-2">
          <button type="button" onClick={() => step(-0.5)} aria-label="50 cents less" className="btn btn-secondary size-11 px-0">
            −
          </button>
          <div className="relative min-w-0 flex-1">
            <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-usher">$</span>
            <input
              id={id}
              inputMode="decimal"
              autoComplete="off"
              value={text}
              onChange={(e) => setText(e.target.value.replace(',', '.'))}
              aria-invalid={text !== '' && !valid}
              className="h-11 w-full rounded-lg border border-white/20 bg-stage pr-3 pl-7.5 text-lg font-semibold text-screen tabular-nums focus:border-gold focus:outline-none"
            />
          </div>
          <button type="button" onClick={() => step(0.5)} aria-label="50 cents more" className="btn btn-secondary size-11 px-0">
            +
          </button>
        </div>
        {text !== '' && !valid && <p className="mt-2 text-sm text-velvet">Enter a price between $0 and $999.</p>}
        <button type="submit" disabled={!valid || same} className="btn btn-primary mt-3 w-full">
          Set price
        </button>
        <p className="mt-2.5 text-sm text-usher">Tickets already sold keep their price.</p>
      </form>
      <div className="mt-5 flex flex-wrap gap-2">
        {onSale.length > 0 && (
          <button type="button" onClick={() => onOff(onSale, true)} className="btn btn-secondary btn-sm">
            Take off sale
          </button>
        )}
        {off.length > 0 && (
          <button type="button" onClick={() => onOff(off, false)} className="btn btn-secondary btn-sm">
            Put back on sale
          </button>
        )}
        <button type="button" onClick={onClear} className="btn btn-secondary btn-sm">
          Clear
        </button>
      </div>
      {onSale.length > 0 && (
        <p className="mt-2.5 text-sm text-usher">
          Off sale is for every showing.<span className="max-lg:hidden"> To keep seats back from just one, open that showing.</span>
        </p>
      )}
    </section>
  );
}

/** People who had booked a seat before it was taken off sale. */
function ToMove({ hallKey, today, act }: { hallKey: HallKey; today: string; act: (text: string, change: () => void) => void }) {
  const minute = useMinuteOfDay() ?? 0;
  const setup = useCinema((s) => s.halls[hallKey]);
  const showings = useCinema((s) => s.showings);
  const bookings = useBooking((s) => s.bookings);
  const dates = useMemo(() => upcomingDates(dateOf(today)), [today]);
  const program = useProgram(dates);
  const list = useMemo(() => {
    const shows = program.filter((s) => s.hallKey === hallKey && isAhead(s, today, minute));
    return shows.flatMap((show) => {
      const { stranded, sales } = showingOf(show, setup, showings[show.id], Object.values(bookings));
      return sales.filter((s) => s.seats.some((id) => stranded.includes(id))).map((sale) => ({ show, sale }));
    });
  }, [setup, program, showings, bookings, hallKey, today, minute]);
  if (list.length === 0) return null;

  const moveAll = () => {
    const moves = [...new Set(list.map((l) => l.show))].flatMap((show) =>
      [...rehouse(show, setup ?? openingSetup(hallKey), showings[show.id] ?? NO_CHANGES, Object.values(bookings))].map(([reference, seats]) => ({ show, reference, seats })),
    );
    const left = moves.filter((m) => !m.seats).length;
    const done = moves.length - left;
    act(
      `${done === 1 ? 'One booking' : `${done} bookings`} moved.${left > 0 ? ` ${left === 1 ? 'One has' : `${left} have`} no free seats together nearby, so choose for them.` : ''}`,
      () => moves.forEach(({ show, reference, seats }) => seats && cinemaStore.getState().move(show.id, reference, seats)),
    );
  };
  return (
    <section aria-labelledby="move-title" className="mt-8">
      <h2 id="move-title" className="font-semibold text-velvet">
        {list.length === 1 ? 'One booking needs new seats' : `${list.length} bookings need new seats`}
      </h2>
      <p className="mt-1 text-[0.9375rem] text-usher">They had booked seats that are off sale or no longer there.</p>
      <button type="button" onClick={moveAll} className="btn btn-primary btn-sm mt-3">
        {list.length === 1 ? 'Move them' : 'Move them all'} to the nearest free seats
      </button>
      <ul className="mt-2 max-h-60 overflow-y-auto [scrollbar-width:thin]">
        {list.map(({ show, sale }) => (
          <li key={sale.reference}>
            <Link href={paths.cinemaShowing(show.id, sale.reference)} className="group block rounded py-2">
              <span className="font-medium text-screen transition-colors group-hover:text-gold">{sale.name}</span>
              <span className="block text-sm text-usher">
                {formatDay(show.date)} at {formatTime(show.time)}, {findMovie(show.movieId)!.title}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
