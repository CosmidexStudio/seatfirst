import * as THREE from 'three';

/*
 * Procedural surface textures: tileable noise turned into color, roughness
 * and normal maps, drawn once on canvases. No image files to download, and
 * every pattern takes its colors from the palette.
 */

/* ------------------------------------------------------------------ noise */

function hash(x: number, y: number, seed: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 982451653)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

const wrap = (i: number, n: number) => ((i % n) + n) % n;
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Value noise in [0, 1] on a grid of `px` by `py` cells that wraps around. */
function valueNoise(x: number, y: number, px: number, py: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = smooth(x - xi);
  const v = smooth(y - yi);
  const x0 = wrap(xi, px);
  const y0 = wrap(yi, py);
  const x1 = wrap(xi + 1, px);
  const y1 = wrap(yi + 1, py);
  const a = hash(x0, y0, seed);
  const b = hash(x1, y0, seed);
  const c = hash(x0, y1, seed);
  const d = hash(x1, y1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Fractal noise in [0, 1] that tiles over the unit square. `cellsX`/`cellsY` set the coarsest grid. */
function fbm(u: number, v: number, cellsX: number, octaves: number, seed: number, cellsY = cellsX): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let cx = cellsX;
  let cy = cellsY;
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoise(u * cx, v * cy, cx, cy, seed + o * 17);
    norm += amp;
    amp *= 0.5;
    cx *= 2;
    cy *= 2;
  }
  return sum / norm;
}

/** Distance to the nearest feature point (Worley F1), tiling, roughly in [0, 1]. */
function worley(u: number, v: number, cells: number, seed: number): number {
  const x = u * cells;
  const y = v * cells;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let best = 9;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = xi + i;
      const cy = yi + j;
      const px = cx + hash(wrap(cx, cells), wrap(cy, cells), seed);
      const py = cy + hash(wrap(cx, cells), wrap(cy, cells), seed + 7);
      best = Math.min(best, Math.hypot(px - x, py - y));
    }
  }
  return Math.min(1, best);
}

/* ------------------------------------------------------- canvas plumbing */

type Field = Float32Array;

function field(w: number, h: number, f: (u: number, v: number, x: number, y: number) => number): Field {
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) out[y * w + x] = f(x / w, y / h, x, y);
  }
  return out;
}

function toTexture(canvas: HTMLCanvasElement, srgb: boolean): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function pixels(w: number, h: number, write: (data: Uint8ClampedArray) => void, srgb: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  write(img.data);
  ctx.putImageData(img, 0, 0);
  return toTexture(canvas, srgb);
}

/** Tangent-space normal map from a height field (green up, as three.js expects). */
function normalMap(height: Field, w: number, h: number, strength: number): THREE.CanvasTexture {
  return pixels(
    w,
    h,
    (d) => {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const l = height[y * w + wrap(x - 1, w)]!;
          const r = height[y * w + wrap(x + 1, w)]!;
          const up = height[wrap(y - 1, h) * w + x]!;
          const down = height[wrap(y + 1, h) * w + x]!;
          // Canvas rows run down while texture v runs up.
          const nx = -(r - l) * strength;
          const ny = (down - up) * strength;
          const len = Math.hypot(nx, ny, 1);
          const i = (y * w + x) * 4;
          d[i] = (nx / len) * 127.5 + 127.5;
          d[i + 1] = (ny / len) * 127.5 + 127.5;
          d[i + 2] = (1 / len) * 127.5 + 127.5;
          d[i + 3] = 255;
        }
      }
    },
    false,
  );
}

/** Gray map (roughness, or a tint multiplier) from a field in [0, 1]. */
function grayMap(values: Field, w: number, h: number, srgb: boolean): THREE.CanvasTexture {
  return pixels(
    w,
    h,
    (d) => {
      for (let i = 0; i < values.length; i++) {
        const g = Math.max(0, Math.min(1, values[i]!)) * 255;
        d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = g;
        d[i * 4 + 3] = 255;
      }
    },
    srgb,
  );
}

