import { describe, expect, it } from 'vitest';
import { generateHall, type HallParams } from '../layout/generateHall';
import { floorYAt } from '../layout/geometry';
import { buildHallFromDraft, draftFromHall } from '../layout/hallDraft';
import type { Hall } from '../types';
import { hallDoors, seatGroups, turnBetween, wayTo, type Way } from './way';

const base: HallParams = {
  id: 'h',
  name: 'Hall',
  theaterName: 'Test',
  seed: 1,
  rows: 12,
  blocks: [3, 7, 3],
  firstRowZ: 5.4,
  accessible: [{ row: 0, seat: 1, companion: 'right' }],
  screen: { width: 10.4, height: 4.35, bottomY: 1.2, z: 0.9, format: 'standard' },
  speakerLayout: '5.1',
  prices: { standard: 12 },
};
const plain = generateHall(base);
const curved = generateHall({ ...base, rowCurveRadius: 16 });
const grand = generateHall({
  ...base,
  rows: 14,
  blocks: [4, 10, 4],
  aisleWidth: 1.2,
  firstRowZ: 6.8,
  accessible: [{ row: 5, seat: 5, companion: 'right' }],
  crossAisle: { beforeRow: 5, width: 1.4, extraStep: 0.35 },
  pillars: [
    { x: -3.6, row: 9 },
    { x: 3.6, row: 9 },
  ],
});
const find = (hall: Hall, ...ids: string[]) => ids.map((id) => hall.seats.find((s) => s.id === id)!);
const go = (hall: Hall, door: string, ...ids: string[]) => wayTo(hall, find(hall, ...ids), { door })!;
/** How near the path comes to the middle of any seat. */
const clearance = (hall: Hall, way: Way) =>
  Math.min(
    ...way.path.slice(1).map((p, i) => {
      const q = way.path[i]!;
      const [dx, dz] = [p[0] - q[0], p[2] - q[2]];
      const long = dx * dx + dz * dz;
      return hall.seats.reduce((least, { position: [x, , z] }) => {
        const t = Math.min(1, Math.max(0, ((x - q[0]) * dx + (z - q[2]) * dz) / long));
        return Math.min(least, Math.hypot(q[0] + dx * t - x, q[2] + dz * t - z));
      }, Infinity);
    }),
  );
const kinds = (way: Way) => way.legs.map((l) => l.kind);

describe('doors', () => {
  it('are named by where they are', () => {
    expect(hallDoors(plain).map((d) => d.id)).toEqual(['front-left', 'front-right', 'back-left', 'back-right']);
    expect(hallDoors(curved).map((d) => d.id)).toEqual(['front-left', 'front-right', 'back-left', 'back-right']);
    expect(hallDoors(grand).map((d) => d.id)).toEqual(['front-left', 'front-right', 'F-left', 'F-right', 'back-left', 'back-right']);
  });

  it('keep the one people come in by, in a hall and through an edit', () => {
    const hall = generateHall({ ...base, entrance: 'back-right' });
    expect(hallDoors(hall).filter((d) => d.entrance).map((d) => d.id)).toEqual(['back-right']);
    const { draft, settings } = draftFromHall(hall);
    expect(settings.entrance).toBe('back-right');
    expect(hallDoors(buildHallFromDraft(draft, settings)).find((d) => d.entrance)?.id).toBe('back-right');
    // A door that went with its walkway is nobody's entrance.
    expect(hallDoors(buildHallFromDraft(draft, { ...settings, entrance: 'F-left' })).some((d) => d.entrance)).toBe(false);
  });
});

describe('turns', () => {
  it('are the walker’s own', () => {
    // In by the left wall, the screen is on your left and the rows on your right.
    expect(turnBetween([1, 0], [0, -1])).toBe('left');
    expect(turnBetween([1, 0], [0, 1])).toBe('right');
    expect(turnBetween([0, 1], [1, 0])).toBe('left');
    expect(turnBetween([0, -1], [1, 0])).toBe('right');
    expect(turnBetween([1, 0], [1, 0])).toBe('straight');
  });
});

