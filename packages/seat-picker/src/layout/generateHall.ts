import type {
  Aisle,
  Exit,
  Hall,
  Obstruction,
  Riser,
  Screen,
  Seat,
  SeatStatus,
  SeatType,
  Speaker,
  SpeakerChannel,
  Vec3,
} from '../types';
import { SEAT_DIMENSIONS, floorYAt } from './geometry';
import { createRng } from './random';
import { withEntrance } from '../way/way';

/** Seat types a whole row can be made of. Wheelchair and companion places are added with `accessible`. */
export type RowSeatType = 'standard' | 'recliner' | 'couch';

export interface RowTypeRange {
  /** First row index (0 = front row), inclusive. */
  from: number;
  /** Last row index, inclusive. */
  to: number;
  type: RowSeatType;
  /** Row-to-row distance for these rows; defaults to `HallParams.rowSpacing`. */
  rowSpacing?: number;
  /** Riser step height for these rows; defaults to `HallParams.riserStep`. */
  riserStep?: number;
}

export interface AccessibleSpace {
  row: number;
  /** 1-based position in the row (before seats removed by pillars are dropped). */
  seat: number;
  /** Which neighbor becomes the companion seat. */
  companion: 'left' | 'right';
}

export interface PillarSpec {
  x: number;
  /** Row index the pillar stands in (centered on that riser). */
  row: number;
  /** Footprint [width, depth]; default [0.7, 0.7]. */
  size?: [number, number];
}

export interface CrossAisleSpec {
  /** Index of the first row behind the cross aisle. */
  beforeRow: number;
  /** Walkway depth. */
  width: number;
  /** Extra floor step at the walkway, on top of the row's own riser step. */
  extraStep?: number;
  /** Railing along the front edge of the walkway; default 0.95 m. Set 0 for none. */
  railingHeight?: number;
}

export interface PriceSpec {
  standard: number;
  recliner?: number;
  couch?: number;
  /** Surcharge for the rows in [from, to] (indices, inclusive). */
  premiumRows?: { from: number; to: number; surcharge: number };
}

export type SpeakerLayout = '5.1' | '7.1';

export interface HallParams {
  id: string;
  name: string;
  theaterName: string;
  /** Seed for everything random (bookings). Same params + seed = same hall. */
  seed: number;
  rows: number;
  /** Seats per block, left to right. An aisle separates consecutive blocks. */
  blocks: number[];
  /** Per-row block sizes. Every row must have the same number of blocks. */
  blockOverrides?: { row: number; blocks: number[] }[];
  /** Width of the aisles between blocks. Default 1.1. */
  aisleWidth?: number;
  /** Minimum width of the side aisles along the walls. Default 1.0. */
  sideAisleWidth?: number;
  /** Row-to-row distance. Default 1.0. */
  rowSpacing?: number;
  /** Z of the front edge of the first row's riser. */
  firstRowZ: number;
  /** Floor rise per row. Default 0.35. */
  riserStep?: number;
  /** Number of front rows on the main floor before the risers start. Default 1. */
  flatRows?: number;
  /** Radius of the front row's arc. Omit for straight rows. */
  rowCurveRadius?: number;
  rowTypes?: RowTypeRange[];
  accessible?: AccessibleSpace[];
  pillars?: PillarSpec[];
  crossAisle?: CrossAisleSpec;
  screen: Screen;
  speakerLayout: SpeakerLayout;
  /** Share of seats marked booked. Default 0.4. */
  bookedRatio?: number;
  /** Share of seats marked held. Default 0.03. */
  heldRatio?: number;
  /** Minimum room height; the generator raises it if the screen or risers need more. */
  roomHeight?: number;
  /** Walkway behind the last row. Default 1.2. */
  rearWalkway?: number;
  /** The door people come in by, as `hallDoors` names it: "front-left", "back-right", "F-left". */
  entrance?: string;
  prices: PriceSpec;
}

const SEAT_CLEARANCE = 0.08; // gap between a seat's back and the riser's back edge
const PILLAR_MARGIN = 0.05;

