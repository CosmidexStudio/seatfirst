import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { scoreHall } from '../scoring/score';
import { hallRows } from '../selection/rows';
import type { Hall } from '../types';
import { analyzeDxf, draftFromDxf, parseDxf } from './dxf';
import { floorYAt } from './geometry';
import { buildHallFromDraft, crowdedRows, groupIntoRows, spaceDraft } from './hallDraft';
import { draftFromPlan } from './gridDraft';
import { parseCsvPlan, parseJsonPlan, parseTextPlan } from './seatPlan';

const TEXT = `
SCREEN
A: .WC..SSSSSSSS..CW
B: SSS..SSSSSSSS..SSS
C: SSS..SSSSssSS..SSS

D: SSS..SSSSSSSS..SSS
E: RRR..RRRRRR..RRR
`;

/** Every seat stands on its own row's floor, rows don't collide, and the hall can be scored. */
function expectSoundHall(hall: Hall) {
  for (const seat of hall.seats) {
    expect(floorYAt(hall.risers, seat.position[0], seat.position[2])).toBeCloseTo(seat.position[1], 3);
  }
  const rows = hallRows(hall);
  for (let i = 1; i < rows.length; i++) expect(rows[i]!.z).toBeGreaterThan(rows[i - 1]!.z);
  expect(new Set(hall.seats.map((s) => s.id)).size).toBe(hall.seats.length);
  expect(hall.seats.every((s) => s.position[2] > hall.screen.z + 2)).toBe(true);
  expect(scoreHall(hall).size).toBe(hall.seats.length);
}

describe('text seat plans', () => {
  it('reads rows, seat types, bookings and walkways', () => {
    const parsed = parseTextPlan(TEXT);
    expect(parsed.kind).toBe('plan');
    if (parsed.kind !== 'plan') return;
    const { plan } = parsed;
    expect(plan.rows).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(plan.walkwaysBefore).toEqual(['D']);
    expect(plan.seats.filter((s) => s.type === 'wheelchair')).toHaveLength(2);
    expect(plan.seats.filter((s) => s.status === 'booked')).toHaveLength(2);
  });

  it('takes the screen at the bottom as rows listed from the back', () => {
    const parsed = parseTextPlan('A: SSSS\nB: SSSSSS\nSCREEN');
    expect(parsed.kind === 'plan' && parsed.plan.rows).toEqual(['B', 'A']);
  });

  it('names unlabelled rows from the screen back and points at bad characters', () => {
    const ok = parseTextPlan('screen\nSSSS\nSSSS');
    expect(ok.kind === 'plan' && ok.plan.rows).toEqual(['A', 'B']);
    const bad = parseTextPlan('A: SS?S');
    expect(bad.kind).toBe('failed');
    expect(bad.issues[0]).toMatchObject({ severity: 'error', line: 1 });
  });

  it('builds a sound hall, keeping aisles where the plan has them', () => {
    const parsed = parseTextPlan(TEXT);
    if (parsed.kind !== 'plan') throw new Error('parse failed');
    const hall = buildHallFromDraft(draftFromPlan(parsed.plan), { id: 'text', name: 'Text' });
    expectSoundHall(hall);
    expect(hall.seats).toHaveLength(parsed.plan.seats.length);
    expect(hall.aisles.length).toBe(4); // two side aisles and two inner ones
    // Wider recliners don't overlap.
    const recliners = hall.seats.filter((s) => s.row === 'E').sort((a, b) => a.position[0] - b.position[0]);
    for (let i = 1; i < recliners.length; i++) expect(recliners[i]!.position[0] - recliners[i - 1]!.position[0]).toBeGreaterThanOrEqual(0.94);
    expect(hall.obstructions.some((o) => o.kind === 'railing')).toBe(true);
  });

  it('curves rows around the screen when asked', () => {
    const parsed = parseTextPlan(TEXT);
    if (parsed.kind !== 'plan') throw new Error('parse failed');
    const hall = buildHallFromDraft(draftFromPlan(parsed.plan, { curvedRows: true }), { id: 'c', name: 'C' });
    expectSoundHall(hall);
    expect(hall.risers[0]!.curveRadius).toBeGreaterThan(5);
    const row = hall.seats.filter((s) => s.row === 'B').sort((a, b) => a.position[0] - b.position[0]);
    expect(row[0]!.rotationY).toBeLessThan(0);
    expect(row[row.length - 1]!.rotationY).toBeGreaterThan(0);
  });
});

