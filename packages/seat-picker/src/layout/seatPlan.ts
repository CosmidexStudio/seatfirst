import type { Hall, SeatStatus, SeatType } from '../types';

/*
 * Seat plans: the layout a cinema's ticketing system already has. A plan is
 * rows of seats on a grid (with empty columns for aisles), a type per seat
 * and, optionally, who has booked what. Three ways in:
 *
 *  - a text grid, typed or copied from a seat map (`parseTextPlan`)
 *  - a CSV export, one line per seat (`parseCsvPlan`)
 *  - JSON: the same seat records, or a complete Seatfirst hall (`parseJsonPlan`)
 *
 * `buildHallFromPlan` (planToHall.ts) then adds the physical hall around it.
 */

export interface PlanSeat {
  /** Row label as printed on the ticket. */
  row: string;
  /** Grid column, left to right as seen facing the screen. May be fractional. */
  column: number;
  /** Printed seat number. Missing: counted from the left within the row. */
  number?: number;
  type: SeatType;
  status?: SeatStatus;
  price?: number;
}

export interface SeatPlan {
  /** Row labels, front (screen) to back. */
  rows: string[];
  seats: PlanSeat[];
  /** Rows that have a walkway (cross aisle) in front of them. */
  walkwaysBefore: string[];
  /** Pillars, standing in a grid cell of a row. */
  pillars: { row: string; column: number }[];
}

export interface PlanIssue {
  severity: 'error' | 'warning';
  message: string;
  /** 1-based line in the source, when the issue belongs to one. */
  line?: number;
}

export type ParsedPlan =
  | { kind: 'plan'; plan: SeatPlan; issues: PlanIssue[] }
  | { kind: 'hall'; hall: Hall; issues: PlanIssue[] }
  | { kind: 'failed'; issues: PlanIssue[] };

/** Limits that keep an imported hall something a browser can draw smoothly. */
export const PLAN_LIMITS = { rows: 60, seatsPerRow: 120, seats: 2000 };

/* ------------------------------------------------------------- text grid */

/** What each character of a text plan means. Lowercase seat letters are booked seats. */
export const TEXT_LEGEND: { char: string; meaning: string }[] = [
  { char: 'S', meaning: 'Standard seat' },
  { char: 'R', meaning: 'Recliner' },
  { char: 'L', meaning: 'Loveseat or couch place' },
  { char: 'W', meaning: 'Wheelchair space' },
  { char: 'C', meaning: 'Companion seat (next to a wheelchair space)' },
  { char: 's r l w c', meaning: 'The same, already booked' },
  { char: 'X', meaning: 'Seat not for sale (blocked)' },
  { char: 'P', meaning: 'Pillar' },
  { char: '. or _ or space', meaning: 'Empty column: an aisle or a gap' },
];

const TEXT_SEATS: Record<string, SeatType> = { s: 'standard', r: 'recliner', l: 'couch', w: 'wheelchair', c: 'companion' };
const GAP = new Set(['.', '_', ' ']);

/**
 * A text seat map, one line per row:
 *
 *     SCREEN
 *     A: WC..SSSSSSSS..CW
 *     B: SSS..SSSSSSSS..SSS
 *
 *     C: SSS..SSSSssSS..SSS
 *
 * Row labels end with ":" or "|"; without labels, rows are named A, B, C...
 * from the screen back. A "SCREEN" line says which end the screen is at (the
 * top, if there is none). A blank line between rows is a walkway. Characters
 * are placed by their position on the line, so line them up in a fixed-width
 * font: what you see is the hall's shape.
 */
