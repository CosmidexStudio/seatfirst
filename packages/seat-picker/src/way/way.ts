import { SEAT_DIMENSIONS, floorYAt, riserFrontZAt } from '../layout/geometry';
import { hallRows } from '../selection/rows';
import type { Hall, Seat, Vec3 } from '../types';

/*
 * The way from a door to a seat, on foot. The floor is a stack of lanes across the hall: the open
 * floor at the front, the space in front of each row, and the space behind the last one. People
 * get from one lane to the next through the openings in the row between them.
 */

/** Room a person needs to walk through a gap (meters). */
const PASSABLE = 0.45;
/** In front of a row, at least this much floor makes it a walkway: nobody has to stand up to let you by. */
const WALKWAY = 0.9;
/** Squeezing past a meter of taken seats is as bad as walking this many more. */
const SQUEEZE = 6;
/** Moving sideways less than this between two rows is following the aisle, not changing it. */
const SAME_AISLE = 0.9;

export type Side = 'left' | 'right';

export interface Door {
  /** "front-left", "back-right", or "F-left" for a door on the walkway in front of row F. */
  id: string;
  at: 'front' | 'walkway' | 'back';
  /** The row behind the walkway the door opens on. */
  row: string | null;
  /** As you face the screen. */
  side: Side;
  /** The cinema says people come in here. */
  entrance: boolean;
  position: Vec3;
}

export type Turn = Side | 'straight';

/** Which aisle to take: along a wall, or the one after so many blocks of seats. */
export type AisleName = { wall: 'near' | 'far' } | { nth: number };

/** One thing to do on the way. `until` is how far along the path it is done, in meters. */
export type WayLeg = { until: number } & (
  | { kind: 'enter'; door: Door; screen: Turn }
  /** Across the open floor at the front or the back, or along a walkway, to an aisle. */
  | { kind: 'cross'; turn: Turn; at: Door['at']; aisle: AisleName }
  /** Along an aisle, past rows. */
  | {
      kind: 'aisle';
      turn: Turn;
      /** It runs along a wall, and you haven't crossed the hall to get to it. */
      wall: boolean;
      slope: 'up' | 'down' | 'level';
      /** The row you stop at. With `walkway`, the walkway in front of it. */
      row: string;
      walkway: boolean;
      /** Which row that is, counted from `from`. */
      nth: number;
      from: Door['at'];
    }
  /** Along your own row. */
  | {
      kind: 'row';
      turn: Turn;
      row: string;
      /** There is room to walk, so nobody has to stand up. */
      open: boolean;
      /** Whole blocks of seats you go past first. */
      past: number;
      /** Your seats' places in their block, counted from the side you come from. */
      first: number;
      last: number;
      seats: Seat[];
    }
);

export interface Way {
  door: Door;
  legs: WayLeg[];
  /** The path on the floor, from the door to the first of the seats. */
  path: Vec3[];
}

/** Every door of the hall, named by where it is. */
export function hallDoors(hall: Hall): Door[] {
  const first = hall.risers[0];
  if (!first) return [];
  return hall.exits.map((e) => {
    const [x, y, z] = e.position;
    const side: Side = x < 0 ? 'left' : 'right';
    let at: Door['at'] = 'walkway';
    let row: string | null = null;
    if (Math.abs(z - hall.room.depth) < 0.05) at = 'back';
    else if (z < first.z) at = 'front';
    else {
      const level = hall.risers.filter((r) => Math.abs(r.floorY - y) < 0.01);
      row = (level.length ? level : hall.risers).reduce((a, b) => (Math.abs(b.z - z) < Math.abs(a.z - z) ? b : a)).rowLabel;
    }
    return { id: `${row ?? at}-${side}`, at, row, side, entrance: e.entrance === true, position: e.position };
  });
}

/** The hall with its people coming in by one door. An unknown door leaves it open. */
export function withEntrance(hall: Hall, doorId: string | undefined): Hall {
  const index = hallDoors(hall).findIndex((d) => d.id === doorId);
  if (index < 0) return hall;
  return { ...hall, exits: hall.exits.map((e, i) => (i === index ? { ...e, entrance: true } : e)) };
}

