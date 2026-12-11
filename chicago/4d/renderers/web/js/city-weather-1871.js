/**
 * city-weather-1871.js — T-4025: the generic 1871 city's walls and roofs, weathered building by
 * building, as the period's photographs show them.
 *
 * The owner, 2026-12-06: "improve the quality texture appearance of anything that looks off or bad
 * not photographic perfect". The context city (city-context.js: some sixty thousand placements of
 * seventeen kit forms, and the detail fronts round the stops, city-fronts.js) wore its atlas's
 * photographed brick, stone and clapboard under one flat tint a building: every frame house the
 * same clean white with the same dark shutters, every flat roof the same black. Carbutt's, Lovejoy
 * & Foster's and Copelin's views of Lake, Clark, State and Randolph streets show otherwise: paint
 * chalked and worn, the boards greyed where it has gone; stone and brick streaked under their
 * sills and darkened by soft-coal smoke; the lowest few feet of every wall splashed with the
 * street's mud; tin, gravel and tar roofs of many tones.
 *
 * ONE PATCH, NO BYTES. `weatherCity(material, opts)` wraps the kit atlas material (the near
 * instanced forms and the far merged tiles), the facade-row clones and the detail fronts' wall
 * materials. It reads the shared wear tile weathering.js already makes on the page (grimeTexture:
 * R blotches, G grain, B streaks long in v, A spots) in each face's own plane, at the scale of a
 * building, and wears the colour the face already has:
 *
 *   every wall   a broad blotch of age and repair; rain and soot runs down it; the street's mud
 *                splashed up its lowest metre (the walks and roadways of 1871 were planks and dirt)
 *   masonry      darkened by the city's coal smoke, more on an older front
 *   frame        the paint chalked toward a dull grey-white, worn through to grey boards in places
 *   roofs        tar, gravel or painted tin on a flat roof; silvered or brown shingles; blue, purple
 *                or green slate, each building its own, mottled
 *   shutters     a frame front's blinds painted green, black-green, bottle green or brown, building
 *                by building, and on about a third of them none at all (a plain sash instead)
 *
 * Each building's draw is seeded by its own colour (city-context.js gives every placement its tint
 * from its tone and place), so the near form and the far tile of one building wear the same roof
 * and the same age; a detail front, which wears another tint, takes its age from a smooth noise
 * along the street instead, so a ring's fronts carry no seam. No geometry, no attribute, no texture
 * is added: two taps of the shared 256 px tile and some forty operations a fragment.
 *
 * Everything here is a reconstruction (L-1871-city-weathering-4025): which building is how old,
 * which roof is tin and which gravel, the blinds' colours. The photographs show the kinds; they do
 * not record these buildings.
 */
import * as THREE from 'three';
import { grimeTexture } from './weathering.js';

/** Atlas rows of the kit's wall families (city_context_emit.py): brick, frame, stone, boards. */
const ROW = { brick: 0, timber: 1, stone: 2, weathered: 3, roofs: 4 };
/** The kit atlas's frame row: the window cells with and without blinds. */
const FRAME_SHUTTERED_COL = 6, FRAME_PLAIN_COL = 1;
/** Share of frame fronts drawn with a plain sash and no blinds. */
export const PLAIN_SASH_SHARE = 0.35;
const FAMILY = { brick: 0, frame: 1, clapboard: 1, timber: 1, stone: 2, painted: 2, weathered: 3, boards: 3 };

const patched = new WeakSet();

const VERT = `
varying vec3 vCwP;
varying vec3 vCwN;
varying vec4 vCwId;
uniform float uCwGround;
float cwHash(vec3 q) { return fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
`;

