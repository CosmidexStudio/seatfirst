import { areNeighbors, createRng, generateHall, hallRows, hashString, isAccessible, scoreHall, type Hall, type Seat } from '@seatfirst/seat-picker/core';
import { bookingReference } from './reference';
import { dateOf, hallsByKey, isoDate, program, type HallKey, type Showtime } from './showtimes';

/*
 * The demo cinema's sales, all invented. Every showing sells its seats to made-up parties, the
 * seats people like first, so the halls fill the way real ones do. Always the same for a showing.
 */

/** People who booked together, or are booking right now. */
export interface Party {
  reference: string;
  name: string;
  seats: string[];
  /** Still choosing: their seats are held, not sold. */
  holding: boolean;
}

const halls = new Map<HallKey, Hall>();

/** A hall with every seat free, at the prices it opened with. */
export function emptyHall(hallKey: HallKey): Hall {
  let hall = halls.get(hallKey);
  if (!hall) {
    hall = generateHall({ ...hallsByKey[hallKey], bookedRatio: 0, heldRatio: 0 });
    halls.set(hallKey, hall);
  }
  return hall;
}

const FIRST = [
  'Ada', 'Aiko', 'Amara', 'Anton', 'Ben', 'Bruno', 'Carmen', 'Chiara', 'Clara', 'Dev', 'Dina', 'Elif', 'Emil', 'Esme',
  'Farah', 'Felix', 'Gita', 'Grace', 'Hana', 'Hugo', 'Ines', 'Ivo', 'Jonas', 'Joy', 'Kai', 'Keiko', 'Lena', 'Liam',
  'Luz', 'Marek', 'Mina', 'Nadia', 'Nils', 'Noor', 'Omar', 'Oscar', 'Petra', 'Priya', 'Quinn', 'Rafael', 'Rosa', 'Ruth',
  'Samir', 'Sofia', 'Tariq', 'Tess', 'Theo', 'Umar', 'Una', 'Vera', 'Viktor', 'Wen', 'Wilma', 'Yara', 'Yusuf', 'Zoe',
];
const LAST = [
  'Abbott', 'Achebe', 'Almeida', 'Arslan', 'Bauer', 'Bianchi', 'Brandt', 'Byrne', 'Castell', 'Chandra', 'Costa', 'Dalgaard', 'Demir', 'Diaz',
  'Doyle', 'Eriksen', 'Fabre', 'Farrow', 'Fischer', 'Gallo', 'Grant', 'Haddad', 'Hansen', 'Hoang', 'Ibarra', 'Ito', 'Jansen', 'Joshi',
  'Kaplan', 'Keller', 'Kim', 'Kowal', 'Laurent', 'Leclerc', 'Lindqvist', 'Lopes', 'Marsh', 'Mbeki', 'Mehta', 'Moreau', 'Murphy', 'Nakamura',
  'Navarro', 'Novak', 'Okafor', 'Olsen', 'Ortega', 'Park', 'Patel', 'Petrov', 'Quist', 'Rahman', 'Ramos', 'Reyes', 'Rossi', 'Sato',
  'Santos', 'Schmid', 'Shah', 'Silva', 'Sorensen', 'Tan', 'Thorne', 'Torres', 'Ueda', 'Vance', 'Varga', 'Vogel', 'Walsh', 'Weber',
  'Whitlock', 'Yilmaz', 'Young', 'Zeman', 'Zhou',
];
const pick = <T>(list: readonly T[], rng: () => number) => list[Math.floor(rng() * list.length)]!;

/** How full a showing gets, 0 to 1: evenings, weekends and the bigger films do better. */
function demand(show: Showtime, rng: () => number): number {
  const hour = Number(show.time.slice(0, 2));
  const day = dateOf(show.date).getDay();
  const draw = createRng(hashString(`draw|${show.movieId}`))() * 0.24;
  const evening = hour >= 18 && hour < 22 ? 0.3 : hour >= 15 ? 0.17 : 0.06;
  return Math.min(0.94, 0.12 + evening + draw + (day === 0 || day === 5 || day === 6 ? 0.1 : 0) + rng() * 0.18);
}

const sold = new Map<string, Party[]>();

