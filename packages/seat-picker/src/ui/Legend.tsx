import type { ReactNode } from 'react';
import { isAccessible } from '../selection/rows';
import { useHallData, usePicker } from '../state/context';
import { BookedIcon, HeldIcon, SeatIcon, SelectedIcon, WheelchairIcon } from './icons';

interface LegendItem {
  label: string;
  icon: ReactNode;
  color: string;
  /** Spoken only: how many there are, and what the word means. */
  description: string;
}

/** What the seat colors mean. */
export function Legend() {
  const { hall, palette } = useHallData();
  const selectedCount = usePicker((s) => s.selected.length);

  let available = 0;
  let held = 0;
  let booked = 0;
  let wheelchair = 0;
  for (const s of hall.seats) {
    if (s.status === 'booked') booked++;
    else if (s.status === 'held') held++;
    else if (s.status === 'available') {
      if (isAccessible(s)) wheelchair++;
      else available++;
    }
  }

  const items: LegendItem[] = [
    { label: 'Available', icon: <SeatIcon />, color: palette.seat.available, description: `${available} seats you can pick` },
    { label: 'Selected', icon: <SelectedIcon />, color: palette.seat.selected, description: `${selectedCount} of your seats` },
    { label: 'Held', icon: <HeldIcon />, color: palette.seat.held, description: `${held} seats someone is booking right now` },
    { label: 'Booked', icon: <BookedIcon />, color: palette.ui.muted, description: `${booked} seats already taken` },
    {
      label: 'Wheelchair',
      icon: <WheelchairIcon />,
      color: palette.accessible,
      description: `${wheelchair} free wheelchair spaces and companion seats`,
    },
  ];

  return (
    <ul className="sf-panel sf-legend" aria-label="Seat key">
      {items.map((item) => (
        <li key={item.label} data-key={item.label.toLowerCase()}>
          <span className="sf-legend-icon" style={{ color: item.color }}>
            {item.icon}
          </span>
          <span>
            {item.label}
            <span className="sf-sr-only">: {item.description}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
