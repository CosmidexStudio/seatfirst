import { describe, expect, it } from 'vitest';
import type { Seat } from '../types';
import { HOLD_MS, createPickerStore } from './store';

const seat = (id: string, status: Seat['status'] = 'available'): Seat => ({
  id,
  row: id[0]!,
  number: Number(id.slice(1)),
  position: [0, 0, 0],
  rotationY: 0,
  type: 'standard',
  status,
  price: 10,
});

describe('picker store', () => {
  it('selects and deselects seats, up to the maximum', () => {
    const store = createPickerStore(2);
    const s = store.getState();
    s.toggleSeat(seat('A1'));
    s.toggleSeat(seat('A2'));
    s.toggleSeat(seat('A3'));
    expect(store.getState().selected).toEqual(['A1', 'A2']);
    expect(store.getState().notice?.text).toMatch(/up to 2 seats/);
    s.toggleSeat(seat('A1'));
    expect(store.getState().selected).toEqual(['A2']);
  });

  it('refuses booked and held seats with a reason', () => {
    const store = createPickerStore(6);
    store.getState().toggleSeat(seat('B4', 'booked'));
    expect(store.getState().selected).toEqual([]);
    expect(store.getState().notice?.text).toBe('Row B, seat 4 is booked.');
    store.getState().toggleSeat(seat('B5', 'held'));
    expect(store.getState().notice?.text).toBe('Row B, seat 5 is being booked by someone else.');
  });

  it('starts a 10-minute hold with the first seat and keeps it while seats are added', () => {
    let now = 1_000;
    const store = createPickerStore(6, () => now);
    store.getState().toggleSeat(seat('C1'));
    expect(store.getState().holdExpiresAt).toBe(1_000 + HOLD_MS);
    now = 5_000;
    store.getState().toggleSeat(seat('C2'));
    expect(store.getState().holdExpiresAt).toBe(1_000 + HOLD_MS);
    store.getState().clearSelection();
    expect(store.getState().holdExpiresAt).toBeNull();
  });

  it('releases the seats when the hold runs out', () => {
    const store = createPickerStore(6);
    store.getState().toggleSeat(seat('D1'));
    store.getState().expireHold();
    expect(store.getState().selected).toEqual([]);
    expect(store.getState().holdExpiresAt).toBeNull();
    expect(store.getState().notice?.text).toMatch(/hold ran out/);
  });

  it('replaces the selection with an accepted suggestion', () => {
    const store = createPickerStore(3);
    store.getState().toggleSeat(seat('E1'));
    store.getState().suggest({ ids: ['F5', 'F6', 'F7'] });
    store.getState().acceptSuggestion();
    expect(store.getState().selected).toEqual(['F5', 'F6', 'F7']);
    expect(store.getState().suggestion).toBeNull();
  });
});

describe('seat view state', () => {
  it('enters and leaves a seat, switching to 3D', () => {
    const store = createPickerStore(6);
    store.getState().setView('map');
    store.getState().enterPov('G9');
    expect(store.getState().pov).toBe('G9');
    expect(store.getState().view).toBe('3d');
    store.getState().setMotion(true);
    store.getState().exitPov();
    expect(store.getState().pov).toBeNull();
    expect(store.getState().motion).toBe(false);
    expect(store.getState().view).toBe('map'); // back where you came from
    expect(store.getState().focused).toBe('G9');
  });

  it('keeps the viewer height across a hall change', () => {
    const store = createPickerStore(6);
    store.getState().setViewerHeight('tall');
    store.getState().enterPov('A1');
    store.getState().reset(6);
    expect(store.getState().pov).toBeNull();
    expect(store.getState().viewerHeight).toBe('tall');
  });
});

describe('compare state', () => {
  it('leaves the seat view to pick a second seat, then opens both', () => {
    const store = createPickerStore(6);
    store.getState().setView('map');
    store.getState().enterPov('G9');
    store.getState().startCompare('G9');
    expect(store.getState().pov).toBeNull();
    expect(store.getState().view).toBe('map');
    expect(store.getState().compare).toEqual({ first: 'G9', second: null });

    // A click while picking picks the seat; it doesn't select it.
    store.getState().toggleSeat(seat('K6'));
    expect(store.getState().selected).toEqual([]);
    expect(store.getState().compare).toEqual({ first: 'G9', second: 'K6' });
    expect(store.getState().view).toBe('3d');

    // Once both are picked, clicks select again.
    store.getState().toggleSeat(seat('K6'));
    expect(store.getState().selected).toEqual(['K6']);
  });

  it("won't compare a seat with itself", () => {
    const store = createPickerStore(6);
    store.getState().startCompare('G9');
    store.getState().pickCompare('G9');
    expect(store.getState().compare).toEqual({ first: 'G9', second: null });
    expect(store.getState().notice).not.toBeNull();
  });

  it('sitting down or leaving ends the comparison', () => {
    const store = createPickerStore(6);
    store.getState().startCompare('G9');
    store.getState().pickCompare('K6');
    store.getState().enterPov('K6');
    expect(store.getState().compare).toBeNull();
    expect(store.getState().pov).toBe('K6');

    store.getState().startCompare('K6');
    store.getState().exitCompare();
    expect(store.getState().compare).toBeNull();
    expect(store.getState().focused).toBe('K6');
  });
});

describe('restoring a selection', () => {
  it('puts seats back with their hold, up to the limit', () => {
    const t = 1_000_000;
    const store = createPickerStore(2, () => t);
    store.getState().restoreSelection(['A1', 'A2', 'A3'], t + 60_000);
    expect(store.getState().selected).toEqual(['A1', 'A2']);
    expect(store.getState().holdExpiresAt).toBe(t + 60_000);
  });

  it('starts a new hold when none is given, and restores nothing once a hold has run out', () => {
    const t = 1_000_000;
    const store = createPickerStore(6, () => t);
    store.getState().restoreSelection(['A1']);
    expect(store.getState().holdExpiresAt).toBe(t + HOLD_MS);

    const late = createPickerStore(6, () => t);
    late.getState().restoreSelection(['A1'], t - 1);
    expect(late.getState().selected).toEqual([]);
  });
});

describe('without 3D', () => {
  it('carries on with the map and keeps the seats picked', () => {
    const store = createPickerStore(6);
    store.getState().toggleSeat(seat('A1'));
    store.getState().enterPov('A2');
    store.getState().leave3d();
    expect(store.getState()).toMatchObject({ view: 'map', can3d: false, pov: null, focused: 'A2', selected: ['A1'] });
    expect(store.getState().notice?.text).toMatch(/on this map/);
  });

  it('never goes back to the hall, and points a shared seat out on the map', () => {
    const store = createPickerStore(6);
    store.getState().leave3d();
    store.getState().reset(6);
    expect(store.getState().notice).not.toBeNull();
    store.getState().setView('3d');
    store.getState().enterPov('B3');
    store.getState().startCompare('B3');
    expect(store.getState()).toMatchObject({ view: 'map', can3d: false, pov: null, compare: null, focused: 'B3' });
  });
});
