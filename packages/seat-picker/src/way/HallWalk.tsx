'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { ShowScene } from '../pov/Show';
import { Effects } from '../scene/Effects';
import { HallScene } from '../scene/HallScene';
import { useDisposeOnChange } from '../scene/dispose';
import { sceneLight } from '../scene/HallLight';
import { isLowEnd } from '../scene/quality';
import { HallDataContext, PickerStoreContext, ShowContext, useHallData } from '../state/context';
import { buildHallData } from '../state/hallData';
import { createPickerStore } from '../state/store';
import { PALETTES } from '../theme';
import { narrowness } from '../tour/frame';
import { lookAt, newPose, seatPose, type Pose } from '../tour/pose';
import { DETAIL_STEPS, createPaceWatch } from '../tour/tourMath';
import { TourShow } from '../tour/tourShow';
import type { Hall } from '../types';
import { createWalk, trailRibbon, walkTime, type Walk } from './walk';
import type { Way } from './way';

export interface HallWalkProps {
  hall: Hall;
  way: Way;
  /** Which leg of the way you have walked. One past the last: sitting down. */
  step: number;
  /** All the seats to light up. */
  lit: readonly string[];
  /** The seat to sit down in at the end. */
  sitIn: string;
  /** Words on the cinema screen. */
  screenTitle: string;
  /** Color of the trail on the floor. */
  trail?: string;
  /** The first complete picture is on screen. */
  onReady?: () => void;
  /** You have got to where the step ends. Without motion you are there at once, and this isn't called. */
  onArrive?: () => void;
  className?: string;
}

/** The lights as people come in: a little down, so the trail and the seats stand out. */
const HOUSE = 0.7;
const EYES = 1.6;
/** Where you look: this far ahead on the path, and this high above the floor there. */
const LOOK = { ahead: 2.2, height: 1.15 };

