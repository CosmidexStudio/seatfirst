'use client';

import Link from 'next/link';
import { useState } from 'react';
import { createRng, hashString } from '@seatfirst/seat-picker/core';
import { CheckIcon, ShareIcon } from '../components/icons';
import { ScreenMessage } from '../components/ScreenMessage';
import { PageShell } from '../components/SiteHeader';
import { YourSeats } from '../components/YourSeats';
import { hallTitle } from '../data/cinemaHalls';
import { formatLongDay, formatTime } from '../data/showtimes';
import { describeSeats, formatMoney } from '../format';
import { useHydrated } from '../hooks';
import { absoluteUrl, paths } from '../paths';
import { useBooking, type Booking } from '../state/booking';
import { useBookingNow, useShowtime } from '../state/cinema';
import { CancelledPage } from './CancelledPage';
import { NotFoundPage } from './NotFoundPage';

export function ConfirmationPage({ reference }: { reference: string }) {
  const booking = useBooking((s) => s.bookings[reference]);
  const { seats, moved, refunded } = useBookingNow(booking);
  const { showtime, cancelled, retimedAt } = useShowtime(booking?.showtimeId ?? '');
  const retimed = !!booking && retimedAt !== null && retimedAt > booking.bookedAt;
  // Tickets are in the browser's storage: until it has been read, don't say this one is missing.
  if (!useHydrated()) return <PageShell>{null}</PageShell>;
  if (!booking || !showtime) return <NotFoundPage what="ticket" />;

  if (refunded) {
    return (
      <ScreenMessage title="This booking was refunded" href={paths.movie(showtime.movieId)} action="Pick another time">
        The cinema paid back {formatMoney(booking.total - booking.fees)} for your tickets to {showtime.movie.title}. This being a demo, no money moved.
      </ScreenMessage>
    );
  }

  if (cancelled) {
    return (
      <CancelledPage showtime={showtime}>
        The cinema paid back {formatMoney(booking.total)}. This being a demo, no money moved.
      </CancelledPage>
    );
  }

  // Friends get the view from the middle seat of the booking.
  const middle = [...seats].sort((a, b) => a.row.localeCompare(b.row) || a.number - b.number)[
    Math.floor(seats.length / 2)
  ]!;

  return (
    <PageShell>
      <h1 tabIndex={-1} className="title outline-none">
        {moved ? 'You have new seats' : retimed ? 'You have a new time' : 'You’re booked'}
      </h1>
      <p className="mt-4 text-lg text-usher">{moved && `The cinema moved you from ${describeSeats(booking.seats).replace(/^R/, 'r')}. The same code still works. `}
        {retimed && `The film now starts at ${formatTime(showtime.time)}. `}
        {!moved && 'Show the code at the door. '}
        Your {seats.length === 1 ? 'seat is' : 'seats are'} lit on the plan.</p>
      <Link href={paths.findSeat(booking.reference)} className="btn btn-primary btn-lg mt-6">
        Find my {seats.length === 1 ? 'seat' : 'seats'}
      </Link>

      <article aria-label={`Ticket ${booking.reference}`} className="mt-8 grid overflow-hidden rounded-2xl md:mt-12 lg:grid-cols-[1fr_25rem]">
        <YourSeats showtime={showtime} seats={seats} className="rounded-none max-lg:order-last" />
        <div className="flex flex-col bg-screen p-6 text-auditorium sm:p-9">
          <h2 className="font-display text-5xl leading-[0.88] font-extrabold sm:text-6xl">{showtime.movie.title}</h2>
          <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-5">
            <TicketField label="Seats" wide>
              {describeSeats(seats)}
            </TicketField>
            <TicketField label="Day">{formatLongDay(showtime.date)}</TicketField>
            <TicketField label="Time">{formatTime(showtime.time)}</TicketField>
            <TicketField label="Where" wide>
              {hallTitle(showtime.hallKey)}, Lumen Picture House
            </TicketField>
            <TicketField label="Booking">{booking.reference}</TicketField>
            <TicketField label="Paid">{formatMoney(booking.total)}</TicketField>
          </dl>
          <div className="mt-8 flex items-center gap-5 lg:mt-auto lg:pt-8">
            <QrPlaceholder value={booking.reference} />
            <p className="text-sm leading-snug text-auditorium/70">A stand-in for the real code. This demo ticket won’t scan.</p>
          </div>
        </div>
      </article>

      <section aria-labelledby="share-title" className="mt-16 grid gap-x-16 gap-y-6 md:mt-24 lg:grid-cols-[1fr_25rem] lg:items-end">
        <div>
          <h2 id="share-title" className="font-display text-5xl leading-[0.9] font-extrabold text-screen sm:text-6xl">
            Show friends where you’ll sit
          </h2>
          <p className="mt-5 max-w-[56ch] text-lg leading-relaxed text-usher">
            The link opens the hall in 3D from row {middle.row}, seat {middle.number}, so they can see your view before
            they come.
          </p>
        </div>
        <ShareButton booking={booking} seatId={middle.id} />
      </section>
    </PageShell>
  );
}

