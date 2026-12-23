'use client';

import Link from 'next/link';
import { SeatPlan } from '../components/SeatPlan';
import { salesHistory } from '../data/sales';
import { hallAsSet, priceBands } from '../data/showing';
import { HALL_KEYS, hallTitle, hallsByKey, type HallKey } from '../data/showtimes';
import { formatMoney } from '../format';
import { useHydrated, useToday } from '../hooks';
import { paths } from '../paths';
import { useCinema } from '../state/cinema';
import { useSavedHalls } from '../state/savedHalls';
import { CinemaShell } from './parts';
import { seatCount } from './plan';

/** The cinema's halls: what each costs, how it sells, and the way to change it. */
export function HallsPage() {
  const saved = useSavedHalls();
  return (
    <CinemaShell>
      <h1 tabIndex={-1} className="font-display text-6xl leading-[0.9] font-extrabold text-screen outline-none sm:text-7xl">
        Halls and prices
      </h1>
      <p className="mt-4 max-w-[60ch] text-lg text-usher">Open a hall to price its seats, take broken ones off sale and see which rows sell.</p>
      <ul className="mt-10 grid gap-x-6 gap-y-12 md:grid-cols-3">
        {HALL_KEYS.map((key) => (
          <li key={key}>
            <HallLink hallKey={key} />
          </li>
        ))}
      </ul>

      <section aria-labelledby="own-title" className="mt-24 grid gap-x-16 gap-y-8 border-t border-white/10 pt-14 lg:grid-cols-[1fr_1.2fr]">
        <div>
          <h2 id="own-title" className="heading">
            Your own halls
          </h2>
          <p className="mt-3 max-w-[46ch] leading-relaxed text-usher">Bring one in from a floor plan or a seat list. It’s saved in this browser, and opens in 3D like the others.</p>
          <Link href={paths.import()} className="btn btn-primary mt-6">
            Import a hall
          </Link>
        </div>
        {saved.length > 0 && (
          <ul className="self-center">
            {saved.map((h) => (
              <li key={h.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-white/10 py-3.5 last:border-0">
                <span className="font-semibold text-screen">
                  {h.name}
                  <span className="ml-3 font-normal text-usher">{seatCount(h.draft.seats.length)}</span>
                </span>
                <span className="flex gap-5 font-medium text-gold">
                  <Link href={paths.importHall(h.id)} className="rounded hover:text-gold-light" aria-label={`Edit ${h.name}`}>
                    Edit
                  </Link>
                  <Link href={paths.hall(h.id)} className="rounded hover:text-gold-light" aria-label={`Open ${h.name} in 3D`}>
                    Open in 3D
                  </Link>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </CinemaShell>
  );
}

function HallLink({ hallKey }: { hallKey: HallKey }) {
  const setup = useCinema((s) => s.halls[hallKey]);
  const today = useToday();
  const hydrated = useHydrated();
  const hall = hallAsSet({ hallKey }, setup);
  const prices = priceBands(hall).map((b) => b.price);
  const off = hall.seats.filter((s) => s.status === 'blocked').length;
  const history = today ? [...salesHistory(hallKey, today).values()] : null;
  const usual = history ? Math.round((history.reduce((a, b) => a + b, 0) / history.length) * 100) : null;
  return (
    <Link href={paths.cinemaHall(hallKey)} className="group block rounded-xl">
      <span className="block rounded-xl bg-white/[0.045] p-6 transition-colors group-hover:bg-white/[0.09]">
        <SeatPlan hall={hall} className="mx-auto h-52 w-full" />
      </span>
      <h2 className="mt-5 font-display text-3xl leading-none font-extrabold text-screen transition-colors group-hover:text-gold">{hallTitle(hallKey)}</h2>
      <span className="mt-2.5 block text-usher">
        {hallsByKey[hallKey].rows} rows, {seatCount(hall.seats.length)}
        {hydrated && off > 0 && `, ${off} off sale`}
      </span>
      <span className="block text-usher">{prices.length > 1 ? `${formatMoney(prices.at(-1)!)} to ${formatMoney(prices[0]!)}` : prices.length ? formatMoney(prices[0]!) : 'Nothing on sale'}</span>
      <span className="block text-usher">{usual === null ? '\u00a0' : `Usually ${usual}% sold`}</span>
    </Link>
  );
}
