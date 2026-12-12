// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4161 — the town wet in the rain: darker, glossier ground and roofs, and standing water
 * in the streets and yards with the rain ringing on it.
 *
 * Kevin's leftovers list (2026-12-12, item S1 from PR 2711 / T-4035): "Rain: wet ground,
 * puddles, splashes, lightning, thicker haze in rain or snow, rain sound".
 *
 * ONE PATCH IN THREE'S LIT MATERIALS, LIKE THE CLOUDS' SHADE. `installRainWet` puts a few
 * lines into the standard/physical fragment shader (every MeshStandardMaterial in the town),
 * just before the light is worked out: when the town is wet (one shared uniform above 0) a
 * surface darkens, as water fills a porous surface's pores, and turns glossier, so it shows
 * the sky in it; faces turned up most, walls a little. Dry (the uniform 0) it is one branch
 * on a uniform and nothing else, so a dry town draws exactly as before.
 *
 * Standing water is only where a layer asks for it (`puddleGround(material)`: the streets,
 * the roads' paving and the yards' earth). There, on level ground, a slow world-space noise
 * leaves puddles that grow as the ground soaks: near-mirror water, flat, the rain's rings on
 * it while it falls. A roof, a step, a table never holds a puddle, because no such layer asks.
 * A layer that must stay dry whatever the weather (water, which is wet already; the rooms
 * indoors) sets `keepDry(material)`.
 *
 * The look is reconstructed (liberty L-weather-auto-4035): how dark and how glossy a wet
 * street goes is read from photographs of wet streets in general, not from a record of a day.
 */
import * as THREE from 'three';

// A uniform whose holder three copies per material but whose value it shares (see sky-clouds.js).
function shared(v) { v.clone = () => v; return v; }
/** x wetness 0..1, y standing water 0..1, z the rings' clock (s), w the rain on it 0..1. */
export const WET_UNIFORMS = Object.freeze({ chiWetP: { value: shared(new THREE.Vector4(0, 0, 0, 0)) } });

const WET_PARS = /* glsl */`
uniform vec4 chiWetP;
#ifdef CHI_PUDDLE
float chiWetHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float chiWetNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(chiWetHash(i), chiWetHash(i + vec2(1.0, 0.0)), u.x),
             mix(chiWetHash(i + vec2(0.0, 1.0)), chiWetHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
// The rain's rings on standing water: in each cell a drop lands at its own moment of each
// period and its ring runs out and fades; two scales of cell. Returns a tilt (x, z).
vec2 chiWetRings(vec2 p, float t) {
  vec2 g = vec2(0.0);
  for (int k = 0; k < 2; k++) {
    float s = k == 0 ? 2.7 : 4.1;
    vec2 q = p * s + float(k) * 19.7;
    vec2 c = floor(q);
    float h = chiWetHash(c + float(k) * 7.3);
    float ph = fract(t * (0.8 + 0.6 * h) + h);
    vec2 d = fract(q) - (0.25 + 0.5 * vec2(chiWetHash(c + 1.7), chiWetHash(c + 5.9)));
    float r = length(d);
    float x = (r - ph * 0.42) * 38.0;
    g += d / max(r, 1e-3) * (sin(clamp(x, -3.14159, 3.14159)) * (1.0 - ph) * (1.0 - ph));
  }
  return g;
}
#endif
`;

const WET_FRAGMENT = /* glsl */`
#ifndef CHI_DRY
if ( chiWetP.x > 0.001 ) {
  mat3 chiWV = transpose( mat3( viewMatrix ) );
  float chiUp = clamp( ( chiWV * normal ).y, 0.0, 1.0 );
  float chiW = chiWetP.x * mix( 0.3, 1.0, smoothstep( 0.2, 0.8, chiUp ) );
  // A rough, porous face (earth, brick, boards) darkens most; a glossy one barely.
  float chiPor = smoothstep( 0.35, 0.95, roughnessFactor );
  diffuseColor.rgb *= 1.0 - chiW * ( 0.1 + 0.32 * chiPor );
  roughnessFactor = mix( roughnessFactor, min( roughnessFactor, 0.3 + 0.25 * ( 1.0 - chiUp ) ), chiW * 0.85 );
  #ifdef CHI_PUDDLE
  if ( chiWetP.y > 0.001 && chiUp > 0.9 ) {
    vec2 chiXZ = ( cameraPosition - chiWV * vViewPosition ).xz;
    float chiN = chiWetNoise( chiXZ * 0.26 ) * 0.62 + chiWetNoise( chiXZ * 0.77 + 7.3 ) * 0.38;
    float chiT = 0.86 - 0.27 * chiWetP.y;
    float chiPud = smoothstep( chiT, chiT + 0.06, chiN ) * smoothstep( 0.9, 0.985, chiUp )
      * ( 1.0 - smoothstep( 140.0, 280.0, length( vViewPosition ) ) );
    if ( chiPud > 0.0 ) {
      diffuseColor.rgb *= 1.0 - 0.42 * chiPud;
      roughnessFactor = mix( roughnessFactor, 0.03, chiPud );
      metalnessFactor *= 1.0 - chiPud;
      vec2 chiR = chiWetP.w > 0.0 ? chiWetRings( chiXZ, chiWetP.z ) * ( 0.3 * chiWetP.w ) : vec2( 0.0 );
      normal = normalize( mix( normal, mat3( viewMatrix ) * normalize( vec3( chiR.x, 1.0, chiR.y ) ), chiPud ) );
    }
  }
  #endif
}
#endif
`;

