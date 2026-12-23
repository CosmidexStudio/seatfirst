import { describe, expect, it } from 'vitest';
import { movies } from './movies';
import { HALL_KEYS, findShowtime, firstShowtime, formatDay, formatTime, minutesOf, program, showtimesFor, upcomingDates } from './showtimes';

const now = new Date(2026, 11, 19, 10, 0);

describe('showtimes', () => {
  it('lists the next three days', () => {
    expect(upcomingDates(now)).toEqual(['2026-12-19', '2026-12-20', '2026-12-21']);
    // Across a month end.
    expect(upcomingDates(new Date(2026, 11, 31))).toEqual(['2026-12-31', '2027-01-01', '2027-01-02']);
  });

  it('never has two films in a hall at once, and shows every film every day', () => {
    for (let day = 1; day <= 28; day++) {
      const date = `2026-12-${String(day).padStart(2, '0')}`;
      const shows = program(date);
      expect(program(date)).toEqual(shows);
      for (const key of HALL_KEYS) {
        const inHall = shows.filter((s) => s.hallKey === key);
        expect(inHall.length).toBeGreaterThanOrEqual(4);
        inHall.slice(1).forEach((show, i) => {
          const before = inHall[i]!;
          const ends = minutesOf(before.time) + movies.find((m) => m.id === before.movieId)!.runtime;
          expect(minutesOf(show.time) - ends).toBeGreaterThanOrEqual(30);
        });
      }
      for (const movie of movies) expect(showtimesFor(movie.id, date).length).toBeGreaterThanOrEqual(2);
      expect(new Set(shows.map((s) => s.id)).size).toBe(shows.length);
    }
    expect(firstShowtime('grand', now)).toMatchObject({ hallKey: 'grand', date: '2026-12-19' });
  });

  it('reads a showtime id back', () => {
    const show = showtimesFor('static-bloom', '2026-12-20')[0]!;
    expect(findShowtime(show.id)).toMatchObject({ ...show, movie: { id: 'static-bloom' } });
    expect(findShowtime('static-bloom--2026-12-20--attic--1930')).toBeUndefined();
    expect(findShowtime('nope--2026-12-20--grand--1930')).toBeUndefined();
  });

  it('formats days and times', () => {
    expect(formatDay('2026-12-19', now)).toBe('Today');
    expect(formatDay('2026-12-20', now)).toBe('Tomorrow');
    expect(formatDay('2026-12-21', now)).toBe('Mon, Dec 21');
    expect(formatTime('19:30')).toBe('7:30 PM');
  });
});
