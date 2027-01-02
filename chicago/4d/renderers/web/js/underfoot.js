// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * underfoot.js — T-4956: what a boot or a wheel is on at a point, for the sound of it.
 *
 * One word a place, read from the records the ground is drawn from: the room, the tunnel, the deck
 * (walker.js deckAt), 1871's floors and street rows, 1904's street grid, the fairs' paved walks, the
 * mapped streets, the worn ground and the plant zones. Then the season's snow and the rain's wet over
 * it. Pure, asked once a step and a few times a second for the nearest teams: the rows near the
 * visitor are kept from one question to the next, and nothing is built until somebody walks.
 */
import { pavingData } from './paving-data.js';

/** How much of the drawn snow lies on each ground (a swept or trodden way keeps less). */
export const SNOW_KEEP = Object.freeze({ grass: 1, mud: .8, earth: .6, plank: .5, stone: .3, boards: 0 });
export const SNOW_UNDER = .3, WET_MUD = .35;
/** 1871's floors above the road's 3.23 m are its plank crossings, walks, quays and bridges. */
const ROAD_TOP_1871 = 3.235;
const MARSH = /^z0[34]_/, SHORE = /^z08_/, WOOD = /^z0[56]_/;
const PLANKED = /platform|pier|wharf|dock|gangway|float|deck|bridge|veranda|balloon|ice-railway|rail|launchway|landing|trestle|waiting/;
const TURFED = /:lawn$/;

const inRing = (ring, e, n) => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a[1] > n) !== (b[1] > n) && e < (b[0] - a[0]) * (n - a[1]) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
};

/** Rows with a box, the ones within REACH of the last question kept: a town's ten thousand street rows
 *  are read again only when the visitor has gone MOVE metres. */
function nearList(rows, boxOf) {
  const REACH = 60, MOVE = 40;
  let all = null, near = [], e0 = NaN, n0 = NaN;
  return (e, n) => {
    all ??= rows().map(row => ({ row, box: boxOf(row) }));
    if (!(Math.hypot(e - e0, n - n0) < MOVE)) {
      e0 = e; n0 = n; near = [];
      for (const r of all) if (e > r.box[0] - REACH && e < r.box[1] + REACH && n > r.box[2] - REACH && n < r.box[3] + REACH) near.push(r.row);
    }
    return near;
  };
}
const ringBox = ring => ring.reduce((b, [e, n]) => [Math.min(b[0], e), Math.max(b[1], e), Math.min(b[2], n), Math.max(b[3], n)], [Infinity, -Infinity, Infinity, -Infinity]);
const lineBox = ({ a, b, half }) => [Math.min(a[0], b[0]) - half, Math.max(a[0], b[0]) + half, Math.min(a[1], b[1]) - half, Math.max(a[1], b[1]) + half];
const offLine = ({ a, b }, e, n) => {
  const x = b[0] - a[0], y = b[1] - a[1], t = Math.max(0, Math.min(1, ((e - a[0]) * x + (n - a[1]) * y) / (x * x + y * y || 1)));
  return Math.hypot(e - a[0] - t * x, n - a[1] - t * y);
};

/** 1904's ways (street_grid): the carriageways, alleys, walks and grass strips, as rings. */
export function gridRings(grid, surfaces = null) {
  const out = [], add = (ring, surface, paving) => { if (ring?.length > 2) out.push({ ring, surface, paving }); };
  const word = m => (m === 'earth_and_cinders' ? 'earth' : 'stone');
  for (const c of grid?.carriageways ?? []) { const m = surfaces?.carriageways?.[c.id]?.material ?? 'asphalt'; add(c.polygon_local_m, word(m), m); }
  for (const a of grid?.alleys ?? []) { const m = surfaces?.alleys?.[a.id]?.material ?? 'earth_and_cinders'; add(a.polygon_local_m, word(m), m); }
  for (const f of grid?.faces ?? []) for (const [band, rings] of Object.entries(f.bands ?? {}))
    for (const ring of rings) add(ring, band === 'walk' || band === 'curb' ? 'stone' : 'grass', band);
  return out;
}

