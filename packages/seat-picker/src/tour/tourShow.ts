import type { HallShow } from '../state/context';
import { averageColor } from '../pov/showMath';

const SPILL_EVERY_MS = 100;
/** The trailer opens on black; start where there is something to see. */
const FILM_START = 4;

/**
 * The film on a tour: silent, looping, and only running while it can be seen.
 * The tour sets the lights and the film's brightness; the hall reads them.
 */
export class TourShow implements HallShow {
  readonly video: HTMLVideoElement;
  readonly spill = { r: 0.6, g: 0.6, b: 0.7, luminance: 0.3 };
  house = 1;
  film = 0;

  private snapshot: ReturnType<HallShow['getSnapshot']> = { phase: 'house', aspect: 2.39 };
  private listeners = new Set<() => void>();
  private sampler: CanvasRenderingContext2D | null = null;
  private sampledAt = 0;

  constructor(
    private src: string | undefined,
    /** Without motion the film stands on one frame. */
    private still: boolean,
  ) {
    const video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.addEventListener('loadedmetadata', () => {
      this.update({ aspect: video.videoWidth / Math.max(1, video.videoHeight) });
      video.currentTime = FILM_START;
    });
    video.addEventListener('ended', () => {
      video.currentTime = FILM_START;
      if (this.film > 0) void video.play().catch(() => undefined);
    });
    this.video = video;
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = () => this.snapshot;
  houseLevel = () => this.house;
  pictureLevel = () => this.film;
  setListener = () => undefined;

  private update(patch: Partial<typeof this.snapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const l of this.listeners) l();
  }

  /** Start loading the film, a little before it is needed. */
  load() {
    if (this.src && !this.video.src) this.video.src = this.src;
  }

  /** Set the room, once per frame. Returns true while the film needs new frames drawn. */
  set(house: number, film: number): boolean {
    this.house = house;
    this.film = film;
    const showing = film > 0 && Boolean(this.src);
    if (showing) this.load();
    const phase = showing ? 'playing' : 'house';
    if (phase !== this.snapshot.phase) {
      this.update({ phase });
      if (showing && !this.still) void this.video.play().catch(() => undefined);
      else this.video.pause();
    }
    if (showing) this.sample();
    return showing;
  }

  /** The picture's average color, for the light it throws. */
  private sample() {
    const now = performance.now();
    if (now - this.sampledAt < SPILL_EVERY_MS || this.video.readyState < 2) return;
    this.sampledAt = now;
    if (!this.sampler) {
      const canvas = document.createElement('canvas');
      canvas.width = 16;
      canvas.height = 9;
      this.sampler = canvas.getContext('2d', { willReadFrequently: true });
    }
    try {
      this.sampler?.drawImage(this.video, 0, 0, 16, 9);
      if (this.sampler) Object.assign(this.spill, averageColor(this.sampler.getImageData(0, 0, 16, 9).data));
    } catch {
      // A film from another site without CORS can't be read: the neutral light stays.
    }
  }

  dispose() {
    this.video.pause();
    this.video.removeAttribute('src');
    this.video.load();
  }
}
