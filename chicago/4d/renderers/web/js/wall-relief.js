/**
 * wall-relief.js — the town's walls, bound as relief: T-1769's strategy A on
 * real buildings. T-1963.
 *
 * Until this module every wall in the town was a flat-shaded colour. T-1962 gave
 * the lap lines an irregular lay and the bare stock a household's weathering, and
 * its critic frames showed both were real and both were small, because a flat
 * colour has nothing in it for the eye to read at walking distance. The fabric
 * proof (`docs/RESEARCH/1835_fabric_proof.md`) built the answer on one bay and
 * one pen; this is that answer turned on for every clapboarded and log wall that
 * stands in the town. What it looked like before and after, what it costs, and
 * the critique against Glessner v4, are `docs/RESEARCH/1835_wall_relief.md`.
 *
 * ## Strategy A, as `roof-relief.js` and the proof built it
 *
 *  - **A metric UV, derived in the vertex shader from the face's own frame**:
 *    t = n x up (along the courses), b = t x n (up the wall), uv = (p.t, p.b) /
 *    span. No attribute, no UV, no vertex and no bake; the courses run level on
 *    every wall whatever the building's bearing. Exact per vertex for the reason
 *    roof-relief.js gives: every polygon is flat-shaded, so the projection is
 *    affine over a face.
 *  - **One shared relief pair per substrate**: the library's `normal_gl`, and an
 *    `orl` packed from the library's `orm` and basecolor — R = AO, G = roughness
 *    (the library's own), B = 0.5 * L / mean(L), the basecolor's linear
 *    luminance over its own mean. Metallic is 0 on wood, so B was free. That is
 *    `tools/fabric_proof_1835_maps.py`'s recipe.
 *  - **Packed at convert time, shipped GPU-compressed** (T-2588, a piece of
 *    T-2583). `tools/ktx2_sheets.py` writes the `orl` with the same recipe as
 *    `relief-pack.js`, and the normal beside it, as `.ktx2` — bottom row first,
 *    because three cannot flip a compressed texture — plus `<id>_orl.json`
 *    stating the mean roughness the shader divides by. Where this GPU takes a
 *    KTX2 (`ktx2.js`) the pair goes up as blocks, a quarter of RGBA8's bytes or
 *    less, with no decode and no canvas; anywhere it cannot (`?ktx2=0`, no
 *    block format, a file that did not arrive) the page decodes the three WebPs
 *    and packs the `orl` itself, exactly as it did before, so the worst case is
 *    the old memory and never a flat wall.
 *  - **Colour stays on the vertex.** `diffuse *= mix(1, 2 * orl.B, grain)`: the
 *    mean of 2 * orl.B is 1, so the household's finish (T-0002's jitter, T-0007's
 *    dealing, T-1962's wear) is the MEAN and the wood's figure is the variation
 *    around it.
 *  - **Roughness by ratio**: roughness = the vertex's own finish roughness *
 *    orl.G / mean(orl.G). A wall batch therefore keeps every household's gloss —
 *    whitewash 0.90 and white lead 0.60 in the same draw call — which
 *    `perVertexRoughness` could not do for a mapped material.
 *  - **Grain strength by finish**, per vertex, in a `_grain` attribute
 *    `buildings.js` writes for bound walls only: bare stock 1.0, a coat 0.3
 *    (`wall-grain.js`). A coat hides the wood's colour and keeps its relief.
 *
 * Per-material differences are UNIFORMS, never code (the proof's defect 2):
 * three caches a program by `onBeforeCompile`'s source text, so the two
 * substrates share one program and differ only in their tile and mean.
 *
 * ## What is bound, and what is not
 *
 * By `wall-grain.js`'s rule, read off the record: `wall` on the three frame
 * archetypes (clapboard, but not the three storefronts dealt vertical board) and
 * `log` on the archetypes whose logs lie down, and since T-2123 on the
 * stockade's standing pickets with the grain turned up the post (a negative
 * `_grain`, see `wall-grain.js` STANDING_LOG_ARCHETYPES). Trim, casings, sash, chinking,
 * battens and outbuilding boards are NOT bound, because the face frame grains
 * every upright face horizontally and an upright board grained across reads as
 * broken (defect 4). The library maps are bound at 1024 px; a coarse device
 * (`lowSpec`) gets them resampled to 512 px, the Light row of the proof's costs.
 *
 * `?walls=flat` leaves every wall as it was, for the before-and-after captures.
 *
 * It degrades rather than throws, as `roof-relief.js` does: a missing map is a
 * town with flat walls, which is the state this improves on, reported on the
 * same `problems` list every other asset complaint travels on.
 */

