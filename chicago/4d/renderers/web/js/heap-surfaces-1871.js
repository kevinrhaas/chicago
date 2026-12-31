/**
 * heap-surfaces-1871.js — T-4136: the 1871 heaps read as piles of their goods.
 *
 * The owner's 1871 walkthrough, 2026-12-11 ("Like for example the coal piles"): the coal heaps on
 * the docks were black faceted domes, the lumber and cord wood smooth boxes with a band and a lid,
 * the lumber district's piles dark box walls, and after the fire the South Branch's coal heaps
 * faceted mounds with flame cards on top. This module gives every heap the shape and the surface
 * of its goods, as the pre-fire river views show them (Copelin & Melander's "71. Chicago River,
 * North from Randolph St.", LOC LC-DIG-stereo-1s12616; Carbutt's "188. Chicago River from Rush
 * Street Bridge", Art Institute of Chicago 198675) and the accounts of the coal heaps burning on
 * for a week (Colbert and Chamberlin 1871, pp. 282-283, 324):
 *
 *  * COAL: a smooth, lumpy mound on its patch's own outline, at the angle coal lies at, a ridge
 *    along it, and a skirt of spilt coal that frays into the ground round it. Its surface is
 *    lumps: a cell per lump at two sizes, each lump its own shade, some glinting, the crevices
 *    dark, and the lumps' relief bending the light.
 *  * LUMBER: a pile in lifts of boards, each lift a little in or out of the one under it, a gap
 *    between them where the stickers (the cross sticks) show; the sides show the boards' edges
 *    course on course with their butt joints, the ends the sawn ends of the boards with the gaps
 *    between them and the end stickers across each course.
 *  * CORD WOOD: ricks of split four-foot wood, each face a wall of log ends (round and split,
 *    pale end grain, a ring of bark, dark gaps), the ends the logs' barked sides, stakes at each end.
 *  * AFTER THE FIRE: the coal heaps low and grey with ash, glowing red in their crevices and
 *    breathing as embers do, their smoke rising off them; no flame stands on top.
 *
 * Shape is geometry (a few hundred triangles a heap, merged or instanced as before); surface is a
 * fragment pattern with no texture, drawn from a per-vertex code (`aHeap`: kind, and for a skirt
 * how far out it is, for a mound how far up, for timber tops the course coordinate). Every pattern fades to its own mean where it is
 * finer than a pixel, so a far heap is its colour, not shimmer; `light` keeps the colour and
 * leaves out the relief. The heaps' sizes, the lifts, the ricks and the embers are ours
 * (L-1871-heaps-4136).
 */
import * as THREE from 'three';

/** The surface codes (aHeap.x). On a landmark the code rides its photo layer as HEAP_PHOTO_BASE + code. */
export const HEAP = Object.freeze({
  none: 0, coal: 1, spill: 2, lumberSide: 3, lumberEnd: 4, lumberTop: 5, cordFace: 6, cordEnd: 7, cordTop: 8,
});
/** A landmark face's `aPhoto` at or past this is a heap surface (photo-surfaces-1871.js ignores it). */
export const HEAP_PHOTO_BASE = 16;

/** A seeded random in [0, 1). */
export function heapRandom(seed) {
  let h = 2166136261;
  for (let i = 0; i < String(seed).length; i++) { h ^= String(seed).charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909); return ((h >>>= 0) % 100000) / 100000; };
}

/** A smooth 1-D periodic noise round a ring (k harmonics, seeded), in [-1, 1]. */
function ringNoise(r, k = 4) {
  const amps = [], phs = [];
  for (let i = 0; i < k; i++) { amps.push((r() * 0.7 + 0.3) / (i + 1)); phs.push(r() * Math.PI * 2); }
  const sum = amps.reduce((s, a) => s + a, 0);
  return (t) => { let v = 0; for (let i = 0; i < k; i++) v += amps[i] * Math.sin((i + 2) * t + phs[i]); return v / sum; };
}

/**
 * A heap's mound as an indexed grid in polar rings, with smooth normals and its surface codes.
 *   edge(t)      the outline's radius (m) at angle t (radians, from +x toward +z in the frame)
 *   height(s, t) the mound's height (m) at the share s (0 the middle, 1 the outline) of the way out
 *   rings, segs  its grid; skirt (m) how far the spilt coal runs past the outline
 * Returns { pos, nor, heap, idx } in the frame (x, y up, z), heap = [code, t] a vertex.
 */