function vertexBody(atlas) {
  return `
  {
    vec4 cwW = vec4(transformed, 1.0);
    vec3 cwNo = objectNormal;
    #ifdef USE_INSTANCING
      cwW = instanceMatrix * cwW;
      cwNo = mat3(instanceMatrix) * cwNo;
    #endif
    cwW = modelMatrix * cwW;
    vCwP = cwW.xyz;
    vCwN = normalize(mat3(modelMatrix) * cwNo);
    // the building's own seed: its tint, as the near and far tiers both carry it (bytes)
    vec3 cwC = vec3(0.5);
    #if defined(USE_COLOR) || defined(USE_INSTANCING_COLOR)
      cwC = clamp(vColor.rgb, 0.0, 1.0);
    #endif
    float cwSeed = cwHash(floor(cwC * 255.0 + 0.5));
    float cwRow = -1.0, cwCol = -1.0, cwRoof = 0.0;
    ${atlas ? `
    #ifdef USE_MAP
      vec2 cwCell = floor(vMapUv * 8.0);
      cwRow = cwCell.y; cwCol = cwCell.x;
      if (cwRow > 3.5 && cwRow < 4.5 && cwCol < 2.5) cwRoof = cwCol + 1.0;
      // a frame front with no blinds: its shuttered window cell becomes the plain sash
      if (abs(cwRow - ${ROW.timber}.0) < 0.5 && abs(cwCol - ${FRAME_SHUTTERED_COL}.0) < 0.5 && fract(cwSeed * 13.7) < ${PLAIN_SASH_SHARE.toFixed(3)}) {
        float cwShift = (${FRAME_PLAIN_COL}.0 - ${FRAME_SHUTTERED_COL}.0) * 0.125;
        vMapUv.x += cwShift;
        #ifdef USE_NORMALMAP
          vNormalMapUv.x += cwShift;
        #endif
        #ifdef USE_AOMAP
          vAoMapUv.x += cwShift;
        #endif
        #ifdef USE_METALNESSMAP
          vMetalnessMapUv.x += cwShift;
        #endif
        #ifdef USE_ROUGHNESSMAP
          vRoughnessMapUv.x += cwShift;
        #endif
        cwCol = ${FRAME_PLAIN_COL}.0;
      }
    #endif` : ''}
    vCwId = vec4(cwSeed, cwRow, cwCol, cwRoof);
  }`;
}

/**
 * T-4075: the held interiors' ground floors. The kit's business blocks stand on a stone base whose
 * top (0.3 m up in commercial_3) covers the whole footprint, so a ground floor laid at the base
 * (interiors/lib/door.mjs) was drawn over by it: the shop's boards under a sunlit slab, white at
 * the room's exposure. While a building is held (interior-entry.js groundCut), every flat face of
 * the town's buildings a hand's breadth to half a metre over its ground floor, inside its walls,
 * is dropped. Its walls and the street's step stay, as do sills higher up.
 */
export const HOLD_CUT_MAX = 4;
export const HOLD_CUT_BAND_M = [0.05, 0.5];
const holdCut = {
  quads: { value: Array.from({ length: HOLD_CUT_MAX * 2 }, () => new THREE.Vector4()) },
  floors: { value: new Array(HOLD_CUT_MAX).fill(0) },
  count: { value: 0 },
};
/** `cuts` as interior-entry.js groundCut hands them: { pts: four [e, n], floor_y }, [] for none. */
export function setHoldCut(cuts = []) {
  const use = (Array.isArray(cuts) ? cuts : []).filter((c) => c?.pts?.length === 4 && Number.isFinite(c.floor_y)).slice(0, HOLD_CUT_MAX);
  use.forEach((c, i) => {
    const xz = c.pts.map(([e, n]) => [e, -n]);
    holdCut.quads.value[2 * i].set(xz[0][0], xz[0][1], xz[1][0], xz[1][1]);
    holdCut.quads.value[2 * i + 1].set(xz[2][0], xz[2][1], xz[3][0], xz[3][1]);
    holdCut.floors.value[i] = c.floor_y;
  });
  holdCut.count.value = use.length;
  return use.length;
}
export const holdCutState = holdCut;

const FRAG = `
uniform vec4 uCwHoldCut[${HOLD_CUT_MAX * 2}];
uniform float uCwHoldY[${HOLD_CUT_MAX}];
uniform float uCwHoldN;
uniform sampler2D uCwGrime;
uniform float uCwGround;
uniform float uCwFamily;
varying vec3 vCwP;
varying vec3 vCwN;
varying vec4 vCwId;
float cwNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  vec2 k = vec2(127.1, 311.7);
  float a = fract(sin(dot(i, k)) * 43758.5453), b = fract(sin(dot(i + vec2(1.0, 0.0), k)) * 43758.5453);
  float c = fract(sin(dot(i + vec2(0.0, 1.0), k)) * 43758.5453), d = fract(sin(dot(i + vec2(1.0, 1.0), k)) * 43758.5453);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
