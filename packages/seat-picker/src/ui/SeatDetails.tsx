import { STATUS_TEXT, seatTypeText } from '../selection/navigation';
import { traitsLine } from '../selection/traits';
import { useHallData, usePicker, usePickerStore } from '../state/context';
import type { Seat } from '../types';
import { BookedIcon, CompareIcon, EyeIcon, HeldIcon, SeatIcon, SelectedIcon, WheelchairIcon } from './icons';

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * The seat under the pointer, or the one with keyboard or touch focus. A
 * focused seat (tapped, or reached by keyboard) also gets a "See the view"
 * button; a hovered one doesn't, as the pointer can't reach a card that follows it.
 */
export function ActiveSeatDetails({ action }: { action: 'click' | 'tap' }) {
  const hovered = usePicker((s) => s.hovered);
  const focused = usePicker((s) => s.focused);
  const id = hovered ?? focused;
  if (!id) return null;
  return (
    <>
      {/* Screen readers hear the seat from the seat itself (map button or 3D announcement). */}
      <div aria-hidden="true">
        <SeatDetails seatId={id} action={action} />
      </div>
      {!hovered && focused && <SeeView seatId={focused} />}
    </>
  );
}

/** Sit in the seat, or compare it with the one waiting. Nothing where the hall can't be drawn. */
function SeeView({ seatId, quiet = false }: { seatId: string; quiet?: boolean }) {
  const store = usePickerStore();
  const comparing = usePicker((s) => s.compare !== null);
  const can3d = usePicker((s) => s.can3d);
  if (!can3d) return null;
  return (
    <button
      type="button"
      className={`${quiet ? 'sf-secondary' : 'sf-primary'} sf-see-view`}
      onClick={() => (comparing ? store.getState().pickCompare(seatId) : store.getState().enterPov(seatId))}
    >
      {comparing ? <CompareIcon /> : <EyeIcon />}
      {comparing ? 'Compare' : 'See the view'}
      {comparing && <span className="sf-sr-only"> with this seat</span>}
    </button>
  );
}

/** The seat last tapped, in one bar at the bottom of a phone: what it is, what it's like, and its view. */
export function SeatBar() {
  const { seatById, traits, formatPrice } = useHallData();
  const focused = usePicker((s) => s.focused);
  // A suggestion is answered first.
  const suggesting = usePicker((s) => s.suggestion !== null);
  const selected = usePicker((s) => s.focused !== null && s.selected.includes(s.focused));
  const seat = focused ? seatById.get(focused) : undefined;
  const about = focused ? traits.get(focused) : undefined;
  if (!seat || !about || suggesting) return null;
  const taken = !selected && seat.status !== 'available';
  return (
    <section className="sf-panel sf-seat-bar" aria-label={`Row ${seat.row}, seat ${seat.number}`}>
      <div>
        <p className="sf-details-title">
          Row {seat.row}, seat {seat.number}
        </p>
        <p className="sf-details-meta">
          {capitalize(seatTypeText(seat))}, {taken ? STATUS_TEXT[seat.status] : formatPrice(seat.price)}
        </p>
      </div>
      {/* "Confirm seats" is right below, and is the main button. */}
      <SeeView seatId={seat.id} quiet />
      <p className="sf-details-summary">{traitsLine(about)}.</p>
      {about.notice && <p className="sf-notice-line">{about.notice}.</p>}
    </section>
  );
}

/** Row and number, type and price, what the seat is like, and its status. */
export function SeatDetails({ seatId, action }: { seatId: string; action: 'click' | 'tap' }) {
  const { seatById, traits, formatPrice, palette } = useHallData();
  const selected = usePicker((s) => s.selected.includes(seatId));
  const seat = seatById.get(seatId);
  const about = traits.get(seatId);
  if (!seat || !about) return null;

  return (
    <div className="sf-details">
      <div className="sf-details-head">
        <div>
          <p className="sf-details-title">
            Row {seat.row}, seat {seat.number}
          </p>
          <p className="sf-details-meta">
            {capitalize(seatTypeText(seat))}, {formatPrice(seat.price)}
          </p>
        </div>
      </div>
      <p className="sf-details-summary">{traitsLine(about)}.</p>
      {about.notice && <p className="sf-notice-line">{about.notice}.</p>}
      <StatusLine seat={seat} selected={selected} action={action} palette={palette} />
    </div>
  );
}

function StatusLine({
  seat,
  selected,
  action,
  palette,
}: {
  seat: Seat;
  selected: boolean;
  action: 'click' | 'tap';
  palette: ReturnType<typeof useHallData>['palette'];
}) {
  const verb = action === 'tap' ? 'Tap' : 'Click';
  let icon = <SeatIcon />;
  let color = palette.seat.available;
  let text = action === 'tap' ? 'Tap to select' : 'Click to select, double-click to see the view';
  if (selected) {
    icon = <SelectedIcon />;
    color = palette.seat.selected;
    text = `Selected. ${verb} again to remove`;
  } else if (seat.status === 'booked') {
    icon = <BookedIcon />;
    color = palette.ui.muted;
    text = 'Booked';
  } else if (seat.status === 'held') {
    icon = <HeldIcon />;
    color = palette.seat.held;
    text = 'Someone is booking this seat right now';
  } else if (seat.status === 'blocked') {
    icon = <BookedIcon />;
    color = palette.ui.muted;
    text = 'Not for sale';
  } else if (seat.type === 'wheelchair') {
    icon = <WheelchairIcon />;
    color = palette.accessible;
    text = `Space for a wheelchair, no fixed seat. ${verb} to select`;
  } else if (seat.type === 'companion') {
    icon = <WheelchairIcon />;
    color = palette.accessible;
    text = `Next to a wheelchair space. ${verb} to select`;
  }
  return (
    <p className="sf-details-status">
      <span style={{ color }}>{icon}</span>
      {text}
    </p>
  );
}