export function moundGrid({ edge, height, rings = 7, segs = 28, skirt = 0.9, skirtRings = 2, topShare = true }) {
  const pos = [], heap = [], idx = [];
  // a ring at the share s of the way out (s <= 1), or `m` metres past the outline on the skirt
  const ring = (s, m = 0) => {
    const row = pos.length / 3;
    for (let k = 0; k < segs; k++) {
      const t = (k / segs) * Math.PI * 2;
      const R = edge(t);
      if (!m) {
        const h = height(s, t);
        pos.push(Math.cos(t) * R * s, h, Math.sin(t) * R * s);
        heap.push(HEAP.coal, topShare ? Math.max(0, h) : 0);
      } else {
        // the skirt: spilt coal a few centimetres deep, thinning and breaking up outward
        const f = Math.min(1, m / skirt);
        pos.push(Math.cos(t) * (R + m), 0.05 * (1 - f) + 0.012, Math.sin(t) * (R + m));
        heap.push(HEAP.spill, f);
      }
    }
    return row;
  };
  // the top: one vertex, then the rings out to the outline, then the skirt's two rings
  const top = pos.length / 3;
  pos.push(0, height(0, 0), 0); heap.push(HEAP.coal, topShare ? height(0, 0) : 0);
  const rows = [];
  for (let i = 1; i <= rings; i++) rows.push(ring(i / rings));
  if (skirt > 0) { if (skirtRings > 1) rows.push(ring(1, skirt * 0.45)); rows.push(ring(1, skirt)); }
  for (let k = 0; k < segs; k++) idx.push(top, rows[0] + ((k + 1) % segs), rows[0] + k);
  for (let i = 0; i < rows.length - 1; i++) {
    for (let k = 0; k < segs; k++) {
      const a = rows[i] + k, b = rows[i] + ((k + 1) % segs), c = rows[i + 1] + k, d = rows[i + 1] + ((k + 1) % segs);
      idx.push(a, b, d, a, d, c);
    }
  }
  // smooth normals, each vertex the sum of its triangles' (area-weighted)
  const nor = new Array(pos.length).fill(0);
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3];
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; idx[i + 1] = c / 3; idx[i + 2] = b / 3; }
    for (const v of [a, b, c]) { nor[v] += nx; nor[v + 1] += ny; nor[v + 2] += nz; }
  }
  for (let v = 0; v < nor.length; v += 3) {
    const L = Math.hypot(nor[v], nor[v + 1], nor[v + 2]) || 1;
    nor[v] /= L; nor[v + 1] /= L; nor[v + 2] /= L;
  }
  return { pos, nor, heap, idx };
}

/**
 * A coal heap's mound in its own frame: `R(t)` the outline, `H` its height, `ridge` (0..1) how
 * much of its long axis (x) the top runs along. Coal tipped from carts lies at about its angle of
 * repose; the flanks belly, the top is rounded, and lumps a spade's width stand out of it.
 */
export function coalMound({ R, H, ridge = 0.4, seed = 'coal', rings = 7, segs = 28, skirt = 0.9, skirtRings = 2 }) {
  const r = heapRandom(seed);
  const lump = ringNoise(r, 5), lump2 = ringNoise(r, 3), tip = ringNoise(r, 2);
  const height = (s, t) => {
    // along a ridge: the share s is measured from the ridge line, not the middle, on a long heap
    const along = Math.abs(Math.cos(t));
    const s2 = Math.min(1, s * (1 - ridge * along * along * (1 - s)));
    const body = Math.pow(Math.max(0, 1 - s2 * s2), 0.85) * (1 - 0.12 * s2);
    // (whole turns of t: at 1.7 the lumps did not meet where the ring closes, a crease up the heap)
    const bumps = 1 + 0.07 * lump(t * 2 + s * 5.1) * Math.sin(Math.PI * s) + 0.05 * lump2(t + s * 9.3) * s;
    return Math.max(0, H * body * bumps * (1 + 0.06 * tip(t) * (1 - s)));
  };
  return moundGrid({ edge: R, height, rings, segs, skirt, skirtRings });
}

