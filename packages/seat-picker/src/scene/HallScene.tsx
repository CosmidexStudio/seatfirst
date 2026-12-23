import { useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import * as THREE from 'three';
import type { ScenePalette } from '../theme';
import type { Exit, Hall, Vec3 } from '../types';
import {
  buildDrapeGeometry,
  buildNosingGeometry,
  buildRiserGeometry,
  buildScreenGeometry,
  createExitSignTexture,
  createScreenSlideTexture,
  stepLedPositions,
} from './builders';
import {
  CARPET_TILE,
  createCarpet,
  createGrille,
  disposeSurface,
  repeatSurface,
  shared,
  type Surface,
} from './surfaces';
import { useHallData, usePickerStore, useShow } from '../state/context';
import { useDisposeOnChange } from './dispose';
import { block, buildDoor, buildLamps, buildPanels, buildStandSides, lampSpots, planCeiling, LAMP_HEIGHT, type CeilingPlan } from './fittings';
import { BouncedLight, sceneLight } from './HallLight';
import { LAMP_LIGHT, HOUSE_LIGHT, houseLamp, screenLamps } from './lamps';
import { floorLight, wallLight } from './lightmaps';
import { PHOTO_GAIN, scaled, usePhotos } from './photos';
import { buildPlainRoom, MEASURED_AT } from './plainRoom';
import { isLowEnd } from './quality';
import { Seats } from './Seats';

interface SceneProps {
  hall: Hall;
  palette: ScenePalette;
}

/** Meters per tile of the photographed felt on the walls and rafts, and of the carpet pile. */
const FELT_TILE = 0.55;
const PILE_TILE = 0.6;

/** A color pushed above 1.0 so it glows under bloom. */
const glow = (color: string, strength: number) => new THREE.Color(color).multiplyScalar(strength);

/** The complete hall: room, stepped floor, screen, seats, obstructions, exits, speakers. */
export function HallScene(props: SceneProps) {
  // Its own boundary: waiting for the photographs must not take the canvas down.
  return (
    <Suspense fallback={null}>
      <Furnished {...props} />
    </Suspense>
  );
}

function Furnished({ hall, palette }: SceneProps) {
  const carpet = useCarpet(palette);
  const ceiling = useMemo(() => planCeiling(hall), [hall]);
  const maps = useLightMaps(hall, palette, ceiling);
  useDisposeOnChange(ceiling.rafts);
  return (
    <group>
      <Lights hall={hall} palette={palette} maps={maps} />
      <HallEnvironment hall={hall} palette={palette} />
      <Room hall={hall} palette={palette} carpet={carpet} ceiling={ceiling} maps={maps} />
      <Risers hall={hall} palette={palette} carpet={carpet} maps={maps} />
      <StepLeds hall={hall} palette={palette} />
      <CinemaScreen hall={hall} palette={palette} />
      <ProjectorPort hall={hall} palette={palette} />
      <Seats />
      <Obstructions hall={hall} palette={palette} />
      <Exits hall={hall} palette={palette} />
      <Speakers hall={hall} palette={palette} />
    </group>
  );
}

/**
 * How much of each light stays on when the house lights are down (0-1). Wall
 * lights go out and exit signs drop to a faint glow; only the step lights stay
 * as they are.
 */
const DIMMED = { environment: 0.1, house: 0.012, screenGlow: 0, lampFace: 0.02, exitSign: 0.03 };

/** Scale a light level by the house lights: 1 = as designed, down to its floor when dark. */
const dimmed = (base: number, floor: number, level: number) => base * (floor + (1 - floor) * level);

/** Current house light level (1 = on) from the show, if there is one. */
function useHouseLevel(): () => number {
  const show = useShow();
  return () => (show ? show.houseLevel() : 1);
}

interface LightMaps {
  left: THREE.DataTexture;
  right: THREE.DataTexture;
  floor: THREE.DataTexture;
}

/** The light lamps throw straight onto the side walls and the floor. */
function useLightMaps(hall: Hall, palette: ScenePalette, ceiling: CeilingPlan): LightMaps {
  const maps = useMemo(() => {
    const { depth, height } = hall.room;
    const color = new THREE.Color(palette.wallWash);
    const spots = lampSpots(hall);
    return {
      // Each wall's own left to right: from the back on the left wall, from the screen on the right one.
      left: wallLight(depth, height, spots.map((s) => [depth - s.z, s.y] as const), color),
      right: wallLight(depth, height, spots.map((s) => [s.z, s.y] as const), color),
      floor: floorLight(hall, ceiling.lamps, new THREE.Color(palette.sconce)),
    };
  }, [hall, palette.wallWash, palette.sconce, ceiling]);
  useDisposeOnChange(maps.left, maps.right, maps.floor);
  return maps;
}

/** Strength of the light maps for a level of the house lights. */
const lampLight = (level: number) => LAMP_LIGHT * level;

/** Makes up for the bounces that aren't measured, and lifts the shade the way eyes do in a dim room. */
const BOUNCE = 1.6;

const _screenColor = new THREE.Color();

/**
 * The house lights, the screen's light, their shadows, and the light that
 * bounces between the walls, the floor and the seats. Weak devices get the
 * lamps with a plain fill instead of shadows and bounces.
 */
function Lights({ hall, palette, maps }: SceneProps & { maps: LightMaps }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  const houseLevel = useHouseLevel();
  const full = useMemo(() => !isLowEnd() && BouncedLight.supported(gl), [gl]);
  const lamps = useMemo(() => {
    const house = houseLamp(hall, palette);
    const screen = screenLamps(hall);
    for (const l of [house, ...screen]) l.castShadow = full;
    return { house, screen };
  }, [hall, palette, full]);
  useDisposeOnChange(lamps.house, ...lamps.screen);

  const bounced = useMemo(() => (full ? new BouncedLight(hall) : null), [full, hall]);
  const room = useMemo(() => (full ? buildPlainRoom(hall, palette, maps) : null), [full, hall, palette, maps]);
  useDisposeOnChange(bounced, room);
  const state = useRef({ measured: false, shadows: 0 });
  useLayoutEffect(() => {
    state.current = { measured: false, shadows: 0 };
    sceneLight(scene).ready = !full;
    invalidate();
  }, [bounced, room, full, scene, invalidate]);

  // Nothing in the hall moves, so its shadows are drawn once and kept.
  const renderer = useRef(gl);
  useEffect(() => {
    const { shadowMap } = renderer.current;
    shadowMap.autoUpdate = false;
    return () => {
      shadowMap.autoUpdate = true;
    };
  }, []);

  const idle = useMemo(() => sceneLight(scene).source('idle'), [scene]);
  const fill = useRef<THREE.HemisphereLight>(null);
  useFrame(() => {
    const k = dimmed(1, DIMMED.house, houseLevel());
    const light = sceneLight(scene);
    idle.color.set(palette.projector);
    idle.intensity = dimmed(0.9, DIMMED.screenGlow, houseLevel());
    light.screen(_screenColor);
    lamps.house.intensity = HOUSE_LIGHT * k;
    const peak = Math.max(_screenColor.r, _screenColor.g, _screenColor.b, 1e-4);
    for (const l of lamps.screen) {
      l.color.copy(_screenColor).multiplyScalar(1 / peak);
      l.intensity = l.userData.perNit * peak;
    }
    const s = state.current;
    // An even fill in place of bounced light: always on weak devices, elsewhere until it is measured.
    if (fill.current) fill.current.intensity = s.measured ? 0 : 0.05 + 0.75 * k + 0.12 * peak;
    if (s.shadows < 3) {
      s.shadows++;
      renderer.current.shadowMap.needsUpdate = true;
      invalidate();
    }
    if (!bounced || !room) return;
    if (!s.measured) {
      s.measured = bounced.measure(renderer.current, room.scene, room.light);
      renderer.current.shadowMap.needsUpdate = true;
      s.shadows = 0;
      light.ready = s.measured;
      invalidate();
      if (!s.measured) return;
    }
    // Light goes on bouncing after the two times it was measured.
    bounced.set(renderer.current, k * BOUNCE, _screenColor.multiplyScalar(BOUNCE / MEASURED_AT));
  });

  return (
    <>
      <primitive object={lamps.house} />
      <primitive object={lamps.house.target} />
      {lamps.screen.map((l, i) => (
        <group key={i}>
          <primitive object={l} />
          <primitive object={l.target} />
        </group>
      ))}
      {bounced && <primitive object={bounced.live} />}
      <hemisphereLight ref={fill} args={['#e8dccd', '#3a2a28', 0.8]} />
    </>
  );
}

/**
 * Soft reflections: a small environment made of the hall's own light sources
 * (the screen, the sconce-lit walls, the ceiling), captured once from the
 * middle of the room. Leather, plastic and metal take their highlights from
 * it. It dims with the house lights.
 */
function HallEnvironment({ hall, palette }: SceneProps) {
  const gl = useThree((s) => s.gl);
  const get = useThree((s) => s.get);
  const { width: w, depth: d, height: h } = hall.room;
  const { screen } = hall;
  const target = useMemo(() => {
    const center = new THREE.Vector3(0, h * 0.4, d * 0.55);
    const room = new THREE.Scene();
    room.background = new THREE.Color(palette.maskBlack);
    const parts: { geometry: THREE.BufferGeometry; material: THREE.Material }[] = [];
    const panel = (width: number, height: number, color: string, strength: number, x: number, y: number, z: number) => {
      const geometry = new THREE.PlaneGeometry(width, height);
      const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z).sub(center);
      mesh.lookAt(0, 0, 0);
      room.add(mesh);
      parts.push({ geometry, material });
    };
    panel(screen.width, screen.height, palette.screenTop, 1.4, 0, screen.bottomY + screen.height / 2, screen.z);
    for (const side of [-1, 1]) panel(d * 0.8, 0.7, palette.wallWash, 0.6, (side * w) / 2, h * LAMP_HEIGHT, d / 2);
    panel(w, d, '#d6d9e6', 0.12, 0, h, d / 2);
    const pmrem = new THREE.PMREMGenerator(gl);
    const rt = pmrem.fromScene(room, 0.02);
    pmrem.dispose();
    for (const p of parts) {
      p.geometry.dispose();
      p.material.dispose();
    }
    return rt;
  }, [gl, w, d, h, screen.width, screen.height, screen.bottomY, screen.z, palette.maskBlack, palette.screenTop, palette.wallWash]);
  useDisposeOnChange(target);
  useEffect(
    () => () => {
      get().scene.environment = null;
    },
    [get],
  );
  const houseLevel = useHouseLevel();
  useFrame(({ scene }) => {
    scene.environment = target.texture;
    scene.environmentIntensity = dimmed(1, DIMMED.environment, houseLevel());
  });
  return null;
}