/** The fairs' paved walks (fair_walks), a triangle list filed on a grid a slice at a time, so a phone
 *  never stops for it. The edging is a brick's width and is left out. */
export function fairWalkFinder(layers, { slice = 4000, cell = 16 } = {}) {
  const queue = (layers ?? []).filter(l => l.finish !== 'edging'), done = [], cells = new Map();
  let layer = null, at = 0;
  const key = (i, j) => (i + 32768) * 65536 + j + 32768;
  function build() {
    if (!layer) {
      const next = queue.shift(); if (!next) return true;
      const { coords, indices } = pavingData(next);
      layer = { finish: next.finish, c: Int32Array.from(coords), t: Int32Array.from(indices) }; done.push(layer); at = 0;
      return false;
    }
    const { c, t } = layer, id = done.length - 1, end = Math.min(t.length, at + slice * 3);
    for (; at < end; at += 3) {
      const ax = c[2 * t[at]], ay = c[2 * t[at] + 1], bx = c[2 * t[at + 1]], by = c[2 * t[at + 1] + 1], dx = c[2 * t[at + 2]], dy = c[2 * t[at + 2] + 1];
      const w = 100 * cell, i1 = Math.floor(Math.max(ax, bx, dx) / w), j1 = Math.floor(Math.max(ay, by, dy) / w);
      for (let i = Math.floor(Math.min(ax, bx, dx) / w); i <= i1; i++) for (let j = Math.floor(Math.min(ay, by, dy) / w); j <= j1; j++) {
        const k = key(i, j), list = cells.get(k);
        if (list) list.push(at * 8 + id); else cells.set(k, [at * 8 + id]);
      }
    }
    if (at >= t.length) layer = null;
    return false;
  }
  const find = (e, n) => {
    let hit = null;
    const x = e * 100, y = n * 100;
    for (const v of cells.get(key(Math.floor(e / cell), Math.floor(n / cell))) ?? []) {
      const { finish, c, t } = done[v % 8], q = (v - v % 8) / 8;
      const ax = c[2 * t[q]], ay = c[2 * t[q] + 1], bx = c[2 * t[q + 1]], by = c[2 * t[q + 1] + 1], dx = c[2 * t[q + 2]], dy = c[2 * t[q + 2] + 1];
      const p = (bx - ax) * (y - ay) - (by - ay) * (x - ax), r = (dx - bx) * (y - by) - (dy - by) * (x - bx), s = (ax - dx) * (y - dy) - (ay - dy) * (x - dx);
      if ((p >= 0 && r >= 0 && s >= 0) || (p <= 0 && r <= 0 && s <= 0)) hit = finish; // the last laid is on top
    }
    return hit;
  };
  return { find, build, get ready() { return !layer && !queue.length; } };
}
const FAIR = { asphalt: 'stone', macadam: 'stone', gravel: 'earth', plank_ns: 'plank', plank_ew: 'plank', worn: 'earth',
  court: 'stone', terrace: 'stone', promenade: 'stone', path: 'earth' };

/**
 * @param {object} o
 * @param {string} o.year the scene
 * @param {(e:number, n:number, y?:number) => object|null} [o.deckAt] the deck there (walker.js)
 * @param {() => object} [o.context] the context city (context.js, city-context.js)
 * @param {object} [o.grid] @param {object} [o.surfaces] street-grid.js (1904)
 * @param {(e:number, n:number) => boolean} [o.worn] trodden ground (streets, yards, trails)
 * @param {(e:number, n:number) => string|null} [o.zoneAt] the plant zone
 * @param {() => object|null} [o.room] the room the visitor is in @param {() => object|null} [o.place] sound-walls.js's place
 * @param {() => number} [o.snow] @param {() => number} [o.wet] 0..1, as drawn
 * @returns {{at:Function, road:Function, tick:Function}} each answer is one object, used again by the next
 */
