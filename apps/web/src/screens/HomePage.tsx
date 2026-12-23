import { Footer } from '../components/Footer';
import { SiteHeader } from '../components/SiteHeader';
import { CodeSample } from '../home/CodeSample';
import { FilmWall } from '../home/FilmWall';
import { HallStage } from '../home/HallStage';
import { TwoSeats } from '../home/TwoSeats';
import { WayThere } from '../home/WayThere';

const KEEPS = [
  ['No surprises', 'If a pillar or a railing hides part of the screen, the seat says so before anyone pays.'],
  ['Any screen', 'On a small phone there is a flat seat map too, one tap away.'],
  ['Your colors', 'One setting puts your brand on the buttons.'],
];

export function HomePage() {
  return (
    <div className="relative bg-auditorium">
      <div className="pointer-events-none fixed inset-x-0 top-0 z-30 bg-linear-to-b from-auditorium/90 to-transparent pb-6">
        <SiteHeader className="mx-auto w-full max-w-[96rem] px-5 pt-4 sm:px-10" />
      </div>

      <main id="main">
        <HallStage />

        <section aria-labelledby="two-title" className="pt-28 md:pt-40">
          <div className="mx-auto w-full max-w-[96rem] px-5 pb-12 sm:px-10 md:pb-16">
            <h2 id="two-title" className="title">
              Same film. Two seats.
            </h2>
            <p className="mt-7 max-w-xl text-lg leading-snug font-medium text-usher sm:text-[1.375rem]">
              Can’t decide? They open both views together, and the difference is plain to see. Drag the line.
            </p>
          </div>
          <TwoSeats />
        </section>

        <section aria-labelledby="way-title" className="pt-28 md:pt-44">
          <div className="mx-auto w-full max-w-[96rem] px-5 pb-10 sm:px-10 md:pb-14">
            <h2 id="way-title" className="title">
              Found in the dark
            </h2>
            <p className="mt-7 max-w-xl text-lg leading-snug font-medium text-usher sm:text-[1.375rem]">
              Their ticket shows the way, from your door to their seat. Pick a seat on the plan, then walk there.
            </p>
          </div>
          <WayThere />
        </section>

        <section aria-labelledby="embed-title" className="mx-auto w-full max-w-[96rem] px-5 py-28 sm:px-10 md:py-44">
          <div className="grid gap-x-20 gap-y-12 lg:grid-cols-[1fr_1.1fr] lg:items-center">
            <div>
              <h2 id="embed-title" className="title">
                It goes on the site you have
              </h2>
              <p className="mt-8 max-w-xl text-lg leading-relaxed text-usher">
                One component on your seat page. Give it the hall and what’s already sold, and it hands back the seats they
                chose. Showtimes, prices and payment stay where they are.
              </p>
            </div>
            <CodeSample />
          </div>
          <dl className="mt-16 grid gap-x-12 gap-y-8 md:mt-24 md:grid-cols-3">
            {KEEPS.map(([name, what]) => (
              <div key={name}>
                <dt className="font-display text-3xl font-extrabold text-screen">{name}</dt>
                <dd className="mt-2 leading-relaxed text-usher">{what}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-label="Films at the demo cinema">
          <FilmWall />
        </section>
      </main>
      <Footer full />
    </div>
  );
}
