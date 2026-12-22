import type { Hall, TourStop } from '@seatfirst/seat-picker/core';
import { sampleHalls } from '../data/halls';
import { paths } from '../paths';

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
  /** What the button that moves on says: where it goes. */
  next: string;
  links?: readonly { href: string; label: string }[];
  /** What to call this place, where it isn't a seat. */
  place?: { name: string; about: string };
}

const GROUP = ['H4', 'H5', 'H6', 'H7', 'H8', 'H9'];
const DEMO = { href: paths.demo(), label: 'Book at the demo cinema' };
const OWN = { href: paths.import(), label: 'Use your own hall' };
const SAMPLE = { href: paths.importSample(), label: 'Open a sample drawing' };

/**
 * The home page's tour: the whole hall, three of its seats, what it does for a group and for
 * wheelchairs, the drawing it was built from, and the hall again.
 */
export const STOPS: readonly Stop[] = [
  {
    seat: null,
    slide: ['Sit first.', 'Then book.'],
    heading: 'Sit first. Then book.',
    next: 'Scroll to take a seat',
    body: 'Seatfirst puts moviegoers in your cinema before they pay. Go on, sit down: choose any seat in this hall.',
    links: [DEMO, OWN],
    place: { name: 'Every seat in the house', about: 'Pick any seat to sit in it, here or in the hall.' },
  },
  {
    seat: 'B3',
    slide: ['So that’s', 'row B.'],
    heading: 'So that’s row B.',
    next: 'Now the back row',
    body: 'A letter and a number tell nobody what they’re getting. One look does.',
  },
  {
    seat: 'L12',
    slide: ['And the', 'back row.'],
    heading: 'And the back row.',
    next: 'Now the trailer',
    body: 'Every view comes from your real hall: its steps, its angles, the size of its screen. Each seat says in plain words what it’s like.',
  },
  {
    seat: 'F7',
    slide: null,
    lights: 0,
    film: true,
    heading: 'The trailer, from their seat.',
    next: 'Now a group of six',
    body: 'Then the lights go down. Your trailer plays from the seat they picked, and its light moves over the room.',
  },
  {
    seat: null,
    view: { from: [0.3, 1.02, 0.96], at: [-0.06, 0.24, 0.3], fov: 46 },
    lit: GROUP,
    slide: ['Six of you?', 'Row H.'],
    heading: 'Six of you? Row H.',
    next: 'Now wheelchair spaces',
    body: 'They say how many are coming, and it finds that many free seats side by side. The seats are held for ten minutes while they pay.',
    place: { name: 'Row H, seats 4 to 9', about: 'Six together, in the middle.' },
  },
  {
    seat: null,
    view: { from: [0.36, 0.66, 0.66], at: [-0.14, 0.26, 0.06], fov: 52 },
    slide: ['Room for', 'everyone.'],
    heading: 'Room for everyone.',
    next: 'Now the floor plan',
    body: 'Wheelchair spaces, and the seats beside them for a companion, stand out in the hall and on the plan. All of it works from a keyboard and with a screen reader.',
    place: { name: 'Row A, both ends', about: 'Wheelchair spaces, step-free from the doors.' },
  },
  {
    seat: null,
    drawing: true,
    slide: null,
    heading: 'It starts as a drawing',
    next: 'Now build the hall',
    body: 'Give it the architect’s floor plan, or the seat list your ticketing system exports. Every seat is read at its real size and angle.',
    links: [OWN, SAMPLE],
  },
  {
    seat: null,
    slide: ['Then you’re', 'standing in it.'],
    heading: 'Then you’re standing in it.',
    next: 'Now compare two seats',
    body: 'Move a row, raise the steps, change a seat, and every view changes with it.',
    links: [OWN],
    place: { name: 'Every seat in the house', about: 'Pick any seat to sit in it, here or in the hall.' },
  },
];
