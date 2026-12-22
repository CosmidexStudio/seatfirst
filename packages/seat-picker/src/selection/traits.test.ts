import { describe, expect, it } from 'vitest';
import { generateHall, type HallParams } from '../layout/generateHall';
import { seatFacts } from '../pov/seatFacts';
import { scoreHall } from '../scoring/score';
import type { Hall } from '../types';
import { hallRows } from './rows';
import { seatTraits, traitsLine, traitsSpoken } from './traits';

const base: HallParams = {
  id: 'traits-test',
  name: 'Traits Test',
  theaterName: 'Test Theater',
  seed: 7,
  rows: 10,
  blocks: [3, 8, 3],
  firstRowZ: 5,
  riserStep: 0.38,
  screen: { width: 10, height: 4.2, bottomY: 1.2, z: 1, format: 'standard' },
  speakerLayout: '5.1',
  prices: { standard: 10 },
};

function traitsOf(hall: Hall) {
  const rows = hallRows(hall);
  const scores = scoreHall(hall);
  return new Map(hall.seats.map((s) => [s.id, seatTraits(s, scores.get(s.id)!, seatFacts(hall, rows, s))]));
}

describe('seatTraits', () => {
  const traits = traitsOf(generateHall(base));

  it('says how big the screen feels, from the front to the back', () => {
    expect(traits.get('A7')!.highlights[0]).toMatch(/^Right up close/);
    expect(traits.get('J7')!.highlights[0]).toMatch(/^(Comfortable distance|Further back)$/);
  });

  it('says where the seat is across the hall, on the correct side', () => {
    expect(traits.get('H7')!.highlights).toContain('in the middle');
    expect(traitsLine(traits.get('B1')!)).toMatch(/left/);
    expect(traitsLine(traits.get('B14')!)).toMatch(/right/);
  });

  it('mentions the aisle only next to one', () => {
    expect(traits.get('F3')!.highlights).toContain('on the aisle');
    expect(traits.get('F7')!.highlights).not.toContain('on the aisle');
  });

  it('never grades a seat', () => {
    for (const t of traits.values()) {
      expect(traitsSpoken(t)).not.toMatch(/\b(excellent|great|good|fair|poor|bad|worst|score|rating)\b/i);
    }
  });

  it('is upfront about a pillar in the way, and only then', () => {
    expect([...traits.values()].every((t) => t.notice === null)).toBe(true);
    const pillared = [...traitsOf(generateHall({ ...base, id: 'pillar', pillars: [{ x: -2.4, row: 5 }] })).values()];
    const warned = pillared.filter((t) => t.notice);
    expect(warned.length).toBeGreaterThan(0);
    expect(warned.length).toBeLessThan(pillared.length);
    expect(warned[0]!.notice).toMatch(/^A pillar hides \d+% of the screen from here$/);
    expect(traitsSpoken(warned[0]!)).toContain('A pillar hides');
    // Nothing above the notice may contradict it.
    for (const t of warned) expect(traitsLine(t)).not.toMatch(/whole screen|clear view/i);
  });
});
