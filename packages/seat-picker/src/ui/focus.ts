import type { MouseEvent } from 'react';
import { flushSync } from 'react-dom';

/**
 * Do something that takes the pressed button away. Pressed from the keyboard,
 * the focus goes on to the first of `next` that is there (selectors inside the
 * picker), else back to the seats, so it is never lost. A click or a tap has
 * no use for that, and on the map it would open a seat's details.
 */
export function withFocus(e: MouseEvent<HTMLElement>, action: () => void, ...next: string[]): void {
  const root = e.currentTarget.closest('.sf-root');
  if (e.detail !== 0 || !root) {
    action();
    return;
  }
  flushSync(action);
  for (const selector of [...next, '.sf-map-seat[tabindex="0"]', '.sf-canvas']) {
    const el = root.querySelector<HTMLElement>(selector);
    if (el) {
      el.focus();
      return;
    }
  }
}