/** Floor carpet, shared by the flat floor and the risers: UVs are in meters on both. */
function useCarpet(palette: ScenePalette): Surface {
  const photos = usePhotos();
  const carpet = useMemo(() => {
    const drawn = repeatSurface(createCarpet(palette.carpet, palette.carpetPattern, palette.carpetAccent, photos?.carpet.map.image as CanvasImageSource | undefined), 1 / CARPET_TILE, 1 / CARPET_TILE);
    if (!photos) return drawn;
    drawn.normalMap?.dispose();
    return { map: drawn.map, normalMap: scaled(photos.carpet, PILE_TILE).normalMap };
  }, [palette.carpet, palette.carpetPattern, palette.carpetAccent, photos]);
  useDisposeOnChange(carpet.map, carpet.normalMap);
  return carpet;
}

/** Felt on the wall panels and the ceiling rafts, for geometry with UVs in meters. */
function useFelt(): Surface & { gain: number } {
  const photos = usePhotos();
  const felt = useMemo(() => (photos ? { ...scaled(photos.felt, FELT_TILE), gain: PHOTO_GAIN } : { ...shared.plaster(), gain: 1.2 }), [photos]);
  useEffect(
    () => () => {
      if (felt.gain === PHOTO_GAIN) disposeSurface(felt);
    },
    [felt],
  );
  return felt;
}