/**
 * A lumber pile in its own frame (x across the boards, z along them, y up), w by d, h high:
 * a core a little in from the faces (the stickers' layer, seen in the gaps), and lifts of boards
 * stacked on it, each its own few centimetres in or out and its boards' ends a little proud or
 * short. Returns boxes [x, y, z, w, h, d, core].
 */
export function lumberLifts(r, w, h, d, light = false) {
  const out = [[0, 0, 0, Math.max(0.3, w - 0.34), h, Math.max(0.3, d - 0.5), true]];
  const gap = 0.1;
  let y = 0;
  while (y < h - 0.25) {
    const lh = Math.min(h - y, light ? 1.3 + r() * 0.6 : 0.62 + r() * 0.42);
    // a pile is built up and in: its upper lifts a little narrower, every lift's ends ragged
    const up = y / Math.max(h, 1);
    const inset = r() * 0.14 + up * 0.18, endIn = (r() - 0.55) * 0.7;
    out.push([(r() - 0.5) * 0.12, y, (r() - 0.5) * 0.4, w - inset * 2, Math.max(0.12, lh - gap), d + endIn, false]);
    y += lh;
  }
  return out;
}

const glslHelpers = /* glsl */`
float heapHash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float heapNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(heapHash(i), heapHash(i + vec2(1.0, 0.0)), u.x), mix(heapHash(i + vec2(0.0, 1.0)), heapHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
// cells: x the nearest centre's distance, y the next's, z the nearest cell's hash; heapCellOff the
// way from the nearest centre (a lump's own frame, for its facet)
vec2 heapCellOff = vec2(0.0);
vec3 heapCells(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y));
    vec2 o = vec2(heapHash(i + g), heapHash(i + g + 17.3));
    vec2 r = g + o * 0.85 + 0.075 - f;
    float d = length(r);
    if (d < d1) { d2 = d1; d1 = d; id = heapHash(i + g + 41.7); heapCellOff = -r; } else if (d < d2) { d2 = d; }
  }
  return vec3(d1, d2, id);
}
// T-4168: a lumber pile's weathering by where it stands: one pile fresh from the mill and yellow,
// the next a season in the yard and silver-grey, with rain streaks down its faces; up greys the
// tops the sun and rain have most. World-placed, so no two piles in a yard (nor two yards) wear one
// made pattern.
vec3 heapLumberWeather(vec3 c, vec2 hp, vec2 xz, float up) {
  float age = smoothstep(0.3, 0.75, heapNoise(xz * 0.09 + 11.7) * 0.7 + heapNoise(xz * 0.31 + 4.3) * 0.3);
  // a pile is stacked from many loads: lifts of a different seasoning in long patches along it
  float lot = smoothstep(0.35, 0.8, heapNoise(vec2(hp.x * 0.13 + xz.y * 0.05, hp.y * 0.95)));
  float lum = dot(c, vec3(0.3, 0.55, 0.15));
  vec3 grey = vec3(lum) * vec3(1.0, 0.97, 0.92) * 0.95;
  c = mix(c, grey, clamp(age * 0.55 + lot * 0.3 + up * 0.2, 0.0, 0.65));
  c *= 1.0 - 0.12 * lot * (1.0 - up);
  float streak = smoothstep(0.55, 0.85, heapNoise(vec2(hp.x * 3.1, hp.y * 0.22 + age * 5.0)));
  return c * (1.0 - 0.16 * streak * age * (1.0 - up));
}
// a line every pitch, hw either side of it, faded out where finer than a pixel
float heapLine(float t, float pitch, float hw) {
  float d = abs(fract(t / pitch + 0.5) - 0.5) * pitch;
  float w = fwidth(t);
  return (1.0 - smoothstep(hw, hw + w * 1.5, d)) * (1.0 - smoothstep(pitch * 0.25, pitch * 0.6, w));
}
`;

/**
 * Patch a MeshStandardMaterial so its heap faces wear their goods. The code comes from the
 * geometry's `aHeap` (vec2), or, with `fromPhoto`, from the photo layer photo-surfaces-1871.js
 * already reads (a landmark's aPhoto, HEAP_PHOTO_BASE + code). `bump` false leaves out the relief
 * (the light tier). `glow` (a { value } uniform, 0..1) lights the embers of a heap still burning;
 * `time` (a { value } uniform, seconds) breathes them.
 */
