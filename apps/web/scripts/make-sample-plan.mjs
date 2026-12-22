// Writes public/samples/lumen-hall-4.dxf: a sample CAD floor plan of a
// cinema hall, in millimetres, to try the hall import with. Run: node scripts/make-sample-plan.mjs
import { writeFileSync } from 'node:fs';

const out = [];
const g = (code, value) => out.push(String(code), String(value));
const poly = (layer, pts, closed = false) => {
  g(0, 'LWPOLYLINE'); g(8, layer); g(90, pts.length); g(70, closed ? 1 : 0);
  for (const [x, y] of pts) { g(10, x.toFixed(1)); g(20, y.toFixed(1)); }
};
const line = (layer, [x1, y1], [x2, y2]) => { g(0, 'LINE'); g(8, layer); g(10, x1); g(20, y1); g(11, x2); g(21, y2); };
const circle = (layer, [x, y], r) => { g(0, 'CIRCLE'); g(8, layer); g(10, x); g(20, y); g(40, r); };
const text = (layer, [x, y], h, s) => { g(0, 'TEXT'); g(8, layer); g(10, x.toFixed(1)); g(20, y.toFixed(1)); g(40, h); g(1, s); };
const insert = (layer, name, [x, y], deg = 0) => { g(0, 'INSERT'); g(8, layer); g(2, name); g(10, x.toFixed(1)); g(20, y.toFixed(1)); g(50, deg.toFixed(3)); };
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

// The screen is at the top of the drawing (y = 0); the seats face +Y.
const PITCH = 540;
const SEAT_W = 520;
const AISLE = 1200;
const CENTER_Y = 17500; // rows curve around a point beyond the screen

g(0, 'SECTION'); g(2, 'HEADER'); g(9, '$ACADVER'); g(1, 'AC1015'); g(9, '$INSUNITS'); g(70, 4); g(0, 'ENDSEC');

g(0, 'SECTION'); g(2, 'BLOCKS');
// A cinema seat drawn the way architects do: seat pan, backrest, arms. Base point at its front-left corner.
const block = (name, base, draw) => { g(0, 'BLOCK'); g(8, '0'); g(2, name); g(70, 0); g(10, base[0]); g(20, base[1]); draw(); g(0, 'ENDBLK'); };
block('KINO_SEAT_520', [0, 0], () => {
  poly('0', rect(0, 0, SEAT_W, 480), true);
  poly('0', rect(30, 400, SEAT_W - 30, 560), true); // backrest
  line('0', [0, 120], [SEAT_W, 120]);
});
block('SEAT_COMPANION', [0, 0], () => {
  poly('0', rect(0, 0, SEAT_W, 480), true);
  poly('0', rect(30, 400, SEAT_W - 30, 560), true);
  circle('0', [SEAT_W / 2, 240], 80);
});
block('WHEELCHAIR_SPACE', [0, 0], () => {
  poly('0', rect(0, -350, 900, 900), true);
  circle('0', [450, 300], 180);
});
// A section of four seats in a straight run, placed per row: seats nested in a block.
block('SECTION_L4', [0, 0], () => {
  for (let k = 0; k < 4; k++) insert('A-SEAT', 'KINO_SEAT_520', [k * PITCH, 0]);
});
g(0, 'ENDSEC');

g(0, 'SECTION'); g(2, 'ENTITIES');
const rows = 'ABCDEFGHJKL'.split('');
const placeOnArc = (s, y) => {
  const r = CENTER_Y - y;
  const t = s / r;
  return { x: r * Math.sin(t), y: CENTER_Y - r * Math.cos(t), deg: (t * 180) / Math.PI };
};
let y = -4500;
rows.forEach((label, i) => {
  if (label === 'G') y -= 1400; // walkway in front of row G
  const center = i < 2 ? 8 : 10;
  const half = (center * PITCH) / 2;
  // Left section: one nested block of four seats, its centre on the arc.
  const leftMid = -half - AISLE - (4 * PITCH) / 2;
  if (i === 0) {
    // A wheelchair space with its companion seat beside it, at the aisle.
    const wc = placeOnArc(-half - AISLE - 1100, y);
    insert('A-SEAT', 'WHEELCHAIR_SPACE', [wc.x - 450, wc.y - 275], wc.deg);
    const comp = placeOnArc(-half - AISLE - 300, y);
    insert('A-SEAT', 'SEAT_COMPANION', [comp.x - SEAT_W / 2, comp.y - 280], comp.deg);
  } else {
    const p = placeOnArc(leftMid, y);
    insert('A-SEAT', 'SECTION_L4', [p.x - 1.5 * PITCH - SEAT_W / 2, p.y - 280], p.deg);
  }
  // Centre section: single seats along the arc.
  for (let k = 0; k < center; k++) {
    const p = placeOnArc(-half + PITCH / 2 + k * PITCH, y);
    insert('A-SEAT', 'KINO_SEAT_520', [p.x - SEAT_W / 2, p.y - 280], p.deg);
  }
  // Right section: four seats.
  for (let k = 0; k < 4; k++) {
    const p = placeOnArc(half + AISLE + PITCH / 2 + k * PITCH, y);
    insert('A-SEAT', 'KINO_SEAT_520', [p.x - SEAT_W / 2, p.y - 280], p.deg);
  }
  const left = placeOnArc(-half - AISLE - 4 * PITCH - 700, y);
  const right = placeOnArc(half + AISLE + 4 * PITCH + 450, y);
  text('A-ANNO', [left.x, left.y - 150], 300, label);
  text('A-ANNO', [right.x, right.y - 150], 300, label);
  y -= i < 1 ? 1300 : 1000;
});
// Screen, walls, a label.
line('SCREEN', [-5600, -900], [5600, -900]);
text('A-ANNO', [-700, -500], 350, 'SCREEN');
poly('A-WALL', rect(-8200, y - 1200, 8200, 0), true);
g(0, 'ENDSEC');
g(0, 'EOF');

writeFileSync(new URL('../public/samples/lumen-hall-4.dxf', import.meta.url), out.join('\n') + '\n');
console.log('wrote public/samples/lumen-hall-4.dxf');
