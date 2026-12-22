'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { ShowScene } from '../pov/Show';
import { Effects } from '../scene/Effects';
import { HallScene } from '../scene/HallScene';
import { buildScreenGeometry } from '../scene/builders';
import { useDisposeOnChange } from '../scene/dispose';
import { isLowEnd } from '../scene/quality';
import { HallDataContext, PickerStoreContext, ShowContext, useHallData } from '../state/context';
import { buildHallData } from '../state/hallData';
import { createPickerStore } from '../state/store';
import { PALETTES } from '../theme';
import type { Hall } from '../types';
import { HEAD_TURN, seatPose } from './pose';
import { createPictureSlide, type PictureSlide } from './slides';
import { DETAIL_STEPS, createPaceWatch } from './tourMath';
import { TourShow } from './tourShow';

export interface HallScreeningProps {
  hall: Hall;
  /** The seat you sit in. */
  seat: string;
  /** What the screen can show. Keep the same array between renders. */
  slides: readonly PictureSlide[];
  /** Which of them it shows now. */
  current: number;
  /** The hall is drawn, with the current picture on its screen. */
  onReady?: () => void;
  className?: string;
}

/** The lights are half down, as they are before a film, so the room takes its color from the screen. */
const HOUSE = 0.55;
/** Light a full screen throws into the room. */
const SCREEN_LIGHT = 14;
/** Makes up for what the film-like tone curve takes from the picture. */
const PICTURE_GAIN = 1.12;

