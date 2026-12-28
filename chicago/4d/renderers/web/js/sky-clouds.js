/**
 * Clouds in the sky — marched once into a sky picture, looked up every frame.
 *
 * The owner (2026-11-30): clouds only if they are "cinematic photographic match and
 * still play ok on low power pcs", and "they will need to look perfect at all times of
 * day and all seasons". So the clouds are a real volume, lit by the same sun and sky
 * the town is lit by, and the per-frame cost is one look-up per sky pixel.
 *
 * HOW
 * - A field of cumulus (in winter, stratocumulus) in a shell 1.2–3 km over the curved
 *   earth, above the 900 m the visitor can fly to, shaped by a tileable Perlin–Worley
 *   volume made on the GPU at boot (no file is shipped: the site budget is at its
 *   ceiling).
 * - The field is ray-marched ONCE into a panorama round the eye: radiance in rgb, and
 *   in alpha what is left of the sky behind (transmittance, plus the haze the air lays
 *   over a far cloud, which is sky colour by definition). The sky shader then draws
 *   `sky * a + rgb`.
 * - Every frame the picture is re-projected through a shell at the layer's middle
 *   height, so walking, flying and the wind's slow drift move the clouds with their
 *   parallax and no new march. When the eye or the drift has gone far enough that the
 *   shell stops standing in for the layer, a fresh picture is marched a few rows a
 *   frame in the background and cross-faded in over four seconds. Nothing pops.
 * - A change of hour or season relights everything at once (the PMREM bake does the
 *   same), so the new picture is marched whole in that same moment.
 * - The town's lighting and haze are untouched: the environment bake and the horizon
 *   sample read the sky with the clouds off.
 *
 * A LIBERTY, NOT A CLAIM: no weather record stands behind these clouds (liberty
 * L-sky-clouds in docs/LIBERTIES.md). They are the kind of sky a day of that season
 * generally has over Chicago, and the sun is always kept clear of them, so the shadows
 * in the town stay true to the sky over it.
 */

import * as THREE from 'three';
import { gradeAt, LOW_SUN_COLOR } from './time-of-day.js';

const EARTH_R = 6371000;
const DEG = Math.PI / 180;
// T-3921: how much of the sun a cloud's shadow takes at most (the rest is the light
// scattered forward through and round it).
const SHADE_K = 0.8;
const R_GLSL = EARTH_R.toFixed(1);
// The noon sun on a cloud in the dome's units per unit of exposure: the disc's radiance
// in Sky.js (vSunE * 19000 * Fex * 0.04) over its 6.8e-5 sr at a 60° sun, which is
// what the sunlit side of a cumulus is calibrated against.
const SUN_AT_NOON = 29;
const AMBIENT_K = 1.25;
const NOON_SUN = new THREE.Color(0xfff2dc);
const _lowSun = new THREE.Color(LOW_SUN_COLOR);
const _redSun = new THREE.Color(0xff6a3c);
const _sunCol = new THREE.Color();
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The regime for each season: layer heights (m), coverage, look, wind (m/s east, south). */
export const CLOUD_REGIMES = Object.freeze({
  // Fair-weather cumulus: flat bases at the condensation level, cauliflower tops.
  summer: { base: 1500, top: 3000, coverage: 0.36, puff: 1.0, flat: 0.0, density: 0.04, wisp: 0.4, wind: [5.5, 2.0] },
  spring: { base: 1300, top: 2700, coverage: 0.42, puff: 0.85, flat: 0.15, density: 0.04, wisp: 0.5, wind: [7.0, 1.5] },
  fall: { base: 1300, top: 2500, coverage: 0.42, puff: 0.7, flat: 0.3, density: 0.045, wisp: 0.5, wind: [7.0, -1.0] },
  // Stratocumulus: lower, flatter, wider rolls, more of the sky.
  winter: { base: 1200, top: 2000, coverage: 0.5, puff: 0.35, flat: 0.75, density: 0.05, wisp: 0.35, wind: [8.0, -2.5] },
});

const FULLSCREEN_VS = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// The noise volume: R Perlin fBm (the weather and the shape's low octave), G/B/A Worley
// fBm at three scales (the billows and the erosion). Tileable on all three axes.
const NOISE_FS = /* glsl */`
  precision highp float;
  varying vec2 vUv;
  uniform float uZ;
  vec3 h33(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yxx) * p.zyx);
  }
  float worley(vec3 p, float freq) {
    vec3 q = p * freq; vec3 id = floor(q); vec3 f = fract(q);
    float md = 1.0;
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
      vec3 o = vec3(float(x), float(y), float(z));
      vec3 c = mod(id + o, freq);
      vec3 r = o + h33(c + 7.31) - f;
      md = min(md, dot(r, r));
    }
    return 1.0 - sqrt(md);
  }
  vec3 grad(vec3 c) { return normalize(h33(c * 1.37 + 3.1) * 2.0 - 1.0); }
  float gnoise(vec3 q, float period) {
    vec3 i = floor(q); vec3 f = fract(q);
    vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    #define G(a,b,c) dot(grad(mod(i + vec3(a,b,c), period)), f - vec3(a,b,c))
    float n = mix(mix(mix(G(0.,0.,0.), G(1.,0.,0.), u.x), mix(G(0.,1.,0.), G(1.,1.,0.), u.x), u.y),
                  mix(mix(G(0.,0.,1.), G(1.,0.,1.), u.x), mix(G(0.,1.,1.), G(1.,1.,1.), u.x), u.y), u.z);
    #undef G
    return n;
  }
  float perlinFbm(vec3 p, float freq) {
    float s = 0.0, a = 1.0, w = 0.0;
    for (int o = 0; o < 5; o++) { s += a * gnoise(p * freq, freq); w += a; a *= 0.5; freq *= 2.0; }
    return s / w;
  }
  float remap(float v, float a, float b, float c, float d) { return c + (v - a) / (b - a) * (d - c); }
  void main() {
    vec3 p = vec3(vUv, uZ);
    // R: Perlin fBm stretched to fill 0..1 (the weather, and the shape's low octave).
    float pf = clamp(0.5 + perlinFbm(p, 4.0) * 1.6, 0.0, 1.0);
    float w1 = worley(p, 4.0), w2 = worley(p, 8.0), w3 = worley(p, 16.0), w4 = worley(p, 32.0);
    gl_FragColor = vec4(pf, w1 * 0.625 + w2 * 0.25 + w3 * 0.125,
      w2 * 0.625 + w3 * 0.25 + w4 * 0.125, w3 * 0.625 + w4 * 0.375);
  }`;

// Shared: the panorama's mapping. Azimuth from north (-Z) round to the east (+X);
// elevation on a square-root scale so the horizon, where clouds are small, gets rows.
export const PANO_GLSL = /* glsl */`
  const float CHI_PI = 3.141592653589793;
  const float CHI_EMIN = -0.035;
  vec2 chiPanoUV(vec3 d) {
    float az = atan(d.x, -d.z);
    float el = asin(clamp(d.y, -1.0, 1.0));
    return vec2(az / (2.0 * CHI_PI) + 0.5, sqrt(clamp((el - CHI_EMIN) / (0.5 * CHI_PI - CHI_EMIN), 0.0, 1.0)));
  }
  vec3 chiPanoDir(vec2 uv) {
    float el = CHI_EMIN + uv.y * uv.y * (0.5 * CHI_PI - CHI_EMIN);
    float az = (uv.x - 0.5) * 2.0 * CHI_PI;
    return vec3(sin(az) * cos(el), sin(el), -cos(az) * cos(el));
  }
  // Distance along d from p to the shell 'alt' metres over the curved earth. Written so
  // float32 holds it: c is expanded rather than |o|^2 - r^2, and the forward root is
  // taken as -c / (b + sqrt(h)), which does not cancel.
  float chiShell(vec3 p, vec3 d, float alt) {
    const float R = ${R_GLSL};
    float b = p.x * d.x + (R + p.y) * d.y + p.z * d.z;
    float c = p.x * p.x + p.z * p.z + (p.y - alt) * (2.0 * R + p.y + alt);
    float h = b * b - c;
    if (h < 0.0) return -1.0;
    if (c < 0.0) return -c / (b + sqrt(h));
    float t = -b - sqrt(h);
    return t > 0.0 ? t : -1.0;
  }
  // Height over the curved earth of a point within a few hundred km of the town.
  float chiHeight(vec3 p) { return p.y + dot(p.xz, p.xz) / (2.0 * ${R_GLSL}); }`;

