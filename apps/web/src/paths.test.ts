import { describe, expect, it } from 'vitest';
import { paths } from './paths';

describe('paths', () => {
  it('builds every address', () => {
    expect(paths.home()).toBe('/');
    expect(paths.movie('static-bloom')).toBe('/movies/static-bloom');
    expect(paths.seats('x-1')).toBe('/seats/x-1');
    expect(paths.seats('x-1', 'K6')).toBe('/seats/x-1?seat=K6');
    expect(paths.ticket('SF-ABC123')).toBe('/tickets/SF-ABC123');
    expect(paths.importPractice()).toBe('/import?practice=1');
    expect(paths.importHall('h-1')).toBe('/import?hall=h-1');
    expect(paths.hall('h-1')).toBe('/halls/h-1');
  });

  it('escapes what goes into an address', () => {
    expect(paths.movie('a/b?c')).toBe('/movies/a%2Fb%3Fc');
    expect(paths.seats('x', 'A&B')).toBe('/seats/x?seat=A%26B');
  });
});
