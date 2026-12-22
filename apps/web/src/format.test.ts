import { describe, expect, it } from 'vitest';
import { describeSeats, formatCountdown, formatMoney, formatRuntime } from './format';

describe('format', () => {
  it('describes seats by row, joining neighbors', () => {
    expect(describeSeats([{ row: 'K', number: 6 }])).toBe('Row K, seat 6');
    expect(
      describeSeats([
        { row: 'K', number: 7 },
        { row: 'K', number: 6 },
        { row: 'K', number: 8 },
      ]),
    ).toBe('Row K, seats 6–8');
    expect(
      describeSeats([
        { row: 'L', number: 2 },
        { row: 'K', number: 6 },
        { row: 'K', number: 9 },
      ]),
    ).toBe('Row K, seats 6 and 9 and row L, seat 2');
  });

  it('formats money, runtimes and countdowns', () => {
    expect(formatMoney(14.5)).toBe('$14.50');
    expect(formatRuntime(118)).toBe('1 h 58 min');
    expect(formatRuntime(120)).toBe('2 h');
    expect(formatCountdown(9 * 60_000 + 1500)).toBe('9:02');
    expect(formatCountdown(-5)).toBe('0:00');
  });
});
