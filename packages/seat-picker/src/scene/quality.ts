/** Rough low-end check: few cores, little memory, or a small touch device. */
export function detectLowEnd(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const cores = nav.hardwareConcurrency ?? 8;
  const memory = nav.deviceMemory ?? 8;
  const smallTouch =
    typeof window !== 'undefined' &&
    window.matchMedia('(pointer: coarse)').matches &&
    Math.min(window.screen.width, window.screen.height) < 500;
  return cores <= 4 || memory <= 4 || (smallTouch && cores <= 6);
}

let lowEnd: boolean | undefined;

/** The low-end check, run once per page. */
export function isLowEnd(): boolean {
  lowEnd ??= detectLowEnd();
  return lowEnd;
}

export interface Detail {
  /** Most canvas pixels drawn per CSS pixel. */
  sharpness: number;
  /** Soft shading in the corners and glow round the lights. */
  effects: boolean;
}

const FULL_STEPS: readonly Detail[] = [
  { sharpness: 2, effects: true },
  { sharpness: 1.5, effects: true },
  { sharpness: 1.5, effects: false },
  { sharpness: 1.1, effects: false },
];
const LOW_END_STEPS: readonly Detail[] = [
  { sharpness: 1.5, effects: false },
  { sharpness: 1.2, effects: false },
  { sharpness: 1, effects: false },
];

/**
 * How finely to draw, best first. The low-end check only guesses (iPhones
 * don't say how much memory they have), so the picker steps down from the
 * first when it sees that frames come too slowly.
 */
export const detailSteps = (): readonly Detail[] => (isLowEnd() ? LOW_END_STEPS : FULL_STEPS);

/** The step this device could keep up with, for the next hall opened on the page. */
let settled = 0;
export const settledDetail = (): number => settled;
export const settleDetail = (step: number): void => {
  settled = step;
};
