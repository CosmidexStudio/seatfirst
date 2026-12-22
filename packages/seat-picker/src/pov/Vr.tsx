import { XR, XROrigin, useXR, type XRStore } from '@react-three/xr';
import { useMemo } from 'react';
import { eyePosition } from '../scoring/eye';
import { useHallData, usePicker } from '../state/context';

/**
 * Real eye height above the floor of someone sitting down, in the headset's
 * floor-level space. The seat's origin goes this far below the seat's eye
 * height, so a seated viewer's eyes land where the seat puts them.
 */
const SEATED_EYE_HEIGHT = 1.2;

/** Connects the canvas to the headset and puts the viewer's head in the current seat. */
export function VrRig({ store }: { store: XRStore }) {
  return (
    <XR store={store}>
      <SeatOrigin />
    </XR>
  );
}

function SeatOrigin() {
  const { seatById } = useHallData();
  const povId = usePicker((s) => s.pov);
  const viewer = usePicker((s) => s.viewerHeight);
  const presenting = useXR((s) => s.session != null);
  const seat = povId ? seatById.get(povId) : undefined;
  const origin = useMemo(() => {
    if (!seat) return null;
    const [x, y, z] = eyePosition(seat, viewer);
    return { position: [x, y - SEATED_EYE_HEIGHT, z] as const, yaw: seat.rotationY };
  }, [seat, viewer]);

  if (!presenting || !origin) return null;
  // The headset's forward (-Z) turned to face the way the seat faces.
  return <XROrigin position={[...origin.position]} rotation={[0, origin.yaw, 0]} />;
}
