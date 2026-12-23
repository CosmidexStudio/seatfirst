import type { Hall, Vec3 } from '../types';
import { averageColor, fadeLevel, speakerMix, type LightFade } from './showMath';

/**
 * - house: lights up, waiting for "Start show"
 * - dimming: the lights are going down; the trailer starts when they're out
 * - playing / paused: the trailer is on, lights down
 * - ended: the trailer finished and the lights come back up
 */
export type ShowPhase = 'house' | 'dimming' | 'playing' | 'paused' | 'ended';

export interface ShowSnapshot {
  phase: ShowPhase;
  /** The trailer has been started at least once (so "Resume" makes sense). */
  started: boolean;
  muted: boolean;
  volume: number;
  currentTime: number;
  duration: number;
  /** Width / height of the video, once known. */
  aspect: number;
  /** Sound comes from the hall's speakers (Web Audio) rather than plain stereo. */
  spatial: boolean;
  error: string | null;
}

const DIM_MS = 4000;
const RAISE_MS = 1600;
const END_RAISE_MS = 3000;
/** How far the house lights go down (0 = black). */
export const HOUSE_LIGHTS_DOWN = 0;
const SPILL_EVERY_MS = 100;

const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

type WebkitWindow = Window & { webkitAudioContext?: typeof AudioContext };

/**
 * The show in the seat view: the trailer's video element, its sound routed
 * through the hall's speakers, the light it throws into the room, and the
 * house lights. One per picker; created the first time someone sits down, so
 * the video isn't loaded before then. React reads it with subscribe /
 * getSnapshot; the 3D scene reads houseLevel() and spill every frame.
 */
export class ShowEngine {
  readonly src: string;
  readonly video: HTMLVideoElement;
  /** Average color of the current frame (sRGB 0-1) and how bright it is. */
  readonly spill = { r: 0.5, g: 0.55, b: 0.7, luminance: 0 };

  private hall: Hall;
  private snapshot: ShowSnapshot;
  private listeners = new Set<() => void>();
  private fade: LightFade = { from: 1, to: 1, start: 0, duration: 0 };
  private dimTimer: number | null = null;
  private spillTimer: number | null = null;
  private sampler: CanvasRenderingContext2D | null = null;
  private audio: { ctx: AudioContext; master: GainNode; splitter: ChannelSplitterNode; nodes: AudioNode[] } | null = null;
  private disposed = false;
  private releaseTimer: number | null = null;

  constructor(src: string, hall: Hall) {
    this.src = src;
    this.hall = hall;
    const video = document.createElement('video');
    video.crossOrigin = 'anonymous'; // needed for a video texture and color sampling from another origin
    video.playsInline = true;
    // A phone may be paying for every megabyte: wait until the film is started.
    video.preload = window.matchMedia('(pointer: coarse)').matches ? 'metadata' : 'auto';
    video.src = src;
    this.video = video;
    this.snapshot = {
      phase: 'house',
      started: false,
      muted: false,
      volume: 0.8,
      currentTime: 0,
      duration: 0,
      aspect: 2.39,
      spatial: false,
      error: null,
    };

    video.addEventListener('loadedmetadata', () =>
      this.update({ duration: video.duration, aspect: video.videoWidth / Math.max(1, video.videoHeight) }),
    );
    video.addEventListener('timeupdate', () => this.update({ currentTime: video.currentTime }));
    video.addEventListener('ended', () => {
      this.raiseLights(END_RAISE_MS);
      this.update({ phase: 'ended', currentTime: video.duration });
    });
    // Outside control (OS media keys, picture-in-picture) keeps the phase honest.
    video.addEventListener('pause', () => {
      if (this.snapshot.phase === 'playing' && !video.ended) this.update({ phase: 'paused' });
    });
    video.addEventListener('play', () => {
      if (this.snapshot.phase === 'paused') this.update({ phase: 'playing' });
    });
    video.addEventListener('error', () => this.update({ error: "The trailer couldn't be loaded." }));
  }

  /* ---------------------------------------------------------------- React */

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = () => this.snapshot;

