// T-4072: the light inside a room. The ticket: "A LightProbeGrid baked over a few frames at load;
// gas jets or oil lamps by room kind; one box-projected reflection probe per room; one tone
// mapper and LUT shared with the street." Its acceptance: "No clipped blacks or blown windows at
// the critic anchors" and "Bake time measured on the phone profile."
//
// A job kernel in the street renderer's sense (renderers/web/js/jobs/): plain data in, typed
// arrays out, no three.js, no file access, no bare imports. lit.mjs puts what it answers on the
// GPU; interior-entry.js runs the bake a slice a frame and the meter every frame.
//
// THE MODEL. A room is lit by three things and nothing else, since the walls keep the town's sun
// and sky out (lit.mjs takes the street's direct light and sky fill off the rooms' materials):
//   - its LAMPS, each a point of its fuel's colour and strength (interiors/light/lamps.json),
//     where furnishing spreads them (furnish.mjs spreadLamps), lit by the lamplighter's rule
//     below;
//   - the DAYLIGHT through its windows: the sky's and the street's radiance through each pane
//     the window's bars and blind leave open (assemble.mjs `daylight`, T-4071), as the solid
//     angle that pane fills from a probe; and the SUN'S PATCHES on its floor and walls
//     (daylight.mjs sunPatches), drawn by lit.mjs as light on the surfaces they fall on;
//   - the BOUNCE of all of it off the room's own floor, walls and ceiling, by the integrating
//     sphere: everything that comes into a room of surface A and mean reflectance rho leaves its
//     walls at rho * flux / (pi * A * (1 - rho)), every bounce counted, the same in every
//     direction; spread over the room by each probe's view of its windows (T-4075, steeper since
//     T-4191: BOUNCE_FALLOFF), so its flux is the sphere's but it falls off from the glass. A room
//     with light coming in is never black: its shadows are held off black by a toe (compose).
// Light passes no inner door: a lamp lights its own room (its bounce too), and a room with
// neither lamp nor window is lit only by what its probes share with the next room's at the
// wall between them. That is a simplification, not a claim.
//
// THE PROBE GRID. One grid over the building in the plan's own frame, a probe every PROBE_M
// across and along and PROBE_Y_M up, each the second-order spherical harmonics of the light
// arriving at it (nine coefficients a colour), packed as three.js 0.185's LightProbeGrid packs
// them (a 3D texture of seven slices a probe, each z run padded, three's own shader's maths),
// with the room each probe stands in kept in the coefficient slot three leaves spare, for the
// reflection probes. A probe standing in no room (in a wall, outside) takes the mean of its
// neighbours that do, so a wall's light is not pulled to black between them.
//
// THE BAKE has two parts. `createLightBake().step(ms)` lays the grid and the transfer to every
// probe from its room's lamps and window panes, a slice of probes at a time (the "few frames at
// load"); `compose(daylight)` then puts the hour's sky, street and sun, the lamps' scale and the
// bounce together into the coefficients, which is cheap enough for one frame and runs again
// only when the hour moves the light.
//
// THE REFLECTION PROBES. One a room: the room's box (its outline's bounds from floor to
// ceiling), and the radiance of each of its six faces at FACE_TEXELS x FACE_TEXELS points,
// read from the grid at the face (its finish's reflectance times the irradiance there over pi)
// and from its windows (the street through the glass). A surface's reflection is read by
// casting the reflected ray to the box's face (box projection), as three's parallax-corrected
// examples do; no camera renders it, so it costs no frame and a few hundred bytes.
//
// THE METER. The street's exposure is the street's; stepping in, world.js setIndoor eases it by
// `stops` (T-4068's fixed 0.75 was that number before this). `meter` chooses them: enough to
// bring the room's mean radiance to KEY_V at the tone mapper's input, but never so many that
// the brightest thing its windows show would pass WINDOW_OUT by more than WINDOW_OVER_STOPS
// (the street may glow white through the glass), and never fewer than STOPS_MIN. The tone mapper is the street's own (ACES Filmic, three's
// fit), ported below so the tests read a frame as the page draws it.

import { strictlyInside, properlyCross, signedArea, interiorPoint } from './geometry.mjs';
import { spreadLamps } from './furnish.mjs';
import { FINISH_CLASS, finishesOf } from './assemble.mjs';

/** The rooms' finishes from a room library (assemble.mjs finishesOf), for the page. */
export { finishesOf };

export const LIGHT = 'interior-light/1';
/** The probe grid's spacing across and along (x, z) and up (y), metres. */
export const PROBE_M = 1.0;
export const PROBE_Y_M = 1.2;
/** A room taller than this (m) is read in every layer of the grid (probeLayout). */
const TALL_M = 4.5;
/**
 * The most probes a building's grid holds: a larger building's spacing across and along grows to
 * fit (its rooms are larger too, and their light smoother). It bounds the bake's time and the
 * light's memory, two buildings of which are held at once on a phone with little to spare.
 */
export const PROBE_MAX = 2048;
/**
 * The page's light work a frame, ms of main-thread time on the machine it runs on (the work is
 * cut at it, so a frame holds it and one more unit: a probe, or the stretch to the next yield).
 */
export const SLICE_MS = 1;
/** How fast the eye adapts to a room's light, its time constant (s; ours). */
export const ADAPT_S = 0.6;
/** A reflection probe's face, in texels a side. */
export const FACE_TEXELS = 4;
/** What a window's glass passes (ours: a period sheet, clean; no record measured one). */
export const GLASS_T = 0.85;
// T-4088: an estimate for the hotels' dressed windows. A share of the
// transmitted beam scatters at the glass and fabric. Its first incidence is
// spread over the room instead of the patch. The same total flux bounces.
export const HOTEL_SCATTER = 0.15;
/** The window glass's own opacity as the page draws it (interior-entry.js materialFor). */
export const GLASS_OPACITY = 0.22;
/** A lamp nearer a probe than this is taken at this distance (a flame is not a point). */
const NEAR_LAMP_M = 0.35;
/** A probe this near a burning lamp is in its glare, and is not metered as the room's darkest (m). */
export const LAMP_GLARE_M = 0.9;
/** Each pane is read as this many sub-panes a side. */
const PANE_SPLIT = 2;
/** A pane further than this many of its own widths from a probe is taken whole. */
const FAR_PANE = 1.5;
/** The brightest wall across the street, for the window guard (ours: a light paint or limewash). */
export const FACADE_ALBEDO = 0.6;
/**
 * T-4075: how a room's daylight bounce falls off from where the daylight comes in. The light a
 * room's surfaces send on is brightest by its windows and doors (the floor and reveals the sky
 * falls on) and least in its far corners, as in any side-lit room: the bounce at a probe is the
 * room's mean (bounceOf: the integrating sphere) times 1 - SHARE + SHARE (o / o mean) ^ POWER,
 * o the probe's view of the room's windows and openings, the weights' mean 1 over the room, so
 * its flux is the sphere's. Ours, set by eye against the critic's "evenly lit" (Dec 11 2026): a
 * shop's back is about a third as bright as its front, as a daylight factor falls off.
 * The T-4075 fix round (Dec 14 2026) steepened it to share 0.85, power 0.9; T-4191 (the critic's lighting about 3 of 10, Dec 13 2026: the rooms still read evenly lit)
 * makes it all fall-off (SHARE 1, no even part left) at POWER 0.6 (about the distance to the
 * glass to the -1.2), with an opening weighed by the light beyond it (`glow` below), and the
 * shadows' lift a toe that leaves the lit part alone (compose): the slice's sales floor in its
 * back third now reads some 2.8 stops under its floor within 3 m of the front glass (T-4075's
 * 1.4), as a daylight factor of under one per cent at the back of a deep shop against several
 * by its window.
 */
export const BOUNCE_FALLOFF = { share: 1, power: 0.6 };
/** T-4075's fall-off, kept for the lift of a room with no window of its own (from its doors). */
export const LIFT_FALLOFF = { share: 0.7, power: 0.6 };

/**
 * The rooms' finishes' reflectance (linear): T-4115 draws them from the materials library
 * (surfaces.mjs), and these are its layers' measured means (assets/textures/interiors_cc0/
 * manifest.json `mean_linear_rgb`, as sRGB; `textile` is linen), as interior-entry.js FINISH,
 * which tools/test_interiors_light.mjs holds to this table and the manifest.
 */
export const FINISH_SRGB = {
  pine_boards: 0xaa7c54, lime_plaster: 0xd8d3d0, wallpaper_ground: 0x9e8c78, grained_wood: 0x67301b,
  brick: 0x8b6957, cast_iron: 0xd5d5d5, brass: 0xdec68f, textile: 0xc5b79c,
};
export const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const linearToSrgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
export const hexLinear = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255].map((v) => srgbToLinear(v / 255));
export const ALBEDO = Object.fromEntries(Object.entries(FINISH_SRGB).map(([k, h]) => [k, hexLinear(h)]));
const WAINSCOT_M = 0.9;
export const luminance = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

// --- the scene's daylight ------------------------------------------------------------------------

/**
 * The street's light at an hour, as world.js lights the town, for the tests and for a page that
 * has no world (the page reads world.js interiorDaylight() instead). Constants are world.js's
 * and time-of-day.js's, held to them by tools/test_interiors_light.mjs.
 *   grade         time-of-day.js gradeAt(elevation) (sunK, fillK, envBoost, adapt, warm, nightK)
 *   dir           the way the key light travels, world frame [east, up, north]... see keyDir
 * Answers { sun: rgb irradiance of the key light on a surface square to it, keyDir (toward the
 * key, [e, n, up]), fillUp: rgb irradiance of the sky on a level surface, sky: rgb radiance of the
 * sky seen level, ground: rgb radiance of the street, exposure: the street's tone-mapping
 * exposure, lampScale }.
 */
export const WORLD = {
  SUN_INTENSITY: 3.0, SUN_SRGB: 0xfff2dc, LOW_SUN_SRGB: 0xffa463, SKY_FILL_UP: [0.3663, 0.7916, 1.5492],
  GROUND_SRGB: 0x7a6b4e, BASE_EXPOSURE: 0.95, NIGHT_KEY: 0.42, NIGHT_KEY_SRGB: 0xa9bcff,
  NIGHT_KEY_AZIMUTH: 150, NIGHT_KEY_ELEVATION: 52, NIGHT_KEY_FULL: 1.7,
};
/**
 * How the scene's light stands to a lamp's: the scene's key in scene units over the key it stands
 * for in lux. By day the full sun (SUN_INTENSITY) stands for about 100,000 lx; by night a full
 * moon's key (NIGHT_KEY x NIGHT_KEY_FULL) stands for about a quarter of a lux. Both are common
 * round figures, not records (ours). A lamp's candela over d^2 is lux; times the scale it is in
 * the scene's units, so a lamp is lifted by night exactly as the town's own night is lifted, and
 * by day it is as small beside the sun as a real one is.
 */
