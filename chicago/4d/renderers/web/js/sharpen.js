/**
 * T-4038 — SHARPEN WHAT THE FRAME GOVERNOR DRAWS SOFTER.
 *
 * The owner, 2026-12-06, of UE5 City Sample's upscaler (Temporal Super Resolution is
 * Unreal's own; the idea only): when the frame governor (frame-governor.js) draws a
 * frame at fewer pixels than the visitor's Sharpness (sharpness.js), the browser
 * stretches that smaller picture over the window and the town goes soft. A
 * contrast-adaptive sharpen puts back the edge contrast the stretch smears, for one
 * small pass at the smaller size.
 *
 * The pass is ROBUST CONTRAST-ADAPTIVE SHARPENING as AMD FidelityFX Super Resolution 1
 * defines it (RCAS, ffx_fsr1.h, Copyright (c) 2021 Advanced Micro Devices, Inc.,
 * MIT licence; the algorithm written again here in GLSL, with its denoise): each pixel
 * and its four neighbours, a negative lobe on the neighbours as strong as the local
 * contrast allows without clipping, so an edge is steepened and a flat or already
 * hard one is left alone. No temporal history, no depth, no new render target.
 *
 * How it is drawn, and why that way (measured, docs/measurements/T-4038-sharpen.md):
 * the scene is drawn as it always was, to the canvas, tone mapped and antialiased;
 * then the drawing buffer is copied into one RGBA8 texture of the same (reduced)
 * size, and one triangle covering the canvas writes the sharpened pixels back. So
 * the frame keeps its multisampling and its tone mapping untouched, and the cost is
 * one copy and one five-tap pass at the governor's reduced size: never at full size,
 * never while the governor is at full scale (scale 1: at rest, Fixed, a capture, a
 * photo, the welcome, a headset), and the texture is let go the frame the pass stops.
 *
 * Settings › Graphics › Sharpen when softer turns it off (`sharpen: false`).
 */
import * as THREE from 'three';

/** RCAS strength in stops (FSR's own scale: 0 is the most, each stop halves it). */
export const SHARPEN = Object.freeze({ stops: 0.2 });

/** Whether the pass runs on the frame about to be drawn. */
export function sharpenWanted({ enabled, scale, xr = false }) {
  return !!enabled && !xr && Number.isFinite(scale) && scale < 1 - 1e-6;
}

/** RCAS's own amount from stops (ffx_fsr1.h FsrRcasCon: exp2(-sharpness)). */
export const rcasAmount = (stops) => 2 ** -Math.max(0, stops);

const VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

// RCAS after ffx_fsr1.h (MIT, AMD): the same limiter, lobe clamp and denoise, on the
// tone-mapped, sRGB-encoded pixels the canvas holds (RCAS's own working space).
const FRAGMENT = /* glsl */ `
precision highp float;
uniform sampler2D tFrame;
uniform float uAmount;
out vec4 outColor;
#define RCAS_LIMIT (0.25 - (1.0 / 16.0))
vec3 tap(ivec2 p, ivec2 hi) { return texelFetch(tFrame, clamp(p, ivec2(0), hi), 0).rgb; }
void main() {
  ivec2 hi = textureSize(tFrame, 0) - 1;
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec3 b = tap(p + ivec2(0, 1), hi);
  vec3 d = tap(p - ivec2(1, 0), hi);
  vec3 e = tap(p, hi);
  vec3 f = tap(p + ivec2(1, 0), hi);
  vec3 h = tap(p - ivec2(0, 1), hi);
  // Luma times 2, for the denoise.
  float bL = b.b * 0.5 + (b.r * 0.5 + b.g);
  float dL = d.b * 0.5 + (d.r * 0.5 + d.g);
  float eL = e.b * 0.5 + (e.r * 0.5 + e.g);
  float fL = f.b * 0.5 + (f.r * 0.5 + f.g);
  float hL = h.b * 0.5 + (h.r * 0.5 + h.g);
  float nz = 0.25 * (bL + dL + fL + hL) - eL;
  float range = max(max(max(bL, dL), max(eL, fL)), hL) - min(min(min(bL, dL), min(eL, fL)), hL);
  nz = clamp(abs(nz) / max(range, 1.0 / 1024.0), 0.0, 1.0);
  nz = -0.5 * nz + 1.0;
  // The lobe: as negative as the neighbourhood allows without leaving [0, 1].
  vec3 mn4 = min(min(b, d), min(f, h));
  vec3 mx4 = max(max(b, d), max(f, h));
  vec3 hitMin = min(mn4, e) / max(4.0 * mx4, vec3(1.0 / 1024.0));
  vec3 hitMax = (1.0 - max(mx4, e)) / min(4.0 * mn4 - 4.0, vec3(-1.0 / 1024.0));
  vec3 lobe3 = max(-hitMin, hitMax);
  float lobe = max(-RCAS_LIMIT, min(max(lobe3.r, max(lobe3.g, lobe3.b)), 0.0)) * uAmount * nz;
  vec3 sum = b + d + f + h;
  vec3 color = (sum * lobe + e) / (4.0 * lobe + 1.0);
#ifdef SMOOTH_EDGES
  // A one-pixel stair on a diagonal has a jump across BOTH axes. At its
  // corner the centre also differs from the mean. Leave straight edges,
  // gradual ramps and low-contrast detail to RCAS. Reuse the five taps.
  float corner = min(abs(fL - dL), abs(bL - hL));
  float bend = abs(0.25 * (bL + dL + fL + hL) - eL);
  // Even muted stone and cloth show a staircase against a shaded background.
  // A straight edge or a thin stripe has little contrast on at least one axis.
  float coverage = smoothstep(0.055, 0.24, corner) * smoothstep(0.025, 0.12, bend);
  color = mix(color, mix(e, sum * 0.25, 0.68), coverage);
#endif
  outColor = vec4(color, 1.0);
}
`;

