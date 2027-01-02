// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * fair-throng-1893.js — the 1893 fair's crowd, sized to the day (T-4415).
 *
 * The owner, 2026-12-18: "Almost nobody is there. About 275 people are spread over the whole
 * fairground. My shots at the Grand Basin and the Midway show no one. The fair drew more than
 * 100,000 visits a day, and 330,542 on July 4." The 275 (fair-people-1893.js) are set pieces: posts
 * at the booths and short walks the earlier work chose. This is the rest of the day's crowd, a
 * source the shared crowd (crowd.js) draws as it draws any walker: a whole figure near the visitor
 * (crowd-walkers.js), the shared body of the dress in the middle distance, a card beyond.
 *
 * HOW MANY. fair-attendance-1893.js gives the people out of doors at the hour of the picked day
 * (paid admissions from the report, free ones in the season's share, the share inside the gates at
 * the hour and the share of those out of doors). They are dealt onto the fair's own paving
 * (data/context/1893.json fair_walks, the triangles fair-walks.js lays), more where the
 * photographs crowd them: the Court of Honor and Grand Basin, the Midway, the Wooded Island and the
 * Terminal plaza (DENSITY), fewer on the north lawns' walks and the stock grounds. Columbian Guards
 * stand at posts and walk rounds among them, in their light blue (fair-attendance GUARDS_OUT).
 *
 * WHAT A DEVICE DRAWS. Every one of them within RICH_M of the visitor is listed. Past it, one in
 * (RICH_M / d)^2 of them, picked by a fixed rank of their own, so the count stays inside the
 * crowd's caps (crowd.js CAPS, by detail) on a phone as on a computer while the far courts are
 * never empty; RICH_M is worked out at each read from the day's numbers about the visitor. A person
 * comes and goes from the listing only at distance, where crowd.js fades them in time; one the
 * visitor walks toward is never dropped (the share only rises as they come nearer).
 *
 * WHERE THEY WALK. Each visitor gets a clear stretch near their place, with room to bend, to and
 * fro (crowd.js returnPath), never off the paving, out of the fair's bounds, or through a lamp,
 * bench, kiosk, urn, flower bed or balustrade (fair_furnishings); where no stretch of WALK_MIN_M is
 * clear they stand, looking about. A party walks together (a shared phase and pace, side by side).
 * The stretch is worked out only for those listed, and kept.
 *
 * NO TWO ALIKE SIDE BY SIDE (T-4614; the owner's walkthrough audit, 2026-12-24: "crowd clones
 * stand side by side: identical men in bowlers, near-identical women in white blouses and
 * boaters"). Each was dealt a body, a face and a dress by their own key alone, from a wardrobe of a
 * few bodies, so of any three women together one pair wore the same white shirtwaist and sailor.
 * Now each is dealt looking at those already dealt within ALIKE_M of their place (and at their own
 * companion): what a glance takes in of them (`glance`: the body, and a woman's waist or jacket
 * and hat, a man's face and hat) is not a neighbour's; where it would be, they are dealt again,
 * another body or another key, up to ALIKE_TRIES times. Those who walk are compared at their
 * places, where they turn; two strangers passing may still be alike for a moment.
 *
 * Who they are, how many, where and how they move: reconstructed (liberty L-1893-fair-crowd). No
 * person here is anyone in particular; their dress is dealt from the shared wardrobe by their own
 * id (human-wear.js, human-wear-1893.js).
 */

import { VISITOR_SHARE, bow } from './fair-parties.js';
import { crowdAt, presenceAt, outdoorShare, GUARDS_OUT } from './fair-attendance-1893.js';
import { pavingData } from './paving-data.js';
import { dress1893 } from './human-wear-1893.js';
import { dealSuit } from './human-menswear.js';

/** Grid cell for the crowd's people (m), and for the paving and furniture tests (m). */
export const CELL_M = 40;
const FINE_M = 8;
/** Listed in full within this of the visitor at the least (m); the share past it is (r / d)^2. */
export const RICH_MIN_M = 18;
/** A walk's shortest and longest stretch (m); how far a step of the test along it goes (m). */
export const WALK_MIN_M = 9, WALK_MAX_M = 46;
const STEP_M = 0.9;
/** Clear of a furnishing by this much besides its own size (m): a body's half width and a little. */
export const CLEAR_M = 0.45;
/** The crowd's people outside this from the visitor are let go from memory (m). */
const KEEP_CELLS_M = 900;

/**
 * The fair's bounds: Jackson Park east of Stony Island Avenue, and the Midway Plaisance between its
 * fences. The paving west of Stony Island outside the Midway is Woodlawn's sidewalks (T-4408).
 */
export function insideFair(e, n) {
  if (e >= 4186) return true;
  return e >= 2552 && n <= -11030 && n >= -11182;
}

/**
 * How much busier than an ordinary walk a place is, read from the views (Official Views; the
 * assessment's shots): boxes of east/north metres with a weight, the first that holds a point.
 */
export const DENSITY = Object.freeze([
  // The Court of Honor and the Grand Basin's terraces, Administration plaza to the Peristyle.
  { id: 'court', box: [4680, -12160, 5320, -11760], w: 3.2 },
  // Terminal Station's plaza and the Administration Building's approaches.
  { id: 'terminal', box: [4300, -12120, 4680, -11940], w: 2.4 },
  // The Midway Plaisance.
  { id: 'midway', box: [2552, -11182, 4186, -11030], w: 3.0 },
  // The Wooded Island and the lagoon walks facing it.
  { id: 'island', box: [4380, -11560, 4700, -11180], w: 1.9 },
  // The north end: state and foreign buildings among lawns, quieter (the report's p. 247).
  { id: 'north', box: [4186, -11000, 5800, -10300], w: 0.6 },
  // The stock pavilions and the far south.
  { id: 'south', box: [4186, -12700, 5800, -12380], w: 0.45 },
]);
export function densityAt(e, n) {
  for (const z of DENSITY) if (e >= z.box[0] && e <= z.box[2] && n >= z.box[1] && n <= z.box[3]) return z.w;
  return 1;
}
const MAX_DENSITY = Math.max(1, ...DENSITY.map((z) => z.w));
/** The paving's finishes weighed as walked: the narrow border less than the open courts. */
// The walks' finishes (fair_walks.py SURFACES_1893): asphalt courts and terraces, macadam
// promenades and Midway, gravel paths, plank sidewalks outside the fence, worn earth at cut
// corners and in the Woodlawn lanes, brick gutters. (The older names stay for older docs.)
const FINISH_W = Object.freeze({ edging: 0.35, asphalt: 1, macadam: 1, gravel: 0.85, plank_ns: 0.6, plank_ew: 0.6, worn: 0.3,
  court: 1, terrace: 1, promenade: 1, path: 0.85 });

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15;
  return h >>> 0;
}
/** A small seeded stream of numbers in [0, 1). */
function stream(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

/** The paving's triangles from fair_walks ({ finish, en_cm, triangles } or packed), indexed by a fine grid. */
export function pavingOf(walks, crossings = []) {
  const tris = [];
  // T-4430 (Kevin, 2026-12-19, the phone's empty bridge at the head of the Grand Basin): the
  // bridges' carriageways (fair-crossings-1893.js, island-crossings-1893.js, {a, b, width}) are
  // walks too, people on their decks as on the paving
  for (const { a, b, width: full } of crossings ?? []) {
    // inside the balustrades: a parapet and its lamps take 0.8 m each side
    const width = full - 1.6;
    if (!(width > 0) || ![...a, ...b].every(Number.isFinite)) continue;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!(L > 0)) continue;
    const re = (b[1] - a[1]) / L * width / 2, rn = -(b[0] - a[0]) / L * width / 2;
    const q = [[a[0] + re, a[1] + rn], [b[0] + re, b[1] + rn], [b[0] - re, b[1] - rn], [a[0] - re, a[1] - rn]];
    for (const [i, j, k] of [[0, 1, 2], [0, 2, 3]]) {
      const t = [...q[i], ...q[j], ...q[k]];
      tris.push({ t, w: 1, area: L * width / 2, finish: 'bridge' });
    }
  }
  for (const walk of walks ?? []) {
    // The repository's plain lists or the published site's packed deltas (paving-data.js).
    let xs, idx;
    try { ({ coords: xs, indices: idx } = pavingData(walk)); } catch { continue; }
    const w = FINISH_W[walk.finish] ?? 1;
    for (let k = 0; k + 2 < idx.length; k += 3) {
      const a = idx[k] * 2, b = idx[k + 1] * 2, c = idx[k + 2] * 2;
      const t = [xs[a] / 100, xs[a + 1] / 100, xs[b] / 100, xs[b + 1] / 100, xs[c] / 100, xs[c + 1] / 100];
      if (!t.every(Number.isFinite)) continue;
      const area = Math.abs((t[2] - t[0]) * (t[5] - t[1]) - (t[4] - t[0]) * (t[3] - t[1])) / 2;
      if (area < 1e-4) continue;
      tris.push({ t, w, area, finish: walk.finish });
    }
  }
  const grid = new Map();
  tris.forEach(({ t }, i) => {
    const x0 = Math.floor(Math.min(t[0], t[2], t[4]) / FINE_M), x1 = Math.floor(Math.max(t[0], t[2], t[4]) / FINE_M);
    const y0 = Math.floor(Math.min(t[1], t[3], t[5]) / FINE_M), y1 = Math.floor(Math.max(t[1], t[3], t[5]) / FINE_M);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      const key = x * 100003 + y;
      let list = grid.get(key);
      if (!list) grid.set(key, list = []);
      list.push(i);
    }
  });
  /** The weight of the paving at (e, n): its finish's, or 0 off the paving. */
  function at(e, n) {
    const list = grid.get(Math.floor(e / FINE_M) * 100003 + Math.floor(n / FINE_M));
    if (!list) return 0;
    let best = 0;
    for (const i of list) {
      const { t, w } = tris[i];
      if (w <= best) continue;
      const d1 = (e - t[2]) * (t[1] - t[3]) - (t[0] - t[2]) * (n - t[3]);
      const d2 = (e - t[4]) * (t[3] - t[5]) - (t[2] - t[4]) * (n - t[5]);
      const d3 = (e - t[0]) * (t[5] - t[1]) - (t[4] - t[0]) * (n - t[1]);
      const neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0;
      if (!(neg && pos) && w > best) best = w;
    }
    return best;
  }
  /** Whether (e, n) is on a bridge's carriageway. */
  function onBridge(e, n) {
    const list = grid.get(Math.floor(e / FINE_M) * 100003 + Math.floor(n / FINE_M));
    for (const i of list ?? []) {
      const { t, finish } = tris[i];
      if (finish !== 'bridge') continue;
      const d1 = (e - t[2]) * (t[1] - t[3]) - (t[0] - t[2]) * (n - t[3]);
      const d2 = (e - t[4]) * (t[3] - t[5]) - (t[2] - t[4]) * (n - t[5]);
      const d3 = (e - t[0]) * (t[5] - t[1]) - (t[4] - t[0]) * (n - t[1]);
      if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) return true;
    }
    return false;
  }
  return { tris, at, onBridge };
}

