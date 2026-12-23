'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { seatTypeText } from '@seatfirst/seat-picker/core';
import { ScreenMessage } from '../components/ScreenMessage';
import { PageShell } from '../components/SiteHeader';
import { YourSeats } from '../components/YourSeats';
import { hallTitle } from '../data/cinemaHalls';
import { formatLongDay, formatTime } from '../data/showtimes';
import { describeSeats, formatCountdown, formatMoney } from '../format';
import { useCountdown, useHydrated } from '../hooks';
import { paths } from '../paths';
import { bookingStore, totals, useBooking, type Selection } from '../state/booking';
import { useShowtime } from '../state/cinema';
import { CancelledPage } from './CancelledPage';

export function CheckoutPage() {
  const hydrated = useHydrated();
  const held = useBooking((s) => s.selection);
  // Paying empties the selection; the order stays up until the ticket's page is here.
  const [paid, setPaid] = useState<Selection | null>(null);
  const selection = paid ?? held;
  const left = useCountdown(selection?.holdExpiresAt);

  // Held seats are in the browser's storage: until it has been read, don't say there are none.
  if (!hydrated) return <PageShell>{null}</PageShell>;

  // An expired selection stays in the store (nothing can be paid for it), so
  // this page can still say which seats to pick again.
  if (selection && !paid && left === 0) return <HoldExpired selection={selection} />;
  if (!selection) return <NothingToPay />;
  return <OrderSummary selection={selection} left={left ?? 0} onPaid={() => setPaid(selection)} />;
}

function OrderSummary({ selection, left, onPaid }: { selection: Selection; left: number; onPaid: () => void }) {
  const router = useRouter();
  const { showtime, cancelled } = useShowtime(selection.showtimeId);
  const [paying, setPaying] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  if (!showtime) return <NothingToPay />;
  if (cancelled) return <CancelledPage showtime={showtime}>Nothing was charged.</CancelledPage>;
  const { fees, total } = totals(selection.seats);
  const urgent = left < 2 * 60_000;

  const pay = () => {
    setPaying(true);
    // A short pause, as if a payment provider were answering.
    timer.current = window.setTimeout(() => {
      const booking = bookingStore.getState().pay();
      if (booking) {
        onPaid();
        router.replace(paths.ticket(booking.reference));
      } else setPaying(false);
    }, 1100);
  };

  return (
    <PageShell>
      <h1 tabIndex={-1} className="title outline-none">
        {selection.seats.length === 1 ? 'Your seat' : 'Your seats'}
      </h1>

      <div className="mt-8 grid items-start gap-x-16 gap-y-10 md:mt-12 lg:grid-cols-[1fr_25rem]">
        {/* On a phone the order and the button come first. */}
        <YourSeats showtime={showtime} seats={selection.seats} className="max-lg:order-last" />

        <section aria-labelledby="order-title">
          <h2 id="order-title" className="font-display text-5xl leading-[0.9] font-extrabold text-screen">
            {showtime.movie.title}
          </h2>
          <p className="mt-4 text-usher">
            {formatLongDay(showtime.date)} at {formatTime(showtime.time)}
          </p>
          <p className="text-usher">{hallTitle(showtime.hallKey)}, Lumen Picture House</p>

          <table className="mt-7 w-full">
            <caption className="sr-only">Tickets and prices</caption>
            <thead className="sr-only">
              <tr>
                <th scope="col">Seat</th>
                <th scope="col">Price</th>
              </tr>
            </thead>
            <tbody>
              {selection.seats.map((s) => (
                <tr key={s.id}>
                  <th scope="row" className="py-2 text-left font-normal">
                    <span className="font-medium text-screen">
                      Row {s.row}, seat {s.number}
                    </span>
                    <span className="block text-sm text-usher first-letter:uppercase">{seatTypeText(s)}</span>
                  </th>
                  <td className="py-2 text-right align-top text-screen tabular-nums">{formatMoney(s.price)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="text-usher">
                <th scope="row" className="py-2 text-left font-normal">
                  Booking fee
                </th>
                <td className="py-2 text-right tabular-nums">{formatMoney(fees)}</td>
              </tr>
              <tr className="border-t border-white/15 text-xl font-semibold text-screen">
                <th scope="row" className="pt-4 text-left">
                  Total
                </th>
                <td className="pt-4 text-right tabular-nums">{formatMoney(total)}</td>
              </tr>
            </tfoot>
          </table>

          <button
            type="button"
            onClick={pay}
            disabled={paying}
            className="btn btn-primary btn-lg mt-7 w-full disabled:cursor-progress disabled:opacity-70"
          >
            {paying ? 'Paying…' : `Pay ${formatMoney(total)}`}
          </button>
          <div className="mt-4 flex items-baseline justify-between gap-4">
            <p className="text-usher">
              Held for{' '}
              <span role="timer" aria-live={urgent ? 'polite' : 'off'} className={`font-semibold tabular-nums ${urgent ? 'text-velvet' : 'text-screen'}`}>
                {formatCountdown(left)}
              </span>
            </p>
            <Link href={paths.seats(showtime.id)} className="rounded font-medium text-gold hover:text-gold-light">
              Change seats
            </Link>
          </div>
          <p className="mt-6 text-sm leading-relaxed text-usher">
            This is a demo: nothing is charged, and no card details are asked for. Your seats are booked in this
            browser only.
          </p>
        </section>
      </div>
    </PageShell>
  );
}

function HoldExpired({ selection }: { selection: Selection }) {
  return (
    <ScreenMessage title="Your hold ran out" href={paths.seats(selection.showtimeId)} action="Pick seats again">
      Seats are held for 10 minutes, so {describeSeats(selection.seats).replace(/^R/, 'r')} went back on sale. They may
      still be free.
    </ScreenMessage>
  );
}

function NothingToPay() {
  return (
    <ScreenMessage title="No seats picked yet" href={paths.demo()} action="See what’s showing">
      Choose a film and a showing, then pick your seats in the hall.
    </ScreenMessage>
  );
}
