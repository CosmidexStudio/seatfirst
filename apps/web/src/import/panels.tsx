import { useId, type ReactNode } from 'react';
import { fixNumbers, type Door, type DraftSettings, type HallDraft, type PlanIssue, type ScreenSide, type SeatStatus, type SeatType } from '@seatfirst/seat-picker/core';
import type { PlanTool } from './PlanEditor';
import { DXF_UNITS, type ImportSource } from './importSource';
import { SEAT_TYPES } from './seatTypes';
import { doorName } from '../way/words';

/* ------------------------------------------------------------------ parts */

export function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="border-b border-seam px-4 py-4">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-base font-semibold text-screen">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

const inputClass =
  'w-full rounded-md border border-seam bg-auditorium px-2.5 py-1.5 text-sm text-screen placeholder:text-usher/70 focus:border-gold focus:outline-none';
const buttonClass = 'rounded-md border border-seam px-2.5 py-1.5 text-sm whitespace-nowrap text-screen hover:border-usher disabled:opacity-40 pointer-coarse:min-h-11';

interface NumberFieldProps {
  label: string;
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  unit?: string;
  /** Shown when empty: the value used when left to the builder. */
  auto?: string;
  min?: number;
  max?: number;
  step?: number;
  /** What it is, in a few words. */
  hint?: string;
  /** Its name in the practice run. */
  guide?: string;
}

