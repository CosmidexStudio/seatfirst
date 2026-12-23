import type { Aisle, Exit, Hall, Obstruction, Riser, Screen, ScreenFormat, Seat, SeatStatus, SeatType } from '../types';
import { assignStatuses, layoutSpeakers, round, rowLabel, type SpeakerLayout } from './generateHall';
import { SEAT_DIMENSIONS } from './geometry';
import { createRng, hashString } from './random';
import { hallDoors, withEntrance } from '../way/way';

/*
 * A hall draft: the seats of a hall as a floor plan shows them (positions in
 * meters, seen from above), before the third dimension is added. Every import
 * (a CAD drawing, a seat plan, a traced picture) produces a draft; the import
 * page edits it; `buildHallFromDraft` turns it into a full Hall with stepped
 * floors, a screen, aisles, exits and speakers.
 *
 * Draft coordinates are the hall's: x across (negative on the left when facing
 * the screen), z away from the screen wall, in meters.
 */

export interface DraftSeat {
  x: number;
  z: number;
  /** Radians; 0 faces the screen. Missing: worked out from the row's curve. */
  rotation?: number;
  row: string;
  /** Printed seat number. Missing: counted along the row. */
  number?: number;
  type: SeatType;
  status: SeatStatus;
  price?: number;
}

export interface DraftPillar {
  x: number;
  z: number;
  width: number;
  depth: number;
}

export interface HallDraft {
  seats: DraftSeat[];
  pillars: DraftPillar[];
  /** Rows with a walkway (cross aisle) in front of them. */
  walkwaysBefore: string[];
  /**
   * Set once tickets may have been sold: the highest seat number ever used in
   * each row. From then on every seat keeps its number, and none is used twice.
   */
  fixedNumbers?: Record<string, number>;
  /** The screen as the plan shows it: its surface's z and its width. Missing: placed in front of the first row. */
  screen?: { z: number; width: number };
}

/** The physical hall a floor plan leaves open. Every field has a default. */
export interface DraftSettings {
  id: string;
  name: string;
  theaterName?: string;
  /** Floor rise per row. Default 0.35 m. */
  riserStep?: number;
  /** Front rows on the flat floor before the steps start. Default 1. */
  flatRows?: number;
  /** Screen width; default the plan's, or from the seating width. */
  screenWidth?: number;
  /** From the screen to the front row's seats; default the plan's, or from the screen width. */
  screenDistance?: number;
  curvedScreen?: boolean;
  screenFormat?: ScreenFormat;
  speakerLayout?: SpeakerLayout;
  /** Which side seat 1 is on, for seats without a number. Default left. */
  numberedFrom?: 'left' | 'right';
  /** Prices by seat type; a seat's own price wins. Default 12. */
  prices?: Partial<Record<'standard' | 'recliner' | 'couch', number>>;
  /** Replace the plan's bookings with this share booked at random (for a demo). */
  simulateBookings?: number;
  /** Room size; default just big enough for the seats, side aisles and screen. */
  roomWidth?: number;
  roomDepth?: number;
  /** The door people come in by, as `hallDoors` names it. Missing: not said. */
  entrance?: string;
}

const SEAT_CLEARANCE = 0.08;
const FRONT_LEGROOM = 0.45;
const MIN_LEGROOM = 0.25;
const SIDE_AISLE = 1.0;
const REAR_WALKWAY = 1.2;
const SCREEN_Z = 1.0;

/* ------------------------------------------------------------------- rows */

/** The draft's rows, front to back, each with its seats left to right. */
export function draftRows(draft: Pick<HallDraft, 'seats'>): { label: string; seats: DraftSeat[] }[] {
  const byRow = new Map<string, DraftSeat[]>();
  for (const s of draft.seats) byRow.set(s.row, [...(byRow.get(s.row) ?? []), s]);
  return [...byRow.entries()]
    .map(([label, seats]) => ({ label, seats: seats.sort((a, b) => a.x - b.x) }))
    .sort((a, b) => mean(a.seats.map((s) => s.z)) - mean(b.seats.map((s) => s.z)));
}

/** The number of the seat at place `k` in its row, for seats that don't have one of their own. */
const countedNumber = (k: number, seats: number, from: DraftSettings['numberedFrom']) => (from === 'right' ? seats - k : k + 1);

