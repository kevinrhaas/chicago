// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * fair-specks-1893.js — the 1893 fair's crowd at a distance, past where crowd.js draws anyone.
 *
 * T-4430 (Kevin, 2026-12-19, one of T-4415's leftovers: "a thin-looking crowd from the air").
 * The day's crowd (fair-throng-1893.js) lists its people around the eye: everyone out to RICH,
 * then fewer by (RICH/d)^2, out to crowd.js's FAR (600 m on a computer, 320 m on a phone) and the
 * device's cap. Seen from the air or across the Grand Basin that left the far courts bare, where
 * the Official Views show them dark with people. This layer draws the rest: one small figure for
 * each place the throng's `specks()` gives (the day's whole crowd at its busiest hour, on the
 * paving, `each` people a place), shown where the throng does not list anyone (its complement:
 * a place whose `deal` rank is at or past (rich/d)^2, everywhere past FAR) and only while its
 * `here` rank says it is out of doors at this hour.
 *
 * Every device keeps the crowd (the owner, 2026-11-10): a phone gets fewer places, each a little
 * larger (it stands for more people), never none. Nothing pops: a place shows and hides by a
 * dither as the listed reach and the hour move, eased, and one smaller than a pixel is kept by a
 * fixed dither in proportion to its size rather than dropped at a line.
 *
 * One THREE.Points draw on a MeshLambertMaterial (lit, fogged and tone-mapped like the town), its
 * point size and shape patched in: a body's height in pixels, a dark skirt or coat under a lighter
 * waist or a dark coat, a hat. Not picked, no shadow. A liberty (docs/LIBERTIES.md,
 * L-1893-far-crowd-4430): the figures' places are dealt, as the throng's are.
 */
import * as THREE from 'three';

/** Places per device (the throng's busiest hour on the biggest day is above 200,000 people). */
export const SPECK_CAPS = Object.freeze({ full: 160000, balanced: 90000, light: 45000 });
/** A body's height and the lift off the paving, metres. */
const BODY_M = 1.7;
/** How fast the listed reach eases to a new read (per second), so the complement never jumps. */
const EASE_S = 1.6;
/** A figure's height in pixels over which this layer gives way to the crowd's own people. */
const SMALL_PX = [5, 9];

/** Clothes at a distance: skirts and coats dark, shirtwaists and linen light (1893 Official Views). */
const LOWER = [[0.10, 0.10, 0.12], [0.16, 0.13, 0.11], [0.08, 0.09, 0.15], [0.22, 0.17, 0.13], [0.30, 0.24, 0.20], [0.12, 0.12, 0.10]];
const UPPER = [[0.80, 0.78, 0.72], [0.12, 0.12, 0.14], [0.62, 0.60, 0.58], [0.20, 0.17, 0.15], [0.70, 0.66, 0.58], [0.40, 0.36, 0.42]];

/**
 * `throng` fair-throng-1893.js's crowd; `ground(e, n)` the height a body stands on; `lift` the
 * walks' lift over it; `tier` the device's detail. Returns { object, count, each, update(dt, camera) }.
 */
export function createFairSpecks({ throng, ground, lift = 0, tier = 'full' }) {
  const max = SPECK_CAPS[tier] ?? SPECK_CAPS.full;
  const places = throng.specks(max);
  const N = places.count;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), rank = new Float32Array(N * 3), up = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const e = places.e[i], n = places.n[i];
    const g = ground(e, n);
    pos[i * 3] = e; pos[i * 3 + 1] = (Number.isFinite(g) ? g : 0) + lift; pos[i * 3 + 2] = -n;
    const k = Math.floor(places.tone[i] * LOWER.length * UPPER.length);
    const lo = LOWER[k % LOWER.length];
    col.set(lo, i * 3);
    // the upper colour packed as one float per channel pair is awkward; carry its index instead
    rank[i * 3] = places.here[i]; rank[i * 3 + 1] = places.deal[i]; rank[i * 3 + 2] = Math.floor(k / LOWER.length) + 0.5;
    up[i * 3 + 1] = 1;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(up, 3));
  geometry.setAttribute('aSpeck', new THREE.BufferAttribute(rank, 3));
  geometry.computeBoundingSphere();

  const uniforms = {
    uSpeckShare: { value: 0 },
    uSpeckRich: { value: 0 },
    uSpeckFar: { value: 0 },
    uSpeckAt: { value: new THREE.Vector2() },
    uSpeckScale: { value: 400 },
    uSpeckSize: { value: Math.min(2, Math.sqrt(places.each)) },
  };
  const upperGlsl = `vec3 speckUpper(float i) {\n${UPPER.map((c, j) => `  if (i < ${j + 1}.0) return vec3(${c.map((x) => x.toFixed(3)).join(', ')});`).join('\n')}\n  return vec3(0.5);\n}`;
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.name = 'fair specks 1893';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec3 aSpeck;
uniform float uSpeckShare, uSpeckRich, uSpeckFar, uSpeckScale, uSpeckSize;
uniform vec2 uSpeckAt;
varying float vSpeckUpper;
varying float vSpeckPx;`)
      // the point is drawn about its middle: a body's half-height over the paving, never in it
      .replace('#include <begin_vertex>', `#include <begin_vertex>
