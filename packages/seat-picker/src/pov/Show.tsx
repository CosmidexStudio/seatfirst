import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { buildScreenGeometry } from '../scene/builders';
import { useDisposeOnChange } from '../scene/dispose';
import { useHallData, type HallShow } from '../state/context';
import { HeadphonesIcon, PauseIcon, PlayIcon, RestartIcon, VolumeIcon } from '../ui/icons';
import type { ShowEngine } from './showEngine';
import { fitVideo, formatTime } from './showMath';

RectAreaLightUniformsLib.init();

/** Light the screen throws into the room at full brightness (nits, three.js RectAreaLight units). */
const SPILL_INTENSITY = 3.5;
/** Pushes the brightest parts of the picture past 1.0, so bloom catches them a little. */
const PICTURE_GAIN = 1.25;

/**
 * The trailer in the 3D hall: the picture on the screen (self-lit, letterboxed
 * to its own aspect, curved with the screen), a black cover that darkens the
 * house slide as the lights go down, a soft area light in front of the screen
 * tinted by the picture, and the sound's listener riding along with the camera.
 */
export function ShowScene({ show }: { show: HallShow }) {
  const { hall } = useHallData();
  const { screen, room } = hall;
  const aspect = useSyncExternalStore(show.subscribe, () => show.getSnapshot().aspect);

  const texture = useMemo(() => {
    const t = new THREE.VideoTexture(show.video);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [show]);
  const cover = useMemo(() => buildScreenGeometry(screen), [screen]);
  const picture = useMemo(() => buildScreenGeometry(fitVideo(screen, aspect)), [screen, aspect]);
  useDisposeOnChange(texture, cover, picture);

  const coverMaterial = useRef<THREE.MeshBasicMaterial>(null);
  const pictureMesh = useRef<THREE.Mesh>(null);
  const light = useRef<THREE.RectAreaLight>(null);

  // Face the light into the hall.
  useLayoutEffect(() => {
    light.current?.lookAt(0, screen.bottomY + screen.height / 2, room.depth);
  }, [screen, room.depth]);

  // three.js refreshes video textures from requestVideoFrameCallback, which
  // doesn't fire for a video that isn't in the page; upload new frames here.
  const lastFrame = useRef(-1);
  const forward = useMemo(() => new THREE.Vector3(), []);
  const up = useMemo(() => new THREE.Vector3(), []);
  const position = useMemo(() => new THREE.Vector3(), []);
  const turn = useMemo(() => new THREE.Quaternion(), []);
  useFrame(({ camera }, delta) => {
    const level = show.houseLevel();
    const { phase } = show.getSnapshot();
    const showing = phase === 'playing' || phase === 'paused';
    const brightness = show.pictureLevel?.() ?? 1;
    if (coverMaterial.current) coverMaterial.current.opacity = 1 - level;
    const mesh = pictureMesh.current;
    if (mesh) {
      mesh.visible = showing;
      const video = show.video;
      const { map, color } = mesh.material as THREE.MeshBasicMaterial;
      color.setScalar(PICTURE_GAIN * brightness);
      if (map && showing && video.readyState >= 2 && video.currentTime !== lastFrame.current) {
        lastFrame.current = video.currentTime;
        map.needsUpdate = true;
      }
    }

    const l = light.current;
    if (l) {
      const { r, g, b, luminance } = show.spill;
      const target = showing ? brightness * SPILL_INTENSITY * (0.2 + 0.8 * Math.min(1, luminance * 1.6)) : 0;
      l.intensity = THREE.MathUtils.damp(l.intensity, target, 10, delta);
      // Keep the hue, not the darkness: brightness is in the intensity.
      const peak = Math.max(r, g, b, 0.05);
      l.color.setRGB(r / peak, g / peak, b / peak, THREE.SRGBColorSpace);
    }

    // World space: in VR the camera sits inside the seat's origin group.
    camera.getWorldPosition(position);
    camera.getWorldDirection(forward);
    camera.getWorldQuaternion(turn);
    up.set(0, 1, 0).applyQuaternion(turn);
    show.setListener(position.toArray(), forward.toArray(), up.toArray());
  });

  return (
    <group>
      <mesh geometry={cover} position-z={0.01} renderOrder={1}>
        <meshBasicMaterial ref={coverMaterial} color="#000000" transparent opacity={0} depthWrite={false} />
      </mesh>
      <mesh ref={pictureMesh} geometry={picture} position-z={0.02} renderOrder={2} visible={false}>
        <meshBasicMaterial map={texture} color={[PICTURE_GAIN, PICTURE_GAIN, PICTURE_GAIN]} toneMapped={false} />
      </mesh>
      <rectAreaLight
        ref={light}
        width={screen.width}
        height={screen.height}
        intensity={0}
        position={[0, screen.bottomY + screen.height / 2, screen.z + 0.4]}
      />
    </group>
  );
}

/** Start the show, then play / pause, restart, mute and volume. */
export function ShowControls({ show }: { show: ShowEngine }) {
  const snap = useSyncExternalStore(show.subscribe, show.getSnapshot);
  const { phase, started, muted, volume, currentTime, duration, error } = snap;

  if (error) {
    return (
      <section className="sf-panel sf-show" aria-label="Trailer">
        <p className="sf-muted">{error}</p>
      </section>
    );
  }

  if (phase === 'house' || phase === 'ended') {
    const label = phase === 'ended' ? 'Watch again' : started ? 'Resume the show' : 'Start show';
    return (
      <section className="sf-panel sf-show" aria-label="Trailer">
        <button type="button" className="sf-primary sf-show-start" onClick={() => show.start()}>
          <PlayIcon />
          {label}
        </button>
        <p className="sf-show-hint">
          <HeadphonesIcon />
          Use headphones for spatial audio.
        </p>
      </section>
    );
  }

  if (phase === 'dimming') {
    return (
      <section className="sf-panel sf-show sf-show-dimming" aria-label="Trailer">
        <p role="status">Lights down…</p>
        <button type="button" className="sf-link" onClick={() => show.skipDimming()}>
          Skip
        </button>
      </section>
    );
  }

  const playing = phase === 'playing';
  return (
    <section className="sf-panel sf-show sf-show-bar" aria-label="Trailer">
      <button
        type="button"
        className="sf-icon-button"
        aria-label={playing ? 'Pause' : 'Play'}
        onClick={() => show.togglePlay()}
      >
        {playing ? <PauseIcon /> : <PlayIcon />}
      </button>
      <button type="button" className="sf-icon-button" aria-label="Restart" onClick={() => show.restart()}>
        <RestartIcon />
      </button>
      <span className="sf-show-time">
        <span className="sf-sr-only">Time </span>
        {formatTime(currentTime)} / {formatTime(duration)}
      </span>
      <button
        type="button"
        className="sf-icon-button"
        aria-label="Mute"
        aria-pressed={muted}
        onClick={() => show.setMuted(!muted)}
      >
        <VolumeIcon muted={muted} />
      </button>
      <input
        className="sf-volume"
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={muted ? 0 : volume}
        aria-label="Volume"
        onChange={(e) => show.setVolume(Number(e.target.value))}
      />
    </section>
  );
}