/**
 * Write every seat's number, as the hall built from this draft has it, into
 * the draft for good. Afterwards taking a seat out or adding one doesn't
 * change which seat "G9" on someone's ticket is.
 */
export function fixNumbers(draft: HallDraft, numberedFrom?: DraftSettings['numberedFrom']): HallDraft {
  if (draft.fixedNumbers) return draft;
  const numbers = new Map<DraftSeat, number>();
  const fixedNumbers: Record<string, number> = {};
  for (const row of draftRows(draft)) {
    row.seats.forEach((s, k) => {
      const number = s.number ?? countedNumber(k, row.seats.length, numberedFrom);
      numbers.set(s, number);
      fixedNumbers[row.label] = Math.max(fixedNumbers[row.label] ?? 0, number);
    });
  }
  return { ...draft, seats: draft.seats.map((s) => ({ ...s, number: numbers.get(s) })), fixedNumbers };
}

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);

/**
 * Group seats that have positions but no rows into rows: seats side by side
 * chain together, then the pieces of a row split by aisles are joined. Rows
 * are named A, B, C... from the screen back. Works for straight and curved rows.
 */
export function groupIntoRows<T extends { x: number; z: number }>(points: T[]): T[][] {
  const n = points.length;
  const parent = points.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
  const order = points.map((_, i) => i).sort((a, b) => points[a]!.x - points[b]!.x);
  // 1. Neighbours: close along the row, nearly the same distance from the screen.
  for (let a = 0; a < n; a++) {
    for (let b = a + 1; b < n; b++) {
      const p = points[order[a]!]!;
      const q = points[order[b]!]!;
      if (q.x - p.x > 1.3) break;
      if (Math.abs(q.z - p.z) < 0.35) parent[find(order[a]!)] = find(order[b]!);
    }
  }
  const pieces = new Map<number, T[]>();
  points.forEach((p, i) => pieces.set(find(i), [...(pieces.get(find(i)) ?? []), p]));
  let rows = [...pieces.values()].map((r) => r.sort((a, b) => a.x - b.x));
  // 2. Join pieces across an aisle when their facing ends line up.
  let joined = true;
  while (joined) {
    joined = false;
    rows.sort((a, b) => a[0]!.x - b[0]!.x);
    outer: for (let i = 0; i < rows.length; i++) {
      for (let j = 0; j < rows.length; j++) {
        if (i === j) continue;
        const left = rows[i]!;
        const right = rows[j]!;
        const end = left[left.length - 1]!;
        const start = right[0]!;
        const gap = start.x - end.x;
        // Curved rows drift toward the screen across a wide aisle, so allow more there.
        if (gap > 0 && gap < 3.5 && Math.abs(start.z - end.z) < 0.25 + 0.12 * gap) {
          rows[i] = [...left, ...right];
          rows = rows.filter((_, k) => k !== j);
          joined = true;
          break outer;
        }
      }
    }
  }
  return rows.sort((a, b) => mean(a.map((p) => p.z)) - mean(b.map((p) => p.z)));
}

/** Label rows front to back: A, B, C... (no I or O). */
export function labelRows<T>(rows: T[][]): { label: string; items: T[] }[] {
  return rows.map((items, i) => ({ label: rowLabel(i), items }));
}

/* ------------------------------------------------------------------ curve */

/**
 * Rows that curve around the screen share a center of curvature on the
 * center line. Fit z = a + b*x + c*x^2 to each wide row; a row curving
 * toward the screen has c < 0 and radius -1 / (2c). Returns the shared
 * center's z, or undefined for straight rows.
 */
export function fitRowCurve(rows: { seats: { x: number; z: number }[] }[]): number | undefined {
  const centers: number[] = [];
  for (const { seats } of rows) {
    if (seats.length < 4) continue;
    const xs = seats.map((s) => s.x);
    if (Math.max(...xs) - Math.min(...xs) < 3) continue;
    const fit = quadratic(seats);
    if (!fit || fit.c > -0.004) continue; // flatter than a 125 m radius: straight
    const r = -1 / (2 * fit.c);
    centers.push(fit.a - r);
  }
  if (centers.length === 0 || centers.length < rows.filter((r) => r.seats.length >= 4).length / 2) return undefined;
  centers.sort((a, b) => a - b);
  return centers[Math.floor(centers.length / 2)];
}

