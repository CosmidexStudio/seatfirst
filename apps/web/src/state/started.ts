import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import type { HallKey } from '../data/cinemaHalls';

interface Started {
  /** Halls whose prices someone has looked at. */
  checked: HallKey[];
  /** The getting started list is finished, or was put away. */
  closed: boolean;
}

const KEY = 'seatfirst:started';
const NOT_YET: Started = { checked: [], closed: false };

/** What the getting started list can't tell from the halls and showings themselves. Kept in localStorage. */
export const startedStore = createStore<Started>()(() => NOT_YET);

function read(): Started {
  try {
    return { ...NOT_YET, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Started>) };
  } catch {
    return NOT_YET;
  }
}

if (typeof window !== 'undefined') {
  // Added after the store starts empty: React's first draw then matches the server's.
  startedStore.setState(read());
  startedStore.subscribe((s) => {
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch {
      // Storage full or blocked: the list just starts over next time.
    }
  });
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) startedStore.setState(read());
  });
}

export const useStarted = <T>(selector: (state: Started) => T): T => useStore(startedStore, selector);

export const markChecked = (hallKey: HallKey) => startedStore.setState((s) => (s.checked.includes(hallKey) ? s : { checked: [...s.checked, hallKey] }));

export const setStartClosed = (closed: boolean) => startedStore.setState((s) => (s.closed === closed ? s : { closed }));
