// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * sound-walls.js — the town's sounds heard through the walls between (T-4037).
 *
 * The owner, 2026-12-06, from The Dark Mod's sound propagation: street, crowd, transport, work
 * and fire sounds are muffled, quieter and with their top taken off, by the walls between the
 * listener and the source when the visitor is inside a building or a source is behind one; an
 * open door or gate toward the source lets more through, and walking out brings them back
 * smoothly.
 *
 * The idea is The Dark Mod's (game/SndProp.cpp, github.com/stgatilov/darkmod_src, GPLv3 like
 * this file): a level is cut into AREAS joined by PORTALS, a sound reaches the listener's area
 * along the portals between, and a portal's door shut takes away most of what passes it. This is
 * our own much smaller version of that, written for this town, not a port of that file:
 *
 *   PLACES   the area the listener is in: a building they have walked into (Glessner's vestibule,
 *            the coach house), a fort's stockade, a covered tunnel under the street, a closed
 *            carriage's cab, or out of doors. A place has walls ({ gain, hz }: how much of a
 *            sound outside comes through them, and the top it keeps) and OPENINGS (its doors and
 *            gates, the tunnel's portals, the cab's door), each open from 0 to 1.
 *   PORTALS  an opening lets the sound through by how open it is, how near the listener stands to
 *            it (1 / (1 + (d / near)²)) and whether the source lies out beyond it (the opening's
 *            outward face toward the source). Through the walls and through the openings are
 *            mixed: the gain linearly, the top geometrically.
 *   BETWEEN  out of doors (or beyond the place's own walls), each building standing on the line
 *            from the listener to a source, below its roof, takes its share too; at most two are
 *            counted, and a source beyond `reach_m` is heard over the roofs.
 *
 * Cost: the place is found four times a second (`tick`, from the recorded-audio sync), its
 * share eased toward in or out over about a second; a source's walls are tested once a tick
 * per `cell_m` cell, at most `budget` fresh tests a tick, against buckets of the outlines along
 * the line. Nothing here runs per frame and nothing here touches the GPU.
 *
 * Every level is a listening choice, docs/LIBERTIES.md L-sound-walls-4037. Plain math, no
 * renderer: tools/test_sound_walls.mjs runs it in node.
 */
export const SOUND_WALLS = Object.freeze({
  clearHz: 20000,
  // Through a place's own walls, its openings shut.
  rooms: Object.freeze({
    building: Object.freeze({ gain: 0.2, hz: 480 }),
    enclosure: Object.freeze({ gain: 0.7, hz: 2600 }),
    tunnel: Object.freeze({ gain: 0.12, hz: 320 }),
    cab: Object.freeze({ gain: 0.5, hz: 1500 }),
  }),
  // How far into a place an opening reaches: at this distance it lets half its share through.
  openingReach: Object.freeze({ building: 4, enclosure: 9, tunnel: 12, cab: 2 }),
  // A structure standing between, the listener outside it.
  between: Object.freeze({
    building: Object.freeze({ gain: 0.45, hz: 1100 }),
    enclosure: Object.freeze({ gain: 0.8, hz: 3200 }),
  }),
  maxBetween: 2,
  reach_m: 250,
  cell_m: 3,
  budget: 16,
  bucket_m: 32,
  restamp_ms: 5000,
  ease: 0.45,
});
export const CLEAR = Object.freeze({ gain: 1, hz: SOUND_WALLS.clearHz });

const finite = Number.isFinite;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** What `walls` (an object, or a getter of one) lets through to a source at `at` ({ x, y, z },
 *  three's world; null for a sound with no place, a bed): { gain, hz }. Never throws. */
export function wallsHeard(walls, at = null) {
  try {
    const w = typeof walls === 'function' ? walls() : walls;
    const r = w?.heard?.(at);
    return r && finite(r.gain) && finite(r.hz) ? r : CLEAR;
  } catch { return CLEAR; }
}

/** Mix a place's walls with what its openings let through (`share` 0..1). */
export function mixMuffle(wall, share) {
  const s = clamp(share, 0, 1);
  return { gain: wall.gain + (1 - wall.gain) * s, hz: wall.hz * (SOUND_WALLS.clearHz / wall.hz) ** s };
}
/** Two muffles one after the other. */
export function combine(a, b) { return { gain: a.gain * b.gain, hz: Math.min(a.hz, b.hz) }; }
/** A muffle brought in by `k` (0: clear, 1: whole). */
export function towards(m, k) {
  const s = clamp(k, 0, 1);
  return { gain: 1 + (m.gain - 1) * s, hz: SOUND_WALLS.clearHz * (m.hz / SOUND_WALLS.clearHz) ** s };
}

export function inPolygon(e, n, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ei, ni] = pts[i], [ej, nj] = pts[j];
    if ((ni > n) !== (nj > n) && e < ((ej - ei) * (n - ni)) / (nj - ni) + ei) inside = !inside;
  }
  return inside;
}