function quadratic(points: { x: number; z: number }[]) {
  // Least squares through the normal equations (3x3).
  let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, t0 = 0, t1 = 0, t2 = 0; // prettier-ignore
  for (const { x, z } of points) {
    s0 += 1;
    s1 += x;
    s2 += x * x;
    s3 += x * x * x;
    s4 += x * x * x * x;
    t0 += z;
    t1 += x * z;
    t2 += x * x * z;
  }
  const m = [
    [s0, s1, s2, t0],
    [s1, s2, s3, t1],
    [s2, s3, s4, t2],
  ];
  for (let i = 0; i < 3; i++) {
    let p = i;
    for (let r = i + 1; r < 3; r++) if (Math.abs(m[r]![i]!) > Math.abs(m[p]![i]!)) p = r;
    [m[i], m[p]] = [m[p]!, m[i]!];
    if (Math.abs(m[i]![i]!) < 1e-9) return null;
    for (let r = 0; r < 3; r++) {
      if (r === i) continue;
      const f = m[r]![i]! / m[i]![i]!;
      for (let c = i; c < 4; c++) m[r]![c]! -= f * m[i]![c]!;
    }
  }
  return { a: m[0]![3]! / m[0]![0]!, b: m[1]![3]! / m[1]![1]!, c: m[2]![3]! / m[2]![2]! };
}

/* ---------------------------------------------------------------- builder */

/** Where the screen goes, in the draft's own coordinates: the plan's, the settings', or in front of the first row. */
export function draftScreen(draft: HallDraft, settings: Pick<DraftSettings, 'screenWidth' | 'screenDistance'>): { z: number; width: number } {
  const rows = draftRows(draft);
  if (rows.length === 0) return { z: 0, width: settings.screenWidth ?? 8 };
  const xs = draft.seats.flatMap((s) => [s.x - SEAT_DIMENSIONS[s.type].width / 2, s.x + SEAT_DIMENSIONS[s.type].width / 2]);
  const seatingWidth = Math.max(...xs) - Math.min(...xs);
  const width = round(settings.screenWidth ?? draft.screen?.width ?? Math.min(22, Math.max(6, seatingWidth * 0.95)), 2);
  const centerZ = fitRowCurve(rows);
  const u = (x: number, z: number) => (centerZ === undefined ? z : centerZ + Math.hypot(x, z - centerZ));
  const firstSeatsZ = Math.min(...rows[0]!.seats.map((s) => u(s.x, s.z) - SEAT_DIMENSIONS[s.type].depth / 2));
  const z =
    settings.screenDistance !== undefined
      ? firstSeatsZ - settings.screenDistance
      : (draft.screen?.z ?? firstSeatsZ - FRONT_LEGROOM - Math.max(3.5, width * 0.42));
  return { z, width };
}

