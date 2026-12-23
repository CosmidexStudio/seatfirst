import type { AisleName, Door, Seat, Turn, Way, WayLeg } from '@seatfirst/seat-picker/core';
import { joinList } from '../format';

/*
 * The way to a seat in words. "Left" and "right" are the walker's own, except in the names of
 * doors, which are where they are as you face the screen.
 */

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];

/** "third", "11th", "22nd" */
export function ordinal(n: number): string {
  const word = ORDINALS[n - 1];
  if (word) return word;
  const ending = n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${ending}`;
}

/** A door in a list to choose from. */
export function doorName(door: Door): string {
  if (door.at === 'front') return `At the front, ${door.side} of the screen`;
  if (door.at === 'back') return `At the back, on the ${door.side}`;
  return `By row ${door.row}, on the ${door.side}`;
}

/** A door in a sentence. */
export const theDoor = (door: Door) =>
  door.at === 'front' ? `the door at the front, ${door.side} of the screen` : door.at === 'back' ? `the door at the back, on the ${door.side}` : `the door on the ${door.side}, by row ${door.row}`;

/** Blocks of seats are easier to count than aisles: nobody wonders whether the one along the wall counts. */
const toAisle = (aisle: AisleName) =>
  'wall' in aisle ? 'Go on to the far wall.' : aisle.nth === 1 ? 'Go past the first block of seats and stop at the aisle after it.' : `Go past ${aisle.nth} blocks of seats and stop at the aisle after them.`;

const turning = (turn: Turn, then: string) => (turn === 'straight' ? then.charAt(0).toUpperCase() + then.slice(1) : `Turn ${turn} and ${then}`);

const PLACE = { front: 'the front', back: 'the back', walkway: 'the walkway' };

/** "Seat 7", "Seats 6 and 7", "Seats 6 to 9" */
export function seatNumbers(seats: readonly Pick<Seat, 'number'>[]): string {
  const n = seats.map((s) => s.number).sort((a, b) => a - b);
  if (n.length === 1) return `Seat ${n[0]}`;
  const run = n.every((x, i) => i === 0 || x === n[i - 1]! + 1);
  return `Seats ${run && n.length > 2 ? `${n[0]} to ${n.at(-1)}` : joinList(n.map(String))}`;
}

export interface Direction {
  /** What to do, in a few words. */
  title: string;
  detail: string;
}

/** Every leg of the way, in words, and sitting down at the end. */
export function directions(way: Way): Direction[] {
  return [...way.legs.map((leg) => legInWords(leg)), { title: 'Sit down', detail: 'This is your view.' }];
}

function legInWords(leg: WayLeg): Direction {
  switch (leg.kind) {
    case 'enter':
      return {
        title: `Come in by ${theDoor(leg.door)}`,
        detail: leg.screen === 'straight' ? 'The screen is ahead of you.' : `The screen is on your ${leg.screen}.`,
      };
    case 'cross':
      return {
        title: turning(leg.turn, leg.at === 'walkway' ? 'follow the walkway' : `walk along ${PLACE[leg.at]}`),
        detail: toAisle(leg.aisle),
      };
    case 'aisle': {
      const go = { up: 'go up', down: 'go down', level: 'walk on' }[leg.slope];
      const by = leg.wall ? 'Follow the wall. ' : '';
      if (leg.walkway) return { title: turning(leg.turn, `${go} to the walkway`), detail: `${by}It’s in front of row ${leg.row}.` };
      return { title: turning(leg.turn, `${go} to row ${leg.row}`), detail: `${by}It’s the ${ordinal(leg.nth)} row from ${PLACE[leg.from]}.` };
    }
    case 'row': {
      const count = leg.last - leg.first + 1;
      const past = leg.past === 0 ? '' : leg.past === 1 ? 'Go past the first block of seats. ' : `Go past ${leg.past} blocks of seats. `;
      const where = count === 1 ? `is the ${ordinal(leg.first)} one` : count === 2 ? `are the ${ordinal(leg.first)} and ${ordinal(leg.last)}` : `are the ${ordinal(leg.first)} to the ${ordinal(leg.last)}`;
      return {
        title: leg.turn === 'straight' ? `Walk along row ${leg.row}` : `Turn ${leg.turn} into row ${leg.row}`,
        detail: `${past}${seatNumbers(leg.seats)} ${where} you come to${leg.past > 0 ? ' after that' : ''}.`,
      };
    }
  }
}
