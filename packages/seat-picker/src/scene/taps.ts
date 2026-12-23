import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useHallData, usePickerStore } from '../state/context';
import type { Seat } from '../types';
import { FINGER, seatPixels } from './closeUp';

/** Farther than this between touching down and lifting is a drag. */
export const TAP_SLOP = 12;
/** A tap this near a seat, in CSS pixels, is meant for it. */
const REACH = 30;
/** Seats are aimed at by their backs, about this high. */
const AIM_Y = 0.7;

/** Taps that landed on a seat, so the wider net below leaves them alone. */
const landed = new WeakSet<Event>();

/**
 * Tapping seats with a finger. Seen from far off, a seat is smaller than a
 * fingertip: the first tap moves in on it, and the next one picks. Taps that
 * fall just beside a seat count as taps on it.
 *
 * Returns the handler for a tap that hit a seat.
 */
export function useSeatTaps(): (seat: Seat, event: Event) => void {
  const { hall } = useHallData();
  const store = usePickerStore();
  const get = useThree((s) => s.get);

  const { tap, nearest } = useMemo(() => {
    const at = new THREE.Vector3();
    return {
      tap(seat: Seat) {
        const { camera, size } = get();
        const s = store.getState();
        if (seatPixels(camera.position.distanceTo(at.set(...seat.position)), size) < FINGER) {
          s.setFocused(null);
          s.flyTo([seat.id]);
          return;
        }
        s.toggleSeat(seat);
        // Touch has no hover: the tapped seat's details stay until the next tap.
        s.setFocused(seat.id);
      },
      nearest(x: number, y: number): Seat | null {
        const { camera, size } = get();
        let best: Seat | null = null;
        let least = REACH;
        for (const seat of hall.seats) {
          at.set(seat.position[0], seat.position[1] + AIM_Y, seat.position[2]).project(camera);
          if (at.z > 1) continue;
          const away = Math.hypot(((at.x + 1) / 2) * size.width - x, ((1 - at.y) / 2) * size.height - y);
          if (away < least) {
            least = away;
            best = seat;
          }
        }
        return best;
      },
    };
  }, [hall, store, get]);

  useEffect(() => {
    const canvas = get().gl.domElement;
    let down: { x: number; y: number } | null = null;
    let fingers = 0;
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return;
      fingers = e.isPrimary ? 1 : fingers + 1;
      down = { x: e.clientX, y: e.clientY };
    };
    const onClick = (e: MouseEvent) => {
      if ((e as PointerEvent).pointerType !== 'touch' || e.target !== canvas || landed.has(e)) return;
      const { pov, compare } = store.getState();
      if (pov || compare?.second || !down || fingers !== 1 || e.detail > 1) return;
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > TAP_SLOP) return;
      const box = canvas.getBoundingClientRect();
      const seat = nearest(e.clientX - box.left, e.clientY - box.top);
      if (seat) tap(seat);
    };
    canvas.addEventListener('pointerdown', onDown);
    // On the window, so the hall's own click handling has gone first.
    window.addEventListener('click', onClick);
    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('click', onClick);
    };
  }, [get, store, tap, nearest]);

  return (seat, event) => {
    landed.add(event);
    tap(seat);
  };
}
