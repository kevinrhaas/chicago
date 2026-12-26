/**
 * fleet-fire.js — the 1871 river's hulls in the Great Fire: when each takes fire or is towed
 * clear, how she burns, and where on her the flames stand.
 *
 * Kevin, 2026-12-25: "in one of the 1871 fire scenes you can see the fire on all the banks north
 * and south but the boats are not burning?" Two faults: a burning hull was only blackened, with
 * no flame, smoke or light of her own; and every hull waited for the hour of her own quay, so
 * those on the north bank lay untouched in mid-river for hours after the south bank was alight.
 *
 * WHO BURNS is the record's and does not change: Andreas II p. 77 names nine vessels destroyed
 * and says "a number of vessels ... escaped by being towed up the North Branch".
 *
 * WHEN is reconstructed (L-1871-river-fire-4644): a hull takes fire from her own quay, or, CROSS_MIN
 * after it burns, from the bank up the gale across the river, whichever is first; a hull that got
 * away is gone TOWED_AHEAD_MIN before that. Ground that burned on the Saturday night, before the
 * Great Fire began, sets nothing alight.
 *
 * HOW she burns is reconstructed too: the deck and the houses first, then up the tarred rigging;
 * the masts burn down and are gone by RIG_GONE_MIN; the hull burns on low until her own quay has
 * burnt out, and lies a black hulk, glowing for some hours (Colbert and Chamberlin p. 280:
 * "black hulks of vessels").
 *
 * Pure: no three.js, no DOM. World metres: x east, y up from the water, z = -north. Minutes are
 * the caller's own clock.
 */
import { FLEET_KINDS } from './fleet-model.js';

const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

/** Brands off the bank up the wind take this long to set a hull across the river alight. */
export const CROSS_MIN = 20;
/** A hull that got away is towed off this many minutes before the fire would reach her. */
export const TOWED_AHEAD_MIN = 45;
/** The Great Fire's own start: ground burnt before it (the Saturday night fire) is cold. */
export const FIRE_FROM = '1871-10-08T21:00';
/** The Monday night's rain (data/fire/1871.json `rain`): what still burns dies down under it. */
export const RAIN_FROM = '1871-10-09T23:00';
/** Her masts start to go, and are gone, this long after she catches. */
export const RIG_FROM_MIN = 12, RIG_GONE_MIN = 42;
/** She burns hard this long; then low until her quay has burnt out, within these bounds. */
export const HARD_MIN = 75, LOW_MIN = 150, LOW_MAX = 300;
/** A whole hull's cut: over any mast. */
export const WHOLE_M = 99;

/** The places (local east, north) whose fire reaches a hull: her quay, and the ground up the gale. */
export function catchPlaces(rec, windFrom = 225) {
  const own = rec.bank ?? [rec.e, rec.n];
  const upwind = [];
  for (const da of [-18, 0, 18]) {
    const a = (windFrom + da) * DEG;
    for (const r of [35, 55, 75, 95]) upwind.push([rec.e + Math.sin(a) * r, rec.n + Math.cos(a) * r]);
  }
  return { own, upwind };
}

/**
 * When the fire takes a hull: `own` the minute her quay burns, `upwind` those of the ground up the
 * gale (null: never), `from` the fire's start. { at, quay } in minutes, or null where the fire
 * never reached her quay (those hulls were never in it, whatever burned across the water).
 */
export function hullCatch({ own, upwind = [], from = -Infinity }) {
  if (!Number.isFinite(own) || own < from) return null;
  let at = own;
  for (const m of upwind) if (Number.isFinite(m) && m >= from) at = Math.min(at, m + CROSS_MIN);
  return { at, quay: own };
}

const NONE = Object.freeze({ heat: 0, char: 0, cut: WHOLE_M, embers: 0, smoke: 0, m: -1 });

/**
 * A hull `m` minutes after she caught; `quayAfter` the minutes from then until her own quay
 * burned; `top` her mastheads and `deck` her deck, metres over the water.
 *   heat 0..1 her flames · char 0..1 how black · cut m what stands above this has burnt away
 *   embers 0..1 · smoke 0..1
 */
export function hullBurn(m, { quayAfter = 0, top = 36, deck = 2, rainAfter = null } = {}) {
  if (!Number.isFinite(m) || m < 0) return NONE;
  const damp = rainAfter === null || rainAfter < 0 ? 1 : 1 - 0.85 * smooth(rainAfter / 180);
  const end = clamp(quayAfter + 70, LOW_MIN, LOW_MAX);
  const hard = 1 - smooth((m - HARD_MIN) / 35);
  const heat = smooth((m - 1) / 9) * lerp(0.42, 1, hard) * (1 - smooth((m - end) / 40));
  const gone = smooth((m - RIG_FROM_MIN) / (RIG_GONE_MIN - RIG_FROM_MIN));
  return {
    m, heat: heat * damp, char: smooth((m - 2) / 24),
    cut: m <= RIG_FROM_MIN ? WHOLE_M : lerp(top, deck + 0.5, gone),
    embers: damp * smooth((m - 30) / 30) * (1 - smooth((m - end) / 240)),
    smoke: smooth(m / 6) * (1 - smooth((m - end) / 420)),
  };
}

