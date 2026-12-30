// SPDX-License-Identifier: GPL-3.0-or-later
// T-3586. One gust rhythm shared by everything that moves in the wind and by the
// wind you hear. Owner, 2026-11-13: "it would be nice if the wind sound worked with
// the trees so it would be noticeable, to see when the trees blow ... dont make the
// wind too loud or noticeable until its right", then "assume this applies in all years".
//
// A gust is a front that travels across the town from the south-west (the July
// south-westerly the fort's flags already fly in, flags.js WIND_FROM_DEG) at GUST.speed m/s. Its
// strength at a place and time is one smooth number in [GUST.min, 1]: 1 is the sway
// every tree and vine had before (so nothing ever swings farther than it did, and a
// wall vine stays off its wall, T-3383), and lulls between gusts are calmer. The
// same function is written once here in JS and once as GLSL (GUST_GLSL), so the
// crown you see bend is the gust you hear.
//
// The rhythm repeats every GUST.period seconds exactly (its three swells divide it),
// so the clock wraps with no seam and stays small enough for phone shader precision.
// Every number here is a listening and looking choice, not weather
// (L-wind-gusts-3586).
export const GUST = Object.freeze({
  min: 0.35, period: 240, speed: 7,
  // Unit vector the gust front travels toward, east/north: toward the north-east.
  dir: Object.freeze([0.82 / Math.hypot(0.82, 0.57), 0.57 / Math.hypot(0.82, 0.57)]),
  swells: Object.freeze([[48, 0.5, 0], [30, 0.3, 1.7], [20, 0.2, 4.1]]),
});

/** The same compass vector in the renderer's east/up/minus-north coordinates. */
export const WIND_SCENE = Object.freeze([GUST.dir[0], 0, -GUST.dir[1]]);

// T-4035: Settings › Weather's wind (weather.js). The direction the gust fronts travel and
// every plant bends, and how hard: `uTownWind` is (x, z) the scene direction the wind blows
// toward, then the sway's multiple (1 is the sway every plant had before, at the breeze
// TOWN_WIND.baseMps), then the wind sound's multiple. Until the weather sets it, it is the
// south-westerly breeze above, exactly as before.
// GUST.dir is a wind from about 235 degrees (west-south-west of south-west).
export const TOWN_WIND = Object.freeze({ baseMps: 5, minSway: 0.15, maxSway: 2.2,
  fromDeg: (Math.atan2(GUST.dir[0], GUST.dir[1]) * 180 / Math.PI + 180) % 360 });
// One brief, local bough deflection in metres. xyz is the landing site.
export const uBranchVisit = { value: { x:0, y:0, z:0, w:0, isVector4:true } };
export const uTownWind = { value: { x: WIND_SCENE[0], y: WIND_SCENE[2], z: 1, w: 1, isVector4: true } };
/** The scene direction (x, z) the wind blows toward, shared with flora's uChiWind. */
export const townWindScene = { x: WIND_SCENE[0], y: WIND_SCENE[2], isVector2: true };
// Cloth must be able to fall still, even though the trees keep a sway floor.
let clothMps = TOWN_WIND.baseMps;
const town = { dir: [...GUST.dir], sway: 1, sound: 1 };
/** A wind FROM `fromDeg` (clockwise from north) at `mps` metres a second at the ground. */
export function setTownWind({ mps = TOWN_WIND.baseMps, fromDeg = TOWN_WIND.fromDeg } = {}) {
  const to = ((Number(fromDeg) || 0) + 180) * Math.PI / 180;
  town.dir = [Math.sin(to), Math.cos(to)];
  clothMps = Math.max(0, Number(mps) || 0);
  town.sway = Math.min(TOWN_WIND.maxSway, Math.max(TOWN_WIND.minSway, (Number(mps) || 0) / TOWN_WIND.baseMps));
  town.sound = Math.min(1.6, Math.max(0.4, 0.4 + 0.6 * town.sway));
  const v = uTownWind.value;
  v.x = town.dir[0]; v.y = -town.dir[1]; v.z = town.sway; v.w = town.sound;
  townWindScene.x = v.x; townWindScene.y = v.y;
  return { ...town };
}
export const townWind = () => ({ ...town });

/** Convert a world displacement to an orthogonal, possibly scaled plant frame.
 *  Batched and instanced planting matrices contain translation, yaw and scale,
 *  never shear. Dividing by each column's squared length preserves metres and
 *  compass direction even when a crown is widened independently of its height. */
