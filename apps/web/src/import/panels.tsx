import { useId, type ReactNode } from 'react';
import type { DraftSettings, HallDraft, PlanIssue, ScreenSide, SeatStatus, SeatType } from '@seatfirst/seat-picker/core';
import { DXF_UNITS, type ImportSource } from './importSource';
import { SEAT_TYPES } from './seatTypes';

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
const buttonClass = 'rounded-md border border-seam px-2.5 py-1.5 text-sm text-screen hover:border-usher disabled:opacity-40';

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
}

export function NumberField({ label, value, onChange, unit, auto, min, max, step = 0.1 }: NumberFieldProps) {
  const id = useId();
  return (
    <div className="grid grid-cols-[1fr_7rem] items-center gap-2">
      <label htmlFor={id} className="text-sm text-usher">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          className={`${inputClass} pr-7 tabular-nums`}
          value={value ?? ''}
          placeholder={auto ?? 'Auto'}
          min={min}
          max={max}
          step={step}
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

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm text-usher">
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
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-sm ${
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


/* ----------------------------------------------------------------- source */

const SIDES: { value: ScreenSide; label: string }[] = [
  { value: 'top', label: 'Top' },
  { value: 'bottom', label: 'Bottom' },
  { value: 'left', label: 'Left' },
  { value: 'right', label: 'Right' },
];

const SCREEN_FROM = {
  layer: 'Found on the drawing’s screen layer.',
  label: 'Found next to the “Screen” label.',
  rows: 'Worked out from the rows: they narrow toward the screen.',
  default: 'Nothing on the drawing says, so check this.',
};

export function SourcePanel({ source, onChange }: { source: ImportSource; onChange: (next: ImportSource) => void }) {
  if (source.kind === 'hall') {
    return (
      <Section title="Source">
        <p className="text-sm text-usher">
          {source.fileName ? `A Seatfirst hall, from ${source.fileName}.` : 'A hall saved on this device.'} Edit it on the plan.
        </p>
      </Section>
    );
  }

  if (source.kind === 'dxf') {
    const { analysis, choice } = source;
    const ratio = choice.scale / analysis.scale;
    const picked = new Map(choice.seatBlocks.map((b) => [b.name, b.type]));
    const setBlocks = (seatBlocks: { name: string; type: SeatType }[]) => onChange({ ...source, choice: { ...choice, seatBlocks } });
    return (
      <Section title="CAD drawing" aside={<span className="truncate text-xs text-usher">{source.fileName}</span>}>
        <h3 className="mb-1 text-sm font-semibold text-screen">Seat blocks</h3>
        <p className="mb-2 text-xs text-usher">Each copy of a block picked here becomes a seat.</p>
        <ul className="mb-4 max-h-56 space-y-1 overflow-y-auto pr-1">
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
                    setBlocks(
                      e.target.checked
                        ? [...choice.seatBlocks, { name: b.name, type: b.type }]
                        : choice.seatBlocks.filter((s) => s.name !== b.name),
                    )
                  }
                />
                <span className="min-w-0 text-sm">
                  <span className="block truncate text-screen" title={b.name}>
                    {b.name}
                  </span>
                  <span className="text-xs text-usher tabular-nums">
                    {b.count} {b.count === 1 ? 'copy' : 'copies'}, {(b.size[0] * ratio).toFixed(2)} × {(b.size[1] * ratio).toFixed(2)} m
                  </span>
                </span>
                {type !== undefined && (
                  <select
                    aria-label={`Seat type for ${b.name}`}
                    className="rounded-md border border-seam bg-auditorium px-1.5 py-1 text-xs text-screen"
                    value={type}
                    onChange={(e) =>
                      setBlocks(choice.seatBlocks.map((s) => (s.name === b.name ? { ...s, type: e.target.value as SeatType } : s)))
                    }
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

        <h3 className="mb-1 text-sm font-semibold text-screen">Screen side on the drawing</h3>
        <Segmented
          label="Screen side"
          options={SIDES}
          value={choice.screenSide}
          onChange={(screenSide) => onChange({ ...source, choice: { ...choice, screenSide } })}
        />
        <p className="mt-1.5 mb-4 text-xs text-usher">{choice.screenSide === analysis.screenSide ? SCREEN_FROM[analysis.screenFrom] : 'Set by you.'}</p>

        <label className="mb-1 block text-sm font-semibold text-screen" htmlFor="dxf-units">
          Drawing units
        </label>
        <select
          id="dxf-units"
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
        <p className="mt-1.5 text-xs text-usher">
          {analysis.scaleGuessed ? 'Guessed from how far apart the seats are.' : 'From the drawing’s header.'}
        </p>
      </Section>
    );
  }

  const { grid, records } = source;
  return (
    <Section title="Seat plan" aside={<span className="truncate text-xs text-usher">{source.fileName ?? 'Typed in'}</span>}>
      {source.format === 'text' ? (
        <>
          <label htmlFor="plan-text" className="sr-only">
            Seat plan, one row per line
          </label>
          <textarea
            id="plan-text"
            spellCheck={false}
            rows={10}
            className={`${inputClass} font-mono text-xs leading-relaxed whitespace-pre`}
            value={source.text}
            onChange={(e) => onChange({ ...source, text: e.target.value })}
          />
          <p className="mt-2 text-xs leading-relaxed text-usher">
            One line per row, with the screen line where the screen is. <b className="text-screen">S</b> standard,{' '}
            <b className="text-screen">R</b> recliner, <b className="text-screen">L</b> couch, <b className="text-screen">W</b>{' '}
            wheelchair, <b className="text-screen">C</b> companion, lower case for booked, <b className="text-screen">X</b> blocked,{' '}
            <b className="text-screen">P</b> pillar, <b className="text-screen">.</b> gap. A blank or dashed line is a walkway.
          </p>
        </>
      ) : (
        <div className="space-y-2">
          <Check
            label="Rows listed from the back"
            checked={records.frontFirst === false}
            onChange={(v) => onChange({ ...source, records: { ...records, frontFirst: !v } })}
          />
          <Check
            label="Seat 1 on the right"
            checked={records.numberedFrom === 'right'}
            onChange={(v) => onChange({ ...source, records: { ...records, numberedFrom: v ? 'right' : 'left' } })}
          />
        </div>
      )}
      <div className="mt-4 space-y-2">
        <NumberField label="Seat pitch" unit="m" auto="0.6" min={0.45} max={1.2} step={0.01} value={grid.columnWidth} onChange={(columnWidth) => onChange({ ...source, grid: { ...grid, columnWidth } })} />
        <NumberField label="Row spacing" unit="m" auto="1.0" min={0.8} max={2.5} step={0.05} value={grid.rowSpacing} onChange={(rowSpacing) => onChange({ ...source, grid: { ...grid, rowSpacing } })} />
        <NumberField label="Walkway depth" unit="m" auto="1.3" min={0.6} max={4} step={0.1} value={grid.walkwayDepth} onChange={(walkwayDepth) => onChange({ ...source, grid: { ...grid, walkwayDepth } })} />
        <Check label="Curve the rows around the screen" checked={grid.curvedRows === true} onChange={(curvedRows) => onChange({ ...source, grid: { ...grid, curvedRows } })} />
      </div>
    </Section>
  );
}

/* -------------------------------------------------------------- selection */

interface SelectionPanelProps {
  draft: HallDraft;
  selected: ReadonlySet<number>;
  onType: (t: SeatType) => void;
  onStatus: (s: SeatStatus) => void;
  onRow: (label: string) => void;
  onWalkway: (row: string) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onSelectRows: () => void;
}

export function SelectionPanel(p: SelectionPanelProps) {
  const seats = [...p.selected].map((i) => p.draft.seats[i]!).filter(Boolean);
  const rows = [...new Set(seats.map((s) => s.row))];
  const one = <T,>(values: T[]) => (values.every((v) => v === values[0]) ? (values[0] ?? null) : null);
  const type = one(seats.map((s) => s.type));
  const status = one(seats.map((s) => (s.status === 'held' ? 'booked' : s.status)));
  const row = rows.length === 1 ? rows[0]! : null;

  return (
    <Section
      title={`${seats.length} ${seats.length === 1 ? 'seat' : 'seats'} selected`}
      aside={<span className="text-xs text-usher">{rows.length === 1 ? `Row ${rows[0]}` : `${rows.length} rows`}</span>}
    >
      <div className="space-y-3">
        <Segmented label="Seat type" options={SEAT_TYPES} value={type} onChange={p.onType} />
        <Segmented
          label="Status"
          options={[
            { value: 'available', label: 'Free' },
            { value: 'booked', label: 'Booked' },
            { value: 'blocked', label: 'Not for sale' },
          ]}
          value={status as SeatStatus | null}
          onChange={p.onStatus}
        />
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const value = new FormData(e.currentTarget).get('row');
            if (typeof value === 'string') p.onRow(value);
          }}
        >
          <label className="sr-only" htmlFor="row-label">
            Row
          </label>
          <input key={row ?? ''} id="row-label" name="row" defaultValue={row ?? ''} placeholder="Row" maxLength={3} className={`${inputClass} w-20 uppercase`} />
          <button type="submit" className={buttonClass}>
            {row && seats.length === p.draft.seats.filter((s) => s.row === row).length ? 'Rename row' : 'Move to row'}
          </button>
        </form>
        {row && (
          <Check label={`Walkway in front of row ${row}`} checked={p.draft.walkwaysBefore.includes(row)} onChange={() => p.onWalkway(row)} />
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={buttonClass} onClick={p.onSelectRows}>
            Select whole {rows.length === 1 ? 'row' : 'rows'}
          </button>
          <button type="button" className={buttonClass} onClick={p.onDuplicate}>
            Duplicate
          </button>
          <button type="button" className={`${buttonClass} text-velvet hover:border-gold`} onClick={p.onDelete}>
            Delete
          </button>
        </div>
        <p className="text-xs text-usher">Drag to move. Arrow keys nudge 5 cm, with Shift 25 cm.</p>
      </div>
    </Section>
  );
}

/* --------------------------------------------------------------- settings */

interface SettingsPanelProps {
  settings: DraftSettings;
  onChange: (next: DraftSettings) => void;
  /** The values the builder works out, shown in empty fields. */
  auto: { screenWidth: number; screenDistance: number; roomWidth: number; roomDepth: number };
  /** Tickets may be out: rows and seats keep their letters and numbers. */
  fixedNumbers: boolean;
  onReletter: () => void;
  onRecount: () => void;
  onStraighten: () => void;
}

export function SettingsPanel({ settings: s, onChange, auto, fixedNumbers, onReletter, onRecount, onStraighten }: SettingsPanelProps) {
  const set = (patch: Partial<DraftSettings>) => onChange({ ...s, ...patch });
  const price = (type: 'standard' | 'recliner' | 'couch') => (v: number | undefined) => set({ prices: { ...s.prices, [type]: v } });
  const nameId = useId();
  const theaterId = useId();
  return (
    <>
      <Section title="Hall">
        <div className="space-y-2">
          <label htmlFor={nameId} className="block text-sm text-usher">
            Name
          </label>
          <input id={nameId} className={inputClass} value={s.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} />
          <label htmlFor={theaterId} className="block text-sm text-usher">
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
        </div>
      </Section>

      <Section title="Floor">
        <div className="space-y-2">
          <NumberField label="Rise per row" unit="m" auto="0.35" min={0} max={0.7} step={0.01} value={s.riserStep} onChange={(riserStep) => set({ riserStep })} />
          <NumberField label="Flat rows in front" auto="1" min={0} max={20} step={1} value={s.flatRows} onChange={(flatRows) => set({ flatRows })} />
          <NumberField label="Room width" unit="m" auto={auto.roomWidth.toFixed(1)} min={4} max={60} value={s.roomWidth} onChange={(roomWidth) => set({ roomWidth })} />
          <NumberField label="Room depth" unit="m" auto={auto.roomDepth.toFixed(1)} min={4} max={80} value={s.roomDepth} onChange={(roomDepth) => set({ roomDepth })} />
        </div>
      </Section>

      <Section title="Screen and sound">
        <div className="space-y-2">
          <NumberField label="Screen width" unit="m" auto={auto.screenWidth.toFixed(1)} min={3} max={35} value={s.screenWidth} onChange={(screenWidth) => set({ screenWidth })} />
          <NumberField label="To the front row" unit="m" auto={auto.screenDistance.toFixed(1)} min={1.5} max={20} value={s.screenDistance} onChange={(screenDistance) => set({ screenDistance })} />
          <Check label="Curved screen" checked={s.curvedScreen === true} onChange={(curvedScreen) => set({ curvedScreen })} />
          <Segmented
            label="Screen format"
            options={[
              { value: 'standard', label: 'Standard' },
              { value: 'premium', label: 'Premium' },
              { value: 'imax', label: 'Giant screen' },
            ]}
            value={s.screenFormat ?? 'standard'}
            onChange={(screenFormat) => set({ screenFormat })}
          />
          <Segmented
            label="Speakers"
            options={[
              { value: '5.1', label: '5.1 sound' },
              { value: '7.1', label: '7.1 sound' },
            ]}
            value={s.speakerLayout ?? null}
            onChange={(speakerLayout) => set({ speakerLayout })}
          />
        </div>
      </Section>

      <Section title="Seats">
        <div className="space-y-2">
          <NumberField label="Standard price" auto="12" min={0} max={500} step={0.5} value={s.prices?.standard} onChange={price('standard')} />
          <NumberField label="Recliner price" auto="12" min={0} max={500} step={0.5} value={s.prices?.recliner} onChange={price('recliner')} />
          <NumberField label="Couch price" auto="12" min={0} max={500} step={0.5} value={s.prices?.couch} onChange={price('couch')} />
          {fixedNumbers ? (
            <p className="text-sm text-usher">
              This hall has films in it, so every seat keeps the number that is on people’s tickets. New seats get the next free number in their row.
            </p>
          ) : (
            <Segmented
              label="Seat 1 is on the"
              options={[
                { value: 'left', label: 'Number from left' },
                { value: 'right', label: 'From right' },
              ]}
              value={s.numberedFrom ?? 'left'}
              onChange={(numberedFrom) => set({ numberedFrom })}
            />
          )}
          <NumberField
            label="Book seats at random"
            unit="%"
            auto="Off"
            min={0}
            max={95}
            step={5}
            value={s.simulateBookings === undefined ? undefined : Math.round(s.simulateBookings * 100)}
            onChange={(v) => set({ simulateBookings: v === undefined ? undefined : Math.min(0.95, Math.max(0, v / 100)) })}
          />
          <div className="flex flex-wrap gap-2 pt-1">
            {!fixedNumbers && (
              <>
                <button type="button" className={buttonClass} onClick={onReletter}>
                  Letter rows A, B, C…
                </button>
                <button type="button" className={buttonClass} onClick={onRecount}>
                  Number seats again
                </button>
              </>
            )}
            <button type="button" className={buttonClass} onClick={onStraighten}>
              Face seats along rows
            </button>
          </div>
        </div>
      </Section>
    </>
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
