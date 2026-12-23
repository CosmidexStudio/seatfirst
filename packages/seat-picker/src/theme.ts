import type { SeatStatus } from './types';

export type SeatPickerTheme = 'dark' | 'light';

/**
 * Colors used by the seat picker (3D scene and its overlay). Kept inside the
 * module, not the host's brand theme, so the picker looks right when embedded
 * on any website.
 *
 * Seat status colors differ strongly in lightness as well as hue, so they stay
 * distinguishable with common color vision deficiencies; the legend and seat
 * shapes repeat the information without color.
 */
export interface ScenePalette {
  background: string;
  fog: string;
  carpet: string;
  carpetPattern: string;
  /** Small motifs woven into the carpet. */
  carpetAccent: string;
  ceiling: string;
  riser: string;
  stepFace: string;
  stepLed: string;
  wall: string;
  wallPanelLine: string;
  wallWash: string;
  maskBlack: string;
  drape: string;
  screenTop: string;
  screenBottom: string;
  screenText: string;
  projector: string;
  pillar: string;
  railing: string;
  speaker: string;
  exitSign: string;
  sconce: string;
  seatFrame: string;
  seat: Record<SeatStatus | 'selected', string>;
  accessible: string;
  /** Overlay UI (HTML around the canvas). */
  ui: {
    panel: string;
    panelBorder: string;
    text: string;
    muted: string;
    focus: string;
    /** Main buttons. */
    accent: string;
  };
}

const dark: ScenePalette = {
  background: '#0a0b0f',
  fog: '#0d0e13',
  carpet: '#4a3b40',
  carpetPattern: '#5c4a4f',
  carpetAccent: '#8a4450',
  ceiling: '#2b2627',
  riser: '#24232a',
  stepFace: '#2c2628',
  stepLed: '#ffb867',
  wall: '#66605a',
  wallPanelLine: '#0e0b0c',
  wallWash: '#ffd6a6',
  maskBlack: '#0c0b0d',
  drape: '#5a1522',
  screenTop: '#283552',
  screenBottom: '#0e1322',
  screenText: '#e3e9f7',
  projector: '#b9d4ff',
  pillar: '#29282f',
  railing: '#b9c0cc',
  speaker: '#0a0a0d',
  exitSign: '#36f08c',
  sconce: '#ffe2c0',
  seatFrame: '#2b2628',
  seat: {
    available: '#c7354d',
    selected: '#ffe2a0',
    booked: '#393840',
    held: '#8270b0',
    blocked: '#222127',
  },
  accessible: '#3cb7cc',
  ui: {
    panel: 'rgba(16, 17, 23, 0.8)',
    panelBorder: 'rgba(255, 255, 255, 0.11)',
    text: '#f3f4f7',
    muted: '#969bad',
    focus: '#b9d4ff',
    accent: '#c7354d',
  },
};

const light: ScenePalette = {
  ...dark,
  background: '#e4e5ea',
  fog: '#e4e5ea',
  ui: {
    panel: 'rgba(255, 255, 255, 0.88)',
    panelBorder: 'rgba(20, 22, 30, 0.14)',
    text: '#15161c',
    muted: '#5d6070',
    focus: '#2a5bd7',
    accent: '#c7354d',
  },
};

export const PALETTES: Record<SeatPickerTheme, ScenePalette> = { dark, light };

/** Near-black or white, whichever reads better on the given hex color (#rgb or #rrggbb). */
export function readableOn(hex: string): string {
  let digits = hex.trim().replace('#', '');
  if (digits.length === 3) digits = [...digits].map((c) => c + c).join('');
  const n = parseInt(digits.slice(0, 6), 16);
  if (Number.isNaN(n)) return '#fff';
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const l = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  // Contrast against white vs against near-black.
  return 1.05 / (l + 0.05) >= (l + 0.05) / 0.05 ? '#fff' : '#15161c';
}
