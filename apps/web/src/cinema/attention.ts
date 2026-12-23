import { salesHistory } from '../data/sales';
import { hallAsSet, rowSales, underpriced, type HallSetup, type Showing } from '../data/showing';
import { hallLabel, type HallKey } from '../data/cinemaHalls';
import { isAhead } from '../data/schedule';
import { formatDay, formatTime, type Showtime } from '../data/showtimes';
import { findMovie } from '../data/movies';
import { joinList } from '../format';
import { paths } from '../paths';

export interface Notice {
  id: string;
  title: string;
  detail: string;
  href: string;
  /** Someone has to act on it, not just know. */
  urgent: boolean;
}

/** "Row L", "Rows L and M" */
export const rowNames = (rows: readonly string[]) => `${rows.length === 1 ? 'Row' : 'Rows'} ${joinList([...rows])}`;

/** What the staff should know about now, most pressing first. `shows` and `showings` go together. */
export function noticesFor(
  keys: readonly HallKey[],
  shows: readonly Showtime[],
  showings: readonly Showing[],
  setups: Partial<Record<HallKey, HallSetup>>,
  today: string,
  minute: number,
): Notice[] {
  const moves: (Notice & { hallKey: HallKey; parties: number })[] = [];
  const full: Notice[] = [];
  const quiet: Notice[] = [];
  shows.forEach((show, i) => {
    if (!isAhead(show, today, minute)) return;
    const { hall, sold, stranded, sales } = showings[i]!;
    const film = findMovie(show.movieId)!.title;
    const when = `${formatDay(show.date)} at ${formatTime(show.time)}, ${hallLabel(show.hallKey)}`;
    const share = sold / hall.seats.length;
    if (stranded.length > 0) {
      const parties = sales.filter((s) => s.seats.some((id) => stranded.includes(id)));
      moves.push({
        id: `move-${show.id}`,
        title: `${parties.length === 1 ? 'A booking needs' : `${parties.length} bookings need`} new seats for ${film}`,
        detail: `${when}. Their seats are off sale or gone from the hall.`,
        href: paths.cinemaShowing(show.id, parties[0]!.reference),
        urgent: true,
        hallKey: show.hallKey,
        parties: parties.length,
      });
    } else if (show.date === today && share >= 0.8) {
      full.push({ id: `full-${show.id}`, title: `${film} is nearly full`, detail: `${when}. ${hall.seats.length - sold} seats left.`, href: paths.cinemaShowing(show.id), urgent: false });
    } else if (show.date === today && share < 0.4 && !show.added) {
      // What the staff put on themselves has only just gone on sale.
      quiet.push({ id: `quiet-${show.id}`, title: `${film} is quiet`, detail: `${when}. ${sold} of ${hall.seats.length} seats sold.`, href: paths.cinemaShowing(show.id), urgent: false });
    }
  });
  // One broken seat touches showing after showing: past two, the hall's page deals with them together.
  const toMove = keys.flatMap((key): Notice[] => {
    const here = moves.filter((m) => m.hallKey === key);
    if (here.length <= 2) return here;
    return [
      {
        id: `move-${key}`,
        title: `${here.reduce((n, m) => n + m.parties, 0)} bookings need new seats in ${hallLabel(key)}`,
        detail: `Across ${here.length} showings. Their seats are off sale or gone from the hall.`,
        href: paths.cinemaHall(key),
        urgent: true,
      },
    ];
  });
  const prices = keys.flatMap((key): Notice[] => {
    const history = salesHistory(key, today);
    if (history.size === 0) return [];
    const rows = underpriced(rowSales(hallAsSet(key, setups[key]), history));
    if (rows.length === 0) return [];
    return [
      {
        id: `price-${key}`,
        title: `${rowNames(rows.map((r) => r.row))} could cost more`,
        detail: `${hallLabel(key)}. ${rows.length === 1 ? 'It sells' : 'They sell'} as well as the dearest rows.`,
        href: paths.cinemaHall(key, 'sales'),
        urgent: false,
      },
    ];
  });
  return [...toMove, ...full.slice(0, 2), ...prices, ...quiet.slice(0, 2)].slice(0, 6);
}
