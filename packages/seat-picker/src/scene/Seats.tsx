import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { SEAT_DIMENSIONS } from '../layout/geometry';
import { isAccessible } from '../selection/rows';
import { useHallData, usePicker, usePickerStore } from '../state/context';
import type { ScenePalette } from '../theme';
import type { Seat, SeatType } from '../types';
import { isLowEnd } from './quality';
import { PHOTO_GAIN, usePhotos } from './photos';
import { buildSeatModel } from './seatModels';
import { TAP_SLOP, useSeatTaps } from './taps';
import { shared } from './surfaces';
import { useDisposeOnChange } from './dispose';

const SEAT_TYPES: SeatType[] = ['standard', 'recliner', 'couch', 'wheelchair', 'companion'];

/** Height above the seat base where markers and the tooltip point sit. */
const SEAT_TOP: Record<SeatType, number> = {
  standard: 1.2,
  companion: 1.2,
  couch: 1.2,
  recliner: 1.5,
  wheelchair: 1.35,
};

/** Lifts seats off the floor no further than the floor's own depth step. */
const SHADOW_LIFT = 0.006;

/** A color pushed above 1.0 so it glows under bloom. */
const glow = (color: string, strength: number) => new THREE.Color(color).multiplyScalar(strength);

/** Every seat, one instanced mesh pair per seat type, plus selection and focus markers. */
export function Seats() {
  const { hall } = useHallData();
  const byType = useMemo(() => {
    const groups = new Map<SeatType, Seat[]>();
    for (const t of SEAT_TYPES) groups.set(t, []);
    for (const seat of hall.seats) groups.get(seat.type)!.push(seat);
    return groups;
  }, [hall.seats]);

  usePointerCursor();
  const tapSeat = useSeatTaps();
  // Seated, in one seat or comparing two: markers would sit right in front of the camera.
  const inPov = usePicker((s) => s.pov !== null || s.compare?.second != null);

  return (
    <group>
      {SEAT_TYPES.map((type) => {
        const seats = byType.get(type)!;
        return seats.length > 0 ? <SeatTypeInstances key={type} type={type} seats={seats} onTap={tapSeat} /> : null;
      })}
      {!inPov && <SeatMarkers />}
      {!inPov && <FocusRing />}
    </group>
  );
}

interface ColorState {
  palette: ScenePalette;
  selected: ReadonlySet<string>;
  highlighted: string | null;
}

function seatColor(seat: Seat, s: ColorState, out: THREE.Color): THREE.Color {
  const { palette } = s;
  if (s.selected.has(seat.id)) out.set(palette.seat.selected);
  else if (seat.status === 'available' && isAccessible(seat)) out.set(palette.accessible);
  else out.set(palette.seat[seat.status]);
  if (s.highlighted === seat.id) out.lerp(WHITE, seat.status === 'available' ? 0.35 : 0.15);
  return out;
}

const WHITE = new THREE.Color('#ffffff');

interface InstancesProps {
  type: SeatType;
  seats: Seat[];
  /** A finger, not a mouse, came down on a seat. */
  onTap: (seat: Seat, event: Event) => void;
}