/** Row labels A, B, C... skipping I and O (easily confused with 1 and 0), then AA, AB... */
export function rowLabel(index: number): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let n = index;
  let label = '';
  do {
    label = letters[n % letters.length] + label;
    n = Math.floor(n / letters.length) - 1;
  } while (n >= 0);
  return label;
}

interface RowMeta {
  label: string;
  type: RowSeatType;
  blocks: SeatType[][];
  spacing: number;
  step: number;
}

interface RawSeat {
  rowIndex: number;
  type: SeatType;
  position: Vec3;
  rotationY: number;
}

export const round = (v: number, digits = 3) => {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
};

/** Build a full, valid Hall from a handful of layout parameters. */
export function generateHall(params: HallParams): Hall {
  const aisleWidth = params.aisleWidth ?? 1.1;
  const sideAisleWidth = params.sideAisleWidth ?? 1.0;
  const rowSpacing = params.rowSpacing ?? 1.0;
  const riserStep = params.riserStep ?? 0.35;
  const flatRows = params.flatRows ?? 1;
  const rearWalkway = params.rearWalkway ?? 1.2;
  const curveR = params.rowCurveRadius;

  if (params.rows < 1) throw new Error('generateHall: rows must be at least 1');
  if (params.blocks.length < 1 || params.blocks.some((b) => b < 1)) {
    throw new Error('generateHall: blocks must be a non-empty list of positive seat counts');
  }
  if (params.firstRowZ <= params.screen.z) {
    throw new Error('generateHall: the first row must be behind the screen (firstRowZ > screen.z)');
  }

  // 1. Row metadata and seat types per block.
  const rows: RowMeta[] = [];
  for (let i = 0; i < params.rows; i++) {
    const range = params.rowTypes?.find((r) => i >= r.from && i <= r.to);
    const type = range?.type ?? 'standard';
    const counts = params.blockOverrides?.find((o) => o.row === i)?.blocks ?? params.blocks;
    if (counts.length !== params.blocks.length) {
      throw new Error(`generateHall: row ${i} must have ${params.blocks.length} blocks`);
    }
    rows.push({
      label: rowLabel(i),
      type,
      blocks: counts.map((n) => Array.from({ length: n }, () => type as SeatType)),
      spacing: range?.rowSpacing ?? rowSpacing,
      step: range?.riserStep ?? riserStep,
    });
  }

  // 2. Wheelchair spaces and their companion seats.
  for (const space of params.accessible ?? []) {
    const row = rows[space.row];
    if (!row) throw new Error(`generateHall: accessible space in unknown row ${space.row}`);
    const locate = (seat: number) => {
      let n = seat;
      for (const block of row.blocks) {
        if (n >= 1 && n <= block.length) return { block, index: n - 1 };
        n -= block.length;
      }
      return undefined;
    };
    const wheelchair = locate(space.seat);
    if (!wheelchair) throw new Error(`generateHall: row ${row.label} has no seat ${space.seat}`);
    const companionIndex = wheelchair.index + (space.companion === 'left' ? -1 : 1);
    if (companionIndex < 0 || companionIndex >= wheelchair.block.length) {
      throw new Error(`generateHall: companion seat for ${row.label}${space.seat} falls into an aisle`);
    }
    wheelchair.block[wheelchair.index] = 'wheelchair';
    wheelchair.block[companionIndex] = 'companion';
  }

  // 3. Aisles, in "row coordinate" s (arc length along the row; equals x for straight rows).
  const blockWidth = (block: SeatType[]) => block.reduce((w, t) => w + SEAT_DIMENSIONS[t].width, 0);
  const nBlocks = params.blocks.length;
  const maxBlockWidths = params.blocks.map((_, j) =>
    Math.max(...rows.map((r) => blockWidth(r.blocks[j] ?? []))),
  );
  const totalWidth = maxBlockWidths.reduce((a, b) => a + b, 0) + aisleWidth * (nBlocks - 1);
  const aisleCenters: number[] = [];
  {
    let cursor = -totalWidth / 2;
    maxBlockWidths.forEach((w, j) => {
      cursor += w;
      if (j < nBlocks - 1) {
        aisleCenters.push(cursor + aisleWidth / 2);
        cursor += aisleWidth;
      }
    });
  }
  // Outer blocks hug their aisle; middle blocks are centered between theirs.
  const blockStart = (j: number, width: number): number => {
    if (nBlocks === 1) return -width / 2;
    const half = aisleWidth / 2;
    if (j === 0) return aisleCenters[0]! - half - width;
    if (j === nBlocks - 1) return aisleCenters[nBlocks - 2]! + half;
    const left = aisleCenters[j - 1]! + half;
    const right = aisleCenters[j]! - half;
    return (left + right) / 2 - width / 2;
  };

  // 4. Risers (stepped floor).
  const curveCenterZ = curveR ? params.firstRowZ - curveR : 0;
  const risers: Riser[] = [];
  {
    let front = params.firstRowZ;
    let floor = 0;
    rows.forEach((row, i) => {
      let depth = row.spacing;
      let step = i < flatRows ? 0 : row.step;
      if (params.crossAisle && i === params.crossAisle.beforeRow) {
        depth += params.crossAisle.width;
        step += params.crossAisle.extraStep ?? 0;
      }
      floor += step;
      const riser: Riser = { rowLabel: row.label, z: round(front), floorY: round(floor), depth: round(depth) };
      if (curveR) riser.curveRadius = round(front - curveCenterZ);
      risers.push(riser);
      front += depth;
    });
  }
  const seatingBackZ = risers.reduce((z, r) => Math.max(z, r.z + r.depth), 0);

  // 5. Room height (needed for pillars and speakers).
  const maxFloor = Math.max(0, ...risers.map((r) => r.floorY));
  const roomHeight = round(
    Math.max(params.roomHeight ?? 0, params.screen.bottomY + params.screen.height + 1.0, maxFloor + 3.2),
    2,
  );

  // 6. Seat placement.
  const toWorld = (s: number, centerLineZ: number): { x: number; z: number; rotationY: number } => {
    if (!curveR) return { x: s, z: centerLineZ, rotationY: 0 };
    const r = centerLineZ - curveCenterZ;
    const theta = s / r;
    return { x: r * Math.sin(theta), z: curveCenterZ + r * Math.cos(theta), rotationY: theta };
  };

  let raw: RawSeat[] = [];
  rows.forEach((row, i) => {
    const riser = risers[i]!;
    row.blocks.forEach((block, j) => {
      let s = blockStart(j, blockWidth(block));
      for (const type of block) {
        const { width, depth } = SEAT_DIMENSIONS[type];
        const centerS = s + width / 2;
        const centerLineZ = riser.z + riser.depth - depth / 2 - SEAT_CLEARANCE;
        const w = toWorld(centerS, centerLineZ);
        raw.push({
          rowIndex: i,
          type,
          position: [round(w.x), riser.floorY, round(w.z)],
          rotationY: round(w.rotationY, 4),
        });
        s += width;
      }
    });
  });

  // 7. Obstructions: pillars (seats under them are removed) and the cross-aisle railing.
  const obstructions: Obstruction[] = [];
  for (const pillar of params.pillars ?? []) {
    const riser = risers[pillar.row];
    if (!riser) throw new Error(`generateHall: pillar in unknown row ${pillar.row}`);
    const [pw, pd] = pillar.size ?? [0.7, 0.7];
    const pz = toWorld(pillar.x, riser.z + riser.depth / 2).z;
    obstructions.push({
      kind: 'pillar',
      position: [round(pillar.x), round(roomHeight / 2), round(pz)],
      size: [pw, roomHeight, pd],
    });
    raw = raw.filter((seat) => {
      const { width, depth } = SEAT_DIMENSIONS[seat.type];
      const overlapX = Math.abs(seat.position[0] - pillar.x) < width / 2 + pw / 2 + PILLAR_MARGIN;
      const overlapZ = Math.abs(seat.position[2] - pz) < depth / 2 + pd / 2 + PILLAR_MARGIN;
      return !(overlapX && overlapZ);
    });
  }

  const cross = params.crossAisle;
  const railingHeight = cross?.railingHeight ?? 0.95;
  if (cross && railingHeight > 0) {
    const row = rows[cross.beforeRow];
    const riser = risers[cross.beforeRow];
    if (!row || !riser) throw new Error(`generateHall: cross aisle before unknown row ${cross.beforeRow}`);
    // One railing segment per block, leaving the aisles open for the stairs.
    row.blocks.forEach((block, j) => {
      const width = blockWidth(block);
      const start = blockStart(j, width);
      const mid = toWorld(start + width / 2, riser.z);
      obstructions.push({
        kind: 'railing',
        position: [round(mid.x), round(riser.floorY + railingHeight / 2), round(mid.z)],
        size: [round(width), railingHeight, 0.06],
      });
    });
  }

  // 8. Numbering, status and price.
  const rng = createRng(params.seed);
  const bookedRatio = params.bookedRatio ?? 0.4;
  const heldRatio = params.heldRatio ?? 0.03;
  const prices = params.prices;
  const seats: Seat[] = [];

  rows.forEach((row, i) => {
    const inRow = raw.filter((s) => s.rowIndex === i).sort((a, b) => a.position[0] - b.position[0]);

    const rowBase = prices[row.type] ?? prices.standard;
    const premium =
      prices.premiumRows && i >= prices.premiumRows.from && i <= prices.premiumRows.to
        ? prices.premiumRows.surcharge
        : 0;

    inRow.forEach((s, k) => {
      const number = k + 1;
      const typeBase = s.type === 'recliner' || s.type === 'couch' ? (prices[s.type] ?? rowBase) : rowBase;
      seats.push({
        id: `${row.label}${number}`,
        row: row.label,
        number,
        position: s.position,
        rotationY: s.rotationY,
        type: s.type,
        status: 'available',
        price: round(typeBase + premium, 2),
      });
    });
  });
  assignStatuses(seats, rng, bookedRatio, heldRatio);

  // 9. Room footprint and aisles.
  const seatHalfExtent = Math.max(
    0,
    ...seats.map((s) => Math.abs(s.position[0]) + SEAT_DIMENSIONS[s.type].width / 2),
  );
  const roomWidth = round(Math.max(2 * (seatHalfExtent + sideAisleWidth), params.screen.width + 1.0), 2);
  const roomDepth = round(seatingBackZ + rearWalkway, 2);
  const lastRiser = risers[risers.length - 1]!;
  lastRiser.depth = round(roomDepth - lastRiser.z); // the rear walkway is part of the top riser

  const sideWidth = round(roomWidth / 2 - seatHalfExtent, 2);
  const aisles: Aisle[] = [
    { x: round(-roomWidth / 2 + sideWidth / 2), width: sideWidth },
    ...aisleCenters.map((x) => ({ x: round(x), width: aisleWidth })),
    { x: round(roomWidth / 2 - sideWidth / 2), width: sideWidth },
  ];

  // 10. Exits.
  const halfW = roomWidth / 2;
  const frontExitZ = round(Math.min(params.screen.z + 1.5, params.firstRowZ - 0.8));
  const exits: Exit[] = [
    { position: [-halfW, 0, frontExitZ], label: 'Exit' },
    { position: [halfW, 0, frontExitZ], label: 'Exit' },
  ];
  if (cross) {
    const riser = risers[cross.beforeRow]!;
    const z = round(riser.z + cross.width / 2);
    exits.push({ position: [-halfW, riser.floorY, z], label: 'Exit' });
    exits.push({ position: [halfW, riser.floorY, z], label: 'Exit' });
  }
  const rearX = round(halfW - sideWidth / 2);
  exits.push({ position: [-rearX, lastRiser.floorY, roomDepth], label: 'Exit' });
  exits.push({ position: [rearX, lastRiser.floorY, roomDepth], label: 'Exit' });

  // 11. Speakers.
  const speakers = layoutSpeakers({
    layout: params.speakerLayout,
    screen: params.screen,
    risers,
    roomWidth,
    roomDepth,
    roomHeight,
    seatingFrontZ: params.firstRowZ,
  });

  const hall: Hall = {
    id: params.id,
    name: params.name,
    theaterName: params.theaterName,
    room: { width: roomWidth, depth: roomDepth, height: roomHeight },
    screen: { ...params.screen },
    risers,
    speakers,
    obstructions,
    exits,
    aisles,
    seats,
  };
  return withEntrance(hall, params.entrance);
}

