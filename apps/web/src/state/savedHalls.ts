import { useSyncExternalStore } from 'react';
import type { DraftSettings, HallDraft } from '@seatfirst/seat-picker/core';

/** A hall imported on this device: its draft and settings, from which the hall is built. */
export interface SavedHall {
  id: string;
  name: string;
  savedAt: number;
  draft: HallDraft;
  settings: DraftSettings;
}

const KEY = 'seatfirst:halls';
/** Where halls were kept when the product was called SeatDex. */
const OLD_KEY = 'seatdex:halls';
const listeners = new Set<() => void>();
let cache: SavedHall[] | null = null;
const NONE: SavedHall[] = [];

function read(): SavedHall[] {
  if (cache) return cache;
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY) ?? '[]');
    cache = Array.isArray(parsed) ? (parsed as SavedHall[]) : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(list: SavedHall[]) {
  cache = list;
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    throw new Error("This browser's storage is full. Delete a saved hall, or download this one instead.");
  }
  listeners.forEach((l) => l());
}

export const savedHalls = {
  list: read,
  get: (id: string) => read().find((h) => h.id === id),
  /** Save (or replace, same id). Newest first. */
  save(hall: SavedHall) {
    write([hall, ...read().filter((h) => h.id !== hall.id)]);
  },
  remove(id: string) {
    write(read().filter((h) => h.id !== id));
  },
};

/** A new id from a hall's name. */
export function hallId(name: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'hall';
  return `${slug}-${Math.random().toString(36).slice(2, 7)}`;
}

export function useSavedHalls(): SavedHall[] {
  return useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      const onStorage = (e: StorageEvent) => {
        if (e.key === KEY) {
          cache = null;
          onChange();
        }
      };
      window.addEventListener('storage', onStorage);
      return () => {
        listeners.delete(onChange);
        window.removeEventListener('storage', onStorage);
      };
    },
    read,
    () => NONE,
  );
}