/** T-4621: the clear gap round the sun. How far the finer noise moves its edge (as a share
 *  of the radius either way), the share of the radius that stays clear whatever the noise, and
 *  the furthest the edge may start, in radii. */
export const SUN_GAP = Object.freeze({ ragged: 0.9, clear: 0.6, far: 2.9 });

// The march. One texel = one ray from uEye.
const MARCH_FS = /* glsl */`
  precision highp float;
  precision highp sampler3D;
  varying vec2 vUv;
  uniform sampler3D uNoise;
  uniform samplerCube uSkyCube;
  uniform vec3 uEye;
  uniform vec2 uField;          // the wind's offset of the field at this picture's moment
  uniform vec3 uSunDir;
  uniform vec3 uSunRad;         // sunlight on the cloud, in the sky's own units
  uniform float uSunElev;       // radians
  uniform vec2 uHoleXZ;         // where the sun's line from the eye crosses the layer
  uniform float uHoleR;
  uniform float uHoleK;         // T-4035: 1 keeps the sun clear; 0 (an overcast) does not
  uniform float uBase, uTop, uCoverage, uPuff, uFlat, uDensity, uSeed, uWisp;
  uniform float uSteps;
  uniform float uVis;           // haze visibility, m
  uniform float uAmbientK;
  uniform float uSunK;
  uniform float uDebug;
  #ifdef CHI_CLOUD_RIMS
    uniform float uCloudRims;
  #endif
  uniform float uLightK;        // the sun's path is thinner than the view's (multiple scattering)
  uniform float uDetailK, uDetailScale, uShapeScale, uWeatherK, uMsK, uEdgeK;
  ${PANO_GLSL}
  float remap(float v, float a, float b, float c, float d) { return c + (v - a) / (b - a) * (d - c); }
  float sat(float v) { return clamp(v, 0.0, 1.0); }
  float hg(float c, float g) { float g2 = g * g; return (1.0 - g2) / (4.0 * CHI_PI * pow(1.0 + g2 - 2.0 * g * c, 1.5)); }

  float weather(vec2 xz) {
    vec2 q = xz + uField;
    float a = texture(uNoise, vec3(q / 41000.0 + uSeed, 0.37)).r;
    float b = texture(uNoise, vec3(q.yx / 17300.0 - uSeed, 0.71)).r;
    float c = a * 0.65 + b * 0.35;
    // The sun is kept clear: no cloud stands between it and the eye. The gap's edge
    // is the field's own noise, so it reads as a break in the cloud, not a circle.
    // T-4621: that noise is 17 km across, so over a gap of a few hundred metres it was
    // one value and the edge a circle ("the sun's glow punches a hard round hole in the
    // clouds", audit 93-15). A finer field (features of some hundreds of metres) now
    // pushes the edge in and out by more than the gap's own width: tongues of cloud reach
    // toward the sun and bays open away from it. The disc keeps SUN_GAP.clear of the
    // radius clear whatever the noise. Read only near the gap: one fetch there, none elsewhere.
    float hole = 1.0;
    float gap = length(xz - uHoleXZ);
    if (uHoleK > 0.0 && gap < uHoleR * 6.0) {
      float f = texture(uNoise, vec3(q / 2900.0 + uSeed * 2.3, 0.19)).r;
      float reach = clamp(0.75 + 0.5 * b + ${SUN_GAP.ragged.toFixed(2)} * (f - 0.5), ${(1 / SUN_GAP.far).toFixed(4)}, ${(1 / SUN_GAP.clear).toFixed(4)});
      hole = mix(1.0, smoothstep(uHoleR, uHoleR * 2.0, gap * reach), uHoleK);
    }
    return sat(remap(c, 1.0 - uCoverage * 1.25, 1.0, 0.0, uWeatherK)) * hole;
  }

  // How wispy the cloud is here, 0..1: whole stretches of the field (several km across,
  // drifting with it) are thin, streaked and torn rather than heaped. uWisp is the share.
  float wispAt(vec2 xz) {
    if (uWisp <= 0.0) return 0.0;
    vec2 q = xz + uField;
    float w = texture(uNoise, vec3(q / 23000.0 - uSeed * 1.7, 0.53)).r;
    return smoothstep(1.0 - uWisp - 0.12, 1.0 - uWisp + 0.12, w);
  }

  float density(vec3 p, bool fine) {
    float h = chiHeight(p);
    float hf = (h - uBase) / (uTop - uBase);
    if (hf < 0.0 || hf > 1.0) return 0.0;
    float cov = weather(p.xz);
    if (cov <= 0.002) return 0.0;
    float wsp = wispAt(p.xz);
    // A wisp spreads thinner and wider than a heap of the same water.
    cov = sat(cov * (1.0 + 0.4 * wsp));
    float flatK = max(uFlat, wsp);
    // Tall where the cover is thick: each cloud reaches its own height. A wisp is a thin
    // sheet in the layer's lower part.
    float reach = mix(0.35, 1.0, sat(cov * 1.4)) * mix(1.0, 0.55, flatK) * mix(1.0, 0.6, wsp);
    float prof = smoothstep(0.0, 0.06, hf) * (1.0 - smoothstep(reach * mix(0.35, 0.75, flatK), reach, hf));
    vec3 q = vec3(p.x + uField.x, h, p.z + uField.y);
    vec4 n = texture(uNoise, q / vec3(uShapeScale, uShapeScale * 0.65, uShapeScale) + uSeed);
    // Perlin–Worley: the Perlin octave dilated by the Worley cells into billows.
    float shape = sat(remap(n.r, n.g - 1.0, 1.0, 0.0, 1.0));
    if (wsp > 0.01) {
      // Streaks: the same noise drawn out along the wind, squeezed across it.
      vec4 s = texture(uNoise, vec3(q.x / (uShapeScale * 2.6), q.y / (uShapeScale * 0.4), q.z / (uShapeScale * 0.7)) + uSeed * 2.3);
      shape = mix(shape, sat(remap(s.r, s.b - 1.0, 1.0, 0.0, 1.0)), wsp);
    }
    float d = sat(remap(shape * prof, 1.0 - cov, 1.0, 0.0, 1.0));
    if (d <= 0.0) return 0.0;
    if (fine) {
      vec4 e = texture(uNoise, q / uDetailScale + vec3(0.0, 0.0, uSeed * 3.0));
      float detail = e.g * 0.625 + e.b * 0.25 + e.a * 0.125;
      // Wispy and torn at the base, cauliflower above (a wisp is torn all through).
      detail = mix(detail, 1.0 - detail, sat(hf * 4.0) * (1.0 - wsp));
      d = sat(remap(d, detail * uDetailK * mix(uPuff, 1.0, wsp) + 0.04, 1.0, 0.0, 1.0));
    }
    // Water content climbs steeply inside a cloud's skin: a sharp edge, a solid body.
    // A wisp's edge is soft and its body thin enough to see the sky through.
    return sat(d * mix(uEdgeK, 1.5, wsp)) * uDensity * mix(1.0, 0.55, wsp);
  }

  float sunVisible(float h) {
    // After sunset for the eye, the sun still lights a cloud high enough.
    float dip = acos(${R_GLSL} / (${R_GLSL} + max(h, 0.0)));
    return smoothstep(-dip - 0.006, -dip + 0.004, uSunElev);
  }

  void main() {
    vec3 dir = chiPanoDir(vUv);
    float t0 = chiShell(uEye, dir, uBase);
    float t1 = chiShell(uEye, dir, uTop);
    if (t0 < 0.0 || t1 < 0.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
    t1 = min(min(t1, t0 + 32000.0), 140000.0);
    if (t0 >= t1) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
    if (uDebug > 0.5 && uDebug < 1.5) {
      vec3 pb = uEye + dir * t0;
      vec2 q = pb.xz + uField;
      float a = texture(uNoise, vec3(q / 41000.0 + uSeed, 0.37)).r;
      vec4 n = texture(uNoise, vec3(pb.x, uBase, pb.z) / vec3(5200.0, 3400.0, 5200.0) + uSeed);
      gl_FragColor = vec4(a, n.r, n.g, weather(pb.xz));
      return;
    }
    // A step that changes smoothly with elevation: a whole number of steps would
    // change it in jumps, and every jump would draw a band across the clouds.
    float steps = uSteps * mix(1.0, 1.6, 1.0 - sat(dir.y * 3.0));
    float ds = (t1 - t0) / steps;
    // A fixed dither per texel: the picture is still, so the grain is too. White
    // noise, not a gradient pattern: stretched over the sky, a patterned dither
    // reads as hatching on the clouds.
    float jit = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    float t = t0 + ds * jit;
    float cosT = dot(dir, uSunDir);
    // Two lobes: the silver lining toward the sun, and a soft back-scatter.
    float ph1 = mix(hg(cosT, -0.25), hg(cosT, 0.78), 0.62);
    float ph2 = mix(hg(cosT, -0.12), hg(cosT, 0.39), 0.62);
    vec3 ambTop = textureLod(uSkyCube, vec3(0.0, 1.0, 0.0), 0.0).rgb * 0.5
      + (textureLod(uSkyCube, normalize(vec3(1.0, 0.6, 0.0)), 0.0).rgb
       + textureLod(uSkyCube, normalize(vec3(-1.0, 0.6, 0.0)), 0.0).rgb
       + textureLod(uSkyCube, normalize(vec3(0.0, 0.6, 1.0)), 0.0).rgb
       + textureLod(uSkyCube, normalize(vec3(0.0, 0.6, -1.0)), 0.0).rgb) * 0.125;
    vec3 ambLow = ambTop * 0.5;
    if (uDebug > 1.5) { gl_FragColor = vec4(ambTop, 1.0); return; }
    float T = 1.0;
    vec3 L = vec3(0.0);
    float skyK = 0.0;
    for (int i = 0; i < 160; i++) {
      if (t >= t1 || T < 0.01) break;
      vec3 p = uEye + dir * t;
      float sigma = density(p, true);
      if (sigma > 0.0) {
        float hf = sat((chiHeight(p) - uBase) / (uTop - uBase));
        // Light toward the sun: six steps, each longer than the last.
        float tau = 0.0;
        float ls = 70.0;
        vec3 lp = p;
        for (int j = 0; j < 6; j++) {
          lp += uSunDir * ls;
          tau += density(lp, j < 2) * ls * uLightK;
          ls *= 1.7;
        }
        float sv = sunVisible(chiHeight(p));
        // Single scattering, then the light a thick cloud diffuses through itself: a
        // nearly white body reflects most of what falls on it, which a single bounce
        // would leave four or five times too dark.
        float through = exp(-tau * 0.5);
        vec3 sun = uSunRad * sv * (exp(-tau) * ph1 + 0.5 * through * ph2
          + uMsK * mix(0.45, 1.0, hf) * (0.12 + 0.88 * exp(-tau * 0.12)) * (1.0 / (4.0 * CHI_PI)));
        // Powder: the sunward skin of a thick cloud is darker than its depth suggests.
        sun *= mix(1.0, 1.0 - exp(-sigma * 140.0), 0.5 * sat(1.0 - cosT));
        vec3 amb = mix(ambLow, ambTop, pow(hf, 0.6)) * uAmbientK;
        #ifdef CHI_CLOUD_RIMS
          // T-4710. The sun can reach a thin shoulder much more easily than a
          // dense base. Reuse the optical depth along the six light samples.
          // At low sun the long air path preferentially removes short wavelengths.
          // Leave the dome's blue fill in the shade and let the exposed shoulder
          // take the warm light. These are display estimates (L-sky-clouds-3900).
          vec3 direct = mix(vec3(0.28), vec3(1.75, 1.09, 0.54), through);
          sun *= mix(vec3(1.0), direct, uCloudRims);
          amb *= 1.0 - uCloudRims * (0.38 - 0.21 * hf);
        #endif
        vec3 S = (sun * uSunK + amb) * sigma;
        float a = exp(-sigma * ds);
        vec3 Sint = (S - S * a) / sigma;
        float air = exp(-t / uVis);
        L += T * Sint * air;
        skyK += T * (1.0 - a) * (1.0 - air);
        T *= a;
      }
      t += ds;
    }
    gl_FragColor = vec4(L, T + skyK);
  }`;

