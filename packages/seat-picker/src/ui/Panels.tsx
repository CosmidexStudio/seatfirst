import { useEffect, useId, useState } from 'react';
import { traitsLine } from '../selection/traits';
import { useHallData, usePicker, usePickerStore } from '../state/context';
import type { Seat } from '../types';
import { withFocus } from './focus';
import { CloseIcon, CompareIcon, EyeIcon, HeldIcon } from './icons';

/** Short messages (a seat that can't be picked, the hold running out). Fades after a few seconds. */
export function NoticeBanner() {
  const notice = usePicker((s) => s.notice);
  const store = usePickerStore();
  useEffect(() => {
    if (!notice) return;
    // Longer messages stay longer: about as long as it takes to read them twice.
    const time = Math.max(5000, notice.text.length * 110);
    const timer = window.setTimeout(() => store.getState().dismissNotice(notice.id), time);
    return () => window.clearTimeout(timer);
  }, [notice, store]);

  return (
    <div className="sf-live" role="status" aria-live="polite">
      {notice && (
        <p className="sf-panel sf-notice" key={notice.id}>
          {notice.text}
          <button type="button" className="sf-icon-button" aria-label="Dismiss" onClick={() => store.getState().dismissNotice()}>
            <CloseIcon />
          </button>
        </p>
      )}
    </div>
  );
}

/** "Row G, seats 9-12" for seats in one row. */
function describeBlock(seats: Seat[]): string {
  if (seats.length === 0) return '';
  const first = seats[0]!;
  const last = seats[seats.length - 1]!;
  return seats.length === 1
    ? `Row ${first.row}, seat ${first.number}`
    : `Row ${first.row}, seats ${first.number}–${last.number}`;
}

/** The result of "Seats together": accept it or dismiss it. */
export function SuggestionPanel() {
  const { seatById, traits } = useHallData();
  const suggestion = usePicker((s) => s.suggestion);
  const hasSelection = usePicker((s) => s.selected.length > 0);
  const store = usePickerStore();
  const textId = useId();
  if (!suggestion) return null;
  const seats = suggestion.ids.flatMap((id) => seatById.get(id) ?? []);
  const middle = seats[Math.floor((seats.length - 1) / 2)];
  const about = middle && traits.get(middle.id);

  return (
    <section className="sf-panel sf-suggestion" aria-label="Suggested seats">
      <p id={textId}>
        <strong>
          {seats.length === 1 ? 'A seat for you' : `${seats.length} together`}: {describeBlock(seats)}.
        </strong>{' '}
        {about && `${traitsLine(about)}.`}
      </p>
      <div className="sf-actions">
        <button type="button" className="sf-secondary" onClick={(e) => withFocus(e, () => store.getState().suggest(null))}>
          Dismiss
        </button>
        <button
          type="button"
          className="sf-primary"
          aria-describedby={textId}
          onClick={(e) => withFocus(e, () => store.getState().acceptSuggestion(), '.sf-tray .sf-primary')}
        >
          {hasSelection ? 'Replace my seats' : seats.length === 1 ? 'Select this seat' : 'Select these seats'}
        </button>
      </div>
    </section>
  );
}

/** Selected seats, their total, the hold countdown and the confirm button. */
export function SelectionTray({ onConfirm }: { onConfirm?: (seats: Seat[]) => void }) {
  const { seatById, formatPrice } = useHallData();
  const selected = usePicker((s) => s.selected);
  const max = usePicker((s) => s.maxSelectable);
  const can3d = usePicker((s) => s.can3d);
  const store = usePickerStore();
  // One question at a time: a suggestion is answered first.
  const suggesting = usePicker((s) => s.suggestion !== null);
  if (selected.length === 0 || suggesting) return null;
  const seats = selected.flatMap((id) => seatById.get(id) ?? []);
  const total = seats.reduce((sum, s) => sum + s.price, 0);

  return (
    <section className="sf-panel sf-tray" aria-label="Your seats">
      <div className="sf-tray-head">
        <h2>
          Your seats <span className="sf-muted">{seats.length} of {max}</span>
        </h2>
        <HoldTimer />
      </div>
      <ul className="sf-chips">
        {seats.map((seat) => (
          <li key={seat.id}>
            <span>
              {seat.row}
              {seat.number}
            </span>
            <span className="sf-muted sf-chip-price">{formatPrice(seat.price)}</span>
            {can3d && (
              <button
                type="button"
                className="sf-icon-button"
                aria-label={`See the view from row ${seat.row}, seat ${seat.number}`}
                title="See the view"
                onClick={() => store.getState().enterPov(seat.id)}
              >
                <EyeIcon />
              </button>
            )}
            <button
              type="button"
              className="sf-icon-button"
              aria-label={`Remove row ${seat.row}, seat ${seat.number}`}
              onClick={(e) => withFocus(e, () => store.getState().deselect(seat.id), '.sf-chips [data-remove]')}
              data-remove
            >
              <CloseIcon />
            </button>
          </li>
        ))}
      </ul>
      <div className="sf-tray-foot">
        <p>
          <span className="sf-muted">Total</span> <strong>{formatPrice(total)}</strong>
        </p>
        <div className="sf-actions">
          <button type="button" className="sf-secondary" onClick={(e) => withFocus(e, () => store.getState().clearSelection())}>
            Clear
          </button>
          {onConfirm && (
            <button type="button" className="sf-primary" onClick={() => onConfirm(seats)}>
              Confirm seats
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

/** "Held for 9:41", counting down; releases the seats at zero. */
function HoldTimer() {
  const expiresAt = usePicker((s) => s.holdExpiresAt);
  const store = usePickerStore();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (expiresAt === null) return;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      if (t >= expiresAt) store.getState().expireHold();
    };
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt, store]);

  if (expiresAt === null) return null;
  const left = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  const minutes = Math.floor(left / 60);
  const seconds = String(left % 60).padStart(2, '0');
  return (
    <p className="sf-timer" data-urgent={left <= 60}>
      <HeldIcon />
      <span>
        Held for{' '}
        <time dateTime={`PT${minutes}M${left % 60}S`}>
          {minutes}:{seconds}
        </time>
      </span>
    </p>
  );
}

/** While picking the second seat to compare: what to do, and a way out. */
export function ComparePrompt() {
  const { seatById } = useHallData();
  const store = usePickerStore();
  const first = usePicker((s) => (s.compare && s.compare.second === null ? s.compare.first : null));
  const view = usePicker((s) => s.view);

  useEffect(() => {
    if (!first) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') store.getState().exitCompare();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [first, store]);

  const seat = first ? seatById.get(first) : undefined;
  if (!seat) return null;
  return (
    <section className="sf-panel sf-compare-prompt" aria-live="polite">
      <CompareIcon />
      <p>
        <strong>
          Pick a seat to compare with row {seat.row}, seat {seat.number}.
        </strong>{' '}
        <span className="sf-muted">
          {view === 'map' ? 'Click it on the map' : 'Click it in the hall, or move to it with the arrow keys and press V'}.
        </span>
      </p>
      <button type="button" className="sf-secondary" onClick={() => store.getState().exitCompare()}>
        Cancel
      </button>
    </section>
  );
}
