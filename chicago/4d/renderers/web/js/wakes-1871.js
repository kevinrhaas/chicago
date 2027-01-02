/**
 * wakes-1871.js — the water a moving 1871 hull leaves behind her.
 *
 * Kevin, 2026-12-25: "i think the boats are missing their wakes in 1871". The tugs on their round,
 * the schooner on the tow line, the schooners reaching in the offing and any hull at the
 * visitor's helm (fleet.js, fleet-helm.js) slid over water that never answered them.
 *
 * Each moving hull trails a RIBBON on the water from her bow, along the way she actually came, so
 * it bends where she turned. On it the shader draws:
 *   - the ship waves: Kelvin's wedge, 19.5 degrees either side of her track, the feathered
 *     diverging crests and the crests across her track both, their lengths from her speed
 *     (2 pi U^2 / g), as lighter and darker water; waves much longer than the hull are not raised;
 *   - the white water: the moustache at her bow, and the churn astern (a propeller's or a
 *     paddle's more than a sailing hull's), breaking into streaks and going as it ages;
 *   - the slick: the smoothed lane that lies astern after the foam has gone.
 * Every length of wake keeps the speed it was made at and its own age, so a hull that slows,
 * stops or goes about leaves what she had already made to fade where it lies.
 *
 * NOTHING POPS. A wake grows from the hull; it thins with age and with length to nothing at the
 * ribbon's end, and with distance from the eye. A hull already on her round when the town opens
 * has her wake laid back along the round from the first frame.
 *
 * COST. One mesh, one draw, one small program for the whole port: at most MAX_WAKES ribbons of
 * RINGS x LANES points, written each frame, no texture. It lies over the water sheet and leaves
 * the water's own shader (terrain.js, river-water-1871.js) alone; the banks, quays and hulls hide
 * it by depth.
 *
 * Reconstructed (L-1871-wakes-3553): the wedge and the wave lengths are physics; how high, how white
 * and how long each lasts are ours.
 */
import * as THREE from 'three';
import { FLEET_KINDS } from './fleet-model.js';

const DEG = Math.PI / 180, G = 9.81;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

/** The wakes drawn at once: the eight hulls on their rounds, the held hull and its tow, and some left to fade. */
export const MAX_WAKES = 14;
/** Points across a ribbon, and along it: bow, midships, stern, then the way she came. */
const LANES = 5, HULL_RINGS = 3, TRAIL = 57, RINGS = HULL_RINGS + TRAIL;
/** A point of the way is laid each this far (m), farther apart for a fast hull so that her wake is longer. */
const STEP_M = 4, STEP_S = 0.55;
/** tan of Kelvin's half angle: asin(1/3). */
export const WEDGE = Math.tan(Math.asin(1 / 3));
/** The widest a ribbon is laid either side of the track (m), the height it lies over the water. */
const HALF_MAX_M = 120, LIFT_M = 0.035;
/** Under this she leaves nothing (m/s). */
const STILL = 0.25;
/** The longest a wake lasts (s), and how far off it is drawn (m): gone over the last FAR_BAND of it. */
const LIFE_S = 75;
const FAR_M = { full: 4200, balanced: 3200, light: 2000 }, FAR_BAND = 0.3;
/** How white each kind's water is astern: screws and paddles churn it, a sailing hull only parts it. */
// The sign flags a tug on its entire ribbon. Its magnitude is still
// the churn coefficient. No new vertex attribute or second pass.
const CHURN = { tug: -1, propeller: 0.95, sidewheeler: 1.15, schooner: 0.38, schooner3: 0.4, bark: 0.4, canal_boat: 0.25 };

/** How strong a wake `u` m/s raises for a hull `L` m long: 1 at a working tug's way, more when driven. */
export function wakeStrength(u, L) {
  const fr = Math.max(0, u) / Math.sqrt(G * L);
  return smooth(fr / 0.24) * (1 + 0.5 * smooth((fr - 0.24) / 0.6));
}