export const LUX = { day: 100000, night: 0.25 };
export function lampScale(sunK) {
  const day = WORLD.SUN_INTENSITY / LUX.day, night = (WORLD.NIGHT_KEY * WORLD.NIGHT_KEY_FULL) / LUX.night;
  const t = Math.min(1, Math.max(0, 1 - sunK));
  return Math.exp(Math.log(day) * (1 - t) + Math.log(night) * t);
}

export function daylightOf({ grade, elevationDeg, azimuthDeg, lift = 1 }) {
  const lin = hexLinear;
  const DEG = Math.PI / 180;
  let key, keyDir;
  if (grade.sunK > 0) {
    const el = Math.max(elevationDeg, 1.0);
    const c = lin(WORLD.SUN_SRGB), w = lin(WORLD.LOW_SUN_SRGB);
    key = c.map((v, i) => (v + (w[i] - v) * grade.warm) * WORLD.SUN_INTENSITY * grade.sunK);
    keyDir = dirOf(azimuthDeg, el);
  } else {
    key = lin(WORLD.NIGHT_KEY_SRGB).map((v) => v * WORLD.NIGHT_KEY * grade.nightK * (grade.moonKey ?? 1));
    keyDir = dirOf(WORLD.NIGHT_KEY_AZIMUTH, WORLD.NIGHT_KEY_ELEVATION);
  }
  const fill = WORLD.SKY_FILL_UP.map((v) => v * grade.fillK * (grade.envBoost ?? 1) * lift);
  const up = Math.max(0, keyDir[2]);
  const refl = lin(WORLD.GROUND_SRGB);
  const ground = refl.map((r, i) => (r * (key[i] * up + WORLD.SKY_FILL_UP[i] * grade.fillK)) / Math.PI);
  return {
    key, keyDir, fillUp: fill, sky: fill.map((v) => v / Math.PI), ground,
    exposure: WORLD.BASE_EXPOSURE * grade.adapt, lampScale: lampScale(grade.sunK), sunK: grade.sunK,
  };
  function dirOf(az, el) { return [Math.sin(az * DEG) * Math.cos(el * DEG), Math.cos(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG)]; }
}

/**
 * The street's light as light.mjs reads it, from daylightOf()'s answer or world.js
 * interiorDaylight()'s: the sky's radiance (the fill's over pi: a sky that gives a level surface
 * fillUp gives it as a uniform dome of fillUp / pi) and the lamps' scale filled in where missing.
 */
export function asDaylight(d) {
  return { ...d, sky: d.sky ?? d.fillUp.map((v) => v / Math.PI), lampScale: d.lampScale ?? lampScale(d.sunK ?? 1) };
}

/** A world vector [east, north, up] into a building's plan frame [x, y, z] (walk.mjs contextFrame). */
export function toPlanDir(frame, [e, n, u]) {
  return [frame.cos * e + frame.sin * n, u, frame.sin * e - frame.cos * n];
}

// --- the lamps -------------------------------------------------------------------------------------

/** Linear RGB of a flame or filament at `kelvin`, luminance 1 (Kang et al.'s fit of the Planckian locus). */
export function kelvinRGB(kelvin) {
  const T = Math.min(4000, Math.max(1667, kelvin));
  const x = -0.2661239e9 / T ** 3 - 0.2343589e6 / T ** 2 + 0.8776956e3 / T + 0.179910;
  const y = T < 2222
    ? -1.1063814 * x ** 3 - 1.34811020 * x ** 2 + 2.18555832 * x - 0.20219683
    : -0.9549476 * x ** 3 - 1.37418593 * x ** 2 + 2.09137015 * x - 0.16748867;
  const X = x / y, Y = 1, Z = (1 - x - y) / y;
  const rgb = [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.2040 * Y + 1.0570 * Z]
    .map((v) => Math.max(0, v));
  const L = luminance(rgb);
  return rgb.map((v) => v / L);
}

/**
 * Every lamp of a plan as a light: its kind's fuel, candela and colour from the lamp kit, at the
 * place furnishing gives it (a plan not furnished has its lamps spread here by the same rule),
 * graded and cited as the furniture is: the basis's records only inside the years it speaks for.
 */
export function lampsOf(plan, kit) {
  const year = plan.year ?? 1871;
  const byId = new Map(plan.rooms.map((r) => [r.id, r]));
  const floorOf = (r) => floorY(plan, r);
  const placed = plan.furnished ? plan.lamps ?? [] : spreadLamps(plan, [], {
    wallRuns: (r) => wallRuns(plan, r), byId, floorOf,
  });
  const out = [];
  for (const l of placed) {
    const r = byId.get(l.room), k = kit.lamps[l.kind];
    if (!r || !k) continue;
    let basisId = k.basis, cd = k.candela, K = k.kelvin;
    if (basisId === 'gas') {
      basisId = year >= 1890 ? kit.by_fuel.gas.from_1890 : kit.by_fuel.gas.before_1890;
      if (year >= 1890 && k.mantle) { cd = k.mantle.candela; K = k.mantle.kelvin; }
    }
    const b0 = kit.bases[basisId];
    const inYears = b0 && year >= b0.years[0] && year <= b0.years[1];
    const basis = inYears ? basisId : 'reconstructed';
    const at = lampPoint(plan, r, l, k.mount);
    out.push({ id: l.id, room: l.room, kind: l.kind, fuel: k.fuel, at, candela: cd, kelvin: K, rgb: kelvinRGB(K),
      grade: kit.grade ?? 'reconstructed', basis, sources: [...(kit.bases[basis]?.sources ?? [])], tags: [...(l.tags ?? [])], ...(l.on ? { on: l.on } : {}) });
  }
  return out;
}

/** Where a lamp burns: its plan point and height as the plan (or the spreading) gives it; a hearth's fire low. */
function lampPoint(plan, r, l, mount) {
  const y0 = floorY(plan, r);
  if (Array.isArray(l.at) && l.at.length === 3) return mount === 'hearth' ? [l.at[0], y0 + 0.35, l.at[2]] : [...l.at];
  const [x, z] = interiorPoint(r.polygon);
  return [x, y0 + (mount === 'hearth' ? 0.35 : 1.8), z];
}

/** A room's floor over the base of the walls (cells.mjs's y0). */
export function floorY(plan, r) {
  return (plan.levels[r.level]?.floor_m ?? 0) - (r.sunk_m ?? 0);
}
function ceilingY(plan, r) {
  const lv = plan.levels[r.level] ?? { height_m: 3 };
  return floorY(plan, r) + (r.ceiling?.height_m ?? lv.height_m - 0.3);
}

/** A room's walls clear of its openings, as furnish.mjs lays a hung piece's (for spreadLamps). */
function wallRuns(plan, r) {
  const runs = [], m = r.polygon.length;
  for (let i = 0; i < m; i++) {
    const a = r.polygon[i], b = r.polygon[(i + 1) % m], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.3) continue;
    const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    let free = [[0, len]];
    for (const p of plan.portals ?? []) {
      if (!p.rooms.includes(r.id) || p.kind === 'blind') continue;
      const s = p.edge.map((q) => (q[0] - a[0]) * u[0] + (q[1] - a[1]) * u[1]);
      const off = p.edge.map((q) => Math.abs((q[0] - a[0]) * u[1] - (q[1] - a[1]) * u[0]));
      if (off[0] > 0.02 || off[1] > 0.02) continue;
      const lo = Math.min(...s) - 0.1, hi = Math.max(...s) + 0.1;
      free = free.flatMap(([f0, f1]) => [[f0, Math.min(f1, lo)], [Math.max(f0, hi), f1]]).filter(([f0, f1]) => f1 - f0 > 0.05);
    }
    // inward: the side of the edge the room's interior point is on
    let n = [-u[1], u[0]];
    const mid = [(a[0] + b[0]) / 2 + n[0] * 0.05, (a[1] + b[1]) / 2 + n[1] * 0.05];
    if (!strictlyInside(mid, r.polygon)) n = [u[1], -u[0]];
    for (const [s0, s1] of free) runs.push({ edge: i, a, u, n, s0, s1, len });
  }
  return runs;
}

// --- spherical harmonics (three.js SphericalHarmonics3's basis and order) ---------------------------

export function shBasis(x, y, z, out = new Float64Array(9)) {
  out[0] = 0.282095;
  out[1] = 0.488603 * y; out[2] = 0.488603 * z; out[3] = 0.488603 * x;
  out[4] = 1.092548 * x * y; out[5] = 1.092548 * y * z; out[6] = 0.315392 * (3 * z * z - 1);
  out[7] = 1.092548 * x * z; out[8] = 0.546274 * (x * x - y * y);
  return out;
}
/** Irradiance at normal n from nine rgb coefficients c (27, coefficient-major), as three's shader reads it. */
export function shIrradiance(c, o, n) {
  const [x, y, z] = n, out = [0, 0, 0];
  for (let ch = 0; ch < 3; ch++) {
    const k = (i) => c[o + i * 3 + ch];
    const v = k(0) * 0.886227 + k(1) * 2 * 0.511664 * y + k(2) * 2 * 0.511664 * z + k(3) * 2 * 0.511664 * x
      + k(4) * 2 * 0.429043 * x * y + k(5) * 2 * 0.429043 * y * z + k(6) * (0.743125 * z * z - 0.247708)
      + k(7) * 2 * 0.429043 * x * z + k(8) * 0.429043 * (x * x - y * y);
    out[ch] = Math.max(0, v);
  }
  return out;
}
/**
 * A small source projected to second order rings: a lobe of negative light behind it that the
 * shader clamps to black. Its bands are damped by Lanczos' sigma factors (sinc(l / 3): 1, 0.827,
 * 0.413), the usual cure, at the cost of a softer direction.
 */
export const SIGMA = [1, Math.sin(Math.PI / 3) / (Math.PI / 3), Math.sin((2 * Math.PI) / 3) / ((2 * Math.PI) / 3)];
function dering(Y) {
  Y[1] *= SIGMA[1]; Y[2] *= SIGMA[1]; Y[3] *= SIGMA[1];
  for (let i = 4; i < 9; i++) Y[i] *= SIGMA[2];
  return Y;
}
/** shIrradiance for one channel's nine coefficients. */
export function shIrradianceScalar(k, [x, y, z]) {
  return Math.max(0, k[0] * 0.886227 + k[1] * 2 * 0.511664 * y + k[2] * 2 * 0.511664 * z + k[3] * 2 * 0.511664 * x
    + k[4] * 2 * 0.429043 * x * y + k[5] * 2 * 0.429043 * y * z + k[6] * (0.743125 * z * z - 0.247708)
    + k[7] * 2 * 0.429043 * x * z + k[8] * 0.429043 * (x * x - y * y));
}
/** The coefficient a uniform radiance of 1 gives (2 sqrt(pi)). */
const SH_ISO = 3.5449077;

