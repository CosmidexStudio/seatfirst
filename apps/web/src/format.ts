import type { TicketSeat } from './state/booking';

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** "$14.50" */
export const formatMoney = (amount: number) => money.format(amount);

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

/** "$1,520", for sums where cents don't matter. */
export const formatDollars = (amount: number) => dollars.format(amount);

/** "1 h 58 min" */
export function formatRuntime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** "9:41" for a countdown. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/**
 * Seats grouped by row, with runs of neighbors joined:
 * "Row K, seats 6–8 and row L, seat 2".
 */
export function describeSeats(seats: readonly Pick<TicketSeat, 'row' | 'number'>[]): string {
  const byRow = new Map<string, number[]>();
  for (const s of seats) byRow.set(s.row, [...(byRow.get(s.row) ?? []), s.number]);
  const parts = [...byRow.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([row, numbers]) => {
      const sorted = [...numbers].sort((a, b) => a - b);
      const runs: string[] = [];
      let start = sorted[0]!;
      let prev = start;
      for (const n of [...sorted.slice(1), Number.NaN]) {
        if (n === prev + 1) {
          prev = n;
          continue;
        }
        runs.push(start === prev ? `${start}` : `${start}–${prev}`);
        start = n;
        prev = n;
      }
      const label = sorted.length === 1 ? 'seat' : 'seats';
      return `row ${row}, ${label} ${joinList(runs)}`;
    });
  const text = joinList(parts);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "A, B and C" */
export function joinList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}