/**
 * Mark seats booked / held. Each row is cut into runs of 1-4 neighbors (how
 * groups book), runs are visited in a seeded random order, and runs are booked
 * until the target share is reached exactly; then held, the rest stay available.
 * Seats must be in row order, left to right.
 */
export function assignStatuses(seats: Seat[], rng: () => number, bookedRatio: number, heldRatio: number) {
  const runs: { start: number; length: number }[] = [];
  let i = 0;
  while (i < seats.length) {
    const row = seats[i]!.row;
    let length = 1 + Math.floor(rng() * 4);
    let end = i;
    while (end < seats.length && end - i < length && seats[end]!.row === row) end++;
    length = end - i;
    runs.push({ start: i, length });
    i = end;
  }
  for (let k = runs.length - 1; k > 0; k--) {
    const j = Math.floor(rng() * (k + 1));
    [runs[k], runs[j]] = [runs[j]!, runs[k]!];
  }
  const targetBooked = Math.round(seats.length * Math.min(1, Math.max(0, bookedRatio)));
  const targetHeld = Math.round(seats.length * Math.min(1, Math.max(0, heldRatio)));
  let booked = 0;
  let held = 0;
  for (const run of runs) {
    for (let k = run.start; k < run.start + run.length; k++) {
      let status: SeatStatus = 'available';
      if (booked < targetBooked) {
        status = 'booked';
        booked++;
      } else if (held < targetHeld) {
        status = 'held';
        held++;
      }
      seats[k]!.status = status;
    }
  }
}

