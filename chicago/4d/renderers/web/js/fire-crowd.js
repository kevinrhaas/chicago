// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * fire-crowd.js — T-3816: the fire night's crowd in the streets, for the crowd layer (crowd.js).
 *
 * The owner, 2026-11-27: "would there have been more people crowds running around existing
 * buildings carrying things ... you will need to be clever in rendering crowds of people so you
 * don't blow rendering budgets". The staged figures at a jaunt stop are whole people, a few to a
 * stop (T-3814); the night's streets held thousands. This hands the crowd layer, which already
 * draws the far town as one instanced body per dress and cards beyond (T-3555), the people the
 * accounts put in the streets round the front at the fire's hour, in the day's `outdoors` shape:
 *
 *   FLEEING   along each street away from the front (the way the fire reaches later), most
 *             laden (a bundle on the shoulder, a feather bed on the back, a trunk dragged on
 *             its cord: Andreas vol. 2 pp. 734, 746), a hurried walk; and near the front,
 *             running (Frear at the Sherman House and on Michigan Avenue, A p. 736);
 *   SIGHTSEERS the "counter-currents" going toward it (Goodspeed 1871 pp. 292-293: "a continual
 *             stream of curious people ... crowding eagerly forward"), fewer the nearer the fire.
 *
 * How many, and how fast, is a function of the minutes until the fire reaches that part of the
 * street (fire-map.js catchAt; BANDS): thickest in the hour before it, thin where it burns, none
 * in the burnt district behind it. Pace falls with density (Weidmann 1993's fundamental diagram,
 * `paceAt`). Counterflow forms lanes (Helbing and Molnár 1995): everyone keeps to the side on
 * their right, so the two streams take opposite walks; runners take the roadway's edge. The
 * roadway's middle is left to the teams (T-3815's and, to come, the traffic's).
 *
 * Each person walks a stretch of their street (PATH_M) one way and begins it again (crowd.js
 * `placeRoute`), so nobody turns about and the count in a street holds. T-3553 (the owner,
 * 2026-11-29: "people materializing out of thin air"): each stretch begins and ends in the
 * building line beside it (`withEnds`: out of a front, across the walk to their lane, and in at
 * another), and they dissolve in and out only there, ENDS_M inside the face (`ends_m`). They are never handed over as whole figures
 * (`far`): the crowd layer draws them however near (T-3553: never dissolved for the visitor
 * coming up to them), beside the stops' own staged figures. Given `doors` (Kevin, 2026-12-25), those
 * ends are real buildings' doors, of houses still standing at the minute (street-doors-1871.js), not
 * a building line there may be no building on; in the burnt streets after the fire, where no house
 * stands, people walk round, up one walk and down the other.
 *
 * Pure: no three.js, no DOM. Reconstructed throughout (liberty L-1871-fire-night-3814): who, and
 * exactly where, is a seeded draw; the kinds of people, what they carried and which way they went
 * are the accounts'. World: local east/north metres; minutes are the fire map's.
 */
import { layWay, REACH_M, LEAST_M, DOOR_FADE_M } from './street-doors-1871.js';

/**
 * The night by the minutes until the fire reaches a place (`m`, from `to`, up to the next band):
 * people a metre of street (both sides), and the shares fleeing, running (of those fleeing) and
 * laden (of those fleeing on foot). `m` below the first band's `to` is the burnt district: nobody.
 */
export const BANDS = Object.freeze([
  Object.freeze({ to: -20, density: 0.05, flee: 1, run: 0.8, laden: 0.2 }),    // caught in the last 20 minutes: the last getting out, running
  Object.freeze({ to: 0, density: 0.62, flee: 0.95, run: 0.35, laden: 0.6 }),  // the half hour before it comes
  Object.freeze({ to: 30, density: 0.55, flee: 0.85, run: 0.15, laden: 0.75 }), // half an hour to two hours ahead
  Object.freeze({ to: 120, density: 0.3, flee: 0.6, run: 0.04, laden: 0.7 }),   // two to six hours ahead
  Object.freeze({ to: 360, density: 0.12, flee: 0.45, run: 0, laden: 0.6 }),    // six to twelve hours ahead
  Object.freeze({ to: 720, density: 0.03, flee: 0.2, run: 0, laden: 0.5 }),     // further off: a few going to look
]);
/** The most people a metre of street holds (the bands' largest): the seeded draw's ceiling. */
export const DENSITY_MAX = Math.max(...BANDS.map((b) => b.density));
/** Of a street's people, how many the lighter details draw (people are never dropped: fewer, never none). */
export const TIER_SHARE = Object.freeze({ full: 1, balanced: 0.8, light: 0.55 });
/** A person's stretch of street (m): walked one way, then begun again. */
export const PATH_M = Object.freeze([150, 320]);
/** T-3553: how far inside the building line a stretch begins and ends (m): the walker dissolves in and out over it. */
export const ENDS_M = 1.2;
/** T-3553: a door is looked for this far along the street where there is none nearer (m). */
export const FAR_DOOR_M = 260;
/** T-3553: a house is come out of, and gone in at, until this long before it burns (min). */
export const STANDS_MIN = 2;
/** T-3553: the last to flee a house come out of it this long after it caught (min; BANDS' last band). */
export const LAST_OUT_MIN = 20;
/** How far apart the fire map is read along a street (m). */
export const SAMPLE_M = 12;
/** Where about each such point the map is read (m, east and north), and averaged. */
const ABOUT = Object.freeze([[0, 0], [15, 0], [-15, 0], [0, 15], [0, -15]].map((x) => Object.freeze(x)));
/** Paces (m/s), free: a laden walk, a trunk dragged, a hurry, a run, a sightseer's walk. */
export const PACES = Object.freeze({
  laden: Object.freeze([1.0, 1.45]), trunk: Object.freeze([0.8, 1.1]), hurry: Object.freeze([1.5, 2.1]),
  run: Object.freeze([2.8, 4.0]), sightseer: Object.freeze([1.15, 1.55]),
});
/** A sightseer stops short of a place this many minutes from burning. */
export const SIGHT_STOP_MIN = 15;
/** The eye moved less than this (m), at the same minute: the crowd read last is the crowd. */
export const MEMO_M = 8;
/** What the laden carry, by share: [kind, share] (crowd.js LOADS). */
export const LOAD_SHARES = Object.freeze([['bundle', 0.6], ['bed', 0.22], ['trunk', 0.18]]);
/** Dresses that never run, never carry a load and keep to a child's pace. */
const CHILD = /^child_/;

/** FNV-1a into 0..1 (the crowd's own seeding: the same person on every load). */
export function hash01(key) {
  let h = 2166136261 >>> 0;
  const s = String(key);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995) >>> 0; h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/**
 * A seeded 0..1 for candidate `k` of row `i` of the chain hashed `cid`, drawn for `salt`: integer
 * mixing (no string made for the thousands of candidates a read weighs and lets go).
 */
export function seeded(cid, i, k, salt) {
  let h = Math.imul(cid ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((i + 0x7f4a7c15) | 0, 0xc2b2ae35) ^ Math.imul((k * 31 + salt * 0x27d4eb2f) | 0, 0x165667b1);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
const SALT = Object.freeze({ keep: 1, s: 2, len: 3, way: 4, flee: 5, who: 6, run: 7, laden: 8, load: 9, pace: 10, lane: 11 });

/** The band for `m` minutes to the front (null: the fire never comes; burnt: below the first). */
export function bandAt(m) {
  if (m === null || !Number.isFinite(m) || m < BANDS[0].to) return null;
  for (let i = BANDS.length - 1; i >= 0; i--) if (m >= BANDS[i].to) return BANDS[i];
  return BANDS[0];
}

/**
 * Weidmann's speed-density relation (1993): the walking speed at density `rho` people a square
 * metre, as a share of the free speed: 1 - exp(-1.913 (1/rho - 1/5.4)), 0 at 5.4 people/m².
 */
export function paceShare(rho) {
  if (!(rho > 0)) return 1;
  return Math.max(0, Math.min(1, 1 - Math.exp(-1.913 * (1 / rho - 1 / 5.4))));
}

/**
 * The streets as chains: the rows of one street joined end to end, `[{ id, name, pts, cum,
 * width, walk, box }]`. Rows are `{ street_id|id, name, a:[e,n], b:[e,n], width_m, walk_m }`
 * (the 1871 context's `streets`); a row whose end meets the next one's start continues its chain.
 */
export function streetChains(rows) {
  const chains = [];
  const open = new Map();           // street id -> the chain its last row ended
  for (const r of rows ?? []) {
    const a = r?.a, b = r?.b, id = r?.street_id ?? r?.id ?? null;
    if (!Array.isArray(a) || !Array.isArray(b) || !(r.width_m > 0)) continue;
    if (![a[0], a[1], b[0], b[1]].every(Number.isFinite)) continue;
    let c = id ? open.get(id) : null;
    const last = c?.pts.at(-1);
    if (!c || !last || Math.hypot(last[0] - a[0], last[1] - a[1]) > 0.5) {
      c = { id: id ?? `street_${chains.length}`, name: r.name ?? null, pts: [[a[0], a[1]]], width: r.width_m, walk: Number(r.walk_m) || 0 };
      chains.push(c);
      if (id) open.set(id, c);
    }
    c.pts.push([b[0], b[1]]);
  }
  for (const c of chains) {
    c.cum = [0];
    for (let i = 1; i < c.pts.length; i++) c.cum.push(c.cum[i - 1] + Math.hypot(c.pts[i][0] - c.pts[i - 1][0], c.pts[i][1] - c.pts[i - 1][1]));
    let e0 = Infinity, e1 = -Infinity, n0 = Infinity, n1 = -Infinity;
    for (const [e, n] of c.pts) { e0 = Math.min(e0, e); e1 = Math.max(e1, e); n0 = Math.min(n0, n); n1 = Math.max(n1, n); }
    c.box = [e0, n0, e1, n1];
    c.cid = Math.floor(hash01(c.id) * 4294967296) | 0;
    c.len = c.cum.at(-1);
  }
  return chains.filter((c) => c.len > 20);
}

/** The point `s` metres along a chain, and the unit direction there: [e, n, de, dn]. */
export function alongChain(c, s) {
  const cum = c.cum;
  const x = Math.max(0, Math.min(c.len, s));
  let i = 1;
  while (i < cum.length - 1 && cum[i] < x) i++;
  const a = c.pts[i - 1], b = c.pts[i], seg = cum[i] - cum[i - 1] || 1;
  const k = (x - cum[i - 1]) / seg;
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, (b[0] - a[0]) / seg, (b[1] - a[1]) / seg];
}

/**
 * The stretch of chain from `s0` to `s1` (either way), each point moved `off` metres to the
 * right of the way it is walked: [[e, n], ...].
 */
export function stretch(c, s0, s1, off) {
  const dir = s1 >= s0 ? 1 : -1;
  const lo = Math.min(s0, s1), hi = Math.max(s0, s1);
  const ss = [lo];
  for (const x of c.cum) if (x > lo + 0.5 && x < hi - 0.5) ss.push(x);
  ss.push(hi);
  if (dir < 0) ss.reverse();
  return ss.map((s) => {
    const [e, n, de, dn] = alongChain(c, s);
    // Walking (de, dn) * dir, the right hand is (dn, -de) * dir.
    return [e + dn * dir * off, n - de * dir * off];
  });
}

/**
 * T-3553: a walker's `lane` (stretch(c, s0, s1, off)) begun and ended in the building line on
 * their right: from ENDS_M inside it, out to its face, across to the lane; and back in at its end.
 */
export function withEnds(c, s0, s1, lane, depth = ENDS_M, walk = c.walk) {
  const dir = s1 >= s0 ? 1 : -1;
  const face = c.width / 2 + Math.max(0.5, walk || 0);
  const at = (s, off) => { const [e, n, de, dn] = alongChain(c, s); return [e + dn * dir * off, n - de * dir * off]; };
  return [at(s0, face + depth), at(s0, face), ...lane, at(s1, face), at(s1, face + depth)];
}

/** Distance from (e, n) to a polyline. */
export function toPath(path, e, n) {
  let best = Infinity;
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1], [bx, by] = path[i];
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((e - ax) * dx + (n - ay) * dy) / L));
    best = Math.min(best, Math.hypot(ax + t * dx - e, ay + t * dy - n));
  }
  return best;
}

