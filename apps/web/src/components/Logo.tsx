/** The Seatfirst mark (a cinema seat under a spotlight, on a gilt plate) and wordmark. */
export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="size-8 drop-shadow-[0_4px_14px_rgb(229_154_47/0.45)]" aria-hidden="true">
        <defs>
          <linearGradient id="logo-gilt" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffe9a8" />
            <stop offset="0.45" stopColor="#f6c453" />
            <stop offset="1" stopColor="#d98a22" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="9" fill="url(#logo-gilt)" />
        <path d="M16 6 9.5 15h13z" fill="#1d1404" opacity="0.14" />
        <circle cx="16" cy="6.5" r="1.9" fill="#1d1404" />
        <path d="M9.5 24v-6.2a3.3 3.3 0 0 1 3.3-3.3h6.4a3.3 3.3 0 0 1 3.3 3.3V24" fill="none" stroke="#8f1028" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M7.5 20.5h17v4.2h-17z" fill="#8f1028" />
      </svg>
      {!compact && (
        <span className="font-display text-[1.75rem] leading-none font-extrabold tracking-[-0.005em] text-screen">Seatfirst</span>
      )}
    </span>
  );
}