export interface SpeakerContext {
  layout: SpeakerLayout;
  screen: Screen;
  risers: Riser[];
  roomWidth: number;
  roomDepth: number;
  roomHeight: number;
  seatingFrontZ: number;
}

export function layoutSpeakers(ctx: SpeakerContext): Speaker[] {
  const { screen, risers, roomWidth, roomDepth, roomHeight } = ctx;
  const speakers: Speaker[] = [];
  const counters: Partial<Record<SpeakerChannel, number>> = {};
  const add = (channel: SpeakerChannel, x: number, y: number, z: number) => {
    const n = (counters[channel] = (counters[channel] ?? 0) + 1);
    speakers.push({ id: `${channel}-${n}`, channel, position: [round(x), round(y), round(z)] });
  };
  const surroundY = (x: number, z: number) => Math.min(floorYAt(risers, x, z) + 2.8, roomHeight - 0.4);

  // Screen channels sit just behind the (perforated) screen.
  const screenY = screen.bottomY + screen.height / 2;
  const behind = Math.max(0.15, screen.z - 0.4);
  add('L', -screen.width * 0.35, screenY, behind);
  add('C', 0, screenY, behind);
  add('R', screen.width * 0.35, screenY, behind);

  const wallX = roomWidth / 2 - 0.1;
  const backZ = roomDepth - 0.1;
  const seatingLength = roomDepth - ctx.seatingFrontZ;
  const along = (t: number) => ctx.seatingFrontZ + seatingLength * t;
  const sideArray = (fractions: number[], left: SpeakerChannel, right: SpeakerChannel) => {
    for (const t of fractions) {
      const z = along(t);
      add(left, -wallX, surroundY(-wallX, z), z);
      add(right, wallX, surroundY(wallX, z), z);
    }
  };
  const backWall = (left: SpeakerChannel, right: SpeakerChannel) => {
    for (const f of [0.35, 0.15]) {
      const x = roomWidth * f;
      add(left, -x, surroundY(-x, backZ), backZ);
      add(right, x, surroundY(x, backZ), backZ);
    }
  };

  if (ctx.layout === '5.1') {
    sideArray([0.25, 0.45, 0.65, 0.85], 'Ls', 'Rs');
    backWall('Ls', 'Rs');
  } else {
    sideArray([0.2, 0.4, 0.6], 'Ls', 'Rs');
    sideArray([0.85], 'Lrs', 'Rrs');
    backWall('Lrs', 'Rrs');
  }
  return speakers;
}
