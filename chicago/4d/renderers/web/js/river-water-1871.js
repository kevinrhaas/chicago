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
 * Kevin, 2026-12-25, over the harbour: "the line of it is very sharp, i would think it would blur
 * blend with the clean water area". The harbour's brown was a box with a 30 m edge. It is now a
 * plume (chiRivPlume): full in the river's mouth, thinning with its distance from the channel, held
 * by the piers and the breakwater (its steps lie under their decks), and past the entrance
 * spreading, drifting downwind and breaking into streaks until the lake has it.
 *
 * So, inside the river and as far as its plume reaches, this adds to that material:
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
 * back and how far the plume carries are ours, bounded by the accounts of the river's state in 1871 and the panoramas' streaked
 * water; no photograph of the river's surface that day exists.
 */
import * as THREE from 'three';
import { ULTRA } from './ultra.js';

/** The shoreline north to south (plan.json `shoreline`, local E/N metres): west of it is river. */
const SHORE = [[499.72, 4262.13], [546.29, 3884.71], [638.19, 3392.44], [845.06, 2703.29], [1003.61, 1895.14], [1107.63, 1423.39], [1345.52, 1070.66], [1547.08, 644.06], [1695.25, 315.91], [1622.54, 184.61],
  [1574.11, 90.23], [1563.52, -258.49], [1343.67, -279.08], [1337.44, -689.34], [1340.41, -1325.23], [1348.46, -2178.56]];
/** The plume's reach, outside which its shader is skipped (E range, N range; metres). It is nothing well inside this. */
const PLUME_BOX = [1440, 3300, -900, 1100];
/** The harbour's walls (data/landmarks/research.json: north_pier_1871, south_pier_1871, breakwater_east_1871). */
const NORTH_PIER = { n: 198.5, e1: 2120 };
const BREAKWATER = { e0: 1830, n0: 121.5, e1: 2100, n1: 40 };
/** The Lake Park lagoon and basin's box (plan.json water_polygons), left to them: E range and north of which it stops. */
const LAGOON = [1150, 1380, -250];

// T-4693. The centre and deck axis come from the drawn crossing, as in
// swingBridgeRows. The obstruction radius, speed and eastward drift are
// illustrative, not a hydraulic reconstruction of 8 October.
export function clarkPier(doc) {
  const b = doc?.bridges?.find(row => /clark/i.test(row.name ?? row.id));
  if (!b?.center?.every(Number.isFinite) || b.center.length !== 2) return null;
  const deck = doc.walk_decks?.find(row => row.kind === 'bridge' && row.id === b.id);
  const [a, z] = deck?.axis_endpoints ?? [];
  if (!a || !z) return null;
  const de = z[0] - a[0], dn = z[1] - a[1], len = Math.hypot(de, dn);
  if (!(len > 10) || !Number.isFinite(len)) return null;
  const sign = dn < 0 ? -1 : 1;
  return new THREE.Vector4(b.center[0], -b.center[1], sign * dn / len, sign * de / len);
}

// A local analytic flow map. Potential flow around a round pier has zero
// through-flow at the surface. Stagger two advected samples half a cycle
// apart. Each resets only at zero weight. Keep the wind train independent.
const PIER_FLOW = /* glsl */`
uniform vec4 uChiClark;
uniform float uChiFlow;
vec2 chiPierCurrent(vec2 delta, vec2 axis) {
  float d2 = dot(delta, delta);
  float ratio = min(1.0, 25.0 / max(d2, 0.01));
  return 0.36 * ((1.0 + ratio) * axis - 2.0 * ratio * delta * dot(delta, axis) / max(d2, 0.01));
}
vec2 chiPierSlope(vec2 xz, float px) {
  vec2 delta = xz - uChiClark.xy;
  float d = length(delta);
  float weight = uChiFlow * smoothstep(4.9, 5.5, d) * (1.0 - smoothstep(13.0, 21.0, d))
               * (1.0 - smoothstep(0.12, 0.55, px));
  if (weight <= 0.0) return vec2(0.0);
  vec2 v = chiPierCurrent(delta, uChiClark.zw);
  vec2 phase = fract(uRivT / 4.0 + vec2(0.0, 0.5));
  vec2 p0 = delta - (phase.x - 0.5) * 4.0 * v;
  vec2 p1 = delta - (phase.y - 0.5) * 4.0 * v;
  vec2 a = vec2(4.9, 1.7), b = vec2(2.4, -3.9);
  vec2 s0 = sin(vec2(dot(a,p0),dot(b,p0)) + chiRivNoise(p0 * 0.6) * 3.0);
  vec2 s1 = sin(vec2(dot(a,p1),dot(b,p1)) + chiRivNoise(p1 * 0.6) * 3.0);
  vec2 s = mix(s0, s1, smoothstep(0.0, 1.0, abs(2.0 * phase.x - 1.0)));
  return weight * (s.x * a + s.y * b) * 0.014;
}
`;