export function createUnderfoot({ year, deckAt = null, context = () => null, grid = null, surfaces = null, worn = null, zoneAt = null,
  room = () => null, place = () => null, snow = () => 0, wet = () => 0 } = {}) {
  const scene = String(year), out = { surface: 'earth', ground: 'earth', paving: null, why: '', wet: 0, snow: 0 };
  const say = (surface, why, paving = null) => { out.ground = surface; out.why = why; out.paving = paving; return true; };
  const rings = scene === '1904' && grid ? nearList(() => gridRings(grid, surfaces), r => ringBox(r.ring)) : null;
  const rows1871 = scene === '1871' ? nearList(() => (context()?.streetRows?.() ?? []).map(r => ({ a: r.a, b: r.b, half: r.width_m / 2, surface: r.surface })), lineBox) : null;
  const mapped = /^(1893|1933)/.test(scene);
  const lines = mapped ? nearList(() => {
    const doc = context()?.doc, f = doc?.fields ?? [], at = k => f.indexOf(k);
    return (doc?.batches ?? []).filter(b => b.map_street).flatMap(b => b.rows.map(r => ({ a: [r[at('e0')], r[at('n0')]], b: [r[at('e1')], r[at('n1')]], half: b.width_m / 2 })));
  }, lineBox) : null;
  let fair;
  const fairWalks = () => (fair === undefined && context()?.doc ? (fair = context().doc.fair_walks?.length ? fairWalkFinder(context().doc.fair_walks) : null) : fair);

  function indoors() {
    const r = room();
    if (r) return say(/stable|coach|cellar|basement|forge|boiler|engine/.test(r.kind ?? '') ? (scene === '1871' || scene === '1835' ? 'earth' : 'stone') : 'boards', `room:${r.kind ?? ''}`);
    const p = place();
    if (p?.kind === 'tunnel') return say('stone', 'tunnel');
    if (p?.kind === 'building') return say(scene === '1933' ? 'stone' : 'boards', `building:${p.id ?? ''}`);
    return false;
  }
  function decked(e, n, y) {
    const d = deckAt?.(e, n, y);
    if (!d) return false;
    const id = String(d.id ?? ''), what = `${d.kind ?? ''} ${id}`;
    if (TURFED.test(id)) return say('grass', `deck:${id}`);
    const planks = scene === '1933' ? /gangway|float|dock|boardwalk/.test(what) : scene === '1904' ? false
      : scene === '1893' ? PLANKED.test(what) : scene === '1893_downtown' ? /bridge|wharf|platform/.test(what) : !/flags|stone/.test(what);
    return say(planks ? 'plank' : 'stone', `deck:${id}`);
  }
  function street(e, n, y) {
    if (rows1871) {
      const floor = context()?.floorHeight?.(e, n, y);
      if (floor > ROAD_TOP_1871) {
        const flags = (context()?.flagFrontages ?? []).some(f => e >= f.e[0] - 2 && e <= f.e[1] + 2 && n >= f.n[0] - 2 && n <= f.n[1] + 2);
        return say(flags ? 'stone' : 'plank', 'walk', flags ? 'flags' : null);
      }
      let on = null; // the laid paving is drawn over the earth where two roadways cross
      for (const r of rows1871(e, n)) if (offLine(r, e, n) <= r.half && (!on || on.surface === 'dirt')) on = r;
      return on ? say(on.surface === 'dirt' ? 'earth' : 'stone', `street:${on.surface}`, on.surface) : false;
    }
    if (rings) {
      let on = null;
      for (const r of rings(e, n)) if (inRing(r.ring, e, n)) on = r;
      return on ? say(on.surface, `grid:${on.paving}`, on.paving) : false;
    }
    if (!mapped) return false;
    const walks = fairWalks();
    if (walks) { const f = walks.find(e, n); if (f) return say(FAIR[f] ?? 'stone', `walk:${f}`, f); }
    let d = Infinity;
    for (const r of lines(e, n)) d = Math.min(d, offLine(r, e, n) - r.half);
    if (d <= 0) return say('stone', 'street', 'asphalt');
    // The blocks' raised walks beside 1893's downtown and South Side streets.
    return scene === '1893_downtown' && d < 5 ? say('stone', 'walk', 'flags') : false;
  }
  function ground(e, n) {
    if (worn?.(e, n)) return say('earth', 'worn');
    const z = zoneAt?.(e, n) ?? '';
    if (MARSH.test(z)) return say('mud', z);
    if (SHORE.test(z) || WOOD.test(z)) return say('earth', z);
    return say(scene === '1871' || scene === '1893_downtown' ? 'earth' : 'grass', z || 'open');
  }
  function weather(sheltered) {
    out.snow = sheltered ? 0 : Math.max(0, Math.min(1, snow() || 0)); out.wet = sheltered ? 0 : Math.max(0, Math.min(1, wet() || 0));
    out.surface = out.snow * (SNOW_KEEP[out.ground] ?? 1) > SNOW_UNDER ? 'snow' : out.ground === 'earth' && out.wet > WET_MUD ? 'mud' : out.ground;
    return out;
  }
  return {
    /** Under the visitor at (e, n), standing at height `y`. */
    at(e, n, y) {
      if (indoors()) return weather(true);
      decked(e, n, y) || street(e, n, y) || ground(e, n);
      return weather(false);
    },
    /** Under a wheel at (e, n): the same, but out of doors whatever room the visitor is in. */
    road(e, n) { decked(e, n) || street(e, n) || ground(e, n); return weather(false); },
    /** A slice of the fair's walks filed, until they are (called while somebody is on foot). */
    tick() { const walks = mapped ? fairWalks() : null; if (walks && !walks.ready) { try { walks.build(); } catch { fair = null; } } },
  };
}