export function NumberField({ label, value, onChange, unit, auto, min, max, step = 0.1, hint, guide }: NumberFieldProps) {
  const id = useId();
  return (
    <div className="grid grid-cols-[1fr_7rem] items-start gap-x-3">
      <div>
        <label htmlFor={id} className="block py-1.5 text-sm leading-5 text-screen">
          {label}
        </label>
        {hint && (
          <p id={`${id}-hint`} className="-mt-1 text-xs leading-relaxed text-usher">
            {hint}
          </p>
        )}
      </div>
      <div className="relative">
        <input
          id={id}
          data-guide={guide}
          type="number"
          inputMode="decimal"
          className={`${inputClass} pr-7 tabular-nums`}
          value={value ?? ''}
          placeholder={auto ?? 'Auto'}
          min={min}
          max={max}
          step={step}
          aria-describedby={hint ? `${id}-hint` : undefined}
          onChange={(e) => {
            const v = e.target.value === '' ? undefined : Number(e.target.value);
            if (v === undefined || Number.isFinite(v)) onChange(v);
          }}
        />
        {unit && <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-xs text-usher">{unit}</span>}
      </div>
    </div>
  );
}

function Check({ label, checked, onChange, guide }: { label: string; checked: boolean; onChange: (v: boolean) => void; guide?: string }) {
  return (
    <label data-guide={guide} className="flex items-center gap-2 text-sm text-usher">
      <input type="checkbox" className="size-4 accent-gold" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string; color?: string }[];
  value: T | null;
  onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1">
      {options.map((o) => (
        <button
          key={o.value}
          data-guide={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-sm pointer-coarse:min-h-11 ${
            value === o.value ? 'border-gold/70 bg-gold/10 text-screen' : 'border-seam text-usher hover:border-usher hover:text-screen'
          }`}
        >
          {o.color && <span className="size-2.5 rounded-sm" style={{ background: o.color }} aria-hidden="true" />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A question a step asks, with what answers it. */
function Question({ title, text, children }: { title: string; text?: ReactNode; children: ReactNode }) {
  return (
    <div className="mt-5 first:mt-0">
      <h3 className="text-sm font-semibold text-screen">{title}</h3>
      {text && <p className="mt-1 text-xs leading-relaxed text-usher">{text}</p>}
      <div className="mt-2.5">{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------ 1. the plan */

const SIDES: { value: ScreenSide; label: string }[] = [
  { value: 'top', label: 'Top' },
  { value: 'bottom', label: 'Bottom' },
  { value: 'left', label: 'Left' },
  { value: 'right', label: 'Right' },
];

const SCREEN_FROM = {
  layer: 'We found it on the drawing’s screen layer.',
  label: 'We found it next to the word “Screen”.',
  rows: 'We worked it out from the rows, which get narrower toward the screen.',
  default: 'The drawing doesn’t say, so please check this one.',
};

const LETTERS: [string, string][] = [
  ['S', 'Standard'],
  ['R', 'Recliner'],
  ['L', 'Couch'],
  ['W', 'Wheelchair space'],
  ['C', 'Companion seat'],
  ['X', 'Not for sale'],
  ['P', 'Pillar'],
  ['.', 'Gap or aisle'],
];

interface SourcePanelProps {
  source: ImportSource;
  onChange: (next: ImportSource) => void;
  draft: HallDraft;
  /** The seats have been changed by hand since the plan was read. */
  edited: boolean;
  /** The hall has films in it, so its plan can't be read again. */
  fixedNumbers: boolean;
}

/** What was read from the plan, and what to change if it was read wrong. */
export function SourcePanel({ source, onChange, draft, edited, fixedNumbers }: SourcePanelProps) {
  if (source.kind === 'hall' || fixedNumbers) {
    return (
      <Section title="This hall is already in">
        <p className="text-sm text-usher">
          {source.kind === 'hall' && source.fileName ? `It came from ${source.fileName}. ` : ''}
          Go on to the seats to change it. To start again from another drawing or list, go back and import that as a new hall.
        </p>
      </Section>
    );
  }

  return (
    <>
      {edited && (
        <p className="border-b border-seam bg-projector/10 px-4 py-3 text-sm text-screen">
          You’ve changed seats by hand. Changing anything here reads the plan again and replaces those changes. Undo brings them back.
        </p>
      )}
      {source.kind === 'dxf' ? <DrawingPanel source={source} onChange={onChange} draft={draft} /> : <SeatPlanPanel source={source} onChange={onChange} />}
    </>
  );
}

type Drawing = Extract<ImportSource, { kind: 'dxf' }>;

function DrawingPanel({ source, onChange, draft }: { source: Drawing; onChange: (next: ImportSource) => void; draft: HallDraft }) {
  const { analysis, choice } = source;
  const ratio = choice.scale / analysis.scale;
  const picked = new Map(choice.seatBlocks.map((b) => [b.name, b.type]));
  const setBlocks = (seatBlocks: { name: string; type: SeatType }[]) => onChange({ ...source, choice: { ...choice, seatBlocks } });
  const span = (values: number[]) => (values.length ? Math.max(...values) - Math.min(...values) : 0).toFixed(1);
  return (
    <Section title="Does something look wrong?">
      <Question
        title="Seats missing, or things that aren’t seats?"
        text="Your drawing is made of shapes, under the names your CAD program gave them. Tick the ones that are seats."
      >
        <ul className="max-h-56 space-y-1 overflow-y-auto pr-1">
          {analysis.blocks.map((b) => {
            const type = picked.get(b.name);
            return (
              <li key={b.name} className="grid grid-cols-[auto_1fr_auto] items-center gap-2 rounded-md px-1 py-0.5 hover:bg-seam/30">
                <input
                  type="checkbox"
                  className="size-4 accent-gold"
                  aria-label={`Use ${b.name} as seats`}
                  checked={type !== undefined}
                  onChange={(e) =>
                    setBlocks(e.target.checked ? [...choice.seatBlocks, { name: b.name, type: b.type }] : choice.seatBlocks.filter((s) => s.name !== b.name))
                  }
                />
                <span className="min-w-0 text-sm">
                  <span className="block truncate text-screen" title={b.name}>
                    {b.name}
                  </span>
                  <span className="text-xs text-usher tabular-nums">
                    {b.count} drawn, {(b.size[0] * ratio).toFixed(2)} × {(b.size[1] * ratio).toFixed(2)} m
                  </span>
                </span>
                {type !== undefined && (
                  <select
                    aria-label={`Seat type for ${b.name}`}
                    className="rounded-md border border-seam bg-auditorium px-1.5 py-1 text-xs text-screen"
                    value={type}
                    onChange={(e) => setBlocks(choice.seatBlocks.map((s) => (s.name === b.name ? { ...s, type: e.target.value as SeatType } : s)))}
                  >
                    {SEAT_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                )}
              </li>
            );
          })}
        </ul>
      </Question>

      <Question
        title="Seats facing the wrong way?"
        text={<>Say which edge of the drawing the screen is on. {choice.screenSide === analysis.screenSide ? SCREEN_FROM[analysis.screenFrom] : 'You set this.'}</>}
      >
        <Segmented
          label="Edge of the drawing the screen is on"
          options={SIDES}
          value={choice.screenSide}
          onChange={(screenSide) => onChange({ ...source, choice: { ...choice, screenSide } })}
        />
      </Question>

      <Question
        title="Hall far too big or too small?"
        text={`The seats now fill ${span(draft.seats.map((s) => s.x))} by ${span(draft.seats.map((s) => s.z))} meters. If that can’t be right, the drawing uses another unit.`}
      >
        <select
          aria-label="Unit the drawing uses"
          className={inputClass}
          value={DXF_UNITS.some((u) => u.scale === choice.scale) ? choice.scale : ''}
          onChange={(e) => onChange({ ...source, choice: { ...choice, scale: Number(e.target.value) } })}
        >
          {!DXF_UNITS.some((u) => u.scale === choice.scale) && <option value="">Custom</option>}
          {DXF_UNITS.map((u) => (
            <option key={u.scale} value={u.scale}>
              {u.label}
            </option>
          ))}
        </select>
      </Question>
    </Section>
  );
}

type Typed = Extract<ImportSource, { kind: 'plan' }>;

function SeatPlanPanel({ source, onChange }: { source: Typed; onChange: (next: ImportSource) => void }) {
  const { grid, records } = source;
  const setGrid = (patch: Partial<Typed['grid']>) => onChange({ ...source, grid: { ...grid, ...patch } });
  return (
    <>
      {source.format === 'text' ? (
        <Section title="Type your rows">
          <label htmlFor="plan-text" className="mb-2 block text-xs leading-relaxed text-usher">
            One line for each row and one letter for each seat. This is an example: change it to match your hall, and the plan follows as you type.
          </label>
          <textarea
            id="plan-text"
            spellCheck={false}
            rows={13}
            className={`${inputClass} font-mono text-xs leading-relaxed whitespace-pre`}
            value={source.text}
            onChange={(e) => onChange({ ...source, text: e.target.value })}
          />
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
            {LETTERS.map(([letter, meaning]) => (
              <div key={letter} className="flex gap-2">
                <dt className="w-3 text-center font-mono font-semibold text-screen">{letter}</dt>
                <dd className="text-usher">{meaning}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-xs leading-relaxed text-usher">A line of dashes, or an empty line, is a walkway across the hall. SCREEN goes at the end where the screen is.</p>
        </Section>
      ) : (
        <Section title="Does something look wrong?">
          <div className="space-y-3">
            <Check
              label="My list starts with the back row"
              checked={records.frontFirst === false}
              onChange={(v) => onChange({ ...source, records: { ...records, frontFirst: !v } })}
            />
            <Check
              label="Seat 1 is on the right, facing the screen"
              checked={records.numberedFrom === 'right'}
              onChange={(v) => onChange({ ...source, records: { ...records, numberedFrom: v ? 'right' : 'left' } })}
            />
          </div>
        </Section>
      )}
      <Section title="Spacing">
        <p className="mb-3 text-xs leading-relaxed text-usher">A seat list has no measurements. The grey numbers are usual ones; type over any you know.</p>
        <div className="space-y-3">
          <NumberField label="Seat to seat" hint="Middle of one seat to the middle of the next." unit="m" auto="0.6" min={0.45} max={1.2} step={0.01} value={grid.columnWidth} onChange={(columnWidth) => setGrid({ columnWidth })} />
          <NumberField label="Row to row" hint="From one row to the row behind it." unit="m" auto="1.0" min={0.8} max={2.5} step={0.05} value={grid.rowSpacing} onChange={(rowSpacing) => setGrid({ rowSpacing })} />
          <NumberField label="Walkway" hint="Extra floor where people cross the hall." unit="m" auto="1.3" min={0.6} max={4} step={0.1} value={grid.walkwayDepth} onChange={(walkwayDepth) => setGrid({ walkwayDepth })} />
          <Check label="The rows curve around the screen" checked={grid.curvedRows === true} onChange={(curvedRows) => setGrid({ curvedRows })} />
        </div>
      </Section>
    </>
  );
}

/* ----------------------------------------------------------- 2. the seats */

const TOOLS: { value: PlanTool; label: string; title?: string; how: string[] }[] = [
  {
    value: 'select',
    label: 'Select',
    title: 'Select (V)',
    how: ['Click or tap a seat to select it.', 'Drag a box around several seats.', 'Double-click a seat for its whole row.', 'Then change their type, move them or delete them here.'],
  },
  { value: 'seat', label: 'Add seats', title: 'Add seats (N)', how: ['Click or tap the plan where the new seat goes. It joins the row it lines up with, or starts a new one.'] },
  { value: 'pillar', label: 'Pillars', how: ['Click or tap where a pillar stands, so the 3D view shows what it hides. Click a pillar to take it away.'] },
  { value: 'look', label: 'Move plan', how: ['Drag to move around the plan. Zoom with + and −, or by scrolling.'] },
];

interface ToolPanelProps {
  tool: PlanTool;
  onTool: (tool: PlanTool) => void;
  addType: SeatType;
  onAddType: (type: SeatType) => void;
}

export function ToolPanel({ tool, onTool, addType, onAddType }: ToolPanelProps) {
  const how = TOOLS.find((t) => t.value === tool)!.how;
  return (
    <Section title="On the plan">
      <div role="group" aria-label="What a click on the plan does" className="grid grid-cols-2 gap-1">
        {TOOLS.map((t) => (
          <button
            key={t.value}
            type="button"
            title={t.title}
            aria-pressed={tool === t.value}
            onClick={() => onTool(t.value)}
            className={`rounded-md border px-2.5 py-2 text-sm pointer-coarse:min-h-11 ${
              tool === t.value ? 'border-gold/70 bg-gold/10 text-screen' : 'border-seam text-usher hover:border-usher hover:text-screen'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tool === 'seat' && (
        <div className="mt-3">
          <Segmented label="Type of seat to add" options={SEAT_TYPES} value={addType} onChange={onAddType} />
        </div>
      )}
      {how.length === 1 ? (
        <p className="mt-3 text-sm text-usher">{how[0]}</p>
      ) : (
        <ul className="mt-3 list-disc space-y-1 pl-4 text-sm text-usher marker:text-usher/60">
          {how.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
    </Section>
  );
}

const TYPE_MEANING: Record<SeatType, string> = {
  standard: 'An ordinary cinema seat.',
  recliner: 'A wide seat that leans back. It needs more room behind it.',
  couch: 'A wide, soft seat for sitting close together.',
  wheelchair: 'An empty space where a wheelchair fits.',
  companion: 'The seat beside a wheelchair space, for whoever comes along.',
};

interface SelectionPanelProps {
  draft: HallDraft;
  numberedFrom: DraftSettings['numberedFrom'];
  selected: ReadonlySet<number>;
  onType: (t: SeatType) => void;
  onStatus: (s: SeatStatus) => void;
  onRow: (label: string) => void;
  onWalkway: (row: string) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onSelectRows: () => void;
  onDone: () => void;
}

export function SelectionPanel(p: SelectionPanelProps) {
  const picked = [...p.selected].filter((i) => p.draft.seats[i]);
  const seats = picked.map((i) => p.draft.seats[i]!);
  const rows = [...new Set(seats.map((s) => s.row))];
  const one = <T,>(values: T[]) => (values.every((v) => v === values[0]) ? (values[0] ?? null) : null);
  const type = one(seats.map((s) => s.type));
  // A seat booked in the ticketing system's list is still one the cinema sells.
  const sale = one(seats.map((s) => (s.status === 'blocked' ? 'blocked' : 'available')));
  const row = rows.length === 1 ? rows[0]! : null;
  const wholeRow = row !== null && seats.length === p.draft.seats.filter((s) => s.row === row).length;
  const number = seats.length === 1 ? fixNumbers(p.draft, p.numberedFrom).seats[picked[0]!]!.number : undefined;

  return (
    <Section
      title={number !== undefined ? `Seat ${row}${number} selected` : `${seats.length} seats selected`}
      aside={
        <button type="button" className="shrink-0 rounded text-sm text-gold hover:text-gold-light" onClick={p.onDone}>
          Done
        </button>
      }
    >
      <Question title="What kind of seat?" text={type ? TYPE_MEANING[type] : 'These are of different kinds. Pick one to make them all the same.'}>
        <Segmented label="Seat type" options={SEAT_TYPES} value={type} onChange={p.onType} />
      </Question>
      <Question title="Do you sell it?" text="Keep back broken seats, or ones only staff use.">
        <Segmented
          label="For sale"
          options={[
            { value: 'available', label: 'For sale' },
            { value: 'blocked', label: 'Not for sale' },
          ]}
          value={sale}
          onChange={(v: 'available' | 'blocked') => p.onStatus(v)}
        />
      </Question>
      <Question title={row ? `Row ${row}` : `Rows ${rows.join(', ')}`} text={wholeRow ? 'Type another letter to rename the row.' : 'Type a letter to put the seats in that row.'}>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const value = new FormData(e.currentTarget).get('row');
            if (typeof value === 'string') p.onRow(value);
          }}
        >
          <label className="sr-only" htmlFor="row-label">
            Row letter
          </label>
          <input key={row ?? ''} id="row-label" name="row" defaultValue={row ?? ''} placeholder="Row" maxLength={3} className={`${inputClass} max-w-20 uppercase`} />
          <button type="submit" className={buttonClass}>
            {wholeRow ? 'Rename row' : 'Move to row'}
          </button>
        </form>
        {row && (
          <div className="mt-3">
            <Check label={`Walkway in front of row ${row}`} checked={p.draft.walkwaysBefore.includes(row)} onChange={() => p.onWalkway(row)} guide="walkway" />
          </div>
        )}
      </Question>
      <div className="mt-5 flex flex-wrap gap-2">
        {!wholeRow && (
          <button type="button" data-guide="row" className={buttonClass} onClick={p.onSelectRows}>
            Select whole {rows.length === 1 ? 'row' : 'rows'}
          </button>
        )}
        <button type="button" className={buttonClass} onClick={p.onDuplicate}>
          Duplicate
        </button>
        <button type="button" className={`${buttonClass} text-velvet hover:border-gold`} onClick={p.onDelete}>
          Delete
        </button>
      </div>
      <p className="mt-3 text-xs text-usher">Drag them to move them. Arrow keys move them 5 cm, or 25 cm with Shift.</p>
    </Section>
  );
}

interface NumbersPanelProps {
  numberedFrom: DraftSettings['numberedFrom'];
  onNumberedFrom: (from: 'left' | 'right') => void;
  /** Tickets may be out: rows and seats keep their letters and numbers. */
  fixedNumbers: boolean;
  onReletter: () => void;
  onRecount: () => void;
  onStraighten: () => void;
}

export function NumbersPanel(p: NumbersPanelProps) {
  return (
    <Section title="Letters and numbers">
      {p.fixedNumbers ? (
        <p className="text-sm text-usher">
          This hall has films in it, so every seat keeps the number that is on people’s tickets. New seats get the next free number in their row.
        </p>
      ) : (
        <>
          <Question title="Which side is seat 1 on?" text="As you see it facing the screen, like the plan.">
            <Segmented
              label="Side seat 1 is on"
              options={[
                { value: 'left', label: 'Left' },
                { value: 'right', label: 'Right' },
              ]}
              value={p.numberedFrom ?? 'left'}
              onChange={p.onNumberedFrom}
            />
          </Question>
          <Question title="Don’t match your hall?" text="Start again: rows from A at the screen, or seats from 1 in every row.">
            <div className="flex flex-wrap gap-2">
              <button type="button" className={buttonClass} onClick={p.onReletter}>
                Letter rows again
              </button>
              <button type="button" className={buttonClass} onClick={p.onRecount}>
                Number seats again
              </button>
            </div>
          </Question>
        </>
      )}
      <Question title="Seats turned oddly?" text="Turns every seat to face the way its row does.">
        <button type="button" className={buttonClass} onClick={p.onStraighten}>
          Line up the seats
        </button>
      </Question>
    </Section>
  );
}

/* ------------------------------------------------------------ 3. the room */

interface RoomPanelProps {
  settings: DraftSettings;
  onChange: (next: DraftSettings) => void;
  /** The values the builder works out, shown in empty fields. */
  auto: { screenWidth: number; screenDistance: number; roomWidth: number; roomDepth: number; speakers: '5.1' | '7.1' };
  /** The hall's doors as it is now built. */
  doors: readonly Door[];
}

export function RoomPanel({ settings: s, onChange, auto, doors }: RoomPanelProps) {
  const set = (patch: Partial<DraftSettings>) => onChange({ ...s, ...patch });
  const entranceId = useId();
  return (
    <>
      <Section title="Floor">
        <div className="space-y-3">
          <NumberField guide="step-height" label="Step height" hint="How much higher each row sits than the one in front." unit="m" auto="0.35" min={0} max={0.7} step={0.01} value={s.riserStep} onChange={(riserStep) => set({ riserStep })} />
          <NumberField label="Flat rows" hint="Rows at the front before the steps begin." auto="1" min={0} max={20} step={1} value={s.flatRows} onChange={(flatRows) => set({ flatRows })} />
        </div>
      </Section>
      <Section title="Screen">
        <div className="space-y-3">
          <NumberField label="Width" hint="Its height follows, for wide films." unit="m" auto={auto.screenWidth.toFixed(1)} min={3} max={35} value={s.screenWidth} onChange={(screenWidth) => set({ screenWidth })} />
          <NumberField label="Distance" hint="From the screen to the front row." unit="m" auto={auto.screenDistance.toFixed(1)} min={1.5} max={20} value={s.screenDistance} onChange={(screenDistance) => set({ screenDistance })} />
          <Check label="The screen is curved" checked={s.curvedScreen === true} onChange={(curvedScreen) => set({ curvedScreen })} />
        </div>
      </Section>
      {doors.length > 0 && (
        <Section title="Doors">
          <label htmlFor={entranceId} className="mb-1 block text-sm text-screen">
            Where do people come in?
          </label>
          <select id={entranceId} className={inputClass} value={doors.some((d) => d.id === s.entrance) ? s.entrance : ''} onChange={(e) => set({ entrance: e.target.value || undefined })}>
            <option value="">Not sure</option>
            {doors.map((d) => (
              <option key={d.id} value={d.id}>
                {doorName(d)}
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-xs leading-relaxed text-usher">As you face the screen. “Find my seat” on people’s tickets shows the way from this door. If you’re not sure, it asks them.</p>
        </Section>
      )}
      <Section title="Sound">
        <p className="mb-2.5 text-xs leading-relaxed text-usher">
          With 5.1 the sides and the back play the same sound. With 7.1 they play their own, so sound can move around you.
        </p>
        <Segmented
          label="Speakers"
          options={[
            { value: '5.1', label: '5.1' },
            { value: '7.1', label: '7.1' },
          ]}
          value={s.speakerLayout ?? auto.speakers}
          onChange={(speakerLayout) => set({ speakerLayout })}
        />
      </Section>
      <Section title="Walls">
        <div className="space-y-3">
          <NumberField label="Room width" hint="Wall to wall. Never less than the seats and side aisles need." unit="m" auto={auto.roomWidth.toFixed(1)} min={4} max={60} value={s.roomWidth} onChange={(roomWidth) => set({ roomWidth })} />
          <NumberField label="Room depth" hint="From the screen wall to the back wall." unit="m" auto={auto.roomDepth.toFixed(1)} min={4} max={80} value={s.roomDepth} onChange={(roomDepth) => set({ roomDepth })} />
        </div>
      </Section>
    </>
  );
}

/* --------------------------------------------------------------- 4. on sale */

interface SalePanelProps {
  settings: DraftSettings;
  onChange: (next: DraftSettings) => void;
  /** The seat types the hall has: only those get a price. */
  types: ReadonlySet<SeatType>;
  /** How many seats came with a price of their own, which they keep. */
  priced: number;
}

export function SalePanel({ settings: s, onChange, types, priced }: SalePanelProps) {
  const set = (patch: Partial<DraftSettings>) => onChange({ ...s, ...patch });
  const price = (type: 'standard' | 'recliner' | 'couch') => (v: number | undefined) => set({ prices: { ...s.prices, [type]: v } });
  const standard = String(s.prices?.standard ?? 12);
  const nameId = useId();
  const theaterId = useId();
  const plain = types.has('wheelchair') || types.has('companion');
  return (
    <>
      <Section title="Name">
        <label htmlFor={nameId} className="mb-1 block text-sm text-screen">
          Hall
        </label>
        <input id={nameId} className={inputClass} value={s.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} />
        <label htmlFor={theaterId} className="mt-3 mb-1 block text-sm text-screen">
          Cinema
        </label>
        <input
          id={theaterId}
          className={inputClass}
          value={s.theaterName ?? ''}
          maxLength={60}
          placeholder="Optional"
          onChange={(e) => set({ theaterName: e.target.value || undefined })}
        />
      </Section>
      <Section title="Prices">
        <p className="mb-3 text-xs leading-relaxed text-usher">
          In dollars. Once the hall is saved you can also price single seats and rows.
          {priced > 0 && ` ${priced} ${priced === 1 ? 'seat has its' : 'seats have their'} own price from your list and ${priced === 1 ? 'keeps it' : 'keep them'}.`}
        </p>
        <div className="space-y-3">
          <NumberField
            guide="price"
            label="Standard"
            hint={plain ? 'Wheelchair spaces and companion seats cost the same.' : undefined}
            unit="$"
            auto="12"
            min={0}
            max={500}
            step={0.5}
            value={s.prices?.standard}
            onChange={price('standard')}
          />
          {types.has('recliner') && <NumberField label="Recliner" unit="$" auto={standard} min={0} max={500} step={0.5} value={s.prices?.recliner} onChange={price('recliner')} />}
          {types.has('couch') && <NumberField label="Couch" unit="$" auto={standard} min={0} max={500} step={0.5} value={s.prices?.couch} onChange={price('couch')} />}
        </div>
      </Section>
    </>
  );
}

/** Fill some seats, to see how the hall looks to a customer on a busy night. */
export function PracticeField({ settings: s, onChange }: { settings: DraftSettings; onChange: (next: DraftSettings) => void }) {
  return (
    <NumberField
      label="Fill some seats"
      hint="Pretend bookings, only for trying it out. Real showings start empty."
      unit="%"
      auto="None"
      min={0}
      max={95}
      step={5}
      value={s.simulateBookings === undefined ? undefined : Math.round(s.simulateBookings * 100)}
      onChange={(v) => onChange({ ...s, simulateBookings: v === undefined ? undefined : Math.min(0.95, Math.max(0, v / 100)) })}
    />
  );
}

/* ----------------------------------------------------------------- issues */

export function IssueList({ issues }: { issues: PlanIssue[] }) {
  if (issues.length === 0) return null;
  return (
    <ul className="space-y-1.5" aria-label="Problems found">
      {issues.map((issue, i) => (
        <li key={i} className="flex gap-2 text-sm">
          <span
            className={`mt-1.5 size-2 shrink-0 rounded-full ${issue.severity === 'error' ? 'bg-velvet' : 'bg-[#f2b880]'}`}
            aria-label={issue.severity === 'error' ? 'Error' : 'Warning'}
          />
          <span className={issue.severity === 'error' ? 'text-screen' : 'text-usher'}>
            {issue.line !== undefined && <span className="tabular-nums">Line {issue.line}: </span>}
            {issue.message}
          </span>
        </li>
      ))}
    </ul>
  );
}