/** Turn a draft into a full hall: stepped floor, screen, aisles, exits, speakers. Throws on an impossible draft. */
export function buildHallFromDraft(draft: HallDraft, settings: DraftSettings): Hall {
  const rows = draftRows(draft);
  if (rows.length === 0) throw new Error('The plan has no seats.');
  const riserStep = settings.riserStep ?? 0.35;
  const flatRows = settings.flatRows ?? 1;
  const prices = { standard: 12, ...settings.prices };
  const depthOf = (s: DraftSeat) => SEAT_DIMENSIONS[s.type].depth;

  // 1. Curved rows: measure along the arc ("u" is z on the center line).
  const centerZ = fitRowCurve(rows);
  const u = (x: number, z: number) => (centerZ === undefined ? z : centerZ + Math.hypot(x, z - centerZ));
  const front = rows.map((r) => Math.min(...r.seats.map((s) => u(s.x, s.z) - depthOf(s) / 2)));
  const back = rows.map((r) => Math.max(...r.seats.map((s) => u(s.x, s.z) + depthOf(s) / 2)));

  // 2. Screen: the plan's, or in front of the first row. Then shift everything so it sits 1 m from the front wall.
  const { z: planScreenZ, width: screenWidth } = draftScreen(draft, settings);
  const dz = SCREEN_Z - planScreenZ;
  const screen: Screen = {
    width: screenWidth,
    height: round(screenWidth / 2.39, 2),
    bottomY: 1.1,
    z: SCREEN_Z,
    format: settings.screenFormat ?? 'standard',
  };
  if (settings.curvedScreen) screen.curveRadius = round(screenWidth * 1.5, 2);
  const shiftedCenter = centerZ === undefined ? undefined : centerZ + dz;

  // 3. Risers: each row's floor runs from just behind the row in front to behind its own seats.
  const walkway = new Set(draft.walkwaysBefore);
  const risers: Riser[] = [];
  let floor = 0;
  rows.forEach((row, i) => {
    let start: number;
    if (i === 0) start = Math.max(screen.z + 0.5, front[0]! + dz - FRONT_LEGROOM);
    else {
      const behindPrevious = back[i - 1]! + dz + SEAT_CLEARANCE;
      const room = front[i]! + dz - behindPrevious;
      if (room < -0.05) throw new Error(`Row ${row.label} overlaps row ${rows[i - 1]!.label}.`);
      start = room >= MIN_LEGROOM ? behindPrevious : (behindPrevious + front[i]! + dz) / 2 - MIN_LEGROOM / 2;
    }
    let step = i < flatRows ? 0 : riserStep;
    if (walkway.has(row.label) && i > 0) step += riserStep;
    floor += step;
    const riser: Riser = { rowLabel: row.label, z: round(start), floorY: round(floor), depth: 0 };
    if (shiftedCenter !== undefined) riser.curveRadius = round(start - shiftedCenter);
    risers.push(riser);
  });
  risers.forEach((r, i) => {
    if (i + 1 < risers.length) r.depth = round(risers[i + 1]!.z - r.z);
  });
  const maxFloor = Math.max(0, ...risers.map((r) => r.floorY));
  const roomHeight = round(Math.max(screen.bottomY + screen.height + 1.0, maxFloor + 3.2), 2);

  // 4. Seats.
  const seats: Seat[] = [];
  const ids = new Set<string>();
  rows.forEach((row, i) => {
    const riser = risers[i]!;
    row.seats.forEach((s, k) => {
      const z = s.z + dz;
      const number = s.number ?? countedNumber(k, row.seats.length, settings.numberedFrom);
      const id = `${row.label}${number}`;
      if (ids.has(id)) throw new Error(`Seat ${id} appears twice.`);
      ids.add(id);
      const rotation = s.rotation ?? (shiftedCenter === undefined ? 0 : Math.atan2(s.x, z - shiftedCenter));
      const typePrice = s.type === 'recliner' || s.type === 'couch' ? (prices[s.type] ?? prices.standard) : prices.standard;
      seats.push({
        id,
        row: row.label,
        number,
        position: [round(s.x), riser.floorY, round(z)],
        rotationY: round(rotation, 4),
        type: s.type,
        status: s.status,
        price: round(s.price ?? typePrice, 2),
      });
    });
  });
  if (settings.simulateBookings !== undefined) {
    assignStatuses(seats, createRng(hashString(settings.id)), settings.simulateBookings, 0.02);
  }

  // 5. Room.
  const halfExtent = Math.max(...seats.map((s) => Math.abs(s.position[0]) + SEAT_DIMENSIONS[s.type].width / 2));
  const roomWidth = round(Math.max(settings.roomWidth ?? 0, 2 * (halfExtent + SIDE_AISLE), screen.width + 1.0), 2);
  const seatsBack = Math.max(...seats.map((s) => s.position[2] + SEAT_DIMENSIONS[s.type].depth / 2));
  const roomDepth = round(Math.max(settings.roomDepth ?? 0, seatsBack + REAR_WALKWAY), 2);
  const last = risers[risers.length - 1]!;
  last.depth = round(roomDepth - last.z);

  // 6. Pillars and walkway railings.
  const obstructions: Obstruction[] = draft.pillars.map((p) => ({
    kind: 'pillar',
    position: [round(p.x), round(roomHeight / 2), round(p.z + dz)],
    size: [p.width, roomHeight, p.depth],
  }));
  rows.forEach((row, i) => {
    if (!walkway.has(row.label) || i === 0) return;
    const riser = risers[i]!;
    for (const [a, b] of runs(row.seats)) {
      const mid = (a + b) / 2;
      const z = shiftedCenter === undefined ? riser.z : shiftedCenter + Math.sqrt(Math.max(0, (riser.z - shiftedCenter) ** 2 - mid * mid));
      obstructions.push({ kind: 'railing', position: [round(mid), round(riser.floorY + 0.475), round(z)], size: [round(b - a), 0.95, 0.06] });
    }
  });

  // 7. Aisles: gaps most rows share (rows of wider seats may not line up exactly).
  const sideWidth = round(roomWidth / 2 - halfExtent, 2);
  const aisles: Aisle[] = [
    { x: round(-roomWidth / 2 + sideWidth / 2), width: sideWidth },
    ...sharedGaps(rows.map((r) => r.seats)).map(([a, b]) => ({ x: round((a + b) / 2), width: round(b - a, 2) })),
    { x: round(roomWidth / 2 - sideWidth / 2), width: sideWidth },
  ];

  // 8. Exits: front corners, both ends of each walkway, the back corners.
  const halfW = roomWidth / 2;
  const frontExitZ = round(Math.min(screen.z + 1.5, risers[0]!.z - 0.8));
  const exits: Exit[] = [
    { position: [-halfW, 0, Math.max(0.6, frontExitZ)], label: 'Exit' },
    { position: [halfW, 0, Math.max(0.6, frontExitZ)], label: 'Exit' },
  ];
  rows.forEach((row, i) => {
    if (!walkway.has(row.label) || i === 0) return;
    const riser = risers[i]!;
    const z = round(riser.z + 0.6);
    exits.push({ position: [-halfW, riser.floorY, z], label: 'Exit' }, { position: [halfW, riser.floorY, z], label: 'Exit' });
  });
  const rearX = round(halfW - sideWidth / 2);
  exits.push({ position: [-rearX, last.floorY, roomDepth], label: 'Exit' }, { position: [rearX, last.floorY, roomDepth], label: 'Exit' });

  const speakers = layoutSpeakers({
    layout: settings.speakerLayout ?? (seats.length > 180 ? '7.1' : '5.1'),
    screen,
    risers,
    roomWidth,
    roomDepth,
    roomHeight,
    seatingFrontZ: risers[0]!.z,
  });

  const hall: Hall = {
    id: settings.id,
    name: settings.name,
    theaterName: settings.theaterName ?? '',
    room: { width: roomWidth, depth: roomDepth, height: roomHeight },
    screen,
    risers,
    speakers,
    obstructions,
    exits,
    aisles,
    seats,
  };
  return withEntrance(hall, settings.entrance);
}

