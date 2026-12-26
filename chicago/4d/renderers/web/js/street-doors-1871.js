// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * street-doors-1871.js — the doors the 1871 street crowds come out of and go in at (T-3553).
 *
 * The owner, 2026-12-25, on the river front at LaSalle and South Water streets: "i can stand here
 * and people in my view generate spawn in front of my eyes like fade in from nowehere". The
 * crowds' walkers (town-crowd-1871.js, fire-crowd.js) begin and end each stretch a step inside "the
 * building line" on their right, dissolving there behind the wall. But that line was only the back
 * edge of the walk: on the river side of South Water Street, at a cross street, along a park, a
 * yard or a burnt block there is no wall on it, and they dissolved in and out on the open ground.
 *
 * Here a stretch's end is a real one. `along` lists the buildings' own front doors on one side of a
 * street, from the city as it stands (city-context.js footprintsNear: a context building's door
 * where its front draws it, the middle bay; a landmark's or a placed structure's face where it
 * meets the walk), and `end` picks one for a walker: near where their stretch would end, on their
 * own side, else across the street. With none in reach there is no end to go in at (null), and the
 * crowd that asked walks them round without one (`circuit`).
 *
 * Pure: no three.js, no DOM. World: local east/north metres; `s` metres along a chain
 * (fire-crowd.js streetChains); `side` 1 its right, -1 its left.
 */

/** A building's face is looked for this far behind the walk (m): a house stands back in its yard. */
export const SET_BACK_M = 9;
/** Along the street, the faces are read every STEP_M, a BIN_M piece at a time, once. */
export const STEP_M = 2;
export const BIN_M = 48;
/** A long building's ways in are no nearer one another than this (m). */
export const WAY_M = 12;
/**
 * How far inside its face a door's walker comes from and goes to (m), and the last of it, over which
 * they dissolve (`ends_m`): a shop's door stands back in a bay of its front, so the fade is behind
 * the leaf, and they are whole in the doorway.
 */
export const DEPTH_M = 2.2;
export const DOOR_FADE_M = 0.6;
/** A front turned further than this from the street (cosine) is not on it: a corner house's side. */
const FACING = 0.85;

