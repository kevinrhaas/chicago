// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4324 (People H39, round 2): steadier thin edges on spectacle rims and lace, opt in by address.
 *
 * PR #3128 gave hair cards a filtered edge (`?hairedge=filtered`, human-strand-edge.js). The people's
 * other thin edges are the spectacles' wire, the lace trims' net and flowers, and the fingers.
 * tools/measure_thin_edge_flicker.mjs models each under the same 1440p and 4K pans as the hair; this
 * module holds the two switches that model sizes. Both are ON BY DEFAULT since the rendered pans
 * (T-4324 round 3, tools/pan_edge_flicker.mjs: the real figure through the real renderer on a 4x
 * canvas, 1440p, 4K and a phone): the rims' excess flicker fell 65 to 77 % and the lace's 48 to 69 %.
 * `?rimedge=today` and `?laceedge=today` draw them as before, for comparison.
 *
 *  - `?rimedge=filtered`: a spectacle wire narrower than RIM_MIN_PX on the page's multisampled canvas
 *    is drawn RIM_MIN_PX across, at the opacity that keeps its coverage (the "phone-wire" method): a
 *    0.3 to 0.9 px wire no longer breaks into dots and dashes as it crosses the samples. The wire is
 *    widened about its own centre line in the vertex shader (the centre skinned as the vertex is), so
 *    it stays on the face; a wire as wide or wider, a draw into a target and a canvas without
 *    multisampling keep the wire exactly as it is drawn today (the material is blended at opacity 1
 *    there, which writes the same colour and depth). Shadows use three's own depth material and are
 *    untouched.
 *  - `?laceedge=filtered`: the lace band's net and flowers (fabric.js) take edges at least as wide as
 *    the pixel's own footprint, two features that share a pixel add as a + b - ab, and the footprint
 *    is measured before the band loop's non-uniform `continue` (today's lace takes fwidth inside it).
 *    Where the footprint is under today's edges the arithmetic is today's exactly. fabric.js itself is
 *    not edited (the Charles coat admission pins its digest): the lines are replaced in the compiled
 *    shader of a material that carries a lace trim, after fabric.js's own hook, and only when every
 *    line is found as fabric.js writes it.
 *
 * Fingers get no switch. In the model a finger (17 mm) is several pixels wide at every framing; the
 * thin feature is the gap between two fingers (1.5 mm, under half a pixel in a street view), which is
 * an absence of geometry that no pixel floor can widen. 4x multisampling already removes about three
 * quarters of the flicker their outline shows without it (its excess is about 45 % of the floor). A
 * further cut would need a temporal resolve, with accurate previous skinned poses, disocclusion resets
 * and cut detection, which this does not attempt. Fingers are skin of the pinned skin library.
 *
 * No temporal history is kept: no frame reads another, so nothing here can double an image. This is
 * not a hardware reading; see the model's header for what it leaves out.
 */
import * as THREE from 'three';
import { canvasSampleCount } from './human-strand-edge.js';

export const THIN_EDGE_MODES = Object.freeze(['today', 'filtered']);
export const RIM_EDGE_KEY = 'rim-edge-h39-v1';
export const LACE_EDGE_KEY = 'lace-edge-h39-v1';
/** The rims' pixel floor across a wire (tools/measure_thin_edge_flicker.mjs RIM_MIN_PX). */
export const RIM_MIN_PX = 1;

const chosen = { rimedge: null, laceedge: null };

function resolve(key, search) {
  try {
    const params = search instanceof URLSearchParams ? search : new URLSearchParams(search ?? '');
    return params.get(key) === 'today' ? 'today' : 'filtered';
  } catch { return 'filtered'; }
}
/** The rims' mode a page asks for: `today` only by `?rimedge=today`, otherwise `filtered`. */
export const resolveRimEdgeMode = (search) => resolve('rimedge', search);
/** The lace's mode a page asks for: `today` only by `?laceedge=today`, otherwise `filtered`. */
export const resolveLaceEdgeMode = (search) => resolve('laceedge', search);

function mode(key) {
  if (chosen[key] === null) chosen[key] = resolve(key, globalThis.location?.search ?? '');
  return chosen[key];
}
export const rimEdgeMode = () => mode('rimedge');
export const laceEdgeMode = () => mode('laceedge');
function set(key, value) {
  if (value !== null && !THIN_EDGE_MODES.includes(value)) throw new Error(`unknown ${key} mode ${value}`);
  chosen[key] = value;
}
/** For tests and harnesses: set a mode before people are dressed (null reads the address again). */
export const setRimEdgeMode = (value) => set('rimedge', value);
export const setLaceEdgeMode = (value) => set('laceedge', value);

// ---------------------------------------------------------------- spectacle rims

/** The vertex shader's additions: the centre line skinned as the vertex is, and the widening. */
export const RIM_CENTRE = `
  vec3 chiWireC = transformed - normal * chiWireR;`;
