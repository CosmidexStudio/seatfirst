import { describe, expect, it } from 'vitest';
import { buildHallFromDraft, fixNumbers, type HallDraft } from '@seatfirst/seat-picker/core';
import { addSeat, duplicateSeats, reletterRows, commit, moveSeats, recountSeats, redo, removeSeats, rowsOf, setRow, setStatus, setType, startHistory, toggleWalkway, undo } from './editDraft';

const draft: HallDraft = {
  seats: [
    { x: -0.6, z: 5, row: 'A', number: 1, type: 'standard', status: 'available' },
    { x: 0, z: 5, row: 'A', number: 2, type: 'standard', status: 'available' },
    { x: 0.6, z: 5, row: 'A', number: 3, type: 'standard', status: 'available' },
    { x: 0, z: 6, row: 'B', type: 'standard', status: 'available' },
  ],
  pillars: [],
  walkwaysBefore: ['B'],
};

describe('a hall with tickets out', () => {
  // Read from a drawing: no seat has a number of its own.
  const drawn: HallDraft = {
    seats: [5, 6, 7].flatMap((z, r) => [-1.2, -0.6, 0, 0.6, 1.2].map((x) => ({ x, z, row: 'ABC'[r]!, type: 'standard' as const, status: 'available' as const }))),
    pillars: [],
    walkwaysBefore: [],
  };
  const places = (d: HallDraft, numberedFrom: 'left' | 'right') =>
    new Map(buildHallFromDraft(d, { id: 'x', name: 'X', numberedFrom }).seats.map((s) => [s.id, s.position[0]]));

  it.each(['left', 'right'] as const)('keeps every seat its number, counted from the %s', (from) => {
    const before = places(drawn, from);
    const fixed = fixNumbers(drawn, from);
    expect(places(fixed, from)).toEqual(before);

    // B's second seat goes, one joins at the end of B, and a seat moves from C to A.
    let next = removeSeats(fixed, new Set([6]));
    next = addSeat(next, 1.8, 6, 'standard');
    const mover = new Set([next.seats.findIndex((s) => s.row === 'C')]);
    next = setRow(moveSeats(next, mover, 3, -2), mover, 'A');
    const after = places(next, from);
    for (const [id, x] of after) if (before.has(id)) expect([id, x]).toEqual([id, before.get(id)]);
    expect(after.has('B6')).toBe(true);
    expect(next.seats.filter((s) => s.row === 'A').map((s) => s.number)).toContain(6);
  });

  it('never gives a new seat the number of one taken out', () => {
    const fixed = fixNumbers(drawn);
    const last = fixed.seats.findIndex((s) => s.row === 'A' && s.number === 5);
    const next = addSeat(removeSeats(fixed, new Set([last])), 1.9, 5, 'standard');
    expect(next.seats.at(-1)).toMatchObject({ row: 'A', number: 6 });
    // Nor a new row the letter of one that is gone.
    const rowGone = removeSeats(fixed, new Set(fixed.seats.flatMap((s, i) => (s.row === 'C' ? [i] : []))));
    expect(addSeat(rowGone, 0, 9, 'standard').seats.at(-1)!.row).toBe('D');
  });

  it('leaves letters and numbers alone', () => {
    const fixed = fixNumbers(drawn);
    expect(recountSeats(fixed)).toBe(fixed);
    expect(reletterRows(fixed)).toBe(fixed);
    expect(duplicateSeats(fixed, new Set([0])).draft.seats.at(-1)!.number).toBe(6);
  });
});

describe('draft edits', () => {
  it('changes type and status of the picked seats only', () => {
    const next = setStatus(setType(draft, new Set([0]), 'wheelchair'), new Set([1]), 'booked');
    expect(next.seats.map((s) => s.type)).toEqual(['wheelchair', 'standard', 'standard', 'standard']);
    expect(next.seats[1]!.status).toBe('booked');
    expect(draft.seats[0]!.type).toBe('standard');
  });

  it('removes seats, and a walkway with its last seat', () => {
    expect(removeSeats(draft, new Set([3])).walkwaysBefore).toEqual([]);
    expect(removeSeats(draft, new Set([0])).seats).toHaveLength(3);
  });

  it('moves seats', () => {
    expect(moveSeats(draft, new Set([1]), 0.05, -0.25).seats[1]).toMatchObject({ x: 0.05, z: 4.75 });
  });

  it('renames a whole row, keeping its walkway, and recounts rows that change', () => {
    const renamed = setRow(draft, new Set([3]), 'bb');
    expect(renamed.seats[3]!.row).toBe('BB');
    expect(renamed.walkwaysBefore).toEqual(['BB']);
    const split = setRow(draft, new Set([2]), 'C');
    expect(split.seats.filter((s) => s.row === 'A').every((s) => s.number === undefined)).toBe(true);
  });

  it('toggles a walkway and selects whole rows', () => {
    expect(toggleWalkway(draft, 'B').walkwaysBefore).toEqual([]);
    expect(toggleWalkway(draft, 'A').walkwaysBefore).toEqual(['B', 'A']);
    expect([...rowsOf(draft, new Set([1]))]).toEqual([0, 1, 2]);
  });

  it('undoes and redoes', () => {
    let h = startHistory(draft);
    h = commit(h, removeSeats(h.present, new Set([0])));
    h = commit(h, removeSeats(h.present, new Set([0])));
    expect(h.present.seats).toHaveLength(2);
    h = undo(h);
    expect(h.present.seats).toHaveLength(3);
    h = redo(h);
    expect(h.present.seats).toHaveLength(2);
    h = commit(undo(h), draft);
    expect(h.future).toEqual([]);
  });
});

describe('adding to a draft', () => {
  it('adds a seat to the row it lines up with, or a new row', () => {
    const inRow = addSeat(draft, 1.2, 5.1, 'standard');
    expect(inRow.seats[4]!.row).toBe('A');
    expect(inRow.seats.filter((s) => s.row === 'A').every((s) => s.number === undefined)).toBe(true);
    expect(addSeat(draft, 0, 8, 'recliner').seats[4]!.row).toBe('C');
  });

  it('duplicates a whole row behind it, as a new row', () => {
    const { draft: next, added } = duplicateSeats(draft, new Set([0, 1, 2]));
    expect(added.size).toBe(3);
    expect(next.seats.slice(4).map((s) => [s.row, s.z])).toEqual([
      ['C', 6],
      ['C', 6],
      ['C', 6],
    ]);
  });

  it('re-letters rows from the screen back', () => {
    const odd: HallDraft = { ...draft, seats: draft.seats.map((s) => ({ ...s, row: s.row === 'A' ? 'X' : 'Q' })), walkwaysBefore: ['Q'] };
    const next = reletterRows(odd);
    expect([...new Set(next.seats.map((s) => s.row))]).toEqual(['A', 'B']);
    expect(next.walkwaysBefore).toEqual(['B']);
  });
});
