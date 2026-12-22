const base = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};

export function BackIcon() {
  return (
    <svg {...base} className="size-4">
      <path d="M19 12H5M11 18l-6-6 6-6" />
    </svg>
  );
}

export function ShareIcon() {
  return (
    <svg {...base} className="size-4">
      <path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2" />
      <path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2" />
    </svg>
  );
}

export function CheckIcon() {
  return (
    <svg {...base} className="size-4">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}
