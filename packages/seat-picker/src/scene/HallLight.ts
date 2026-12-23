import * as THREE from 'three';
import { LightProbeGridWebGL } from 'three/addons/lighting/LightProbeGridWebGL.js';
import { floorYAt } from '../layout/geometry';
import type { Hall } from '../types';

/** A light the screen throws: several things can be on it at once, each with its own. */
export interface ScreenSource {
  /** Linear color, brightest channel near 1. */
  readonly color: THREE.Color;
  /** Brightness of the whole screen, in nits (three.js area light units). */
  intensity: number;
}

/** What lights one hall. Kept per scene, so the film, the tour and the hall can share it. */
export class SceneLight {
  private sources = new Map<string, ScreenSource>();
  /** The bounced light is in (or this device goes without): the picture is complete. */
  ready = false;

  source(name: string): ScreenSource {
    let s = this.sources.get(name);
    if (!s) {
      s = { color: new THREE.Color(1, 1, 1), intensity: 0 };
      this.sources.set(name, s);
    }
    return s;
  }

  remove(name: string) {
    this.sources.delete(name);
  }

  /** Everything on the screen together, as color times brightness. */
  screen(out: THREE.Color): THREE.Color {
    out.setRGB(0, 0, 0);
    for (const s of this.sources.values()) {
      out.r += s.color.r * s.intensity;
      out.g += s.color.g * s.intensity;
      out.b += s.color.b * s.intensity;
    }
    return out;
  }
}

const lights = new WeakMap<THREE.Scene, SceneLight>();

export function sceneLight(scene: THREE.Scene): SceneLight {
  let l = lights.get(scene);
  if (!l) {
    l = new SceneLight();
    lights.set(scene, l);
  }
  return l;
}

/** About this many meters between the points where light is measured. */
const SPACING = 2.2;
/** Cube pictures taken per frame while measuring. */
const PER_FRAME = 40;

/** A probe grid whose points never sit under the stepped floor, where it is dark. */
class FloorAwareGrid extends LightProbeGridWebGL {
  hall: Hall | null = null;

  override getProbePosition(ix: number, iy: number, iz: number, target: THREE.Vector3): THREE.Vector3 {
    super.getProbePosition(ix, iy, iz, target);
    if (this.hall) target.y = Math.max(target.y, floorYAt(this.hall.risers, target.x, target.z) + 1.25);
    return target;
  }
}

/** The packed grid keeps red, green and blue in turn; which color each of its four channels is, layer by layer. */
const PACKING = [
  [0, 1, 2, 0],
  [1, 2, 0, 1],
  [2, 0, 1, 2],
];

/**
 * Bounced light for one hall. The room is measured twice, once lit by the
 * house lights and once by a white screen, at a grid of points; then the two
 * are blended every time the lights or the picture change. Works for any hall,
 * since nothing is prepared ahead.
 */
export class BouncedLight {
  /** Goes in the scene: every lit surface inside the room reads it. */
  readonly live: LightProbeGridWebGL;
  private readonly house: FloorAwareGrid;
  private readonly screen: FloorAwareGrid;
  private readonly mixed: THREE.WebGL3DRenderTarget;
  private readonly mix: THREE.ShaderMaterial;
  private readonly quad: THREE.Mesh;
  private readonly flat = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly slices: number;
  private readonly count: number;
  private job = { step: 0, at: 0 };
  private last = [-1, -1, -1, -1];

  static supported(gl: THREE.WebGLRenderer): boolean {
    return gl.extensions.has('EXT_color_buffer_float') && gl.extensions.has('OES_texture_float_linear');
  }

