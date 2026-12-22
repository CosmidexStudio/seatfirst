import { describe, expect, it } from 'vitest';
import { generateHall } from '../layout/generateHall';
import type { Speaker } from '../types';
import { averageColor, fadeLevel, fitVideo, formatTime, speakerMix } from './showMath';

const speaker = (channel: Speaker['channel'], n = 1): Speaker => ({ id: `${channel}-${n}`, channel, position: [0, 0, 0] });

describe('speakerMix', () => {
  it('sends left to L, right to R and both to the center', () => {
    const mix = speakerMix([speaker('L'), speaker('C'), speaker('R')]);
    expect(mix.map((f) => [f.speaker.channel, f.left, f.right])).toEqual([
      ['L', 1, 0],
      ['C', 0.4, 0.4],
      ['R', 0, 1],
    ]);
  });

  it('shares the surround level across an array, so more speakers are not louder', () => {
    const few = speakerMix([speaker('Ls', 1), speaker('Rs', 1)]);
    const many = speakerMix([speaker('Ls', 1), speaker('Ls', 2), speaker('Lrs', 1), speaker('Rs', 1)]);
    const leftTotal = (feeds: ReturnType<typeof speakerMix>) => feeds.reduce((sum, f) => sum + f.left, 0);
    expect(leftTotal(many)).toBeCloseTo(leftTotal(few));
    expect(many.every((f) => f.speaker.channel.startsWith('L') ? f.right === 0 : f.left === 0)).toBe(true);
  });

  it('routes every speaker in a generated 7.1 hall', () => {
    const hall = generateHall({
      id: 'mix',
      name: 'Mix',
      theaterName: 'Test',
      seed: 1,
      rows: 6,
      blocks: [4, 8, 4],
      rowSpacing: 1,
      firstRowZ: 5,
      screen: { width: 10, height: 4.2, bottomY: 1.2, z: 1, format: 'standard' },
      speakerLayout: '7.1',
      prices: { standard: 10 },
    });
    const mix = speakerMix(hall.speakers);
    expect(mix).toHaveLength(hall.speakers.length);
    expect(mix.every((f) => f.left + f.right > 0)).toBe(true);
  });
});

describe('averageColor', () => {
  it('averages RGBA pixels and reports luminance', () => {
    const red = [255, 0, 0, 255];
    const black = [0, 0, 0, 255];
    const c = averageColor([...red, ...black]);
    expect(c.r).toBeCloseTo(0.5);
    expect(c.g).toBe(0);
    expect(c.luminance).toBeCloseTo(0.2126 * 0.5);
    expect(averageColor([255, 255, 255, 255]).luminance).toBeCloseTo(1);
    expect(averageColor([]).luminance).toBe(0);
  });
});

describe('fadeLevel', () => {
  const fade = { from: 1, to: 0, start: 1000, duration: 4000 };
  it('eases from one level to the other over the duration', () => {
    expect(fadeLevel(fade, 0)).toBe(1);
    expect(fadeLevel(fade, 3000)).toBeCloseTo(0.5);
    expect(fadeLevel(fade, 5000)).toBe(0);
    expect(fadeLevel(fade, 99999)).toBe(0);
  });

  it('jumps when there is no duration (reduced motion)', () => {
    expect(fadeLevel({ ...fade, duration: 0 }, 1000)).toBe(0);
  });
});

describe('fitVideo', () => {
  const screen = { width: 10, height: 5, bottomY: 1, z: 1, format: 'standard' as const };
  it('letterboxes a wider picture', () => {
    const fit = fitVideo(screen, 2.5);
    expect(fit.width).toBe(10);
    expect(fit.height).toBeCloseTo(4);
    expect(fit.bottomY).toBeCloseTo(1.5);
  });

  it('pillarboxes a narrower picture', () => {
    const fit = fitVideo(screen, 1.6);
    expect(fit.height).toBe(5);
    expect(fit.width).toBeCloseTo(8);
    expect(fit.bottomY).toBe(1);
  });
});

it('formats playback time', () => {
  expect(formatTime(0)).toBe('0:00');
  expect(formatTime(65.7)).toBe('1:05');
  expect(formatTime(Number.NaN)).toBe('0:00');
});
