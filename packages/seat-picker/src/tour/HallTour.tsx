'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import * as THREE from 'three';
import { ShowScene } from '../pov/Show';
import { Effects } from '../scene/Effects';
import { HallScene } from '../scene/HallScene';
import { buildScreenGeometry } from '../scene/builders';
import { useDisposeOnChange } from '../scene/dispose';
import { sceneLight } from '../scene/HallLight';
import { isLowEnd } from '../scene/quality';
import { HallDataContext, PickerStoreContext, ShowContext, useHallData, usePickerStore } from '../state/context';
import { buildHallData } from '../state/hallData';
import { createPickerStore } from '../state/store';
import { PALETTES } from '../theme';
import type { Hall, Seat } from '../types';
import { createHallDrawing, type HallDrawing } from './drawing';
import { narrowness } from './frame';
import { HEAD_TURN, lookAt, newPose, seatPose, type Pose } from './pose';
import { createTourSlide, type SlideLook } from './slides';
import { DETAIL_STEPS, createPaceWatch, slideOpacity, tourDrawing, tourLeg, tourLights, tourLit, type TourStop } from './tourMath';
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
  /** Color of the paper at a drawing stop. */
  paper?: string;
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
export function HallTour({ hall, stops, progress, sit = null, trailerSrc, pickable = false, onPick, paper = '#1b3d6e', onReady, look, className }: HallTourProps) {
  const palette = PALETTES.dark;
  const data = useMemo(() => buildHallData(hall, palette, 'USD', ' '), [hall, palette]);
  const [store] = useState(() => createPickerStore(1));
  const [reducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [show] = useState(() => new TourShow(trailerSrc, reducedMotion));
  const hallRef = useRef<THREE.Group>(null);
  const lowEnd = isLowEnd();
  const [detail, setDetail] = useState(0);
  const [sharpest] = useState(() => Math.min(lowEnd ? 1.25 : 1.5, Math.max(1, window.devicePixelRatio || 1)));

  useEffect(() => () => show.dispose(), [show]);

  // The picker's own seats do the pointing and clicking; a click here just means "sit there".
  // The tour lights seats up the same way, which must never seat anyone.
  const lightingRef = useRef(false);
  const pick = useRef(onPick);
  useEffect(() => {
    pick.current = pickable ? onPick : undefined;
  }, [onPick, pickable]);
  useEffect(
    () =>
      store.subscribe((s, before) => {
        if (lightingRef.current || before.selected.length > 0) return;
        const seat = s.selected[0] && data.seatById.get(s.selected[0]);
        const chosen = pick.current;
        if (!seat || !chosen) return;
        s.clearSelection();
        s.setFocused(null);
        chosen(seat);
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
            shadows={lowEnd ? false : 'percentage'}
            dpr={sharpest * DETAIL_STEPS[detail]!}
            camera={{ fov: 55, near: 0.1, far: 250 }}
            gl={{ antialias: lowEnd, powerPreference: 'high-performance' }}
            style={{ pointerEvents: pickable ? 'auto' : 'none' }}
          >
            <color attach="background" args={[palette.background]} />
            <fog attach="fog" args={[palette.fog, hall.room.depth * 1.5, hall.room.depth * 4]} />
            <TourRig hallRef={hallRef} lightingRef={lightingRef} show={show} stops={stops} progress={progress} sit={sit} reducedMotion={reducedMotion} onReady={onReady} onSlow={() => setDetail((d) => Math.min(d + 1, DETAIL_STEPS.length - 1))} />
            {/* Sinks flat when the hall becomes a drawing. */}
            <group ref={hallRef}>
              <HallScene hall={hall} palette={palette} />
              <TourSlides show={show} stops={stops} progress={progress} look={look} reducedMotion={reducedMotion} />
              <ShowScene show={show} />
            </group>
            {stops.some((s) => s.drawing) && <Drawing hallRef={hallRef} stops={stops} progress={progress} paper={paper} reducedMotion={reducedMotion} />}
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
  const target = new THREE.Vector3(0, THREE.MathUtils.lerp(1.9, -1.5, narrow), depth * 0.42);
  const position = new THREE.Vector3(width * 0.16, height * 1.7, depth * 1.3).sub(target).multiplyScalar(THREE.MathUtils.lerp(1, 1.75, narrow)).add(target);
  return { position, quaternion: lookAt(position, target), fov: 42 };
}

/** Looking from one place in the hall to another. Tall windows step back, so as much of the hall fits. */
function viewPose(hall: Hall, view: NonNullable<TourStop['view']>, aspect: number): Pose {
  const { width, height, depth } = hall.room;
  const place = ([x, y, z]: readonly [number, number, number]) => new THREE.Vector3(x * width, y * height, z * depth);
  const target = place(view.at);
  const narrow = narrowness(aspect);
  const position = place(view.from);
  // A tall window has no room beside the screen, so it looks straight at it.
  target.x = THREE.MathUtils.lerp(target.x, (position.x * target.z) / position.z, narrow);
  position.sub(target).multiplyScalar(THREE.MathUtils.lerp(1, 1.9, narrow)).add(target);
  target.y -= 1.6 * narrow;
  return { position, quaternion: lookAt(position, target), fov: view.fov ?? 45 };
}

const PLAN_FOV = 24;

/** Straight above the floor plan: beside the words on a wide window, over them on a tall one. */
function planPose(hall: Hall, aspect: number): Pose {
  const { width, depth } = hall.room;
  const above = narrowness(aspect) > 0.5;
  // How much of the floor the window covers, top to bottom.
  const covers = above ? Math.max((depth + 3.4) / 0.36, (width + 4.5) / aspect) : depth + 9.5;
  const y = covers / 2 / Math.tan(THREE.MathUtils.degToRad(PLAN_FOV / 2));
  const x = above ? 0 : -covers * aspect * 0.21;
  const z = above ? covers * 0.36 - 2 : depth / 2 - 0.3;
  return { position: new THREE.Vector3(x, y, z), quaternion: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2), fov: PLAN_FOV };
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

const _from = new THREE.Vector3();
const _to = new THREE.Vector3();
const _now = new THREE.Vector3();
const _fix = new THREE.Quaternion();
/** Where a point is, as a direction from the camera. */
const seenFrom = (pose: Pose, point: THREE.Vector3, out: THREE.Vector3) => out.copy(point).sub(pose.position).normalize().applyQuaternion(_fix.copy(pose.quaternion).invert());

/** Turns the camera so a point goes straight from where it is in one view to where it is in the other. The way up to a floor plan is long enough to lose the hall otherwise. */
function keepInView(point: THREE.Vector3, a: Pose, b: Pose, t: number, pose: Pose) {
  const wanted = seenFrom(a, point, _from).lerp(seenFrom(b, point, _to), t).normalize();
  seenFrom(pose, point, _now);
  pose.quaternion.multiply(_fix.setFromUnitVectors(wanted, _now));
}

interface RigProps {
  hallRef: RefObject<THREE.Group | null>;
  /** True while the tour itself is lighting seats up, so that is not taken for a click. */
  lightingRef: RefObject<boolean>;
  show: TourShow;
  stops: readonly TourStop[];
  progress: () => number;
  sit: string | null;
  reducedMotion: boolean;
  onReady?: () => void;
  /** Frames come too slowly while moving. */
  onSlow: () => void;
}

const NONE: readonly string[] = [];

/** Moves the camera, sets the lights and the film, and asks for the next frame while anything is still moving. */
function TourRig({ lightingRef, show, stops, progress, sit, reducedMotion, onReady, onSlow }: RigProps) {
  const { hall, seatById } = useHallData();
  const store = usePickerStore();
  const invalidate = useThree((s) => s.invalidate);
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));

  const poses = useMemo(
    () =>
      stops.map((stop) => {
        if (stop.drawing) return planPose(hall, aspect);
        if (stop.view) return viewPose(hall, stop.view, aspect);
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

  const litCount = useRef(0);
  const pace = useRef(createPaceWatch());
  const wasMoving = useRef(false);
  const goalPose = useRef<Pose>(newPose());
  const middle = useMemo(() => new THREE.Vector3(0, 0, hall.room.depth * 0.45), [hall]);
  const turn = useMemo(() => new THREE.Quaternion(), []);
  const euler = useMemo(() => new THREE.Euler(0, 0, 0, 'YXZ'), []);
  useFrame(({ camera, scene }, rawDelta) => {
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
      if (stops[leg.from]!.drawing || stops[leg.to]!.drawing) keepInView(middle, poses[leg.from]!, poses[leg.to]!, leg.t, goal);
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
    // Seen from outside the seats, a turn moves everything at once, so it is smaller; a drawing lies still.
    const stopTurn = (i: number) => (stops[i]!.drawing ? 0 : stops[i]!.seat ? 1 : 0.4);
    const amount = chosen ? 1 : THREE.MathUtils.lerp(stopTurn(leg.from), stopTurn(leg.to), leg.t);
    turn.setFromEuler(euler.set(-h.y * HEAD_TURN.pitch * amount, -h.x * HEAD_TURN.yaw * amount, 0));

    camera.position.copy(pose.position);
    camera.quaternion.copy(pose.quaternion).multiply(turn);
    const lens = camera as THREE.PerspectiveCamera;
    if (Math.abs(lens.fov - pose.fov) > 0.001) {
      lens.fov = pose.fov;
      lens.updateProjectionMatrix();
    }

    const lit = chosen ? NONE : tourLit(stops, leg);
    if (lit.length !== litCount.current) {
      litCount.current = lit.length;
      lightingRef.current = true;
      store.setState({ selected: [...lit] });
      lightingRef.current = false;
    }

    const lights = tourLights(stops, leg);
    if (at.current > 1 && stops.some((s) => s.film)) show.load();
    const filming = show.set(lights.house, lights.film);

    // The first frame after a rest is as late as the rest was long.
    if (moving && wasMoving.current && frames.current >= 3 && pace.current(rawDelta * 1000)) onSlow();
    wasMoving.current = moving;

    // Two frames in, the textures are up and the shaders are built.
    // The light is measured first; the hall isn't shown without it.
    if (frames.current < 3 && sceneLight(scene).ready) {
      frames.current++;
      moving = true;
      if (frames.current === 3) ready.current?.();
    }
    if (moving || (filming && !reducedMotion)) invalidate();
  }, -1);

  return null;
}

/** The hall's floor plan: lays the hall flat, draws the lines over it and brings up the paper. */
function Drawing({ hallRef, stops, progress, paper, reducedMotion }: Pick<RigProps, 'hallRef' | 'stops' | 'progress' | 'reducedMotion'> & { paper: string }) {
  const { hall } = useHallData();
  const drawing = useMemo(() => createHallDrawing(hall, '"Instrument Sans Variable", sans-serif'), [hall]);
  useEffect(() => () => drawing.dispose(), [drawing]);
  const sheet = useRef<THREE.Mesh>(null);
  const lines = useRef<HallDrawing['mesh']>(null);
  const at = useRef<number | null>(null);
  useFrame((_, delta) => {
    const wanted = progress();
    at.current = reducedMotion ? wanted : THREE.MathUtils.damp(at.current ?? wanted, wanted, 9, Math.min(delta, 1 / 20));
    const d = tourDrawing(stops, tourLeg(at.current, stops.length, reducedMotion));
    if (hallRef.current) hallRef.current.scale.y = Math.max(0.002, 1 - d.flat);
    if (lines.current) {
      lines.current.visible = d.ink > 0.001;
      lines.current.material.uniforms.drawn!.value = d.drawn;
      lines.current.material.uniforms.ink!.value = d.ink;
    }
    if (sheet.current) {
      sheet.current.visible = d.paper > 0.001;
      (sheet.current.material as THREE.MeshBasicMaterial).opacity = d.paper;
    }
  }, -1);
  return (
    <group>
      <mesh ref={sheet} rotation-x={-Math.PI / 2} position={[0, 0, hall.room.depth / 2]} renderOrder={20} visible={false}>
        <planeGeometry args={[400, 400]} />
        <meshBasicMaterial color={paper} transparent opacity={0} depthTest={false} depthWrite={false} toneMapped={false} fog={false} />
      </mesh>
      <primitive ref={lines} object={drawing.mesh} />
    </group>
  );
}

/** Light a full screen of slide throws into the room. */
const SLIDE_LIGHT = 6;
const WHITE = new THREE.Color(1, 1, 1);

/** Makes up for what the film-like tone curve takes from a bright flat color. */
const SLIDE_GAIN = 1.3;

/** The words on the screen, one slide per stop, and the light they throw into the hall. */
function TourSlides({ show, stops, progress, look, reducedMotion }: Pick<RigProps, 'show' | 'stops' | 'progress' | 'reducedMotion'> & { look: SlideLook }) {
  const { hall } = useHallData();
  const { screen } = hall;
  const invalidate = useThree((s) => s.invalidate);
  const scene = useThree((s) => s.scene);
  const geometry = useMemo(() => buildScreenGeometry(screen), [screen]);
  useDisposeOnChange(geometry);
  const slides = useMemo(
    () => stops.map((s) => (s.slide ? createTourSlide(s.slide, screen.width / screen.height, look) : null)),
    [stops, screen, look],
  );
  useEffect(() => {
    let live = true;
    void document.fonts?.load(`800 100px ${look.font}`).then(() => {
      if (!live) return;
      for (const s of slides) s?.draw();
      invalidate();
    });
    return () => {
      live = false;
      for (const s of slides) s?.texture.dispose();
    };
  }, [slides, look.font, invalidate]);

  const glow = useMemo(() => new THREE.Color(look.background).lerp(WHITE, 0.3), [look.background]);
  const materials = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  useEffect(() => () => sceneLight(scene).remove('slides'), [scene]);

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
    const light = sceneLight(scene).source('slides');
    light.color.copy(glow);
    light.intensity = SLIDE_LIGHT * show.houseLevel();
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
    </group>
  );
}
