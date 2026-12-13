/**
 * river-water-1871.js — T-4145: the 1871 river and harbour as water, not a mirror.
 *
 * Kevin's walk of the 1871 port, 2026-12-11: the river "is a mirror". The water sheet's one
 * material (terrain.js waterMaterial) is the lake's and the prairie creeks': a clear olive body, a
 * fine ripple map that calms to glass past a few tens of metres, and a Fresnel that hands most of
 * the surface to the sky. The working river of 1871, its sewers and packing houses emptying into
 * it, was brown and opaque (the period's commonplace; no source read for it here), and the tugs,
 * the propellers and the wind kept it ruffled from bank to bank, so the banks and hulls lay on it
 * as broken dark streaks rather than as a picture.
 *
 * So, inside the river and the harbour between the piers only, this adds to that material:
 *   - murk: the body's colour taken toward an opaque brown-olive, lit as the water already is;
 *   - ripples: a few short wind waves from the day's south-west wind (data/boats/vessels_1871.json
 *     `wind`), moving, in patches of rougher and calmer water, each wave faded where one pixel
 *     spans more than a fraction of it, so nothing swims or sparkles at a distance;
 *   - reflection breakup: the sky and clouds reflected off those ripples' facets, a facet tilted
 *     toward the bank and the hulls taking their dark, one tilted up the sky's light, and less of
 *     the sky overall than the lake gives (a rough, opaque river), never the whole surface.
 * Outside its mask the material is untouched, so the lake, the Lake Park lagoon and basin (the
 * shore work's, lagoon-1871.js, which acts only inside plan.json's `lake_park_lagoon`) keep theirs.
 *
 * It chains the material's onBeforeCompile (calling what was there first), injects before
 * `#include <opaque_fragment>`, reuses terrain.js's `vChiWorld`, names its own things uRiv / chiRiv,
 * and adds `|river-1871` to the program cache key. fleet.js applies it (the fleet is the 1871
 * port's own layer and is handed the terrain) and advances its clock.
 *
 * Reconstructed (L-river-water-1871-4145): the colour, the waves and how much sky the river gives
 * back are ours, bounded by the accounts of the river's state in 1871 and the panoramas' streaked
 * water; no photograph of the river's surface that day exists.
 */
import * as THREE from 'three';
import { ULTRA } from './ultra.js';

/** The shoreline north to south (plan.json `shoreline`, local E/N metres): west of it is river. */
const SHORE = [[1107.63, 1423.39], [1345.52, 1070.66], [1547.08, 644.06], [1695.25, 315.91], [1622.54, 184.61],
  [1574.11, 90.23], [1563.52, -258.49], [1343.67, -279.08], [1337.44, -689.34], [1340.41, -1325.23], [1348.46, -2178.56]];
/** The harbour between the piers, out into the lake (E range, N range; metres). */
const HARBOUR = [1480, 2150, -70, 330];
/** The Lake Park lagoon and basin's box (plan.json water_polygons), left to them: E range and north of which it stops. */
const LAGOON = [1150, 1380, -250];

const glslVec2Array = (pts) => pts.map(([e, n]) => `vec2(${e.toFixed(2)}, ${n.toFixed(2)})`).join(', ');

/**
 * Patch `material` (terrain.js's water material) for the river. Returns { update(dt) } to move the
 * waves, or null when there is no material. `windFrom` is the wind's compass bearing.
 */