import * as THREE from 'three';
import { captureHooks, registerPatch } from './batch-material.js';
import { structureFrameGLSL, SCALARS_GLSL } from './compact-attributes.js';
import { resolveBases } from './scene-loader.js';
import { wallRelief } from './wall-grain.js';
import { packOrl } from './relief-pack.js';
import { countSheet, ktx2State, loadCompressed } from './ktx2.js';

const LIBRARY = 'textures/chicago_1835_pbr/';

/** `wall-grain.js` substrate -> the library directory that carries its face. */
const SUBSTRATES = {
  clapboard: 'walls/clapboard_board_face',
  hewn_log: 'walls/hewn_log_face',
};

/** The proof's Light row: 512 px maps and anisotropy 4 on a coarse device. */
const LIGHT_PX = 512;

/** `?walls=flat` — the town as it was before T-1963, for a comparison capture. */
export function wallReliefOff(search = globalThis.location?.search ?? '') {
  return new URLSearchParams(search).get('walls') === 'flat';
}

function image(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`wall relief map did not load — ${url}`));
    img.src = url;
  });
}

/** An image's RGBA bytes at `px` square (resampled by the canvas when it differs). */
function pixels(img, px) {
  const cv = document.createElement('canvas');
  cv.width = px;
  cv.height = px;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, px, px);
  return { canvas: cv, data: ctx.getImageData(0, 0, px, px).data };
}

/** A tiling, linear (data, never colour) texture. */
function tiled(tex, aniso) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

/**
 * The converter's pair, `{ normal, orl, meanRough }`, or null wherever the page
 * should pack its own: KTX2 off on this GPU, or either file or the statement
 * missing. A pair is all or nothing — a compressed normal over a canvas-packed
 * `orl` would be two residencies for one wall — so a half that arrived is let go.
 */
async function compressedPair(here, id) {
  if (!ktx2State.enabled) return null;
  let meanRough;
  try {
    const res = await fetch(new URL(`${id}_orl.json`, here), { cache: 'no-cache' });
    if (!res.ok) throw new Error(String(res.status));
    meanRough = Number((await res.json()).mean_roughness);
    if (!(meanRough > 0)) throw new Error('states no mean_roughness');
  } catch (err) {
    ktx2State.sheets.failed.push(`${id}_orl.json: ${err.message}`);
    return null;
  }
  const [normal, orl] = await Promise.all([
    loadCompressed(new URL(`${id}_normal_gl.ktx2`, here).href),
    loadCompressed(new URL(`${id}_orl.ktx2`, here).href)]);
  if (!normal || !orl) {
    normal?.dispose();
    orl?.dispose();
    return null;
  }
  countSheet(normal);
  countSheet(orl);
  return { normal, orl, meanRough };
}

/**
 * One substrate's pair: `{ normal, orl, tileM, meanRough }`. Exported for
 * roof-relief.js, whose riven shingle (T-3041) takes the same pair by the same recipe.
 */