export const RIM_SKIN_CENTRE = `
#ifdef USE_SKINNING
  {
    vec4 chiSkinC = bindMatrix * vec4( chiWireC, 1.0 );
    vec4 chiSkinnedC = boneMatX * chiSkinC * skinWeight.x + boneMatY * chiSkinC * skinWeight.y
      + boneMatZ * chiSkinC * skinWeight.z + boneMatW * chiSkinC * skinWeight.w;
    chiWireC = ( bindMatrixInverse * chiSkinnedC ).xyz;
  }
#endif`;
export const RIM_WIDEN = `
  chiWireFade = 1.0;
  if ( chiWireMinPx > 0.0 ) {
    vec4 chiC = modelViewMatrix * vec4( chiWireC, 1.0 );
    vec3 chiOff = mvPosition.xyz - chiC.xyz;
    float chiR = length( chiOff );
    // One pixel at the wire's depth: 2 w / ( P11 H ), w = -z in perspective, 1 in orthographic.
    float chiW = projectionMatrix[ 2 ][ 3 ] * chiC.z + projectionMatrix[ 3 ][ 3 ];
    float chiMinR = 0.5 * chiWireMinPx * 2.0 * chiW / ( projectionMatrix[ 1 ][ 1 ] * chiViewportH );
    if ( chiR > 0.0 && chiR < chiMinR ) {
      float chiK = chiMinR / chiR;
      mvPosition.xyz = chiC.xyz + chiOff * chiK;
      gl_Position = projectionMatrix * mvPosition;
      chiWireFade = 1.0 / chiK;
    }
  }`;
export const RIM_FADE = `
  diffuseColor.a *= chiWireFade;`;

/** Per-vertex wire radii for a wire geometry built by human-spectacles.js (metres). */
export function wireRadiusAttribute(radii) {
  return new THREE.Float32BufferAttribute(radii, 1);
}

const rimMaterials = new WeakMap();
/**
 * The filtered twin of a spectacle wire material (shared by every pair of that metal, as the wire
 * material is). Its geometry must carry `chiWireR`, the wire's radius at each vertex.
 */
export function filteredRimMaterial(wire) {
  if (rimMaterials.has(wire)) return rimMaterials.get(wire);
  const m = wire.clone();
  m.name = wire.name;
  m.transparent = true;
  m.depthWrite = true;
  const minPx = { value: 0 }, viewportH = { value: 1 };
  m.onBeforeCompile = (shader) => {
    const v = shader.vertexShader, f = shader.fragmentShader;
    const need = ['#include <begin_vertex>', '#include <skinning_vertex>', '#include <project_vertex>'];
    if (!need.every((s) => v.includes(s)) || !f.includes('#include <color_fragment>')) return;
    shader.uniforms.chiWireMinPx = minPx;
    shader.uniforms.chiViewportH = viewportH;
    shader.vertexShader = 'attribute float chiWireR;\nuniform float chiWireMinPx;\nuniform float chiViewportH;\nvarying float chiWireFade;\n' + v
      .replace('#include <begin_vertex>', `#include <begin_vertex>${RIM_CENTRE}`)
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>${RIM_SKIN_CENTRE}`)
      .replace('#include <project_vertex>', `#include <project_vertex>${RIM_WIDEN}`);
    shader.fragmentShader = 'varying float chiWireFade;\n' + f.replace('#include <color_fragment>', `#include <color_fragment>${RIM_FADE}`);
  };
  m.customProgramCacheKey = () => RIM_EDGE_KEY;
  const viewport = new THREE.Vector4();
  m.onBeforeRender = (renderer) => {
    const canvas = renderer.getRenderTarget?.() == null && canvasSampleCount(renderer) > 1;
    minPx.value = canvas ? RIM_MIN_PX : 0;
    viewportH.value = canvas ? Math.max(1, renderer.getCurrentViewport(viewport).w) : 1;
  };
  m.userData = { ...m.userData, chiRimEdge: { minPx, viewportH } };
  rimMaterials.set(wire, m);
  return m;
}

// ---------------------------------------------------------------- lace

/** The lace lines as fabric.js writes them (its trims loop, the lace band). */
export const LACE_FOOTPRINT_AFTER = '      float fadeB = clamp( 1.4 - fwidth( across ) * 1.2, 0.0, 1.0 );';
export const LACE_LINES = [
  '        float net = 1.0 - smoothstep( 0.04, 0.11, min( abs( fract( lq.x + lq.y ) - 0.5 ), abs( fract( lq.x - lq.y ) - 0.5 ) ) );',
  '        float motif = max( chiFinFlower( lq * 0.3 + 0.25, 6.0, 0.36 ), chiFinFlower( lq * 0.3 + vec2( 0.75, 0.75 ), 5.0, 0.2 ) );',
  '        float fadeL = clamp( 1.5 - max( fwidth( lq.x ), fwidth( lq.y ) ) * 1.5, 0.0, 1.0 );',
  '        float thread = clamp( max( net * 0.6, motif ), 0.0, 1.0 );',
].join('\n');
export const LACE_FUNCTIONS_BEFORE = 'float chiFinDamask( vec2 q ) {';
/** The pixel's footprint on the lace, in uniform control flow (before the loop's `continue`). */
export const LACE_FOOTPRINT = `
      vec2 chiLaceQ = vec2( ( axis > 1.5 ? ( p.y + p.z ) : ru.x ), axis > 1.5 ? abs( p.x ) : p.y ) / upm * 100.0;
      float chiLaceFw = max( fwidth( chiLaceQ.x ), fwidth( chiLaceQ.y ) );
      float chiLaceFwD = max( fwidth( chiLaceQ.x + chiLaceQ.y ), fwidth( chiLaceQ.x - chiLaceQ.y ) );`;