/** A plane with UVs in meters, so a tiled texture keeps its real size. */
function usePlaneInMeters(width: number, height: number) {
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(width, height);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * width, uv.getY(i) * height);
    return g;
  }, [width, height]);
  useDisposeOnChange(geometry);
  return geometry;
}

/** Gives a flat floor geometry a second set of UVs over the room's plan, for the light on it. */
function onPlan(g: THREE.BufferGeometry, hall: Hall, at: (i: number) => [number, number]) {
  const n = g.attributes.position!.count;
  const uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const [x, z] = at(i);
    uv[i * 2] = x / hall.room.width + 0.5;
    uv[i * 2 + 1] = z / hall.room.depth;
  }
  g.setAttribute('uv1', new THREE.BufferAttribute(uv, 2));
  return g;
}

/** What stands off a surface: hidden once the camera is outside it, so you can still look in. */
function Inside({ when, children }: { when: (camera: THREE.Vector3) => boolean; children: ReactNode }) {
  const group = useRef<THREE.Group>(null);
  const at = useMemo(() => new THREE.Vector3(), []);
  const store = usePickerStore();
  useFrame(({ camera }) => {
    // Two compared seats are drawn by cameras of their own, both in the hall.
    const seated = !!store.getState().compare?.second;
    if (group.current) group.current.visible = seated || when(camera.getWorldPosition(at));
  });
  return <group ref={group}>{children}</group>;
}