/** 1871's horse cars, omnibuses, hacks and private carriages as sources for transport-audio.js: nobody
 *  gave them a sound though their horses are drawn. Their harness is about two metres ahead of the
 *  middle and their speed is read from where they were, a few times a second. */
export function createCarSources({ rail, eye, now = () => performance.now(), reach_m = 52 }) {
  const seen = new Map(), kinds = new Map();
  let list = [], at = -Infinity;
  return () => {
    const t = now();
    if (t - at < 200 && t >= at) return list;
    at = t; list = [];
    const r = rail(), c = eye();
    if (!r?.bodies || !c) { seen.clear(); return list; }
    let sorted = false;
    for (const b of r.bodies()) {
      if (!(Math.hypot(b.e - c.x, b.n + c.z) < reach_m)) { seen.delete(b.id); continue; }
      const was = seen.get(b.id), dt = was ? (t - was.t) / 1000 : 0;
      const de = was ? b.e - was.e : 0, dn = was ? b.n - was.n : 0, d = Math.hypot(de, dn), speed = dt > 0 && dt < 2 && d < 15 * dt + .5 ? d / dt : 0;
      seen.set(b.id, { e: b.e, n: b.n, t });
      if (!(speed > .2)) continue;
      // A hack or a carriage is not one the visitor boards, so it is not in `boardable`.
      if (!kinds.has(b.id) && !sorted) { sorted = true; for (const q of r.boardable?.(c.x, -c.z, reach_m + 20) ?? []) kinds.set(q.id, q.kind); }
      if (!kinds.has(b.id)) kinds.set(b.id, 'carriage');
      const kind = kinds.get(b.id), y = c.y - 1, x = b.e, z = -b.n;
      list.push({ id: b.id, scene: '1871', kind, moving: true, speed, level: kind === 'carriage' ? .7 : 1,
        anchors: { harness: { x: x + 2 * de / d, y, z: z - 2 * dn / d }, wagon: { x, y, z } } });
    }
    return list;
  };
}

/** What footsteps.js and transport-audio.js ask of the scene, from main.js: where the visitor stands,
 *  whether they are on their feet, and what is underfoot there or anywhere near. */
export function createFooting({ underfoot, walker, riding = () => false }) {
  const s = walker.state;
  const footing = { afoot: false, e: NaN, n: NaN, y: 0,
    under: (e, n, y) => underfoot.at(e, n, y), underOther: (e, n) => underfoot.road(e, n), road: (e, n) => underfoot.road(e, n),
    read(carried) {
      footing.e = s.e; footing.n = s.n; footing.y = s.groundY;
      footing.afoot = !carried && !s.flying && !(s.altitude > .05) && !riding();
      if (footing.afoot) underfoot.tick();
      return footing;
    } };
  return footing;
}
