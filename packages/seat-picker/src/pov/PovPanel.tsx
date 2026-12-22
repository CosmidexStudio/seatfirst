import { useEffect, useMemo, useRef, useState } from 'react';
import { eyePosition, type ViewerHeight } from '../scoring/eye';
import { createScoringContext, sampleObstructions, scoreSeat, SCREEN_SAMPLES, type ObstructionHit, type SeatScore } from '../scoring/score';
import { seatTypeText } from '../selection/navigation';
import { seatTraits, traitsLine } from '../selection/traits';
import { useHallData, usePicker, usePickerStore } from '../state/context';
import { BackIcon, ChevronDownIcon, ChevronUpIcon, CompareIcon, LinkIcon, MotionIcon } from '../ui/icons';
import type { Seat } from '../types';
import { aisleText, meters, seatFacts } from './seatFacts';

const HEIGHTS: { value: ViewerHeight; label: string }[] = [
  { value: 'short', label: 'Short' },
  { value: 'average', label: 'Average' },
  { value: 'tall', label: 'Tall' },
];

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The way out of the seat view: a button, or Escape. Lazy-loaded. */
export function PovOverlay() {
  const store = usePickerStore();

  // Escape goes back to the hall from anywhere in the seat view.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') store.getState().exitPov();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [store]);

  return (
    <button type="button" className="sf-panel sf-button sf-pov-back" onClick={() => store.getState().exitPov()}>
      <BackIcon />
      Back to the hall
    </button>
  );
}

interface PovPanelProps {
  coarse: boolean;
  /** Little room: starts as one slim bar, so the screen stays in view. */
  compact: boolean;
  getShareUrl?: (seat: Seat) => string;
}

/** Everything about the seat you are sitting in. Tucks away to the seat's name, and on small screens starts that way. */
export function PovPanel({ coarse, compact, getShareUrl }: PovPanelProps) {
  const { hall, rows, seatById, formatPrice } = useHallData();
  const store = usePickerStore();
  const povId = usePicker((s) => s.pov);
  const viewer = usePicker((s) => s.viewerHeight);
  const motion = usePicker((s) => s.motion);
  // Open or tucked away, as last chosen; it stays so while moving between seats.
  // Turning the phone or resizing into the other layout goes back to that layout's default.
  const [choice, setChoice] = useState<{ compact: boolean; hidden: boolean } | null>(null);
  const hidden = choice?.compact === compact ? choice.hidden : compact;
  const toggleRef = useRef<HTMLButtonElement>(null);
  const moveFocus = useRef(false);
  const toggle = (next: boolean) => {
    moveFocus.current = true;
    setChoice({ compact, hidden: next });
  };
  // Keep keyboard focus on the button that swaps in for the one just pressed.
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    toggleRef.current?.focus();
  }, [hidden]);
  // H hides or shows the panel (not while typing in a field).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'h' && e.key !== 'H') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      const typing =
        t !== null &&
        ((t.tagName === 'INPUT' && (t as HTMLInputElement).type !== 'range') || t.tagName === 'TEXTAREA' || t.isContentEditable);
      if (typing) return;
      // Focus was on the button being swapped out: carry it to its replacement.
      if (document.activeElement === toggleRef.current) moveFocus.current = true;
      setChoice({ compact, hidden: !hidden });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [compact, hidden]);

  const seat = povId ? seatById.get(povId) : undefined;
  const context = useMemo(() => createScoringContext(hall), [hall]);
  const view = useMemo(() => {
    if (!seat) return null;
    const score = scoreSeat(hall, seat, context, viewer);
    const facts = seatFacts(hall, rows, seat, viewer);
    return { score, facts, about: seatTraits(seat, score, facts), hits: sampleObstructions(eyePosition(seat, viewer), context) };
  }, [hall, rows, seat, context, viewer]);

  if (!seat || !view) return null;
  const { score, hits, facts, about } = view;
  const motionAvailable = coarse && typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;

  if (hidden) {
    return (
      <section className="sf-panel sf-pov-bar" aria-label={`Your view from row ${seat.row}, seat ${seat.number}`}>
        <button
          ref={toggleRef}
          type="button"
          className="sf-pov-bar-toggle"
          aria-expanded={false}
          aria-keyshortcuts="H"
          onClick={() => toggle(false)}
        >
          <ChevronUpIcon />
          <span>
            <span className="sf-pov-bar-seat">
              Row {seat.row}, seat {seat.number}
            </span>
            {compact && (
              <span className="sf-details-meta">
                {capitalize(seatTypeText(seat))}, {formatPrice(seat.price)}
              </span>
            )}
          </span>
          <span className="sf-sr-only">, show seat details</span>
        </button>
        {compact && <SeatAction seat={seat} />}
        {/* Never let someone pick a blocked view without having been told. */}
        {compact && about.notice && <p className="sf-notice-line">{about.notice}.</p>}
      </section>
    );
  }

  return (
    <section className="sf-panel sf-pov-panel" aria-label={`Your view from row ${seat.row}, seat ${seat.number}`}>
      <div className="sf-details-head">
        <div>
          <h2 className="sf-details-title">
            Row {seat.row}, seat {seat.number}
          </h2>
          <p className="sf-details-meta">
            {capitalize(seatTypeText(seat))}, {formatPrice(seat.price)}
          </p>
        </div>
        <div className="sf-pov-head-end">
          <button
            ref={toggleRef}
            type="button"
            className="sf-icon-button"
            aria-label="Hide seat details"
            aria-expanded={true}
            aria-keyshortcuts="H"
            title="Hide (H)"
            onClick={() => toggle(true)}
          >
            <ChevronDownIcon />
          </button>
        </div>
      </div>
      <p className="sf-details-summary">{traitsLine(about)}.</p>
      {about.notice && <p className="sf-notice-line">{about.notice}.</p>}

      <div className="sf-pov-details">
        {about.notice && <ScreenCoverage hits={hits} score={score} />}
        <dl className="sf-facts">
          <div>
            <dt>Screen</dt>
            <dd>{meters(facts.screenDistance)} away</dd>
          </div>
          <div>
            <dt>Legroom</dt>
            <dd>{meters(facts.legroom)} to the next row</dd>
          </div>
          <div>
            <dt>Aisle</dt>
            <dd>{aisleText(facts.seatsToAisle)}</dd>
          </div>
          {facts.exit && (
            <div>
              <dt>Nearest exit</dt>
              <dd>
                {meters(facts.exit.distance)}, {facts.exit.direction}
              </dd>
            </div>
          )}
        </dl>

        <div className="sf-pov-setting">
          <span id="sf-height-label">Your height</span>
          <div className="sf-segmented sf-segmented-inline" role="group" aria-labelledby="sf-height-label">
            {HEIGHTS.map((h) => (
              <button
                key={h.value}
                type="button"
                aria-pressed={viewer === h.value}
                onClick={() => store.getState().setViewerHeight(h.value)}
              >
                {h.label}
              </button>
            ))}
          </div>
        </div>
        {motionAvailable && <MotionToggle on={motion} />}
      </div>

      <div className="sf-pov-tools">
        <button type="button" className="sf-secondary sf-share" onClick={() => store.getState().startCompare(seat.id)}>
          <CompareIcon />
          Compare<span className="sf-sr-only"> with another seat</span>
        </button>
        {getShareUrl && <ShareButton url={getShareUrl(seat)} />}
        <SeatAction seat={seat} />
      </div>
    </section>
  );
}

