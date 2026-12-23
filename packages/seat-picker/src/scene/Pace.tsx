import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { createPaceWatch } from '../tour/tourMath';

/** Frames to let pass first: the hall is still settling in. */
const WARM_UP = 30;

/** Says when frames come too slowly to look smooth. Remount it to start counting again. */
export function Pace({ onSlow }: { onSlow: () => void }) {
  const slow = useRef(createPaceWatch(45, 28, 1000));
  const frames = useRef(0);
  useFrame((_, delta) => {
    if (++frames.current > WARM_UP && slow.current(delta * 1000)) onSlow();
  });
  return null;
}

/** Says when the browser takes the graphics away, as phones do when memory runs short. */
export function ContextGuard({ onLost }: { onLost: () => void }) {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    const canvas = gl.domElement;
    canvas.addEventListener('webglcontextlost', onLost);
    return () => canvas.removeEventListener('webglcontextlost', onLost);
  }, [gl, onLost]);
  return null;
}