/** Floor, walls and ceiling. Every surface faces inward, so from outside the hall
 * the nearest walls are back-face culled and you can look in like a dollhouse. */
function Room({ hall, palette, carpet, ceiling, maps }: SceneProps & { carpet: Surface; ceiling: CeilingPlan; maps: LightMaps }) {
  const { width: w, depth: d, height: h } = hall.room;
  const felt = useFelt();
  const flat = usePlaneInMeters(w, d);
  const floor = useMemo(() => onPlan(flat, hall, (i) => [flat.attributes.position!.getX(i), d / 2 - flat.attributes.position!.getY(i)]), [flat, hall, d]);
  const parts = useMemo(
    () => ({
      left: buildPanels(d, h, 7),
      right: buildPanels(d, h, 91),
      back: buildPanels(w, h, 33),
      leftLamps: buildLamps(hall, -1),
      rightLamps: buildLamps(hall, 1),
      skirting: block(d, 0.15, 0.03, 0, -h / 2 + 0.075, 0.015),
    }),
    [hall, w, d, h],
  );
  useDisposeOnChange(parts.left, parts.right, parts.back, parts.leftLamps.metal, parts.leftLamps.glow, parts.rightLamps.metal, parts.rightLamps.glow, parts.skirting);

  const lampColor = useMemo(() => glow(palette.sconce, 3.2), [palette.sconce]);
  const lampFace = useMemo(() => new THREE.MeshBasicMaterial({ color: lampColor, toneMapped: false }), [lampColor]);
  useDisposeOnChange(lampFace);
  const faces = useRef(lampFace);
  useEffect(() => {
    faces.current = lampFace;
  }, [lampFace]);
  const leftWall = useRef<THREE.MeshStandardMaterial>(null);
  const rightWall = useRef<THREE.MeshStandardMaterial>(null);
  const floorMaterial = useRef<THREE.MeshStandardMaterial>(null);
  const houseLevel = useHouseLevel();
  useFrame(() => {
    faces.current.color.copy(lampColor).multiplyScalar(dimmed(1, DIMMED.lampFace, houseLevel()));
    for (const m of [leftWall.current, rightWall.current, floorMaterial.current]) if (m) m.lightMapIntensity = lampLight(houseLevel());
  });

  const discs = useRef<THREE.InstancedMesh>(null);
  const rims = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    for (const mesh of [discs.current, rims.current]) {
      if (!mesh) continue;
      ceiling.lamps.forEach(([x, z], i) => mesh.setMatrixAt(i, m.makeTranslation(x, ceiling.y - 0.004, z)));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [ceiling]);
  const disc = useMemo(() => new THREE.CircleGeometry(0.075, 24).rotateX(Math.PI / 2), []);
  const rim = useMemo(() => new THREE.TorusGeometry(0.085, 0.012, 6, 28).rotateX(Math.PI / 2), []);
  useDisposeOnChange(disc, rim);

  const wallColor = useMemo(() => new THREE.Color(palette.wall).multiplyScalar(felt.gain), [palette.wall, felt.gain]);
  const raftColor = useMemo(() => new THREE.Color(palette.ceiling).multiplyScalar(felt.gain * 1.6), [palette.ceiling, felt.gain]);
  const wall = (geometry: THREE.BufferGeometry, ref: RefObject<THREE.MeshStandardMaterial | null> | null, lightMap: THREE.Texture | null) => (
    <mesh geometry={geometry} receiveShadow>
      <meshStandardMaterial ref={ref} color={wallColor} map={felt.map} normalMap={felt.normalMap} lightMap={lightMap} vertexColors roughness={0.96} envMapIntensity={0.15} />
    </mesh>
  );
  /** The wall itself, dark, seen in the gaps between its panels. */
  const behind = (length: number) => (
    <mesh>
      <planeGeometry args={[length, h]} />
      <meshStandardMaterial color={palette.wallPanelLine} roughness={1} envMapIntensity={0} />
    </mesh>
  );
  const metal = <meshStandardMaterial color="#6b5a48" metalness={0.85} roughness={0.38} />;
  const skirting = (
    <mesh geometry={parts.skirting}>
      <meshStandardMaterial color="#151213" roughness={0.5} />
    </mesh>
  );

  return (
    <group>
      <mesh geometry={floor} rotation-x={-Math.PI / 2} position={[0, 0, d / 2]} receiveShadow>
        <meshStandardMaterial ref={floorMaterial} map={carpet.map} normalMap={carpet.normalMap} lightMap={maps.floor} roughness={1} envMapIntensity={0.1} />
      </mesh>
      <mesh position={[0, h / 2, 0]}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial color={palette.maskBlack} roughness={1} envMapIntensity={0} />
      </mesh>
      <group position={[0, h / 2, d]} rotation-y={Math.PI}>
        {behind(w)}
        <Inside when={(c) => c.z < d}>{wall(parts.back, null, null)}</Inside>
      </group>
      <group position={[-w / 2, h / 2, d / 2]} rotation-y={Math.PI / 2}>
        {behind(d)}
        <Inside when={(c) => c.x > -w / 2}>
          {wall(parts.left, leftWall, maps.left)}
          {skirting}
        </Inside>
      </group>
      <group position={[w / 2, h / 2, d / 2]} rotation-y={-Math.PI / 2}>
        {behind(d)}
        <Inside when={(c) => c.x < w / 2}>
          {wall(parts.right, rightWall, maps.right)}
          {skirting}
        </Inside>
      </group>
      <Inside when={(c) => c.x > -w / 2}>
        <mesh geometry={parts.leftLamps.metal}>{metal}</mesh>
        <mesh geometry={parts.leftLamps.glow} material={lampFace} />
      </Inside>
      <Inside when={(c) => c.x < w / 2}>
        <mesh geometry={parts.rightLamps.metal}>{metal}</mesh>
        <mesh geometry={parts.rightLamps.glow} material={lampFace} />
      </Inside>
      <mesh position={[0, h, d / 2]} rotation-x={Math.PI / 2}>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color={palette.ceiling} roughness={1} envMapIntensity={0} />
      </mesh>
      <Inside when={(c) => c.y < h}>
        <mesh geometry={ceiling.rafts}>
          <meshStandardMaterial color={raftColor} map={felt.map} normalMap={felt.normalMap} roughness={1} envMapIntensity={0.1} />
        </mesh>
        <instancedMesh ref={discs} args={[disc, lampFace, ceiling.lamps.length]} key={`d${ceiling.lamps.length}`} />
        <instancedMesh ref={rims} args={[rim, undefined, ceiling.lamps.length]} key={`r${ceiling.lamps.length}`}>
          <meshStandardMaterial color="#3a3536" metalness={0.6} roughness={0.45} />
        </instancedMesh>
      </Inside>
    </group>
  );
}