export const WIND_FRAME_GLSL = `
#define chiWindDirection (uTownWind.xy)
vec3 chiWindToLocal(vec3 delta, mat3 frame) {
  return vec3(dot(delta, frame[0]), dot(delta, frame[1]), dot(delta, frame[2]))
    / max(vec3(dot(frame[0], frame[0]), dot(frame[1], frame[1]), dot(frame[2], frame[2])), vec3(1e-8));
}
`;

const TAU = Math.PI * 2;
let clock = 0;

/** Advance the shared clock once per frame (main.js). Returns the wrapped clock. */
export function advanceGust(dt) {
  if (Number.isFinite(dt) && dt > 0) clock = (clock + Math.min(dt, 1)) % GUST.period;
  return clock;
}
export const gustClock = () => clock;
/** For tests and tools only. */
export function setGustClock(t) { clock = ((Number(t) || 0) % GUST.period + GUST.period) % GUST.period; }

/** Gust strength in [GUST.min, 1] at world east `e`, north `n`, at clock `t`. */
export function gustAt(e = 0, n = 0, t = clock) {
  const s = t - (e * town.dir[0] + n * town.dir[1]) / GUST.speed;
  let v = 0;
  for (const [p, a, ph] of GUST.swells) v += a * Math.sin(TAU * s / p + ph);
  const k = 0.5 + 0.5 * v; // 0..1
  return GUST.min + (1 - GUST.min) * k * k;
}

/** The scene's own x/z (x = east, z = -north) convenience. */
export const gustAtScene = (x, z, t = clock) => gustAt(x, -z, t);

// T-4796. The same front reaches a staff or a loose hem as the branches
// beside it. Treat the selected speed as a breeze with lulls and peaks.
// Scale by 0.61 in a lull and 1.52 at peak, capped at the flag’s top speed.
export function clothWindAt(x, z, mps = clothMps) {
  return mps > 0 ? Math.min(12.5, mps * (0.12 + 1.4 * gustAtScene(x, z))) : 0;
}

// A light pressure on the downwind hem. Stay within two centimetres
// even in a gale. Fill the actor's existing pose parameters in world metres.
export function setHemWind(out, actor) {
  let reach = 0;
  if (globalThis.__chicago4d?.streetRealism?.sharedGusts && actor.tier === 'full' && actor.distance < 12
      && !actor.indoors && !actor.roomLight && !actor.sheltered && !actor.posture) {
    const p = actor.root.position;
    const speed = clothWindAt(p.x, p.z);
    const t = Math.min(1, (12 - actor.distance) / 4); // fade from 8 to 12 m
    reach = t * t * (3 - 2 * t) * 0.02 * speed * speed / (speed * speed + 25);
  }
  out.windX = reach * townWindScene.x;
  out.windZ = reach * townWindScene.y;
}

/** Shared uniform: the wrapped clock. Every patched material holds this object. */
export const uGustClock = { value: 0 };
export function syncGustUniform() { uGustClock.value = clock; return uGustClock; }

/** GLSL twin of gustAt, for a vertex shader with `uniform float uGustClock;`.
 *  `w` is the world position (three.js: x east, z = -north). */
// T-4035: the front travels along uTownWind.xy (scene x, z) and the sway is scaled by its
// z; with the default uniform this is the south-westerly rhythm, number for number.
export const GUST_GLSL = `
uniform vec4 uTownWind;
float chiTownGust(vec3 w) {
  float s = uGustClock - dot(w.xz, uTownWind.xy) / ${GUST.speed.toFixed(4)};
  float v = ${GUST.swells.map(([p, a, ph]) => `${a.toFixed(4)} * sin(${(TAU / p).toFixed(6)} * s + ${ph.toFixed(4)})`).join('\n    + ')};
  float k = 0.5 + 0.5 * v;
  return (${GUST.min.toFixed(4)} + ${(1 - GUST.min).toFixed(4)} * k * k) * uTownWind.z;
}
`;

/** How the wind you hear follows the gust where you stand: 0.3x the old leaf-rustle
 *  level in a lull, 1.6x at a gust's top, so a gust is heard as the crowns bend while
 *  the average stays at or under the quiet town mix the owner set on 2026-11-11
 *  (0.012 in 1904 peaks at 0.019, against the 0.13 he found too strong). */
export const WIND_SOUND = Object.freeze({ lull: 0.3, peak: 1.6 });
export const windGustGain = g => (WIND_SOUND.lull + (WIND_SOUND.peak - WIND_SOUND.lull)
  * Math.min(1, Math.max(0, (g - GUST.min) / (1 - GUST.min)))) * town.sound;
