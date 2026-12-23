import type { Vec3 } from '../types';

/** One stop on a tour of the hall: where you are, and what the room is doing. */
export interface TourStop {
  /** The seat you sit in, or null for the whole hall from above. */
  seat: string | null;
  /** Lines written on the cinema screen. Null leaves the screen to the film. */
  slide: readonly string[] | null;
  /** House lights: 1 up, 0 out. Default 1. */
  lights?: number;
  /** The trailer plays on the screen here. */
  film?: boolean;
  /**
   * Look from one point in the hall to another instead of sitting down. Shares of the room:
   * x from -0.5 (left wall) to 0.5, y from the floor, z from the screen's wall.
   */
  view?: { from: Vec3; at: Vec3; fov?: number };
  /** The hall lies flat, as its own floor plan, seen from straight above. */
  drawing?: boolean;
  /** Seats that light up one after another on the way here, in this order. */
  lit?: readonly string[];
}

export interface TourLeg {
  /** Stop you are leaving, or standing at. */
  from: number;
  /** Stop you are heading for. */
  to: number;
  /** How far along the way, 0-1, eased. */
  t: number;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => x * x * (3 - 2 * x);

/** Share of each leg, at both ends, spent sitting still. */
const HOLD = 0.2;

/**
 * Where a tour is for a progress of 0 (first stop) to count - 1 (last stop). You
 * stay put for a while around each stop and travel in between. With `jump`
 * (reduced motion) you change seats at once, halfway.
 */
export function tourLeg(progress: number, count: number, jump = false): TourLeg {
  const p = Math.min(count - 1, Math.max(0, progress));
  const from = Math.min(Math.floor(p), Math.max(0, count - 2));
  const f = p - from;
  const t = jump ? (f < 0.5 ? 0 : 1) : smooth(clamp01((f - HOLD) / (1 - 2 * HOLD)));
  return { from, to: Math.min(count - 1, from + 1), t };
}

/** How present a stop's words are: 1 while you sit there, gone before you are halfway to the next. */
export function stopPresence(progress: number, index: number): number {
  return 1 - smooth(clamp01((Math.abs(progress - index) - 0.16) / 0.24));
}

/** The house lights and the film's brightness partway along a leg. The film comes up only once the room is nearly dark. */
export function tourLights(stops: readonly TourStop[], leg: TourLeg): { house: number; film: number } {
  const a = stops[leg.from]!;
  const b = stops[leg.to]!;
  const house = (a.lights ?? 1) + ((b.lights ?? 1) - (a.lights ?? 1)) * leg.t;
  const film = (a.film ? 1 : 0) + ((b.film ? 1 : 0) - (a.film ? 1 : 0)) * leg.t;
  return { house, film: smooth(clamp01((film - 0.6) / 0.4)) };
}

/** How far the hall has turned into its floor plan. Everything is 0 in the real hall, and 1 at a drawing stop. */
export interface TourDrawing {
  /** How flat the hall lies. */
  flat: number;
  /** How much of the plan is drawn, from the screen to the back row. */
  drawn: number;
  /** How strong the lines are. */
  ink: number;
  /** How much the paper covers the hall. */
  paper: number;
}

/**
 * On the way to a drawing the hall sinks flat while the plan is drawn over it, and the paper comes up last.
 * On the way back the paper clears first, and the rows rise out of the lines.
 */
export function tourDrawing(stops: readonly TourStop[], leg: TourLeg): TourDrawing {
  const a = stops[leg.from]!.drawing ?? false;
  const b = stops[leg.to]!.drawing ?? false;
  if (a && b) return { flat: 1, drawn: 1, ink: 1, paper: 1 };
  const part = (from: number, to: number) => smooth(clamp01((leg.t - from) / (to - from)));
  if (b) return { flat: part(0.35, 0.8), drawn: part(0.45, 1), ink: part(0.45, 0.5), paper: part(0.55, 0.9) };
  if (a) return { flat: 1 - part(0.12, 0.9), drawn: 1, ink: 1 - part(0.15, 0.55), paper: 1 - part(0, 0.35) };
  return { flat: 0, drawn: 0, ink: 0, paper: 0 };
}

/** The seats lit partway along a leg: the next stop's come on one by one, once the last stop's have gone out. */
export function tourLit(stops: readonly TourStop[], leg: TourLeg): readonly string[] {
  if (leg.t < 0.4) return stops[leg.from]!.lit ?? [];
  const next = stops[leg.to]!.lit ?? [];
  return next.slice(0, Math.round(next.length * clamp01((leg.t - 0.5) / 0.45)));
}

/** Resolutions to fall back to, relative to the first, when the hall draws too slowly. */
export const DETAIL_STEPS = [1, 0.75, 0.55] as const;

/**
 * Watches the frames drawn while the camera moves, and says when they come too
 * slowly to look smooth. Long gaps are pauses (a hidden tab, a page still
 * loading), not slow frames, so they don't count.
 */
export function createPaceWatch(sample = 45, slowMs = 28, pauseMs = 200) {
  let frames = 0;
  let total = 0;
  return (deltaMs: number): boolean => {
    if (deltaMs > pauseMs) return false;
    frames++;
    // One hitch shouldn't outweigh dozens of smooth frames.
    total += Math.min(deltaMs, 100);
    if (frames < sample) return false;
    const slow = total / frames > slowMs;
    frames = 0;
    total = 0;
    return slow;
  };
}

/**
 * Opacity of a stop's slide: the one you leave stays until the next cuts in
 * halfway, as a slide projector would, so two are never on screen together.
 * After the film the next one is there at once, and the lights reveal it.
 */
export function slideOpacity(stops: readonly TourStop[], leg: TourLeg, index: number): number {
  if (!stops[index]?.slide) return 0;
  if (index === leg.from) return 1;
  if (index !== leg.to) return 0;
  return stops[leg.from]!.slide && leg.t < 0.5 ? 0 : 1;
}
