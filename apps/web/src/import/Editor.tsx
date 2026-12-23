import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildHallFromDraft, crowdedRows, draftScreen, fixNumbers, hallDoors, spaceDraft, type DraftSettings, type Hall, type HallDraft, type PlanIssue } from '@seatfirst/seat-picker/core';
import { BackIcon } from '../components/icons';
import { Logo } from '../components/Logo';
import { Picker } from '../components/Picker';
import { paths } from '../paths';
import { savedHalls } from '../data/savedHalls';
import { useCinema } from '../state/cinema';
import * as edit from './editDraft';
import { sourceDraft, type ImportSource } from './importSource';
import { IssueList, NumbersPanel, PracticeField, RoomPanel, SalePanel, Section, SelectionPanel, SourcePanel, ToolPanel } from './panels';
import { PlanEditor, type PlanTool } from './PlanEditor';
import { SEAT_TYPES } from './seatTypes';
import { taskAfter, type PracticeState } from './practice';
import { PracticeCard } from './PracticeCard';
import { problemStep, STEPS, type Step } from './stepList';
import { StepBar } from './steps';

/** A hall being worked on. */
export interface Workspace {
  source: ImportSource;
  draft: HallDraft;
  settings: DraftSettings;
  issues: PlanIssue[];
  /** A made-up hall to practice on, with what to do pointed out. */
  practice?: boolean;
}

type View = 'plan' | 'split' | '3d';

/** What a step is best seen in: the plan (beside the hall, where there is room), or the hall alone. */
const viewFor = (step: Step): View => (step > 1 ? '3d' : window.innerWidth >= 1280 ? 'split' : 'plan');

