import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, type Ref } from 'react';
import * as THREE from 'three';
import { floorYAt } from '../layout/geometry';
import type { ScenePalette } from '../theme';
import type { Exit, Hall, Vec3 } from '../types';
import {
  buildBeamGeometry,
  buildDrapeGeometry,
  buildNosingGeometry,
  buildRiserGeometry,
  buildScreenGeometry,
  createBeamMaterial,
  createExitSignTexture,
  createScreenSlideTexture,
  createWallWash,
  stepLedPositions,
} from './builders';
import {
  CARPET_TILE,
  CEILING_TILE,
  createCarpet,
  createCeilingTile,
  createDoors,
  createGrille,
  createWallPanel,
  repeatSurface,
  shared,
  type Surface,
} from './surfaces';
import { useHallData, usePickerStore, useShow } from '../state/context';
import { useDisposeOnChange } from './dispose';
import { Seats } from './Seats';

interface SceneProps {
  hall: Hall;
  palette: ScenePalette;
}

interface HallSceneProps extends SceneProps {
  /** The projector's beam across the room. Default true. */
  beam?: boolean;
}

/** Height of the wall sconces, as a share of the room height. */
const SCONCE_HEIGHT = 0.78;
/** Matches the beam material's default haze. */
const BEAM_INTENSITY = 0.007;
/** Width of one acoustic wall panel (one sconce per panel). */
const PANEL_WIDTH = 2.4;

/** A color pushed above 1.0 so it glows under bloom. */
const glow = (color: string, strength: number) => new THREE.Color(color).multiplyScalar(strength);

/** The complete hall: room, stepped floor, screen, seats, obstructions, exits, speakers. */
export function HallScene({ hall, palette, beam = true }: HallSceneProps) {
  const carpet = useCarpet(palette);
  return (
    <group>
      <Lights hall={hall} palette={palette} />
      <HallEnvironment hall={hall} palette={palette} />
      <Room hall={hall} palette={palette} carpet={carpet} />
      <Risers hall={hall} palette={palette} carpet={carpet} />
      <StepLeds hall={hall} palette={palette} />
      <CinemaScreen hall={hall} palette={palette} />
      {beam && <ProjectorBeam hall={hall} palette={palette} />}
      <Seats />
      <Obstructions hall={hall} palette={palette} />
      <Exits hall={hall} palette={palette} />
      <Speakers hall={hall} palette={palette} />
    </group>
  );
}

/**
 * How much of each light stays on when the house lights are down (0-1). Wall
 * lights go out, exit signs drop to a faint glow, the projector haze thins;
 * only the step lights stay as they are.
 */
const DIMMED = { environment: 0.1, fill: 0.08, key: 0.03, side: 0.05, screenGlow: 0, sconce: 0, sconceFace: 0.02, wallGlow: 0, exitSign: 0.03, beam: 0.25 };

/** Scale a light level by the house lights: 1 = as designed, down to its floor when dark. */
const dimmed = (base: number, floor: number, level: number) => base * (floor + (1 - floor) * level);

/** Current house light level (1 = on) from the show, if there is one. */
function useHouseLevel(): () => number {
  const show = useShow();
  return () => (show ? show.houseLevel() : 1);
}

