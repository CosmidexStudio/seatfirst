import { createXRStore, type XRStore } from '@react-three/xr';

export type { XRStore };

/**
 * One headset session store per picker. No controllers or hands: in the
 * seat you only look around (their models would also load from a CDN).
 */
export function createVrStore(): XRStore {
  return createXRStore({
    offerSession: false,
    enterGrantedSession: false,
    emulate: false,
    controller: false,
    hand: false,
    // Seated and looking at a screen: a steady frame rate beats the highest one.
    frameRate: 'mid',
  });
}
