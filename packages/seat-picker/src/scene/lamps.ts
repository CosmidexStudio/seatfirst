import * as THREE from 'three';
import type { ScenePalette } from '../theme';
import type { Hall } from '../types';

/*
 * The hall's real lights: the ceiling lamps together as one light from above,
 * and the screen as two wide ones, so shadows spread the way they do from
 * something that big.
 */

/** Brightness of the house lights at full, where they fall. */
export const HOUSE_LIGHT = 3.4;
/** Brightness of the light maps: wall lamps and the pools under the downlights. */
export const LAMP_LIGHT = 4.6;

/** All the ceiling lamps as one light from above. */
export function houseLamp(hall: Hall, palette: ScenePalette): THREE.DirectionalLight {
  const { width, depth, height } = hall.room;
  const l = new THREE.DirectionalLight(palette.sconce, HOUSE_LIGHT);
  // A little from the back, so the backs of the seats show their color to whoever is choosing one.
  l.position.set(width * 0.14, height * 2.2, depth * 0.5 + height * 2);
  l.target.position.set(0, 0, depth * 0.5);
  const { camera } = l.shadow;
  const reach = Math.hypot(width, depth) / 2 + 0.5;
  camera.left = camera.bottom = -reach;
  camera.right = camera.top = reach;
  camera.near = 0.5;
  camera.far = height * 5;
  l.shadow.mapSize.set(2048, 2048);
  l.shadow.bias = -0.0004;
  l.shadow.normalBias = 0.02;
  l.shadow.radius = 5;
  return l;
}

/** The screen as two lamps, left and right. `userData.perNit` is each one's strength for a screen of one nit. */
export function screenLamps(hall: Hall): THREE.SpotLight[] {
  const { screen, room } = hall;
  const y = screen.bottomY + screen.height * 0.5;
  return [-1, 1].map((side) => {
    const l = new THREE.SpotLight('#ffffff', 0, 0, 1.46, 1, 2);
    l.position.set(side * screen.width * 0.24, y, screen.z + 0.5);
    l.target.position.set(side * screen.width * 0.06, Math.min(y, 1.5), room.depth * 0.7);
    l.userData.perNit = (screen.width * screen.height) / 2;
    // Falls off to the sides like a flat screen does; shadows only where the seats are, to keep them fine.
    l.shadow.focus = 0.7;
    l.shadow.mapSize.set(1024, 1024);
    l.shadow.camera.near = 0.8;
    l.shadow.camera.far = room.depth * 1.3;
    l.shadow.bias = -0.0006;
    l.shadow.normalBias = 0.025;
    l.shadow.radius = 6;
    return l;
  });
}
