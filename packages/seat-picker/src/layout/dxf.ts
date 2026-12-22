import type { SeatType } from '../types';
import { groupIntoRows, labelRows, type DraftSeat, type HallDraft } from './hallDraft';

/*
 * Reading a hall from a CAD floor plan in DXF, the open format every CAD
 * program exports (AutoCAD saves DWG drawings as DXF too). In a seating plan
 * every seat is a copy of one "seat" block, so the drawing already holds each
 * seat's exact position. This finds those copies (also inside other blocks,
 * such as a block per row), works out the drawing's units, the screen and the
 * row letters, and turns them into a hall draft.
 */

type Pt = [number, number];

export interface DxfSeatInstance {
  block: string;
  layer: string;
  /** Center of the seat, in drawing units. */
  center: Pt;
  /** Rotation in degrees, as placed. */
  rotation: number;
}

export interface DxfDrawing {
  /** Meters per drawing unit from the file header, or null when the file doesn't say. */
  unitsFromHeader: number | null;
  /** Every block copy, nested ones included, with its world placement. */
  inserts: DxfSeatInstance[];
  /** Size of each block's own drawing, in drawing units. */
  blockSizes: Map<string, { width: number; height: number }>;
  /** Lines and polyline edges outside blocks. */
  segments: { layer: string; a: Pt; b: Pt }[];
  texts: { layer: string; text: string; at: Pt }[];
}

const UNITS: Record<number, number> = { 1: 0.0254, 2: 0.3048, 4: 0.001, 5: 0.01, 6: 1, 14: 0.1 };

/* ------------------------------------------------------------------ parse */

interface Entity {
  type: string;
  g: [number, string][];
}

const get = (e: Entity, code: number, fallback = '') => e.g.find(([c]) => c === code)?.[1] ?? fallback;
const num = (e: Entity, code: number, fallback = 0) => {
  const v = Number(get(e, code, ''));
  return Number.isFinite(v) && get(e, code, '') !== '' ? v : fallback;
};

