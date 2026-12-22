import { describe, expect, it } from 'vitest';
import { PALETTES, readableOn } from './theme';

describe('text on the accent color', () => {
  it('is dark on light colors and light on dark ones', () => {
    expect(readableOn('#ffb224')).toBe('#15161c'); // amber
    expect(readableOn('#ffffff')).toBe('#15161c');
    expect(readableOn('#c7354d')).toBe('#fff'); // the default velvet
    expect(readableOn('#1d4ed8')).toBe('#fff');
    expect(readableOn('#000000')).toBe('#fff');
  });

  it('reads short and long hex, with or without #, and falls back to white', () => {
    expect(readableOn('ffb224')).toBe('#15161c');
    expect(readableOn('#fff')).toBe('#15161c');
    expect(readableOn('#123')).toBe('#fff');
    expect(readableOn('not a color')).toBe('#fff');
  });

  it('keeps the default buttons readable in both themes', () => {
    expect(readableOn(PALETTES.dark.ui.accent)).toBe('#fff');
    expect(readableOn(PALETTES.light.ui.accent)).toBe('#fff');
  });
});