let installed = false;
/** Put the wet into three's standard and physical materials. Once, before any of them compiles. */
export function installRainWet(problems = []) {
  if (installed) return WET_UNIFORMS;
  installed = true;
  const mark = '#include <lights_physical_fragment>';
  THREE.ShaderChunk.chi_wet_pars = WET_PARS;
  THREE.ShaderChunk.chi_wet_fragment = WET_FRAGMENT;
  for (const k of ['standard', 'physical']) {
    const lib = THREE.ShaderLib[k];
    if (!lib?.fragmentShader?.includes(mark) || !lib.fragmentShader.includes('void main() {')) {
      problems.push(`rain-wet: three's ${k} fragment shader moved; the town never looks wet`);
      continue;
    }
    lib.fragmentShader = lib.fragmentShader
      .replace('void main() {', '#include <chi_wet_pars>\nvoid main() {')
      .replace(mark, `#include <chi_wet_fragment>\n\t${mark}`);
    Object.assign(lib.uniforms, WET_UNIFORMS);
  }
  return WET_UNIFORMS;
}

/** A layer whose level ground holds standing water when it rains (streets, paving, yards). */
export function puddleGround(material) {
  if (!material) return material;
  material.defines = { ...(material.defines ?? {}), CHI_PUDDLE: '' };
  return material;
}
/** A layer the rain never wets (water itself; the rooms indoors). */
export function keepDry(material) {
  if (!material) return material;
  material.defines = { ...(material.defines ?? {}), CHI_DRY: '' };
  return material;
}

// How fast the town wets and dries, seconds (an e-fold): it soaks in a minute or so, the
// puddles fill more slowly, and it all dries slower still once the rain stops.
const WET_IN_S = 25, WET_OUT_S = 70, PUDDLE_IN_S = 60, PUDDLE_OUT_S = 120;

/**
 * The town's wetness, eased toward what the weather says (weather.js `wet`, `puddles`).
 * `snap` jumps straight there (a new arrival, a jump in time), so nobody arrives into a
 * rainstorm and watches the street slowly darken.
 */
export function createWetness() {
  const u = WET_UNIFORMS.chiWetP.value;
  const target = { wet: 0, puddles: 0, rain: 0 };
  let clock = 0, snapNext = true;
  const ease = (v, to, dt, inS, outS) => {
    const k = 1 - Math.exp(-dt / (to > v ? inS : outS));
    const n = v + (to - v) * k;
    return Math.abs(n - to) < 1e-3 ? to : n;
  };
  return {
    uniforms: WET_UNIFORMS,
    get wet() { return u.x; },
    get puddles() { return u.y; },
    /** What the weather wants: wetness and standing water 0..1, and the rain falling on it 0..1. */
    set({ wet = 0, puddles = 0, rain = 0, snap = false } = {}) {
      target.wet = Math.min(1, Math.max(0, Number(wet) || 0));
      target.puddles = Math.min(1, Math.max(0, Number(puddles) || 0));
      target.rain = Math.min(1, Math.max(0, Number(rain) || 0));
      if (snap) snapNext = true;
    },
    snap() { snapNext = true; },
    /** Once a frame. `dt` 0 (the town held) holds it where it is. */
    update(dt = 0) {
      const step = Math.max(0, Math.min(Number(dt) || 0, 1));
      if (snapNext) {
        snapNext = false;
        u.x = target.wet; u.y = target.puddles;
      } else if (step > 0) {
        u.x = ease(u.x, target.wet, step, WET_IN_S, WET_OUT_S);
        u.y = ease(u.y, target.puddles, step, PUDDLE_IN_S, PUDDLE_OUT_S);
      }
      // The rings' clock wraps on a whole number of seconds well inside float precision.
      clock = (clock + step) % 600;
      u.z = clock;
      u.w = u.y > 0 ? target.rain : 0;
    },
  };
}