/** Read the parts of a DXF file a floor plan needs. Throws if it isn't a DXF. */
export function parseDxf(text: string): DxfDrawing {
  const lines = text.split(/\r?\n/);
  const pairs: [number, string][] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = Number(lines[i]!.trim());
    if (!Number.isInteger(code)) throw new Error(`This doesn't look like a DXF file (line ${i + 1}).`);
    pairs.push([code, lines[i + 1]!.trim()]);
  }
  if (!pairs.some(([c, v]) => c === 0 && v === 'SECTION')) throw new Error("This doesn't look like a DXF file.");

  let unitsFromHeader: number | null = null;
  const blocks = new Map<string, { base: Pt; entities: Entity[] }>();
  const top: Entity[] = [];
  let section = '';
  let block: { name: string; base: Pt; entities: Entity[] } | null = null;
  let i = 0;
  // Split into entities: each starts at a 0 code.
  while (i < pairs.length) {
    const [code, value] = pairs[i]!;
    if (code !== 0) {
      i++;
      continue;
    }
    const e: Entity = { type: value, g: [] };
    i++;
    while (i < pairs.length && pairs[i]![0] !== 0) e.g.push(pairs[i++]!);
    if (e.type === 'SECTION') section = get(e, 2);
    else if (e.type === 'ENDSEC') section = '';
    else if (section === 'HEADER') {
      // Header variables arrive as 9 $NAME followed by values.
      const at = e.g.findIndex(([c, v]) => c === 9 && v === '$INSUNITS');
      if (at >= 0) unitsFromHeader = UNITS[Number(e.g[at + 1]?.[1])] ?? null;
    } else if (section === 'BLOCKS') {
      if (e.type === 'BLOCK') block = { name: get(e, 2), base: [num(e, 10), num(e, 20)], entities: [] };
      else if (e.type === 'ENDBLK') {
        if (block) blocks.set(block.name, { base: block.base, entities: block.entities });
        block = null;
      } else block?.entities.push(e);
    } else if (section === 'ENTITIES') top.push(e);
  }
  // HEADER keeps its variables in one entity-less run: look there too.
  if (unitsFromHeader === null) {
    const at = pairs.findIndex(([c, v]) => c === 9 && v === '$INSUNITS');
    if (at >= 0) unitsFromHeader = UNITS[Number(pairs[at + 1]?.[1])] ?? null;
  }

  // Block sizes, nested blocks included.
  const boxes = new Map<string, Box | null>();
  const boxOf = (name: string, depth = 0): Box | null => {
    if (boxes.has(name)) return boxes.get(name)!;
    const def = blocks.get(name);
    if (!def || depth > 12) return null;
    boxes.set(name, null); // guards against a block that contains itself
    const b = emptyBox();
    for (const e of def.entities) {
      for (const p of entityPoints(e)) grow(b, p);
      if (e.type === 'INSERT') {
        const child = boxOf(get(e, 2), depth + 1);
        if (child) {
          const m = insertMatrix(e, blocks.get(get(e, 2))!.base);
          for (const c of corners(child)) grow(b, apply(m, c));
        }
      }
    }
    const result = b.minX <= b.maxX ? b : null;
    boxes.set(name, result);
    return result;
  };

  // Expand every insert, recursively, recording each copy's world placement.
  const inserts: DxfSeatInstance[] = [];
  const segments: DxfDrawing['segments'] = [];
  const texts: DxfDrawing['texts'] = [];
  const expand = (entities: Entity[], m: Matrix, depth: number, topLevel: boolean) => {
    for (const e of entities) {
      if (e.type === 'INSERT') {
        const name = get(e, 2);
        const def = blocks.get(name);
        if (!def || depth > 12) continue;
        const cols = Math.max(1, num(e, 70, 1));
        const rows = Math.max(1, num(e, 71, 1));
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const local = multiply(m, insertMatrix(e, def.base, c * num(e, 44), r * num(e, 45)));
            const box = boxOf(name);
            const center = box ? apply(local, [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2]) : apply(local, def.base);
            inserts.push({ block: name, layer: get(e, 8, '0'), center, rotation: (Math.atan2(local[1], local[0]) * 180) / Math.PI });
            expand(def.entities, local, depth + 1, false);
          }
        }
      } else if (topLevel && (e.type === 'LINE' || e.type === 'LWPOLYLINE')) {
        const pts = entityPoints(e).map((p) => apply(m, p));
        const closed = e.type === 'LWPOLYLINE' && (num(e, 70) & 1) === 1;
        for (let k = 0; k + 1 < pts.length; k++) segments.push({ layer: get(e, 8, '0'), a: pts[k]!, b: pts[k + 1]! });
        if (closed && pts.length > 2) segments.push({ layer: get(e, 8, '0'), a: pts[pts.length - 1]!, b: pts[0]! });
      } else if (e.type === 'TEXT' || e.type === 'MTEXT') {
        const raw = e.g.filter(([c]) => c === 1 || c === 3).map(([, v]) => v).join('');
        const clean = raw.replace(/\\[A-Za-z][^;]*;/g, '').replace(/[{}]/g, '').trim();
        if (clean) texts.push({ layer: get(e, 8, '0'), text: clean, at: apply(m, [num(e, 10), num(e, 20)]) });
      }
    }
  };
  expand(top, identity(), 0, true);

  const blockSizes = new Map<string, { width: number; height: number }>();
  for (const name of blocks.keys()) {
    const b = boxOf(name);
    if (b) blockSizes.set(name, { width: b.maxX - b.minX, height: b.maxY - b.minY });
  }
  return { unitsFromHeader, inserts, blockSizes, segments, texts };
}

/* ---------------------------------------------------------------- geometry */

/** 2D affine matrix [a, b, c, d, e, f]: x' = a*x + c*y + e, y' = b*x + d*y + f. */
type Matrix = [number, number, number, number, number, number];
interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}
const identity = (): Matrix => [1, 0, 0, 1, 0, 0];
const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
const apply = (m: Matrix, [x, y]: Pt): Pt => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const emptyBox = (): Box => ({ minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity });
const grow = (b: Box, [x, y]: Pt) => {
  b.minX = Math.min(b.minX, x);
  b.minY = Math.min(b.minY, y);
  b.maxX = Math.max(b.maxX, x);
  b.maxY = Math.max(b.maxY, y);
};
const corners = (b: Box): Pt[] => [
  [b.minX, b.minY],
  [b.maxX, b.minY],
  [b.maxX, b.maxY],
  [b.minX, b.maxY],
];

/** Placement of a block copy: move to its point, rotate, scale, from the block's base point. */
function insertMatrix(e: Entity, base: Pt, dx = 0, dy = 0): Matrix {
  const sx = num(e, 41, 1);
  const sy = num(e, 42, sx);
  const r = (num(e, 50) * Math.PI) / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  // Array copies are spaced along the copy's own (rotated) axes.
  const tx = num(e, 10) + cos * dx - sin * dy;
  const ty = num(e, 20) + sin * dx + cos * dy;
  const rs: Matrix = [cos * sx, sin * sx, -sin * sy, cos * sy, 0, 0];
  const moved = apply(rs, [-base[0], -base[1]]);
  return [rs[0], rs[1], rs[2], rs[3], tx + moved[0], ty + moved[1]];
}