export function parseTextPlan(text: string): ParsedPlan {
  const issues: PlanIssue[] = [];
  const lines = text.replace(/\t/g, '    ').split(/\r?\n/);
  interface Line {
    line: number;
    label: string | null;
    cells: { column: number; char: string }[];
    walkwayBefore: boolean;
  }
  const rows: Line[] = [];
  let screenAt: 'top' | 'bottom' | null = null;
  let pendingWalkway = false;

  lines.forEach((raw, i) => {
    const line = i + 1;
    const text = raw.replace(/\s+$/, '');
    if (text.trim().startsWith('//')) return;
    if (/^[\s\-=_.]*$/.test(text)) {
      if (rows.length > 0) pendingWalkway = true;
      return;
    }
    if (/screen/i.test(text)) {
      screenAt = rows.length === 0 ? 'top' : 'bottom';
      pendingWalkway = false;
      return;
    }
    const labelled = /^\s*([A-Za-z0-9]{1,4})\s*[:|]/.exec(text);
    const label = labelled ? labelled[1]!.toUpperCase() : null;
    const start = labelled ? labelled[0].length : 0;
    const cells: Line['cells'] = [];
    for (let c = start; c < text.length; c++) {
      const char = text[c]!;
      if (GAP.has(char)) continue;
      if (!/[srlwcxpSRLWCXP]/.test(char)) {
        issues.push({ severity: 'error', line, message: `"${char}" at position ${c + 1} isn't a seat, gap or pillar.` });
        continue;
      }
      cells.push({ column: c, char });
    }
    if (cells.length === 0) {
      issues.push({ severity: 'warning', line, message: 'This row has no seats; it was skipped.' });
      return;
    }
    rows.push({ line, label, cells, walkwayBefore: pendingWalkway });
    pendingWalkway = false;
  });

  if (rows.length === 0) return { kind: 'failed', issues: [...issues, { severity: 'error', message: 'No rows of seats found.' }] };
  if (screenAt === null) {
    issues.push({ severity: 'warning', message: 'No SCREEN line: the first line is taken as the row nearest the screen.' });
  }
  // Front to back. A walkway belongs between two rows, so it moves with the reversal.
  let ordered = rows;
  if (screenAt === 'bottom') {
    ordered = [...rows].reverse().map((r, k, all) => ({ ...r, walkwayBefore: k > 0 && all[k - 1]!.walkwayBefore }));
  }

  const labelledCount = ordered.filter((r) => r.label).length;
  if (labelledCount > 0 && labelledCount < ordered.length) {
    issues.push({ severity: 'warning', message: 'Some rows have labels and some do not: unlabelled rows were named in order.' });
  }
  const used = new Set(ordered.map((r) => r.label).filter(Boolean) as string[]);
  const auto = autoLabels(used);
  const plan: SeatPlan = { rows: [], seats: [], walkwaysBefore: [], pillars: [] };
  for (const row of ordered) {
    const label = row.label ?? auto();
    if (plan.rows.includes(label)) {
      issues.push({ severity: 'error', line: row.line, message: `Row ${label} appears twice.` });
      continue;
    }
    plan.rows.push(label);
    if (row.walkwayBefore) plan.walkwaysBefore.push(label);
    for (const { column, char } of row.cells) {
      const lower = char.toLowerCase();
      if (lower === 'p') plan.pillars.push({ row: label, column });
      else if (lower === 'x') plan.seats.push({ row: label, column, type: 'standard', status: 'blocked' });
      else
        plan.seats.push({
          row: label,
          column,
          type: TEXT_SEATS[lower]!,
          status: char === lower ? 'booked' : 'available',
        });
    }
  }
  return finish(plan, issues);
}

/** Row labels A, B, C... (skipping I and O and any already used). */
function autoLabels(used: Set<string>) {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let n = 0;
  return () => {
    for (;;) {
      let k = n++;
      let label = '';
      do {
        label = letters[k % letters.length] + label;
        k = Math.floor(k / letters.length) - 1;
      } while (k >= 0);
      if (!used.has(label)) return label;
    }
  };
}

/* ------------------------------------------------------- CSV and records */