export function patchHeapSurface(material, { bump = true, fromPhoto = false, glow = null, time = null } = {}) {
  if (!material || material.userData?.heap4136) return material;
  material.userData.heap4136 = true;
  const prior = material.onBeforeCompile;
  const priorKey = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey')
    ? String(material.customProgramCacheKey()) : '';
  const uGlow = glow ?? { value: 0 }, uTime = time ?? { value: 0 };
  const embers = !!glow;
  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prior === 'function' && prior !== THREE.Material.prototype.onBeforeCompile) prior.call(material, shader, renderer);
    shader.uniforms.uHeapGlow = uGlow; shader.uniforms.uHeapTime = uTime;
    const src = fromPhoto ? 'vec2(aPhoto >= float(HEAP_PHOTO_BASE) - 0.5 ? aPhoto - float(HEAP_PHOTO_BASE) : 0.0, 0.0)' : 'aHeap';
    shader.vertexShader = `${fromPhoto ? '' : 'attribute vec2 aHeap;\n'}#define HEAP_PHOTO_BASE ${HEAP_PHOTO_BASE}
varying vec2 vHeap;
varying vec3 vHeapW;
varying vec3 vHeapN;
` + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  vHeap = ${src};
  {
    vec4 heapP = vec4(transformed, 1.0);
    vec3 heapN = objectNormal;
    #ifdef USE_INSTANCING
      heapP = instanceMatrix * heapP;
      heapN = mat3(instanceMatrix) * heapN;
    #endif
    vHeapW = (modelMatrix * heapP).xyz;
    vHeapN = normalize(mat3(modelMatrix) * heapN);
  }`);
    shader.fragmentShader = `uniform float uHeapGlow;