// T-3921: the clouds' shadow on the town. One texel = one sun ray crossing the layer's
// middle at (x, z): the light through the cloud it meets, from the same field, with the
// same clear gap round the eye's own sun. The march's own functions; a coarser read
// (no erosion), since a cloud's shadow on the ground is soft by tens of metres.
const SHADOW_FS = MARCH_FS.slice(0, MARCH_FS.indexOf('  void main() {')) + /* glsl */`
  uniform vec2 uShadeC;         // the texture's centre at the layer's middle
  uniform float uShadeHalf;     // half its side, m
  uniform float uMid;
  void main() {
    vec2 xz = uShadeC + (vUv - 0.5) * 2.0 * uShadeHalf;
    vec3 d = uSunDir;
    float dy = max(d.y, 0.06);
    // From the layer's base to its top along the sun's line, through this point.
    vec3 p0 = vec3(xz.x, uMid, xz.y) - d * ((uMid - uBase) / dy);
    float len = (uTop - uBase) / dy;
    float ds = len / 10.0;
    float tau = 0.0;
    for (int i = 0; i < 10; i++) {
      vec3 p = p0 + d * (ds * (float(i) + 0.5));
      tau += density(p, false) * ds;
    }
    // Fades to no shadow at the texture's edge, so its square never shows.
    vec2 e = abs(vUv - 0.5) * 2.0;
    float edge = 1.0 - smoothstep(0.8, 1.0, max(e.x, e.y));
    float T = mix(1.0, exp(-tau * 0.6), edge);
    gl_FragColor = vec4(T, T, T, 1.0);
  }`;

// T-4631: how much of their own (the Moon's, the sun's) light the clouds lose under a burning
// city, from the fire's strength under them (city-fire.js skyFire.k: about a third with one
// district alight by night, 1 with the city; never over 0.15 by day). All of CHI_FIRE_DIM of it
// from a strength of 0.6 up. Reconstructed (L-1871-fire-look-4631).
const FIRE_PALL_GLSL = /* glsl */`
  const float CHI_FIRE_DIM = 0.93;
  float chiFirePall(float k) { return smoothstep(0.0, 0.6, k); }`;

// What the sky shader adds. `direction` is the sky's own view ray.
export const SKY_UNIFORMS_GLSL = /* glsl */`
  uniform sampler2D uCloudA;
  uniform sampler2D uCloudB;
  uniform vec3 uCloudEyeA;
  uniform vec3 uCloudEyeB;
  uniform vec2 uCloudShiftA;
  uniform vec2 uCloudShiftB;
  uniform float uCloudMix;
  uniform float uCloudOn;
  uniform float uCloudGain;
  uniform float uCloudMid;
  uniform sampler3D uCloudNoise;
  uniform vec2 uCloudField;
  uniform float uCloudDetail;
  uniform vec4 uCloudTexel;     // 1/w, 1/h, w, h of the sky picture
  uniform float uCloudCubic;    // 1: a cubic B-spline look-up (a smaller picture)
  uniform vec3 uCloudFire;      // T-3921: a fire under the clouds: x, z, strength
  uniform float uCloudSunGap;   // T-4035: 1 thins cloud off the disc; 0 under an overcast
  // The fire's light on a cloud base straight over its heat at full strength, in the
  // sky's exposed units: about the burning district's own sky glow (city-fire.js).
  const float CHI_FIRE_K = 0.45;
  ${FIRE_PALL_GLSL}
  ${PANO_GLSL}
  vec4 chiCubicW(float v) {
    vec4 n = vec4(1.0, 2.0, 3.0, 4.0) - v;
    vec4 s = n * n * n;
    float x = s.x, y = s.y - 4.0 * s.x, z = s.z - 4.0 * s.y + 6.0 * s.x;
    return vec4(x, y, z, 6.0 - x - y - z) * (1.0 / 6.0);
  }
  // Four bilinear taps for a cubic B-spline: a picture stretched several times over
  // the screen keeps round edges rather than the stair-steps of its texels.
  vec4 chiCubic(sampler2D t, vec2 uv) {
    uv = uv * uCloudTexel.zw - 0.5;
    vec2 f = fract(uv); uv -= f;
    vec4 xc = chiCubicW(f.x), yc = chiCubicW(f.y);
    vec4 c = uv.xxyy + vec2(-0.5, 1.5).xyxy;
    vec4 s = vec4(xc.xz + xc.yw, yc.xz + yc.yw);
    vec4 o = (c + vec4(xc.yw, yc.yw) / s) * uCloudTexel.xxyy;
    vec4 s0 = texture2D(t, o.xz), s1 = texture2D(t, o.yz), s2 = texture2D(t, o.xw), s3 = texture2D(t, o.yw);
    float sx = s.x / (s.x + s.y), sy = s.z / (s.z + s.w);
    return mix(mix(s3, s2, sx), mix(s1, s0, sx), sy);
  }
  vec4 chiCloudAt(sampler2D pano, vec3 eye, vec2 shift, vec3 d) {
    float t = chiShell(cameraPosition, d, uCloudMid);
    if (t < 0.0) return vec4(0.0, 0.0, 0.0, 1.0);
    vec3 x = cameraPosition + d * t;
    x.xz -= shift;
    vec2 uv = chiPanoUV(normalize(x - eye));
    return uCloudCubic > 0.5 ? chiCubic(pano, uv) : texture2D(pano, uv);
  }`;