/** Column names a CSV or JSON seat list may use, lowercased, spaces and dashes as underscores. */
const FIELDS = {
  row: ['row', 'row_label', 'row_name', 'rowlabel', 'rowname'],
  number: ['seat', 'number', 'seat_number', 'seatnumber', 'seat_no', 'no', 'num'],
  column: ['column', 'col', 'grid_x', 'gridx', 'x', 'position', 'pos'],
  type: ['type', 'seat_type', 'seattype', 'kind', 'category', 'area'],
  status: ['status', 'state', 'availability'],
  price: ['price', 'cost', 'amount'],
  order: ['row_order', 'row_index', 'rowindex', 'row_position', 'y', 'grid_y', 'gridy'],
};

const TYPE_ALIASES: [RegExp, SeatType][] = [
  [/^(wheel|wc$|accessible|disab|handicap|w$)/, 'wheelchair'],
  [/^(companion|carer|care|c$)/, 'companion'],
  [/^(recl|lounger|r$)/, 'recliner'],
  [/(couch|sofa|love|double|daybed|^l$)/, 'couch'],
  [/^(std|standard|regular|normal|seat|classic|economy|s$|)$/, 'standard'],
];

const STATUS_ALIASES: [RegExp, SeatStatus][] = [
  [/^(avail|free|open|empty|a$|0$|$)/, 'available'],
  [/^(book|sold|taken|occupied|reserved|paid|b$|1$)/, 'booked'],
  [/^(held|hold|pending|locked|h$)/, 'held'],
  [/^(block|unavail|broken|killed|disabled|closed|off|x$)/, 'blocked'],
];

export interface RecordOptions {
  /** Whether rows are listed from the screen back (default) or from the back. */
  frontFirst?: boolean;
  /** Which side seat 1 is on, when columns are taken from seat numbers. */
  numberedFrom?: 'left' | 'right';
}

const key = (name: string) => name.trim().toLowerCase().replace(/[\s-]+/g, '_');

/** Seat records (from CSV or JSON) into a plan. Each record is a map of field name to value. */
export function plansFromRecords(records: Record<string, unknown>[], options: RecordOptions = {}, lineOffset = 2): ParsedPlan {
  const issues: PlanIssue[] = [];
  if (records.length === 0) return { kind: 'failed', issues: [{ severity: 'error', message: 'The file has no seats.' }] };
  const names = new Set(records.flatMap((r) => Object.keys(r).map(key)));
  const pick = (field: keyof typeof FIELDS) => FIELDS[field].find((f) => names.has(f));
  const fields = {
    row: pick('row'),
    number: pick('number'),
    column: pick('column'),
    type: pick('type'),
    status: pick('status'),
    price: pick('price'),
    order: pick('order'),
  };
  if (!fields.row) {
    return { kind: 'failed', issues: [{ severity: 'error', message: `No row column. Name it one of: ${FIELDS.row.join(', ')}.` }] };
  }
  if (!fields.column && !fields.number) {
    return {
      kind: 'failed',
      issues: [{ severity: 'error', message: 'Each seat needs a grid column or a seat number to place it in its row.' }],
    };
  }
  if (!fields.column) {
    issues.push({
      severity: 'warning',
      message: 'No grid column: seats are placed by seat number, so aisles inside a row are not shown.',
    });
  }

  const value = (record: Record<string, unknown>, field: string | undefined) => {
    if (!field) return undefined;
    for (const [k, v] of Object.entries(record)) if (key(k) === field) return v;
    return undefined;
  };
  const num = (v: unknown) => (v === undefined || v === null || String(v).trim() === '' ? undefined : Number(String(v).trim()));

  const plan: SeatPlan = { rows: [], seats: [], walkwaysBefore: [], pillars: [] };
  const rowOrder = new Map<string, number>();
  records.forEach((record, i) => {
    const line = i + lineOffset;
    const row = String(value(record, fields.row) ?? '').trim().toUpperCase();
    if (!row) {
      issues.push({ severity: 'warning', line, message: 'No row: this seat was skipped.' });
      return;
    }
    const number = num(value(record, fields.number));
    const column = fields.column ? num(value(record, fields.column)) : number;
    if (column === undefined || !Number.isFinite(column)) {
      issues.push({ severity: 'warning', line, message: `Row ${row}: no usable column or seat number; skipped.` });
      return;
    }
    if (number !== undefined && (!Number.isInteger(number) || number < 0)) {
      issues.push({ severity: 'warning', line, message: `Row ${row}: seat number "${String(value(record, fields.number))}" is not a whole number; it was renumbered.` });
    }
    const typeText = String(value(record, fields.type) ?? '').trim().toLowerCase();
    const type = TYPE_ALIASES.find(([re]) => re.test(typeText))?.[1];
    if (!type) issues.push({ severity: 'warning', line, message: `Unknown seat type "${typeText}": treated as a standard seat.` });
    const statusText = String(value(record, fields.status) ?? '').trim().toLowerCase();
    const status = STATUS_ALIASES.find(([re]) => re.test(statusText))?.[1];
    if (!status) issues.push({ severity: 'warning', line, message: `Unknown status "${statusText}": treated as available.` });
    const price = num(value(record, fields.price));

    if (!rowOrder.has(row)) rowOrder.set(row, num(value(record, fields.order)) ?? rowOrder.size);
    plan.seats.push({
      row,
      column,
      number: number !== undefined && Number.isInteger(number) && number >= 0 ? number : undefined,
      type: type ?? 'standard',
      status: status ?? 'available',
      price: price !== undefined && Number.isFinite(price) && price >= 0 ? price : undefined,
    });
  });

  plan.rows = [...rowOrder.entries()].sort((a, b) => a[1] - b[1]).map(([label]) => label);
  if (options.frontFirst === false) plan.rows.reverse();
  // Seat numbers counted from the right become columns counted from the left.
  if (!fields.column && options.numberedFrom === 'right') {
    for (const s of plan.seats) s.column = -s.column;
  }
  return finish(plan, issues);
}

