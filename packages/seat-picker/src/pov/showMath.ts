import type { Hall, Speaker } from '../types';

/** How much of the left and right channels one speaker plays. */
export interface SpeakerFeed {
  speaker: Speaker;
  left: number;
  right: number;
}

/** Front speakers at full level, center a little lower, surround arrays shared out. */
const FRONT = 1;
const CENTER = 0.8;
const SURROUND_TOTAL = 0.7;
const TOP_TOTAL = 0.3;

/**
 * Route a stereo trailer to the hall's speakers: L to the left screen speaker,
 * R to the right one, both to the center, and quieter copies to the surrounds
 * (shared across each array, so a long wall of speakers isn't louder than a
 * short one).
 */
export function speakerMix(speakers: Speaker[]): SpeakerFeed[] {
  const count = (pred: (s: Speaker) => boolean) => Math.max(1, speakers.filter(pred).length);
  const leftSurrounds = count((s) => s.channel === 'Ls' || s.channel === 'Lrs');
  const rightSurrounds = count((s) => s.channel === 'Rs' || s.channel === 'Rrs');
  const tops = count((s) => s.channel === 'top');
  return speakers.map((speaker) => {
    switch (speaker.channel) {
      case 'L':
        return { speaker, left: FRONT, right: 0 };
      case 'R':
        return { speaker, left: 0, right: FRONT };
      case 'C':
        return { speaker, left: CENTER / 2, right: CENTER / 2 };
      case 'Ls':
      case 'Lrs':
        return { speaker, left: SURROUND_TOTAL / leftSurrounds, right: 0 };
      case 'Rs':
      case 'Rrs':
        return { speaker, left: 0, right: SURROUND_TOTAL / rightSurrounds };
      case 'top':
      default:
        return { speaker, left: TOP_TOTAL / tops / 2, right: TOP_TOTAL / tops / 2 };
    }
  });
}

/**
 * Average color of an RGBA pixel buffer, in 0-1 sRGB, plus its relative
 * luminance (0-1). Used to tint the light the screen throws into the room.
 */
export function averageColor(pixels: ArrayLike<number>): { r: number; g: number; b: number; luminance: number } {
  let r = 0;
  let g = 0;
  let b = 0;
  const n = Math.floor(pixels.length / 4);
  if (n === 0) return { r: 0, g: 0, b: 0, luminance: 0 };
  for (let i = 0; i < n * 4; i += 4) {
    r += pixels[i]!;
    g += pixels[i + 1]!;
    b += pixels[i + 2]!;
  }
  r /= n * 255;
  g /= n * 255;
  b /= n * 255;
  return { r, g, b, luminance: 0.2126 * r + 0.7152 * g + 0.0722 * b };
}

/** A fade of the house lights between two levels (1 = fully on, 0 = dark). */
export interface LightFade {
  from: number;
  to: number;
  start: number;
  duration: number;
}

const smoothstep = (t: number) => t * t * (3 - 2 * t);

export function fadeLevel(fade: LightFade, now: number): number {
  if (fade.duration <= 0) return fade.to;
  const t = Math.min(1, Math.max(0, (now - fade.start) / fade.duration));
  return fade.from + (fade.to - fade.from) * smoothstep(t);
}

/** "1:05" */
export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** The largest rectangle with the video's aspect that fits on the screen, centered. */
export function fitVideo(screen: Hall['screen'], aspect: number): Hall['screen'] {
  const screenAspect = screen.width / screen.height;
  const width = aspect >= screenAspect ? screen.width : screen.height * aspect;
  const height = aspect >= screenAspect ? screen.width / aspect : screen.height;
  return { ...screen, width, height, bottomY: screen.bottomY + (screen.height - height) / 2 };
}