`;

function fragmentBody(atlas, front) {
  return `
  {
    vec3 cwN = normalize(vCwN);
    float cwUp = abs(cwN.y);
    float cwWall = 1.0 - smoothstep(0.45, 0.7, cwUp);
    if (uCwHoldN > 0.5 && cwUp > 0.9) {
      for (int i = 0; i < ${HOLD_CUT_MAX}; i++) {
        if (float(i) >= uCwHoldN) break;
        float cwHh = vCwP.y - uCwHoldY[i];
        if (cwHh < ${HOLD_CUT_BAND_M[0].toFixed(2)} || cwHh > ${HOLD_CUT_BAND_M[1].toFixed(2)}) continue;
        vec4 cwAB = uCwHoldCut[2 * i]; vec4 cwCD = uCwHoldCut[2 * i + 1];
        vec2 cwQ = vCwP.xz;
        float k1 = (cwAB.z - cwAB.x) * (cwQ.y - cwAB.y) - (cwAB.w - cwAB.y) * (cwQ.x - cwAB.x);
        float k2 = (cwCD.x - cwAB.z) * (cwQ.y - cwAB.w) - (cwCD.y - cwAB.w) * (cwQ.x - cwAB.z);
        float k3 = (cwCD.z - cwCD.x) * (cwQ.y - cwCD.y) - (cwCD.w - cwCD.y) * (cwQ.x - cwCD.x);
        float k4 = (cwAB.x - cwCD.z) * (cwQ.y - cwCD.w) - (cwAB.y - cwCD.w) * (cwQ.x - cwCD.z);
        if ((k1 >= 0.0 && k2 >= 0.0 && k3 >= 0.0 && k4 >= 0.0) || (k1 <= 0.0 && k2 <= 0.0 && k3 <= 0.0 && k4 <= 0.0)) discard;
      }
    }
    // the face's own plane: along it and up it on a wall, the ground plane on a roof
    vec2 cwPl = cwUp > 0.7 ? vCwP.xz : vec2(abs(cwN.x) > abs(cwN.z) ? vCwP.z : vCwP.x, vCwP.y);
    vec4 cwB = texture2D(uCwGrime, cwPl * vec2(0.085, 0.085));
    vec4 cwF = texture2D(uCwGrime, cwPl * vec2(0.55, 0.55) + 0.37);
    vec4 cwS = texture2D(uCwGrime, cwPl * vec2(0.23, 0.11) + 0.71);
    float cwSeed = ${front ? 'cwNoise(vCwP.xz * 0.075 + 3.1)' : 'vCwId.x'};
    float cwAge = 0.3 + 0.7 * fract(cwSeed * 7.31);
    float cwFam = ${front ? 'uCwFamily' : 'vCwId.y < 3.5 ? vCwId.y : -1.0'};
    vec3 cwT = diffuseColor.rgb;
    vec3 cwTint = vec3(1.0);
    #if defined(USE_COLOR)
      cwTint = max(vColor.rgb, vec3(0.04));
    #endif
    ${atlas ? `
    if (vCwId.w > 0.5) {
      // a roof: its own material and colour, not the walls' tint
      vec3 cwR = cwT / cwTint;
      float v = fract(cwSeed * 5.17);
      vec3 k = vec3(1.0);
      if (vCwId.w > 2.5) {
        float lum = dot(cwR, vec3(0.2126, 0.7152, 0.0722));
        if (v < 0.4) k = vec3(3.1, 3.05, 3.15);                    // tar and gravel, the gravel's grey
        else if (v < 0.68) k = vec3(1.55, 1.5, 1.45);              // tar, gone brown-black
        else if (v < 0.86) { cwR = vec3(lum) * vec3(4.2, 1.35, 0.9); }  // tin, red-oxide paint
        else { cwR = vec3(lum) * vec3(3.2, 3.25, 3.25); }           // tin, grey paint or bare
      } else if (vCwId.w > 1.5) {
        k = mix(vec3(0.9, 0.88, 0.84), vec3(1.32, 1.3, 1.28), v);  // shingles: brown to silvered grey
      } else {
        k = v < 0.34 ? vec3(0.92, 0.97, 1.08) : v < 0.67 ? vec3(1.04, 0.95, 1.03) : vec3(0.95, 1.01, 0.95);
      }
      cwR *= k * (0.84 + 0.32 * cwB.r) * (0.94 + 0.12 * cwF.g);
      diffuseColor.rgb = cwR;
    } else` : ''} if (cwWall > 0.0) {
      vec3 cwC = cwT;
      ${atlas ? `
      // a frame front's blinds, painted building by building
      if (abs(vCwId.y - ${ROW.timber}.0) < 0.5 && abs(vCwId.z - ${FRAME_SHUTTERED_COL}.0) < 0.5) {
        #ifdef USE_MAP
          vec2 cwL = fract(vMapUv * 8.0);
          float cwInX = step(0.19, cwL.x) * step(cwL.x, 0.31) + step(0.69, cwL.x) * step(cwL.x, 0.81);
          float cwInY = step(0.2, cwL.y) * step(cwL.y, 0.8);
          vec3 cwTx = cwT / cwTint;
          float cwLum = dot(cwTx, vec3(0.2126, 0.7152, 0.0722));
          if (cwInX * cwInY > 0.5 && cwLum < 0.2) {
            float s = fract(cwSeed * 3.71);
            vec3 cwPaint = s < 0.3 ? vec3(0.035, 0.07, 0.04) : s < 0.5 ? vec3(0.022, 0.027, 0.022)
              : s < 0.7 ? vec3(0.02, 0.06, 0.035) : s < 0.85 ? vec3(0.07, 0.04, 0.025) : vec3(0.08, 0.09, 0.075);
            cwC = cwPaint * (cwLum / 0.07) * (0.85 + 0.3 * cwF.g);
          }
        #endif
      }` : ''}
      float cwLumC = dot(cwC, vec3(0.2126, 0.7152, 0.0722));
      // a broad blotch of age and repair
      cwC *= 1.0 + (cwB.r - 0.5) * 0.2 * cwAge;
      float cwH = vCwP.y - uCwGround;
      if (cwFam > 0.5 && cwFam < 1.5) {
        // frame: the paint keeps its colour (a little more of it than the kit's pale tint shows) and
        // chalks paler with age; here and there, low down most, it has worn thin to the grey boards
        cwC = max(mix(vec3(cwLumC), cwC, 1.3), vec3(0.0));
        cwC = mix(cwC, mix(cwC, vec3(cwLumC), 0.45) * 1.05, 0.28 * cwAge);
        float cwWear = smoothstep(0.74 - 0.07 * cwAge, 0.82 - 0.07 * cwAge, cwF.r * 0.45 + cwS.a * 0.35 + cwS.g * 0.2)
          * (0.3 + 0.7 * cwAge) * (0.45 + 0.55 * (1.0 - smoothstep(0.5, 4.0, cwH)));
        cwC = mix(cwC, cwC * vec3(0.74, 0.7, 0.63) * (0.9 + 0.2 * cwF.g), cwWear * 0.55);
        cwC *= 1.0 - 0.2 * cwAge * smoothstep(0.5, 0.9, cwS.b);
      } else if (cwFam > -0.5 && cwFam < 2.5) {
        // masonry: soft-coal smoke and its runs down the face
        cwC *= 1.0 - 0.14 * cwAge;
        cwC *= 1.0 - 0.26 * cwAge * smoothstep(0.5, 0.9, cwS.b);
      } else {
        cwC *= 1.0 - 0.12 * cwAge * smoothstep(0.55, 0.9, cwS.b);
      }
      // the street's mud, splashed up the lowest metre
      float cwMud = (1.0 - smoothstep(0.08, 0.55 + 0.6 * cwF.r, cwH)) * (0.5 + 0.35 * cwAge);
      cwC = mix(cwC, cwC * vec3(0.56, 0.5, 0.42), cwMud);
      diffuseColor.rgb = mix(cwT, cwC, cwWall);
    }
  }`;
}

/**
 * Weather a MeshStandardMaterial of the 1871 context city.
 * `atlas`: the kit atlas (roof cells, the frame row's blinds) and seeded by the vertex or instance
 * colour; otherwise a detail front's wall of `family` (brick, stone, clapboard, painted), seeded by
 * place. `groundY` is the city's ground height (data/context/1871.json surface_heights_m.ground).
 */
export function weatherCity(material, { atlas = true, family = null, groundY = 3.2 } = {}) {
  if (!material || patched.has(material)) return material;
  patched.add(material);
  const front = !atlas;
  const prior = material.onBeforeCompile;
  const priorKey = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey')
    ? String(material.customProgramCacheKey()) : (typeof prior === 'function' && prior !== THREE.Material.prototype.onBeforeCompile ? String(prior) : '');
  const grime = { value: grimeTexture() }, ground = { value: groundY }, fam = { value: FAMILY[family] ?? -1 };
  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prior === 'function' && prior !== THREE.Material.prototype.onBeforeCompile) prior.call(material, shader, renderer);
    if (!shader.fragmentShader.includes('#include <color_fragment>') || !shader.vertexShader.includes('#include <project_vertex>')) return;
    shader.uniforms.uCwGrime = grime; shader.uniforms.uCwGround = ground; shader.uniforms.uCwFamily = fam;
    shader.uniforms.uCwHoldCut = holdCut.quads; shader.uniforms.uCwHoldY = holdCut.floors; shader.uniforms.uCwHoldN = holdCut.count;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${VERT}`)
      .replace('#include <project_vertex>', `#include <project_vertex>${vertexBody(atlas)}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${FRAG}`)
      .replace('#include <color_fragment>', `#include <color_fragment>${fragmentBody(atlas, front)}`);
  };
  material.customProgramCacheKey = () => `${priorKey}|chicago4d-city-weather-4025:${atlas ? 'atlas' : `front:${family}`}`;
  material.userData.cityWeather = atlas ? 'atlas' : `front:${family}`;
  material.needsUpdate = true;
  return material;
}
