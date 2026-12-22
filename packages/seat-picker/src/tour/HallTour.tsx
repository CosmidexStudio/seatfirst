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
import { HallDataContext, PickerStoreContext, ShowContext, useHallData, usePickerStore } from '../state/context';
import { buildHallData } from '../state/hallData';
import { createPickerStore } from '../state/store';
import { PALETTES } from '../theme';
import type { Hall, Seat } from '../types';
import { narrowness } from './frame';
import { HEAD_TURN, lookAt, newPose, seatPose, type Pose } from './pose';
import { createTourSlide, type SlideLook } from './slides';
import { DETAIL_STEPS, createPaceWatch, slideOpacity, tourLeg, tourLights, type TourStop } from './tourMath';
import { TourShow } from './tourShow';

export interface HallTourProps {
  hall: Hall;
  stops: readonly TourStop[];
  /** Where the tour is, 0 to stops.length - 1. Read whenever the page scrolls. */
  progress: () => number;
  /** A seat to sit in instead of the tour's own, until it is null again. */
  sit?: string | null;
  trailerSrc?: string;
  /** Seats light up under the pointer, and onPick gets the one that is clicked or tapped. */
  pickable?: boolean;
  onPick?: (seat: Seat) => void;
  /** The first complete picture is on screen. */
  onReady?: () => void;
  look: SlideLook;
  className?: string;
}

/**
 * The hall as a place to move through: scrolling carries you from seat to seat,
 * with words on the cinema screen. Draws only when something changes, so a page
 * at rest costs nothing.
 */
