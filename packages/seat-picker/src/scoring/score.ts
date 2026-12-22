import { screenZAt } from '../layout/geometry';
import type { Hall, Obstruction, Seat, Vec3 } from '../types';
import { eyePosition, type ViewerHeight } from './eye';

/**
 * Seat score: how good the view and sound are from a seat, 0-100, plus the
 * parts it is made of so the UI can explain it.
 *
 * Every part scores 0-100. The total is a weighted mix of the view and sound
 * parts, then scaled down by how much of the screen is blocked: a seat with a
 * pillar in front of it can't be great however good its angle is.
 */
export interface SeatScore {
  total: number;
  /** Horizontal angle the screen's width covers from the eye. Ideal 36-40 degrees. */
  viewingAngle: { degrees: number; score: number };
  /** Angle between the screen's center line and the eye, seen from above. */
  offAxis: { degrees: number; score: number };
  /** Looking up to the screen center and its top edge (negative: looking down). */
  vertical: { centerDegrees: number; topDegrees: number; score: number };
  /** Distance from the audio sweet spot (centered, two thirds back from the screen). */
  audio: { distance: number; score: number };
  /** Share of the screen hidden from the eye, and by what. */
  obstruction: { blockedPercent: number; byPillars: number; byRailings: number; score: number };
}

export const SCORE_WEIGHTS = { viewingAngle: 0.35, offAxis: 0.25, vertical: 0.25, audio: 0.15 } as const;

/** Grid of points on the screen that the obstruction check casts rays to. */
export const SCREEN_SAMPLES = { columns: 9, rows: 5 } as const;

const DEG = 180 / Math.PI;
const clamp100 = (v: number) => Math.max(0, Math.min(100, v));

/** 100 between 36 and 40 degrees, falling off when the screen looks too small (far) or too big (close). */
export function viewingAngleScore(degrees: number): number {
  if (degrees < 36) return clamp100(100 - (36 - degrees) * 3.5);
  if (degrees > 40) return clamp100(100 - (degrees - 40) * 1.9);
  return 100;
}

/** 100 near the center line, then down progressively for side seats. */
export function offAxisScore(degrees: number): number {
  return clamp100(100 - Math.max(0, degrees - 8) * 2.4);
}

/** Penalizes neck strain (top edge more than 30 degrees up) and a screen center far above or below eye level. */
export function verticalScore(centerDegrees: number, topDegrees: number): number {
  const neck = Math.max(0, topDegrees - 30) * 4;
  const center = centerDegrees < -4 ? (-4 - centerDegrees) * 3 : centerDegrees > 16 ? (centerDegrees - 16) * 3 : 0;
  return clamp100(100 - neck - center);
}

/** Falls off smoothly with distance from the sweet spot, relative to the hall's size. */
export function audioScore(distance: number, reference: number): number {
  return clamp100(100 * Math.exp(-0.7 * (distance / reference) ** 2));
}

/** Share of the view left after obstruction, as a 0-1 factor on the total. */
export function clearViewFactor(blockedPercent: number): number {
  return Math.max(0, 1 - (blockedPercent / 100) * 2.2);
}

/** Things that can stand between an eye and the screen, prepared once per hall. */
export interface ScoringContext {
  hall: Hall;
  structures: Obstruction[];
  samples: Vec3[];
  sweetSpot: Vec3;
  audioReference: number;
}

export function createScoringContext(hall: Hall): ScoringContext {
  const { screen, room } = hall;
  const samples: Vec3[] = [];
  for (let i = 0; i < SCREEN_SAMPLES.columns; i++) {
    const x = -screen.width / 2 + (screen.width * (i + 0.5)) / SCREEN_SAMPLES.columns;
    const z = screenZAt(hall, x);
    for (let j = 0; j < SCREEN_SAMPLES.rows; j++) {
      samples.push([x, screen.bottomY + (screen.height * (j + 0.5)) / SCREEN_SAMPLES.rows, z]);
    }
  }
  const throwDepth = room.depth - screen.z;
  return {
    hall,
    structures: hall.obstructions.filter((o) => o.kind === 'pillar' || o.kind === 'railing' || o.kind === 'booth'),
    samples,
    sweetSpot: [0, 0, screen.z + throwDepth * (2 / 3)],
    audioReference: Math.max(room.width / 2, throwDepth / 3),
  };
}

