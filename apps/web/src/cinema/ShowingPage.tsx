'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { Seat } from '@seatfirst/seat-picker/core';
import { seatsNearby, type Sale } from '../data/showing';
import { findHall, hallTitle } from '../data/cinemaHalls';
import { clashOf, isAhead } from '../data/schedule';
import { dateOf, formatDay, formatTime, minutesOf, type Showtime } from '../data/showtimes';
import { findMovie, type Movie } from '../data/movies';
import { describeSeats, formatDollars, formatMoney } from '../format';
import { useHydrated, useMinuteOfDay, useToday } from '../hooks';
import { paths } from '../paths';
import { NotFoundPage } from '../screens/NotFoundPage';
import { cinemaStore, useProgram, useShowing, useShowtime } from '../state/cinema';
import { BackLink, CinemaShell, DoneLine, Swatch, type Done } from './parts';
import { DOCKED, PLAN, seatCount } from './plan';
import { StaffPlan } from './StaffPlan';
import { checkStart } from './start';
import { StartField } from './StartField';

/** One showing for the staff: who sits where, and the seats kept back from it. */
export function ShowingPage({ showtimeId, booking }: { showtimeId: string; booking?: string }) {
  const { showtime: show, cancelled } = useShowtime(showtimeId);
  const hydrated = useHydrated();
  if (!show) return <NotFoundPage what="showtime" />;
  return <CinemaShell>{hydrated ? cancelled ? <Out show={show} /> : <Staffed show={show} booking={booking} /> : <div className="min-h-dvh" aria-busy="true" />}</CinemaShell>;
}

/** A showing taken out of the program. */
function Out({ show }: { show: Showtime & { movie: Movie } }) {
  const there = !!findHall(show.hallKey);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  const today = useToday();
  const minute = useMinuteOfDay() ?? 0;
  const dates = useMemo(() => [show.date], [show.date]);
  const others = useProgram(dates).filter((s) => s.hallKey === show.hallKey);
  const ahead = !!today && isAhead(show, today, minute);
  // Something else may have taken its place.
  const clash = clashOf(others, minutesOf(show.time), show.movie.runtime);
  const taken = clash && clash.gap < 0 ? clash.show : null;
  return (
    <>
      <BackLink href={paths.cinema()}>All showings</BackLink>
      <h1 ref={title} tabIndex={-1} className="mt-5 font-display text-6xl leading-[0.9] font-extrabold text-screen outline-none sm:text-7xl">
        {show.movie.title}
      </h1>
      <p className="mt-4 text-lg text-usher">
        {formatDay(show.date)} at {formatTime(show.time)}, {hallTitle(show.hallKey)}
      </p>
      <p className="mt-10 max-w-[56ch] text-lg leading-relaxed text-screen">
        {there
          ? 'This showing is cancelled. It’s off sale, and everyone who booked has been paid back. Put it back on and their bookings count again.'
          : 'The hall for this showing was deleted, so it’s off sale.'}
      </p>
      {there && !ahead && <p className="mt-4 text-usher">Its start has passed, so it can’t go back on.</p>}
      {there && ahead && taken && (
        <p className="mt-4 text-usher">
          It can’t go back on while{' '}
          <Link href={paths.cinemaShowing(taken.id)} className="rounded font-medium text-gold hover:text-gold-light">
            {findMovie(taken.movieId)!.title}
          </Link>{' '}
          is in its place at {formatTime(taken.time)}.
        </p>
      )}
      {there && ahead && !taken && (
        <button type="button" onClick={() => cinemaStore.getState().setCancelled(show.id, false)} className="btn btn-primary mt-6">
          Put it back on
        </button>
      )}
    </>
  );
}

type Mode =
  | { kind: 'seats'; ids: ReadonlySet<string> }
  | { kind: 'booking'; reference: string; refunding?: boolean }
  /** Choosing new seats for a booking. */
  | { kind: 'move'; reference: string; to: readonly string[] };