/** Seats booked together, as groups sitting side by side: rows from front to back, each left to right. */
export function seatGroups(hall: Hall, ids: readonly string[]): Seat[][] {
  const mine = new Set(ids);
  return hallRows(hall).flatMap((row) => {
    const groups: Seat[][] = [];
    let previous: Seat | null = null;
    for (const seat of row.seats) {
      if (mine.has(seat.id)) {
        if (previous && mine.has(previous.id) && gapBetween(previous, seat) < PASSABLE) groups.at(-1)!.push(seat);
        else groups.push([seat]);
      }
      previous = seat;
    }
    return groups;
  });
}

const half = (s: Seat) => SEAT_DIMENSIONS[s.type].width / 2;
const gapBetween = (a: Seat, b: Seat) => Math.hypot(b.position[0] - a.position[0], b.position[2] - a.position[2]) - half(a) - half(b);

interface Opening {
  row: number;
  x: number;
  wall: Side | null;
}

interface Floor {
  hall: Hall;
  rows: { label: string; seats: Seat[]; front: number; back: number }[];
  openings: Opening[][];
  /** Distance of each lane from the screen's wall, on the center line. */
  lanes: number[];
  /** Lanes with room to walk. */
  open: boolean[];
  /** A point on the floor, `u` from the screen's wall as the rows curve. */
  at(x: number, u: number): Vec3;
}

function readFloor(hall: Hall): Floor {
  const riser = hall.risers[0];
  const center = riser?.curveRadius ? riser.z - riser.curveRadius : null;
  const toU = (x: number, z: number) => (center === null ? z : center + Math.hypot(x, z - center));
  const at = (x: number, u: number): Vec3 => {
    const curved = center === null ? u : center + Math.sqrt(Math.max(0, (u - center) ** 2 - x * x));
    const z = Math.min(hall.room.depth - 0.35, curved);
    return [x, floorYAt(hall.risers, x, z), z];
  };
  const rows = hallRows(hall).map(({ label, seats }) => {
    const us = seats.map((s) => ({ u: toU(s.position[0], s.position[2]), d: SEAT_DIMENSIONS[s.type].depth / 2 }));
    return { label, seats, front: Math.min(...us.map((s) => s.u - s.d)), back: Math.max(...us.map((s) => s.u + s.d)) };
  });

  const wall = hall.room.width / 2;
  const pillars = hall.obstructions.filter((o) => o.kind === 'pillar');
  const openings = rows.map((row, i): Opening[] => {
    // What stands in this row, left to right: its seats, and pillars among them.
    const taken = row.seats.map((s): [number, number] => [s.position[0] - half(s) * Math.cos(s.rotationY), s.position[0] + half(s) * Math.cos(s.rotationY)]);
    for (const p of pillars) {
      const u = toU(p.position[0], p.position[2]);
      if (u + p.size[2] / 2 > row.front && u - p.size[2] / 2 < row.back) taken.push([p.position[0] - p.size[0] / 2, p.position[0] + p.size[0] / 2]);
    }
    taken.sort((a, b) => a[0] - b[0]);
    const out: Opening[] = [];
    let from = -wall;
    for (const [a, b] of [...taken, [wall, wall] as [number, number]]) {
      if (a - from >= PASSABLE) {
        const side = from === -wall ? 'left' : a === wall ? 'right' : null;
        out.push({ row: i, x: throughGap(hall, from, a), wall: side });
      }
      from = Math.max(from, b);
    }
    return out;
  });

  const last = rows.at(-1)!;
  const lanes = rows.map((row, i) => (i === 0 ? row.front - 0.3 : ((riserU(hall, row.label) ?? rows[i - 1]!.back) + row.front) / 2));
  const open = rows.map((row, i) => i === 0 || row.front - rows[i - 1]!.back >= WALKWAY);
  lanes.push(last.back + Math.min(0.6, Math.max(0.1, (hall.room.depth - last.back) / 2)));
  open.push(true);
  return { hall, rows, openings, lanes, open, at };
}

