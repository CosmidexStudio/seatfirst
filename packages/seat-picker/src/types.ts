/**
 * Hall data model for the Seatfirst seat picker.
 *
 * Units are meters, angles radians.
 * Origin: center of the front wall (the screen wall) at floor level.
 * +Z points from the screen toward the back of the hall. +Y is up.
 * Seen from a seat facing the screen, -X is the viewer's left and +X their right.
 *
 * This schema is what a future theater editor will produce, so keep it plain
 * JSON: no class instances, no functions.
 */

export type Vec3 = [number, number, number];

export type SeatType = 'standard' | 'recliner' | 'couch' | 'wheelchair' | 'companion';
export type SeatStatus = 'available' | 'booked' | 'held' | 'blocked';

export interface Seat {
  /** Row label + seat number, e.g. "F12". Unique within a hall. */
  id: string;
  row: string;
  /** 1-based. Generated halls count from the viewer's left (-X); imported halls keep the cinema's own numbers. */
  number: number;
  /** Seat base center, on the floor of its riser. */
  position: Vec3;
  /** Radians around +Y. 0 faces the screen (-Z); positive turns toward -X, following the row curve. */
  rotationY: number;
  type: SeatType;
  status: SeatStatus;
  price: number;
}

export type ScreenFormat = 'standard' | 'imax' | 'premium';

export interface Screen {
  /** Chord width (straight-line edge to edge). */
  width: number;
  height: number;
  /** Height of the screen's bottom edge above the main floor. */
  bottomY: number;
  /** Distance of the screen surface (at its center) from the front wall. */
  z: number;
  /** Omit for a flat screen. The center of curvature sits on the center line at z + curveRadius, so the edges curve toward the audience. */
  curveRadius?: number;
  format: ScreenFormat;
}

export interface Riser {
  rowLabel: string;
  /** Z of the riser's front edge (screen side) on the center line. */
  z: number;
  /** Height of the riser's floor above the main floor. */
  floorY: number;
  /** Front-to-back depth of the riser on the center line. */
  depth: number;
  /**
   * Radius of the riser's front edge when rows are curved. The center of
   * curvature is on the center line at z - curveRadius. Omit for straight rows.
   */
  curveRadius?: number;
}

export type SpeakerChannel = 'L' | 'C' | 'R' | 'Ls' | 'Rs' | 'Lrs' | 'Rrs' | 'top';

export interface Speaker {
  id: string;
  channel: SpeakerChannel;
  position: Vec3;
}

export type ObstructionKind = 'pillar' | 'railing' | 'booth';

export interface Obstruction {
  kind: ObstructionKind;
  /** Center of the box. */
  position: Vec3;
  /** Full box size [x, y, z]. */
  size: Vec3;
}

export interface Exit {
  /** Center of the door opening at its floor level, on the wall. */
  position: Vec3;
  label: string;
  /** People come in here. Left out where the cinema hasn’t said. */
  entrance?: boolean;
}

export interface Aisle {
  /** Center line of the aisle. */
  x: number;
  width: number;
}

export interface Room {
  width: number;
  depth: number;
  height: number;
}

export interface Hall {
  id: string;
  name: string;
  theaterName: string;
  room: Room;
  screen: Screen;
  risers: Riser[];
  speakers: Speaker[];
  obstructions: Obstruction[];
  exits: Exit[];
  aisles: Aisle[];
  seats: Seat[];
}