const NONE: Mode = { kind: 'seats', ids: new Set() };

function Staffed({ show, booking }: { show: Showtime & { movie: Movie }; booking?: string }) {
  const today = useToday();
  const { hall, sales, sold, takings, stranded } = useShowing(show);
  const [mode, setMode] = useState<Mode>(() => (booking && sales.some((s) => s.reference === booking) ? { kind: 'booking', reference: booking } : NONE));
  const [done, setDone] = useState<Done | null>(null);
  const seatById = useMemo(() => new Map(hall.seats.map((s) => [s.id, s])), [hall]);
  const saleOf = useMemo(() => new Map(sales.flatMap((sale) => sale.seats.map((id) => [id, sale] as const))), [sales]);
  const open = mode.kind === 'seats' ? undefined : sales.find((s) => s.reference === mode.reference);
  const inTrouble = useMemo(() => new Set(stranded), [stranded]);

  const named = (ids: readonly string[]) => {
    const there = ids.flatMap((id) => seatById.get(id) ?? []);
    const gone = ids.filter((id) => !seatById.has(id));
    return [there.length > 0 ? describeSeats(there) : '', gone.length > 0 ? `${gone.join(', ')} (no longer in the hall)` : ''].filter(Boolean).join(' and ');
  };
  const act = (text: string, change: () => void) => {
    const before = cinemaStore.getState();
    change();
    setDone({ text, undo: () => cinemaStore.getState().restore(before) });
  };

  const selected = useMemo<ReadonlySet<string>>(() => {
    if (mode.kind === 'seats') return mode.ids;
    return new Set(mode.kind === 'move' ? mode.to : (open?.seats ?? []));
  }, [mode, open]);

  /** The seats a booking is leaving. */
  const leaving = useMemo(() => new Set(mode.kind === 'move' ? open?.seats : []), [mode.kind, open]);
  const pick = (seats: Seat[], add: boolean) => {
    if (mode.kind === 'move' && open) {
      const free = seats.filter((s) => s.status === 'available' || (leaving.has(s.id) && !inTrouble.has(s.id))).map((s) => s.id);
      const rest = mode.to.filter((id) => !free.includes(id));
      const to = !add && free.length > 0 && free.every((id) => mode.to.includes(id)) ? rest : [...rest, ...free].slice(-open.seats.length);
      setMode({ ...mode, to });
      return;
    }
    const sale = seats.length === 1 ? saleOf.get(seats[0]!.id) : undefined;
    if (sale) {
      setMode(mode.kind === 'booking' && mode.reference === sale.reference ? NONE : { kind: 'booking', reference: sale.reference });
      return;
    }
    // Seats someone is choosing right now are theirs until they let go.
    const ids = seats.filter((s) => s.status === 'available' || s.status === 'blocked').map((s) => s.id);
    if (ids.length === 0) return;
    const next = new Set(mode.kind === 'seats' ? mode.ids : []);
    const off = !add && ids.every((id) => next.has(id));
    ids.forEach((id) => (off ? next.delete(id) : next.add(id)));
    setMode({ kind: 'seats', ids: next });
  };

  const fill = useMemo(
    () => (s: Seat) => (leaving.has(s.id) ? PLAN.now : inTrouble.has(s.id) ? PLAN.move : s.status === 'booked' ? PLAN.sold : s.status === 'held' ? PLAN.held : PLAN.free),
    [inTrouble, leaving],
  );
  const describe = (s: Seat) => {
    const sale = saleOf.get(s.id);
    const state = sale ? `Booked by ${sale.name}` : { available: `Free, ${formatMoney(s.price)}`, held: 'Someone is choosing it right now', blocked: 'Off sale', booked: 'Booked' }[s.status];
    return `Row ${s.row}, seat ${s.number}. ${state}.`;
  };

  return (
    <>
      <BackLink href={paths.cinema()}>All showings</BackLink>
      <div className="mt-5 flex flex-wrap items-end justify-between gap-x-12 gap-y-4">
        <div>
          <h1 tabIndex={-1} className="font-display text-6xl leading-[0.9] font-extrabold text-screen outline-none sm:text-7xl">
            {show.movie.title}
          </h1>
          <p className="mt-4 text-lg text-usher">
            {formatDay(show.date, today ? dateOf(today) : null)} at {formatTime(show.time)}, {hallTitle(show.hallKey)}
          </p>
        </div>
        <p className="text-lg text-usher">
          <span className="font-semibold text-screen">{formatDollars(takings)}</span> from {sold} of {hall.seats.length} seats
        </p>
      </div>
      {today && <Change show={show} today={today} sales={sales} act={act} />}

      <div className="mt-10 max-lg:flex max-lg:flex-col max-lg:gap-8 lg:grid lg:grid-cols-[1fr_23rem] lg:items-start lg:gap-x-14">
        <div>
          <StaffPlan
            hall={hall}
            fill={fill}
            selected={selected}
            onPick={pick}
            onClear={() => setMode(NONE)}
            describe={describe}
            label={`Who sits where at ${show.movie.title}`}
            hint={mode.kind === 'move' ? 'Choose free seats for them to move to.' : 'Choose a lit seat to see who booked it, or free ones to keep them back.'}
          />
          <ul className="mt-5 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-usher" aria-label="Seat colors">
            {[
              ['Their seats now', PLAN.now, leaving.size],
              ['Sold', PLAN.sold, sold - leaving.size],
              ['Free', PLAN.free, hall.seats.filter((s) => s.status === 'available').length],
              ['Being chosen', PLAN.held, hall.seats.filter((s) => s.status === 'held').length],
              ['Off sale', PLAN.free, hall.seats.filter((s) => s.status === 'blocked').length],
              ['Needs moving', PLAN.move, stranded.filter((id) => !leaving.has(id)).length],
            ].map(([text, color, n]) =>
              n ? (
                <li key={text} className="flex items-center gap-2">
                  <Swatch color={String(color)} crossed={text === 'Off sale'} />
                  {text === 'Their seats now' ? text : `${n} ${String(text).toLowerCase()}`}
                </li>
              ) : null,
            )}
          </ul>
        </div>

        <div className="max-lg:contents lg:sticky lg:top-24">
          <DoneLine done={done} onUndone={() => setDone(null)} />
          {mode.kind === 'move' && open ? (
            <MoveBooking
              sale={open}
              from={named(open.seats)}
              to={mode.to}
              toText={mode.to.length ? named(mode.to) : ''}
              nearby={seatsNearby(hall, open.seats)}
              onSuggest={(to) => setMode({ ...mode, to })}
              onCancel={() => setMode({ kind: 'booking', reference: open.reference })}
              onMove={() => {
                act(`${open.here ? 'You now have' : `${open.name} now has`} ${named(mode.to).replace(/^R/, 'r')}.`, () => cinemaStore.getState().move(show.id, open.reference, mode.to));
                setMode({ kind: 'booking', reference: open.reference });
              }}
            />
          ) : mode.kind === 'booking' && open ? (
            <OpenBooking
              sale={open}
              seats={named(open.seats)}
              stranded={open.seats.some((id) => inTrouble.has(id))}
              refunding={!!mode.refunding}
              onMove={() => setMode({ kind: 'move', reference: open.reference, to: seatsNearby(hall, open.seats) ?? [] })}
              onAskRefund={(refunding) => setMode({ ...mode, refunding })}
              onRefund={() => {
                act(`Refunded ${formatMoney(open.paid)}. ${open.seats.length === 1 ? 'The seat is' : 'The seats are'} free again.`, () => cinemaStore.getState().refund(show.id, open.reference));
                setMode(NONE);
              }}
              onClose={() => setMode(NONE)}
            />
          ) : mode.kind === 'seats' && mode.ids.size > 0 ? (
            <FreeSeats
              seats={[...mode.ids].flatMap((id) => seatById.get(id) ?? [])}
              text={named([...mode.ids])}
              hallHref={paths.cinemaHall(show.hallKey)}
              onOff={(ids, off) => {
                act(off ? `${seatCount(ids.length)} kept back from this showing.` : `${seatCount(ids.length)} back on sale.`, () => cinemaStore.getState().setOffFor(show.id, ids, off));
                setMode(NONE);
              }}
              onClear={() => setMode(NONE)}
              offHere={cinemaStore.getState().showings[show.id]?.off ?? []}
            />
          ) : (
            <Bookings sales={sales} named={named} trouble={inTrouble} onOpen={(reference) => setMode({ kind: 'booking', reference })} />
          )}
          <p className="mt-8 border-t border-white/10 pt-5">
            <Link href={paths.seats(show.id)} className="rounded font-medium text-gold hover:text-gold-light">
              See it as a moviegoer does
            </Link>
          </p>
        </div>
      </div>
    </>
  );
}

