import { describe, expect, it } from 'vitest';
import { problemStep } from './stepList';

const fine = { unread: false, error: null, empty: false, edited: false };

describe('the step to put a hall right in', () => {
  it('is none when the plan was read and the hall can be built', () => {
    expect(problemStep(fine)).toBeNull();
    expect(problemStep({ ...fine, edited: true })).toBeNull();
  });
  it('is the plan when it can’t be read, or gave no seats', () => {
    expect(problemStep({ ...fine, unread: true })).toBe(0);
    expect(problemStep({ ...fine, error: 'The plan has no seats yet.', empty: true })).toBe(0);
  });
  it('is the seats when they don’t fit, or were all deleted', () => {
    expect(problemStep({ ...fine, error: 'Row B overlaps row A.' })).toBe(1);
    expect(problemStep({ ...fine, error: 'The plan has no seats yet.', empty: true, edited: true })).toBe(1);
  });
});