const glslVec2Array = (pts) => pts.map(([e, n]) => `vec2(${e.toFixed(2)}, ${n.toFixed(2)})`).join(', ');

/**
 * Patch `material` (terrain.js's water material) for the river. Returns { update(dt) } to move the
 * waves, or null when there is no material. `windFrom` is the wind's compass bearing.
 */
export function patchRiverWater(material, { windFrom = 225, clouds = true, daylight = { value: 1 }, city = null, confidence = null } = {}) {
  if (!material || material.userData?.chiRiver) return material?.userData?.chiRiver ?? null;
  const uRivT = { value: 0 };
  const flow = (globalThis.__chicago4d?.streetRealism?.pierFlow ??
      (new URLSearchParams(globalThis.location?.search).get('pierFlow') === '1'));
  const glint = globalThis.__chicago4d?.streetRealism?.riverGlint ??
    (new URLSearchParams(globalThis.location?.search).get('riverGlint') === '1');
  const pivot = flow ? { value: new THREE.Vector4() } : null;
  const strength = { value: 0 };
  let lastPlan = null, found = false;
  // The clouds in the river's ripples: eight more texture taps a pixel, left to the tiers above light.
  const uRivCloud = { value: clouds ? 1 : 0 };
  // T-4942. The expensive flow and glint passes follow the requested tier
  // immediately. Ease only the reflected cloud colour and transmittance.
  let cloudTarget = uRivCloud.value;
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
    if (flow) {
      shader.uniforms.uChiClark = pivot;
      shader.uniforms.uChiFlow = strength;
    }
    // terrain.js declares vChiWorld, uSky, uCloudGain and chiCloudRefl; this needs them.
    if (!shader.fragmentShader.includes('varying vec3 vChiWorld') || !shader.fragmentShader.includes('chiCloudRefl')) return;
    // T-4709. The sky reflection already followed the waves, but the direct sun
    // lay on a repeating normal map. Compute the same slope once before lighting
    // so the existing shadowed BRDF sees those moving facets too. Keep the
    // original late path where the visit does not request the effect.
    const anchor = '#include <normal_fragment_maps>';
    const early = glint && shader.fragmentShader.includes(anchor);
    const surface = /* glsl */`
    vec2 chiRivEN = vec2(vChiWorld.x, -vChiWorld.z);
    float chiRivM = smoothstep(-6.0, 24.0, chiRivWest(chiRivEN));
    chiRivM = max(chiRivM, chiRivPlume(chiRivEN));
    // the lagoon and the basin are the shore work's
    chiRivM *= 1.0 - step(${LAGOON[0].toFixed(1)}, chiRivEN.x) * step(chiRivEN.x, ${LAGOON[1].toFixed(1)}) * step(chiRivEN.y, ${LAGOON[2].toFixed(1)});
    // derivatives first, in uniform control flow
    float chiRivPx = length(fwidth(vChiWorld.xz));
    vec2 chiRivP = vec2(0.0);
    vec3 chiRivN = vec3(0.0, 1.0, 0.0);
    float chiRivGlint = 1.0;
    if (chiRivM > 0.002) {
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
      ${flow ? 'sl += chiPierSlope(vChiWorld.xz, chiRivPx);' : ''}
      // and the material's own fine ripple map near the eye
      sl += 0.35 * (1.0 - smoothstep(15.0, 80.0, length(cameraPosition - vChiWorld))) * inverseTransformDirection(normal, viewMatrix).xz;
      chiRivP = p;
      chiRivN = normalize(vec3(-sl.x, 1.0, -sl.y));
      chiRivGlint = 0.55 + 0.45 * clamp(1.0 - length(sl) * 6.0, 0.0, 1.0);
    }
`;
    if (early) {
      shader.uniforms.uRivGlintOn = { get value() {
        return cloudTarget && !confidence?.enabled ? 1 : 0;
      } };
      shader.fragmentShader = 'uniform float uRivGlintOn;\n' + shader.fragmentShader.replace(anchor, /* glsl */`
    ${anchor}
    ${surface}
    if (uRivGlintOn > 0.5 && chiRivM > 0.002 && uRivDay > 0.0) {
      // A wider lobe stands in for the unresolved ripples further out. Ease
      // back to the original lake response near the plume's edge and at dusk.
      float influence = chiRivM * uRivDay * (1.0 - smoothstep(0.65, 2.0, chiRivPx));
      vec3 waveNormal = mat3(viewMatrix) * chiRivN;
      normal = normalize(mix(normal, waveNormal, 0.89 * influence));
      float width = 0.195 + 0.155 * smoothstep(0.025, 0.65, chiRivPx);
      roughnessFactor = mix(roughnessFactor, max(roughnessFactor, width), influence);
      chiRivGlint = mix(chiRivGlint, 0.84, influence);
    }
`);
    }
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
${flow ? PIER_FLOW : ''}
// How much of the river's water lies at a point of the harbour or the lake: 1 in the river's mouth, 0 in the clean lake.
float chiRivPlume(vec2 en) {
  if (en.x < ${PLUME_BOX[0].toFixed(1)} || en.x > ${PLUME_BOX[1].toFixed(1)} || en.y < ${PLUME_BOX[2].toFixed(1)} || en.y > ${PLUME_BOX[3].toFixed(1)}) return 0.0;
  // eddies: the point is read from a little way off, further the further out, and the whole slowly wanders
  float out1 = smoothstep(1600.0, 2300.0, en.x);
  vec2 wander = vec2(sin(uRivT * 0.0174533), cos(uRivT * 0.0122173)) * 9.0;
  vec2 q = en + wander;
  vec2 eddy = vec2(chiRivNoise(q / 170.0), chiRivNoise(q / 170.0 + 31.0)) - 0.5
    + 0.45 * (vec2(chiRivNoise(q / 61.0 + 7.0), chiRivNoise(q / 61.0 + 53.0)) - 0.5);
  vec2 p = en + eddy * mix(70.0, 210.0, out1);
  // off the channel's axis: straight out between the piers, then bent downwind (the wind's x is east, z south)
  float s = max(p.x - ${NORTH_PIER.e1.toFixed(1)}, 0.0);
  float axis = mix(160.0, 118.0, smoothstep(1640.0, 2110.0, p.x)) - uRivWind.y * 0.35 * s;
  float off = abs(p.y - axis);
  // in the dead water of the slips it hardly thins; in the open it thins faster, and the plume widens as it goes
  float slips = (1.0 - smoothstep(1595.0, 1630.0, en.x)) * smoothstep(-250.0, -50.0, en.y);
  float reach = mix(mix(430.0, 185.0, smoothstep(1660.0, 1800.0, en.x)), 900.0, slips) + 0.42 * s;
  float m = exp(-pow(off / reach, 2.0) * 1.35) * exp(-s / 430.0) * mix(1.0, 0.84, out1);
  // the walls hold it: less behind the north pier and behind the breakwater, the same again past their ends
  float past = smoothstep(1640.0, ${NORTH_PIER.e1.toFixed(1)}, en.x);
  m *= mix(1.0, mix(0.34, 1.0, past * past), smoothstep(${(NORTH_PIER.n - 5).toFixed(1)}, ${(NORTH_PIER.n + 5).toFixed(1)}, en.y));
  float wall = mix(${BREAKWATER.n0.toFixed(1)}, ${BREAKWATER.n1.toFixed(1)}, clamp((en.x - ${BREAKWATER.e0.toFixed(1)}) / ${(BREAKWATER.e1 - BREAKWATER.e0).toFixed(1)}, 0.0, 1.0));
  float along = smoothstep(${BREAKWATER.e0.toFixed(1)}, ${BREAKWATER.e1.toFixed(1)}, en.x);
  m *= mix(1.0, mix(0.55, 1.0, along * along), (1.0 - smoothstep(wall - 4.0, wall + 4.0, en.y)) * smoothstep(1684.0, 1765.0, en.x));
  // streaks of cleaner water drawn into it, most where it is half mixed
  float streak = chiRivNoise(vec2(p.x / 95.0, p.y / 24.0) + 3.0) - 0.5;
  m += streak * 0.9 * m * (1.0 - m) * out1;
  // no last edge: it eases to nothing
  m = clamp(m, 0.0, 1.0);
  return m * smoothstep(0.0, 0.22, m);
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
    ${early ? '' : surface}
    // T-4174: Ultra's reflections take the river at a third of the lake's weight (ultra.js).
    chiUltraW = mix(chiUltraW, ${ULTRA.riverWeight.toFixed(2)}, chiRivM);
    if (chiRivM > 0.002) {
      vec3 chiRivV = normalize(cameraPosition - vChiWorld);
      float chiRivFar = smoothstep(2.0, 12.0, chiRivPx);
      // the murk, lit as the water is: the body's light taken to a brown, opaque river
      vec3 chiRivMurk = vec3(0.088, 0.068, 0.036) / max(vec3(0.047, 0.067, 0.039), vec3(1e-3));
      vec3 chiRivBody = totalDiffuse * chiRivMurk * (0.9 + 0.2 * chiRivNoise(chiRivP / 3.1));
      // the sky and its clouds off each facet; one tilted down toward the bank takes the bank's dark
      vec3 chiRivRd = reflect(-chiRivV, chiRivN);
      float chiRivUp = chiRivRd.y;
      chiRivRd.y = max(chiRivRd.y, 0.004);
      vec4 chiRivCl = vec4(0.0, 0.0, 0.0, 1.0);
      if (uRivCloud > 0.0) chiRivCl = mix(chiRivCl, chiCloudRefl(normalize(chiRivRd)), uRivCloud);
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
  material.customProgramCacheKey = () => `${priorKey ? priorKey() : ''}|river-1871${flow ? '|pier-flow' : ''}${glint ? '|river-glint' : ''}`;
  material.needsUpdate = true;
  const handle = {
    uniform: uRivT,
    /** The clouds in the ripples on (the tiers above light) or off. */
    setClouds(on) { cloudTarget = on ? 1 : 0; },
    /** Move the waves on by dt seconds (kept small, so the float stays exact over a long visit). */
    update(dt) {
      if (Number.isFinite(dt) && dt > 0) {
        const step = Math.min(dt, 0.25);
        uRivT.value = (uRivT.value + step) % 3600;
        const delta = cloudTarget - uRivCloud.value;
        const amount = step / 1.2;
        uRivCloud.value = Math.abs(delta) <= amount + 1e-9 ? cloudTarget : uRivCloud.value + Math.sign(delta) * amount;
      }
      if (!flow) return;
      const plan = city?.()?.doc;
      if (plan !== lastPlan) {
        lastPlan = plan;
        const centre = clarkPier(plan);
        found = !!centre;
        if (found) pivot.value.copy(centre);
      }
      strength.value = found && cloudTarget && !confidence?.enabled ? 1 : 0;
    },
  };
  material.userData.chiRiver = handle;
  return handle;
}
