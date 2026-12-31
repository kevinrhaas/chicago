/**
 * structure-wear-1871.js — the 1871 named buildings worn like the street they stand in.
 *
 * The owner, 2026-12-25, at Lake and Franklin streets: "you can see how buildings all have this
 * uniform drab and then there are some that are clean and nice bright and it stands out as not
 * natural". The generic city is weathered by city-weather-1871.js; the buildings built one by one
 * (data/structures, drawn by buildings.js) wore their materials as they left the generator, so a
 * livery stable of pressed red brick stood new among sooted fronts. This patch lays the same light
 * coal smoke on their upright faces, in the same district field and the same measures, a little of
 * the street's dust at the foot, a few runs, and takes the raw edge off a pure red brick; and it
 * gives shaded walls the same warm light back from the street (CW_BOUNCE).
 *
 * It reads the page's two shared textures (the wear tile and the district field) and adds no draw,
 * no geometry and no texture. A building's colour, brick and form stay its record's own. The wear is
 * a reconstruction (docs/LIBERTIES.md L-1871-city-weathering-4025).
 */
import * as THREE from 'three';
import { grimeTexture } from './weathering.js';
import { CW_BOUNCE, sootState } from './city-weather-1871.js';
import { RAND_FRAG, RUNS } from './wall-close-1871.js';

/** The most the smoke takes of a wall's light, how far it dulls its colour, the foot's dust, a run. */
export const STRUCTURE_WEAR = Object.freeze({ soot: 0.2, grey: 0.26, foot: 0.3, run: 0.16 });

const VERT_DECL = '\nvarying vec3 vSwP;\nvarying vec3 vSwN;\n';
const VERT_BODY = `
  {
    vec4 swW = vec4(transformed, 1.0);
    vec3 swN = objectNormal;
    #ifdef USE_BATCHING
      swW = batchingMatrix * swW;
      swN = mat3(batchingMatrix) * swN;
    #endif
    #ifdef USE_INSTANCING
      swW = instanceMatrix * swW;
      swN = mat3(instanceMatrix) * swN;
    #endif
    vSwP = (modelMatrix * swW).xyz;
    vSwN = mat3(modelMatrix) * swN;
  }`;
const FRAG_DECL = `
varying vec3 vSwP;
varying vec3 vSwN;
uniform sampler2D uSwGrime;
uniform sampler2D uSwSoot;
uniform vec4 uSwBox;
uniform float uSwGround;
`;
const BOUNCE = (n) => `
  #if defined( STANDARD ) && defined( RE_IndirectDiffuse )
    reflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(${CW_BOUNCE.map((v) => v.toFixed(2)).join(', ')}), 1.0 - smoothstep(0.45, 0.7, abs(normalize(${n}).y)));
  #endif`;
