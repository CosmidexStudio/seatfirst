import {
  analyzeDxf,
  draftFromDxf,
  draftFromHall,
  draftFromPlan,
  parseCsvPlan,
  parseDxf,
  parseJsonPlan,
  parseTextPlan,
  type DraftSettings,
  type DxfAnalysis,
  type DxfDrawing,
  type DxfImportChoice,
  type GridOptions,
  type HallDraft,
  type PlanIssue,
  type RecordOptions,
  type SeatPlan,
} from '@seatfirst/seat-picker/core';

/*
 * Where a draft comes from, and the choices that shape it. Changing a choice
 * reads the source again into a new draft.
 */

export type PlanFormat = 'text' | 'csv' | 'json';

export type ImportSource =
  | { kind: 'dxf'; fileName: string; drawing: DxfDrawing; analysis: DxfAnalysis; choice: DxfImportChoice }
  | { kind: 'plan'; fileName?: string; format: PlanFormat; text: string; records: RecordOptions; grid: GridOptions }
  /** A saved or downloaded Seatfirst hall: nothing to read again. */
  | { kind: 'hall'; fileName?: string };

export interface SourceResult {
  draft: HallDraft | null;
  issues: PlanIssue[];
  plan?: SeatPlan;
}

/** Meters per drawing unit, for the units menu. */
export const DXF_UNITS = [
  { scale: 0.001, label: 'Millimeters' },
  { scale: 0.01, label: 'Centimeters' },
  { scale: 1, label: 'Meters' },
  { scale: 0.0254, label: 'Inches' },
  { scale: 0.3048, label: 'Feet' },
];

export const TEXT_SAMPLE = `SCREEN

A: WC..SSSSSSSSSS..CW
B: SSSS..SSSSSSSSSS..SSSS
C: SSSS..SSSSSSSSSS..SSSS
D: SSSS..SSSSssSSSS..SSSS
E: SSSS..SSSSssSSSS..SSSS
------------------------
F: SSSS..SSSSSSSSSS..SSSS
G: SSSS..SSSSSSSSSS..SSSS
H: RRRR..RRRRRRRR..RRRR
J: LLLL..LLLLLLLL..LLLL`;

export function sourceDraft(source: ImportSource): SourceResult {
  if (source.kind === 'dxf') {
    if (source.choice.seatBlocks.length === 0) {
      return { draft: null, issues: [{ severity: 'error', message: 'Pick the blocks that are seats.' }] };
    }
    const { draft, warnings } = draftFromDxf(source.drawing, source.choice);
    const issues: PlanIssue[] = warnings.map((message) => ({ severity: 'warning', message }));
    if (draft.seats.length === 0) issues.unshift({ severity: 'error', message: 'No seats found in the blocks picked.' });
    return { draft: draft.seats.length ? draft : null, issues };
  }
  if (source.kind === 'plan') {
    const parsed =
      source.format === 'csv'
        ? parseCsvPlan(source.text, source.records)
        : source.format === 'json'
          ? parseJsonPlan(source.text, source.records)
          : parseTextPlan(source.text);
    if (parsed.kind === 'failed') return { draft: null, issues: parsed.issues };
    if (parsed.kind === 'hall') return { draft: draftFromHall(parsed.hall).draft, issues: parsed.issues };
    return { draft: draftFromPlan(parsed.plan, source.grid), issues: parsed.issues, plan: parsed.plan };
  }
  return { draft: null, issues: [] };
}

export type Opened =
  | { source: ImportSource; draft: HallDraft; settings?: DraftSettings; issues: PlanIssue[] }
  | { error: string };

/** Read a file the user picked: a CAD drawing, a seat list, or a Seatfirst hall. */
export function openFile(fileName: string, text: string): Opened {
  const ext = fileName.toLowerCase().split('.').pop() ?? '';
  if (ext === 'dwg') {
    return { error: 'DWG files can’t be read in the browser. In your CAD program, save the plan as DXF (any version) and open that.' };
  }
  if (ext === 'dxf' || /^\s*0\s*\r?\n\s*SECTION/.test(text)) {
    let drawing: DxfDrawing;
    try {
      drawing = parseDxf(text);
    } catch (e) {
      return { error: (e as Error).message };
    }
    if (drawing.inserts.length === 0) {
      return {
        error:
          'This drawing has no blocks, so its seats can’t be told apart from other lines. Seats need to be drawn as block references (INSERT), as most CAD seat libraries do.',
      };
    }
    const analysis = analyzeDxf(drawing);
    const choice: DxfImportChoice = {
      seatBlocks: analysis.blocks.filter((b) => b.likelySeat).map((b) => ({ name: b.name, type: b.type })),
      screenSide: analysis.screenSide,
      scale: analysis.scale,
      screen: analysis.screen,
    };
    const source: ImportSource = { kind: 'dxf', fileName, drawing, analysis, choice };
    const result = sourceDraft(source);
    return { source, draft: result.draft ?? { seats: [], pillars: [], walkwaysBefore: [] }, issues: result.issues };
  }
  const format: PlanFormat = ext === 'json' || /^\s*[[{]/.test(text) ? 'json' : ext === 'csv' || ext === 'tsv' ? 'csv' : 'text';
  if (format === 'json') {
    const parsed = parseJsonPlan(text);
    if (parsed.kind === 'hall') {
      const { draft, settings } = draftFromHall(parsed.hall);
      return { source: { kind: 'hall', fileName }, draft, settings, issues: parsed.issues };
    }
  }
  const source: ImportSource = { kind: 'plan', fileName: fileName === 'New hall' ? undefined : fileName, format, text, records: {}, grid: {} };
  const result = sourceDraft(source);
  if (!result.draft) return { error: result.issues.map((i) => i.message).join(' ') || 'No seats found in this file.' };
  return { source, draft: result.draft, issues: result.issues };
}