function Risers({ hall, palette, carpet, maps }: SceneProps & { carpet: Surface; maps: LightMaps }) {
  const { tops, steps } = useMemo(() => {
    const built = buildRiserGeometry(hall);
    const pos = built.tops.attributes.position!;
    onPlan(built.tops, hall, (i) => [pos.getX(i), pos.getZ(i)]);
    return built;
  }, [hall]);
  const nosing = useMemo(() => buildNosingGeometry(hall), [hall]);
  const sides = useMemo(() => buildStandSides(hall), [hall]);
  useDisposeOnChange(tops, steps, nosing, sides);
  const plaster = shared.plaster();
  const material = useRef<THREE.MeshStandardMaterial>(null);
  const houseLevel = useHouseLevel();
  useFrame(() => {
    if (material.current) material.current.lightMapIntensity = lampLight(houseLevel());
  });
  return (
    <group>
      <mesh geometry={tops} receiveShadow castShadow>
        <meshStandardMaterial
          ref={material}
          map={carpet.map}
          normalMap={carpet.normalMap}
          lightMap={maps.floor}
          roughness={1}
          envMapIntensity={0.1}
          shadowSide={THREE.DoubleSide}
        />
      </mesh>
      <mesh geometry={sides}>
        <meshBasicMaterial color="#0b0a0c" />
      </mesh>
      <mesh geometry={steps} receiveShadow castShadow>
        <meshStandardMaterial color={palette.stepFace} map={plaster.map} normalMap={plaster.normalMap} roughness={0.85} envMapIntensity={0.2} />
      </mesh>
      {/* Brushed aluminium on every step edge. */}
      <mesh geometry={nosing}>
        <meshStandardMaterial color="#8d8a96" metalness={0.85} roughness={0.4} />
      </mesh>
    </group>
  );
}

