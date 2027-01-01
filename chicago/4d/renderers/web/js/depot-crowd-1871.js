// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * depot-crowd-1871.js — T-4157: the people on the 1871 depots' platforms, for the crowd layer
 * (crowd.js).
 *
 * The owner, 2026-12-11: "i looked around the main railway and station ... i did not see any trains
 * running i think they should be coming in and out of that station regularly". The trains run to
 * their time-table (trains-1871.js); this hands the crowd layer the passengers on the platforms
 * beside a passenger train standing at its depot (trains-1871.js `atPlatforms`):
 *
 *   BOARDING   an outgoing train made up at its platform: its passengers walk out of the depot's
 *              head (the platform's door) along the platform to a coach's steps and are gone up
 *              them into the car; more of them the nearer it is to leaving.
 *   LEAVING    an incoming train standing after it came in: its passengers come down a coach's
 *              steps and walk along the platform into the depot.
 *   STROLLING  a few beside an outgoing train walk the platform's length and back to the door
 *              (seeing someone off, a porter, a newsboy).
 *
 * Each walks a path one way, again and again (crowd.js `placeRoute`), its ends inside something:
 * the depot's building past the platform's door (wayIn) and the coach's side
 * (IN_CAR_M off the track's centre), so nobody appears or vanishes in the open: they come out of
 * a door and go up a car's steps. When the train leaves (or has been drawn away) they are no
 * longer listed and walk the lap they are on out (crowd.js).
 *
 * WHAT IT COSTS. Nothing past the crowd layer's own caps: these are rows like the street crowd's
 * (town-crowd-1871.js), nearest first; a lighter detail draws a share of them (TIER_SHARE), never
 * none. None while a fire time is set or after the fire (`off`).
 *
 * Pure: no three.js, no DOM. Reconstructed throughout (liberty L-1871-depot-trains-4157): how many
 * people boarded each train, who and at which coach, is a seeded draw; the period's low platforms
 * and the passengers' climbing the cars' steps from them are the period's pictures'.
 */

/** People going aboard (or coming off) a standing train, per coach. */
export const PER_COACH = 8;
/** People strolling the platform beside an outgoing train. */
export const STROLLERS = 4;
/** Of a train's people, how many each detail draws (people are core: fewer, never none). */
export const TIER_SHARE = Object.freeze({ full: 1, balanced: 0.75, light: 0.5 });
/** How far past the platform's door the way in is looked for (m), and how far into the building it ends. */
export const DOOR_REACH_M = 30;
export const INTO_M = 1.5;
/** Where no building is found there: the path's end this far past the door (m), and said (stats.open). */
export const DOOR_BACK_M = 13;
/** How far from the track's centre a boarding path ends (m): inside the coach, past its steps. */
export const IN_CAR_M = 0.6;
/** An outgoing train's last this many seconds: no more set out to board it, so all are aboard as it goes. */
export const LAST_CALL_S = 150;
/** The dissolve at each end (m), as crowd.js reads `ends_m`. */
export const ENDS_M = 1.2;
/** Paces (m/s): a traveller with a bag, and one strolling. */
export const PACES = Object.freeze({ travel: Object.freeze([1.05, 1.45]), stroll: Object.freeze([0.8, 1.1]) });
/** The eye moved less than this (m), the same trains standing: the people read last are the people. */
export const MEMO_M = 8;
const CHILD = /^child_/;

/** A seeded number in [0, 1) from a key. */
export function seeded(...k) {
  let h = 2166136261 >>> 0;
  for (const ch of k.join('|')) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995) >>> 0; h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/**
 * Where a platform's people come out of (and go in at) the depot: from its door, the first place
 * inside a building (`inside(e, n)`) past the platform's end, else beside it away from the track,
 * INTO_M further in, so a walker dissolves within the wall (crowd.js `ends_m`). -> { at, housed },
 * or null while `inside` answers null (the plan it reads is not built yet).
 */
export function wayIn(pf, inside = null) {
  const [a, b] = [pf.pts[0], pf.pts[1]];
  const L = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
  const ue = (a[0] - b[0]) / L, un = (a[1] - b[1]) / L;
  const door = pf.door ?? a, s = pf.side ?? 1;
  // past the platform's end; then aside, away from the track (the platform is `side` of the way's right)
  const dirs = [[ue, un], [-s * un, s * ue]];
  // the town's plan not yet read (`inside` answers null): ask again later
  if (inside && inside(door[0], door[1]) === null) return null;
  if (inside) for (const [de, dn] of dirs) {
    for (let d = 0.5; d <= DOOR_REACH_M; d += 0.5) {
      if (!inside(door[0] + de * d, door[1] + dn * d)) continue;
      const q = [door[0] + de * (d + INTO_M), door[1] + dn * (d + INTO_M)];
      // a thin wall (a shed's end with its doors): go in at the wall itself
      return { at: inside(q[0], q[1]) ? q : [door[0] + de * d, door[1] + dn * d], housed: true };
    }
  }
  return { at: [door[0] + ue * DOOR_BACK_M, door[1] + un * DOOR_BACK_M], housed: false };
}

/** The platform's points from its door to the point of it nearest `q` (the walk along it), q's own point last. */
export function alongPlatform(pf, q) {
  const pts = pf.pts, door = pf.door ?? pts[0];
  let iDoor = 0, iQ = 0, bd = Infinity, bq = Infinity;
  pts.forEach((p, i) => {
    const dd = Math.hypot(p[0] - door[0], p[1] - door[1]), dq = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (dd < bd) { bd = dd; iDoor = i; }
    if (dq < bq) { bq = dq; iQ = i; }
  });
  const step = iQ >= iDoor ? 1 : -1, out = [];
  for (let i = iDoor; i !== iQ; i += step) out.push(pts[i]);
  out.push(q);
  return out;
}

/** A point `d` m from q toward the track (the platform's side is to the way's right when side is 1). */
function towardTrack(pf, q, d) {
  // the platform's direction near q, and the track on the side opposite the platform's offset
  const pts = pf.pts;
  let i = 1, best = Infinity;
  for (let k = 1; k < pts.length; k++) { const m = Math.hypot((pts[k][0] + pts[k - 1][0]) / 2 - q[0], (pts[k][1] + pts[k - 1][1]) / 2 - q[1]); if (m < best) { best = m; i = k; } }
  const de = pts[i][0] - pts[i - 1][0], dn = pts[i][1] - pts[i - 1][1], L = Math.hypot(de, dn) || 1;
  // the platform lies `side` to the way's right (right of (de, dn) is (dn, -de)); the track is the other way
  const s = -(pf.side ?? 1);
  return [q[0] + s * (dn / L) * d, q[1] - s * (de / L) * d];
}

/**
 * The people on the platforms. `trains()` the 1871 trains (trains-1871.js) or null; `people` the
 * town's carded people (their dress); `tier()` the crowd's detail; `off()` true while the platforms
 * are not this layer's (a fire time set, the days after the fire).
 */
export function createDepotCrowd({ trains = () => null, people = [], tier = () => 'full', off = () => false, hour = () => null, inside = null } = {}) {
  const wearers = people.filter((p) => p?.asset_id && p.person);
  const adults = wearers.filter((p) => !CHILD.test(p.asset_id));
  const stats = { trains: 0, people: 0, reads: 0, open: [] };
  const ways = new Map();      // platform -> wayIn (the building found once)
  const held = new Map();      // row key -> row (the same path object while its train stands)
  let memo = null;
  const pending = (w) => !w || (!w.housed && w.tries < 6);

  function rowsFor(t) {
    const pf = t.platform, rows = [];
    if (!(pf?.pts?.length > 1) || !t.steps?.length) return rows;
    const share = TIER_SHARE[tier()] ?? TIER_SHARE.full;
    const coaches = Math.max(1, t.steps.length / 2);
    // more boarding the nearer an outgoing train is to leaving (half at first, all in its last ten minutes)
    const keen = t.dir === 'out' ? Math.min(1, 0.6 + 0.4 * (1 - Math.min(1, (t.secs ?? 0) / 1500))) : 1;
    const n = Math.max(1, Math.round(coaches * PER_COACH * keen * share));
    let w = ways.get(pf);
    // looked for again (a few reads) while the town's buildings may still be coming in
    if (pending(w)) {
      const found = wayIn(pf, inside);
      if (!found) return rows;
      const tries = (w?.tries ?? 0) + 1;
      ways.set(pf, w = { ...found, tries });
      if (!w.housed && tries === 6) stats.open.push(t.station ?? '?');
    }
    const back = w.at;
    const lastCall = t.dir === 'out' && (t.secs ?? Infinity) < LAST_CALL_S;
    if (lastCall) return rows;
    const pool = t.kind === 'express' || t.kind === 'mail' ? adults : wearers;
    if (!pool.length) return rows;
    for (let k = 0; k < n; k++) {
      const r = (salt) => seeded(t.id, k, salt);
      const step = t.steps[Math.floor(r('step') * t.steps.length)];
      const along = alongPlatform(pf, step);
      const aboard = towardTrack(pf, step, Math.max(0, (pf.offset_m ?? 3.1) - IN_CAR_M));
      const way = [back, ...along, aboard];
      const path = t.dir === 'out' ? way : way.slice().reverse();
      const who = pool[Math.floor(r('who') * pool.length)];
      const pace = PACES.travel[0] + (PACES.travel[1] - PACES.travel[0]) * r('pace');
      rows.push({ key: `depot:${t.id}:${k}`, who, path, pace, kind: t.dir === 'out' ? 'boarding' : 'leaving' });
    }
    if (t.dir === 'out') {
      const ns = Math.max(1, Math.round(STROLLERS * share));
      const far = pf.pts[pf.pts.length - 1];
      for (let k = 0; k < ns; k++) {
        const r = (salt) => seeded(t.id, 's', k, salt);
        const to = alongPlatform(pf, pf.pts[Math.floor((0.45 + 0.5 * r('far')) * (pf.pts.length - 1))] ?? far);
        const path = [back, ...to, ...to.slice(0, -1).reverse(), back];
        const who = wearers[Math.floor(r('who') * wearers.length)];
        const pace = PACES.stroll[0] + (PACES.stroll[1] - PACES.stroll[0]) * r('pace');
        rows.push({ key: `depot:${t.id}:s${k}`, who, path, pace, kind: 'stroll' });
      }
    }
    return rows;
  }

  /**
   * The people on the platforms within `within` m of `v`, nearest `limit` first, as the street
   * crowd's rows (town-crowd-1871.js): `person`, `asset_id`, `dress_of`, `path`, `lane`, `ends_m`,
   * `pace`, `far`, `minute`, `d`.
   */
  function outdoors(v, within = 600, limit = 400) {
    const tr = trains();
    if (!tr?.atPlatforms || off() || !v || !wearers.length) return [];
    const h = hour();
    const minute = Number.isFinite(h) ? Math.round((h * 60) / 15) * 15 : null;
    const standing = tr.atPlatforms();
    const sig = standing.map((t) => `${t.id}:${t.dir === 'out' ? `${Math.floor((t.secs ?? 0) / 300)}${(t.secs ?? 0) < LAST_CALL_S ? '!' : ''}` : ''}`).join(',');
    const key = `${sig}|${Math.round(v.e / MEMO_M)}|${Math.round(v.n / MEMO_M)}|${within}|${limit}|${tier()}|${minute}`;
    if (memo && memo.key === key) return memo.out;
    stats.reads++;
    const out = [], live = new Set();
    let loading = false;
    for (const t of standing) {
      const d0 = Math.hypot(t.platform.door[0] - v.e, t.platform.door[1] - v.n);
      if (d0 > within + 200) continue;
      const rows = rowsFor(t);
      // T-4925: the route plan and entrances can arrive without a change to
      // the eye, trains or clock. Cache only after every nearby way in settles.
      if (inside && t.steps?.length && pending(ways.get(t.platform))) loading = true;
      for (const row of rows) {
        live.add(row.key);
        // the same path object while its train stands, so crowd.js keeps the walker on it
        let h0 = held.get(row.key);
        const ends = `${row.path[0]}|${row.path[row.path.length - 1]}|${row.path.length}`;
        if (!h0 || h0.ends !== ends) held.set(row.key, h0 = { path: row.path, ends });
        let d = Infinity;
        for (const p of h0.path) d = Math.min(d, Math.hypot(p[0] - v.e, p[1] - v.n));
        if (d > within) continue;
        const p0 = h0.path[0], p1 = h0.path[1];
        out.push({ person: row.key, asset_id: row.who.asset_id, dress_of: row.who.person, activity: 'walk', far: true,
          at: { e: p0[0], n: p0[1], heading_deg: ((Math.atan2(p1[0] - p0[0], p1[1] - p0[1]) * 180) / Math.PI + 360) % 360 },
          path: h0.path, lane: h0.path, ends_m: ENDS_M, minute, pace: row.pace, load: null, kind: row.kind, d });
      }
    }
    for (const k of [...held.keys()]) if (!live.has(k)) held.delete(k);
    out.sort((a, b) => a.d - b.d);
    if (out.length > limit) out.length = limit;
    stats.trains = standing.length; stats.people = out.length;
    memo = loading ? null : { key, out };
    return out;
  }

  return { outdoors, stats };
}
