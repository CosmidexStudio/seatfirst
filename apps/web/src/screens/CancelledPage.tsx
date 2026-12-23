'use client';

import type { ReactNode } from 'react';
import { ScreenMessage } from '../components/ScreenMessage';
import type { Movie } from '../data/movies';
import { formatDay, formatTime, type Showtime } from '../data/showtimes';
import { usePageTitle } from '../hooks';
import { paths } from '../paths';

/** For moviegoers with a link, seats or a ticket to a showing the cinema has taken out of the program. */
export function CancelledPage({ showtime, children }: { showtime: Showtime & { movie: Movie }; children?: ReactNode }) {
  usePageTitle('Showing cancelled');
  return (
    <ScreenMessage title="This showing was cancelled" href={paths.movie(showtime.movieId)} action="Other showings">
      {showtime.movie.title} won’t play on {formatDay(showtime.date, null)} at {formatTime(showtime.time)}. {children}
    </ScreenMessage>
  );
}
