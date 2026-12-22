/**
 * The demo's films. Every title, story and poster is invented for Seatfirst;
 * none of them is a real film.
 */

export type PosterMotif = 'lanterns' | 'waves' | 'bloom' | 'orbits' | 'road' | 'orchard';

export interface Poster {
  motif: PosterMotif;
  /** Background, a deeper or lighter second tone, the accent, and the title color. */
  colors: { ground: string; depth: string; accent: string; ink: string };
}

/** How the film's wide still (public/media/films/<id>.svg) carries its title on a cinema screen. */
export interface Still {
  title: string[];
  /** Middle of the title as shares of the screen's width and height, and its letters' size as a share of the width. */
  place: { x: number; y: number; size: number };
  ink: string;
  /** The light the picture throws into the hall. */
  glow: string;
}

export interface Movie {
  id: string;
  title: string;
  tagline: string;
  synopsis: string;
  genres: string[];
  runtime: number;
  certificate: 'G' | 'PG' | 'PG-13' | 'R';
  poster: Poster;
  still: Still;
}

export const movies: readonly Movie[] = [
  {
    id: 'lanternfall',
    title: 'Lanternfall',
    tagline: 'Every light that rises has to land somewhere.',
    synopsis:
      'On the one night a year when the river town sends its lanterns into the sky, a ferry pilot finds one that came back down with a letter inside. Following its sender leads her up the valley, past the old dam, to a village that was supposed to have been flooded forty years ago.',
    genres: ['Fantasy', 'Adventure'],
    runtime: 118,
    certificate: 'PG',
    poster: { motif: 'lanterns', colors: { ground: '#0d2630', depth: '#163b47', accent: '#f2a541', ink: '#fdf1d6' } },
    still: { title: ['Lanternfall'], place: { x: 0.5, y: 0.44, size: 0.15 }, ink: '#fff3d9', glow: '#d98a3c' },
  },
  {
    id: 'low-tide-at-marrow-bay',
    title: 'Low Tide at Marrow Bay',
    tagline: 'The sea keeps what you give it. Until it doesn’t.',
    synopsis:
      'When the lowest tide in a century uncovers a car on the seabed of a quiet harbor town, the retired harbormaster is the only one who remembers who drove it. He has six hours before the water comes back, and most of the town would rather he forgot again.',
    genres: ['Mystery', 'Thriller'],
    runtime: 104,
    certificate: 'PG-13',
    poster: { motif: 'waves', colors: { ground: '#18283a', depth: '#2c4459', accent: '#e2523f', ink: '#e9f0f5' } },
    still: { title: ['Low tide at', 'Marrow Bay'], place: { x: 0.68, y: 0.3, size: 0.094 }, ink: '#f1f6f9', glow: '#7fa6c4' },
  },
  {
    id: 'static-bloom',
    title: 'Static Bloom',
    tagline: 'Something is growing in the signal.',
    synopsis:
      'A night-shift engineer at a deep-space listening station notices that the noise from a dead probe has started to repeat, then to change. As the pattern grows into something like a garden, the crew has to decide whether they are hearing a message or becoming one.',
    genres: ['Science fiction'],
    runtime: 127,
    certificate: 'PG-13',
    poster: { motif: 'bloom', colors: { ground: '#130d26', depth: '#26164a', accent: '#ff4fa3', ink: '#7ff3ff' } },
    still: { title: ['Static', 'Bloom'], place: { x: 0.27, y: 0.31, size: 0.115 }, ink: '#c9faff', glow: '#c545b8' },
  },
  {
    id: 'paper-satellites',
    title: 'Paper Satellites',
    tagline: 'Fold it right and it will fly.',
    synopsis:
      'Nine-year-old Oona folds a paper satellite for the school science fair and, to everyone’s surprise, it reaches orbit. Now it is sending postcards home, and Oona and her grandfather have to build a paper rocket of their own to bring it back before the rain season.',
    genres: ['Animation', 'Family'],
    runtime: 96,
    certificate: 'G',
    poster: { motif: 'orbits', colors: { ground: '#f1e3c4', depth: '#e4cfa3', accent: '#ef6f52', ink: '#22305c' } },
    still: { title: ['Paper', 'satellites'], place: { x: 0.36, y: 0.31, size: 0.108 }, ink: '#22305c', glow: '#ffdc9c' },
  },
  {
    id: 'nine-miles-of-night',
    title: 'Nine Miles of Night',
    tagline: 'One road. No lights. No way back.',
    synopsis:
      'A courier agrees to drive one sealed case across the salt flats before sunrise. Nine miles in, her headlights fail, her radio picks up her own voice, and the car that has been following her since the border switches its lights off too.',
    genres: ['Action', 'Thriller'],
    runtime: 112,
    certificate: 'R',
    poster: { motif: 'road', colors: { ground: '#0a0e1c', depth: '#1a2036', accent: '#ffd23f', ink: '#ffffff' } },
    still: { title: ['Nine miles of night'], place: { x: 0.5, y: 0.3, size: 0.115 }, ink: '#ffffff', glow: '#5a6fc0' },
  },
  {
    id: 'the-quiet-orchard',
    title: 'The Quiet Orchard',
    tagline: 'Some harvests take a lifetime.',
    synopsis:
      'Three estranged sisters return to their late mother’s apple orchard for one last harvest before it is sold. Between the early frosts and the long evenings, they find the ledger she kept of every tree she planted, and the name of each person it was planted for.',
    genres: ['Drama'],
    runtime: 121,
    certificate: 'PG-13',
    poster: { motif: 'orchard', colors: { ground: '#1d301e', depth: '#f2b087', accent: '#d9463a', ink: '#f7ead3' } },
    still: { title: ['The quiet', 'orchard'], place: { x: 0.31, y: 0.31, size: 0.108 }, ink: '#fff5e2', glow: '#f0a06a' },
  },
];

export function findMovie(id: string): Movie | undefined {
  return movies.find((m) => m.id === id);
}

/** The film's wide picture. */
export const stillSrc = (movie: Movie) => `/media/films/${movie.id}.svg`;