/** Color map: a palette color shaded by a field in [0, 1] (0.5 = the color itself). */
function shadedMap(base: string, shade: Field, w: number, h: number, amount: number): THREE.CanvasTexture {
  const c = new THREE.Color(base);
  const rgb = [c.r, c.g, c.b].map((v) => Math.pow(v, 1 / 2.2) * 255) as [number, number, number];
  return pixels(
    w,
    h,
    (d) => {
      for (let i = 0; i < shade.length; i++) {
        const k = 1 + (shade[i]! - 0.5) * 2 * amount;
        d[i * 4] = rgb[0] * k;
        d[i * 4 + 1] = rgb[1] * k;
        d[i * 4 + 2] = rgb[2] * k;
        d[i * 4 + 3] = 255;
      }
    },
    true,
  );
}

export interface Surface {
  map?: THREE.Texture;
  normalMap?: THREE.Texture;
  roughnessMap?: THREE.Texture;
}

export function disposeSurface(s: Surface) {
  s.map?.dispose();
  s.normalMap?.dispose();
  s.roughnessMap?.dispose();
}

/* --------------------------------------------------------------- surfaces */

/**
 * Seat velour: a soft, mottled pile with a fine weave. The color map is near
 * white, so each seat's status color (an instance color) shows through.
 * One tile covers `SEAT_TEXTURE_TILE` meters.
 */
export function createVelour(): Surface {
  const N = 256;
  const mottle = field(N, N, (u, v) => fbm(u, v, 8, 4, 3));
  // Short pile: fine, irregular, with no visible weave at seat distance.
  const height = field(N, N, (u, v) => fbm(u, v, 64, 2, 11) * 0.6 + fbm(u, v, 16, 2, 13) * 0.4);
  return {
    map: grayMap(
      field(N, N, (_u, _v, x, y) => 0.8 + 0.2 * mottle[y * N + x]!),
      N,
      N,
      true,
    ),
    normalMap: normalMap(height, N, N, 1.2),
  };
}

/** Leather for recliners and couches: a pebbled grain with soft creases. */
export function createLeather(): Surface {
  const N = 256;
  const grain = field(N, N, (u, v) => worley(u, v, 40, 5));
  const wrinkle = field(N, N, (u, v) => fbm(u, v, 4, 4, 9));
  const height = field(N, N, (_u, _v, x, y) => {
    const g = grain[y * N + x]!;
    return Math.sqrt(g) * 0.7 + wrinkle[y * N + x]! * 0.6;
  });
  return {
    map: grayMap(
      field(N, N, (_u, _v, x, y) => 0.84 + 0.12 * wrinkle[y * N + x]! + 0.06 * grain[y * N + x]!),
      N,
      N,
      true,
    ),
    normalMap: normalMap(height, N, N, 3),
    // Creases are a little duller than the polished tops of the grain.
    roughnessMap: grayMap(
      field(N, N, (_u, _v, x, y) => 0.4 + 0.3 * (1 - grain[y * N + x]!)),
      N,
      N,
      false,
    ),
  };
}

/** Size of one velour or leather tile on a seat, in meters. */
export const SEAT_TEXTURE_TILE = 0.32;

/**
 * Cinema carpet, one tile per `CARPET_TILE` meters: a lattice of thin lines
 * with small medallions where they cross, woven into a tufted pile.
 */
