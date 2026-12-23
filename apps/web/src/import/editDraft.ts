import { draftRows, rowLabel, type DraftSeat, type HallDraft, type SeatStatus, type SeatType } from '@seatfirst/seat-picker/core';

/*
 * Edits to a hall draft, as pure functions: each returns a new draft. Seats
 * are picked by their index in `draft.seats`.
 */

const round = (v: number) => Math.round(v * 1000) / 1000;

function mapSelected(draft: HallDraft, picked: ReadonlySet<number>, change: (s: DraftSeat) => DraftSeat): HallDraft {
  return { ...draft, seats: draft.seats.map((s, i) => (picked.has(i) ? change(s) : s)) };
}

export const setType = (draft: HallDraft, picked: ReadonlySet<number>, type: SeatType) => mapSelected(draft, picked, (s) => ({ ...s, type }));

export const setStatus = (draft: HallDraft, picked: ReadonlySet<number>, status: SeatStatus) =>
  mapSelected(draft, picked, (s) => ({ ...s, status }));

export function removeSeats(draft: HallDraft, picked: ReadonlySet<number>): HallDraft {
  const seats = draft.seats.filter((_, i) => !picked.has(i));
  const rows = new Set(seats.map((s) => s.row));
  return { ...draft, seats, walkwaysBefore: draft.walkwaysBefore.filter((r) => rows.has(r)) };
}

/** Move seats by dx, dz meters. Moved seats lose a stored rotation, so it follows the row's curve again. */
export const moveSeats = (draft: HallDraft, picked: ReadonlySet<number>, dx: number, dz: number) =>
  mapSelected(draft, picked, (s) => ({ ...s, x: round(s.x + dx), z: round(s.z + dz) }));

/**
 * In a hall whose numbers are fixed: give the seats without one the next in
 * their row that no seat has ever had.
 */
function numberNew(draft: HallDraft): HallDraft {
  if (!draft.fixedNumbers) return draft;
  const fixedNumbers = { ...draft.fixedNumbers };
  const seats = draft.seats.map((s) => {
    if (s.number !== undefined) return s;
    const number = (fixedNumbers[s.row] ?? 0) + 1;
    fixedNumbers[s.row] = number;
    return { ...s, number };
  });
  return { ...draft, seats, fixedNumbers };
}

/**
 * Put seats in a row (a new one, or another that exists). Their numbers are
 * cleared, so they are counted along the row again; or, where numbers are
 * fixed, they get new ones and every other seat keeps its own.
 */
export function setRow(draft: HallDraft, picked: ReadonlySet<number>, label: string): HallDraft {
  const clean = label.trim().toUpperCase();
  if (!clean) return draft;
  const moved = new Set([...picked].map((i) => draft.seats[i]?.row));
  const next = mapSelected(draft, picked, (s) => ({ ...s, row: clean, number: undefined }));
  // A row renamed as a whole keeps its walkway.
  const emptied = [...moved].filter((r) => r && !next.seats.some((s) => s.row === r)) as string[];
  const walkwaysBefore = next.walkwaysBefore.map((r) => (emptied.includes(r) ? clean : r)).filter((r, i, all) => all.indexOf(r) === i);
  if (draft.fixedNumbers) return numberNew({ ...next, walkwaysBefore });
  // Seats that stay in their row keep numbers that may now skip; recount those rows too.
  const recount = new Set([...moved].filter(Boolean) as string[]);
  return {
    ...next,
    walkwaysBefore,
    seats: next.seats.map((s) => (recount.has(s.row) ? { ...s, number: undefined } : s)),
  };
}

export function toggleWalkway(draft: HallDraft, row: string): HallDraft {
  const has = draft.walkwaysBefore.includes(row);
  return { ...draft, walkwaysBefore: has ? draft.walkwaysBefore.filter((r) => r !== row) : [...draft.walkwaysBefore, row] };
}

/** Indices of every seat in the rows of the given seats. */
export function rowsOf(draft: HallDraft, picked: ReadonlySet<number>): Set<number> {
  const rows = new Set([...picked].map((i) => draft.seats[i]?.row));
  return new Set(draft.seats.flatMap((s, i) => (rows.has(s.row) ? [i] : [])));
}

/** Undo history: past drafts, the present one, and undone ones. */
export interface History {
  past: HallDraft[];
  present: HallDraft;
  future: HallDraft[];
}

const LIMIT = 80;

export const startHistory = (present: HallDraft): History => ({ past: [], present, future: [] });

export function commit(h: History, next: HallDraft): History {
  if (next === h.present) return h;
  return { past: [...h.past, h.present].slice(-LIMIT), present: next, future: [] };
}