// --- the grid -------------------------------------------------------------------------------------

/** The grid over a plan's rooms: its box, its resolution and the room each probe stands in. */
export function probeLayout(plan) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const r of plan.rooms) {
    for (const [x, z] of r.polygon) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    y0 = Math.min(y0, floorY(plan, r)); y1 = Math.max(y1, ceilingY(plan, r));
  }
  // probes stand inside the walls: the box is the rooms' less a quarter of a spacing all round
  const inset = (a, b, s) => { const n = Math.max(2, Math.ceil((b - a) / s) + 1); const pad = Math.min(0.25 * s, (b - a) / 4); return { a: a + pad, b: b - pad, n }; };
  const Y = { a: y0 + 0.3, b: y1 - 0.3, n: Math.max(2, Math.ceil((y1 - y0 - 0.6) / PROBE_Y_M) + 1) };
  let sp = PROBE_M, X, Z;
  for (;;) {
    X = inset(x0, x1, sp); Z = inset(z0, z1, sp);
    if (X.n * Y.n * Z.n <= PROBE_MAX) break;
    sp *= 1.05;
  }
  // With a wide landmark, the spacing can exceed the entrance hall's width.
  // An odd count puts a column of probes on the centreline. Otherwise both
  // nearest columns at Crosby's are in shops, leaving the hall's meter at zero.
  if (plan.kit === 'landmark' && X.n > 2 && X.n % 2 === 0) X.n--;
  const res = [X.n, Y.n, Z.n], min = [X.a, Y.a, Z.a], max = [X.b, Y.b, Z.b];
  const count = res[0] * res[1] * res[2];
  const room = new Int16Array(count).fill(-1);
  const pos = new Float32Array(count * 3);
  const rooms = plan.rooms.map((r, i) => ({ i, r, y0: floorY(plan, r), y1: ceilingY(plan, r) }));
  for (let iz = 0; iz < res[2]; iz++) for (let iy = 0; iy < res[1]; iy++) for (let ix = 0; ix < res[0]; ix++) {
    const k = index(res, ix, iy, iz);
    const p = [lerp(min[0], max[0], ix / (res[0] - 1)), lerp(min[1], max[1], iy / (res[1] - 1)), lerp(min[2], max[2], iz / (res[2] - 1))];
    pos.set(p, k * 3);
    for (const q of rooms) {
      if (p[1] < q.y0 - 0.05 || p[1] > q.y1 + 0.35) continue;    // up to the floor slab over it
      if (strictlyInside([p[0], p[2]], q.r.polygon, 0.02)) { room[k] = q.i; break; }
    }
  }
  // T-4093: a room narrower than a large building's spacing (an aisle under a gallery, a stair
  // between an elevator's bins) can fall between the probes; it takes the probe nearest a point
  // inside it that stands in a wall, or in a room that keeps another, so every room has a reading.
  const held = new Int32Array(rooms.length);
  for (let k = 0; k < count; k++) if (room[k] >= 0) held[room[k]]++;
  for (const q of rooms) {
    if (held[q.i]) continue;
    const [px, pz] = interiorPoint(q.r.polygon);
    // T-4529: a shaft (the elevator's stairs climb 8 m between the bins) takes one in every layer of the
    // grid it passes; with one at its foot its upper walls and its ceiling had no light and drew black
    const dy = res[1] > 1 ? (max[1] - min[1]) / (res[1] - 1) : 0, heights = [];
    if (q.y1 - q.y0 > TALL_M) for (let iy = 0; iy < res[1]; iy++) {
      const y = min[1] + iy * dy;
      if (y > q.y0 + 0.2 && y < q.y1) heights.push(y);
    }
    if (!heights.length) heights.push(Math.min(Math.max(q.y0 + 1.2, min[1]), max[1]));
    for (const py of heights) {
      let best = -1, bestD = Infinity;
      for (let k = 0; k < count; k++) {
        if (room[k] >= 0 && held[room[k]] < 2) continue;
        const d = (pos[k * 3] - px) ** 2 + 0.25 * (pos[k * 3 + 1] - py) ** 2 + (pos[k * 3 + 2] - pz) ** 2;
        if (heights.length > 1 && (room[k] === q.i || Math.abs(pos[k * 3 + 1] - py) > dy / 2)) continue;
        if (d < bestD) { bestD = d; best = k; }
      }
      if (best < 0) continue;
      if (room[best] >= 0) held[room[best]]--;
      room[best] = q.i; held[q.i]++;
      pos[best * 3] = px; pos[best * 3 + 2] = pz;   // read where the room is
    }
  }
  return { schema: LIGHT, res, min, max, count, room, pos };
}
const lerp = (a, b, t) => a + (b - a) * t;
const index = (res, ix, iy, iz) => ix + res[0] * (iy + res[1] * iz);

// T-4866. Open gas flames leave almost no blue in the light on the linen.
// Model partial colour adaptation in the dining room, keeping luminance
// and a warm cast. This fraction is a rendering choice, not a lamp rating.
function diningGaslight(rgb) {
  const grey = luminance(rgb);
  return rgb.map(v => lerp(v, grey, 0.48));
}

// --- the bake ---------------------------------------------------------------------------------------

/**
 * The bake of one building's light. payload:
 *   plan      the interior plan (its lamps furnished or not)
 *   panes     assemble.mjs's `daylight.panes` (T-4071): { room, level, window, n: [x, z] into the
 *             room, pts: [[x, y, z]...] } each, or none (a building with no outside window)
 *   kit       interiors/light/lamps.json
 *   finishes  assemble.mjs finishesOf(room library)
 * Answers { layout, lamps, step(ms) -> done, done, progress, compose(daylight, patches) }.
 * step() does the probes' transfer a slice at a time, up to `ms` of work (at least one probe).
 */
