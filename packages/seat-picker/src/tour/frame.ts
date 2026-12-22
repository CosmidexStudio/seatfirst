import { eyePosition } from '../scoring/eye';
import type { Hall, Seat, Vec3 } from '../types';

/** Where the cinema screen is in a view from a seat, as shares of the view's width and height. */
export interface ScreenFrame {
  left: number;
  top: number;
  width: number;
  height: number;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const rad = (d: number) => (d * Math.PI) / 180;

/** 0 on a wide window, 1 on a phone held upright. */
export const narrowness = (aspect: number) => clamp((1.4 - aspect) / 0.85, 0, 1);

/** How a seat is filmed: the lens, and how far the view tips down to leave room for words below the screen. In degrees. */
export function seatLens(aspect: number): { fov: number; tip: number } {
  const fov = clamp((2 * Math.atan(Math.tan(rad(36)) / aspect) * 180) / Math.PI, 50, 82);
  return { fov, tip: lerp(5, 13, narrowness(aspect)) };
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
};
const mix = (a: Vec3, ka: number, b: Vec3, kb: number): Vec3 => [a[0] * ka + b[0] * kb, a[1] * ka + b[1] * kb, a[2] * ka + b[2] * kb];

/**
 * Where the 3D view from a seat will show the screen, worked out without any
 * 3D, so a page can have a picture there before the hall has loaded.
 */
export function screenFrame(hall: Hall, seat: Seat, aspect: number): ScreenFrame {
  const { screen } = hall;
  const { fov, tip } = seatLens(aspect);
  const eye = eyePosition(seat);
  const middle: Vec3 = [0, screen.bottomY + screen.height / 2, screen.z];
  const ahead = unit(sub(middle, eye));
  const right = unit(cross(ahead, [0, 1, 0]));
  const above = cross(right, ahead);
  const forward = mix(ahead, Math.cos(rad(tip)), above, -Math.sin(rad(tip)));
  const up = mix(above, Math.cos(rad(tip)), ahead, Math.sin(rad(tip)));
  const tan = Math.tan(rad(fov / 2));
  const at = (x: number, y: number) => {
    const d = sub([x, y, screen.z], eye);
    const depth = dot(d, forward);
    return { x: 0.5 + dot(d, right) / depth / tan / aspect / 2, y: 0.5 - dot(d, up) / depth / tan / 2 };
  };
  const w = screen.width / 2;
  const top = screen.bottomY + screen.height;
  // The far corners of a tipped screen are a touch smaller; the average is close enough to line up with.
  const [tl, tr, bl, br] = [at(-w, top), at(w, top), at(-w, screen.bottomY), at(w, screen.bottomY)];
  const left = (tl.x + bl.x) / 2;
  const y = (tl.y + tr.y) / 2;
  return { left, top: y, width: (tr.x + br.x) / 2 - left, height: (bl.y + br.y) / 2 - y };
}

/** The middle seat from which the screen fills the view best without crowding it. */
export function screenSeat(hall: Hall, aspect: number): Seat {
  const wanted = Math.min(lerp(0.64, 0.92, narrowness(aspect)), (0.42 * hall.screen.width) / hall.screen.height / aspect);
  const middle = new Map<string, Seat>();
  for (const s of hall.seats) {
    const best = middle.get(s.row);
    if (!best || Math.abs(s.position[0]) < Math.abs(best.position[0])) middle.set(s.row, s);
  }
  const off = (s: Seat) => Math.abs(screenFrame(hall, s, aspect).width - wanted);
  return [...middle.values()].reduce((a, b) => (off(b) < off(a) ? b : a));
}
