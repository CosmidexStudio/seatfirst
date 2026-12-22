import { describe, expect, it } from 'vitest';
import { generateHall, rowLabel, type HallParams } from './generateHall';
import { SEAT_DIMENSIONS, floorYAt } from './geometry';
import { createRng } from './random';

const base: HallParams = {
  id: 'test',
  name: 'Test Hall',
  theaterName: 'Test Theater',
  seed: 42,
  rows: 10,
  blocks: [3, 8, 3],
  firstRowZ: 5,
  screen: { width: 10, height: 4.2, bottomY: 1.2, z: 1, format: 'standard' },
  speakerLayout: '5.1',
  prices: { standard: 10 },
};

describe('createRng', () => {
  it('is deterministic for a seed and stays in [0, 1)', () => {
    const a = createRng(7);
    const b = createRng(7);
    for (let i = 0; i < 1000; i++) {
      const v = a();
      expect(v).toBe(b());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('rowLabel', () => {
  it('skips I and O and continues with double letters', () => {
    expect(Array.from({ length: 10 }, (_, i) => rowLabel(i)).join('')).toBe('ABCDEFGHJK');
    expect(rowLabel(13)).toBe('P');
    expect(rowLabel(23)).toBe('Z');
    expect(rowLabel(24)).toBe('AA');
    expect(rowLabel(25)).toBe('AB');
  });
});

describe('generateHall', () => {
  it('is reproducible: same params and seed give the same hall', () => {
    expect(generateHall(base)).toEqual(generateHall(base));
  });

  it('a different seed changes bookings but not the layout', () => {
    const a = generateHall(base);
    const b = generateHall({ ...base, seed: 43 });
    expect(a.seats.map((s) => s.position)).toEqual(b.seats.map((s) => s.position));
    expect(a.seats.map((s) => s.status)).not.toEqual(b.seats.map((s) => s.status));
  });

  it('creates rows x seats with unique ids, numbered left to right from 1', () => {
    const hall = generateHall(base);
    expect(hall.seats).toHaveLength(10 * 14);
    expect(new Set(hall.seats.map((s) => s.id)).size).toBe(hall.seats.length);
    const rowA = hall.seats.filter((s) => s.row === 'A');
    expect(rowA.map((s) => s.number)).toEqual(Array.from({ length: 14 }, (_, i) => i + 1));
    for (let i = 1; i < rowA.length; i++) {
      expect(rowA[i]!.position[0]).toBeGreaterThan(rowA[i - 1]!.position[0]);
    }
    expect(rowA[0]!.id).toBe('A1');
  });

  it('books roughly 40% of seats', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const hall = generateHall({ ...base, seed, rows: 14 });
      const booked = hall.seats.filter((s) => s.status === 'booked').length / hall.seats.length;
      expect(booked).toBeGreaterThan(0.38);
      expect(booked).toBeLessThan(0.42);
    }
  });

  it('honors a custom booked ratio', () => {
    const none = generateHall({ ...base, bookedRatio: 0, heldRatio: 0 });
    expect(none.seats.every((s) => s.status === 'available')).toBe(true);
    const all = generateHall({ ...base, bookedRatio: 1 });
    expect(all.seats.every((s) => s.status === 'booked')).toBe(true);
  });

  it('builds a stepped floor: flat front rows, then rising risers', () => {
    const hall = generateHall({ ...base, flatRows: 2, riserStep: 0.4 });
    expect(hall.risers).toHaveLength(10);
    expect(hall.risers[0]!.floorY).toBe(0);
    expect(hall.risers[1]!.floorY).toBe(0);
    expect(hall.risers[2]!.floorY).toBeCloseTo(0.4);
    expect(hall.risers[9]!.floorY).toBeCloseTo(0.4 * 8);
    for (let i = 1; i < hall.risers.length; i++) {
      const prev = hall.risers[i - 1]!;
      expect(hall.risers[i]!.z).toBeCloseTo(prev.z + prev.depth);
    }
    // Every seat stands on its own riser.
    for (const seat of hall.seats) {
      expect(seat.position[1]).toBe(floorYAt(hall.risers, seat.position[0], seat.position[2]));
    }
  });

  it('keeps all seats inside the room and behind the screen', () => {
    const hall = generateHall(base);
    for (const seat of hall.seats) {
      const [x, , z] = seat.position;
      expect(Math.abs(x)).toBeLessThan(hall.room.width / 2);
      expect(z).toBeGreaterThan(hall.screen.z);
      expect(z).toBeLessThan(hall.room.depth);
    }
    const last = hall.risers[hall.risers.length - 1]!;
    expect(last.z + last.depth).toBeCloseTo(hall.room.depth);
  });

  it('straight rows face the screen; curved rows turn toward the center line', () => {
    const straight = generateHall(base);
    expect(straight.seats.every((s) => s.rotationY === 0)).toBe(true);

    const curved = generateHall({ ...base, rowCurveRadius: 20 });
    expect(curved.risers.every((r) => r.curveRadius !== undefined)).toBe(true);
    for (const seat of curved.seats) {
      // Seats right of center (+X) turn toward -X (positive rotation) and vice versa.
      expect(Math.sign(seat.rotationY)).toBe(Math.sign(seat.position[0]));
    }
    // Edge seats of a curved row sit closer to the screen than center seats.
    const rowA = curved.seats.filter((s) => s.row === 'A');
    const edge = rowA[0]!;
    const center = rowA.reduce((a, b) => (Math.abs(a.position[0]) < Math.abs(b.position[0]) ? a : b));
    expect(edge.position[2]).toBeLessThan(center.position[2]);
  });

  it('places aisles between blocks and leaves them free of seats', () => {
    const hall = generateHall(base);
    expect(hall.aisles).toHaveLength(4); // 2 side aisles + 2 between 3 blocks
    for (const aisle of hall.aisles) {
      for (const seat of hall.seats) {
        const half = SEAT_DIMENSIONS[seat.type].width / 2;
        const gap = Math.abs(seat.position[0] - aisle.x) - aisle.width / 2 - half;
        expect(gap).toBeGreaterThan(-1e-6);
      }
    }
  });

  it('adds wheelchair spaces with companion seats', () => {
    const hall = generateHall({
      ...base,
      accessible: [
        { row: 0, seat: 1, companion: 'right' },
        { row: 0, seat: 14, companion: 'left' },
      ],
    });
    const byId = new Map(hall.seats.map((s) => [s.id, s]));
    expect(byId.get('A1')!.type).toBe('wheelchair');
    expect(byId.get('A2')!.type).toBe('companion');
    expect(byId.get('A13')!.type).toBe('companion');
    expect(byId.get('A14')!.type).toBe('wheelchair');
  });

  it('rejects a companion seat that would fall into an aisle', () => {
    expect(() =>
      generateHall({ ...base, accessible: [{ row: 0, seat: 3, companion: 'right' }] }),
    ).toThrow(/aisle/);
  });

  it('removes seats under pillars and records the pillar', () => {
    const hall = generateHall({ ...base, pillars: [{ x: 0, row: 4 }] });
    const pillar = hall.obstructions.find((o) => o.kind === 'pillar')!;
    expect(pillar).toBeDefined();
    expect(pillar.size[1]).toBe(hall.room.height);
    expect(hall.seats.length).toBeLessThan(140);
    for (const seat of hall.seats) {
      const { width, depth } = SEAT_DIMENSIONS[seat.type];
      const overlapX = Math.abs(seat.position[0] - pillar.position[0]) < (width + pillar.size[0]) / 2;
      const overlapZ = Math.abs(seat.position[2] - pillar.position[2]) < (depth + pillar.size[2]) / 2;
      expect(overlapX && overlapZ).toBe(false);
    }
    // Numbering stays continuous after removal.
    const rowE = hall.seats.filter((s) => s.row === 'E');
    expect(rowE.map((s) => s.number)).toEqual(Array.from({ length: rowE.length }, (_, i) => i + 1));
  });

  it('adds a cross aisle with railing segments and side exits', () => {
    const hall = generateHall({ ...base, crossAisle: { beforeRow: 4, width: 1.5, extraStep: 0.3 } });
    const riser = hall.risers[4]!;
    expect(riser.depth).toBeCloseTo(1.0 + 1.5);
    const railings = hall.obstructions.filter((o) => o.kind === 'railing');
    expect(railings).toHaveLength(3); // one per block
    for (const r of railings) {
      expect(r.position[2]).toBeCloseTo(riser.z);
      expect(r.position[1] - r.size[1] / 2).toBeCloseTo(riser.floorY);
    }
    expect(hall.exits).toHaveLength(6);
  });

  it('lays out 5.1 and 7.1 speakers', () => {
    const five = generateHall(base);
    const seven = generateHall({ ...base, speakerLayout: '7.1' });
    const channels = (h: typeof five) => new Set(h.speakers.map((s) => s.channel));
    expect([...channels(five)].sort()).toEqual(['C', 'L', 'Ls', 'R', 'Rs']);
    expect([...channels(seven)].sort()).toEqual(['C', 'L', 'Lrs', 'Ls', 'R', 'Rrs', 'Rs']);
    for (const s of seven.speakers) {
      expect(Math.abs(s.position[0])).toBeLessThanOrEqual(seven.room.width / 2);
      expect(s.position[1]).toBeLessThanOrEqual(seven.room.height);
      expect(s.position[2]).toBeLessThanOrEqual(seven.room.depth);
    }
    expect(new Set(seven.speakers.map((s) => s.id)).size).toBe(seven.speakers.length);
  });

  it('prices by seat type and premium rows', () => {
    const hall = generateHall({
      ...base,
      rowTypes: [{ from: 8, to: 9, type: 'recliner', rowSpacing: 1.8 }],
      prices: { standard: 10, recliner: 20, premiumRows: { from: 3, to: 5, surcharge: 2 } },
    });
    const price = (row: string) => hall.seats.find((s) => s.row === row)!.price;
    expect(price('A')).toBe(10);
    expect(price('D')).toBe(12);
    expect(price('J')).toBe(20);
    expect(hall.seats.filter((s) => s.row === 'J').every((s) => s.type === 'recliner')).toBe(true);
  });

  it('room fits the screen and stays tall enough above the top riser', () => {
    const hall = generateHall({ ...base, screen: { ...base.screen, width: 16 } });
    expect(hall.room.width).toBeGreaterThanOrEqual(17);
    const top = Math.max(...hall.risers.map((r) => r.floorY));
    expect(hall.room.height).toBeGreaterThanOrEqual(top + 3.2);
    expect(hall.room.height).toBeGreaterThanOrEqual(hall.screen.bottomY + hall.screen.height);
  });

  it('produces plain JSON (round-trips unchanged)', () => {
    const hall = generateHall({ ...base, rowCurveRadius: 20, pillars: [{ x: 2, row: 6 }] });
    expect(JSON.parse(JSON.stringify(hall))).toEqual(hall);
  });
});
