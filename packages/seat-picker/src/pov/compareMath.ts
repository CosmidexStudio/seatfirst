/** A viewport in CSS pixels, measured from the bottom-left (as WebGL wants it). */
export interface Viewport {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type SplitAxis = 'row' | 'column';

/** Side by side on wide views, one above the other on tall ones (phones held upright). */
export function splitAxis(width: number, height: number): SplitAxis {
  return width >= height ? 'row' : 'column';
}

/**
 * The two halves of the view for comparing seats: [first, second]. Side by
 * side, the first is on the left; stacked, it is on top.
 */
export function splitViews(width: number, height: number): [Viewport, Viewport] {
  if (splitAxis(width, height) === 'row') {
    const half = Math.floor(width / 2);
    return [
      { x: 0, y: 0, width: half, height },
      { x: half, y: 0, width: width - half, height },
    ];
  }
  const half = Math.floor(height / 2);
  return [
    { x: 0, y: height - half, width, height: half },
    { x: 0, y: 0, width, height: height - half },
  ];
}

/**
 * Vertical field of view (degrees) for a half view: at least `minVertical`,
 * widened on narrow halves so about `minHorizontal` degrees of the hall still
 * fit across, and never more than `maxVertical`.
 */
export function compareFov(aspect: number, minVertical = 42, minHorizontal = 62, maxVertical = 80): number {
  const rad = Math.PI / 180;
  const fromHorizontal = (2 * Math.atan(Math.tan((minHorizontal * rad) / 2) / Math.max(aspect, 0.01))) / rad;
  return Math.min(maxVertical, Math.max(minVertical, fromHorizontal));
}