/** Where the segment a→b ([e, n]) is inside the polygon: { t0, t1 } (0..1 along it), or null. */
export function segmentThrough(a, b, pts) {
  const ts = [];
  const de = b[0] - a[0], dn = b[1] - a[1];
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [pe, pn] = pts[j], qe = pts[i][0] - pe, qn = pts[i][1] - pn;
    const den = de * qn - dn * qe;
    if (Math.abs(den) < 1e-12) continue;
    const ae = pe - a[0], an = pn - a[1];
    const t = (ae * qn - an * qe) / den, u = (ae * dn - an * de) / den;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) ts.push(t);
  }
  if (inPolygon(a[0], a[1], pts)) ts.push(0);
  if (inPolygon(b[0], b[1], pts)) ts.push(1);
  if (ts.length < 2) return null;
  const t0 = Math.min(...ts), t1 = Math.max(...ts);
  return t1 - t0 > 1e-6 ? { t0, t1 } : null;
}

/** The outward face of `pts` nearest the point [e, n]: [ne, nn] (unit), or null. */
export function outwardNormal(pts, e, n) {
  let best = null, bd = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ae, an] = pts[j], [be, bn] = pts[i], de = be - ae, dn = bn - an, L2 = de * de + dn * dn;
    if (!(L2 > 0)) continue;
    const k = clamp(((e - ae) * de + (n - an) * dn) / L2, 0, 1);
    const d = Math.hypot(e - (ae + de * k), n - (an + dn * k));
    if (d < bd) { bd = d; best = { e: ae + de * k, n: an + dn * k, ue: dn / Math.sqrt(L2), un: -de / Math.sqrt(L2) }; }
  }
  if (!best) return null;
  // Of the face's two normals, the one whose step leaves the polygon.
  const out = !inPolygon(best.e + best.ue * 0.3, best.n + best.un * 0.3, pts);
  return out ? [best.ue, best.un] : [-best.ue, -best.un];
}

/** How much of a source at `src` ([e, n], or null for a bed) the place's openings let in to a
 *  listener at (e, n): 0..1, the openings adding as independent paths. */
export function portalShare(place, e, n, src = null) {
  let keep = 1;
  const near = place.near ?? SOUND_WALLS.openingReach[place.kind] ?? 4;
  for (const o of place.openings ?? []) {
    const open = clamp(o.open ?? 0, 0, 1);
    if (!(open > 0) || !finite(o.e) || !finite(o.n)) continue;
    const d = Math.hypot(e - o.e, n - o.n), reach = 1 / (1 + (d / near) ** 2);
    let face = 0.6;
    if (src && finite(o.ne) && finite(o.nn)) {
      const se = src[0] - o.e, sn = src[1] - o.n, L = Math.hypot(se, sn);
      face = L > 1e-6 ? clamp(0.3 + 0.7 * (se * o.ne + sn * o.nn) / L, 0.1, 1) : 1;
    }
    keep *= 1 - open * reach * face;
  }
  return 1 - keep;
}

/** How open an Interact door or gate (interact.js) is: its swing where it keeps one, else its
 *  state, eased by an opening or closing under way. */
export function openness(thing) {
  if (!thing) return 0;
  if (finite(thing.swing)) return clamp(thing.swing, 0, 1);
  const r = thing.running;
  if (r && finite(r.t)) return r.action?.id === 'close' ? 1 - r.t : r.action?.id === 'open' ? r.t : thing.state === 'open' ? 1 : 0;
  return thing.state === 'open' ? 1 : 0;
}

/**
 * The walls. Hooks, each read lazily and allowed to answer nothing:
 *   obstacles()   [{ id, pts: [[e, n], …], top, kind: 'building' | 'enclosure' }] — indexed here,
 *                 again when `stamp()` changes (looked at every `restamp_ms`)
 *   context()     the scene's context rows ({ pts, top }), indexed apart and again only when
 *                 `contextStamp()` changes: thousands of them, steady while the landmarks load
 *   near(e, n)    more outlines already indexed elsewhere (the 1871 city's own 64 m cells):
 *                 each { pts, top } or { pts, base, h }
 *   special(eye)  a place the scene knows the listener is in (a tunnel, a cab): { kind, id,
 *                 openings: [{ e, n, ne?, nn?, open }] } or null
 *   openings(id)  the doors and gates of structure `id`: [{ e, n, open }]
 *   groundAt(e, n) for an outline with no top of its own
 */
