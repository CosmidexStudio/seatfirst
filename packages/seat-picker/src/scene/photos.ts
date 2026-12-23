import { use } from 'react';
import * as THREE from 'three';
import type { Surface } from './surfaces';

/*
 * Photographed fabric, carpet and leather. Each comes as brightness only, so
 * the palette still picks the color, plus the relief. See photos/README.md.
 */

const FILES = {
  velvet: [new URL('./photos/velvet-shade.webp', import.meta.url).href, new URL('./photos/velvet-normal.webp', import.meta.url).href],
  leather: [new URL('./photos/leather-shade.webp', import.meta.url).href, new URL('./photos/leather-normal.webp', import.meta.url).href],
  carpet: [new URL('./photos/carpet-shade.webp', import.meta.url).href, new URL('./photos/carpet-normal.webp', import.meta.url).href],
  felt: [new URL('./photos/felt-shade.webp', import.meta.url).href, new URL('./photos/felt-normal.webp', import.meta.url).href],
} as const;

export type PhotoName = keyof typeof FILES;
export type Photo = Required<Pick<Surface, 'map' | 'normalMap'>>;
export type Photos = Record<PhotoName, Photo>;

/** The photos' average brightness takes some of the color away; this puts it back. */
export const PHOTO_GAIN = 1.62;

let loading: Promise<Photos | null> | undefined;

async function load(): Promise<Photos | null> {
  const loader = new THREE.TextureLoader();
  const one = async (url: string, color: boolean) => {
    const t = await loader.loadAsync(url);
    t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  };
  try {
    const entries = await Promise.all(
      (Object.keys(FILES) as PhotoName[]).map(async (name) => {
        const [map, normalMap] = await Promise.all([one(FILES[name][0], true), one(FILES[name][1], false)]);
        return [name, { map, normalMap }] as const;
      }),
    );
    return Object.fromEntries(entries) as Photos;
  } catch {
    // The drawn surfaces stand in; a missing picture must not cost anyone the hall.
    return null;
  }
}

/** The photographs, loaded once per page and never disposed. Suspends until they are here; null if they can't be had. */
export function usePhotos(): Photos | null {
  loading ??= load();
  return use(loading);
}

/** The same picture at another scale: shares the image, so it costs no memory. */
export function scaled(photo: Photo, metersPerTile: number): Photo {
  const copy = (t: THREE.Texture) => {
    const c = t.clone();
    c.repeat.setScalar(1 / metersPerTile);
    return c;
  };
  return { map: copy(photo.map), normalMap: copy(photo.normalMap) };
}