/** Select the seat, let it go, or say why neither is possible. */
function SeatAction({ seat }: { seat: Seat }) {
  const store = usePickerStore();
  const selected = usePicker((s) => s.selected.includes(seat.id));
  if (selected) {
    return (
      <button type="button" className="sf-secondary sf-seat-action" onClick={() => store.getState().deselect(seat.id)}>
        Remove seat
      </button>
    );
  }
  if (seat.status === 'available') {
    return (
      <button type="button" className="sf-primary sf-seat-action" onClick={() => store.getState().toggleSeat(seat)}>
        Select seat
      </button>
    );
  }
  return <p className="sf-muted sf-seat-action">{seat.status === 'held' ? 'Being booked' : 'Taken'}</p>;
}

/** The screen as a 9×5 grid of sight lines: which parts of it something hides. Only shown when something does. */
function ScreenCoverage({ hits, score }: { hits: ObstructionHit[]; score: SeatScore }) {
  const { columns, rows } = SCREEN_SAMPLES;
  const cells: ObstructionHit[] = [];
  for (let j = rows - 1; j >= 0; j--) for (let i = 0; i < columns; i++) cells.push(hits[i * rows + j] ?? null);
  const { byPillars, byRailings } = score.obstruction;
  const parts = [
    byPillars > 0 && `a pillar (${Math.round(byPillars)}%)`,
    byRailings > 0 && `the railing (${Math.round(byRailings)}%)`,
  ].filter(Boolean);

  return (
    <figure className="sf-coverage">
      <div className="sf-coverage-grid" style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }} aria-hidden="true">
        {cells.map((hit, k) => (
          <span key={k} data-hit={hit ?? 'clear'} />
        ))}
      </div>
      <figcaption>
        {parts.length > 1 ? `Striped parts are hidden by ${parts.join(' and ')}.` : 'Striped parts are hidden from this seat.'}
      </figcaption>
    </figure>
  );
}

/** Ask for motion access (iOS needs a tap), then look around by moving the phone. */
function MotionToggle({ on }: { on: boolean }) {
  const store = usePickerStore();

  const enable = async () => {
    const DOE = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<'granted' | 'denied'> };
    if (typeof DOE.requestPermission === 'function') {
      try {
        if ((await DOE.requestPermission()) !== 'granted') {
          store.getState().notify('Motion access was not allowed. Drag to look around instead.');
          return;
        }
      } catch {
        store.getState().notify('Motion access is not available here. Drag to look around instead.');
        return;
      }
    }
    // Some devices expose the API but never send readings.
    let heard = false;
    const listen = () => {
      heard = true;
    };
    window.addEventListener('deviceorientation', listen, { once: true });
    store.getState().setMotion(true);
    window.setTimeout(() => {
      window.removeEventListener('deviceorientation', listen);
      if (!heard && store.getState().motion) {
        store.getState().setMotion(false);
        store.getState().notify("This device didn't report any motion. Drag to look around instead.");
      }
    }, 1500);
  };

  return (
    <button
      type="button"
      className="sf-secondary sf-motion"
      aria-pressed={on}
      onClick={() => (on ? store.getState().setMotion(false) : void enable())}
    >
      <MotionIcon />
      {on ? 'Moving the phone looks around' : 'Look around by moving the phone'}
    </button>
  );
}

/** Copy a link that reopens this seat view. */
function ShareButton({ url }: { url: string }) {
  const store = usePickerStore();
  const copy = () => {
    const done = () => store.getState().notify('Link copied. It opens this seat view.');
    const fail = () => store.getState().notify(`Copy this link to share the view: ${url}`);
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(url).then(done, fail);
    else fail();
  };
  return (
    <button type="button" className="sf-secondary sf-share" onClick={copy}>
      <LinkIcon />
      Copy link
    </button>
  );
}