/** Small amber LEDs on each step, lining the aisles. */
function StepLeds({ hall, palette }: SceneProps) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const positions = useMemo(() => stepLedPositions(hall), [hall]);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    positions.forEach((p, i) => mesh.setMatrixAt(i, m.makeTranslation(p[0], p[1], p[2])));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [positions]);
  if (positions.length === 0) return null;
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, positions.length]} key={positions.length}>
      <boxGeometry args={[0.07, 0.022, 0.01]} />
      <meshBasicMaterial color={glow(palette.stepLed, 3.5)} toneMapped={false} />
    </instancedMesh>
  );
}

function CinemaScreen({ hall, palette }: SceneProps) {
  const { screen, room } = hall;
  const { screenTitle } = useHallData();
  const geometry = useMemo(() => buildScreenGeometry(screen), [screen]);
  const slide = useMemo(
    () =>
      createScreenSlideTexture(screenTitle, screen.width / screen.height, {
        top: palette.screenTop,
        bottom: palette.screenBottom,
        text: palette.screenText,
      }),
    [screenTitle, screen.width, screen.height, palette.screenTop, palette.screenBottom, palette.screenText],
  );
  const drapeWidth = Math.max(0.6, (room.width - screen.width) / 2 + 0.4);
  const drape = useMemo(() => buildDrapeGeometry(drapeWidth, room.height), [drapeWidth, room.height]);
  // Velvet: deep color with a lighter sheen where the folds turn away.
  const velvet = useMemo(() => {
    const velour = shared.velour();
    return new THREE.MeshPhysicalMaterial({
      color: palette.drape,
      roughness: 1,
      sheen: 0.35,
      sheenRoughness: 0.6,
      sheenColor: palette.drape,
      envMapIntensity: 0.2,
      normalMap: velour.normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      side: THREE.FrontSide,
    });
  }, [palette.drape]);
  useDisposeOnChange(geometry, slide, drape, velvet);
  const drapeZ = Math.max(0.12, screen.z - 0.35);
  // Seen from the screen end, the fold edges would show as slivers over the seats.
  const drapes = useRef<THREE.Group>(null);
  useFrame(({ camera }) => {
    if (drapes.current) drapes.current.visible = camera.position.z > drapeZ;
  });
  return (
    <group>
      {/* Black masking around the screen. */}
      <mesh position={[0, screen.bottomY + screen.height / 2, Math.max(0.02, screen.z - 0.06)]}>
        <planeGeometry args={[screen.width + 0.7, screen.height + 0.7]} />
        <meshBasicMaterial color="#030304" />
      </mesh>
      {/* Self-lit: unaffected by room lights. */}
      <mesh geometry={geometry}>
        <meshBasicMaterial map={slide} toneMapped={false} />
      </mesh>
      {/* Velvet drapes on both sides of the screen. */}
      <group ref={drapes}>
        <mesh geometry={drape} position={[-room.width / 2, 0, drapeZ]} material={velvet} castShadow receiveShadow />
        <mesh geometry={drape} position={[room.width / 2, 0, drapeZ]} scale-x={-1} material={velvet} castShadow receiveShadow />
      </group>
    </group>
  );
}