function SeatTypeInstances({ type, seats, onTap }: InstancesProps) {
  const { palette } = useHallData();
  const store = usePickerStore();
  const selected = usePicker((s) => s.selected);
  const hovered = usePicker((s) => s.hovered);
  const focused = usePicker((s) => s.focused);

  const frameRef = useRef<THREE.InstancedMesh>(null);
  const fabricRef = useRef<THREE.InstancedMesh>(null);
  const trimRef = useRef<THREE.InstancedMesh>(null);
  const shadowRef = useRef<THREE.InstancedMesh>(null);
  const lastClick = useRef<{ id: string; toggled: boolean } | null>(null);
  // Fewer triangles each when there are many: no more is seen of any one of them.
  const detail = isLowEnd() ? 0.5 : seats.length > 300 ? 0.5 : seats.length > 60 ? 0.7 : 1;
  const model = useMemo(() => buildSeatModel(type, detail), [type, detail]);
  useDisposeOnChange(model.frame, model.fabric, model.trim);
  const leatherSeat = type === 'recliner' || type === 'couch';
  const photos = usePhotos();
  const surface = photos ? (leatherSeat ? photos.leather : photos.velvet) : leatherSeat ? shared.leather() : shared.velour();
  const gain = photos ? PHOTO_GAIN : 1.15;
  const shadowMap = shared.shadow();
  const shadowPlane = useMemo(() => {
    if (!model.shadow) return null;
    const g = new THREE.PlaneGeometry(model.shadow.width, model.shadow.depth);
    g.rotateX(-Math.PI / 2);
    g.translate(0, SHADOW_LIFT, model.shadow.z);
    return g;
  }, [model.shadow]);
  useDisposeOnChange(shadowPlane);

  // Placement: only when the seats change.
  useLayoutEffect(() => {
    const frame = frameRef.current;
    const fabric = fabricRef.current;
    if (!frame || !fabric) return;
    const meshes = [frame, fabric, trimRef.current, shadowRef.current].filter((x): x is THREE.InstancedMesh => x != null);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const one = new THREE.Vector3(1, 1, 1);
    const p = new THREE.Vector3();
    seats.forEach((seat, i) => {
      p.set(...seat.position);
      q.setFromAxisAngle(up, seat.rotationY);
      m.compose(p, q, one);
      for (const mesh of meshes) mesh.setMatrixAt(i, m);
    });
    for (const mesh of meshes) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [seats]);

  // Colors: whenever status, selection or highlight change.
  useLayoutEffect(() => {
    const fabric = fabricRef.current;
    if (!fabric) return;
    const state: ColorState = {
      palette,
      selected: new Set(selected),
      highlighted: hovered ?? focused,
    };
    const c = new THREE.Color();
    seats.forEach((seat, i) => fabric.setColorAt(i, seatColor(seat, state, c)));
    if (fabric.instanceColor) fabric.instanceColor.needsUpdate = true;
  }, [seats, palette, selected, hovered, focused]);

  const seatAt = (e: ThreeEvent<PointerEvent | MouseEvent>) => (e.instanceId === undefined ? undefined : seats[e.instanceId]);

  const onPointerMove = (e: ThreeEvent<PointerEvent>) => {
    if (store.getState().pov) return; // seat view: dragging looks around
    e.stopPropagation();
    // While orbiting (a button is held), don't flash tooltips over the seats sweeping past.
    store.getState().setHovered(e.buttons !== 0 ? null : (seatAt(e)?.id ?? null));
  };
  const onPointerOut = (e: ThreeEvent<PointerEvent>) => {
    const seat = seatAt(e);
    if (seat && store.getState().hovered === seat.id) store.getState().setHovered(null);
  };
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    const touch = (e.nativeEvent as PointerEvent).pointerType === 'touch';
    if (e.delta > (touch ? TAP_SLOP : 6)) return; // the end of a drag, not a click
    if (store.getState().pov) return;
    if (e.nativeEvent.detail > 1) return; // the second click of a double-click
    e.stopPropagation();
    const seat = seatAt(e);
    if (!seat) return;
    if (touch) {
      onTap(seat, e.nativeEvent);
      return;
    }
    const s = store.getState();
    const before = s.selected;
    s.toggleSeat(seat);
    lastClick.current = { id: seat.id, toggled: store.getState().selected !== before };
    s.setFocused(null);
  };

  // Double-click: sit in the seat. Its first click already toggled the
  // seat; undo that, so looking never changes your selection.
  const onDoubleClick = (e: ThreeEvent<MouseEvent>) => {
    // Not while comparing: the first click already picked the second seat.
    if (store.getState().pov || store.getState().compare) return;
    // Nor by finger: quick taps on seats are just that.
    if (lastClick.current === null) return;
    e.stopPropagation();
    const seat = seatAt(e);
    if (!seat) return;
    const s = store.getState();
    if (lastClick.current?.id === seat.id && lastClick.current.toggled) s.toggleSeat(seat);
    lastClick.current = null;
    s.dismissNotice();
    s.enterPov(seat.id);
  };

  return (
    <group
      key={seats.length}
      onPointerMove={onPointerMove}
      onPointerOut={onPointerOut}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
    >
      {/* Molded plastic: a soft satin sheen. */}
      <instancedMesh ref={frameRef} args={[model.frame, undefined, seats.length]} castShadow receiveShadow>
        <meshStandardMaterial color={palette.seatFrame} vertexColors roughness={0.48} metalness={0} envMapIntensity={0.6} />
      </instancedMesh>
      <instancedMesh ref={fabricRef} args={[model.fabric, undefined, seats.length]} castShadow receiveShadow>
        {leatherSeat ? (
          <meshStandardMaterial
            color={[gain, gain, gain]}
            vertexColors
            map={surface.map}
            normalMap={surface.normalMap}
            normalScale={photos ? [0.7, 0.7] : [0.22, 0.22]}
            roughness={0.52}
            envMapIntensity={0.7}
          />
        ) : (
          // Velour: a soft sheen at grazing angles, like a real cinema seat.
          <meshPhysicalMaterial
            color={[gain, gain, gain]}
            vertexColors
            map={surface.map}
            normalMap={surface.normalMap}
            normalScale={photos ? [0.9, 0.9] : [0.3, 0.3]}
            roughness={0.92}
            sheen={0.5}
            sheenRoughness={0.45}
            sheenColor="#7d5a5c"
            envMapIntensity={0.3}
          />
        )}
      </instancedMesh>
      <instancedMesh ref={trimRef} args={[model.trim, undefined, seats.length]}>
        <meshStandardMaterial color="#6d6762" vertexColors roughness={0.35} metalness={0.85} />
      </instancedMesh>
      {shadowPlane && (
        // Soft contact shadow under each seat. Not clickable: the floor around a seat is not the seat.
        <instancedMesh ref={shadowRef} args={[shadowPlane, undefined, seats.length]} raycast={() => null} renderOrder={-1}>
          <meshBasicMaterial color="#000000" alphaMap={shadowMap} transparent opacity={0.75} depthWrite={false} />
        </instancedMesh>
      )}
    </group>
  );
}