export function createLightBake({ plan, panes = [], kit, finishes = {}, now = defaultNow, prepared = null }) {
  const layout = probeLayout(plan);
  const lamps = lampsOf(plan, kit);
  const rooms = plan.rooms;
  const roomIndex = new Map(rooms.map((r, i) => [r.id, i]));
  if (rooms.some(r => r.kind?.startsWith('hotel_'))) {
    const floors = [];
    for (const [i, room] of rooms.entries()) {
      const row = diningProbeRow(plan, layout, room);
      if (!row) continue;
      const xs = room.polygon.map(p => p[0]), zs = room.polygon.map(p => p[1]);
      const y = lerp(layout.min[1], layout.max[1], row / (layout.res[1] - 1));
      floors.push({ min: [Math.min(...xs), floorY(plan, room), Math.min(...zs)], max: [Math.max(...xs), y, Math.max(...zs)], room: i });
    }
    layout.hotel = { roomIndex, scatter: HOTEL_SCATTER, floors };
  }
  const convex = rooms.map((r) => isConvex(r.polygon));
  const lampsIn = rooms.map(() => []);
  for (const l of lamps) lampsIn[roomIndex.get(l.room)]?.push(l);
  // Keep the physical lamp colours for the globes, switching and flux
  // through openings. Only the light seen on surfaces in this room adapts.
  const gasDining = rooms.map((r, i) => plan.year === 1871 && r.kind === 'hotel_dining'
    && lampsIn[i].length > 0 && lampsIn[i].every(l => l.fuel === 'gas'));
  const probeLamps = lampsIn.map((ls, i) => gasDining[i]
    ? ls.map(l => ({ ...l, rgb: diningGaslight(l.rgb) })) : ls);
  // each pane split into sub-panes: a point, its area and the pane's normal into the room
  const subs = rooms.map(() => []);
  const paneArea = new Float64Array(rooms.length);
  for (const p of panes ?? []) {
    const k = roomIndex.get(p.room);
    if (k === undefined) continue;
    const n = [p.n[0], 0, p.n[1]];
    const parts = splitPane(p.pts, PANE_SPLIT).map((q) => ({ ...q, n }));
    const area = parts.reduce((a, q) => a + q.area, 0);
    if (!(area > 0)) continue;
    const c = [0, 1, 2].map((i) => parts.reduce((a, q) => a + q.c[i] * q.area, 0) / area);
    let size2 = 0;
    for (const q of p.pts) size2 = Math.max(size2, (q[0] - c[0]) ** 2 + (q[1] - c[1]) ** 2 + (q[2] - c[2]) ** 2);
    const ys = p.pts.map((q) => q[1]);
    const lite = { c, area, n, parts, size2: 4 * size2, ylo: Math.min(...ys), yhi: Math.max(...ys), pts: p.pts };
    // a window's lites gathered, to be taken as one from afar
    const key = `${p.window ?? subs[k].length}`;
    let w = subs[k].find((q) => q.key === key);
    if (!w) subs[k].push(w = { key, n, parts: [] });
    w.parts.push(lite);
    paneArea[k] += area;
  }
  for (const ws of subs) for (const w of ws) {
    w.area = w.parts.reduce((a, q) => a + q.area, 0);
    w.c = [0, 1, 2].map((i) => w.parts.reduce((a, q) => a + q.c[i] * q.area, 0) / w.area);
    w.ylo = Math.min(...w.parts.map((q) => q.ylo)); w.yhi = Math.max(...w.parts.map((q) => q.yhi));
    w.size2 = 0;
    for (const q of w.parts) for (const v of q.pts) w.size2 = Math.max(w.size2, 4 * ((v[0] - w.c[0]) ** 2 + (v[1] - w.c[1]) ** 2 + (v[2] - w.c[2]) ** 2));
  }
  const surface = rooms.map((r) => roomSurface(plan, r, finishes));
  const links = openings(plan, roomIndex);
  // T-4075: where each room's openings are (a doorway's middle, a stair well's), for the bounce's falloff
  const ports = rooms.map(() => []);
  const portOf = (k, other, c, area) => ports[k].push({ c, area, other: other ?? -1 });
  for (const p of plan.portals ?? []) {
    if (!['doorway', 'archway', 'sliding_doors', 'open', 'void', 'stair_well'].includes(p.kind) || !p.edge) continue;
    const w = Math.hypot(p.edge[1][0] - p.edge[0][0], p.edge[1][1] - p.edge[0][1]);
    const lo = p.sill_m ?? 0, hi = p.kind === 'open' || p.kind === 'void' ? 2.6 : (p.head_m ?? 2.2);
    const ks = (p.rooms ?? []).map((id) => roomIndex.get(id));
    ks.forEach((k, j) => {
      if (k === undefined) return;
      const y = floorY(plan, rooms[k]) + (lo + hi) / 2;
      portOf(k, ks[1 - j], [(p.edge[0][0] + p.edge[1][0]) / 2, y, (p.edge[0][1] + p.edge[1][1]) / 2], w * (hi - lo));
    });
  }
  for (const st of plan.stairs ?? []) {
    if (!st.polygon) continue;
    const c = [0, 1].map((i) => st.polygon.reduce((a, q) => a + q[i], 0) / st.polygon.length);
    const ks = [st.from?.room, st.to?.room].map((id) => roomIndex.get(id));
    ks.forEach((k, j) => {
      if (k === undefined || ks[1 - j] === k) return;
      portOf(k, ks[1 - j], [c[0], floorY(plan, rooms[k]) + 1.2, c[1]], polyArea(st.polygon));
    });
  }
  // T-4191: an opening counts toward the falloff by how bright the room beyond it looks beside a
  // window: what a window lets into that room, spread over its surfaces by the sphere (GLASS_T
  // rho A_glass / (A (1 - rho)), the window's radiance taken as 1). A door into a dim back room or
  // up a dark stair adds next to nothing, so a shop is brightest at its front glass and dimmest at
  // its back, not lit up again by the doorway there (the frames of Dec 13 2026). A room with no
  // window of its own takes its openings by how they compare with its brightest.
  const glow = rooms.map((_, i) => {
    const rho = luminance(surface[i].rho);
    return paneArea[i] > 0 ? Math.min(1, (GLASS_T * rho * paneArea[i]) / (surface[i].area * (1 - rho))) : 0;
  });
  for (let k = 0; k < rooms.length; k++) {
    const most = Math.max(0, ...ports[k].map((q) => (q.other >= 0 ? glow[q.other] : 0)));
    for (const q of ports[k]) {
      const g = q.other >= 0 ? glow[q.other] : 0;
      q.w = paneArea[k] > 0 ? g : (most > 0 ? g / most : 1);
    }
  }
  // the ways a room's windows face (inward normals, plan frame), for the meter's guard
  const paneNormals = rooms.map(() => []);
  for (const p of panes ?? []) {
    const k = roomIndex.get(p.room);
    if (k === undefined) continue;
    const n = [p.n[0], 0, p.n[1]];
    if (!paneNormals[k].some((q) => Math.abs(q[0] - n[0]) + Math.abs(q[2] - n[2]) < 0.05)) paneNormals[k].push(n);
  }
  const N = layout.count;
  // per probe: lamps' SH at full (27), the sky's and the street's transfer (9 each)
  const lampSH = prepared?.lampSH ?? new Float32Array(N * 27);
  const skyT = prepared?.skyT ?? new Float32Array(N * 9);
  const groundT = prepared?.groundT ?? new Float32Array(N * 9);
  // T-4075: each probe's view of its room's windows and openings (solid angle, sr), for the bounce's falloff
  const view = prepared?.view ?? new Float64Array(N);
  const Y = new Float64Array(9);
  let next = prepared ? N : 0, msSpent = prepared?.ms ?? 0, slices = prepared?.slices ?? 0;

  /** Whether probe k stands within LAMP_GLARE_M of a lamp of its room (meterAll). */
  function inGlare(k, ri) {
    const x = layout.pos[k * 3], y = layout.pos[k * 3 + 1], z = layout.pos[k * 3 + 2];
    for (const l of lampsIn[ri]) if (Math.hypot(l.at[0] - x, l.at[1] - y, l.at[2] - z) < LAMP_GLARE_M) return true;
    return false;
  }

  function transfer(k) {
    const ri = layout.room[k];
    if (ri < 0) return;
    const r = rooms[ri];
    const p = [layout.pos[k * 3], layout.pos[k * 3 + 1], layout.pos[k * 3 + 2]];
    for (const l of probeLamps[ri]) {
      if (!convex[ri] && !seen(r.polygon, p, l.at)) continue;
      const dx = l.at[0] - p[0], dy = l.at[1] - p[1], dz = l.at[2] - p[2];
      const distance = Math.hypot(dx, dy, dz), d = Math.max(NEAR_LAMP_M, distance), L = distance || 1;
      const E = l.candela / (d * d);
      shBasis(dx / L, dy / L, dz / L, Y); dering(Y);
      for (let i = 0; i < 9; i++) for (let c = 0; c < 3; c++) lampSH[k * 27 + i * 3 + c] += E * l.rgb[c] * Y[i];
    }
    // a window well away from the probe as one sample (its centre, its area), a nearer one by
    // its lites, a near lite by its sub-panes: the same light, and a mill floor's hundred lites
    // in a fraction of the time
    for (const w of subs[ri]) sample(k, p, r, ri, w);
    for (const q of ports[ri]) {
      if (!convex[ri] && !seen(r.polygon, p, q.c)) continue;
      const d2 = (q.c[0] - p[0]) ** 2 + (q.c[1] - p[1]) ** 2 + (q.c[2] - p[2]) ** 2;
      view[k] += q.w * Math.min(2 * Math.PI, q.area / Math.max(d2, 0.25));
    }
  }
  function sample(k, p, r, ri, s) {
    const dx = s.c[0] - p[0], dy = s.c[1] - p[1], dz = s.c[2] - p[2];
    if (s.parts && dx * dx + dy * dy + dz * dz < FAR_PANE * FAR_PANE * s.size2) { for (const q of s.parts) sample(k, p, r, ri, q); return; }
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d < 1e-3) return;
    const w0 = dx / d, w1 = dy / d, w2 = dz / d;
    const cosp = -(w0 * s.n[0] + w2 * s.n[2]);       // the pane faces the probe
    if (cosp <= 1e-3) return;
    if (!convex[ri] && !seen(r.polygon, p, s.c)) return;
    const dOmega = Math.min(2 * Math.PI, (s.area * cosp) / (d * d)) * GLASS_T;
    view[k] += dOmega;
    shBasis(w0, w1, w2, Y); dering(Y);
    // the sky is seen through the part of the pane above the probe, the street through the rest
    const up = s.yhi > s.ylo ? Math.min(1, Math.max(0, (s.yhi - p[1]) / (s.yhi - s.ylo))) : (w1 > 0 ? 1 : 0);
    for (let i = 0; i < 9; i++) { skyT[k * 9 + i] += dOmega * up * Y[i]; groundT[k * 9 + i] += dOmega * (1 - up) * Y[i]; }
  }

  const bake = {
    layout, lamps, surface, paneArea,
    // Only the transfer is independent of the hour. The entry worker gives
    // up ownership of these four buffers when it posts the finished mesh.
    transferData() {
      if (next < N) throw new Error('unfinished light transfer');
      return { lampSH, skyT, groundT, view, ms: msSpent, slices };
    },
    get done() { return next >= N; },
    /** T-4096: per room id, true (lit) or false (out) by the visitor's hand; unset, the lamplighter's rule. */
    lampsSet: new Map(),
    get progress() { return next / N; },
    get ms() { return msSpent; },
    get slices() { return slices; },
    step(ms = Infinity) {
      if (next >= N) return true;
      const t0 = now();
      slices++;
      do transfer(next++); while (next < N && now() - t0 < ms);
      msSpent += now() - t0;
      return next >= N;
    },
    /**
     * The coefficients for the hour: daylight is daylightOf()'s (or world.js interiorDaylight()),
     * keyPlan the key light's direction toward it in the plan frame, patches daylight.mjs's
     * sunPatches for that direction. Answers { sh (Float32 27 a probe), lit (per room: whether
     * its lamps burn), meter (per room: key and window radiance), ms }.
     */
    compose(daylight, patches = []) {
      const t0 = now();
      const it = bake.composing(daylight, patches);
      let r = it.next();
      while (!r.done) r = it.next();
      return { ...r.value, ms: now() - t0 };
    },
    /** compose() as a job: yields every few dozen probes, so a page can spread it over frames. */
    * composing(day, patches = []) {
      const daylight = asDaylight(day);
      const scale = daylight.lampScale ?? lampScale(daylight.sunK ?? 1);
      const sky = daylight.sky, ground = daylight.ground;
      // the sun's patches: flux into each room, rgb
      const patchFlux = rooms.map(() => [0, 0, 0]);
      const key = daylight.key ?? [0, 0, 0];
      const kd = daylight.keyPlan ? norm(daylight.keyPlan) : null;
      for (let j = 0; j < patches.length; j++) {
        if (j % 32 === 31) yield;
        const q = patches[j], k = roomIndex.get(q.room);
        if (k === undefined || !kd) continue;
        const cos = Math.max(0, kd[0] * q.normal[0] + kd[1] * q.normal[1] + kd[2] * q.normal[2]);
        const a = polyArea(q.uv) * cos * GLASS_T;
        for (let c = 0; c < 3; c++) patchFlux[k][c] += key[c] * a;
      }
      yield;
      // per room: daylight and lamp flux, whether the lamps burn, and the bounce
      const lampFlux = rooms.map((_, i) => { const f = [0, 0, 0]; for (const l of lampsIn[i]) for (let c = 0; c < 3; c++) f[c] += 4 * Math.PI * l.candela * l.rgb[c] * scale; return f; });
      const dayFlux = rooms.map((_, i) => [0, 1, 2].map((c) => GLASS_T * Math.PI * paneArea[i] * 0.5 * (sky[c] + ground[c]) + patchFlux[i][c]));
      // the lamplighter's rule (ours): a room's lamps burn when the daylight it has, its own
      // and what comes through its doors, is less than they would give
      const dayOnly = bounceOf(links, surface, dayFlux);
      yield;
      const lit = new Uint8Array(rooms.length);
      const lampOnly = bounceOf([], surface, lampFlux);
      // T-4096: a visitor who lights a room's lamps, or puts them out, is obeyed over the rule
      for (let i = 0; i < rooms.length; i++) {
        const asked = bake.lampsSet.get(rooms[i].id);
        // The auditorium's house lights are lit for a visit even in daylight.
        const house = lampsIn[i].some((l) => l.tags.includes('house_lights'));
        lit[i] = lampsIn[i].length && (asked ?? (house || luminance(dayOnly[i]) < luminance(lampOnly[i]))) ? 1 : 0;
      }
      yield;
      const bounce = bounceOf(links, surface, rooms.map((_, i) => dayFlux[i].map((v, c) => v + (lit[i] ? lampFlux[i][c] : 0))));
      yield;
      // T-4075: the daylight's share of the bounce falls off from the windows and openings; a
      // lamp's (the rest) stays even, its own light falling off already
      // Divide the scattered beam by the receiving area and pi to get
      // uniform radiance. falloffWeights has mean one in each room.
      const diffuse = layout.hotel ? dayOnly.map((rgb, i) => rgb.map((v, c) =>
        v + patchFlux[i][c] * layout.hotel.scatter / (Math.PI * surface[i].area))) : dayOnly;
      // Isolate the indirect lamp light after the rooms exchange flux.
      // Leave daylight, and any spill into an unlit room, alone.
      const indirect = bounce.map((rgb, i) => {
        const lamp = rgb.map((v, c) => Math.max(0, v - dayOnly[i][c]));
        return lit[i] && gasDining[i] ? diningGaslight(lamp) : lamp;
      });
      const weight = falloffWeights();
      yield;
      const sh = new Float32Array(N * 27);
      const have = new Uint8Array(N);
      yield;
      for (let k = 0; k < N; k++) {
        if (k % 32 === 31) yield;
        const ri = layout.room[k];
        if (ri < 0) continue;
        have[k] = 1;
        composeProbe(sh, k, lampSH, lit[ri] ? scale : 0, skyT, sky, groundT, ground);
        for (let c = 0; c < 3; c++) {
          sh[k * 27 + c] += (diffuse[ri][c] * weight[k] + indirect[ri][c]) * SH_ISO;
        }
      }
      yield;
      // the eye's adaptation (docs/INTERIORS.md, T-4072): a room that holds more range than the
      // street's one tone mapper (its darkest finish's light to its key, or to the brightest
      // window, by day) has its shadows lifted, light from every way at once, by just enough
      let meter = yield* meterAll();
      const { lift, floor: toe } = adaptLift(meter, daylight.exposure);
      if (lift.some((e) => e > 0)) {
        // T-4191: the lift is a toe, not a fill. Each probe's dimmest way (the least of its six
        // axes' irradiance, m) is raised to m + T exp(-m / T), T the room's floor (its dimmest
        // probe's least plus the lift it needs): never under T, as T-4075's lift kept it, but a
        // probe well over T takes next to nothing, so the light still falls off from the windows
        // to the back of the room and only the deepest shade is held off black. T-4075's lift
        // (the room's lift at least at every probe, more by its view of the windows) lit a deep
        // shop as evenly as the sphere did (the frames of Dec 13 2026).
        const lum = new Float64Array(9);
        const u = liftWeights();
        for (let k = 0; k < N; k++) {
          if (k % 64 === 63) yield;
          const ri = layout.room[k];
          if (ri < 0 || !(lift[ri] > 0)) continue;
          const T = toe[ri];
          for (let j = 0; j < 9; j++) lum[j] = 0.2126 * sh[k * 27 + j * 3] + 0.7152 * sh[k * 27 + j * 3 + 1] + 0.0722 * sh[k * 27 + j * 3 + 2];
          const m = leastAxisLight(lum);
          // a room with no window of its own is all toe: lifted as T-4075 lifted every room
          const w = (paneArea[ri] > 0 ? T * Math.exp(-m / T) : lift[ri] * u[k]) / 0.886227;
          for (let c = 0; c < 3; c++) sh[k * 27 + c] += w;
        }
        meter = yield* meterAll();
      }
      yield* dilate(layout, sh, have);
      return { sh, lit, bounce, meter, lift, toe, sunIn: patchFlux };

      /** Per probe, its view's weight over its room's least (1 at the room's dimmest probe; T-4075's). */
      function liftWeights() {
        const { share, power } = LIFT_FALLOFF;
        const sum = new Float64Array(rooms.length), cnt = new Uint32Array(rooms.length);
        for (let k = 0; k < N; k++) { const i = layout.room[k]; if (i >= 0) { sum[i] += view[k]; cnt[i]++; } }
        const raw = new Float64Array(N), least = new Float64Array(rooms.length).fill(Infinity);
        for (let k = 0; k < N; k++) {
          const i = layout.room[k];
          if (i < 0) continue;
          const mean = sum[i] / cnt[i];
          raw[k] = mean > 0 ? 1 - share + share * (view[k] / mean) ** power : 1;
          least[i] = Math.min(least[i], raw[k]);
        }
        for (let k = 0; k < N; k++) { const i = layout.room[k]; if (i >= 0) raw[k] /= least[i]; }
        return raw;
      }

      /** Per probe, its weight on its room's daylight bounce: mean 1 over the room's probes. */
      function falloffWeights() {
        const { share, power } = BOUNCE_FALLOFF;
        const sum = new Float64Array(rooms.length), cnt = new Uint32Array(rooms.length);
        for (let k = 0; k < N; k++) { const i = layout.room[k]; if (i >= 0) { sum[i] += view[k]; cnt[i]++; } }
        const raw = new Float64Array(N), rsum = new Float64Array(rooms.length);
        for (let k = 0; k < N; k++) {
          const i = layout.room[k];
          if (i < 0) continue;
          const mean = sum[i] / cnt[i];
          raw[k] = mean > 0 ? 1 - share + share * (view[k] / mean) ** power : 1;
          rsum[i] += raw[k];
        }
        for (let k = 0; k < N; k++) { const i = layout.room[k]; if (i >= 0) raw[k] *= cnt[i] / rsum[i]; }
        return raw;
      }

      /**
       * Per room, the irradiance (luminance, all ways) its shadows need lifting by, or 0: the
       * fewest stops the meter would open by for it or a room it is seen from (a key to
       * mid-grey, but no window in the building more than WINDOW_OVER_STOPS past white: a room may be seen
       * from another that looks out of it, through a door or two), and its darkest finish's
       * light lifted to show at those stops.
       */
      function adaptLift(m, exposure) {
        const none = { lift: rooms.map(() => 0), floor: rooms.map(() => 0) };
        if (!(exposure > 0)) return none;
        const brightest = Math.max(0, ...m.map((x) => x.window));
        const toWindow = brightest > 0 ? Math.log2((WIN_IN * 0.6) / (brightest * (1 - GLASS_OPACITY) * exposure)) + WINDOW_OVER_STOPS : Infinity;
        const own = rooms.map((_, i) => Math.min(m[i].key > 0 ? Math.log2((KEY_V * 0.6) / (m[i].key * exposure)) : Infinity, toWindow));
        // a room is seen from its neighbours through their doors and wells, ADAPT_HOPS rooms off
        // at most, at their stops: its shadows lifted for the brightest-lit of them
        let seenAt = own.slice();
        for (let hop = 0; hop < ADAPT_HOPS; hop++) {
          const next = seenAt.slice();
          for (const l of links) { next[l.a] = Math.min(next[l.a], seenAt[l.b]); next[l.b] = Math.min(next[l.b], seenAt[l.a]); }
          seenAt = next;
        }
        // per room, the irradiance its darkest finish needs to show at those stops (its floor),
        // and the lift its dimmest probe needs to reach it
        const floor = rooms.map((_, i) => {
          const stops = seenAt[i];
          if (!(surface[i].darkest > 0) || !Number.isFinite(stops)) return 0;
          // T-4191: a room with a window of its own falls off from it to DARK_OUT; one with none,
          // all toe, keeps T-4072's floor, a stop and a quarter higher, or it reads black
          const glazed = paneArea[i] > 0;
          const at = Math.min(STOPS_MAX, Math.max(STOPS_MIN, stops)) - (glazed ? ADAPT_MARGIN : ADAPT_MARGIN_UNLIT);
          const want = ((glazed ? DARK_IN : DARK_IN_UNLIT) * 0.6) / (exposure * 2 ** at);     // the darkest's radiance at those stops
          return (Math.PI * want) / surface[i].darkest;
        });
        return { floor, lift: rooms.map((_, i) => (m[i].dark * Math.PI) / (surface[i].darkest || 1) >= floor[i] ? 0 : floor[i] - (m[i].dark * Math.PI) / surface[i].darkest) };
      }


      function* meterAll() {
        // the mean over the six axes of a probe's irradiance is its first coefficient's share
        // (0.886227 c0): the odd terms cancel and the second-order ones sum to nought; the
        // darkest is the least of the six, on the room's darkest finish
        const sum = new Float64Array(rooms.length), cnt = new Uint32Array(rooms.length);
        const rgb = new Float64Array(rooms.length * 3);
        const low = new Float64Array(rooms.length).fill(Infinity);
        const y0s = rooms.map((r) => floorY(plan, r));
        const lum = new Float64Array(9);
        for (let k = 0; k < N; k++) {
          if (k % 32 === 31) yield;
          const i = layout.room[k];
          if (i < 0) continue;
          const y = layout.pos[k * 3 + 1] - y0s[i];
          if (y < 0.2 || y > 2.8) continue;
          for (let j = 0; j < 9; j++) lum[j] = 0.2126 * sh[k * 27 + j * 3] + 0.7152 * sh[k * 27 + j * 3 + 1] + 0.0722 * sh[k * 27 + j * 3 + 2];
          sum[i] += Math.max(0, lum[0]) * 0.886227; cnt[i]++;
          for (let c = 0; c < 3; c++) rgb[i * 3 + c] += Math.max(0, sh[k * 27 + c]);
          // T-4586: a probe in a burning lamp's glare is all direct light, and its nine coefficients ring to
          // nothing on its far side: it is not the room's darkest corner (a lamp set on a table beside a
          // probe opened the eye three stops and a half, and bleached every room that saw its room)
          if (lit[i] && inGlare(k, i)) continue;
          low[i] = Math.min(low[i], leastAxisLight(lum));
        }
        return rooms.map((room, i) => {
          // White table linen and china face the windows in hotel dining rooms.
          // The probes already include the scattered light and the bounce. Count
          // the separately drawn direct beam once in the room's exposure reading.
          const direct = room.kind === 'hotel_dining'
            ? luminance(patchFlux[i]) * (1 - layout.hotel.scatter) / surface[i].area : 0;
          return {
            key: cnt[i] ? (sum[i] / cnt[i] + direct) * luminance(surface[i].rho) / Math.PI : 0,
            dark: cnt[i] ? (low[i] * surface[i].darkest) / Math.PI : 0,
            window: paneArea[i] > 0 ? outsideMax(daylight, paneNormals[i]) : 0,
            hue: hueOf([rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]]),
          };
        });
      }
    },
  };
  return bake;
}
// Keep the per-probe arithmetic in ordinary functions so it can run at
// full speed even while the generator is still on its first building.
function composeProbe(sh, k, lampSH, ls, skyT, sky, groundT, ground) {
  const start = k * 9;
  for (let i = start; i < start + 9; i++) {
    const s = skyT[i], g = groundT[i], j = 3 * i;
    sh[j] = lampSH[j] * ls + s * sky[0] + g * ground[0];
    sh[j + 1] = lampSH[j + 1] * ls + s * sky[1] + g * ground[1];
    sh[j + 2] = lampSH[j + 2] * ls + s * sky[2] + g * ground[2];
  }
}