  constructor(hall: Hall) {
    const { width, height, depth } = hall.room;
    const n = (meters: number, most: number) => Math.min(most, Math.max(3, Math.round(meters / SPACING)));
    const size = [width, height, depth, n(width, 8), n(height, 4), n(depth, 10)] as const;
    const grid = <G extends LightProbeGridWebGL>(g: G) => {
      g.position.set(0, height / 2, depth / 2);
      g.updateBoundingBox();
      return g;
    };
    this.live = grid(new LightProbeGridWebGL(...size));
    this.house = grid(new FloorAwareGrid(...size));
    this.screen = grid(new FloorAwareGrid(...size));
    this.house.hall = this.screen.hall = hall;
    this.count = size[3] * size[4] * size[5];
    this.slices = 7 * (size[5] + 2);
    this.mixed = new THREE.WebGL3DRenderTarget(size[3], size[4], this.slices, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    });
    this.mix = new THREE.ShaderMaterial({
      precision: 'highp',
      uniforms: { house: { value: null }, screen: { value: null }, slice: { value: 0 }, houseLevel: { value: 0 }, tint: { value: new THREE.Vector4() } },
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        precision highp sampler3D;
        uniform sampler3D house;
        uniform sampler3D screen;
        uniform int slice;
        uniform float houseLevel;
        uniform vec4 tint;
        void main() {
          ivec3 at = ivec3(ivec2(gl_FragCoord.xy), slice);
          gl_FragColor = texelFetch(house, at, 0) * houseLevel + texelFetch(screen, at, 0) * tint;
        }
      `,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mix);
    this.quad.frustumCulled = false;
    this.flat.add(this.quad);
  }

  /**
   * Takes the next few measurements in a plain copy of the room. `light(which)`
   * sets that copy's lamps. Direct light first, then what bounces a second time.
   * Returns true when all is measured.
   */
  measure(gl: THREE.WebGLRenderer, room: THREE.Scene, light: (which: 'house' | 'screen') => void): boolean {
    const { job } = this;
    if (job.step >= 4) return true;
    const which = job.step < 2 ? 'house' : 'screen';
    const grid = this[which];
    if (job.at === 0) {
      room.remove(this.house, this.screen);
      room.add(grid);
      light(which);
    }
    const count = Math.min(PER_FRAME, this.count - job.at);
    const tone = gl.toneMapping;
    gl.toneMapping = THREE.NoToneMapping;
    grid.bake(gl, room, { start: job.at, count, pass: job.step % 2, cubemapSize: 8, near: 0.05, far: 120 });
    gl.toneMapping = tone;
    job.at += count;
    if (job.at >= this.count) {
      job.at = 0;
      job.step++;
    }
    return job.step >= 4;
  }

  /** Blend for these lights. Skipped when nothing visible has changed. */
  set(gl: THREE.WebGLRenderer, house: number, screen: THREE.Color) {
    const next = [house, screen.r, screen.g, screen.b];
    if (next.every((v, i) => Math.abs(v - this.last[i]!) < 0.004 * Math.max(0.2, v))) return;
    this.last = next;
    // Attached here, not when created: React may clean up and reuse this object right after creating it.
    this.live.texture = this.mixed.texture as THREE.Data3DTexture;
    const { uniforms } = this.mix;
    uniforms.house!.value = this.house.texture;
    uniforms.screen!.value = this.screen.texture;
    uniforms.houseLevel!.value = house;
    const target = gl.getRenderTarget();
    const xr = gl.xr.enabled;
    const clear = gl.autoClear;
    gl.xr.enabled = false;
    gl.autoClear = false;
    const rgb = [screen.r, screen.g, screen.b];
    for (let slice = 0; slice < this.slices; slice++) {
      const channels = PACKING[Math.floor((slice * 7) / this.slices) % 3]!;
      (uniforms.tint!.value as THREE.Vector4).fromArray(channels.map((c) => rgb[c]!));
      uniforms.slice!.value = slice;
      gl.setRenderTarget(this.mixed, slice);
      gl.render(this.flat, this.camera);
    }
    gl.setRenderTarget(target);
    gl.xr.enabled = xr;
    gl.autoClear = clear;
  }

  dispose() {
    this.live.texture = null;
    this.job = { step: 0, at: 0 };
    this.last = [-1, -1, -1, -1];
    this.house.dispose();
    this.screen.dispose();
    this.mixed.dispose();
    this.mix.dispose();
    this.quad.geometry.dispose();
  }
}