const RIGS = {   // masts: [place along her, share of her length forward of midships; height over the deck]
  schooner: [[0.2, 33], [-0.12, 34]], schooner3: [[0.24, 36], [0, 37], [-0.24, 36]],
  bark: [[0.24, 32], [0, 34], [-0.25, 28]], propeller: [[0.3, 13], [-0.3, 12]],
  sidewheeler: [[0.05, 12]], tug: [], canal_boat: [],
};
/** How high her houses stand over the deck: a steamer's cabins burn as a building does. */
const HOUSE_H = { propeller: 4.6, sidewheeler: 6, tug: 2.6 };

/** Her deck's height and her mastheads', metres over the water. */
export function hullHeights(kind) {
  const h = FLEET_KINDS[kind].hull, rig = RIGS[kind] ?? [];
  return { deck: h.F, top: h.F + Math.max(HOUSE_H[kind] ?? 1.5, ...rig.map((r) => r[1])) + 0.5 };
}

/**
 * The flames of one hull lying at `pose`: most telling first (a phone takes the first few), each
 * { x, y, z, w, h, lag, seed, mast } as city-fire.js draws a building's.
 */
export function hullFlames(kind, pose, seed = 0) {
  const { L, B } = FLEET_KINDS[kind].hull, { deck } = hullHeights(kind), house = HOUSE_H[kind] ?? 0;
  const b = pose.bearing * DEG, fe = Math.sin(b), fn = Math.cos(b);
  let s = (Math.floor(Math.abs(seed) * 1e6) % 2147483646) + 1;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const at = (along, across, y, o) => ({ x: pose.e + fe * along + fn * across, y, z: -(pose.n + fn * along - fe * across), seed: r() * 100, mast: false, ...o });
  const deckFire = [], rigFire = [];
  // Along her deck from where she caught (aft of midships) to both ends.
  const n = Math.max(3, Math.round(L / 6.5));
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n - 0.5, along = u * L * 0.86;
    deckFire.push(at(along, (r() - 0.5) * B * 0.35, deck - 0.2 + (Math.abs(u) < 0.36 ? house * 0.55 : 0), {
      w: B * (0.75 + 0.3 * r()), h: 4.2 + house * 0.7 + 3 * r(), lag: Math.abs(u + 0.12) * 1.3 }));
  }
  deckFire.sort((p, q) => p.lag - q.lag);
  // Up her masts: tall and narrow, one over another.
  for (const [k, H] of RIGS[kind] ?? []) for (const f of [0.12, 0.42, 0.7]) {
    rigFire.push(at(k * L - f * H * 0.06, 0, deck + H * f, { w: 2.6 + 1.6 * (1 - f) + r(), h: H * 0.34 + 2 * r(), lag: 0.35 + f * 1.1, mast: true }));
  }
  const list = [];
  while (deckFire.length || rigFire.length) {
    if (deckFire.length) list.push(deckFire.shift());
    if (deckFire.length) list.push(deckFire.shift());
    if (rigFire.length) list.push(rigFire.shift());
  }
  return list;
}

/** Whether a flame still has something of her to stand on: 1 whole, 0 its spar burnt away. */
export const flameStands = (f, cut) => (f.mast ? smooth((cut - f.y) / 5) : 1);

/** A burning hull as city-fire.js takes a building: her footprint, and where her flames stand. */
export function hullRecord(v) {
  const { L, B } = FLEET_KINDS[v.kind].hull, { deck } = hullHeights(v.kind), house = HOUSE_H[v.kind] ?? 0;
  const p = v.pose, b = p.bearing * DEG, fe = Math.sin(b), fn = Math.cos(b), a = L * 0.45, c = B * 0.4;
  const pts = [[-a, -c], [a, -c], [a, c], [-a, c]].map(([x, z]) => [p.e + fe * x + fn * z, p.n + fn * x - fe * z]);
  const span = L * 0.42;
  return { key: `hull:${v.id}`, kind: 'hull', hull: v.id, e: p.e, n: p.n, x: p.e, z: -p.n, w: span, d: span, area: L * B, storeys: 1,
    base: 0, h: deck + house, top: deck + house + 1.5, pts, tc: 0, m: 0, st: null, blast: null,
    goodsEmit: { list: [], heap: [], riseMin: 12 }, flames: hullFlames(v.kind, p, v.seed ?? 0) };
}

/** Bring a hull's record to `burn` (hullBurn): her state, and the flames that still stand. */
export function poseHullRecord(rec, burn) {
  rec.m = burn.m;
  rec.st = { heat: burn.heat, char: burn.char, fall: 0, roof: 0, embers: burn.embers, smoke: burn.smoke, ash: 0 };
  const out = rec.goodsEmit.list;
  out.length = 0;
  for (const f of rec.flames) {
    const k = flameStands(f, burn.cut);
    if (k > 0.05) out.push({ x: f.x, y: f.y, z: f.z, w: f.w * k, h: f.h * k, lag: f.lag, seed: f.seed, roof: false });
  }
  return rec;
}
