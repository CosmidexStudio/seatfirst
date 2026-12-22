import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { floorYAt } from '../layout/geometry';
import type { Hall } from '../types';
import { useHallData, usePicker } from '../state/context';
import { OVERVIEW_FOV } from './overview';
import { overviewView } from './views';

/** What we need from the default (orbit) controls. */
interface OrbitLike extends THREE.EventDispatcher<{ start: object }> {
  target: THREE.Vector3;
  minDistance: number;
  maxDistance: number;
  update(): void;
}

interface Flight {
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
  t: number;
  duration: number;
}

/** How far past the overview the user may zoom out. */
const ZOOM_OUT_SLACK = 1.12;
const MIN_DISTANCE = 2.5;
/** Meters the camera may drift from the overview and still count as being there. */
const HOME_SLACK = 0.4;

/** Vertical field of view in a seat: about 72 degrees across, within 55-80 vertically. */
function seatedFov(aspect: number): number {
  const vertical = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(36)) / aspect);
  return THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(vertical), 55, 80);
}

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * Owns the overview camera:
 * - in place when a hall first appears (the loader shows the same view, so its
 *   seats turn into the real ones), a glide back whenever `resetToken` changes, and a fly-to when the store asks for seats (jumps
 *   instead with reduced motion); any drag cancels a flight;
 * - limits: zoom range, panning kept inside the hall, and the camera kept above
 *   the stepped floor. Orbiting is free all the way round: seen from the screen
 *   end, the front wall, masking, screen and drapes are back faces and get
 *   culled, so you look straight at the seats as if from the stage.
 */
