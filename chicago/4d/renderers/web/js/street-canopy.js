/**
 * street-canopy.js — T-3885: the 1871 city's outer street trees, tens of thousands of them,
 * drawn at the cost of a few draws.
 *
 * WHY. The owner, 2026-11-29, against Davis's 1871 and Ruger's 1868 bird's-eye views: the North
 * and West Sides read as streets lined with trees, and the model planted only the core's house
 * streets. tools/lay_1871_street_furniture.py now plants the house streets beyond the core too
 * (`outer_trees` in data/street_trees/1871.json, about 86,000). The core's grown elms
 * (tree-instances.js) cost a CPU pass per stem per frame in three's BatchedMesh cull, about
 * 10 ms a frame at 50,000 stems (measured, T-3885), which a weak PC or a phone cannot pay.
 *
 * HOW. Every outer tree is one of the very trees the core's wood grows:
 *
 *   NEAR THE EYE   the nearest few (`nearest`) are handed to the core's wood as POOL stems
 *                  (street-trees.js), so the tree a visitor walks under is a grown tree with its
 *                  near levels, shadow, dissolve and card;
 *   EVERYWHERE ELSE  the tree is a soft picture of that same grown tree (tree-cards.js), the picture
 *                  the wood itself draws past its meshes, out to the tier's REACH (DISTANT_REACH_M).
 *                  A tree taken into the pool is therefore the same drawing before and after, and
 *                  coming nearer only sharpens it (the owner, 2026-12-25: "seamless distant were blurry").
 *
 * The trees in reach are copied into two draws a kind as the eye walks: `near` (NEAR_CELL_M cells,
 * out to `rings.far`, casting shadows) and `far` (FAR_CELL_M cells, to the reach, casting none), so a
 * phone draws the trees around it and not the city's. The vertex stage trims the two bands to the
 * metre; no CPU work is done per tree per frame. The Season grows new trees (street-trees.js
 * rebuilds the wood and this with it); the fire's bare is a flag per tree.
 */
import * as THREE from 'three';
import { stemOf, spreadVariants } from './tree-instances.js';
import { CARD_FLOATS, createCardDraw, touchCards, writeCard } from './tree-cards.js';

/** The near draw's cells (metres), and how far the eye moves before it is refilled. */
export const NEAR_CELL_M = 50;
const NEAR_STEP_M = 8;
/** The far draw's. */
const FAR_CELL_M = 200;
const FAR_STEP_M = 90;
/** The fire's bare is re-read at most this often (ms of wall time): it is tens of thousands of tests. */
const BARE_EVERY_MS = 900;
/**
 * How far from the eye the outer trees are drawn at all, per Sharpness (metres). A crown 1.5 km off is
 * a few pixels across; Light draws the trees within 1.5 km (Balanced 3 km), past which its haze has
 * the streets anyway. Every one is two triangles, near or far (T-3885's far crowns were about 90, and
 * its 24-triangle `distant` crowns 1.7M triangles for the city).
 */
export const DISTANT_REACH_M = { full: 9000, balanced: 3000, light: 1500 };

/** A tree's packed code is species * SPECIES_CODE + (yard ? YARD_CODE : 0) + variant
 * (tools/lay_1871_street_furniture.py OUTER_SPECIES_CODE / YARD_VARIANT); the file names both. */
const SPECIES_CODE = 24, YARD_CODE = 12;
/** The packed rows of `outer_trees` as trees: { e, n, y, variant, species, scale, young, yard }. */
export function decodeOuter(outer) {
  const rows = outer?.rows;
  const fields = outer?.fields ?? [];
  if (!Array.isArray(rows) || fields.length !== 4 || rows.length % 4) return [];
  const y = Number(outer.y_m);
  const sc = outer.species_code ?? SPECIES_CODE, yc = outer.yard_code ?? YARD_CODE;
  const n = rows.length / 4;
  const cols = { e: new Float64Array(n), n: new Float64Array(n), s: new Int32Array(n), v: new Int32Array(n),
    y: Number.isFinite(y) ? y : null, sc, yc };
  const out = new Array(n);
  for (let k = 0; k < n; k++) {
    cols.e[k] = rows[k * 4] / 100; cols.n[k] = rows[k * 4 + 1] / 100;
    cols.v[k] = rows[k * 4 + 2]; cols.s[k] = rows[k * 4 + 3];
    out[k] = new OuterTree(cols, k);
  }
  return out;
}