interface ChangeProps {
  show: Showtime;
  today: string;
  sales: readonly Sale[];
  act: (text: string, change: () => void) => void;
}

/** Start it at another time, or cancel it: until it starts. */
function Change({ show, today, sales, act }: ChangeProps) {
  const minute = useMinuteOfDay() ?? 0;
  const [open, setOpen] = useState<'time' | 'cancel' | null>(null);
  const [time, setTime] = useState(show.time);
  // The buttons to go back to, for the keyboard, once a form closes.
  const buttons = useRef<HTMLDivElement>(null);
  const close = () => {
    flushSync(() => setOpen(null));
    buttons.current?.querySelector('button')?.focus();
  };
  const dates = useMemo(() => [show.date], [show.date]);
  const others = useProgram(dates).filter((s) => s.hallKey === show.hallKey && s.id !== show.id);
  if (!isAhead(show, today, minute)) return null;

  if (open === 'time') {
    const { runtime } = findMovie(show.movieId)!;
    const check = checkStart(time, { date: show.date, runtime, others, today, minute });
    return (
      <form
        aria-label="Change the start"
        className="mt-6 max-w-md rounded-xl bg-[#141010] p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!check.ok || time === show.time) return;
          act(`Now starts at ${formatTime(time)}.${sales.length > 0 ? ' Everyone keeps their seats.' : ''}`, () => cinemaStore.getState().retime(show.id, time));
          close();
        }}
      >
        <StartField autoFocus time={time} check={check} onTime={setTime} />
        <div className="mt-5 flex gap-2">
          <button type="submit" disabled={!check.ok || time === show.time} className="btn btn-primary btn-sm">
            Change the start
          </button>
          <button type="button" onClick={close} className="btn btn-secondary btn-sm">
            Keep {formatTime(show.time)}
          </button>
        </div>
      </form>
    );
  }
  if (open === 'cancel') {
    const paid = sales.reduce((sum, s) => sum + s.paid, 0);
    return (
      <div className="mt-6 max-w-md rounded-xl bg-[#141010] p-5">
        <p className="text-screen">
          {sales.length === 0
            ? 'Cancel this showing? Nobody has booked it yet.'
            : `Cancel this showing and refund ${sales.length === 1 ? 'the one booking' : `all ${sales.length} bookings`}, ${formatMoney(paid)} plus ${sales.length === 1 ? 'the booking fee' : 'the booking fees'}?`}
        </p>
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={() => cinemaStore.getState().setCancelled(show.id, true)} className="btn btn-primary btn-sm">
            Cancel the showing
          </button>
          <button type="button" autoFocus onClick={close} className="btn btn-secondary btn-sm">
            Keep it
          </button>
        </div>
      </div>
    );
  }
  return (
    <div ref={buttons} className="mt-6 flex flex-wrap gap-2">
      <button
        type="button"
        onClick={() => {
          setTime(show.time);
          setOpen('time');
        }}
        className="btn btn-secondary btn-sm"
      >
        Change the start
      </button>
      <button type="button" onClick={() => setOpen('cancel')} className="btn btn-secondary btn-sm">
        Cancel the showing…
      </button>
    </div>
  );
}

