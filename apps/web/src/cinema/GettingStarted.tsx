import Link from 'next/link';
import { useMemo } from 'react';
import { CheckIcon } from '../components/icons';
import { hallTitle, isSample, type HallKey } from '../data/cinemaHalls';
import { isAhead } from '../data/schedule';
import type { Showtime } from '../data/showtimes';
import { StepNumber } from '../import/steps';
import { paths } from '../paths';
import { useCinema } from '../state/cinema';
import { useSavedHalls } from '../state/savedHalls';
import { setStartClosed, useStarted } from '../state/started';
import { START_STEPS, startProgress } from './startList';

interface GettingStartedProps {
  hallKeys: readonly HallKey[];
  shows: readonly Showtime[];
  today: string;
  minute: number;
  onAdd: (hallKey: HallKey) => void;
}

/** The way from no hall to one on sale. Each step ticks itself off; seeing the seats ends the list. */
export function GettingStarted({ hallKeys, shows, today, minute, onAdd }: GettingStartedProps) {
  const { checked, closed } = useStarted((s) => s);
  const setups = useCinema((s) => s.halls);
  const saved = useSavedHalls();
  const { hallKey, show, done, now } = useMemo(() => {
    const priced = (key: HallKey) =>
      checked.includes(key) || Object.keys(setups[key]?.prices ?? {}).length > 0 || saved.find((h) => h.id === key)?.settings.prices?.standard !== undefined;
    return startProgress(
      hallKeys.filter((k) => !isSample(k)),
      shows.filter((s) => isAhead(s, today, minute)),
      priced,
    );
  }, [hallKeys, shows, today, minute, checked, setups, saved]);
  if (closed) return null;

  const action = [
    <>
      <Link href={paths.import()} className="btn btn-primary btn-sm">
        Import a hall
      </Link>
      <Link href={paths.importPractice()} className="rounded text-[0.9375rem] font-medium text-gold hover:text-gold-light">
        Show me how
      </Link>
    </>,
    hallKey && (
      <Link href={paths.cinemaHall(hallKey)} className="btn btn-primary btn-sm">
        See its prices
      </Link>
    ),
    hallKey && (
      <button type="button" onClick={() => onAdd(hallKey)} className="btn btn-primary btn-sm">
        Choose a film
      </button>
    ),
    show && (
      <Link href={paths.seats(show.id)} className="btn btn-primary btn-sm">
        See the seats
      </Link>
    ),
  ][now];

  return (
    <section aria-labelledby="started-title" className="mt-8 rounded-xl bg-[#141010] p-5 sm:p-7">
      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0">
          <h2 id="started-title" className="text-2xl leading-tight font-semibold break-words text-screen">
            {!hallKey ? 'Put your own hall on sale' : show ? `${hallTitle(hallKey)} is on sale` : `Get ${hallTitle(hallKey)} on sale`}
          </h2>
          {!hallKey && <p className="mt-1.5 text-usher">The three halls below are made up, so look around and change anything you like.</p>}
        </div>
        <button type="button" onClick={() => setStartClosed(true)} className="shrink-0 rounded py-1 text-[0.9375rem] font-medium text-usher hover:text-screen">
          Hide<span className="sr-only"> these steps</span>
        </button>
      </div>
      <ol className="mt-6 grid gap-x-8 gap-y-4 md:grid-cols-2 xl:grid-cols-4">
        {START_STEPS.map((step, i) => {
          const current = i === now;
          return (
            <li key={step.title} aria-current={current ? 'step' : undefined} className="flex gap-3">
              <StepNumber state={done[i] ? 'done' : current ? 'current' : 'ahead'}>{done[i] ? <CheckIcon /> : i + 1}</StepNumber>
              <div className="min-w-0">
                <h3 className={`font-semibold ${current ? 'text-screen' : 'text-usher'}`}>
                  {step.title}
                  {done[i] && <span className="sr-only">, done</span>}
                </h3>
                {/* Phones have room for the step that's next, not for all of them. */}
                <p className={`mt-1 text-sm text-usher ${current ? '' : 'max-md:hidden'}`}>{step.text}</p>
                {current && <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">{action}</div>}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