export async function loadSubstrate(base, dir, lowSpec) {
  const here = new URL(`${dir}/`, base);
  const res = await fetch(new URL('material.json', here), { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${res.status} — ${new URL('material.json', here)}`);
  const sheet = await res.json();
  const tileM = Number(sheet.span_m);
  if (!(tileM > 0)) throw new Error(`${dir}: material.json states no span_m`);
  const aniso = lowSpec ? 4 : 8;
  const packed = await compressedPair(here, sheet.id);
  if (packed) {
    // ktx2.js has already dropped the top mip on the light tier: the 512 px
    // the canvas path resamples to on a coarse device, from the same file.
    return {
      id: sheet.id,
      normal: tiled(packed.normal, aniso),
      orl: tiled(packed.orl, aniso),
      tileM,
      meanRough: packed.meanRough,
      px: packed.normal.image.width,
      ktx2: true,
    };
  }
  const [nrm, orm, col] = await Promise.all([
    image(new URL(`${sheet.id}_normal_gl.webp`, here).href),
    image(new URL(`${sheet.id}_orm.webp`, here).href),
    image(new URL(`${sheet.id}_basecolor.webp`, here).href)]);
  const px = lowSpec ? Math.min(LIGHT_PX, orm.naturalWidth) : orm.naturalWidth;

  // The albedo ratio: linear luminance over its own mean, halved so a texel
  // can carry up to twice the mean, packed bottom row first so it lies the
  // way the flipY'd normal beside it does (relief-pack.js, T-2300).
  const { data: orl, meanRough } = packOrl(pixels(orm, px).data, pixels(col, px).data, px);
  const orlTex = new THREE.DataTexture(orl, px, px, THREE.RGBAFormat);
  orlTex.generateMipmaps = true;
  orlTex.minFilter = THREE.LinearMipmapLinearFilter;
  orlTex.magFilter = THREE.LinearFilter;
  const normal = px === nrm.naturalWidth
    ? new THREE.Texture(nrm)
    : new THREE.CanvasTexture(pixels(nrm, px).canvas);
  countSheet(normal);
  countSheet(orlTex);
  return {
    id: sheet.id,
    normal: tiled(normal, aniso),
    orl: tiled(orlTex, aniso),
    tileM,
    meanRough,
    px,
    ktx2: false,
  };
}

// T-4868. The metric relief supplies all three map coordinates itself. On
// quarter-turned stock reuse the ordinary UV pair for distances in metres
// to either edge of an upright facet. Leave tips, decks and field rails alone.
// Work on the normalized batch copy, never on the GLB. The two triangles of
// each flat face span its full width even after the web export reorders them.
// The signed grain byte has hundredths from -1.28 to 1.27. Reserve the
// next step below bare upright wood for these faces only. Decode it to
// the same -1 before shading. This keeps real UVs on other materials inert.
const PICKET_GRAIN = -1.01;
export function stockadeCoordinates(geo, sidecar, role, grains) {
  if (role !== 'log' || sidecar?.archetype !== 'palisade'
      || sidecar.attributes?.wall_kind?.value !== 'picket_stockade'
      || !['1812', '1835'].includes(String(sidecar.scene))) return;
  const p = geo.getAttribute('position'), n = geo.getAttribute('normal');
  const uv = geo.getAttribute('uv');
  const index = geo.getIndex().array;
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i], b = index[i + 1], c = index[i + 2];
    if (Math.abs(n.getY(a)) > 0.01) continue;
    const tx = -n.getZ(a), tz = n.getX(a);
    const x = tx * p.getX(a) + tz * p.getZ(a);
    const y = tx * p.getX(b) + tz * p.getZ(b);
    const z = tx * p.getX(c) + tz * p.getZ(c);
    const lo = Math.min(x, y, z), hi = Math.max(x, y, z);
    if (hi - lo < 0.015 || hi - lo > 0.32) continue;
    grains[a] = grains[b] = grains[c] = PICKET_GRAIN;
    uv.setXY(a, x - lo, hi - x);
    uv.setXY(b, y - lo, hi - y);
    uv.setXY(c, z - lo, hi - z);
  }
}

// Reconstructed weathering on the standing pickets. A different cut from
// the already loaded hewn-log sheet per facet, stable in the local frame.
// Keep the existing unsplashed batch shared with the wharf and bridge deck.
const PICKET_VERTEX = /* glsl */`
    vPicket = vec4(0.0);
    if (chiWallGrainV < ${PICKET_GRAIN + 0.005}) {
      chiWallGrainV = -1.0;
      vec2 centre = chiWallLocal.xz - chiWallT.xz * (uv.x - uv.y) * 0.5;
      float cut = sin(dot(centre, vec2(13.74, 9.42)));
      chiWallUv += vec2(0.47, 0.31) * cut;
      vPicket = vec4(uv, chiWallLocal.y, cut);
    }
`;

const PICKET_FINISH = /* glsl */`
  if (vPicket.x + vPicket.y > 0.0) {
    float rangeM = length(vViewPosition);
    float grain = clamp(boardGrain - 1.0, -0.35, 0.35);
    float stain = 1.0 - smoothstep(0.03, 0.48 + vPicket.w * 0.12 - grain * 0.52, vPicket.z);
    float foot = 1.0 - smoothstep(0.0, 0.12, vPicket.z);
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.50, 0.39, 0.30), stain) * (1.0 - 0.39 * foot);
    if (rangeM < 14.0) {
      float nearWood = 1.0 - smoothstep(5.0, 14.0, rangeM);
      float edge = min(vPicket.x, vPicket.y);
      float turn = 1.0 - smoothstep(0.0, 0.010 + 0.007 * grain, edge);
      vec3 across = cross(normal, viewMatrix[1].xyz);
      normal = normalize(normal + across * sign(vPicket.x - vPicket.y) * 0.43 * nearWood * turn);
      // A short drying check follows the existing grain. Fade its fine
      // cut away first, leaving the broader wear legible down the run.
      float split = 0.0;
      if (rangeM < 5.0 && vPicket.w > -0.15) {
        float along = abs(vPicket.z - (0.38 + 1.42 * vPicket.w));
        float depth = 1.0 - smoothstep(0.0, 0.46, along);
        float offset = vPicket.x - (vPicket.x + vPicket.y) * (0.33 + 0.37 * vPicket.w);
        float d = abs(offset + grain * 0.009 - 0.011 * along);
        split = depth * (1.0 - smoothstep(0.0, 0.002 + 0.004 * depth, d))
          * (1.0 - smoothstep(2.0, 5.0, rangeM));
      }
      diffuseColor.rgb *= 1.0 + nearWood * (0.25 * turn + 0.79 * grain - 0.70 * split);
    }
  }
`;

/**
 * The vertex and fragment edits. Written once, as a constant string, so every
 * bound material compiles the same source and shares one program.
 */
function patch(material, set, splash) {
  const batchHooks = captureHooks(material);
  const prior = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prior === 'function') prior(shader, renderer);
    shader.uniforms.chiWallTileM = { value: set.tileM };
    shader.uniforms.chiWallMeanRough = { value: set.meanRough };
    // Roughness and grain arrive packed with confidence and the piece tone in
    // one four-byte attribute (T-2574, compact-attributes.js).
    shader.vertexShader = SCALARS_GLSL.declare('uniform float chiWallTileM;\n'
      + (splash ? 'varying float vWallElevation;\n' : 'varying vec4 vPicket;\n')
      + 'varying float vChiWallRough;\nvarying float vChiWallGrain;\n'
      + shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
  {
    ${structureFrameGLSL('chiWallLocal')}
    ${splash ? 'vWallElevation = chiWallLocal.y;' : ''}
    vec3 chiWallP = ( modelMatrix * vec4( chiWallLocal, 1.0 ) ).xyz;
    vec3 chiWallN = normalize( mat3( modelMatrix ) * objectNormal );
    vec3 chiWallT = cross( chiWallN, vec3( 0.0, 1.0, 0.0 ) );
    float chiWallL = length( chiWallT );
    chiWallT = chiWallL > 1e-4 ? chiWallT / chiWallL : vec3( 1.0, 0.0, 0.0 );
    vec3 chiWallB = cross( chiWallT, chiWallN );
    vec2 chiWallUv = vec2( dot( chiWallP, chiWallT ), dot( chiWallP, chiWallB ) ) / chiWallTileM;
    // A negative grain is a STANDING timber (T-2123): the grain runs up it.
    float chiWallGrainV = ${SCALARS_GLSL.grain};
    if ( chiWallGrainV < 0.0 ) chiWallUv = chiWallUv.yx;
    ${splash ? '' : PICKET_VERTEX}
    vNormalMapUv = chiWallUv;
    vRoughnessMapUv = chiWallUv;
    vAoMapUv = chiWallUv;
    vChiWallRough = ${SCALARS_GLSL.roughness};
    vChiWallGrain = abs( chiWallGrainV );
  }`,
      ));
    shader.fragmentShader = 'uniform float chiWallMeanRough;\n'
      + (splash ? 'varying float vWallElevation;\n' : 'varying vec4 vPicket;\n')
      + 'varying float vChiWallRough;\nvarying float vChiWallGrain;\n'
      + shader.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
  float boardGrain = 2.0 * texture2D( roughnessMap, vRoughnessMapUv ).b;
  diffuseColor.rgb *= mix( 1.0, boardGrain, vChiWallGrain );
  ${splash ? `
  // L350, T-4778/79. The lowest courses pick up soil, with more of
  // the bare wood showing through a wash at the foot. No new lookup.
  if (vWallElevation < 0.56) {
    float salt = clamp(1.0 - boardGrain, -0.3, 0.3);
    float damp = 1.0 - smoothstep(0.0, 0.38 + 0.54 * salt, vWallElevation);
    float foot = 1.0 - smoothstep(0.0, 0.10, vWallElevation);
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.59, 0.49, 0.39), damp)
      * (1.0 - 0.35 * foot) * (1.0 - salt * damp * (1.0 - vChiWallGrain));
  }` : ''}`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + (splash ? '' : PICKET_FINISH))
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = vChiWallRough
    * clamp( texture2D( roughnessMap, vRoughnessMapUv ).g / chiWallMeanRough, 0.0, 1.6 );`);
  };
  if (splash) {
    material.userData.earlySplash = true;
    const key = material.customProgramCacheKey();
    material.customProgramCacheKey = () => key + '|splash-v1';
  }
  registerPatch(material, batchHooks, 'metric-wall-uv-v2', { splash, tileM: set.tileM, meanRough: set.meanRough });
  material.needsUpdate = true;
}