export function CameraRig({
  hall,
  resetToken,
  reducedMotion,
  onAway,
}: {
  hall: Hall;
  resetToken: number;
  reducedMotion: boolean;
  /** Called when the camera leaves the overview (true) and when it is back (false). */
  onAway: (away: boolean) => void;
}) {
  const camera = useThree((s) => s.camera);
  const getState = useThree((s) => s.get);
  // Re-run the effects once the orbit controls exist; read them from state when used.
  const hasControls = useThree((s) => s.controls !== null);
  const flight = useRef<Flight | null>(null);
  const introduced = useRef<string | null>(null);
  const maxDistance = useRef(Infinity);
  const home = useRef<{ position: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const away = useRef(false);

  useEffect(() => {
    const controls = getControls(getState);
    if (!controls) return;
    const { width, height } = getState().size;
    const view = overviewView(hall, height > 0 ? width / height : undefined);
    const isIntro = introduced.current !== hall.id;
    introduced.current = hall.id;
    home.current = view;

    maxDistance.current = view.position.distanceTo(view.target) * ZOOM_OUT_SLACK;
    controls.minDistance = MIN_DISTANCE;

    if (reducedMotion || isIntro) {
      controls.maxDistance = maxDistance.current;
      camera.position.copy(view.position);
      controls.target.copy(view.target);
      controls.update();
      flight.current = null;
      return;
    }

    controls.maxDistance = Infinity; // the zoom limit applies once the camera lands
    controls.update();
    flight.current = {
      fromPos: camera.position.clone(),
      toPos: view.position,
      fromTarget: controls.target.clone(),
      toTarget: view.target,
      t: 0,
      duration: 1.2,
    };
  }, [hall, resetToken, reducedMotion, camera, hasControls, getState]);

  // Let the user take over at any time.
  useEffect(() => {
    const controls = getControls(getState);
    if (!controls) return;
    const cancel = () => {
      if (!flight.current) return;
      flight.current = null;
      controls.maxDistance = maxDistance.current;
    };
    controls.addEventListener('start', cancel);
    return () => controls.removeEventListener('start', cancel);
  }, [hasControls, getState]);

  // Fly to seats on request (e.g. "best seats together"): from behind and above
  // them, facing the screen like the overview, close enough to pick them out.
  const seatFlight = usePicker((s) => s.flight);
  const { seatById } = useHallData();
  const handledFlight = useRef<number | null>(null);
  useEffect(() => {
    const controls = getControls(getState);
    if (!controls || !seatFlight || handledFlight.current === seatFlight.token) return;
    handledFlight.current = seatFlight.token;
    const seats = seatFlight.ids.flatMap((id) => seatById.get(id) ?? []);
    if (seats.length === 0) return;

    const center = new THREE.Vector3();
    for (const s of seats) center.add(new THREE.Vector3(...s.position));
    center.divideScalar(seats.length);
    const first = seats[0]!.position;
    const last = seats[seats.length - 1]!.position;
    const spread = Math.hypot(first[0] - last[0], first[2] - last[2]);

    const { width, height } = getState().size;
    const view = overviewView(hall, height > 0 ? width / height : undefined);
    const direction = view.position.clone().sub(view.target).normalize();
    const toTarget = center.clone().setY(center.y + 0.9);
    const distance = THREE.MathUtils.clamp(6.5 + spread * 1.2, MIN_DISTANCE + 1, maxDistance.current);
    const toPos = toTarget.clone().addScaledVector(direction, distance);

    if (reducedMotion) {
      camera.position.copy(toPos);
      controls.target.copy(toTarget);
      controls.update();
      flight.current = null;
      return;
    }
    controls.maxDistance = Infinity;
    flight.current = {
      fromPos: camera.position.clone(),
      toPos,
      fromTarget: controls.target.clone(),
      toTarget,
      t: 0,
      duration: 1.4,
    };
  }, [seatFlight, seatById, hall, reducedMotion, camera, hasControls, getState]);

  // The seat view: remember the overview on the way in, glide back to it on the way out.
  const pov = usePicker((s) => s.pov);
  const saved = useRef<{ hallId: string; position: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const wasPov = useRef(false);
  useEffect(() => {
    const controls = getControls(getState);
    if (!controls) return;
    const entering = pov !== null && !wasPov.current;
    const leaving = pov === null && wasPov.current;
    wasPov.current = pov !== null;
    if (entering) {
      saved.current = { hallId: hall.id, position: camera.position.clone(), target: controls.target.clone() };
      flight.current = null;
      return;
    }
    // After a hall change the intro flight takes over instead.
    if (!leaving || !saved.current || saved.current.hallId !== hall.id) return;
    const { position, target } = saved.current;
    if (reducedMotion) {
      camera.position.copy(position);
      controls.target.copy(target);
      controls.update();
      return;
    }
    // Start the orbit target straight ahead of the seated view so the turn is smooth.
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    controls.maxDistance = Infinity;
    flight.current = {
      fromPos: camera.position.clone(),
      toPos: position.clone(),
      fromTarget: camera.position.clone().addScaledVector(forward, position.distanceTo(target)),
      toTarget: target.clone(),
      t: 0,
      duration: 1.4,
    };
  }, [pov, hall.id, reducedMotion, camera, hasControls, getState]);

  useFrame((state, delta) => {
    // Field of view: wider when seated, so it feels like being there; wider still on portrait screens.
    const cam = state.camera as THREE.PerspectiveCamera;
    const fov = pov ? seatedFov(state.size.width / Math.max(1, state.size.height)) : OVERVIEW_FOV;
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = THREE.MathUtils.damp(cam.fov, fov, 4, delta);
      cam.updateProjectionMatrix();
    }

    const controls = state.controls as unknown as OrbitLike | null;
    if (!controls || pov) return; // the seat view's own rig drives the camera
    if (home.current) {
      const { position, target } = home.current;
      const isAway =
        camera.position.distanceTo(position) > HOME_SLACK || controls.target.distanceTo(target) > HOME_SLACK;
      if (isAway !== away.current) {
        away.current = isAway;
        onAway(isAway);
      }
    }
    const f = flight.current;
    if (f) {
      f.t = Math.min(1, f.t + delta / f.duration);
      const k = easeInOutCubic(f.t);
      camera.position.lerpVectors(f.fromPos, f.toPos, k);
      controls.target.lerpVectors(f.fromTarget, f.toTarget, k);
      controls.update();
      if (f.t >= 1) {
        flight.current = null;
        controls.maxDistance = maxDistance.current;
      }
      return;
    }
    keepInBounds(hall, camera, controls.target);
  });

  return null;
}

function getControls(getState: () => { controls: unknown }): OrbitLike | null {
  return getState().controls as OrbitLike | null;
}

/** Keep the orbit target inside the hall and the camera out of the stepped floor. */
function keepInBounds(hall: Hall, camera: THREE.Camera, target: THREE.Vector3) {
  const { width, depth, height } = hall.room;
  const screenZ = hall.screen.z;
  target.x = THREE.MathUtils.clamp(target.x, -width / 2 + 0.5, width / 2 - 0.5);
  target.y = THREE.MathUtils.clamp(target.y, 0.5, height * 0.85);
  target.z = THREE.MathUtils.clamp(target.z, screenZ + 2, depth - 0.5);

  const p = camera.position;
  const insideFootprint = Math.abs(p.x) < width / 2 && p.z > 0 && p.z < depth;
  if (insideFootprint) {
    const minY = floorYAt(hall.risers, p.x, p.z) + 1.0;
    if (p.y < minY) p.y = minY;
  }
}
