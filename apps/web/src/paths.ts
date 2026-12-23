/** Every address on the site, in one place. */
export const paths = {
  home: () => '/',
  demo: () => '/demo',
  movie: (movieId: string) => `/movies/${encodeURIComponent(movieId)}`,
  seats: (showtimeId: string, seat?: string) =>
    `/seats/${encodeURIComponent(showtimeId)}${seat ? `?seat=${encodeURIComponent(seat)}` : ''}`,
  checkout: () => '/checkout',
  ticket: (reference: string) => `/tickets/${encodeURIComponent(reference)}`,
  /** The way from the hall's door to the seats on a ticket. */
  findSeat: (reference: string) => `/tickets/${encodeURIComponent(reference)}/seat`,
  import: () => '/import',
  importSample: () => '/import?sample=dxf',
  /** A made-up hall, with every step pointed out. */
  importPractice: () => '/import?practice=1',
  importHall: (hallId: string) => `/import?hall=${encodeURIComponent(hallId)}`,
  /** The staff's day; with a hall, ready to put a film in it. */
  cinema: (addTo?: string) => `/cinema${addTo ? `?add=${encodeURIComponent(addTo)}` : ''}`,
  /** One showing for the staff, with a booking open. */
  cinemaShowing: (showtimeId: string, reference?: string) =>
    `/cinema/showings/${encodeURIComponent(showtimeId)}${reference ? `?booking=${encodeURIComponent(reference)}` : ''}`,
  cinemaHalls: () => '/cinema/halls',
  cinemaHall: (hallKey: string, view?: 'sales') => `/cinema/halls/${encodeURIComponent(hallKey)}${view ? `?view=${view}` : ''}`,
  hall: (hallId: string) => `/halls/${encodeURIComponent(hallId)}`,
};

/** A full link to a path, for sharing. Browser only. */
export function absoluteUrl(path: string): string {
  return new URL(path, window.location.origin).toString();
}
