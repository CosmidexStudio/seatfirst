/** The way from a floor plan to a hall that sells tickets. */
export const STEPS = [
  { title: 'Bring in your plan', short: 'Plan', text: 'A CAD drawing, a seat list, or rows you type yourself.' },
  { title: 'Check the seats', short: 'Seats', text: 'Compare them with the real hall and fix what’s wrong.' },
  { title: 'Set up the room', short: 'Room', text: 'The steps, the screen and the sound, seen live in 3D.' },
  { title: 'Put it on sale', short: 'Sell', text: 'Set the prices, save the hall and put a film in it.' },
] as const;

/** An index into STEPS. */
export type Step = 0 | 1 | 2 | 3;

interface Trouble {
  /** The plan couldn't be read as it is now. */
  unread: boolean;
  /** Why the hall can't be built; null if it can. */
  error: string | null;
  /** There are no seats. */
  empty: boolean;
  /** The seats are no longer just what was read from the plan. */
  edited: boolean;
}

/** The step to put the hall right in; null if nothing is wrong. */
export function problemStep({ unread, error, empty, edited }: Trouble): Step | null {
  if (unread) return 0;
  if (error === null) return null;
  return empty && !edited ? 0 : 1;
}
