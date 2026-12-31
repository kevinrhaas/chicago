// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * fire-refuges.js — T-4149: the grounds the Great Fire's people fled to, filled by the hour.
 *
 * The owner's 1871 walk, 2026-12-11: "nobody reaches the Sands"; the acceptance: "The Sands, the
 * lake shore and Lincoln Park fill with refugees from about 03:00 on Monday". The night's crowd in
 * the streets (fire-crowd.js) walks away from the front; where it went is here: open ground by the
 * lake, each refuge a ground of data/fire/1871.json (`refuges`, with its account): the vacant
 * grounds on the shore Judge Lambert Tree reached between three and four ("thousands of men, women
 * and children", Andreas vol. 2 p. 744), the beach (Sheahan and Upton pp. 113-114) and Lincoln Park
 * with the old cemetery (thirty thousand by nightfall, Colbert and Chamberlin pp. 265-266).
 *
 * Each refuge holds a seeded crowd laid once on its ground (`per_m2`), off the water and out of the
 * buildings the scene draws there (`standable`), clear of the jaunt's stands and the goods heaps
 * (`clear`). How many of them are there is the refuge's hours (`hours`, a share rising through
 * the morning); the Sands' people stand at the water's edge in the hours Tree has them there
 * (`shore`). They stand, a few milling a step or two to and fro, some holding what they carried,
 * facing back toward the burning city (`look_deg`). Drawn by the crowd layer (crowd.js) as its
 * standing people, never handed over as whole figures (`far`).
 *
 * People never pop in or out (T-3553): between cuts (a jump in the fire time or of the visitor), one
 * within HOLD_M of the visitor stays as they were drawn, whatever the hour now says; the hour's
 * change shows past it, where the crowd's far cards come and go. One the hour moves (to the
 * water's edge, and back) walks there (crowd.js `setLead`).
 *
 * Pure: no three.js, no DOM. Reconstructed (L-1871-fire-refuges-4149): how many are drawn, where
 * each stands and what they hold; that the grounds filled, and when, is the accounts'.
 */
import { hash01, TIER_SHARE, LOAD_SHARES } from './fire-crowd.js';
import { minutesOf } from './fire-map.js';

/** Within this of the visitor (m), one drawn stays drawn, and one not drawn stays away, between cuts. */
export const HOLD_M = 150;
/** The fire time or the eye moved this much since the last read: a cut, everyone where their hour has them. */
export const CUT_MIN = 3;
export const CUT_M = 150;
/** Of a refuge's people, those milling to and fro (a step or two), and how far (m). */
export const MILL_SHARE = 0.12;
export const MILL_M = Object.freeze([2.5, 7]);
/** Of them, those holding what they carried away (never a child), and what. */
export const HOLD_SHARE = 0.35;
/** How far apart two are laid at least (m), and how many tries the laying makes. */
export const APART_M = 1.1;
const TRIES = 6;
const CHILD = /^child_/;

// T-4487. The two low fires at a frame house's corners sit 1.3 m outside
// its walls and reach another 1.9 m (city-fire.js, emittersOf). Leave half
// a metre for a person's centre and for sampling the path between places.
export const REFUGE_WALL_M = 3.7;

// A point just outside a lot can be in the next 64 m collision cell. The
// four corners of this small square visit every cell it intersects. Check
// the actual rotated building, not its bounding circle.
export function clearOfRefugeWalls(footprintsNear, e, n) {
  const pad = REFUGE_WALL_M;
  for (const x of [e - pad, e + pad]) {
    for (const y of [n - pad, n + pad]) {
      for (const b of footprintsNear(x, y)) {
        const de = e - b.e, dn = n - b.n;
        if (Math.abs(b.cos * de + b.sin * dn) < b.w / 2 + pad
          && Math.abs(b.sin * de - b.cos * dn) < b.d / 2 + pad) return false;
      }
    }
  }
  return true;
}

/** The share of a refuge's people there at `m` (minutes), read off its `hours` ([[iso, share], ...]). */
export function shareAt(hours, m) {
  if (!Array.isArray(hours) || !hours.length || !Number.isFinite(m)) return 0;
  const pts = hours.map(([t, k]) => [minutesOf(t), k]).filter(([t, k]) => Number.isFinite(t) && Number.isFinite(k));
  if (!pts.length || m < pts[0][0]) return 0;
  for (let i = 1; i < pts.length; i++) {
    const [t0, k0] = pts[i - 1], [t1, k1] = pts[i];
    if (m <= t1) return k0 + ((k1 - k0) * (m - t0)) / Math.max(1e-9, t1 - t0);
  }
  return pts[pts.length - 1][1];
}