/** One seat in a hall, and a picture on the screen that changes when you choose another. Draws only when something changes. */
export function HallScreening({ hall, seat, slides, current, onReady, className }: HallScreeningProps) {
  const palette = PALETTES.dark;
  const data = useMemo(() => buildHallData(hall, palette, 'USD', ' '), [hall, palette]);
  const [store] = useState(() => createPickerStore(1));
  const [reducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [show] = useState(() => {
    const s = new TourShow(undefined, true);
    s.set(HOUSE, 0);
    return s;
  });
  const lowEnd = isLowEnd();
  const [detail, setDetail] = useState(0);
  const [sharpest] = useState(() => Math.min(lowEnd ? 1.25 : 1.5, Math.max(1, window.devicePixelRatio || 1)));
  useEffect(() => () => show.dispose(), [show]);

  return (
    <PickerStoreContext.Provider value={store}>
      <HallDataContext.Provider value={data}>
        <ShowContext.Provider value={show}>
          <Canvas
            className={className}
            frameloop="demand"
            dpr={sharpest * DETAIL_STEPS[detail]!}
            camera={{ fov: 55, near: 0.1, far: 250 }}
            gl={{ antialias: lowEnd, powerPreference: 'high-performance' }}
            style={{ pointerEvents: 'none' }}
          >
            <color attach="background" args={[palette.background]} />
            <fog attach="fog" args={[palette.fog, hall.room.depth * 1.5, hall.room.depth * 4]} />
            <Screening
              seat={seat}
              slides={slides}
              current={current}
              reducedMotion={reducedMotion}
              onReady={onReady}
              onSlow={() => setDetail((d) => Math.min(d + 1, DETAIL_STEPS.length - 1))}
            />
            <HallScene hall={hall} palette={palette} beam={false} />
            <ShowScene show={show} />
            {!lowEnd && <Effects key={detail} />}
          </Canvas>
        </ShowContext.Provider>
      </HallDataContext.Provider>
    </PickerStoreContext.Provider>
  );
}

interface ScreeningProps extends Pick<HallScreeningProps, 'seat' | 'slides' | 'current' | 'onReady'> {
  reducedMotion: boolean;
  onSlow: () => void;
}

/** The seated camera, the pictures on the screen, and the light they throw. */
function Screening({ seat, slides, current, reducedMotion, onReady, onSlow }: ScreeningProps) {
  const { hall, seatById } = useHallData();
  const { screen, room } = hall;
  const invalidate = useThree((s) => s.invalidate);
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const pose = useMemo(() => seatPose(hall, seatById.get(seat) ?? hall.seats[0]!, aspect), [hall, seatById, seat, aspect]);

  const geometry = useMemo(() => buildScreenGeometry(screen), [screen]);
  useDisposeOnChange(geometry);
  const pictures = useMemo(() => slides.map((s) => createPictureSlide(s, screen.width / screen.height)), [slides, screen]);
  const shownRef = useRef(current);
  useEffect(() => {
    shownRef.current = current;
    void pictures[current]?.load().then(() => invalidate());
    invalidate();
  }, [current, pictures, invalidate]);
  useEffect(() => {
    let live = true;
    // The one on screen first, then the rest, so changing is instant.
    void (async () => {
      await pictures[shownRef.current]?.load();
      invalidate();
      for (const p of pictures) {
        if (!live) return;
        await p.load();
      }
      if (live) invalidate();
    })();
    return () => {
      live = false;
      for (const p of pictures) p.texture.dispose();
    };
  }, [pictures, invalidate]);
  const glows = useMemo(() => slides.map((s) => new THREE.Color(s.glow)), [slides]);

  const head = useRef({ x: 0, y: 0, toX: 0, toY: 0 });
  useEffect(() => {
    if (reducedMotion) return;
    const point = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      head.current.toX = (e.clientX / window.innerWidth) * 2 - 1;
      head.current.toY = Math.min(1, (e.clientY / window.innerHeight) * 2 - 1);
      invalidate();
    };
    window.addEventListener('pointermove', point, { passive: true });
    return () => window.removeEventListener('pointermove', point);
  }, [invalidate, reducedMotion]);

  const ready = useRef(onReady);
  useEffect(() => {
    ready.current = onReady;
  }, [onReady]);

  const meshes = useRef<(THREE.Mesh | null)[]>([]);
  const light = useRef<THREE.RectAreaLight>(null);
  useEffect(() => {
    light.current?.lookAt(0, screen.bottomY + screen.height / 2, room.depth);
  }, [screen, room.depth]);

  const levels = useRef<number[]>([]);
  const frames = useRef(0);
  const pace = useRef(createPaceWatch());
  const wasMoving = useRef(false);
  const turn = useMemo(() => new THREE.Quaternion(), []);
  const euler = useMemo(() => new THREE.Euler(0, 0, 0, 'YXZ'), []);

  useFrame(({ camera }, rawDelta) => {
    const delta = Math.min(rawDelta, 1 / 20);
    let moving = false;

    const h = head.current;
    h.x = THREE.MathUtils.damp(h.x, h.toX, 4, delta);
    h.y = THREE.MathUtils.damp(h.y, h.toY, 4, delta);
    if (Math.abs(h.x - h.toX) + Math.abs(h.y - h.toY) > 0.002) moving = true;
    turn.setFromEuler(euler.set(-h.y * HEAD_TURN.pitch, -h.x * HEAD_TURN.yaw, 0));
    camera.position.copy(pose.position);
    camera.quaternion.copy(pose.quaternion).multiply(turn);
    const lens = camera as THREE.PerspectiveCamera;
    if (lens.fov !== pose.fov) {
      lens.fov = pose.fov;
      lens.updateProjectionMatrix();
    }

    // The new picture comes up over the old one, once it has loaded.
    const now = shownRef.current;
    const loaded = pictures[now]?.loaded() ?? false;
    const first = levels.current.length === 0;
    const at = Math.min(1, (levels.current[now] ?? 0) + (!loaded ? 0 : first || reducedMotion ? 1 : delta / 0.45));
    meshes.current.forEach((mesh, i) => {
      if (!mesh) return;
      const level = i === now ? at : at >= 1 ? 0 : (levels.current[i] ?? 0);
      if (loaded) levels.current[i] = level;
      const m = mesh.material as THREE.MeshBasicMaterial;
      m.opacity = level * level * (3 - 2 * level);
      mesh.visible = level > 0.001;
      mesh.renderOrder = i === now ? 5.1 : 5;
    });
    if (loaded && at < 1) moving = true;
    if (light.current && glows[now]) {
      const c = light.current.color;
      if (first || reducedMotion) c.copy(glows[now]);
      else c.lerp(glows[now], 1 - Math.exp(-6 * delta));
      if (Math.abs(c.r - glows[now].r) + Math.abs(c.g - glows[now].g) + Math.abs(c.b - glows[now].b) > 0.01) moving = true;
    }

    if (moving && wasMoving.current && frames.current >= 3 && pace.current(rawDelta * 1000)) onSlow();
    wasMoving.current = moving;
    // Two frames in, the textures are up and the shaders are built.
    if (loaded && frames.current < 3) {
      frames.current++;
      moving = true;
      if (frames.current === 3) ready.current?.();
    }
    if (moving) invalidate();
  }, -1);

  return (
    <group>
      {pictures.map((p, i) => (
        <mesh
          key={i}
          ref={(m) => {
            meshes.current[i] = m;
          }}
          geometry={geometry}
          position-z={0.03}
          visible={false}
        >
          <meshBasicMaterial map={p.texture} color={[PICTURE_GAIN, PICTURE_GAIN, PICTURE_GAIN]} transparent opacity={0} toneMapped={false} depthWrite={false} />
        </mesh>
      ))}
      <rectAreaLight
        ref={light}
        width={screen.width}
        height={screen.height}
        intensity={SCREEN_LIGHT}
        position={[0, screen.bottomY + screen.height / 2, screen.z + 0.4]}
      />
    </group>
  );
}
