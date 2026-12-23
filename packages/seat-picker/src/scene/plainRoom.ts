import * as THREE from 'three';
import type { ScenePalette } from '../theme';
import type { Hall } from '../types';
import { buildRiserGeometry, buildScreenGeometry } from './builders';
import { LAMP_LIGHT, houseLamp, screenLamps } from './lamps';

/** How bright the screen is while its light is measured, in nits. The result is scaled to the real brightness. */
export const MEASURED_AT = 10;

export interface PlainRoom {
  scene: THREE.Scene;
  /** Turns on one kind of light and off the other. */
  light(which: 'house' | 'screen'): void;
  dispose(): void;
}

/** A gray-box copy of a hall in its real colors, quick to draw: the light that bounces is measured in it. */
export function buildPlainRoom(hall: Hall, palette: ScenePalette, maps: { left: THREE.Texture; right: THREE.Texture; floor: THREE.Texture }): PlainRoom {
  const { width: w, depth: d, height: h } = hall.room;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0, 0, 0);
  const trash: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => {
    trash.push(x);
    return x;
  };
  const lit: THREE.MeshLambertMaterial[] = [];
  const paint = (color: string, lightMap?: THREE.Texture) => {
    const m = keep(new THREE.MeshLambertMaterial({ color, lightMap: lightMap ?? null }));
    if (lightMap) lit.push(m);
    return m;
  };
  const plane = (pw: number, ph: number, material: THREE.Material, position: [number, number, number], turn: [number, number, number]) => {
    const g = keep(new THREE.PlaneGeometry(pw, ph));
    g.setAttribute('uv1', g.attributes.uv!);
    const mesh = new THREE.Mesh(g, material);
    mesh.position.set(...position);
    mesh.rotation.set(...turn);
    scene.add(mesh);
  };
  const onPlan = (g: THREE.BufferGeometry) => {
    const pos = g.attributes.position!;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = pos.getX(i) / w + 0.5;
      uv[i * 2 + 1] = pos.getZ(i) / d;
    }
    g.setAttribute('uv1', new THREE.BufferAttribute(uv, 2));
    return keep(g);
  };

  const carpet = paint(palette.carpet, maps.floor);
  const floor = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(0, 0, d / 2);
  scene.add(new THREE.Mesh(onPlan(floor), carpet));
  const { tops, steps } = buildRiserGeometry(hall);
  scene.add(new THREE.Mesh(onPlan(tops), carpet), new THREE.Mesh(keep(steps), paint(palette.stepFace)));
  plane(w, d, paint(palette.ceiling), [0, h, d / 2], [Math.PI / 2, 0, 0]);
  plane(w, h, paint(palette.maskBlack), [0, h / 2, 0], [0, 0, 0]);
  plane(w, h, paint(palette.wall), [0, h / 2, d], [0, Math.PI, 0]);
  plane(d, h, paint(palette.wall, maps.left), [-w / 2, h / 2, d / 2], [0, Math.PI / 2, 0]);
  plane(d, h, paint(palette.wall, maps.right), [w / 2, h / 2, d / 2], [0, -Math.PI / 2, 0]);

  // Every seat as two slabs.
  const seat = keep(new THREE.BoxGeometry(1, 1, 1));
  const seats = keep(new THREE.InstancedMesh(seat, paint('#ffffff'), hall.seats.length * 2));
  const m = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const at = new THREE.Vector3();
  const color = new THREE.Color();
  hall.seats.forEach((s, i) => {
    turn.setFromAxisAngle(up, s.rotationY);
    color.set(palette.seat[s.status]);
    const flat = s.type === 'wheelchair';
    at.set(0, flat ? 0.01 : 0.42, -0.02).applyQuaternion(turn).add(new THREE.Vector3(...s.position));
    seats.setMatrixAt(i * 2, m.compose(at, turn, new THREE.Vector3(0.5, flat ? 0.02 : 0.12, 0.46)));
    at.set(0, 0.75, 0.32).applyQuaternion(turn).add(new THREE.Vector3(...s.position));
    seats.setMatrixAt(i * 2 + 1, m.compose(at, turn, flat ? new THREE.Vector3(0, 0, 0) : new THREE.Vector3(0.5, 0.6, 0.12)));
    seats.setColorAt(i * 2, color);
    seats.setColorAt(i * 2 + 1, color);
  });
  scene.add(seats);

  // Its light comes from the lamps, so here the screen only throws none back.
  scene.add(new THREE.Mesh(keep(buildScreenGeometry(hall.screen)), keep(new THREE.MeshBasicMaterial({ color: '#000000' }))));
  const house = houseLamp(hall, palette);
  const screen = screenLamps(hall);
  scene.add(house, house.target, ...screen.flatMap((s) => [s, s.target]));

  return {
    scene,
    light(which) {
      const on = which === 'house';
      house.visible = on;
      for (const s of screen) {
        s.visible = !on;
        s.intensity = s.userData.perNit * MEASURED_AT;
      }
      for (const material of lit) material.lightMapIntensity = on ? LAMP_LIGHT : 0;
    },
    dispose() {
      for (const x of trash) x.dispose();
      house.dispose();
      for (const s of screen) s.dispose();
    },
  };
}