/** Point in polygon ([[e, n], ...]). */
export function insidePoly(e, n, poly) {
  let res = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > n) !== (yj > n) && e < ((xj - xi) * (n - yi)) / (yj - yi || 1e-12) + xi) res = !res;
  }
  return res;
}

const deg = (de, dn) => ((Math.atan2(de, dn) * 180) / Math.PI + 360) % 360;

/**
 * Lay one refuge's people: [{ k, e, n, heading, edge: { e, n } | null, mill: { e, n } | null,
 * load, r }], deterministic from its id. `standable(e, n)` false in a building, `isWater(e, n)`
 * the lake; `clear` [[e, n, r], ...] kept off. The lake lies east of every refuge (Chicago's
 * shore), so the water's edge is found going east.
 */
export function layRefuge(ref, { standable = () => true, isWater = () => false, clear = [] } = {}) {
  const poly = ref.local ?? [];
  if (poly.length < 3) return [];
  let e0 = Infinity, e1 = -Infinity, n0 = Infinity, n1 = -Infinity;
  for (const [e, n] of poly) { e0 = Math.min(e0, e); e1 = Math.max(e1, e); n0 = Math.min(n0, n); n1 = Math.max(n1, n); }
  // The polygon's area, for how many to lay.
  let area = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) area += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
  area = Math.abs(area) / 2;
  const want = Math.round(area * (ref.per_m2 ?? 0));
  const cell = APART_M, grid = new Map();
  const gk = (e, n) => `${Math.floor(e / cell)},${Math.floor(n / cell)}`;
  const crowded = (e, n) => {
    const ci = Math.floor(e / cell), cj = Math.floor(n / cell);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of grid.get(`${ci + a},${cj + b}`) ?? []) if (Math.hypot(q[0] - e, q[1] - n) < APART_M) return true;
    return false;
  };
  const toWater = (e, n, reach) => { for (let d = 0; d <= reach; d += 1.5) if (isWater(e + d, n)) return d; return null; };
  const obstacles = clear.filter(([x, y, r]) => x + r >= e0 && x - r <= e1 && y + r >= n0 && y - r <= n1);
  const safe = (e, n) => !isWater(e, n) && standable(e, n)
    && !obstacles.some(([ce, cn, cr]) => Math.hypot(e - ce, n - cn) < cr);
  // A straight walk between two dry places can cut across a burning yard.
  // Check it once when the refuge is laid, never on each crowd update.
  const clearPath = (e, n, me, mn) => {
    const steps = Math.max(1, Math.ceil(Math.hypot(me - e, mn - n)));
    for (let i = 1; i <= steps; i++) {
      if (!safe(e + (me - e) * i / steps, n + (mn - n) * i / steps)) return false;
    }
    return true;
  };
  const ok = (e, n) => insidePoly(e, n, poly) && safe(e, n) && !crowded(e, n)
    && (!Number.isFinite(ref.within_water_m) || toWater(e, n, ref.within_water_m) !== null);
  const out = [];
  const r = (k, salt) => hash01(`refuge:${ref.id}:${k}:${salt}`);
  for (let k = 0; out.length < want && k < want * 3; k++) {
    let at = null;
    for (let t = 0; t < TRIES && !at; t++) {
      const e = e0 + (e1 - e0) * r(k, `e${t}`), n = n0 + (n1 - n0) * r(k, `n${t}`);
      if (ok(e, n)) at = [e, n];
    }
    if (!at) continue;
    const [e, n] = at;
    if (!grid.has(gk(e, n))) grid.set(gk(e, n), []);
    grid.get(gk(e, n)).push(at);
    const heading = (((ref.look_deg ?? 0) + (r(k, 'look') - 0.5) * 120) % 360 + 360) % 360;
    // At the water's edge (the Sands' hours there): due east to it, a step or a few short of it.
    let edge = null;
    if (ref.shore) {
      const d = toWater(e, n, 600);
      if (d !== null) {
        const back = 1.2 + r(k, 'edge') * Math.max(0.5, (ref.shore.within_m ?? 8) - 1.2);
        const ee = e + Math.max(0, d - back);
        if (clearPath(e, n, ee, n)) edge = { e: ee, n };
      }
    }
    let mill = null;
    if (r(k, 'mill') < MILL_SHARE) {
      const a = r(k, 'milla') * Math.PI * 2, L = MILL_M[0] + (MILL_M[1] - MILL_M[0]) * r(k, 'millL');
      const me = e + Math.sin(a) * L, mn = n + Math.cos(a) * L;
      if (insidePoly(me, mn, poly) && clearPath(e, n, me, mn)) mill = { e: me, n: mn };
    }
    out.push({ k, e, n, heading, edge, mill, r: r(k, 'keep'), who: r(k, 'who'), load: r(k, 'load'), loadKind: r(k, 'kind') });
  }
  return out;
}