const riserU = (hall: Hall, label: string) => hall.risers.find((r) => r.rowLabel === label)?.z;

/** Where to walk through a gap: its middle, or in a wide one, on the hall's own aisle. */
function throughGap(hall: Hall, a: number, b: number): number {
  const mid = (a + b) / 2;
  if (b - a <= 1.6) return mid;
  const aisle = hall.aisles.reduce<number | null>((best, { x }) => (x > a && x < b && (best === null || Math.abs(x - mid) < Math.abs(best - mid)) ? x : best), null);
  return Math.min(b - 0.4, Math.max(a + 0.4, aisle ?? mid));
}

/** An opening walked through one way, or where the way starts or ends. */
interface Stop {
  x: number;
  /** The lane you come from, and the one you go on in. */
  enter: number | null;
  leave: number | null;
  opening: Opening | null;
}

/** The lane a door opens on. */
const laneOf = (floor: Floor, door: Door) => (door.at === 'front' ? 0 : door.at === 'back' ? floor.rows.length : floor.rows.findIndex((r) => r.label === door.row));

export interface WayOptions {
  /** The door you come in by. Default the hall's entrance, or else its first door. */
  door?: string;
  /** Never by steps. Default on when there is a wheelchair space among the seats. */
  stepFree?: boolean;
}

/**
 * The way to seats that are side by side. Without steps it may start at another door than the one
 * asked for; null when there is no such way.
 */
export function wayTo(hall: Hall, seats: readonly Seat[], options: WayOptions = {}): Way | null {
  const doors = hallDoors(hall);
  if (seats.length === 0 || doors.length === 0) return null;
  const stepFree = options.stepFree ?? seats.some((s) => s.type === 'wheelchair');
  const wanted = doors.find((d) => d.id === options.door) ?? doors.find((d) => d.entrance) ?? doors[0]!;
  const floor = readFloor(hall);
  const direct = route(floor, wanted, seats, stepFree);
  if (direct || !stepFree) return direct?.way ?? null;
  const others = doors.flatMap((d) => (d === wanted ? [] : (route(floor, d, seats, true) ?? [])));
  return others.reduce<{ way: Way; cost: number } | null>((a, b) => (a && a.cost <= b.cost ? a : b), null)?.way ?? null;
}

