import { FilmStill } from '../components/FilmStill';
import { Showtimes } from '../components/Showtimes';
import { PageShell } from '../components/SiteHeader';
import type { Movie } from '../data/movies';
import { formatRuntime } from '../format';

export function MoviePage({ movie }: { movie: Movie }) {
  return (
    <PageShell bleed>
      <article>
        {/* The film's picture across the window, sinking into the dark where the words start. */}
        <div className="relative overflow-hidden">
          <FilmStill movie={movie} titled={false} className="h-[22rem] w-full [mask-image:linear-gradient(to_top,transparent_2%,black_40%)] sm:h-[min(38rem,68vh)]" />
          <div className="absolute inset-0 bg-[linear-gradient(to_top,var(--color-auditorium)_2%,rgb(7_5_5/0.55)_34%,transparent_70%)]" aria-hidden="true" />
        </div>

        <div className="relative mx-auto -mt-28 w-full max-w-[96rem] px-5 sm:-mt-40 sm:px-10">
          <h1 tabIndex={-1} className="title max-w-[14ch] outline-none">
            {movie.title}
          </h1>
          <div className="mt-6 grid gap-x-20 gap-y-5 lg:mt-8 lg:grid-cols-[1fr_1.35fr]">
            <div>
              <p className="text-xl leading-snug font-medium text-screen">{movie.tagline}</p>
              <p className="mt-2 text-usher">
                {movie.genres.join(' and ')}, {formatRuntime(movie.runtime)}, rated {movie.certificate}
              </p>
            </div>
            <p className="max-w-[62ch] text-lg leading-relaxed text-usher">{movie.synopsis}</p>
          </div>
        </div>
      </article>

      <section aria-labelledby="showtimes-title" className="mx-auto w-full max-w-[96rem] px-5 pt-20 pb-28 sm:px-10 md:pt-28">
        <h2 id="showtimes-title" className="font-display text-5xl leading-[0.9] font-extrabold text-screen sm:text-6xl">
          Pick a showing
        </h2>
        <p className="mt-4 text-usher">Every seat still free is red.</p>
        <Showtimes movieId={movie.id} />
      </section>
    </PageShell>
  );
}
