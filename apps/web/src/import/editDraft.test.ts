import { describe, expect, it } from 'vitest';
import type { HallDraft } from '@seatfirst/seat-picker/core';
import { addSeat, duplicateSeats, reletterRows, commit, moveSeats, redo, removeSeats, rowsOf, setRow, setStatus, setType, startHistory, toggleWalkway, undo } from './editDraft';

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