/** Sizes of the fair's furnishings a walker keeps clear of: a radius, or a rectangle (width x depth). */
const ROUND = Object.freeze({ bandstand: 6.4, kiosk: 2.1, awning: 2.6, urn: 0.75, planter: 0.8, palm: 0.7, lantern: 0.3,
  flag: 0.35, us_flag: 0.45, banner: 0.35, globe: 1.6, deciduous: 0.5, bench: 1.0 });
const RECT = new Set(['balustrade', 'rope', 'flowerbed', 'hedge', 'solid']);
/** The fair_furnishings rows ([kind, e, n, h, yaw, tint, width, depth]) as solids for a walk. */
export function solidsOf(rows) {
  const grid = new Map();
  const put = (x0, y0, x1, y1, s) => {
    for (let x = Math.floor(x0 / FINE_M); x <= Math.floor(x1 / FINE_M); x++) for (let y = Math.floor(y0 / FINE_M); y <= Math.floor(y1 / FINE_M); y++) {
      const key = x * 100003 + y;
      let list = grid.get(key);
      if (!list) grid.set(key, list = []);
      list.push(s);
    }
  };
  for (const row of rows ?? []) {
    const [kind, e, n, , yaw, , width, depth] = row;
    if (!Number.isFinite(e) || !Number.isFinite(n)) continue;
    if (RECT.has(kind) && width > 0) {
      const a = (yaw ?? 0) * Math.PI / 180, hw = width / 2 + CLEAR_M, hd = Math.max(0.1, (depth || 0.4)) / 2 + CLEAR_M, r = Math.hypot(hw, hd);
      put(e - r, n - r, e + r, n + r, { e, n, rect: true, c: Math.cos(a), s: Math.sin(a), hw, hd });
    } else if (ROUND[kind]) {
      const r = ROUND[kind] + CLEAR_M;
      put(e - r, n - r, e + r, n + r, { e, n, r });
    }
  }
  return {
    /** True where a body standing at (e, n) would be inside a furnishing. */
    blocks(e, n) {
      const list = grid.get(Math.floor(e / FINE_M) * 100003 + Math.floor(n / FINE_M));
      if (!list) return false;
      for (const q of list) {
        const de = e - q.e, dn = n - q.n;
        if (q.rect) {
          // The row's width across its heading and its depth along it, taken both ways round
          // (which way a row's yaw turns it is the furnishings layer's; either is kept clear).
          const u = de * q.c - dn * q.s, v = de * q.s + dn * q.c;
          if ((Math.abs(u) <= q.hw && Math.abs(v) <= q.hd) || (Math.abs(v) <= q.hw && Math.abs(u) <= q.hd)) return true;
          const u2 = de * q.c + dn * q.s, v2 = -de * q.s + dn * q.c;
          if ((Math.abs(u2) <= q.hw && Math.abs(v2) <= q.hd) || (Math.abs(v2) <= q.hw && Math.abs(u2) <= q.hd)) return true;
        } else if (de * de + dn * dn <= q.r * q.r) return true;
      }
      return false;
    },
  };
}