/**
 * @param {THREE.WebGLRenderer} renderer
 * @param {object} [o]
 * @param {boolean} [o.smoothEdges] Soften stair steps on reduced, non-MSAA desktop frames.
 * @param {number} [o.stops]  RCAS strength (SHARPEN.stops)
 */
export function createSharpen(renderer, { stops = SHARPEN.stops, smoothEdges = false } = {}) {
  // The renderer's own `render`, taken at boot: a harness that times or counts frames by
  // replacing `renderer.render` (pacing-read.js, the smoke) reads the pass as part of the
  // frame it finishes, never as a second frame (main.js `placementRender`, T-2716).
  const draw = renderer.render.bind(renderer);
  const uniforms = { tFrame: { value: null }, uAmount: { value: rcasAmount(stops) } };
  const material = new THREE.RawShaderMaterial({
    defines: smoothEdges ? { SMOOTH_EDGES: 1 } : {},
    name: 'sharpen-rcas', glslVersion: THREE.GLSL3, uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT,
    depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
  });
  // One triangle that covers the canvas (no diagonal seam, no second triangle's quads).
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const tri = new THREE.Mesh(geometry, material);
  tri.frustumCulled = false;
  const stage = new THREE.Scene();
  stage.add(tri);
  const eye = new THREE.Camera();
  const size = new THREE.Vector2();
  let frame = null;
  let broken = false;
  const stats = { passes: 0, w: 0, h: 0, bytes: 0, broken: false };

  function release() {
    if (!frame) return;
    frame.dispose();
    frame = null;
    uniforms.tFrame.value = null;
    stats.w = stats.h = stats.bytes = 0;
  }

  /** After the scene is drawn to the canvas: sharpen it in place. Returns whether it ran. */
  function apply() {
    if (broken || renderer.getRenderTarget() !== null) return false;
    renderer.getDrawingBufferSize(size);
    const w = Math.floor(size.x), h = Math.floor(size.y);
    if (w < 2 || h < 2) return false;
    if (!frame || frame.image.width !== w || frame.image.height !== h) {
      release();
      frame = new THREE.FramebufferTexture(w, h);
      frame.generateMipmaps = false;
      uniforms.tFrame.value = frame;
      stats.w = w; stats.h = h; stats.bytes = w * h * 4;
    }
    const gl = renderer.getContext();
    const first = stats.passes === 0;
    if (first) while (gl.getError() !== gl.NO_ERROR) { /* drain what came before */ }
    renderer.copyFramebufferToTexture(frame);
    // A context whose drawing buffer cannot be copied into RGBA8 (none known): stop for good.
    if (first && gl.getError() !== gl.NO_ERROR) { broken = stats.broken = true; release(); return false; }
    // The pass is one more draw the driver receives: counted, like confidence.js's ghost pass.
    const { autoClear } = renderer;
    const { autoUpdate, needsUpdate } = renderer.shadowMap;
    const { autoReset } = renderer.info;
    renderer.autoClear = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = false;
    renderer.info.autoReset = false;
    try {
      draw(stage, eye);
    } finally {
      renderer.autoClear = autoClear;
      renderer.shadowMap.autoUpdate = autoUpdate;
      renderer.shadowMap.needsUpdate = needsUpdate;
      renderer.info.autoReset = autoReset;
    }
    stats.passes += 1;
    return true;
  }

  return {
    apply,
    /** Let go of the copy (the pass stopped: full scale, or switched off). */
    release,
    setStops(s) { uniforms.uAmount.value = rcasAmount(s); },
    get amount() { return uniforms.uAmount.value; },
    get stats() { return { ...stats }; },
    get material() { return material; },
  };
}