/** Stretches of a row with seats side by side (gaps up to 0.3 m), as [left, right] edges. */
function runs(seats: DraftSeat[]): [number, number][] {
  const out: [number, number][] = [];
  for (const s of [...seats].sort((a, b) => a.x - b.x)) {
    const w = SEAT_DIMENSIONS[s.type].width;
    const a = s.x - w / 2;
    const b = s.x + w / 2;
    const prev = out[out.length - 1];
    if (prev && a - prev[1] <= 0.3) prev[1] = Math.max(prev[1], b);
    else out.push([a, b]);
  }
  return out;
}

/**
 * Gaps (0.45 m or wider) between the seats of a row, gathered over all rows:
 * a gap counts as an aisle when at least half the rows have one there.
 */
function sharedGaps(rows: DraftSeat[][]): [number, number][] {
  const gaps = rows.map((seats) => {
    const r = runs(seats);
    return r.slice(1).flatMap((run, k): [number, number][] => (run[0] - r[k]![1] >= 0.45 ? [[r[k]![1], run[0]]] : []));
  });
  const clusters: { center: number; members: [number, number][]; rows: Set<number> }[] = [];
  gaps.forEach((list, row) => {
    for (const g of list) {
      const c = (g[0] + g[1]) / 2;
      const near = clusters.find((cl) => Math.abs(cl.center - c) < 0.9);
      if (near) {
        near.members.push(g);
        near.rows.add(row);
        near.center = near.members.reduce((sum, m) => sum + (m[0] + m[1]) / 2, 0) / near.members.length;
      } else clusters.push({ center: c, members: [g], rows: new Set([row]) });
    }
  });
  const median = (v: number[]) => [...v].sort((p, q) => p - q)[Math.floor(v.length / 2)]!;
  return clusters
    .filter((cl) => cl.rows.size >= rows.length / 2)
    .map((cl): [number, number] => [median(cl.members.map((m) => m[0])), median(cl.members.map((m) => m[1]))])
    .sort((p, q) => p[0] - q[0]);
}