function TicketField({ label, wide = false, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={`min-w-0 ${wide ? 'col-span-2' : ''}`}>
      <dt className="text-sm text-auditorium/65">{label}</dt>
      <dd className="mt-0.5 leading-snug font-semibold">{children}</dd>
    </div>
  );
}

function ShareButton({ booking, seatId }: { booking: Booking; seatId: string }) {
  const url = absoluteUrl(paths.seats(booking.showtimeId, seatId));
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const share = () => {
    if (!navigator.clipboard?.writeText) {
      setState('failed');
      return;
    }
    navigator.clipboard.writeText(url).then(
      () => setState('copied'),
      () => setState('failed'),
    );
  };
  return (
    <div>
      <button
        type="button"
        onClick={share}
        className="btn btn-primary btn-lg"
      >
        {state === 'copied' ? <CheckIcon /> : <ShareIcon />}
        {state === 'copied' ? 'Link copied' : 'Share your seat view'}
      </button>
      <p role="status" className="mt-2 text-sm text-usher">
        {state === 'copied' && 'Paste it anywhere to share the view.'}
        {state === 'failed' && (
          <>
            Copy this link to share the view: <span className="break-all text-screen">{url}</span>
          </>
        )}
      </p>
    </div>
  );
}

/**
 * Looks like a QR code (finder squares and a seeded pattern) but encodes
 * nothing: a placeholder for the real ticket code.
 */
function QrPlaceholder({ value }: { value: string }) {
  const size = 25;
  const rng = createRng(hashString(value));
  const finder = (x: number, y: number) => x < 8 && y < 8;
  const inFinder = (x: number, y: number) =>
    finder(x, y) || finder(size - 1 - x, y) || finder(x, size - 1 - y);
  const cells: [number, number][] = [];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) if (!inFinder(x, y) && rng() < 0.48) cells.push([x, y]);

  const finderAt = (x: number, y: number) => (
    <g key={`${x}-${y}`}>
      <rect x={x} y={y} width="7" height="7" fill="currentColor" />
      <rect x={x + 1} y={y + 1} width="5" height="5" fill="var(--color-screen)" />
      <rect x={x + 2} y={y + 2} width="3" height="3" fill="currentColor" />
    </g>
  );

  return (
    <svg viewBox={`-2 -2 ${size + 4} ${size + 4}`} className="-m-2 size-36 shrink-0 text-auditorium" role="img" aria-label="Ticket code placeholder">
      {cells.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="1.02" height="1.02" fill="currentColor" />
      ))}
      {finderAt(0, 0)}
      {finderAt(size - 7, 0)}
      {finderAt(0, size - 7)}
    </svg>
  );
}
