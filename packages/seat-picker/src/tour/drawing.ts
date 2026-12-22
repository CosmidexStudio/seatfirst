import * as THREE from 'three';
import { SEAT_DIMENSIONS, riserFrontZAt, screenZAt } from '../layout/geometry';
import type { Hall } from '../types';

/** Paper around the walls, for the dimensions and the title. Meters. */
const MARGIN = { side: 2.4, top: 2.4, bottom: 3 };

export interface HallDrawing {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  dispose(): void;
}

/** The hall's floor plan as an architect would draw it, to scale, lying on the hall's floor. */
export function createHallDrawing(hall: Hall, font: string): HallDrawing {
  const { width, depth } = hall.room;
  const W = width + MARGIN.side * 2;
  const H = depth + MARGIN.top + MARGIN.bottom;
  const scale = Math.min(110, 2560 / Math.max(W, H));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);
  const ctx = canvas.getContext('2d')!;
  // From here on, one unit is one meter, with the hall's own x and z.
  ctx.scale(scale, scale);
  ctx.translate(W / 2, MARGIN.top);
  ctx.strokeStyle = '#fff';
  ctx.fillStyle = '#fff';
  ctx.lineJoin = 'round';

  const line = (points: readonly (readonly [number, number])[], weight: number, alpha = 1, dash: number[] = []) => {
    ctx.globalAlpha = alpha;
    ctx.lineWidth = weight;
    ctx.setLineDash(dash);
    ctx.beginPath();
    points.forEach(([x, z], i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z)));
    ctx.stroke();
  };
  const text = (words: string, x: number, z: number, size: number, align: CanvasTextAlign = 'center', alpha = 1, weight = 500) => {
    ctx.globalAlpha = alpha;
    // Canvas fonts smaller than a pixel round badly, so letters are drawn at a hundredth of the scale.
    ctx.save();
    ctx.translate(x, z);
    ctx.scale(0.01, 0.01);
    ctx.font = `${weight} ${size * 100}px ${font}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(words, 0, 0);
    ctx.restore();
  };
  const across = (z: (x: number) => number, half: number) =>
    Array.from({ length: 25 }, (_, i) => {
      const x = -half + (i / 24) * half * 2;
      return [x, z(x)] as const;
    });

  // Squared paper.
  for (let x = Math.ceil(-W / 2); x < W / 2; x++) line([[x, -MARGIN.top], [x, depth + MARGIN.bottom]], 0.012, x % 5 ? 0.1 : 0.22);
  for (let z = Math.ceil(-MARGIN.top); z < depth + MARGIN.bottom; z++) line([[-W / 2, z], [W / 2, z]], 0.012, z % 5 ? 0.1 : 0.22);

  // Walls, twice, as a wall has two faces.
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);
  ctx.lineWidth = 0.05;
  ctx.strokeRect(-width / 2, 0, width, depth);
  ctx.lineWidth = 0.03;
  ctx.strokeRect(-width / 2 - 0.22, -0.22, width + 0.44, depth + 0.44);

  // The front edge of every step.
  for (const riser of hall.risers) line(across((x) => riserFrontZAt(riser, x), width / 2), 0.02, 0.4, [0.18, 0.12]);

  const { screen } = hall;
  line(across((x) => screenZAt(hall, x), screen.width / 2), 0.16);

  ctx.setLineDash([]);
  for (const { position, rotationY, type } of hall.seats) {
    const size = SEAT_DIMENSIONS[type];
    const w = size.width - 0.1;
    const d = size.depth - 0.08;
    ctx.save();
    ctx.translate(position[0], position[2]);
    ctx.rotate(-rotationY);
    ctx.globalAlpha = 0.14;
    ctx.fillRect(-w / 2, -d / 2, w, d);
    ctx.globalAlpha = 1;
    ctx.lineWidth = 0.035;
    ctx.strokeRect(-w / 2, -d / 2, w, d);
    // The backrest, on the side away from the screen.
    ctx.beginPath();
    ctx.moveTo(-w / 2, d / 2 - 0.14);
    ctx.lineTo(w / 2, d / 2 - 0.14);
    ctx.stroke();
    ctx.restore();
  }

  // Row letters, outside the walls.
  const rows = new Map<string, number>();
  for (const s of hall.seats) if (!rows.has(s.row) || Math.abs(s.position[0]) > width * 0.3) rows.set(s.row, s.position[2]);
  for (const [row, z] of rows) text(row, width / 2 + 0.75, z, 0.42);

  // Dimensions, with a tick at each end.
  const tick = (x: number, z: number) => line([[x - 0.12, z + 0.12], [x + 0.12, z - 0.12]], 0.04);
  const top = -1.15;
  line([[-screen.width / 2, top], [screen.width / 2, top]], 0.02, 0.8);
  tick(-screen.width / 2, top);
  tick(screen.width / 2, top);
  text(`Screen ${screen.width} m`, 0, top - 0.42, 0.46);
  const left = -width / 2 - 1;
  line([[left, 0], [left, depth]], 0.02, 0.8);
  tick(left, 0);
  tick(left, depth);
  ctx.save();
  ctx.translate(left - 0.45, depth / 2);
  ctx.rotate(-Math.PI / 2);
  text(`${depth.toFixed(1)} m`, 0, 0, 0.46);
  ctx.restore();

  const foot = depth + 1.1;
  text(`${hall.theaterName}, ${hall.name}`, -width / 2, foot, 0.56, 'left', 1, 600);
  text(`${hall.seats.length} seats in ${rows.size} rows`, -width / 2, foot + 0.75, 0.42, 'left', 0.8);

  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  const material = new THREE.ShaderMaterial({
    uniforms: { map: { value: texture }, drawn: { value: 0 }, ink: { value: 0 }, color: { value: new THREE.Color('#e3edff') } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // Drawn from the screen back, brightest where the pen is.
    fragmentShader: `
      uniform sampler2D map; uniform float drawn; uniform float ink; uniform vec3 color; varying vec2 vUv;
      void main() {
        float ahead = (1.0 - vUv.y) - drawn * 1.1;
        float shown = 1.0 - smoothstep(-0.05, 0.0, ahead);
        float pen = drawn < 1.0 ? smoothstep(-0.16, -0.03, ahead) : 0.0;
        gl_FragColor = vec4(color * (1.0 + pen * 1.5), texture2D(map, vUv).a * shown * ink);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const geometry = new THREE.PlaneGeometry(W, H);
  geometry.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(0, 0, H / 2 - MARGIN.top);
  mesh.renderOrder = 21;
  mesh.visible = false;
  return {
    mesh,
    dispose() {
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
