import { generateHall, hallDoors, wayTo, type Hall } from '@seatfirst/seat-picker/core';
import { describe, expect, it } from 'vitest';
import { grandHallParams, stadiumHallParams } from '../data/halls';
import { directions, doorName, ordinal, seatNumbers } from './words';

const stadium = generateHall(stadiumHallParams);
const grand = generateHall(grandHallParams);
const say = (hall: Hall, door: string, ...ids: string[]) =>
  directions(wayTo(hall, ids.map((id) => hall.seats.find((s) => s.id === id)!), { door })!).map((d) => `${d.title}. ${d.detail}`);

describe('directions', () => {
  it('lead across the front and up', () => {
    expect(say(stadium, 'front-left', 'H9', 'H10')).toEqual([
      'Come in by the door at the front, left of the screen. The screen is on your left.',
      'Walk along the front. Go past 2 blocks of seats and stop at the aisle after them.',
      'Turn right and go up to row H. It’s the eighth row from the front.',
      'Turn right into row H. Seats 9 and 10 are the first and second you come to.',
      'Sit down. This is your view.',
    ]);
  });

  it('follow the wall, and come down from the back', () => {
    expect(say(stadium, 'back-left', 'K1').slice(0, 3)).toEqual([
      'Come in by the door at the back, on the left. The screen is ahead of you.',
      'Go down to row K. Follow the wall. It’s the third row from the back.',
      'Turn right into row K. Seat 1 is the first one you come to.',
    ]);
  });

  it('use the walkway', () => {
    expect(say(grand, 'F-right', 'F9').slice(1, 2)).toEqual(['Walk along row F. Go past the first block of seats. Seat 9 is the sixth one you come to after that.']);
  });
});

describe('words', () => {
  it('count', () => {
    expect([1, 10, 11, 12, 21, 22, 23, 24].map(ordinal)).toEqual(['first', 'tenth', '11th', '12th', '21st', '22nd', '23rd', '24th']);
    expect(seatNumbers([{ number: 7 }])).toBe('Seat 7');
    expect(seatNumbers([{ number: 8 }, { number: 6 }, { number: 7 }])).toBe('Seats 6 to 8');
    expect(seatNumbers([{ number: 2 }, { number: 4 }, { number: 6 }])).toBe('Seats 2, 4 and 6');
  });

  it('name each door once', () => {
    const names = hallDoors(grand).map(doorName);
    expect(new Set(names).size).toBe(6);
    expect(names[2]).toBe('By row F, on the left');
  });
});