// T-4490. For each opposite pair of axis normals only the linear term
// changes sign. Evaluate the darker direction directly, in shader order.
function leastAxisLight(k) {
  const base = k[0] * 0.886227, xy = k[6] * -0.247708, difference = k[8] * 0.429043;
  return Math.max(0, Math.min(
    base - Math.abs(k[3]) * 2 * 0.511664 + xy + difference,
    base - Math.abs(k[1]) * 2 * 0.511664 + xy - difference,
    base - Math.abs(k[2]) * 2 * 0.511664 + k[6] * (0.743125 - 0.247708)));
}
const defaultNow = () => (globalThis.performance?.now ? performance.now() : Date.now());
const norm = (v) => { const L = Math.hypot(...v) || 1; return v.map((x) => x / L); };
function polyArea(poly) { return Math.abs(signedArea(poly)); }

/** A probe standing in no room takes the mean of its neighbours that stand in one, ring by ring. */
function* dilate(layout, sh, have) {
  const [nx, ny, nz] = layout.res, sx = 1, sy = nx, sz = nx * ny;
  const acc = new Float64Array(27);
  let n;
  function take(q) {
    if (have[q] !== 1) return;
    for (let i = 0; i < 27; i++) acc[i] += sh[q * 27 + i];
    n++;
  }
  for (let pass = 0; pass < 3; pass++) {
    const add = [];
    for (let iz = 0; iz < nz; iz++) for (let iy = 0; iy < ny; iy++) {
      if (iy % 4 === 0) yield;
      for (let ix = 0; ix < nx; ix++) {
        const k = ix + nx * (iy + ny * iz);
        if (have[k]) continue;
        acc.fill(0);
        n = 0;
        if (ix > 0) take(k - sx); if (ix < nx - 1) take(k + sx);
        if (iy > 0) take(k - sy); if (iy < ny - 1) take(k + sy);
        if (iz > 0) take(k - sz); if (iz < nz - 1) take(k + sz);
        // Write straight into the grid. Only previously completed rings
        // contribute to take(), so a new probe cannot feed its neighbours yet.
        if (!n) continue;
        for (let i = 0; i < 27; i++) sh[k * 27 + i] = acc[i] / n;
        add.push(k);
      }
    }
    if (!add.length) break;
    yield;
    for (const k of add) have[k] = 1;
  }
}

