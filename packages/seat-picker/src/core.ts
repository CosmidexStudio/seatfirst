/**
 * Framework-free core of the seat picker: types, layout generator and geometry.
 * Safe to import without pulling in React or three.js.
 */
export type * from './types';
export { generateHall, rowLabel } from './layout/generateHall';
export type {
  AccessibleSpace,
  CrossAisleSpec,
  HallParams,
  PillarSpec,
  PriceSpec,
  RowSeatType,
  RowTypeRange,
  SpeakerLayout,
} from './layout/generateHall';
export { SEAT_DIMENSIONS, floorYAt, riserBackZAt, riserFrontZAt, screenZAt } from './layout/geometry';
export { createRng, hashString } from './layout/random';
export { scoreHall, scoreSeat, createScoringContext, SCORE_WEIGHTS, SCREEN_SAMPLES } from './scoring/score';
export type { SeatScore, ScoringContext } from './scoring/score';
export { seatFacts } from './pov/seatFacts';
export type { SeatFacts } from './pov/seatFacts';
export { seatTraits, traitsLine } from './selection/traits';
export type { SeatTraits } from './selection/traits';
export { eyePosition, seatForward, EYE_HEIGHT } from './scoring/eye';
export type { ViewerHeight } from './scoring/eye';
export { hallRows, areNeighbors, isAccessible } from './selection/rows';
export type { SeatRow } from './selection/rows';
export { findBestSeats } from './selection/bestSeats';
export type { SeatBlock } from './selection/bestSeats';
export { neighborSeat, seatLabel, seatTypeText } from './selection/navigation';
export type { SeatDirection } from './selection/navigation';
// Importing halls: seat plans (text grid, CSV, JSON) and CAD floor plans (DXF) become an
// editable draft, which `buildHallFromDraft` turns into a full Hall.
export { parseTextPlan, parseCsvPlan, parseJsonPlan, plansFromRecords, validateHall, TEXT_LEGEND, PLAN_LIMITS } from './layout/seatPlan';
export type { SeatPlan, PlanSeat, PlanIssue, ParsedPlan, RecordOptions } from './layout/seatPlan';
export { draftFromPlan, placeRow } from './layout/gridDraft';
export type { GridOptions } from './layout/gridDraft';
export { buildHallFromDraft, crowdedRows, draftFromHall, draftRows, draftScreen, fitRowCurve, fixNumbers, groupIntoRows, labelRows, spaceDraft } from './layout/hallDraft';
export type { DraftPillar, DraftSeat, DraftSettings, HallDraft } from './layout/hallDraft';
export { analyzeDxf, draftFromDxf, parseDxf, typeFromName } from './layout/dxf';
export type { DxfAnalysis, DxfBlockSummary, DxfDrawing, DxfImportChoice, ScreenSide } from './layout/dxf';
export { stopPresence } from './tour/tourMath';
export type { TourStop } from './tour/tourMath';
export { screenFrame, screenSeat } from './tour/frame';
export type { ScreenFrame } from './tour/frame';
// Finding your seat: the way there from a door, on foot.
export { hallDoors, seatGroups, wayTo } from './way/way';
export type { AisleName, Door, Turn, Way, WayLeg, WayOptions } from './way/way';
