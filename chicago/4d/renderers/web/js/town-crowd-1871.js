// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * town-crowd-1871.js — T-4141: the 1871 city's people on its streets before the fire, for the crowd
 * layer (crowd.js).
 *
 * The owner's walkthrough, 2026-12-11: at 16:00 on Sunday 8 October a fixed camera on State Street
 * saw one or two people in four seconds, and Dearborn, Randolph and Madison looked the same; "a
 * Sunday is quieter than a weekday, but downtown still had churchgoers, strollers, hacks and horse
 * cars". The carded town (data/humans/inside_1871.json) is a few thousand households spread over the
 * whole city, each out on its own street at its hours (human-days.js), so the business streets, where
 * almost nobody lived, stood empty at every hour. This hands the crowd layer, which draws the far
 * town as one instanced body per dress and cards beyond (T-3555), the passers-by of the city's
 * streets, in the day's `outdoors` shape, as fire-crowd.js hands it the fire night's:
 *
 *   DOWN TOWN   (DOWNTOWN: the business district south of the river, Market Street to Michigan
 *               Avenue, the river to Van Buren Street) the most: a Sunday's churchgoers going to and
 *               from the morning and evening services and the afternoon's strollers; a working day's
 *               clerks, shoppers and errands, more of them;
 *   ELSEWHERE   OUTSIDE of that, the residential streets' own few passing along them (their
 *               residents are the day's own, human-days.js, out at their doors and walks).
 *
 * How many is a function of the hour and of the day (SUNDAY, WEEKDAY: people a metre of street, both
 * walks together, read between the hours given). Each person walks a stretch of their street (PATH_M)
 * one way, on the walk on their right, at a stroll or an errand's pace, and begins it again (crowd.js
 * `placeRoute`); each stretch begins and ends inside the building line beside it (fire-crowd.js
 * `withEnds`: out of a front, across the walk, and in at another), so nobody appears or vanishes in
 * the open street: they come out of a door and go in at one. A walker who comes near the visitor is
 * made a whole figure walking on (crowd-walkers.js), as the fire night's are.
 *
 * WHAT IT COSTS. Nothing past the crowd layer's own caps (CAPS[tier]: the nearest first, the town's
 * carded people and these together); a lighter detail draws a share of them (TIER_SHARE), never none,
 * so a phone still sees a street with people on it. No crowd here while a fire time is set (the fire
 * night's crowd, fire-crowd.js, is the street's then) or after the fire (after-fire.js).
 *
 * Pure: no three.js, no DOM. Reconstructed throughout (liberty L-1871-street-crowd-4141): how many
 * walked each street at each hour, who, and where, is a seeded draw bounded by the day's own shape
 * (the Sunday routines of inside_1871.json: church in the morning, dinner, the afternoon walk out,
 * the evening service); no source counts the 1871 streets' passers-by.
 */
import { streetChains, alongChain, stretch, withEnds, toPath, seeded, ENDS_M } from './fire-crowd.js';

/** The business district (local east/north metres): Market Street to Michigan Avenue, the river to Van Buren. */
export const DOWNTOWN = Object.freeze({ e0: 60, e1: 1140, n0: -1110, n1: 10, fringe_m: 80 });
/** Streets outside the business district carry this share of its passers-by. */
export const OUTSIDE = 0.22;
/**
 * People a metre of street (both walks) down town, by the hour [hour, density], read between: a
 * Sunday, and any other day. Sunday: the morning service's churchgoers about half past nine and
 * after noon, the afternoon's walk out, the evening service about half past seven.
 */
export const SUNDAY = Object.freeze([[0, 0.012], [5, 0.012], [7.5, 0.06], [9.25, 0.22], [10.75, 0.08], [12.25, 0.22],
  [13.5, 0.12], [14.75, 0.26], [15.75, 0.34], [17.5, 0.32], [18.5, 0.16], [19.5, 0.2], [21, 0.08], [23, 0.016], [24, 0.012]]
  .map((x) => Object.freeze(x)));
export const WEEKDAY = Object.freeze([[0, 0.016], [5, 0.02], [6.5, 0.12], [8, 0.4], [10, 0.44], [12.5, 0.54], [14, 0.48],
  [17.5, 0.52], [18.75, 0.3], [20.5, 0.14], [22.5, 0.04], [24, 0.016]].map((x) => Object.freeze(x)));