/** A room's surface area and mean reflectance (rgb), from its finishes. */
export function roomSurface(plan, r, finishes) {
  const a = polyArea(r.polygon);
  let per = 0;
  for (let i = 0; i < r.polygon.length; i++) { const p = r.polygon[i], q = r.polygon[(i + 1) % r.polygon.length]; per += Math.hypot(q[0] - p[0], q[1] - p[1]); }
  const h = ceilingY(plan, r) - floorY(plan, r);
  const f = finishes?.[r.kind] ?? {};
  const cls = (s) => FINISH_CLASS[f[s]] ?? (s === 'floor' ? 'pine_boards' : 'lime_plaster');
  const alb = (c) => ALBEDO[c] ?? ALBEDO.lime_plaster;
  const wallCls = cls('walls');
  const wall = wallCls === 'wainscot'
    ? [0, 1, 2].map((c) => (ALBEDO.grained_wood[c] * Math.min(WAINSCOT_M, h) + ALBEDO.lime_plaster[c] * Math.max(0, h - WAINSCOT_M)) / h)
    : alb(wallCls);
  const floor = alb(cls('floor')), ceiling = alb(cls('ceiling') === 'wainscot' ? 'lime_plaster' : cls('ceiling'));
  const area = 2 * a + per * h;
  const rho = [0, 1, 2].map((c) => (a * floor[c] + a * ceiling[c] + per * h * wall[c]) / area);
  // every room holds grained wood whatever its finish (its doors and their frames, its stair:
  // assemble.mjs STAIR_CLASS), and grained wood is the darkest finish of all
  const darkest = Math.min(luminance(floor), luminance(ceiling), luminance(wall), luminance(ALBEDO.grained_wood));
  return { area, rho, floor, wall, ceiling, height: h, darkest };
}

/**
 * The openings rooms see each other through (plan.mjs PORTALS' `see`, but windows and the
 * street door, which open on the street): wall openings by their width and height, stair wells
 * by their outline. [{ a, b, area }] by room index.
 */
export function openings(plan, roomIndex) {
  const out = [];
  for (const p of plan.portals ?? []) {
    if (!['doorway', 'archway', 'sliding_doors', 'open', 'void', 'stair_well'].includes(p.kind) || !p.edge) continue;
    const a = roomIndex.get(p.rooms?.[0]), b = roomIndex.get(p.rooms?.[1]);
    if (a === undefined || b === undefined) continue;
    const w = Math.hypot(p.edge[1][0] - p.edge[0][0], p.edge[1][1] - p.edge[0][1]);
    const h = p.kind === 'open' || p.kind === 'void' ? 2.6 : (p.head_m ?? 2.2) - (p.sill_m ?? 0);
    out.push({ a, b, area: w * h });
  }
  for (const s of plan.stairs ?? []) {
    const a = roomIndex.get(s.from?.room), b = roomIndex.get(s.to?.room);
    if (a === undefined || b === undefined || a === b || !s.polygon) continue;
    out.push({ a, b, area: polyArea(s.polygon) });
  }
  return out;
}

/**
 * Each room's bounce radiance (rgb), by the integrating sphere with its openings as ports: the
 * light coming in (flux, rgb, per room) and what the rooms beyond its openings send through
 * them, every bounce counted:  L = rho (flux + pi sum(a_j L_j)) / (pi A (1 - rho A / (A + sum a_j))).
 * Solved by repeated substitution, which settles in a few rounds since rho < 1.
 */
export function bounceOf(links, surface, flux) {
  const n = surface.length, ports = new Float64Array(n);
  for (const l of links) { ports[l.a] += l.area; ports[l.b] += l.area; }
  // With no openings (lampOnly), the first round is already the fixed
  // point. Otherwise finish collecting the inflow before replacing L.
  const L = surface.map(() => [0, 0, 0]), inflow = new Float64Array(3 * n);
  for (let round = 0; round < (links.length ? 12 : 1); round++) {
    inflow.fill(0);
    for (const { a, b, area } of links) {
      const w = Math.PI * area;
      for (let c = 0; c < 3; c++) {
        inflow[3 * a + c] += w * L[b][c];
        inflow[3 * b + c] += w * L[a][c];
      }
    }
    for (let i = 0; i < n; i++) {
      const s = surface[i], f = s.area / (s.area + ports[i]);
      for (let c = 0; c < 3; c++) {
        const rho = Math.min(0.9, s.rho[c]);
        L[i][c] = (rho * (flux[i][c] + inflow[3 * i + c])) / (Math.PI * s.area * (1 - rho * f));
      }
    }
  }
  return L;
}

function isConvex(poly) {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], c = poly[(i + 2) % poly.length];
    const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cr) < 1e-9) continue;
    if (sign && Math.sign(cr) !== sign) return false;
    sign = Math.sign(cr);
  }
  return true;
}
/** Whether the straight line between two points stays in a (non-convex) room's outline. */
function seen(poly, p, q) {
  const a = [p[0], p[2]], b = [q[0], q[2]];
  for (let i = 0; i < poly.length; i++) if (properlyCross(a, b, poly[i], poly[(i + 1) % poly.length])) return false;
  return true;
}
/** A pane (a convex polygon in 3D) as n x n sub-panes: { c (centre), area } each. */
function splitPane(pts, n) {
  // fan the pane into triangles and split each into n^2 by barycentric subdivision
  const out = [];
  for (let t = 1; t + 1 < pts.length; t++) {
    const A = pts[0], B = pts[t], C = pts[t + 1];
    const ab = sub(B, A), ac = sub(C, A), cr = cross(ab, ac);
    const area = Math.hypot(...cr) / 2;
    if (area < 1e-6) continue;
    for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
      for (const up of [true, false]) {
        if (!up && j === n - i - 1) continue;
        const u = up ? (i + 1 / 3) / n : (i + 2 / 3) / n, v = up ? (j + 1 / 3) / n : (j + 2 / 3) / n;
        out.push({ c: [A[0] + ab[0] * u + ac[0] * v, A[1] + ab[1] * u + ac[1] * v, A[2] + ab[2] * u + ac[2] * v], area: area / (n * n) });
      }
    }
  }
  return out;
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// --- reading the grid as the shader does ------------------------------------------------------------

/**
 * The irradiance a surface at plan point p with normal n receives, read from composed coefficients
 * as lit.mjs's shader reads the texture: at p + n * spacing / 2, trilinearly between probes.
 */
export function irradianceAt(layout, sh, p, n) {
  const c = IA_C, i0 = IA_I, f = IA_F;
  c.fill(0);
  for (let i = 0; i < 3; i++) {
    const r = layout.res[i], sp = (layout.max[i] - layout.min[i]) / (r - 1);
    const g = Math.min(r - 1, Math.max(0, (p[i] + n[i] * sp * 0.5 - layout.min[i]) / sp));
    i0[i] = Math.max(0, Math.min(r - 2, Math.floor(g))); f[i] = g - i0[i];
  }
  for (let dz = 0; dz < 2; dz++) for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
    const w = (dx ? f[0] : 1 - f[0]) * (dy ? f[1] : 1 - f[1]) * (dz ? f[2] : 1 - f[2]);
    if (!w) continue;
    const k = index(layout.res, i0[0] + dx, i0[1] + dy, i0[2] + dz);
    for (let i = 0; i < 27; i++) c[i] += w * sh[k * 27 + i];
  }
  return shIrradiance(c, 0, n);
}
const IA_C = new Float64Array(27), IA_I = [0, 0, 0], IA_F = [0, 0, 0];

// --- packing for the GPU -----------------------------------------------------------------------------

/** IEEE half from a float by the usual exponent tables, as three's DataUtils.toHalfFloat (truncating), clamped to the largest half. */
const F32 = new Float32Array(1), U32 = new Uint32Array(F32.buffer);
const HBASE = new Uint16Array(512), HSHIFT = new Uint8Array(512);
for (let i = 0; i < 256; i++) {
  const e = i - 127;
  for (const [sgn, k] of [[0, i], [0x8000, i | 0x100]]) {
    if (e < -24) { HBASE[k] = sgn; HSHIFT[k] = 24; }
    else if (e < -14) { HBASE[k] = sgn | (0x400 >> (-e - 14)); HSHIFT[k] = -e - 1; }
    else if (e <= 15) { HBASE[k] = sgn | ((e + 15) << 10); HSHIFT[k] = 13; }
    else { HBASE[k] = sgn | 0x7bff; HSHIFT[k] = 24; }
  }
}
export function toHalf(v) {
  F32[0] = v;
  const u = U32[0], k = (u >>> 23) & 0x1ff;
  if (HSHIFT[k] === 24) return HBASE[k];
  return HBASE[k] + ((u & 0x7fffff) >>> HSHIFT[k]);
}

