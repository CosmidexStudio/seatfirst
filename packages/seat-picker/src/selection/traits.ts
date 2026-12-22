import type { SeatFacts } from '../pov/seatFacts';
import type { SeatScore } from '../scoring/score';
import type { Seat } from '../types';

/**
 * What a seat is like, in plain words. Deliberately not a rating: every seat
 * suits someone, and a low mark on the last free seats only puts buyers off.
 */
export interface SeatTraits {
  /** What you get here, most telling first: ["Big-screen feel", "in the middle", "on the aisle"]. */
  highlights: string[];
  /** The one thing a buyer must know before paying: something hides part of the screen. */
  notice: string | null;
}

/** Rows spaced at least this far apart (meters) are worth mentioning. */
const ROOMY = 1.2;

export function seatTraits(seat: Seat, score: SeatScore, facts: Pick<SeatFacts, 'legroom' | 'seatsToAisle'>): SeatTraits {
  const highlights: string[] = [];

  const angle = score.viewingAngle.degrees;
  if (angle > 52) highlights.push(score.vertical.topDegrees > 30 ? 'Right up close, looking up' : 'Right up close');
  else if (angle > 44) highlights.push('Big-screen feel');
  else if (angle >= 28) highlights.push('Comfortable distance');
  else highlights.push('Further back');

  const side = seat.position[0] < 0 ? 'left' : 'right';
  const off = score.offAxis.degrees;
  if (off <= 8) highlights.push('in the middle');
  else if (off <= 18) highlights.push(`a little to the ${side}`);
  else highlights.push(`from the ${side} side`);

  if (facts.seatsToAisle === 0) highlights.push('on the aisle');
  if (facts.legroom >= ROOMY) highlights.push('extra legroom');
  else if (score.audio.score >= 95) highlights.push('close to the best spot for sound');

  const { blockedPercent, byPillars, byRailings } = score.obstruction;
  const cause = byPillars >= byRailings ? 'A pillar' : 'The railing';
  return {
    highlights,
    notice: blockedPercent < 0.5 ? null : `${cause} hides ${Math.max(1, Math.round(blockedPercent))}% of the screen from here`,
  };
}

/** The highlights as one line: "Big-screen feel, in the middle, on the aisle". */
export const traitsLine = (traits: SeatTraits) => traits.highlights.join(', ');

/** Highlights and notice together, for screen readers. */
export const traitsSpoken = (traits: SeatTraits) => [traitsLine(traits), traits.notice].filter(Boolean).join('. ');