function Lights({ hall, palette }: SceneProps) {
  const { width, depth, height } = hall.room;
  const { screen } = hall;
  const houseLevel = useHouseLevel();
  const fill = useRef<THREE.HemisphereLight>(null);
  const key = useRef<THREE.DirectionalLight>(null);
  const side = useRef<THREE.DirectionalLight>(null);
  const screenGlow = useRef<THREE.PointLight>(null);
  const sconceL = useRef<THREE.PointLight>(null);
  const sconceR = useRef<THREE.PointLight>(null);
  useFrame(() => {
    const k = houseLevel();
    if (fill.current) fill.current.intensity = dimmed(0.75, DIMMED.fill, k);
    if (key.current) key.current.intensity = dimmed(1.15, DIMMED.key, k);
    if (side.current) side.current.intensity = dimmed(0.35, DIMMED.side, k);
    if (screenGlow.current) screenGlow.current.intensity = dimmed(18, DIMMED.screenGlow, k);
    for (const l of [sconceL.current, sconceR.current]) if (l) l.intensity = dimmed(6, DIMMED.sconce, k);
  });
  return (
    <>
      {/* House lights: a cool fill from above, plum bounce from the carpet. */}
      <hemisphereLight ref={fill} args={['#d6d9e6', '#2a2024', 0.75]} />
      <directionalLight ref={key} position={[-width * 0.2, height * 2.2, depth * 0.75]} intensity={1.15} color="#ffe6c7" />
      <directionalLight ref={side} position={[width * 0.6, height * 1.2, -depth * 0.2]} intensity={0.35} color="#9fb8ff" />
      {/* Light thrown back into the room by the house slide (the trailer brings its own). */}
      <pointLight
        ref={screenGlow}
        position={[0, screen.bottomY + screen.height * 0.45, screen.z + 2.5]}
        intensity={18}
        distance={depth * 0.9}
        decay={1.4}
        color={palette.beam}
      />
      {/* Warm sconce light along both walls. */}
      <pointLight ref={sconceL} position={[-width / 2 + 0.6, height * SCONCE_HEIGHT, depth * 0.55]} intensity={6} distance={depth * 0.7} decay={1.5} color={palette.wallWash} />
      <pointLight ref={sconceR} position={[width / 2 - 0.6, height * SCONCE_HEIGHT, depth * 0.55]} intensity={6} distance={depth * 0.7} decay={1.5} color={palette.wallWash} />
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
    for (const side of [-1, 1]) panel(d * 0.8, 0.7, palette.wallWash, 0.6, (side * w) / 2, h * SCONCE_HEIGHT, d / 2);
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
  const carpet = useMemo(
    () => repeatSurface(createCarpet(palette.carpet, palette.carpetPattern, palette.carpetAccent), 1 / CARPET_TILE, 1 / CARPET_TILE),
    [palette.carpet, palette.carpetPattern, palette.carpetAccent],
  );
  useDisposeOnChange(carpet.map, carpet.normalMap);
  return carpet;
}

/** Acoustic panels and their sconce wash, `panels` across one wall. */
function useWall(palette: ScenePalette, panels: number) {
  const textures = useMemo(() => {
    const surface = repeatSurface(createWallPanel(palette.wall, palette.wallPanelLine), panels, 1);
    const wash = createWallWash(palette.wallWash, SCONCE_HEIGHT);
    wash.repeat.set(panels, 1);
    return { ...surface, wash };
  }, [palette.wall, palette.wallPanelLine, palette.wallWash, panels]);
  useDisposeOnChange(textures.map, textures.normalMap, textures.wash);
  return textures;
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

/** Recessed ceiling downlights: one every few meters, lit with the house lights. */
const DOWNLIGHT_SPACING = 3.2;

/** Floor, walls and ceiling. Every surface faces inward, so from outside the hall
 * the nearest walls are back-face culled and you can look in like a dollhouse. */
function Room({ hall, palette, carpet }: SceneProps & { carpet: Surface }) {
  const { width: w, depth: d, height: h } = hall.room;
  const sidePanels = Math.max(2, Math.round(d / PANEL_WIDTH));
  const backPanels = Math.max(2, Math.round(w / PANEL_WIDTH));
  const side = useWall(palette, sidePanels);
  const back = useWall(palette, backPanels);
  const floor = usePlaneInMeters(w, d);
  const ceiling = useMemo(() => repeatSurface(createCeilingTile(palette.ceiling), w / CEILING_TILE, d / CEILING_TILE), [palette.ceiling, w, d]);
  useDisposeOnChange(ceiling.map, ceiling.normalMap);

  const sconceColor = useMemo(() => glow(palette.sconce, 2.2), [palette.sconce]);
  const sconceMaterial = useMemo(() => new THREE.MeshBasicMaterial({ color: sconceColor, toneMapped: false }), [sconceColor]);
  const downlightColor = useMemo(() => glow(palette.sconce, 1.6), [palette.sconce]);
  const downlightMaterial = useMemo(() => new THREE.MeshBasicMaterial({ color: downlightColor, toneMapped: false }), [downlightColor]);
  useDisposeOnChange(sconceMaterial, downlightMaterial);
  const backWall = useRef<THREE.MeshStandardMaterial>(null);
  const leftWall = useRef<THREE.MeshStandardMaterial>(null);
  const rightWall = useRef<THREE.MeshStandardMaterial>(null);
  const houseLevel = useHouseLevel();
  useFrame(() => {
    const k = houseLevel();
    for (const m of [backWall.current, leftWall.current, rightWall.current]) {
      if (m) m.emissiveIntensity = dimmed(0.55, DIMMED.wallGlow, k);
    }
    sconceMaterial.color.copy(sconceColor).multiplyScalar(dimmed(1, DIMMED.sconceFace, k));
    downlightMaterial.color.copy(downlightColor).multiplyScalar(dimmed(1, DIMMED.sconceFace, k));
  });

  const sconces = useMemo(() => {
    const out: { position: [number, number, number]; rotationY: number }[] = [];
    for (let i = 0; i < sidePanels; i++) {
      const z = (d * (i + 0.5)) / sidePanels;
      const y = h * SCONCE_HEIGHT;
      if (y < floorYAt(hall.risers, w / 2, z) + 2) continue; // never at head height
      out.push({ position: [-w / 2 + 0.03, y, z], rotationY: Math.PI / 2 });
      out.push({ position: [w / 2 - 0.03, y, z], rotationY: -Math.PI / 2 });
    }
    return out;
  }, [hall.risers, sidePanels, w, d, h]);

  const downlights = useRef<THREE.InstancedMesh>(null);
  const downlightSpots = useMemo(() => {
    const out: [number, number][] = [];
    const cols = Math.max(2, Math.round(w / DOWNLIGHT_SPACING));
    const rows = Math.max(2, Math.round(d / DOWNLIGHT_SPACING));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) out.push([-w / 2 + (w * (c + 0.5)) / cols, (d * (r + 0.5)) / rows]);
    }
    return out;
  }, [w, d]);
  useLayoutEffect(() => {
    const mesh = downlights.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    downlightSpots.forEach(([x, z], i) => mesh.setMatrixAt(i, m.makeTranslation(x, h - 0.01, z)));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [downlightSpots, h]);
  const downlightDisc = useMemo(() => new THREE.CircleGeometry(0.09, 20).rotateX(Math.PI / 2), []);
  useDisposeOnChange(downlightDisc);

  const wallMaterial = (surface: ReturnType<typeof useWall>, ref: Ref<THREE.MeshStandardMaterial>) => (
    <meshStandardMaterial
      ref={ref}
      map={surface.map}
      normalMap={surface.normalMap}
      normalScale={[0.8, 0.8]}
      emissiveMap={surface.wash}
      emissive="#ffffff"
      emissiveIntensity={0.55}
      roughness={0.95}
      envMapIntensity={0.25}
    />
  );

  return (
    <group>
      <mesh geometry={floor} rotation-x={-Math.PI / 2} position={[0, 0, d / 2]}>
        <meshStandardMaterial map={carpet.map} normalMap={carpet.normalMap} roughness={1} envMapIntensity={0.2} />
      </mesh>
      <mesh position={[0, h / 2, 0]}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial color={palette.maskBlack} roughness={1} />
      </mesh>
      <mesh position={[0, h / 2, d]} rotation-y={Math.PI}>
        <planeGeometry args={[w, h]} />
        {wallMaterial(back, backWall)}
      </mesh>
      <mesh position={[-w / 2, h / 2, d / 2]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[d, h]} />
        {wallMaterial(side, leftWall)}
      </mesh>
      <mesh position={[w / 2, h / 2, d / 2]} rotation-y={-Math.PI / 2}>
        <planeGeometry args={[d, h]} />
        {wallMaterial(side, rightWall)}
      </mesh>
      <mesh position={[0, h, d / 2]} rotation-x={Math.PI / 2}>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial map={ceiling.map} normalMap={ceiling.normalMap} roughness={1} envMapIntensity={0.2} />
      </mesh>
      <instancedMesh
        ref={downlights}
        args={[downlightDisc, downlightMaterial, downlightSpots.length]}
        key={downlightSpots.length}
      />
      {sconces.map((s, i) => (
        <mesh key={i} position={s.position} rotation-y={s.rotationY} material={sconceMaterial}>
          <planeGeometry args={[0.12, 0.34]} />
        </mesh>
      ))}
    </group>
  );
}

function Risers({ hall, palette, carpet }: SceneProps & { carpet: Surface }) {
  const { tops, steps } = useMemo(() => buildRiserGeometry(hall), [hall]);
  const nosing = useMemo(() => buildNosingGeometry(hall), [hall]);
  useDisposeOnChange(tops, steps, nosing);
  const plaster = shared.plaster();
  return (
    <group>
      <mesh geometry={tops}>
        <meshStandardMaterial map={carpet.map} normalMap={carpet.normalMap} roughness={1} envMapIntensity={0.2} />
      </mesh>
      <mesh geometry={steps}>
        <meshStandardMaterial color={palette.stepFace} map={plaster.map} normalMap={plaster.normalMap} roughness={0.85} />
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
      roughness: 0.95,
      sheen: 1,
      sheenRoughness: 0.4,
      sheenColor: new THREE.Color(palette.drape).lerp(new THREE.Color('#ffffff'), 0.35),
      normalMap: velour.normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      side: THREE.FrontSide,
    });
  }, [palette.drape]);
  const velvetBack = useMemo(() => {
    const m = velvet.clone();
    m.side = THREE.BackSide;
    return m;
  }, [velvet]);
  useDisposeOnChange(geometry, slide, drape, velvet, velvetBack);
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
        <meshBasicMaterial color={palette.maskBlack} />
      </mesh>
      {/* Self-lit: unaffected by room lights. */}
      <mesh geometry={geometry}>
        <meshBasicMaterial map={slide} toneMapped={false} />
      </mesh>
      {/* Velvet drapes on both sides of the screen. */}
      <group ref={drapes}>
        <mesh geometry={drape} position={[-room.width / 2, 0, drapeZ]} material={velvet} />
        {/* Mirrored with scale-x, so its audience-facing side is the back face. */}
        <mesh geometry={drape} position={[room.width / 2, 0, drapeZ]} scale-x={-1} material={velvetBack} />
      </group>
    </group>
  );
}