/** The steps from a plan to a hall on sale, each with only the tools it needs. */
export function Editor({ initial, onClose, onPractice }: { initial: Workspace; onClose: () => void; onPractice: () => void }) {
  const [source, setSource] = useState(initial.source);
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
  // A hall that was edited before has its plan read already.
  const [step, setStep] = useState<Step>(initial.source.kind === 'hall' ? 1 : 0);
  const [reached, setReached] = useState<Step>(initial.source.kind === 'hall' ? 3 : 0);
  const [view, setView] = useState<View>(() => viewFor(step));
  // Seats changed by hand since the plan was read: reading it again would lose that.
  const [edited, setEdited] = useState(false);
  // The last change to the source couldn't be read, so the plan still shows what was read before it.
  const [unread, setUnread] = useState(false);
  // Where the practice run is; null when there is none.
  const [task, setTask] = useState<number | null>(initial.practice ? 0 : null);
  const panel = useRef<HTMLDivElement>(null);
  const stepTitle = useRef<HTMLHeadingElement>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(() => savedHalls.get(initial.settings.id)?.savedAt ?? null);
  const [dirty, setDirty] = useState(false);
  const sourceEdit = useRef(false);
  const [fitKey, setFitKey] = useState(0);

  const draft = history.present;

  const apply = useCallback((next: HallDraft, keepSelection?: Set<number>) => {
    sourceEdit.current = false;
    setEdited(true);
    setUnread(false);
    setHistory((h) => edit.commit(h, next));
    setSelected(keepSelection ?? new Set());
    setDirty(true);
  }, []);

  const changeSource = (next: ImportSource) => {
    setSource(next);
    const result = sourceDraft(next);
    setSourceIssues(result.issues);
    setUnread(!result.draft);
    if (!result.draft) return;
    // Typing in a seat plan replaces the draft in place, rather than adding a step per key.
    const draftNow = result.draft;
    setHistory((h) => (sourceEdit.current ? { ...h, present: draftNow } : edit.commit(h, draftNow)));
    sourceEdit.current = true;
    setEdited(false);
    setFitKey((k) => k + 1);
    setSelected(new Set());
    setDirty(true);
  };

  const goTo = (next: Step) => {
    if (next === step) return;
    setStep(next);
    setReached((r) => (next > r ? next : r));
    // Seats are worked on in one step only.
    setSelected(new Set());
    setTool('select');
    setNotice(null);
    // The room is best judged standing in it, the seats from above.
    if (viewFor(next) !== viewFor(step)) setView(viewFor(next));
  };
  // A new step starts at its top, and screen readers hear its name.
  const lastStep = useRef(step);
  useEffect(() => {
    if (lastStep.current === step) return;
    lastStep.current = step;
    panel.current?.scrollTo(0, 0);
    stepTitle.current?.focus({ preventScroll: true });
  }, [step]);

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
  const doors = useMemo(() => (shown ? hallDoors(shown) : []), [shown]);
  const auto = useMemo(() => {
    const hall = shown;
    const firstRow = hall ? Math.min(...hall.seats.map((s) => s.position[2])) : 0;
    return {
      screenWidth: screen?.width ?? 8,
      screenDistance: hall ? firstRow - 0.3 - hall.screen.z : 4,
      roomWidth: hall?.room.width ?? 12,
      roomDepth: hall?.room.depth ?? 16,
      speakers: hall?.speakers.some((s) => s.channel === 'Lrs') ? ('7.1' as const) : ('5.1' as const),
    };
  }, [shown, screen]);

  const crowded = useMemo(() => crowdedRows(draft), [draft]);
  const buildError = 'error' in built ? built.error : null;
  const seatIssues: PlanIssue[] = useMemo(() => {
    const list: PlanIssue[] = [];
    if (crowded.length) {
      const rows = crowded.length === 1 ? `Row ${crowded[0]} has` : `Rows ${crowded.slice(0, 6).join(', ')}${crowded.length > 6 ? '…' : ''} have`;
      list.unshift({ severity: 'warning', message: `${rows} seats on top of each other.` });
    }
    if (buildError) list.unshift({ severity: 'error', message: buildError });
    return list;
  }, [buildError, crowded]);
  const needsRoom = crowded.length > 0 || (buildError !== null && /overlaps/.test(buildError));

  const practiceState: PracticeState = { step, draft, selected, settings, needsRoom };
  const nowTask = task === null ? null : taskAfter(task, practiceState);
  if (nowTask !== task) setTask(nowTask);

  const canSave = buildError === null;
  const problem = problemStep({ unread, error: buildError, empty: draft.seats.length === 0, edited: edited || source.kind === 'hall' });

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
    if (step === 3) {
      // This step shows what to do next at its top.
      setNotice(null);
      panel.current?.scrollTo(0, 0);
      stepTitle.current?.focus({ preventScroll: true });
    } else setNotice(`Saved “${name}” on this device.`);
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
      if (mod && key === 's') {
        e.preventDefault();
        save();
        return;
      }
      // The rest changes the plan, which only its own steps do.
      if (step > 1) return;
      if (mod && key === 'z') {
        e.preventDefault();
        setHistory((h) => (e.shiftKey ? edit.redo(h) : edit.undo(h)));
        setSelected(new Set());
      } else if (mod && key === 'y') {
        e.preventDefault();
        setHistory((h) => edit.redo(h));
        setSelected(new Set());
      } else if (step !== 1) {
        return;
      } else if (mod && key === 'a') {
        e.preventDefault();
        setSelected(new Set(draft.seats.map((_, i) => i)));
      } else if (mod && key === 'd' && selected.size) {
        e.preventDefault();
        const { draft: next, added } = edit.duplicateSeats(draft, selected);
        apply(next, added);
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

  // Leaving with unsaved changes asks first, unless it was only practice.
  const guarded = dirty && !(initial.practice && savedAt === null);
  useEffect(() => {
    if (!guarded) return;
    const onLeave = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', onLeave);
    return () => window.removeEventListener('beforeunload', onLeave);
  }, [guarded]);

  const rows = new Set(draft.seats.map((s) => s.row)).size;
  const count = `${draft.seats.length} ${draft.seats.length === 1 ? 'seat' : 'seats'} in ${rows} ${rows === 1 ? 'row' : 'rows'}`;
  const saved = savedAt !== null && !dirty;
  const next = step < 3 ? ((step + 1) as Step) : null;

  const intro = [
    source.kind === 'hall' || draft.fixedNumbers
      ? `${count}.`
      : unread
        ? 'We can’t read this yet, so the plan shows the last version that worked.'
        : draft.seats.length > 0
          ? `We found ${count}${source.fileName ? ` in ${source.fileName}` : ''}. If that sounds right, go on to the seats.`
          : 'We found no seats yet.',
    'Compare the plan with the real hall. Is every seat there, and is it the right kind?',
    'We’ve estimated the grey numbers. Type over any you know and watch the hall change.',
    saved ? `Your hall is saved on this device${onProgram ? '. Its showings use it as it is now.' : ', ready for its first film.'}` : 'Give the hall a name and prices, then save it.',
  ][step];

  return (
    <div className="flex h-dvh flex-col bg-auditorium">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2 sm:px-4 short:py-0.5">
        <button
          type="button"
          aria-label="Back to import options"
          className="grid size-9 shrink-0 place-items-center rounded-full border border-seam text-screen hover:border-usher pointer-coarse:size-11"
          onClick={() => {
            if (!guarded || window.confirm('Leave this hall? Changes since you last saved will be lost.')) onClose();
          }}
        >
          <BackIcon />
        </button>
        <Link href={paths.home()} className="hidden rounded-md xl:block" aria-label="Seatfirst home">
          <Logo />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 tabIndex={-1} className="truncate text-lg leading-tight font-semibold text-screen outline-none">
            {settings.name || 'Imported hall'}
          </h1>
          <p className="truncate text-xs text-usher" aria-live="polite">
            {count}. {saved ? 'Saved.' : initial.practice ? 'Only for practice.' : 'Not saved yet.'}
          </p>
        </div>

        <button type="button" disabled={!canSave || saved} onClick={save} className="btn btn-secondary btn-sm">
          Save
        </button>
      </header>
      <StepBar step={step} reached={reached} problem={problem} onGo={goTo} />

      <div className="flex min-h-0 flex-1 flex-col-reverse md:flex-row short:flex-row">
        <aside aria-labelledby="step-title" className="flex min-h-0 shrink-0 flex-col border-seam max-md:not-short:h-[48dvh] max-md:not-short:border-t md:w-[22rem] md:border-r short:w-72 short:border-r">
          {nowTask !== null && <PracticeCard task={nowTask} state={practiceState} onGo={goTo} onEnd={() => setTask(null)} onOwn={onClose} />}
          <div ref={panel} className="relative min-h-0 flex-1 overflow-y-auto">
            {notice && (
              <div role="status" className="flex items-start justify-between gap-3 border-b border-seam bg-projector/10 px-4 py-3 text-sm text-screen">
                <span>
                  {notice}
                  {saved && step < 3 && (
                    <button type="button" className="mt-1 block rounded font-medium text-gold hover:text-gold-light" onClick={() => goTo(3)}>
                      Put it on sale
                    </button>
                  )}
                </span>
                <button type="button" className="text-usher hover:text-screen" aria-label="Dismiss" onClick={() => setNotice(null)}>
                  ✕
                </button>
              </div>
            )}

            <div className="border-b border-seam px-4 py-4">
              <h2 id="step-title" ref={stepTitle} tabIndex={-1} className="heading text-3xl outline-none">
                {STEPS[step].title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-usher" aria-live="polite">
                {intro}
              </p>
            </div>

            {step === 0 && (
              <>
                {sourceIssues.length > 0 && (
                  <Section title={unread || draft.seats.length === 0 ? 'Fix this first' : 'Worth knowing'}>
                    <IssueList issues={sourceIssues} />
                  </Section>
                )}
                <SourcePanel source={source} onChange={changeSource} draft={draft} edited={edited} fixedNumbers={!!draft.fixedNumbers} />
              </>
            )}

            {step === 1 && (
              <>
                {seatIssues.length > 0 && (
                  <Section title="Fix this first">
                    <IssueList issues={seatIssues} />
                    {needsRoom && (
                      <div className="mt-3">
                        <button type="button" data-guide="room" className="btn btn-primary btn-sm" onClick={() => apply(spaceDraft(draft), selected)}>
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
                    numberedFrom={settings.numberedFrom}
                    selected={selected}
                    onType={(t) => apply(edit.setType(draft, selected, t), selected)}
                    onStatus={(s) => apply(edit.setStatus(draft, selected, s), selected)}
                    onRow={(label) => apply(edit.setRow(draft, selected, label), selected)}
                    onWalkway={(row) => apply(edit.toggleWalkway(draft, row), selected)}
                    onDuplicate={() => {
                      const { draft: copied, added } = edit.duplicateSeats(draft, selected);
                      apply(copied, added);
                    }}
                    onDelete={() => apply(edit.removeSeats(draft, selected))}
                    onSelectRows={() => setSelected(edit.rowsOf(draft, selected))}
                    onDone={() => setSelected(new Set())}
                  />
                ) : (
                  <>
                    <ToolPanel tool={tool} onTool={setTool} addType={addType} onAddType={setAddType} />
                    <NumbersPanel
                      numberedFrom={settings.numberedFrom}
                      onNumberedFrom={(numberedFrom) => changeSettings({ ...settings, numberedFrom })}
                      fixedNumbers={!!draft.fixedNumbers}
                      onReletter={() => apply(edit.reletterRows(draft))}
                      onRecount={() => apply(edit.recountSeats(draft))}
                      onStraighten={() => apply(edit.straightenSeats(draft))}
                    />
                  </>
                )}
              </>
            )}

            {step === 2 && <RoomPanel settings={settings} onChange={changeSettings} auto={auto} doors={doors} />}

            {step === 3 && (
              <>
                {buildError && (
                  <Section title="This hall can’t be saved yet">
                    <IssueList issues={[{ severity: 'error', message: buildError }]} />
                    <button type="button" className="btn btn-secondary btn-sm mt-3" onClick={() => goTo(problem ?? 1)}>
                      Go back and fix it
                    </button>
                  </Section>
                )}
                {saved && (
                  <Section title="What next?">
                    <ul className="-my-1 divide-y divide-seam">
                      <NextStep href={paths.cinemaHall(settings.id)} title="Change single prices" text="Charge more for the best rows, or take seats off sale." />
                      <NextStep href={paths.hall(settings.id)} title="See it as a moviegoer" text="Walk in, choose a seat and sit down in it." />
                    </ul>
                  </Section>
                )}
                <SalePanel
                  settings={settings}
                  onChange={changeSettings}
                  types={new Set(draft.seats.map((s) => s.type))}
                  priced={draft.seats.filter((s) => s.price !== undefined).length}
                />
                <Section title="Practice and copies">
                  <PracticeField settings={settings} onChange={changeSettings} />
                  <button type="button" disabled={!canSave} onClick={download} className="btn btn-secondary btn-sm mt-4">
                    Download a copy
                  </button>
                  <p className="mt-1.5 text-xs leading-relaxed text-usher">Halls are kept in this browser only. Open the copy on the import page to have the hall on another computer.</p>
                </Section>
              </>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-seam px-4 py-3 short:py-1">
            {step > 0 ? (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => goTo((step - 1) as Step)}>
                Back
              </button>
            ) : (
              <span />
            )}
            {next !== null ? (
              <button type="button" data-guide="next" className="btn btn-primary btn-sm" onClick={() => goTo(next)}>
                Next: {STEPS[next].title.toLowerCase()}
              </button>
            ) : saved ? (
              <Link href={paths.cinema(settings.id)} className="btn btn-primary btn-sm">
                {onProgram ? 'Add another film' : 'Put a film in it'}
              </Link>
            ) : (
              <button type="button" disabled={!canSave} onClick={save} className="btn btn-primary btn-sm">
                {savedAt === null ? 'Save the hall' : 'Save the changes'}
              </button>
            )}
          </div>
        </aside>

        <main id="main" className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="flex h-12 shrink-0 items-center justify-between short:h-10 gap-3 border-b border-seam px-3">
            <div role="group" aria-label="What to look at" className="flex rounded-full border border-seam p-0.5">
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
                  className={`rounded-full px-3 py-1 text-sm pointer-coarse:min-h-9 pointer-coarse:px-4 ${view === v.value ? 'bg-screen text-auditorium' : 'text-usher hover:text-screen'} ${v.value === 'split' ? 'hidden md:block' : ''}`}
                >
                  {v.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              {task === null && (
                <button
                  type="button"
                  className="mr-2 rounded text-sm text-gold hover:text-gold-light pointer-coarse:min-h-11"
                  onClick={() => {
                    // Someone's own hall stays as it is, in its own tab.
                    if (initial.practice) onPractice();
                    else window.open(paths.importPractice(), '_blank', 'noopener');
                  }}
                >
                  {initial.practice ? 'Practice again' : 'Show me how'}
                  {!initial.practice && <span className="sr-only"> (opens a practice hall in a new tab)</span>}
                </button>
              )}
              {step < 2 && (
                <>
                  <IconButton label="Undo (Ctrl+Z)" disabled={history.past.length === 0} onClick={() => { setHistory(edit.undo); setSelected(new Set()); }}>
                    <path d="M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3" />
                  </IconButton>
                  <IconButton label="Redo (Ctrl+Shift+Z)" disabled={history.future.length === 0} onClick={() => { setHistory(edit.redo); setSelected(new Set()); }}>
                    <path d="m15 14 5-5-5-5M20 9H9a5 5 0 0 0 0 10h3" />
                  </IconButton>
                </>
              )}
            </div>
          </div>
          <div className="grid min-h-0 flex-1 grid-rows-1 overflow-hidden" style={{ gridTemplateColumns: view === 'split' ? '1fr 1fr' : '1fr' }}>
            {view !== '3d' && (
              <div data-guide="plan" className="min-h-0 min-w-0 bg-stage">
                <PlanEditor
                  draft={draft}
                  screen={screen}
                  selected={selected}
                  onSelect={setSelected}
                  onSelectRow={(i) => setSelected(edit.rowsOf(draft, new Set([i])))}
                  onMove={(dx, dz) => apply(edit.moveSeats(draft, selected, dx, dz), selected)}
                  tool={step === 1 ? tool : 'look'}
                  onPlace={(x, z) => {
                    if (tool === 'seat') apply(edit.addSeat(draft, x, z, addType));
                    else apply(edit.addPillar(draft, x, z));
                  }}
                  onRemovePillar={(i) => apply(edit.removePillar(draft, i))}
                  fitKey={fitKey}
                />
              </div>
            )}
            {view !== 'plan' && (
              // What only a customer needs is left out: the key to the seat colors, and finding seats together.
              <div className="relative min-h-0 min-w-0 border-seam md:border-l [&_.sf-legend]:hidden! [&_.sf-together]:hidden!">
                {preview ? (
                  <Picker hall={preview} screenTitle={preview.name} />
                ) : (
                  <p className="grid h-full place-items-center px-6 text-center text-sm text-usher">The 3D hall shows once the plan has seats that fit.</p>
                )}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

function NextStep({ href, title, text }: { href: string; title: string; text: string }) {
  return (
    <li className="py-2.5">
      <Link href={href} className="block rounded text-sm font-medium text-gold hover:text-gold-light">
        {title}
      </Link>
      <p className="mt-0.5 text-xs text-usher">{text}</p>
    </li>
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
