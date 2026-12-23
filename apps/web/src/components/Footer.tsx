import Link from 'next/link';
import { movies } from '../data/movies';
import { paths } from '../paths';
import { Logo } from './Logo';

const link = 'underline decoration-seam underline-offset-2 hover:text-screen';

/** The credit for the trailer and the made-up data, which every page carries. */
function Credits() {
  return (
    <p>
      The halls and bookings in this demo are made up. Trailer: <cite>Sintel</cite> © Blender Foundation,{' '}
      <a className={link} href="https://durian.blender.org/" target="_blank" rel="noreferrer">
        durian.blender.org
      </a>
      , licensed{' '}
      <a className={link} href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">
        CC BY 3.0
      </a>
      .
    </p>
  );
}

/**
 * The site footer. `full` on content pages: the product's links and the credits.
 * Otherwise one slim line, for under the seat picker.
 */
export function Footer({ full = false }: { full?: boolean }) {
  if (!full) {
    return (
      <footer className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-white/[0.06] bg-auditorium px-4 py-2.5 text-xs text-usher sm:px-6">
        <p>
          <span className="text-sm font-semibold text-screen">Seatfirst</span> by Cosmidex Studio
        </p>
        <Credits />
      </footer>
    );
  }

  const columns = [
    {
      title: 'Product',
      links: [
        ['Overview', paths.home()],
        ['Try your hall', paths.import()],
        ['Open a sample drawing', paths.importSample()],
        ['For cinemas', paths.cinema()],
      ],
    },
    {
      title: 'Demo cinema',
      links: [['Now showing', paths.demo()], ...movies.slice(0, 3).map((m) => [m.title, paths.movie(m.id)] as const)],
    },
  ];

  return (
    <footer className="border-t border-white/[0.06] bg-stage/60 backdrop-blur-xl">
      <div className="mx-auto grid w-full max-w-[96rem] gap-10 px-5 py-14 sm:px-10 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-[0.9375rem] leading-relaxed text-usher">
            A 3D seat picker for cinemas, so moviegoers can sit in a seat before they book it.
          </p>
        </div>
        {columns.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <h2 className="text-sm font-semibold text-screen">{col.title}</h2>
            <ul className="mt-4 space-y-2.5 text-[0.9375rem] text-usher">
              {col.links.map(([label, href]) => (
                <li key={label}>
                  <Link href={href} className="hover:text-screen">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-white/[0.06]">
        <div className="mx-auto flex w-full max-w-[96rem] flex-wrap justify-between gap-x-8 gap-y-2 px-5 py-6 text-xs leading-relaxed text-usher sm:px-10">
          <p>Made by Cosmidex Studio</p>
          <Credits />
        </div>
      </div>
    </footer>
  );
}
