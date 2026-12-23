'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import type { DraftSettings } from '@seatfirst/seat-picker/core';
import { PageShell } from '../components/SiteHeader';
import { useHydrated, usePageTitle } from '../hooks';
import { paths } from '../paths';
import { hallId, savedHalls, type SavedHall } from '../data/savedHalls';
import { useSavedHalls } from '../state/savedHalls';
import { cinemaStore } from '../state/cinema';
import { Editor, type Workspace } from './Editor';
import { openFile, TEXT_SAMPLE } from './importSource';
import { StepOverview } from './steps';

const SAMPLE_DXF = '/samples/lumen-hall-4.dxf';

function newSettings(name: string): DraftSettings {
  return { id: hallId(name), name };
}

const nameFromFile = (fileName: string) =>
  fileName
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .slice(0, 60) || 'Imported hall';

/** The sample drawing as any other plan, or as a hall to practice the steps on. */
type Demo = 'sample' | 'practice';

interface ImportPageProps {
  hallId?: string;
  /** Open this straight away. */
  demo?: Demo;
}

/** Import a hall: pick a source, then go through the steps to a hall on sale. */
export function ImportPage({ hallId: savedId, demo }: ImportPageProps) {
  // A saved hall is in the browser's storage, out of the server's reach.
  const hydrated = useHydrated();
  if (savedId && !hydrated) return <div className="h-dvh" aria-busy="true" />;
  return <Importer hallId={savedId} demo={demo} />;
}

function Importer({ hallId: savedId, demo }: ImportPageProps) {
  const [opening, setOpening] = useState<Demo | null>(demo ?? null);
  const [work, setWork] = useState<Workspace | null>(() => {
    const saved = savedId ? savedHalls.get(savedId) : undefined;
    return saved ? { source: { kind: 'hall' }, draft: saved.draft, settings: saved.settings, issues: [] } : null;
  });
  usePageTitle(work ? `Editing ${work.settings.name}` : 'Import a hall');
  if (!work) return <StartScreen onOpen={setWork} opening={opening} onOpening={setOpening} />;

  const leave = (to: Demo | null) => {
    setOpening(to);
    setWork(null);
    // The address no longer names the hall that was open.
    window.history.replaceState(null, '', to === 'practice' ? paths.importPractice() : paths.import());
  };
  return <Editor initial={work} onClose={() => leave(null)} onPractice={() => leave('practice')} />;
}

/* ----------------------------------------------------------- start screen */

interface StartScreenProps {
  onOpen: (w: Workspace) => void;
  /** The sample drawing is on its way, to be opened as this. */
  opening: Demo | null;
  onOpening: (demo: Demo | null) => void;
}

function StartScreen({ onOpen, opening, onOpening }: StartScreenProps) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const saved = useSavedHalls();

  const open = useCallback(
    (fileName: string, text: string, practice = false) => {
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
        practice,
      });
    },
    [onOpen],
  );

  useEffect(() => {
    if (!opening) return;
    let cancelled = false;
    fetch(SAMPLE_DXF)
      .then((res) => res.text())
      .then((text) => {
        if (cancelled) return;
        if (opening === 'practice') open('Practice hall.dxf', text, true);
        else open('Lumen Hall 4.dxf', text);
      })
      .catch(() => {
        if (cancelled) return;
        setError('The sample drawing didn’t load. Check your connection and try again.');
        onOpening(null);
      });
    return () => {
      cancelled = true;
    };
  }, [opening, open, onOpening]);

  const startDemo = (demo: Demo) => {
    setError(null);
    onOpening(demo);
  };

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
        <StepOverview />
        <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2">
          <button type="button" className="btn btn-secondary" disabled={opening !== null} onClick={() => startDemo('practice')}>
            Show me how
          </button>
          <p className="text-sm text-usher">First time? Practice every step on a made-up hall.</p>
        </div>

        <div className="mt-12 grid gap-5 md:grid-cols-2">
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
                disabled={opening !== null}
                onClick={() => startDemo('sample')}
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
          {(busy || opening) && <p className="text-sm text-usher">Reading the file…</p>}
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