/** The hall as you walk it, from the door along a trail on the floor to your seat. Draws only while you move. */
export function HallWalk({ hall, way, step, lit, sitIn, screenTitle, trail = '#f6c453', onReady, onArrive, className }: HallWalkProps) {
  const palette = PALETTES.dark;
  const data = useMemo(() => buildHallData(hall, palette, 'USD', screenTitle), [hall, palette, screenTitle]);
  const [store] = useState(() => createPickerStore(1));
  useEffect(() => store.setState({ selected: [...lit] }), [store, lit]);
  const [reducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [show] = useState(() => {
    const s = new TourShow(undefined, true);
    s.set(HOUSE, 0);
    return s;
  });
  useEffect(() => () => show.dispose(), [show]);
  const walk = useMemo(() => createWalk(way), [way]);
  const lowEnd = isLowEnd();
  const [detail, setDetail] = useState(0);
  const [sharpest] = useState(() => Math.min(lowEnd ? 1.25 : 1.5, Math.max(1, window.devicePixelRatio || 1)));

  return (
    <PickerStoreContext.Provider value={store}>
      <HallDataContext.Provider value={data}>
        <ShowContext.Provider value={show}>
          <Canvas
            className={className}
            frameloop="demand"
            shadows={lowEnd ? false : 'percentage'}
            dpr={sharpest * DETAIL_STEPS[detail]!}
            camera={{ fov: 62, near: 0.1, far: 250 }}
            gl={{ antialias: lowEnd, powerPreference: 'high-performance' }}
            style={{ pointerEvents: 'none' }}
          >
            <color attach="background" args={[palette.background]} />
            <fog attach="fog" args={[palette.fog, hall.room.depth * 1.5, hall.room.depth * 4]} />
            <Walker walk={walk} step={step} seats={lit} sitIn={sitIn} reducedMotion={reducedMotion} onReady={onReady} onArrive={onArrive} onSlow={() => setDetail((d) => Math.min(d + 1, DETAIL_STEPS.length - 1))} />
            <HallScene hall={hall} palette={palette} />
            <Trail walk={walk} color={trail} />
            <ShowScene show={show} />
            {!lowEnd && <Effects key={detail} />}
          </Canvas>
        </ShowContext.Provider>
      </HallDataContext.Provider>
    </PickerStoreContext.Provider>
  );
}

/** A lit line on the floor, all the way. */
function Trail({ walk, color }: { walk: Walk; color: string }) {
  const { hall } = useHallData();
  const geometry = useMemo(() => {
    const { positions, index } = trailRibbon(hall, walk, 0.07);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setIndex(index);
    return g;
  }, [hall, walk]);
  useDisposeOnChange(geometry);
  const lit = useMemo(() => new THREE.Color(color).multiplyScalar(0.8), [color]);
  return (
    <mesh geometry={geometry}>
      <meshBasicMaterial color={lit} side={THREE.DoubleSide} toneMapped={false} />
    </mesh>
  );
}

interface WalkerProps extends Pick<HallWalkProps, 'step' | 'sitIn' | 'onReady' | 'onArrive'> {
  walk: Walk;
  seats: readonly string[];
  reducedMotion: boolean;
  onSlow: () => void;
}

const ease = (t: number) => t * t * (3 - 2 * t);

/** The camera at eye height, walking to where the step ends and then sitting down. */
function Walker({ walk, step, seats, sitIn, reducedMotion, onReady, onArrive, onSlow }: WalkerProps) {
  const { hall, seatById } = useHallData();
  const invalidate = useThree((s) => s.invalidate);
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const seated = useMemo(() => seatPose(hall, seatById.get(sitIn) ?? hall.seats[0]!, aspect), [hall, seatById, sitIn, aspect]);
  /** The middle of the seats, to look at once you get there. */
  const there = useMemo(() => {
    const at = new THREE.Vector3();
    const found = seats.flatMap((id) => seatById.get(id) ?? []);
    for (const s of found) at.add(new THREE.Vector3(...s.position));
    return at.divideScalar(Math.max(1, found.length)).add(new THREE.Vector3(0, 0.75, 0));
  }, [seats, seatById]);

  const s = useRef<number | null>(null);
  const sat = useRef(0);
  const leg = useRef<{ fromS: number; toS: number; fromSat: number; toSat: number; t: number; time: number } | null>(null);
  const pose = useRef<Pose>(newPose());
  const turned = useRef(false);

  // Another step: walk there from wherever you are.
  const walkRef = useRef(walk);
  useEffect(() => {
    const down = step >= walk.stops.length;
    const toS = walk.stops[Math.min(step, walk.stops.length - 1)]!;
    const fresh = s.current === null || walkRef.current !== walk;
    walkRef.current = walk;
    if (fresh || reducedMotion) {
      s.current = toS;
      sat.current = down ? 1 : 0;
      leg.current = null;
      turned.current = false;
    } else {
      const fromS = s.current!;
      const toSat = down ? 1 : 0;
      const back = toS < fromS || toSat < sat.current;
      const time = Math.max(walkTime(toS - fromS), toSat !== sat.current ? 1.4 : 0) * (back ? 0.6 : 1);
      leg.current = { fromS, toS, fromSat: sat.current, toSat, t: 0, time };
    }
    invalidate();
  }, [step, walk, reducedMotion, invalidate]);

  const ready = useRef(onReady);
  const arrived = useRef(onArrive);
  useEffect(() => {
    ready.current = onReady;
    arrived.current = onArrive;
  }, [onReady, onArrive]);

  const frames = useRef(0);
  const pace = useRef(createPaceWatch());
  const wasMoving = useRef(false);
  const target = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, scene }, rawDelta) => {
    const delta = Math.min(rawDelta, 1 / 20);
    let moving = false;
    const l = leg.current;
    if (l) {
      l.t = Math.min(1, l.t + delta / l.time);
      const t = ease(l.t);
      s.current = l.fromS + (l.toS - l.fromS) * t;
      sat.current = l.fromSat + (l.toSat - l.fromSat) * t;
      if (l.t >= 1) {
        leg.current = null;
        arrived.current?.();
      }
      moving = true;
    }

    const at = s.current ?? 0;
    const p = pose.current;
    const [x, y, z] = walk.at(at);
    p.position.set(x, y + EYES, z);
    const [ax, ay, az] = walk.at(at + LOOK.ahead);
    // Near the end you look at your seats, not at the end of the trail.
    const near = THREE.MathUtils.smoothstep(at + LOOK.ahead, walk.length - 1.2, walk.length + 0.4);
    target.set(ax, ay + LOOK.height, az).lerp(there, near);
    const wanted = lookAt(p.position, target);
    if (!turned.current || reducedMotion) p.quaternion.copy(wanted);
    else p.quaternion.slerp(wanted, 1 - Math.exp(-5 * delta));
    turned.current = true;
    if (p.quaternion.angleTo(wanted) > 0.002) moving = true;
    p.fov = THREE.MathUtils.lerp(62, 78, narrowness(aspect));

    camera.position.lerpVectors(p.position, seated.position, sat.current);
    camera.quaternion.slerpQuaternions(p.quaternion, seated.quaternion, sat.current);
    const fov = THREE.MathUtils.lerp(p.fov, seated.fov, sat.current);
    const lens = camera as THREE.PerspectiveCamera;
    if (Math.abs(lens.fov - fov) > 0.001) {
      lens.fov = fov;
      lens.updateProjectionMatrix();
    }

    // The first frame after a rest is as late as the rest was long.
    if (moving && wasMoving.current && frames.current >= 3 && pace.current(rawDelta * 1000)) onSlow();
    wasMoving.current = moving;
    // Two frames in, the textures are up and the shaders are built.
    if (frames.current < 3 && sceneLight(scene).ready) {
      frames.current++;
      moving = true;
      if (frames.current === 3) ready.current?.();
    }
    if (moving) invalidate();
  }, -1);

  return null;
}
