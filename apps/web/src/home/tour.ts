import type { Hall, TourStop } from '@seatfirst/seat-picker/core';
import { sampleHalls } from '../data/halls';

/** The demo cinema's stadium hall before anyone has booked: every seat free to try. */
export const tourHall: Hall = {
  ...sampleHalls[0],
  seats: sampleHalls[0].seats.map((s) => ({ ...s, status: 'available' as const })),
};

export interface Stop extends TourStop {
  /** What the screen says, for the page's outline. */
  heading: string;
  /** Said at the foot of the view. */
  body: string;
}

/** The home page's tour: the whole hall, down into three of its seats, and back up. */
export const STOPS: readonly Stop[] = [
  {
    seat: null,
    slide: ['Sit first.', 'Then book.'],
    heading: 'Sit first. Then book.',
    body: 'Seatfirst puts moviegoers in your cinema before they pay. Go on, sit down: choose any seat in this hall.',
  },
  {
    seat: 'B3',
    slide: ['So that’s', 'row B.'],
    heading: 'So that’s row B.',
    body: 'A letter and a number tell nobody what they’re getting. One look does.',
  },
  {
    seat: 'L12',
    slide: ['And the', 'back row.'],
    heading: 'And the back row.',
    body: 'Every view comes from your real hall: its steps, its angles, the size of its screen. Each seat says in plain words what it’s like.',
  },
  {
    seat: 'F7',
    slide: null,
    lights: 0,
    film: true,
    heading: 'The trailer, from their seat.',
    body: 'Then the lights go down. Your trailer plays from the seat they picked, and its light moves over the room.',
  },
  {
    seat: null,
    slide: ['Pick one.'],
    heading: 'Pick one.',
    body: `That’s three of the ${tourHall.seats.length} seats in this hall. The rest are free too.`,
  },
];
