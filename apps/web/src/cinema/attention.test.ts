import { describe, expect, it } from 'vitest';
import { SAMPLE_KEYS } from '../data/cinemaHalls';
import { NO_SETUP, showingOf, type HallSetup } from '../data/showing';
import { program } from '../data/showtimes';
import { noticesFor } from './attention';

const today = '2026-12-19';
const shows = [...program(today), ...program('2026-12-20')];
const notices = (setup: HallSetup, minute: number) =>
  noticesFor(SAMPLE_KEYS, shows, shows.map((s) => showingOf(s, s.hallKey === 'stadium' ? setup : NO_SETUP)), { stadium: setup }, today, minute);

describe('what the staff should know', () => {
  it('has nobody to move while every seat is on sale', () => {
    expect(notices(NO_SETUP, 0).filter((n) => n.urgent)).toEqual([]);
  });

  it('puts one notice for a whole hall first when a row breaks', () => {
    const list = notices({ prices: {}, off: Array.from({ length: 13 }, (_, i) => `H${i + 1}`) }, 0);
    expect(list.filter((n) => n.urgent)).toHaveLength(1);
    expect(list[0]).toMatchObject({ urgent: true, href: '/cinema/halls/stadium' });
  });

  it('leaves out showings that have started', () => {
    const late = notices(NO_SETUP, 24 * 60 - 1);
    expect(late.filter((n) => n.id.startsWith('full-') || n.id.startsWith('quiet-'))).toEqual([]);
  });
});