/**
 * One outer street tree, read off its document's columns (T-4009, the owner's iPhone in 1871):
 * as a plain object with its own eight fields and four boxed numbers, the 88,000 outer trees held
 * about 8 MB of a phone's script heap for the life of the page. The same fields, as getters.
 */
class OuterTree {
  constructor(cols, k) { this.c = cols; this.k = k; }
  get e() { return this.c.e[this.k]; }
  get n() { return this.c.n[this.k]; }
  get y() { return this.c.y; }
  get variant() { return (this.c.v[this.k] % this.c.sc) % this.c.yc; }
  get species() { return Math.floor(this.c.v[this.k] / this.c.sc); }
  get scale() { return Math.abs(this.c.s[this.k]) / 100; }
  get young() { return this.c.s[this.k] < 0; }
  get yard() { return (this.c.v[this.k] % this.c.sc) >= this.c.yc; }
}

/**
 * @param {object} o
 *   rows        decodeOuter's trees
 *   spec        the street tree's spec (street-trees.js), as the core's wood was given it
 *   templates   the core wood's variants for that spec ([{ H, row }], tree-instances.js templatesFor)
 *   cards       the wood's sheet of pictures (tree-cards.js)
 *   rings       { far } metres: how far out the trees cast shadows (the sun's box reaches 240 m)
 *   reach       metres: past it no tree is drawn
 *   problems    where a failure is said
 */