const k = (v) => v.toFixed(2);
const WEAR_BODY = `
  {
    vec3 swN = normalize(vSwN);
    float swWall = 1.0 - smoothstep(0.45, 0.7, abs(swN.y));
    float swH = vSwP.y - uSwGround;
    if (swWall > 0.0) {
      vec2 swPl = vec2(abs(swN.x) > abs(swN.z) ? vSwP.z : vSwP.x, vSwP.y);
      vec4 swB = texture2D(uSwGrime, mat2(0.8, 0.6, -0.6, 0.8) * swPl * 0.053);
      vec4 swF = texture2D(uSwGrime, mat2(0.6, -0.8, 0.8, 0.6) * swPl * 0.41 + 0.37);
      float swSmoke = uSwBox.z > 0.0 ? 0.42 + 0.88 * texture2D(uSwSoot, (vec2(vSwP.x, -vSwP.z) - uSwBox.xy) * uSwBox.zw).r : 0.7;
      // some are kept better than others: a slow drift from block to block
      float swAge = 0.35 + 0.65 * texture2D(uSwGrime, vSwP.xz * 0.0031 + 0.19).r;
      vec3 c = diffuseColor.rgb;
      float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // a pure red is new paint or a fresh kiln's brick: under a city's smoke it goes brown
      float swRed = smoothstep(0.05, 0.16, c.r - 1.6 * max(c.g, c.b)) * swSmoke;
      c = mix(c, vec3(c.r * 0.86, max(c.g, c.r * 0.42), max(c.b * 0.85, c.r * 0.27)), clamp(0.8 * swRed, 0.0, 0.85));
      c = mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))) * vec3(1.02, 0.97, 0.9), clamp(0.24 * swSmoke * swAge, 0.0, ${k(STRUCTURE_WEAR.grey)}));
      // white lead and pale stone hold the soot first
      c *= mix(vec3(1.0), vec3(0.84, 0.81, 0.74), smoothstep(0.45, 0.8, lum) * swSmoke * swAge);
      c *= 1.0 + (swB.r - 0.5) * 0.16;
      c *= 1.0 - clamp(swSmoke * swAge * (0.12 + 0.07 * smoothstep(3.0, 16.0, swH)) * (0.35 + 1.3 * smoothstep(0.3, 0.8, swB.g)), 0.0, ${k(STRUCTURE_WEAR.soot)});
      c *= 1.0 - ${k(STRUCTURE_WEAR.run)} * swSmoke * cwRunsAt(vec2(swPl.x, swH), 0.61, swAge, swF.g);
      float swFoot = 1.0 - smoothstep(0.1, 0.5 + 2.0 * swB.r * swB.r, swH);
      c = mix(c, c * vec3(0.62, 0.55, 0.46) * (0.85 + 0.3 * swF.g), swFoot * ${k(STRUCTURE_WEAR.foot)} * (0.5 + 0.5 * swF.r) * swAge * 1.6 * step(-0.6, swH));
      diffuseColor.rgb = mix(diffuseColor.rgb, c, swWall);
    }
  }`;

function chain(material, key, patch) {
  const prior = material.onBeforeCompile;
  const own = typeof prior === 'function' && prior !== THREE.Material.prototype.onBeforeCompile;
  const priorKey = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey') ? String(material.customProgramCacheKey()) : own ? String(prior) : '';
  material.onBeforeCompile = (shader, renderer) => {
    if (own) prior.call(material, shader, renderer);
    patch(shader);
  };
  material.customProgramCacheKey = () => `${key}|${priorKey}`;
  material.needsUpdate = true;
  return material;
}

/** Glass and lamps are not walls: a pane keeps its polish. */
const wears = (m) => m?.isMeshStandardMaterial && !m.transparent && !(m.transmission > 0) && !(m.metalness > 0.6);

/** Wear a named building's opaque material (buildings.js `wear`, called as each batch material is made). */
export function wearStructure(material, { groundY = 3.2 } = {}) {
  if (!wears(material)) return material;
  const grime = { value: grimeTexture() }, ground = { value: groundY };
  return chain(material, 'chicago4d-structure-wear-1871', (shader) => {
    if (!shader.vertexShader.includes('#include <project_vertex>') || !shader.fragmentShader.includes('#include <color_fragment>')) return;
    Object.assign(shader.uniforms, { uSwGrime: grime, uSwSoot: sootState.field, uSwBox: sootState.box, uSwGround: ground });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>${VERT_DECL}`)
      .replace('#include <project_vertex>', `#include <project_vertex>${VERT_BODY}`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>${FRAG_DECL}${RAND_FRAG}${RUNS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>${WEAR_BODY}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>${BOUNCE('vSwN')}`);
  });
}

/** The street's warm light back on a shaded wall, for a material already worn (landmarks.js's massings). */
export function bounceWalls(material) {
  return chain(material, 'chicago4d-street-bounce-1871', (shader) => {
    if (!shader.vertexShader.includes('#include <project_vertex>')) return;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>${VERT_DECL}`)
      .replace('#include <project_vertex>', `#include <project_vertex>${VERT_BODY}`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSwP;\nvarying vec3 vSwN;')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>${BOUNCE('vSwN')}`);
  });
}
