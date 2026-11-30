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
  summer: { base: 1500, top: 3000, coverage: 0.36, puff: 1.0, flat: 0.0, density: 0.04, wind: [5.5, 2.0] },
  spring: { base: 1300, top: 2700, coverage: 0.42, puff: 0.85, flat: 0.15, density: 0.04, wind: [7.0, 1.5] },
  fall: { base: 1300, top: 2500, coverage: 0.42, puff: 0.7, flat: 0.3, density: 0.045, wind: [7.0, -1.0] },
  // Stratocumulus: lower, flatter, wider rolls, more of the sky.
  winter: { base: 1200, top: 2000, coverage: 0.5, puff: 0.35, flat: 0.75, density: 0.05, wind: [8.0, -2.5] },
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
  uniform float uBase, uTop, uCoverage, uPuff, uFlat, uDensity, uSeed;
  uniform float uSteps;
  uniform float uVis;           // haze visibility, m
  uniform float uAmbientK;
  uniform float uSunK;
  uniform float uDebug;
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
    float hole = smoothstep(uHoleR, uHoleR * 2.0, length(xz - uHoleXZ) * (0.75 + 0.5 * b));
    return sat(remap(c, 1.0 - uCoverage * 1.25, 1.0, 0.0, uWeatherK)) * hole;
  }

  float density(vec3 p, bool fine) {
    float h = chiHeight(p);
    float hf = (h - uBase) / (uTop - uBase);
    if (hf < 0.0 || hf > 1.0) return 0.0;
    float cov = weather(p.xz);
    if (cov <= 0.002) return 0.0;
    // Tall where the cover is thick: each cloud reaches its own height.
    float reach = mix(0.35, 1.0, sat(cov * 1.4)) * mix(1.0, 0.55, uFlat);
    float prof = smoothstep(0.0, 0.06, hf) * (1.0 - smoothstep(reach * mix(0.35, 0.75, uFlat), reach, hf));
    vec3 q = vec3(p.x + uField.x, h, p.z + uField.y);
    vec4 n = texture(uNoise, q / vec3(uShapeScale, uShapeScale * 0.65, uShapeScale) + uSeed);
    // Perlin–Worley: the Perlin octave dilated by the Worley cells into billows.
    float shape = sat(remap(n.r, n.g - 1.0, 1.0, 0.0, 1.0));
    float d = sat(remap(shape * prof, 1.0 - cov, 1.0, 0.0, 1.0));
    if (d <= 0.0) return 0.0;
    if (fine) {
      vec4 e = texture(uNoise, q / uDetailScale + vec3(0.0, 0.0, uSeed * 3.0));
      float detail = e.g * 0.625 + e.b * 0.25 + e.a * 0.125;
      // Wispy and torn at the base, cauliflower above.
      detail = mix(detail, 1.0 - detail, sat(hf * 4.0));
      d = sat(remap(d, detail * uDetailK * uPuff + 0.04, 1.0, 0.0, 1.0));
    }
    // Water content climbs steeply inside a cloud's skin: a sharp edge, a solid body.
    return sat(d * uEdgeK) * uDensity;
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
        vec3 sun = uSunRad * sv * (exp(-tau) * ph1 + 0.5 * exp(-tau * 0.5) * ph2
          + uMsK * mix(0.45, 1.0, hf) * (0.12 + 0.88 * exp(-tau * 0.12)) * (1.0 / (4.0 * CHI_PI)));
        // Powder: the sunward skin of a thick cloud is darker than its depth suggests.
        sun *= mix(1.0, 1.0 - exp(-sigma * 140.0), 0.5 * sat(1.0 - cosT));
        vec3 amb = mix(ambLow, ambTop, pow(hf, 0.6)) * uAmbientK;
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
				// And whatever drifts toward the disc between two pictures thins away
				// within two degrees of it: the town is in full sun, so the sun is clear.
				float chiNear = smoothstep( 0.99920, 0.99985, dot( direction, vSunDirection ) );
				chiC = mix( chiC, vec4( 0.0, 0.0, 0.0, 1.0 ), chiNear );
				chiC = mix( vec4( 0.0, 0.0, 0.0, 1.0 ), chiC, uCloudOn );
				chiOut = chiOut * chiC.a + chiC.rgb * uCloudGain;
			}`;

/** The sky uniforms the composite reads; added to the Sky material before it compiles. */
export function cloudSkyUniforms() {
  return {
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
  };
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
    ? { w: 1024, h: 384, noise: 64, steps: 44, rows: 24, cubic: true }
    : { w: 2048, h: 640, noise: 128, steps: 64, rows: 32, cubic: false };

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
  const marchMat = new THREE.ShaderMaterial({
    name: 'sky_clouds_march', vertexShader: FULLSCREEN_VS, fragmentShader: MARCH_FS,
    depthTest: false, depthWrite: false,
    uniforms: {
      uNoise: { value: nt }, uSkyCube: { value: cubeRT.texture },
      uEye: { value: new THREE.Vector3() }, uField: { value: new THREE.Vector2() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunRad: { value: new THREE.Vector3(1, 1, 1) },
      uSunElev: { value: 0.5 }, uHoleXZ: { value: new THREE.Vector2() }, uHoleR: { value: 900 },
      uBase: { value: 1500 }, uTop: { value: 3000 }, uCoverage: { value: 0.35 },
      uPuff: { value: 1 }, uFlat: { value: 0 }, uDensity: { value: 0.04 },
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

  U.uCloudA.value = panos[0].texture;
  U.uCloudB.value = panos[1].texture;
  U.uCloudNoise.value = nt;
  U.uCloudTexel.value.set(1 / quality.w, 1 / quality.h, quality.w, quality.h);
  U.uCloudCubic.value = quality.cubic ? 1 : 0;

  // --- state ----------------------------------------------------------------------
  let enabled = true;
  let front = 0;              // the pano shown as A
  let regime = CLOUD_REGIMES.summer;
  let wind = new THREE.Vector2(...regime.wind);
  let clock = 0;              // seconds of drift; advances only with the town's clock
  const shown = { eye: new THREE.Vector3(), clock: 0, valid: false };
  const building = { active: false, row: 0, eye: new THREE.Vector3(), clock: 0, target: 1 };
  let fade = 0;               // 0..1, the cross-fade to the marched picture
  let sunDirty = true;
  const sun = { dir: new THREE.Vector3(0, 1, 0), elevDeg: 45, exposure: 1 };
  const stats = { noiseMs, builds: 0, slices: 0, syncBuilds: 0, lastSyncMs: 0 };
  const _eye = new THREE.Vector3();
  const lastEye = new THREE.Vector3(Infinity, 0, 0);

  function setRegime(date) {
    regime = CLOUD_REGIMES[cloudSeasonOf(date)] ?? CLOUD_REGIMES.summer;
    wind = new THREE.Vector2(...regime.wind);
    const m = marchMat.uniforms;
    m.uBase.value = regime.base; m.uTop.value = regime.top;
    m.uCoverage.value = regime.coverage; m.uPuff.value = regime.puff;
    m.uFlat.value = regime.flat; m.uDensity.value = regime.density;
    U.uCloudMid.value = regime.base + (regime.top - regime.base) * 0.3;
  }

  /** The sky alone (no clouds, no disc) into the little cube. */
  function bakeSkyCube() {
    const on = U.uCloudOn.value;
    const disc = U.showSunDisc.value;
    U.uCloudOn.value = 0;
    U.showSunDisc.value = 0;
    const parent = sky.parent;
    cubeScene.add(sky);
    cubeCam.position.set(0, 0, 0);
    cubeCam.update(renderer, cubeScene);
    if (parent) parent.add(sky); else cubeScene.remove(sky);
    U.showSunDisc.value = disc;
    U.uCloudOn.value = on;
  }

  function lightUniforms(eye) {
    const m = marchMat.uniforms;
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

  /** The whole picture, now, into the front pano. */
  function buildNow(eye) {
    const t = performance.now();
    bakeSkyCube();
    marchRows(front, eye, clock, 0, quality.h);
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
  }

  return {
    get enabled() { return enabled; },
    set enabled(v) { enabled = !!v; U.uCloudOn.value = enabled && shown.valid ? 1 : 0; },
    stats,
    quality,
    get regime() { return regime; },
    get state() {
      return { building: building.active, row: building.row, fade, clock, eye: shown.eye.toArray() };
    },
    /** Tuning knobs, for the harness. */
    uniforms: marchMat.uniforms,
    /**
     * The sun moved (an hour or a season). The next update marches a whole new
     * picture at once, as the PMREM bake relights the town at once.
     */
    setSun({ dir, elevDeg, date, exposure }) {
      sun.dir.copy(dir); sun.elevDeg = elevDeg;
      if (exposure !== undefined) sun.exposure = exposure;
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
      if (!enabled) { U.uCloudOn.value = 0; return; }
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
      noiseMat.dispose(); marchMat.dispose(); quadGeo.dispose();
    },
  };
}