/** The window of the projection booth, lit, high on the back wall. */
function ProjectorPort({ hall, palette }: SceneProps) {
  return (
    <mesh position={[0, hall.room.height - 0.9, hall.room.depth - 0.06]} rotation-y={Math.PI}>
      <planeGeometry args={[0.5, 0.3]} />
      <meshBasicMaterial color={glow(palette.projector, 2.5)} toneMapped={false} />
    </mesh>
  );
}

function Obstructions({ hall, palette }: SceneProps) {
  return (
    <group>
      {hall.obstructions.map((o, i) =>
        o.kind === 'railing' ? (
          <group key={i} position={o.position}>
            {/* Glass panel with a brushed-metal handrail. */}
            <mesh>
              <boxGeometry args={[o.size[0], o.size[1], 0.02]} />
              <meshStandardMaterial color="#9fb6d8" transparent opacity={0.16} roughness={0.1} metalness={0.1} depthWrite={false} />
            </mesh>
            <mesh position={[0, o.size[1] / 2, 0]} rotation-z={Math.PI / 2}>
              <cylinderGeometry args={[0.03, 0.03, o.size[0], 10]} />
              <meshStandardMaterial color={palette.railing} metalness={0.85} roughness={0.3} />
            </mesh>
          </group>
        ) : (
          <Pillar key={i} position={o.position} size={o.size} color={palette.pillar} outlineColor={palette.ui.muted} />
        ),
      )}
    </group>
  );
}

const _horizontal = (a: THREE.Vector3, b: THREE.Vector3) => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * A pillar that turns see-through while it stands between the camera and the
 * point the camera orbits around, so it never hides the seats you're scanning.
 * Not in the seat view, where the real obstruction is what you want to see.
 */
function Pillar({ position, size, color, outlineColor }: { position: Vec3; size: Vec3; color: string; outlineColor: string }) {
  const material = useRef<THREE.MeshStandardMaterial>(null);
  const plaster = shared.plaster();
  const outline = useRef<THREE.LineBasicMaterial>(null);
  const center = useMemo(() => new THREE.Vector3(...position), [position]);
  const edges = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(...size)), [size]);
  useDisposeOnChange(edges);
  const store = usePickerStore();
  useFrame(({ camera, controls }, delta) => {
    const m = material.current;
    const target = (controls as { target?: THREE.Vector3 } | null)?.target;
    if (!m || !target) return;
    // In a seat the pillar stays solid: what it hides is the point.
    const blocking = !store.getState().pov && _horizontal(camera.position, center) < _horizontal(camera.position, target);
    m.opacity = THREE.MathUtils.damp(m.opacity, blocking ? 0.3 : 1, 8, delta);
    m.depthWrite = m.opacity > 0.98;
    // The outline fades in as the pillar fades out, so you can still see where it stands.
    if (outline.current) outline.current.opacity = (1 - m.opacity) * 0.8;
  });
  return (
    <mesh position={position} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial ref={material} color={color} map={plaster.map} normalMap={plaster.normalMap} roughness={0.8} transparent />
      <lineSegments geometry={edges}>
        <lineBasicMaterial ref={outline} color={outlineColor} transparent opacity={0} depthWrite={false} />
      </lineSegments>
    </mesh>
  );
}