/** Score one seat. Pass a context from createScoringContext when scoring many seats. */
export function scoreSeat(
  hall: Hall,
  seat: Seat,
  context: ScoringContext = createScoringContext(hall),
  viewer: ViewerHeight = 'average',
): SeatScore {
  const { screen } = hall;
  const eye = eyePosition(seat, viewer);
  const [ex, ey, ez] = eye;

  // Horizontal viewing angle: between the screen's two edges, at screen-center height.
  const half = screen.width / 2;
  const edgeZ = screenZAt(hall, half);
  const left = Math.atan2(-half - ex, ez - edgeZ);
  const right = Math.atan2(half - ex, ez - edgeZ);
  const viewingDegrees = Math.abs(right - left) * DEG;

  // Off-axis: how far round from the screen's center line the eye is.
  const toCenter = ez - screen.z;
  const offAxisDegrees = Math.abs(Math.atan2(ex, toCenter)) * DEG;

  // Vertical angles to the screen's center and top edge.
  const centerY = screen.bottomY + screen.height / 2;
  const topY = screen.bottomY + screen.height;
  const horizontal = Math.hypot(ex, toCenter);
  const centerDegrees = Math.atan2(centerY - ey, horizontal) * DEG;
  const topDegrees = Math.atan2(topY - ey, horizontal) * DEG;

  const audioDistance = Math.hypot(ex - context.sweetSpot[0], ez - context.sweetSpot[2]);

  const obstruction = measureObstruction(eye, context);

  const parts = {
    viewingAngle: viewingAngleScore(viewingDegrees),
    offAxis: offAxisScore(offAxisDegrees),
    vertical: verticalScore(centerDegrees, topDegrees),
    audio: audioScore(audioDistance, context.audioReference),
  };
  const mix =
    parts.viewingAngle * SCORE_WEIGHTS.viewingAngle +
    parts.offAxis * SCORE_WEIGHTS.offAxis +
    parts.vertical * SCORE_WEIGHTS.vertical +
    parts.audio * SCORE_WEIGHTS.audio;
  const clear = clearViewFactor(obstruction.blockedPercent);

  return {
    total: Math.round(clamp100(mix * clear)),
    viewingAngle: { degrees: viewingDegrees, score: Math.round(parts.viewingAngle) },
    offAxis: { degrees: offAxisDegrees, score: Math.round(parts.offAxis) },
    vertical: { centerDegrees, topDegrees, score: Math.round(parts.vertical) },
    audio: { distance: audioDistance, score: Math.round(parts.audio) },
    obstruction: { ...obstruction, score: Math.round(clear * 100) },
  };
}

/** Scores for every seat in a hall, by seat id. */
export function scoreHall(hall: Hall, viewer: ViewerHeight = 'average'): Map<string, SeatScore> {
  const context = createScoringContext(hall);
  const scores = new Map<string, SeatScore>();
  for (const seat of hall.seats) scores.set(seat.id, scoreSeat(hall, seat, context, viewer));
  return scores;
}

/** What blocks one sight line to the screen, if anything. */
export type ObstructionHit = 'pillar' | 'railing' | null;

/**
 * Cast a ray from the eye to every screen sample (in context.samples order:
 * column by column from the left, each column from the bottom up) and report
 * what, if anything, is in the way.
 */
export function sampleObstructions(eye: Vec3, context: ScoringContext): ObstructionHit[] {
  const [, , ez] = eye;
  // Only things between this eye and the screen can block it.
  const structures = context.structures.filter((o) => o.position[2] - o.size[2] / 2 < ez);

  return context.samples.map((sample) => {
    const d: Vec3 = [sample[0] - eye[0], sample[1] - eye[1], sample[2] - eye[2]];
    const structure = structures.find((o) => segmentHitsBox(eye, d, o.position, o.size));
    if (!structure) return null;
    return structure.kind === 'railing' ? 'railing' : 'pillar';
  });
}

function measureObstruction(eye: Vec3, context: ScoringContext) {
  const hits = sampleObstructions(eye, context);
  const pct = (kind: ObstructionHit) => (hits.filter((h) => h === kind).length / hits.length) * 100;
  const byPillars = pct('pillar');
  const byRailings = pct('railing');
  return { blockedPercent: byPillars + byRailings, byPillars, byRailings };
}

/** Does the segment origin + t*d (0 < t < 1) pass through the axis-aligned box? */
export function segmentHitsBox(origin: Vec3, d: Vec3, center: Vec3, size: Vec3): boolean {
  let tMin = 0;
  let tMax = 1;
  for (let axis = 0; axis < 3; axis++) {
    const o = origin[axis]!;
    const dir = d[axis]!;
    const lo = center[axis]! - size[axis]! / 2;
    const hi = center[axis]! + size[axis]! / 2;
    if (Math.abs(dir) < 1e-12) {
      if (o < lo || o > hi) return false;
      continue;
    }
    let t1 = (lo - o) / dir;
    let t2 = (hi - o) / dir;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }
  return true;
}