export function HallTour({ hall, stops, progress, sit = null, trailerSrc, pickable = false, onPick, onReady, look, className }: HallTourProps) {
  const palette = PALETTES.dark;
  const data = useMemo(() => buildHallData(hall, palette, 'USD', ' '), [hall, palette]);
  const [store] = useState(() => createPickerStore(1));
  const [reducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [show] = useState(() => new TourShow(trailerSrc, reducedMotion));
  const lowEnd = isLowEnd();
  const [detail, setDetail] = useState(0);
  const [sharpest] = useState(() => Math.min(lowEnd ? 1.25 : 1.5, Math.max(1, window.devicePixelRatio || 1)));

  useEffect(() => () => show.dispose(), [show]);

  // The picker's own seats do the pointing and clicking; a click here just means "sit there".
  const pick = useRef(onPick);
  useEffect(() => {
    pick.current = onPick;
  }, [onPick]);
  useEffect(
    () =>
      store.subscribe((s) => {
        const seat = s.selected[0] && data.seatById.get(s.selected[0]);
        if (!seat) return;
        s.clearSelection();
        s.setFocused(null);
        pick.current?.(seat);
      }),
    [store, data],
  );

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
            style={{ pointerEvents: pickable ? 'auto' : 'none' }}
          >
            <color attach="background" args={[palette.background]} />
            <fog attach="fog" args={[palette.fog, hall.room.depth * 1.5, hall.room.depth * 4]} />
            <TourRig show={show} stops={stops} progress={progress} sit={sit} reducedMotion={reducedMotion} onReady={onReady} onSlow={() => setDetail((d) => Math.min(d + 1, DETAIL_STEPS.length - 1))} />
            <HallScene hall={hall} palette={palette} beam={false} />
            <TourSlides show={show} stops={stops} progress={progress} look={look} reducedMotion={reducedMotion} />
            <ShowScene show={show} />
            {/* The effects size their buffers once, so a new resolution needs new ones. */}
            {!lowEnd && <Effects key={detail} />}
          </Canvas>
        </ShowContext.Provider>
      </HallDataContext.Provider>
    </PickerStoreContext.Provider>
  );
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** The whole hall from above and behind the last row, as if the ceiling were off. */
function abovePose(hall: Hall, aspect: number): Pose {
  const { width, height, depth } = hall.room;
  const narrow = narrowness(aspect);
  const target = new THREE.Vector3(0, THREE.MathUtils.lerp(1.1, -1.5, narrow), depth * 0.42);
  const position = new THREE.Vector3(width * 0.16, height * 1.7, depth * 1.3).sub(target).multiplyScalar(THREE.MathUtils.lerp(1, 1.75, narrow)).add(target);
  return { position, quaternion: lookAt(position, target), fov: 42 };
}

const _via = new THREE.Vector3();

/** From one pose to another, rising over the rows in between rather than going through them. */
function between(a: Pose, b: Pose, t: number, out: Pose): Pose {
  const lift = Math.min(3.2, 0.5 + a.position.distanceTo(b.position) * 0.22);
  _via.addVectors(a.position, b.position).multiplyScalar(0.5);
  _via.y += lift;
  const u = 1 - t;
  out.position
    .set(0, 0, 0)
    .addScaledVector(a.position, u * u)
    .addScaledVector(_via, 2 * u * t)
    .addScaledVector(b.position, t * t);
  out.quaternion.slerpQuaternions(a.quaternion, b.quaternion, t);
  out.fov = THREE.MathUtils.lerp(a.fov, b.fov, t);
  return out;
}

interface RigProps {
  show: TourShow;
  stops: readonly TourStop[];
  progress: () => number;
  sit: string | null;
  reducedMotion: boolean;
  onReady?: () => void;
  /** Frames come too slowly while moving. */
  onSlow: () => void;
}

/** Moves the camera, sets the lights and the film, and asks for the next frame while anything is still moving. */
function TourRig({ show, stops, progress, sit, reducedMotion, onReady, onSlow }: RigProps) {
  const { hall, seatById } = useHallData();
  const store = usePickerStore();
  const invalidate = useThree((s) => s.invalidate);
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));

  const poses = useMemo(
    () =>
      stops.map((stop) => {
        const seat = stop.seat ? seatById.get(stop.seat) : undefined;
        return seat ? seatPose(hall, seat, aspect) : abovePose(hall, aspect);
      }),
    [stops, hall, seatById, aspect],
  );
  const seat = sit ? seatById.get(sit) : undefined;
  const chosen = useMemo(() => (seat ? seatPose(hall, seat, aspect) : null), [seat, hall, aspect]);

  const at = useRef<number | null>(null);
  const base = useRef<Pose>(newPose());
  const flight = useRef<{ from: Pose; t: number } | null>(null);
  const head = useRef({ x: 0, y: 0, toX: 0, toY: 0 });
  const frames = useRef(0);

  // Sitting in another seat, or going back to the tour: fly there from wherever the camera is.
  const satIn = useRef(sit);
  useEffect(() => {
    if (satIn.current === sit) return;
    satIn.current = sit;
    const { position, quaternion, fov } = base.current;
    flight.current = reducedMotion ? null : { from: { position: position.clone(), quaternion: quaternion.clone(), fov }, t: 0 };
    invalidate();
  }, [sit, reducedMotion, invalidate]);

  // Anything that can change the picture asks for a frame.
  useEffect(() => {
    const wake = () => invalidate();
    const point = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || reducedMotion) return;
      head.current.toX = (e.clientX / window.innerWidth) * 2 - 1;
      head.current.toY = (e.clientY / window.innerHeight) * 2 - 1;
      invalidate();
    };
    window.addEventListener('scroll', wake, { passive: true });
    window.addEventListener('pointermove', point, { passive: true });
    const stopStore = store.subscribe(wake);
    const stopShow = show.subscribe(wake);
    show.video.addEventListener('seeked', wake);
    return () => {
      window.removeEventListener('scroll', wake);
      window.removeEventListener('pointermove', point);
      stopStore();
      stopShow();
      show.video.removeEventListener('seeked', wake);
    };
  }, [invalidate, store, show, reducedMotion]);

  const ready = useRef(onReady);
  useEffect(() => {
    ready.current = onReady;
  }, [onReady]);

  const pace = useRef(createPaceWatch());
  const wasMoving = useRef(false);
  const goalPose = useRef<Pose>(newPose());
  const turn = useMemo(() => new THREE.Quaternion(), []);
  const euler = useMemo(() => new THREE.Euler(0, 0, 0, 'YXZ'), []);
  useFrame(({ camera }, rawDelta) => {
    // After a rest the first delta is as long as the rest was.
    const delta = Math.min(rawDelta, 1 / 20);
    const wanted = progress();
    const before = at.current ?? wanted;
    // Follow the scroll closely, smoothing out a wheel's steps.
    const p = reducedMotion ? wanted : THREE.MathUtils.damp(before, wanted, 9, delta);
    at.current = Math.abs(wanted - p) < 0.0005 ? wanted : p;
    let moving = at.current !== wanted;

    const leg = tourLeg(at.current, stops.length, reducedMotion);
    const goal = goalPose.current;
    if (chosen) {
      goal.position.copy(chosen.position);
      goal.quaternion.copy(chosen.quaternion);
      goal.fov = chosen.fov;
    } else {
      between(poses[leg.from]!, poses[leg.to]!, leg.t, goal);
    }

    const pose = base.current;
    const f = flight.current;
    if (f) {
      f.t = Math.min(1, f.t + delta / 1.5);
      between(f.from, goal, ease(f.t), pose);
      if (f.t >= 1) flight.current = null;
      moving = true;
    } else {
      pose.position.copy(goal.position);
      pose.quaternion.copy(goal.quaternion);
      pose.fov = goal.fov;
    }

    const h = head.current;
    h.x = THREE.MathUtils.damp(h.x, h.toX, 4, delta);
    h.y = THREE.MathUtils.damp(h.y, h.toY, 4, delta);
    if (Math.abs(h.x - h.toX) + Math.abs(h.y - h.toY) > 0.002) moving = true;
    turn.setFromEuler(euler.set(-h.y * HEAD_TURN.pitch, -h.x * HEAD_TURN.yaw, 0));

    camera.position.copy(pose.position);
    camera.quaternion.copy(pose.quaternion).multiply(turn);
    const lens = camera as THREE.PerspectiveCamera;
    if (Math.abs(lens.fov - pose.fov) > 0.001) {
      lens.fov = pose.fov;
      lens.updateProjectionMatrix();
    }

    const lights = tourLights(stops, leg);
    if (at.current > 1 && stops.some((s) => s.film)) show.load();
    const filming = show.set(lights.house, lights.film);

    // The first frame after a rest is as late as the rest was long.
    if (moving && wasMoving.current && frames.current >= 3 && pace.current(rawDelta * 1000)) onSlow();
    wasMoving.current = moving;

    // Two frames in, the textures are up and the shaders are built.
    if (frames.current < 3) {
      frames.current++;
      moving = true;
      if (frames.current === 3) ready.current?.();
    }
    if (moving || (filming && !reducedMotion)) invalidate();
  }, -1);

  return null;
}