describe('the way to a seat', () => {
  it('goes up the wall’s aisle to seats beside it', () => {
    const way = go(plain, 'front-left', 'H1');
    expect(kinds(way)).toEqual(['enter', 'aisle', 'row']);
    expect(way.legs[0]).toMatchObject({ screen: 'left' });
    expect(way.legs[1]).toMatchObject({ turn: 'right', wall: true, slope: 'up', row: 'H', nth: 8, from: 'front', walkway: false });
    expect(way.legs[2]).toMatchObject({ turn: 'left', row: 'H', past: 0, first: 1, last: 1 });
  });

  it('crosses the front to the aisle nearest the seats, never past people it can avoid', () => {
    const way = go(plain, 'front-left', 'H9', 'H10');
    expect(kinds(way)).toEqual(['enter', 'cross', 'aisle', 'row']);
    expect(way.legs[1]).toMatchObject({ turn: 'straight', at: 'front', aisle: { nth: 2 } });
    expect(way.legs[2]).toMatchObject({ turn: 'right', wall: false, row: 'H', nth: 8 });
    // Seats 4 to 10 are the middle block, so from the right-hand aisle 10 comes first.
    expect(way.legs[3]).toMatchObject({ turn: 'right', first: 1, last: 2, open: false });
  });

  it('comes down from the back', () => {
    const way = go(plain, 'back-right', 'K13');
    expect(kinds(way)).toEqual(['enter', 'aisle', 'row']);
    expect(way.legs[0]).toMatchObject({ screen: 'straight' });
    expect(way.legs[1]).toMatchObject({ turn: 'straight', slope: 'down', row: 'K', nth: 3, from: 'back' });
    expect(way.legs[2]).toMatchObject({ turn: 'left', first: 1 });
  });

  it('walks straight along the front row and the walkway', () => {
    expect(kinds(go(plain, 'front-left', 'A6'))).toEqual(['enter', 'row']);
    expect(go(plain, 'front-left', 'A6').legs[1]).toMatchObject({ turn: 'straight', open: true, past: 1, first: 3 });
    expect(kinds(go(grand, 'F-left', 'F3'))).toEqual(['enter', 'row']);
  });

  it('goes both ways from a walkway', () => {
    expect(go(grand, 'F-left', 'H1').legs[1]).toMatchObject({ kind: 'aisle', turn: 'right', slope: 'up', nth: 3, from: 'walkway' });
    expect(go(grand, 'F-left', 'D1').legs[1]).toMatchObject({ kind: 'aisle', turn: 'left', slope: 'down', nth: 2, from: 'walkway' });
  });

  it('never takes a wheelchair up steps, and finds a door that avoids them', () => {
    expect(go(plain, 'front-left', 'A1', 'A2').door.id).toBe('front-left');
    const [space] = grand.seats.filter((s) => s.type === 'wheelchair');
    const way = wayTo(grand, [space!], { door: 'front-left' })!;
    expect(way.door.id).toBe('F-left');
    expect(way.path.every((p) => Math.abs(p[1] - space!.position[1]) < 0.02)).toBe(true);
    expect(wayTo(plain, find(plain, 'H5'), { stepFree: true })).toBeNull();
  });

  const everyDoor = Object.entries({ plain, curved, grand }).flatMap(([name, hall]) => hallDoors(hall).map((door) => ({ name, hall, door, id: door.id })));
  it.each(everyDoor)('reaches every seat of the $name hall from $id, clear of the other seats', ({ hall, door }) => {
    for (const seat of hall.seats) {
      const way = wayTo(hall, [seat], { door: door.id, stepFree: false })!;
      expect(way.door.id).toBe(door.id);
      const [x, , z] = way.path.at(-1)!;
      // It ends in front of the seat, within a step.
      expect(Math.abs(x - seat.position[0])).toBeLessThan(0.05);
      expect(seat.position[2] - z).toBeGreaterThan(0.25);
      expect(seat.position[2] - z).toBeLessThan(1.9);
      const ends = way.legs.map((l) => l.until);
      expect(ends).toEqual([...ends].sort((a, b) => a - b));
      // Nobody is walked through: the middle of every seat is well off the path.
      expect({ door: door.id, seat: seat.id, clear: clearance(hall, way) > 0.24 }).toEqual({ door: door.id, seat: seat.id, clear: true });
      expect(way.path.every((p) => Math.abs(p[1] - floorYAt(hall.risers, p[0], p[2])) < 0.02)).toBe(true);
    }
  });
});

describe('groups', () => {
  it('keeps seats side by side together, and splits rows and aisles', () => {
    const groups = seatGroups(plain, ['C5', 'B4', 'B3', 'B5', 'C6']);
    expect(groups.map((g) => g.map((s) => s.id))).toEqual([['B3'], ['B4', 'B5'], ['C5', 'C6']]);
  });
});
