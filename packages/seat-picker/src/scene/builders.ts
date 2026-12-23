import * as THREE from 'three';
import { riserBackZAt, riserFrontZAt } from '../layout/geometry';
import type { Hall } from '../types';

const SEGMENTS = 48;

/* ------------------------------------------------------------------ floor */

/**
 * Stepped floor: for every riser, a top surface between its front and back
 * edges plus the vertical step face at its front. Works for straight and
 * curved rows. UVs are in meters so a carpet texture tiles evenly.
 */
export function buildRiserGeometry(hall: Hall): { tops: THREE.BufferGeometry; steps: THREE.BufferGeometry } {
  const halfW = hall.room.width / 2;
  const top: number[] = [];
  const topUv: number[] = [];
  const step: number[] = [];
  const stepUv: number[] = [];
  const topIdx: number[] = [];
  const stepIdx: number[] = [];

  hall.risers.forEach((riser, i) => {
    const isLast = i === hall.risers.length - 1;
    const prevY = i === 0 ? 0 : hall.risers[i - 1]!.floorY;
    const y = riser.floorY;
    const tBase = top.length / 3;
    const sBase = step.length / 3;
    for (let k = 0; k <= SEGMENTS; k++) {
      const x = -halfW + (2 * halfW * k) / SEGMENTS;
      const front = riserFrontZAt(riser, x);
      const back = isLast ? hall.room.depth : riserBackZAt(riser, x);
      top.push(x, y, front, x, y, back);
      topUv.push(x, -front, x, -back);
      step.push(x, prevY, front, x, y, front);
      stepUv.push(x, prevY, x, y);
    }
    for (let k = 0; k < SEGMENTS; k++) {
      const a = tBase + k * 2;
      topIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); // faces +Y
      const b = sBase + k * 2;
      if (y > prevY) stepIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); // faces -Z (the screen)
    }
  });

  const make = (positions: number[], uvs: number[], index: number[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  };
  return { tops: make(top, topUv, topIdx), steps: make(step, stepUv, stepIdx) };
}

/**
 * Aluminium nosing along the front edge of every step: a thin vertical lip
 * and a strip on the tread, so each step edge catches the light.
 */
export function buildNosingGeometry(hall: Hall): THREE.BufferGeometry {
  const halfW = hall.room.width / 2;
  const positions: number[] = [];
  const index: number[] = [];
  const lip = 0.035;
  const tread = 0.04;
  hall.risers.forEach((riser, i) => {
    const prevY = i === 0 ? 0 : hall.risers[i - 1]!.floorY;
    const y = riser.floorY;
    if (y <= prevY) return;
    const base = positions.length / 3;
    for (let k = 0; k <= SEGMENTS; k++) {
      const x = -halfW + (2 * halfW * k) / SEGMENTS;
      const z = riserFrontZAt(riser, x) - 0.004;
      // Four points per column: lip bottom, lip top (front edge), tread back.
      positions.push(x, Math.max(prevY, y - lip), z, x, y + 0.003, z, x, y + 0.003, z + tread);
    }
    for (let k = 0; k < SEGMENTS; k++) {
      const a = base + k * 3;
      const b = a + 3;
      index.push(a, b, a + 1, b, b + 1, a + 1); // lip, facing the screen
      index.push(a + 1, b + 1, a + 2, b + 1, b + 2, a + 2); // tread strip, facing up
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/**
 * Positions of the small LED step lights: on every step face, at both edges of
 * every aisle (including the side aisles along the walls).
 */
export function stepLedPositions(hall: Hall): [number, number, number][] {
  const out: [number, number, number][] = [];
  hall.risers.forEach((riser, i) => {
    const prevY = i === 0 ? 0 : hall.risers[i - 1]!.floorY;
    if (riser.floorY <= prevY) return;
    const y = prevY + Math.min(0.08, (riser.floorY - prevY) / 2);
    for (const aisle of hall.aisles) {
      for (const side of [-1, 1]) {
        const x = aisle.x + side * (aisle.width / 2 - 0.12);
        if (Math.abs(x) > hall.room.width / 2 - 0.1) continue;
        out.push([x, y, riserFrontZAt(riser, x) - 0.006]);
      }
    }
  });
  return out;
}

/* ----------------------------------------------------------------- screen */

/**
 * Screen surface, flat or curved, facing the audience (+Z), with UVs that
 * span the full image (ready for a video texture).
 */
export function buildScreenGeometry(screen: Hall['screen'], segments = 64): THREE.BufferGeometry {
  const { width, height, bottomY, z, curveRadius } = screen;
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  const halfAngle = curveRadius ? Math.asin(Math.min(1, width / 2 / curveRadius)) : 0;
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    let x: number;
    let pz: number;
    if (curveRadius) {
      const a = -halfAngle + 2 * halfAngle * u;
      x = curveRadius * Math.sin(a);
      pz = z + curveRadius - curveRadius * Math.cos(a);
    } else {
      x = -width / 2 + width * u;
      pz = z;
    }
    positions.push(x, bottomY, pz, x, bottomY + height, pz);
    uvs.push(u, 0, u, 1);
  }
  for (let i = 0; i < segments; i++) {
    const a = i * 2;
    index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/**
 * Velvet drape with vertical folds, hanging in the XY plane (facing +Z),
 * from x = 0 to x = width, y = 0 to y = height.
 */
export function buildDrapeGeometry(width: number, height: number): THREE.BufferGeometry {
  const cols = Math.max(24, Math.round(width * 40));
  const g = new THREE.PlaneGeometry(width, height, cols, 1);
  g.translate(width / 2, height / 2, 0);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    pos.setZ(i, 0.085 * Math.sin(x * 21 + 0.8 * Math.sin(x * 3.1)) + 0.025 * Math.sin(x * 47 + 1.3));
  }
  g.computeVertexNormals();
  return g;
}

/* --------------------------------------------------------------- textures */

function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const SLIDE_FONT = '"Big Shoulders Display Variable"';

/** Pre-show slide on the idle screen: the title. Kept below full white so bloom doesn't blow it out. */
export function createScreenSlideTexture(
  title: string,
  aspect: number,
  colors: { top: string; bottom: string; text: string },
): THREE.CanvasTexture {
  const W = 1024;
  const H = Math.round(W / aspect);
  const draw = (ctx: CanvasRenderingContext2D) => {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, colors.top);
    g.addColorStop(1, colors.bottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = colors.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Long film titles shrink to fit the screen's width.
    let size = Math.round(H * 0.24);
    const font = (px: number) => `600 ${px}px ${SLIDE_FONT}, "Arial Narrow", sans-serif`;
    ctx.font = font(size);
    while (size > 12 && ctx.measureText(title).width > W * 0.86) {
      size -= 4;
      ctx.font = font(size);
    }
    ctx.fillText(title, W / 2, H * 0.5);
  };
  const texture = canvasTexture(W, H, draw);
  // A canvas doesn't wait for web fonts: draw again once this one has loaded.
  const wanted = `600 64px ${SLIDE_FONT}`;
  if (!document.fonts.check(wanted, title)) {
    document.fonts.load(wanted, title).then(
      () => {
        draw((texture.image as HTMLCanvasElement).getContext('2d')!);
        texture.needsUpdate = true;
      },
      () => {}, // the fallback font stays
    );
  }
  return texture;
}

/** Glowing "EXIT" label. */
export function createExitSignTexture(color: string): THREE.CanvasTexture {
  return canvasTexture(128, 64, (ctx) => {
    ctx.fillStyle = '#03120a';
    ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = color;
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EXIT', 64, 34);
  });
}
