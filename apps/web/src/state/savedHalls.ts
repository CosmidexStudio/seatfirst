import { useSyncExternalStore } from 'react';
import { savedHalls, type SavedHall } from '../data/savedHalls';

const NONE: SavedHall[] = [];

/** The halls imported in this browser, newest first, kept up to date. */
export function useSavedHalls(): SavedHall[] {
  return useSyncExternalStore(savedHalls.subscribe, savedHalls.list, () => NONE);
}
