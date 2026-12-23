import { useEffect, useState, useSyncExternalStore } from 'react';
import { isoDate } from './data/showtimes';

const never = () => () => {};

/**
 * False while the page is the server's first draft, then true. For what only the
 * browser knows (held seats, tickets, saved halls): show it once this is true.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(never, () => true, () => false);
}

/** Today where the visitor is, yyyy-mm-dd; null in the server's first draft, which can't know. */
export function useToday(): string | null {
  return useSyncExternalStore(never, () => isoDate(new Date()), () => null);
}

const everyFewSeconds = (onChange: () => void) => {
  const timer = window.setInterval(onChange, 5000);
  return () => window.clearInterval(timer);
};
const minuteOfDay = () => new Date().getHours() * 60 + new Date().getMinutes();

/** Minutes since midnight where the visitor is, kept up to date; null in the server's first draft. */
export function useMinuteOfDay(): number | null {
  return useSyncExternalStore<number | null>(everyFewSeconds, minuteOfDay, () => null);
}

/** Milliseconds left until `until`, updated every second; null with no deadline. */
export function useCountdown(until: number | null | undefined): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [until]);
  return until ? Math.max(0, until - now) : null;
}

/**
 * The tab title, where only the browser knows it (a saved hall's name, say).
 * Other pages set theirs with `metadata` in their route file.
 */
export function usePageTitle(title: string): void {
  useEffect(() => {
    const wanted = `${title} | Seatfirst — by Cosmidex Studio`;
    let route = document.title;
    const apply = () => {
      if (document.title === wanted) return;
      route = document.title;
      document.title = wanted;
    };
    apply();
    // Next.js can put the route's own title in after this runs, so hold on to ours.
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      // On the way out it may have been the next page's title that was held back.
      document.title = route;
    };
  }, [title]);
}

/** 3D needs WebGL 2; and it is a big download to push on someone saving data. */
function checkHall(): boolean {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (connection?.saveData) return false;
  try {
    return document.createElement('canvas').getContext('webgl2') !== null;
  } catch {
    return false;
  }
}

let hallAllowed: boolean | undefined;
const canShowHall = () => (hallAllowed ??= checkHall());

/** Whether to put a 3D hall behind a page. Null in the server's first draft, which can't know: draw that as loading. */
export function useCanShowHall(): boolean | null {
  return useSyncExternalStore<boolean | null>(never, canShowHall, () => null);
}
