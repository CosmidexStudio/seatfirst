import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { eyePosition } from '../scoring/eye';
import { createScoringContext, scoreSeat } from '../scoring/score';
import { seatTypeText } from '../selection/navigation';
import { seatTraits, traitsLine } from '../selection/traits';
import { useHallData, usePicker, usePickerStore, useShow } from '../state/context';
import type { Seat } from '../types';
import { Hint } from '../ui/Hint';
import { BackIcon, EyeIcon, VolumeIcon } from '../ui/icons';
import { compareFov, splitAxis, splitViews, type SplitAxis } from './compareMath';
import { clampLook, lookAt, lookQuaternion, type Look } from './orientation';
import { aisleText, meters, seatFacts } from './seatFacts';

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Renders the hall twice, once from each compared seat, into the two halves
 * of the canvas. Dragging turns both heads together, so the same part of the
 * hall stays in view on both sides. Takes over rendering while mounted.
 */
export function CompareRig() {
  const { hall, seatById } = useHallData();
  const compare = usePicker((s) => s.compare);
  const viewer = usePicker((s) => s.viewerHeight);
  const getState = useThree((s) => s.get);
  const setEvents = useThree((s) => s.setEvents);
  const show = useShow();
  const listener = usePicker((s) => s.compareListener);

  const cameras = useMemo(
    () => [new THREE.PerspectiveCamera(50, 1, 0.1, 250), new THREE.PerspectiveCamera(50, 1, 0.1, 250)] as const,
    [],
  );
  const screenCenter = useMemo(
    () => new THREE.Vector3(0, hall.screen.bottomY + hall.screen.height / 2, hall.screen.z),
    [hall.screen],
  );
  const views = useMemo(() => {
    const ids = compare?.second ? [compare.first, compare.second] : [];
    return ids.flatMap((id) => {
      const seat = seatById.get(id);
      if (!seat) return [];
      const eye = new THREE.Vector3(...eyePosition(seat, viewer));
      return [{ eye, yaw: seat.rotationY, facing: lookAt(eye, screenCenter, seat.rotationY) }];
    });
  }, [compare, seatById, viewer, screenCenter]);

  /** Head turn shared by both seats, on top of each one facing the screen. */
  const turn = useRef<Look>({ yaw: 0, pitch: 0 });

  // Seats can't be pointed at in a split view (the scene's pointer events
  // follow the hidden main camera), so they are off until the comparison ends.
  useEffect(() => {
    setEvents({ enabled: false });
    return () => setEvents({ enabled: true });
  }, [setEvents]);

  // Drag anywhere to look around in both seats.
  useEffect(() => {
    const el = getState().gl.domElement;
    let last: { x: number; y: number; id: number } | null = null;
    const down = (e: PointerEvent) => {
      last = { x: e.clientX, y: e.clientY, id: e.pointerId };
    };
    const move = (e: PointerEvent) => {
      if (!last || e.pointerId !== last.id) return;
      const k = (Math.PI * 0.8) / Math.max(1, el.clientHeight);
      turn.current = clampLook({
        yaw: turn.current.yaw + (e.clientX - last.x) * k,
        pitch: turn.current.pitch + (e.clientY - last.y) * k,
      });
      last = { x: e.clientX, y: e.clientY, id: e.pointerId };
    };
    const up = (e: PointerEvent) => {
      if (last?.id === e.pointerId) last = null;
    };
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [getState]);

  const forward = useMemo(() => new THREE.Vector3(), []);
  const up = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ gl, scene, size }) => {
    if (views.length < 2) return;
    const halves = splitViews(size.width, size.height);
    gl.setScissorTest(true);
    halves.forEach((v, i) => {
      const view = views[i]!;
      const camera = cameras[i]!;
      camera.aspect = v.width / Math.max(1, v.height);
      camera.fov = compareFov(camera.aspect);
      camera.updateProjectionMatrix();
      camera.position.copy(view.eye);
      const look = clampLook({ yaw: view.facing.yaw + turn.current.yaw, pitch: view.facing.pitch + turn.current.pitch });
      lookQuaternion(view.yaw, look, camera.quaternion);
      camera.updateMatrixWorld();
      gl.setViewport(v.x, v.y, v.width, v.height);
      gl.setScissor(v.x, v.y, v.width, v.height);
      gl.render(scene, camera);
    });
    gl.setScissorTest(false);
    gl.setViewport(0, 0, size.width, size.height);

    // The trailer is heard from one of the two seats. This runs after the
    // show's own update, which follows the (hidden) main camera.
    const ear = cameras[listener];
    ear.getWorldDirection(forward);
    up.set(0, 1, 0).applyQuaternion(ear.quaternion);
    show?.setListener(ear.position.toArray(), forward.toArray(), up.toArray());
  }, 1);

  return null;
}