/** The most people a metre of street holds (both tables' largest): the seeded draw's ceiling. */
export const DENSITY_MAX = Math.max(...SUNDAY.map((x) => x[1]), ...WEEKDAY.map((x) => x[1]));
/** Of a street's people, how many each detail draws (people are core: fewer, never none). */
export const TIER_SHARE = Object.freeze({ full: 1, balanced: 0.8, light: 0.6 });
/** A person's stretch of street (m): walked one way, then begun again. */
export const PATH_M = Object.freeze([120, 300]);
/** Paces (m/s): a Sunday stroll, and an errand's walk. */
export const PACES = Object.freeze({ stroll: Object.freeze([0.95, 1.3]), errand: Object.freeze([1.25, 1.6]) });
/** Of a Sunday's people, the share strolling (the rest going somewhere: to church, home, calling). */
export const SUNDAY_STROLL = 0.6;
/** A stretch is read for a railway across it every RAIL_STEP_M, and stops RAIL_SHORT_M short of one (m). */
export const RAIL_STEP_M = 2;
/** The railway is asked first whether its clearance reaches a cell this size (m), then point by point in it. */
export const RAIL_CELL_M = 4;
export const RAIL_SHORT_M = 6;
/** How many people's stretches are kept between quarter hours (the same person keeps their stretch's points). */
export const PATHS_KEPT = 20000;
/** The eye moved less than this (m), at the same quarter hour: the crowd read last is the crowd. */
export const MEMO_M = 8;
const CHILD = /^child_/;
const SALT = Object.freeze({ keep: 21, s: 22, len: 23, way: 24, who: 25, kind: 26, pace: 27, lane: 28 });

/** People a metre down town at `hour` on a Sunday (`sunday`) or another day. */
export function densityAt(hour, sunday = true) {
  const t = sunday ? SUNDAY : WEEKDAY;
  if (!Number.isFinite(hour)) return 0;
  const h = ((hour % 24) + 24) % 24;
  for (let i = 1; i < t.length; i++) {
    if (h <= t[i][0]) { const [h0, d0] = t[i - 1], [h1, d1] = t[i]; return d0 + (d1 - d0) * ((h - h0) / (h1 - h0 || 1)); }
  }
  return t.at(-1)[1];
}

/** Whether an ISO date (YYYY-MM-DD) is a Sunday (null or unreadable: the scene's own Sunday). */
export function isSunday(date) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(date ?? ''));
  if (!m) return true;
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay() === 0;
}

/** The share of the down town density a place has: 1 inside the district, OUTSIDE beyond its fringe. */
export function districtShare(e, n, box = DOWNTOWN) {
  const de = Math.max(box.e0 - e, 0, e - box.e1), dn = Math.max(box.n0 - n, 0, n - box.n1);
  const d = Math.hypot(de, dn);
  if (d <= 0) return 1;
  if (d >= box.fringe_m) return OUTSIDE;
  return 1 - (1 - OUTSIDE) * (d / box.fringe_m);
}

/**
 * THE SOURCE. `streets` are the context city's rows (fire-crowd.js streetChains), `hour()` the scene's
 * hour (0-24), `date()` its ISO date, `people` the scene's carded townspeople ({ person, asset_id }),
 * whose dresses and looks the crowd wears, `tier()` the scene detail, `off()` true while the street is
 * another layer's (a fire time set, the days after the fire), `rail(e, n, pad = 0)` whether a place is
 * within `pad` m of a running railway's clearance (trains-1871.js trackNear; null until the railway is
 * here, and read once a street then; asked first for a RAIL_CELL_M cell, so only the cells by a track
 * are read point by point): a stretch stops short of the tracks
 * (RAIL_SHORT_M) and goes in at the building there, so nobody walks a street across a railway.
 */