export const SKY_COMPOSITE_GLSL = /* glsl */`
			if ( uCloudOn > 0.0 ) {
				vec4 chiC = chiCloudAt( uCloudA, uCloudEyeA, uCloudShiftA, direction );
				if ( uCloudMix > 0.0 ) chiC = mix( chiC, chiCloudAt( uCloudB, uCloudEyeB, uCloudShiftB, direction ), uCloudMix );
				// The picture holds the clouds' body; their torn edges are finer than its
				// texels, so they are eroded here, against the same field the march read,
				// at the point the eye looks through the layer (held to the field, so
				// they drift with it and never crawl).
				float chiT = chiShell( cameraPosition, direction, uCloudMid );
				if ( uCloudDetail > 0.0 && chiT > 0.0 ) {
					vec3 chiX = cameraPosition + direction * chiT;
					vec4 chiE = texture( uCloudNoise, vec3( chiX.x + uCloudField.x, chiX.y, chiX.z + uCloudField.y ) / 430.0 );
					float chiDet = chiE.g * 0.45 + chiE.b * 0.35 + chiE.a * 0.2;
					float chiK = uCloudDetail * chiDet * ( 1.0 - smoothstep( 12000.0, 50000.0, chiT ) );
					float chiO = 1.0 - chiC.a;
					float chiO2 = clamp( ( chiO - chiK ) / max( 1.0 - chiK, 1e-3 ), 0.0, 1.0 );
					chiC = vec4( chiC.rgb * ( chiO > 1e-4 ? chiO2 / chiO : 0.0 ), 1.0 - chiO2 );
				}
				// T-3921: a burning city lights the clouds over it from below, orange, falling
				// off over a few kilometres from the heat's centre (city-fire.js skyFire).
				if ( uCloudFire.z > 0.0 && chiT > 0.0 ) {
					vec3 chiF = cameraPosition + direction * chiT;
					float chiR = distance( chiF.xz, uCloudFire.xy );
					float chiLit = uCloudFire.z * ( exp( -chiR * chiR / 4.5e6 ) * 0.8 + exp( -chiR / 5000.0 ) * 0.2 );
					// T-4631 (the walkthrough of 2026-12-24: "the sky still holds bright white daytime
					// clouds" at 1:30 and 3:30 on the fire night): under a city alight the Moon's light on
					// a cloud is nothing to an eye full of the fire, so the clouds keep only a little of
					// their own light and stand dark against the glow, lit from below by the fire.
					chiC.rgb *= 1.0 - CHI_FIRE_DIM * chiFirePall( uCloudFire.z );
					chiC.rgb += vec3( 1.0, 0.36, 0.09 ) * ( CHI_FIRE_K * chiLit * ( 1.0 - chiC.a ) );
				}
				// And whatever drifts toward the disc between two pictures thins away
				// within two degrees of it: the town is in full sun, so the sun is clear.
				float chiNear = uCloudSunGap * smoothstep( 0.99920, 0.99985, dot( direction, vSunDirection ) );
				chiC = mix( chiC, vec4( 0.0, 0.0, 0.0, 1.0 ), chiNear );
				chiC = mix( vec4( 0.0, 0.0, 0.0, 1.0 ), chiC, uCloudOn );
				chiOut = chiOut * chiC.a + chiC.rgb * uCloudGain;
			}`;

// --- T-3921: the clouds' shadows in every lit material ------------------------------
// The town's lit materials (three's standard, physical, lambert, phong and toon) all read
// these through their ShaderLib uniforms. three clones a material's ShaderLib uniforms
// when it compiles; these objects return themselves from clone(), so every material holds
// the very objects the clouds update. A material without them (a ShaderMaterial of its
// own) reads chiShadeP.w as 0 and is never shaded.
function shared(v) { v.clone = () => v; return v; }
// Two fixed textures (a uniform's holder is copied per material, its value is not), and
// which of them shows is a weight: 0 the first, 1 the second, between them a cross-fade.
const SHADE = {
  chiShade0: { value: null },
  chiShade1: { value: null },
  chiShadeXf: { value: shared(new THREE.Vector4()) },      // centres of 0 and 1, x z x z
  chiShadeShift: { value: shared(new THREE.Vector4()) },   // the drift since each, x z x z
  chiShadeSun: { value: shared(new THREE.Vector4(0, 1, 0, 2000)) }, // sun dir, layer middle
  chiShadeP: { value: shared(new THREE.Vector4(0, 0, 0, 0)) },      // 1/side, weight of 1, strength, on
};
const SHADE_PARS = /* glsl */`
uniform sampler2D chiShade0;
uniform sampler2D chiShade1;
uniform vec4 chiShadeXf;
uniform vec4 chiShadeShift;
uniform vec4 chiShadeSun;
uniform vec4 chiShadeP;
// The sun's light left at a lit point after the clouds (1: none taken). Only the light
// that IS the sun is shaded: the night key and the fire's glow are other directions.
float chiCloudShade(vec3 dirView, vec3 posView) {
  if (chiShadeP.w < 0.5) return 1.0;
  mat3 chiVT = transpose(mat3(viewMatrix));
  vec3 chiD = chiVT * dirView;
  if (dot(chiD, chiShadeSun.xyz) < 0.995) return 1.0;
  vec3 chiP = cameraPosition + chiVT * posView;
  vec2 chiX = chiP.xz + chiD.xz * ((chiShadeSun.w - chiP.y) / max(chiD.y, 0.06));
  float chiS0 = chiShadeP.y < 1.0 ? texture2D(chiShade0, (chiX - chiShadeShift.xy - chiShadeXf.xy) * chiShadeP.x + 0.5).r : 1.0;
  float chiS1 = chiShadeP.y > 0.0 ? texture2D(chiShade1, (chiX - chiShadeShift.zw - chiShadeXf.zw) * chiShadeP.x + 0.5).r : 1.0;
  float chiS = mix(chiS0, chiS1, chiShadeP.y);
  return mix(1.0, chiS, chiShadeP.z);
}
`;
let shadeInstalled = false;
/** Put the shade into three's lit materials. Once, before any of them compiles. */
export function installCloudShade(problems = []) {
  if (shadeInstalled) return SHADE;
  shadeInstalled = true;
  const pars = THREE.ShaderChunk.lights_pars_begin;
  const begin = THREE.ShaderChunk.lights_fragment_begin;
  const mark = 'getDirectionalLightInfo( directionalLight, directLight );';
  if (!begin.includes(mark)) {
    problems.push('sky-clouds: three\'s directional light chunk moved; clouds cast no shadows');
    return SHADE;
  }
  THREE.ShaderChunk.lights_pars_begin = pars + SHADE_PARS;
  THREE.ShaderChunk.lights_fragment_begin = begin.replace(mark,
    mark + '\n\t\tdirectLight.color *= chiCloudShade( directLight.direction, geometryPosition );');
  for (const k of ['standard', 'physical', 'lambert', 'phong', 'toon']) {
    if (THREE.ShaderLib[k]) Object.assign(THREE.ShaderLib[k].uniforms, SHADE);
  }
  return SHADE;
}

/**
 * T-3921: the clouds in the water. The river and lake mirror the sky toward grazing
 * angles (terrain.js waterMaterial); this looks the reflected ray up in the same sky
 * picture the sky draws (no erosion, no new march: two taps at most). Returns the
 * clouds' light and the transmittance, as the sky composite has them.
 */
