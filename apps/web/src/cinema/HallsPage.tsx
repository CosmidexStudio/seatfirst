'use client';

import Link from 'next/link';
import { SeatPlan } from '../components/SeatPlan';
import { salesHistory } from '../data/sales';
import { hallAsSet, priceBands } from '../data/showing';
import { SAMPLE_KEYS, findHall, hallTitle, type HallKey } from '../data/cinemaHalls';
import { formatMoney } from '../format';
import { useHydrated, useToday } from '../hooks';
import { paths } from '../paths';
import { useCinema, useOnSale } from '../state/cinema';
import { useSavedHalls } from '../state/savedHalls';
import { CinemaShell } from './parts';
import { seatCount } from './plan';

/** The cinema's halls: what each costs, how it sells, and the way to change it. */
export function HallsPage() {
  const saved = useSavedHalls().filter((h) => findHall(h.id));
  return (
    <CinemaShell>
      <h1 tabIndex={-1} className="font-display text-6xl leading-[0.9] font-extrabold text-screen outline-none sm:text-7xl">
        Halls and prices
      </h1>
      <p className="mt-4 max-w-[60ch] text-lg text-usher">Open a hall to price its seats, take broken ones off sale and see which rows sell.</p>
      <ul className="mt-10 grid gap-x-6 gap-y-12 md:grid-cols-3">
        {SAMPLE_KEYS.map((key) => (
          <li key={key}>
            <HallLink hallKey={key} />
          </li>
        ))}
      </ul>

      <section aria-labelledby="own-title" className="mt-24 border-t border-white/10 pt-14">
        <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-6">
          <div>
            <h2 id="own-title" className="heading">
              Your own halls
            </h2>
            <p className="mt-3 max-w-[56ch] leading-relaxed text-usher">
              Bring one in from a floor plan or a seat list. Then price it, put films in it and sell its seats like the three above.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link href={paths.import()} className="btn btn-primary">
              Import a hall
            </Link>
            {saved.length === 0 && (
              <Link href={paths.importPractice()} className="rounded font-medium text-gold hover:text-gold-light">
                Show me how
              </Link>
            )}
          </div>
        </div>
        {saved.length > 0 && (
          <ul className="mt-10 grid gap-x-6 gap-y-12 md:grid-cols-3">
            {saved.map((h) => (
              <li key={h.id}>
                <HallLink hallKey={h.id} />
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
  const onSale = useOnSale();
  const hall = hallAsSet(hallKey, setup);
  const prices = priceBands(hall).map((b) => b.price);
  const off = hall.seats.filter((s) => s.status === 'blocked').length;
  const history = today ? [...salesHistory(hallKey, today).values()] : null;
  const usual = history?.length ? Math.round((history.reduce((a, b) => a + b, 0) / history.length) * 100) : null;
  return (
    <Link href={paths.cinemaHall(hallKey)} className="group block rounded-xl">
      <span className="block rounded-xl bg-white/[0.045] p-6 transition-colors group-hover:bg-white/[0.09]">
        <SeatPlan hall={hall} className="mx-auto h-52 w-full" />
      </span>
      <h2 className="mt-5 font-display text-3xl leading-none font-extrabold text-screen transition-colors group-hover:text-gold">{hallTitle(hallKey)}</h2>
      <span className="mt-2.5 block text-usher">
        {new Set(hall.seats.map((s) => s.row)).size} rows, {seatCount(hall.seats.length)}
        {hydrated && off > 0 && `, ${off} off sale`}
      </span>
      <span className="block text-usher">{prices.length > 1 ? `${formatMoney(prices.at(-1)!)} to ${formatMoney(prices[0]!)}` : prices.length ? formatMoney(prices[0]!) : 'Nothing on sale'}</span>
      <span className="block text-usher">{usual !== null ? `Usually ${usual}% sold` : history && onSale ? (onSale.some((s) => s.hallKey === hallKey) ? 'New on sale' : 'No films coming up') : '\u00a0'}</span>
    </Link>
  );
}
