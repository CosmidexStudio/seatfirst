import * as THREE from 'three';
import { eyePosition } from '../scoring/eye';
import type { Hall, Seat } from '../types';
import { seatLens } from './frame';

export interface Pose {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  fov: number;
}

export const newPose = (): Pose => ({ position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: 55 });

const _m = new THREE.Matrix4();
export const lookAt = (from: THREE.Vector3, to: THREE.Vector3) =>
  new THREE.Quaternion().setFromRotationMatrix(_m.lookAt(from, to, new THREE.Vector3(0, 1, 0)));

/** Sitting in a seat, facing the screen, with the screen a little above the middle to leave room for words below it. */
export function seatPose(hall: Hall, seat: Seat, aspect: number): Pose {
  const { screen } = hall;
  const { fov, tip } = seatLens(aspect);
  const position = new THREE.Vector3(...eyePosition(seat));
  const quaternion = lookAt(position, new THREE.Vector3(0, screen.bottomY + screen.height / 2, screen.z));
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -THREE.MathUtils.degToRad(tip)));
  return { position, quaternion, fov };
}

/** How far your head turns after the pointer (radians). */
export const HEAD_TURN = { yaw: THREE.MathUtils.degToRad(5), pitch: THREE.MathUtils.degToRad(2.5) };
