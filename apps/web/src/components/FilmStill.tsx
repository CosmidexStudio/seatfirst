import { stillSrc, type Movie } from '../data/movies';

/** A film's wide still, the shape of a cinema screen, with its title where the hall's screen has it. Decorative: the title is in the page text too. */
export function FilmStill({ movie, titled = true, className = '' }: { movie: Movie; titled?: boolean; className?: string }) {
  const { title, place, ink, glow } = movie.still;
  return (
    <div className={`@container relative aspect-[2.39] overflow-hidden ${className}`} style={{ background: glow }} aria-hidden="true">
      <img src={stillSrc(movie)} alt="" decoding="async" className="absolute inset-0 size-full object-cover" />
      {titled && (
        <p
          className="absolute -translate-1/2 text-center font-display leading-[0.88] font-extrabold tracking-[-0.01em] whitespace-nowrap"
          style={{ left: `${place.x * 100}%`, top: `${place.y * 100}%`, fontSize: `${place.size * 100}cqw`, color: ink }}
        >
          {title.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