export function patchRiverWater(material, { windFrom = 225, clouds = true, daylight = { value: 1 } } = {}) {
  if (!material || material.userData?.chiRiver) return material?.userData?.chiRiver ?? null;
  const uRivT = { value: 0 };
  // The clouds in the river's ripples: eight more texture taps a pixel, left to the tiers above light.
  const uRivCloud = { value: clouds ? 1 : 0 };
  // The waves run downwind: from the bearing the wind blows FROM, toward its opposite.
  const toB = ((windFrom + 180) % 360) * Math.PI / 180;
  // world x is east, world z is south
  const wind = new THREE.Vector2(Math.sin(toB), -Math.cos(toB));
  const prior = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prior === 'function' && prior !== THREE.Material.prototype.onBeforeCompile) prior.call(material, shader, renderer);
    shader.uniforms.uRivT = uRivT;
    shader.uniforms.uRivWind = { value: wind };
    shader.uniforms.uRivCloud = uRivCloud;
    shader.uniforms.uRivDay = daylight;
    // terrain.js declares vChiWorld, uSky, uCloudGain and chiCloudRefl; this needs them.
    if (!shader.fragmentShader.includes('varying vec3 vChiWorld') || !shader.fragmentShader.includes('chiCloudRefl')) return;
    shader.fragmentShader = `uniform float uRivT;
uniform vec2 uRivWind;
uniform float uRivCloud;
uniform float uRivDay;
const vec2 chiRivShore[${SHORE.length}] = vec2[${SHORE.length}](${glslVec2Array(SHORE)});
// How far (m) a point lies west of the shoreline: the river's side of it.
float chiRivWest(vec2 en) {
  if (en.y >= chiRivShore[0].y) return chiRivShore[0].x - en.x;
  for (int i = 0; i < ${SHORE.length - 1}; i++) {
    vec2 a = chiRivShore[i], b = chiRivShore[i + 1];
    if (en.y <= a.y && en.y >= b.y) return mix(a.x, b.x, (en.y - a.y) / (b.y - a.y)) - en.x;
  }
  return chiRivShore[${SHORE.length - 1}].x - en.x;
}
float chiRivHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float chiRivNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(chiRivHash(i), chiRivHash(i + vec2(1.0, 0.0)), f.x), mix(chiRivHash(i + vec2(0.0, 1.0)), chiRivHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// One wind wave's slope (d/dx, d/dz): wavelength lambda m, steepness a, its heading turned off the wind by ang.
vec2 chiRivWave(vec2 p, float lambda, float a, float ang, float px) {
  float c = cos(ang), s = sin(ang);
  vec2 d = vec2(uRivWind.x * c - uRivWind.y * s, uRivWind.x * s + uRivWind.y * c);
  float k = 6.2831853 / lambda, w = sqrt(9.81 * k);
  float fade = 1.0 - smoothstep(lambda * 0.12, lambda * 0.35, px);
  return d * (a * fade * cos(dot(d, p) * k - w * uRivT + lambda * 1.7));
}
` + shader.fragmentShader.replace('#include <opaque_fragment>', /* glsl */`
  {
    vec2 chiRivEN = vec2(vChiWorld.x, -vChiWorld.z);
    float chiRivM = smoothstep(-6.0, 24.0, chiRivWest(chiRivEN));
    float chiRivH = smoothstep(${HARBOUR[0].toFixed(1)}, ${(HARBOUR[0] + 40).toFixed(1)}, chiRivEN.x) * (1.0 - smoothstep(${(HARBOUR[1] - 120).toFixed(1)}, ${HARBOUR[1].toFixed(1)}, chiRivEN.x))
      * smoothstep(${HARBOUR[2].toFixed(1)}, ${(HARBOUR[2] + 30).toFixed(1)}, chiRivEN.y) * (1.0 - smoothstep(${(HARBOUR[3] - 30).toFixed(1)}, ${HARBOUR[3].toFixed(1)}, chiRivEN.y));
    chiRivM = max(chiRivM, chiRivH);
    // the lagoon and the basin are the shore work's
    chiRivM *= 1.0 - step(${LAGOON[0].toFixed(1)}, chiRivEN.x) * step(chiRivEN.x, ${LAGOON[1].toFixed(1)}) * step(chiRivEN.y, ${LAGOON[2].toFixed(1)});
    // T-4174: Ultra's reflections take the river at a third of the lake's weight (ultra.js).
    chiUltraW = mix(chiUltraW, ${ULTRA.riverWeight.toFixed(2)}, chiRivM);
    // derivatives first, in uniform control flow
    float chiRivPx = length(fwidth(vChiWorld.xz));
    if (chiRivM > 0.001) {
      vec3 chiRivV = normalize(cameraPosition - vChiWorld);
      // the waves' field warped a little, so their crossings never settle into a lattice
      vec2 p = vChiWorld.xz + (vec2(chiRivNoise(vChiWorld.xz / 7.0), chiRivNoise(vChiWorld.xz / 7.0 + 17.0)) - 0.5) * 3.0;
      // patches of rougher and calmer water, drifting downwind (cat's paws)
      float gust = chiRivNoise((p - uRivWind * uRivT * 0.9) / 26.0) * 0.65 + chiRivNoise((p + uRivWind.yx * uRivT * 0.4) / 9.0) * 0.35;
      gust = 0.45 + 0.9 * smoothstep(0.25, 0.8, gust);
      vec2 sl = chiRivWave(p, 7.3, 0.055, 0.0, chiRivPx)
        + chiRivWave(p, 3.9, 0.06, 0.5, chiRivPx)
        + chiRivWave(p, 2.3, 0.07, -0.45, chiRivPx)
        + chiRivWave(p, 1.3, 0.07, 0.9, chiRivPx)
        + chiRivWave(p, 0.71, 0.06, -0.8, chiRivPx)
        + chiRivWave(p, 0.43, 0.05, 0.25, chiRivPx);
      sl *= gust;
      // and the material's own fine ripple map near the eye
      sl += 0.35 * (1.0 - smoothstep(15.0, 80.0, length(cameraPosition - vChiWorld))) * inverseTransformDirection(normal, viewMatrix).xz;
      // far off, where the waves themselves are calmed away, their sum is a grazing-angle roughness
      float chiRivFar = smoothstep(2.0, 12.0, chiRivPx);
      vec3 chiRivN = normalize(vec3(-sl.x, 1.0, -sl.y));
      // the murk, lit as the water is: the body's light taken to a brown, opaque river
      vec3 chiRivMurk = vec3(0.088, 0.068, 0.036) / max(vec3(0.047, 0.067, 0.039), vec3(1e-3));
      vec3 chiRivBody = totalDiffuse * chiRivMurk * (0.9 + 0.2 * chiRivNoise(p / 3.1));
      // the sky and its clouds off each facet; one tilted down toward the bank takes the bank's dark
      vec3 chiRivRd = reflect(-chiRivV, chiRivN);
      float chiRivUp = chiRivRd.y;
      chiRivRd.y = max(chiRivRd.y, 0.004);
      vec4 chiRivCl = uRivCloud > 0.5 ? chiCloudRefl(normalize(chiRivRd)) : vec4(0.0, 0.0, 0.0, 1.0);
      vec3 chiRivSky = uSky * chiRivCl.a + chiRivCl.rgb * (uCloudGain * 0.6);
      chiRivSky = mix(uSky, chiRivSky, clamp(0.5 * uCloudReflK, 0.0, 1.0));
      // the haze is a colour for distance, not the sky's light: by night the river gives back little
      chiRivSky *= mix(0.1, 0.62, uRivDay);
      // T-4162: but the Moon it gives back, behind whatever cloud it mirrors
      chiRivSky += chiMoonRefl(chiRivRd) * chiRivCl.a;
      float chiRivBank = smoothstep(0.03, 0.13, chiRivUp);
      chiRivBank = mix(chiRivBank, 0.55, chiRivFar);
      vec3 chiRivRefl = mix(chiRivBody * 0.45, chiRivSky, chiRivBank);
      float chiRivF = 0.03 + 0.97 * pow(1.0 - clamp(dot(chiRivV, chiRivN), 0.0, 1.0), 5.0);
      chiRivF = min(chiRivF, mix(0.28, 0.24, chiRivFar));
      // the sun's glint stays the material's own, broken by the waves where they tilt it away
      float chiRivGlint = 0.55 + 0.45 * clamp(1.0 - length(sl) * 6.0, 0.0, 1.0);
      // the material's own specular is the sun's (or moon's) glint and a mirror of the environment:
      // keep the glint, broken by the waves, and only a little of the mirror
      vec3 chiRivSpec = reflectedLight.directSpecular * chiRivGlint * mix(0.5, 1.0, uRivDay) + reflectedLight.indirectSpecular * (0.2 * mix(0.25, 1.0, uRivDay));
      vec3 chiRivCol = chiRivBody * (1.0 - chiRivF) + chiRivRefl * chiRivF + chiRivSpec;
      outgoingLight = mix(outgoingLight, chiRivCol, chiRivM);
    }
  }
#include <opaque_fragment>
`);
  };
  const priorKey = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey') ? material.customProgramCacheKey.bind(material) : null;
  material.customProgramCacheKey = () => `${priorKey ? priorKey() : ''}|river-1871`;
  material.needsUpdate = true;
  const handle = {
    uniform: uRivT,
    /** The clouds in the ripples on (the tiers above light) or off. */
    setClouds(on) { uRivCloud.value = on ? 1 : 0; },
    /** Move the waves on by dt seconds (kept small, so the float stays exact over a long visit). */
    update(dt) { if (Number.isFinite(dt) && dt > 0) uRivT.value = (uRivT.value + Math.min(dt, 0.25)) % 3600; },
  };
  material.userData.chiRiver = handle;
  return handle;
}
