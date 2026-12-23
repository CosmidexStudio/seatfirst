import type { KeyboardEvent } from 'react';
import { neighborSeat, type SeatDirection } from '../selection/navigation';
import { useHallData, usePickerStore } from './context';

const ARROWS: Record<string, SeatDirection> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
};

/**
 * Arrow keys move the seat focus (up is toward the screen), Enter or Space
 * selects, V sits in the seat, Escape lets go. In the seat view, arrow keys
 * move you to the next seat and Escape stands up. Returns the id that gained
 * focus, if any, so a caller can move DOM focus along with it.
 */
export function useSeatKeys() {
  const { rows, scores } = useHallData();
  const store = usePickerStore();

  return (e: KeyboardEvent): string | null => {
    const s = store.getState();
    const direction = ARROWS[e.key];

    // Side by side: no seat to move between (Escape is handled by the view).
    if (s.compare?.second) return null;

    if (s.pov) {
      if (direction) {
        e.preventDefault();
        const next = neighborSeat(rows, s.pov, direction);
        if (next) s.enterPov(next.id);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const seat = rows.flatMap((r) => r.seats).find((x) => x.id === s.pov);
        if (seat) s.toggleSeat(seat);
      } else if (e.key === 'Escape') {
        s.exitPov();
      }
      return null;
    }

    if ((e.key === 'v' || e.key === 'V') && s.focused) {
      e.preventDefault();
      if (s.compare) s.pickCompare(s.focused);
      else s.enterPov(s.focused);
      return null;
    }
    if (direction) {
      e.preventDefault();
      const next = s.focused ? neighborSeat(rows, s.focused, direction) : startingSeat();
      if (next) {
        s.setHovered(null);
        s.setFocused(next.id);
        return next.id;
      }
      return null;
    }
    if ((e.key === 'Enter' || e.key === ' ') && s.focused) {
      e.preventDefault();
      const seat = rows.flatMap((r) => r.seats).find((x) => x.id === s.focused);
      if (seat) s.toggleSeat(seat);
      return null;
    }
    if (e.key === 'Escape' && s.focused) {
      s.setFocused(null);
    }
    return null;
  };

  /** Start from the seat last picked, else from the best free seat, a useful place to land. */
  function startingSeat() {
    const last = store.getState().selected.at(-1);
    const picked = last && rows.flatMap((r) => r.seats).find((x) => x.id === last);
    if (picked) return picked;
    let best = rows[Math.floor(rows.length / 2)]?.seats[0] ?? null;
    let bestScore = -1;
    for (const row of rows) {
      for (const seat of row.seats) {
        const total = scores.get(seat.id)?.total ?? 0;
        if (seat.status === 'available' && total > bestScore) {
          best = seat;
          bestScore = total;
        }
      }
    }
    return best;
  }
}
