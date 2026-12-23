import { createStore } from 'zustand/vanilla';
import type { ViewerHeight } from '../scoring/eye';
import { STATUS_TEXT } from '../selection/navigation';
import type { Seat } from '../types';

/** How long selected seats are held (mock). */
export const HOLD_MS = 10 * 60 * 1000;

export type PickerView = '3d' | 'map';

export interface Notice {
  id: number;
  text: string;
}

export interface Suggestion {
  ids: string[];
}

export interface PickerState {
  maxSelectable: number;
  /** Selected seat ids, in the order they were picked. */
  selected: string[];
  /** Seat under the mouse pointer. */
  hovered: string | null;
  /** Seat with keyboard focus (or last tapped on touch screens). */
  focused: string | null;
  view: PickerView;
  /** This device can draw the hall. Without it the map does everything but the seat view. */
  can3d: boolean;
  /** A "best seats together" result waiting for the user to accept or dismiss. */
  suggestion: Suggestion | null;
  /** When the current hold runs out (ms since epoch), or null with nothing selected. */
  holdExpiresAt: number | null;
  notice: Notice | null;
  /** Ask the camera to fly to these seats; the token changes on every request. */
  flight: { ids: string[]; token: number } | null;
  /** The seat the viewer is sitting in (seat view), or null in the overview. */
  pov: string | null;
  /** The view to go back to when leaving the seat view. */
  povReturn: PickerView;
  viewerHeight: ViewerHeight;
  /** Look around in the seat view by moving the phone. */
  motion: boolean;
  /**
   * Two seat views side by side. With only the first seat, the hall is
   * waiting for the second one to be picked.
   */
  compare: { first: string; second: string | null } | null;
  /** Which compared seat the trailer's sound is heard from: 0 first, 1 second. */
  compareListener: 0 | 1;
}

export interface PickerActions {
  toggleSeat(seat: Seat): void;
  deselect(id: string): void;
  clearSelection(): void;
  /** Put back seats chosen earlier, with the hold they had (or a new one). Expired holds restore nothing. */
  restoreSelection(ids: string[], holdExpiresAt?: number): void;
  setHovered(id: string | null): void;
  setFocused(id: string | null): void;
  setView(view: PickerView): void;
  /** The hall can't be drawn (any more): carry on with the map, keeping the seats picked. */
  leave3d(): void;
  suggest(suggestion: Suggestion | null): void;
  acceptSuggestion(): void;
  flyTo(ids: string[]): void;
  notify(text: string): void;
  dismissNotice(id?: number): void;
  expireHold(): void;
  /** Sit in a seat: switches to the 3D view. */
  enterPov(id: string): void;
  exitPov(): void;
  setViewerHeight(height: ViewerHeight): void;
  setMotion(on: boolean): void;
  /** Leave the seat view to pick a second seat to compare this one with. */
  startCompare(id: string): void;
  /** The second seat: opens the side-by-side views. Ignored when not picking. */
  pickCompare(id: string): void;
  exitCompare(): void;
  setCompareListener(which: 0 | 1): void;
  /** Drop seats, hold, suggestions and the seat view, e.g. when the hall changes. Keeps preferences. */
  reset(maxSelectable: number): void;
}

export type PickerStore = ReturnType<typeof createPickerStore>;

const initial = (maxSelectable: number): PickerState => ({
  maxSelectable,
  selected: [],
  hovered: null,
  focused: null,
  view: '3d',
  can3d: true,
  suggestion: null,
  holdExpiresAt: null,
  notice: null,
  flight: null,
  pov: null,
  povReturn: '3d',
  viewerHeight: 'average',
  motion: false,
  compare: null,
  compareListener: 0,
});

let noticeId = 0;
let flightToken = 0;