export function undo(h: History): History {
  const prev = h.past[h.past.length - 1];
  return prev ? { past: h.past.slice(0, -1), present: prev, future: [h.present, ...h.future] } : h;
}

export function redo(h: History): History {
  const [next, ...rest] = h.future;
  return next ? { past: [...h.past, h.present], present: next, future: rest } : h;
}

/* ------------------------------------------------------------ adding seats */

/** A row label not used yet. */
function freeLabel(draft: HallDraft): string {
  // Nor one that is printed on tickets.
  const used = new Set([...draft.seats.map((s) => s.row), ...Object.keys(draft.fixedNumbers ?? {})]);
  let i = 0;
  while (used.has(rowLabel(i))) i++;
  return rowLabel(i);
}

/** Add a seat at x, z: in the row it lines up with, or a new row. */
export function addSeat(draft: HallDraft, x: number, z: number, type: SeatType): HallDraft {
  const rows = new Map<string, number[]>();
  for (const s of draft.seats) rows.set(s.row, [...(rows.get(s.row) ?? []), s.z]);
  let row: string | null = null;
  let best = 0.45;
  for (const [label, zs] of rows) {
    const d = Math.abs(zs.reduce((a, b) => a + b, 0) / zs.length - z);
    if (d < best) {
      best = d;
      row = label;
    }
  }
  const seat: DraftSeat = { x: round(x), z: round(z), row: row ?? freeLabel(draft), type, status: 'available' };
  if (draft.fixedNumbers) return numberNew({ ...draft, seats: [...draft.seats, seat] });
  // Seats of that row are counted again, so the new one gets its place in the numbering.
  const seats = draft.seats.map((s) => (s.row === seat.row ? { ...s, number: undefined } : s));
  return { ...draft, seats: [...seats, seat] };
}

/** Copies of the picked seats, one step to the right (or behind, for a whole row). */
export function duplicateSeats(draft: HallDraft, picked: ReadonlySet<number>): { draft: HallDraft; added: Set<number> } {
  const list = [...picked].map((i) => draft.seats[i]!).filter(Boolean);
  if (list.length === 0) return { draft, added: new Set() };
  const rows = new Set(list.map((s) => s.row));
  const wholeRows = [...rows].every((r) => draft.seats.filter((s) => s.row === r).length === list.filter((s) => s.row === r).length);
  const label = freeLabel(draft);
  const xs = list.map((s) => s.x);
  const dx = wholeRows ? 0 : Math.max(...xs) - Math.min(...xs) + 0.6;
  const dz = wholeRows ? Math.max(1, ...list.map((s) => (s.type === 'standard' || s.type === 'companion' ? 1 : 1.6))) : 0;
  const copies = list.map((s) => ({
    ...s,
    x: round(s.x + dx),
    z: round(s.z + dz),
    number: undefined,
    status: 'available' as const,
    row: wholeRows && rows.size === 1 ? label : s.row,
  }));
  const start = draft.seats.length;
  return {
    draft: numberNew({ ...draft, seats: [...draft.seats, ...copies] }),
    added: new Set(copies.map((_, k) => start + k)),
  };
}

export function addPillar(draft: HallDraft, x: number, z: number): HallDraft {
  return { ...draft, pillars: [...draft.pillars, { x: round(x), z: round(z), width: 0.6, depth: 0.6 }] };
}

export function removePillar(draft: HallDraft, index: number): HallDraft {
  return { ...draft, pillars: draft.pillars.filter((_, i) => i !== index) };
}

/** Letter every row again from the screen back: A, B, C… (no I or O). Walkways follow their rows. */
export function reletterRows(draft: HallDraft): HallDraft {
  if (draft.fixedNumbers) return draft;
  const rows = draftRows(draft).map((r) => r.label);
  const next = new Map(rows.map((label, i) => [label, rowLabel(i)]));
  return {
    ...draft,
    seats: draft.seats.map((s) => ({ ...s, row: next.get(s.row) ?? s.row })),
    walkwaysBefore: draft.walkwaysBefore.map((r) => next.get(r) ?? r),
  };
}

/** Forget printed seat numbers, so every row is counted from the numbering side. */
export const recountSeats = (draft: HallDraft): HallDraft =>
  draft.fixedNumbers ? draft : { ...draft, seats: draft.seats.map((s) => ({ ...s, number: undefined })) };

/** Forget stored seat angles, so seats face the way their row curves. */
export const straightenSeats = (draft: HallDraft): HallDraft => ({ ...draft, seats: draft.seats.map((s) => ({ ...s, rotation: undefined })) });