export function createCarpet(base: string, pattern: string, accent: string): Surface {
  const N = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = N;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, N, N);
  // The lattice, drawn three times over so it wraps across the tile edges.
  ctx.strokeStyle = pattern;
  ctx.lineWidth = 5;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(i * (N / 2), 0);
    ctx.lineTo(i * (N / 2) + N, N);
    ctx.moveTo(i * (N / 2) + N, 0);
    ctx.lineTo(i * (N / 2), N);
    ctx.stroke();
  }
  const medallion = (cx: number, cy: number) => {
    for (const [dx, dy] of [
      [0, 0],
      [N, 0],
      [0, N],
      [N, N],
      [-N, 0],
      [0, -N],
    ]) {
      ctx.save();
      ctx.translate(cx + dx!, cy + dy!);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = pattern;
      ctx.fillRect(-26, -26, 52, 52);
      ctx.fillStyle = accent;
      ctx.fillRect(-13, -13, 26, 26);
      ctx.fillStyle = base;
      ctx.fillRect(-5, -5, 10, 10);
      ctx.restore();
    }
  };
  medallion(0, 0);
  medallion(N / 2, N / 2);
  // Small accent flecks in the open diamonds.
  ctx.fillStyle = accent;
  for (const [x, y] of [
    [N / 2, 0],
    [0, N / 2],
    [N / 2, N],
    [N, N / 2],
  ]) {
    ctx.beginPath();
    ctx.arc(x!, y!, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Pile: each pixel's color varies a little, like tufts catching the light.
  const pile = field(N, N, (u, v) => fbm(u, v, 128, 2, 21));
  const patch = field(N, N, (u, v) => fbm(u, v, 6, 3, 23));
  const img = ctx.getImageData(0, 0, N, N);
  const px = img.data;
  for (let i = 0; i < pile.length; i++) {
    const k = 0.78 + 0.32 * pile[i]! + 0.12 * (patch[i]! - 0.5);
    px[i * 4] = px[i * 4]! * k;
    px[i * 4 + 1] = px[i * 4 + 1]! * k;
    px[i * 4 + 2] = px[i * 4 + 2]! * k;
  }
  ctx.putImageData(img, 0, 0);
  return { map: toTexture(canvas, true), normalMap: normalMap(pile, N, N, 2.2) };
}

export const CARPET_TILE = 1.2;

/**
 * Acoustic wall panel, one panel per tile across and the full wall height
 * down: fabric over a frame, with beveled grooves between panels.
 */
export function createWallPanel(wall: string, line: string): Surface {
  const W = 256;
  const H = 1024;
  const fabric = field(W, H, (u, v) => fbm(u, v, 64, 2, 31, 256));
  const mottle = field(W, H, (u, v) => fbm(u, v, 2, 4, 33, 8));
  const bevel = 7;
  const edge = (x: number) => Math.min(1, Math.min(x, W - 1 - x) / bevel);
  const height = field(W, H, (_u, _v, x, y) => edge(x) * 1.2 + fabric[y * W + x]! * 0.18);
  const lineColor = new THREE.Color(line);
  const wallColor = new THREE.Color(wall);
  const map = pixels(
    W,
    H,
    (d) => {
      const c = new THREE.Color();
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = y * W + x;
          c.copy(lineColor).lerp(wallColor, edge(x));
          const k = 0.86 + 0.16 * fabric[i]! + 0.14 * (mottle[i]! - 0.5);
          d[i * 4] = Math.pow(c.r, 1 / 2.2) * 255 * k;
          d[i * 4 + 1] = Math.pow(c.g, 1 / 2.2) * 255 * k;
          d[i * 4 + 2] = Math.pow(c.b, 1 / 2.2) * 255 * k;
          d[i * 4 + 3] = 255;
        }
      }
    },
    true,
  );
  return { map, normalMap: normalMap(height, W, H, 1.5) };
}

/** Ceiling: dark acoustic tiles in a grid, one tile per `CEILING_TILE` meters. */
export function createCeilingTile(color: string): Surface {
  const N = 128;
  const speckle = field(N, N, (u, v) => fbm(u, v, 32, 2, 41));
  const groove = (x: number) => Math.min(1, Math.min(x, N - 1 - x) / 3);
  const height = field(N, N, (_u, _v, x, y) => Math.min(groove(x), groove(y)) + speckle[y * N + x]! * 0.3);
  return {
    map: shadedMap(color, field(N, N, (_u, _v, x, y) => speckle[y * N + x]! * 0.6 + 0.4 * Math.min(groove(x), groove(y))), N, N, 0.5),
    normalMap: normalMap(height, N, N, 0.8),
  };
}