/** Points that outline an entity, for sizes and lines. */
function entityPoints(e: Entity): Pt[] {
  switch (e.type) {
    case 'LINE':
      return [
        [num(e, 10), num(e, 20)],
        [num(e, 11), num(e, 21)],
      ];
    case 'LWPOLYLINE': {
      const xs = e.g.filter(([c]) => c === 10).map(([, v]) => Number(v));
      const ys = e.g.filter(([c]) => c === 20).map(([, v]) => Number(v));
      return xs.map((x, k) => [x, ys[k] ?? 0]);
    }
    case 'CIRCLE':
    case 'ARC': {
      const [x, y, r] = [num(e, 10), num(e, 20), num(e, 40)];
      return [
        [x - r, y - r],
        [x + r, y + r],
      ];
    }
    case 'SOLID':
    case '3DFACE':
      return [10, 11, 12, 13].map((c) => [num(e, c), num(e, c + 10)] as Pt);
    default:
      return [];
  }
}

/* ---------------------------------------------------------------- analyse */

const SEAT_NAME = /seat|chair|sitz|stuhl|si[eè]ge|fauteuil|butaca|asiento|poltrona|sedia|stoel|kino/i;
const SCREEN_NAME = /screen|leinwand|[eé]cran|pantalla|schermo|projection|scherm/i;

export interface DxfBlockSummary {
  name: string;
  count: number;
  /** Width x height in meters at the chosen scale. */
  size: [number, number];
  /** The seat type the name suggests. */
  type: SeatType;
  /** Looks like a seat: many copies of seat size. */
  likelySeat: boolean;
}

export type ScreenSide = 'top' | 'bottom' | 'left' | 'right';

export interface DxfAnalysis {
  /** Meters per drawing unit, from the header or guessed from seat spacing. */
  scale: number;
  scaleGuessed: boolean;
  blocks: DxfBlockSummary[];
  /** Where the screen is on the drawing, as best it can tell. */
  screenSide: ScreenSide;
  /** The screen line, if one is drawn on a layer named like a screen. */
  screen: { a: Pt; b: Pt } | null;
  /** How the screen side was decided, for the page to say. */
  screenFrom: 'layer' | 'label' | 'rows' | 'default';
}

export function typeFromName(name: string): SeatType {
  if (/wheel|rollstuhl|fauteuil.?roulant|pmr|access|\bwc\b|disab/i.test(name)) return 'wheelchair';
  if (/compan|carer|begleit/i.test(name)) return 'companion';
  if (/recl|lounger/i.test(name)) return 'recliner';
  if (/sofa|couch|love|double|bed/i.test(name)) return 'couch';
  return 'standard';
}

/** Find the seat blocks, the units and the screen side. */
export function analyzeDxf(d: DxfDrawing): DxfAnalysis {
  const counts = new Map<string, DxfSeatInstance[]>();
  for (const ins of d.inserts) counts.set(ins.block, [...(counts.get(ins.block) ?? []), ins]);
  const frequent = [...counts.entries()].sort((a, b) => b[1].length - a[1].length);

  // Units: the header, if it says; otherwise the one that makes the commonest block's copies seat-spaced (~0.6 m).
  let scale = d.unitsFromHeader ?? 1;
  let scaleGuessed = d.unitsFromHeader === null;
  const sample = frequent.find(([, list]) => list.length >= 4)?.[1];
  if (sample) {
    const nn = medianNearest(sample.map((s) => s.center));
    if (nn > 0) {
      const plausible = (s: number) => nn * s > 0.3 && nn * s < 2.5;
      if (!plausible(scale)) {
        const options = [0.001, 0.01, 0.0254, 0.1, 0.3048, 1];
        scale = options.reduce((best, s) => (Math.abs(Math.log((nn * s) / 0.65)) < Math.abs(Math.log((nn * best) / 0.65)) ? s : best));
        scaleGuessed = true;
      }
    }
  }

  const blocks: DxfBlockSummary[] = frequent.map(([name, list]) => {
    const size = d.blockSizes.get(name) ?? { width: 0, height: 0 };
    const w = size.width * scale;
    const h = size.height * scale;
    const seatSized = Math.max(w, h) > 0.3 && Math.max(w, h) < 1.8 && Math.min(w, h) > 0.2;
    const named = SEAT_NAME.test(name) || SEAT_NAME.test(list[0]!.layer);
    // A block holding other seats (a whole row) is bigger than a seat, so it's left out by size.
    return { name, count: list.length, size: [round2(w), round2(h)], type: typeFromName(name), likelySeat: seatSized && (list.length >= 4 || named || typeFromName(name) !== 'standard') };
  });
  // Without seat-sized blocks, fall back to the most copied one.
  if (!blocks.some((b) => b.likelySeat) && blocks[0]) blocks[0].likelySeat = true;

  const seats = d.inserts.filter((i) => blocks.find((b) => b.name === i.block)?.likelySeat).map((i) => i.center);
  const screenLine = d.segments
    .filter((s) => SCREEN_NAME.test(s.layer))
    .sort((p, q) => dist(q.a, q.b) - dist(p.a, p.b))[0];
  let screenSide: ScreenSide = 'top';
  let screenFrom: DxfAnalysis['screenFrom'] = 'default';
  const centroid = mid(seats);
  if (screenLine && seats.length) {
    screenSide = sideOf(mid([screenLine.a, screenLine.b]), centroid);
    screenFrom = 'layer';
  } else {
    const label = d.texts.find((t) => SCREEN_NAME.test(t.text));
    if (label && seats.length) {
      screenSide = sideOf(label.at, centroid);
      screenFrom = 'label';
    } else if (seats.length >= 8) {
      // Halls fan out: rows get wider away from the screen.
      const guess = fanSide(seats, scale);
      if (guess) {
        screenSide = guess;
        screenFrom = 'rows';
      }
    }
  }
  return { scale, scaleGuessed, blocks, screenSide, screen: screenLine ? { a: screenLine.a, b: screenLine.b } : null, screenFrom };
}

