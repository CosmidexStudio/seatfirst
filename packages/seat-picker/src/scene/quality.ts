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