  private update(patch: Partial<ShowSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const l of this.listeners) l();
  }

  /* ---------------------------------------------------------------- lights */

  /** House light level now: 1 = fully on, 0 = out. */
  houseLevel(now = performance.now()): number {
    return fadeLevel(this.fade, now);
  }

  private fadeTo(to: number, duration: number) {
    const now = performance.now();
    this.fade = { from: this.houseLevel(now), to, start: now, duration: reducedMotion() ? 0 : duration };
  }

  private raiseLights(duration = RAISE_MS) {
    this.fadeTo(1, duration);
  }

  /* ---------------------------------------------------------------- show */

  /**
   * "Start show" (or resume / watch again). Must be called from a tap or
   * click: browsers only allow sound, and iOS only allows playback, from one.
   */
  start() {
    const { phase } = this.snapshot;
    if (phase === 'dimming' || phase === 'playing') return;
    if (phase === 'paused') {
      this.play();
      return;
    }
    this.setUpAudio();
    if (phase === 'ended' || this.video.ended) this.video.currentTime = 0;

    // Unlock playback inside the gesture (iOS), then wait for the lights.
    const resumeAt = this.video.currentTime;
    this.setGain(0, 0);
    this.video
      .play()
      .then(() => {
        if (this.snapshot.phase === 'dimming') {
          this.video.pause();
          this.video.currentTime = resumeAt;
        }
      })
      .catch(() => undefined);

    this.fadeTo(HOUSE_LIGHTS_DOWN, DIM_MS);
    this.update({ phase: 'dimming', started: true });
    this.startSpill();
    this.clearDimTimer();
    this.dimTimer = window.setTimeout(() => {
      this.dimTimer = null;
      if (this.snapshot.phase === 'dimming') this.play();
    }, reducedMotion() ? 0 : DIM_MS);
  }

  /** Skip the rest of the lights-down. */
  skipDimming() {
    if (this.snapshot.phase !== 'dimming') return;
    this.clearDimTimer();
    this.fadeTo(HOUSE_LIGHTS_DOWN, 300);
    this.play();
  }

  private play() {
    this.update({ phase: 'playing' });
    void this.audio?.ctx.resume();
    this.applyVolume(0.4);
    this.video.play().catch(() => {
      // Autoplay refused (no gesture): wait for the next tap on the play button.
      this.update({ phase: 'paused' });
    });
  }

  pause() {
    if (this.snapshot.phase !== 'playing') return;
    this.update({ phase: 'paused' });
    this.video.pause();
  }

  togglePlay() {
    if (this.snapshot.phase === 'playing') this.pause();
    else this.start();
  }

  restart() {
    this.video.currentTime = 0;
    this.update({ currentTime: 0 });
    if (this.snapshot.phase === 'ended' || this.snapshot.phase === 'house') this.start();
    else if (this.snapshot.phase === 'paused') this.play();
  }

  /** Standing up: stop the trailer and bring the lights back up. */
  leaveSeat() {
    this.clearDimTimer();
    this.video.pause();
    if (this.houseLevel() < 1 || this.snapshot.phase !== 'house') this.raiseLights();
    if (this.snapshot.phase !== 'house') this.update({ phase: this.video.ended ? 'ended' : 'house' });
  }

  setMuted(muted: boolean) {
    this.update({ muted });
    this.applyVolume();
  }

  setVolume(volume: number) {
    this.update({ volume: Math.min(1, Math.max(0, volume)), muted: volume === 0 });
    this.applyVolume();
  }

  private clearDimTimer() {
    if (this.dimTimer !== null) window.clearTimeout(this.dimTimer);
    this.dimTimer = null;
  }

  /* ---------------------------------------------------------------- sound */

  /**
   * Route the trailer through the hall's speakers: split stereo into L and R,
   * feed an HRTF panner at every speaker (see speakerMix), mix into one master
   * volume. Falls back to the video's own stereo if Web Audio isn't there.
   */
  private setUpAudio() {
    if (this.audio) return;
    const Ctx = window.AudioContext ?? (window as WebkitWindow).webkitAudioContext;
    if (!Ctx) return;
    try {
      const ctx = new Ctx();
      const source = ctx.createMediaElementSource(this.video);
      const splitter = ctx.createChannelSplitter(2);
      const master = ctx.createGain();
      source.connect(splitter);
      master.connect(ctx.destination);
      this.audio = { ctx, master, splitter, nodes: [] };
      this.connectSpeakers();
      this.update({ spatial: true });
    } catch {
      this.audio = null;
    }
  }

  private connectSpeakers() {
    const audio = this.audio;
    if (!audio) return;
    for (const node of audio.nodes) node.disconnect();
    audio.nodes = [];
    const { ctx, splitter, master } = audio;
    const feeds = speakerMix(this.hall.speakers);
    // Speakers on the wall nearest a seat would otherwise drown the screen channels.
    const refDistance = Math.max(4, this.hall.room.width / 3);
    for (const { speaker, left, right } of feeds) {
      const panner = new PannerNode(ctx, {
        panningModel: 'HRTF',
        distanceModel: 'inverse',
        refDistance,
        rolloffFactor: 0.9,
        maxDistance: 80,
        positionX: speaker.position[0],
        positionY: speaker.position[1],
        positionZ: speaker.position[2],
      });
      panner.connect(master);
      audio.nodes.push(panner);
      for (const [channel, level] of [
        [0, left],
        [1, right],
      ] as const) {
        if (level <= 0) continue;
        const gain = new GainNode(ctx, { gain: level });
        splitter.connect(gain, channel);
        gain.connect(panner);
        audio.nodes.push(gain);
      }
    }
  }

  private setGain(value: number, seconds: number) {
    const audio = this.audio;
    if (!audio) return;
    const now = audio.ctx.currentTime;
    audio.master.gain.cancelScheduledValues(now);
    if (seconds <= 0) audio.master.gain.setValueAtTime(value, now);
    else audio.master.gain.setTargetAtTime(value, now, seconds / 3);
  }

  private applyVolume(seconds = 0.08) {
    const { muted, volume } = this.snapshot;
    if (this.audio) {
      this.video.muted = false;
      this.video.volume = 1;
      this.setGain(muted ? 0 : volume, seconds);
    } else {
      this.video.muted = muted;
      this.video.volume = volume;
    }
  }

  /** The listener's head follows the camera. */
  setListener(position: Vec3, forward: Vec3, up: Vec3) {
    const audio = this.audio;
    if (!audio) return;
    const l = audio.ctx.listener;
    if (l.positionX) {
      const t = audio.ctx.currentTime;
      l.positionX.setValueAtTime(position[0], t);
      l.positionY.setValueAtTime(position[1], t);
      l.positionZ.setValueAtTime(position[2], t);
      l.forwardX.setValueAtTime(forward[0], t);
      l.forwardY.setValueAtTime(forward[1], t);
      l.forwardZ.setValueAtTime(forward[2], t);
      l.upX.setValueAtTime(up[0], t);
      l.upY.setValueAtTime(up[1], t);
      l.upZ.setValueAtTime(up[2], t);
    } else {
      l.setPosition(...position);
      l.setOrientation(...forward, ...up);
    }
  }

  setHall(hall: Hall) {
    if (hall === this.hall) return;
    this.hall = hall;
    this.connectSpeakers();
  }

  /* ---------------------------------------------------------------- spill */

  /** Sample the frame's average color ten times a second, for the light it throws. */
  private startSpill() {
    if (this.spillTimer !== null) return;
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 9;
    this.sampler = canvas.getContext('2d', { willReadFrequently: true });
    this.spillTimer = window.setInterval(() => this.sampleSpill(), SPILL_EVERY_MS);
  }

  private sampleSpill() {
    const ctx = this.sampler;
    if (!ctx || this.video.readyState < 2) return;
    try {
      ctx.drawImage(this.video, 0, 0, 16, 9);
      Object.assign(this.spill, averageColor(ctx.getImageData(0, 0, 16, 9).data));
    } catch {
      // A cross-origin video without CORS can't be read: keep a neutral spill.
      this.stopSpill();
      this.spill.luminance = 0.25;
    }
  }

  private stopSpill() {
    if (this.spillTimer !== null) window.clearInterval(this.spillTimer);
    this.spillTimer = null;
  }

  /* ---------------------------------------------------------------- end */

  /** Keep the engine alive (cancels a pending release). */
  retain() {
    if (this.releaseTimer !== null) window.clearTimeout(this.releaseTimer);
    this.releaseTimer = null;
  }

  /**
   * Dispose soon, unless retained again first. React's development mode
   * unmounts and remounts effects once, which shouldn't kill the show.
   */
  release() {
    this.retain();
    this.releaseTimer = window.setTimeout(() => this.dispose(), 0);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.clearDimTimer();
    this.stopSpill();
    this.video.pause();
    this.video.removeAttribute('src');
    this.video.load();
    void this.audio?.ctx.close();
    this.audio = null;
    this.listeners.clear();
  }
}