/** One load per page per tier: the canvas packing is ~0.1 s of work a substrate. */
const cache = new Map();
/**
 * The materials already patched. A set rather than a `userData` flag, because a
 * detail replacement CLONES its source materials and `Material.copy` carries
 * `userData` and the maps across but not `onBeforeCompile` — a flag would tell
 * the clone it was patched when it is not.
 */
const patched = new WeakSet();

/**
 * T-3510: the pair a substrate was ALREADY loaded with for this page and tier, or null —
 * never a load. The 1812 crossing boats (crossings.js) wear the hewn-log face the town's
 * log walls already hold, so they add no texture to a phone; where the walls were not
 * bound (`?walls=flat`, a failed sheet) the boats fall back to their own flat colour.
 */
export async function loadedSubstrate(substrate, { assetBase = resolveBases().assetBase, lowSpec = false } = {}) {
  const pending = cache.get(`${assetBase}|${lowSpec ? 'light' : 'full'}`);
  if (!pending) return null;
  try {
    const set = (await pending).get(substrate);
    return set ? { normal: set.normal, orl: set.orl, tileM: set.tileM, meanRough: set.meanRough } : null;
  } catch {
    return null;
  }
}

/**
 * Load both substrates. Resolves to `{ problem, apply(material, sidecar) }`;
 * `apply` returns the grain to write into `_grain` for this material's vertices,
 * or `null` when the material is not a bound wall.
 */
