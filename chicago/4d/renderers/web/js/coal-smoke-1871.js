// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * coal-smoke-1871.js — T-4180: the 1871 city's air. Soft coal burned in every stove, foundry,
 * tug and elevator engine, and the period's views of the business district (Carbutt's,
 * Lovejoy & Foster's, the Court House panorama) show it: the far end of a street goes grey-brown
 * and flat, the sky over the town is pale and milky rather than blue, and the sun throws soft,
 * weak shadows through it. The critic's mobile frames (2026-12-13) read a modern clear day:
 * "bright blue sky, crisp sun and hard tree/building shadows ... no haze or depth in distance".
 *
 * NO NEW PASS, NO BYTES. The smoke reuses what the scene already has:
 *   - the soot field T-4179 laid from the placements' own districts (city-weather-1871.js, a
 *     64 x 64 byte grid): how much smoke there is round the eye, heaviest over the business
 *     district and the river's yards, thinnest toward the residential edges;
 *   - the scene's own exponential-squared fog (world.js): a second medium, the smoke, is added
 *     to the air's (two exp2 media together are one of density sqrt(a^2 + b^2)), so the haze
 *     thickens with distance; its colour is the horizon sky's, warmed to the smoke's grey-brown;
 *   - the sky's own horizon band and a veil over the dome (world.js, the same two uniforms the
 *     haze from the air uses), so the sky reads paler and greyer and the far town meets it with
 *     no step;
 *   - the sun's key: a little of its light taken by the smoke and given back as the sky's fill,
 *     and its shadow's strength (three's `shadow.intensity`, a uniform) weakened by the smoke
 *     and by the cloud's cover, so shadows agree with the sky. The shadow's radius is left at 1:
 *     batch-frustum-box.js culls shadow casters only for the unit-radius kernel, and that cull
 *     is worth more to a phone's frame than a wider blur.
 *
 * From the air the smoke is a layer near the ground (SMOKE.layerM): its density falls off as the
 * eye climbs above it, so the city stays legible from a flight. Never during the fire roam: the
 * fire is watched from afar, and its glow is the point.
 *
 * Everything here is a reconstruction (L-1871-city-weathering-4025): the photographs show a
 * smoky town; the densities and colours are chosen to look like them, not measured.
 */

/** The smoke's numbers. `k` (0..1) is the soot round the eye; see smokeLook for each one's use. */
export const SMOKE = Object.freeze({
  /** exp2 density of the smoke at k = 1 (the business district): a quarter hazed at 330 m, two thirds at 650 m. */
  density: 0.0016,
  /** share of that density at k = 0 (the outskirts' few stoves) */
  densityFloor: 0.15,
  /** the smoke's colour as a multiple of the horizon sky's brightness: a warm grey-brown */
  tint: Object.freeze([1.04, 0.96, 0.84]),
  /** how much of the haze's colour the smoke takes, at k = 0 and k = 1 */
  tintK: Object.freeze([0.35, 0.8]),
  /**
   * the veil over the sky dome (at the horizon; 0.65 of it at the zenith), at k = 0 and 1. Raised
   * from 0.12/0.42 (half at the zenith) at the look check of 2026-12-14: the sky overhead still
   * read the clear blue the critic flagged.
   */
  veil: Object.freeze([0.18, 0.55]),
  /** the haze band over the horizon sky (direction.y), at k = 0 and 1 */
  band: Object.freeze([0.03, 0.08]),
  /** the sun's light left after the smoke at k = 1 */
  sun: 0.75,
  /** the sky's fill at k = 1, as a factor (the light the smoke scatters) */
  fill: 1.12,
  /** the shadow's strength taken by the smoke at k = 1 */
  shadowSmoke: 0.4,
  /** and by a full cover of cloud (from a broken sky up) */
  shadowCloud: 0.5,
  /** the shadow's strength is never less than this */
  shadowMin: 0.3,
  /** the smoke's layer (m over the ground): above it, its density falls as layerM / altitude */
  layerM: 120,
  /** how far round the eye the soot is averaged (m): the pall drifts over a district's edge */
  reachM: 450,
  /** k steps: the look is rewritten only when k moves a step */
  step: 0.05,
});

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/**
 * The soot field at a point, bilinear (0..1), or null with no field. `field` is
 * city-weather-1871.js sootState: { field: { value: DataTexture }, box: { value: Vector4 } }.
 */