describe('CSV and JSON seat lists', () => {
  it('reads a ticketing export with its own words for types and statuses', () => {
    const csv = 'Row;Seat;Column;Type;Status;Price\nA;1;1;Wheelchair;free;9\nA;2;2;Companion;free;9\nA;3;4;Standard;SOLD;9\nB;1;1;std;;10\nB;2;2;std;reserved;10\nB;3;4;std;;10';
    const parsed = parseCsvPlan(csv);
    expect(parsed.kind).toBe('plan');
    if (parsed.kind !== 'plan') return;
    expect(parsed.plan.seats.map((s) => s.status)).toEqual(['available', 'available', 'booked', 'available', 'booked', 'available']);
    const hall = buildHallFromDraft(draftFromPlan(parsed.plan), { id: 'csv', name: 'CSV' });
    expectSoundHall(hall);
    expect(hall.seats.find((s) => s.id === 'A3')!.price).toBe(9);
  });

  it('reads common words for seat types', () => {
    const parsed = parseCsvPlan('row,seat,type\nA,1,Normal\nA,2,Loveseat\nA,3,L\nA,4,Accessible\nA,5,Recliner');
    expect(parsed.kind === 'plan' && parsed.plan.seats.map((s) => s.type)).toEqual(['standard', 'couch', 'couch', 'wheelchair', 'recliner']);
  });

  it('keeps seats numbered from the right in order across the row', () => {
    const csv = 'row,seat\nA,1\nA,2\nA,3\nA,4';
    const parsed = parseCsvPlan(csv, { numberedFrom: 'right' });
    if (parsed.kind !== 'plan') throw new Error('parse failed');
    const hall = buildHallFromDraft(draftFromPlan(parsed.plan), { id: 'r', name: 'R' });
    const left = [...hall.seats].sort((a, b) => a.position[0] - b.position[0]);
    expect(left.map((s) => s.number)).toEqual([4, 3, 2, 1]);
    expect(hallRows(hall)[0]!.seats.map((s) => s.number)).toEqual([4, 3, 2, 1]);
  });

  it('accepts a Seatfirst hall as JSON, and refuses a broken one', () => {
    const parsed = parseTextPlan(TEXT);
    if (parsed.kind !== 'plan') throw new Error('parse failed');
    const hall = buildHallFromDraft(draftFromPlan(parsed.plan), { id: 'j', name: 'J' });
    const back = parseJsonPlan(JSON.stringify(hall));
    expect(back.kind).toBe('hall');
    const broken = parseJsonPlan(JSON.stringify({ ...hall, seats: [{ ...hall.seats[0], position: 'x' }] }));
    expect(broken.kind).toBe('failed');
  });
});