/* ------------------------------------------------------------- round trip */

/** A built hall back into an editable draft and the settings that rebuild it. */
export function draftFromHall(hall: Hall): { draft: HallDraft; settings: DraftSettings } {
  const seats: DraftSeat[] = hall.seats.map((s) => ({
    x: s.position[0],
    z: s.position[2],
    rotation: s.rotationY,
    row: s.row,
    number: s.number,
    type: s.type,
    status: s.status,
    price: s.price,
  }));
  const pillars: DraftPillar[] = hall.obstructions
    .filter((o) => o.kind === 'pillar')
    .map((o) => ({ x: o.position[0], z: o.position[2], width: o.size[0], depth: o.size[2] }));
  // A railing stands at the front edge of a walkway's row.
  const walkwaysBefore = hall.obstructions
    .filter((o) => o.kind === 'railing')
    .flatMap((o) => {
      const riser = hall.risers.find((r) => Math.abs(riserFront(r, o.position[0]) - o.position[2]) < 0.2);
      return riser ? [riser.rowLabel] : [];
    })
    .filter((label, i, all) => all.indexOf(label) === i);
  const steps = hall.risers.map((r, i) => r.floorY - (hall.risers[i - 1]?.floorY ?? 0)).filter((s) => s > 0);
  const flatRows = hall.risers.findIndex((r) => r.floorY > 0);
  const settings: DraftSettings = {
    id: hall.id,
    name: hall.name,
    theaterName: hall.theaterName,
    riserStep: steps.length ? [...steps].sort((a, b) => a - b)[Math.floor(steps.length / 2)] : 0.35,
    flatRows: flatRows < 0 ? hall.risers.length : flatRows,
    screenWidth: hall.screen.width,
    curvedScreen: hall.screen.curveRadius !== undefined,
    screenFormat: hall.screen.format,
    roomWidth: hall.room.width,
    roomDepth: hall.room.depth,
  };
  const entrance = hallDoors(hall).find((d) => d.entrance)?.id;
  if (entrance) settings.entrance = entrance;
  return { draft: { seats, pillars, walkwaysBefore, screen: { z: hall.screen.z, width: hall.screen.width } }, settings };
}

function riserFront(r: Riser, x: number): number {
  if (!r.curveRadius) return r.z;
  const center = r.z - r.curveRadius;
  return center + Math.sqrt(Math.max(0, r.curveRadius ** 2 - x * x));
}

/* -------------------------------------------------------------- spacing */

/** Space between a row's seat backs and the next row's seat fronts: legroom, more for recliners' footrests. */
const ROW_GAP = 0.35;
const RECLINER_GAP = 0.8;
/** Neighbors share an armrest, so seat centers can be a little closer than the seats' widths. */
const SIDE_GAP = -0.04;
/** Overlaps smaller than this are drawing slop, not worth moving seats for. */
const SLOP = 0.03;

/** A seat in row coordinates: `along` the row (arc length on curved rows), `u` away from the screen. */
function rowFrame(rows: ReturnType<typeof draftRows>) {
  const c = fitRowCurve(rows);
  return {
    to: (s: { x: number; z: number }) => {
      if (c === undefined) return { along: s.x, u: s.z };
      const r = Math.hypot(s.x, s.z - c);
      return { along: Math.atan2(s.x, s.z - c) * r, u: c + r };
    },
    from: (along: number, u: number) => {
      if (c === undefined) return { x: along, z: u };
      const r = u - c;
      const t = along / r;
      return { x: r * Math.sin(t), z: c + r * Math.cos(t) };
    },
  };
}

