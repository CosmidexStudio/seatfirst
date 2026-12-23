import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { eyePosition } from '../scoring/eye';
import { useHallData, usePicker, usePickerStore } from '../state/context';
import { clampLook, deviceQuaternion, headingPitch, lookAt, lookQuaternion, type Look } from './orientation';

interface Flight {
  from: THREE.Vector3;
  /** Bezier control point: above and behind the seat, so the camera comes down into it, not through the rows. */
  via: THREE.Vector3;
  fromQuat: THREE.Quaternion;
  t: number;
  duration: number;
}

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * The seat view's camera: flies into the seat's eye position, then looks
 * around by drag (mouse or touch) or by moving the phone, within a realistic
 * head range. Mounted only while sitting; lazy-loaded with the seat view.
 */
export function PovRig({ reducedMotion }: { reducedMotion: boolean }) {
  const { hall, seatById } = useHallData();
  const store = usePickerStore();
  const povId = usePicker((s) => s.pov);
  const viewer = usePicker((s) => s.viewerHeight);
  const motion = usePicker((s) => s.motion);
  const getState = useThree((s) => s.get);

  const seat = povId ? seatById.get(povId) : undefined;
  const seatId = seat?.id;
  const seatYaw = seat?.rotationY ?? 0;
  const eye = useMemo(() => (seat ? new THREE.Vector3(...eyePosition(seat, viewer)) : null), [seat, viewer]);
  const screenCenter = useMemo(
    () => new THREE.Vector3(0, hall.screen.bottomY + hall.screen.height / 2, hall.screen.z),
    [hall.screen],
  );

  const look = useRef<Look>({ yaw: 0, pitch: 0 });
  const flight = useRef<Flight | null>(null);

  // Every new seat: face the screen and fly in from wherever the camera is.
  useEffect(() => {
    if (!seatId) return;
    const s = seatById.get(seatId);
    if (!s) return;
    const { camera } = getState();
    const to = new THREE.Vector3(...eyePosition(s, store.getState().viewerHeight));
    look.current = clampLook(lookAt(to, screenCenter, seatYaw));
    if (reducedMotion) {
      camera.position.copy(to);
      lookQuaternion(seatYaw, look.current, camera.quaternion);
      flight.current = null;
      return;
    }
    const from = camera.position.clone();
    const distance = from.distanceTo(to);
    const behind = new THREE.Vector3(Math.sin(seatYaw), 0, Math.cos(seatYaw));
    const via = to
      .clone()
      .addScaledVector(behind, Math.min(2.5, distance * 0.2))
      .add(new THREE.Vector3(0, Math.min(3, 0.6 + distance * 0.15), 0));
    flight.current = {
      from,
      via,
      fromQuat: camera.quaternion.clone(),
      t: 0,
      duration: THREE.MathUtils.clamp(0.9 + distance * 0.05, 1, 2.2),
    };
  }, [seatId, seatYaw, seatById, screenCenter, reducedMotion, getState, store]);

  // Drag to look (mouse and touch). "Grab the world": drag right to look left.
  useEffect(() => {
    const el = getState().gl.domElement;
    let last: { x: number; y: number; id: number } | null = null;
    const down = (e: PointerEvent) => {
      if (store.getState().motion) return;
      last = { x: e.clientX, y: e.clientY, id: e.pointerId };
    };
    const move = (e: PointerEvent) => {
      if (!last || e.pointerId !== last.id) return;
      const k = (Math.PI * 0.8) / Math.max(1, el.clientHeight); // a full-height drag turns ~145 degrees
      look.current = clampLook({
        yaw: look.current.yaw + (e.clientX - last.x) * k,
        pitch: look.current.pitch + (e.clientY - last.y) * k,
      });
      last = { x: e.clientX, y: e.clientY, id: e.pointerId };
    };
    const up = (e: PointerEvent) => {
      if (last?.id === e.pointerId) last = null;
    };
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [getState, store]);

  // Move the phone to look. The heading has no fixed zero, so the first
  // reading is taken as "where you are looking now".
  useEffect(() => {
    if (!motion) return;
    let offset: number | null = null;
    const q = new THREE.Quaternion();
    const onOrientation = (e: DeviceOrientationEvent) => {
      if (e.alpha === null || e.beta === null || e.gamma === null) return;
      const angle = window.screen.orientation?.angle ?? 0;
      const { heading, pitch } = headingPitch(deviceQuaternion(e.alpha, e.beta, e.gamma, angle, q));
      if (offset === null) offset = heading - look.current.yaw;
      look.current = clampLook({ yaw: heading - offset, pitch });
    };
    window.addEventListener('deviceorientation', onOrientation);
    return () => window.removeEventListener('deviceorientation', onOrientation);
  }, [motion]);

  const target = useMemo(() => new THREE.Quaternion(), []);
  const bezier = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }, delta) => {
    if (!eye) return;
    lookQuaternion(seatYaw, look.current, target);
    const f = flight.current;
    if (f) {
      f.t = Math.min(1, f.t + Math.min(delta, 0.05) / f.duration);
      const k = easeInOutCubic(f.t);
      // Quadratic Bezier from -> via -> eye.
      const a = (1 - k) * (1 - k);
      const b = 2 * (1 - k) * k;
      const c = k * k;
      bezier.set(0, 0, 0).addScaledVector(f.from, a).addScaledVector(f.via, b).addScaledVector(eye, c);
      camera.position.copy(bezier);
      camera.quaternion.slerpQuaternions(f.fromQuat, target, easeInOutCubic(Math.min(1, f.t * 1.15)));
      if (f.t >= 1) flight.current = null;
      return;
    }
    // Ease height changes (viewer height toggle) and smooth the look.
    camera.position.lerp(eye, 1 - Math.exp(-6 * delta));
    camera.quaternion.slerp(target, 1 - Math.exp(-(motion ? 30 : 14) * delta));
  });

  return null;
}