/** One store per SeatPicker instance, so several pickers can live on one page. */
export function createPickerStore(maxSelectable: number, now: () => number = Date.now) {
  return createStore<PickerState & PickerActions>()((set, get) => {
    /** Set the selection, starting the hold with the first seat and dropping it with the last. */
    const select = (selected: string[]) => {
      const { holdExpiresAt } = get();
      set({
        selected,
        holdExpiresAt: selected.length === 0 ? null : (holdExpiresAt ?? now() + HOLD_MS),
      });
    };

    return {
      ...initial(maxSelectable),

      toggleSeat(seat) {
        // While picking a seat to compare with, a click picks it instead.
        const { compare } = get();
        if (compare && compare.second === null) {
          get().pickCompare(seat.id);
          return;
        }
        const { selected, maxSelectable: max } = get();
        if (selected.includes(seat.id)) {
          select(selected.filter((id) => id !== seat.id));
          return;
        }
        if (seat.status !== 'available') {
          get().notify(`Row ${seat.row}, seat ${seat.number} is ${STATUS_TEXT[seat.status]}.`);
          return;
        }
        if (selected.length >= max) {
          get().notify(`You can pick up to ${max} seats. Remove one to choose another.`);
          return;
        }
        select([...selected, seat.id]);
      },

      deselect(id) {
        select(get().selected.filter((s) => s !== id));
      },

      clearSelection() {
        select([]);
      },

      restoreSelection(ids, holdExpiresAt) {
        const expires = holdExpiresAt ?? now() + HOLD_MS;
        if (ids.length === 0 || expires <= now()) return;
        set({ selected: ids.slice(0, get().maxSelectable), holdExpiresAt: expires });
      },

      setHovered(id) {
        if (get().hovered !== id) set({ hovered: id });
      },

      setFocused(id) {
        if (get().focused !== id) set({ focused: id });
      },

      setView(view) {
        if (view === '3d' && !get().can3d) return;
        set({ view, hovered: null });
      },

      leave3d() {
        if (!get().can3d) return;
        const { pov, compare, focused } = get();
        set({
          can3d: false,
          view: 'map',
          pov: null,
          compare: null,
          motion: false,
          povReturn: 'map',
          hovered: null,
          focused: pov ?? compare?.first ?? focused,
        });
        get().notify("The 3D hall can't be shown on this device. Every seat and price is on this map.");
      },

      suggest(suggestion) {
        set({ suggestion });
      },

      acceptSuggestion() {
        const { suggestion } = get();
        if (!suggestion) return;
        select(suggestion.ids.slice(0, get().maxSelectable));
        set({ suggestion: null });
      },

      flyTo(ids) {
        set({ flight: { ids, token: ++flightToken } });
      },

      notify(text) {
        set({ notice: { id: ++noticeId, text } });
      },

      dismissNotice(id) {
        const { notice } = get();
        if (notice && (id === undefined || notice.id === id)) set({ notice: null });
      },

      expireHold() {
        if (get().selected.length === 0) return;
        select([]);
        get().notify('Your 10-minute hold ran out, so your seats were released. Pick them again to continue.');
      },

      enterPov(id) {
        const { pov, view, can3d } = get();
        // Point the seat out on the map instead.
        if (!can3d) {
          set({ focused: id });
          return;
        }
        set({
          pov: id,
          view: '3d',
          povReturn: pov === null ? view : get().povReturn,
          hovered: null,
          focused: null,
          compare: null,
        });
      },

      exitPov() {
        const { pov, povReturn } = get();
        // Back where you came from, with the seat you were in still in focus on the map.
        if (pov !== null) set({ pov: null, motion: false, view: povReturn, focused: povReturn === 'map' ? pov : null });
      },

      setViewerHeight(viewerHeight) {
        set({ viewerHeight });
      },

      setMotion(motion) {
        set({ motion });
      },

      startCompare(id) {
        if (!get().can3d) return;
        const { pov, povReturn } = get();
        set({
          compare: { first: id, second: null },
          compareListener: 0,
          pov: null,
          motion: false,
          view: pov === null ? get().view : povReturn,
          hovered: null,
          focused: null,
        });
      },

      pickCompare(id) {
        const { compare } = get();
        if (!compare || compare.second !== null) return;
        if (id === compare.first) {
          get().notify('That is the seat you are comparing. Pick a different one.');
          return;
        }
        set({ compare: { first: compare.first, second: id }, view: '3d', hovered: null, focused: null });
      },

      setCompareListener(compareListener) {
        set({ compareListener });
      },

      exitCompare() {
        const { compare } = get();
        if (compare) set({ compare: null, focused: compare.second ?? compare.first });
      },

      reset(max) {
        // Seats, hold and seat view go; the viewer's preferences stay, and so does word of there being no 3D.
        const { view, viewerHeight, can3d, notice } = get();
        set({ ...initial(max), view, viewerHeight, can3d, notice: can3d ? null : notice });
      },
    };
  });
}