const round2 = (v: number) => Math.round(v * 100) / 100;
const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const mid = (pts: Pt[]): Pt => [pts.reduce((s, p) => s + p[0], 0) / Math.max(1, pts.length), pts.reduce((s, p) => s + p[1], 0) / Math.max(1, pts.length)];

function sideOf(p: Pt, center: Pt): ScreenSide {
  const dx = p[0] - center[0];
  const dy = p[1] - center[1];
  if (Math.abs(dy) >= Math.abs(dx)) return dy > 0 ? 'top' : 'bottom';
  return dx > 0 ? 'right' : 'left';
}

function medianNearest(pts: Pt[]): number {
  const list = pts.slice(0, 400);
  const nearest = list.map((p, i) => Math.min(...list.map((q, j) => (i === j ? Infinity : dist(p, q)))));
  nearest.sort((a, b) => a - b);
  return nearest[Math.floor(nearest.length / 2)] ?? 0;
}

/**
 * The side where the seating is narrowest: where the screen usually is, as
 * halls fan out away from it. Rows run across the hall, so the grouping that
 * makes longer rows tells which way the rows run.
 */
function fanSide(pts: Pt[], scale: number): ScreenSide | null {
  const asRows = (swap: boolean) =>
    groupIntoRows(pts.map(([x, y]) => (swap ? { x: y * scale, z: x * scale } : { x: x * scale, z: y * scale })));
  const flat = asRows(false);
  const upright = asRows(true);
  const swap = upright.length < flat.length;
  const rows = swap ? upright : flat;
  if (rows.length < 3) return null;
  const width = (r: { x: number }[]) => Math.max(...r.map((p) => p.x)) - Math.min(...r.map((p) => p.x));
  // Rows come sorted by z, i.e. by drawing y (or x when swapped), low end first.
  const first = width(rows[0]!);
  const last = width(rows[rows.length - 1]!);
  if (Math.abs(first - last) < 0.05 * Math.max(first, last)) return null;
  const lowEndNarrow = first < last;
  if (swap) return lowEndNarrow ? 'left' : 'right';
  return lowEndNarrow ? 'bottom' : 'top';
}

/* ------------------------------------------------------------------- draft */

export interface DxfImportChoice {
  /** Seat blocks to use, each with the seat type its copies become. */
  seatBlocks: { name: string; type: SeatType }[];
  screenSide: ScreenSide;
  /** Meters per drawing unit. */
  scale: number;
  /** The screen line in drawing units, if known. */
  screen: { a: Pt; b: Pt } | null;
}

/** The facing direction (toward the screen) on the drawing, for each side. */
const FACING: Record<ScreenSide, Pt> = { top: [0, 1], bottom: [0, -1], left: [-1, 0], right: [1, 0] };