export function createStreetCanopy({ rows, spec, templates, cards, rings, reach = 1e9, castShadow = true, problems = [] } = {}) {
  const group = new THREE.Group();
  group.name = 'street-canopy';
  const stats = { trees: 0, built: 0, drawCalls: 0, pooled: 0, bare: 0, triangles: 0 };
  const empty = { group, stats, update() {}, setBare() {}, nearest: () => [], row: () => null, setPooled() {}, flush() {}, dispose() {} };
  if (!rows?.length || !cards || !templates?.length || !templates.every((t) => t.row >= 0)) {
    if (rows?.length) problems.push('street canopy: the wood handed over no pictures of its trees; the outer trees are not drawn');
    return empty;
  }
  const nv = templates.length;
  const reachM = Math.max(Number.isFinite(reach) ? reach : 1e9, rings.far);

  // Each tree, by the rule the core's wood stands a stem with (tree-instances.js stemOf), packed as
  // its card (T-4009: one array of eight floats a tree, not a matrix of sixteen, its state and its place).
  const sink = spec.sinkM ?? 0.2;
  const N = rows.length;
  const packed = new Float32Array(N * CARD_FLOATS);
  const footY = new Float32Array(N);   // the ground, which the card's foot is sunk a little under
  // T-4533: a file's neighbours never twin a crown where another variant is free.
  const variantOf = spreadVariants(N, (i) => rows[i].e, (i) => rows[i].n, (i) => rows[i].variant ?? 0, nv);
  const pooled = new Uint8Array(N);
  const X = (k) => packed[k * CARD_FLOATS], Z = (k) => packed[k * CARD_FLOATS + 2];
  rows.forEach((r, k) => {
    const x = r.e, z = -r.n, y = r.y ?? 0, t = templates[variantOf[k]];
    const s = stemOf(spec, x, z, r.scale), h = s.h / t.H;
    footY[k] = y;
    writeCard(packed, k, { x, y: y - sink * h, z, yaw: s.turn, w: h * (0.92 + s.pick * 0.16), k: h, row: t.row });
  });
  stats.trees = N;

  // T-4009 (the owner's iPhone, 1871): the cells were a Map of string keys to arrays, with an
  // object a cell, per set and per variant: some 125,000 arrays and 380,000 objects of a phone's
  // script heap for 86,000 trees. Now each index is four typed arrays: the cells in the order they
  // were first met (so every fill copies the same trees in the same order), each cell's slots in a
  // run of `order`, and the cells' keys sorted for a binary search by (i, j).
  const cellIndex = (start, count, cellM) => {
    const keyOf = (k) => (Math.floor(X(k) / cellM) + 32768) * 65536 + (Math.floor(Z(k) / cellM) + 32768);
    const first = new Map();
    const cellOfSlot = new Int32Array(count);
    for (let k = start; k < start + count; k++) {
      const key = keyOf(k);
      let c = first.get(key);
      if (c === undefined) first.set(key, c = first.size);
      cellOfSlot[k - start] = c;
    }
    const n = first.size;
    const keys = new Float64Array(n);
    for (const [key, c] of first) keys[c] = key;
    first.clear();
    const begin = new Int32Array(n + 1);
    for (let t = 0; t < count; t++) begin[cellOfSlot[t] + 1]++;
    for (let c = 0; c < n; c++) begin[c + 1] += begin[c];
    const fillAt = begin.slice(0, n), order = new Int32Array(count);
    for (let t = 0; t < count; t++) order[fillAt[cellOfSlot[t]]++] = start + t;
    const sorted = Int32Array.from({ length: n }, (_, c) => c).sort((a, b) => keys[a] - keys[b]);
    const sortedKeys = Float64Array.from(sorted, (c) => keys[c]);
    const find = (i, j) => {
      const key = (i + 32768) * 65536 + (j + 32768);
      let lo = 0, hi = n - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1, v = sortedKeys[mid];
        if (v === key) return sorted[mid];
        if (v < key) lo = mid + 1; else hi = mid - 1;
      }
      return -1;
    };
    const ci = (c) => Math.floor(keys[c] / 65536) - 32768, cj = (c) => (keys[c] % 65536) - 32768;
    return { n, begin, order, find, x: (c) => (ci(c) + 0.5) * cellM, z: (c) => (cj(c) + 0.5) * cellM };
  };

  // THE SETS. A set holds room for the most a fill can take: the trees of the cells in the square
  // round any cell the eye can stand in, out to the fill's own radius (a square bounds the fill's
  // disc), counted from above over a coarse summed grid (T-4009, the owner's phone).
  const capacityOf = (cells, radius, cellM, step, count) => {
    if (!cells.n) return 1;
    const r = radius + cellM * Math.SQRT1_2 + step;
    const span = Math.ceil(r / cellM) + 1;
    let i0 = Infinity, i1 = -Infinity, j0 = Infinity, j1 = -Infinity;
    for (let c = 0; c < cells.n; c++) {
      const i = Math.round(cells.x(c) / cellM - 0.5), j = Math.round(cells.z(c) / cellM - 0.5);
      if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j;
    }
    const w = i1 - i0 + 1, h = j1 - j0 + 1;
    // A reach wider than the planted field takes every tree (a desktop's unbounded blob).
    if (2 * span + 1 >= w && 2 * span + 1 >= h) return count;
    // Counted in blocks of about a quarter of the reach, so the grid stays small (a whole-field
    // grid of cells is megabytes a set, thrown away at once): a fill's square of 2 span + 1 cells
    // lies inside K blocks a side, so the most trees in any K x K blocks bounds it from above.
    const B = Math.max(1, Math.floor(span / 4));
    const K = Math.floor((2 * span) / B) + 2;
    const bw = Math.ceil(w / B), bh = Math.ceil(h / B);
    if (bw * bh > 250_000) return count;
    const sum = new Uint32Array((bw + 1) * (bh + 1));
    for (let c = 0; c < cells.n; c++) {
      const i = Math.floor((Math.round(cells.x(c) / cellM - 0.5) - i0) / B);
      const j = Math.floor((Math.round(cells.z(c) / cellM - 0.5) - j0) / B);
      sum[(j + 1) * (bw + 1) + (i + 1)] += cells.begin[c + 1] - cells.begin[c];
    }
    for (let j = 1; j <= bh; j++) for (let i = 1; i <= bw; i++) {
      const k = j * (bw + 1) + i;
      sum[k] += sum[k - 1] + sum[k - (bw + 1)] - sum[k - (bw + 1) - 1];
    }
    const at = (i, j) => sum[Math.min(bh, Math.max(0, j)) * (bw + 1) + Math.min(bw, Math.max(0, i))];
    let most = 0;
    for (let j = 1 - K; j <= bh; j++) for (let i = 1 - K; i <= bw; i++) {
      const v = at(i + K, j + K) - at(i, j + K) - at(i + K, j) + at(i, j);
      if (v > most) most = v;
    }
    return Math.max(1, Math.min(count, most));
  };
  const makeSet = (level, near, far, cellM, step, cast) => {
    const cells = cellIndex(0, N, cellM);
    const room = capacityOf(cells, far, cellM, step, N);
    const draw = createCardDraw(cards, room, { name: `street-canopy-${level}`, conf: spec.conf ?? 0.5, near, far, cast });
    draw.mesh.visible = false;
    group.add(draw.mesh);
    return { level, radius: far, cellM, step, cells, room, draw, slot: new Int32Array(room), filled: 0, last: null };
  };
  const sets = [makeSet('near', 0, rings.far, NEAR_CELL_M, NEAR_STEP_M, castShadow)];
  if (reachM > rings.far) sets.push(makeSet('far', rings.far, reachM, FAR_CELL_M, FAR_STEP_M, false));

  /** Tree `k` as slot `n` of a set draws it: a tree stood in the wood's pool is a card of no width. */
  const put = (set, n, k) => {
    const { array } = set.draw, o = n * CARD_FLOATS;
    array.set(packed.subarray(k * CARD_FLOATS, (k + 1) * CARD_FLOATS), o);
    if (pooled[k]) array[o + 4] = 0;
  };
  const fill = (set, eye) => {
    if (set.last && (set.last.x - eye.x) ** 2 + (set.last.z - eye.z) ** 2 < set.step ** 2) return false;
    set.last = { x: eye.x, z: eye.z };
    const r = set.radius + set.cellM * Math.SQRT1_2 + set.step;
    let n = 0;
    const cells = set.cells;
    const near = [];   // the cells in reach, dealt nearest first: a street is many crowns deep
    const take = (c, d2) => { near.push([d2, c]); };
    const deal = (c) => {
      for (let t = cells.begin[c], end = cells.begin[c + 1]; t < end && n < set.room; t++) {
        const k = cells.order[t];
        put(set, n, k); set.slot[n] = k; n++;
      }
    };
    const span = Math.ceil(r / set.cellM);
    if ((2 * span + 1) ** 2 < cells.n) {
      const ci = Math.floor(eye.x / set.cellM), cj = Math.floor(eye.z / set.cellM);
      for (let i = ci - span; i <= ci + span; i++) {
        for (let j = cj - span; j <= cj + span; j++) {
          const c = cells.find(i, j);
          const d2 = ((i + 0.5) * set.cellM - eye.x) ** 2 + ((j + 0.5) * set.cellM - eye.z) ** 2;
          if (c >= 0 && d2 <= r * r) take(c, d2);
        }
      }
    } else {
      for (let c = 0; c < cells.n; c++) {
        const d2 = (cells.x(c) - eye.x) ** 2 + (cells.z(c) - eye.z) ** 2;
        if (d2 <= r * r) take(c, d2);
      }
    }
    near.sort((a, b) => a[0] - b[0]);
    for (const [, c] of near) deal(c);
    set.filled = n;
    set.draw.mesh.geometry.instanceCount = n;
    set.draw.mesh.visible = n > 0;
    // Upload only what is drawn.
    touchCards(set.draw, 0, n * CARD_FLOATS);
    return true;
  };

  const update = (eye) => {
    if (!eye) return;
    let moved = false;
    for (const set of sets) moved = fill(set, eye) || moved;
    if (!moved) return;
    stats.drawCalls = sets.filter((set) => set.filled).length;
    stats.triangles = sets.reduce((a, set) => a + 2 * set.filled, 0);
    stats.built = sets[0].filled;
  };

  // The spatial index for `nearest`: 50 m cells of the trees' slots.
  const CELL = 50;
  const cells = cellIndex(0, N, CELL);
  /** The slots of the `limit` trees nearest (x, z) within `radius`, nearest first. */
  const nearest = (x, z, radius, limit) => {
    const found = [];
    const r2 = radius * radius;
    for (let i = Math.floor((x - radius) / CELL); i <= Math.floor((x + radius) / CELL); i++) {
      for (let j = Math.floor((z - radius) / CELL); j <= Math.floor((z + radius) / CELL); j++) {
        const c = cells.find(i, j);
        if (c < 0) continue;
        for (let t = cells.begin[c], end = cells.begin[c + 1]; t < end; t++) {
          const k = cells.order[t];
          const d = (X(k) - x) ** 2 + (Z(k) - z) ** 2;
          if (d <= r2) found.push([d, k]);
        }
      }
    }
    found.sort((a, b) => a[0] - b[0]);
    return found.slice(0, limit).map((f) => f[1]);
  };
  const row = (k) => {
    if (!(k >= 0 && k < N)) return null;
    const r = rows[k];
    return { e: r.e, n: r.n, species: r.species, scale: r.scale, young: r.young, yard: r.yard,
      slot: k, x: X(k), y: footY[k], z: Z(k), variant: variantOf[k] };
  };
  let dirty = 0;   // 1: only trees by the eye changed (the pool); 2: any may have (the fire)
  const setPooled = (k, on) => {
    if (!!pooled[k] === !!on) return;
    pooled[k] = on ? 1 : 0;
    stats.pooled += on ? 1 : -1;
    dirty = Math.max(dirty, 1);
  };
  const flush = () => {
    if (!dirty) return;
    for (const set of dirty > 1 ? sets : sets.slice(0, 1)) {
      for (let n = 0; n < set.filled; n++) put(set, n, set.slot[n]);
      touchCards(set.draw, 0, set.filled * CARD_FLOATS);
    }
    dirty = 0;
  };

  let bareAt = -Infinity, bareTimer = null, bareTest = null;
  const applyBare = () => {
    bareTimer = null;
    bareAt = performance.now();
    let bare = 0;
    for (let k = 0; k < N; k++) {
      const b = bareTest ? !!bareTest(X(k), -Z(k)) : false;
      const o = k * CARD_FLOATS + 6, was = packed[o] % 2 === 1;
      if (b) bare++;
      if (b !== was) { packed[o] += b ? 1 : -1; dirty = 2; }
    }
    stats.bare = bare;
    if (bare) cards.needBare();
    flush();
  };
  /** The fire's bare (street-trees.js setBurnt): `test(e, n)` true where it has been through. */
  const setBare = (test) => {
    bareTest = typeof test === 'function' ? test : null;
    if (!bareTest) { if (bareTimer) clearTimeout(bareTimer); applyBare(); return; }
    const wait = BARE_EVERY_MS - (performance.now() - bareAt);
    if (wait <= 0) applyBare();
    else if (!bareTimer) bareTimer = setTimeout(applyBare, wait);
  };

  const dispose = () => {
    if (bareTimer) clearTimeout(bareTimer);
    for (const set of sets) set.draw.dispose();
    group.clear();
  };
  return { group, stats, update, setBare, nearest, row, setPooled, flush, dispose };
}
