import * as THREE from 'three';

export interface SlideLook {
  /** Color of the lit screen. */
  background: string;
  text: string;
  /** CSS font family for the words. */
  font: string;
}

/** The words of one stop, large on the lit screen. Drawn again once the font has loaded. */
export function createTourSlide(lines: readonly string[], aspect: number, look: SlideLook): { texture: THREE.CanvasTexture; draw(): void } {
  const W = 2048;
  const H = Math.round(W / aspect);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  const draw = () => {
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = look.background;
    ctx.fillRect(0, 0, W, H);
    // A projector's light falls off a little toward the corners.
    const falloff = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62);
    falloff.addColorStop(0, 'rgba(0, 0, 0, 0)');
    falloff.addColorStop(1, 'rgba(40, 10, 0, 0.3)');
    ctx.fillStyle = falloff;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = look.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const font = (px: number) => `800 ${px}px ${look.font}`;
    // As large as the screen allows, the same size for every line.
    let size = Math.round((H * 0.86) / lines.length);
    ctx.letterSpacing = `${(-0.012 * size).toFixed(1)}px`;
    ctx.font = font(size);
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    size = Math.round(size * Math.min(1, (W * 0.84) / widest));
    ctx.letterSpacing = `${(-0.012 * size).toFixed(1)}px`;
    ctx.font = font(size);
    const leading = size * 0.86;
    const top = H / 2 - (leading * (lines.length - 1)) / 2 + size * 0.34;
    lines.forEach((line, i) => ctx.fillText(line, W / 2, top + i * leading));
    texture.needsUpdate = true;
  };
  draw();
  return { texture, draw };
}

/** A picture for the cinema screen, with its title. */
export interface PictureSlide {
  /** Address of the picture. It covers the screen. */
  picture: string;
  title: readonly string[];
  /** CSS font shorthand without the size, e.g. '800 {size} "Big Shoulders"'. {size} is filled in. */
  font: string;
  color: string;
  /** Middle of the title as shares of the screen's width and height, and the letters' size as a share of its width. */
  place: { x: number; y: number; size: number };
  /** Color of the light the picture throws into the room. */
  glow: string;
}

/** Line height of a picture's title, in letter sizes. */
export const TITLE_LEADING = 0.88;

/** A picture on the screen. The texture is black until load() has finished. */
export function createPictureSlide(slide: PictureSlide, aspect: number) {
  const W = 1792;
  const H = Math.round(W / aspect);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  let done = false;
  const draw = async () => {
    const size = slide.place.size * W;
    const font = slide.font.replace('{size}', `${size.toFixed(1)}px`);
    const image = new Image();
    image.src = slide.picture;
    // Without its picture or its font, the screen shows what there is.
    await Promise.allSettled([image.decode(), document.fonts?.load(font)]);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = slide.glow;
    ctx.fillRect(0, 0, W, H);
    if (image.naturalWidth > 0) {
      const k = Math.max(W / image.naturalWidth, H / image.naturalHeight);
      const w = image.naturalWidth * k;
      const h = image.naturalHeight * k;
      ctx.drawImage(image, (W - w) / 2, (H - h) / 2, w, h);
    }
    ctx.fillStyle = slide.color;
    ctx.font = font;
    ctx.letterSpacing = `${(-0.01 * size).toFixed(1)}px`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const leading = size * TITLE_LEADING;
    slide.title.forEach((line, i) => ctx.fillText(line, slide.place.x * W, slide.place.y * H + (i - (slide.title.length - 1) / 2) * leading));
    texture.needsUpdate = true;
    done = true;
  };
  let loading: Promise<void> | undefined;
  return { texture, load: () => (loading ??= draw()), loaded: () => done };
}
