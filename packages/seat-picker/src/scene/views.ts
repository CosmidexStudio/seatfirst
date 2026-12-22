import * as THREE from 'three';
import type { Hall } from '../types';
import { overviewCamera } from './overview';

/** The overview camera (see overview.ts) as three.js vectors. */
export function overviewView(hall: Hall, aspect?: number): { position: THREE.Vector3; target: THREE.Vector3 } {
  const { position, target } = overviewCamera(hall, aspect);
  return { position: new THREE.Vector3(...position), target: new THREE.Vector3(...target) };
}