export function createSoundWalls({ obstacles = () => [], stamp = () => 0, context = () => [], contextStamp = () => 0,
  near = null, special = () => null,
  openings = () => [], groundAt = () => 0, now = () => Date.now() } = {}) {
  const B = SOUND_WALLS.bucket_m;
  let buckets = new Map(), built, stampedAt = -Infinity, rows = new Map(), rowsBuilt;
  let eye = null, place = null, last = null, inside = 0, spent = 0, tested = 0, ticks = 0;
  const cache = new Map();
  const topOf = (r) => finite(r.top) ? r.top : finite(r.base) && finite(r.h) ? r.base + r.h
    : (finite(groundAt(r.pts[0][0], r.pts[0][1])) ? groundAt(r.pts[0][0], r.pts[0][1]) : 0) + 10;

  function index(list) {
    const buckets = new Map();
    for (const o of list ?? []) {
      if (!Array.isArray(o?.pts) || o.pts.length < 3) continue;
      let e0 = Infinity, e1 = -Infinity, n0 = Infinity, n1 = -Infinity;
      for (const [e, n] of o.pts) { e0 = Math.min(e0, e); e1 = Math.max(e1, e); n0 = Math.min(n0, n); n1 = Math.max(n1, n); }
      if (![e0, e1, n0, n1].every(finite)) continue;
      const rec = { id: o.id ?? null, pts: o.pts, top: topOf(o), kind: o.kind === 'enclosure' ? 'enclosure' : 'building', sw: true, e0, e1, n0, n1 };
      for (let i = Math.floor(e0 / B); i <= Math.floor(e1 / B); i++) {
        for (let j = Math.floor(n0 / B); j <= Math.floor(n1 / B); j++) {
          const key = `${i},${j}`;
          let list = buckets.get(key);
          if (!list) buckets.set(key, list = []);
          list.push(rec);
        }
      }
    }
    return buckets;
  }
  function refresh() {
    const t = now();
    if (t - stampedAt < SOUND_WALLS.restamp_ms && built !== undefined) return;
    stampedAt = t;
    let s, c;
    try { s = stamp(); } catch { s = built; }
    try { c = contextStamp(); } catch { c = rowsBuilt; }
    if (s !== built) { built = s; try { buckets = index(obstacles()); } catch { buckets = new Map(); } }
    if (c !== rowsBuilt) { rowsBuilt = c; try { rows = index(context()); } catch { rows = new Map(); } }
  }
  /** Every outline near the segment a→b, once each. */
  function along(a, b) {
    const out = new Set();
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), steps = Math.max(1, Math.ceil(L / (B / 2)));
    const keys = new Set();
    for (let k = 0; k <= steps; k++) {
      const e = a[0] + ((b[0] - a[0]) * k) / steps, n = a[1] + ((b[1] - a[1]) * k) / steps;
      keys.add(`${Math.floor(e / B)},${Math.floor(n / B)}`);
    }
    for (const key of keys) {
      for (const r of buckets.get(key) ?? []) out.add(r);
      for (const r of rows.get(key) ?? []) out.add(r);
    }
    if (typeof near === 'function') {
      const s2 = Math.max(1, Math.ceil(L / 32));
      for (let k = 0; k <= s2; k++) {
        const e = a[0] + ((b[0] - a[0]) * k) / s2, n = a[1] + ((b[1] - a[1]) * k) / s2;
        for (const r of near(e, n) ?? []) if (Array.isArray(r?.pts) && r.pts.length >= 3) out.add(r);
      }
    }
    return out;
  }
  /** The building or enclosure the point stands in, under its roof (or its pickets' tops). */
  function containerAt(e, n, y) {
    let found = null;
    for (const r of along([e, n], [e, n])) {
      const top = r.sw ? r.top : topOf(r);
      if (y >= top + 0.3 || !inPolygon(e, n, r.pts)) continue;
      // A building inside a stockade is the place, not the stockade round it.
      if (!found || (found.kind === 'enclosure' && (r.sw ? r.kind : 'building') !== 'enclosure')) found = r.sw ? r : { id: r.id ?? null, pts: r.pts, top, kind: 'building' };
    }
    return found;
  }
  function placeOf(e, n, y) {
    let s = null;
    try { s = special({ e, n, y }); } catch { s = null; }
    if (s?.kind && SOUND_WALLS.rooms[s.kind]) {
      return { kind: s.kind, id: s.id ?? s.kind, pts: s.pts ?? null, top: s.top ?? Infinity,
        wall: SOUND_WALLS.rooms[s.kind], openings: (s.openings ?? []).filter((o) => finite(o.e) && finite(o.n)) };
    }
    const r = containerAt(e, n, y);
    if (!r) return null;
    let doors = [];
    try { doors = r.id ? openings(r.id) ?? [] : []; } catch { doors = []; }
    return { kind: r.kind, id: r.id, pts: r.pts, top: r.top, wall: SOUND_WALLS.rooms[r.kind],
      openings: doors.filter((o) => finite(o.e) && finite(o.n)).map((o) => {
        const nrm = outwardNormal(r.pts, o.e, o.n);
        return { e: o.e, n: o.n, open: o.open, ne: nrm?.[0], nn: nrm?.[1] };
      }) };
  }
  /** What stands between the listener and a source at [e, n, y]: one muffle, or CLEAR. */
  function between(se, sn, sy) {
    if (!eye) return CLEAR;
    const d = Math.hypot(se - eye.e, sn - eye.n);
    if (d < 0.5 || d > SOUND_WALLS.reach_m) return CLEAR;
    let m = CLEAR, count = 0;
    for (const r of along([eye.e, eye.n], [se, sn])) {
      if (place?.pts === r.pts || (place?.id && r.id === place.id)) continue;
      const hit = segmentThrough([eye.e, eye.n], [se, sn], r.pts);
      if (!hit) continue;
      const kind = r.sw ? r.kind : 'building', top = r.sw ? r.top : topOf(r);
      // The source's own building (a building alight is heard through its burning walls).
      if (hit.t1 >= 1 - 1e-9 && kind === 'building' && inPolygon(se, sn, r.pts)) continue;
      const tm = (hit.t0 + hit.t1) / 2, y = eye.y + (sy - eye.y) * tm;
      if (y >= top) continue;
      let w = SOUND_WALLS.between[kind];
      // A stockade round the source lets it out through its open gates toward the listener.
      if (kind === 'enclosure' && r.id && hit.t1 >= 1 - 1e-9) {
        let gates = [];
        try { gates = openings(r.id) ?? []; } catch { gates = []; }
        const room = { kind, openings: gates.map((o) => { const nrm = outwardNormal(r.pts, o.e, o.n); return { ...o, ne: nrm?.[0], nn: nrm?.[1] }; }) };
        w = mixMuffle(w, portalShare(room, se, sn, [eye.e, eye.n]));
      }
      m = combine(m, w);
      if (++count >= SOUND_WALLS.maxBetween) break;
    }
    return m;
  }
  function room(src) {
    const p = place ?? last;
    if (!p || !(inside > 0.005)) return CLEAR;
    // A source in the listener's own room is heard as it is.
    if (src && p.pts && inPolygon(src[0], src[1], p.pts) && src[2] < p.top) return CLEAR;
    return towards(mixMuffle(p.wall, portalShare(p, eye.e, eye.n, src)), inside);
  }
  const api = {
    /** The listener's place, found again (`position` three's world: x east, y up, z south). */
    tick(position) {
      if (!position || ![position.x, position.y, position.z].every(finite)) { eye = null; return api.state; }
      eye = { e: position.x, n: -position.z, y: position.y };
      refresh();
      const next = placeOf(eye.e, eye.n, eye.y);
      if (next) { place = next; last = next; } else place = null;
      inside += ((place ? 1 : 0) - inside) * SOUND_WALLS.ease;
      if (!place && inside < 0.005) { inside = 0; last = null; }
      if (place && inside > 0.995) inside = 1;
      cache.clear(); spent = 0; ticks++;
      return api.state;
    },
    /** What reaches the listener of a source at `at` ({ x, y, z }; null: a bed with no place). */
    heard(at = null) {
      if (!eye) return CLEAR;
      if (!at || ![at.x, at.y, at.z].every(finite)) return room(null);
      const se = at.x, sn = -at.z, sy = at.y, c = SOUND_WALLS.cell_m;
      const key = `${Math.floor(se / c)},${Math.floor(sn / c)},${Math.floor(sy / c)}`;
      const hit = cache.get(key);
      if (hit) return hit;
      const own = room([se, sn, sy]);
      // Past the tick's budget a source is heard through the room alone until the next tick.
      if (spent >= SOUND_WALLS.budget) return own;
      spent++; tested++;
      const out = combine(own, between(se, sn, sy));
      cache.set(key, out);
      return out;
    },
    get state() {
      const p = place ?? last;
      const bed = room(null);
      return { place: place ? { kind: place.kind, id: place.id, openings: place.openings.length,
        open: +place.openings.reduce((s, o) => s + clamp(o.open ?? 0, 0, 1), 0).toFixed(2) } : null,
      fading: !place && !!p, inside: +inside.toFixed(3), bed: { gain: +bed.gain.toFixed(3), hz: Math.round(bed.hz) },
      tests: spent, tested, ticks, buckets: buckets.size + rows.size };
    },
  };
  return api;
}