/** Show the pointer cursor over seats. */
function usePointerCursor() {
  const hovered = usePicker((s) => (s.pov ? null : s.hovered));
  const getState = useThree((s) => s.get);
  useEffect(() => {
    const canvas = getState().gl.domElement;
    canvas.style.cursor = hovered ? 'pointer' : '';
    return () => {
      canvas.style.cursor = '';
    };
  }, [getState, hovered]);
}

/**
 * Floating diamonds over selected seats (and pulsing ones over suggested
 * seats), so a selection reads by shape as well as color.
 */
function SeatMarkers() {
  const { seatById, palette } = useHallData();
  const selected = usePicker((s) => s.selected);
  const suggestion = usePicker((s) => s.suggestion);
  const selectedColor = useMemo(() => glow(palette.seat.selected, 2.2), [palette.seat.selected]);
  const suggestedColor = useMemo(() => glow(palette.ui.focus, 2.4), [palette.ui.focus]);

  const markers: { seat: Seat; suggested: boolean }[] = [];
  for (const id of selected) {
    const seat = seatById.get(id);
    if (seat) markers.push({ seat, suggested: false });
  }
  for (const id of suggestion?.ids ?? []) {
    const seat = seatById.get(id);
    if (seat && !selected.includes(id)) markers.push({ seat, suggested: true });
  }

  return (
    <group>
      {markers.map(({ seat, suggested }) => (
        <Marker key={seat.id} seat={seat} suggested={suggested} color={suggested ? suggestedColor : selectedColor} />
      ))}
    </group>
  );
}

function Marker({ seat, suggested, color }: { seat: Seat; suggested: boolean; color: THREE.Color }) {
  const ref = useRef<THREE.Mesh>(null);
  const baseY = seat.position[1] + SEAT_TOP[seat.type];
  const phase = useMemo(() => (seat.number * 0.7) % (Math.PI * 2), [seat.number]);
  const time = useRef(0);
  useFrame(({ camera }, delta) => {
    const mesh = ref.current;
    if (!mesh) return;
    // Its own clock: the hall's starts over each time the hall wakes from rest.
    time.current += Math.min(delta, 0.1);
    const t = time.current;
    mesh.position.y = baseY + Math.sin(t * 2.2 + phase) * 0.05;
    mesh.rotation.y = t * 1.4 + phase;
    // It points a seat out from afar. Up close, on foot, the seat speaks for itself.
    const near = THREE.MathUtils.smoothstep(camera.position.distanceTo(mesh.position), 1.3, 3.2);
    mesh.scale.setScalar(near * (suggested ? 1 + Math.sin(t * 5) * 0.18 : 1));
  });
  return (
    <mesh ref={ref} position={[seat.position[0], baseY, seat.position[2]]}>
      <octahedronGeometry args={[0.11, 0]} />
      <meshBasicMaterial color={color} toneMapped={false} />
    </mesh>
  );
}

/** A ring on the floor round the seat that has keyboard focus. */
function FocusRing() {
  const { seatById, palette } = useHallData();
  const focused = usePicker((s) => s.focused);
  const color = useMemo(() => glow(palette.ui.focus, 2), [palette.ui.focus]);
  const seat = focused ? seatById.get(focused) : undefined;
  if (!seat) return null;
  const { width, depth } = SEAT_DIMENSIONS[seat.type];
  const radius = Math.max(width, depth) * 0.62;
  return (
    <mesh position={[seat.position[0], seat.position[1] + 0.03, seat.position[2]]} rotation-x={-Math.PI / 2}>
      <ringGeometry args={[radius, radius + 0.05, 40]} />
      <meshBasicMaterial color={color} toneMapped={false} />
    </mesh>
  );
}

/** Where the tooltip should point: the seat's top, in canvas pixels; null to hide it. */
export type TooltipPlacement = (point: { x: number; y: number } | null, viewport: { width: number; height: number }) => void;

/**
 * Keeps the HTML tooltip next to the seat it describes (hovered, or focused by
 * keyboard or touch) every frame, so it follows the seat as the camera moves.
 * Reports a screen point; the owner of the tooltip moves it, React only
 * renders its content.
 */
export function TooltipTracker({ place }: { place: TooltipPlacement }) {
  const { seatById } = useHallData();
  const store = usePickerStore();
  const point = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    const { hovered, focused, pov } = store.getState();
    const id = pov ? null : (hovered ?? focused);
    const seat = id ? seatById.get(id) : undefined;
    if (!seat) return place(null, size);
    point.set(seat.position[0], seat.position[1] + SEAT_TOP[seat.type] + 0.2, seat.position[2]).project(camera);
    if (point.z > 1) return place(null, size);
    place({ x: ((point.x + 1) / 2) * size.width, y: ((1 - point.y) / 2) * size.height }, size);
  });
  return null;
}