uniform float uHeapTime;
varying vec2 vHeap;
varying vec3 vHeapW;
varying vec3 vHeapN;
${glslHelpers}
float heapH = 0.5;
float heapGlint = 0.0;
float heapDull = 0.0;
vec3 heapEmit = vec3(0.0);
` + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
  {
    int hk = int(vHeap.x + 0.5);
    vec3 hn = normalize(vHeapN);
    vec3 ht = abs(hn.y) > 0.97 ? vec3(1.0, 0.0, 0.0) : normalize(cross(vec3(0.0, 1.0, 0.0), hn));
    // the face's own plane: u level along it, v up it
    vec2 hp = vec2(dot(vHeapW, ht), vHeapW.y);
    vec2 hpw = fwidth(hp);
    vec2 hxz = vHeapW.xz;
    vec3 c = diffuseColor.rgb;
    float timberPixel = fwidth(vHeap.y);
    if (hk == 1 || hk == 2) {
      // coal: lumps at three sizes on the ground's plan (a flank stretches them a little downhill,
      // a warp breaks their outlines), each lump a facet at its own tilt and its own shade, darker
      // where it goes under its neighbours, a few glinting
      vec2 q = hxz + vec2(vHeapW.y * 0.37, -vHeapW.y * 0.29);
      float qw = fwidth(q.x) + fwidth(q.y);
      q += (vec2(heapNoise(q * 6.0), heapNoise(q * 6.0 + 9.2)) - 0.5) * 0.07;
      vec3 big = heapCells(q / 0.2);
      vec2 offB = heapCellOff;
      vec3 small = heapCells(q / 0.075 + 7.1);
      vec2 offS = heapCellOff;
      vec3 grit = heapCells(q / 0.028 + 3.3);
      float fine = 1.0 - smoothstep(0.012, 0.04, qw);
      float mid = 1.0 - smoothstep(0.05, 0.2, qw);
      float speck = 1.0 - smoothstep(0.004, 0.014, qw);
      vec2 tiltB = vec2(heapHash(vec2(big.z, 3.1)), heapHash(vec2(big.z, 8.7))) - 0.5;
      vec2 tiltS = vec2(heapHash(vec2(small.z, 5.3)), heapHash(vec2(small.z, 1.9))) - 0.5;
      // a lump bigger than its neighbours stands out of them; a small one lies in between
      float under = smoothstep(0.25, 0.75, big.x) * (0.6 + 0.4 * small.z);
      heapH = 0.5 + (dot(offB, tiltB) * 2.2 - big.x * big.x * 0.9) * mid * 0.2 + (dot(offS, tiltS) * 2.2 - small.x * small.x) * fine * 0.07 + (grit.z - 0.5) * speck * 0.02;
      float tone = mix(1.0, 0.7 + 0.65 * big.z, mid) * mix(1.0, 0.72 + 0.56 * small.z, fine) * mix(1.0, 0.85 + 0.3 * grit.z, speck);
      float shadow = mix(1.0, 1.0 - 0.55 * under, mid) * mix(1.0, 1.0 - 0.45 * smoothstep(0.3, 0.8, small.x), fine);
      c *= tone * shadow * (0.85 + 0.3 * heapNoise(hxz * 0.8));
      heapGlint = max(step(0.88, big.z) * mid * (1.0 - under), step(0.92, small.z) * fine) * 0.7;
      float lumpS = 1.0 - smoothstep(0.3, 0.8, small.x);
      if (hk == 2) {
        // the spill: broken up and thinning outward, the dust over the ground between the lumps
        float keep = heapNoise(hxz * 2.3) * 0.5 + small.z * 0.3 + lumpS * 0.25;
        if (keep < vHeap.y * 1.05 - 0.02) discard;
        c *= 1.0 + 0.5 * vHeap.y;
      }
      #if ${embers ? 1 : 0}
      // after the fire: grey ash over the crust, and here and there under it the fire, red in the
      // crevices between the lumps where the crust has broken, breathing as embers do
      float pool = smoothstep(0.5, 0.82, heapNoise(hxz * 0.16 + vec2(uHeapTime * 0.011, -uHeapTime * 0.008)) * 0.75 + heapNoise(hxz * 0.9) * 0.25);
      float ash = smoothstep(0.3, 0.62, heapNoise(hxz * 0.45 + 3.1) * 0.6 + big.z * 0.25 + clamp(vHeap.y * 0.08, 0.0, 0.2)) * (1.0 - pool * 0.8);
      c = mix(c, vec3(0.15, 0.143, 0.135) * (0.7 + 0.5 * small.z), ash * 0.75);
      float seam = smoothstep(0.5, 0.85, big.x) * (0.5 + 0.5 * mid);
      float breathe = 0.65 + 0.35 * sin(uHeapTime * 1.1 + big.z * 6.28) * sin(uHeapTime * 0.37 + small.z * 6.28);
      float low = 1.0 - smoothstep(0.4, 2.6, vHeap.y);
      float ember = uHeapGlow * breathe * pool * (0.25 + 0.75 * seam) * (0.55 + 0.45 * low);
      c = mix(c, c * 0.4, pool * uHeapGlow);
      heapEmit = vec3(1.0, 0.24, 0.04) * ember * 1.3;
      heapGlint *= 1.0 - ash;   // ash is dull
      heapDull = ash;
      #endif
    } else if (hk == 3) {
      // a lumber pile's side: the boards' edges course on course, a sticker's gap under each
      float pitch = 0.055;
      float row = floor(hp.y / pitch);
      float fv = fract(hp.y / pitch);
      float run = floor((hp.x + heapHash(vec2(row, 3.0)) * 4.2) / 3.66);
      float board = 0.84 + 0.3 * heapHash(vec2(row, run));
      float lod = 1.0 - smoothstep(0.1, 0.32, hpw.y / pitch);
      float inGap = smoothstep(0.52, 0.6, fv) * (1.0 - smoothstep(0.94, 1.0, fv));
      float stick = 1.0 - smoothstep(0.035, 0.035 + hpw.x * 1.5, abs(fract(hp.x / 1.22 + 0.5) - 0.5) * 1.22);
      float joint = heapLine(hp.x + heapHash(vec2(row, 3.0)) * 4.2, 3.66, 0.006);
      // T-4168: each board its own grain and shade along its run, not one tone end to end
      float grain = 0.93 + 0.14 * heapNoise(vec2(hp.x * 0.9 + row * 7.3, row * 0.5));
      float face = board * grain * (1.0 - 0.45 * joint);
      float gapTone = mix(0.22, 0.95, stick);
      // T-4168: farther off, the courses weathered in long soft streaks along the boards (it was a grid of
      // 0.22 m by 4.9 m blocks, the same made pattern on every pile, read up close as a repeat)
      float band = 0.84 + 0.3 * heapNoise(vec2(hp.x * 0.16 + heapHash(vec2(floor(hp.y / 0.33), 5.0)) * 9.0, hp.y / 0.33));
      float lod2 = 1.0 - smoothstep(0.15, 0.45, hpw.y / 0.22);
      c *= mix(0.72, mix(face, gapTone, inGap), lod) * mix(1.0, band, lod2) * (0.9 + 0.2 * heapNoise(hp * vec2(0.4, 0.9)));
      c = heapLumberWeather(c, hp, hxz, 0.0);
    } else if (hk == 4) {
      // its ends: the sawn ends in courses, the gaps between the boards dark, the end stickers across
      float pitch = 0.055;
      float row = floor(hp.y / pitch);
      float fv = fract(hp.y / pitch);
      float cu = (hp.x + heapHash(vec2(row, 7.0)) * 0.5) / 0.21;
      float fu = fract(cu);
      float id = heapHash(vec2(row, floor(cu)));
      float lod = 1.0 - smoothstep(0.1, 0.32, hpw.y / pitch);
      float endGrain = (1.12 + 0.3 * id) * (id < 0.12 ? 0.55 : 1.0);
      float isEnd = (1.0 - smoothstep(0.5, 0.58, fv)) * smoothstep(0.04, 0.1, fu) * (1.0 - smoothstep(0.88, 0.95, fu));
      float sticker = smoothstep(0.62, 0.68, fv) * (1.0 - smoothstep(0.9, 0.96, fv)) * step(0.18, heapHash(vec2(row, 11.0)));
      float t = mix(0.16, endGrain, isEnd);
      t = mix(t, 0.85, sticker * (1.0 - isEnd));
      // T-4168: soft, not a grid of 0.22 by 0.9 m blocks
      float band = 0.86 + 0.26 * heapNoise(vec2(hp.x * 1.1, hp.y / 0.3));
      float lod2 = 1.0 - smoothstep(0.15, 0.45, hpw.y / 0.22);
      c *= mix(0.68, t, lod) * mix(1.0, band, lod2) * (0.92 + 0.16 * heapNoise(hp * 1.3));
      c = heapLumberWeather(c, hp, hxz, 0.0);
    } else if (hk == 5) {
      // a lift's top: boards side by side, a shade each; T-4168: in soft drifts, not 0.2 m squares
      float b = heapNoise(hxz * 2.6) * 0.6 + heapNoise(hxz * 0.45 + 3.1) * 0.4;
      c *= 0.84 + 0.28 * b;
      c = heapLumberWeather(c, vec2(hxz.x, 9.0), hxz, 1.0);
    } else if (hk == 6) {
      // a rick's face: the log ends, round and split, pale end grain inside a ring of bark
      vec2 q = hp / 0.165;
      float rowi = floor(q.y);
      q.x += heapHash(vec2(rowi, 5.0)) + rowi * 0.5;
      vec2 cell = floor(q), f = fract(q);
      float id = heapHash(cell + 13.1);
      vec2 o = vec2(0.5) + (vec2(heapHash(cell + 2.7), heapHash(cell + 9.4)) - 0.5) * 0.26;
      float rad = 0.36 + 0.2 * heapHash(cell + 4.4);
      vec2 dv = (f - o) * vec2(1.0, 1.0 + 0.35 * (heapHash(cell + 6.6) - 0.5));
      float d = length(dv) / rad;
      float ang = heapHash(cell + 21.0) * 6.2832;
      // half the sticks are split: a half or a quarter round, the rest a round with its bark on
      float split = step(0.4, id) * step(dot(dv, vec2(cos(ang), sin(ang))), -0.04 * rad);
      float quarter = step(0.75, id) * step(dot(dv, vec2(-sin(ang), cos(ang))), -0.04 * rad);
      float lod = 1.0 - smoothstep(0.1, 0.35, (hpw.x + hpw.y) / 0.165);
      float inLog = (1.0 - smoothstep(0.95, 1.05, d)) * (1.0 - max(split, quarter));
      float bark = smoothstep(0.8, 0.92, d) * inLog * (1.0 - step(0.4, id) * 0.6);
      float grain = (1.7 + 0.6 * id) * (0.9 + 0.1 * sin(d * 26.0 + id * 9.0)) * (0.85 + 0.15 * heapNoise(f * 7.0 + cell));
      // End grain catches a little light at the cut. Keep the recessed
      // bark and shade where split faces meet inside each rick.
      float rim = smoothstep(0.58, 0.8, d);
      float t = mix(0.14, mix(grain * (1.15 - 0.32 * rim), 0.39, bark), inLog);
      heapH = .026 * lod * inLog * (1.0 - .28 * rim);
      c *= mix(1.05, t, lod) * (0.9 + 0.2 * heapNoise(hp * 0.7));
    } else if (hk == 7) {
      // a rick's end: the barked sides of its end logs, round, course on course
      float fv = fract(hp.y / 0.165);
      float rowi = floor(hp.y / 0.165);
      float lod = 1.0 - smoothstep(0.1, 0.35, hpw.y / 0.165);
      float round_ = sin(3.14159 * fv);
      float t = (0.35 + 0.75 * round_) * (0.75 + 0.4 * heapNoise(vec2(hp.x * 3.0, rowi * 7.0)));
      c *= mix(0.8, t, lod);
    } else if (hk == 8) {
      // a rick's top: barked logs
      c *= 0.7 + 0.45 * heapNoise(hxz * 6.0) * heapNoise(hxz * 1.3 + 4.0);
    }
    // The top follows the pile's local frame, including both slopes of
    // the lumber covers. Other landmark surfaces carry zero here.
    if ((hk == 5 || hk == 8) && vHeap.y >= .5 && timberPixel < .48) {
      float lod = 1.0 - smoothstep(.12, .48, timberPixel);
      // A split stick has a ragged edge and a flatter light face.
      float rough = hk == 8 ? heapNoise(hxz*4.5) : .5;
      float f = fract(vHeap.y + (hk == 8 ? (rough - .5)*.17 : 0.0));
      float edge = min(f, 1.0-f);
      float tone = heapHash(vec2(floor(vHeap.y), floor(vHeapW.y)));
      float seam = smoothstep(.015, .055 + .5*timberPixel, edge);
      float shape = hk == 8 ? sqrt(max(0.0, 4.0*f*(1.0-f))) : seam;
      float tint = hk == 8 ? .48 + 1.08*tone : .81 + .38*tone;
      if (hk == 8 && tone > .72) shape = min(1.0, 1.45*shape) * (.86 + .24*f);
      float grain = heapNoise(vec2(vHeap.y*11.0, rough + vHeapW.y));
      tint *= mix(1.0, .68 + .64*grain, 1.0 - smoothstep(.01,.08,timberPixel));
      float lip = hk == 5 ? .18 * (1.0 - smoothstep(.05, .15, f)) : 0.0;
      c *= mix(1.0, mix(.24, tint + lip, shape) * (.5 + .5*seam), lod);
      heapH = lod * shape * (hk == 8 ? .075 : .012);
    }
    diffuseColor.rgb = c;
  }`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
  roughnessFactor = mix(mix(roughnessFactor, 0.38, heapGlint), 1.0, heapDull);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += heapEmit;`);
    if (bump) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  {
    // the lumps' own relief bends the light (as photo-surfaces-1871.js does with its photograph)
    vec2 hDh = vec2(dFdx(heapH), dFdy(heapH));
    vec3 hSx = dFdx(-vViewPosition), hSy = dFdy(-vViewPosition);
    bool timber = (vHeap.x > 4.5 && vHeap.x < 6.5) || vHeap.x > 7.5;
    if ((vHeap.x > 0.5 && vHeap.x < 2.5) || (timber && heapH > 0.0)) {
      vec2 hD = hDh * 0.5;
      vec3 hR1 = cross(hSy, normal), hR2 = cross(normal, hSx);
      float hDet = dot(hSx, hR1) * faceDirection;
      vec3 hGrad = sign(hDet) * (hD.x * hR1 + hD.y * hR2);
      normal = normalize(abs(hDet) * normal - hGrad);
    }
  }`);
    }
  };
  material.customProgramCacheKey = () => `${priorKey}|chicago4d-heap-4136:timber1:${bump ? 1 : 0}:${fromPhoto ? 1 : 0}:${embers ? 1 : 0}`;
  material.needsUpdate = true;
  return material;
}