/** The projector beam crossing the room from the booth port to the screen. */
function ProjectorBeam({ hall, palette }: SceneProps) {
  const apex = useMemo(
    () => new THREE.Vector3(0, hall.room.height - 0.9, hall.room.depth - 0.05),
    [hall.room.height, hall.room.depth],
  );
  const geometry = useMemo(() => buildBeamGeometry(apex, hall.screen), [apex, hall.screen]);
  const material = useMemo(() => createBeamMaterial(palette.beam), [palette.beam]);
  useDisposeOnChange(geometry, material);
  const houseLevel = useHouseLevel();
  const beam = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const uniform = (beam.current?.material as THREE.ShaderMaterial | undefined)?.uniforms.uIntensity;
    if (uniform) uniform.value = dimmed(BEAM_INTENSITY, DIMMED.beam, houseLevel());
  });
  return (
    <group>
      <mesh ref={beam} geometry={geometry} material={material} renderOrder={10} />
      {/* The booth port on the back wall. */}
      <mesh position={[apex.x, apex.y, apex.z - 0.01]} rotation-y={Math.PI}>
        <planeGeometry args={[0.5, 0.3]} />
        <meshBasicMaterial color={glow(palette.beam, 2.5)} toneMapped={false} />
      </mesh>
    </group>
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
    <mesh position={position}>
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
  const doors = useMemo(() => createDoors('#34333b'), []);
  useDisposeOnChange(texture, sign, doors.map, doors.normalMap);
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
          <group key={i}>
            <mesh position={at(1.05, 0.012)} rotation-y={rotationY}>
              <planeGeometry args={[1.1, 2.1]} />
              <meshStandardMaterial map={doors.map} normalMap={doors.normalMap} roughness={0.55} metalness={0.3} envMapIntensity={0.5} />
            </mesh>
            <mesh position={at(2.4, 0.03)} rotation-y={rotationY} material={sign}>
              <planeGeometry args={[0.5, 0.25]} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function Speakers({ hall, palette }: SceneProps) {
  const surrounds = hall.speakers.filter((s) => !['L', 'C', 'R'].includes(s.channel));
  const grille = useMemo(() => repeatSurface(createGrille(), 0.38 / 0.04, 0.55 / 0.04), []);
  useDisposeOnChange(grille.map, grille.normalMap);
  return (
    <group>
      {surrounds.map((s) => {
        const [x, , z] = s.position;
        const onSideWall = Math.abs(Math.abs(x) - (hall.room.width / 2 - 0.1)) < 0.05;
        const rotationY = onSideWall ? (x < 0 ? Math.PI / 2 : -Math.PI / 2) : z > hall.room.depth / 2 ? Math.PI : 0;
        // A flat grille facing into the room: like the walls, it is culled when
        // seen from outside, so it never floats over the seats in the overview.
        return (
          <mesh key={s.id} position={s.position} rotation-y={rotationY}>
            <planeGeometry args={[0.38, 0.55]} />
            <meshStandardMaterial color={palette.speaker} map={grille.map} normalMap={grille.normalMap} roughness={0.85} />
          </mesh>
        );
      })}
    </group>
  );
}