/**
 * THE SOURCE. `streets` are the context's rows (streetChains), `catchAt(e, n)` the minute the
 * fire reaches a place (null where it never burns), `minute()` the fire's minute now (null: the
 * city before the fire, and nobody here). `people` are the scene's carded townspeople
 * ({ person, asset_id }), whose dresses and looks the crowd wears (a seeded pick a person, so a
 * street is the town's own people, not one man repeated). `tier()` is the scene detail.
 */
export function createFireCrowd({ streets = [], catchAt = () => null, minute = () => null, people = [], tier = () => 'full', after = () => null, doors = null } = {}) {
  const chains = streetChains(streets);
  const wearers = people.filter((p) => p?.asset_id && p.person);
  const samples = new Map();        // chain -> Float64Array of catch minutes every SAMPLE_M (NaN: never)
  const paths = new Map();          // person key -> { at: minute band key, path }
  const stats = { chains: chains.length, read: 0, people: 0, ms: 0 };

  function catchAlong(c) {
    let a = samples.get(c);
    if (a) return a;
    const k = Math.max(2, Math.ceil(c.len / SAMPLE_M) + 1);
    a = new Float64Array(k);
    for (let i = 0; i < k; i++) {
      // Read about the street, not on its line alone: the map's hours step by tens of minutes
      // from one cell to the next, and a walk's way is the street's trend, not one cell's.
      const [e, n] = alongChain(c, (c.len * i) / (k - 1));
      let sum = 0, got = 0;
      // The ground Saturday's fire had already cleared (its hours before the night's) is safe
      // ground, as where the fire never comes: people fled onto it.
      for (const [de, dn] of ABOUT) { const t = catchAt(e + de, n + dn); if (t !== null && Number.isFinite(t) && t >= 0) { sum += t; got++; } }
      a[i] = got >= 3 ? sum / got : NaN;
    }
    samples.set(c, a);
    return a;
  }
  /** The catch minute `s` metres along (NaN: never), read off the samples. */
  function catchOf(c, a, s) {
    const f = (Math.max(0, Math.min(c.len, s)) / c.len) * (a.length - 1);
    const i = Math.floor(f), j = Math.min(a.length - 1, i + 1), k = f - i;
    if (Number.isNaN(a[i]) || Number.isNaN(a[j])) return Number.isNaN(a[i]) ? a[j] : a[i];
    return a[i] + (a[j] - a[i]) * k;
  }

  /** A place on the walk (or the roadway's edge) `off` m out on the right of one walking `to` along `c`. */
  const spotOn = (c, x, to, off) => { const [e, n, de, dn] = alongChain(c, x); return [e + dn * to * off, n - de * to * off]; };
  /** The minute the building a door is in burns (Infinity: never), a little in from its face. */
  const burnsAt = (d) => {
    const t = catchAt(d.inn[0], d.inn[1]);
    // (Below 0: gone in Saturday's fire, before the night.)
    return t === null || !Number.isFinite(t) ? Infinity : t < 0 ? -Infinity : t;
  };
  /**
   * T-3553 (Kevin, 2026-12-25: "people in my view generate spawn in front of my eyes"): on the fire
   * night, `from` s0 out of a door not yet burnt, along, and in at another (street-doors-1871.js),
   * the nearest there is, up to FAR_DOOR_M off: people come and go by houses that stand. `s1` is
   * as far as the fire lets a sightseer walk (`stop`), so their door is not beyond it. The last out
   * of a house may come out of it burning. An end with no such door is `open`: crowd.js has them
   * come there, or go, only while the visitor is not looking, and stand at it until then.
   */
  function nightWay(c, key, s0, s1, off, now, stop) {
    const dir = s1 >= s0 ? 1 : -1, deal = (d) => hash01(`${key}|${d.id}`);
    const door = (s, lo, hi, till, not) => {
      for (const reach of [REACH_M, FAR_DOOR_M]) {
        const d = doors.pick(c, s, dir, { reach, lo, hi, deal, ok: (x) => x.id !== not && burnsAt(x) > till });
        if (d) return d;
      }
      return null;
    };
    const start = door(s0, dir > 0 ? 0 : s1 + LEAST_M, dir > 0 ? s1 - LEAST_M : c.len, stop ? now + STANDS_MIN : now - LAST_OUT_MIN);
    const a = start?.s ?? s0;
    const lo = dir > 0 ? a + LEAST_M : stop ? s1 : 0, hi = dir > 0 ? (stop ? s1 : c.len) : a - LEAST_M;
    const end = door(s1, lo, hi, now + STANDS_MIN, start?.id);
    const lane = stretch(c, a, end?.s ?? s1, off);
    return { path: [...(start ? [start.inn, start.face] : []), ...lane, ...(end ? [end.face, end.inn] : [])], lane,
      housed: !!end, open: start && end ? null : [!start, !end],
      until: Math.min(start ? burnsAt(start) + LAST_OUT_MIN : Infinity, end ? burnsAt(end) : Infinity) };
  }

  /**
   * The people out now within `within` m of `v`, nearest `limit` first, in the day's shape plus
   * `path`, `pace`, `far` and `load` (crowd.js reads them).
   */
  /** T-3863: one candidate after the fire, or null. Either way along the street; never a run. */
  function afterPerson(c, a, i, k, s0, tc, now, share, keep, r, aft, v, within) {
    const burnt = !Number.isNaN(tc) && tc <= now;
    const density = aft.density(burnt, now);
    if (keep >= (density * share) / DENSITY_MAX) return null;
    const len = PATH_M[0] + (PATH_M[1] - PATH_M[0]) * r(SALT.len);
    const dir = r(SALT.way) < 0.5 ? 1 : -1;
    const who = wearers[Math.floor(r(SALT.who) * wearers.length)];
    const child = CHILD.test(who.asset_id);
    let kind = 'sightseer', x = r(SALT.flee);
    for (const [kk, w] of aft.kinds) { if (x < w) { kind = kk; break; } x -= w; }
    if (child && kind === 'laden') kind = 'sightseer';
    const load = kind === 'laden' ? (r(SALT.load) < 0.75 ? 'bundle' : 'trunk') : null;
    const range = kind === 'hurry' ? PACES.hurry : load === 'trunk' ? PACES.trunk : load ? PACES.laden : PACES.sightseer;
    let pace = range[0] + (range[1] - range[0]) * r(SALT.pace);
    if (kind === 'sightseer') pace *= 0.85;   // stopping to gaze (C&C p. 390)
    if (child) pace = Math.min(pace, 1.4);
    const lane = r(SALT.lane), edge = load === 'trunk';
    const off = edge ? c.width / 2 - 0.7 - lane * 0.9 : c.width / 2 + Math.max(0.3, Math.min(c.walk - 0.3, 0.35 + lane * (c.walk - 0.7)));
    const s1 = Math.max(0, Math.min(c.len, s0 + dir * len));
    if (Math.abs(s1 - s0) < 40) return null;
    const sig = `after:${dir}:${Math.round(s1)}:${off.toFixed(2)}`;
    const key = `fire:${c.id}:${i}:${k}`;
    let held = paths.get(key);
    if (!held || held.sig !== sig) {
      // T-3553: out of the doors of what still stands, and where nothing does, round the burnt street.
      const lane = (p, q) => stretch(c, p, q, off), deal = (x) => hash01(`${key}|${x.id}`);
      const way = doors && layWay(doors, c, s0, s1, { lane, spot: (x, to) => spotOn(c, x, to, off), deal, ok: (x) => burnsAt(x) > now });
      paths.set(key, held = { sig, path: way?.path ?? stretch(c, s0, s1, off), housed: !!way?.housed, circuit: !!way?.circuit, open: doors && !way ? [true, true] : null });
    }
    const d = toPath(held.path, v.e, v.n);
    if (d > within) return null;
    const [h0, h1] = held.path;
    return { person: key, asset_id: who.asset_id, dress_of: who.person, d, activity: 'walk', far: true,
      at: { e: h0[0], n: h0[1], heading_deg: ((Math.atan2(h1[0] - h0[0], h1[1] - h0[1]) * 180) / Math.PI + 360) % 360 },
      path: held.path, ...(held.housed ? { ends_m: DOOR_FADE_M, housed: true } : {}), ...(held.circuit ? { returnPath: held.path, circuit: true } : {}), ...(held.open ? { open: held.open } : {}), minute: now, pace, load, kind };
  }
  let memo = null;
  function outdoors(v, within = 600, limit = 1500) {
    const now = minute();
    if (now === null || !Number.isFinite(now) || !v || !wearers.length) return [];
    // The same minute, the eye within a few metres of where it was: the same crowd (a jaunt's
    // stop holds its hour, so the layer's reads every few seconds cost nothing there).
    // T-3863: after the fire (`after()` gives { density(burnt, minute) }), the burnt streets'
    // sightseers and errands, both ways, and the town's few outside the fire.
    const aft = after();
    const memoKey = `${aft ? 'after|' : ''}${now}|${Math.round(v.e / MEMO_M)}|${Math.round(v.n / MEMO_M)}|${within}|${limit}|${tier()}`;
    if (memo && memo.key === memoKey) return memo.out;
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    const share = TIER_SHARE[tier()] ?? TIER_SHARE.full;
    const out = [];
    for (const c of chains) {
      const [e0, n0, e1, n1] = c.box;
      if (v.e < e0 - within || v.e > e1 + within || v.n < n0 - within || v.n > n1 + within) continue;
      let a = null;
      // A stretch of the chain at a time (its own rows), and only those in reach: so the work is
      // the street in reach, not the whole of a street kilometres long.
      for (let i = 1; i < c.pts.length; i++) {
        const [ae, an] = c.pts[i - 1], [be, bn] = c.pts[i];
        if (Math.max(ae, be) < v.e - within || Math.min(ae, be) > v.e + within || Math.max(an, bn) < v.n - within || Math.min(an, bn) > v.n + within) continue;
        const segLen = c.cum[i] - c.cum[i - 1];
        const n = Math.floor(segLen * DENSITY_MAX);
        for (let k = 0; k < n; k++) {
          const r = (salt) => seeded(c.cid, i, k, salt);
          const keep = r(SALT.keep);
          if (keep >= share) continue;
          const s0 = c.cum[i - 1] + segLen * r(SALT.s);
          a ??= catchAlong(c);
          const tc = catchOf(c, a, s0);
          if (aft) {
            const p = afterPerson(c, a, i, k, s0, tc, now, share, keep, r, aft, v, within);
            if (p) out.push(p);
            continue;
          }
          const band = bandAt(Number.isNaN(tc) ? null : tc - now);
          if (!band || keep >= (band.density * share) / DENSITY_MAX) continue;
          // Away from the front is the way along the street the fire reaches later: of the two ends
          // of their stretch, the one it reaches later (never: latest of all).
          const len = PATH_M[0] + (PATH_M[1] - PATH_M[0]) * r(SALT.len);
          const fwd = catchOf(c, a, Math.min(c.len, s0 + len)), back = catchOf(c, a, Math.max(0, s0 - len));
          const later = (Number.isNaN(fwd) ? Infinity : fwd) - (Number.isNaN(back) ? Infinity : back);
          const away = Number.isFinite(later) || Number.isNaN(fwd) !== Number.isNaN(back)
            ? (later >= 0 || Number.isNaN(fwd) ? 1 : -1) : (r(SALT.way) < 0.5 ? 1 : -1);
          const flee = r(SALT.flee) < band.flee;
          const dir = flee ? away : -away;
          const who = wearers[Math.floor(r(SALT.who) * wearers.length)];
          const child = CHILD.test(who.asset_id);
          const run = flee && !child && r(SALT.run) < band.run;
          let load = null;
          if (flee && !run && !child && r(SALT.laden) < band.laden) {
            let x = r(SALT.load);
            for (const [kind, w] of LOAD_SHARES) { if (x < w) { load = kind; break; } x -= w; }
            load ??= LOAD_SHARES[0][0];
          }
          const range = run ? PACES.run : !flee ? PACES.sightseer : load === 'trunk' ? PACES.trunk : load ? PACES.laden : PACES.hurry;
          // Density on the side they walk (people a square metre over the walk and the roadway's edge).
          const rho = (band.density * share * (flee ? band.flee : 1 - band.flee)) / Math.max(2, c.walk + 1.5);
          let pace = (range[0] + (range[1] - range[0]) * r(SALT.pace)) * paceShare(rho);
          if (child) pace = Math.min(pace, 1.4);
          // Their lane: the walk on their right, or the roadway's edge for a runner and a trunk.
          const edge = run || load === 'trunk';
          const lane = r(SALT.lane);
          const off = edge ? c.width / 2 - 0.7 - lane * 0.9 : c.width / 2 + Math.max(0.3, Math.min(c.walk - 0.3, 0.35 + lane * (c.walk - 0.7)));
          let s1 = Math.max(0, Math.min(c.len, s0 + dir * len));
          // A sightseer goes as far as the heat lets them: they stop short of where it is burning.
          // One fleeing never walks on toward a place the fire reaches sooner than where they set out.
          for (let x = SAMPLE_M; x < Math.abs(s1 - s0); x += SAMPLE_M) {
            const t = catchOf(c, a, s0 + dir * x);
            if (Number.isNaN(t)) continue;
            if (flee ? t < tc - 3 : t - now < SIGHT_STOP_MIN) { s1 = s0 + dir * (x - SAMPLE_M); break; }
          }
          if (Math.abs(s1 - s0) < 40) continue;
          const sig = `${dir}:${Math.round(s1)}:${off.toFixed(2)}`;
          const key = `fire:${c.id}:${i}:${k}`;
          let held = paths.get(key);
          // (A way whose door has burnt since is laid again; until then they are on their lap.)
          if (!held || held.sig !== sig || held.until <= now) {
            const lane = doors ? null : stretch(c, s0, s1, off);
            const way = doors && nightWay(c, key, s0, s1, off, now, !flee);
            paths.set(key, held = doors ? { sig, until: Infinity, ...way } : { sig, lane, path: withEnds(c, s0, s1, lane) });
          }
          if (!held.path) continue;
          const d = toPath(held.lane, v.e, v.n);
          if (d > within) continue;
          const [h0, h1] = held.lane;
          out.push({ person: key, asset_id: who.asset_id, dress_of: who.person, d, activity: 'walk', far: true,
            at: { e: h0[0], n: h0[1], heading_deg: ((Math.atan2(h1[0] - h0[0], h1[1] - h0[1]) * 180) / Math.PI + 360) % 360 },
            path: held.path, lane: held.lane, ends_m: doors ? DOOR_FADE_M : ENDS_M, housed: !!held.housed, open: held.open ?? null, minute: now, pace, load, kind: run ? 'run' : flee ? (load ? 'laden' : 'hurry') : 'sightseer' });
        }
      }
    }
    // The stretches kept for those no longer in reach are let go.
    if (paths.size > 4 * Math.max(limit, out.length)) {
      const live = new Set(out.map((o) => o.person));
      for (const k of paths.keys()) if (!live.has(k)) paths.delete(k);
    }
    out.sort((x, y) => x.d - y.d);
    if (out.length > limit) out.length = limit;
    stats.read++; stats.people = out.length;
    if (t0) stats.ms = performance.now() - t0;
    memo = { key: memoKey, out };
    return out;
  }

  return { outdoors, stats, chains };
}
