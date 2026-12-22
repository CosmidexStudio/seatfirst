import Link from 'next/link';
import type { ReactNode } from 'react';
import { Footer } from '../components/Footer';
import { Poster } from '../components/Poster';
import { SiteHeader } from '../components/SiteHeader';
import { movies } from '../data/movies';
import { CodeSample } from '../home/CodeSample';
import { HallStage } from '../home/HallStage';
import { paths } from '../paths';

const MEDIA = '/media/product/';

const HELPS = [
  ['Two seats, side by side', 'Can’t decide? Both views open together and turn together, so the difference is plain to see.'],
  ['Seats for the whole group', 'They say how many are coming, and it finds that many free seats in a row.'],
  ['No surprises', 'If a pillar or a railing hides part of the screen, the seat says so before anyone pays.'],
  ['Room for wheelchairs', 'Wheelchair spaces and the companion seats beside them stand out in the hall and on the plan.'],
  ['Any screen, any way in', 'A flat seat map for small phones, full keyboard control, and labels a screen reader can follow.'],
  ['Held while they pay', 'Chosen seats stay theirs for ten minutes, with the time left always in view.'],
];

const SOURCES = [
  ['A CAD floor plan', 'The architect’s DXF drawing, with every seat read at its real size and angle.'],
  ['A seat list', 'The CSV or JSON your ticketing system already exports.'],
  ['Nothing at all', 'Type each row as letters and gaps, and the hall builds itself as you go.'],
];

export function HomePage() {
  return (
    <div className="relative bg-auditorium">
      <div className="fixed inset-x-0 top-0 z-30 bg-linear-to-b from-auditorium/90 to-transparent pb-6">
        <SiteHeader className="mx-auto w-full max-w-[96rem] px-5 pt-4 sm:px-10" />
      </div>

      <main id="main">
        <HallStage />

        <div className="mx-auto w-full max-w-[96rem] px-5 sm:px-10">
          <section aria-labelledby="helps-title" className="pt-28 pb-20 md:pt-40 md:pb-28">
            <Title id="helps-title" className="max-w-[18ch]">
              Then it helps them choose
            </Title>
            <div className="mt-14 grid gap-12 md:mt-20 lg:grid-cols-[1.35fr_1fr] lg:gap-20">
              <Shot src="compare.jpg" alt="The same film from two seats at once: row J in the middle, and row B at the side." />
              <dl className="grid content-start gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-1 lg:gap-y-6">
                {HELPS.map(([name, what]) => (
                  <div key={name}>
                    <dt className="font-semibold text-screen">{name}</dt>
                    <dd className="mt-1 leading-relaxed text-usher">{what}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>

          <section aria-labelledby="import-title" className="py-20 md:py-28">
            <div className="grid gap-x-20 gap-y-8 lg:grid-cols-[1.35fr_1fr] lg:items-end">
              <Title id="import-title" className="max-w-[16ch]">
                Your hall, from the drawing you already have
              </Title>
              <div>
                <p className="text-lg leading-relaxed text-usher">
                  Give it a plan and walk around the hall a moment later. Move a row, change a seat, raise the steps, and the
                  views change with it.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Link href={paths.import()} className="btn btn-primary">
                    Use your own hall
                  </Link>
                  <Link href={paths.importSample()} className="btn btn-secondary">
                    Open a sample drawing
                  </Link>
                </div>
              </div>
            </div>
            <div className="mt-14 md:mt-20">
              <Shot src="import.jpg" alt="The hall editor: a floor plan on the left, and the same hall in 3D on the right." />
            </div>
            <dl className="mt-10 grid gap-x-12 gap-y-8 md:grid-cols-3">
              {SOURCES.map(([name, what]) => (
                <div key={name}>
                  <dt className="font-semibold text-screen">{name}</dt>
                  <dd className="mt-1 leading-relaxed text-usher">{what}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="embed-title" className="grid gap-12 py-20 md:py-28 lg:grid-cols-[1fr_1.35fr] lg:items-center lg:gap-20">
            <div>
              <Title id="embed-title">It goes on the site you have</Title>
              <p className="mt-6 text-lg leading-relaxed text-usher">
                One component on your seat page. Give it the hall and what’s already sold, and it hands back the seats they
                chose. Showtimes, prices and payment stay where they are.
              </p>
            </div>
            <CodeSample />
          </section>

          <section aria-labelledby="demo-title" className="pt-20 pb-28 md:pt-28 md:pb-40">
            <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-8">
              <div>
                <Title id="demo-title" className="max-w-[14ch]">
                  See a film at our cinema
                </Title>
                <p className="mt-6 max-w-xl text-lg leading-relaxed text-usher">
                  Lumen Picture House is made up, but it works: pick a film, sit in a seat, check out and get a ticket. Nothing
                  is charged.
                </p>
              </div>
              <Link href={paths.demo()} className="btn btn-primary btn-lg">
                Book at the demo cinema
              </Link>
            </div>
            <ul className="mt-14 grid grid-cols-3 gap-3 sm:grid-cols-6 sm:gap-5" aria-label="Films showing at the demo cinema">
              {movies.map((movie) => (
                <li key={movie.id}>
                  <Link href={paths.movie(movie.id)} className="block rounded-lg transition-opacity hover:opacity-80" aria-label={movie.title}>
                    <Poster movie={movie} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </main>
      <Footer full />
    </div>
  );
}

function Title({ id, className = '', children }: { id: string; className?: string; children: ReactNode }) {
  return (
    <h2 id={id} className={`font-display text-[clamp(2.5rem,6vw,5.5rem)] leading-[0.92] font-bold tracking-[-0.035em] text-screen ${className}`}>
      {children}
    </h2>
  );
}

/** A picture of the product. The captures end in the demo site's footer, which isn't part of it, so the foot is cropped. */
function Shot({ src, alt }: { src: string; alt: string }) {
  return (
    <img src={MEDIA + src} alt={alt} loading="lazy" decoding="async" className="block aspect-[1280/764] w-full rounded-xl object-cover object-top" />
  );
}
