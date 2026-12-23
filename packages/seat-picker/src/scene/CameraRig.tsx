import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { floorYAt } from '../layout/geometry';
import type { Hall } from '../types';
import { useHallData, usePicker } from '../state/context';
import { closeUpDistance } from './closeUp';
import { OVERVIEW_FOV } from './overview';
import { overviewView } from './views';

/** What we need from the default (orbit) controls. */
interface OrbitLike extends THREE.EventDispatcher<{ start: object }> {
  target: THREE.Vector3;
  minDistance: number;
  maxDistance: number;
  touches: { ONE?: THREE.TOUCH | null; TWO?: THREE.TOUCH | null };
  update(): void;
}

/** CSS pixels of the view that panels cover, along its bottom and its right side. */
export interface Covered {
  bottom: number;
  right: number;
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
/** Nearer than this part of the way in, one finger slides along the rows instead of turning the hall. */
const CLOSE_IN = 0.75;
/** Longest step to animate at once, in seconds: a late frame shouldn't skip the way there. */
const LONGEST_STEP = 0.05;

/** Vertical field of view in a seat: about 72 degrees across, within 55-80 vertically. */
function seatedFov(aspect: number): number {
  const vertical = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(36)) / aspect);
  return THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(vertical), 55, 80);
}

const _wanted = new THREE.Vector2();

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
  covered,
}: {
  hall: Hall;
  resetToken: number;
  reducedMotion: boolean;
  /** Called when the camera leaves the overview (true) and when it is back (false). */
  onAway: (away: boolean) => void;
  /** What panels cover: the hall moves out from behind them. */
  covered: RefObject<Covered>;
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
  const pov = usePicker((s) => s.pov);
  const saved = useRef<{ hallId: string; position: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const wasPov = useRef(false);
  const shift = useRef(new THREE.Vector2());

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

  // The view changes shape when a phone is turned: keep the overview fitted to it.
  const aspect = useThree((s) => (s.size.height > 0 ? s.size.width / s.size.height : 0));
  useEffect(() => {
    const controls = getControls(getState);
    if (!controls || !home.current || aspect === 0) return;
    const view = overviewView(hall, aspect);
    if (view.position.distanceTo(home.current.position) < 0.01) return;
    home.current = view;
    maxDistance.current = view.position.distanceTo(view.target) * ZOOM_OUT_SLACK;
    if (away.current) return;
    if (wasPov.current) {
      saved.current = { hallId: hall.id, ...view };
      return;
    }
    flight.current = null;
    controls.maxDistance = maxDistance.current;
    camera.position.copy(view.position);
    controls.target.copy(view.target);
    controls.update();
  }, [aspect, hall, camera, getState]);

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

    const { size } = getState();
    const view = overviewView(hall, size.height > 0 ? size.width / size.height : undefined);
    const direction = view.position.clone().sub(view.target).normalize();
    const toTarget = center.clone().setY(center.y + 0.9);
    const distance = THREE.MathUtils.clamp(closeUpDistance(spread, size), MIN_DISTANCE + 1, maxDistance.current);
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

    const { width, height } = state.size;
    _wanted.set(pov ? 0 : covered.current.right / 2, pov ? 0 : covered.current.bottom / 2);
    const s = shift.current;
    const resized = cam.view?.enabled && (cam.view.fullWidth !== width || cam.view.fullHeight !== height);
    if (!s.equals(_wanted) || resized) {
      const k = reducedMotion ? 1 : 1 - Math.exp(-6 * Math.min(delta, LONGEST_STEP));
      s.lerp(_wanted, k);
      if (s.distanceTo(_wanted) < 0.5) s.copy(_wanted);
      if (s.x === 0 && s.y === 0) cam.clearViewOffset();
      else cam.setViewOffset(width, height, s.x, s.y, width, height);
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
      const close = camera.position.distanceTo(controls.target) < position.distanceTo(target) * CLOSE_IN;
      controls.touches.ONE = close ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
      controls.touches.TWO = close ? THREE.TOUCH.DOLLY_ROTATE : THREE.TOUCH.DOLLY_PAN;
    }
    const f = flight.current;
    if (f) {
      f.t = Math.min(1, f.t + Math.min(delta, LONGEST_STEP) / f.duration);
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
  const { x, y, z } = target;
  target.x = THREE.MathUtils.clamp(target.x, -width / 2 + 0.5, width / 2 - 0.5);
  target.y = THREE.MathUtils.clamp(target.y, 0.5, height * 0.85);
  target.z = THREE.MathUtils.clamp(target.z, screenZ + 2, depth - 0.5);

  // At the edge of the hall the camera stops with its target, rather than turning toward it.
  const p = camera.position;
  p.x += target.x - x;
  p.y += target.y - y;
  p.z += target.z - z;
  const insideFootprint = Math.abs(p.x) < width / 2 && p.z > 0 && p.z < depth;
  if (insideFootprint) {
    const minY = floorYAt(hall.risers, p.x, p.z) + 1.0;
    if (p.y < minY) p.y = minY;
  }
}
