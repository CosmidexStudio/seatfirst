import type { DraftSettings, HallDraft } from '@seatfirst/seat-picker/core';
import type { Step } from './stepList';

/*
 * The practice run: a made-up hall is taken through the steps, one small task
 * at a time, with the real tools. A task is over when the hall shows it was
 * done, however that was, so nobody has to follow the words to the letter.
 */

/** What the tasks look at. */
export interface PracticeState {
  step: Step;
  draft: HallDraft;
  selected: ReadonlySet<number>;
  settings: DraftSettings;
  /** Seats overlap, so the hall can't be built or has seats on top of each other. */
  needsRoom: boolean;
}

export interface Task {
  /** The step it is done in. */
  step: Step;
  /** The part of the page to light up: its `data-guide`. */
  target: string;
  title: string;
  text: string;
  /** It is about the seats selected, so there have to be some. */
  onSeats?: boolean;
  done: (state: PracticeState) => boolean;
}

const seatsOf = ({ draft, selected }: PracticeState) => [...selected].flatMap((i) => draft.seats[i] ?? []);

function wholeRow(state: PracticeState): boolean {
  const seats = seatsOf(state);
  const row = seats[0]?.row;
  return row !== undefined && seats.every((s) => s.row === row) && seats.length === state.draft.seats.filter((s) => s.row === row).length;
}

export const TASKS: readonly Task[] = [
  {
    step: 0,
    target: 'next',
    title: 'See what was found',
    text: 'This made-up hall came from an architect’s drawing, and the page found its seats by itself. Press Next to check them.',
    done: (s) => s.step > 0,
  },
  {
    step: 1,
    target: 'plan',
    title: 'Pick a seat',
    text: 'Click or tap any seat on the plan.',
    done: (s) => s.selected.size > 0,
  },
  {
    step: 1,
    target: 'row',
    title: 'Now its whole row',
    text: 'Press “Select whole row”. With a mouse, double-clicking a seat does the same.',
    onSeats: true,
    done: wholeRow,
  },
  {
    step: 1,
    target: 'recliner',
    title: 'Change the kind of seat',
    text: 'Press “Recliner” to turn the whole row into recliners.',
    onSeats: true,
    done: (s) => s.selected.size > 0 && seatsOf(s).every((seat) => seat.type === 'recliner'),
  },
  {
    step: 1,
    target: 'room',
    title: 'Make them fit',
    text: 'Recliners are bigger, so now they overlap. Press “Make room” to move the seats and rows apart.',
    done: (s) => !s.needsRoom,
  },
  {
    step: 1,
    target: 'walkway',
    title: 'Let people through',
    text: 'Tick “Walkway in front of row”. That’s where people cross from one side of the hall to the other.',
    onSeats: true,
    done: (s) => seatsOf(s).some((seat) => s.draft.walkwaysBefore.includes(seat.row)),
  },
  {
    step: 1,
    target: 'next',
    title: 'That’s the seats',
    text: 'If a change ever goes wrong, the arrows above the plan undo it. Press Next.',
    done: (s) => s.step > 1,
  },
  {
    step: 2,
    target: 'step-height',
    title: 'Raise the rows',
    text: 'Type 0.6 as the step height, and watch the back rows go up.',
    done: (s) => (s.settings.riserStep ?? 0) >= 0.5,
  },
  {
    step: 2,
    target: 'next',
    title: 'Every view just changed',
    text: 'Each row now sits higher above the one in front. All the numbers here work like that. Press Next.',
    done: (s) => s.step > 2,
  },
  {
    step: 3,
    target: 'price',
    title: 'Set a price',
    text: 'Type 15 as the standard price. Recliners cost the same until you give them their own.',
    done: (s) => (s.settings.prices?.standard ?? 0) >= 10,
  },
];

/** The task to do now, from the one before: those already done are passed over. `TASKS.length` when all are done. */
export function taskAfter(task: number, state: PracticeState): number {
  let next = task;
  while (next < TASKS.length && TASKS[next]!.done(state)) next++;
  return next;
}