function route(floor: Floor, door: Door, seats: readonly Seat[], stepFree: boolean): { way: Way; cost: number } | null {
  const { rows, openings, lanes, open, at, hall } = floor;
  const lane = laneOf(floor, door);
  const target = rows.findIndex((r) => r.label === seats[0]!.row);
  if (lane < 0 || target < 0) return null;

  const xs = seats.map((s) => s.position[0]);
  const ends = [...new Set([Math.min(...xs), Math.max(...xs)])];
  const inward = door.at === 'back' ? 0 : door.side === 'left' ? 0.35 : -0.35;
  const stops: Stop[] = [
    { x: door.position[0] + inward, enter: null, leave: lane, opening: null },
    ...openings.flat().flatMap((o): Stop[] => [
      { x: o.x, enter: o.row, leave: o.row + 1, opening: o },
      { x: o.x, enter: o.row + 1, leave: o.row, opening: o },
    ]),
    ...ends.map((x): Stop => ({ x, enter: target, leave: null, opening: null })),
  ];
  const goal = stops.length - ends.length;
  const y = (x: number, l: number) => at(x, lanes[l]!)[1];
  if (stepFree && Math.abs(y(stops[0]!.x, lane) - door.position[1]) > 0.02) return null;

  /** Between two places in a lane: how far it is, and who has to stand up. Infinite where there's no way. */
  const across = (a: Stop, b: Stop, l: number): number => {
    const [from, to] = a.x < b.x ? [a.x, b.x] : [b.x, a.x];
    if (railed(hall, floor, a, l) || railed(hall, floor, b, l)) return Infinity;
    let squeezed = 0;
    if (!open[l]) for (const s of rows[l]!.seats) squeezed += Math.max(0, Math.min(to, s.position[0] + half(s)) - Math.max(from, s.position[0] - half(s)));
    return to - from + squeezed * SQUEEZE;
  };

  // Dijkstra's shortest way. A hall has a few openings a row, so a plain scan is quick enough.
  const cost = stops.map(() => Infinity);
  const came = stops.map(() => -1);
  const done = stops.map(() => false);
  cost[0] = 0;
  let end: number;
  for (;;) {
    let now = -1;
    for (let i = 0; i < stops.length; i++) if (!done[i] && cost[i]! < (now < 0 ? Infinity : cost[now]!)) now = i;
    if (now < 0) return null;
    if (now >= goal) {
      end = now;
      break;
    }
    done[now] = true;
    const a = stops[now]!;
    for (let i = 1; i < stops.length; i++) {
      if (done[i]) continue;
      const b = stops[i]!;
      if (b.enter !== a.leave) continue;
      if (stepFree && b.leave !== null && Math.abs(y(b.x, b.leave) - y(b.x, b.enter!)) > 0.02) continue;
      const deep = b.leave === null ? 0 : Math.abs(lanes[b.leave]! - lanes[b.enter!]!);
      const total = cost[now]! + across(a, b, b.enter!) + deep;
      if (total < cost[i]!) {
        cost[i] = total;
        came[i] = now;
      }
    }
  }

  const visited: Stop[] = [];
  for (let i = end; i > 0; i = came[i]!) visited.unshift(stops[i]!);
  return { way: describe(floor, door, stops[0]!, visited, seats), cost: cost[end]! };
}

/** The railing in front of a walkway's row stands between this opening and the walkway. */
function railed(hall: Hall, floor: Floor, stop: Stop, lane: number): boolean {
  if (!stop.opening || stop.opening.row !== lane - 1 || lane >= floor.rows.length) return false;
  const riser = hall.risers.find((r) => r.rowLabel === floor.rows[lane]!.label);
  if (!riser) return false;
  const front = riserFrontZAt(riser, stop.x);
  return hall.obstructions.some((o) => o.kind === 'railing' && Math.abs(o.position[2] - front) < 0.35 && Math.abs(o.position[0] - stop.x) < o.size[0] / 2 - 0.1);
}

type Heading = readonly [x: number, z: number];

/** Which way you turn, seen from above with the screen at the top. */
export function turnBetween(a: Heading, b: Heading): Turn {
  const right = b[0] * -a[1] + b[1] * a[0];
  return Math.abs(right) < 0.5 ? 'straight' : right > 0 ? 'right' : 'left';
}

