import { describe, expect, it } from 'vitest';
import { movies } from './movies';
import { findShowtime, formatDay, formatTime, freeSeats, hallForShowtime, showtimesFor, upcomingDates } from './showtimes';

const now = new Date(2026, 11, 19, 10, 0);

describe('showtimes', () => {
  it('lists the next three days', () => {
    expect(upcomingDates(now)).toEqual(['2026-12-19', '2026-12-20', '2026-12-21']);
    // Across a month end.
    expect(upcomingDates(new Date(2026, 11, 31))).toEqual(['2026-12-31', '2027-01-01', '2027-01-02']);
  });

  it('gives every movie one to three shows in each of the three halls, the same each time', () => {
    for (const movie of movies) {
      const shows = showtimesFor(movie.id, '2026-12-19');
      for (const key of ['stadium', 'recliners', 'grand']) {
        const n = shows.filter((s) => s.hallKey === key).length;
        expect(n).toBeGreaterThanOrEqual(1);
        expect(n).toBeLessThanOrEqual(3);
      }
      expect(showtimesFor(movie.id, '2026-12-19')).toEqual(shows);
    }
  });

  it('reads a showtime id back', () => {
    const show = showtimesFor('static-bloom', '2026-12-20')[0]!;
    expect(findShowtime(show.id)).toMatchObject({ ...show, movie: { id: 'static-bloom' } });
    expect(findShowtime('static-bloom--2026-12-20--attic--1930')).toBeUndefined();
    expect(findShowtime('nope--2026-12-20--grand--1930')).toBeUndefined();
  });

  it('gives each show its own bookings, and adds seats booked here', () => {
    const [a, b] = showtimesFor('lanternfall', '2026-12-19').filter((s) => s.hallKey === 'grand').concat(
      showtimesFor('lanternfall', '2026-12-20').filter((s) => s.hallKey === 'grand'),
    );
    const hallA = hallForShowtime(a!);
    const hallB = hallForShowtime(b!);
    expect(hallA.seats.length).toBe(hallB.seats.length);
    expect(hallA.seats.map((s) => s.status)).not.toEqual(hallB.seats.map((s) => s.status));

    const free = hallA.seats.find((s) => s.status === 'available')!;
    const after = hallForShowtime(a!, [free.id]);
    expect(after.seats.find((s) => s.id === free.id)!.status).toBe('booked');
    expect(freeSeats(after)).toBe(freeSeats(hallA) - 1);
  });

  it('formats days and times', () => {
    expect(formatDay('2026-12-19', now)).toBe('Today');
    expect(formatDay('2026-12-20', now)).toBe('Tomorrow');
    expect(formatDay('2026-12-21', now)).toBe('Mon, Dec 21');
    expect(formatTime('19:30')).toBe('7:30 PM');
  });
});
