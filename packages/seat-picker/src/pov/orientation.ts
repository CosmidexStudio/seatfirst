import * as THREE from 'three';

/**
 * Head-turn limits while seated, in radians: yaw is relative to the direction
 * the seat faces, pitch is relative to the horizon (up is positive).
 */
export const LOOK_LIMITS = {
  yaw: THREE.MathUtils.degToRad(80),
  pitchDown: THREE.MathUtils.degToRad(-30),
  pitchUp: THREE.MathUtils.degToRad(45),
} as const;

export interface Look {
  /** Radians, relative to the seat's facing; positive turns left (toward -X). */
  yaw: number;
  /** Radians above the horizon. */
  pitch: number;
}

export function clampLook(look: Look): Look {
  return {
    yaw: THREE.MathUtils.clamp(wrapAngle(look.yaw), -LOOK_LIMITS.yaw, LOOK_LIMITS.yaw),
    pitch: THREE.MathUtils.clamp(look.pitch, LOOK_LIMITS.pitchDown, LOOK_LIMITS.pitchUp),
  };
}

/** Wrap to [-PI, PI). */
export function wrapAngle(a: number): number {
  return a - 2 * Math.PI * Math.floor((a + Math.PI) / (2 * Math.PI));
}

/** Camera rotation for a look, given the seat's facing (its rotationY). */
export function lookQuaternion(seatYaw: number, look: Look, out = new THREE.Quaternion()): THREE.Quaternion {
  return out.setFromEuler(new THREE.Euler(look.pitch, seatYaw + look.yaw, 0, 'YXZ'));
}

/** The look that points from `eye` at `target`, relative to the seat's facing. */
export function lookAt(eye: THREE.Vector3, target: THREE.Vector3, seatYaw: number): Look {
  const d = target.clone().sub(eye);
  return {
    yaw: wrapAngle(Math.atan2(-d.x, -d.z) - seatYaw),
    pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)),
  };
}

const Z_AXIS = new THREE.Vector3(0, 0, 1);
// The phone's camera looks out of the back of the device, not down from its top.
const BACK_OF_DEVICE = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));

/**
 * World rotation of a phone held as a window onto the scene, from a
 * DeviceOrientationEvent (degrees) and the screen's orientation angle (degrees).
 * (three.js removed DeviceOrientationControls; this is the same math.)
 */
export function deviceQuaternion(alpha: number, beta: number, gamma: number, screenAngle: number, out = new THREE.Quaternion()) {
  const d = THREE.MathUtils.degToRad;
  out.setFromEuler(new THREE.Euler(d(beta), d(alpha), -d(gamma), 'YXZ'));
  out.multiply(BACK_OF_DEVICE);
  out.multiply(new THREE.Quaternion().setFromAxisAngle(Z_AXIS, -d(screenAngle)));
  return out;
}

/** Absolute heading (yaw) and pitch of a rotation. Heading has no fixed zero: calibrate it. */
export function headingPitch(q: THREE.Quaternion): { heading: number; pitch: number } {
  const e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
  return { heading: e.y, pitch: e.x };
}