/** Turns the places passed into a path to walk and things to do. */
function describe(floor: Floor, door: Door, start: Stop, visited: Stop[], seats: readonly Seat[]): Way {
  const { rows, openings, lanes, open, at } = floor;
  const path: Vec3[] = [];
  let length = 0;
  const go = (p: Vec3) => {
    const last = path.at(-1);
    const step = last ? Math.hypot(p[0] - last[0], p[2] - last[2]) : 0;
    if (last && step < 0.05) return;
    length += step;
    path.push(p);
  };
  /** Along a lane, following its curve. */
  const goAlong = (l: number, from: number, to: number) => {
    const n = Math.max(1, Math.ceil(Math.abs(to - from) / 0.8));
    for (let k = 0; k <= n; k++) go(at(from + ((to - from) * k) / n, lanes[l]!));
  };

  const [dx, , dz] = door.position;
  go(door.at === 'back' ? [dx, door.position[1], dz - 0.35] : [start.x, door.position[1], dz]);
  let heading: Heading = door.at === 'back' ? [0, -1] : door.side === 'left' ? [1, 0] : [-1, 0];
  const legs: WayLeg[] = [{ kind: 'enter', door, screen: turnBetween(heading, [0, -1]), until: 0 }];
  const turnTo = (next: Heading) => {
    const turn = turnBetween(heading, next);
    heading = next;
    return turn;
  };
  const placeOf = (l: number): Door['at'] => (l === 0 ? 'front' : l === rows.length ? 'back' : 'walkway');

  let x = start.x;
  let k = 0;
  /** Set once you have walked to an aisle, so its own leg needn't say where it is. */
  let crossed = false;
  while (k < visited.length - 1) {
    const stop = visited[k]!;
    const lane = stop.enter!;
    const opening = stop.opening!;
    if (Math.abs(stop.x - x) > SAME_AISLE) {
      const dir = Math.sign(stop.x - x);
      // From the front the floor is open, so walk straight there.
      if (k > 0 || door.at === 'walkway') goAlong(lane, x, stop.x);
      go(at(stop.x, lanes[lane]!));
      const passed = openings[opening.row]!.filter((o) => !o.wall && (o.x - x) * dir > 0.3 && (stop.x - o.x) * dir > -0.01).length;
      legs.push({ kind: 'cross', turn: turnTo([dir, 0]), at: placeOf(lane), aisle: opening.wall ? { wall: 'far' } : { nth: passed }, until: length });
      crossed = true;
    }
    x = stop.x;
    // On through rows for as long as the aisle goes on.
    const away = opening.row >= lane;
    let last = k;
    while (last + 1 < visited.length - 1 && Math.abs(visited[last + 1]!.x - visited[last]!.x) <= SAME_AISLE) last++;
    const from = at(x, lanes[lane]!)[1];
    for (let i = k; i <= last; i++) {
      const o = visited[i]!.opening!;
      go(at(o.x, (rows[o.row]!.front + rows[o.row]!.back) / 2));
      x = o.x;
    }
    const to = visited[last + 1]!.enter!;
    go(at(x, lanes[to]!));
    const rise = at(x, lanes[to]!)[1] - from;
    const arrived = last + 1 === visited.length - 1;
    // Behind the last row there is no row to name; the hall's own last one stands for it.
    const row = rows[Math.min(to, rows.length - 1)]!.label;
    legs.push({
      kind: 'aisle',
      turn: turnTo([0, away ? 1 : -1]),
      wall: opening.wall !== null && !crossed,
      slope: rise > 0.05 ? 'up' : rise < -0.05 ? 'down' : 'level',
      row,
      walkway: !arrived,
      nth: away ? to - lane + 1 : lane - to,
      from: placeOf(lane),
      until: length,
    });
    crossed = false;
    k = last + 1;
  }

  // Along the row to the nearest of the seats.
  const stop = visited.at(-1)!;
  const lane = stop.enter!;
  const row = rows[lane]!;
  const dir = Math.sign(stop.x - x) || 1;
  if (visited.length > 1 || door.at === 'walkway') goAlong(lane, x, stop.x);
  go(at(stop.x, lanes[lane]!));
  const blocks = blocksOf(row.seats);
  const block = blocks.find((b) => b.includes(seats[0]!)) ?? row.seats;
  const inOrder = dir > 0 ? block : [...block].reverse();
  const places = seats.map((s) => inOrder.indexOf(s) + 1);
  legs.push({
    kind: 'row',
    turn: turnTo([dir, 0]),
    row: row.label,
    open: open[lane]!,
    past: blocks.filter((b) => b !== block && b.every((s) => (s.position[0] - x) * dir > 0 && (stop.x - s.position[0]) * dir > 0)).length,
    first: Math.min(...places),
    last: Math.max(...places),
    seats: [...seats],
    until: length,
  });
  return { door, legs, path };
}

/** A row's seats in stretches with no aisle between them. */
function blocksOf(seats: readonly Seat[]): Seat[][] {
  const blocks: Seat[][] = [];
  seats.forEach((s, i) => {
    if (i > 0 && gapBetween(seats[i - 1]!, s) < PASSABLE) blocks.at(-1)!.push(s);
    else blocks.push([s]);
  });
  return blocks;
}
