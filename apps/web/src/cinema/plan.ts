/** Seat colors on the staff's plans. Sold seats are lit, like faces in the light of the screen. */
export const PLAN = { sold: '#ffe9c7', free: '#4b3d38', held: '#9583bf', move: '#f0445a', now: '#f6c453' } as const;

/** A step between two colors, `t` from 0 to 1. */
export const between = (from: string, to: string, t: number) => `color-mix(in oklab, ${to} ${Math.round(t * 100)}%, ${from})`;

/** On small screens, what goes with the selection stays in reach at the bottom, over the page. */
export const DOCKED =
  'max-lg:sticky max-lg:bottom-0 max-lg:z-20 max-lg:-mx-5 max-lg:rounded-t-2xl max-lg:bg-stage max-lg:px-5 max-lg:py-5 max-lg:shadow-[0_-1px_0_rgb(255_255_255/0.12)] max-lg:sm:-mx-10 max-lg:sm:px-10';

export const seatCount = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'seat' : 'seats'}`;
