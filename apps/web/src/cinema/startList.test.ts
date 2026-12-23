import { describe, expect, it } from 'vitest';
import type { Showtime } from '../data/showtimes';
import { START_STEPS, startProgress } from './startList';

const show = (hallKey: string) => ({ id: `x-${hallKey}`, hallKey }) as Showtime;
const no = () => false;

describe('getting the first hall on sale', () => {
  it('starts with bringing one in, whatever the sample halls show', () => {
    expect(startProgress([], [show('stadium')], no)).toMatchObject({ hallKey: null, show: null, now: 0 });
  });

  it('goes on with the newest hall', () => {
    expect(startProgress(['new', 'old'], [], no)).toMatchObject({ hallKey: 'new', now: 1 });
    expect(startProgress(['new', 'old'], [], (k) => k === 'new')).toMatchObject({ now: 2 });
  });

  it('sticks with a hall that is already selling', () => {
    expect(startProgress(['new', 'old'], [show('stadium'), show('old')], () => true)).toMatchObject({ hallKey: 'old', show: { hallKey: 'old' }, now: 3 });
  });

  it('comes back to the prices when a film went in first', () => {
    const { done, now } = startProgress(['new'], [show('new')], no);
    expect(done).toEqual([true, false, true, false]);
    expect(now).toBe(1);
    expect(done).toHaveLength(START_STEPS.length);
  });
});