/**
 * The composed coefficients as three's LightProbeGrid texture: RGBA half floats, nx x ny x
 * 7 * (nz + 2) (seven slices a probe; each z run padded with its edge slices so the linear filter
 * never reads across), coefficients c0..c8 rgb in order, and in the last slot (s6.w) the probe's
 * room plus one (0: none), which the shader reads at the nearest probe.
 */
export const packGrid = (layout, sh) => drain(packing(layout, sh));
export function* packing(layout, sh) {
  const [nx, ny, nz] = layout.res, pz = nz + 2;
  const data = new Uint16Array(nx * ny * 7 * pz * 4);
  const room = layout.nearest ??= yield* nearestRooms(layout);
  const plane = nx * ny * 4;
  for (let iz = 0; iz < nz; iz++) for (let iy = 0; iy < ny; iy++) {
    yield;
    const first = (iz * ny + iy) * nx;
    for (let band = 0; band < 7; band++) {
      let o = (band * pz + iz + 1) * plane + iy * nx * 4;
      let j = first * 27 + band * 4;
      for (let k = first; k < first + nx; k++, j += 27) {
        data[o++] = toHalf(sh[j]);
        data[o++] = toHalf(sh[j + 1]);
        data[o++] = toHalf(sh[j + 2]);
        data[o++] = toHalf(band === 6 ? room[k] + 1 : sh[j + 3]);
      }
    }
  }
  // The texture's guard planes are exact copies, including the room index.
  for (let band = 0; band < 7; band++) {
    const at = band * pz * plane;
    data.copyWithin(at, at + plane, at + 2 * plane);
    data.copyWithin(at + (nz + 1) * plane, at + nz * plane, at + (nz + 1) * plane);
  }
  return { data, width: nx, height: ny, depth: 7 * pz, bytes: data.byteLength };
}
/** Each probe's room, a probe in none taking its nearest neighbour's (for the reflection lookup). */
function* nearestRooms(layout) {
  const room = Int16Array.from(layout.room);
  const [nx, ny, nz] = layout.res;
  for (let pass = 0; pass < 4; pass++) {
    const set = [], plane = nx * ny;
    for (let iz = 0; iz < nz; iz++) for (let iy = 0; iy < ny; iy++) {
      if (iy % 4 === 0) yield;
      for (let ix = 0; ix < nx; ix++) {
        const k = index(layout.res, ix, iy, iz);
        if (room[k] >= 0) continue;
        // Keep the same tie order: east, west, +z, -z, below, above.
        const q = ix + 1 < nx && room[k + 1] >= 0 ? k + 1
          : ix > 0 && room[k - 1] >= 0 ? k - 1
          : iz + 1 < nz && room[k + plane] >= 0 ? k + plane
          : iz > 0 && room[k - plane] >= 0 ? k - plane
          : iy > 0 && room[k - nx] >= 0 ? k - nx
          : iy + 1 < ny && room[k + nx] >= 0 ? k + nx : -1;
        if (q >= 0) set.push(k, room[q]);
      }
    }
    for (let i = 0; i < set.length; i += 2) room[set[i]] = set[i + 1];
    if (!set.length) break;
  }
  return room;
}

// --- reflection probes --------------------------------------------------------------------------------

// A reflection face looks exactly along an axis. The cross terms in
// shIrradiance vanish there. Interpolate just the contributing RGB bands
// in irradianceAt's corner order, and clamp only after interpolation.
const LINEAR_BAND = [3, 1, 2];
function faceLight(layout, sh, p, axis, sign, rgb, floorRow) {
  const i0 = IA_I, f = IA_F, res = layout.res;
  for (let i = 0; i < 3; i++) {
    const sp = (layout.max[i] - layout.min[i]) / (res[i] - 1);
    const g = Math.min(res[i] - 1, Math.max(i === 1 ? floorRow : 0, (p[i] + (i === axis ? sign * sp * 0.5 : 0) - layout.min[i]) / sp));
    i0[i] = Math.min(res[i] - 2, Math.floor(g));
    f[i] = g - i0[i];
  }
  const first = index(res, i0[0], i0[1], i0[2]), band = 3 * LINEAR_BAND[axis];
  const zFactor = axis === 2 ? 0.743125 - 0.247708 : -0.247708;
  const difference = axis === 0 ? 0.429043 : axis === 1 ? -0.429043 : 0;
  for (let c = 0; c < 3; c++) {
    let base = 0, linear = 0, z2 = 0, xy = 0;
    for (let dz = 0; dz < 2; dz++) for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
      const w = (dx ? f[0] : 1 - f[0]) * (dy ? f[1] : 1 - f[1]) * (dz ? f[2] : 1 - f[2]);
      if (!w) continue;
      const j = (first + dx + res[0] * (dy + res[1] * dz)) * 27 + c;
      base += w * sh[j];
      linear += w * sh[j + band];
      z2 += w * sh[j + 18];
      if (difference) xy += w * sh[j + 24];
    }
    rgb[c] = Math.max(0, base * 0.886227 + linear * 2 * 0.511664 * sign + z2 * zFactor + xy * difference);
  }
}

// T-4877. The grid straddles storeys. At Palmer even a floor's upward
// half-cell offset leaves the barber shop in its interpolation footprint.
// Use the first row above the slab only where that offset falls short.
export function diningProbeRow(plan, layout, room) {
  if (plan.year !== 1871 || room.kind !== 'hotel_dining' || !room.level) return 0;
  // Furniture shares instances across rooms. Only use the room's bounds
  // when its footprint is an axis-aligned rectangle.
  const poly = room.polygon;
  if (poly.length !== 4 || !poly.every(([x, z], i) => {
    const [u, v] = poly[(i + 1) % 4];
    return x === u || z === v;
  })) return 0;
  const y0 = layout.min[1], dy = (layout.max[1] - y0) / (layout.res[1] - 1);
  const floor = floorY(plan, room);
  const row = Math.ceil((floor - y0) / dy), y = y0 + row * dy;
  return row > 0 && row < layout.res[1] && y > floor + dy / 2 && y < ceilingY(plan, room) ? row : 0;
}

/**
 * One box-projected reflection probe a room. Answers { boxes: Float32Array (6 a room: min xyz, max
 * xyz), data: Uint16Array RGBA half (width 6 * F + 2, height rooms * F: each room a row of six
 * faces -x, +x, -y, +y, -z, +z, then its box in the last two texels of its first row), width,
 * height, bytes }. A face's texel is the radiance of the room's own surface there (its finish's
 * reflectance times the grid's irradiance over pi), or of the street through a window there.
 * The box's first texel's fourth channel holds the room's toe (T-4191), its second's 1.
 */
export const reflectionProbes = (plan, layout, sh, o) => drain(reflecting(plan, layout, sh, o));
export function* reflecting(plan, layout, sh, { finishes = {}, panes = [], daylight: day = null, toe = null } = {}) {
  let daylight = day;
  const F = FACE_TEXELS, R = plan.rooms.length;
  const width = 6 * F + 2, height = R * F;
  const data = new Uint16Array(width * height * 4);
  const boxes = new Float32Array(R * 6);
  if (daylight) daylight = asDaylight(daylight);
  const outside = daylight ? [0, 1, 2].map((c) => (0.5 * (daylight.sky[c] + daylight.ground[c])) * GLASS_T) : [0, 0, 0];
  const byRoom = new Map(), p = [0, 0, 0], rgb = [0, 0, 0];
  for (const pane of panes ?? []) {
    if (!byRoom.has(pane.room)) byRoom.set(pane.room, []);
    byRoom.get(pane.room).push(paneBox(pane));
  }
  for (let ri = 0; ri < R; ri++) {
    yield;
    const r = plan.rooms[ri];
    const s = roomSurface(plan, r, finishes);
    const xs = r.polygon.map((p) => p[0]), zs = r.polygon.map((p) => p[1]);
    const min = [Math.min(...xs), floorY(plan, r), Math.min(...zs)], max = [Math.max(...xs), ceilingY(plan, r), Math.max(...zs)];
    boxes.set([...min, ...max], ri * 6);
    const mine = byRoom.get(r.id), floorRow = diningProbeRow(plan, layout, r);
    for (let f = 0; f < 6; f++) {
      yield;
      const axis = f >> 1, hi = f & 1;
      const ua = axis === 0 ? 2 : 0, va = axis === 1 ? 2 : 1;
      const sign = hi ? -1 : 1;       // the face looks into the room
      const rho = axis === 1 ? (hi ? s.ceiling : s.floor) : s.wall;
      for (let j = 0; j < F; j++) for (let i = 0; i < F; i++) {
        p[axis] = hi ? max[axis] : min[axis];
        p[ua] = lerp(min[ua], max[ua], (i + 0.5) / F);
        p[va] = lerp(min[va], max[va], (j + 0.5) / F);
        let win = false;
        if (mine && axis !== 1) for (const box of mine) {
          if (nearPane(box, p, axis)) { win = true; break; }
        }
        if (!win) faceLight(layout, sh, p, axis, sign, rgb, floorRow);
        const o = (((ri * F + j) * width) + f * F + i) * 4;
        for (let c = 0; c < 3; c++) data[o + c] = toHalf(win ? outside[c] : rho[c] * rgb[c] / Math.PI);
        data[o + 3] = toHalf(1);
      }
    }
    const o = ((ri * F) * width + 6 * F) * 4;
    for (let c = 0; c < 3; c++) { data[o + c] = toHalf(min[c]); data[o + 4 + c] = toHalf(max[c]); }
    // T-4191: the room's toe (compose's `toe`: the irradiance its darkest finish needs to show)
    // rides in its box's first texel, for lit.mjs's occlusion to stop at
    data[o + 3] = toHalf(toe?.[ri] ?? 0); data[o + 7] = toHalf(1);
  }
  return { data, boxes, width, height, faceTexels: F, bytes: data.byteLength };
}
/** A pane's bounds, padded across its wall. */
function paneBox(pane) {
  const xs = pane.pts.map((q) => q[0]), ys = pane.pts.map((q) => q[1]), zs = pane.pts.map((q) => q[2]);
  const pad = 0.15;
  return { lo: [Math.min(...xs) - pad, Math.min(...ys), Math.min(...zs) - pad], hi: [Math.max(...xs) + pad, Math.max(...ys), Math.max(...zs) + pad] };
}
/** Whether a face texel's point lies on a pane (within the pane's bounds, on the face's wall). */
function nearPane(b, p, axis) {
  if (axis === 1) return false;
  return p[0] >= b.lo[0] && p[0] <= b.hi[0] && p[1] >= b.lo[1] && p[1] <= b.hi[1] && p[2] >= b.lo[2] && p[2] <= b.hi[2];
}

