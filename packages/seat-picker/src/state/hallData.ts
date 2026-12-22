import { scoreHall } from '../scoring/score';
import { seatFacts } from '../pov/seatFacts';
import { hallRows } from '../selection/rows';
import { seatTraits } from '../selection/traits';
import type { ScenePalette } from '../theme';
import type { Hall } from '../types';
import type { HallData } from './context';

export function buildHallData(hall: Hall, palette: ScenePalette, currency: string, screenTitle?: string): HallData {
  const scores = scoreHall(hall);
  const rows = hallRows(hall);
  const money = new Intl.NumberFormat(undefined, { style: 'currency', currency });
  return {
    hall,
    palette,
    rows,
    seatById: new Map(hall.seats.map((s) => [s.id, s])),
    scores,
    traits: new Map(hall.seats.map((s) => [s.id, seatTraits(s, scores.get(s.id)!, seatFacts(hall, rows, s))])),
    formatPrice: (price) => money.format(price),
    screenTitle: screenTitle?.trim() || hall.name,
  };
}