transformed.y += ${(BODY_M / 2).toFixed(2)} * uSpeckSize;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
{
  // out of doors at this hour (the throng's here < share); past the throng's listed reach by its
  // complement (deal at or past (rich/d)^2), everywhere past its far edge
  vec2 speckOff = vec2(position.x, -position.z) - uSpeckAt;
  float d = length(speckOff);
  float listed = d <= uSpeckRich ? 1.0 : (d >= uSpeckFar ? 0.0 : (uSpeckRich / d) * (uSpeckRich / d));
  float px = ${BODY_M.toFixed(2)} * uSpeckSize * uSpeckScale / max(-mvPosition.z, 1.0);
  // a small figure only while it is small: larger than a few pixels (near the eye on foot) the
  // crowd's own people stand there, so it gives way, each by its own dither (never all at once)
  bool small = fract(aSpeck.y * 37.0) < 1.0 - smoothstep(${SMALL_PX[0].toFixed(1)}, ${SMALL_PX[1].toFixed(1)}, px);
  bool shown = aSpeck.x < uSpeckShare && aSpeck.y >= listed && small;
  vSpeckUpper = aSpeck.z;
  // under three pixels tall a body is a square of its own area (a third of its height wide)
  float side = px >= 3.0 ? px : px * 0.58;
  vSpeckPx = px >= 3.0 ? px : min(side * side, 2.99);
  gl_PointSize = shown ? clamp(side, 1.0, 24.0) : 0.0;
  if (!shown) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying float vSpeckUpper;
varying float vSpeckPx;
${upperGlsl}
float speckHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
{
  // smaller than a pixel (vSpeckPx then its area in pixels): kept in proportion to its area, by a
  // dither fixed to the screen
  if (vSpeckPx < 1.0 && speckHash(floor(gl_FragCoord.xy)) > vSpeckPx) discard;
  // a body in the point's square: shoulders a third of its height wide, a head and hat on top
  vec2 q = gl_PointCoord;
  float x = abs(q.x - 0.5);
  if (vSpeckPx >= 3.0) {
    if (q.y < 0.16) { if (x > 0.13) discard; }
    else if (q.y < 0.5) { if (x > 0.17) discard; }
    else if (x > 0.17 + (q.y - 0.5) * 0.18) discard;
  }
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
if (vSpeckPx >= 3.0 && gl_PointCoord.y < 0.5) diffuseColor.rgb = gl_PointCoord.y < 0.12 ? vec3(0.12) : speckUpper(vSpeckUpper);
else if (vSpeckPx < 3.0) diffuseColor.rgb = mix(diffuseColor.rgb, speckUpper(vSpeckUpper), 0.35);`);
  };
  const object = new THREE.Points(geometry, material);
  object.name = 'fair crowd far (T-4430)';
  object.frustumCulled = false;
  object.raycast = () => {};
  object.castShadow = false; object.receiveShadow = false;
  object.userData.noPick = true;

  let rich = null;
  const size = new THREE.Vector2();
  return {
    object,
    count: N,
    each: places.each,
    /** Once a frame: the hour's share, the throng's listed reach (eased) and the eye's scale. */
    update(dt, camera, renderer = null) {
      const s = throng.stats;
      uniforms.uSpeckShare.value = throng.shareNow();
      const want = Number.isFinite(s.rich) ? s.rich : 0;
      rich = rich === null ? want : rich + (want - rich) * (1 - Math.exp(-EASE_S * Math.max(0, dt || 0)));
      uniforms.uSpeckRich.value = rich;
      uniforms.uSpeckFar.value = Number.isFinite(s.within) ? s.within : 0;
      if (s.at) uniforms.uSpeckAt.value.set(s.at.e, s.at.n);
      if (camera?.isPerspectiveCamera) {
        const h = renderer ? renderer.getDrawingBufferSize(size).y : 800;
        uniforms.uSpeckScale.value = h / 2 / Math.tan(camera.fov * Math.PI / 360) / (camera.zoom ? 1 / camera.zoom : 1);
      }
    },
  };
}