/** A CSV (comma, semicolon or tab separated) with a header line. */
export function parseCsvPlan(text: string, options: RecordOptions = {}): ParsedPlan {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length < 2) {
    return { kind: 'failed', issues: [{ severity: 'error', message: 'A CSV needs a header line and at least one seat.' }] };
  }
  const header = lines[0]!;
  const delimiter = [',', ';', '\t'].reduce((best, d) => (header.split(d).length > header.split(best).length ? d : best), ',');
  const names = splitCsvLine(header, delimiter);
  const records = lines.slice(1).map((line) => {
    const cells = splitCsvLine(line, delimiter);
    return Object.fromEntries(names.map((n, i) => [n, cells[i] ?? '']));
  });
  return plansFromRecords(records, options);
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) {
      out.push(cell.trim());
      cell = '';
    } else cell += ch;
  }
  out.push(cell.trim());
  return out;
}

/**
 * JSON: a list of seat records (as in a CSV), `{ "seats": [...] }`, or a
 * complete Seatfirst hall (as the import page downloads), used as it is.
 */
export function parseJsonPlan(text: string, options: RecordOptions = {}): ParsedPlan {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { kind: 'failed', issues: [{ severity: 'error', message: `This isn't valid JSON: ${(e as Error).message}` }] };
  }
  if (isHall(data)) {
    const problems = validateHall(data);
    return problems.length > 0
      ? { kind: 'failed', issues: problems.map((message) => ({ severity: 'error', message })) }
      : { kind: 'hall', hall: data, issues: [] };
  }
  const list = Array.isArray(data) ? data : (data as { seats?: unknown })?.seats;
  if (!Array.isArray(list) || list.some((r) => typeof r !== 'object' || r === null)) {
    return {
      kind: 'failed',
      issues: [{ severity: 'error', message: 'Expected a list of seats, { "seats": [...] }, or a Seatfirst hall.' }],
    };
  }
  return plansFromRecords(list as Record<string, unknown>[], options, 1);
}