export const CEILING_TILE = 1.2;

/** Painted plaster or concrete: pillars and step faces. */
export function createPlaster(): Surface {
  const N = 128;
  const height = field(N, N, (u, v) => fbm(u, v, 8, 5, 51));
  return {
    map: grayMap(
      field(N, N, (_u, _v, x, y) => 0.86 + 0.14 * height[y * N + x]!),
      N,
      N,
      true,
    ),
    normalMap: normalMap(height, N, N, 1.2),
  };
}

/** Perforated speaker grille cloth, one tile per 4 cm. */
export function createGrille(): Surface {
  const N = 64;
  const height = field(N, N, (_u, _v, x, y) => {
    const dx = (x % 16) - 7.5;
    const dy = (y % 16) - 7.5;
    return Math.hypot(dx, dy) < 4 ? 0 : 1;
  });
  return {
    map: grayMap(
      field(N, N, (_u, _v, x, y) => 0.35 + 0.65 * height[y * N + x]!),
      N,
      N,
      true,
    ),
    normalMap: normalMap(height, N, N, 1.5),
  };
}

/**
 * A pair of exit doors (1.1 x 2.1 m) seen face on: frame, two leaves with
 * push bars and kick plates. Drawn flat; the normal map gives it depth.
 */
export function createDoors(color: string): Surface {
  const W = 256;
  const H = 512;
  const px = (m: number) => (m / 1.1) * W;
  const py = (m: number) => H - (m / 2.1) * H;
  const inRect = (x: number, y: number, x0: number, y0: number, x1: number, y1: number) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  const frame = px(0.06);
  const height = field(W, H, (_u, _v, x, y) => {
    if (x < frame || x > W - frame || y < H - py(2.1) + frame) return 1; // frame stands proud
    if (Math.abs(x - W / 2) < 2) return 0.2; // the gap between the leaves
    if (inRect(x, y, px(0.1), py(1.06), px(1.0), py(0.98))) return 1.1; // push bars
    if (inRect(x, y, frame + 4, py(0.25), W - frame - 4, H)) return 0.8; // kick plates
    return 0.6;
  });
  const tone = field(W, H, (_u, _v, x, y) => {
    const h = height[y * W + x]!;
    if (h >= 1.1) return 0.9; // brushed bars catch the light
    if (Math.abs(h - 0.8) < 0.01) return 0.65;
    if (h === 1) return 0.35;
    return 0.5;
  });
  return { map: shadedMap(color, tone, W, H, 0.8), normalMap: normalMap(height, W, H, 3) };
}

/** Soft contact shadow: a rounded rectangle fading out to its edges (white = dark). */
export function createContactShadow(): THREE.CanvasTexture {
  const N = 64;
  const tex = grayMap(
    field(N, N, (u, v) => {
      const dx = Math.max(0, Math.abs(u - 0.5) - 0.18) / 0.32;
      const dy = Math.max(0, Math.abs(v - 0.5) - 0.18) / 0.32;
      const d = Math.min(1, Math.hypot(dx, dy));
      return Math.pow(1 - d, 1.6);
    }),
    N,
    N,
    false,
  );
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Repeat every map of a surface the same way. */
export function repeatSurface(s: Surface, x: number, y: number): Surface {
  for (const t of [s.map, s.normalMap, s.roughnessMap]) t?.repeat.set(x, y);
  return s;
}

/* ---------------------------------------------------------------- shared */

/*
 * Surfaces that don't depend on the palette are made once per page and
 * shared by every hall and picker. They are small and never disposed.
 */
const cache = new Map<string, Surface>();
const once = (key: string, make: () => Surface): Surface => {
  let s = cache.get(key);
  if (!s) {
    s = make();
    cache.set(key, s);
  }
  return s;
};

export const shared = {
  velour: () => once('velour', createVelour),
  leather: () => once('leather', createLeather),
  plaster: () => once('plaster', createPlaster),
  shadow: () => once('shadow', () => ({ map: createContactShadow() })).map!,
};