/** Back button, hint and one card per seat, laid out over the two halves. */
export function CompareOverlay() {
  const { seatById } = useHallData();
  const store = usePickerStore();
  const compare = usePicker((s) => s.compare);
  const box = useRef<HTMLDivElement>(null);
  const [axis, setAxis] = useState<SplitAxis>('row');

  // Follow the canvas's shape, as the renderer does.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setAxis(splitAxis(el.clientWidth, el.clientHeight));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') store.getState().exitCompare();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [store]);

  const seats = compare?.second ? [seatById.get(compare.first), seatById.get(compare.second)] : [];
  if (seats.length < 2 || !seats[0] || !seats[1]) return null;

  return (
    <div ref={box} className="sf-compare" data-axis={axis}>
      <h2 className="sf-sr-only">
        Comparing row {seats[0].row}, seat {seats[0].number} with row {seats[1].row}, seat {seats[1].number}
      </h2>
      <span className="sf-compare-divider" aria-hidden="true" />
      <button type="button" className="sf-panel sf-button sf-pov-back" onClick={() => store.getState().exitCompare()}>
        <BackIcon />
        Back to the hall
      </button>
      <Hint>Drag to look around from both seats</Hint>
      {seats.map((seat, i) => (
        <div key={seat!.id} className="sf-compare-pane">
          <CompareCard seat={seat!} index={i as 0 | 1} />
        </div>
      ))}
    </div>
  );
}

function CompareCard({ seat, index }: { seat: Seat; index: 0 | 1 }) {
  const { hall, rows, formatPrice } = useHallData();
  const store = usePickerStore();
  const viewer = usePicker((s) => s.viewerHeight);
  const selected = usePicker((s) => s.selected.includes(seat.id));
  const listening = usePicker((s) => s.compareListener === index);
  const show = useShow();
  const context = useMemo(() => createScoringContext(hall), [hall]);
  const score = useMemo(() => scoreSeat(hall, seat, context, viewer), [hall, seat, context, viewer]);
  const facts = useMemo(() => seatFacts(hall, rows, seat, viewer), [hall, rows, seat, viewer]);
  const about = seatTraits(seat, score, facts);

  return (
    <section className="sf-panel sf-compare-card" aria-label={`Row ${seat.row}, seat ${seat.number}`}>
      <div className="sf-details-head">
        <div>
          <h3 className="sf-details-title">
            Row {seat.row}, seat {seat.number}
          </h3>
          <p className="sf-details-meta">
            {capitalize(seatTypeText(seat))}, {formatPrice(seat.price)}
          </p>
        </div>
      </div>
      <p className="sf-details-summary">{traitsLine(about)}.</p>
      {about.notice && <p className="sf-notice-line">{about.notice}.</p>}
      <dl className="sf-facts sf-compare-facts">
        <div>
          <dt>Screen</dt>
          <dd>{meters(facts.screenDistance)} away</dd>
        </div>
        <div>
          <dt>Legroom</dt>
          <dd>{meters(facts.legroom)}</dd>
        </div>
        <div>
          <dt>Aisle</dt>
          <dd>{aisleText(facts.seatsToAisle)}</dd>
        </div>
      </dl>
      <div className="sf-actions">
        {show && (
          <button
            type="button"
            className="sf-secondary sf-share sf-compare-ear"
            aria-pressed={listening}
            title={listening ? 'The sound is heard from this seat' : 'Hear the sound from this seat'}
            onClick={() => store.getState().setCompareListener(index)}
          >
            <VolumeIcon muted={false} />
            {listening ? 'Sound here' : 'Hear here'}
          </button>
        )}
        <button type="button" className="sf-secondary sf-share" onClick={() => store.getState().enterPov(seat.id)}>
          <EyeIcon />
          Sit here
        </button>
        {selected ? (
          <button type="button" className="sf-secondary" onClick={() => store.getState().deselect(seat.id)}>
            Remove
          </button>
        ) : seat.status === 'available' ? (
          <button type="button" className="sf-primary" onClick={() => store.getState().toggleSeat(seat)}>
            Select
          </button>
        ) : (
          <p className="sf-muted">{seat.status === 'held' ? 'Being booked' : 'Taken'}</p>
        )}
      </div>
    </section>
  );
}
