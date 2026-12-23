import { buildHallFromDraft, generateHall, type Hall, type HallParams } from '@seatfirst/seat-picker/core';
import { grandHallParams, hallLabels, premiumHallParams, stadiumHallParams } from './halls';
import { savedHalls, type SavedHall } from './savedHalls';

/*
 * The halls the demo cinema plays films in: the three it opened with, and any imported in this
 * browser. The server knows only the first three.
 */

/** The three halls by the short key used in showtime ids. */
export const hallsByKey = {
  stadium: stadiumHallParams,
  recliners: premiumHallParams,
  grand: grandHallParams,
} as const satisfies Record<string, HallParams>;

export type SampleKey = keyof typeof hallsByKey;
export const SAMPLE_KEYS = Object.keys(hallsByKey) as SampleKey[];

/** One of the three above, or an imported hall's id. */
export type HallKey = string;

export const isSample = (key: HallKey): key is SampleKey => Object.hasOwn(hallsByKey, key);

const samples = new Map<SampleKey, Hall>();
const built = new WeakMap<SavedHall, Hall | null>();

/** A hall with every seat free, at the prices it opened with. Undefined if it isn't in this browser. */
export function findHall(key: HallKey): Hall | undefined {
  if (isSample(key)) {
    let hall = samples.get(key);
    if (!hall) {
      hall = generateHall({ ...hallsByKey[key], bookedRatio: 0, heldRatio: 0 });
      samples.set(key, hall);
    }
    return hall;
  }
  const saved = savedHalls.get(key);
  if (!saved) return undefined;
  let hall = built.get(saved);
  if (hall === undefined) {
    hall = build(saved);
    built.set(saved, hall);
  }
  return hall ?? undefined;
}

/** Bookings that came with the plan are left out: the cinema sells its seats afresh. Seats it doesn't sell stay so. */
function build({ draft, settings }: SavedHall): Hall | null {
  try {
    const seats = draft.seats.map((s) => ({ ...s, status: s.status === 'blocked' ? s.status : ('available' as const) }));
    return buildHallFromDraft({ ...draft, seats }, { ...settings, theaterName: settings.theaterName ?? stadiumHallParams.theaterName, simulateBookings: undefined });
  } catch {
    return null;
  }
}

/** The same, for a hall known to be there. */
export function emptyHall(key: HallKey): Hall {
  const hall = findHall(key);
  if (!hall) throw new Error(`No hall ${key} in this browser.`);
  return hall;
}

/** Every hall that can play a film: the cinema's own three, then the imported ones. */
export function hallKeys(saved: readonly SavedHall[]): HallKey[] {
  return [...SAMPLE_KEYS, ...saved.map((h) => h.id).filter((id) => findHall(id))];
}

/** The hall's display name and number, e.g. "Hall 2, Premium Recliners". An imported hall goes by its name. */
export function hallTitle(key: HallKey): string {
  if (!isSample(key)) return savedHalls.get(key)?.name ?? 'A hall that was deleted';
  const params = hallsByKey[key];
  return `Hall ${hallLabels[params.id]?.number ?? 1}, ${params.name}`;
}

/** "Hall 2, Recliners", where there is little room. */
export function hallLabel(key: HallKey): string {
  if (!isSample(key)) return hallTitle(key);
  const { number, short } = hallLabels[hallsByKey[key].id]!;
  return `Hall ${number}, ${short}`;
}

const features: Record<SampleKey, string> = {
  stadium: 'Stadium seating, 5.1 sound',
  recliners: 'Recliners and couches, curved screen, 7.1 sound',
  grand: 'Largest screen, 7.1 sound',
};

/** What sets a hall apart, in a few words. */
export function hallFeatures(key: HallKey): string {
  if (isSample(key)) return features[key];
  const hall = emptyHall(key);
  return `${hall.seats.length} seats, ${hall.screen.width.toFixed(1).replace(/\.0$/, '')} m ${hall.screen.curveRadius ? 'curved ' : ''}screen`;
}
