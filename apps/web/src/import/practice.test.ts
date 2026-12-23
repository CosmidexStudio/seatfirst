import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildHallFromDraft, crowdedRows, spaceDraft, type DraftSettings, type HallDraft } from '@seatfirst/seat-picker/core';
import { rowsOf, setType, toggleWalkway } from './editDraft';
import { openFile } from './importSource';
import { TASKS, taskAfter, type PracticeState } from './practice';

const opened = openFile('Practice hall.dxf', readFileSync(new URL('../../public/samples/lumen-hall-4.dxf', import.meta.url), 'utf8'));
if ('error' in opened) throw new Error(opened.error);
const drawn = opened.draft;
const settings: DraftSettings = { id: 'practice', name: 'Practice hall' };

function needsRoom(draft: HallDraft): boolean {
  if (crowdedRows(draft).length > 0) return true;
  try {
    buildHallFromDraft(draft, settings);
    return false;
  } catch {
    return true;
  }
}

const at = (index: number) => TASKS[index]?.target;
const start: PracticeState = { step: 0, draft: drawn, selected: new Set(), settings, needsRoom: false };

describe('the practice run', () => {
  const rows = [...new Set(drawn.seats.map((s) => s.row))];

  it.each(rows)('can be done from start to end with row %s', (row) => {
    let task = taskAfter(0, start);
    expect(at(task)).toBe('next');
    let s: PracticeState = { ...start, step: 1 };
    task = taskAfter(task, s);
    expect(at(task)).toBe('plan');

    s = { ...s, selected: new Set([drawn.seats.findIndex((seat) => seat.row === row)]) };
    task = taskAfter(task, s);
    expect(at(task)).toBe('row');

    s = { ...s, selected: rowsOf(s.draft, s.selected) };
    task = taskAfter(task, s);
    expect(at(task)).toBe('recliner');

    const reclined = setType(s.draft, s.selected, 'recliner');
    s = { ...s, draft: reclined, needsRoom: needsRoom(reclined) };
    task = taskAfter(task, s);
    expect(at(task)).toBe('room');

    const spaced = spaceDraft(reclined);
    s = { ...s, draft: spaced, needsRoom: needsRoom(spaced) };
    task = taskAfter(task, s);
    // A row that has a walkway already needs no other.
    if (!spaced.walkwaysBefore.includes(row)) {
      expect(at(task)).toBe('walkway');
      s = { ...s, draft: toggleWalkway(spaced, row) };
      task = taskAfter(task, s);
    }
    expect(needsRoom(s.draft)).toBe(false);
    expect([at(task), TASKS[task]!.step]).toEqual(['next', 1]);

    s = { ...s, step: 2, selected: new Set() };
    task = taskAfter(task, s);
    expect(at(task)).toBe('step-height');
    // Not over while "0.6" is still being typed.
    expect(taskAfter(task, { ...s, settings: { ...settings, riserStep: 0 } })).toBe(task);
    s = { ...s, settings: { ...settings, riserStep: 0.6 } };
    task = taskAfter(task, s);
    expect(at(task)).toBe('next');

    s = { ...s, step: 3 };
    task = taskAfter(task, s);
    expect(at(task)).toBe('price');
    expect(taskAfter(task, { ...s, settings: { ...s.settings, prices: { standard: 1 } } })).toBe(task);
    expect(taskAfter(task, { ...s, settings: { ...s.settings, prices: { standard: 15 } } })).toBe(TASKS.length);
  });
});