export const WATER_CLOUD_GLSL = /* glsl */`
  uniform sampler2D uCloudA;
  uniform sampler2D uCloudB;
  uniform vec3 uCloudEyeA;
  uniform vec3 uCloudEyeB;
  uniform vec2 uCloudShiftA;
  uniform vec2 uCloudShiftB;
  uniform float uCloudMix;
  uniform float uCloudOn;
  uniform float uCloudGain;
  uniform float uCloudMid;
  uniform float uCloudReflK;    // T-4162: Settings › Weather › Clouds in the water (1 as shipped)
  uniform vec3 uMoonDir;        // T-4162: the Moon (night-sky.js), for its picture in the water
  uniform vec3 uMoonCol;        //   its disc's mean light, 0 while it is not drawn
  uniform vec2 uMoonSize;       //   its drawn angular radius, and the spread the water gives it (radians)
  uniform vec3 uCloudFire;      // T-4631: the fire under the clouds (x, z, strength), as the sky has it
  ${FIRE_PALL_GLSL}
  ${PANO_GLSL}
  // T-4162: the Moon mirrored. Its disc's light spread over a little more sky than the disc
  // (the water's own unevenness), its energy kept: what each pixel's reflected ray sees.
  vec3 chiMoonRefl(vec3 d) {
    if (uMoonCol.r + uMoonCol.g + uMoonCol.b <= 0.0) return vec3(0.0);
    float c = clamp(dot(normalize(d), uMoonDir), -1.0, 1.0);
    if (c < 0.995) return vec3(0.0);
    float th = acos(c);
    float s = max(uMoonSize.y, uMoonSize.x);
    float k = (uMoonSize.x * uMoonSize.x) / (2.0 * s * s);
    return uMoonCol * (k * exp(-th * th / (2.0 * s * s)));
  }
  vec4 chiCloudRefl(vec3 d) {
    float t = chiShell(cameraPosition, d, uCloudMid);
    if (uCloudOn <= 0.0 || t < 0.0) return vec4(0.0, 0.0, 0.0, 1.0);
    vec3 x = cameraPosition + d * t;
    // Diffused, as moving water smears what it mirrors: four taps spread over the layer,
    // long along the line of sight (the ripples' tilt stretches a reflection toward the
    // eye) and narrower across it, about 3° by 1.2° of sky.
    vec2 fw = normalize(d.xz + vec2(1e-5, 0.0));
    vec2 sd = vec2(-fw.y, fw.x);
    vec2 o1 = fw * (t * 0.052), o2 = sd * (t * 0.021);
    vec4 c = vec4(0.0);
    for (int i = 0; i < 4; i++) {
      vec2 off = i == 0 ? o1 + o2 * 0.4 : i == 1 ? -o1 - o2 * 0.4 : i == 2 ? o2 - o1 * 0.4 : -o2 + o1 * 0.4;
      vec3 y = vec3(x.x + off.x, x.y, x.z + off.y);
      vec4 a = texture2D(uCloudA, chiPanoUV(normalize(vec3(y.x - uCloudShiftA.x, y.y, y.z - uCloudShiftA.y) - uCloudEyeA)));
      if (uCloudMix > 0.0) a = mix(a, texture2D(uCloudB, chiPanoUV(normalize(vec3(y.x - uCloudShiftB.x, y.y, y.z - uCloudShiftB.y) - uCloudEyeB))), uCloudMix);
      c += a * 0.25;
    }
    // T-4631: the clouds the water mirrors are the sky's: dark under a city alight.
    c.rgb *= 1.0 - CHI_FIRE_DIM * chiFirePall(uCloudFire.z);
    return mix(vec4(0.0, 0.0, 0.0, 1.0), c, uCloudOn);
  }`;

// One set per page, so the water (terrain.js) reads the very uniforms the sky does.
let SHARED_UNIFORMS = null;

/** The sky uniforms the composite reads; added to the Sky material before it compiles.
 *  The same objects every call (the water's reflection shares them, T-3921). */
export function cloudSkyUniforms() {
  if (SHARED_UNIFORMS) return SHARED_UNIFORMS;
  SHARED_UNIFORMS = {
    uCloudA: { value: null },
    uCloudB: { value: null },
    uCloudEyeA: { value: new THREE.Vector3() },
    uCloudEyeB: { value: new THREE.Vector3() },
    uCloudShiftA: { value: new THREE.Vector2() },
    uCloudShiftB: { value: new THREE.Vector2() },
    uCloudMix: { value: 0 },
    uCloudOn: { value: 0 },
    uCloudGain: { value: 1 },
    uCloudMid: { value: 2000 },
    uCloudNoise: { value: null },
    uCloudField: { value: new THREE.Vector2() },
    uCloudDetail: { value: 0.3 },
    uCloudTexel: { value: new THREE.Vector4(1, 1, 1, 1) },
    uCloudCubic: { value: 0 },
    uCloudFire: { value: new THREE.Vector3() },
    uCloudSunGap: { value: 1 },
    uCloudReflK: { value: 1 },
    uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
    uMoonCol: { value: new THREE.Vector3() },
    uMoonSize: { value: new THREE.Vector2(0.0045, 0.008) },
  };
  return SHARED_UNIFORMS;
}

/**
 * T-4035: the season's field as the weather's cover makes it. 'fair' is the season's own
 * (L-sky-clouds-3900); 'clear' keeps a few clouds; 'broken' covers most of the sky; an
 * 'overcast' is a low, flat, dense deck over the sun. Reconstructed (L-weather-auto-4035).
 */
export function cloudLook(regime, cover = 'fair') {
  switch (cover) {
    case 'clear': return { ...regime, coverage: regime.coverage * 0.45, wisp: Math.max(regime.wisp, 0.5) };
    case 'broken': return { ...regime, coverage: Math.max(0.64, regime.coverage + 0.24), flat: Math.max(regime.flat, 0.3) };
    case 'overcast': return { ...regime, base: 1000, top: Math.max(1900, regime.top - 600), coverage: 0.96,
      puff: 0.3, flat: 0.9, density: regime.density * 1.5, wisp: 0.1, sunClear: false };
    default: return regime;
  }
}
/** A wind FROM `from` degrees at `mps` (m/s at the ground), as the field's drift [east, south]
 *  at the clouds' height, where it blows about half again as hard. */
export function cloudWind({ mps = 0, from = 225 } = {}) {
  const a = from * DEG, k = Math.max(1, mps) * 1.5;
  return [-Math.sin(a) * k, Math.cos(a) * k];
}

/** Meteorological season of a 'YYYY-MM-DD'. */
export function cloudSeasonOf(date) {
  const m = Number(/^\d{4}-(\d{2})/.exec(String(date ?? ''))?.[1] ?? 7);
  return m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'fall' : 'winter';
}

/** A stable number in 0..1 from a string: the same sky every visit to a year. */
function seedOf(s) {
  let h = 2166136261;
  for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 100000) / 100000;
}

/**
 * @param {object} o
 * @param {THREE.WebGLRenderer} o.renderer
 * @param {THREE.Mesh} o.sky           the Sky mesh; its shader carries SKY_*_GLSL
 * @param {string} o.seed              the scene: the same sky every visit to a year
 * @param {boolean} [o.lowSpec]        a phone or a weak computer: a smaller picture
 * @param {string[]} [o.problems]
 */