function isHall(data: unknown): data is Hall {
  const h = data as Partial<Hall> | null;
  return !!h && typeof h === 'object' && !Array.isArray(h) && !!h.room && !!h.screen && Array.isArray(h.risers) && Array.isArray(h.seats);
}

/** Checks that a hall loaded from JSON has what the picker relies on. Returns problems, or none. */
export function validateHall(hall: Hall): string[] {
  const problems: string[] = [];
  const finite = (...v: unknown[]) => v.every((n) => typeof n === 'number' && Number.isFinite(n));
  if (!finite(hall.room.width, hall.room.depth, hall.room.height)) problems.push('The room needs a width, depth and height.');
  if (!finite(hall.screen.width, hall.screen.height, hall.screen.bottomY, hall.screen.z)) problems.push('The screen needs a size and position.');
  if (hall.seats.length === 0) problems.push('The hall has no seats.');
  if (hall.seats.length > PLAN_LIMITS.seats) problems.push(`The hall has more than ${PLAN_LIMITS.seats} seats.`);
  const ids = new Set<string>();
  for (const s of hall.seats) {
    if (!s.id || ids.has(s.id)) {
      problems.push(`Seat "${s.id}" is missing an id or appears twice.`);
      break;
    }
    ids.add(s.id);
    if (!Array.isArray(s.position) || !finite(...s.position, s.rotationY, s.number, s.price)) {
      problems.push(`Seat ${s.id} needs a position, rotation, number and price.`);
      break;
    }
  }
  for (const key of ['speakers', 'obstructions', 'exits', 'aisles'] as const) {
    if (!Array.isArray(hall[key])) problems.push(`The hall needs a list of ${key} (it may be empty).`);
  }
  return problems;
}

/* ---------------------------------------------------------------- checks */

function finish(plan: SeatPlan, issues: PlanIssue[]): ParsedPlan {
  if (plan.seats.length === 0) issues.push({ severity: 'error', message: 'The plan has no seats.' });
  if (plan.rows.length > PLAN_LIMITS.rows) issues.push({ severity: 'error', message: `More than ${PLAN_LIMITS.rows} rows.` });
  if (plan.seats.length > PLAN_LIMITS.seats) issues.push({ severity: 'error', message: `More than ${PLAN_LIMITS.seats} seats.` });

  const byRow = new Map<string, PlanSeat[]>();
  for (const s of plan.seats) byRow.set(s.row, [...(byRow.get(s.row) ?? []), s]);
  for (const [row, seats] of byRow) {
    if (seats.length > PLAN_LIMITS.seatsPerRow) issues.push({ severity: 'error', message: `Row ${row} has more than ${PLAN_LIMITS.seatsPerRow} seats.` });
    const columns = new Set<number>();
    const numbers = new Set<number>();
    for (const s of seats) {
      if (columns.has(s.column)) issues.push({ severity: 'error', message: `Row ${row} has two seats in column ${s.column}.` });
      columns.add(s.column);
      if (s.number !== undefined) {
        if (numbers.has(s.number)) issues.push({ severity: 'error', message: `Row ${row} has two seats numbered ${s.number}.` });
        numbers.add(s.number);
      }
    }
    // Companion seats belong next to a wheelchair space.
    const sorted = [...seats].sort((a, b) => a.column - b.column);
    sorted.forEach((s, i) => {
      if (s.type !== 'companion') return;
      const near = [sorted[i - 1], sorted[i + 1]].some((n) => n?.type === 'wheelchair');
      if (!near) issues.push({ severity: 'warning', message: `Row ${row}: a companion seat has no wheelchair space beside it.` });
    });
  }
  const hasErrors = issues.some((i) => i.severity === 'error');
  return hasErrors ? { kind: 'failed', issues } : { kind: 'plan', plan, issues };
}
