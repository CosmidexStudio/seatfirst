import { describe, expect, it } from 'vitest';
import { createCinemaStore } from '../state/cinema';
import { partiesFor } from './sales';
import { NO_SCHEDULE, clashOf, endOf, hasStarted, newShowing, nextFree, scheduled } from './schedule';
import { minutesOf, program, type Showtime } from './showtimes';

const date = '2026-12-19';
const film = 'lanternfall';
const at = (time: string): Showtime => ({ id: time, movieId: film, date, time, hallKey: 'stadium' });
const length = endOf(at('10:00')) - 600;

describe('the schedule', () => {
  it('is the program until staff change it', () => {
    expect(scheduled([date], NO_SCHEDULE).map((s) => s.id).sort()).toEqual(program(date).map((s) => s.id).sort());
  });

  it('adds, retimes and cancels, and lasts', () => {
    const data = new Map<string, string>();
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) } as unknown as Storage;
    const store = createCinemaStore(storage, () => 5);
    const [first, second] = program(date) as [Showtime, Showtime];
    const extra = newShowing(film, date, 'grand', '23:05', store.getState().schedule);
    store.getState().addShowing(extra);
    store.getState().retime(first.id, '10:05');
    store.getState().setCancelled(second.id, true);

    const { schedule } = createCinemaStore(storage).getState();
    const shows = scheduled([date], schedule);
    expect(shows.find((s) => s.id === first.id)?.time).toBe('10:05');
    expect(schedule.times[first.id]?.at).toBe(5);
    expect(shows.some((s) => s.id === second.id)).toBe(false);
    expect(shows.at(-1)).toEqual(extra);
    store.getState().setCancelled(second.id, false);
    expect(scheduled([date], store.getState().schedule)).toHaveLength(program(date).length + 1);
  });

  it('leaves out showings in a hall this browser doesn’t have', () => {
    expect(scheduled([date], { ...NO_SCHEDULE, added: [{ ...at('23:05'), hallKey: 'gone-abc12', added: true }] })).toHaveLength(program(date).length);
  });

  it('never gives two showings one id', () => {
    const taken = program(date)[0]!;
    const again = newShowing(taken.movieId, date, taken.hallKey, taken.time, NO_SCHEDULE);
    const third = newShowing(taken.movieId, date, taken.hallKey, taken.time, { ...NO_SCHEDULE, added: [again] });
    expect(new Set([taken.id, again.id, third.id]).size).toBe(3);
  });

  it('starts what staff add with nobody in it', () => {
    expect(partiesFor(newShowing(film, date, 'stadium', '23:05', NO_SCHEDULE))).toEqual([]);
  });

  it('finds films that overlap or leave no time to clean', () => {
    const others = [at('12:00'), at('18:00')];
    expect(clashOf(others, 12 * 60 + 30, length)).toMatchObject({ show: { time: '12:00' }, gap: 30 - length });
    expect(clashOf(others, 12 * 60 + length + 10, length)?.gap).toBe(10);
    expect(clashOf(others, 12 * 60 + length + 30, length)).toBeNull();
    // One that runs into the next film counts too.
    expect(clashOf(others, 17 * 60, length)!.gap).toBeLessThan(0);
  });

  it('finds the next start that fits', () => {
    const others = [at('12:00'), at('18:00')];
    const next = nextFree(others, length, 11 * 60)!;
    expect(minutesOf(next)).toBeGreaterThanOrEqual(12 * 60 + length + 30);
    expect(clashOf(others, minutesOf(next), length)).toBeNull();
    expect(nextFree(Array.from({ length: 16 }, (_, i) => at(`${String(8 + i).padStart(2, '0')}:00`)), length, 0)).toBeNull();
  });

  it('knows when a showing has started', () => {
    const show = at('19:30');
    expect(hasStarted(show, new Date(2026, 11, 19, 19, 29))).toBe(false);
    expect(hasStarted(show, new Date(2026, 11, 19, 19, 30))).toBe(true);
    expect(hasStarted(show, new Date(2026, 11, 18, 23, 0))).toBe(false);
    expect(hasStarted(show, new Date(2026, 11, 20, 8, 0))).toBe(true);
  });
});