/** Whether (e, n) is in the polygon `pts`. */
function inPoly(e, n, pts) {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > n) !== (yj > n) && e < ((xj - xi) * (n - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** Whether (e, n) is in a footprint: a context building's box (city-footprints-1871.js) or a polygon. */
export function within(r, e, n) {
  if (r.t && Number.isFinite(r.cos)) {
    const x = e - r.e, y = n - r.n;
    return Math.abs(x * r.cos + y * r.sin) < r.w / 2 && Math.abs(-x * r.sin + y * r.cos) < r.d / 2;
  }
  if (!Array.isArray(r.pts) || r.pts.length < 3) return false;
  const b = boxOf(r.pts);
  return e >= b[0] && e <= b[2] && n >= b[1] && n <= b[3] && inPoly(e, n, r.pts);
}

const boxes = new WeakMap();
/** [e0, n0, e1, n1] about `pts`, worked out once. */
function boxOf(pts) {
  let b = boxes.get(pts);
  if (!b) {
    b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [e, n] of pts) { b[0] = Math.min(b[0], e); b[1] = Math.min(b[1], n); b[2] = Math.max(b[2], e); b[3] = Math.max(b[3], n); }
    boxes.set(pts, b);
  }
  return b;
}

/**
 * A context building's front door: the middle bay of its front (city-fronts.js shopDoorOf and the
 * houses' fronts, interiors/lib/exterior.mjs), `at` on its face and `out` the way it looks.
 */
export function frontDoor(r) {
  const bays = r.t?.front_bays > 0 ? r.t.front_bays : Math.max(1, Math.round(r.w / 2.9));
  const x = -r.w / 2 + (Math.floor(bays / 2) + 0.5) * (r.w / bays);
  const out = [-r.sin, r.cos];
  return { at: [r.e + r.cos * x + out[0] * (r.d / 2), r.n + r.sin * x + out[1] * (r.d / 2)], out };
}

/**
 * @param {object} o
 * @param {(e: number, n: number) => Array} o.near   the footprints about a place (city-context.js footprintsNear)
 * @param {Array} [o.placed]                         the scene's own structures' footprints ([{ id, pts }])
 * @param {Function} o.along                         fire-crowd.js alongChain
 */
export function createStreetDoors({ near = () => [], placed = [], along } = {}) {
  const bins = new WeakMap(), streets = new Map();   // chain, or its street and place -> Map(bin * 2 + (side > 0)) -> doors
  const own = (placed ?? []).filter((f) => !f.ground && f.pts?.length >= 3).map((f) => {
    const [e0, n0, e1, n1] = boxOf(f.pts);
    return { f, e0, n0, e1, n1 };
  });
  /** The footprints standing within reach of a piece of street: read once a piece, both its sides. */
  let about = { c: null, bin: -1, rows: [] };
  function rowsBy(c, bin) {
    if (about.c === c && about.bin === bin) return about.rows;
    const a = bin * BIN_M, b = Math.min(c.len, a + BIN_M), R = c.width / 2 + (c.walk || 0) + SET_BACK_M + 4;
    const rows = new Set(), cells = new Set();
    for (let s = a; ; s = Math.min(b, s + BIN_M / 3)) {
      const [e, n, de, dn] = along(c, s);
      for (const t of [-R, 0, R]) {
        const x = e + dn * t, y = n - de * t, cell = `${Math.floor(x / 32)},${Math.floor(y / 32)}`;
        if (!cells.has(cell)) { cells.add(cell); for (const r of near(x, y)) rows.add(r); }
        for (const o of own) if (x > o.e0 - BIN_M && x < o.e1 + BIN_M && y > o.n0 - BIN_M && y < o.n1 + BIN_M) rows.add(o.f);
      }
      if (s >= b) break;
    }
    const [me, mn] = along(c, (a + b) / 2), reach = R + BIN_M;
    about = { c, bin, rows: [...rows].filter((r) => {
      if (r.isTree || r.viaductPost || r.t?.vegetation) return false;
      if (Number.isFinite(r.radius)) return Math.hypot(r.e - me, r.n - mn) < reach + r.radius;
      if (!(r.pts?.length >= 3)) return false;
      const [e0, n0, e1, n1] = boxOf(r.pts);
      return e0 < me + reach && e1 > me - reach && n0 < mn + reach && n1 > mn - reach;
    }) };
    return about.rows;
  }

  function read(c, bin, side) {
    let m = bins.get(c);
    if (!m) {
      // (One street's doors are read once, whichever crowd's chain of it asks.)
      const at = `${c.id}|${c.pts[0]}|${c.len}|${c.width}|${c.walk}`;
      m = streets.get(at);
      if (!m) streets.set(at, m = new Map());
      bins.set(c, m);
    }
    const key = bin * 2 + (side > 0 ? 1 : 0);
    let list = m.get(key);
    if (list) return list;
    m.set(key, list = []);
    const rows = rowsBy(c, bin);
    if (!rows.length) return list;
    const at = (e, n) => { for (const r of rows) if (within(r, e, n)) return r; return null; };
    const back = c.width / 2 + Math.max(0.5, c.walk || 0), a = bin * BIN_M, b = Math.min(c.len, a + BIN_M);
    const polys = [];
    for (const r of rows) {
      if (!r.t || !Number.isFinite(r.cos)) { polys.push(r); continue; }
      // A building of the city: its own front door, if it looks on this street from this side.
      const d = frontDoor(r);
      let s = (a + b) / 2, t = 0, on = false;
      for (let k = 0; k < 3; k++) {
        const [e, n, de, dn] = along(c, s), x = d.at[0] - e, y = d.at[1] - n;
        const ds = x * de + y * dn;
        t = (x * dn - y * de) * side;
        on = Math.abs(ds) < 0.5 && -(d.out[0] * dn - d.out[1] * de) * side >= FACING;
        s += ds;
        if (s < a - BIN_M || s > b + BIN_M) break;
      }
      if (!on || s < a || s >= b || t < back - 0.6 || t > back + SET_BACK_M) continue;
      // Nothing built between it and the walk.
      const [e, n, de, dn] = along(c, s);
      let hid = false;
      for (let u = back - 0.4; u < t - 0.5 && !hid; u += 1) hid = !!at(e + dn * side * u, n - de * side * u);
      // (Never out at the back of a shallow one.)
      const deep = Math.min(DEPTH_M, r.d * 0.7);
      if (!hid) list.push({ id: r.id, s, side, face: d.at, inn: [d.at[0] - d.out[0] * deep, d.at[1] - d.out[1] * deep] });
    }
    // A landmark or a structure: a way in on the face it shows the walk, one in WAY_M of it.
    // (Read from the walk out, so only where one of them is about.)
    if (polys.length) for (let s = a + STEP_M / 2, next = a; s < b; s += STEP_M) {
      if (s < next) continue;
      const [e, n, de, dn] = along(c, s), re = dn * side, rn = -de * side;
      const of = (t, x = 0) => polys.find((r) => within(r, e + re * t + de * x, n + rn * t + dn * x)) ?? null;
      let r = null, t = back - 0.6;
      for (; t <= back + SET_BACK_M; t += 0.4) if ((r = of(t))) break;
      if (!r) continue;
      while (t > 0 && of(t - 0.1) === r) t -= 0.1;
      if (of(t + DEPTH_M) !== r || of(t + DEPTH_M, 0.5) !== r || of(t + DEPTH_M, -0.5) !== r) continue;
      let hid = false;
      for (let u = back - 0.4; u < t && !hid; u += 1) hid = !!at(e + re * u, n + rn * u);
      if (hid) continue;
      next = s + WAY_M;
      list.push({ id: `${r.id}:${Math.round(s)}`, s, side, face: [e + re * t, n + rn * t], inn: [e + re * (t + DEPTH_M), n + rn * (t + DEPTH_M)] });
    }
    return list;
  }

  /** The doors on `side` of chain `c` between `a` and `b` metres along it. */
  function list(c, side, a, b) {
    const out = [];
    for (let k = Math.max(0, Math.floor(a / BIN_M)); k <= Math.floor(Math.min(c.len, b) / BIN_M); k++) {
      for (const d of read(c, k, side)) if (d.s >= a && d.s <= b) out.push(d);
    }
    return out;
  }

  /**
   * The door for one whose stretch would end `s` along `c`: within `reach` of it and in [lo, hi],
   * the nearest first, their own `side` before the other side of the street (OVER_M further, as the
   * walk across is), a little dealt about (`deal(door)`, 0..1) so a block's people use its doors,
   * the first that `ok(door)` allows. Null with none.
   */
  function pick(c, s, side, { reach = REACH_M, lo = 0, hi = c.len, deal = () => 0, ok = () => true } = {}) {
    const a = Math.max(lo, s - reach), b = Math.min(hi, s + reach), all = [];
    if (!(b > a)) return null;
    for (const x of [side, -side]) for (const d of list(c, x, a, b)) all.push({ d, cost: Math.abs(d.s - s) + (x === side ? 0 : OVER_M) + deal(d) * DEAL_M });
    all.sort((x, y) => x.cost - y.cost);
    for (const x of all) if (ok(x.d)) return x.d;
    return null;
  }

  return { list, pick };
}
/** How far along the street from where a stretch would end a door is looked for (m). */
export const REACH_M = 80;
/** A door across the street counts as this much further off (m). */
export const OVER_M = 30;
/** How far (m) the deal moves a door in the order. */
export const DEAL_M = 14;
/** A stretch is no shorter than this along its street (m). */
export const LEAST_M = 40;

/**
 * A walker's way along `c` from about `s0` to about `s1`, on the walk on their right, with ends that
 * are doors. Three ways, the first that the street allows:
 *   - out of a door, along, and in at another: `{ path, lane, housed: true }`;
 *   - one end only by a door (the other at a park, the lake, open ground): out of it, along, over
 *     the street and back along the other walk, and in again: `housed` too;
 *   - no door at either end: round, up one walk and down the other, for as long as they are drawn:
 *     `{ path, lane, circuit: true }`, a closed way with no end to come or go at.
 * `lane(a, b)` gives the walk's points from a to b (either way), on the right of the way walked, and
 * `spot(s, dir)` the place on it at s, walking dir (1 up the chain, -1 down it);
 * `open(p, q)` whether a body may walk straight from p to q (posts, a railway); `ok(door)` whether a
 * door may be used; `free(a, b)` whether the street may be walked between a and b metres along.
 * Null where nothing can be laid.
 */
export function layWay(doors, c, s0, s1, { lane, spot, open = () => true, ok = () => true, free = () => true, deal = () => 0, least = LEAST_M } = {}) {
  const dir = s1 >= s0 ? 1 : -1;
  const start = doors.pick(c, s0, dir, { deal, lo: dir > 0 ? 0 : s1 + least, hi: dir > 0 ? s1 - least : c.len,
    ok: (d) => ok(d) && free(d.s, s0) && open(d.face, spot(d.s, dir)) });
  const a = start ? start.s : s0;
  const end = doors.pick(c, s1, dir, { deal, lo: dir > 0 ? a + least : 0, hi: dir > 0 ? c.len : a - least,
    ok: (d) => d.id !== start?.id && ok(d) && free(s1, d.s) && open(spot(d.s, dir), d.face) });
  if (start && end) {
    const way = lane(start.s, end.s);
    return { path: [start.inn, start.face, ...way, end.face, end.inn], lane: way, housed: true };
  }
  // Where the walk across the street is clear, near `s` and inward of it.
  const over = (s, inward) => {
    for (let k = 0; k <= 8; k += 1) {
      const x = s + inward * k;
      if (open(spot(x, -inward), spot(x, inward))) return x;
    }
    return null;
  };
  const home = start ?? end;
  if (home) {
    // Out from the one door toward the other end, across, and back.
    const far0 = start ? s1 : s0, out = far0 >= home.s ? 1 : -1;
    const far = over(far0, -out);
    if (far == null || Math.abs(far - home.s) < least) return null;
    // (Their own right on the way back is the other walk: a door there, or the one they came out of.)
    const back = doors.pick(c, home.s, -out, { deal, reach: REACH_M, lo: out > 0 ? 0 : far + least, hi: out > 0 ? far - least : c.len,
      ok: (d) => d.id !== home.id && ok(d) && free(d.s, home.s) && open(spot(d.s, -out), d.face) }) ?? home;
    if (!open(home.face, spot(home.s, out)) || !open(spot(back.s, -out), back.face)) return null;
    const there = lane(home.s, far), here = lane(far, back.s);
    return { path: [home.inn, home.face, ...there, ...here, back.face, back.inn], lane: there, housed: true };
  }
  const p = over(s0, dir), q = over(s1, -dir);
  if (p == null || q == null || Math.abs(q - p) < least) return null;
  const there = lane(p, q), here = lane(q, p);
  // Begun half way along a walk, so the way round closes on a straight.
  return { path: closed([...there, ...here]), lane: there, circuit: true };
}

/** The ring `pts` as a closed path begun half way along its first leg. */
function closed(pts) {
  const m = [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2];
  return [m, ...pts.slice(1), pts[0], m];
}