/** Turn the chosen seat blocks into a hall draft, in hall coordinates. */
export function draftFromDxf(d: DxfDrawing, choice: DxfImportChoice): { draft: HallDraft; warnings: string[] } {
  const warnings: string[] = [];
  const types = new Map(choice.seatBlocks.map((b) => [b.name, b.type]));
  const f = FACING[choice.screenSide];
  const along = (p: Pt) => (p[0] * f[0] + p[1] * f[1]) * choice.scale;
  // Viewer's left is the facing turned a quarter left; hall x is negative there.
  const across = (p: Pt) => -(p[0] * -f[1] + p[1] * f[0]) * choice.scale;

  const chosen = d.inserts.filter((i) => types.has(i.block));
  if (chosen.length === 0) return { draft: { seats: [], pillars: [], walkwaysBefore: [] }, warnings: ['No seats: choose the block your seats are drawn with.'] };

  const screenAlong = choice.screen ? Math.max(along(choice.screen.a), along(choice.screen.b)) : Math.max(...chosen.map((i) => along(i.center)));
  const centerX = choice.screen
    ? (across(choice.screen.a) + across(choice.screen.b)) / 2
    : (Math.min(...chosen.map((i) => across(i.center))) + Math.max(...chosen.map((i) => across(i.center)))) / 2;

  const points = chosen.map((i) => ({ x: across(i.center) - centerX, z: screenAlong - along(i.center), type: types.get(i.block)! }));
  // Two blocks on top of each other (a seat drawn twice) count once.
  const unique = points.filter((p, k) => !points.some((q, j) => j < k && Math.hypot(p.x - q.x, p.z - q.z) < 0.15));
  if (unique.length < points.length) warnings.push(`${points.length - unique.length} seats were drawn twice; each was kept once.`);
  if (unique.some((p) => p.z < 0.5)) warnings.push('Some seats are in front of the screen: check which side the screen is on.');

  const rows = labelRows(groupIntoRows(unique));
  // Row letters drawn beside the rows replace the generated ones.
  const labelsNear = rowLettersFromTexts(d, rows, { along, across, screenAlong, centerX });
  const seats: DraftSeat[] = rows.flatMap((row, i) =>
    row.items.map((p) => ({ x: round3(p.x), z: round3(p.z), row: labelsNear[i] ?? row.label, type: p.type, status: 'available' as const })),
  );
  if (labelsNear.some(Boolean)) warnings.push('Row letters were read from the drawing.');
  const walkwaysBefore = walkwayRows(rows.map((r) => r.items)).map((i) => labelsNear[i] ?? rows[i]!.label);
  const draft: HallDraft = { seats, pillars: [], walkwaysBefore };
  if (choice.screen) draft.screen = { z: 0, width: round3(dist(choice.screen.a, choice.screen.b) * choice.scale) };
  return { draft, warnings };
}

const round3 = (v: number) => Math.round(v * 1000) / 1000;

/** A row letter (A-Z, AA...) written just beyond either end of a row names it, if every row gets a different one. */
function rowLettersFromTexts(
  d: DxfDrawing,
  rows: { label: string; items: { x: number; z: number }[] }[],
  t: { along: (p: Pt) => number; across: (p: Pt) => number; screenAlong: number; centerX: number },
): (string | undefined)[] {
  const letters = d.texts
    .filter((x) => /^[A-Z]{1,2}$/i.test(x.text))
    .map((x) => ({ text: x.text.toUpperCase(), x: t.across(x.at) - t.centerX, z: t.screenAlong - t.along(x.at) }));
  if (letters.length === 0) return rows.map(() => undefined);
  const found = rows.map((row) => {
    const xs = row.items.map((p) => p.x);
    const zl = row.items.reduce((s, p) => s + p.z, 0) / row.items.length;
    const near = letters.filter((l) => Math.abs(l.z - zl) < 0.6 && (l.x < Math.min(...xs) - 0.1 || l.x > Math.max(...xs) + 0.1) && Math.min(Math.abs(l.x - Math.min(...xs)), Math.abs(l.x - Math.max(...xs))) < 2.5);
    return near[0]?.text;
  });
  const named = found.filter(Boolean);
  return new Set(named).size === named.length && named.length >= rows.length * 0.6 ? found : rows.map(() => undefined);
}

/** Indices of rows with a walkway in front: a gap much deeper than the usual row spacing. */
function walkwayRows(rows: { z: number }[][]): number[] {
  if (rows.length < 3) return [];
  const zs = rows.map((r) => r.reduce((s, p) => s + p.z, 0) / r.length);
  const gaps = zs.slice(1).map((z, i) => z - zs[i]!);
  const sorted = [...gaps].sort((a, b) => a - b);
  const typical = sorted[Math.floor(sorted.length / 2)]!;
  return rows.flatMap((_, i) => (i > 0 && gaps[i - 1]! > typical + 0.9 ? [i] : []));
}