function wakeMaterial(light) {
  const mat = new THREE.MeshLambertMaterial({ color: 0xd9ded8, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  mat.name = 'wakes-1871';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWakeDay = light;
    shader.vertexShader = `attribute vec4 aWake;
attribute vec4 aHull;
attribute vec4 aTrack;
attribute float aRun;
varying vec4 vWake;
varying vec4 vHull;
varying vec4 vTrack;
varying vec3 vWakeAt;
varying float vRun;
` + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  vWake = aWake; vHull = aHull; vTrack = aTrack; vWakeAt = position; vRun = aRun;`);
    shader.fragmentShader = `uniform float uWakeDay;
varying vec4 vWake;    // m astern of the bow, m to starboard of the track, wave phase run since, age (s)
varying vec4 vHull;    // her length, beam, how strong the wake was made, how much she churns
varying vec4 vTrack;   // the way she was heading here (x, z), how far out on the ribbon, how much is left
varying vec3 vWakeAt;
varying float vRun;      // m along her track to here: a place on the water, however far she has gone since
float wakeHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float wakeNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wakeHash(i), wakeHash(i + vec2(1.0, 0.0)), f.x), mix(wakeHash(i + vec2(0.0, 1.0)), wakeHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// One of the wedge's two wave trains: t is the tangent of its crests' lean, amp its slope.
vec2 wakeTrain(float phase, float t, float k0, float amp, float L, float side, float px) {
  float c = sqrt(1.0 + t * t), lambda = 6.2831853 / (k0 * c * c);
  // waves much longer than she is are not raised, nor those too small for a pixel drawn
  amp *= (1.0 - smoothstep(0.8, 2.2, lambda / L)) * (1.0 - smoothstep(0.16, 0.45, px / lambda)) * smoothstep(0.35, 0.9, lambda);
  return vec2(1.0, -t * side) / c * (amp * cos(phase * c));
}
` + shader.fragmentShader.replace('#include <opaque_fragment>', `
  {
    float L = vHull.x, B = vHull.y, made = vHull.z, churn = abs(vHull.w), age = vWake.w;
    float px = max(length(fwidth(vWakeAt.xz)) * 0.7, 1e-3);
    vec2 at = vWakeAt.xz;
    // no line of it is ruled: the water it runs through is uneven
    float rough = wakeNoise(at / 5.3) - 0.5, fine = wakeNoise(at / 1.7 + 9.0) - 0.5;
    float x = max(vWake.x + rough * 1.2, 0.05), y = abs(vWake.y + rough * 0.9 + fine * 0.35), side = vWake.y < 0.0 ? -1.0 : 1.0;
    float left = vTrack.w * (1.0 - smoothstep(0.82, 1.0, abs(vTrack.z)));

    // ---- the ship waves
    float r = max(y - B * 0.3, 0.0) / x;
    float disc = 1.0 - 8.0 * r * r, sq = sqrt(max(disc, 0.0));
    float inside = smoothstep(-0.22, 0.06, disc);
    float k0 = max(vWake.z / max(vWake.x, 0.5), 0.02);
    float tAcross = 2.0 * r / (1.0 + sq), tOut = (1.0 + sq) / (4.0 * max(r, 0.02));
    float cusp = 1.0 / (0.45 + sq);                          // highest along the wedge's edge
    float spent = pow(L / (L + max(x - L * 0.3, 0.0)), 0.55) * exp(-age / 26.0);
    float amp = made * spent * inside * smoothstep(0.0, L * 0.25, x) * (0.75 + 0.9 * wakeNoise(at / 11.0));
    vec2 sl = wakeTrain(vWake.z * (1.0 - r * tOut), tOut, k0, amp * 0.36 * cusp * smoothstep(0.03, 0.2, r), L, side, px)
            + wakeTrain(vWake.z * (1.0 - r * tAcross), tAcross, k0, amp * 0.085 * cusp, L, side, px);
    vec2 ahead = normalize(vTrack.xy + vec2(1e-5, 0.0)), star = vec2(-ahead.y, ahead.x);
    vec2 slope = -ahead * sl.x + star * sl.y;
    vec3 eye = normalize(cameraPosition - vWakeAt);
    vec2 eyeOn = normalize(eye.xz + vec2(1e-5, 0.0));
    // a face leaned from the eye gives back the sky, one leaned toward it shows the water's dark
    float sheen = dot(slope, eyeOn) * mix(1.5, 0.75, eye.y);
    #if NUM_DIR_LIGHTS > 0
      vec3 sunAt = inverseTransformDirection(directionalLights[0].direction, viewMatrix);
      sheen -= dot(slope, sunAt.xz) * 0.8 * uWakeDay;
    #endif
    // from high up, where the crests run together, the wedge's arms are a paler, ruffled band
    float high = smoothstep(0.12, 0.5, px);
    sheen *= 1.0 + 0.9 * high;
    sheen += high * amp * 0.16 * exp(-pow((r - 0.31) / 0.055, 2.0));
    // ---- the slick astern, smoothed by her passing
    float aft = x - L * 0.96;
    float lane = B * (0.36 + 0.13 * sqrt(max(aft, 0.0) / B));
    float onLane = exp(-pow(y / lane, 4.0)) * smoothstep(-0.5, 2.5, aft);
    sheen += onLane * made * 0.2 * exp(-age / 42.0) * (0.6 + 0.8 * wakeNoise(at / 3.4 + 4.0));

    // ---- the white water
    // streaks drawn out along her track, broken finer as they age
    vec2 run = vec2(vRun * 0.45, vWake.y + rough * 0.5);
    float grain = wakeNoise(run / 1.15) * 0.5 + wakeNoise(run / 0.47 + 5.0) * 0.3 + wakeNoise(run / 0.21 + 11.0) * 0.2;
    grain = mix(grain, 0.5, smoothstep(0.35, 1.6, px));
    float astern = onLane * min(made, 1.4) * churn * (exp(-max(aft, 0.0) / (3.0 * L)) * 0.45 + exp(-age / 11.0) * 0.72);
    // the moustache: close along her bows, thrown out as she goes faster
    float hull = B * 0.5 * smoothstep(-0.08, 0.26, x / L);
    float off = max(y - hull - 0.25, 0.0) / (0.3 + 0.6 * made + 0.06 * x);
    float bow = made * exp(-off * off) * exp(-x / (0.6 * L)) * smoothstep(0.0, 1.0, vWake.x + 0.2) * 1.05 * (1.0 - smoothstep(0.7, 1.0, x / L));
    // T-4839. Reflect the tug on the same ribbon as its wake. Project
    // from the water toward the hull along the reflected view ray. The
    // dark planking meets a pale deckhouse, broken by the passing crests.
    // Only the near flank is visible. Look end-on or down and it recedes.
    float reflected = 0.0;
    vec3 paint = vec3(0.0);
    if (vHull.w < 0.0 && vWake.x < L && made > 0.001 && px < 0.42) {
      float t = vWake.x / L;
      // steamerLines in fleet-model.js, with the tug's shoulder at
      // .30 and the round stern beginning at .72 of the length.
      float nose = max(0.0, 1.0 - t / 0.30);
      float tail = max(0.0, (t - 0.72) / 0.28);
      float halfBeam = 0.5 * B * pow(max(0.0, 1.0 - nose * nose), 0.62)
                     * sqrt(max(0.0, 1.0 - pow(tail, 2.6)));
      float gap = abs(vWake.y) - halfBeam;
      float resolved = 1.0 - smoothstep(0.12, 0.42, px);
      float crossView = side * dot(eye.xz, star);
      float face = smoothstep(0.06, 0.5, crossView);
      float angle = max(eye.y, 0.0) / max(crossView, 0.12);
      // Keep the distortion anchored to the moving water, not the hull.
      float chop = (fine + 0.4 * rough + 0.35 * sl.y) * resolved;
      float runToSide = max(0.0, gap + 0.42 * chop) / max(crossView, 0.12);
      float h = runToSide * max(eye.y, 0.0);
      float along = t + runToSide * dot(ahead, eye.xz) / L;
      float cabin = smoothstep(0.22, 0.28, along) * (1.0 - smoothstep(0.68, 0.74, along));
      float panel = smoothstep(1.15, 1.7, h + 0.85 * chop) * cabin;
      float house = h + 0.17 * B * angle;
      float shade = max(1.0 - smoothstep(1.1, 1.95, h),
          cabin * (1.0 - smoothstep(2.4, 3.35, house + chop)));
      paint = mix(vec3(0.009, 0.017, 0.014), vec3(0.48, 0.42, 0.31), panel)
            * mix(0.14, 1.0, uWakeDay);
      reflected = shade * face * resolved * smoothstep(0.0, 0.4, made)
                * smoothstep(0.0, 0.09, t) * (1.0 - smoothstep(0.85, 1.0, t))
                * clamp(0.76 - 0.13 * h + chop * 0.54, 0.0, 0.9);
      // Curl a broken lip around the actual entry of the bow, then
      // let it peel away into the existing diverging wave train.
      float ridge = (gap - (0.13 + 0.84 * t) * made - 0.38 * chop) / (0.14 + 0.32 * t + px);
      bow += 0.8 * min(1.0, made) * resolved * exp(-ridge * ridge)
           * smoothstep(0.01, 0.065, t) * (1.0 - smoothstep(0.24, 0.59, t));
    }
    // and the first of the wedge's crests, breaking
    float crest = smoothstep(0.22, 0.5, length(sl)) * step(0.0, sl.x) * smoothstep(0.6, 1.3, made) * exp(-x / (2.5 * L));
    float white = clamp(astern + bow + crest * 0.5, 0.0, 1.0);
    float foam = smoothstep(0.98 - white, 1.34 - white, grain + 0.12) * min(1.0, white * 1.6);
    foam = clamp(foam, 0.0, 0.86) * left;

    float wave = (1.0 - exp(-abs(sheen) * 2.4)) * (sheen > 0.0 ? 0.62 : 0.46) * left * (1.0 - foam);
    #ifdef USE_FOG
      vec3 skyOn = fogColor;
    #else
      vec3 skyOn = vec3(0.6, 0.66, 0.68);
    #endif
    // (the haze is dark by night already, so its light is only halved)
    vec3 waveCol = sheen > 0.0 ? skyOn * mix(0.5, 0.85, uWakeDay)
      : vec3(0.018, 0.022, 0.017) * mix(0.2, 1.0, uWakeDay);
    // Foam and reflected sky cover the hull image. Respect the
    // ribbon's distance and edge fades, including on a tight turn.
    reflected *= left * max(0.0, 1.0 - foam - wave);
    diffuseColor.a = foam + wave + reflected;
    if (diffuseColor.a < 0.004) discard;
    outgoingLight = (outgoingLight * foam + waveCol * wave + paint * reflected) / diffuseColor.a;
  }
  #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'wakes-1871-v2';
  return mat;
}

/**
 * @param light  the uniform the vessels' daylight comes in on ({ value: 0..1 })
 * @param routeAt  (route, s) → { e, n, bearing }, for a hull already on her round when first seen
 */
export function createWakes({ light = { value: 1 }, routeAt = null, detail = 'full' } = {}) {
  const count = MAX_WAKES * RINGS * LANES;
  const geo = new THREE.BufferGeometry();
  const attr = (name, size) => {
    const a = new THREE.BufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name, a);
    return a;
  };
  const aPos = attr('position', 3), aWake = attr('aWake', 4), aHull = attr('aHull', 4), aTrack = attr('aTrack', 4), aRun = attr('aRun', 1);
  const up = new Float32Array(count * 3);
  for (let i = 1; i < up.length; i += 3) up[i] = 1;
  geo.setAttribute('normal', new THREE.BufferAttribute(up, 3));
  const quads = (RINGS - 1) * (LANES - 1), index = new Uint16Array(MAX_WAKES * quads * 6);
  let q = 0;
  for (let w = 0; w < MAX_WAKES; w++) for (let i = 0; i < RINGS - 1; i++) for (let j = 0; j < LANES - 1; j++) {
    const a = (w * RINGS + i) * LANES + j, b = a + LANES;
    index.set([a, b, a + 1, a + 1, b, b + 1], q);
    q += 6;
  }
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.setDrawRange(0, 0);
  const mat = wakeMaterial(light);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'fleet-wakes';
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  // Over the water (opaque, drawn before it) and under every other see-through thing: the rigging's lines.
  mesh.renderOrder = -1;
  mesh.raycast = () => {};
  const census = { wakes: 0, points: 0 };
  // T-4940: blend opacity over the fleet's 1.2 s detail change. Moving
  // the cutoff alone would squeeze a distant tug's fade into a few frames.
  const ranges = Object.values(FAR_M);
  let tier = ranges.indexOf(FAR_M[detail] ?? FAR_M.full), remaining = 0;
  const weights = ranges.map((_, i) => Number(i === tier));
  const visibleAt = (d, far) => 1 - smooth((d / far - (1 - FAR_BAND)) / FAR_BAND);
  function setDetail(level) {
    const next = ranges.indexOf(FAR_M[level]);
    if (next < 0 || next === tier) return;
    tier = next;
    remaining = 1.2;
  }

  // One ribbon's rings, worked out here and then written: nothing is allocated a frame.
  const E = new Float64Array(RINGS), N = new Float64Array(RINGS), X = new Float64Array(RINGS), P = new Float64Array(RINGS),
    AGE = new Float64Array(RINGS), MADE = new Float64Array(RINGS), TE = new Float64Array(RINGS), TN = new Float64Array(RINGS), BEND = new Float64Array(RINGS);

  const stepOf = (u) => Math.max(STEP_M, u * STEP_S);
  const phaseOf = (d, u) => d * G / Math.pow(Math.max(u, 0.9), 2);

  /** Her wake as it would lie had she come round to here at `u` m/s. */
  function layBack(w, v, u) {
    const route = v.rec.route, step = stepOf(u);
    w.way.length = 0;
    for (let i = 1; i <= TRAIL - 1; i++) {
      const back = i * step - step * 0.5, p = routeAt(route, v.s - v.L / 2 - back);
      w.way.push({ e: p.e, n: p.n, u, age: back / u });
    }
    w.u = u;
  }

  /**
   * One hull this frame: her way over the water, and the way she came laid point by point.
   * `v` is fleet.js's vessel: pose, L, rec, s, drawn.
   */
  function follow(v, dt, underway) {
    const p = v.pose;
    let w = v.wake;
    if (!w) {
      w = v.wake = { e: p.e, n: p.n, u: 0, run: 1000, way: [] };
      if (underway && v.rec.route && routeAt) layBack(w, v, v.rec.speed_m_s ?? 3);
      return w;
    }
    const de = p.e - w.e, dn = p.n - w.n, moved = Math.hypot(de, dn);
    w.e = p.e; w.n = p.n;
    if (!(dt > 0)) {
      if (moved > v.L) { v.wake = null; return follow(v, dt, underway); }
      return w;
    }
    // Put somewhere else at a stroke (gone home, a clock moved): the old wake is not hers any more.
    if (moved > Math.max(v.L, 40 * dt)) { v.wake = null; return follow(v, dt, underway); }
    const b = p.bearing * DEG, fe = Math.sin(b), fn = Math.cos(b);
    const now = Math.max(0, (de * fe + dn * fn) / dt);
    w.u += (now - w.u) * Math.min(1, dt * 2.5);
    // Her run so far, kept small enough for the shader's floats (the streaks' grain starts over there).
    w.run = (w.run + now * dt) % 4000;
    const way = w.way;
    for (const o of way) o.age += dt;
    while (way.length && way[way.length - 1].age > LIFE_S) way.pop();
    const se = p.e - fe * v.L / 2, sn = p.n - fn * v.L / 2;
    // Going astern, or swinging her stern over it: what she backs across is stirred away.
    while (way.length && (way[0].e - se) * fe + (way[0].n - sn) * fn > 0.5) way.shift();
    if (w.u > STILL && (!way.length || Math.hypot(way[0].e - se, way[0].n - sn) >= stepOf(w.u))) {
      const o = way.length >= TRAIL - 1 ? way.pop() : {};
      o.e = se; o.n = sn; o.u = w.u; o.age = 0;
      way.unshift(o);
    }
    return w;
  }

  /** Write ribbon `slot` for `v`; false when there is nothing of it to see. */
  function write(slot, v, w, seen) {
    const p = v.pose, way = w.way, L = v.L, B = FLEET_KINDS[v.kind]?.hull.B ?? v.B;
    if (!way.length && w.u <= STILL) return false;
    const b = p.bearing * DEG, fe = Math.sin(b), fn = Math.cos(b);
    const nowMade = wakeStrength(w.u, L);
    for (let i = 0; i < HULL_RINGS; i++) {
      const f = 0.5 - i / (HULL_RINGS - 1);
      E[i] = p.e + fe * L * f; N[i] = p.n + fn * L * f;
      AGE[i] = 0; MADE[i] = nowMade;
    }
    const n = HULL_RINGS + way.length;
    for (let i = 0; i < way.length; i++) {
      const o = way[i], k = HULL_RINGS + i;
      E[k] = o.e; N[k] = o.n; AGE[k] = o.age; MADE[k] = wakeStrength(o.u, L);
    }
    X[0] = 0; P[0] = 0;
    for (let i = 1; i < n; i++) {
      const d = Math.hypot(E[i] - E[i - 1], N[i] - N[i - 1]);
      X[i] = X[i - 1] + d;
      P[i] = P[i - 1] + phaseOf(d, i < HULL_RINGS || !way[i - HULL_RINGS] ? w.u : way[i - HULL_RINGS].u);
    }
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), c = Math.min(n - 1, i + 1);
      let te = E[a] - E[c], tn = N[a] - N[c];
      const l = Math.hypot(te, tn);
      if (i < HULL_RINGS || l < 1e-6) { te = fe; tn = fn; } else { te /= l; tn /= l; }
      TE[i] = te; TN[i] = tn;
    }
    // How sharply the way bends here (1/m, + where the turn's inside is to starboard).
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 2), c = Math.min(n - 1, i + 2);
      BEND[i] = X[c] > X[a] ? (TE[a] * TN[c] - TN[a] * TE[c]) / Math.max(1, X[c] - X[a]) : 0;
    }
    // The end of the ribbon is reached at nothing, whether by age or by its length.
    const reach = Math.max(L * 1.5, (TRAIL - 2) * stepOf(w.u) + L);
    for (let i = 0; i < RINGS; i++) {
      const k = Math.min(i, n - 1), x = X[k];
      const half = Math.min(HALF_MAX_M, x * WEDGE * 1.22 + B * 0.9 + 1.5);
      const left = seen * (1 - smooth((AGE[k] / LIFE_S - 0.55) / 0.45)) * (1 - smooth((x / reach - 0.6) / 0.4))
        * (k === n - 1 && i >= HULL_RINGS ? 0 : 1);
      for (let j = 0; j < LANES; j++) {
        const across = (j / (LANES - 1)) * 2 - 1;
        // Inside a turn the ribbon stops short of the turn's centre, or it would fold over itself.
        const bend = BEND[k] * Math.sign(across);
        const h = bend > 1e-4 ? Math.min(half, Math.max(B * 0.8, 0.85 / bend)) : half;
        const y = across * h, o = (slot * RINGS + i) * LANES + j;
        aPos.setXYZ(o, E[k] + TN[k] * y, LIFT_M, -(N[k] - TE[k] * y));
        aWake.setXYZW(o, x, y, P[k], AGE[k]);
        aHull.setXYZW(o, L, B, MADE[k], CHURN[v.kind] ?? 0.5);
        aTrack.setXYZW(o, TE[k], -TN[k], across, left);
        aRun.setX(o, w.run - x);
      }
    }
    census.points += n;
    return true;
  }

  /**
   * Every frame, once the hulls are posed. `hulls` is fleet.js's vessels; `underway(v)` says
   * whether she is on her round just now, `away(v)` whether the visitor has taken her (or her tug)
   * out; `camera` is where it is seen from.
   */
  function update(dt, camera, hulls, underway, away = () => false) {
    if (remaining > 0 && dt > 0) {
      const k = Math.min(1, dt / remaining);
      for (let i = 0; i < weights.length; i++) weights[i] += (Number(i === tier) - weights[i]) * k;
      remaining = Math.max(0, remaining - dt);
    }
    let slot = 0;
    census.points = 0;
    const ce = camera.position.x, cn = -camera.position.z;
    for (const v of hulls) {
      if (!v.present) { v.wake = null; continue; }
      const goes = !!v.rec.route || away(v);
      if (!goes && !v.wake) continue;
      const w = follow(v, dt, underway(v));
      const d = Math.hypot(v.pose.e - ce, v.pose.n - cn);
      let seen = 0;
      if (!remaining) seen = visibleAt(d, ranges[tier]);
      else for (let i = 0; i < weights.length; i++) seen += weights[i] * visibleAt(d, ranges[i]);
      if (seen <= 0 || slot >= MAX_WAKES) continue;
      if (write(slot, v, w, seen)) slot++;
      else if (!goes) v.wake = null;   // lying still, her wake gone: nothing more to follow
    }
    census.wakes = slot;
    geo.setDrawRange(0, slot * quads * 6);
    mesh.visible = slot > 0;
    if (slot) for (const a of [aPos, aWake, aHull, aTrack, aRun]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, slot * RINGS * LANES * a.itemSize);
      a.needsUpdate = true;
    }
  }

  return { mesh, census, update, setDetail, dispose() { geo.dispose(); mat.dispose(); } };
}
