import { NowShowing } from '../components/NowShowing';
import { PageShell } from '../components/SiteHeader';
import { TodaysSeatsLink } from '../components/TodaysSeatsLink';
import { hallsByKey, type HallKey } from '../data/showtimes';
import { sampleHalls } from '../data/halls';

const HALLS: Record<HallKey, string> = {
  stadium: 'Steep rows, so nobody sits behind a tall hat. It’s the one at the top of this page.',
  recliners: 'Leather recliners with room to lie back, couches along the last row, and a screen that curves around you.',
  grand: 'The biggest screen in the house. Two pillars hold up the roof, and the seats behind them say so.',
};

/** The demo cinema: a made-up cinema that sells its tickets with Seatfirst. */
export function DemoPage() {
  return (
    <PageShell bleed>
      <NowShowing />

      <section aria-labelledby="halls-title" className="mx-auto w-full max-w-[96rem] px-5 pt-24 pb-28 sm:px-10 md:pt-36 md:pb-40">
        <div className="grid gap-x-20 gap-y-6 lg:grid-cols-[1.35fr_1fr] lg:items-end">
          <h2 id="halls-title" className="title max-w-[14ch]">
            Three halls to look around
          </h2>
          <p className="text-lg leading-relaxed text-usher">
            Step into any of them and try the seats. Lumen Picture House is a cinema we made up to show Seatfirst at work: every
            film is invented, and nothing is charged.
          </p>
        </div>
        <ul className="mt-14 grid gap-x-5 gap-y-14 md:mt-20 md:grid-cols-2">
          {(Object.keys(hallsByKey) as HallKey[]).map((key, i) => {
            const { name, screen } = hallsByKey[key];
            return (
              <li key={key} className={i === 2 ? 'md:order-first md:col-span-2' : ''}>
                <TodaysSeatsLink hallKey={key} className="group block rounded-xl">
                  <div className={`overflow-hidden rounded-xl ${i === 2 ? 'aspect-[16/10] md:aspect-[1.9]' : 'aspect-[16/10]'}`}>
                    <img
                      src={`/media/halls/${key}.jpg`}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="size-full object-cover object-top transition-transform duration-700 ease-out-soft group-hover:scale-[1.025] motion-reduce:transition-none"
                    />
                  </div>
                  <div className="mt-5 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1">
                    <h3 className="font-display text-2xl font-semibold tracking-[-0.03em] text-screen">{name}</h3>
                    <p className="text-usher">
                      {sampleHalls[i]!.seats.length} seats, {screen.width} m screen
                    </p>
                  </div>
                  <p className="mt-1.5 max-w-[60ch] leading-relaxed text-usher">{HALLS[key]}</p>
                  <span className="mt-3 inline-block font-medium text-gold group-hover:text-gold-light">Look inside</span>
                </TodaysSeatsLink>
              </li>
            );
          })}
        </ul>
      </section>
    </PageShell>
  );
}
