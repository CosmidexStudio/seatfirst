/** Every address on the site, in one place. */
export const paths = {
  home: () => '/',
  demo: () => '/demo',
  movie: (movieId: string) => `/movies/${encodeURIComponent(movieId)}`,
  seats: (showtimeId: string, seat?: string) =>
    `/seats/${encodeURIComponent(showtimeId)}${seat ? `?seat=${encodeURIComponent(seat)}` : ''}`,
  checkout: () => '/checkout',
  ticket: (reference: string) => `/tickets/${encodeURIComponent(reference)}`,
  import: () => '/import',
  importSample: () => '/import?sample=dxf',
  importHall: (hallId: string) => `/import?hall=${encodeURIComponent(hallId)}`,
  hall: (hallId: string) => `/halls/${encodeURIComponent(hallId)}`,
};

/** A full link to a path, for sharing. Browser only. */
export function absoluteUrl(path: string): string {
  return new URL(path, window.location.origin).toString();
}
