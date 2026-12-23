import { useEffect, useState } from 'react';
import { usePickerStore } from './context';

/** Long enough for the camera to come to a stop and the lights to change. */
const REST_AFTER_MS = 5000;

/**
 * True once nothing has happened for a while: no pointer, no key, nothing
 * chosen. The hall then stops being redrawn, which spares a phone's battery,
 * until something does. Never while `busy`.
 */
export function useRest(busy: boolean): boolean {
  const store = usePickerStore();
  const [resting, setResting] = useState(false);

  useEffect(() => {
    if (busy) return;
    let timer = 0;
    const count = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setResting(true), REST_AFTER_MS);
    };
    const wake = () => {
      setResting(false);
      count();
    };
    count();
    const events = ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'keydown'] as const;
    for (const name of events) window.addEventListener(name, wake, { passive: true });
    const unsubscribe = store.subscribe(wake);
    return () => {
      window.clearTimeout(timer);
      for (const name of events) window.removeEventListener(name, wake);
      unsubscribe();
      setResting(false);
    };
  }, [busy, store]);

  return resting && !busy;
}
