'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { buildHallFromDraft, crowdedRows, draftScreen, fixNumbers, spaceDraft, type DraftSettings, type Hall, type HallDraft, type PlanIssue } from '@seatfirst/seat-picker/core';
import { BackIcon } from '../components/icons';
import { Logo } from '../components/Logo';
import { PageShell } from '../components/SiteHeader';
import { Picker } from '../components/Picker';
import { useHydrated, usePageTitle } from '../hooks';
import { paths } from '../paths';
import { hallId, savedHalls, type SavedHall } from '../data/savedHalls';
import { useSavedHalls } from '../state/savedHalls';
import { cinemaStore, useCinema } from '../state/cinema';
import * as edit from './editDraft';
import { openFile, sourceDraft, TEXT_SAMPLE, type ImportSource } from './importSource';
import { IssueList, Section, SelectionPanel, SettingsPanel, SourcePanel } from './panels';
import { PlanEditor, type PlanTool } from './PlanEditor';
import { SEAT_TYPES } from './seatTypes';

const SAMPLE_DXF = '/samples/lumen-hall-4.dxf';

interface Workspace {
  source: ImportSource;
  draft: HallDraft;
  settings: DraftSettings;
  issues: PlanIssue[];
}

function newSettings(name: string): DraftSettings {
  return { id: hallId(name), name };
}

const nameFromFile = (fileName: string) =>
  fileName
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .slice(0, 60) || 'Imported hall';

interface ImportPageProps {
  hallId?: string;
  sample?: boolean;
}

/** Import a hall: pick a source, then edit the plan. */
export function ImportPage({ hallId: savedId, sample }: ImportPageProps) {
  // A saved hall is in the browser's storage, out of the server's reach.
  const hydrated = useHydrated();
  if (savedId && !hydrated) return <div className="h-dvh" aria-busy="true" />;
  return <Importer hallId={savedId} sample={sample} />;
}

function Importer({ hallId: savedId, sample = false }: ImportPageProps) {
  const [work, setWork] = useState<Workspace | null>(() => {
    const saved = savedId ? savedHalls.get(savedId) : undefined;
    return saved ? { source: { kind: 'hall' }, draft: saved.draft, settings: saved.settings, issues: [] } : null;
  });
  usePageTitle(work ? `Editing ${work.settings.name}` : 'Import a hall');
  if (!work) return <StartScreen onOpen={setWork} sample={sample} />;
  return <Editor initial={work} onClose={() => setWork(null)} />;
}

/* ----------------------------------------------------------- start screen */

