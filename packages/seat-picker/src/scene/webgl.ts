let can3d: boolean | undefined;

/** Whether this browser can draw the 3D hall at all. Checked once per page. */
export function canDraw3D(): boolean {
  can3d ??= check();
  return can3d;
}

function check(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    // Browsers keep only a few of these at a time: hand it straight back.
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return gl !== null;
  } catch {
    return false;
  }
}