/** Who has booked a showing, before anyone using this browser did anything. */
export function partiesFor(show: Showtime): Party[] {
  const known = sold.get(show.id);
  if (known) return known;
  const hall = emptyHall(show.hallKey);
  const likes = popularity(show.hallKey);
  const rng = createRng(hashString(show.id));
  const rows = hallRows(hall).map((r) => r.seats);
  const taken = new Set<string>();
  const parties: Party[] = [];
  const names = new Set<string>();
  /** Two parties with one name would be hard to tell apart. */
  const newName = () => {
    let name = `${pick(FIRST, rng)} ${pick(LAST, rng)}`;
    while (names.has(name)) name = `${pick(FIRST, rng)} ${pick(LAST, rng)}`;
    names.add(name);
    return name;
  };
  const add = (seats: Seat[], holding = false) => {
    seats.forEach((s) => taken.add(s.id));
    parties.push({ reference: bookingReference(rng), name: newName(), seats: seats.map((s) => s.id), holding });
  };

  // A wheelchair space goes together with the seat beside it.
  for (const row of rows) {
    for (const seat of row) {
      if (seat.type !== 'wheelchair' || rng() > 0.3) continue;
      add([seat, ...row.filter((s) => s.type === 'companion' && Math.abs(s.number - seat.number) === 1)]);
    }
  }

  const free = (s: Seat) => !taken.has(s.id) && !isAccessible(s);
  /** `size` free seats side by side: the best liked of a few places they happen to look at. */
  const place = (size: number): Seat[] | null => {
    let best: Seat[] | null = null;
    let bestScore = -Infinity;
    for (let look = 0; look < 12; look++) {
      const row = pick(rows, rng);
      const from = Math.floor(rng() * row.length);
      const seats = row.slice(from, from + size);
      if (seats.length < size || !seats.every((s, i) => free(s) && (i === 0 || areNeighbors(seats[i - 1]!, s)))) continue;
      const score = seats.reduce((sum, s) => sum + likes.get(s.id)!, 0) / size + rng() * 10;
      if (score > bestScore) [best, bestScore] = [seats, score];
    }
    return best;
  };
  const sell = (count: number, holding: boolean) => {
    let left = count;
    for (let tries = 0; left > 0 && tries < 2000; tries++) {
      const r = rng();
      const size = Math.min(left, r < 0.18 ? 1 : r < 0.66 ? 2 : r < 0.82 ? 3 : r < 0.96 ? 4 : 5);
      const seats = place(size) ?? place(1);
      if (!seats) continue;
      add(seats, holding);
      left -= seats.length;
    }
  };
  sell(Math.round(hall.seats.length * demand(show, rng)), false);
  sell(Math.round(hall.seats.length * 0.025), true);

  // Any date makes a valid showing, so a long-running server would otherwise keep collecting them.
  if (sold.size >= 600) sold.clear();
  sold.set(show.id, parties);
  return parties;
}

const liked = new Map<HallKey, Map<string, number>>();

/** How much people like each seat, from what it is like to sit there. Only ever used to invent sales. */
function popularity(hallKey: HallKey): Map<string, number> {
  let map = liked.get(hallKey);
  if (!map) {
    map = new Map([...scoreHall(emptyHall(hallKey))].map(([id, s]) => [id, s.total]));
    liked.set(hallKey, map);
  }
  return map;
}

/** Days of past sales the cinema looks back on. */
export const HISTORY_DAYS = 14;

const histories = new Map<string, Map<string, number>>();

/** How often each seat was sold over the last two weeks: 0 never, 1 at every showing. */
export function salesHistory(hallKey: HallKey, today: string): Map<string, number> {
  const key = `${hallKey}|${today}`;
  const known = histories.get(key);
  if (known) return known;
  const from = dateOf(today);
  const counts = new Map(emptyHall(hallKey).seats.map((s) => [s.id, 0]));
  let shows = 0;
  for (let back = 1; back <= HISTORY_DAYS; back++) {
    const date = isoDate(new Date(from.getFullYear(), from.getMonth(), from.getDate() - back));
    for (const show of program(date)) {
      if (show.hallKey !== hallKey) continue;
      shows++;
      for (const party of partiesFor(show)) if (!party.holding) for (const id of party.seats) counts.set(id, counts.get(id)! + 1);
    }
  }
  const shares = new Map([...counts].map(([id, n]) => [id, n / Math.max(1, shows)]));
  histories.clear();
  histories.set(key, shares);
  return shares;
}