export const LACE_FILTERED = `        float chiLaceHx = max( 0.0, 0.5 * chiLaceFwD - 0.035 );
        float chiLaceEx = max( 0.0, 0.15 * chiLaceFw - 0.03 );
        float chiLaceK = clamp( chiLaceHx / 0.035, 0.0, 1.0 );
        float net = chiLaceUnion( chiLacePulse( abs( fract( lq.x + lq.y ) - 0.5 ), chiLaceHx ), chiLacePulse( abs( fract( lq.x - lq.y ) - 0.5 ), chiLaceHx ), chiLaceK );
        float motif = max( chiLaceFlower( lq * 0.3 + 0.25, 6.0, 0.36, chiLaceEx ), chiLaceFlower( lq * 0.3 + vec2( 0.75, 0.75 ), 5.0, 0.2, chiLaceEx ) );
        float fadeL = clamp( 1.5 - chiLaceFw * 1.5, 0.0, 1.0 );
        float thread = clamp( chiLaceUnion( net * 0.6, motif, chiLaceK ), 0.0, 1.0 );`;
/** A thread as a pulse about its line, both sides filtered, with the next line's; hx = 0 is fabric.js's. */
export const LACE_FUNCTIONS = `
float chiLacePulse( float d, float hx ) {
  float lo = 0.04 - hx, hi = 0.11 + hx;
  return ( smoothstep( - hi, - lo, d ) - smoothstep( lo, hi, d ) ) + ( smoothstep( - hi, - lo, 1.0 - d ) - smoothstep( lo, hi, 1.0 - d ) );
}
float chiLaceUnion( float a, float b, float k ) {
  float hi = max( a, b );
  return hi + k * min( a, b ) * ( 1.0 - hi );
}
float chiLaceFlower( vec2 q, float petals, float size, float ex ) {
  vec2 c = floor( q ), f = fract( q ) - 0.5;
  float h = chiFabricHash( vec3( c, 3.7 ) ), k = chiFabricHash( vec3( c, 9.1 ) );
  f -= ( vec2( h, k ) - 0.5 ) * 0.35;
  float r = length( f ), a = atan( f.y, f.x ) + h * 6.2831853;
  float edge = size * ( 0.62 + 0.38 * abs( cos( a * petals * 0.5 ) ) );
  float flower = smoothstep( edge + 0.03 + ex, edge - 0.03 - ex, r );
  float eye = smoothstep( size * 0.3 + ex, size * 0.18 - ex, r );
  return clamp( flower - eye * 0.6, 0.0, 1.0 );
}
`;

/** Does a material's finery carry a lace trim (human-finery.js: kind 2, plus 16 a way it runs)? */
export function hasLace(material) {
  const bands = material?.userData?.chiFinery?.bands;
  return Array.isArray(bands) && bands.some((b) => Array.isArray(b) && b[2] >= 0.5 && ((Math.round(b[2]) % 16) === 2) && b[1] > 0);
}

/** Give one fabric-patched material the filtered lace. Returns true when its hook was added. */
export function applyFilteredLace(material) {
  if (!material || material.userData?.chiLaceEdge || !hasLace(material)) return false;
  const prior = material.onBeforeCompile;
  const priorKey = material.customProgramCacheKey();
  const state = { applied: false };
  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prior === 'function') prior(shader, renderer);
    const f = shader.fragmentShader;
    state.applied = f.includes(LACE_FOOTPRINT_AFTER) && f.includes(LACE_LINES) && f.includes(LACE_FUNCTIONS_BEFORE);
    if (!state.applied) return;
    shader.fragmentShader = f
      .replace(LACE_FUNCTIONS_BEFORE, `${LACE_FUNCTIONS}${LACE_FUNCTIONS_BEFORE}`)
      .replace(LACE_FOOTPRINT_AFTER, `${LACE_FOOTPRINT_AFTER}${LACE_FOOTPRINT}`)
      .replace(LACE_LINES, LACE_FILTERED);
  };
  material.customProgramCacheKey = () => `${priorKey}|${LACE_EDGE_KEY}`;
  material.userData.chiLaceEdge = state;
  material.needsUpdate = true;
  return true;
}

/** Every lace-trimmed garment under a dressed person (after fabric.js's clothHuman). */
export function stabiliseLace(root) {
  const done = new Set();
  root?.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (!done.has(m) && applyFilteredLace(m)) done.add(m);
  });
  return done.size;
}