/** Rotation that turns a +Z-facing plane to face into the room from the wall an exit sits on. */
function wallFacing(hall: Hall, exit: Exit): { rotationY: number; inward: [number, number, number] } {
  const [x, , z] = exit.position;
  const halfW = hall.room.width / 2;
  if (Math.abs(Math.abs(x) - halfW) < 0.01) {
    return x < 0 ? { rotationY: Math.PI / 2, inward: [1, 0, 0] } : { rotationY: -Math.PI / 2, inward: [-1, 0, 0] };
  }
  if (Math.abs(z - hall.room.depth) < 0.01) return { rotationY: Math.PI, inward: [0, 0, -1] };
  return { rotationY: 0, inward: [0, 0, 1] };
}

function Exits({ hall, palette }: SceneProps) {
  const texture = useMemo(() => createExitSignTexture(palette.exitSign), [palette.exitSign]);
  const sign = useMemo(() => new THREE.MeshBasicMaterial({ map: texture, color: glow('#ffffff', 1.8), toneMapped: false }), [texture]);
  const door = useMemo(() => buildDoor(), []);
  useDisposeOnChange(texture, sign, door.leaf, door.metal, door.glass);
  const houseLevel = useHouseLevel();
  useFrame(() => {
    sign.color.setScalar(dimmed(1.8, DIMMED.exitSign, houseLevel()));
  });
  return (
    <group>
      {hall.exits.map((exit, i) => {
        const { rotationY, inward } = wallFacing(hall, exit);
        const [x, y, z] = exit.position;
        const at = (dy: number, off: number): [number, number, number] => [x + inward[0] * off, y + dy, z + inward[2] * off];
        return (
          <Inside key={i} when={(c) => (c.x - x) * inward[0] + (c.z - z) * inward[2] > 0}>
            <group position={exit.position} rotation-y={rotationY}>
              <mesh geometry={door.leaf}>
                <meshStandardMaterial color="#5a3f38" roughness={0.5} envMapIntensity={0.4} />
              </mesh>
              <mesh geometry={door.metal}>
                <meshStandardMaterial color="#a39c94" metalness={0.9} roughness={0.35} />
              </mesh>
              <mesh geometry={door.glass}>
                <meshStandardMaterial color="#07080a" roughness={0.12} envMapIntensity={1.4} />
              </mesh>
              <mesh position={[0, 2.46, 0.09]}>
                <boxGeometry args={[0.54, 0.28, 0.07]} />
                <meshStandardMaterial color="#121214" roughness={0.5} />
              </mesh>
            </group>
            <mesh position={at(2.46, 0.128)} rotation-y={rotationY} material={sign}>
              <planeGeometry args={[0.5, 0.25]} />
            </mesh>
          </Inside>
        );
      })}
    </group>
  );
}

function Speakers({ hall }: SceneProps) {
  const surrounds = hall.speakers.filter((s) => !['L', 'C', 'R'].includes(s.channel));
  const grille = useMemo(() => repeatSurface(createGrille(), 0.38 / 0.04, 0.55 / 0.04), []);
  useDisposeOnChange(grille.map, grille.normalMap);
  return (
    <group>
      {surrounds.map((s) => {
        const [x, , z] = s.position;
        const onSideWall = Math.abs(Math.abs(x) - (hall.room.width / 2 - 0.1)) < 0.05;
        const rotationY = onSideWall ? (x < 0 ? Math.PI / 2 : -Math.PI / 2) : z > hall.room.depth / 2 ? Math.PI : 0;
        const inward: [number, number] = [Math.sin(rotationY), Math.cos(rotationY)];
        return (
          <Inside key={s.id} when={(c) => (c.x - x) * inward[0] + (c.z - z) * inward[1] > 0}>
            <group position={s.position} rotation={[0, rotationY, 0]}>
              {/* A cabinet leaning down at the seats, on its bracket. */}
              <group rotation-x={0.2} position-z={0.14}>
                <mesh>
                  <boxGeometry args={[0.42, 0.6, 0.24]} />
                  <meshStandardMaterial color="#232124" roughness={0.6} />
                </mesh>
                <mesh position-z={0.123}>
                  <planeGeometry args={[0.38, 0.55]} />
                  <meshStandardMaterial color="#3a373b" map={grille.map} normalMap={grille.normalMap} roughness={0.85} />
                </mesh>
              </group>
            </group>
          </Inside>
        );
      })}
    </group>
  );
}
