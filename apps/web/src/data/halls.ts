import { generateHall, type Hall, type HallParams } from '@seatfirst/seat-picker/core';

const THEATER = 'Lumen Picture House';

/** Hall 1: a classic stadium hall. ~150 seats, 12 rows, 2 aisles, flat screen. */
export const stadiumHallParams: HallParams = {
  id: 'hall-1-stadium',
  name: 'Stadium',
  theaterName: THEATER,
  seed: 1101,
  rows: 12,
  blocks: [3, 7, 3],
  aisleWidth: 1.1,
  sideAisleWidth: 1.0,
  rowSpacing: 1.0,
  firstRowZ: 5.4,
  riserStep: 0.38,
  flatRows: 1,
  entrance: 'front-left',
  rowCurveRadius: 24,
  accessible: [
    { row: 0, seat: 1, companion: 'right' },
    { row: 0, seat: 13, companion: 'left' },
  ],
  screen: { width: 10.4, height: 4.35, bottomY: 1.2, z: 0.9, format: 'standard' },
  speakerLayout: '5.1',
  prices: { standard: 12.5, premiumRows: { from: 5, to: 9, surcharge: 2 } },
};

/** Hall 2: premium recliners, wide row spacing, couches in the back row, curved screen. */
export const premiumHallParams: HallParams = {
  id: 'hall-2-premium',
  name: 'Premium Recliners',
  theaterName: THEATER,
  seed: 2202,
  rows: 7,
  blocks: [2, 6, 2],
  aisleWidth: 1.2,
  sideAisleWidth: 1.2,
  rowSpacing: 1.85,
  firstRowZ: 6.6,
  riserStep: 0.45,
  flatRows: 1,
  entrance: 'front-right',
  rowCurveRadius: 16,
  rowTypes: [
    { from: 0, to: 5, type: 'recliner' },
    { from: 6, to: 6, type: 'couch', rowSpacing: 1.7 },
  ],
  accessible: [
    { row: 0, seat: 1, companion: 'right' },
    { row: 0, seat: 10, companion: 'left' },
  ],
  screen: { width: 12, height: 5.0, bottomY: 1.0, z: 1.2, curveRadius: 18, format: 'premium' },
  speakerLayout: '7.1',
  prices: { standard: 24, recliner: 24, couch: 29, premiumRows: { from: 2, to: 4, surcharge: 3 } },
};

/** Hall 3: a large hall with two pillars and a front cross-aisle railing (some views are obstructed). */
export const grandHallParams: HallParams = {
  id: 'hall-3-grand',
  name: 'Grand',
  theaterName: THEATER,
  seed: 3303,
  rows: 14,
  blocks: [4, 10, 4],
  aisleWidth: 1.2,
  sideAisleWidth: 1.2,
  rowSpacing: 0.95,
  firstRowZ: 6.8,
  riserStep: 0.3,
  flatRows: 1,
  entrance: 'F-left',
  crossAisle: { beforeRow: 5, width: 1.4, extraStep: 0.35, railingHeight: 0.95 },
  pillars: [
    { x: -3.6, row: 9 },
    { x: 3.6, row: 9 },
  ],
  accessible: [
    { row: 5, seat: 5, companion: 'right' },
    { row: 5, seat: 14, companion: 'left' },
  ],
  screen: { width: 14, height: 5.85, bottomY: 1.3, z: 1.2, format: 'standard' },
  speakerLayout: '7.1',
  prices: { standard: 11, premiumRows: { from: 7, to: 11, surcharge: 2.5 } },
};

export const sampleHallParams = [stadiumHallParams, premiumHallParams, grandHallParams] as const;

export const sampleHalls: readonly [Hall, Hall, Hall] = [
  generateHall(stadiumHallParams),
  generateHall(premiumHallParams),
  generateHall(grandHallParams),
];

/** How the demo site labels each hall. */
export const hallLabels: Record<string, { number: number; short: string }> = {
  [stadiumHallParams.id]: { number: 1, short: 'Stadium' },
  [premiumHallParams.id]: { number: 2, short: 'Recliners' },
  [grandHallParams.id]: { number: 3, short: 'Grand' },
};