export async function loadWallRelief({ assetBase = resolveBases().assetBase, lowSpec = false,
  off = wallReliefOff() } = {}) {
  if (off) return { problem: null, off: true, apply: () => null };
  const key = `${assetBase}|${lowSpec ? 'light' : 'full'}`;
  if (!cache.has(key)) {
    const base = new URL(LIBRARY, assetBase);
    cache.set(key, Promise.all(Object.entries(SUBSTRATES).map(async ([name, dir]) => (
      [name, await loadSubstrate(base, dir, lowSpec)]))).then((rows) => new Map(rows)));
  }
  let sets;
  try {
    sets = await cache.get(key);
  } catch (err) {
    cache.delete(key);
    return { problem: `wall relief maps not bound — ${err.message}`, apply: () => null };
  }
  return {
    problem: null,
    off: false,
    /** substrate -> `{ id, px, tileM, meanRough }`, for the record a capture writes. */
    sets: Object.fromEntries([...sets].map(([k, s]) => [k, {
      id: s.id, px: s.px, tileM: s.tileM, meanRough: Number(s.meanRough.toFixed(4)), ktx2: s.ktx2 }])),
    apply(material, sidecar) {
      const name = material?.name;
      if (name !== 'wall' && name !== 'log' && name !== 'deck') return null;
      const rule = wallRelief(sidecar)[name];
      if (!rule) return null;
      const set = sets.get(rule.substrate);
      if (!set) return null;
      if (!patched.has(material)) {
        patched.add(material);
        material.normalMap = set.normal;
        // One packed file in two slots, as the roofs bind theirs: three's AO
        // chunk reads R; the roughness and the albedo ratio are read above.
        material.roughnessMap = set.orl;
        material.aoMap = set.orl;
        patch(material, set, ['1812', '1835'].includes(String(sidecar?.scene))
          && name !== 'deck' && !rule.upright && sidecar?.id !== 'first_fort_wharf');
        material.userData = { ...(material.userData ?? {}), chiWallRelief: rule.substrate };
      }
      // The sign carries the axis, so a standing timber can share a batch,
      // a program and a map with the laid logs (the shader takes abs()).
      return rule.upright ? -rule.grain : rule.grain;
    },
  };
}
