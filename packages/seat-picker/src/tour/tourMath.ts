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

/** Resolutions to fall back to, relative to the first, when the hall draws too slowly. */
export const DETAIL_STEPS = [1, 0.75, 0.55] as const;

/**
 * Watches the frames drawn while the camera moves, and says when they come too
 * slowly to look smooth. Long gaps are pauses (a hidden tab, a page still
 * loading), not slow frames, so they don't count.
 */
export function createPaceWatch(sample = 45, slowMs = 28) {
  let frames = 0;
  let total = 0;
  return (deltaMs: number): boolean => {
    if (deltaMs > 200) return false;
    frames++;
    total += deltaMs;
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
