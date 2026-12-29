// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * city-fire.js — the Great Fire burns the 1871 city on its own clock (T-3687).
 *
 * The owner, 2026-11-19: "i definitiely want a follow the chicago fire like a timeline and you
 * follow the start of the fire and you see it engulf an area and then you move to the next stop
 * and see that, through burning the north side, etc. you shoul be sure to make it seasonal time
 * of day etc", "its ok and good if we look at the main landmarks and watch them burn along with
 * the whole streetscape".
 *
 * Where and when it burned is fire-map.js's (data/fire/1871.json, from the accounts). This draws
 * it, at the fire time `set(minutes)` names, and lets that time run on (`rate` fire seconds to
 * the real second) so a stop watches the front come down its street:
 *
 *   the city's own buildings   the 1871 context city's instances (city-context.js) and every
 *                              named structure in the buildings layer: blackened, glowing at
 *                              their windows while they burn (the near kit's material is taught
 *                              to read a heat packed into each instance's colour), frame houses
 *                              brought down to a black slab with a chimney left standing,
 *                              masonry left as charred walls, a share of them fallen. Per-instance
 *                              colour and matrix only, written when a building's state moves.
 *   the fire as drawn          fort-fire.js's flames, smoke and sparks: near buildings burn at
 *                              every window and over the roof, farther ones as one flame each,
 *                              the far city in whole-block flames; columns of smoke
 *                              puffs leaning down the gale, the ground glowing under the fires.
 *   the families' goods        T-3751: the furniture heaped on the open grounds the accounts fill
 *                              (fire-goods.js), each heap a small frame fire of its own.
 *   the light                  two orange point lights on the strongest fires near the eye (the
 *                              walls, the street and faces), and a glow in the sky over the
 *                              burning district, red at night and faint by day (onDaylight).
 *
 * Nothing here is built until a fire time is first set; free walk never loads this module.
 * The traps fort-fire.js lists hold here: flames draw after smoke; value noise is fed small
 * numbers; emissives stay modest (ACES and the night's exposure whiten them, so the gain falls
 * with the eye's adaptation); the sky glow is unlit and so listens to the daylight.
 */
import { createFireLights, FILL_SKY, FILL_GROUND } from './fire-lights.js';
import * as THREE from 'three';
import { massOf, massEmitters, clearOf, boxPrisms, compositionPrisms } from './fire-mass.js';
import { resolveBases } from './scene-loader.js';
import { createFireFx, NOISE_GLSL } from './fort-fire.js';
import { createSmokeColumns, createBurntGround, frontBudget } from './fire-front.js';
import { onDaylight } from './time-of-day.js';
import { createFireMap, burnState, blownState, minutesOf, isoOf, hash01 } from './fire-map.js';
import { createFireGoods } from './fire-goods.js';
import { buildGroundMap, setFireGround, patchFireGround, KIND as GROUND_KIND } from './fire-ground.js';
import { createShellRubble } from './fire-shell-rubble.js';
import { createCollapse, collapsePlan, progressOf, classifyKit, sectionsAlong, sectionOrder, stumpOf, seedOf, STEPS, SECTION_M, MODE } from './fire-collapse.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

const CHAR = [0.075, 0.064, 0.058];   // burnt timber, as a multiplier of the paint
const SOOT = [0.036, 0.032, 0.03];   // stone and brick walls, smoked black (the owner, 2026-11-29: "blacker covered with soot")
const TREE = [0.16, 0.13, 0.1];       // a scorched tree
// T-3863: what the ruins have weathered to by the Tuesday and Wednesday after (burnState `ash`):
// a frame house's heap gone to charcoal and dark ashes (linear colour, the paint no longer shows
// through), and the stone and brick walls still smoked black, the rain having streaked them a
// little (the owner, 2026-11-29: "i would think there would be more soot and the buildings would be
// blacker covered with soot"; the photographs of the ruins show the walls blackened above every
// opening and along their broken tops, see the shell's streaks in teachNear).
const ASH = [0.05, 0.048, 0.046];
const WEATHERED = [0.055, 0.049, 0.045];
/** A colour multiplier for a burnt building of `kind` with state `st` (char and ash), per channel. */
function burntMult(kind, st, k) {
  if (kind === 'tree') return lerp(1, TREE[k], st.char);
  const mult = kind === 'frame' ? CHAR[k] : lerp(SOOT[k], WEATHERED[k], 0.85 * (st.ash ?? 0));
  return lerp(1, mult, st.char);
}
/** T-3863: 2 a shell standing whole to its eave, 1 broken off below it (seeded by the building).
 *  T-4150: the after-fire roam passes its own, smaller share (`setAfter`). */
function shellOf(rec, share = SHELL_WHOLE_SHARE) { return hash01(`${rec.key}:shell`) < share ? 2 : 1; }
/** T-3863: a frame heap's colour goes to the ashes' own grey, whatever its paint was. */
function ashOver(kind, st, c, k) { return kind === 'frame' && st.ash > 0 ? lerp(c, ASH[k], 0.8 * st.ash) : c; }
const TREE_WITH_M = 14;               // T-4149: a tree this near a named structure burns by its hour
const TREE_BARE_MIN = 12;             // T-3751: minutes after the front before a tree's leaves are gone
/** T-3869: the fire glow's light on the town at full strength (night, at the front). */
const GLOW_K = 2.2;
/** T-3863: the kit's glass a burnt-out shell leaves empty: linear luminance below [0], blue less red above [1]. */
const SHELL_OPENING = ['0.09', '-0.025'];
/** T-3863: the share of the burnt-out stone and brick blocks whose walls stood whole to the eave. */
export const SHELL_WHOLE_SHARE = 0.4;
/** T-3863: the light a sooted wall gives back, as a share of what it would (lightest run, blackest):
 *  the colour multiplier alone leaves the sky's sheen, so a black wall still read mid-grey. */
const SOOT_LIGHT = ['0.7', '0.3'];
/** T-4149: a named shell whose walls stand breaks this many minutes after its rise is done
 *  (half an hour or so after it is alight), and its walls stand to this share of their height. */
export const BROKE_MIN = Object.freeze([24, 36]);
export const SHELL_STANDS = Object.freeze([0.6, 0.86]);
/** T-3863: a named building's burnt piece carries this alpha in its batch colour, so its shader
 *  (teachNamed) knows it is sooted; any other piece keeps 1. */
export const SOOT_ALPHA = 0.999;
/**
 * T-4150: in the after-fire roam a named structure whose walls stood (fate walls_stand, roof_burns)
 * is a roofless shell, as the photographs of the days after show the Court House, the corner of
 * Washington and LaSalle and the Water Works (loc_cph_3b04890_court_house_ruins,
 * loc_cph_3b04876_washington_lasalle_ruins, loc_stereo_1s12374_water_works): no roof, nothing over
 * the eave, no floor or ledge left lying in it, and its walls broken off ragged, section by
 * section, between SHELL_NAMED_LOW of the eave and the eave itself, sloping from one to the next. A piece carries this in its
 * batch colour's alpha, below 0.5 (an opaque piece's is 1, a sooted one's SOOT_ALPHA):
 * (round(10 (ground + 50)) + 2000 round(10 eave)) / 4,000,000, exact in the float colour texture.
 */
export const SHELL_NAMED_LOW = 0.6;
export function shellAlpha(groundY, eaveM) {
  const g = Math.round(10 * (clamp(groundY, -49.9, 149.9) + 50)), e = Math.round(10 * clamp(eaveM, 1, 99));
  return (g + 2000 * e) / 4000000;
}
/** The same, read back: { ground, eave } (the shader's arithmetic), or null for an alpha that is not a shell's. */
export function shellOfAlpha(a) {
  if (!(a >= 0 && a < 0.5)) return null;
  const code = Math.floor(a * 4000000 + 0.5);
  return { ground: (code % 2000) / 10 - 50, eave: Math.floor(code / 2000) / 10 };
}
/** T-4150: a shell's section, metres along the wall, and how far down its walls may break, both in the shader. */
const SHELL_SECTION_M = 3.6;
/** T-4150: an after-fire shell's inside faces, as a share of the light they would give back (soot and shadow). */
const SHELL_INSIDE = '0.3';
const FIRE_UNIFORMS = { uFireTime: { value: 0 }, uFireGain: { value: 1 }, uFireAfter: { value: 0 } };
/**
 * T-4150: the after-fire roam breaks a wall's top as the photographs show broken masonry, not in
 * square steps a section wide: a section left higher than its neighbour slopes down to it over the
 * outer part of its width, and every top is ragged by a brick course or two. GLSL; the arithmetic
 * of a section's own top is COLLAPSE_CUT's (fire-collapse.js stumpOf, sectionOrder).
 */
const SECTION_TOP_GLSL = `
float fireSectionTop(float mode, float P, float seedB, float part, float j, float eave) {
  // T-4164: no branches (step/mix): with them, D3D's shader compiler ran out of stack on this.
  float ord = 0.04 + 0.9 * (0.66 * fract(seedB * 7.31 + part * 0.381966) + 0.34 * fract(seedB * 13.7 + part * 0.7071 + j * 0.618034));
  float jag = fract(seedB * 5.3 + part * 0.29 + j * 0.4142);
  float low = mix(0.3 + 0.55 * jag, mix(eave * (0.1 + 0.25 * jag), eave * min(1.0, 0.42 + 0.4 * fract(seedB * 3.71) + 0.24 * jag), step(2.5, mode)), step(1.5, mode));
  float broken = step(0.5, mode) * (1.0 - step(P, 0.0)) * (1.0 - step(P, ord));
  return mix(eave, low, broken);
}
float fireRag(float along, float seed) { return 0.45 * fract(sin(floor(along / 0.4) * 91.37 + seed * 173.0) * 43758.5453); }`;

/** T-3863: the named buildings' batch materials learn soot: a piece flagged by its colour's alpha
 *  (SOOT_ALPHA) loses the sky's sheen too, as the near kit's shells do. T-4150: and a piece flagged
 *  a shell (shellAlpha) is cut to its walls, broken off ragged, with nothing over them. */
/** T-4150: the shell's GLSL (teachNamed): its varyings, the batch colour's alpha read as a shell
 *  (shellAlpha) after the colour, its world place and normal, and the cut to its broken walls. */
const SHELL_VARY = 'varying float vFireShell;\nvarying float vFireShellBase;\nvarying float vFireShellEave;\nvarying vec3 vFireShellW;\nvarying vec3 vFireShellN;';
const SHELL_COLOR_VERTEX = `#include <color_vertex>
        vFireShell = 0.0; vFireShellBase = 0.0; vFireShellEave = 0.0;
        #ifdef USE_BATCHING_COLOR
        {
          float fsA = getBatchingColor( getIndirectIndex( gl_DrawID ) ).a;
          if (fsA < 0.5) {
            float fsCode = floor(fsA * 4000000.0 + 0.5);
            vFireShell = 1.0; vFireShellBase = mod(fsCode, 2000.0) / 10.0 - 50.0; vFireShellEave = floor(fsCode / 2000.0) / 10.0;
            vColor.a = ${SOOT_ALPHA.toFixed(4)};
          }
        }
        #endif`;
const SHELL_PROJECT_VERTEX = `#include <project_vertex>
        {
          #ifdef USE_BATCHING
            mat4 fsM = modelMatrix * batchingMatrix;
          #else
            mat4 fsM = modelMatrix;
          #endif
          vFireShellW = (fsM * vec4(transformed, 1.0)).xyz;
          vFireShellN = normalize(mat3(fsM) * normal);
        }`;
const SHELL_CUT_FRAGMENT = `#include <clipping_planes_fragment>
        if (vFireShell > 0.5) {
          float fsH = vFireShellW.y - vFireShellBase;
          // The roof and all over the eave (cupolas, towers, domes) gone; no floor or ledge left lying.
          if (fsH > vFireShellEave + 0.25) discard;
          if (vFireShellN.y > 0.6 && fsH > 1.2) discard;
          // The walls broken off ragged, a section at a time.
          // Along whichever way the wall runs (x + z), a height a section, sloping down into a lower neighbour.
          float fsS = (vFireShellW.x + vFireShellW.z) / ${SHELL_SECTION_M.toFixed(1)}, fsJ = floor(fsS), fsU = fsS - fsJ;
          float fsHere = min(1.0, ${SHELL_NAMED_LOW.toFixed(2)} + ${(1.25 * (1 - SHELL_NAMED_LOW)).toFixed(3)} * fract(sin(fsJ * 12.9898 + vFireShellBase * 3.7) * 43758.5453));
          float fsNbJ = fsU < 0.5 ? fsJ - 1.0 : fsJ + 1.0;
          float fsNb = min(1.0, ${SHELL_NAMED_LOW.toFixed(2)} + ${(1.25 * (1 - SHELL_NAMED_LOW)).toFixed(3)} * fract(sin(fsNbJ * 12.9898 + vFireShellBase * 3.7) * 43758.5453));
          float fsTop = vFireShellEave * mix(min(fsHere, fsNb), fsHere, smoothstep(0.0, 0.45, min(fsU, 1.0 - fsU)));
          if (min(fsHere, fsNb) < 0.999) fsTop -= 0.45 * fract(sin(floor((vFireShellW.x + vFireShellW.z) / 0.4) * 91.37 + vFireShellBase * 17.0) * 43758.5453);
          if (fsH > fsTop) discard;
        }`;
const patchedNamed = new WeakSet();
function teachNamed(material) {
  if (!material || patchedNamed.has(material) || material.isShaderMaterial) return;
  patchedNamed.add(material);
  const prior = material.onBeforeCompile;
  material.onBeforeCompile = function cityFireNamed(shader, renderer) {
    if (typeof prior === 'function') prior.call(this, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${SHELL_VARY}`)
      .replace('#include <color_vertex>', SHELL_COLOR_VERTEX)
      .replace('#include <project_vertex>', SHELL_PROJECT_VERTEX);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${SHELL_VARY}`)
      .replace('#include <clipping_planes_fragment>', SHELL_CUT_FRAGMENT)
      // three defines USE_BATCHING_COLOR in the vertex shader only; the fragment shader of a batch
      // with colours knows them by USE_COLOR_ALPHA (WebGLProgram's prefixFragment). Behind the
      // first, this line never compiled in, and a burnt named building kept the sky's sheen at every
      // distance (the owner, 2026-12-11: "the buildings were unburnt for a period of time").
      .replace('#include <opaque_fragment>', `#ifdef USE_COLOR_ALPHA
        if (vColor.a < ${(1 + SOOT_ALPHA) / 2}) { outgoingLight *= ${SOOT_LIGHT[1]}; diffuseColor.a = 1.0; }
        // T-4150: inside a shell, its walls' own soot and shadow.
        if (vFireShell > 0.5 && !gl_FrontFacing) outgoingLight *= ${SHELL_INSIDE};
      #endif
      #include <opaque_fragment>`);
  };
  const priorKey = typeof material.customProgramCacheKey === 'function' ? material.customProgramCacheKey.bind(material) : () => '';
  material.customProgramCacheKey = () => `${priorKey()}|city-fire-named-v4`;
  material.needsUpdate = true;
}

/** T-4171 (PR 2855's leftover: "burnt shells still cast a whole building's shadow"): the named
 *  batches' shadow pass (buildings.js depthFor) reads the same shell flag from the batch colour's
 *  alpha and makes the same cut, so a roofless shell throws only its broken walls' shadow. The
 *  depth shader has no colour chunk, so the flag is read where the place is. */
const SHELL_DEPTH_VERTEX = `#include <project_vertex>
        vFireShell = 0.0; vFireShellBase = 0.0; vFireShellEave = 0.0;
        #ifdef USE_BATCHING_COLOR
        {
          float fsA = getBatchingColor( getIndirectIndex( gl_DrawID ) ).a;
          if (fsA < 0.5) {
            float fsCode = floor(fsA * 4000000.0 + 0.5);
            vFireShell = 1.0; vFireShellBase = mod(fsCode, 2000.0) / 10.0 - 50.0; vFireShellEave = floor(fsCode / 2000.0) / 10.0;
          }
        }
        #endif
        {
          #ifdef USE_BATCHING
            mat4 fsM = modelMatrix * batchingMatrix;
          #else
            mat4 fsM = modelMatrix;
          #endif
          vFireShellW = (fsM * vec4(transformed, 1.0)).xyz;
          vFireShellN = normalize(mat3(fsM) * normal);
        }`;
function teachNamedDepth(material) {
  if (!material || patchedNamed.has(material)) return;
  patchedNamed.add(material);
  const prior = material.onBeforeCompile;
  material.onBeforeCompile = function cityFireNamedDepth(shader, renderer) {
    if (typeof prior === 'function') prior.call(this, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${SHELL_VARY}`)
      .replace('#include <project_vertex>', SHELL_DEPTH_VERTEX);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${SHELL_VARY}`)
      .replace('#include <clipping_planes_fragment>', SHELL_CUT_FRAGMENT);
  };
  const priorKey = typeof material.customProgramCacheKey === 'function' ? material.customProgramCacheKey.bind(material) : () => '';
  material.customProgramCacheKey = () => `${priorKey()}|city-fire-named-depth-v1`;
  material.needsUpdate = true;
}

/** How much each detail tier draws. A phone keeps the whole fire, in fewer, larger pieces. */
export function cityFireBudget(tier = 'full') {
  return tier === 'light'
    ? { flames: 150, smoke: 150, sparks: 110, octaves: 3, spacing: 1.4, nearR: 130, midR: 560, perBuilding: 7, chimneys: 260, chimneyR: 260, cell: 160, layers: 2, halo: false }
    : tier === 'balanced'
      ? { flames: 320, smoke: 260, sparks: 200, octaves: 4, spacing: 1.15, nearR: 190, midR: 760, perBuilding: 12, chimneys: 600, chimneyR: 420, cell: 130, layers: 3, halo: true }
      : { flames: 480, smoke: 360, sparks: 300, octaves: 4, spacing: 1, nearR: 250, midR: 950, perBuilding: 18, chimneys: 1100, chimneyR: 560, cell: 110, layers: 3, halo: true };
}

/**
 * T-3891: what a near kit instance packs for its collapse, read in both its colour pass and its
 * shadow: g's whole part = mode + 4 open + 8 roof gone + 16 progress (fire-collapse.js MODE,
 * STEPS), b's = its eave in metres. A fragment's part (aFirePart: 1..4 the walls, 5 the roof and
 * what stands over the eave, 6 a chimney) and its place on the instance in metres say which
 * section it is in; a section whose place in the fall (sectionOrder) is passed stands only to its
 * ragged stump (stumpOf). The same arithmetic is fire-collapse.js's, which draws what fell.
 */
const COLLAPSE_VARYINGS = 'varying float vFireG;\nvarying float vFireEave;\nvarying float vFirePart;\nvarying vec3 vFireLocal;\nvarying float vFireSeedB;\nvarying float vFireDetail;';
const COLLAPSE_VERTEX = `
        vFireG = 0.0; vFireEave = 0.0; vFirePart = aFirePart; vFireLocal = position; vFireSeedB = 0.0; vFireDetail = 0.0;
        #ifdef USE_INSTANCING_COLOR
          vFireG = floor(instanceColor.g * 0.5); vFireEave = floor(instanceColor.b * 0.5);
        #endif
        #ifdef USE_INSTANCING
          vFireLocal = position * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          vFireSeedB = fract(instanceMatrix[3].x * 0.0173 + instanceMatrix[3].z * 0.0071);
        #endif`;
const COLLAPSE_CUT = `{
          // The packed word rounded first: interpolated, 652.0 can arrive as 651.9999 and flip every bit.
          float fgG = floor(vFireG + 0.5);
          float fgMode = mod(fgG, 4.0), fgRoof = mod(floor(fgG / 8.0), 2.0), fgP = floor(fgG / 16.0) / ${STEPS}.0;
          float fgPart = floor(vFirePart + 0.5);
          // T-3869: a detail front (vFireDetail) loses what stands over its eave with its stand-in's roof.
          if (fgRoof > 0.5 && (fgPart > 4.5 || ((fgPart < 0.5 || vFireDetail > 0.5) && vFireLocal.y > vFireEave + 0.02))) discard;
          if (fgPart > 0.5 && fgPart < 4.5 && fgMode > 0.5 && fgP > 0.0) {
            float fgAlong = fgPart < 2.5 ? vFireLocal.z : vFireLocal.x;
            float fgJ = floor((fgAlong + 64.0) / ${SECTION_M});
            float fgOrd = 0.04 + 0.9 * (0.66 * fract(vFireSeedB * 7.31 + fgPart * 0.381966) + 0.34 * fract(vFireSeedB * 13.7 + fgPart * 0.7071 + fgJ * 0.618034));
            if (fgOrd < fgP) {
              float fgJag = fract(vFireSeedB * 5.3 + fgPart * 0.29 + fgJ * 0.4142);
              float fgStump = fgMode < 1.5 ? 0.3 + 0.55 * fgJag : fgMode < 2.5 ? vFireEave * (0.1 + 0.25 * fgJag)
                : vFireEave * min(1.0, 0.42 + 0.4 * fract(vFireSeedB * 3.71) + 0.24 * fgJag);
              if (vFireLocal.y > fgStump) discard;
            }
          }
        }`;
/** The near kit material learns the heat packed in each instance's colour (see `pack`). */
const patched = new WeakSet();
/** T-4164: the near materials taught, so a change of roam (setAfter) can rebuild their programs. */
const nearTaught = new Set();
function teachNear(material, track = true) {
  if (!material || patched.has(material)) return;
  patched.add(material);
  if (track) nearTaught.add(material);
  const prior = material.onBeforeCompile;
  material.onBeforeCompile = function cityFireNear(shader, renderer) {
    if (typeof prior === 'function') prior.call(this, shader, renderer);
    shader.uniforms.uFireTime = FIRE_UNIFORMS.uFireTime;
    shader.uniforms.uFireGain = FIRE_UNIFORMS.uFireGain;
    shader.uniforms.uFireAfter = FIRE_UNIFORMS.uFireAfter;
    // T-4164: the after-fire roam's broken tops are their own program (see FIRE_AFTER below).
    if (FIRE_UNIFORMS.uFireAfter.value > 0.5) shader.fragmentShader = '#define FIRE_AFTER\n' + shader.fragmentShader;
    shader.vertexShader = 'attribute float aFirePart;\nattribute vec3 aFireDetail;\n' + shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying float vFireHeat;\nvarying float vFireSeed;\nvarying float vFireY;
        ${COLLAPSE_VARYINGS}`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        vFireHeat = 0.0; vFireSeed = 0.0; vFireY = position.y;
        ${COLLAPSE_VERTEX}
        #ifdef USE_INSTANCING_COLOR
          { float hq = floor(vColor.r * 0.5); vFireHeat = hq / 15.0; vColor.r -= hq * 2.0; }
          vColor.g -= vFireG * 2.0; vColor.b -= vFireEave * 2.0;
        #elif defined( USE_COLOR )
          // T-3869: a detail front's fire rides in its vertex colour in steps of 4 (its paint runs
          // past 1 under the atlas match, never to 4): heat in red, its stand-in's collapse word in
          // green, its eave in blue; and where it stands on its stand-in, per vertex (aFireDetail:
          // the wall it fronts x 1000 + its place along that wall + 128, its height over the
          // stand-in's foot, the stand-in's seed), so the cut is the stand-in's, section by section.
          { float hq = floor(vColor.r * 0.25); vFireHeat = hq / 15.0; vColor.r -= hq * 4.0; }
          { float gq = floor(vColor.g * 0.25); vColor.g -= gq * 4.0; vFireG = gq; }
          { float eq = floor(vColor.b * 0.25); vColor.b -= eq * 4.0; vFireEave = eq; }
          if (aFireDetail.x > 0.5) {
            float fdPart = floor((aFireDetail.x + 0.5) / 1000.0), fdAlong = aFireDetail.x - fdPart * 1000.0 - 128.0;
            vFirePart = fdPart; vFireDetail = 1.0; vFireSeedB = aFireDetail.z;
            vFireLocal = fdPart < 2.5 ? vec3(0.0, aFireDetail.y, fdAlong) : vec3(fdAlong, aFireDetail.y, 0.0);
          }
        #endif
        #ifdef USE_INSTANCING
          vFireSeed = vFireSeedB * 6.2831;
        #else
          vFireSeed = fract(position.x * 0.0173 + position.z * 0.0071) * 6.2831;
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uFireTime;\nuniform float uFireGain;\nuniform float uFireAfter;\nvarying float vFireHeat;\nvarying float vFireSeed;\nvarying float vFireY;\n#ifdef FIRE_AFTER\n${SECTION_TOP_GLSL}\n#endif
        ${COLLAPSE_VARYINGS}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float fireSootLight = 1.0;
        // T-3863: a stone or brick block burnt out is a shell (the 1871 photographs: the Court
        // House, the Tribune, the Post Office): no roof, the openings empty to the sky, and,
        // unless it stood whole, the walls broken off below the eave. T-3891: and while it burns,
        // its roof falls in and its walls come down section by section (COLLAPSE_CUT).
        if (vFireG > 0.5) {
          #ifdef USE_MAP
            // The glass: dark and cool (the brick and stone round it are warm).
            float shellOpen = step(dot(sampledDiffuseColor.rgb, vec3(0.3, 0.59, 0.11)), ${SHELL_OPENING[0]})
              * step(${SHELL_OPENING[1]}, sampledDiffuseColor.b - sampledDiffuseColor.r);
          #else
            float shellOpen = 0.0;
          #endif
          if (shellOpen > 0.5 && mod(floor(floor(vFireG + 0.5) / 4.0), 2.0) > 0.5) discard;
          ${COLLAPSE_CUT}
          // T-4150: after the fire, the broken tops slope and rag (SECTION_TOP_GLSL). T-4164: compiled
          // only into the after-fire roam's own program (FIRE_AFTER): on the fire night its HLSL blew
          // the GPU process's stack on the UHD 630 PC (D3D11, STATUS_STACK_OVERFLOW, every context
          // lost), though a uniform kept it off; and it discards once, at the end.
          #ifdef FIRE_AFTER
          {
            // Walls told apart (aFirePart 1-4) break along their own run; a kit whose walls are not
            // (no aFirePart, far detail off) breaks along x + z by the same stumps, never to its eave,
            // so its lid goes with its roof. T-4164: one pair of section tops for both, no nesting.
            float faPart = floor(vFirePart + 0.5);
            float faG = floor(vFireG + 0.5);
            float faMode = mod(faG, 4.0), faP = floor(faG / 16.0) / ${STEPS}.0;
            float faWalls = step(0.5, faPart) * step(faPart, 4.5);
            float faKit = (1.0 - step(0.5, faPart)) * (1.0 - step(0.5, vFireDetail)) * step(0.5, mod(floor(faG / 8.0), 2.0)) * step(0.5, faMode) * (1.0 - step(faP, 0.0));
            float faAlong = faWalls > 0.5 ? (faPart < 2.5 ? vFireLocal.z : vFireLocal.x) : vFireLocal.x + vFireLocal.z;
            float faS = (faAlong + mix(128.0, 64.0, faWalls)) / ${SECTION_M}, faJ = floor(faS), faU = faS - faJ;
            float faSec = mix(9.0, faPart, faWalls), faCap = mix(0.92 * vFireEave, 1.0e6, faWalls);
            float faHere = min(fireSectionTop(faMode, faP, vFireSeedB, faSec, faJ, vFireEave), faCap);
            float faNb = min(fireSectionTop(faMode, faP, vFireSeedB, faSec, faJ + (faU < 0.5 ? -1.0 : 1.0), vFireEave), faCap);
            float faLow = min(faHere, faNb);
            float faOn = faKit + faWalls * (1.0 - step(vFireEave - 0.01, faLow));
            float faCut = mix(faLow, faHere, smoothstep(0.0, 0.45, min(faU, 1.0 - faU))) - fireRag(faAlong, vFireSeedB);
            if (faOn > 0.5 && vFireLocal.y > faCut) discard;
          }
          #endif
          // The soot (the owner, 2026-11-29): on a burnt-out shell (its openings empty), black
          // tongues up the wall in narrow runs, heavier toward the broken top, where the flames came
          // out of the openings and over the cornice; between the runs a little of the wall's own
          // colour shows (the instance colour is the soot's mean, so the runs swing either side of it).
          if (mod(floor(floor(vFireG + 0.5) / 4.0), 2.0) > 0.5) {
            float sootRun = fract(sin(floor((vFireLocal.x + vFireLocal.z) / 0.55) * 78.233 + vFireSeed * 3.1) * 24634.6345);
            float sootTop = smoothstep(0.3, 0.95, vFireLocal.y / max(vFireEave, 1.0));
            float sootK = clamp(0.35 + 0.45 * sootRun * sootRun + 0.5 * sootTop, 0.0, 1.0);
            diffuseColor.rgb *= mix(2.4, 0.45, sootK);
            // Soot is matte: the sky's sheen off the wall goes with it (see SOOT_LIGHT).
            fireSootLight = mix(${SOOT_LIGHT[0]}, ${SOOT_LIGHT[1]}, sootK);
            // T-4150: the shell's inside (drawn in the after-fire roam, setAfter): sooted and in its own shadow.
            if (!gl_FrontFacing) fireSootLight *= ${SHELL_INSIDE};
          }
        }
        if (vFireHeat > 0.001) {
          #ifdef USE_MAP
            float fireTex = dot(sampledDiffuseColor.rgb, vec3(0.3, 0.59, 0.11));
          #else
            float fireTex = 0.5;
          #endif
          // The openings (the kit's darkest texels, read in linear light) blaze; the wall
          // between them barely glows (its own lit face is the point lights' work).
          float fireWin = smoothstep(0.02, 0.004, fireTex);
          float fireFl = 0.72 + 0.28 * sin(uFireTime * 7.0 + vFireSeed + vFireY * 2.1) * sin(uFireTime * 2.9 + vFireSeed * 1.7);
          totalEmissiveRadiance += vec3(1.0, 0.3, 0.06) * vFireHeat * (0.02 + 0.45 * fireWin) * fireFl * uFireGain;
        }`)
      .replace('#include <opaque_fragment>', 'outgoingLight *= fireSootLight;\n#include <opaque_fragment>');
  };
  const priorKey = typeof material.customProgramCacheKey === 'function' ? material.customProgramCacheKey.bind(material) : () => '';
  material.customProgramCacheKey = () => `${priorKey()}|city-fire-near-v10${FIRE_UNIFORMS.uFireAfter.value > 0.5 ? '|after' : ''}`;
  // A kit the fire has not classified (or a tree) reads part 0: nothing of it is cut; T-3869: and
  // anything not a detail front reads no place on a stand-in.
  material.defaultAttributeValues = { ...(material.defaultAttributeValues ?? {}), aFirePart: [0], aFireDetail: [0, 0, 0] };
  material.needsUpdate = true;
}
/**
 * The two street materials whose first burning draws blocked for seconds
 * on the UHD 630. Return only recipes for copies. No geometry readback,
 * changed colours or new near groups during a daylight visit.
 */
export function fireStreetVariants(city) {
  const changes = new Map();
  city?.group?.traverse(o => {
    const m = o.material;
    if (!m || Array.isArray(m) || changes.has(m)) return;
    const tier = o.userData?.contextTier;
    if (tier === 'near' && o.isInstancedMesh && o.instanceColor && Array.isArray(o.userData.rows)) {
      changes.set(m, { change: copy => teachNear(copy, false), objects: [o] });
    } else if (tier === 'far' && o.isMesh && /^landmark(s|-openings):/.test(o.name) && Array.isArray(o.userData.ranges)) {
      changes.set(m, { change: copy => patchFireGround(copy, GROUND_KIND.ruin), objects: [o] });
    }
  });
  return changes;
}

/** T-3891: the near kit's shadow follows its fallen roof and walls (the depth pass reads the same cut). */
function teachDepth(material) {
  if (!material || patched.has(material)) return;
  patched.add(material);
  const prior = material.onBeforeCompile;
  material.onBeforeCompile = function cityFireDepth(shader, renderer) {
    if (typeof prior === 'function') prior.call(this, shader, renderer);
    shader.vertexShader = 'attribute float aFirePart;\n' + shader.vertexShader
      .replace('#include <common>', `#include <common>\n${COLLAPSE_VARYINGS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${COLLAPSE_VERTEX}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${COLLAPSE_VARYINGS}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif (vFireG > 0.5) { ${COLLAPSE_CUT} }`);
  };
  const priorKey = typeof material.customProgramCacheKey === 'function' ? material.customProgramCacheKey.bind(material) : () => '';
  material.customProgramCacheKey = () => `${priorKey()}|city-fire-depth-v2`;
  material.defaultAttributeValues = { ...(material.defaultAttributeValues ?? {}), aFirePart: [0] };
  material.needsUpdate = true;
}

/**
 * T-4631: how high over the ground the smoke's pall hangs (m), never less than this over the eye
 * (a pall is the sky's, drawn on the sky's own sphere: the eye is always under it), how far down
 * the gale it reaches (m, to 1/e) and how much of the night key the fire takes beside it.
 * Reconstructed (L-1871-fire-look-4631).
 */
/** T-4631: the ground alight is banked up by this many metres a side (one broad column of smoke over each). */
export const BANK_M = 240;
/** T-4631: the embers a burnt lot keeps in its ash while its ruin still smokes, of a lot's full bed of them. */
export const SMOULDER = 0.42;
/** T-4631: the colours of the light the lit smoke sends down (from over, from under). */
export { FILL_SKY, FILL_GROUND };
export const PALL = Object.freeze({ height: 420, over: 110, reach: 6500, keyTake: 0.92, keyAt: 0.45, fill: 1.1, haze: 4 });
/** The pall's shape under `octaves` of noise: what the sky's shader and the test read. */
export const PALL_GLSL = /* glsl */`
  // The smoke over a place q metres from the fire's middle (x east, z south), the gale blowing
  // toward w: nothing up the wind of the fire, a bank over it as wide as the burning ground
  // (r), spreading and thinning down the wind. 0..1.
  float pallCover(vec2 q, vec2 w, float r) {
    float along = dot(q, w), across = dot(q, vec2(-w.y, w.x));
    float wide = r * 1.5 + 250.0 + 0.38 * max(along, 0.0);
    float body = exp(-across * across / (2.0 * wide * wide));
    return body * smoothstep(-1.6 * r, 0.25 * r, along) * exp(-max(along - r, 0.0) / ${PALL.reach.toFixed(1)});
  }
`;

/**
 * The sky over the burning district: its glow, and (T-4631) the smoke's pall rolling down the
 * gale over it, dark, lit from below by the fire. Unlit, so it follows the daylight.
 *
 * The walkthrough of 2026-12-24: "from the air the fire sky is a flat orange band that ends in a
 * hard straight line above a dark city", "smoke ... from the air reads as flat streaks". The band
 * was the glow alone, one colour to the horizon; the line was where the far ground met it. Now the
 * glow is broken by the pall's banks; the glow itself falls away under the horizon as smoke
 * between the eye and the far city does (`veil`, a second sphere drawn over the far ground, from
 * the air only: on the street the horizon is the house across the way).
 */
function makeSkyGlow(octaves = 4) {
  const uniforms = { uDir: { value: new THREE.Vector3(1, 0, 0) }, uSpread: { value: 0.5 }, uK: { value: 0 }, uAround: { value: 0 },
    // the fire's middle from the eye (x, z) and the burning ground's radius; the eye's height over the ground
    uFire: { value: new THREE.Vector3(0, 0, 400) }, uEyeUp: { value: 2 },
    uWind: { value: new THREE.Vector2(0.7, -0.7) }, uTime: { value: 0 },
    // the pall: how much of it there is (0..1), its own colour by this light, the fire's light on it
    uPall: { value: 0 }, uPallCol: { value: new THREE.Color(0.012, 0.009, 0.008) }, uPallLit: { value: 0 },
    uVeil: { value: 0 } };
  const vertexShader = /* glsl */`
      varying vec3 vDir;
      void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
  const head = /* glsl */`
      uniform vec3 uDir; uniform float uSpread; uniform float uK; uniform float uAround;
      uniform vec3 uFire; uniform float uEyeUp; uniform vec2 uWind; uniform float uTime;
      uniform float uPall; uniform vec3 uPallCol; uniform float uPallLit; uniform float uVeil;
      varying vec3 vDir;
      #define FIRE_OCTAVES ${octaves}
      ${NOISE_GLSL}
      ${PALL_GLSL}
      float glowAt(vec3 d, float up) {
        vec2 h = normalize(d.xz + vec2(1e-5)), f = normalize(uDir.xz + vec2(1e-5));
        float ang = acos(clamp(dot(h, f), -1.0, 1.0));
        float side = exp(-ang * ang / (2.0 * uSpread * uSpread));
        float low = exp(-up / 0.45);
        return uK * low * (side + uAround * 0.4) + uK * uAround * 0.2 * exp(-up / 0.7);
      }
      // From over the roofs the far city lies under the fire's smoke and dust: a haze along the
      // horizon, the same on the sky's side of it and the ground's, so the two meet in it and no
      // line is left between a lit sky and a dark city. Its colour premultiplied, and how much.
      vec4 horizonHaze(vec3 d) {
        float ah = uVeil * uPall * 0.92 * exp(-abs(d.y) / (d.y > 0.0 ? 0.045 : 0.075));
        return vec4((uPallCol + vec3(1.0, 0.32, 0.07) * glowAt(d, 0.0)) * ah, ah);
      }`;
  const mat = new THREE.ShaderMaterial({
    uniforms, vertexShader,
    fragmentShader: /* glsl */`${head}
      void main() {
        vec3 d = normalize(vDir);
        float up = max(d.y, 0.0);
        float g = glowAt(d, up) * smoothstep(-0.04, 0.03, d.y);
        float a = 0.0, n = 0.5, n2 = 0.5, cover = 0.0;
        vec2 q = vec2(0.0);
        bool smoky = uPall > 0.0 && d.y > 0.004;
        if (smoky) {
          // Where this ray meets the pall's underside, and the smoke there.
          float hp = max(${PALL.height.toFixed(1)}, uEyeUp + ${PALL.over.toFixed(1)}) - uEyeUp;
          float t = hp / d.y;
          q = d.xz * t - uFire.xy;
          cover = pallCover(q, uWind, uFire.z);
          // Its billows: rolled down the gale, big ones a few hundred metres across, torn at their edges.
          vec2 s = (d.xz * t) / 520.0 - uWind * (uTime * 0.011);
          n = ffbm(vec3(s.x, s.y, uTime * 0.006));
          n2 = fnoise(vec3(s * 3.1 + 7.3, uTime * 0.013));
          // The glow is the fire's light on the smoke and dust in the air: it rolls as they do.
          g *= 0.7 + 0.6 * n;
        }
        // The glow is lit haze between the eye and the night: it hides what is behind it as it
        // brightens (added to the sky it went past red to a pale pink, a sunset's sky).
        float ag = 1.0 - exp(-g * ${PALL.haze.toFixed(1)});
        vec3 col = vec3(1.0, 0.32, 0.07) * g;
        if (smoky) {
          float dens = smoothstep(0.34, 0.72, cover * 0.95 + (n - 0.5) * 0.85 * (0.35 + 0.65 * cover) + cover * cover * 0.25);
          // Seen low it is looked through from end to end: thicker toward the horizon, then lost in the air.
          float thick = dens * (0.72 + 0.28 * n2) * mix(1.0, 1.35, 1.0 - smoothstep(0.05, 0.4, d.y));
          a = clamp(thick * uPall, 0.0, 0.94) * (1.0 - exp(-d.y / 0.012));
          // Lit from below, most over the fire itself, its billows' hollows darker.
          float near = exp(-dot(q, q) / (2.0 * (uFire.z * 1.5 + 260.0) * (uFire.z * 1.5 + 260.0)));
          float lit = uPallLit * (0.16 + 0.84 * near) * (0.35 + 0.65 * smoothstep(0.25, 0.8, n + 0.25 * n2));
          vec3 smoke = uPallCol + vec3(1.0, 0.3, 0.06) * lit;
          col = col * (1.0 - a) + smoke * a;
        }
        vec4 hz = d.y > 0.0 ? horizonHaze(d) : vec4(0.0);   // under the horizon it is the veil's
        gl_FragColor = vec4(col * (1.0 - hz.a) + hz.rgb, 1.0 - (1.0 - ag) * (1.0 - a) * (1.0 - hz.a));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, transparent: true, depthWrite: false, depthTest: true, fog: false,
    // The glow is added to the sky; the pall covers it (premultiplied: the sky behind shows through what is left).
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  mat.name = 'city_fire_sky';
  const geo = new THREE.SphereGeometry(1, 32, 16);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'city-fire:sky'; mesh.frustumCulled = false; mesh.renderOrder = -1; mesh.visible = false;
  // The glow carried down over the far ground, from the air: the same uniforms, no depth.
  const veilMat = new THREE.ShaderMaterial({
    uniforms, vertexShader,
    fragmentShader: /* glsl */`${head}
      void main() {
        vec3 d = normalize(vDir);
        if (d.y > 0.0) discard;
        gl_FragColor = horizonHaze(d);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, transparent: true, depthWrite: false, depthTest: false, fog: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  veilMat.name = 'city_fire_sky_veil';
  const veil = new THREE.Mesh(geo, veilMat);
  veil.name = 'city-fire:sky-veil'; veil.frustumCulled = false; veil.renderOrder = 4; veil.visible = false;
  mesh.userData.veil = veil;
  return mesh;
}

/**
 * The fire over a city. `context()` is the 1871 context city (city-context.js; a detail
 * change builds a new one), `buildings()` the named structures' layer (buildings.js),
 * `tier()` the detail level, `groundAt(e, n)` the ground's height.
 */
export function createCityFire({ doc, parent, context = () => null, buildings = () => null, tier = () => 'full', groundAt = () => 3.2, resting = null,
  // T-3802: a named structure's record, for its composition (where its flames may stand).
  sidecar = (id) => fetch(new URL(`sidecars/1871/${encodeURIComponent(id)}.json`, resolveBases().dataBase)).then((r) => (r.ok ? r.json() : null)) } = {}) {
  const map = createFireMap(doc);
  const group = new THREE.Group(); group.name = 'city-fire'; parent?.add?.(group);
  // The fire's lights live outside the group, which hides when the fire ends: a light leaving the
  // scene changes every lit material's program, and on a low-power PC relinking them all stood
  // the Opera House jaunt after the fire still 4.5 + 1.7 s (2026-12-07; 3.6 s with this, the rest
  // its route). Once the fire has burned its lights stay, dark, so the city's programs keep one
  // light setup from then on: three dark lights cost the UHD 630 about 3% of its frame rate.
  // A phone has them in its scene from the boot (fire-lights.js) and hands them in here.
  const own = resting ? null : new THREE.Group();
  if (own) { own.name = 'city-fire:lights'; parent?.add?.(own); }
  const treeCatch = new Map();
  const kitCache = new WeakMap();
  // T-3891: the pieces that fall (fire-collapse.js), and what is heard of them (`heard().falls`).
  let collapse = null, fallId = 0, rubble = null;
  const falls = [], eye = new THREE.Vector3(Infinity, 0, Infinity);
  // T-3917: the flash of a powder blast (fire-map.js `blastAt`), drawn for the half second after it.
  const flashes = [], blasted = [];
  const heardFall = (kind, at, size) => {
    const now = performance.now();
    falls.push({ id: ++fallId, kind, x: at.x, y: at.y, z: at.z, size, t: now });
    while (falls.length && (falls.length > 24 || now - falls[0].t > 4000)) falls.shift();
  };
  let minute = null, rate = 0, budget = cityFireBudget(tier()), budgetTier = tier();
  let fx = null, columns = null, ground = null, sky = null, lights = [], chimneys = null, goods = null, glowLight = null, fillLight = null;
  let city = null, recs = [], nearEntries = [], farEntries = [], detailEntries = [], named = [], namedLayer = null;
  let active = [], stateClock = Infinity, lastMinute = null, visual = 0;
  // T-4148: the detail tier's columns and lots (fire-front.js), and where the lots were last laid.
  let front = frontBudget('full'), lotsAt = null;
  // T-3863: the cellars still burning in the days after (setCellars), or null: none.
  let cellars = null;
  // T-4150: the ruins as the after-fire roam draws them (setAfter), or null: as the fire left them.
  let after = null;
  const nearMats = new Set(), namedMats = new Set();
  /** The share of the stone and brick blocks whose walls came down (the fire's model; the after-fire roam's own). */
  const wallsFallShare = () => after?.walls_fall_share ?? map.model.masonry?.walls_fall_share ?? 0.3;
  /** The materials the ruins are drawn with take both faces in the after-fire roam (a shell's inside
   *  shows through its openings and over its broken tops), except on `light`, which keeps its budget. */
  function sideAll() {
    const side = after && after.inside ? THREE.DoubleSide : THREE.FrontSide;
    for (const m of [...nearMats, ...namedMats]) {
      if (m.userData.cityFireSide === undefined) m.userData.cityFireSide = m.side;
      const want = after && after.inside ? side : m.userData.cityFireSide;
      if (m.side !== want) { m.side = want; m.needsUpdate = true; }
    }
  }
  function cellarSmoke(rec) {
    if (rec.cellar === undefined) rec.cellar = hash01(`${rec.key}:cellar`) < cellars.share;
    if (!rec.cellar) return 0;
    const h = rec.m / 60;
    return cellars.smoke * (1 - smooth((h - cellars.full_h) / Math.max(1, cellars.out_h - cellars.full_h)));
  }
  // T-3815: things alight that move (a stage's burning load on its wagon): each a function the
  // draw asks every frame for { flames: [{ x, y, z, w, h, heat, seed }], top, foot } (world metres).
  const alight = new Set();
  let night = 0, adapt = 1, sunNight = 1;
  const v3 = new THREE.Vector3(), cam = new THREE.Vector3(), fwd = new THREE.Vector3();
  const rnd = (() => { let s = 0x3687; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; })();
  const windWorld = new THREE.Vector3(map.wind.e, 0, -map.wind.n).normalize();

  const unDaylight = onDaylight(({ display = 1, grade }) => {
    night = 1 - clamp(display, 0, 1);
    adapt = grade?.adapt ?? 1;
    // T-4631: how far the sun is gone (0 by day, 1 by night), whatever the Moon and the eye make of the dark.
    sunNight = grade?.night ?? night;
    const g = 1 / adapt ** 0.65;
    FIRE_UNIFORMS.uFireGain.value = g;
    fx?.setGain(g); columns?.setGain(g); ground?.setGain(g);
  });

  function build() {
    if (fx) return;
    budget = cityFireBudget(budgetTier = tier());
    // The playtest of 2026-12-05 at the Court House: "no smoke or embers". An ember a street off
    // is a few centimetres at a hundred metres, under a pixel: held to two (points; no new draw).
    // T-4148: each flame several sheets of fire (and, above a phone, the light it throws).
    fx = createFireFx(group, { budget,
      softSmoke: (globalThis.__chicago4d?.streetRealism?.softSmoke ??
      (new URLSearchParams(globalThis.location?.search ?? '').get('softSmoke') === '1')),
      wind: windWorld, windMps: map.wind.mps * 0.5, sparkMinPx: 2, layers: budget.layers, halo: budget.halo });
    fx.group.name = 'city-fire:near';
    // T-4148: the smoke goes up in columns bent down the gale (they replace the plume's big
    // lit puffs, which read as round discs), and the burnt lots lie black behind the front.
    front = frontBudget(budgetTier);
    columns = createSmokeColumns(group, { budget: front, wind: windWorld });
    ground = createBurntGround(group, { budget: front });
    lotsAt = null;
    const g = 1 / adapt ** 0.65; fx.setGain(g); columns.setGain(g); ground.setGain(g);
    sky = makeSkyGlow(front.octaves); group.add(sky); group.add(sky.userData.veil);
    sky.material.uniforms.uWind.value.set(windWorld.x, windWorld.z);
    // T-3869: the burning district's glow on everything facing it (St. Paul's at half past ten
    // was barely legible on a phone): one directional light from the fire, no shadow, its
    // strength the sky glow's own near the eye (`glowNear`). Kept in the scene while the fire is.
    //
    // T-4631 (the walkthrough of 2026-12-24: "some walls ignore the firelight and stay cold blue-grey
    // beside orange neighbours"): the glow is one direction's light, so a wall turned from the fire
    // had only the night's cool key. The whole sky over a city alight is lit smoke: its light comes
    // down on every wall and roof, weaker from below (the street's own red). No shadow, kept dark in
    // the scene while the fire is, as the others are. Paler than the glow's own orange: at the glow's
    // colour a whole city under it went one flat red from the air, roofs most of all.
    const made = resting ?? createFireLights();
    if (own) own.add(made.rig);
    ({ glow: glowLight, fill: fillLight } = made);
    lights = [...made.points];
    const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
    const brick = new THREE.MeshStandardMaterial({ color: 0x3a2a22, roughness: 0.95, metalness: 0 });
    brick.name = 'city_fire_chimney';
    chimneys = new THREE.InstancedMesh(box, brick, budget.chimneys);
    chimneys.name = 'city-fire:chimneys'; chimneys.count = 0; chimneys.castShadow = false; chimneys.receiveShadow = true;
    chimneys.frustumCulled = false;
    group.add(chimneys);
    try { goods = createFireGoods({ doc, map, parent: group, groundAt, light: budgetTier === 'light' }); } catch (error) { goods = null; console.warn('[fire] goods', error); }
    collapse = createCollapse({ parent: group, fx, tier: () => budgetTier, onFall: heardFall });
    // T-4149: what fell off the broken shells, at their feet.
    rubble = createShellRubble({ parent: group, tier: () => budgetTier });
  }

  // ── the city's buildings ───────────────────────────────────────────────────────────────────
  /** T-3891: the kit's parts per vertex (fire-collapse.js classifyKit), set on its geometry once. */
  function kitParts(geometry, t) {
    const pos = geometry.getAttribute('position');
    let k = kitCache.get(pos);
    if (!k) { try { k = classifyKit(geometry, t); } catch { k = null; } kitCache.set(pos, k); }
    if (k && geometry.getAttribute('aFirePart')?.array !== k.part) geometry.setAttribute('aFirePart', new THREE.BufferAttribute(k.part, 1));
    return k;
  }
  function kindOf(r) {
    const m = String(r.row?.construction ?? r.row?.material ?? r.t?.material ?? '');
    return /brick|stone|masonry|iron/.test(m) ? 'masonry' : 'frame';
  }
  function recordOf(r, byRow) {
    if (byRow.has(r)) return byRow.get(r);
    let rec = null;
    const key = String(r.id ?? `${r.e},${r.n}`);
    const tc = map.catchAt(r.e, r.n, key);
    if (tc !== null) {
      const t = r.t ?? {};
      const ridge = r.h * ((t.eave_m ?? r.h) + (t.rise_m ?? 0)) / (t.eave_m ?? r.h);
      rec = { key, e: r.e, n: r.n, x: r.e, z: -r.n, base: r.base, h: r.h, top: r.base + ridge, w: r.w, d: r.d,
        pts: r.pts ?? null, storeys: Math.max(1, t.storeys ?? Math.round(r.h / 3.6)), area: r.w * r.d,
        kind: r.isTree ? 'tree' : kindOf(r), tc, wallsFall: hash01(`${key}:walls`) < wallsFallShare(),
        blast: r.isTree ? null : map.blastAt?.(key) ?? null, blown: false,
        st: null, code: -1, m: -1, emit: null, chimney: null };
      recs.push(rec);
    }
    byRow.set(r, rec);
    return rec;
  }
  function bindCity() {
    const c = context();
    if (c === city && (nearEntries.length || farEntries.length || !c)) return;
    city = c; recs = []; nearEntries = []; farEntries = []; detailEntries = [];
    if (!c?.group) return;
    c.makeNearGroups?.();   // T-4009: a phone makes its near houses as it walks; the fire binds them all
    const byRow = new Map();
    c.group.traverse((o) => {
      const tierName = o.userData?.contextTier;
      // T-4631 ("the burnt district is clean dark ground with neat rectangles"): the grounds the
      // landmarks stand in (the lumber yards, the depots' and works' yards) lay pale and swept
      // between their burnt buildings. They burn as the backs of the lots do: cinders and ash,
      // strewn (fire-ground.js `yard`), by the fire's own minute at each place.
      if (o.isMesh && /^grounds:/.test(o.name)) patchFireGround(o.material, GROUND_KIND.yard);
      if (tierName === 'near' && o.isInstancedMesh && o.instanceColor && Array.isArray(o.userData.rows)) {
        teachNear(o.material); teachDepth(o.customDepthMaterial); if (o.material) nearMats.add(o.material);
        // T-3891: which wall, roof or chimney each of the kit's faces is (once a kit).
        const t0 = o.userData.rows[0]?.t, kit = t0 && !t0.vegetation ? kitParts(o.geometry, t0) : null;
        o.userData.rows.forEach((r, i) => {
          const rec = recordOf(r, byRow);
          if (!rec) return;
          const en = { mesh: o, i, rec, m0: o.instanceMatrix.array.slice(i * 16, i * 16 + 16),
            c0: o.instanceColor.array.slice(i * 3, i * 3 + 3), code: -1, kit, t: r.t, P: 0, roof: false };
          rec.entry ??= en;
          nearEntries.push(en);
        });
      } else if (tierName === 'detail' && o.isMesh && Array.isArray(o.userData.ranges)) {
        // T-3869: a detail front (city-fronts.js) burns with its stand-in: the street walls round
        // the stops were drawn over their stand-ins and stood unburnt while those burned beneath.
        const pos = o.geometry.getAttribute('position'), col = o.geometry.getAttribute('color');
        if (!pos) return;
        const tinted = !!col && o.material?.vertexColors;
        if (tinted) teachNear(o.material);
        for (const range of o.userData.ranges) {
          const rec = recordOf(range.row, byRow);
          if (!rec) continue;
          const { v0, v1 } = range;
          const p0 = pos.array.slice(v0 * 3, v1 * 3 + 3);
          detailEntries.push({ mesh: o, v0, v1, rec, p0,
            c0: tinted ? col.array.slice(v0 * 3, v1 * 3 + 3) : null, sign: !tinted, code: -1 });
        }
      } else if (tierName === 'far' && o.isMesh && Array.isArray(o.userData.ranges)) {
        const index = o.geometry.index?.array, pos = o.geometry.getAttribute('position'), col = o.geometry.getAttribute('color');
        if (!index || !pos || !col) return;
        // Kevin 2026-12-11: a burnt landmark keeps the fire's black past its weathering (fire-ground.js `ruin`)
        // (T-4171: one-sided still in the after roam: drawn from both faces, a far ruin's walls showed
        // their inside as a dark band over their broken tops from the air.)
        if (/^landmark(s|-openings):/.test(o.name)) patchFireGround(o.material, GROUND_KIND.ruin);
        for (const range of o.userData.ranges) {
          const rec = recordOf(range.row, byRow);
          if (!rec) continue;
          let v0 = Infinity, v1 = -1;
          for (let k = range.first * 3, end = (range.first + range.count) * 3; k < end; k++) { const v = index[k]; if (v < v0) v0 = v; if (v > v1) v1 = v; }
          if (v1 < v0) continue;
          const y0 = new Float32Array(v1 - v0 + 1);
          for (let v = v0; v <= v1; v++) y0[v - v0] = pos.array[v * 3 + 1];
          // T-4150: which of its vertices are only its roof or lid (every triangle they make faces
          // up), for the after-fire roam's ruins. Read off the triangles' positions: a phone's normals
          // may be released once uploaded.
          const up = new Uint8Array(v1 - v0 + 1).fill(o.userData.openings ? 0 : 1), P = pos.array;   // (an opening has no lid; its near-only triangles are a range of their own over the same corners)
          for (let k = range.first * 3, end = (range.first + range.count) * 3; k < end; k += 3) {
            const a = index[k] * 3, b = index[k + 1] * 3, c = index[k + 2] * 3;
            const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
            const wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2];
            const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
            if (!(ny > 0.5 * Math.hypot(nx, ny, nz))) { up[index[k] - v0] = 0; up[index[k + 1] - v0] = 0; up[index[k + 2] - v0] = 0; }
          }
          // T-4171: a landmark's openings (their own mesh) break off where its walls do, at the walls'
          // height, and a burnt shell's openings are empty (see the after cut). Its walls keep their
          // own height: cut by its tallest part they stood over the named shell's broken walls.
          let h0 = 0; for (const y of y0) h0 = Math.max(h0, y - rec.base);
          if (!o.userData.openings) rec.farH0 = Math.max(rec.farH0 ?? 0, h0);
          farEntries.push({ mesh: o, v0, v1, rec, y0, up, c0: col.array.slice(v0 * 3, v1 * 3 + 3), code: -1, h0, opening: !!o.userData.openings, part: !!(o.userData.openings || range.near) });
        }
      }
    });
    placeDetail();
  }
  /**
   * T-3869: where each detail front stands on its stand-in, per vertex, in the stand-in's own
   * frame as the shader's cut reads it (COLLAPSE_CUT): the wall it fronts (1..4, by its face's
   * normal; a sill, cornice top or awning the front's own wall), its place along that wall and its
   * height over the stand-in's foot, and the stand-in's seed (fire-collapse.js seedOf). Only a
   * front whose stand-in has a classified kit is placed; the rest burn uncut.
   */
  function placeDetail() {
    const byMesh = new Map(), qi = new THREE.Quaternion(), v3 = new THREE.Vector3(), n3 = new THREE.Vector3();
    for (const en of detailEntries) {
      const sEn = en.rec.entry;
      if (!en.c0 || !sEn?.kit) continue;
      const geo = en.mesh.geometry, nor = geo.getAttribute('normal');
      let attr = byMesh.get(en.mesh);
      if (!attr) {
        attr = new THREE.BufferAttribute(new Float32Array(geo.getAttribute('position').count * 3), 3);
        geo.setAttribute('aFireDetail', attr); byMesh.set(en.mesh, attr);
      }
      const fr = frameOf(sEn), hw = en.rec.w / 2, hd = en.rec.d / 2, seed = seedOf(sEn.m0[12], sEn.m0[14]);
      qi.copy(fr.quat).invert();
      const n = en.v1 - en.v0 + 1, parts = new Uint8Array(n), local = new Float32Array(n * 3), count = [0, 0, 0, 0, 0];
      for (let i = 0; i < n; i++) {
        v3.set(en.p0[i * 3], en.p0[i * 3 + 1], en.p0[i * 3 + 2]).sub(fr.pos).applyQuaternion(qi);
        local[i * 3] = v3.x; local[i * 3 + 1] = v3.y; local[i * 3 + 2] = v3.z;
        if (!nor) continue;
        n3.fromBufferAttribute(nor, en.v0 + i).applyQuaternion(qi);
        if (Math.abs(n3.y) > 0.7) continue;
        parts[i] = Math.abs(n3.x) >= Math.abs(n3.z) ? (n3.x > 0 ? 1 : 2) : (n3.z > 0 ? 3 : 4);
        count[parts[i]]++;
      }
      let own = count.indexOf(Math.max(...count.slice(1)), 1);
      if (!count[own]) {
        let mx = 0, mz = 0;
        for (let i = 0; i < n; i++) { mx += local[i * 3] / n; mz += local[i * 3 + 2] / n; }
        own = Math.abs(mx) / hw >= Math.abs(mz) / hd ? (mx > 0 ? 1 : 2) : (mz > 0 ? 3 : 4);
      }
      for (let i = 0; i < n; i++) {
        const part = parts[i] || own, along = clamp(part <= 2 ? local[i * 3 + 2] : local[i * 3], -120, 860);
        attr.setXYZ(en.v0 + i, part * 1000 + along + 128, local[i * 3 + 1], seed);
      }
      en.placed = true;
    }
    for (const attr of byMesh.values()) attr.needsUpdate = true;
  }

  // T-3802: the named structures' records, fetched as the fire is first drawn (a few small
  // files), so each one's mass is ready by the time its flames are laid. Only for the named
  // structures the town has drawn (bindNamed, below, right after the fire is built): the fire's
  // own list also gives fates to a landmark and a context-city house, which have no record, and
  // asking for every entry of it stood two 404s in each visit's console (2026-12-07).
  const records = new Map();
  const structureRecord = (id) => {
    if (!sidecar) return Promise.resolve(null);
    if (!records.has(id)) records.set(id, Promise.resolve().then(() => sidecar(id)).catch(() => null));
    return records.get(id);
  };
  /** A named structure's mass from its record's composition, or null. */
  function compositionMass(id, groundY) {
    return structureRecord(id).then((sc) => {
      const prisms = compositionPrisms(sc, groundY);
      return prisms ? massOf(prisms, groundY) : null;
    }).catch(() => null);
  }
  // ── the named structures (buildings.js batches) ──────────────────────────────────────────
  function bindNamed() {
    const layer = buildings();
    if (layer === namedLayer) return;
    restoreNamed();
    namedLayer = layer; named = [];
    const byId = new Map();
    for (const batch of layer?.batches ?? []) {
      const idx = batch.userData?.batchIndex;
      if (!idx) continue;
      for (const m of [].concat(batch.material)) if (!m?.transparent) { teachNamed(m); namedMats.add(m); }
      teachNamedDepth(batch.customDepthMaterial);
      for (let i = 0; i < idx.length; i++) {
        const id = idx[i];
        if (!id || map.fateOf(id) === 'survives') continue;
        let box = null;
        try { box = batch.getBoundingBoxAt(batch.getGeometryIdAt(i), new THREE.Box3()); } catch { box = null; }
        if (!box || box.isEmpty()) continue;
        const matrix = batch.getMatrixAt(i, new THREE.Matrix4());
        box.applyMatrix4(matrix).applyMatrix4(batch.matrixWorld);
        if (!byId.has(id)) byId.set(id, []);
        // T-3863: a piece in the model's glass (its batch the panes', glass.js / night-lights.js) is
        // gone from a burnt-out shell.
        const mat = [].concat(batch.material)[0], ud = mat?.userData ?? {};
        byId.get(id).push({ batch, i, matrix, paint: batch.getColorAt(i, new THREE.Color()), box, k: -1,
          shellGone: !!(ud.glassPanes || ud.nightWindows || mat?.transparent) });
      }
    }
    for (const [id, pieces] of byId) {
      const bb = new THREE.Box3();
      for (const p of pieces) bb.union(p.box);
      const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2;
      const tc = map.catchAt(cx, -cz, id);
      if (tc === null) continue;
      const fate = map.fateOf(id) ?? 'walls_stand';
      const lo = Math.min(...pieces.map((p) => (p.box.min.y + p.box.max.y) / 2)), hi = Math.max(...pieces.map((p) => (p.box.min.y + p.box.max.y) / 2));
      for (const p of pieces) p.hfrac = hi > lo ? ((p.box.min.y + p.box.max.y) / 2 - lo) / (hi - lo) : 0.5;
      const H = bb.max.y - bb.min.y, sx = bb.max.x - bb.min.x, sz = bb.max.z - bb.min.z;
      // T-3802: the structure's own mass, so its flames stand on its roofs and walls, not on its box.
      const boxes = pieces.map((p) => ({ minX: p.box.min.x, maxX: p.box.max.x, minY: p.box.min.y, maxY: p.box.max.y, minZ: p.box.min.z, maxZ: p.box.max.z }));
      const mass = massOf(boxPrisms(boxes), bb.min.y, { smooth: true });
      const rec = { key: id, named: id, fate, e: cx, n: -cz, x: cx, z: cz, base: bb.min.y, h: mass ? mass.eave : H * 0.8, top: bb.max.y, w: sx, d: sz, mass, massFrom: mass ? 'boxes' : 'ground', boxes,
        pts: [[bb.min.x, -bb.min.z], [bb.max.x, -bb.min.z], [bb.max.x, -bb.max.z], [bb.min.x, -bb.max.z]],
        storeys: Math.max(1, Math.round((mass ? mass.eave : H * 0.8) / 4)), area: mass ? mass.area : sx * sz, kind: fate === 'collapses' ? 'frame' : 'masonry', tc,
        wallsFall: false, st: null, code: -1, m: -1, emit: null, chimney: null };
      const nbe = { id, rec, pieces, ground: Math.max(bb.min.y, groundAt(cx, -cz) - 0.3), cx, cz, H };
      named.push(nbe);
      // T-3802: where the record carries its composition (blocks and towers), the mass is those
      // parts, not the pieces' boxes; it arrives a moment later and the flames are re-laid on it.
      compositionMass(id, groundAt(cx, -cz)).then((m) => {
        if (!m || rec.mass === m) return;
        rec.mass = m; rec.massFrom = 'composition'; rec.h = m.eave; rec.area = m.area; rec.storeys = Math.max(1, Math.round(m.eave / 4)); rec.emit = null;
        // T-4150: an after-fire shell is cut to this eave, so it is posed again.
        nbe.code = -1; if (after) lastMinute = null;
      });
      recs.push(rec);
    }
  }
  const m4 = new THREE.Matrix4(), s4 = new THREE.Matrix4(), col = new THREE.Color(), v4 = new THREE.Vector4();
  /** T-3891: when a named structure's parts go: its roof (all but the collapsing), each piece of
   *  one brought down (its upper parts first), and when what fell has settled to a heap. */
  function namedPlan(nb) {
    if (nb.plan) return nb.plan;
    const rec = nb.rec, h = (s) => hash01(`${rec.key}:collapse:${s}`);
    if (rec.fate === 'collapses') {
      const p = { fall_start_min: 20, fall_min: 10, ...(map.model.frame ?? {}) };
      for (const piece of nb.pieces) piece.at = p.fall_start_min + p.fall_min * (0.05 + 0.6 * (1 - piece.hfrac) + 0.3 * hash01(`${rec.key}:${piece.i}:at`));
      return nb.plan = { roof: p.fall_start_min, heap: p.fall_start_min + p.fall_min + 0.5 };
    }
    const p = { rise_min: 9, roof_fall_min: 40, ...(map.model.masonry ?? {}) };
    const roof = p.roof_fall_min + 14 * h('roof');
    if (rec.fate !== 'walls_stand') return nb.plan = { roof, heap: Infinity, broke: Infinity, stands: 1 };
    // T-4149 (the owner's 1871 walk, 2026-12-11: Crosby's at three a whole black front; the
    // acceptance: "A building whose burning_by time has passed shows as a smoking ruin with fallen
    // pieces, not a whole black or lit volume"): a named shell whose walls stand loses its roof and
    // the top of its walls together, half an hour or so after it is alight (BROKE_MIN), the walls
    // left standing to a seeded share of their height (SHELL_STANDS), as the near kit's broken
    // shells are (fire-collapse.js MODE.brokenShell). Its pieces are whole fronts, not sections, so
    // the break is level, not ragged. Reconstructed (L-1871-collapse-3891).
    const broke = Math.min(roof, p.rise_min + BROKE_MIN[0] + (BROKE_MIN[1] - BROKE_MIN[0]) * h('broke'));
    return nb.plan = { roof: broke, heap: Infinity, broke, stands: SHELL_STANDS[0] + (SHELL_STANDS[1] - SHELL_STANDS[0]) * h('stands') };
  }
  /** A named piece seen to fall: high up it drops, at the foot it goes over away from the middle. */
  function spawnNamed(nb, p, color) {
    if (!collapse) return;
    const b = p.box, cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2, sx = b.max.x - b.min.x, sy = b.max.y - b.min.y, sz = b.max.z - b.min.z;
    if ((cx - eye.x) ** 2 + (cz - eye.z) ** 2 > collapse.budget.reach ** 2) return;
    const kind = nb.rec.kind === 'masonry' ? 'masonry' : 'frame';
    if (b.min.y > nb.ground + 1.2) {
      const t = Math.min(sy, 1.2);
      collapse.drop({ at: { x: cx, y: (b.min.y + b.max.y) / 2, z: cz }, w: sx, d: sz, h: t, floor: nb.ground + t / 2, color, kind });
      return;
    }
    // Its face toward the street goes over in panels; the rest goes down in its dust.
    const dx = cx - nb.cx, dz = cz - nb.cz, xs = Math.abs(dx) * sz >= Math.abs(dz) * sx;
    const dir = xs ? { x: Math.sign(dx) || 1, z: 0 } : { x: 0, z: Math.sign(dz) || 1 };
    const w = xs ? sz : sx, depth = xs ? sx : sz, n = clamp(Math.ceil(w / 6), 1, 3);
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n - 0.5;
      const at = xs ? { x: cx + dir.x * depth / 2, z: cz + f * w } : { x: cx + f * w, z: cz + dir.z * depth / 2 };
      collapse.wall({ foot: { x: at.x, y: b.min.y, z: at.z }, along: xs ? { x: 0, z: 1 } : { x: 1, z: 0 }, out: dir, w: w / n, h: sy,
        t: Math.min(depth, kind === 'frame' ? 0.3 : 0.6), dir: 1, color, kind, burning: nb.rec.st.heat });
    }
    if (depth > 1.5) collapse.dust({ x: cx, y: b.min.y + 0.5, z: cz }, Math.sqrt(sx * sz) / 3, { n: 3, dark: 0.3, sparks: 10 });
  }
  function poseNamed(nb, spawn = false) {
    const st = nb.rec.st, plan = namedPlan(nb), m = nb.rec.m;
    for (const p of nb.pieces) {
      const roofPiece = p.hfrac > 0.72;
      let charK = st.char;
      if (nb.rec.fate === 'roof_burns' && !roofPiece) charK *= 0.5;
      const s2 = { char: charK, ash: st.ash ?? 0 };
      if (p.paint) {
        col.setRGB(p.paint.r * burntMult(nb.rec.kind, s2, 0), p.paint.g * burntMult(nb.rec.kind, s2, 1), p.paint.b * burntMult(nb.rec.kind, s2, 2));
        // T-3869: a frame structure brought down glows dull red through its char while it smoulders.
        if (nb.rec.fate === 'collapses' && st.embers > 0.05) {
          const em = st.embers * lerp(0.3, 0.8, night);
          col.r += 0.75 * em; col.g += 0.16 * em; col.b += 0.03 * em;
        }
        // T-3863: smoked black as far as charred (a masonry piece past half charred carries the soot flag).
        // T-4150: in the after-fire roam a structure whose walls stood is cut to a roofless, broken shell (shellAlpha).
        const shell = after && nb.rec.fate !== 'collapses' && st.roof >= 0.999 && Math.max(st.heat, st.embers * 0.55) < 1 / 30;
        p.batch.setColorAt(p.i, v4.set(col.r, col.g, col.b, shell ? shellAlpha(nb.ground, (nb.rec.mass?.base ?? nb.rec.base) + nb.rec.h - nb.ground)
          : nb.rec.kind === 'masonry' && charK > 0.5 ? SOOT_ALPHA : 1));
      }
      // T-3863: burnt out and cold, its walls standing: the glass is gone from its windows.
      if (p.shellGone && nb.rec.fate !== 'collapses' && nb.rec.fate !== 'roof_burns' && st.roof >= 0.999
        && Math.max(st.heat, st.embers * 0.55) < 1 / 30) {
        if (p.k !== 'glass') { p.k = 'glass'; p.batch.setMatrixAt(p.i, m4.makeScale(0, 0, 0)); }
        continue;
      }
      // T-3891: a piece stands until it falls (seen falling where the eye is near), and a
      // (T-4150 with T-4149: after the fire only the shader's shell draws the ruin, so no piece is 'broken'.)
      // structure brought down settles, every piece, to a black heap where it stood.
      const state = nb.rec.fate === 'collapses' ? (m >= plan.heap ? 'heap' : m >= p.at ? 'gone' : 'stand')
        : roofPiece && m >= plan.roof ? 'gone' : !after && m >= plan.broke ? 'broken' : 'stand';
      if (state === p.k) continue;
      // T-4149: seen breaking, the top of a front comes down off it.
      if (spawn && state === 'broken' && p.k === 'stand' && !p.shellGone && p.box.max.y - nb.ground > 4) {
        const top = nb.ground + (p.box.max.y - nb.ground) * plan.stands;
        spawnNamed(nb, { ...p, box: { min: { x: p.box.min.x, y: top, z: p.box.min.z }, max: p.box.max } }, p.paint ? [col.r * 0.6, col.g * 0.6, col.b * 0.6] : [0.03, 0.025, 0.02]);
      }
      if (spawn && state === 'gone' && p.k === 'stand') {
        spawnNamed(nb, p, p.paint ? [col.r * 0.6, col.g * 0.6, col.b * 0.6] : [0.03, 0.025, 0.02]);
        if (roofPiece && nb.rec.fate !== 'collapses') heardFall('whoosh', { x: nb.cx, y: (p.box.min.y + p.box.max.y) / 2, z: nb.cz }, 0.8);
      }
      p.k = state;
      if (state === 'stand') { p.batch.setMatrixAt(p.i, p.matrix); continue; }
      if (state === 'gone') { p.batch.setMatrixAt(p.i, m4.makeScale(0, 0, 0)); continue; }
      // The heap: crushed onto its sills where it stood; T-4149: a broken shell, its walls broken
      // off at `stands` of their height. World metres about the foot, then into the batch's own frame.
      m4.makeTranslation(-nb.cx, -nb.ground, -nb.cz)
        .premultiply(s4.makeScale(1, state === 'broken' ? plan.stands : 0.12, 1))
        .premultiply(s4.makeTranslation(nb.cx, nb.ground, nb.cz));
      if (!p.batch.matrixWorld.equals(IDENTITY)) m4.premultiply(s4.copy(p.batch.matrixWorld).invert()).multiply(p.batch.matrixWorld);
      p.batch.setMatrixAt(p.i, m4.multiply(p.matrix));
    }
    // T-4149: a broken shell's fallen stone at its foot (fire-shell-rubble.js).
    if (rubble && nb.rec.fate === 'walls_stand') {
      const r = nb.rec;
      rubble.set(nb.id, m >= plan.broke, { x0: r.x - r.w / 2, x1: r.x + r.w / 2, z0: r.z - r.d / 2, z1: r.z + r.d / 2 }, nb.ground);
    }
  }
  function restoreNamed() {
    for (const nb of named) for (const p of nb.pieces) { p.batch.setMatrixAt(p.i, p.matrix); if (p.paint) p.batch.setColorAt(p.i, v4.set(p.paint.r, p.paint.g, p.paint.b, 1)); p.k = 'stand'; }
    rubble?.clear();
    // T-4149 (the owner's 1871 walk, 2026-12-11: St. Paul's whole beside its burnt trees, Field &
    // Leiter's block lit behind the front): the pose kept is forgotten too. Only the record's code
    // was cleared, so a fire put out and set again at the same minute (the roam opened afresh, a
    // stop's hour set twice) found the structure's own code unchanged and never posed it again:
    // every named building stood whole and unburnt until the clock moved its state.
    for (const nb of named) { nb.rec.code = -1; nb.code = -1; }
  }

  // ── the state of every building at the fire time ──────────────────────────────────────────
  function codeOf(st, rec) {
    return Math.round(clamp(Math.max(st.heat, st.embers * 0.55), 0, 1) * 15)
      + 16 * Math.round(st.char * 12) + 16 * 13 * Math.round(st.fall * 20) + 16 * 13 * 21 * Math.round(st.roof * 4)
      + 16 * 13 * 21 * 5 * Math.round((st.ash ?? 0) * 6)
      + 16 * 13 * 21 * 5 * 7 * ((rec?.cP ?? 0) * 2 + (rec?.cRoof ? 1 : 0));
  }
  // ── T-3891: the collapse ──────────────────────────────────────────────────────────────────
  /** A building's fall (fire-collapse.js collapsePlan): its roof, its walls in order, its chimney. */
  function planOf(rec) {
    return rec.cplan ??= collapsePlan(rec.kind, map.model, rec.key, { wallsFall: rec.wallsFall, shell: rec.kind === 'masonry' ? shellOf(rec, after?.shell_whole_share ?? SHELL_WHOLE_SHARE) : 2 });
  }
  /** A frame house brought down is a heap about a metre high (its kit squashed to it). */
  const heapYs = (rec) => clamp(1 / Math.max(1, rec.top - rec.base), 0.06, 0.3);
  const q4 = new THREE.Quaternion(), p4 = new THREE.Vector3(), sc4 = new THREE.Vector3(), lv = new THREE.Vector3(), ov = new THREE.Vector3(), av = new THREE.Vector3();
  /** An instance's place, turn and scale (world), once. */
  function frameOf(en) {
    if (en.frame) return en.frame;
    m4.fromArray(en.m0).decompose(p4, q4, sc4);
    const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(q4);
    return en.frame = { pos: p4.clone(), quat: q4.clone(), scale: sc4.clone(), yaw: Math.atan2(-fwd.z, fwd.x) };
  }
  /** A near building's wall sections, in metres on its own faces: { face, j, lo, hi, ord, stump }. */
  function sectionsOf(en) {
    if (en.sections) return en.sections;
    const rec = en.rec, plan = planOf(rec), seed = seedOf(en.m0[12], en.m0[14]), out = [];
    for (const face of [1, 2, 3, 4]) {
      const len = face <= 2 ? rec.d : rec.w;
      for (const s of sectionsAlong(len)) out.push({ face, ...s, ord: sectionOrder(seed, face, s.j), stump: stumpOf(plan.mode, seed, face, s.j, rec.h) });
    }
    return en.sections = out;
  }
  const near2 = (rec, R) => (rec.x - eye.x) ** 2 + (rec.z - eye.z) ** 2 < R * R;
  /** What of a near building has just fallen (its progress `P` from `en.P`, its roof): the pieces. */
  function spawnFalls(en, P, roofGone, color) {
    const rec = en.rec, plan = planOf(rec);
    if (!collapse || !near2(rec, collapse.budget.reach)) return;
    const fr = frameOf(en);
    if (roofGone && !en.roof && rec.m - plan.roof < 3) {
      collapse.roof({ at: { x: rec.x, y: rec.base + rec.h, z: rec.z }, w: rec.w, d: rec.d, yaw: fr.yaw, floor: rec.base + 0.5, color, kind: rec.kind });
      fx.sparks({ x: rec.x, y: rec.base + rec.h, z: rec.z }, Math.round(clamp(rec.area / 6, 12, 40)), { up: 9, spread: Math.min(rec.w, rec.d) * 0.5 });
    }
    if (P > en.P && plan.mode !== MODE.none && en.kit) {
      const lo = en.P / STEPS, hi = P / STEPS, rise = (en.t?.rise_m ?? 0) * rec.h / (en.t?.eave_m || rec.h), gable = en.t?.roof === 'gable';
      for (const s of sectionsOf(en)) {
        if (s.ord < lo || s.ord >= hi) continue;
        const xFace = s.face <= 2, sign = s.face % 2 === 1 ? 1 : -1, c = (s.lo + s.hi) / 2;
        lv.set(xFace ? sign * rec.w / 2 : c, 0, xFace ? c : sign * rec.d / 2).applyQuaternion(fr.quat).add(fr.pos);
        ov.set(xFace ? sign : 0, 0, xFace ? 0 : sign).applyQuaternion(fr.quat);
        av.set(xFace ? 0 : 1, 0, xFace ? 1 : 0).applyQuaternion(fr.quat);
        const top = rec.h + (!xFace && gable ? rise * Math.max(0, 1 - Math.abs(c) / (rec.w / 2)) * 0.8 : 0);
        let dir = hash01(`${rec.key}:out:${s.face}`) < 0.6 ? 1 : -1;
        if (hash01(`${rec.key}:out:${s.face}:${s.j}`) < 0.15) dir = -dir;
        collapse.wall({ foot: { x: lv.x, y: rec.base + s.stump, z: lv.z }, along: av, out: ov, w: s.hi - s.lo, h: top - s.stump,
          t: rec.kind === 'frame' ? 0.22 : 0.5, dir, color, kind: rec.kind, burning: rec.st.heat });
      }
    }
    if (rec.kind === 'frame' && P >= STEPS && en.P < STEPS) collapse.dust({ x: rec.x, y: rec.base + 0.4, z: rec.z }, Math.sqrt(rec.area) / 3, { n: 4, dark: 0.35, sparks: 16 });
  }
  /** T-3917: a building going up with powder: a flash, its smoke and dust thrown up, a shower of
   *  sparks, and the fall heard (no recording of a blast is held: the fall's own takes stand in). */
  function blastFx(rec) {
    if (!fx) return;
    const r = Math.max(rec.w, rec.d), at = { x: rec.x, y: rec.base + rec.h * 0.45, z: rec.z };
    flashes.push({ x: at.x, y: at.y, z: at.z, r, t: performance.now() });
    while (flashes.length > 4) flashes.shift();
    fx.smoke(at, { n: 12, dark: 0.42, glow: 0.9, size: r * 0.45, up: 6, life: 16, spread: r * 0.45, glowLife: 0.3, thin: 0.06 });
    fx.sparks(at, 36, { up: 12, spread: r * 0.35 });
    heardFall('masonry', at, rec.area * 2);
    heardFall('whoosh', at, rec.area);
  }
  /** A frame house's chimney, standing on its own once the house is down (the kit's, where it has one). */
  function chimneyMatrix(rec) {
    if (rec.chimney) return rec.chimney;
    const en = rec.entry, ch = en?.kit?.chimney;
    if (ch && en.t) {
      const fr = frameOf(en), sx = fr.scale.x, sy = fr.scale.y, sz = fr.scale.z;
      lv.set(ch.x * sx, 0, ch.z * sz).applyQuaternion(fr.quat).add(fr.pos);
      return rec.chimney = new THREE.Matrix4().compose(new THREE.Vector3(lv.x, rec.base - 0.1, lv.z), fr.quat.clone(),
        new THREE.Vector3(clamp(ch.w * sx, 0.55, 1.1), Math.max(3.5, ch.top * sy + 0.1), clamp(ch.w * sz * 0.85, 0.5, 1)));
    }
    const r = stream(`chimney:${rec.key}`), pts = cornersOf(rec);
    const u = r() < 0.5 ? 0.18 + 0.15 * r() : 0.67 + 0.15 * r(), v = 0.3 + 0.4 * r();
    const e = lerp(lerp(pts[0][0], pts[1][0], u), lerp(pts[3][0], pts[2][0], u), v), nn = lerp(lerp(pts[0][1], pts[1][1], u), lerp(pts[3][1], pts[2][1], u), v);
    return rec.chimney = new THREE.Matrix4().compose(new THREE.Vector3(e, rec.base - 0.1, -nn), new THREE.Quaternion(), new THREE.Vector3(0.75, clamp((rec.top - rec.base) * 0.85, 3.5, 11), 0.6));
  }
  const BRICK = [0.07, 0.035, 0.025];
  function dropChimney(rec) {
    if (!collapse || !near2(rec, collapse.budget.reach)) return;
    chimneyMatrix(rec).decompose(p4, q4, sc4);
    const a = hash01(`${rec.key}:chimney-dir`) * Math.PI * 2;
    collapse.topple({ foot: { x: p4.x, y: p4.y + 0.1, z: p4.z }, dir: { x: Math.cos(a), z: Math.sin(a) }, w: sc4.x, h: sc4.y, t: sc4.z, color: BRICK, kind: 'chimney' });
  }

  let hullsAt = null, afloat = [];
  function stateAll({ spawn = false } = {}) {
    const rainAfter = Number.isFinite(map.rain) ? minute - map.rain : null;
    active = [];
    for (const rec of recs) {
      const was = rec.m;
      rec.m = minute - rec.tc;
      if (rec.kind === 'tree') {
        const c = smooth((rec.m - 2) / 20);
        rec.st = { heat: 0, char: c, fall: c * 0.35, roof: 0, embers: 0, smoke: 0 };
      } else rec.st = burnState(rec.kind, rec.m, map.model, { wallsFall: rec.wallsFall, rainAfter });
      // T-3917: blown up with powder: from that minute a heap, whatever the fire had done to it.
      const blown = rec.blast === null ? null : blownState(minute - rec.blast);
      rec.blown = !!blown;
      if (blown) {
        rec.st = blown;
        if (rec.pendingBlast || (spawn && was + rec.tc < rec.blast)) { blastFx(rec); rec.spawnBlast = true; blasted.push(rec); }
        rec.pendingBlast = false;
      }
      // T-3863: the cellars of a share of the stone and brick ruins burn on for days, their smoke
      // still going up on the Wednesday (Colbert and Chamberlin p. 324: "long before the smoke had
      // cleared away or the cellars stopped burning"): a thin smoke, dying over the days after.
      if (cellars && rec.kind === 'masonry' && rec.m > 0) {
        const c = cellarSmoke(rec);
        if (c > rec.st.smoke) rec.st.smoke = c;
      }
      // T-3891: how far its fall has come (roof, wall sections), and a frame chimney dropping.
      if (rec.kind !== 'tree' && !rec.named) {
        const pl = planOf(rec);
        rec.cP = rec.blown ? STEPS : progressOf(pl, rec.m); rec.cRoof = rec.blown || rec.m >= pl.roof;
        if (spawn && rec.kind === 'frame' && pl.chimney !== null && was < pl.chimney && rec.m >= pl.chimney && rec.m - pl.chimney < 3) dropChimney(rec);
      }
      rec.code = codeOf(rec.st, rec);
      if (rec.kind !== 'tree' && (rec.st.heat > 0.02 || rec.st.embers > 0.04 || ((rec.m >= 0 || rec.blown) && rec.st.smoke > 0.05))) active.push(rec);
    }
    // The river's hulls alight (fleet-fire.js): each burns by her own clock, and is drawn as a building is.
    afloat = [];
    try { afloat = hullsAt?.(isoOf(minute)) ?? []; } catch (error) { console.warn('[fire] hulls', error); }
    active.push(...afloat);
    // T-3751: the families' goods, each heap its own small fire once it is on the ground.
    for (const rec of goods?.heaps ?? []) {
      rec.m = minute - rec.tc;
      rec.st = minute < rec.appear ? burnState('frame', -1, map.model) : burnState('frame', rec.m, map.model, { rainAfter });
      if (minute >= rec.appear && (rec.st.heat > 0.02 || rec.st.embers > 0.04 || (rec.m >= 0 && rec.st.smoke > 0.05))) active.push(rec);
    }
    goods?.pose(minute);
    const dirty = new Set();
    for (const en of nearEntries) {
      if (en.code === en.rec.code) continue;
      en.code = en.rec.code; dirty.add(en.mesh);
      const rec = en.rec, st = rec.st, a = en.mesh.instanceMatrix.array, c = en.mesh.instanceColor.array, o = en.i * 16;
      const building = rec.kind !== 'tree', P = building ? rec.cP : 0, roofGone = building && rec.cRoof;
      // T-3891: a house no longer sinks as it falls: it stands, cut down section by section in the
      // shader, until its walls are all down and it is a heap.
      const heap = (rec.kind === 'frame' || rec.blown) && P >= STEPS;
      for (let k = 0; k < 16; k++) a[o + k] = en.m0[k];
      const ys = rec.kind === 'tree' ? 1 - st.fall : heap ? heapYs(rec) : 1;
      if (ys !== 1) { a[o + 4] *= ys; a[o + 5] *= ys; a[o + 6] *= ys; }
      const heatQ = rec.kind === 'tree' ? 0 : Math.round(clamp(Math.max(st.heat, st.embers * 0.55), 0, 1) * 15);
      const burnt = [0, 1, 2].map((k) => ashOver(rec.kind, st, en.c0[k] * burntMult(rec.kind, st, k), k));
      for (let k = 0; k < 3; k++) c[en.i * 3 + k] = burnt[k];
      c[en.i * 3] = Math.min(c[en.i * 3], 0.999) + 2 * heatQ;
      // T-3863: burnt out (its roof gone, its embers dead), a stone or brick block stands as a
      // shell, its glass gone (see teachNear); while it still burns its openings blaze instead.
      const open = rec.kind === 'masonry' && heatQ === 0 && roofGone ? 1 : 0;
      const mode = !building || heap ? 0 : rec.kind === 'frame' ? (P > 0 ? MODE.frame : 0) : planOf(rec).mode;
      const G = building && !heap ? mode + 4 * open + 8 * (roofGone ? 1 : 0) + 16 * P : 0;
      c[en.i * 3 + 1] = Math.min(c[en.i * 3 + 1], 0.999) + 2 * G;
      c[en.i * 3 + 2] = Math.min(c[en.i * 3 + 2], 0.999) + 2 * (G ? Math.round(clamp(rec.h, 1, 60)) : 0);
      // T-3869: its detail front reads the same word (and so the same cut).
      if (rec.entry === en) rec.G = G;
      if (building) {
        if (spawn || rec.spawnBlast) spawnFalls(en, P, roofGone, burnt.map((x) => x * 0.6));
        en.P = P; en.roof = roofGone;
      }
    }
    for (const mesh of dirty) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; }
    for (const rec of blasted) rec.spawnBlast = false;
    blasted.length = 0;
    // T-3891: the heaps inside the walls of the nearest buildings whose roofs are in.
    if (collapse) {
      const list = [], R = collapse.budget.reach;
      for (const en of nearEntries) {
        const rec = en.rec;
        if (rec.kind === 'tree' || !rec.cRoof || rec.entry !== en || !near2(rec, R)) continue;
        let h;
        if (rec.kind === 'frame') { if (rec.cP >= STEPS) continue; h = 0.35 + 0.65 * rec.cP / STEPS; }
        else { if (rec.m > 720) continue; h = 0.5 + 0.8 * clamp((rec.m - planOf(rec).roof) / 40, 0, 1); }
        const k = [0, 1, 2].map((i) => en.c0[i] * burntMult(rec.kind, rec.st, i) * 0.5);
        list.push({ x: rec.x, y: rec.base, z: rec.z, w: rec.w * 0.82, d: rec.d * 0.82, h, yaw: frameOf(en).yaw, color: k,
          dist: (rec.x - eye.x) ** 2 + (rec.z - eye.z) ** 2 });
      }
      list.sort((p, q) => p.dist - q.dist);
      collapse.setMounds(list.slice(0, 40));
    }
    const farDirty = new Set();
    for (const en of farEntries) {
      if (en.code === en.rec.code) continue;
      en.code = en.rec.code; farDirty.add(en.mesh);
      const st = en.rec.st, pos = en.mesh.geometry.getAttribute('position').array, cl = en.mesh.geometry.getAttribute('color').array;
      let ys = en.rec.kind === 'frame' ? 1 - (1 - heapYs(en.rec)) * st.fall : en.rec.kind === 'tree' ? 1 - st.fall : 1 - 0.68 * st.fall;
      const base = en.rec.base;
      // T-4150: in the after-fire roam a stone or brick ruin of this tier (a whole box, a landmark
      // among them) is not shrunk with its roof on: what stood over where its walls broke off comes
      // down to that height, a little ragged, so its spire goes and its walls end broken; what faced
      // up over it (its roof, or the lid it would make) lies on its floor, so it is open to the sky.
      let cut = Infinity;
      if (after && en.rec.kind === 'masonry' && st.roof >= 0.999) {
        cut = (en.part ? en.rec.farH0 ?? en.h0 : en.h0) * (0.42 + 0.3 * hash01(`${en.rec.key}:far-shell`)); ys = 1;
      }
      // T-4171 (T-4150's leftover, Smith & Nixon's Hall): a burnt-out shell's windows and doors are
      // empty holes, their sashes, glass and leaves gone: black, not the sooted glass and frames.
      const empty = en.opening && cut < Infinity;
      // A far building burning is lit from within: a little of the fire's colour in its paint.
      const hot = Math.max(st.heat, st.embers * 0.5) * (0.35 + 0.65 * night);
      for (let v = en.v0; v <= en.v1; v++) {
        const h0 = (en.y0[v - en.v0] - base) * ys;
        pos[v * 3 + 1] = base + (h0 <= cut ? h0 : en.up?.[v - en.v0] ? 0.3
          : Math.min(h0, cut * (0.9 + 0.2 * hash01(`${en.rec.key}:far-rag:${v - en.v0}`))));
        const j = (v - en.v0) * 3;
        for (let k = 0; k < 3; k++) {
          // The far tier's colours are 0..255 bytes; the ashes' grey is linear 0..1.
          const charred = en.rec.kind === 'frame' && st.ash > 0
            ? lerp(en.c0[j + k] * burntMult('frame', st, k), 255 * Math.sqrt(ASH[k]), 0.8 * st.ash)
            : en.c0[j + k] * burntMult(en.rec.kind, st, k);
          cl[v * 3 + k] = empty ? 0 : Math.round(clamp(lerp(charred, [255, 110, 40][k], hot * 0.6), 0, 255));
        }
      }
    }
    for (const mesh of farDirty) { mesh.geometry.getAttribute('position').needsUpdate = true; mesh.geometry.getAttribute('color').needsUpdate = true; }
    // T-3869: the detail fronts, as their stand-ins: charred and glowing at their openings while
    // they burn, weathered and ashen in the days after, their painted signs and awnings burned
    // away; and cut by the same shader as their stand-in, by its own word (rec.G: its roof in,
    // its walls down section by section, its openings empty once cold) at their own place on it
    // (aFireDetail, placeDetail), so a front breaks off where the wall behind it does. A frame
    // front brought down goes to its stand-in's heap.
    const detailDirty = new Set();
    for (const en of detailEntries) {
      if (en.code === en.rec.code) continue;
      en.code = en.rec.code; detailDirty.add(en.mesh);
      const rec = en.rec, st = rec.st, kind = rec.kind, base = rec.base;
      const pos = en.mesh.geometry.getAttribute('position').array;
      const ys = kind === 'frame' && rec.cP >= STEPS ? heapYs(rec) : 1;
      const gone = en.sign && st.char > 0.3;
      for (let v = en.v0, j = 0; v <= en.v1; v++, j += 3) {
        if (gone) { pos[v * 3] = en.p0[0]; pos[v * 3 + 1] = en.p0[1]; pos[v * 3 + 2] = en.p0[2]; continue; }
        pos[v * 3] = en.p0[j]; pos[v * 3 + 1] = base + (en.p0[j + 1] - base) * ys; pos[v * 3 + 2] = en.p0[j + 2];
      }
      if (en.c0) {
        const cl = en.mesh.geometry.getAttribute('color').array;
        const heatQ = Math.round(clamp(Math.max(st.heat, st.embers * 0.55), 0, 1) * 15);
        const G = en.placed ? rec.G ?? 0 : 0, E = G ? Math.round(clamp(rec.h, 1, 60)) : 0;
        for (let v = en.v0, j = 0; v <= en.v1; v++, j += 3) {
          for (let k = 0; k < 3; k++) cl[v * 3 + k] = Math.min(ashOver(kind, st, en.c0[j + k] * burntMult(kind, st, k), k), 3.99);
          cl[v * 3] += 4 * heatQ; cl[v * 3 + 1] += 4 * G; cl[v * 3 + 2] += 4 * E;
        }
      }
    }
    for (const mesh of detailDirty) { mesh.geometry.getAttribute('position').needsUpdate = true; mesh.geometry.getAttribute('color') && (mesh.geometry.getAttribute('color').needsUpdate = true); }
    // Named structures: posed when their state moves, and every tick while they come down.
    for (const nb of named) {
      const st = nb.rec.st, falling = st && ((st.fall > 0 && st.fall < 1) || (nb.rec.m > 0 && nb.rec.m < (nb.plan?.roof ?? 0) + 3));
      if (nb.code !== nb.rec.code || falling) { nb.code = nb.rec.code; poseNamed(nb, spawn); }
    }
  }
  function restoreCity() {
    for (const en of nearEntries) {
      if (en.code === -1) continue;
      en.code = -1;
      en.mesh.instanceMatrix.array.set(en.m0, en.i * 16);
      en.mesh.instanceColor.array.set(en.c0, en.i * 3);
      en.mesh.instanceMatrix.needsUpdate = true; en.mesh.instanceColor.needsUpdate = true;
    }
    for (const en of farEntries) {
      if (en.code === -1) continue;
      en.code = -1;
      const pos = en.mesh.geometry.getAttribute('position'), cl = en.mesh.geometry.getAttribute('color');
      for (let v = en.v0; v <= en.v1; v++) pos.array[v * 3 + 1] = en.y0[v - en.v0];
      cl.array.set(en.c0, en.v0 * 3);
      pos.needsUpdate = true; cl.needsUpdate = true;
    }
    const detailDirty = new Set();
    for (const en of detailEntries) {
      if (en.code === -1) continue;
      en.code = -1; detailDirty.add(en.mesh);
      en.mesh.geometry.getAttribute('position').array.set(en.p0, en.v0 * 3);
      if (en.c0) en.mesh.geometry.getAttribute('color').array.set(en.c0, en.v0 * 3);
    }
    for (const mesh of detailDirty) { mesh.geometry.getAttribute('position').needsUpdate = true; if (mesh.geometry.getAttribute('color')) mesh.geometry.getAttribute('color').needsUpdate = true; }
    for (const rec of recs) { rec.code = -1; rec.st = null; }
    restoreNamed();
    active = []; afloat = [];
  }

  // ── the fire as drawn ─────────────────────────────────────────────────────────────────────
  function stream(seed) {
    let s = Math.floor(hash01(seed) * 4294967296) >>> 0 || 1;
    return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }
  function cornersOf(rec) {
    if (rec.pts) return rec.pts;
    const hw = rec.w / 2, hd = rec.d / 2;
    return [[rec.e - hw, rec.n - hd], [rec.e + hw, rec.n - hd], [rec.e + hw, rec.n + hd], [rec.e - hw, rec.n + hd]];
  }
  /** A near building's flames: at its windows storey by storey, and over its roof. */
  function emittersOf(rec) {
    if (rec.goodsEmit) return rec.goodsEmit;
    if (rec.emit && rec.emit.cap === budget.perBuilding) return rec.emit;
    const r = stream(`emit:${rec.key}`), pts = cornersOf(rec);
    if (rec.mass) {
      // A named structure: flames on its own roofs and walls (T-3802).
      const { roof, wins } = massEmitters(rec.mass, r, { spacing: budget.spacing });
      for (let i = wins.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [wins[i], wins[j]] = [wins[j], wins[i]]; }
      const keep = Math.max(1, budget.perBuilding - roof.length);
      // T-3869: a named frame structure brought down smoulders where it fell (St. Paul's at half
      // past ten): ember fires on its own plan, as a frame house's heap has, not a black nothing.
      const heap = [];
      for (let i = 0; i < 4; i++) {
        const u = 0.2 + 0.6 * r(), v = 0.2 + 0.6 * r();
        heap.push({ x: lerp(lerp(pts[0][0], pts[1][0], u), lerp(pts[3][0], pts[2][0], u), v), z: -lerp(lerp(pts[0][1], pts[1][1], u), lerp(pts[3][1], pts[2][1], u), v), seed: r() * 100 });
      }
      rec.emit = { cap: budget.perBuilding, list: [...roof, ...wins.slice(0, keep)], heap, riseMin: rec.kind === 'frame' ? 5 : 9 };
      return rec.emit;
    }
    if (rec.boxes) {
      // A named ground (a square's lawn, kerb and fence): low fires on its own pieces, never a building's.
      const low = [];
      for (let i = 0; i < 4 && rec.boxes.length; i++) {
        const b = rec.boxes[Math.floor(r() * rec.boxes.length)];
        low.push({ x: lerp(b.minX, b.maxX, r()), z: lerp(b.minZ, b.maxZ, r()), y: b.maxY, w: 1.6, h: 1.4, lag: 0.3 + 0.6 * r(), seed: r() * 100, roof: false });
      }
      rec.emit = { cap: budget.perBuilding, list: low, heap: [], riseMin: 9 };
      return rec.emit;
    }
    const wins = [], roof = [];
    const S = rec.storeys, sh = rec.h / S;
    for (let k = 0; k < 4; k++) {
      const a = pts[k], b = pts[(k + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 1) continue;
      let nx = (b[1] - a[1]) / L, nn = -(b[0] - a[0]) / L;
      const mx = (a[0] + b[0]) / 2 - rec.e, mn = (a[1] + b[1]) / 2 - rec.n;
      if (nx * mx + nn * mn < 0) { nx = -nx; nn = -nn; }
      const per = Math.max(1, Math.round(L / (4.2 * budget.spacing)));
      for (let s = 0; s < S; s++) for (let i = 0; i < per; i++) {
        const f = (i + 0.5) / per, e = lerp(a[0], b[0], f) + nx * 0.7, n = lerp(a[1], b[1], f) + nn * 0.7;
        wins.push({ x: e, z: -n, y: rec.base + sh * (s + 0.25), w: 2.1 + 0.9 * r(), h: sh * (0.95 + 0.5 * r()), lag: 0.15 * s + 0.6 * r(), seed: r() * 100, roof: false });
      }
    }
    const nR = clamp(Math.round(rec.area / 55), 1, 6);
    for (let i = 0; i < nR; i++) {
      const u = 0.15 + 0.7 * r(), v = 0.15 + 0.7 * r();
      const e = lerp(lerp(pts[0][0], pts[1][0], u), lerp(pts[3][0], pts[2][0], u), v);
      const n = lerp(lerp(pts[0][1], pts[1][1], u), lerp(pts[3][1], pts[2][1], u), v);
      roof.push({ x: e, z: -n, y: rec.base + rec.h * 0.97, w: Math.min(rec.w, rec.d) * 0.55 + 2, h: (rec.top - rec.base) * 0.55 + 3, lag: 0.25 + 0.6 * r(), seed: r() * 100, roof: true });
    }
    for (let i = wins.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [wins[i], wins[j]] = [wins[j], wins[i]]; }
    // T-4148: a frame house's yard burns with it (its fences, sheds and woodpiles): low fires at two
    // of its corners, out in the gaps between it and its neighbours.
    const gap = [];
    if (rec.kind === 'frame') {
      const g = stream(`gap:${rec.key}`);
      for (const k of [0, 2]) {
        const [ce, cn] = pts[k], de = ce - rec.e, dn = cn - rec.n, L = Math.hypot(de, dn) || 1;
        gap.push({ x: ce + de / L * 1.3, z: -(cn + dn / L * 1.3), y: rec.base, w: 2.4 + 1.4 * g(), h: 2.2 + 2.4 * g(), lag: 0.35 + 0.5 * g(), seed: g() * 100, roof: false });
      }
    }
    const keep = Math.max(1, budget.perBuilding - roof.length - gap.length);
    const heap = [];
    for (let i = 0; i < 3; i++) {
      const u = 0.2 + 0.6 * r(), v = 0.2 + 0.6 * r();
      heap.push({ x: lerp(lerp(pts[0][0], pts[1][0], u), lerp(pts[3][0], pts[2][0], u), v), z: -lerp(lerp(pts[0][1], pts[1][1], u), lerp(pts[3][1], pts[2][1], u), v), seed: r() * 100 });
    }
    rec.emit = { cap: budget.perBuilding, list: [...roof, ...gap, ...wins.slice(0, keep)], heap, riseMin: rec.kind === 'frame' ? 5 : 9 };
    return rec.emit;
  }
  function flick(seed) { return 0.86 + 0.14 * Math.sin(visual * 1.7 + seed) + 0.08 * Math.sin(visual * 4.3 + seed * 2.1); }

  let smokeCarry = 0, sparkCarry = 0, midSparkCarry = 0;
  function draw(dt, camera) {
    fx.begin(); columns.begin();
    let flames = 0;
    const F = budget.flames;
    camera.getWorldPosition(cam); camera.getWorldDirection(fwd);
    // T-4148 (the owner's walk at 02:30, 120 m over the Court House: "scattered small flames, not
    // the solid sheet of fire the accounts describe"): from above the roofs a window's flame is a
    // speck, so the ring that draws every window shrinks as the eye climbs, and the flames go to
    // whole buildings and blocks alight instead.
    const alt = Math.max(0, cam.y - groundAt(cam.x, -cam.z));
    const lift = smooth((alt - 15) / 90), nearR = budget.nearR * lerp(1, 0.32, lift);
    const near = [], mid = [], cells = new Map();
    let heatSum = 0, cx = 0, cz = 0, cr = 0;
    // A block alight far off, with its three biggest fires (where its flames stand).
    const toCell = (rec) => {
      const key = `${Math.floor(rec.x / budget.cell)},${Math.floor(rec.z / budget.cell)}`;
      let c = cells.get(key);
      if (!c) cells.set(key, c = { key, x: 0, z: 0, y: 0, top: 0, w: 0, heat: 0, n: 0, area: 0, reps: [] });
      const w = rec.st.heat * rec.area;
      c.x += rec.x * w; c.z += rec.z * w; c.y += rec.base * w; c.top = Math.max(c.top, rec.top - rec.base); c.w += w; c.heat += rec.st.heat; c.n++; c.area += rec.area;
      c.reps.push(rec);
      if (c.reps.length > 3) { c.reps.sort((a, b) => b.st.heat * b.area - a.st.heat * a.area); c.reps.length = 3; }
    };
    // T-4631 (the walkthrough of 2026-12-24: "smoke is thin leaning ribbons, and from the air it
    // reads as flat streaks"; his acceptance: "smoke rolls as a mass that leans with the wind"): a
    // building's column is a ribbon a few metres wide, and fifty of them are fifty ribbons. The
    // ground alight sends its smoke up together: one broad bank over each BANK_M of it, wide as the
    // fires under it and widening as it climbs into the pall, and a low grey one over the ground
    // already burnt, which smoked for days (Colbert and Chamberlin p. 324: "long before the smoke had
    // cleared away or the cellars stopped burning", as data/fire/1871_after.json cites it).
    const banks = new Map();
    const toBank = (rec) => {
      const st = rec.st, hot = st.heat > 0.06, cold = !hot && (st.smoke > 0.2 || st.embers > 0.05);
      if (!hot && !cold) return;
      const key = `${Math.floor(rec.x / BANK_M)},${Math.floor(rec.z / BANK_M)}`;
      let b = banks.get(key);
      if (!b) banks.set(key, b = { key, hx: 0, hz: 0, hy: 0, hw: 0, heat: 0, hn: 0, harea: 0, top: 0, sx: 0, sz: 0, sy: 0, sw: 0, smoke: 0, embers: 0, sn: 0, sarea: 0 });
      if (hot) {
        const w = st.heat * rec.area;
        b.hx += rec.x * w; b.hz += rec.z * w; b.hy += rec.base * w; b.hw += w; b.heat += st.heat; b.hn++; b.harea += rec.area;
        b.top = Math.max(b.top, (rec.mass ? rec.mass.eave : rec.top - rec.base));
      } else {
        const w = rec.area;
        b.sx += rec.x * w; b.sz += rec.z * w; b.sy += rec.base * w; b.sw += w; b.smoke += st.smoke; b.embers += st.embers; b.sn++; b.sarea += rec.area;
      }
    };
    for (const rec of active) {
      const d = Math.hypot(rec.x - cam.x, rec.z - cam.z);
      rec.dist = d;
      const glowing = rec.st.heat + rec.st.embers * 0.4;
      if (glowing > 0.02) { const w = glowing * Math.sqrt(rec.area); heatSum += w; cx += rec.x * w; cz += rec.z * w; cr += (rec.x * rec.x + rec.z * rec.z) * w; }
      if (d < nearR) near.push(rec);
      else if (d < budget.midR) mid.push(rec);
      if (d >= budget.midR * 0.8 && rec.st.heat > 0.04) toCell(rec);
      toBank(rec);
    }
    near.sort((a, b) => a.dist - b.dist);
    // T-3815: a burning load going by. Few flames, drawn first (it is in the scene the stop is about).
    const moveStep = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;
    for (const fn of alight) {
      let it = null;
      try { it = fn(); } catch { it = null; }
      // T-4136: a thing may smoulder and smoke with no flame (a coal heap after the fire)
      if (!it || (!it.flames?.length && !it.smoke)) continue;
      for (const f of it.flames ?? []) {
        if (flames >= F * 0.1) break;
        fx.flame(f.x, f.y, f.z, f.w, f.h * flick(f.seed), f.heat ?? 0.8, f.seed);
        flames++;
      }
      if (it.foot) fx.glow(it.foot.x, it.foot.y, it.foot.z, 4, 0.35);
      if (it.top) {
        // T-3863: a thing alight may say its own smoke (a coal heap's column; `smoke`), and none
        // of its sparks (`sparks: 0`).
        const sm = it.smoke ?? null;
        fn.smoke = (fn.smoke ?? 0) + moveStep * (sm?.rate ?? 2.5);
        while (fn.smoke >= 1) { fn.smoke -= 1; fx.smoke({ ...it.top }, sm?.opts ?? { dark: 0.75, glow: 0.7, size: 1.2, up: 2.2, life: 9, spread: 0.4, glowLife: 1.2, thin: 0.04 }); }
        fn.spark = (fn.spark ?? 0) + moveStep * (it.sparks ?? 4);
        while (fn.spark >= 1) { fn.spark -= 1; fx.sparks({ ...it.top }, 1, { up: 3.5, spread: 0.8 }); }
      }
    }
    // T-3917: a powder blast's flash, for the half second after it.
    const nowMs = performance.now();
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i], age = (nowMs - f.t) / 1000;
      if (age > 0.6) { flashes.splice(i, 1); continue; }
      const k = 1 - age / 0.6;
      fx.glow(f.x, f.y, f.z, f.r * (1 + age), 1.4 * k);
      if (age < 0.3) for (let j = 0; j < 4; j++) { fx.flame(f.x + (j - 1.5) * f.r * 0.15, f.y - f.r * 0.25, f.z + ((j % 2) - 0.5) * f.r * 0.2, f.r * 0.55 * k, f.r * 0.8 * k, 0.95, 7.1 * (j + 1)); flames++; }
    }
    const lightPick = [];
    // Near: every window and the roof, the nearest first.
    // T-4148: from the air the near windows and the buildings a street off give up their share of the
    // flames to the blocks alight beyond, so the whole front is drawn, not its nearest end.
    const nearShare = lerp(0.72, 0.3, lift), midShare = lerp(0.86, 0.55, lift);
    for (const rec of near) {
      if (flames >= F * nearShare) break;
      const st = rec.st, em = emittersOf(rec);
      if (st.heat > 0.02) {
        const down = rec.kind === 'frame' ? st.fall : 0;
        for (const e of em.list) {
          if (flames >= F * nearShare) break;
          const I = st.heat * smooth((rec.m / em.riseMin - e.lag) / 0.5) * (1 - 0.8 * down);
          if (I <= 0.03) continue;
          const open = e.roof && rec.kind === 'masonry' ? 1 + 0.7 * st.roof : 1;
          const y = lerp(e.y, rec.base + 0.2, down);
          fx.flame(e.x, y, e.z, e.w * (0.7 + 0.3 * I) * open, e.h * (0.45 + 0.55 * I) * open * flick(e.seed), e.roof ? 0.5 + 0.5 * I : 0.4 + 0.35 * I, e.seed);
          flames++;
        }
        lightPick.push(rec);
      }
      if (rec.kind === 'frame' && st.fall > 0.4 && st.embers > 0.08) {
        for (const h of em.heap) {
          if (flames >= F * (nearShare + 0.03)) break;
          const I = st.embers * (0.6 + 0.4 * hash01(`${rec.key}:${h.seed}`));
          if (I < 0.1) continue;
          const hy = rec.named ? rec.base + (rec.top - rec.base) * 0.1 : rec.base + 0.1;
          fx.flame(h.x, hy, h.z, 1.4 + Math.min(rec.w, rec.d) * 0.12, (0.5 + 1.8 * I) * flick(h.seed), 0.55 + 0.4 * I, h.seed);
          flames++;
        }
      }
      if (st.heat > 0.05) fx.glow(rec.x, rec.base, rec.z, Math.max(rec.w, rec.d) * 0.6 + 5, 0.3 * st.heat);
      else if (rec.named && st.embers > 0.1) fx.glow(rec.x, rec.base, rec.z, Math.max(rec.w, rec.d) * 0.55 + 4, 0.22 * st.embers);
    }
    // Farther: one flame over each building.
    mid.sort((a, b) => a.dist - b.dist);
    for (const rec of mid) {
      const st = rec.st;
      if (st.heat <= 0.05) continue;
      // T-4148: past the budget a building alight joins its block's fire, never drops out of it.
      if (flames >= F * midShare) { if (rec.dist < budget.midR * 0.8) toCell(rec); continue; }
      if (rec.hull) {
        // A burning vessel: her own fires along her deck and up her masts, never one flame over the river.
        const own = emittersOf(rec).list, k = Math.min(own.length, rec.dist < budget.midR * 0.5 ? 9 : 5);
        for (let i = 0; i < k && flames < F * midShare; i++, flames++) {
          const e = own[i];
          fx.flame(e.x, e.y, e.z, e.w * 1.2, e.h * (0.5 + 0.5 * st.heat) * flick(e.seed), 0.6 + 0.5 * st.heat, e.seed);
        }
        if (rec.dist < budget.midR * 0.6) lightPick.push(rec);
        continue;
      }
      const down = rec.kind === 'frame' ? st.fall : 0;
      // A named structure's one flame stands on its main roofline, not halfway up its tower.
      const H = rec.mass ? rec.mass.eave : rec.top - rec.base;
      // T-4148: seen from over the roofs, it stands on the roof, not half sunk in the building.
      fx.flame(rec.x, rec.base + H * lerp(0.55, 0.92, lift) * (1 - 0.85 * down), rec.z, Math.max(rec.w, rec.d) * 0.9 + 2, (H * lerp(0.9, 0.7, lift) + 4) * (0.5 + 0.5 * st.heat) * (1 - 0.5 * down) * flick(rec.tc),
        0.6 + 0.5 * st.heat, (rec.tc * 7.13) % 97);
      flames++;
      if (rec.dist < budget.midR * 0.6) lightPick.push(rec);
    }
    // The far city: whole blocks alight, the hottest and nearest first, none behind the eye.
    const far = [...cells.values()].map((c) => {
      const x = c.x / c.w, z = c.z / c.w, d = Math.hypot(x - cam.x, z - cam.z);
      return { x, z, y: c.y / c.w, top: c.top, heat: c.heat / c.n, area: c.area, reps: c.reps, d, score: c.heat * Math.sqrt(c.area) / (d + 200) };
    }).filter((c) => (c.x - cam.x) * fwd.x + (c.z - cam.z) * fwd.z > -0.2 * c.d).sort((a, b) => b.score - a.score);
    for (const c of far) {
      if (flames >= F) break;
      const big = clamp(c.d / 1500, 1, 2);
      // T-4148: a block alight is its fires side by side, each over its own building, not one
      // flame at the block's middle with dark ground about it.
      const reps = c.d < 2600 ? c.reps : [], k = Math.max(1, reps.length);
      if (k < 2) {
        const w = clamp(Math.sqrt(c.area) * 0.75, 14, 110) * big;
        fx.flame(c.x, c.y + c.top * 0.25, c.z, w, (c.top * 1.6 + w * 0.55) * (0.6 + 0.4 * c.heat), 0.65 + 0.5 * c.heat, (c.x * 0.37 + c.z * 0.11) % 97);
        flames++;
        continue;
      }
      const w = clamp(Math.sqrt(c.area / k) * 0.85, 12, 80) * big;
      for (const r of reps) {
        if (flames >= F) break;
        fx.flame(r.x, r.base + c.top * lerp(0.25, 0.85, lift), r.z, w, (c.top * 1.45 + w * 0.5) * (0.6 + 0.4 * r.st.heat), 0.65 + 0.5 * r.st.heat, (r.x * 0.37 + r.z * 0.11) % 97);
        flames++;
      }
    }
    // Smoke: thick and dark off the near fires, grey off the ruins; the budget shared by heat.
    const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;
    let want = 0;
    // T-3863: a cold ruin with its cellar still burning sends up a thin smoke by its own `smoke`.
    const smokeW = (st) => (0.25 * Math.min(1, st.smoke * 2) + 2.2 * st.heat + 0.6 * st.embers);
    // T-4148: a street off and more, a fire's column is its smoke; its puffs, seen from there, are discs.
    const puffW = (rec) => smokeW(rec.st) * Math.sqrt(rec.area) / 14 * (1 - 0.9 * smooth((rec.dist - 45) / 120));
    for (const rec of near) want += puffW(rec);
    // T-4148: the columns carry the smoke up; the puffs are its first billows off the roofs.
    const life = 5, cap = budget.smoke / life;
    const scale = want > cap ? cap / want : 1;
    // From the air the columns are the smoke; the roofs' first billows would be specks.
    smokeCarry += step * Math.min(want, cap) * (1 - 0.85 * lift);
    while (smokeCarry >= 1 && near.length) {
      smokeCarry -= 1;
      let r = rnd() * want, pick = near[0];
      for (const rec of near) { r -= puffW(rec); if (r <= 0) { pick = rec; break; } }
      const st = pick.st, H = pick.top - pick.base, down = pick.kind === 'frame' ? st.fall : 0;
      const u = rnd(), v = rnd(), pts = cornersOf(pick);
      const e = lerp(lerp(pts[0][0], pts[1][0], u), lerp(pts[3][0], pts[2][0], u), v), n = lerp(lerp(pts[0][1], pts[1][1], u), lerp(pts[3][1], pts[2][1], u), v);
      // A big hot fire lights its own column from below a good way up (by night the column IS the
      // fire seen over the roofs): the glow lasts with the heat and the size, the same puffs, no
      // more of them. A shed's or a barn's few puffs darken a roof's height above it: lit for 2.5 s
      // they rose as orange balls over the roofs with the flames hidden (phone playtest, DeKoven St).
      fx.smoke({ x: e, y: pick.base + H * (1 - 0.85 * down) + 1, z: -n }, { dark: st.heat > 0.1 ? 0.6 + 0.4 * st.heat : 0.25, glow: Math.min(1, st.heat + 0.4 * st.embers),
        size: 2.5 + Math.sqrt(pick.area) * 0.1, up: 2.5 + 3.5 * st.heat, life, spread: Math.min(pick.w, pick.d) * 0.4, glowLife: 0.9 + 3 * st.heat * clamp(Math.sqrt(pick.area) / 25, 0, 1), thin: 0.025 });
    }
    void scale;
    sparkCarry += step * Math.min(budget.sparks / 2.4, near.reduce((s, rec) => s + 6 * rec.st.heat, 0));
    while (sparkCarry >= 1 && near.length) {
      sparkCarry -= 1;
      const rec = near[Math.floor(rnd() * Math.min(near.length, 8))];
      if (rec.st.heat < 0.1) continue;
      fx.sparks({ x: rec.x + (rnd() - 0.5) * rec.w * 0.6, y: rec.top - 0.5, z: rec.z + (rnd() - 0.5) * rec.d * 0.6 }, 1, { up: 4 + 6 * rec.st.heat, spread: 2 });
    }
    // Embers over the blocks burning a street or two off, too (the same budget: a share of it).
    const hotMid = [];
    for (const rec of mid) { if (rec.st.heat > 0.35) hotMid.push(rec); if (hotMid.length >= 12) break; }
    midSparkCarry += step * Math.min(budget.sparks / 6, hotMid.reduce((s, rec) => s + 3 * rec.st.heat, 0));
    while (midSparkCarry >= 1 && hotMid.length) {
      midSparkCarry -= 1;
      const rec = hotMid[Math.floor(rnd() * hotMid.length)];
      fx.sparks({ x: rec.x + (rnd() - 0.5) * rec.w * 0.7, y: rec.top + 1, z: rec.z + (rnd() - 0.5) * rec.d * 0.7 }, 1, { up: 7 + 7 * rec.st.heat, spread: 4 });
    }
    // T-4148: the smoke's columns, bent down the gale: one over each building alight about the
    // eye, one over each block alight farther off, a thin grey one off a ruin still smoking near
    // by; the strongest kept, each faded in and out by its key (fire-front.js).
    const lean = 0.85;
    for (const list of [near, mid]) for (const rec of list) {
      const st = rec.st, hot = st.heat, sm = Math.max(st.embers * 0.6, st.smoke * 0.35);
      if (hot < 0.06 && (sm < 0.12 || rec.dist > 260)) continue;
      const A = Math.sqrt(rec.area), down = rec.kind === 'frame' ? st.fall : 0;
      const y = rec.base + (rec.mass ? rec.mass.eave : rec.top - rec.base) * (1 - 0.85 * down);
      if (hot >= 0.06) {
        const H = clamp(35 + A * 3.2, 40, 170) * (0.55 + 0.45 * hot), w0 = clamp(A * 0.55, 4, 28);
        columns.column(`b:${rec.key}`, rec.x, y, rec.z, { height: H, w0, w1: w0 * 2 + H * 0.34, lean, dark: 0.75 + 0.25 * hot,
          glow: Math.min(1, hot * 1.1 + 0.3 * st.embers), density: 0.55 + 0.45 * hot, score: hot * A / (rec.dist + 60) });
      } else {
        const H = clamp(20 + A * 1.5, 24, 70), w0 = clamp(A * 0.35, 3, 14);
        columns.column(`b:${rec.key}`, rec.x, y, rec.z, { height: H, w0, w1: w0 * 1.8 + H * 0.2, lean: lean * 1.2, dark: 0.25,
          glow: 0.4 * st.embers, density: 0.45 * sm, score: 0.25 * sm * A / (rec.dist + 60) });
      }
    }
    for (const c of cells.values()) {
      const x = c.x / c.w, z = c.z / c.w, d = Math.hypot(x - cam.x, z - cam.z), heat = c.heat / c.n, A = Math.sqrt(c.area);
      const H = clamp(100 + A * 1.0, 100, 320), w0 = clamp(A * 0.45, 16, 70);
      columns.column(`c:${c.key}`, x, c.y / c.w + c.top, z, { height: H, w0, w1: w0 * 1.8 + H * 0.4, lean, dark: 0.9,
        glow: 0.5 + 0.5 * heat, density: 0.6 + 0.3 * heat, score: 1.5 * heat * A / (d + 200) });
    }
    // T-4631: the banks (see toBank). Scored above a single building's ribbon, so where the budget
    // is small (a phone's sixteen) the smoke is its masses first. A bank is a sheet turned to the
    // eye, hundreds of metres wide: with the eye under it or in it the sheet is seen along itself
    // and shows as a fan of facets, so it thins away as the eye comes within its own width of it
    // (there the pall is the smoke overhead, and the near fires' own puffs the smoke about).
    const eyeClear = (x, y, z, H, lean, w1) => {
      // the eye's distance from the bank's line, foot to top (its top carried down the wind)
      const tx = x + windWorld.x * H * lean, tz = z + windWorld.z * H * lean, ty = y + H;
      const dx = tx - x, dy = ty - y, dz = tz - z, L2 = dx * dx + dy * dy + dz * dz || 1;
      const t = clamp(((cam.x - x) * dx + (cam.y - y) * dy + (cam.z - z) * dz) / L2, 0, 1);
      const d = Math.hypot(cam.x - (x + dx * t), cam.y - (y + dy * t), cam.z - (z + dz * t));
      return smooth((d - 0.55 * w1) / (0.9 * w1));
    };
    for (const b of banks.values()) {
      if (b.hw > 0) {
        const x = b.hx / b.hw, z = b.hz / b.hw, d = Math.hypot(x - cam.x, z - cam.z), heat = b.heat / b.hn, A = Math.sqrt(b.harea);
        const H = clamp(150 + A * 2.2, 170, 430) * (0.7 + 0.3 * heat), w0 = clamp(A * 0.8, 24, 120), w1 = w0 * 1.9 + H * 0.55;
        const y = b.hy / b.hw + b.top * 0.8, clear = eyeClear(x, y, z, H, 1.0, w1);
        columns.column(`k:${b.key}`, x, y, z, { height: H, w0, w1, lean: 1.0, dark: 0.92,
          glow: 0.4 + 0.45 * heat, density: (0.6 + 0.32 * heat) * clear, score: 2.4 * heat * A / (d + 220) * clear });
      }
      if (b.sn >= 3 && !cellars) {
        const x = b.sx / b.sw, z = b.sz / b.sw, d = Math.hypot(x - cam.x, z - cam.z), sm = b.smoke / b.sn, em = b.embers / b.sn, A = Math.sqrt(b.sarea);
        const H = clamp(55 + A * 0.9, 60, 180), w0 = clamp(A * 0.9, 26, 130), w1 = w0 * 1.7 + H * 0.7;
        const y = b.sy / b.sw + 1.5, clear = eyeClear(x, y, z, H, 1.5, w1);
        columns.column(`s:${b.key}`, x, y, z, { height: H, w0, w1, lean: 1.5, dark: 0.32,
          glow: 0.22 + 0.4 * em, density: 0.55 * sm * clamp(b.sn / 8, 0.4, 1) * clear, score: 0.55 * sm * A / (d + 260) * clear });
      }
    }
    // T-4148: the burnt lots, black behind the front and glowing with their embers, laid again when
    // the eye has walked a stretch or the clock has moved. In the days after, fire-ruins.js's own.
    if (cellars) { if (ground.count) ground.clear(); lotsAt = null; }
    else if (lotsAt === null || (lotsAt.x - cam.x) ** 2 + (lotsAt.z - cam.z) ** 2 > 900 || lotsAt.m !== Math.round(minute * 2) || lotsAt.lift !== Math.round(lift * 4)) {
      lotsAt = { x: cam.x, z: cam.z, m: Math.round(minute * 2), lift: Math.round(lift * 4) };
      const R2 = front.lotR ** 2, list = [];
      for (const rec of recs) {
        if (rec.kind === 'tree' || !rec.st || rec.m < 0 || !(rec.st.char > 0.05 || rec.st.heat > 0.08)) continue;
        const d2 = (rec.x - cam.x) ** 2 + (rec.z - cam.z) ** 2;
        if (d2 <= R2) list.push([d2, rec]);
      }
      list.sort((p, q) => p[0] - q[0]);
      const rainDamp = Number.isFinite(map.rain) && minute > map.rain ? 1 - smooth((minute - map.rain) / 180) : 1;
      ground.begin();
      for (const [, rec] of list) {
        const pts = cornersOf(rec), st = rec.st;
        let yaw = 0, sx = rec.w, sz = rec.d;
        if (pts.length === 4) {
          const de = pts[1][0] - pts[0][0], dn = pts[1][1] - pts[0][1];
          yaw = Math.atan2(dn, de); sx = Math.hypot(de, dn); sz = Math.hypot(pts[2][0] - pts[1][0], pts[2][1] - pts[1][1]);
        }
        // T-4171: from over the roofs the bed reaches across the streets to the next block's.
        const bed = smooth((st.heat - 0.08) / 0.6);
        const grow = 1.22, pad = 2 + bed * lerp(6, 20, lift);
        // T-4631 ("the burnt district is clean dark ground ... no rubble, embers or lingering smoke"):
        // the ash kept its embers under it long after the flames were gone; they show while the
        // ruin still smokes, fewer as it cools, none after the rain (the embers' own damp).
        const smoulder = st.heat < 0.06 ? SMOULDER * smooth((st.smoke - 0.3) / 0.5) * rainDamp : 0;
        if (!ground.lot(rec.x, rec.base, rec.z, sx * grow + pad, sz * grow + pad, yaw, st.char, Math.max(st.embers, st.heat * 0.6, smoulder), st.ash ?? 0, hash01(rec.key) * 50, bed)) break;
      }
      ground.commit();
    }
    ground.update(step); ground.setEye(alt);
    fx.update(dt, camera); columns.update(dt, camera);
    // The light: the strongest fires near the eye light the walls, the street and faces.
    lightPick.sort((a, b) => b.st.heat * Math.sqrt(b.area) / (b.dist + 25) ** 2 - a.st.heat * Math.sqrt(a.area) / (a.dist + 25) ** 2);
    const g = 1 / adapt ** 0.5;
    lights.forEach((l, i) => {
      const rec = lightPick[i];
      // The lights stay in the scene while the fire is on, dark when unused: a light coming
      // or going changes every lit material's program.
      l.visible = true;
      if (!rec) { l.intensity = 0; return; }
      l.position.set(rec.x + (cam.x - rec.x) * Math.min(0.25, 6 / Math.max(rec.dist, 1)), rec.base + Math.min(14, (rec.top - rec.base) * 0.6 + 2), rec.z + (cam.z - rec.z) * Math.min(0.25, 6 / Math.max(rec.dist, 1)));
      l.intensity = g * 30 * rec.st.heat * clamp(Math.sqrt(rec.area) / 14, 0.6, 2.6) * flick(rec.tc + i);
    });
    // The sky: a glow over the burning district, toward wherever the fire is.
    if (heatSum > 0) {
      const fxp = cx / heatSum, fzp = cz / heatSum, dist = Math.hypot(fxp - cam.x, fzp - cam.z);
      sky.material.uniforms.uDir.value.set(fxp - cam.x, 0, fzp - cam.z);
      sky.material.uniforms.uSpread.value = clamp(Math.atan2(900, Math.max(dist, 1)), 0.35, 1.5);
      sky.material.uniforms.uAround.value = smooth(1 - dist / 1800);
      sky.material.uniforms.uK.value = clamp(Math.sqrt(heatSum) / 70, 0, 1) * lerp(0.04, 0.35, night);
      // T-4631: the smoke's pall over the burning ground and down the gale from it. As wide as the
      // ground alight (the fires' spread about their middle), as much as the burning is; by night
      // near black and lit from below, by day the grey-brown of smoke in daylight.
      {
        const u = sky.material.uniforms, fkp = clamp(Math.sqrt(heatSum) / 70, 0, 1);
        const spread = Math.sqrt(Math.max(0, cr / heatSum - fxp * fxp - fzp * fzp));
        u.uFire.value.set(fxp - cam.x, fzp - cam.z, clamp(spread * 1.2, 160, 1800));
        u.uEyeUp.value = alt;
        skyClock = (skyClock + step) % 3600; u.uTime.value = skyClock;
        u.uPall.value = smooth(fkp / 0.3) * lerp(0.55, 1, sunNight);
        const dayK = (1 - sunNight) * 0.34;
        u.uPallCol.value.setRGB(lerp(0.014, 1.0, dayK * 0.9), lerp(0.011, 1.0, dayK * 0.84), lerp(0.01, 1.0, dayK * 0.78));
        u.uPallLit.value = fkp * lerp(0.03, 0.3, night);
        u.uVeil.value = lift;
      }
      // T-3816: the same glow's light on the people in the streets (crowd.js setGlow).
      glowNear = clamp(Math.sqrt(heatSum) / 70, 0, 1) * lerp(0.1, 1, night) * lerp(0.35, 1, smooth(1 - dist / 1800));
      // T-3921: the same fire seen from under the clouds: where it stands and how strong.
      // A district alight lights the cloud deck over it; a barn or two does not (the playtest of
      // 2026-12-05 at 8:57 on DeKoven Street: "floating orange glow blobs in the sky", the clouds
      // over the first barn lit as if the city burned). Faded in as the burning grows.
      const fk = clamp(Math.sqrt(heatSum) / 70, 0, 1);
      skyFire.x = fxp; skyFire.z = fzp; skyFire.k = fk * smooth((fk - 0.06) / 0.25) * lerp(0.15, 1, night);
      if (glowLight) {
        // From the fire's side and a little above it; strongest at night, close to it.
        const L = Math.max(dist, 1);
        glowLight.position.set(cam.x + (fxp - cam.x) / L * 120, cam.y + 45, cam.z + (fzp - cam.z) / L * 120);
        glowLight.target.position.copy(cam);
        glowLight.intensity = GLOW_K * glowNear * night * g;
        glowLight.visible = true;
      }
      // T-4631: the lit smoke's light on every wall, and how much of the night's cool key is left.
      if (fillLight) { fillLight.intensity = PALL.fill * glowNear * night * g; fillLight.visible = true; }
      nightKey = 1 - PALL.keyTake * smooth(glowNear / PALL.keyAt) * sunNight;
      const far = camera.far ?? 20000;
      sky.scale.setScalar(Math.min(far * 0.85, 30000));
      sky.position.copy(cam);
      sky.visible = true;
      const veil = sky.userData.veil;
      veil.scale.copy(sky.scale); veil.position.copy(cam); veil.visible = lift > 0.02;
    } else {
      sky.visible = sky.userData.veil.visible = false; glowNear = 0; skyFire.k = 0; nightKey = 1;
      if (glowLight) glowLight.intensity = 0;
      if (fillLight) fillLight.intensity = 0;
    }
  }
  let glowNear = 0, nightKey = 1, skyClock = 0;
  const skyFire = { x: 0, z: 0, k: 0 };
  let chimneyAt = new THREE.Vector3(Infinity, 0, 0), chimneyClock = -1;
  function placeChimneys(camera) {
    camera.getWorldPosition(v3);
    if (chimneyAt.distanceToSquared(v3) < 900 && chimneyClock === minute) return;
    chimneyAt.copy(v3); chimneyClock = minute;
    let n = 0;
    const R2 = budget.chimneyR ** 2;
    for (const rec of recs) {
      if (n >= budget.chimneys) break;
      // T-3891: a frame house's chimney stands on its own from when its roof falls in (the kit's
      // own is gone with the roof), until, for some, it drops in its turn.
      if (rec.kind !== 'frame' || rec.named || !rec.st || !rec.cRoof) continue;
      if (rec.cplan?.chimney != null && rec.m >= rec.cplan.chimney) continue;
      if ((rec.x - v3.x) ** 2 + (rec.z - v3.z) ** 2 > R2) continue;
      chimneys.setMatrixAt(n++, chimneyMatrix(rec));
    }
    chimneys.count = n;
    if (n) chimneys.instanceMatrix.needsUpdate = true;
  }

  const listeners = new Set();
  // The burnt district's streets (fire-ground.js): the minute the fire reached each 16 m of the
  // district, read by the street materials, built once on the first fire time.
  let groundMap;
  const groundOf = () => {
    if (groundMap === undefined) { try { groundMap = buildGroundMap(map); } catch (err) { console.warn('[fire] ground', err); groundMap = null; } }
    return groundMap;
  };
  const api = {
    /** T-3816: the burning district's light near the eye, 0..1 (strongest by night, near it). */
    get glow() { return minute === null ? 0 : glowNear; },
    /** T-4631: the share of the night's key light the fire leaves here (world.js setFireKey): 1 with no fire. */
    get nightKey() { return minute === null ? 1 : nightKey; },
    /** T-4030: every building alight or still glowing, for the fire's light on the people
     *  (figure-light.js): fn(x, z, half, heat, embers), world metres, half its larger side. */
    eachLight(fn) {
      if (minute === null) return;
      for (const rec of afloat.length ? [...recs, ...afloat] : recs) {
        const st = rec.st;
        if (rec.kind === 'tree' || !st) continue;
        const heat = st.heat > 0.05 ? st.heat : 0, embers = st.embers > 0.1 ? st.embers : 0;
        if (heat || embers) fn(rec.x, rec.z, Math.max(rec.w ?? 0, rec.d ?? 0) / 2, heat, embers);
      }
    },
    /** T-3921: the burning district under the clouds: its heat's centre (x, z) and its
     *  strength k, 0..1, or null while nothing burns. sky-clouds.js setFire. */
    get skyFire() { return minute === null || !(skyFire.k > 0) ? null : skyFire; },
    map, group,
    get minute() { return minute; },
    get iso() { return minute === null ? null : isoOf(minute); },
    get rate() { return rate; },
    get active() { return minute !== null; },
    /** Set the fire time (minutes from 1871-10-08T00:00, or an ISO local time; null: the city before the fire). */
    set(t, { rate: r = 0 } = {}) {
      const m = typeof t === 'string' ? minutesOf(t) : t;
      rate = Number.isFinite(r) ? Math.max(0, r) : 0;
      if (m === null || m === undefined || !Number.isFinite(m)) {
        if (minute !== null) {
          minute = null;
          setFireGround(null, null);
          restoreCity();
          fx?.clear(); columns?.clear(); ground?.clear(); lotsAt = null;
          for (const l of lights) l.intensity = 0;
          if (glowLight) glowLight.intensity = 0;
          if (fillLight) fillLight.intensity = 0;
          nightKey = 1;
          if (sky) sky.visible = sky.userData.veil.visible = false;
          if (chimneys) chimneys.count = 0;
          collapse?.clear(); falls.length = 0;
          goods?.pose(null);
          group.visible = false;
          for (const fn of listeners) { try { fn(null); } catch { /* the listener's own */ } }
        }
        return api;
      }
      build();
      group.visible = true;
      // A jump in the fire time (a new stop, a QA stand) starts the drawn fire afresh.
      if (minute === null || Math.abs(m - minute) > 2) { fx.clear(); columns.clear(); collapse?.clear(); }
      lotsAt = null;
      if (tier() !== budgetTier) api.retier();
      bindCity(); bindNamed(); if (after) sideAll();
      minute = m; stateClock = Infinity;
      setFireGround(groundOf(), minute);
      stateAll(); lastMinute = minute;
      for (const fn of listeners) { try { fn(api.iso); } catch { /* the listener's own */ } }
      return api;
    },
    setRate(r) { rate = Number.isFinite(r) ? Math.max(0, r) : 0; return rate; },
    /** T-3863: the cellars still burning after the fire ({ share, smoke, full_h, out_h }), or null. */
    setCellars(c) {
      cellars = c && Number.isFinite(c.share) && c.share > 0 ? { share: c.share, smoke: c.smoke ?? 0.4, full_h: c.full_h ?? 24, out_h: c.out_h ?? 96 } : null;
      for (const rec of recs) rec.cellar = undefined;
      if (minute !== null) { stateAll(); lastMinute = minute; }
      return !!cellars;
    },
    /**
     * T-4150: the after-fire roam's ruins as the photographs of the days after show them
     * (data/fire/1871_after.json `ruins`: { shell_whole_share, walls_fall_share }), or null: the
     * ruins as the night left them. On: a smaller share of the stone and brick blocks stands whole
     * to its eave and a larger share is down to its stumps; the named structures whose walls stood
     * are cut to roofless broken shells; every shell is drawn with its inside (not on `light`); and
     * far off a ruin stands to its broken walls. The fire night (the Great Fire roam, its jaunt
     * stops) never sets it.
     */
    setAfter(o) {
      const next = o ? {
        shell_whole_share: Number.isFinite(o.shell_whole_share) ? o.shell_whole_share : SHELL_WHOLE_SHARE,
        walls_fall_share: Number.isFinite(o.walls_fall_share) ? o.walls_fall_share : null,
        inside: tier() !== 'light',
      } : null;
      if (JSON.stringify(next) === JSON.stringify(after)) return !!after;
      after = next;
      FIRE_UNIFORMS.uFireAfter.value = after ? 1 : 0;
      // T-4164: the broken tops are compiled into the after-fire roam's program only (FIRE_AFTER).
      for (const m of nearTaught) m.needsUpdate = true;
      for (const rec of recs) {
        if (rec.kind !== 'tree' && !rec.named) rec.wallsFall = hash01(`${rec.key}:walls`) < wallsFallShare();
        rec.cplan = null; rec.code = -1;
      }
      for (const en of nearEntries) { en.sections = null; en.code = -1; }
      for (const en of farEntries) en.code = -1;
      for (const en of detailEntries) en.code = -1;
      for (const nb of named) nb.code = -1;
      sideAll();
      if (minute !== null) { stateAll(); lastMinute = minute; }
      return !!after;
    },
    get after() { return !!after; },
    /**
     * T-3863: the burnt buildings within `radius` m of (e, n) at the fire time, nearest first, for
     * what lies in and about the ruins (fire-ruins.js): [{ key, kind, named, e, n, w, d, pts, base,
     * top, fall, roof, ash, wallsFall, smoke, embers, tc }]. Trees, and anything not yet burnt out, are not.
     */
    ruins(e, n, radius = 300) {
      if (minute === null) return [];
      const out = [], r2 = radius * radius;
      for (const rec of recs) {
        if (rec.kind === 'tree' || !rec.st || rec.m < 0) continue;
        const d2 = (rec.e - e) ** 2 + (rec.n - n) ** 2;
        if (d2 > r2 || rec.st.heat > 0.05) continue;
        if (rec.kind === 'frame' ? rec.st.fall < 0.9 : rec.st.roof < 0.95) continue;
        out.push({ key: rec.key, kind: rec.kind, named: rec.named ?? null, e: rec.e, n: rec.n, w: rec.w, d: rec.d, pts: cornersOf(rec),
          base: rec.base, top: rec.top, fall: rec.st.fall, roof: rec.st.roof, ash: rec.st.ash ?? 0, wallsFall: !!rec.wallsFall,
          smoke: rec.st.smoke, embers: rec.st.embers ?? 0, tc: rec.tc, dist: Math.sqrt(d2) });
      }
      out.sort((a, b) => a.dist - b.dist);
      return out;
    },
    /** T-3815: draw a moving thing alight (`fn` says each frame where its flames stand, or null
     *  while it is not burning). Returns the way to put it out. */
    alight(fn) { if (typeof fn !== 'function') return () => {}; alight.add(fn); return () => alight.delete(fn); },
    /** The river's burning hulls: `fn(iso)` lists them as fire records at a fire time (fleet.js); null: none. */
    setHulls(fn) { hullsAt = typeof fn === 'function' ? fn : null; if (minute !== null) lastMinute = null; },
    onFire(fn) { listeners.add(fn); try { fn(api.iso); } catch { /* its own */ } return () => listeners.delete(fn); },
    /** The minute (from 1871-10-08T00:00) the fire reaches a place, or null where it never burned. */
    catchAt: (e, n, key = null) => map.catchAt(e, n, key),
    /**
     * T-3751: has the fire been through a tree here (local metres)? Its leaves are gone some
     * minutes after the front reaches it (street-trees.js setBurnt draws it bare and charred);
     * a spared ground (the Ogden house's elms) keeps them. Catch minutes are cached by place.
     */
    treeBurnt(e, n) {
      if (minute === null) return false;
      const k = `${Math.round(e * 10)},${Math.round(n * 10)}`;
      let tc = treeCatch.get(k);
      if (tc === undefined) {
        tc = map.catchAt(e, n, null);
        // T-4149 (the owner's 1871 walk, 2026-12-11: "Trees burn with their buildings"): a tree by a
        // named structure the accounts time (burning_by: Field, Leiter's at eight, St. Paul's at ten
        // to ten) burns with it, not by the map's hour for its ground.
        let best = TREE_WITH_M;
        for (const nb of named) {
          const r = nb.rec, de = Math.max(0, Math.abs(e - r.e) - r.w / 2), dn = Math.max(0, Math.abs(n - r.n) - r.d / 2), d = Math.hypot(de, dn);
          if (d <= best && r.tc !== null && Number.isFinite(r.tc)) { best = d; tc = r.tc; }
        }
        treeCatch.set(k, tc);
      }
      return tc !== null && minute - tc >= TREE_BARE_MIN;
    },
    /**
     * T-3816: has the fire burned a named structure's front away (its charring past half)? Its door's
     * painted number goes with it (house-numbers.js setGone); before the fire, or where it never burned, no.
     */
    structureBurnt(id) {
      if (minute === null) return false;
      const nb = named.find((x) => x.id === id);
      if (!nb) return false;
      return burnState(nb.rec.kind, minute - nb.rec.tc, map.model).char > 0.5;
    },
    /**
     * T-3917: blow up the building `key` (a context building's id, one data/fire/1871.json `blasts`
     * names) now, if it has not gone already: a jaunt stage's powder going off at its own second.
     * True if it goes (or has gone).
     */
    blastNow(key) {
      if (minute === null) return false;
      const rec = recs.find((r) => r.key === key && r.blast !== null);
      if (!rec) return false;
      if (minute < rec.blast) { rec.blast = minute; rec.pendingBlast = true; lastMinute = null; }
      return true;
    },
    /** T-3917: has the building `key` been blown up with powder by now? */
    blown(key) { const rec = recs.find((r) => r.key === key); return !!rec?.blown; },
    /** The same, as 'YYYY-MM-DDTHH:MM'. */
    catchTime(e, n) { const m = map.catchAt(e, n); return m === null ? null : isoOf(m); },
    /** T-3816: the minute (fire-map.js's clock) the fire reaches a place, or null where it never burned. */
    catchMinute(e, n) { return map.catchAt(e, n); },
    /** The burnt district's ground (fire-ground.js buildGroundMap): its texture and box, or null. */
    ground() { return groundOf(); },
    /** What the fire is doing at a place now: { phase, heat, ... } ('none' outside the district). */
    stateAt(e, n) {
      const tc = map.catchAt(e, n);
      if (tc === null || minute === null) return { phase: 'none', tc };
      const st = burnState('frame', minute - tc, map.model, { rainAfter: Number.isFinite(map.rain) ? minute - map.rain : null });
      const phase = minute < tc ? 'before' : st.heat > 0.05 ? 'burning' : 'burnt';
      return { phase, tc, minutesToFront: tc - minute, ...st };
    },
    /**
     * T-3816: how far (m) from (e, n) the nearest building alight is, to its nearest side
     * (Infinity where none burns). The fire map's front passes over yards and streets too; what
     * a visitor sees burning is the buildings, so the fire clock's words go by this.
     */
    nearestAlight(e, n) {
      if (minute === null) return Infinity;
      let best = Infinity;
      for (const rec of recs) {
        if (rec.kind === 'tree' || !rec.st || !(rec.st.heat > 0.05)) continue;
        const d = Math.max(0, Math.hypot(rec.e - e, rec.n - n) - Math.max(rec.w ?? 0, rec.d ?? 0) / 2);
        if (d < best) best = d;
      }
      return best;
    },
    /**
     * The nearest building alight to (e, n), weighed by how hard it burns ({ e, n, d }: its centre and
     * its distance in metres), or null where none burns within `reach`. The fire clock's Go to the
     * fire's edge turns the visitor to face it (the 2026-12-05 playtest: it faced a dark factory).
     */
    nearestAlightAt(e, n, reach = 600) {
      if (minute === null) return null;
      let best = null, bestScore = Infinity;
      for (const rec of recs) {
        if (rec.kind === 'tree' || !rec.st || !(rec.st.heat > 0.05)) continue;
        const d = Math.hypot(rec.e - e, rec.n - n);
        if (d > reach) continue;
        // A big fire a little farther off is the one to face, not a smouldering shed beside you.
        const score = d / (0.35 + rec.st.heat * Math.min(2, Math.sqrt(rec.area ?? 100) / 10));
        if (score < bestScore) { bestScore = score; best = { e: rec.e, n: rec.n, d }; }
      }
      return best;
    },
    /** T-3816: metres from (e, n) to the nearest heap of the families' goods alight (fire-goods.js), or Infinity. */
    nearestGoodsAlight(e, n) {
      if (minute === null) return Infinity;
      let best = Infinity;
      for (const h of goods?.heaps ?? []) {
        if (!(h.st?.heat > 0.05) || minute < h.appear) continue;
        const d = Math.max(0, Math.hypot(h.e - e, h.n - n) - 1.6);
        if (d < best) best = d;
      }
      return best;
    },
    /**
     * T-3865: what of the fire is heard from (e, n): the `n` nearest buildings alight within `reach`
     * metres, nearest first, each { x, y, z, heat, area, d } (world metres, d to its nearest side,
     * y half way up it), and `far`, the rest of the district alight within reach summed as the roar
     * sums them (heat x size over 1 + (d / near)^2). Empty before the fire and where nothing burns.
     * `smoulder`: the nearest few buildings no longer alight but still glowing or smoking within
     * `smoulderReach`, each { x, y, z, glow, d } (glow from embers and smoke, 0..1), low on the ruin.
     */
    heard(e, n, { reach = 1500, count = 6, near = 25, size = 300, smoulderReach = 60, smoulderCount = 3 } = {}) {
      const out = { minute, sources: [], far: 0, nearest: Infinity, smoulder: [], falls: [] };
      if (minute === null) return out;
      const all = [], cold = [];
      for (const rec of afloat.length ? [...recs, ...afloat] : recs) {
        if (rec.kind === 'tree' || !rec.st) continue;
        const d = Math.max(0, Math.hypot(rec.e - e, rec.n - n) - Math.max(rec.w ?? 0, rec.d ?? 0) / 2);
        if (rec.st.heat > 0.05) { if (d < reach) all.push({ rec, d }); continue; }
        const glow = Math.min(1, Math.max(rec.st.embers ?? 0, (rec.st.smoke ?? 0) * 0.6));
        if (d < smoulderReach && glow > 0.05) cold.push({ rec, d, glow });
      }
      cold.sort((a, b) => a.d - b.d);
      for (const { rec, d, glow } of cold.slice(0, smoulderCount)) out.smoulder.push({ x: rec.x, y: rec.base + 1, z: rec.z, glow, d });
      all.sort((a, b) => a.d - b.d);
      for (let i = 0; i < all.length; i++) {
        const { rec, d } = all[i];
        if (i < count) out.sources.push({ x: rec.x, y: rec.base + (rec.top - rec.base) / 2, z: rec.z, heat: rec.st.heat, area: rec.area, d });
        else out.far += rec.st.heat * Math.min(4, Math.max(0.25, rec.area / size)) / (1 + (d / near) ** 2);
      }
      out.nearest = all.length ? all[0].d : Infinity;
      // T-3891: the pieces that fell lately, each once (by id): { id, kind, x, y, z, size, d, ageMs }.
      const now = performance.now();
      out.falls = falls.map((f) => ({ id: f.id, kind: f.kind, x: f.x, y: f.y, z: f.z, size: f.size,
        d: Math.hypot(f.x - e, -f.z - n), ageMs: now - f.t }));
      return out;
    },
    /** Rebuild the drawn fire for the current detail tier. */
    retier() {
      if (!fx) return;
      fx.dispose(); columns.dispose(); ground.dispose(); fx = null; columns = null; ground = null;
      own?.clear(); lights = []; glowLight = null; fillLight = null;
      sky?.userData.veil?.removeFromParent(); sky?.userData.veil?.material.dispose();
      sky?.removeFromParent(); sky?.geometry.dispose(); sky?.material.dispose(); sky = null;
      chimneys?.removeFromParent(); chimneys?.geometry.dispose(); chimneys?.material.dispose(); chimneys = null;
      goods?.dispose(); goods = null;
      collapse?.dispose(); collapse = null;
      rubble?.dispose(); rubble = null;
      for (const rec of recs) rec.emit = null;
      build();
    },
    update(dt, camera, { advance = true } = {}) {
      if (minute === null || !fx) return;
      const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;
      visual += step;
      FIRE_UNIFORMS.uFireTime.value = visual % 600;
      if (advance && rate > 0) minute += step * rate / 60;
      setFireGround(groundOf(), minute);
      if (context() !== city || buildings() !== namedLayer) { bindCity(); bindNamed(); if (after) sideAll(); lastMinute = null; }
      stateClock += step;
      if (lastMinute === null || (minute !== lastMinute && stateClock > 0.25)) {
        // T-3891: the pieces that fall are drawn as the clock runs on through them, not on a jump.
        if (camera) camera.getWorldPosition(eye);
        stateAll({ spawn: lastMinute !== null && minute > lastMinute && minute - lastMinute < 6 }); stateClock = 0;
        if (Math.floor(minute) !== Math.floor(lastMinute ?? -1)) for (const fn of listeners) { try { fn(api.iso); } catch { /* its own */ } }
        lastMinute = minute;
      }
      if (camera) { draw(step, camera); placeChimneys(camera); }
      if (collapse) { collapse.setNight(night); collapse.update(step); }
      if (rubble && camera) rubble.update(camera.getWorldPosition(eye));
    },
    /** Run the drawn fire on for `seconds` (the smoke and sparks fill in) without moving the fire time. */
    warm(seconds = 8, camera = null) {
      for (let t = 0; t < seconds; t += 1 / 15) api.update(1 / 15, camera, { advance: false });
    },
    snapshot() {
      const counts = { unburnt: 0, burning: 0, collapsing: 0, burnt: 0 };
      for (const rec of recs) {
        if (rec.kind === 'tree' || !rec.st) continue;
        if (rec.m < 0) counts.unburnt++;
        else if (rec.st.heat > 0.05) counts[rec.st.fall > 0.05 ? 'collapsing' : 'burning']++;
        else counts.burnt++;
      }
      return { iso: api.iso, minute, rate, buildings: recs.filter((r) => r.kind !== 'tree').length,
        // T-3869: the detail fronts' pieces the fire has bound, and how many of them are burnt or burning.
        fronts: { bound: detailEntries.length, touched: detailEntries.filter((en) => en.rec.st && en.rec.m >= 0).length },
        named: named.map((nb) => {
          // T-3802: how far its farthest flame stands clear of the structure (plan, and over the roof).
          let plan = 0, over = 0;
          if (nb.rec.mass) for (const e of emittersOf(nb.rec).list) { const c = clearOf(e, nb.rec.mass); plan = Math.max(plan, c.plan); over = Math.max(over, c.over); }
          return { id: nb.id, tc: isoOf(nb.rec.tc), fate: nb.rec.fate, heat: +(nb.rec.st?.heat ?? 0).toFixed(2), mass: nb.rec.massFrom, clear: { plan: +plan.toFixed(2), over: +over.toFixed(2) },
            // T-4150: its foot and the eave its shell is cut to (m), as the after-fire roam reads them.
            ground: +nb.ground.toFixed(2), eave: +((nb.rec.mass?.base ?? nb.rec.base) + nb.rec.h - nb.ground).toFixed(2), H: +nb.H.toFixed(2) };
        }),
        ...counts, active: active.length, ...(fx ? { fx: fx.counts, plume: columns.count, columns: columns.count, ground: ground.count } : {}),
        goods: goods?.counts() ?? null, hulls: afloat.filter((r) => r.st.heat > 0.05).length,
        lights: lights.filter((l) => l.visible && l.intensity > 0).length, chimneys: chimneys?.count ?? 0,
        collapse: collapse?.counts ?? null, falls: fallId, sky: sky?.visible ? +sky.material.uniforms.uK.value.toFixed(3) : 0 };
    },
    dispose() {
      api.set(null); unDaylight();
      fx?.dispose(); columns?.dispose(); ground?.dispose();
      sky?.userData.veil?.material.dispose();
      sky?.geometry.dispose(); sky?.material.dispose();
      chimneys?.geometry.dispose(); chimneys?.material.dispose();
      goods?.dispose(); collapse?.dispose(); rubble?.dispose();
      group.removeFromParent(); own?.removeFromParent();
    },
  };
  group.visible = false;
  return api;
}

const IDENTITY = new THREE.Matrix4();
