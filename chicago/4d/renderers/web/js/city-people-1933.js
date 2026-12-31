// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * city-people-1933.js — T-4404: the South Side's own people on a July day in 1933, on the
 * walks of the streets west of the Illinois Central, at the shop doors, at the streetcar
 * corners and in front of the houses.
 *
 * Positions are illustrative, never identities. Everyone is one of the crowd's anonymous
 * people (crowd.js), dressed by the fair's 1933 clothing (fair-people-1933.js
 * createFairPeople1933 over fair-wardrobe-1933.js studyLook): a man in a suit or in his
 * shirtsleeves, a woman in a summer day dress or a blouse and skirt, a child. Nobody is drawn
 * from a box.
 *
 * Evidence (docs/RESEARCH/worlds-fairs/1933/CITY-TRAFFIC.md):
 *   - The 1930 census, as the Encyclopedia of Chicago gives it: Douglas (community area 35,
 *     26th Street to Pershing Road) 50,285 people, 88.8% Black, 11.0% white; the Near South Side
 *     (area 33, north of 26th Street) 10,416 people, 74.4% white, 23.8% Black, 1.9% other.
 *     Each person's complexion is drawn from the shares of the area they stand in.
 *   - The streets, the streetcar lines and the corners come from city-traffic-1933.js (the
 *     context layer's streets, read at runtime from data/context/1933.json).
 *
 * T-4636: and at the doors of the South Side's landmarks (LANDMARK_DOORS), which the round-10 walk
 * found standing empty: callers going in and out, small parties on the forecourt and passers-by on
 * both walks (liberty L-1933-landmark-doors-4636).
 *
 * Reconstructed (liberty L-1933-city-people): every person's place, number, path, pace, hour
 * out, dress and looks; the houses' fronts stand in for porches and stoops.
 */
import { createFairPeople1933 } from './fair-people-1933.js';
import { SHOPPING, THROUGH } from './city-traffic-1933.js';
// T-4596: where a residential street has a grass plat by the kerb, the walk is behind it.
import { plattedAt, PLAT_SHIFT_M } from './south-fabric-1933.js';

/** North of 26th Street is the Near South Side (area 33); south of it, Douglas (area 35). */
export const N_26TH = -4565;
/** 1930 shares: [white, Black, other] (Encyclopedia of Chicago, community areas 33 and 35). */
export const SHARES = Object.freeze({ near_south: [0.744, 0.238, 0.018], douglas: [0.110, 0.888, 0.002] });

const WALK_IN = 5.6, WALK_OUT = 6.9;   // the walk, from the street's centreline (m)
/** East of South Park Avenue the streets lead to the fair's gates (T-4573). */
export const FAIR_SIDE_E = 1700;

/**
 * T-4636. Where people come and go at the landmarks on a summer morning: the door on the front as
 * drawn (south-landmarks-1933.js, data/context/1933.json), the way out of it [east, north], how many
 * parties stand before it, and how many callers walk between the street and the door. `deep` is how
 * far out the parties may stand (m); `from`, how near (2.1); `gap`, clear of walls (1.1); `by`, how many pass along the walks (10); `men`, men only; `yard` gives paths where no mapped street passes the front.
 */
export const LANDMARK_DOORS = Object.freeze([
  { id: 'quinn', site: 'Quinn Chapel', e: 1020.8, n: -4179.1, out: [-1, 0], parties: 4, callers: 3, spread: 12, from: 0.9, deep: 1.7, gap: 0.55 },
  { id: 'quinn_south', site: 'Quinn Chapel', e: 1022, n: -4195.9, out: [-1, 0], parties: 1, callers: 1, by: 0, spread: 6, deep: 3 },
  { id: 'coliseum', site: 'Chicago Coliseum', e: 1012.6, n: -2737.6, out: [-1, 0], parties: 5, callers: 4, spread: 12, deep: 8 },
  { id: 'coliseum_north', site: 'Chicago Coliseum', e: 1012.6, n: -2707.4, out: [-1, 0], parties: 3, callers: 2, by: 4, spread: 10, deep: 7 },
  { id: 'armory', site: 'Eighth Regiment Armory', e: 1511.2, n: -6283.4, out: [-1, 0], parties: 5, callers: 3, men: true, spread: 14, deep: 4.6 },
  { id: 'overton', site: 'Overton Hygienic Building', e: 917.3, n: -6413.8, out: [-1, 0], parties: 3, callers: 2, by: 6, spread: 10, deep: 4 },
  { id: 'lakeside', site: 'Lakeside Press', e: 1551, n: -3679.9, out: [-1, 0], parties: 5, callers: 4, spread: 16, deep: 6 },
  { id: 'mercy', site: 'Mercy Hospital', e: 1435.6, n: -4488, out: [-1, 0], parties: 5, callers: 4, spread: 14, deep: 9.5 },
  { id: 'mercy_porch', site: 'Mercy Hospital', e: 1539.5, n: -4542, out: [1, 0], parties: 2, callers: 2, by: 3, spread: 8, deep: 6 },
  { id: 'olivet', site: 'Olivet Baptist Church', e: 1706.6, n: -5389.9, out: [-1, 0], parties: 4, callers: 3, spread: 10, deep: 8.5 },
  { id: 'olivet_south', site: 'Olivet Baptist Church', e: 1706.9, n: -5416, out: [-1, 0], parties: 2, callers: 1, by: 0, spread: 8, deep: 8 },
  { id: 'reese', site: 'Michael Reese Hospital', e: 1913, n: -4934, out: [-1, 0], parties: 5, callers: 0, spread: 1.8, from: 3, deep: 24, gap: 0.8,
    yard: [[[1910.6, -4935], [1904, -4934.4], [1896, -4934.6], [1889, -4938]], [[1909.4, -4934.4], [1899, -4933.4], [1888, -4933]]] },
  { id: 'reese_rear', site: 'Michael Reese Hospital', e: 1954.9, n: -4939.7, out: [0, 1], parties: 3, callers: 0, spread: 12, deep: 20,
    yard: [[[1950.5, -4938.4], [1950.5, -4924], [1953, -4911], [1955, -4897]], [[1941.5, -4923], [1954, -4923.5], [1966, -4925.4], [1977, -4925.4]]] },
  { id: 'sarah_morris', site: 'Sarah Morris Hospital', e: 1914.8, n: -4975, out: [0, -1], parties: 2, callers: 2, by: 4, spread: 9, deep: 5 },
  { id: 'soldiers_home', site: 'St. Joseph’s Home', e: 2457.9, n: -6197.4, out: [-0.38, 0.925], parties: 4, callers: 3, spread: 12, deep: 6 },
]);
/** The Victory Monument has no door: people stand round it and look up (metres from its centre). */
const MONUMENT = { id: 'victory', site: 'Victory Monument', e: 1690, n: -6212, ring: [4.9, 6.4], people: 11 };

function hash(s) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 16; h = Math.imul(h, 0x7feb352d);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
const pick = (list, r) => list[Math.min(list.length - 1, Math.floor(r * list.length))];
const hyp = Math.hypot;

function measure(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + hyp(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return cum;
}
function at(pts, cum, s) {
  let i = 1;
  while (i < pts.length - 1 && cum[i] < s) i++;
  const a = pts[i - 1], b = pts[i], L = cum[i] - cum[i - 1] || 1, f = Math.max(0, Math.min(1, (s - cum[i - 1]) / L));
  const u = (b[0] - a[0]) / L, v = (b[1] - a[1]) / L;
  return { e: a[0] + (b[0] - a[0]) * f, n: a[1] + (b[1] - a[1]) * f, u, v };
}

/** Looks drawn from the area's 1930 shares: complexion and hair. */
export function looksAt(n, r1, r2) {
  const [white, black] = n > N_26TH ? SHARES.near_south : SHARES.douglas;
  if (r1 < black) return { complexion: { drawn: pick(['tan', 'brown', 'copper', 'deep_brown', 'brown', 'copper'], r2) }, hair: { drawn: pick(['black', 'blue_black', 'black', 'dark_brown'], r2 * 7 % 1) } };
  if (r1 < black + white) return { complexion: { drawn: pick(['fair', 'light', 'light', 'ruddy', 'olive'], r2) }, hair: { drawn: pick(['dark_brown', 'mid_brown', 'light_brown', 'black', 'mid_brown'], r2 * 7 % 1) } };
  return { complexion: { drawn: pick(['olive', 'tan'], r2) }, hair: { drawn: pick(['black', 'blue_black'], r2 * 7 % 1) } };
}

/** How many of a kind are out at a given hour (0..1): early, through the day, the warm evening. */
function outAt(kind, h) {
  const day = h >= 6.5 && h < 22.5;
  if (kind === 'porch') return h >= 17 && h < 22.5 ? 0.85 : h >= 9 && h < 17 ? 0.25 : h >= 6.5 && h < 9 ? 0.1 : 0.02;
  if (kind === 'shop') return h >= 8 && h < 21 ? 0.8 : day ? 0.25 : 0.02;
  if (kind === 'door') return h >= 8 && h < 20 ? 0.92 : day ? 0.4 : 0.03;
  if (kind === 'stop') return h >= 6 && h < 9 ? 0.9 : h >= 16 && h < 19 ? 0.9 : day ? 0.55 : 0.1;
  return h >= 7 && h < 9 ? 0.55 : h >= 9 && h < 17 ? 0.65 : h >= 17 && h < 21.5 ? 0.95 : day ? 0.35 : 0.04;
}

/**
 * @param {() => number} hour the scene's hour (decimal)
 * @param {{ network: { pieces, built, prints }, joins, lines }} traffic city-traffic-1933.js's
 * @param {{ total?: number }} o
 */
// T-4437: the walks were nearly empty (Kevin's round-4 audit: 0-2 people a block); some 2.6 times
// as many walkers, twice the doorways, the waiting corners and the steps.
// T-4573: still 0-2 a street in the round-7 audit. Twice as many again, weighted harder to the
// shop streets, the through streets and the blocks nearest the fair (east of South Park Avenue).
export function createCityPeople1933(hour, traffic, { total = 5000 } = {}) {
  const pieces = traffic?.network?.pieces?.filter((p) => p.kind === 'public') ?? [];
  const built = traffic?.network?.built ?? (() => false);
  const prints = traffic?.network?.prints ?? [];
  const joins = traffic?.joins ?? [];
  const records = [];   // fair-strollers-like records
  const kinds = new Map();

  const clearWalk = (e, n) => !built(e, n);
  // ---- walkers: along each block, on each side, there and back
  const blocks = [];
  for (const p of pieces) {
    const cum = p.line.cum, pts = p.line.pts, L = p.line.length;
    const stops = [0, ...joins.flatMap((j) => j.members.filter((m) => m.piece === p).map((m) => m.s)), L].sort((a, b) => a - b);
    for (let i = 1; i < stops.length; i++) {
      const s0 = stops[i - 1] + 9, s1 = stops[i] - 9;
      if (s1 - s0 < 30) continue;
      const mid = at(pts, cum, (s0 + s1) / 2);
      blocks.push({ p, pts, cum, s0, s1, shop: SHOPPING.has(p.name), through: THROUGH.has(p.name), fair: mid.e > FAIR_SIDE_E });
    }
  }
  // The shopping streets busiest, then the through streets that lead to the fair.
  const weight = (b) => (b.s1 - b.s0) * (b.shop ? 3.2 : b.through ? 2.1 : 1) * (b.fair ? 1.45 : 1);
  const sum = blocks.reduce((a, b) => a + weight(b), 0) || 1;
  const walkers = Math.round(total * 0.6);
  for (const [bi, b] of blocks.entries()) {
    const want = walkers * weight(b) / sum;
    for (const side of [-1, 1]) {
      let k = Math.floor(want / 2 + hash(`k${bi}${side}`));
      for (let i = 0; i < k; i++) {
        const id = `city-${bi}-${side > 0 ? 'r' : 'l'}-${i}`;
        const off = side * (WALK_IN + 0.3 + hash(id + 'o') * (WALK_OUT - WALK_IN - 0.6));
        const path = [];
        for (let s = b.s0; s <= b.s1 + 0.01; s += 6) {
          const q = at(b.pts, b.cum, s);
          let e = q.e + off * q.v, n = q.n - off * q.u;
          if (plattedAt(e, n)) { e += side * PLAT_SHIFT_M * q.v; n -= side * PLAT_SHIFT_M * q.u; }
          if (!clearWalk(e, n)) { if (path.length >= 5) break; path.length = 0; continue; }
          path.push([+e.toFixed(2), +n.toFixed(2)]);
        }
        if (path.length < 5) { k = Math.min(k + 1, 40); continue; }
        // Half walk the block one way first.
        if (hash(id + 'd') < 0.5) path.reverse();
        const child = hash(id + 'c') < 0.1, sex = hash(id + 's') < 0.5 ? 'f' : 'm';
        const speed = child ? 1.15 : 1.05 + hash(id + 'v') * 0.35;
        const phase = hash(id + 'p');
        const yaw = Math.atan2(path[1][0] - path[0][0], path[1][1] - path[0][1]) * 180 / Math.PI;
        records.push({ id, role: 'visitor', action: 'walk', site: b.p.name, sex, child, e: path[0][0], n: path[0][1], yaw, path, phase, speed });
        kinds.set(id, 'walk');
        // A few walk together: a companion a step beside, at the same pace.
        if (!child && hash(id + 'w') < 0.22) {
          const cid = id + '-with', shift = side * -0.62;
          const q0 = path.map((pt, j) => {
            const a = path[Math.max(0, j - 1)], c = path[Math.min(path.length - 1, j + 1)];
            const LL = hyp(c[0] - a[0], c[1] - a[1]) || 1, ru = (c[1] - a[1]) / LL, rv = -(c[0] - a[0]) / LL;
            // A step toward the street's middle side of the walk.
            return [+(pt[0] + shift * ru).toFixed(2), +(pt[1] + shift * rv).toFixed(2)];
          });
          const csex = hash(cid) < 0.6 ? (sex === 'f' ? 'm' : 'f') : sex, cchild = hash(cid + 'c') < 0.25 && sex === 'f';
          records.push({ id: cid, role: 'visitor', action: 'walk', site: b.p.name, sex: csex, child: cchild, e: q0[0][0], n: q0[0][1], yaw, path: q0, phase, speed, companion: id });
          kinds.set(cid, 'walk');
        }
      }
    }
  }

  // ---- standing: at the shop doors on the shopping streets
  for (const [bi, b] of blocks.entries()) {
    if (!b.shop) continue;
    for (const side of [-1, 1]) for (let s = b.s0 + 4; s < b.s1 - 4; s += 11) {
      const id = `shop-${bi}-${side > 0 ? 'r' : 'l'}-${Math.round(s)}`;
      if (hash(id) > 0.24) continue;   // T-4573: was .15
      const q = at(b.pts, b.cum, s), off = side * (WALK_OUT - 0.25);
      const e = q.e + off * q.v, n = q.n - off * q.u;
      if (!clearWalk(e, n)) continue;
      // Facing along the walk or out to the street.
      const face = hash(id + 'f');
      const yaw = face < 0.5 ? Math.atan2(-side * q.v, side * q.u) * 180 / Math.PI : Math.atan2(q.u * (face < 0.75 ? 1 : -1), q.v * (face < 0.75 ? 1 : -1)) * 180 / Math.PI;
      records.push({ id, role: 'visitor', action: 'look', site: b.p.name, sex: hash(id + 's') < 0.55 ? 'f' : 'm', child: hash(id + 'c') < 0.08, e, n, yaw });
      kinds.set(id, 'shop');
    }
  }

  // ---- waiting for the streetcar at the corners of the lines
  for (const l of traffic?.lines ?? []) {
    const pts = l.pts, cum = measure(pts);
    for (const [ji, j] of joins.entries()) {
      let bs = 0, bd = Infinity;
      for (let i = 0; i < pts.length; i++) { const dd = hyp(pts[i][0] - j.e, pts[i][1] - j.n); if (dd < bd) { bd = dd; bs = cum[i]; } }
      if (bd > 6) continue;
      for (const side of [-1, 1]) {
        // On the walk at the near side of the corner, for the car going that side's way.
        const s = bs - side * 12;
        if (s < 5 || s > cum[cum.length - 1] - 5) continue;
        const q = at(pts, cum, s), off = side * (WALK_IN + 0.5);
        const r = hash(`${l.id}${ji}${side}`);
        if (r > 0.8) continue;
        const count = 1 + Math.floor(r * 4.2);
        for (let k = 0; k < count; k++) {
          const id = `stop-${l.id}-${ji}-${side > 0 ? 'r' : 'l'}-${k}`;
          const along = (k - (count - 1) / 2) * 0.9;
          const e = q.e + off * q.v + along * q.u, n = q.n - off * q.u + along * q.v;
          if (!clearWalk(e, n)) continue;
          // Looking up the street for the car.
          const yaw = Math.atan2(-side * q.u, -side * q.v) * 180 / Math.PI;
          records.push({ id, role: 'visitor', action: 'look', site: l.label, sex: hash(id + 's') < 0.5 ? 'f' : 'm', child: hash(id + 'c') < 0.06, e, n, yaw });
          kinds.set(id, 'stop');
        }
      }
    }
  }

  // ---- in front of the houses: on the steps and the walk up to the door
  const streetCells = new Map(), C = 30;
  for (const p of pieces) if (!SHOPPING.has(p.name)) for (const q of p.line.pts) {
    const k = Math.floor(q[0] / C) + ',' + Math.floor(q[1] / C);
    if (!streetCells.has(k)) streetCells.set(k, []);
    streetCells.get(k).push([q[0], q[1], p]);
  }
  for (const [fi, f] of prints.entries()) {
    const id = `porch-${fi}`;
    if (hash(id) > 0.36) continue;   // T-4573: was .26
    const ce = f.pts.reduce((a, q) => a + q[0], 0) / f.pts.length, cn = f.pts.reduce((a, q) => a + q[1], 0) / f.pts.length;
    // The nearest street point to the house.
    let best = null, bd = Infinity;
    const cx = Math.floor(ce / C), cy = Math.floor(cn / C);
    for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (const s of streetCells.get(x + ',' + y) ?? []) {
      const d = hyp(s[0] - ce, s[1] - cn); if (d < bd) { bd = d; best = s; }
    }
    if (!best || bd > 34) continue;
    // From the street toward the house: the front is where that line enters the footprint.
    const ux = (ce - best[0]) / bd, uy = (cn - best[1]) / bd;
    let front = null;
    for (let t = WALK_OUT + 0.5; t < bd; t += 0.5) { if (built(best[0] + ux * t, best[1] + uy * t)) { front = t; break; } }
    if (front === null || front > WALK_OUT + 9 || front < WALK_OUT + 1.6) continue;
    const t = front - 0.9, e = best[0] + ux * t, n = best[1] + uy * t;
    const yaw = Math.atan2(-ux, -uy) * 180 / Math.PI;   // facing the street
    const two = hash(id + '2') < 0.45;
    records.push({ id, role: 'visitor', action: 'look', site: best[2].name, sex: hash(id + 's') < 0.55 ? 'f' : 'm', child: hash(id + 'c') < 0.15, e, n, yaw });
    kinds.set(id, 'porch');
    if (two) {
      const id2 = id + 'b', side = 0.8;
      records.push({ id: id2, role: 'visitor', action: 'look', site: best[2].name, sex: hash(id2 + 's') < 0.5 ? 'f' : 'm', child: hash(id2 + 'c') < 0.3, e: e - uy * side, n: n + ux * side, yaw: yaw + 35 });
      kinds.set(id2, 'porch');
    }
  }

  // ---- T-4636: at the landmarks' doors
  const put = (id, site, e, n, yaw, sex, child = false) => {
    records.push({ id, role: 'visitor', action: 'look', site, sex, child, e: +e.toFixed(2), n: +n.toFixed(2), yaw });
    kinds.set(id, 'door');
  };
  const walk = (id, site, path, k) => {
    const yaw = Math.atan2(path[1][0] - path[0][0], path[1][1] - path[0][1]) * 180 / Math.PI;
    records.push({ id, role: 'visitor', action: 'walk', site, sex: hash(id + 's') < 0.5 ? 'f' : 'm', child: false, e: path[0][0], n: path[0][1], yaw,
      path: path.map(([e, n]) => [+e.toFixed(2), +n.toFixed(2)]), phase: k, speed: 1 + hash(id + 'v') * 0.3 });
    kinds.set(id, 'door');
  };
  // Clear of every wall by `r` metres, all round.
  const roomy = (e, n, r) => !built(e, n) && [0, 1, 2, 3, 4, 5, 6, 7].every((k) => !built(e + r * Math.cos(k * Math.PI / 4), n + r * Math.sin(k * Math.PI / 4)));
  const wayClear = (path) => {
    for (let i = 1; i < path.length; i++) for (let k = 0; k <= 8; k++) {
      const f = k / 8; if (!roomy(path[i - 1][0] + (path[i][0] - path[i - 1][0]) * f, path[i - 1][1] + (path[i][1] - path[i - 1][1]) * f, 0.5)) return false;
    }
    return true;
  };
  const doorTaken = [];
  // On the kerb side of the walk or beyond it, never in the roadway.
  const inRoad = (e, n) => pieces.some((p) => p.line.pts.some((q) => hyp(q[0] - e, q[1] - n) < 5.6));
  const free = (e, n, r = 1.5) => doorTaken.every(([x, y]) => hyp(x - e, y - n) > r);
  // The nearest point of a public street, and which side of it the door is on.
  const streetAt = (e, n) => {
    let best = null, bd = 40;
    for (const p of pieces) p.line.pts.forEach((q, i) => { const d = hyp(q[0] - e, q[1] - n); if (d < bd) { bd = d; best = { p, s: p.line.cum[i] }; } });
    if (!best) return null;
    const q = at(best.p.line.pts, best.p.line.cum, best.s);
    return { ...best, side: (e - q.e) * q.v - (n - q.n) * q.u > 0 ? 1 : -1 };
  };
  const walkPoint = (st, s, side, off) => {
    const q = at(st.p.line.pts, st.p.line.cum, Math.max(2, Math.min(st.p.line.length - 2, s)));
    let e = q.e + side * off * q.v, n = q.n - side * off * q.u;
    if (plattedAt(e, n)) { e += side * PLAT_SHIFT_M * q.v; n -= side * PLAT_SHIFT_M * q.u; }
    return [e, n];
  };
  for (const d of LANDMARK_DOORS) {
    const [ox, on] = d.out, along = [on, -ox], P = (a, o) => [d.e + along[0] * a + ox * o, d.n + along[1] * a + on * o];
    const st = d.yard ? null : streetAt(d.e, d.n);
    // Callers: along the walk, up to the door, and back again.
    for (let k = 0; st && k < d.callers; k++) {
      const id = `door-${d.id}-caller-${k}`, dir = k % 2 ? 1 : -1, off = WALK_IN + 0.35 + 0.3 * (k % 3), side = st.side;
      const lane = (k - (d.callers - 1) / 2) * 0.8;
      const path = [...[26 + 5 * k, 18, 10, 4].map((a) => walkPoint(st, st.s + dir * a, side, off)), P(lane, 3.2), P(lane, 1.4)];
      if (wayClear(path)) { walk(id, d.site, path, hash(id + 'p')); }
    }
    for (const [k, path] of (d.yard ?? []).entries()) for (let j = 0; j < 2; j++) {
      const id = `door-${d.id}-yard-${k}-${j}`;
      if (wayClear(path)) walk(id, d.site, path, (j + hash(id + 'p') * 0.6) / 2);
    }
    // Passers-by on both walks across the front.
    for (let k = 0; st && k < (d.by ?? 10); k++) {
      const id = `door-${d.id}-by-${k}`, side = k % 5 < 3 ? st.side : -st.side, off = WALK_IN + 0.15 + 0.6 * hash(id + 'o');
      const path = [];
      for (let a = -34; a <= 34; a += 6.8) path.push(walkPoint(st, st.s + a, side, off));
      if (k % 2) path.reverse();
      if (path.every(([e, n]) => !built(e, n))) walk(id, d.site, path, (k * 0.618 + 0.13) % 1);
    }
    // Parties of two to four before the front, and one or two looking up at it.
    let made = 0;
    for (let t = 0; made < d.parties && t < 160; t++) {
      const key = `door-${d.id}-${t}`, a = (hash(key + 'a') * 2 - 1) * d.spread, near0 = d.from ?? 2.1, o = near0 + hash(key + 'o') * Math.max(0.2, d.deep - near0);
      if (Math.abs(a) < 2.2 + 0.25 * d.callers && !d.yard) continue;   // the way to the door stays open
      const [e, n] = P(a, o);
      if (!roomy(e, n, d.gap ?? 1.1) || !free(e, n, 2.6)) continue;
      const roll = hash(key + 'z'), turn = hash(key + 't') * 6.283, size = made % 3 === 2 ? 1 : roll < 0.45 ? 2 : roll < 0.85 ? 3 : 4, rho = size === 1 ? 0 : size === 4 ? 0.72 : 0.6;
      const spot = (k) => { const g = turn + k * 2 * Math.PI / size; return [e + rho * Math.cos(g), n + rho * Math.sin(g)]; };
      if (Array.from({ length: size }, (_, k) => spot(k)).some(([x, y]) => inRoad(x, y))) continue;
      for (let k = 0; k < size; k++) {
        const [x, y] = spot(k);
        const yaw = size === 1 ? Math.atan2(-ox, -on) * 180 / Math.PI + (roll - 0.5) * 50 : Math.atan2(e - x, n - y) * 180 / Math.PI;
        put(`${key}-${k}`, d.site, x, y, yaw, d.men || (k + made) % 2 ? 'm' : 'f', !d.men && size > 2 && k === 2 && roll > 0.6);
      }
      doorTaken.push([e, n]); made++;
    }
  }
  for (let k = 0; k < MONUMENT.people; k++) {
    // In ones and twos round the drum, looking up at the bronzes.
    const id = `door-${MONUMENT.id}-${k}`, g = (Math.floor(k / 2) * 2.4 + (k % 2) * 0.19 + 0.35) % 6.283, r = MONUMENT.ring[0] + (MONUMENT.ring[1] - MONUMENT.ring[0]) * hash(`m${Math.floor(k / 2)}`);
    const e = MONUMENT.e + r * Math.cos(g), n = MONUMENT.n + r * Math.sin(g);
    if (!built(e, n)) put(id, MONUMENT.site, e, n, Math.atan2(MONUMENT.e - e, MONUMENT.n - n) * 180 / Math.PI, k % 3 ? 'm' : 'f', k === 5);
  }

  // ---- dressed by the fair's 1933 clothing, with the area's looks
  const base = createFairPeople1933(hour, records);
  const people = base.people.map((row) => {
    const r = row.record;
    const looks = looksAt(r.n, hash(r.id + 'race'), hash(r.id + 'look'));
    return { ...row, person: 'city1933-' + r.id, looks, kind: row.path ? 'stroll' : undefined, cityKind: kinds.get(r.id) ?? 'walk' };
  });
  const near = (p, v) => {
    if (!p.path) return hyp(v.e - p.at.e, v.n - p.at.n);
    const [x0, y0, x1, y1] = p.box;
    const dx = Math.max(x0 - v.e, 0, v.e - x1), dy = Math.max(y0 - v.n, 0, v.n - y1);
    return hyp(dx, dy);
  };
  const census = () => {
    const c = { total: people.length };
    for (const p of people) c[p.cityKind] = (c[p.cityKind] ?? 0) + 1;
    const share = { near_south: [0, 0], douglas: [0, 0] };
    for (const p of people) {
      const area = p.record.n > N_26TH ? 'near_south' : 'douglas';
      share[area][0]++;
      if (['tan', 'brown', 'copper', 'deep_brown'].includes(p.looks.complexion.drawn)) share[area][1]++;
    }
    c.blackShare = Object.fromEntries(Object.entries(share).map(([k, [n, b]]) => [k, n ? +(b / n).toFixed(3) : null]));
    return c;
  };
  return {
    assetIds: base.assetIds,
    people,
    census,
    outdoors(v, within, limit) {
      const h = hour?.() ?? 9.25, minutes = Math.round(h * 60) % 1440;
      const found = [];
      for (const p of people) {
        if (p.box && (p.box[0] - v.e > within || v.e - p.box[2] > within || p.box[1] - v.n > within || v.n - p.box[3] > within)) continue;
        // Who is out at this hour: the same people each day (a companion with the one they walk with).
        if (hash((p.record.companion ?? p.record.id) + 'out') > outAt(p.cityKind, h)) continue;
        const d = near(p, v);
        if (d <= within) found.push({ ...p, d, minute: minutes });
      }
      return found.sort((a, b) => a.d - b.d).slice(0, limit);
    },
  };
}