/** Light a full screen of slide throws into the room. */
const SLIDE_LIGHT = 6;

/** Makes up for what the film-like tone curve takes from a bright flat color. */
const SLIDE_GAIN = 1.3;

/** The words on the screen, one slide per stop, and the light they throw into the hall. */
function TourSlides({ show, stops, progress, look, reducedMotion }: Pick<RigProps, 'show' | 'stops' | 'progress' | 'reducedMotion'> & { look: SlideLook }) {
  const { hall } = useHallData();
  const { screen, room } = hall;
  const invalidate = useThree((s) => s.invalidate);
  const geometry = useMemo(() => buildScreenGeometry(screen), [screen]);
  useDisposeOnChange(geometry);
  const slides = useMemo(
    () => stops.map((s) => (s.slide ? createTourSlide(s.slide, screen.width / screen.height, look) : null)),
    [stops, screen, look],
  );
  useEffect(() => {
    let live = true;
    void document.fonts?.load(`700 100px ${look.font}`).then(() => {
      if (!live) return;
      for (const s of slides) s?.draw();
      invalidate();
    });
    return () => {
      live = false;
      for (const s of slides) s?.texture.dispose();
    };
  }, [slides, look.font, invalidate]);

  const materials = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  const light = useRef<THREE.RectAreaLight>(null);
  useEffect(() => {
    light.current?.lookAt(0, screen.bottomY + screen.height / 2, room.depth);
  }, [screen, room.depth]);

  const shown = useRef<number | null>(null);
  useFrame((_, delta) => {
    const wanted = progress();
    shown.current = reducedMotion ? wanted : THREE.MathUtils.damp(shown.current ?? wanted, wanted, 9, Math.min(delta, 1 / 20));
    const leg = tourLeg(shown.current, stops.length, reducedMotion);
    materials.current.forEach((m, i) => {
      if (!m) return;
      m.opacity = slideOpacity(stops, leg, i);
      m.visible = m.opacity > 0.001;
    });
    if (light.current) light.current.intensity = SLIDE_LIGHT * show.houseLevel();
  }, -1);

  return (
    <group>
      {slides.map((slide, i) =>
        slide ? (
          <mesh key={i} geometry={geometry} position-z={0.004 + i * 0.001} renderOrder={0.1 + i * 0.1}>
            <meshBasicMaterial
              ref={(m) => {
                materials.current[i] = m;
              }}
              map={slide.texture}
              color={[SLIDE_GAIN, SLIDE_GAIN, SLIDE_GAIN]}
              transparent
              opacity={i === 0 ? 1 : 0}
              toneMapped={false}
              depthWrite={false}
            />
          </mesh>
        ) : null,
      )}
      <rectAreaLight
        ref={light}
        width={screen.width}
        height={screen.height}
        color={look.background}
        intensity={SLIDE_LIGHT}
        position={[0, screen.bottomY + screen.height / 2, screen.z + 0.4]}
      />
    </group>
  );
}