/**
 * THE SOURCE (crowd.js `addSource`). `refuges` the fire file's, `minute()` the fire's minute (null:
 * the city before the fire, and nobody here), `people` the town's carded people whose dresses the
 * refugees wear, `tier()` the crowd's detail; `standable`, `isWater`, `clear` as layRefuge's.
 */
export function createFireRefuges({ refuges = [], minute = () => null, people = [], tier = () => 'full',
  standable = () => true, isWater = () => false, clear = [], after = () => null } = {}) {
  const wearers = people.filter((p) => p?.asset_id && p.person);
  const laid = new Map();
  const shown = new Map();
  const boxes = refuges.map((ref) => {
    let e0 = Infinity, e1 = -Infinity, n0 = Infinity, n1 = -Infinity;
    for (const [e, n] of ref.local ?? []) { e0 = Math.min(e0, e); e1 = Math.max(e1, e); n0 = Math.min(n0, n); n1 = Math.max(n1, n); }
    return [e0, n0, e1, n1];
  });
  const shoreM = refuges.map((ref) => (ref.shore ? [minutesOf(ref.shore.from), minutesOf(ref.shore.to)] : null));
  const stats = { refuges: refuges.length, laid: 0, out: 0, held: 0 };
  let last = null;

  function outdoors(v, within = 600, limit = 1500) {
    const now = minute();
    // T-3863: the days after are another crowd's (after-fire.js).
    if (now === null || !Number.isFinite(now) || !v || !wearers.length || after()) { last = null; shown.clear(); return []; }
    const cut = !last || Math.abs(now - last.m) > CUT_MIN || Math.hypot(v.e - last.e, v.n - last.n) > CUT_M;
    last = { m: now, e: v.e, n: v.n };
    const share = TIER_SHARE[tier()] ?? TIER_SHARE.full;
    const out = [], seen = new Set();
    refuges.forEach((ref, ri) => {
      const [e0, n0, e1, n1] = boxes[ri];
      if (v.e < e0 - within || v.e > e1 + within || v.n < n0 - within || v.n > n1 + within) return;
      const here = shareAt(ref.hours, now) * share;
      if (here <= 0 && !shown.size) return;
      let ppl = laid.get(ref.id);
      if (!ppl) { ppl = layRefuge(ref, { standable, isWater, clear: [...clear, ...(ref.clear ?? [])] }); laid.set(ref.id, ppl); stats.laid += ppl.length; }
      const sh = shoreM[ri], atEdge = !!sh && now >= sh[0] && now < sh[1];
      for (const p of ppl) {
        const place = atEdge && p.edge ? p.edge : p;
        const d = Math.hypot(place.e - v.e, place.n - v.n);
        if (d > within) continue;
        const key = `refuge:${ref.id}:${p.k}`;
        let on = p.r < here;
        if (!cut && d < HOLD_M && shown.has(key)) { if (shown.get(key) !== on) stats.held++; on = shown.get(key); }
        shown.set(key, on); seen.add(key);
        if (!on) continue;
        const who = wearers[Math.floor(p.who * wearers.length)];
        const child = CHILD.test(who.asset_id);
        let load = null;
        // T-4625: a ground may say its own share carrying something (`hold_share`) and what its
        // people are (`kind`): the Saturday fire's sightseers came empty-handed.
        if (!child && p.load < (ref.hold_share ?? HOLD_SHARE)) {
          let x = p.loadKind;
          for (const [kind, w] of LOAD_SHARES) { if (x < w) { load = kind; break; } x -= w; }
          // A trunk is set down, not held standing: what is held is a bundle or a bed.
          if (load === 'trunk') load = 'bundle';
        }
        const mill = !atEdge && p.mill ? p.mill : null;
        out.push({ person: key, asset_id: who.asset_id, dress_of: who.person, d, far: true, kind: ref.kind ?? 'refuge', load,
          activity: mill ? 'walk' : 'stand', ...(mill ? { to: { e: mill.e, n: mill.n } } : {}),
          at: { e: place.e, n: place.n, heading_deg: mill ? deg(mill.e - place.e, mill.n - place.n) : p.heading } });
      }
    });
    for (const k of [...shown.keys()]) if (!seen.has(k)) shown.delete(k);
    out.sort((a, b) => a.d - b.d);
    if (out.length > limit) out.length = limit;
    stats.out = out.length;
    return out;
  }
  return { outdoors, stats, laid: (id) => laid.get(id) ?? null };
}