export function sootAt(state, e, n) {
  const tex = state?.field?.value, box = state?.box?.value;
  const data = tex?.image?.data, w = tex?.image?.width, h = tex?.image?.height;
  if (!data || !(w > 1) || !(h > 1) || !(box?.z > 0) || !(box?.w > 0)) return null;
  const u = clamp01((e - box.x) * box.z) * w - 0.5, v = clamp01((n - box.y) * box.w) * h - 0.5;
  const i0 = Math.max(0, Math.min(w - 1, Math.floor(u))), j0 = Math.max(0, Math.min(h - 1, Math.floor(v)));
  const i1 = Math.min(w - 1, i0 + 1), j1 = Math.min(h - 1, j0 + 1);
  const fu = clamp01(u - i0), fv = clamp01(v - j0);
  // the soot is the field's first channel (T-4627 put the frame houses' wear in a second)
  const stride = Math.max(1, Math.round(data.length / (w * h)));
  const at = (i, j) => data[(j * w + i) * stride] / 255;
  return lerp(lerp(at(i0, j0), at(i1, j0), fu), lerp(at(i0, j1), at(i1, j1), fu), fv);
}

/** The smoke round the eye, 0..1: the soot field at the eye and four points SMOKE.reachM about it. */
export function smokeAt(state, e, n) {
  const r = SMOKE.reachM;
  const pts = [[0, 0, 2], [r, 0, 1], [-r, 0, 1], [0, r, 1], [0, -r, 1]];
  let s = 0, wsum = 0;
  for (const [de, dn, w] of pts) {
    const v = sootAt(state, e + de, n + dn);
    if (v === null) return null;
    s += v * w; wsum += w;
  }
  return Math.round(clamp01(s / wsum) / SMOKE.step) * SMOKE.step;
}

/**
 * What the smoke does to the frame at smoke `k` (0..1), the cloud's `cover` (0..1) and the eye's
 * `altitude` over the ground (m). k = 0 is no smoke at all (every factor its identity).
 */
export function smokeLook({ k = 0, cover = 0, altitude = 0 } = {}) {
  const s = clamp01(Number(k) || 0);
  if (s <= 0) return { k: 0, density: 0, tint: SMOKE.tint, tintK: 0, veil: 0, band: 0, sun: 1, fill: 1, shadow: 1 };
  const lift = Math.min(1, SMOKE.layerM / Math.max(SMOKE.layerM, Number(altitude) || 0));
  const c = smoothstep(0.55, 0.95, Number(cover) || 0);
  return {
    k: s,
    density: SMOKE.density * lerp(SMOKE.densityFloor, 1, s) * lift,
    tint: SMOKE.tint,
    tintK: lerp(SMOKE.tintK[0], SMOKE.tintK[1], s) * lift,
    veil: lerp(SMOKE.veil[0], SMOKE.veil[1], s) * lift,
    band: lerp(SMOKE.band[0], SMOKE.band[1], s) * lift,
    sun: lerp(1, SMOKE.sun, s),
    fill: lerp(1, SMOKE.fill, s),
    shadow: Math.max(SMOKE.shadowMin, (1 - SMOKE.shadowSmoke * s) * (1 - SMOKE.shadowCloud * c)),
  };
}

/**
 * T-4957: Prairie Avenue's air in 1904, a mile and a half south of the same smoke and beside the
 * Illinois Central's yards. One even thin haze (there is no soot field), so the far elms of the
 * avenue pale behind the near ones; the sun, the shadows and the rooms keep their light. A
 * reconstruction like the rest. It lies no higher than the houses, so a flight sees over it.
 */
const AVENUE_LAYER_M = 40;
export function avenueLook({ altitude = 0 } = {}) {
  const lift = AVENUE_LAYER_M / Math.max(AVENUE_LAYER_M, Number(altitude) || 0);
  return { k: 1, density: 0.0017 * lift, tint: [1.04, 0.97, 0.88], tintK: 0.5 * lift, veil: 0.14 * lift, band: 0.05 * lift, sun: 1, fill: 1, shadow: 1 };
}

/** Two exp2 media together: one of density sqrt(a^2 + b^2). */
export const combinedDensity = (air, smoke) => (smoke > 0 ? Math.hypot(air, smoke) : air);