/** The visitors' bodies, as fair-people-1893.js deals them: [asset, the record the dress is borrowed from]. */
const SUIT = 'glessner_john_j_1904', DAY = 'glessner_frances_m_1904', BLOUSE = 'nelson_christine_1904_errand', WORKER = 'anonymous_working_driver_1904';
const MEN = Object.freeze([[SUIT, 'corwith_charles_r'], [SUIT, 'jones_fernando'], [SUIT, 'mcbean_a_j_f'], [SUIT, 'meyer_carl'], [SUIT, 'bellas_t_h'], [SUIT, 'borland_bruce'], [WORKER]]);
const WOMEN = Object.freeze([[DAY, 'bellas_emeline_c'], [BLOUSE, 'rothschild_mrs_m_m_c1900_may_dick'], [DAY, 'bellas_mrs_t_h'], [BLOUSE, 'shortall_john_l_c1900_ellen_downey'], [DAY, 'armour_mrs_philip_d']]);
const BOY = Object.freeze(['child_boy_1904', 'field_henry']), GIRL = Object.freeze(['child_girl_1904', 'glessner_elizabeth']);
export const ASSETS = Object.freeze([...new Set([...MEN, ...WOMEN, BOY, GIRL].map(([a]) => a))]);

/** T-4614: nobody within this of another's place is alike at a glance (m); and how often one is dealt again for it. */
export const ALIKE_M = 4;
export const ALIKE_TRIES = 8;
/**
 * T-4614: what a glance takes in of someone dealt `asset`, the face and dress of record `dress`,
 * by `key` (the key human-wear.js deals their clothes by): a woman's body, her shirtwaist or
 * jacket and her hat (her skirt aside: three in white waists and sailors read as one woman three
 * times whatever their skirts); a man's body, whose face he has and his hat. Pure.
 */
