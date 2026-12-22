import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import type { ShowPhase } from '../pov/showEngine';
import type { SeatScore } from '../scoring/score';
import type { SeatTraits } from '../selection/traits';
import type { SeatRow } from '../selection/rows';
import type { ScenePalette } from '../theme';
import type { Hall, Seat, Vec3 } from '../types';
import type { PickerActions, PickerState, PickerStore } from './store';

/** Everything derived from the hall that the picker's parts share. Read-only. */
export interface HallData {
  hall: Hall;
  palette: ScenePalette;
  rows: SeatRow[];
  seatById: Map<string, Seat>;
  /** Internal: picks the seats "Seats together" suggests. Never shown to buyers. */
  scores: Map<string, SeatScore>;
  /** What each seat is like, in plain words. */
  traits: Map<string, SeatTraits>;
  formatPrice: (price: number) => string;
  /** What the idle screen shows: the film's title, or the hall's name. */
  screenTitle: string;
}

export const HallDataContext = createContext<HallData | null>(null);
export const PickerStoreContext = createContext<PickerStore | null>(null);

export function useHallData(): HallData {
  const data = useContext(HallDataContext);
  if (!data) throw new Error('useHallData must be used inside <SeatPicker>');
  return data;
}

export function usePickerStore(): PickerStore {
  const store = useContext(PickerStoreContext);
  if (!store) throw new Error('usePickerStore must be used inside <SeatPicker>');
  return store;
}

/** Select from this picker's store. Return primitives or stable references. */
export function usePicker<T>(selector: (state: PickerState & PickerActions) => T): T {
  return useStore(usePickerStore(), selector);
}

/** What the hall needs from whatever runs the film and the house lights. */
export interface HallShow {
  readonly video: HTMLVideoElement;
  /** Average color of the picture (sRGB 0-1) and how bright it is. */
  readonly spill: { r: number; g: number; b: number; luminance: number };
  /** House lights now: 1 = fully on, 0 = out. */
  houseLevel(): number;
  /** The picture's brightness, 0-1. Default 1. */
  pictureLevel?(): number;
  subscribe(listener: () => void): () => void;
  getSnapshot(): { phase: ShowPhase; aspect: number };
  setListener(position: Vec3, forward: Vec3, up: Vec3): void;
}

/**
 * The trailer show (video, sound, house lights), once someone has sat down in
 * a picker with a trailer. Null before then and without a trailer.
 */
export const ShowContext = createContext<HallShow | null>(null);

export function useShow(): HallShow | null {
  return useContext(ShowContext);
}