export function createTownCrowd({ streets = [], hour = () => null, date = () => null, people = [], tier = () => 'full', off = () => false, rail = null } = {}) {
  const chains = streetChains(streets);
  const wearers = people.filter((p) => p?.asset_id && p.person);
  const paths = new Map();          // person key -> { sig, lane, path }
  const railOf = new Map();         // chain -> Uint8Array: its walks across a railway every RAIL_STEP_M (1)
  const railCells = new Map();      // RAIL_CELL_M cell -> 1 if a railway's clearance may reach into it, else 0
  /** Whether (e, n) is in a railway's clearance: exact, read point by point only in a cell a track is near. */
  function inClear(e, n) {
    const i = Math.floor(e / RAIL_CELL_M), j = Math.floor(n / RAIL_CELL_M), key = (i + 65536) * 131072 + (j + 65536);
    let near = railCells.get(key);
    if (near === undefined) {
      near = rail((i + 0.5) * RAIL_CELL_M, (j + 0.5) * RAIL_CELL_M, RAIL_CELL_M * Math.SQRT1_2) ? 1 : 0;
      railCells.set(key, near);
    }
    return near === 1 && !!rail(e, n, 0);
  }
  /** Whether either walk of chain `c`, `s` metres along, is in a railway's clearance (read once a chain). */
  function railAlong(c, s) {
    if (!rail) return false;
    let a = railOf.get(c);
    if (!a) {
      const k = Math.ceil(c.len / RAIL_STEP_M) + 1, side = c.width / 2 + Math.max(0.3, c.walk / 2);
      a = new Uint8Array(k);
      for (let i = 0; i < k; i++) {
        const [e, n, de, dn] = alongChain(c, i * RAIL_STEP_M);
        a[i] = inClear(e, n) || inClear(e + dn * side, n - de * side) || inClear(e - dn * side, n + de * side) ? 1 : 0;
      }
      railOf.set(c, a);
    }
    return a[Math.max(0, Math.min(a.length - 1, Math.round(s / RAIL_STEP_M)))] === 1;
  }
  /** Whether a walk's lane keeps out of every railway's clearance, read along it every RAIL_STEP_M. */
  function laneClear(ln) {
    if (!rail) return true;
    for (let i = 1; i < ln.length; i++) {
      const [ae, an] = ln[i - 1], [be, bn] = ln[i], L = Math.hypot(be - ae, bn - an), k = Math.max(1, Math.ceil(L / RAIL_STEP_M));
      for (let j = i === 1 ? 0 : 1; j <= k; j++) if (inClear(ae + ((be - ae) * j) / k, an + ((bn - an) * j) / k)) return false;
    }
    return true;
  }
  const stats = { chains: chains.length, read: 0, people: 0, ms: 0 };
  let memo = null;

  const pool = new Map();            // chain -> its people laid for `poolFor` ({ row, lane, box })
  let poolFor = null;
  /** Chain `c`'s people out at `minute` of a Sunday or another day, at this detail: each on their stretch. */
  function layChain(c, sunday, minute) {
    const list = [];
    const share = TIER_SHARE[tier()] ?? TIER_SHARE.full;
    const base = densityAt(minute / 60, sunday);
    const top = (base * share) / DENSITY_MAX;     // the most kept anywhere (down town)
    for (let i = 1; i < c.pts.length; i++) {
      const segLen = c.cum[i] - c.cum[i - 1];
      const n = Math.floor(segLen * DENSITY_MAX);
      for (let k = 0; k < n; k++) {
        const r = (salt) => seeded(c.cid, i, k, salt);
        const keep = r(SALT.keep);
        if (keep >= top) continue;
        const s0 = c.cum[i - 1] + segLen * r(SALT.s);
        const [pe, pn] = alongChain(c, s0);
        // Kept at the density here (seeded, so a quieter hour keeps a subset of a busier one's people).
        if (keep >= (base * districtShare(pe, pn) * share) / DENSITY_MAX) continue;
        const len = PATH_M[0] + (PATH_M[1] - PATH_M[0]) * r(SALT.len);
        const dir = r(SALT.way) < 0.5 ? 1 : -1;
        const who = wearers[Math.floor(r(SALT.who) * wearers.length)];
        const child = CHILD.test(who.asset_id);
        const kind = sunday && r(SALT.kind) < SUNDAY_STROLL ? 'stroll' : 'errand';
        const range = PACES[kind];
        let pace = range[0] + (range[1] - range[0]) * r(SALT.pace);
        if (child) pace = Math.min(pace, 1.2);
        // On the walk on their right, never in the roadway (left to the teams and the cars).
        const lane = r(SALT.lane);
        const side = c.width / 2 + Math.max(0.3, Math.min(c.walk - 0.3, 0.35 + lane * (c.walk - 0.7)));
        let way = dir;
        let s1 = Math.max(0, Math.min(c.len, s0 + way * len));
        if (Math.abs(s1 - s0) < 40) { way = -dir; s1 = Math.max(0, Math.min(c.len, s0 + way * len)); if (Math.abs(s1 - s0) < 40) continue; }
        // Short of a railway across the street (T-4141): never into a train's clearance.
        if (railAlong(c, s0)) continue;
        for (let x = RAIL_STEP_M; x <= Math.abs(s1 - s0) + RAIL_STEP_M; x += RAIL_STEP_M) {
          if (railAlong(c, s0 + way * x)) { s1 = s0 + way * Math.max(0, x - RAIL_SHORT_M); break; }
        }
        if (Math.abs(s1 - s0) < 40) continue;
        const sig = `${Math.round(s0)}:${Math.round(s1)}:${side.toFixed(2)}`;
        const key = `town:${c.id}:${i}:${k}`;
        let held = paths.get(key);
        if (!held || held.sig !== sig) {
          const ln = stretch(c, s0, s1, side);
          paths.set(key, held = { sig, lane: ln, path: withEnds(c, s0, s1, ln), clear: laneClear(ln) });
        }
        if (!held.clear) continue;
        const [h0, h1] = held.lane;
        let be0 = Infinity, bn0 = Infinity, be1 = -Infinity, bn1 = -Infinity;
        for (const [e, n] of held.lane) { be0 = Math.min(be0, e); be1 = Math.max(be1, e); bn0 = Math.min(bn0, n); bn1 = Math.max(bn1, n); }
        list.push({ lane: held.lane, box: [be0, bn0, be1, bn1], row: { person: key, asset_id: who.asset_id, dress_of: who.person, activity: 'walk', far: true,
          at: { e: h0[0], n: h0[1], heading_deg: ((Math.atan2(h1[0] - h0[0], h1[1] - h0[1]) * 180) / Math.PI + 360) % 360 },
          path: held.path, lane: held.lane, ends_m: ENDS_M, minute, pace, load: null, kind } });
      }
    }
    return list;
  }

  /**
   * The people out now within `within` m of `v`, nearest `limit` first, in the day's shape plus
   * `path`, `lane`, `ends_m`, `pace`, `far` and `minute` (crowd.js reads them).
   */
  function outdoors(v, within = 600, limit = 1500) {
    const h = hour();
    if (off() || !Number.isFinite(h) || !v || !wearers.length) return [];
    const sunday = isSunday(date());
    // The minute the crowd is read at (a quarter hour's step: the hour stands still while the
    // visitor looks about, and a jump of it is a cut for the walkers, crowd.js ROUTE_CUT_MIN).
    const minute = Math.round((h * 60) / 15) * 15;
    const memoKey = `${sunday ? 's' : 'w'}|${minute}|${Math.round(v.e / MEMO_M)}|${Math.round(v.n / MEMO_M)}|${within}|${limit}|${tier()}`;
    if (memo && memo.key === memoKey) return memo.out;
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    // Each street's people for this day, quarter hour and detail are laid once (`pool`), and a read
    // only measures them from the eye: walking about, a read is a few milliseconds.
    const poolKey = `${sunday ? 's' : 'w'}|${minute}|${tier()}`;
    if (poolKey !== poolFor) { pool.clear(); poolFor = poolKey; if (paths.size > PATHS_KEPT) paths.clear(); }
    const out = [];
    for (const c of chains) {
      const [e0, n0, e1, n1] = c.box;
      if (v.e < e0 - within || v.e > e1 + within || v.n < n0 - within || v.n > n1 + within) continue;
      let list = pool.get(c);
      if (!list) pool.set(c, list = layChain(c, sunday, minute));
      for (const o of list) {
        const [be0, bn0, be1, bn1] = o.box;
        if (v.e < be0 - within || v.e > be1 + within || v.n < bn0 - within || v.n > bn1 + within) continue;
        const d = toPath(o.lane, v.e, v.n);
        if (d > within) continue;
        out.push({ ...o.row, d });
      }
    }
    out.sort((x, y) => x.d - y.d);
    if (out.length > limit) out.length = limit;
    stats.read++; stats.people = out.length;
    if (t0) stats.ms = performance.now() - t0;
    memo = { key: memoKey, out };
    return out;
  }

  return { outdoors, stats, chains, rail: !!rail };
}