function Bookings({ sales, named, trouble, onOpen }: { sales: Sale[]; named: (ids: string[]) => string; trouble: ReadonlySet<string>; onOpen: (reference: string) => void }) {
  // Whoever needs new seats comes first.
  const needs = (s: Sale) => s.seats.some((id) => trouble.has(id));
  const list = [...sales].sort((a, b) => Number(needs(b)) - Number(needs(a)));
  return (
    <section aria-labelledby="bookings-title">
      <h2 id="bookings-title" className="text-xl font-semibold text-screen">
        {sales.length === 0 ? 'No bookings yet' : sales.length === 1 ? 'One booking' : `${sales.length} bookings`}
      </h2>
      <p className="mt-2 leading-relaxed text-usher">
        {sales.length === 0 ? 'Bookings show up here as they’re made.' : 'Open one to move or refund it.'} To keep free seats back, choose them on the plan.
      </p>
      <ul hidden={sales.length === 0} className="mt-3 max-h-[28rem] overflow-y-auto [scrollbar-width:thin] border-y border-white/10 pr-1" tabIndex={0} aria-label="Bookings, front row first">
        {list.map((s) => (
          <li key={s.reference} className="border-b border-white/[0.07] last:border-0">
            <button type="button" onClick={() => onOpen(s.reference)} className="group block w-full rounded py-2.5 text-left">
              <span className={`block font-medium transition-colors group-hover:text-gold ${s.here ? 'text-gold' : 'text-screen'}`}>{s.name}</span>
              <span className={`block text-sm ${needs(s) ? 'text-velvet' : 'text-usher'}`}>
                {named(s.seats)}
                {needs(s) && ', needs new seats'}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

interface OpenBookingProps {
  sale: Sale;
  seats: string;
  stranded: boolean;
  refunding: boolean;
  onMove: () => void;
  onAskRefund: (ask: boolean) => void;
  onRefund: () => void;
  onClose: () => void;
}

function OpenBooking({ sale, seats, stranded, refunding, onMove, onAskRefund, onRefund, onClose }: OpenBookingProps) {
  return (
    <section aria-label={`Booking ${sale.reference}`} className={DOCKED}>
      <h2 className="text-2xl leading-tight font-semibold text-screen">{sale.name}</h2>
      {stranded && <p className="mt-2 font-medium text-velvet">These seats were taken off sale, or out of the hall, after they were booked. Find them new ones.</p>}
      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5">
        <dt className="text-usher">Seats</dt>
        <dd className="text-screen">{seats}</dd>
        <dt className="text-usher">Paid</dt>
        <dd className="text-screen tabular-nums">{formatMoney(sale.paid)}</dd>
        <dt className="text-usher">Code</dt>
        <dd className="text-screen tabular-nums">{sale.reference}</dd>
      </dl>
      {refunding ? (
        <div className="mt-6">
          <p className="text-screen">
            Refund {formatMoney(sale.paid)} and put {sale.seats.length === 1 ? 'the seat' : 'the seats'} back on sale?
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={onRefund} className="btn btn-primary btn-sm">
              Refund
            </button>
            <button type="button" onClick={() => onAskRefund(false)} className="btn btn-secondary btn-sm">
              Keep the booking
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-6 flex flex-wrap gap-2">
          <button type="button" onClick={onMove} className="btn btn-primary btn-sm">
            Move to other seats
          </button>
          <button type="button" onClick={() => onAskRefund(true)} className="btn btn-secondary btn-sm">
            Refund…
          </button>
        </div>
      )}
      <button type="button" onClick={onClose} className="mt-6 rounded font-medium text-gold hover:text-gold-light">
        All bookings
      </button>
    </section>
  );
}

interface MoveBookingProps {
  sale: Sale;
  from: string;
  to: readonly string[];
  toText: string;
  /** The nearest free seats together, if there are any. */
  nearby: string[] | null;
  onSuggest: (to: string[]) => void;
  onCancel: () => void;
  onMove: () => void;
}

function MoveBooking({ sale, from, to, toText, nearby, onSuggest, onCancel, onMove }: MoveBookingProps) {
  const missing = sale.seats.length - to.length;
  const suggest = nearby && to.join() !== nearby.join() && (
    <button type="button" onClick={() => onSuggest(nearby)} className="rounded font-medium text-gold hover:text-gold-light">
      Use the nearest free seats
    </button>
  );
  return (
    <section aria-labelledby="move-title" className={DOCKED}>
      <h2 id="move-title" className="text-2xl leading-tight font-semibold text-screen">
        Move {sale.here ? 'your booking' : sale.name}
      </h2>
      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5" aria-live="polite">
        <dt className="text-usher">From</dt>
        <dd className="text-screen">{from}</dd>
        <dt className="text-usher">To</dt>
        <dd className="text-screen">{toText || 'No seats chosen'}</dd>
      </dl>
      <p className="mt-3 text-[0.9375rem] text-usher">
        {missing === 0
          ? 'They pay nothing more. Choose other seats on the plan to change it.'
          : `${nearby || to.length > 0 ? '' : `There aren’t ${missing} free seats together, so you may have to split them up. `}Choose ${missing} ${to.length > 0 ? 'more ' : ''}${missing === 1 ? 'seat' : 'seats'} on the plan.`}{' '}
        {suggest}
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        <button type="button" onClick={onMove} disabled={missing > 0} className="btn btn-primary btn-sm">
          Move them here
        </button>
        <button type="button" onClick={onCancel} className="btn btn-secondary btn-sm">
          Cancel
        </button>
      </div>
    </section>
  );
}

interface FreeSeatsProps {
  seats: Seat[];
  text: string;
  /** Seats kept back from this showing only, not from every one. */
  offHere: readonly string[];
  hallHref: string;
  onOff: (ids: string[], off: boolean) => void;
  onClear: () => void;
}

function FreeSeats({ seats, text, offHere, hallHref, onOff, onClear }: FreeSeatsProps) {
  const onSale = seats.filter((s) => s.status !== 'blocked').map((s) => s.id);
  const back = seats.filter((s) => offHere.includes(s.id)).map((s) => s.id);
  const always = seats.length - onSale.length - back.length;
  return (
    <section aria-labelledby="free-title" className={DOCKED}>
      <h2 id="free-title" className="text-2xl leading-tight font-semibold text-screen">
        {seatCount(seats.length)} selected
      </h2>
      <p className="mt-2 max-h-32 overflow-y-auto [scrollbar-width:thin] text-usher">{text}</p>
      <div className="mt-6 flex flex-wrap gap-2">
        {onSale.length > 0 && (
          <button type="button" onClick={() => onOff(onSale, true)} className="btn btn-primary btn-sm">
            Keep back from this showing
          </button>
        )}
        {back.length > 0 && (
          <button type="button" onClick={() => onOff(back, false)} className="btn btn-primary btn-sm">
            Put back on sale
          </button>
        )}
        <button type="button" onClick={onClear} className="btn btn-secondary btn-sm">
          Clear
        </button>
      </div>
      {onSale.length > 0 && <p className="mt-4 text-[0.9375rem] text-usher">Nobody can book seats you keep back, for guests or repairs. Other showings still sell them.</p>}
      {always > 0 && (
        <p className="mt-4 text-[0.9375rem] text-usher">
          {always === 1 ? 'One is' : `${always} are`} off sale in every showing.{' '}
          <Link href={hallHref} className="rounded font-medium text-gold hover:text-gold-light">
            Change that for the hall
          </Link>
        </p>
      )}
    </section>
  );
}
