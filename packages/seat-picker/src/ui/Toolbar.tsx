import { useEffect, useId, useRef, useState } from 'react';
import { findBestSeats } from '../selection/bestSeats';
import { useHallData, usePicker, usePickerStore } from '../state/context';
import { withFocus } from './focus';
import { CubeIcon, GroupIcon, MapIcon, MinusIcon, PlusIcon, ResetIcon } from './icons';

/** Top-right controls: 3D or map, "seats together", and the way back once the camera has moved. */
export function Toolbar({ canReset, onReset }: { canReset: boolean; onReset: () => void }) {
  const store = usePickerStore();
  const view = usePicker((s) => s.view);
  const can3d = usePicker((s) => s.can3d);

  return (
    <div className="sf-toolbar" role="toolbar" aria-label="Seat view options">
      {canReset && (
        <button type="button" className="sf-panel sf-button sf-reset" onClick={onReset}>
          <ResetIcon />
          <span className="sf-label">Reset view</span>
        </button>
      )}
      {can3d && (
        <div className="sf-panel sf-segmented" role="group" aria-label="View">
          <button type="button" aria-pressed={view === '3d'} onClick={() => store.getState().setView('3d')}>
            <CubeIcon />
            3D
          </button>
          <button type="button" aria-pressed={view === 'map'} onClick={() => store.getState().setView('map')}>
            <MapIcon />
            Map
          </button>
        </div>
      )}
      <SeatsTogether />
    </div>
  );
}

/** "Seats together": pick a group size, get the best block of seats side by side. */
function SeatsTogether() {
  const { rows, scores } = useHallData();
  const store = usePickerStore();
  const max = usePicker((s) => s.maxSelectable);
  const selectedCount = usePicker((s) => s.selected.length);
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(2);
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const size = Math.min(Math.max(1, count), max);

  // Close on Escape or a click elsewhere.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (root.current?.contains(document.activeElement)) toggle.current?.focus();
      setOpen(false);
    };
    const onPointer = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  const find = () => {
    const s = store.getState();
    const block = findBestSeats(rows, scores, size);
    setOpen(false);
    if (!block) {
      s.suggest(null);
      s.notify(
        size === 1
          ? 'There are no free seats left in this hall.'
          : `There are no ${size} free seats together. Try a smaller group.`,
      );
      return;
    }
    const ids = block.seats.map((x) => x.id);
    if (ids.length === s.selected.length && ids.every((id) => s.selected.includes(id))) {
      s.suggest(null);
      s.notify(ids.length === 1 ? 'You already have our pick.' : `You already have our pick for ${ids.length} together.`);
      s.flyTo(ids);
      return;
    }
    s.suggest({ ids });
    s.flyTo(ids);
  };

  return (
    <div className="sf-together" ref={root}>
      <button
        ref={toggle}
        type="button"
        className="sf-panel sf-button sf-together-button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          if (!open) setCount(Math.max(2, Math.min(selectedCount || 2, max)));
          setOpen(!open);
        }}
      >
        <GroupIcon />
        Seats together
      </button>
      {open && (
        <div id={panelId} className="sf-panel sf-popover" role="group" aria-label="Find seats together">
          <p className="sf-popover-title">Seats side by side for</p>
          <div className="sf-stepper">
            <button type="button" aria-label="One person fewer" disabled={size <= 1} onClick={() => setCount(size - 1)}>
              <MinusIcon />
            </button>
            <output aria-live="polite">
              {size} {size === 1 ? 'person' : 'people'}
            </output>
            <button type="button" aria-label="One more person" disabled={size >= max} onClick={() => setCount(size + 1)}>
              <PlusIcon />
            </button>
          </div>
          <button type="button" className="sf-primary" onClick={(e) => withFocus(e, find, '.sf-suggestion .sf-primary', '.sf-together-button')}>
            Find seats
          </button>
        </div>
      )}
    </div>
  );
}
