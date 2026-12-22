'use client';

import type { SeatPickerProps } from '@seatfirst/seat-picker';
import { HallLoader } from '@seatfirst/seat-picker/loader';
import { Suspense, lazy } from 'react';
import { BRAND_ACCENT } from '../brand';
import { useHydrated } from '../hooks';

// three.js and the 3D picker load in their own chunk, after the page.
const SeatPicker = lazy(() => import('@seatfirst/seat-picker').then((m) => ({ default: m.SeatPicker })));

/** The seat picker as this site uses it: our gold, our trailer, and the hall drawn flat until the 3D is here. */
export function Picker(props: Omit<SeatPickerProps, 'theme' | 'accentColor' | 'trailerSrc'>) {
  const loader = <HallLoader hall={props.hall} />;
  // 3D needs a browser, so the server draws the loader.
  if (!useHydrated()) return loader;
  return (
    <Suspense fallback={loader}>
      <SeatPicker theme="dark" accentColor={BRAND_ACCENT} trailerSrc="/media/trailer.mp4" {...props} />
    </Suspense>
  );
}
