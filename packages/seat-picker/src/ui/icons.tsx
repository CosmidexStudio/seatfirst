/**
 * Legend glyphs. Each status has its own shape, so the legend never relies on
 * color alone.
 */
const base = {
  width: 18,
  height: 18,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};

/** An empty seat, ready to take. */
export function SeatIcon() {
  return (
    <svg {...base}>
      <path d="M7 4h10a1 1 0 0 1 1 1v7H6V5a1 1 0 0 1 1-1z" fill="currentColor" />
      <path d="M4 12h16v4H4z" fill="currentColor" />
      <path d="M6 16v4M18 16v4" />
    </svg>
  );
}

/** A seat with a check: your pick. */
export function SelectedIcon() {
  return (
    <svg {...base}>
      <path d="M7 4h10a1 1 0 0 1 1 1v7H6V5a1 1 0 0 1 1-1z" />
      <path d="M4 12h16v4H4z" fill="currentColor" />
      <path d="M6 16v4M18 16v4" />
      <path d="m9.5 8 2 2 3.5-3.5" />
    </svg>
  );
}

/** A clock: someone is holding this seat right now. */
export function HeldIcon() {
  return (
    <svg {...base}>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v4l3 2" />
    </svg>
  );
}

/** A person: the seat is taken. */
export function BookedIcon() {
  return (
    <svg {...base}>
      <circle cx="12" cy="7" r="3.5" fill="currentColor" />
      <path d="M5 20c0-4 3.2-7 7-7s7 3 7 7z" fill="currentColor" />
    </svg>
  );
}

/** International symbol of access. */
export function WheelchairIcon() {
  return (
    <svg {...base}>
      <circle cx="11" cy="4" r="2" fill="currentColor" stroke="none" />
      <path d="M11 7.5V13h5.5l2.5 5" />
      <path d="M11 10h4" />
      <path d="M8 10.6A5 5 0 1 0 14.6 17" />
    </svg>
  );
}

export function ResetIcon() {
  return (
    <svg {...base} width={16} height={16}>
      <path d="M4 12a8 8 0 1 0 2.4-5.7" />
      <path d="M4 4v4h4" />
    </svg>
  );
}

const small = { ...base, width: 16, height: 16 };

/** A cube: the 3D hall. */
export function CubeIcon() {
  return (
    <svg {...small}>
      <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z" />
      <path d="m4 7.5 8 4.5 8-4.5M12 12v9" />
    </svg>
  );
}

/** A grid of seats: the 2D map. */
export function MapIcon() {
  return (
    <svg {...small}>
      <path d="M4 4h16" />
      <rect x="4" y="9" width="4" height="4" rx="1" />
      <rect x="10" y="9" width="4" height="4" rx="1" />
      <rect x="16" y="9" width="4" height="4" rx="1" />
      <rect x="4" y="16" width="4" height="4" rx="1" />
      <rect x="10" y="16" width="4" height="4" rx="1" />
      <rect x="16" y="16" width="4" height="4" rx="1" />
    </svg>
  );
}

/** A group of people: seats together. */
export function GroupIcon() {
  return (
    <svg {...small}>
      <circle cx="8" cy="8" r="3" />
      <circle cx="16.5" cy="9" r="2.5" />
      <path d="M2.5 20c0-3.3 2.5-6 5.5-6s5.5 2.7 5.5 6M14 14.4c.8-.3 1.6-.4 2.5-.4 2.8 0 5 2.4 5 5.5" />
    </svg>
  );
}

export function CloseIcon() {
  return (
    <svg {...small} width={14} height={14}>
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

export function MinusIcon() {
  return (
    <svg {...small} width={14} height={14}>
      <path d="M5 12h14" />
    </svg>
  );
}

export function PlusIcon() {
  return (
    <svg {...small} width={14} height={14}>
      <path d="M5 12h14M12 5v14" />
    </svg>
  );
}

/** An eye: see the view from a seat. */
export function EyeIcon() {
  return (
    <svg {...small}>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function BackIcon() {
  return (
    <svg {...small}>
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </svg>
  );
}

/** A phone tilting: look around by moving the device. */
export function MotionIcon() {
  return (
    <svg {...small}>
      <rect x="7" y="3" width="10" height="18" rx="2" />
      <path d="M3 9c-1 2-1 4 0 6M21 9c1 2 1 4 0 6" />
    </svg>
  );
}

export function PlayIcon() {
  return (
    <svg {...small}>
      <path d="M7 4.5v15l12-7.5z" fill="currentColor" />
    </svg>
  );
}

export function PauseIcon() {
  return (
    <svg {...small}>
      <path d="M7 5v14M17 5v14" strokeWidth={3} />
    </svg>
  );
}

export function RestartIcon() {
  return (
    <svg {...small}>
      <path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" />
    </svg>
  );
}

export function VolumeIcon({ muted }: { muted: boolean }) {
  return (
    <svg {...small}>
      <path d="M4 9.5v5h4l5 4v-13l-5 4z" fill="currentColor" />
      {muted ? <path d="M17 9.5l5 5M22 9.5l-5 5" /> : <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />}
    </svg>
  );
}

export function HeadphonesIcon() {
  return (
    <svg {...small}>
      <path d="M4 15v-3a8 8 0 0 1 16 0v3" />
      <rect x="3" y="14" width="4.5" height="6.5" rx="1.5" />
      <rect x="16.5" y="14" width="4.5" height="6.5" rx="1.5" />
    </svg>
  );
}

/** Chevron pointing down: tuck a panel away. */
export function ChevronDownIcon() {
  return (
    <svg {...small}>
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

/** Chevron pointing up: bring a panel back. */
export function ChevronUpIcon() {
  return (
    <svg {...small}>
      <path d="M6 15l6-6 6 6" />
    </svg>
  );
}

/** A chain link: share a link. */
export function LinkIcon() {
  return (
    <svg {...small}>
      <path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2" />
      <path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2" />
    </svg>
  );
}

/** Two panes side by side: compare two seat views. */
export function CompareIcon() {
  return (
    <svg {...small}>
      <rect x="3" y="5" width="7.5" height="14" rx="1.5" />
      <rect x="13.5" y="5" width="7.5" height="14" rx="1.5" />
    </svg>
  );
}

/** A VR headset. */
export function HeadsetIcon() {
  return (
    <svg {...small}>
      <path d="M4 8h16a1 1 0 0 1 1 1v6a2 2 0 0 1-2 2h-3.5l-2-2.5h-3l-2 2.5H5a2 2 0 0 1-2-2V9a1 1 0 0 1 1-1z" />
    </svg>
  );
}