export function glance(asset, dress, key) {
  if (asset === DAY || asset === BLOUSE || asset === GIRL[0]) {
    const words = dress1893(null, { key, asset, year: 1893 })?.tailored ?? [];
    // (A girl's frock is all of her dress: its cloth.)
    return `${asset}|${(asset === GIRL[0] ? words : words.slice(1)).join('|')}`;
  }
  const words = dealSuit({}, { key, asset, year: '1893', season: 'summer' })?.words ?? [];
  return `${asset}|${dress ?? ''}|${words[words.length - 1] ?? ''}`;
}

/**
 * The day's crowd. `doc` the 1893 context (fair_walks, fair_furnishings); `day` the fair day
 * (ISO); `hour()` the hour of the sky; `standable(e, n)` where a body may stand (main.js: on the
 * paving, not on a deck over it). Returns a crowd.js source: { assetIds, outdoors(v, within,
 * limit), stats }.
 */
export function createFairThrong({ doc, day, hour, standable = null, crossings = [] }) {
  const paving = pavingOf(doc?.fair_walks, crossings);
  // The Court's furnishings as the scene sets them out, with its monuments (basin-quay-1893.js).
  const furnishings = solidsOf(doc?.standing_furnishings ?? doc?.fair_furnishings);
  // `standable(e, n)`: false where a body would stand on something above the paving (a deck,
  // a gallery, an awning over a Midway walk) rather than on it; asked once a metre and kept.
  const footing = new Map();
  const solids = { blocks(e, n) {
    if (furnishings.blocks(e, n)) return true;
    // on a bridge's deck the deck is the footing (it stands over the water, not the paving)
    if (!standable || paving.onBridge(e, n)) return false;
    const key = Math.round(e) * 100003 + Math.round(n);
    let ok = footing.get(key);
    if (ok === undefined) {
      if (footing.size > 400000) footing.clear();
      footing.set(key, ok = !!standable(Math.round(e), Math.round(n)));
    }
    return !ok;
  } };
  // The paving's weighed area, for the share of the day's crowd each square metre holds.
  let weighed = 0;
  for (const { t, w, area } of paving.tris) {
    const e = (t[0] + t[2] + t[4]) / 3, n = (t[1] + t[3] + t[5]) / 3;
    if (insideFair(e, n)) weighed += area * w * densityAt(e, n);
  }
  const numbers = crowdAt(day, 12);
  // People out of doors per weighed square metre at the day's busiest hour (crowd at peak).
  const peakPerM2 = weighed > 0 ? numbers.peak / weighed : 0;
  // The old scatter added a companion for about one in four places.
  // Now most travel together. Budget people, including both members.
  const partyRate = .68;
  const perM2 = peakPerM2 * VISITOR_SHARE * 1.25 / (1 + partyRate);
  const peakShare = (() => { let m = 0; for (let t = 8; t <= 23; t += 0.25) m = Math.max(m, presenceAt(t) * outdoorShare(t)); return m || 1; })();
  const guardsPerM2 = weighed > 0 ? GUARDS_OUT / weighed : 0;
  const cells = new Map();
  const stats = { cells: 0, people: 0, listed: 0, rich_m: null, day, paid: numbers.paid, peak: numbers.peak, outdoors: 0 };

  /** A walker's clear run along (ue, un) from (e, n), up to `max` m. */
  function run(e, n, ue, un, max) {
    let s = 0;
    while (s + STEP_M <= max) {
      const x = e + ue * (s + STEP_M), y = n + un * (s + STEP_M);
      if (!insideFair(x, y) || !paving.at(x, y) || solids.blocks(x, y)) break;
      s += STEP_M;
    }
    return s;
  }
  /** A stretch through (e, n) for a walker: [[e, n], [e, n]] or null (they stand). */
  function stretchOf(p) {
    const rnd = stream(hash(`walk:${p.id}`));
    const want = WALK_MIN_M + (WALK_MAX_M - WALK_MIN_M) * rnd();
    let best = null;
    const turns = 12, a0 = rnd() * Math.PI;
    for (let k = 0; k < turns; k++) {
      const a = a0 + k * Math.PI / turns, ue = Math.sin(a), un = Math.cos(a);
      const fwd = run(p.e, p.n, ue, un, want), back = run(p.e, p.n, -ue, -un, want);
      const len = Math.min(want, fwd + back);
      if (len < WALK_MIN_M) continue;
      const score = len * (0.75 + 0.5 * rnd());
      if (!best || score > best.score) {
        // Their place lies somewhere along the stretch, not always at its middle.
        const b = Math.min(back, Math.max(len - fwd, len * rnd()));
        // Both ends on steps the run checked.
        best = { score, ue, un, b: Math.floor(b / STEP_M + 1e-9) * STEP_M, f: Math.floor((len - b) / STEP_M + 1e-9) * STEP_M };
      }
    }
    if (!best) return null;
    return [[p.e - best.ue * best.b, p.n - best.un * best.b], [p.e + best.ue * best.f, p.n + best.un * best.f]];
  }

  /**
   * One cell's crowd, dealt in the order of each person's rank: candidate places at the densest
   * share, kept by the place's own weight (a thinned scatter, as many as the day's numbers give
   * the cell, on its paving). A person's rank is where their candidate falls in the cell's deal,
   * so the people of rank under r are the first r of it, and a far cell is dealt only as far as
   * its listed share needs (`deal`).
   */
  function cellOf(cx, cy) {
    const key = cx * 100003 + cy;
    let cell = cells.get(key);
    if (cell) return cell;
    const x0 = cx * CELL_M, y0 = cy * CELL_M;
    const open = insideFair(x0 + CELL_M / 2, y0 + CELL_M / 2) || insideFair(x0, y0) || insideFair(x0 + CELL_M, y0 + CELL_M)
      || insideFair(x0 + CELL_M, y0) || insideFair(x0, y0 + CELL_M);
    const rnd = stream(hash(`cell:${day}:${cx},${cy}`));
    const most = perM2 * MAX_DENSITY;
    cell = { cx, cy, x0, y0, rnd, open, tries: open ? Math.round(CELL_M * CELL_M * most + rnd()) : 0, dealt: 0, people: [], guards: [] };
    if (open) {
      const guards = Math.round(CELL_M * CELL_M * guardsPerM2 * 1.6 + rnd() - 0.5);
      const g = stream(hash(`guards:${cx},${cy}`));
      for (let k = 0; k < guards * 3 && cell.guards.length < guards; k++) {
        const e = x0 + g() * CELL_M, n = y0 + g() * CELL_M;
        if (!insideFair(e, n) || paving.at(e, n) < 0.9 || solids.blocks(e, n)) continue;
        cell.guards.push(guard(`fair1893-guard-${cx}.${cy}.${cell.guards.length}`, e, n, g));
      }
    }
    cells.set(key, cell);
    stats.cells = cells.size;
    return cell;
  }
  /** Deal `cell` as far as rank `upto` (at least PREFIX candidates, to read its share). */
  const PREFIX = 24;
  function deal(cell, upto) {
    const want = Math.min(cell.tries, Math.max(Math.min(PREFIX, cell.tries), Math.ceil(upto * cell.tries)));
    const most = perM2 * MAX_DENSITY, { rnd, x0, y0, cx, cy } = cell;
    while (cell.dealt < want) {
      const k = cell.dealt++;
      const e = x0 + rnd() * CELL_M, n = y0 + rnd() * CELL_M, keep = rnd();
      if (!insideFair(e, n)) continue;
      const w = paving.at(e, n) * densityAt(e, n);
      if (!(keep * most < w * perM2) || solids.blocks(e, n)) continue;
      // T-4614: dealt again (another body, another key) while a glance would take them for
      // someone already dealt within ALIKE_M of their place, or their companion for one.
      let p = null;
      for (let alt = 0; alt <= ALIKE_TRIES; alt++) {
        p = person(`fair1893-crowd-${cx}.${cy}.${k}${alt ? `.${alt}` : ''}`, e, n, stream(hash(`p:${day}:${cx},${cy}:${k}`)), alt);
        p.looks = [glance(p.asset, p.dress, p.id)];
        if (p.companion) p.looks.push(glance(p.companion[0], p.companion[1], `${p.id}-with`));
        if (p.looks[0] !== p.looks[1] && !cell.people.some((q) => Math.abs(q.e - e) < ALIKE_M && Math.abs(q.n - n) < ALIKE_M
          && Math.hypot(q.e - e, q.n - n) < ALIKE_M && q.looks.some((x) => p.looks.includes(x)))) break;
      }
      p.dealt01 = (k + 0.5) / cell.tries;
      cell.people.push(p);
      stats.people++;
    }
  }
  /** The cell's people in all, read from what is dealt of it. */
  const estimate = (cell) => (cell.dealt ? cell.people.length * cell.tries / cell.dealt : 0);

  /** `alt` (T-4614): dealt again, the same person in every other way: the next body and face along. */
  function person(id, e, n, rnd, alt = 0) {
    const x = rnd();
    // About one in seven a child with a grown-up; the rest about evenly men and women.
    const party = rnd() < partyRate;
    const child = party && rnd() < 0.24;
    const sex = rnd() < 0.5 ? 'f' : 'm';
    const own = sex === 'f' ? WOMEN : MEN, other = sex === 'f' ? MEN : WOMEN;
    const [asset, dress] = own[(Math.floor(rnd() * own.length) + alt) % own.length];
    return { id, e, n, asset, dress, role: 'visitor', dealt01: x, here: rnd(), pace: 0.82 + 0.42 * rnd(), phase: rnd(),
      party, companion: party ? (child ? [BOY, GIRL][((rnd() < 0.5 ? 0 : 1) + alt) % 2] : other[(Math.floor(rnd() * 5) + alt) % 5]) : null,
      heading: rnd() * 360, path: undefined };
  }
  function guard(id, e, n, rnd) {
    // About two in five at a post, the rest on rounds at a steady pace.
    return { id, e, n, asset: SUIT, dress: null, role: 'guard', wear: 'guard_1893', dealt01: rnd(), here: 0, pace: 0.95 + 0.15 * rnd(),
      phase: rnd(), post: rnd() < 0.4, heading: rnd() * 360, path: undefined };
  }

  // A second pass takes place once per listed outing. Reuse its results
  // on a camera pan. A tight walk can still use its original clear line.
  function clear(path) {
    for (let i = 1; i < path.length; i++) {
      const [x,y] = path[i-1], dx = path[i][0]-x, dy = path[i][1]-y;
      const steps = Math.ceil(Math.hypot(dx,dy)/STEP_M);
      for (let j = i===1 ? 0 : 1; j <= steps; j++) {
        const e = x+dx*j/steps, n = y+dy*j/steps;
        if (!insideFair(e,n) || !paving.at(e,n) || solids.blocks(e,n)) return false;
      }
    }
    return true;
  }
  function outing(p) {
    const line = stretchOf(p);
    if (!line || p.role !== 'visitor') return line;
    const [a,b] = line, dx = b[0]-a[0], dy = b[1]-a[1], length = Math.hypot(dx,dy);
    const rnd = stream(hash('course:'+p.id));
    const bend = (.32+.67*rnd()) * Math.min(1,length/18) * (rnd()<.5 ? -1 : 1);
    const curve = bow(a,b,bend,bend*(rnd()-.5));
    const path = clear(curve) ? curve : line;
    if (p.companion) {
      const offset = (.74+.27*rnd()) * (rnd()<.5 ? -1 : 1);
      for (const d of [offset,-offset]) {
        const side = path.map(([x,y])=>[x+dy*d/length,y-dx*d/length]);
        if (!clear(side)) continue;
        p.side = side;
        p.lag = .12+.53*rnd();
        break;
      }
    }
    return path;
  }

  /** The listing rows for one person (and their companion), crowd.js's shape. */
  function rows(p, d, minute) {
    if (p.path === undefined) p.path = p.post ? null : outing(p);
    // `drawnFar`: not yet listed, they are the far layer's (specks, below), so are nobody new.
    const base = { far: true, wholeNear: true, drawnFar: true, minute, d };
    const out = [];
    // T-4614: `alike`, what a glance takes in of them (crowd.js makes one of those alike whole at a time).
    const row = (key, asset, dress, extra) => ({ ...base, person: key, asset_id: asset, role: p.role,
      ...(dress ? { dress_of: `pa1904_${dress}` } : {}), ...(p.wear ? { wear: p.wear } : {}),
      ...(p.looks ? { alike: p.looks[key === p.id ? 0 : 1] } : {}), ...extra });
    if (p.path) {
      // Keep both legs stable across reads, including for a companion. The
      // renderer uses their identity to distinguish a turn from a new walk.
      const [[a, b], [c, e]] = p.path;
      const walk = { activity: 'walk', kind: 'stroll', path: p.path, returnPath: p.reverse ??= [...p.path].reverse(), pace: p.pace, phase: p.phase,
        at: { e: a, n: b, heading_deg: Math.atan2(c - a, e - b) * 180 / Math.PI } };
      if (p.side) walk.party = {id:p.id, order:0, behind:0};
      out.push(row(p.id, p.asset, p.dress, walk));
      if (p.side) {
        const side = p.side;
        out.push(row(p.id+'-with', p.companion[0], p.companion[1], { ...walk,
          party:{id:p.id, order:1, behind:p.lag},
          path:side, returnPath:p.sideReverse ??= [...side].reverse(),
          at:{...walk.at, e:side[0][0], n:side[0][1]} }));
      }
    } else {
      out.push(row(p.id, p.asset, p.dress, { activity: 'stand', at: { e: p.e, n: p.n, heading_deg: p.heading }, ...(p.role === 'guard' ? { task: null } : {}) }));
      if (p.companion) {
        const a = p.heading * Math.PI / 180, e = p.e + 0.8 * Math.cos(a), n = p.n - 0.8 * Math.sin(a);
        if (insideFair(e, n) && paving.at(e, n) && !solids.blocks(e, n))
          out.push(row(`${p.id}-with`, p.companion[0], p.companion[1], { activity: 'stand', at: { e, n, heading_deg: p.heading + 160 } }));
      }
    }
    return out;
  }

  /** The share of the day's busiest hour out of doors now (0..1). */
  const shareNow = () => { const h = hour() ?? 10.5; return presenceAt(h) * outdoorShare(h) / peakShare; };

  return {
    assetIds: ASSETS,
    stats,
    shareNow,
    /**
     * T-4430 (Kevin, 2026-12-19: "a thin-looking crowd from the air"): the day's whole crowd at
     * its busiest hour as places for a far layer (fair-specks-1893.js), at most `max`, each
     * standing for `each` people: { e, n, here, deal, tone } (Float32Arrays), `count`, `each`.
     * `here` is a place's rank in the day's arrivals (out of doors while here < shareNow()),
     * `deal` its rank past the listed reach (outdoors(): listed past RICH while deal < (rich/d)^2,
     * so the far layer shows it where deal >= that). On the paving, never on a furnishing.
     */
    specks(max = 100000) {
      let total = 0;
      const per = paving.tris.map(({ t, w, area }) => {
        const e = (t[0] + t[2] + t[4]) / 3, n = (t[1] + t[3] + t[5]) / 3;
        const k = insideFair(e, n) ? area * w * densityAt(e, n) * peakPerM2 * VISITOR_SHARE : 0;
        total += k;
        return k;
      });
      const each = Math.max(1, total / Math.max(1, max * VISITOR_SHARE));
      const rnd = stream(hash(`specks:${day}`));
      const out = { e: [], n: [], here: [], deal: [], tone: [] };
      paving.tris.forEach(({ t }, i) => {
        const k = Math.floor(per[i] / each + rnd());
        for (let j = 0; j < k; j++) {
          let a = rnd(), b = rnd();
          if (a + b > 1) { a = 1 - a; b = 1 - b; }
          const e = t[0] + (t[2] - t[0]) * a + (t[4] - t[0]) * b, n = t[1] + (t[3] - t[1]) * a + (t[5] - t[1]) * b;
          const here = rnd(), deal = rnd(), tone = rnd();
          if (!insideFair(e, n) || furnishings.blocks(e, n)) continue;
          out.e.push(e); out.n.push(n); out.here.push(here); out.deal.push(deal); out.tone.push(tone);
        }
      });
      const f = (a) => Float32Array.from(a);
      return { e: f(out.e), n: f(out.n), here: f(out.here), deal: f(out.deal), tone: f(out.tone), count: out.e.length, each, total: Math.round(total) };
    },
    /** T-4614: those dealt so far within `within` m of `v`: their place, their cell and what a
     *  glance takes in of them and their companion (for the test and the measurements). */
    dealt(v, within) {
      const out = [];
      for (const cell of cells.values()) for (const p of cell.people) {
        if (Math.hypot(p.e - v.e, p.n - v.n) <= within) out.push({ id: p.id, e: p.e, n: p.n, cell: `${cell.cx},${cell.cy}`, looks: p.looks });
      }
      return out;
    },
    /** People out of doors within `within` m of `v`, at most `limit`, nearest first (crowd.js). */
    outdoors(v, within, limit) {
      const h = hour() ?? 10.5;
      const share = shareNow();
      stats.at = { e: v.e, n: v.n }; stats.within = within;
      if (!(perM2 > 0)) { stats.listed = 0; return []; }
      const minute = h * 60;
      const reach = Math.max(within, CELL_M);
      const cx0 = Math.floor((v.e - reach) / CELL_M), cx1 = Math.floor((v.e + reach) / CELL_M);
      const cy0 = Math.floor((v.n - reach) / CELL_M), cy1 = Math.floor((v.n + reach) / CELL_M);
      const near = [];
      for (let cx = cx0; cx <= cx1; cx++) for (let cy = cy0; cy <= cy1; cy++) {
        const dx = Math.max(cx * CELL_M - v.e, 0, v.e - (cx + 1) * CELL_M), dy = Math.max(cy * CELL_M - v.n, 0, v.n - (cy + 1) * CELL_M);
        const dmin = Math.hypot(dx, dy);
        if (dmin > within) continue;
        const cell = cellOf(cx, cy);
        if (!cell.open) continue;
        deal(cell, 0);
        const dmid = Math.max(dmin, Math.hypot((cx + 0.5) * CELL_M - v.e, (cy + 0.5) * CELL_M - v.n) - CELL_M * 0.35);
        near.push({ cell, dmin, dmid, n: estimate(cell) * share * (1 + partyRate) });
      }
      // How far everyone is listed (RICH): as many as the device's limit holds, the guards and a
      // party's second row counted in (partyRate).
      const guards = near.reduce((sum,c)=>sum+c.cell.guards.length,0);
      const budget = Math.floor(limit * .8 * VISITOR_SHARE + guards * (1 - VISITOR_SHARE));
      const count = (r) => { let t = 0; for (const c of near) t += c.n * (c.dmid <= r ? 1 : (r / c.dmid) ** 2) + c.cell.guards.length; return t; };
      let lo = RICH_MIN_M, hi = Math.max(RICH_MIN_M, within);
      if (count(hi) <= budget) lo = hi;
      else for (let k = 0; k < 16; k++) { const mid = (lo + hi) / 2; if (count(mid) <= budget) lo = mid; else hi = mid; }
      const rich = lo;
      stats.rich_m = Math.round(rich); stats.rich = rich;
      const out = [];
      for (const { cell, dmin } of near) {
        const upto = dmin <= rich ? 1 : (rich / dmin) ** 2;
        if (share > 0) {
          deal(cell, upto);
          for (const p of cell.people) {
            if (p.dealt01 >= upto) break;
            // Here at this hour, by their own place in the day's arrivals; listed past RICH by rank.
            if (!(p.here < share)) continue;
            const d = Math.hypot(p.e - v.e, p.n - v.n);
            if (d > within || (d > rich && !(p.dealt01 < (rich / d) ** 2))) continue;
            out.push(...rows(p, d, minute));
          }
        }
        for (const p of cell.guards) {
          const d = Math.hypot(p.e - v.e, p.n - v.n);
          if (d <= within) out.push(...rows(p, d, minute));
        }
      }
      out.sort((a, b) => a.d - b.d);
      // Do not refill freed slots with the next rows in the distance.
      const cap = Math.min(limit, Math.ceil(limit*VISITOR_SHARE) + guards);
      if (out.length > cap) {
        out.length = cap;
        if (out.at(-1)?.party?.order === 0) out.pop();
      }
      stats.listed = out.length;
      stats.outdoors = Math.round(numbers.peak * share);
      // Let go of what is far behind.
      if (cells.size > 1600) for (const [key, cell] of cells) {
        if (Math.hypot(cell.x0 + CELL_M / 2 - v.e, cell.y0 + CELL_M / 2 - v.n) > KEEP_CELLS_M) { cells.delete(key); stats.people -= cell.people.length; }
      }
      return out;
    },
  };
}