// --- the tone mapper and the meter --------------------------------------------------------------------

/** three.js 0.185's ACESFilmicToneMapping (tonemapping_pars_fragment), on linear rgb, answering linear display rgb. */
export function acesFilmic(rgb, exposure) {
  const s = exposure / 0.6;
  const c = rgb.map((v) => v * s);
  // ACESInputMat (column-major in GLSL)
  const i = [0.59719 * c[0] + 0.35458 * c[1] + 0.04823 * c[2], 0.07600 * c[0] + 0.90834 * c[1] + 0.01566 * c[2], 0.02840 * c[0] + 0.13383 * c[1] + 0.83777 * c[2]];
  const f = i.map((v) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081));
  const o = [1.60475 * f[0] - 0.53108 * f[1] - 0.07367 * f[2], -0.10208 * f[0] + 1.10813 * f[1] - 0.00605 * f[2], -0.00327 * f[0] - 0.07276 * f[1] + 1.07602 * f[2]];
  return o.map((v) => Math.min(1, Math.max(0, v)));
}
/** A display value as the 8-bit sRGB code the page writes. */
export const code8 = (v) => Math.round(linearToSrgb(Math.min(1, Math.max(0, v))) * 255);
/** The tone mapper's input (a grey's, at exposure 0.6) whose output is `out`. */
export function acesInputFor(out) {
  let lo = 0, hi = 100;
  for (let k = 0; k < 80; k++) { const m = (lo + hi) / 2; if (acesFilmic([m, m, m], 0.6)[1] < out) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
/** The sky toward a low sun against the sky's mean (ours: the dome is brighter there than its fill says). */
export const SKY_PEAK = 2;
/**
 * What a window shows outside, at its brightest, for a sightline climbing `dy` (the sine of its
 * angle over the level) through a window whose inward normal is `nIn` (plan frame; the facade
 * across the street faces that way): the sky above (toward the sun, SKY_PEAK times its mean,
 * where the window faces the sun's side), a facade across the street along the level
 * (FACADE_ALBEDO in the key falling on it, half the sky and half the street), the street below.
 * Without nIn, the brightest of every way (the key square on the facade). Radiance, linear rgb.
 * The meter guards a room's windows with it; the tests read a frame's windows with it.
 */
export function outsideLook(day, dy, nIn = null) {
  const d = asDaylight(day);
  const k = d.keyPlan ? norm(d.keyPlan) : null;
  const facing = nIn && k ? Math.max(0, nIn[0] * k[0] + nIn[1] * k[1] + nIn[2] * k[2]) : 1;
  // the window looks out along -nIn: toward the sun's side of the sky, or away from it
  const sunward = !nIn || !k || nIn[0] * k[0] + nIn[2] * k[2] < 0;
  if (dy > 0.25) return d.sky.map((v) => v * (sunward ? SKY_PEAK : 1));
  if (dy < -0.05) return d.ground;
  return d.key.map((kc, c) => (FACADE_ALBEDO * (kc * facing + 0.5 * d.fillUp[c] + 0.5 * Math.PI * d.ground[c])) / Math.PI);
}
/** The brightest a room's windows show (radiance, the brightest channel), for its panes' inward normals. */
export function outsideMax(day, normals = [null]) {
  let m = 0;
  for (const n of normals.length ? normals : [null]) for (const dy of [1, 0, -1]) m = Math.max(m, ...outsideLook(day, dy, n));
  return m;
}

/** The room's mean radiance at the tone mapper's input (a mid-grey's, ours). */
export const KEY_V = 0.25;
/** A window's brightest channel at 0.97 (sRGB code 252), short of white: the line the meter reads from. */
export const WINDOW_OUT = 0.97;
/**
 * How many stops past WINDOW_OUT the meter may open for a dark room (T-4075, Kevin, Dec 11 2026:
 * "Let windows go white"). Holding every window short of white left daylit back rooms 2 to 4
 * stops under mid-grey; the street through the glass may now glow white at its brightest so the
 * room reads, as a photograph exposed for the room would show it.
 */
export const WINDOW_OVER_STOPS = 2;
/**
 * The darkest a room's surface may read: sRGB code 1, short of black (T-4191; T-4072 held it to
 * code 2 and ADAPT_MARGIN a quarter stop over that, which held the back of a deep shop up to
 * its front: the toe is all a dim room's light, so its floor sets how far the light can fall).
 */
export const DARK_OUT = srgbToLinear(1 / 255);
/** The adaptation lift keeps the darkest this many stops off DARK_OUT. */
export const ADAPT_MARGIN = 0;
/** T-4072's floor, kept for a room with no window of its own (all its light is the toe): code 2, a quarter stop over. */
export const DARK_OUT_UNLIT = srgbToLinear(2 / 255);
export const ADAPT_MARGIN_UNLIT = 0.25;
/** How many rooms off a room is taken as seen from, for its shadows' lift (T-4075). */
export const ADAPT_HOPS = 2;
export const STOPS_MIN = -8;
export const STOPS_MAX = 10;
/** T-4068's fixed ease, kept where there is nothing to meter. */
export const STOPS_DEFAULT = 0.75;
const WIN_IN = acesInputFor(WINDOW_OUT), DARK_IN = acesInputFor(DARK_OUT), DARK_IN_UNLIT = acesInputFor(DARK_OUT_UNLIT);

/**
 * The stops the eye opens by inside, from the meter's readings: { key (the eye's room's mean
 * radiance), dark (its darkest surface's), window (the brightest channel the windows of the rooms
 * in view show, 0 for none) } and the street's exposure. The key's stops, held under the
 * windows' and over the darkest's; where the two cross (more range than the tone mapper holds),
 * halfway between them.
 */
export function meterStops({ key, dark = 0, window = 0 }, exposure) {
  if (!(key > 0)) return STOPS_DEFAULT;
  const toKey = Math.log2((KEY_V * 0.6) / (key * exposure));
  const toWindow = window > 0 ? Math.log2((WIN_IN * 0.6) / (window * (1 - GLASS_OPACITY) * exposure)) + WINDOW_OVER_STOPS : Infinity;
  const toDark = dark > 0 ? Math.log2((DARK_IN * 0.6) / (dark * exposure)) : -Infinity;
  let s = Math.min(toKey, toWindow);
  if (toDark <= toWindow) s = Math.max(s, toDark);
  else s = (toDark + toWindow) / 2;
  return Math.min(STOPS_MAX, Math.max(STOPS_MIN, s));
}
/**
 * The eye's white balance indoors (T-4529, the photographic review: sky-lit plaster read lavender
 * and gas-lit plaster orange, as no eye in the room sees them). `share` of the way from the room's
 * light to white is taken off every surface the room lights, each channel's gain held between
 * `min` and `max`; the rest of the cast is left, so a north room still reads cool and a lamp-lit
 * one warm. The street through the glass is not moved: from a gas-lit room the day outside looks
 * blue, as it does. Our number: no source measures an 1871 visitor's eye.
 */
export const BALANCE = { share: 0.2, min: 0.75, max: 1.35 };
/** A light's colour at luminance 1 ([1, 1, 1] for none). */
export function hueOf(rgb) {
  const L = luminance(rgb);
  return L > 1e-9 ? rgb.map((v) => v / L) : [1, 1, 1];
}
/** The gains that take BALANCE.share of a room's cast off (a meter row's `hue`), keeping its luminance. */
export function balanceOf(hue, share = BALANCE.share) {
  if (!hue) return [1, 1, 1];
  const g = hue.map((h) => Math.min(BALANCE.max, Math.max(BALANCE.min, Math.pow(Math.max(h, 1e-3), -share))));
  const L = luminance(hue.map((h, c) => h * g[c]));
  return L > 1e-9 ? g.map((v) => v / L) : [1, 1, 1];
}
/** The reading for an eye in room `at` seeing rooms `inView` (indices): its own room's key, and the darkest surface and brightest window in view. */
export function meterView(meter, at, inView = [at]) {
  let window = 0, dark = meter[at].dark;
  for (const i of inView) {
    if (!meter[i]) continue;
    window = Math.max(window, meter[i].window);
    if (meter[i].dark > 0) dark = dark > 0 ? Math.min(dark, meter[i].dark) : meter[i].dark;
  }
  return { key: meter[at].key, dark, window, hue: meter[at].hue ?? null };
}

/**
 * What a held building's light keeps, in bytes. gpu: the grid and the reflection probes' textures.
 * cpu: the bake's transfer (lamps 27 floats a probe, sky and street 9 each), the layout (room,
 * position, nearest room), and the textures' sources, which three keeps; the composed
 * coefficients are let go once packed (interior-entry.js keeps the meter alone).
 */
export function lightBytes(layout, grid, refl) {
  const gpu = grid.bytes + refl.bytes;
  return { probes: layout.count, gpu, cpu: layout.count * ((27 + 9 + 9) * 4 + 2 + 12 + 2) + gpu };
}

// --- jobs: work spread over frames ---------------------------------------------------------------------

/** Runs a generator to its end; answers what it returns. */
export function drain(gen) { let r = gen.next(); while (!r.done) r = gen.next(); return r.value; }

/** A generator as a job a page steps a few milliseconds a frame: { step(ms) -> done, done, value, ms, slices }. */
export function job(gen, now = defaultNow) {
  let r = { done: false }, ms = 0, slices = 0;
  return {
    get done() { return r.done; }, get value() { return r.value; }, get ms() { return ms; }, get slices() { return slices; },
    step(budget = Infinity) {
      if (r.done) return true;
      const t0 = now();
      slices++;
      do r = gen.next(); while (!r.done && now() - t0 < budget);
      ms += now() - t0;
      return r.done;
    },
  };
}

/**
 * The hour's light for a baked building, as one job: the coefficients composed, packed for the
 * GPU, and the reflection probes read from them. Its value: compose()'s answer with `grid`
 * (packGrid's) and `refl` (reflectionProbes').
 */
export function* relighting(bake, plan, { daylight, patches = [], finishes = {}, panes = [] }) {
  const c = yield* bake.composing(daylight, patches);
  const grid = yield* packing(bake.layout, c.sh);
  const refl = yield* reflecting(plan, bake.layout, c.sh, { finishes, panes, daylight, toe: c.toe });
  return { ...c, grid, refl };
}