/** Rows whose seats overlap side by side. */
export function crowdedRows(draft: HallDraft): string[] {
  const rows = draftRows(draft);
  const frame = rowFrame(rows);
  return rows
    .filter((row) => {
      const seats = row.seats.map((s) => ({ s, ...frame.to(s) })).sort((a, b) => a.along - b.along);
      return seats.some((p, k) => {
        const q = seats[k + 1];
        return q && q.along - p.along < (SEAT_DIMENSIONS[p.s.type].width + SEAT_DIMENSIONS[q.s.type].width) / 2 + SIDE_GAP - SLOP;
      });
    })
    .map((r) => r.label);
}

/**
 * Make room for every seat: seats that overlap in a row are spread outward
 * from the middle, and rows too close to the row in front (for their seats'
 * depth and legroom) move back, taking every row behind them along. Seats
 * are only ever moved apart, never closer.
 */
export function spaceDraft(draft: HallDraft): HallDraft {
  const rows = draftRows(draft);
  if (rows.length === 0) return draft;
  const frame = rowFrame(rows);
  const moved = new Map<DraftSeat, { along: number; u: number }>();
  const width = (s: DraftSeat) => SEAT_DIMENSIONS[s.type].width;
  const depth = (s: DraftSeat) => SEAT_DIMENSIONS[s.type].depth;

  let push = 0;
  let previousBack = -Infinity;
  let previousGap = ROW_GAP;
  const rowShift: { u: number; shift: number }[] = [];
  for (const row of rows) {
    const seats = row.seats.map((s) => ({ s, ...frame.to(s) })).sort((a, b) => a.along - b.along);
    const start = seats.map((p) => p.along);
    // An aisle (a gap a person walks through) keeps its width as seats spread.
    const aisleGap = (k: number, l: number) => {
      const gap = Math.abs(start[l]! - start[k]!) - (width(seats[k]!.s) + width(seats[l]!.s)) / 2;
      return gap >= 0.45 ? Math.abs(start[l]! - start[k]!) : 0;
    };
    // Side by side, outward from the seat nearest the middle.
    const mid = seats.reduce((best, p, k) => (Math.abs(p.along) < Math.abs(seats[best]!.along) ? k : best), 0);
    for (let k = mid + 1; k < seats.length; k++) {
      const p = seats[k - 1]!;
      const q = seats[k]!;
      const need = p.along + Math.max((width(p.s) + width(q.s)) / 2 + SIDE_GAP, aisleGap(k - 1, k));
      if (q.along < need - SLOP) q.along = need;
    }
    for (let k = mid - 1; k >= 0; k--) {
      const p = seats[k + 1]!;
      const q = seats[k]!;
      const need = p.along - Math.max((width(p.s) + width(q.s)) / 2 + SIDE_GAP, aisleGap(k, k + 1));
      if (q.along > need + SLOP) q.along = need;
    }
    // Front to back.
    const front = Math.min(...seats.map((p) => p.u + push - depth(p.s) / 2));
    const short = previousBack + previousGap - front;
    if (short > SLOP) push += short;
    for (const p of seats) moved.set(p.s, { along: p.along, u: p.u + push });
    rowShift.push({ u: Math.min(...seats.map((p) => p.u)), shift: push });
    previousBack = Math.max(...seats.map((p) => p.u + push + depth(p.s) / 2));
    previousGap = row.seats.some((s) => s.type === 'recliner') ? RECLINER_GAP : ROW_GAP;
  }

  const r3 = (v: number) => Math.round(v * 1000) / 1000;
  const seats = draft.seats.map((s) => {
    const m = moved.get(s);
    if (!m) return s;
    const before = frame.to(s);
    if (Math.abs(before.along - m.along) < 1e-6 && Math.abs(before.u - m.u) < 1e-6) return s;
    const p = frame.from(m.along, m.u);
    return { ...s, x: r3(p.x), z: r3(p.z) };
  });
  // Pillars move back with the rows they stand among.
  const shiftAt = (z: number) => [...rowShift].reverse().find((r) => z >= r.u - 0.5)?.shift ?? 0;
  const pillars = draft.pillars.map((p) => ({ ...p, z: r3(p.z + shiftAt(p.z)) }));
  return { ...draft, seats, pillars, screen: draft.screen };
}
