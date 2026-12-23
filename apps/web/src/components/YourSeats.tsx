import type { Movie } from '../data/movies';
import type { Showtime } from '../data/showtimes';
import type { TicketSeat } from '../state/booking';
import { useShowing } from '../state/cinema';
import { FilmStill } from './FilmStill';
import { SeatPlan } from './SeatPlan';

/** The hall as it will be: the film on the screen, its light on the rows, and your seats lit. Decorative: the seats are named beside it. */
export function YourSeats({ showtime, seats, className = '' }: { showtime: Showtime & { movie: Movie }; seats: readonly TicketSeat[]; className?: string }) {
  const { movie } = showtime;
  const { hall } = useShowing(showtime);
  return (
    <div className={`relative isolate overflow-hidden rounded-2xl bg-stage px-5 py-8 sm:px-10 sm:py-10 ${className}`} aria-hidden="true">
      {/* The film's light, falling from the screen onto the rows. */}
      <div
        className="absolute inset-x-0 top-0 -z-10 h-4/5 opacity-35"
        style={{ background: `radial-gradient(70% 75% at 50% 22%, ${movie.still.glow}, transparent)` }}
      />
      <FilmStill movie={movie} className="mx-auto w-full max-w-[27rem] rounded-[3px]" />
      <SeatPlan hall={hall} yours={seats.map((s) => s.id)} screen={false} className="mx-auto mt-6 h-64 w-full sm:mt-8 sm:h-[21rem]" />
    </div>
  );
}