describe('CAD floor plans (DXF)', () => {
  const sample = readFileSync(new URL('../../../../apps/web/public/samples/lumen-hall-4.dxf', import.meta.url), 'utf8');

  it('finds the seat blocks, units and screen in the sample drawing', () => {
    const drawing = parseDxf(sample);
    const analysis = analyzeDxf(drawing);
    expect(analysis.scale).toBe(0.001);
    expect(analysis.screenSide).toBe('top');
    expect(analysis.screenFrom).toBe('layer');
    const seatBlocks = analysis.blocks.filter((b) => b.likelySeat).map((b) => b.name);
    expect(seatBlocks).toEqual(expect.arrayContaining(['KINO_SEAT_520', 'WHEELCHAIR_SPACE', 'SEAT_COMPANION']));
    expect(seatBlocks).not.toContain('SECTION_L4');
    expect(analysis.blocks.find((b) => b.name === 'WHEELCHAIR_SPACE')!.type).toBe('wheelchair');
  });

  it('turns the drawing into a hall, reading rows (and their letters) from the seat positions', () => {
    const drawing = parseDxf(sample);
    const analysis = analyzeDxf(drawing);
    const { draft } = draftFromDxf(drawing, {
      seatBlocks: analysis.blocks.filter((b) => b.likelySeat).map((b) => ({ name: b.name, type: b.type })),
      screenSide: analysis.screenSide,
      scale: analysis.scale,
      screen: analysis.screen,
    });
    const rows = [...new Set(draft.seats.map((s) => s.row))];
    expect(rows).toEqual('ABCDEFGHJKL'.split(''));
    expect(draft.walkwaysBefore).toEqual(['G']);
    expect(draft.screen?.width).toBeCloseTo(11.2, 1);
    const hall = buildHallFromDraft(draft, { id: 'dxf', name: 'DXF' });
    expectSoundHall(hall);
    expect(hall.risers[0]!.curveRadius).toBeGreaterThan(10);
    expect(hall.seats.filter((s) => s.row === 'C')).toHaveLength(18);
    expect(hall.seats.filter((s) => s.type === 'wheelchair')).toHaveLength(1);
  });

  it('works out the screen side from the shape when nothing names it', () => {
    const unnamed = sample.replace(/\nSCREEN\n/g, '\nLINES\n');
    const analysis = analyzeDxf(parseDxf(unnamed));
    expect(analysis.screenSide).toBe('top');
  });

  it('refuses a file that is not a DXF', () => {
    expect(() => parseDxf('hello\nworld')).toThrow();
  });
});

describe('grouping positioned seats into rows', () => {
  it('joins the pieces of a curved row across its aisles', () => {
    const pts: { x: number; z: number }[] = [];
    for (let r = 0; r < 3; r++) {
      const radius = 20 + r;
      for (const s of [-5, -4.4, -3.8, -1.5, -0.9, -0.3, 0.3, 0.9, 1.5, 3.8, 4.4, 5]) {
        pts.push({ x: radius * Math.sin(s / radius), z: 25 - radius * Math.cos(s / radius) + 20 });
      }
    }
    const rows = groupIntoRows(pts);
    expect(rows.map((r) => r.length)).toEqual([12, 12, 12]);
  });
});

describe('making room', () => {
  it('spreads seats turned into recliners and pushes the rows behind back, until the hall builds', () => {
    const parsed = parseTextPlan('SCREEN\nA: SSSSSS..SSSS\nB: SSSSSS..SSSS\nC: SSSSSS..SSSS');
    if (parsed.kind !== 'plan') throw new Error('parse failed');
    const draft = draftFromPlan(parsed.plan);
    const recliners = { ...draft, seats: draft.seats.map((s) => (s.row === 'B' ? { ...s, type: 'recliner' as const } : s)) };
    expect(crowdedRows(recliners)).toEqual(['B']);
    const spaced = spaceDraft(recliners);
    expect(crowdedRows(spaced)).toEqual([]);
    expectSoundHall(buildHallFromDraft(spaced, { id: 'r', name: 'R' }));
    // Row A didn't move; the aisle in row B is kept.
    expect(spaced.seats.filter((s) => s.row === 'A')).toEqual(recliners.seats.filter((s) => s.row === 'A'));
    const b = spaced.seats.filter((s) => s.row === 'B').map((s) => s.x).sort((p, q) => p - q);
    const gaps = (xs: number[]) => xs.slice(1).map((x, k) => x - xs[k]!).filter((g) => g > 1);
    const before = recliners.seats.filter((s) => s.row === 'B').map((s) => s.x).sort((p, q) => p - q);
    expect(gaps(b)).toHaveLength(1);
    expect(gaps(b)[0]!).toBeCloseTo(gaps(before)[0]!, 2); // the aisle keeps its width
    // Room for the footrests behind the recliners.
    const z = (row: string) => spaced.seats.find((s) => s.row === row)!.z;
    expect(z('C') - z('B')).toBeGreaterThan(1.5);
  });

  it('leaves a hall that already fits alone', () => {
    const parsed = parseTextPlan(TEXT);
    if (parsed.kind !== 'plan') throw new Error('parse failed');
    const draft = draftFromPlan(parsed.plan, { curvedRows: true });
    const spaced = spaceDraft(draft);
    const moved = spaced.seats.filter((s, i) => s !== draft.seats[i]);
    expect(moved.map((s) => s.row + s.number)).toEqual([]);
  });
});