export function createSkyClouds({ renderer, sky, seed = '', lowSpec = false, problems = [] }) {
  const U = sky.material.uniforms;
  if (!renderer.capabilities.isWebGL2) {
    problems.push('sky-clouds: WebGL2 is needed for the cloud volume; the sky stays clear');
    return null;
  }
  const quality = lowSpec
    ? { w: 1024, h: 384, noise: 64, steps: 44, rows: 24, cubic: true, shade: 192, shadeHalf: 3000 }
    : { w: 2048, h: 640, noise: 128, steps: 64, rows: 32, cubic: false, shade: 384, shadeHalf: 4000 };

  // --- the noise volume -----------------------------------------------------------
  const N = quality.noise;
  const noiseRT = new THREE.WebGL3DRenderTarget(N, N, N, {
    format: THREE.RGBAFormat, type: THREE.UnsignedByteType, depthBuffer: false,
  });
  const nt = noiseRT.texture;
  nt.wrapS = nt.wrapT = nt.wrapR = THREE.RepeatWrapping;
  nt.minFilter = nt.magFilter = THREE.LinearFilter;
  nt.generateMipmaps = false;
  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const noiseMat = new THREE.ShaderMaterial({
    name: 'sky_clouds_noise', vertexShader: FULLSCREEN_VS, fragmentShader: NOISE_FS,
    uniforms: { uZ: { value: 0 } }, depthTest: false, depthWrite: false,
  });
  const noiseQuad = new THREE.Mesh(quadGeo, noiseMat);
  noiseQuad.frustumCulled = false;
  const noiseScene = new THREE.Scene();
  noiseScene.add(noiseQuad);
  const tNoise = performance.now();
  {
    const prev = renderer.getRenderTarget();
    for (let z = 0; z < N; z++) {
      noiseMat.uniforms.uZ.value = (z + 0.5) / N;
      renderer.setRenderTarget(noiseRT, z);
      renderer.render(noiseScene, quadCam);
    }
    renderer.setRenderTarget(prev);
  }
  const noiseMs = performance.now() - tNoise;

  // --- the sky cube: the light the sky sheds on the clouds -------------------------
  const cubeRT = new THREE.WebGLCubeRenderTarget(16, { type: THREE.HalfFloatType, generateMipmaps: false });
  const cubeCam = new THREE.CubeCamera(1, 100000, cubeRT);
  const cubeScene = new THREE.Scene();

  // --- the two panoramas: the one shown, and the one being marched -----------------
  const panoOpts = {
    type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, generateMipmaps: false,
  };
  const panos = [0, 1].map(() => new THREE.WebGLRenderTarget(quality.w, quality.h, panoOpts));
  const rims = !lowSpec && !!globalThis.__chicago4d?.streetRealism?.cloudRims;
  const marchMat = new THREE.ShaderMaterial({
    defines: rims ? { CHI_CLOUD_RIMS: 1 } : {},
    name: 'sky_clouds_march', vertexShader: FULLSCREEN_VS, fragmentShader: MARCH_FS,
    depthTest: false, depthWrite: false,
    uniforms: {
      uCloudRims: { value: 0 },
      uNoise: { value: nt }, uSkyCube: { value: cubeRT.texture },
      uEye: { value: new THREE.Vector3() }, uField: { value: new THREE.Vector2() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunRad: { value: new THREE.Vector3(1, 1, 1) },
      uSunElev: { value: 0.5 }, uHoleXZ: { value: new THREE.Vector2() }, uHoleR: { value: 900 }, uHoleK: { value: 1 },
      uBase: { value: 1500 }, uTop: { value: 3000 }, uCoverage: { value: 0.35 },
      uPuff: { value: 1 }, uFlat: { value: 0 }, uDensity: { value: 0.04 }, uWisp: { value: 0.45 },
      uSeed: { value: seedOf(seed) }, uSteps: { value: quality.steps },
      uVis: { value: 38000 }, uAmbientK: { value: 1.25 }, uSunK: { value: 2 }, uDebug: { value: 0 },
      uLightK: { value: 0.2 }, uDetailK: { value: 0.7 }, uDetailScale: { value: 450 },
      uShapeScale: { value: 4200 }, uWeatherK: { value: 1.6 }, uMsK: { value: 4 }, uEdgeK: { value: 2.5 },
    },
  });
  const marchQuad = new THREE.Mesh(quadGeo, marchMat);
  marchQuad.frustumCulled = false;
  const marchScene = new THREE.Scene();
  marchScene.add(marchQuad);

  // --- T-3921: the shadow textures, one per picture --------------------------------
  const shadeOpts = {
    type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, generateMipmaps: false,
  };
  const shades = [0, 1].map(() => {
    const rt = new THREE.WebGLRenderTarget(quality.shade, quality.shade, shadeOpts);
    // Bound by every lit material through a cloned uniform (installCloudShade): this
    // texture is its own clone, and is not flagged as a target's, which three's clone
    // would refuse. It is drawn into on the GPU only: version 0 keeps three from ever
    // trying to upload it (the target's own clone of its texture left it at 1).
    rt.texture.isRenderTargetTexture = false;
    rt.texture.version = 0;
    rt.texture.clone = () => rt.texture;
    return rt;
  });
  const shade = installCloudShade(problems);
  shade.chiShade0.value = shades[0].texture;
  shade.chiShade1.value = shades[1].texture;
  const shadeC = [new THREE.Vector2(), new THREE.Vector2()];
  const shadeMat = new THREE.ShaderMaterial({
    name: 'sky_clouds_shade', vertexShader: FULLSCREEN_VS, fragmentShader: SHADOW_FS,
    depthTest: false, depthWrite: false,
    uniforms: { ...marchMat.uniforms, uShadeC: { value: new THREE.Vector2() },
      uShadeHalf: { value: quality.shadeHalf }, uMid: { value: 2000 } },
  });
  const shadeQuad = new THREE.Mesh(quadGeo, shadeMat);
  shadeQuad.frustumCulled = false;
  const shadeScene = new THREE.Scene();
  shadeScene.add(shadeQuad);

  U.uCloudA.value = panos[0].texture;
  U.uCloudB.value = panos[1].texture;
  U.uCloudNoise.value = nt;
  U.uCloudTexel.value.set(1 / quality.w, 1 / quality.h, quality.w, quality.h);
  U.uCloudCubic.value = quality.cubic ? 1 : 0;

  // --- state ----------------------------------------------------------------------
  let enabled = true;
  let shadowsOn = true;
  let front = 0;              // the pano shown as A
  let regime = CLOUD_REGIMES.summer;
  let wind = new THREE.Vector2(...regime.wind);
  let clock = 0;              // seconds of drift; advances only with the town's clock
  const shown = { eye: new THREE.Vector3(), clock: 0, valid: false };
  const building = { active: false, row: 0, eye: new THREE.Vector3(), clock: 0, target: 1 };
  let fade = 0;               // 0..1, the cross-fade to the marched picture
  let sunDirty = true;
  const sun = { dir: new THREE.Vector3(0, 1, 0), elevDeg: 45, exposure: 1 };
  let sunDate = '';
  const stats = { noiseMs, builds: 0, slices: 0, syncBuilds: 0, lastSyncMs: 0 };
  const _eye = new THREE.Vector3();
  const lastEye = new THREE.Vector3(Infinity, 0, 0);

  // T-4035: Settings › Weather's cloud and wind (weather.js), or null for the season's own.
  let weatherCloud = null;
  // T-4162: Settings › Weather's Expert cover and wisps (0..1), or null for what the
  // season and the weather make.
  const expert = { cover: null, wisp: null };
  let lookNow = regime;
  let holeBase = 1;
  // T-4162: the Moon's light (world.js), which lights the clouds while the sun cannot.
  const moonLight = { on: false, dir: new THREE.Vector3(0, 1, 0), elevDeg: -90, color: new THREE.Color(), k: 0 };
  let lit = 'sun';
  function setRegime(date) {
    regime = CLOUD_REGIMES[cloudSeasonOf(date)] ?? CLOUD_REGIMES.summer;
    let look = weatherCloud ? cloudLook(regime, weatherCloud.cover) : regime;
    if (expert.cover !== null) look = { ...look, coverage: expert.cover };
    if (expert.wisp !== null) look = { ...look, wisp: expert.wisp };
    lookNow = look;
    wind = weatherCloud?.wind ? new THREE.Vector2(...weatherCloud.wind) : new THREE.Vector2(...regime.wind);
    const m = marchMat.uniforms;
    m.uBase.value = look.base; m.uTop.value = look.top;
    m.uCoverage.value = look.coverage; m.uPuff.value = look.puff;
    m.uFlat.value = look.flat; m.uDensity.value = look.density;
    m.uWisp.value = look.wisp;
    // An overcast hides the sun: no clear gap round it, and its shadow is everywhere.
    holeBase = look.sunClear === false || look.coverage > 0.9 ? 0 : 1;
    m.uHoleK.value = holeBase;
    U.uCloudSunGap.value = holeBase;
    U.uCloudMid.value = look.base + (look.top - look.base) * 0.3;
  }

  /** The sky alone (no clouds, no disc) into the little cube. */
  function bakeSkyCube() {
    const on = U.uCloudOn.value;
    const disc = U.showSunDisc.value;
    // At the calibrated exposure, never through the brightness aid's hold.
    const exp = U.skyExposure?.value;
    U.uCloudOn.value = 0;
    U.showSunDisc.value = 0;
    if (exp !== undefined) U.skyExposure.value = sun.exposure;
    const parent = sky.parent;
    cubeScene.add(sky);
    cubeCam.position.set(0, 0, 0);
    cubeCam.update(renderer, cubeScene);
    if (parent) parent.add(sky); else cubeScene.remove(sky);
    U.showSunDisc.value = disc;
    U.uCloudOn.value = on;
    if (exp !== undefined) U.skyExposure.value = exp;
  }

  /** Which light the clouds are lit by: the sun, or (T-4162) the Moon once the sun's
   *  light at a cloud is less than the Moon's. */
  function lightNow() {
    const el = sun.elevDeg;
    const sunK = SUN_AT_NOON * sun.exposure * smoothstep(-2.5, 5, el);
    const moonK = moonLight.on ? SUN_AT_NOON * sun.exposure * moonLight.k * smoothstep(-1, 3, moonLight.elevDeg) : 0;
    return moonK > sunK && moonK > 0 ? 'moon' : 'sun';
  }
  function lightUniforms(eye) {
    const m = marchMat.uniforms;
    lit = lightNow();
    // Fade in with the slant of sunlight. No change to moonlit or
    // overcast skies, or the calibrated midday sky. The shadow pass
    // and the transmittance used for the disc and stars stay intact.
    m.uCloudRims.value = rims && lit === 'sun' && holeBase
      ? smoothstep(-1, 3, sun.elevDeg) * (1 - smoothstep(7, 24, sun.elevDeg)) : 0;
    if (lit === 'moon') {
      // The Moon lights them as it lights the town: the night key's own colour and
      // strength (world.js applyGrade) against the noon sun's, in the sky's units. It
      // is never kept clear of them: a cloud may cross the Moon.
      m.uSunDir.value.copy(moonLight.dir).normalize();
      m.uSunElev.value = moonLight.elevDeg * DEG;
      const k = SUN_AT_NOON * sun.exposure * moonLight.k * smoothstep(-1, 3, moonLight.elevDeg);
      m.uSunRad.value.set(moonLight.color.r * k, moonLight.color.g * k, moonLight.color.b * k);
      m.uAmbientK.value = AMBIENT_K * gradeAt(sun.elevDeg).envBoost;
      m.uHoleK.value = 0;
      m.uHoleXZ.value.set(eye.x, eye.z);
      return;
    }
    m.uHoleK.value = holeBase;
    m.uSunDir.value.copy(sun.dir).normalize();
    m.uSunElev.value = sun.elevDeg * DEG;
    // Sunlight at the cloud is the town's own key (world.js applyGrade: the noon sun,
    // warming toward LOW_SUN_COLOR under 14°), at the height of a cloud, which sees the
    // sun a degree and more after the street has lost it, and reddens further as the
    // sun goes down through the last degrees. In the sky's units: the dome's exposure.
    const el = sun.elevDeg;
    const g = gradeAt(el);
    const c = _sunCol.copy(NOON_SUN).lerp(_lowSun, g.warm).lerp(_redSun, 1 - smoothstep(-2.5, 4, el));
    const k = SUN_AT_NOON * sun.exposure * smoothstep(-2.5, 5, el);
    m.uSunRad.value.set(c.r * k, c.g * k, c.b * k);
    // The sky's light on them collapses toward the horizon in the sky model, as the
    // fill baked from it does; the same boost puts it back (time-of-day.js envBoost).
    m.uAmbientK.value = AMBIENT_K * gradeAt(el).envBoost;
    // The hole the sun looks through, at the layer's middle, from this eye.
    const d = m.uSunDir.value;
    const mid = U.uCloudMid.value;
    const tHit = d.y > 0.02 ? Math.min((mid - eye.y) / d.y, 60000) : 60000;
    m.uHoleXZ.value.set(eye.x + d.x * tHit, eye.z + d.z * tHit);
    // About three degrees of clear sky round the disc, plus the drift and the walk a
    // picture is kept for before the next one is marched.
    m.uHoleR.value = 260 + tHit * 0.055;
  }

  function marchRows(target, eye, fieldClock, row0, rows) {
    const m = marchMat.uniforms;
    m.uEye.value.copy(eye);
    m.uField.value.copy(wind).multiplyScalar(-fieldClock);
    lightUniforms(eye);
    const rt = panos[target];
    const prev = renderer.getRenderTarget();
    const prevAuto = renderer.autoClear;
    renderer.autoClear = false;
    rt.scissor.set(0, row0, quality.w, rows);
    rt.scissorTest = true;
    renderer.setRenderTarget(rt);
    renderer.render(marchScene, quadCam);
    rt.scissorTest = false;
    renderer.setRenderTarget(prev);
    renderer.autoClear = prevAuto;
  }

  /** T-3921: a picture's shadow on the town, `rows` of it from `row0`, for the eye and
   *  moment that picture is marched for (the same field, the same clear gap). Centred
   *  where the eye's own sun line crosses the layer, on a whole texel, so it never swims. */
  function shadeRows(target, eye, fieldClock, row0, rows) {
    const m = marchMat.uniforms;
    m.uEye.value.copy(eye);
    m.uField.value.copy(wind).multiplyScalar(-fieldClock);
    lightUniforms(eye);
    const mid = U.uCloudMid.value;
    if (row0 === 0) {
      const texel = (2 * quality.shadeHalf) / quality.shade;
      const hx = m.uHoleXZ.value;
      shadeC[target].set(Math.round(hx.x / texel) * texel, Math.round(hx.y / texel) * texel);
    }
    shadeMat.uniforms.uShadeC.value.copy(shadeC[target]);
    shadeMat.uniforms.uMid.value = mid;
    const rt = shades[target];
    const prev = renderer.getRenderTarget();
    const prevAuto = renderer.autoClear;
    renderer.autoClear = false;
    rt.scissor.set(0, row0, quality.shade, rows);
    rt.scissorTest = true;
    renderer.setRenderTarget(rt);
    renderer.render(shadeScene, quadCam);
    rt.scissorTest = false;
    renderer.setRenderTarget(prev);
    renderer.autoClear = prevAuto;
  }
  /** The shadow's rows that go with a slice of the picture's, so both finish together. */
  const shadeRowsFor = (row0, rows) => {
    const a = Math.floor((row0 / quality.h) * quality.shade);
    const b = Math.floor(((row0 + rows) / quality.h) * quality.shade);
    return [a, b - a];
  };

  /** The whole picture, now, into the front pano. */
  function buildNow(eye) {
    const t = performance.now();
    bakeSkyCube();
    marchRows(front, eye, clock, 0, quality.h);
    shadeRows(front, eye, clock, 0, quality.shade);
    shown.eye.copy(eye); shown.clock = clock; shown.valid = true;
    building.active = false; fade = 0;
    stats.syncBuilds++; stats.builds++;
    stats.lastSyncMs = performance.now() - t;
    sunDirty = false;
  }

  function startBuild(eye) {
    building.active = true; building.row = 0;
    building.eye.copy(eye); building.clock = clock;
    building.target = 1 - front;
  }

  function applyUniforms() {
    U.uCloudEyeA.value.copy(shown.eye);
    U.uCloudShiftA.value.copy(wind).multiplyScalar(clock - shown.clock);
    U.uCloudA.value = panos[front].texture;
    U.uCloudEyeB.value.copy(building.eye);
    U.uCloudShiftB.value.copy(wind).multiplyScalar(clock - building.clock);
    U.uCloudB.value = panos[1 - front].texture;
    U.uCloudMix.value = fade > 0 ? fade * fade * (3 - 2 * fade) : 0;
    U.uCloudField.value.copy(wind).multiplyScalar(-clock);
    U.uCloudOn.value = enabled && shown.valid ? 1 : 0;
    // The shadows: the shown picture's and the one fading in, drifting with the field.
    const k = 1 - front;           // the texture being built / faded in
    const w = U.uCloudMix.value;   // its share
    const shA = wind.x * (clock - shown.clock), shZ = wind.y * (clock - shown.clock);
    const sbA = wind.x * (clock - building.clock), sbZ = wind.y * (clock - building.clock);
    const xf = shade.chiShadeXf.value, sh = shade.chiShadeShift.value;
    xf.set(shadeC[0].x, shadeC[0].y, shadeC[1].x, shadeC[1].y);
    if (front === 0) sh.set(shA, shZ, sbA, sbZ); else sh.set(sbA, sbZ, shA, shZ);
    const byMoon = lit === 'moon';
    const el = byMoon ? moonLight.elevDeg : sun.elevDeg;
    const d = byMoon ? moonLight.dir : sun.dir;
    const len = Math.hypot(d.x, d.y, d.z) || 1;
    shade.chiShadeSun.value.set(d.x / len, d.y / len, d.z / len, U.uCloudMid.value);
    // Soft by a low sun (its long shadows smear and its light is weak), gone by 4°.
    const strength = SHADE_K * smoothstep(4, 12, el);
    shade.chiShadeP.value.set(1 / (2 * quality.shadeHalf), k === 1 ? w : 1 - w, strength,
      enabled && shadowsOn && shown.valid && strength > 0 ? 1 : 0);
  }

  return {
    get enabled() { return enabled; },
    set enabled(v) {
      enabled = !!v; U.uCloudOn.value = enabled && shown.valid ? 1 : 0;
      if (!enabled) shade.chiShadeP.value.w = 0;
    },
    stats,
    quality,
    get regime() { return regime; },
    get state() {
      return { building: building.active, row: building.row, fade, clock, eye: shown.eye.toArray() };
    },
    /** Tuning knobs, for the harness. */
    uniforms: marchMat.uniforms,
    /** T-3921: a fire under the clouds ({ x, z, k } in world metres, k 0..1), or null. */
    setFire(f) {
      const u = U.uCloudFire.value;
      if (f && f.k > 0) u.set(f.x, f.z, f.k); else if (u.z !== 0) u.set(0, 0, 0);
    },
    /**
     * T-4035: the weather's cloud ('clear' | 'fair' | 'broken' | 'overcast') and the wind
     * at the clouds ({ mps, from } in m/s and degrees it blows FROM), or null for the
     * season's own sky. A new cover marches a whole new picture at once, as an hour does.
     */
    setWeather(w) {
      const next = w ? { cover: w.cover ?? 'fair', wind: w.wind ? cloudWind(w.wind) : null } : null;
      const key = (o) => (o ? `${o.cover}|${o.wind?.map((v) => v.toFixed(1)).join(',')}` : '');
      if (key(next) === key(weatherCloud)) return;
      weatherCloud = next;
      setRegime(sunDate);
      // A new drift would jump the shown picture along: march afresh, as a new hour does.
      sunDirty = true;
    },
    /**
     * T-4162: Settings › Weather's Expert cloud cover and wisps, each 0..1 or null for
     * the season's and the weather's own. A new cover marches a whole new picture.
     */
    setExpert({ cover = null, wisp = null } = {}) {
      const c = cover === null || cover === undefined || !Number.isFinite(Number(cover)) ? null : Math.min(1, Math.max(0, Number(cover)));
      const w = wisp === null || wisp === undefined || !Number.isFinite(Number(wisp)) ? null : Math.min(1, Math.max(0, Number(wisp)));
      if (c === expert.cover && w === expert.wisp) return;
      expert.cover = c; expert.wisp = w;
      setRegime(sunDate);
      sunDirty = true;
    },
    /** T-4162: the cover and wisps in force (what Auto shows), 0..1. */
    get look() { return { cover: lookNow.coverage, wisp: lookNow.wisp, expert: { ...expert } }; },
    /** T-4162: which light the shown picture is lit by ('sun' or 'moon'). */
    get litBy() { return lit; },
    /** T-4162: the clouds' share of the sky mirrored in the water, 1 as shipped (T-3959). */
    setReflection(k) {
      U.uCloudReflK.value = Math.min(2, Math.max(0, Number.isFinite(Number(k)) ? Number(k) : 1));
    },
    /** T-3921: the shadows on the town alone (the cost harness's `cloudShade`). */
    get shadows() { return shadowsOn; },
    set shadows(v) { shadowsOn = !!v; if (!shadowsOn) shade.chiShadeP.value.w = 0; },
    /**
     * The sun moved (an hour or a season). The next update marches a whole new
     * picture at once, as the PMREM bake relights the town at once.
     */
    setSun({ dir, elevDeg, date, exposure, moon = null }) {
      sun.dir.copy(dir); sun.elevDeg = elevDeg;
      // T-4162: the Moon's light ({ dir, elevDeg, color, k }: k the night key against the
      // noon sun), or null while it is down.
      moonLight.on = !!(moon && moon.k > 0);
      if (moonLight.on) {
        moonLight.dir.copy(moon.dir); moonLight.elevDeg = moon.elevDeg;
        moonLight.color.copy(moon.color); moonLight.k = moon.k;
      }
      if (exposure !== undefined) sun.exposure = exposure;
      sunDate = date;
      setRegime(date);
      sunDirty = true;
    },
    /**
     * Harness: the shown picture's texels down one column (azimuth 0..1), as
     * [elevation°, r, g, b, a] — what a gate reads to know the march ran.
     */
    probe(u = 0.5, n = 12) {
      const rt = panos[front];
      const out = [];
      const buf = new Uint16Array(4);
      for (let i = 0; i < n; i++) {
        const y = Math.min(quality.h - 1, Math.floor(((i + 0.5) / n) * quality.h));
        renderer.readRenderTargetPixels(rt, Math.floor(u * (quality.w - 1)), y, 1, 1, buf);
        const v = (y + 0.5) / quality.h;
        const el = (-0.035 + v * v * (Math.PI / 2 + 0.035)) / DEG;
        out.push([+el.toFixed(1), ...Array.from(buf, (h) => +THREE.DataUtils.fromHalfFloat(h).toFixed(4))]);
      }
      return out;
    },
    /**
     * Harness (tools/measure_frame_costs.mjs): with `churn` on, a new picture is
     * always being marched in the background, the worst a frame ever pays for them.
     */
    churn: false,
    /** Harness: a whole picture marched now, timed to the GPU's finish, in ms. */
    timeBuild(camera) {
      const gl = renderer.getContext();
      gl.finish();
      const t = performance.now();
      buildNow(camera.getWorldPosition(_eye));
      gl.finish();
      return performance.now() - t;
    },
    /** Far enough that the shell under the picture stops standing in for the layer. */
    needsNew(eye) {
      const moved = Math.hypot(eye.x - shown.eye.x, eye.z - shown.eye.z);
      const rise = Math.abs(eye.y - shown.eye.y);
      const drift = wind.length() * (clock - shown.clock);
      return moved > 220 || rise > 120 || drift > 160;
    },
    /** Force a whole new picture on the next update (the harness's knobs). */
    invalidate() { sunDirty = true; },
    /** Draw `fn` with the sky as it is without clouds (the env bake, the haze sample). */
    withoutClouds(fn) {
      const on = U.uCloudOn.value;
      U.uCloudOn.value = 0;
      try { return fn(); } finally { U.uCloudOn.value = on; }
    },
    /**
     * Once a frame, before the draw.
     * @param {THREE.Camera} camera
     * @param {number} dt the town's own clock step (0 while it is held)
     * @param {number} [gain] the sky's brightness-aid hold
     */
    update(camera, dt = 0, gain = 1) {
      if (!enabled) { U.uCloudOn.value = 0; shade.chiShadeP.value.w = 0; return; }
      const eye = camera.getWorldPosition(_eye);
      clock += Math.max(0, Math.min(dt, 0.25));
      U.uCloudGain.value = gain;
      // A cut (a teleport, a Go to, a jaunt's next stand) has no continuity to keep,
      // and nor has a held clock (a capture, a test's frozen frame): the picture is
      // marched whole, at once, so what is drawn never depends on frames gone by.
      const cut = lastEye.distanceToSquared(eye) > 150 * 150;
      lastEye.copy(eye);
      const held = !(dt > 0);
      if (sunDirty || !shown.valid || cut || (held && (building.active || fade > 0 || this.needsNew(eye)))) {
        buildNow(eye); applyUniforms(); return;
      }
      if (building.active) {
        const rows = Math.min(quality.rows, quality.h - building.row);
        marchRows(building.target, building.eye, building.clock, building.row, rows);
        const [s0, sn] = shadeRowsFor(building.row, rows);
        if (sn > 0) shadeRows(building.target, building.eye, building.clock, s0, sn);
        building.row += rows;
        stats.slices++;
        if (building.row >= quality.h) { building.active = false; fade = 1e-4; }
      } else if (fade > 0) {
        fade = Math.min(1, fade + Math.min(dt, 0.1) / 4);
        if (fade >= 1) {
          front = 1 - front;
          shown.eye.copy(building.eye); shown.clock = building.clock;
          fade = 0; stats.builds++;
        }
      } else if (this.churn || this.needsNew(eye)) {
        startBuild(eye);
      }
      applyUniforms();
    },
    dispose() {
      noiseRT.dispose(); cubeRT.dispose(); panos.forEach((p) => p.dispose());
      shade.chiShadeP.value.w = 0; shades.forEach((r) => r.dispose()); shadeMat.dispose();
      noiseMat.dispose(); marchMat.dispose(); quadGeo.dispose();
    },
  };
}