/** `sample`: open the sample drawing straight away (a link from the home page). */
function StartScreen({ onOpen, sample }: { onOpen: (w: Workspace) => void; sample: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const saved = useSavedHalls();

  const open = useCallback(
    (fileName: string, text: string) => {
      const opened = openFile(fileName, text);
      if ('error' in opened) {
        setError(opened.error);
        return;
      }
      onOpen({
        source: opened.source,
        draft: opened.draft,
        settings: opened.settings ? { ...opened.settings, id: hallId(opened.settings.name) } : newSettings(nameFromFile(fileName)),
        issues: opened.issues,
      });
    },
    [onOpen],
  );

  const openSample = useCallback(async () => {
    setBusy(true);
    try {
      const res = await fetch(SAMPLE_DXF);
      open('Lumen Hall 4.dxf', await res.text());
    } catch {
      setError('The sample drawing didn’t load. Check your connection and try again.');
      setBusy(false);
    }
  }, [open]);

  useEffect(() => {
    if (!sample) return;
    let cancelled = false;
    fetch(SAMPLE_DXF)
      .then((res) => res.text())
      .then((text) => !cancelled && open('Lumen Hall 4.dxf', text))
      .catch(() => !cancelled && setError('The sample drawing didn’t load. Check your connection and try again.'));
    return () => {
      cancelled = true;
    };
  }, [sample, open]);

  const readFile = async (file: File) => {
    setError(null);
    if (file.size > 40 * 1024 * 1024) {
      setError('This file is over 40 MB. Delete what isn’t the hall (title blocks, other floors) and save it again.');
      return;
    }
    setBusy(true);
    try {
      open(file.name, await file.text());
    } finally {
      setBusy(false);
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) void readFile(file);
  };

  return (
    <PageShell>
      <div
        className={`relative pb-6 ${dragging ? 'outline-2 outline-offset-8 outline-gold outline-dashed' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <h1 tabIndex={-1} className="title outline-none">
          Bring your own hall
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-usher">
          Start from the drawing the architect made, or the seat plan your ticketing system has. Then fix anything on the plan and walk
          through it in 3D.
        </p>

        <div className="mt-10 grid gap-5 md:grid-cols-2">
          <article className="frame p-6">
            <BlueprintMark />
            <h2 className="mt-4 heading text-3xl">From a CAD floor plan</h2>
            <p className="mt-3 text-usher">
              A DXF file from AutoCAD, Revit, ArchiCAD, Vectorworks or any CAD program. Seats are read from the seat blocks, at their real size
              and angle, with the row letters and the screen if they’re drawn.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <FileButton accept=".dxf,.dwg" label="Choose a DXF file" onFile={readFile} primary />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void openSample()}
              >
                Try a sample drawing
              </button>
            </div>
            <p className="mt-3 text-xs text-usher">Have a DWG? Save it as DXF from your CAD program first.</p>
          </article>

          <article className="frame p-6">
            <GridMark />
            <h2 className="mt-4 heading text-3xl">From a seat plan</h2>
            <p className="mt-3 text-usher">
              Type the rows as letters, or open a seat list (CSV or JSON) exported from a ticketing system: row, seat, and optionally type,
              status and price.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => open('New hall', TEXT_SAMPLE)}
              >
                Type a seat plan
              </button>
              <FileButton accept=".csv,.tsv,.json,.txt" label="Choose a CSV or JSON file" onFile={readFile} />
            </div>
            <p className="mt-3 text-xs text-usher">A hall downloaded from here opens the same way.</p>
          </article>
        </div>

        <p className="mt-4 text-sm text-usher">Or drop a file anywhere on this page. Files are read in your browser and never uploaded.</p>
        <div aria-live="polite" className="mt-3 min-h-6">
          {busy && <p className="text-sm text-usher">Reading the file…</p>}
          {error && (
            <p role="alert" className="max-w-2xl rounded-lg border border-velvet/50 bg-velvet/10 px-4 py-3 text-sm text-screen">
              {error}
            </p>
          )}
        </div>
      </div>

      {saved.length > 0 && <SavedList halls={saved} onEdit={(h) => onOpen({ source: { kind: 'hall' }, draft: h.draft, settings: h.settings, issues: [] })} />}
    </PageShell>
  );
}

function SavedList({ halls, onEdit }: { halls: SavedHall[]; onEdit: (h: SavedHall) => void }) {
  return (
    <section aria-labelledby="saved-title" className="mt-8">
      <h2 id="saved-title" className="heading text-3xl">
        Saved on this device
      </h2>
      <ul className="mt-4 divide-y divide-seam rounded-2xl border border-seam">
        {halls.map((h) => (
          <li key={h.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-screen">{h.name}</p>
              <p className="text-sm text-usher">
                {h.draft.seats.length} seats, saved {new Date(h.savedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={paths.hall(h.id)} className="btn btn-primary btn-sm">
                Pick seats
              </Link>
              <Link href={paths.cinemaHall(h.id)} className="btn btn-secondary btn-sm">
                Prices and films
              </Link>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onEdit(h)}>
                Edit
              </button>
              <button
                type="button"
                className="rounded-full px-3 py-1.5 text-sm text-usher hover:text-velvet"
                onClick={() => {
                  const shows = cinemaStore.getState().schedule.added.some((s) => s.hallKey === h.id);
                  if (window.confirm(`Delete “${h.name}” from this device?${shows ? ' Its showings will be cancelled too.' : ''}`)) savedHalls.remove(h.id);
                }}
              >
                Delete
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function FileButton({ accept, label, onFile, primary }: { accept: string; label: string; onFile: (f: File) => void; primary?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        className={
          primary
            ? 'btn btn-primary btn-sm'
            : 'btn btn-secondary btn-sm'
        }
        onClick={() => input.current?.click()}
      >
        {label}
      </button>
      <input
        ref={input}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) onFile(file);
        }}
      />
    </>
  );
}

/** A seat block on a drawing grid. */
function BlueprintMark() {
  return (
    <svg viewBox="0 0 96 48" className="h-12 w-24" aria-hidden="true">
      <path d="M0 12h96M0 24h96M0 36h96M24 0v48M48 0v48M72 0v48" stroke="#a9dcff" strokeOpacity=".15" />
      {[10, 34, 58].map((x) => (
        <g key={x} transform={`translate(${x} 10)`}>
          <rect width="24" height="26" rx="3" fill="none" stroke="#a9dcff" strokeWidth="1.5" />
          <rect y="20" width="24" height="6" rx="2" fill="#a9dcff" fillOpacity=".5" />
        </g>
      ))}
    </svg>
  );
}

function GridMark() {
  return (
    <svg viewBox="0 0 96 48" className="h-12 w-24 font-mono" aria-hidden="true">
      <text x="0" y="14" fontSize="12" fill="#9b96b4">
        A: SS..SSS
      </text>
      <text x="0" y="30" fontSize="12" fill="#a9dcff">
        B: SS..SsS
      </text>
      <text x="0" y="46" fontSize="12" fill="#9b96b4">
        C: RR..RRR
      </text>
    </svg>
  );
}

/* ----------------------------------------------------------------- editor */

type View = 'plan' | 'split' | '3d';

function Editor({ initial, onClose }: { initial: Workspace; onClose: () => void }) {
  const [source, setSource] = useState(initial.source);
  const router = useRouter();
  // Once a film is in the hall, tickets are sold by seat number: from then on each seat keeps its own.
  const onProgram = useCinema((s) => s.schedule.added.some((show) => show.hallKey === initial.settings.id));
  const [history, setHistory] = useState(() =>
    edit.startHistory(onProgram ? fixNumbers(initial.draft, initial.settings.numberedFrom) : initial.draft),
  );
  const [settings, setSettings] = useState(initial.settings);
  const [sourceIssues, setSourceIssues] = useState(initial.issues);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [tool, setTool] = useState<PlanTool>('select');
  const [addType, setAddType] = useState(SEAT_TYPES[0]!.value);
  const [view, setView] = useState<View>(() => (window.innerWidth >= 1280 ? 'split' : 'plan'));
  const [notice, setNotice] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(() => savedHalls.get(initial.settings.id)?.savedAt ?? null);
  const [dirty, setDirty] = useState(false);
  const sourceEdit = useRef(false);
  const [fitKey, setFitKey] = useState(0);

  const draft = history.present;

  const apply = useCallback((next: HallDraft, keepSelection?: Set<number>) => {
    sourceEdit.current = false;
    setHistory((h) => edit.commit(h, next));
    setSelected(keepSelection ?? new Set());
    setDirty(true);
  }, []);

  const changeSource = (next: ImportSource) => {
    setSource(next);
    const result = sourceDraft(next);
    setSourceIssues(result.issues);
    if (!result.draft) return;
    // Typing in a seat plan replaces the draft in place, rather than adding a step per key.
    const draftNow = result.draft;
    setHistory((h) => (sourceEdit.current ? { ...h, present: draftNow } : edit.commit(h, draftNow)));
    sourceEdit.current = true;
    setFitKey((k) => k + 1);
    setSelected(new Set());
    setDirty(true);
  };

  const changeSettings = (next: DraftSettings) => {
    setSettings(next);
    setDirty(true);
  };

  // The hall, built from the draft. A build error keeps the last hall that worked on show.
  const built = useMemo((): { hall: Hall } | { error: string } => {
    if (draft.seats.length === 0) return { error: 'The plan has no seats yet.' };
    try {
      return { hall: buildHallFromDraft(draft, { ...settings, name: settings.name.trim() || 'Imported hall' }) };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [draft, settings]);
  const [shown, setShown] = useState<Hall | null>(() => ('hall' in built ? built.hall : null));
  if ('hall' in built && built.hall !== shown) setShown(built.hall);
  const preview = useDebounced(shown, 450);

  const screen = useMemo(() => (draft.seats.length ? draftScreen(draft, settings) : null), [draft, settings]);
  const auto = useMemo(() => {
    const hall = shown;
    const firstRow = hall ? Math.min(...hall.seats.map((s) => s.position[2])) : 0;
    return {
      screenWidth: screen?.width ?? 8,
      screenDistance: hall ? firstRow - 0.3 - hall.screen.z : 4,
      roomWidth: hall?.room.width ?? 12,
      roomDepth: hall?.room.depth ?? 16,
    };
  }, [shown, screen]);

  const crowded = useMemo(() => crowdedRows(draft), [draft]);
  const issues: PlanIssue[] = useMemo(() => {
    const list = [...sourceIssues];
    if (crowded.length) {
      const rows = crowded.length === 1 ? `Row ${crowded[0]} has` : `Rows ${crowded.slice(0, 6).join(', ')}${crowded.length > 6 ? '…' : ''} have`;
      list.unshift({ severity: 'warning', message: `${rows} seats on top of each other.` });
    }
    if ('error' in built) list.unshift({ severity: 'error', message: built.error });
    return list;
  }, [sourceIssues, built, crowded]);
  const needsRoom = crowded.length > 0 || ('error' in built && /overlaps/.test(built.error));

  const canSave = 'hall' in built;

  const save = (): boolean => {
    if (!canSave) return false;
    if (onProgram && !draft.fixedNumbers) {
      setNotice('A film was put in this hall while you were editing it, so its seat numbers are now fixed. Open the hall again to change it.');
      return false;
    }
    const name = settings.name.trim() || 'Imported hall';
    try {
      savedHalls.save({ id: settings.id, name, savedAt: Date.now(), draft, settings: { ...settings, name } });
    } catch (e) {
      setNotice((e as Error).message);
      return false;
    }
    setSavedAt(Date.now());
    setDirty(false);
    // Point the address at the saved hall, without leaving the editor.
    window.history.replaceState(null, '', paths.importHall(settings.id));
    setNotice(`Saved “${name}” on this device.`);
    return true;
  };

  const download = () => {
    if (!('hall' in built)) return;
    const blob = new Blob([JSON.stringify(built.hall, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${settings.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'hall'}.seatfirst.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice('Downloaded. Open the file on this page to edit the hall again, or give it to the seat picker as its hall.');
  };

  // Keyboard: undo, delete, nudge, select all, tools.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('input, textarea, select, [contenteditable="true"]')) return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && key === 'z') {
        e.preventDefault();
        setHistory((h) => (e.shiftKey ? edit.redo(h) : edit.undo(h)));
        setSelected(new Set());
      } else if (mod && key === 'y') {
        e.preventDefault();
        setHistory((h) => edit.redo(h));
        setSelected(new Set());
      } else if (mod && key === 'a') {
        e.preventDefault();
        setSelected(new Set(draft.seats.map((_, i) => i)));
      } else if (mod && key === 'd' && selected.size) {
        e.preventDefault();
        const { draft: next, added } = edit.duplicateSeats(draft, selected);
        apply(next, added);
      } else if (mod && key === 's') {
        e.preventDefault();
        save();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected.size) {
        e.preventDefault();
        apply(edit.removeSeats(draft, selected));
      } else if (e.key === 'Escape') {
        setSelected(new Set());
        setTool('select');
      } else if (e.key.startsWith('Arrow') && selected.size) {
        e.preventDefault();
        const step = e.shiftKey ? 0.25 : 0.05;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dz = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        apply(edit.moveSeats(draft, selected, dx, dz), selected);
      } else if (!mod && key === 'v') setTool('select');
      else if (!mod && key === 'n') setTool('seat');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Leaving with unsaved changes asks first.
  useEffect(() => {
    if (!dirty) return;
    const onLeave = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', onLeave);
    return () => window.removeEventListener('beforeunload', onLeave);
  }, [dirty]);

  const rows = new Set(draft.seats.map((s) => s.row)).size;
  const hall = 'hall' in built ? built.hall : null;

  return (
    <div className="flex h-dvh flex-col bg-auditorium">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-seam px-3 py-2 sm:px-4">
        <button
          type="button"
          aria-label="Back to import options"
          className="grid size-9 shrink-0 place-items-center rounded-full border border-seam text-screen hover:border-usher"
          onClick={() => {
            if (!dirty || window.confirm('Leave this hall? Changes since you last saved will be lost.')) onClose();
          }}
        >
          <BackIcon />
        </button>
        <Link href={paths.home()} className="hidden rounded-md xl:block" aria-label="Seatfirst, all movies">
          <Logo />
        </Link>
        <div className="min-w-44 flex-1">
          <h1 tabIndex={-1} className="truncate text-lg leading-tight font-semibold text-screen outline-none">
            {settings.name || 'Imported hall'}
          </h1>
          <p className="text-xs text-usher" aria-live="polite">
            {draft.seats.length} seats in {rows} rows
            {hall ? `, ${hall.aisles.length - 2} inner ${hall.aisles.length - 2 === 1 ? 'aisle' : 'aisles'}` : ''}.{' '}
            {dirty ? 'Not saved yet.' : savedAt ? 'Saved.' : ''}
          </p>
        </div>

        <div role="group" aria-label="Plan tool" className="flex rounded-full border border-seam p-0.5">
          {(
            [
              { value: 'select', label: 'Select', key: 'V' },
              { value: 'seat', label: 'Add seats', key: 'N' },
              { value: 'pillar', label: 'Pillars', key: '' },
            ] as const
          ).map((t) => (
            <button
              key={t.value}
              type="button"
              aria-pressed={tool === t.value}
              title={t.key ? `${t.label} (${t.key})` : 'Click to add a pillar, click one to remove it'}
              onClick={() => setTool(t.value)}
              className={`rounded-full px-3 py-1 text-sm ${tool === t.value ? 'bg-screen text-auditorium' : 'text-usher hover:text-screen'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {tool === 'seat' && (
          <select
            aria-label="Type of seat to add"
            className="rounded-full border border-seam bg-auditorium px-3 py-1.5 text-sm text-screen"
            value={addType}
            onChange={(e) => setAddType(e.target.value as typeof addType)}
          >
            {SEAT_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        )}

        <div className="flex gap-1">
          <IconButton label="Undo (Ctrl+Z)" disabled={history.past.length === 0} onClick={() => { setHistory(edit.undo); setSelected(new Set()); }}>
            <path d="M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3" />
          </IconButton>
          <IconButton label="Redo (Ctrl+Shift+Z)" disabled={history.future.length === 0} onClick={() => { setHistory(edit.redo); setSelected(new Set()); }}>
            <path d="m15 14 5-5-5-5M20 9H9a5 5 0 0 0 0 10h3" />
          </IconButton>
        </div>

        <div role="group" aria-label="View" className="flex rounded-full border border-seam p-0.5">
          {(
            [
              { value: 'plan', label: 'Plan' },
              { value: 'split', label: 'Both' },
              { value: '3d', label: '3D' },
            ] as const
          ).map((v) => (
            <button
              key={v.value}
              type="button"
              aria-pressed={view === v.value}
              onClick={() => setView(v.value)}
              className={`rounded-full px-3 py-1 text-sm ${view === v.value ? 'bg-screen text-auditorium' : 'text-usher hover:text-screen'} ${v.value === 'split' ? 'hidden md:block' : ''}`}
            >
              {v.label}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <button type="button" disabled={!canSave} onClick={download} className="btn btn-secondary btn-sm disabled:opacity-40">
            Download
          </button>
          <button type="button" disabled={!canSave} onClick={save} className="btn btn-secondary btn-sm disabled:opacity-40">
            Save
          </button>
          <button
            type="button"
            disabled={!canSave}
            onClick={() => {
              if (save()) router.push(paths.hall(settings.id));
            }}
            className="btn btn-primary btn-sm disabled:opacity-40"
          >
            Pick seats
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col-reverse md:flex-row">
        <aside aria-label="Hall settings" className="min-h-0 shrink-0 overflow-y-auto border-seam max-md:max-h-[45dvh] max-md:border-t md:w-80 md:border-r">
          {notice && (
            <div role="status" className="flex items-start justify-between gap-3 border-b border-seam bg-projector/10 px-4 py-3 text-sm text-screen">
              <span>
                {notice}
                {savedAt !== null && !dirty && (
                  <Link href={paths.cinemaHall(settings.id)} className="mt-1 block rounded font-medium text-gold hover:text-gold-light">
                    Set its prices and put films in it
                  </Link>
                )}
              </span>
              <button type="button" className="text-usher hover:text-screen" aria-label="Dismiss" onClick={() => setNotice(null)}>
                ✕
              </button>
            </div>
          )}
          {issues.length > 0 && (
            <Section title="Check these">
              <IssueList issues={issues} />
              {needsRoom && (
                <div className="mt-3">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => apply(spaceDraft(draft), selected)}
                  >
                    Make room
                  </button>
                  <p className="mt-1.5 text-xs text-usher">Spreads seats that overlap and moves rows back until every seat fits, with legroom.</p>
                </div>
              )}
            </Section>
          )}
          {selected.size > 0 ? (
            <SelectionPanel
              draft={draft}
              selected={selected}
              onType={(t) => apply(edit.setType(draft, selected, t), selected)}
              onStatus={(s) => apply(edit.setStatus(draft, selected, s), selected)}
              onRow={(label) => apply(edit.setRow(draft, selected, label), selected)}
              onWalkway={(row) => apply(edit.toggleWalkway(draft, row), selected)}
              onDuplicate={() => {
                const { draft: next, added } = edit.duplicateSeats(draft, selected);
                apply(next, added);
              }}
              onDelete={() => apply(edit.removeSeats(draft, selected))}
              onSelectRows={() => setSelected(edit.rowsOf(draft, selected))}
            />
          ) : (
            <Section title="Plan">
              <p className="text-sm text-usher">
                Click a seat to select it, drag a box around several, or double-click for its row. Scroll to zoom, hold Alt and drag to pan.
              </p>
            </Section>
          )}
          {!draft.fixedNumbers && <SourcePanel source={source} onChange={changeSource} />}
          <SettingsPanel
            settings={settings}
            onChange={changeSettings}
            auto={auto}
            fixedNumbers={!!draft.fixedNumbers}
            onReletter={() => apply(edit.reletterRows(draft))}
            onRecount={() => apply(edit.recountSeats(draft))}
            onStraighten={() => apply(edit.straightenSeats(draft))}
          />
        </aside>

        <main id="main" className="grid min-h-0 min-w-0 flex-1 grid-rows-1 overflow-hidden" style={{ gridTemplateColumns: view === 'split' ? '1fr 1fr' : '1fr' }}>
          {view !== '3d' && (
            <div className="min-h-0 min-w-0 bg-stage">
              <PlanEditor
                draft={draft}
                screen={screen}
                selected={selected}
                onSelect={setSelected}
                onSelectRow={(i) => setSelected(edit.rowsOf(draft, new Set([i])))}
                onMove={(dx, dz) => apply(edit.moveSeats(draft, selected, dx, dz), selected)}
                tool={tool}
                onPlace={(x, z) => {
                  if (tool === 'seat') apply(edit.addSeat(draft, x, z, addType), new Set([draft.seats.length]));
                  else apply(edit.addPillar(draft, x, z));
                }}
                onRemovePillar={(i) => apply(edit.removePillar(draft, i))}
                fitKey={fitKey}
              />
            </div>
          )}
          {view !== 'plan' && (
            <div className="relative min-h-0 min-w-0 border-seam md:border-l">
              {preview ? (
                <Picker hall={preview} screenTitle={preview.name} />
              ) : (
                <p className="grid h-full place-items-center px-6 text-center text-sm text-usher">The 3D hall shows once the plan has seats that fit.</p>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

function IconButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-9 place-items-center rounded-full border border-seam text-screen hover:border-usher disabled:opacity-35"
    >
      <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {children}
      </svg>
    </button>
  );
}

/** The value, once it has stopped changing for `ms`. */
function useDebounced<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return settled;
}
