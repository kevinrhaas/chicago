import { deckHeightAt } from './deck-surface.js';
/**
 * route.js — the route planner behind auto-travel: "walk me to that building".
 *
 * Ground travel joins the dated street network by a collision-safe access leg,
 * follows that network, then takes a safe final approach. Walking prefers the
 * rendered sidewalks and plank walks; horses and wagons use the road tracks.
 * In 1835, unpaved street corridors connect incomplete stretches of plank walk.
 * In 1904, the street-grid carriageways, sidewalk bands and intersection ends
 * supply the network. No modern street grid is imported into an earlier era.
 *
 * A* runs on a cached grid. Footprints are expanded by the walker's capsule,
 * clearance and cell half-diagonal, so even thin walls between cell centres
 * remain obstacles. String-pulling tests every intervening cell's surface class
 * as well as collision clearance: a street bend cannot become a lawn shortcut.
 * Legacy callers without a mode can still request an unrestricted safe path.
 *
 * WATER IS JUDGED AT THE CORNERS, NOT THE CENTRE. A 2 m cell whose centre is dry
 * but whose corner is river is a cell the walker cannot cross corner to corner:
 * the barrier (`terrain.walkHeight`, 4 m over water) stops it mid-cell. So the
 * heightfield is sampled at the grid NODES as well as the centres, and a cell
 * touching water at any of its five samples is blocked unless a deck covers it.
 * The string-pull then re-tests every wet cell it crosses at the exact sample
 * point — inside a deck polygon, or dry ground — because a bridge is narrower
 * than the cells that carry it and a chord across the river beside the planks
 * is the failure the first draft of this file produced.
 *
 * THE STEP RULE. The walker refuses a surface more than `stepUp` (0.35 m) above
 * where it stands and steps down freely (walker.js). The same test is applied
 * at expansion between neighbouring cell centres, which is what makes the
 * planner refuse a wharf deck a metre above the bank and accept the graded
 * approach earthworks to a bridge. On the natural heightfield it is nearly a
 * no-op — the town's whole relief is under 4 m — but it is what stops a route
 * from ending at an edge the walker will not climb.
 *
 * Contract (main.js): createRouter({ terrain, streets, footprints, decks, surfaceAt, cell })
 *   -> { plan(from, to), standOff(id, centre, radiusM), blockedAt(e, n), invalidate(), stats }
 *   plus harness aids: classAt(e, n), heightAt(e, n), warm(), built, bounds, cell.
 *
 * This module has no renderer dependencies and runs in node against fixtures;
 * `radius` / `stepUp` default to WALK.radius / WALK.stepUp and main.js may pass
 * the live values.
 */

/** T-3405: how far either side of a fort gateway its lane is reopened (route.js 4c). */
const GATE_LANE_M = 12;
/** A gateway's span `{a, b}` as a passage lane: the strip GATE_LANE_M either side of it,
 *  its two long sides as walls (the shape lanesOf() gives inLane()), and the line through
 *  it a route is held to: `offset` metres along the span from its middle (gateLine). */
function gateLane({ a, b }, offset = 0) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const ne = -(b[1] - a[1]) / len * GATE_LANE_M, nn = (b[0] - a[0]) / len * GATE_LANE_M;
  const p = (q, k) => [q[0] + ne * k, q[1] + nn * k];
  const lane = [p(a, -1), p(b, -1), p(b, 1), p(a, 1)];
  const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  return { lane, walls: [[lane[0], lane[3]], [lane[1], lane[2]]], u,
    mid: [(a[0] + b[0]) / 2 + u[0] * offset, (a[1] + b[1]) / 2 + u[1] * offset],
    normal: [ne / GATE_LANE_M, nn / GATE_LANE_M] };
}
/** T-3405: how far before and after a gateway a route is held to its middle. */
const GATE_APPROACH_M = 1.5;
/** Clearance at which a gateway's line is out in the open (gateLine). */
const OPEN_CLEAR_M = 2.5;
/** Segments ab and cd cross: the parameter t along ab where they do, else null. */
function crossAt(a, b, c, d) {
  const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1];
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}
/** A route through a gateway goes straight through it, square to it, on its line. */
function throughGates(points, spans, laneOf) {
  if (!spans.length) return points;
  const out = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const hits = [];
    for (const g of spans) { const t = crossAt(a, b, g.a, g.b); if (t !== null) hits.push({ t, g }); }
    hits.sort((x, y) => x.t - y.t);
    for (const { g } of hits) {
      const lane = laneOf(g);
      if (!lane) continue;
      const side = Math.sign((b[0] - a[0]) * lane.normal[0] + (b[1] - a[1]) * lane.normal[1]) || 1;
      const at = k => [lane.mid[0] + lane.normal[0] * k * side, lane.mid[1] + lane.normal[1] * k * side];
      out.push(at(-GATE_APPROACH_M), at(GATE_APPROACH_M));
    }
    out.push(b);
  }
  return out;
}

/** T-3691: a world whose whole 1 m grid is over this many cells keeps a window instead (1812's
 *  whole grid is 19.3 M cells, 1835's 11.9 M; 1871's would be 124 M). */
export const WHOLE_GRID_MAX_CELLS = 24e6;
/** T-3691: the window's size in cells, 23 bytes each: 12 M is 3.5 km square at 1 m, ~280 MB. */
export const WINDOW_CELLS = 12e6;
/** T-4164: the time a planner job runs at a go between frames. */
export const SLICE_MS = 20;
/** T-4164: on a busy page (long frames between slices) a slice grows to half the time the page
 *  took since the last one, up to this, so a job keeps about a third of the thread and still
 *  never holds a frame longer than this; on a page whose frames take seconds (software GL), a
 *  quarter of that frame, so the job still ends in a few frames there. */
export const SLICE_MAX_MS = 90;
/** T-3691: the bucket an extra layer's buildings are filed in for clearSegment's near test. */
const EXTRA_BUCKET_M = 40;
/** T-3691: a yard-to-yard walk this near the straight line is taken over the street round. */
const DIRECT_STRAIGHT_RATIO = 1.5;
/** T-3691: two points this near are tried straight across before the street round. */
const DIRECT_TRY_M = 80;
/** T-3691: how far inside the window's edges the visitor (and a walk's two ends) are held. */
const HOLD_MARGIN_M = 250;
/** T-3691: a building's stand is searched 150 m round its front: the window keeps that much. */
const PIN_MARGIN_M = 160;

/** Cost classes stored per cell. Kept small so the field is a Uint8Array. */
const CLS_OPEN = 0;
const CLS_CORRIDOR = 1;
const CLS_TRACK = 2;
const CLS_DECK = 3;
const CLS_WALK = 4;
const CLS_CROSSING = 5;
const CLS_BLOCKED = 255;

/** Per-metre cost by class (index = class). */
export const ROUTE_COST = Object.freeze({ open: 1.0, corridor: 0.6, track: 0.35, deck: 0.4 });
const COST = new Float32Array([ROUTE_COST.open, ROUTE_COST.corridor, ROUTE_COST.track, ROUTE_COST.deck, 0.35, 0.4]);
const MIN_COST = ROUTE_COST.track;
const CLASS_NAME = ['open', 'corridor', 'track', 'deck', 'sidewalk', 'crossing'];

/**
 * Below this the ground is under water — terrain.js's private SHORE_Y. Duplicated
 * here so ~1.1 million node samples can be classified without a second API call
 * each, and VERIFIED at build time against `terrain.isWater()` on a subsample:
 * if the two ever disagree the build falls back to asking the terrain for every
 * node (slower, still correct) and says so in `stats.shoreMismatch`.
 */
const SHORE_Y = -0.10;

/**
 * T-3263 — what a blocked view costs a stand, in the stand-off score's metres (a metre
 * off the wanted distance is 1, a metre along the street from the front's middle 4).
 * The house's own parkway trees, across the street, hide a tenth of a front from any
 * stand: that toll is only weighed. A trunk or post near the eye in the middle of the
 * frame (over VIEW_NEAR_BLOCKED), or more than VIEW_BLOCKED hidden in all, all but
 * refuses the stand, so a clear one a step or two along the walk wins.
 * tools/check_jaunt_views.mjs gates every 1904 jaunt stop against both.
 */
export const VIEW_BLOCKED = 0.3;
export const VIEW_NEAR_BLOCKED = 0.05;
const VIEW_COST = 20;
const VIEW_REFUSED = 400;

const SQRT2 = Math.SQRT2;
const DEG = Math.PI / 180;

/** Point-in-polygon, ray casting. `pts` is [[e, n], ...]. Same test as walker.js. */
function inside(e, n, pts) {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], yi = pts[i][1];
    const xj = pts[j][0], yj = pts[j][1];
    if ((yi > n) !== (yj > n) && e < ((xj - xi) * (n - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** Distance from (e, n) to segment a–b. */
function segDist(e, n, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1e-9;
  let t = ((e - ax) * dx + (n - ay) * dy) / len2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(e - (ax + dx * t), n - (ay + dy * t));
}

/** Distance from (e, n) to the nearest point on a polygon's boundary. */
function boundaryDist(e, n, pts) {
  let best = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const d = segDist(e, n, pts[j][0], pts[j][1], pts[i][0], pts[i][1]);
    if (d < best) best = d;
  }
  return best;
}

/** boundaryDist(e, n, pts) < r, stopping at the first edge that is. */
function boundaryWithin(e, n, pts, r) {
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    if (segDist(e, n, pts[j][0], pts[j][1], pts[i][0], pts[i][1]) < r) return true;
  }
  return false;
}

/**
 * T-3263 — how much of a building's street front an eye at `eye` cannot see for the
 * trunks and posts standing between them: the share (0..1) of the front's angular
 * width, from that eye, covered by any `occluder` ({ e, n, r }) on the street side of
 * the front and short of the eye. The owner, 2026-10-30, on a jaunt stop that put the
 * camera behind a parkway elm: "make sure that the stops are not right behind a tree,
 * that you can move and find a point that has a view of the house a few feet north or
 * south and look at it". A trunk two metres from the eye covers a fifth of a house
 * across the street; the same trunk in the house's own parkway covers a twentieth, and
 * that one no stand on this street can avoid. An eye inside an occluder sees nothing.
 *
 * `front` is `frontage()`'s answer: the middle of the street face, its compass
 * `bearing` (outward) and its `width`.
 */
export function frontBlocked(eye, front, occluders = [], options = {}) {
  return frontView(eye, front, occluders, options).hidden;
}

/** frontBlocked's two halves: `hidden`, the whole share, and `near`, the share the
 *  trunks and posts within `nearM` of the eye alone take — the "right behind a tree"
 *  the owner reported, which a step along the walk always cures. */
export function frontView(eye, front, occluders = [], { margin = 0.15, padDeg = 4, nearM = 8, frameDeg = 32 } = {}) {
  const none = { hidden: 0, near: 0 };
  if (!eye || !front || !occluders.length) return none;
  const ne = Math.sin(front.bearing), nn = Math.cos(front.bearing);
  const eyeOut = (eye.e - front.e) * ne + (eye.n - front.n) * nn;
  if (!(eyeOut > 0.5)) return none;
  const half = Math.max(1, front.width ?? 12) / 2;
  const toward = (e, n) => Math.atan2(e - eye.e, n - eye.n);
  const mid = toward(front.e, front.n);
  const rel = (a) => Math.atan2(Math.sin(a - mid), Math.cos(a - mid));
  const a = rel(toward(front.e + nn * half, front.n - ne * half));
  const b = rel(toward(front.e - nn * half, front.n + ne * half));
  // A little air either side of the house is part of seeing it: a trunk that grazes
  // a corner from a metre off still fills the side of the frame.
  const pad = padDeg * Math.PI / 180;
  const lo = Math.min(a, b) - pad, hi = Math.max(a, b) + pad;
  // And a trunk within `nearM` of the eye is in the way anywhere in the middle of the
  // frame (±frameDeg), off the house or not: a metre beside one it still fills the
  // picture. Its share counts three times against the house's, so the stand steps
  // clear of it rather than edging until it grazes the frame's middle.
  const frame = frameDeg * Math.PI / 180;
  const nearLo = Math.min(lo, -frame), nearHi = Math.max(hi, frame);
  const spans = [], nearSpans = [];
  for (const o of occluders) {
    const r = (o.r ?? 0.3) + margin;
    const d = Math.hypot(o.e - eye.e, o.n - eye.n);
    if (d <= r) return { hidden: 1, near: 1 };
    const out = (o.e - front.e) * ne + (o.n - front.n) * nn;
    if (out <= 0 || out >= eyeOut) continue;
    const c = rel(toward(o.e, o.n)), w = Math.asin(Math.min(1, r / d));
    const isNear = d < nearM;
    const s0 = Math.max(isNear ? nearLo : lo, c - w), s1 = Math.min(isNear ? nearHi : hi, c + w);
    if (s1 > s0) (isNear ? nearSpans : spans).push([s0, s1]);
  }
  const near = 3 * union(nearSpans) / (hi - lo);
  return { hidden: Math.min(1, union(spans) / (hi - lo) + near), near: Math.min(1, near) };
}

/** The total length of a set of [from, to] intervals, overlaps counted once. */
function union(spans) {
  spans.sort((p, q) => p[0] - q[0]);
  let covered = 0, end = -Infinity;
  for (const [s0, s1] of spans) {
    if (s1 <= end) continue;
    covered += s1 - Math.max(s0, end);
    end = s1;
  }
  return covered;
}

function bboxOf(pts) {
  let e0 = Infinity, e1 = -Infinity, n0 = Infinity, n1 = -Infinity;
  for (const p of pts) {
    if (p[0] < e0) e0 = p[0];
    if (p[0] > e1) e1 = p[0];
    if (p[1] < n0) n0 = p[1];
    if (p[1] > n1) n1 = p[1];
  }
  return { e0, e1, n0, n1 };
}

/**
 * A bilinear sampler over the loaded heightfield's own arrays — the same
 * arithmetic as `Heightfield.sample()` in terrain.js (row 0 south, column 0
 * west, clamped at the edges, `fallbackY` outside), inlined because the build
 * takes over a million samples and a method call with five property walks per
 * sample is most of a slow machine's budget. Returns null when the field is not
 * loaded, and the build then goes through the terrain API instead.
 */
function fieldSampler(hf) {
  if (!hf?.loaded || !hf.data || !(hf.cols > 1) || !(hf.rows > 1) || !(hf.cellM > 0)) return null;
  const data = hf.data, cols = hf.cols, rows = hf.rows, cellM = hf.cellM;
  const oe = hf.originE, on = hf.originN, fb = hf.fallbackY ?? 0;
  const maxX = cols - 1, maxY = rows - 1;
  return (e, n) => {
    const gx = (e - oe) / cellM;
    const gy = (n - on) / cellM;
    if (gx < 0 || gy < 0 || gx > maxX || gy > maxY) return fb;
    let x0 = gx | 0; if (x0 > cols - 2) x0 = cols - 2;
    let y0 = gy | 0; if (y0 > rows - 2) y0 = rows - 2;
    const fx = gx - x0, fy = gy - y0;
    const r0 = y0 * cols + x0, r1 = r0 + cols;
    return (data[r0] * (1 - fx) + data[r0 + 1] * fx) * (1 - fy)
         + (data[r1] * (1 - fx) + data[r1 + 1] * fx) * fy;
  };
}

/**
 * fieldSampler() a row at a time (Bill's PC, 2026-11-30): the window build samples 24 million
 * points, and a call per point with the row's half of the arithmetic done again each time was
 * a third of a 1.5 s build. `row(n, base, step, off, count, out, at)` writes the height at
 * e = base + (i + off) * step for i < count into out[at + i]: exactly fieldSampler()'s value,
 * the same arithmetic in the same order with the row's part done once. Null when
 * fieldSampler() would be.
 */
function fieldRows(hf) {
  if (!fieldSampler(hf)) return null;
  const data = hf.data, cols = hf.cols, rows = hf.rows, cellM = hf.cellM;
  const oe = hf.originE, on = hf.originN, fb = hf.fallbackY ?? 0;
  const maxX = cols - 1, maxY = rows - 1;
  return (n, base, step, off, count, out, at) => {
    const gy = (n - on) / cellM;
    const rowOut = gy < 0 || gy > maxY;
    let y0 = gy | 0; if (y0 > rows - 2) y0 = rows - 2;
    const fy = gy - y0;
    const ry = y0 * cols;
    for (let i = 0; i < count; i++) {
      const e = base + (i + off) * step;
      const gx = (e - oe) / cellM;
      if (gx < 0 || rowOut || gx > maxX) { out[at + i] = fb; continue; }
      let x0 = gx | 0; if (x0 > cols - 2) x0 = cols - 2;
      const fx = gx - x0;
      const r0 = ry + x0, r1 = r0 + cols;
      out[at + i] = (data[r0] * (1 - fx) + data[r0 + 1] * fx) * (1 - fy)
         + (data[r1] * (1 - fx) + data[r1 + 1] * fx) * fy;
    }
  };
}

/**
 * A binary min-heap over cell indices keyed by f. Lazy deletion: a cell may be
 * pushed more than once and the stale copies are skipped on pop because the
 * search marks cells closed. Typed arrays that grow by doubling, so a
 * cross-town search allocates a handful of times and then never again.
 */
function makeHeap(capacity = 4096) {
  let keys = new Float64Array(capacity);
  let vals = new Int32Array(capacity);
  let size = 0;
  function grow() {
    const k2 = new Float64Array(keys.length * 2);
    const v2 = new Int32Array(vals.length * 2);
    k2.set(keys); v2.set(vals);
    keys = k2; vals = v2;
  }
  return {
    get size() { return size; },
    clear() { size = 0; },
    push(key, val) {
      if (size === keys.length) grow();
      let i = size++;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (keys[p] <= key) break;
        keys[i] = keys[p]; vals[i] = vals[p];
        i = p;
      }
      keys[i] = key; vals[i] = val;
    },
    pop() {
      const top = vals[0];
      size--;
      if (size > 0) {
        const key = keys[size];
        const val = vals[size];
        let i = 0;
        for (;;) {
          let c = 2 * i + 1;
          if (c >= size) break;
          if (c + 1 < size && keys[c + 1] < keys[c]) c++;
          if (keys[c] >= key) break;
          keys[i] = keys[c]; vals[i] = vals[c];
          i = c;
        }
        keys[i] = key; vals[i] = val;
      }
      return top;
    },
  };
}

/**
 * @param {object} o
 * @param {object} o.terrain     createTerrain()'s object: surfaceHeight, isWater, heightfield
 * @param {object} o.streets     createStreets()'s object: records[] with path/drawn/widths
 * @param {Array<{id:string, pts:number[][]}>} o.footprints  walker obstacles (footprintsFrom)
 * @param {Array<{id:string, y:number, pts:number[][]}>} o.decks  walkable decks (decksFrom + layers)
 * @param {(e:number,n:number)=>number} [o.surfaceAt]  the walker's floor sampler (decks included)
 * @param {number} [o.cell=2]    grid pitch in metres
 * @param {number} [o.radius=0.34]  WALK.radius — the capsule half-width
 * @param {number} [o.stepUp=0.35]  WALK.stepUp — the plank-walk rule
 * @param {number} [o.inflate=0.6]  extra clearance around footprints beyond the radius
 * @param {number} [o.passageNeed=0]  the headroom a footprint's passage lane must clear to be
 *   walked (T-3264: the walker's eye plus its margin; a lower soffit stays a wall)
 * @param {(e:number,n:number)=>boolean} [o.standClear]  T-3691: false where a body may not
 *   stand (a 1904 house's stoop, area walls and railings, house-barriers.js); a side stand
 *   (standOff's second look) is never put there
 */
export function createRouter({
  terrain = null, streets = null, footprints = [], decks = [], surfaceAt = null,
  streetGrid = null, walks = [], occluders = null, standClear = null,
  cell = 2, radius = 0.34, stepUp = 0.35, inflate = 0.6, passageNeed = 0,
  maxCells = WHOLE_GRID_MAX_CELLS, windowCells = WINDOW_CELLS, focus = null, extra = null,
  sliceMs = SLICE_MS, scratchRestMs = null,
} = {}) {
  const stats = {
    cells: 0, blocked: 0, streetCells: 0, deckCells: 0, fineCells: 0,
    /** T-3691: true when the world is too big for one grid and a window round the visitor is kept. */
    windowed: false, recentres: 0, world: null,
    buildMs: 0, lastPlanMs: 0, lastExpanded: 0, plans: 0,
    /** True when SHORE_Y disagreed with terrain.isWater() and the slow path ran. */
    shoreMismatch: false,
    /** 'field' when the heightfield arrays were sampled inline, else 'api'. */
    sampler: null,
  };
  /** The lazily built grid, or null. */
  let grid = null;
  const fronts = new Map();
  const stands = new Map();
  /** T-3263 — the trunks and posts a stand must see past: `occluders` is an array of
   *  { e, n, r } or a function answering one (main.js reads the live tree layers). A
   *  new array is a new street, so the stands chosen against the old one are dropped. */
  let occludersSeen = null;
  function occluderList() {
    const list = (typeof occluders === 'function' ? occluders() : occluders) ?? [];
    if (list !== occludersSeen) { occludersSeen = list; stands.clear(); }
    return list;
  }

  // ---------------------------------------------------------------- build

  /** The metre bounds the grid covers: the heightfield, widened to take in any
   *  footprint or street that lies past its edge (the terrain answers a flat
   *  fallback there and the walker walks it, so the planner should too). */
  function bounds() {
    const hf = terrain?.heightfield;
    let e0, e1, n0, n1;
    if (hf?.loaded && hf.widthM > 0) {
      e0 = hf.originE; e1 = hf.originE + hf.widthM;
      n0 = hf.originN; n1 = hf.originN + hf.depthM;
    } else {
      e0 = -320; e1 = 320; n0 = -400; n1 = 400;
    }
    const take = (b, pad) => {
      if (!b || !Number.isFinite(b.e0) || !Number.isFinite(b.n0)) return;
      e0 = Math.min(e0, b.e0 - pad); e1 = Math.max(e1, b.e1 + pad);
      n0 = Math.min(n0, b.n0 - pad); n1 = Math.max(n1, b.n1 + pad);
    };
    for (const fp of footprints) if (fp?.pts?.length >= 3) take(bboxOf(fp.pts), 30);
    for (const d of decks) if (d?.pts?.length >= 3) take(bboxOf(d.pts), 30);
    for (const r of streets?.records ?? []) take(r.bounds, 10);
    for (const r of streetGrid?.carriageways ?? []) take(bboxOf(r.polygon_local_m ?? []), 30);
    return { e0, e1, n0, n1 };
  }

  // T-3691 (the owner, 2026-11-21, on his phone: the Great Fire and The Last Sunday would not
  // start): 1871's heightfield is 10.8 x 11.45 km, so the whole-world grid at 1 m was 124
  // million cells, 2.9 GB of arrays and 12 s, built by the first stand check of a jaunt. A world
  // over `maxCells` keeps a WINDOW instead: `windowCells` round the visitor (`focus()`, null
  // while flying), moved when the visitor nears its edge, its arrays reused. Off the window the
  // planner answers as it does before it is built: no plan (travel flies), nothing blocked.
  // 1812, 1835 and 1904 fit under `maxCells` and keep their whole grid, unchanged.
  let world = null, windowed = false, pool = null;
  function measureWorld() {
    if (world) return;
    world = bounds();
    const cols = Math.max(2, Math.ceil((world.e1 - world.e0) / cell));
    const rows = Math.max(2, Math.ceil((world.n1 - world.n0) / cell));
    windowed = cols * rows > maxCells;
    stats.windowed = windowed;
    stats.world = { ...world, cols, rows };
  }
  /** The window's metre bounds, centred on (e, n) as near as the world's edges allow. */
  function windowAt(e, n) {
    const want = Math.max(4, Math.floor(typeof windowCells === 'function' ? windowCells() : windowCells));
    const wc = Math.max(2, Math.ceil((world.e1 - world.e0) / cell)), wr = Math.max(2, Math.ceil((world.n1 - world.n0) / cell));
    const side = Math.floor(Math.sqrt(want));
    const cols = Math.min(wc, side), rows = Math.min(wr, Math.floor(want / cols));
    const fit = (c, lo, cells, total) => {
      const span = cells * cell, start = Math.round((c - span / 2 - lo) / cell) * cell + lo;
      return Math.min(Math.max(start, lo), lo + Math.max(0, total * cell - span));
    };
    const e0 = fit(e, world.e0, cols, wc), n0 = fit(n, world.n0, rows, wr);
    return { e0, e1: e0 + cols * cell, n0, n1: n0 + rows * cell, cols, rows };
  }
  const inWorld = (e, n) => e >= world.e0 && e < world.e1 && n >= world.n0 && n < world.n1;
  /** The points are well inside the window: HOLD_MARGIN_M (at most a quarter of its width)
   *  from each edge, except an edge that is the world's own (nothing past it to move toward). */
  function holds(g, ...pts) {
    const w = g.cols * cell, h = g.rows * cell, x1 = g.e0 + w, y1 = g.n0 + h;
    const me = Math.min(HOLD_MARGIN_M, w / 4), mn = Math.min(HOLD_MARGIN_M, h / 4);
    return pts.every(p => (g.e0 <= world.e0 || p.e >= g.e0 + me) && (x1 >= world.e1 || p.e <= x1 - me)
      && (g.n0 <= world.n0 || p.n >= g.n0 + mn) && (y1 >= world.n1 || p.n <= y1 - mn));
  }
  /** A walk the visitor asks for: the window is moved to hold both ends when it can (a
   *  leg under about 1.9 km on a phone, 2.9 km on a computer), so a jaunt's walk across
   *  downtown is walked; a longer one is flown. True when the grid holds both ends. */
  function cover(a, b) { return drain(coverSteps([a, b])); }
  /** cover() for any points (the visitor, where a hop starts, where it ends), as steps: the
   *  window that holds them all, centred on their box, built a slice at a time in a job. */
  function* coverSteps(pts) {
    finishBuilding();
    measureWorld();
    // A whole-world grid holds every point once it is built (T-4164: built here, as a job may).
    if (!windowed) { if (!grid) yield* buildTracked(world); return true; }
    const ok = (q) => q && Number.isFinite(q.e) && Number.isFinite(q.n) && inWorld(q.e, q.n);
    if (!pts.every(ok)) return false;
    if (grid && holds(grid, ...pts)) return true;
    const w = windowFor(pts);
    if (!w) return false;
    moving();
    yield* buildTracked(w, w);
    return true;
  }
  /** The window centred on the points' box, when it holds them all; else null. */
  function windowFor(pts) {
    let e0 = Infinity, e1 = -Infinity, n0 = Infinity, n1 = -Infinity;
    for (const p of pts) { e0 = Math.min(e0, p.e); e1 = Math.max(e1, p.e); n0 = Math.min(n0, p.n); n1 = Math.max(n1, p.n); }
    const w = windowAt((e0 + e1) / 2, (n0 + n1) / 2);
    return holds(w, ...pts) ? w : null;
  }
  /** HOPS (T-4164): how far along the goal's line a hop is tried (of the most a window holds),
   *  and how far round that point an open cell is looked for. */
  const HOP_TRIES = [1, 0.7, 0.45];
  const HOP_SNAP_CELLS = 80;
  /** The point `f` of the way from `a` toward `b` that is the furthest one window holding `a`
   *  and `keep` can also hold; null when none holds even `a` and `keep`. */
  function reachToward(a, b, keep, f = 1) {
    const at = (t) => ({ e: a.e + (b.e - a.e) * t, n: a.n + (b.n - a.n) * t });
    if (!windowFor([a, ...keep])) return null;
    let lo = 0, hi = 1;
    for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (windowFor([a, at(mid), ...keep])) lo = mid; else hi = mid; }
    return lo > 0 ? at(lo * f) : null;
  }
  /** The window is about to move: what was found in the old one goes with it. */
  function moving() {
    if (grid) { stats.recentres++; fronts.clear(); stands.clear(); gateLines.clear(); }
    grid = null;
  }

  /** T-3691: the extra layer's features within `b`, its buildings bucketed for near lookups. */
  function buildExtra(b) {
    const got = typeof extra === 'function' ? extra({ e0: b.e0 - 60, e1: b.e1 + 60, n0: b.n0 - 60, n1: b.n1 + 60 }) : null;
    if (!got) return null;
    const fps = (got.footprints ?? []).filter(f => f?.pts?.length >= 3);
    const buckets = new Map();
    for (const f of fps) {
      const bb = f.bbox ?? bboxOf(f.pts);
      for (let i = Math.floor(bb.e0 / EXTRA_BUCKET_M); i <= Math.floor(bb.e1 / EXTRA_BUCKET_M); i++) {
        for (let j = Math.floor(bb.n0 / EXTRA_BUCKET_M); j <= Math.floor(bb.n1 / EXTRA_BUCKET_M); j++) {
          const key = `${i},${j}`;
          if (!buckets.has(key)) buckets.set(key, []);
          buckets.get(key).push(f);
        }
      }
    }
    return { footprints: fps, streets: got.streets ?? [], walks: got.walks ?? [], buckets };
  }
  /** The street records the grid was painted with: the layer's own and any extra's. */
  const streetRecords = () => grid?.records ?? streets?.records ?? [];
  /** Every footprint whose box comes within `pad` of the box (e0..e1, n0..n1). */
  function footprintsIn(e0, e1, n0, n1, pad) {
    const out = footprints.filter(f => {
      const b = bboxOf(f.pts);
      return b.e1 + pad >= e0 && b.e0 - pad <= e1 && b.n1 + pad >= n0 && b.n0 - pad <= n1;
    });
    const ex = grid?.ex;
    if (!ex) return out;
    const seen = new Set();
    for (let i = Math.floor((e0 - pad) / EXTRA_BUCKET_M); i <= Math.floor((e1 + pad) / EXTRA_BUCKET_M); i++) {
      for (let j = Math.floor((n0 - pad) / EXTRA_BUCKET_M); j <= Math.floor((n1 + pad) / EXTRA_BUCKET_M); j++) {
        for (const f of ex.buckets.get(`${i},${j}`) ?? []) {
          if (seen.has(f)) continue;
          seen.add(f);
          const b = f.bbox ?? bboxOf(f.pts);
          if (b.e1 + pad >= e0 && b.e0 - pad <= e1 && b.n1 + pad >= n0 && b.n0 - pad <= n1) out.push(f);
        }
      }
    }
    return out;
  }

  // ---------------------------------------------------------------- off the frame (T-4164)

  // The owner, 2026-12-12 (T-4164, leftovers of PRs 2227, 2285, 2490, 2545 and 2585): a long
  // trip froze the page while its way was found, 1-3.4 s for a Go to across 1871 (the window
  // moved, then the search), 2.4-2.8 s for a 3 km walk in 1812, 1.5-2.8 s for a far Follow,
  // and 1812's people setting off together planned their long ways in one frame. A plan can
  // now be made as a JOB: its steps (moving the window, each search) run a slice of SLICE_MS
  // at a time between frames, and the plan comes back by a promise. A job's search keeps its
  // own scratch, a hash of only the cells it touches (searchSteps), so the plans made in the
  // frame meanwhile (the town's people) leave it alone; a window a job is building is not there
  // for anyone else until it is done (plan() answers as off the window: null), and whoever
  // cannot wait (a stand, a blocked test) has it finished in the frame.
  const clock = { until: Infinity };
  /** True when the slice a job runs in is spent (never in the frame: `until` is Infinity). */
  const over = () => clock.until !== Infinity && now() > clock.until;
  /** A generator run to its end at once. */
  function drain(it) { let r; do { r = it.next(); } while (!r.done); return r.value; }
  /** The build a job left between slices, or null. */
  let building = null;
  function* buildTracked(b, dims = null) {
    const it = buildSteps(b, dims);
    building = it;
    try { return yield* it; } finally { if (building === it) building = null; }
  }
  /** T-4164: a job is moving the window (no grid until it is built) and this is the frame asking. */
  const movingInJob = () => !!building && !jobActive && windowed && grid === null;
  /** Finish, in the frame, a build a job started (someone needs the grid now). */
  function finishBuilding() {
    if (!building) return;
    const it = building;
    const until = clock.until;
    clock.until = Infinity;
    try { drain(it); } finally { clock.until = until; if (building === it) building = null; }
    stats.buildsFinishedInFrame = (stats.buildsFinishedInFrame ?? 0) + 1;
  }
  /** The grid changed under a job between its slices (a window moved in the frame): start again. */
  const STALE = Symbol('stale');
  let jobActive = false;
  const jobs = [];
  let slicing = false;
  let tickPort = null;
  let sliceEnd = 0;
  function schedule() {
    if (slicing || !jobs.length) return;
    slicing = true;
    if (typeof window !== 'undefined' && typeof MessageChannel === 'function') {
      if (!tickPort) {
        const ch = new MessageChannel();
        ch.port1.onmessage = runSlice;
        tickPort = ch.port2;
      }
      tickPort.postMessage(0);
    } else if (typeof setTimeout === 'function') setTimeout(runSlice, 0);
    else { slicing = false; flush(); }
  }
  function step(job) {
    try {
      job.it ??= job.make();
      const r = job.it.next();
      if (!r.done) return false;
      job.value = r.value; job.ok = true;
      job.resolve(r.value);
    } catch (error) {
      job.it = null;
      if (error === STALE && job.restarts++ < 2) { stats.jobRestarts = (stats.jobRestarts ?? 0) + 1; return false; }
      if (error === STALE) {
        // Moved under it three times: made in the frame, as before jobs.
        const until = clock.until; clock.until = Infinity;
        try { job.value = drain(job.make()); } catch (e2) { job.value = null; } finally { clock.until = until; }
        job.ok = true;
        job.resolve(job.value);
      } else job.reject(error);
    }
    return true;
  }
  function runSlice() {
    slicing = false;
    const t0 = now();
    // The page's own time since the last slice (a frame, other tasks) sets this one's length.
    const gap = sliceEnd ? t0 - sliceEnd : 0;
    clock.until = t0 + Math.max(sliceMs, Math.min(gap * 0.5, Math.max(SLICE_MAX_MS, gap * 0.25)));
    jobActive = true;
    try {
      while (jobs.length && now() < clock.until) {
        const job = jobs[0];
        if (job.cancelled) { jobs.shift(); job.resolve(null); continue; }
        if (step(job)) jobs.shift();
      }
    } finally { clock.until = Infinity; jobActive = false; }
    sliceEnd = now();
    stats.jobMs = (stats.jobMs ?? 0) + (sliceEnd - t0);
    if (!jobs.length) sliceEnd = 0;
    schedule();
  }
  /** Every job waiting, run to its end now (a harness; travel's simulate()). */
  function flush() {
    jobActive = true;
    try {
      while (jobs.length) {
        const job = jobs.shift();
        if (job.cancelled) { job.resolve(null); continue; }
        while (!step(job)) { /* to its end */ }
      }
    } finally { jobActive = false; }
  }
  /**
   * A job: `make()` gives its steps; the promise has their answer. `cancel()` drops it.
   * `tryMs`: with nothing else waiting, the job is first run in the frame for that long, and a
   * job that ends in it is answered there and then: the promise says `settled` and holds its
   * `value`, so a caller can go on at once (a short walk starts in the frame, as before).
   */
  function later(make, tryMs = 0) {
    let resolve, reject;
    const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
    const job = { make, it: null, resolve, reject, restarts: 0, cancelled: false, value: undefined };
    promise.cancel = () => { job.cancelled = true; };
    if (tryMs > 0 && !jobs.length && !jobActive && !building) {
      const until = clock.until;
      clock.until = now() + tryMs;
      jobActive = true;
      let ended = false;
      try { ended = step(job); } finally { clock.until = until; jobActive = false; }
      if (ended && job.ok) { promise.settled = true; promise.value = job.value; return promise; }
      if (ended) return promise;   // rejected
    }
    jobs.push(job);
    schedule();
    return promise;
  }

  /** The grid built at once (the first plan, a harness's warm(), a window moved by a plan made in
   *  the frame): buildSteps() run to its end. */
  function build(b = bounds(), dims = null) { return drain(buildSteps(b, dims)); }

  /**
   * OFF THE FRAME (T-4164). The grid's build as steps: a generator that gives way (`yield`) where
   * the slice it runs in is spent (`over()`), between rows, streets, footprints and passes. Run
   * to its end in one go by build(), or a slice at a time between frames by a job (below). What
   * it builds is the same either way; `buildMs` is the work's own time, not the wall's.
   */
  function* buildSteps(b = bounds(), dims = null) {
    let t0 = now(), busy = 0;
    const pause = function* () { busy += now() - t0; yield; t0 = now(); };
    const cols = dims?.cols ?? Math.max(2, Math.ceil((b.e1 - b.e0) / cell));
    const rows = dims?.rows ?? Math.max(2, Math.ceil((b.n1 - b.n0) / cell));
    const N = cols * rows;
    // A moved window is the same size: its arrays are cleared and reused, never a second set
    // alongside the first (the GC need not keep up with a walk across the city).
    const reuse = windowed && pool?.N === N ? pool : null;
    if (reuse) { reuse.cls.fill(0); reuse.fine.fill(0); reuse.network.fill(0); reuse.scratch?.seen.fill(0); reuse.scratch?.done.fill(0); }
    const cls = reuse?.cls ?? new Uint8Array(N);
    const hgt = reuse?.hgt ?? new Float32Array(N);
    /** 1 where the cell needs EXACT tests: it touches water at any of its five
     *  samples, or a deck polygon's bbox touches it (a deck edge may cut through
     *  it). Cell-scale answers are trusted everywhere else. */
    const fine = reuse?.fine ?? new Uint8Array(N);
    // Bit 1: roadway/bridge; bit 2: footway/shoulder. Kept separate from cost:
    // lowering a cell's cost must never turn a sidewalk into a horse route.
    const network = reuse?.network ?? new Uint8Array(N);
    const e0 = b.e0;
    const n0 = b.n0;
    // T-3691: what a layer outside the registry lays within these bounds (1871's context city:
    // its buildings, which the walker meets, its streets and its plank walks and crossings).
    const ex = buildExtra(b);
    const records = ex ? [...(streets?.records ?? []), ...ex.streets] : (streets?.records ?? []);
    const allFootprints = ex ? footprints.concat(ex.footprints) : footprints;
    const cE = (i) => e0 + (i + 0.5) * cell;
    const cN = (j) => n0 + (j + 0.5) * cell;

    const fast = fieldSampler(terrain?.heightfield);
    const surf = fast ?? (terrain?.surfaceHeight ? (e, n) => terrain.surfaceHeight(e, n) : () => 0);
    stats.sampler = fast ? 'field' : 'api';

    // Water classification from the epoch's shoreline height, verified against
    // the terrain's own isWater() on every 61st node; on any disagreement every
    // node is asked through the API instead.
    const shoreY = terrain?.shoreY ?? SHORE_Y;
    let waterOf = (e, n, h) => h < shoreY;
    stats.shoreMismatch = false;
    if (terrain?.isWater) {
      const NC = cols + 1, NR = rows + 1;
      let mismatch = false;
      for (let k = 0; k < NC * NR && !mismatch; k += 61) {
        const e = e0 + (k % NC) * cell, n = n0 + ((k / NC) | 0) * cell;
        if (terrain.isWater(e, n) !== (surf(e, n) < shoreY)) mismatch = true;
      }
      if (mismatch) { stats.shoreMismatch = true; waterOf = (e, n) => terrain.isWater(e, n); }
    }

    // 1. Node water flags — (cols+1) x (rows+1) samples at the cell corners —
    //    then per cell: the centre height, and blocked when the centre or any
    //    corner is water (a deck may unblock it below).
    const NC = cols + 1;
    const nodeWet = new Uint8Array(NC * (rows + 1));
    const rowOf = fast ? fieldRows(terrain.heightfield) : null;
    const rowH = rowOf ? new Float64Array(NC) : null;
    for (let j = 0; j <= rows; j++) {
      if ((j & 7) === 0 && over()) yield* pause();
      const n = n0 + j * cell;
      const row = j * NC;
      if (rowOf) rowOf(n, e0, cell, 0, NC, rowH, 0);
      for (let i = 0; i <= cols; i++) {
        const e = e0 + i * cell;
        if (waterOf(e, n, rowOf ? rowH[i] : surf(e, n))) nodeWet[row + i] = 1;
      }
    }
    for (let j = 0; j < rows; j++) {
      if ((j & 7) === 0 && over()) yield* pause();
      const n = cN(j);
      const row = j * cols;
      const nr0 = j * NC, nr1 = nr0 + NC;
      if (rowOf) rowOf(n, e0, cell, 0.5, cols, rowH, 0);
      for (let i = 0; i < cols; i++) {
        const e = cE(i);
        const h = rowOf ? rowH[i] : surf(e, n);
        const k = row + i;
        hgt[k] = h;
        if (nodeWet[nr0 + i] | nodeWet[nr0 + i + 1] | nodeWet[nr1 + i] | nodeWet[nr1 + i + 1]
            || waterOf(e, n, h)) {
          fine[k] = 1;
          cls[k] = CLS_BLOCKED;
        }
      }
    }

    // Cell index range covering a metre bbox, clamped to the grid.
    const span = (bb, pad) => ({
      i0: Math.max(0, Math.floor((bb.e0 - pad - e0) / cell)),
      i1: Math.min(cols - 1, Math.floor((bb.e1 + pad - e0) / cell)),
      j0: Math.max(0, Math.floor((bb.n0 - pad - n0) / cell)),
      j1: Math.min(rows - 1, Math.floor((bb.n1 + pad - n0) / cell)),
    });
    // Lower a cell's cost class; never touches a blocked cell.
    const lower = (k, c) => {
      const cur = cls[k];
      if (cur === CLS_BLOCKED) return;
      if (COST[c] < COST[cur]) cls[k] = c;
    };

    // 2. Decks: a floor the heightfield does not carry. Over water the deck
    //    unblocks the cell; over land it is simply a cheap surface. The height
    //    is the walker's own answer where main.js hands one over, so a plan
    //    ends on exactly the plank the boot will stand on; otherwise the same
    //    rule walker.surfaceAt() states (highest deck; over land the higher of
    //    deck and ground). A deck unblocks a wet cell only when its CENTRE is
    //    on the deck; the string-pull re-tests exact points on such cells.
    const deckBoxes = [];
    for (const d of decks) {
      if (over()) yield* pause();
      if (!(d?.pts?.length >= 3) || typeof d.y !== 'number') continue;
      const bb = bboxOf(d.pts);
      deckBoxes.push({ ...d, ...bb });
      const s = span(bb, 0);
      for (let j = s.j0; j <= s.j1; j++) {
        const n = cN(j);
        for (let i = s.i0; i <= s.i1; i++) {
          const e = cE(i);
          const k = j * cols + i;
          fine[k] = 1;
          if (!inside(e, n, d.pts)) continue;
          if (!String(d.id).includes('__footway') && !String(d.id).includes('wharf')) network[k] |= 3;
          if (surfaceAt) {
            hgt[k] = surfaceAt(e, n);
          } else if (cls[k] === CLS_BLOCKED) {
            hgt[k] = deckHeightAt(d, e, n); // over water: the sampled deck wins
          } else {
            hgt[k] = Math.max(hgt[k], deckHeightAt(d, e, n));
          }
          if (cls[k] === CLS_BLOCKED) cls[k] = CLS_DECK;
          else lower(k, CLS_DECK);
        }
      }
    }

    // 3. Streets. Corridor first (the platted right-of-way around `path`), then
    //    the worn track (around the drawn line, or the plat when none is drawn)
    //    which is cheaper and so wins where they overlap.
    const paint = (line, half, c, mask = 0) => {
      if (!Array.isArray(line) || line.length < 2) return;
      for (let s = 1; s < line.length; s++) {
        const ax = line[s - 1][0], ay = line[s - 1][1];
        const bx = line[s][0], by = line[s][1];
        const sp = span({
          e0: Math.min(ax, bx), e1: Math.max(ax, bx),
          n0: Math.min(ay, by), n1: Math.max(ay, by),
        }, half);
        // Only the cells of each row within `half` of the segment's LINE can be within `half`
        // of the segment: a slanting street's band, not its whole padded box (Bill's PC: most
        // of a 1871 window build's segDist calls). A cell's own margin either side; the test
        // below is unchanged.
        const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy);
        const slants = L > 0 && Math.abs(dy) > 1e-9 * L;
        for (let j = sp.j0; j <= sp.j1; j++) {
          const n = cN(j);
          let i0 = sp.i0, i1 = sp.i1;
          if (slants) {
            const xa = ax + ((n - ay) * dx - half * L) / dy, xb = ax + ((n - ay) * dx + half * L) / dy;
            i0 = Math.max(i0, Math.floor((Math.min(xa, xb) - e0) / cell - 0.5) - 1);
            i1 = Math.min(i1, Math.ceil((Math.max(xa, xb) - e0) / cell - 0.5) + 1);
          }
          for (let i = i0; i <= i1; i++) {
            if (segDist(cE(i), n, ax, ay, bx, by) <= half) {
              lower(j * cols + i, c);
              if (c === CLS_CROSSING && cls[j * cols + i] !== CLS_BLOCKED) cls[j * cols + i] = c;
              network[j * cols + i] |= mask;
            }
          }
        }
      }
    };
    for (const r of records) { paint(r.path, (r.corridor_width_m ?? 24.384) * 0.5, CLS_CORRIDOR, 2); if (over()) yield* pause(); }
    for (const r of records) { paint(r.drawn ?? r.path, (r.track_width_m ?? 6) * 0.5, CLS_TRACK, 1); if (over()) yield* pause(); }
    const paintPolygon = (pts, c, mask) => {
      if (!pts?.length) return;
      const s = span(bboxOf(pts), 0);
      for (let j = s.j0; j <= s.j1; j++) for (let i = s.i0; i <= s.i1; i++) {
        if (!inside(cE(i), cN(j), pts)) continue;
        const k = j * cols + i;
        if (cls[k] !== CLS_BLOCKED) cls[k] = c;
        network[k] |= mask;
      }
    };
    for (const r of streetGrid?.carriageways ?? []) for (const q of r.quads_local_m ?? []) paintPolygon(q, CLS_TRACK, 1);
    for (const f of streetGrid?.faces ?? []) for (const q of f.bands?.walk ?? []) paintPolygon(q, CLS_WALK, 2);
    // Join sidewalk ends at intersections, including the short curb/parkway
    // gaps. These are navigation crossings, not new historical paving claims.
    const ends = (streetGrid?.faces ?? []).flatMap(f => (f.bands?.walk ?? []).flatMap(q => {
      const a = [(q[0][0] + q[3][0]) / 2, (q[0][1] + q[3][1]) / 2];
      const b = [(q[1][0] + q[2][0]) / 2, (q[1][1] + q[2][1]) / 2];
      return [{ p: a, other: b, face: f.id }, { p: b, other: a, face: f.id }];
    }));
    for (let i = 0; i < ends.length; i++) for (let j = i + 1; j < ends.length; j++) {
      if (j === i + 1 && over()) yield* pause();
      const a = ends[i], b = ends[j], d = Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1]);
      if (a.face === b.face || d < 0.1 || d > 26) continue;
      const len = Math.hypot(a.other[0] - a.p[0], a.other[1] - a.p[1]);
      const along = Math.abs(((b.p[0] - a.p[0]) * (a.other[0] - a.p[0])
        + (b.p[1] - a.p[1]) * (a.other[1] - a.p[1])) / (d * len));
      if (along < 0.15 || along > 0.98) paint([a.p, b.p], 0.8, CLS_CORRIDOR, 2);
    }
    for (const w of ex ? walks.concat(ex.walks) : walks) {
      paint(w.centreline_local_enu_m, (w.width_m ?? 1.22) / 2, w.kind === 'board_crossing' ? CLS_CROSSING : CLS_WALK, 2);
      if (over()) yield* pause();
    }

    // 4. Footprints, inflated by the capsule radius plus a margin so a planned
    //    point never sits where pushOut() would immediately move it. Per
    //    polygon over its own bbox — never every polygon per cell.
    // Cover the whole cell, not only its centre: a thin wall or rotated corner
    // between centres must not disappear from the planner's blocked mask.
    const R = radius + inflate + cell * Math.SQRT1_2;
    let fpCount = 0;
    for (const fp of allFootprints) {
      if ((++fpCount & 15) === 0 && over()) yield* pause();
      if (!(fp?.pts?.length >= 3)) continue;
      // T-3405: what the walker meets is what the planner refuses (walker.js pushOut).
      // A parade is ground; an enclosure (a fort's stockade, fort-gates.js) is its walls,
      // not its plan, and a gateway's span is planned as open: a walking ride opens a
      // shut gate as it comes to it (travel.js), the way a visitor would. The leaves of
      // an open gate stand out from their jambs and are walls like any other.
      if (fp.ground) continue;
      if (Array.isArray(fp.walls)) {
        for (const w of fp.walls) {
          if (w.span) continue;
          const r = R + (w.half ?? 0);
          const s = span(bboxOf([w.a, w.b]), r);
          for (let j = s.j0; j <= s.j1; j++) {
            const n = cN(j);
            for (let i = s.i0; i <= s.i1; i++) {
              if (cls[j * cols + i] === CLS_BLOCKED) continue;   // already: nothing to set
              const e = cE(i);
              if (segDist(e, n, w.a[0], w.a[1], w.b[0], w.b[1]) < r) cls[j * cols + i] = CLS_BLOCKED;
            }
          }
        }
        continue;
      }
      const s = span(bboxOf(fp.pts), R);
      for (let j = s.j0; j <= s.j1; j++) {
        const n = cN(j);
        for (let i = s.i0; i <= s.i1; i++) {
          if (cls[j * cols + i] === CLS_BLOCKED) continue;   // already: nothing to set
          const e = cE(i);
          if (inside(e, n, fp.pts) || boundaryWithin(e, n, fp.pts, R)) cls[j * cols + i] = CLS_BLOCKED;
        }
      }
    }
    // 4b. T-3264: a passage the walker may use (walker.js laneAt: Glessner's carriage
    //    passage) is reopened through its footprint, cell centres held the capsule's
    //    width off the passage's side walls, so a route plans what the walker walks.
    for (const fp of allFootprints) {
      if ((++fpCount & 63) === 0 && over()) yield* pause();
      for (const lane of lanesOf(fp)) {
        const s = span(bboxOf(lane.lane), 0);
        for (let j = s.j0; j <= s.j1; j++) {
          const n = cN(j);
          for (let i = s.i0; i <= s.i1; i++) {
            const e = cE(i), k = j * cols + i;
            if (fine[k] || !inLane(lane, e, n, radius + inflate)) continue;
            cls[k] = CLS_OPEN;
          }
        }
      }
    }
    // 4c. T-3405: a fort's gateway (fort-gates.js) is often no wider than the walker's
    //    capsule plus the margins step 4 adds, and the 1812 fort's runs on between its
    //    two barracks (1.89 m). So each gateway is reopened as a channel about a cell wide
    //    down its middle, GATE_LANE_M either side of its span, wherever the cell is
    //    outside every other footprint; plan() then walks a route that uses it through
    //    the gateway's middle (throughGates), where the capsule clears both jambs.
    for (const fp of allFootprints) {
      if ((++fpCount & 63) === 0 && over()) yield* pause();
      for (const w of Array.isArray(fp.walls) ? fp.walls : []) {
        if (!w.span) continue;
        const lane = gateLine(w);
        if (!lane) continue;
        const box = bboxOf(lane.lane);
        const near = allFootprints.filter(f => {
          if (f.ground) return false;
          const b = bboxOf(f.pts);
          return b.e1 >= box.e0 && b.e0 <= box.e1 && b.n1 >= box.n0 && b.n0 <= box.n1;
        });
        const s = span(box, 0);
        for (let j = s.j0; j <= s.j1; j++) {
          const n = cN(j);
          for (let i = s.i0; i <= s.i1; i++) {
            const e = cE(i), k = j * cols + i;
            if (fine[k] || cls[k] !== CLS_BLOCKED || !inside(e, n, lane.lane)) continue;
            // Within half a cell's diagonal of the line, so a gateway askew to the grid
            // still makes a channel joined edge to edge, not corner to corner.
            if (Math.abs((e - lane.mid[0]) * lane.u[0] + (n - lane.mid[1]) * lane.u[1]) > cell * Math.SQRT1_2 + 1e-6) continue;
            // Never inside a building, nor inside a wall's own thickness.
            if (near.some(f => Array.isArray(f.walls)
              ? f.walls.some(x => !x.span && segDist(e, n, x.a[0], x.a[1], x.b[0], x.b[1]) < (x.half ?? 0))
              : inside(e, n, f.pts))) continue;
            cls[k] = CLS_OPEN;
          }
        }
      }
    }

    let blocked = 0, streetCells = 0, deckCells = 0, fineCells = 0;
    for (let k = 0; k < N; k++) {
      if ((k & 0xfffff) === 0 && over()) yield* pause();
      const c = cls[k];
      if (fine[k]) fineCells++;
      if (c === CLS_BLOCKED) blocked++;
      else if (c === CLS_TRACK || c === CLS_CORRIDOR) streetCells++;
      else if (c === CLS_DECK) deckCells++;
    }
    stats.cells = N; stats.blocked = blocked; stats.streetCells = streetCells;
    stats.deckCells = deckCells; stats.fineCells = fineCells;

    grid = {
      cols, rows, N, e0, n0, cls, hgt, fine, network, deckBoxes, surf, waterOf,
      scratch: reuse?.scratch ?? null, gen: 0,   // the searches' own arrays (scratchOf)
      heap: makeHeap(),
      reach: [],   // T-3695: reach sets of plain searches that ran out (remember)
      records, ex,
    };
    if (windowed) pool = grid;
    estimateFor(grid);
    stats.buildMs = busy + now() - t0;
    return grid;
  }

  /** The grid, built (or, windowed, moved to the visitor) as needed. `at` is the point the
   *  caller asks about: the first window is built round it when there is no visitor to follow,
   *  and with `pin` (a building's stand or front, asked for by Go to) the window goes to it. */
  function ensure(at = null, pin = false) {
    // A window a job is building is finished here, in the frame, for whoever cannot wait; a job's
    // own lookups keep the window the job is planning in.
    finishBuilding();
    if (jobActive && grid) return grid;
    return drain(ensureSteps(at, pin));
  }
  function* ensureSteps(at = null, pin = false) {
    finishBuilding();
    measureWorld();
    if (!windowed) return grid ?? (yield* buildTracked(world));
    const ok = (q) => q && Number.isFinite(q.e) && Number.isFinite(q.n) && inWorld(q.e, q.n);
    let c = null;
    if (pin && ok(at)) {
      const m = PIN_MARGIN_M;
      if (grid && at.e >= grid.e0 + m && at.e <= grid.e0 + grid.cols * cell - m
        && at.n >= grid.n0 + m && at.n <= grid.n0 + grid.rows * cell - m) return grid;
      c = at;
    } else {
      const p = typeof focus === 'function' ? focus() : null;
      const centre = ok(p) ? p : null;
      if (grid && (!centre || holds(grid, centre))) return grid;
      c = centre ?? (ok(at) ? at : { e: (world.e0 + world.e1) / 2, n: (world.n0 + world.n1) / 2 });
    }
    const w = windowAt(c.e, c.n);
    moving();
    return yield* buildTracked(w, w);
  }

  // ---------------------------------------------------------------- lookups

  const cellI = (e) => Math.floor((e - grid.e0) / cell);
  const cellJ = (n) => Math.floor((n - grid.n0) / cell);
  const inGrid = (i, j) => i >= 0 && j >= 0 && i < grid.cols && j < grid.rows;
  const centreE = (i) => grid.e0 + (i + 0.5) * cell;
  const centreN = (j) => grid.n0 + (j + 0.5) * cell;

  /** Cell index for a metre point, or -1 outside the grid. */
  function indexAt(e, n) {
    const i = cellI(e), j = cellJ(n);
    return inGrid(i, j) ? j * grid.cols + i : -1;
  }

  /**
   * The nearest free cell to (e, n) within `maxCells` rings, searched ring by
   * ring and choosing the closest hit in the first ring that has one. Optional
   * `want` restricts the hit to one class (used to find the street track).
   */
  function nearestCell(e, n, maxCells, want = -1, accept = null) {
    const ci = cellI(e), cj = cellJ(n);
    const { cols, rows, cls } = grid;
    for (let r = 0; r <= maxCells; r++) {
      let best = -1, bestD = Infinity;
      const i0 = ci - r, i1 = ci + r, j0 = cj - r, j1 = cj + r;
      for (let j = j0; j <= j1; j++) {
        if (j < 0 || j >= rows) continue;
        const ring = (j === j0 || j === j1);
        const step = ring ? 1 : (i1 - i0 || 1);
        for (let i = i0; i <= i1; i += step) {
          if (i < 0 || i >= cols) continue;
          const k = j * cols + i;
          const c = cls[k];
          if (want >= 0 ? c !== want : c === CLS_BLOCKED) continue;
          const d = Math.hypot(centreE(i) - e, centreN(j) - n);
          if (d >= bestD || (accept && !accept(centreE(i), centreN(j)))) continue;
          if (d < bestD) { bestD = d; best = k; }
        }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  /**
   * Straight-line walkability between two metre points, sampled every 0.5 m
   * over the blocked mask and the step rule — the same two tests the search
   * applied, so a pulled leg is never one the search would have refused.
   */
  function lineOfSight(ae, an, be, bn, allowed = null) {
    const len = Math.hypot(be - ae, bn - an);
    const steps = Math.max(1, Math.ceil(len / 0.5));
    const { cls, fine, hgt } = grid;
    let k = indexAt(ae, an);
    if (k < 0 || cls[k] === CLS_BLOCKED || (allowed && !allowed(k))) return false;
    let prevH = fine[k] ? exactHeight(ae, an) : hgt[k];
    if (prevH === null) return false;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const e = ae + (be - ae) * t, n = an + (bn - an) * t;
      k = indexAt(e, n);
      if (k < 0 || cls[k] === CLS_BLOCKED || (allowed && !allowed(k))) return false;
      // Cells that touch water or a deck edge are judged at the exact point:
      // the planks or dry ground, at the height the boot would find. Elsewhere
      // the sampled ground is the walk surface.
      const h = fine[k] ? exactHeight(e, n) : grid.surf(e, n);
      if (h === null || h - prevH > stepUp) return false;
      prevH = h;
    }
    return true;
  }

  /**
   * THE GRID'S DECKS NEAR A POINT (Bill's PC, 2026-11-29). `exactHeight` bbox-tested every deck
   * of the grid for every point it was asked, and a pulled path across 1871 asks it at every
   * half metre of every leg it tries over 545 decks: 2.4 s of a 5.6 s Go to on an i5-10400.
   * The grid's decks are filed once by the DECK_CELL_M cells their boxes touch (again when a
   * build makes a new list); a point reads only its own cell's, in the same order.
   */
  const DECK_CELL_M = 32;
  const NO_DECKS = [];
  let decksFiledFor = null;
  let decksByCell = null;
  const deckCellKey = (ix, iy) => (ix + 32768) * 65536 + (iy + 32768);
  function decksAt(e, n) {
    const boxes = grid.deckBoxes;
    if (decksFiledFor !== boxes) {
      decksByCell = new Map();
      for (const d of boxes) {
        if (![d.e0, d.e1, d.n0, d.n1].every(Number.isFinite)) continue;
        for (let ix = Math.floor(d.e0 / DECK_CELL_M); ix <= Math.floor(d.e1 / DECK_CELL_M); ix++) {
          for (let iy = Math.floor(d.n0 / DECK_CELL_M); iy <= Math.floor(d.n1 / DECK_CELL_M); iy++) {
            const k = deckCellKey(ix, iy);
            const list = decksByCell.get(k);
            if (list) list.push(d); else decksByCell.set(k, [d]);
          }
        }
      }
      decksFiledFor = boxes;
    }
    return decksByCell.get(deckCellKey(Math.floor(e / DECK_CELL_M), Math.floor(n / DECK_CELL_M))) ?? NO_DECKS;
  }

  /**
   * The walk surface at an exact point, by walker.surfaceAt()'s rule over the
   * decks this grid knows: the highest covering deck wins outright over water
   * and against the ground over land; water with no deck is null (the walker's
   * barrier). Bbox-gated, so it is cheap on the few cells that need it.
   */
  function exactHeight(e, n) {
    let deckY = null;
    for (const d of decksAt(e, n)) {
      if (e < d.e0 || e > d.e1 || n < d.n0 || n > d.n1) continue;
      if (!inside(e, n, d.pts)) continue;
      const y = deckHeightAt(d, e, n);
      if (typeof y === 'number' && (deckY === null || y > deckY)) deckY = y;
    }
    const ground = grid.surf(e, n);
    const water = grid.waterOf(e, n, ground);
    if (deckY === null) return water ? null : ground;
    return water ? deckY : Math.max(deckY, ground);
  }

  // ---------------------------------------------------------------- A*

  /** Offsets: di, dj, distance factor. Orthogonals first. */
  const DIRS = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
    [1, 1, SQRT2], [1, -1, SQRT2], [-1, 1, SQRT2], [-1, -1, SQRT2],
  ];

  /**
   * A TRUER ESTIMATE (Bill's PC, 2026-11-30). The search's estimate of the way still to go
   * priced every metre at MIN_COST, the street track's 0.35, also on a grid with no streets:
   * 1812 is open ground (1.0 a metre) but for 51 deck cells, so a 3 km walk there expanded 5
   * million cells (2.4-2.8 s on an i5-10400). Each grid now prices the remaining way at the
   * dearest class that still leaves the estimate below the true cost once the cheaper cells'
   * whole saving is taken off: `per` a metre, less `slack`, the most every cheaper cell in the
   * grid could save a route (each is crossed once, at most a diagonal: (per - its cost) x cell x
   * SQRT2). The estimate never exceeds the true cost, so the route found is still a cheapest
   * one; where slack > 0 a cell found again by a cheaper way is reopened, which keeps that
   * true with an estimate that drops by more than a step's cost across a deck.
   */
  const SLACK_MAX = 300;
  /** g is kept in a Float32Array: a cell is reopened only for a real saving, not a rounding. */
  const REOPEN_GAIN = 0.01;
  function estimateFor(gr) {
    const counts = new Float64Array(COST.length);
    const { N, cls } = gr;
    for (let k = 0; k < N; k++) { const c = cls[k]; if (c !== CLS_BLOCKED) counts[c]++; }
    const present = [];
    for (let c = 0; c < COST.length; c++) if (counts[c] > 0) present.push(COST[c]);
    present.sort((a, b) => b - a);
    gr.per = MIN_COST; gr.slack = 0;
    for (const per of present) {
      let slack = 0;
      for (let c = 0; c < COST.length; c++) if (counts[c] > 0 && COST[c] < per) slack += counts[c] * (per - COST[c]) * cell * SQRT2;
      if (slack <= SLACK_MAX) { gr.per = Math.max(per, MIN_COST); gr.slack = slack; break; }
    }
    stats.estimate = { per: gr.per, slack: +gr.slack.toFixed(1) };
  }

  function octile(i, j, gi, gj) {
    const dx = Math.abs(i - gi), dy = Math.abs(j - gj);
    return (dx > dy ? dx + (SQRT2 - 1) * dy : dy + (SQRT2 - 1) * dx) * cell * MIN_COST;
  }

  /**
   * Search from cell `s` to cell `t`. Returns the cell index list or null.
   * T-3695: `limit` stops it after that many expansions; `searched` then says why a null
   * came back: 'limit', or 'exhausted' (every cell it may reach was expanded, which a
   * plain search records as a reach set, below), or 'found'.
   */
  function search(s, t, o) { return drain(searchDense(s, t, o)); }
  /**
   * search() as steps (T-4164): the same search, giving way where a job's slice is spent. A job
   * searches with the grid's own scratch, and while it is part way (`denseBusy`) the frame's
   * plans search with their own (searchSteps). `check` ({ after, run }): when `after` cells are
   * expanded, `run()` (steps) may refuse the search ('refused').
   */
  let denseBusy = false;
  /**
   * The searches' scratch, 16 of the grid's 23 bytes a cell, made by the first search and not by
   * the build: a grid is often asked only what a point is (blockedAt). `seen`/`done` are
   * generation stamps so a plan never clears them before it starts. T-4009: with `scratchRestMs`
   * (a phone) it is let go once no search has used it for that long, 64 MB of 1871's window, and
   * the next search makes it again; the grid stays, so nothing is rebuilt and no answer changes.
   */
  let scratchTimer = null, scratchUsed = 0;
  function scratchOf(gr) {
    if (!gr.scratch) {
      const { N } = gr;
      gr.scratch = { g: new Float32Array(N), parent: new Int32Array(N), seen: new Uint32Array(N), done: new Uint32Array(N) };
      stats.scratchMade = (stats.scratchMade ?? 0) + 1;
    }
    scratchUsed = now();
    if (scratchRestMs !== null && scratchTimer === null) scratchTimer = setTimeout(restScratch, scratchRestMs);
    return gr.scratch;
  }
  function restScratch() {
    scratchTimer = null;
    const left = scratchRestMs - (now() - scratchUsed);
    // A job's search part way keeps it (a cancelled job's leaves `denseBusy` up, but no job).
    const midway = denseBusy && (jobActive || jobs.length > 0);
    if (midway || left > 0) { scratchTimer = setTimeout(restScratch, Math.max(left, 250)); return; }
    // `pool` too: mid-move it is the only one holding the window's arrays.
    for (const gr of [grid, pool]) if (gr?.scratch) { gr.scratch = null; stats.scratchRested = (stats.scratchRested ?? 0) + 1; }
  }
  function* searchDense(s, t, { allowed = null, cost = null, stopWhen = null, reverse = false, limit = Infinity, check = null } = {}) {
    const gr = grid;
    const { cols, rows, cls, hgt, fine, heap } = gr;
    const { g, parent, seen, done } = scratchOf(gr);
    const gen = ++gr.gen;
    const lease = !denseBusy;
    if (lease) denseBusy = true;
    try {
    const plain = !allowed && !stopWhen;
    const kept = plain && limit < Infinity ? [] : null;   // a probe's few cells, kept as it goes
    const gi = t % cols, gj = (t / cols) | 0;
    // A TRUER ESTIMATE: the class costs' own grid estimate; a caller's own cost keeps MIN_COST.
    const per = cost ? MIN_COST : (grid.per ?? MIN_COST);
    const slack = cost ? 0 : (grid.slack ?? 0);
    const scale = per / MIN_COST;
    const reopen = slack > 0;
    if (!cost) cost = k => COST[grid.cls[k]];
    const heuristic = (i, j) => stopWhen ? 0 : Math.max(0, octile(i, j, gi, gj) * scale - slack);
    heap.clear();
    g[s] = 0; parent[s] = -1; seen[s] = gen;
    heap.push(heuristic(s % cols, (s / cols) | 0), s);
    let expanded = 0, reached = false, status = 'exhausted';

    while (heap.size) {
      if ((expanded & 511) === 0 && over()) {
        yield;
        if (grid !== gr) throw STALE;
      }
      if (expanded >= limit) { status = 'limit'; break; }
      if (check && expanded === check.after && !check.asked) {
        check.asked = true;
        if (yield* check.run()) { status = 'refused'; break; }
        if (grid !== gr) throw STALE;
      }
      const cur = heap.pop();
      if (done[cur] === gen) continue;
      done[cur] = gen;
      expanded++;
      kept?.push(cur);
      if (stopWhen ? stopWhen(cur) : cur === t) { t = cur; reached = true; status = 'found'; break; }

      const ci = cur % cols, cj = (cur / cols) | 0;
      const hc = hgt[cur];
      const gc = g[cur];
      const costC = cost(cur);
      for (let d = 0; d < 8; d++) {
        const di = DIRS[d][0], dj = DIRS[d][1];
        const ni = ci + di, nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
        const nb = nj * cols + ni;
        const c = cls[nb];
        if (c === CLS_BLOCKED || (allowed && !allowed(nb))) continue;
        if (done[nb] === gen && (!reopen || gc + DIRS[d][2] * cell * 0.5 * (costC + cost(nb)) >= g[nb] - REOPEN_GAIN)) continue;
        // No corner cutting: a diagonal may not squeeze past a blocked
        // orthogonal neighbour — the capsule would clip the wall.
        if (d >= 4 && (cls[cj * cols + ni] === CLS_BLOCKED || cls[nj * cols + ci] === CLS_BLOCKED)) continue;
        if (d >= 4 && allowed && (!allowed(cj * cols + ni) || !allowed(nj * cols + ci))) continue;
        // The step rule: up is limited, down is free.
        if ((reverse ? hc - hgt[nb] : hgt[nb] - hc) > stepUp) continue;
        // A move that touches a deck edge or the water's edge is walked at
        // the exact points between the two centres, not judged by them.
        if ((fine[cur] | fine[nb])
            && !(reverse ? lineOfSight(centreE(ni), centreN(nj), centreE(ci), centreN(cj))
              : lineOfSight(centreE(ci), centreN(cj), centreE(ni), centreN(nj)))) continue;
        const ng = gc + DIRS[d][2] * cell * 0.5 * (costC + cost(nb));
        if (seen[nb] === gen && ng >= g[nb]) continue;
        if (done[nb] === gen) done[nb] = 0;   // reopened: found again by a cheaper way
        seen[nb] = gen;
        g[nb] = ng;
        parent[nb] = cur;
        heap.push(ng + heuristic(ni, nj), nb);
      }
    }
    stats.lastExpanded = expanded;
    searched = status;
    if (!reached && status === 'exhausted' && plain) remember(s, reverse, kept, gen, expanded, done);
    if (done[t] !== gen || (stopWhen && !stopWhen(t))) return null;
    const out = [];
    for (let k = t; k !== -1; k = parent[k]) out.push(k);
    out.reverse();
    return out;
    } finally { if (lease) denseBusy = false; }
  }

  /**
   * A job's search (T-4164): search()'s rules, order and answer to the cell, made a slice at a
   * time. Its scratch is its own, a hash of only the cells it touches (key, g, parent, state),
   * so the frame's own plans can use the grid's scratch between its slices; it grows as the
   * search spreads and goes when the search ends. A search the frame's window moved under
   * throws STALE (the job starts again). test_route_jobs.mjs holds it to search()'s answers.
   */
  function* searchSteps(s, t, { allowed = null, cost = null, stopWhen = null, reverse = false, limit = Infinity } = {}) {
    const gr = grid;
    const { cols, rows, cls, hgt, fine } = gr;
    let cap = 1 << 14, mask = cap - 1, size = 0;
    let keys = new Int32Array(cap), gs = new Float32Array(cap), par = new Int32Array(cap), st = new Uint8Array(cap);
    const SEEN = 1, DONE = 2;
    const hash = (k) => Math.imul(k, 0x9E3779B1) >>> 0;
    /** The slot of cell k, or of the empty slot where it would go. */
    const slot = (k) => {
      const key = k + 1;
      let i = hash(k) & mask;
      while (keys[i] !== 0 && keys[i] !== key) i = (i + 1) & mask;
      return i;
    };
    const grow = () => {
      const oldK = keys, oldG = gs, oldP = par, oldS = st;
      cap *= 2; mask = cap - 1;
      keys = new Int32Array(cap); gs = new Float32Array(cap); par = new Int32Array(cap); st = new Uint8Array(cap);
      for (let i = 0; i < oldK.length; i++) {
        if (!oldK[i]) continue;
        let j = hash(oldK[i] - 1) & mask;
        while (keys[j] !== 0) j = (j + 1) & mask;
        keys[j] = oldK[i]; gs[j] = oldG[i]; par[j] = oldP[i]; st[j] = oldS[i];
      }
    };
    /** The slot of cell k, made if new (state 0). */
    const own = (k) => {
      let i = slot(k);
      if (keys[i] === 0) {
        if (size + 1 > cap >> 1) { grow(); i = slot(k); }
        keys[i] = k + 1; st[i] = 0; size++;
      }
      return i;
    };
    const heap = makeHeap();
    const gi = t % cols, gj = (t / cols) | 0;
    const per = cost ? MIN_COST : (gr.per ?? MIN_COST);
    const slack = cost ? 0 : (gr.slack ?? 0);
    const scale = per / MIN_COST;
    const reopen = slack > 0;
    if (!cost) cost = k => COST[gr.cls[k]];
    const heuristic = (i, j) => stopWhen ? 0 : Math.max(0, octile(i, j, gi, gj) * scale - slack);
    { const i = own(s); gs[i] = 0; par[i] = -1; st[i] = SEEN; }
    heap.push(heuristic(s % cols, (s / cols) | 0), s);
    let expanded = 0, reached = false, status = 'exhausted';
    while (heap.size) {
      if ((expanded & 511) === 0 && over()) {
        yield;
        if (grid !== gr) throw STALE;
      }
      if (expanded >= limit) { status = 'limit'; break; }
      const cur = heap.pop();
      const ci0 = slot(cur);
      if (st[ci0] & DONE) continue;
      st[ci0] |= DONE;
      expanded++;
      if (stopWhen ? stopWhen(cur) : cur === t) { t = cur; reached = true; status = 'found'; break; }
      const ci = cur % cols, cj = (cur / cols) | 0;
      const hc = hgt[cur];
      const gc = gs[ci0];
      const costC = cost(cur);
      for (let d = 0; d < 8; d++) {
        const di = DIRS[d][0], dj = DIRS[d][1];
        const ni = ci + di, nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
        const nb = nj * cols + ni;
        const c = cls[nb];
        if (c === CLS_BLOCKED || (allowed && !allowed(nb))) continue;
        let si = slot(nb);
        const known = keys[si] !== 0;
        const ng = gc + DIRS[d][2] * cell * 0.5 * (costC + cost(nb));
        if (known && (st[si] & DONE) && (!reopen || ng >= gs[si] - REOPEN_GAIN)) continue;
        if (d >= 4 && (cls[cj * cols + ni] === CLS_BLOCKED || cls[nj * cols + ci] === CLS_BLOCKED)) continue;
        if (d >= 4 && allowed && (!allowed(cj * cols + ni) || !allowed(nj * cols + ci))) continue;
        if ((reverse ? hc - hgt[nb] : hgt[nb] - hc) > stepUp) continue;
        if ((fine[cur] | fine[nb])
            && !(reverse ? lineOfSight(centreE(ni), centreN(nj), centreE(ci), centreN(cj))
              : lineOfSight(centreE(ci), centreN(cj), centreE(ni), centreN(nj)))) continue;
        if (known && (st[si] & SEEN) && ng >= gs[si]) continue;
        if (!known) si = own(nb);
        st[si] = SEEN;   // reopened (DONE cleared) when found again by a cheaper way
        gs[si] = Math.fround(ng);
        par[si] = cur;
        heap.push(ng + heuristic(ni, nj), nb);
      }
    }
    stats.lastExpanded = expanded;
    searched = status;
    stats.jobCells = size;
    const ti = slot(t);
    if (!keys[ti] || !(st[ti] & DONE) || (stopWhen && !stopWhen(t))) return null;
    const out = [];
    for (let k = t; k !== -1; k = par[slot(k)]) out.push(k);
    out.reverse();
    return out;
  }

  // ------------------------------------------------- what cannot be reached (T-3695)

  /**
   * A plain search that runs out of cells has expanded every cell its start can walk to
   * (forward), or every cell that can walk to it (reverse): a reach set. Kept, it answers
   * later plans at once, exactly: with F the cells some seed reaches, a start in F cannot
   * reach a goal outside F (else the seed would, through it); with T the cells that reach a
   * seed, a start outside T cannot reach a goal in T. In 1812 two people's rounds asked for
   * a doorstep in a closed pocket of the fort over and over, every half second: each ask
   * expanded the 5.8 million cells of the town before giving up (2.5 s), so once the route
   * grid was built (opening the Jaunts list prices every card by route) frames took
   * seconds. `unreachable` is a lookup; nothing it refuses was ever found by a search.
   * Small sets are kept as the cells themselves, large ones as a bitset; a few of each.
   */
  let searched = 'found';
  const REACH_SMALL = 24, REACH_LARGE = 4, REACH_SMALL_CELLS = 65536;
  function remember(seed, reverse, kept, gen, expanded, done) {
    const sets = grid.reach;
    let has;
    if (kept && kept.length <= REACH_SMALL_CELLS) {
      const cells = new Set(kept);
      has = (k) => cells.has(k);
    } else {
      const { N } = grid;
      const bits = new Uint8Array((N + 7) >> 3);
      for (let k = 0; k < N; k++) if (done[k] === gen) bits[k >> 3] |= 1 << (k & 7);
      has = (k) => (bits[k >> 3] & (1 << (k & 7))) !== 0;
    }
    const entry = { reverse, has, large: !(kept && kept.length <= REACH_SMALL_CELLS), cells: expanded };
    const same = sets.filter((x) => x.large === entry.large);
    if (same.length >= (entry.large ? REACH_LARGE : REACH_SMALL)) sets.splice(sets.indexOf(same[0]), 1);
    sets.push(entry);
    stats.reachSets = sets.length;
  }
  function unreachable(a, b) {
    for (const x of grid.reach) {
      if (x.reverse ? (x.has(b) && !x.has(a)) : (x.has(a) && !x.has(b))) return true;
    }
    return false;
  }
  /**
   * SURVEYED REACH (Bill's PC, 2026-11-29). The first plan to a goal its start cannot walk to
   * learns that only by running out of cells: in 1812 (19 million cells, the river between the
   * fort and Kinzie's) that A* froze a Follow, a Find or a walk 2.5-3 s, once from each side
   * of the river. The planner now surveys the same reach set off the frame: a plain flood
   * by the search's own rules (blocked cells, corners, the step rule, exact tests on fine
   * cells), a slice of SURVEY_SLICE_MS at a time, from a plan's start when no kept set holds
   * it, and from a goal a plan could not reach. Finished, it is kept as remember() keeps a
   * search's, so it only ever refuses what that search would have refused, sooner.
   */
  const SURVEY_SLICE_MS = 8;
  let surveying = null;
  const surveyQueue = [];
  function forwardKnown(k) {
    for (const x of grid.reach) if (!x.reverse && x.has(k)) return true;
    return false;
  }
  function survey(seed) {
    if (typeof setTimeout !== 'function' || !grid || seed < 0 || seed >= grid.N) return;
    if (grid.cls[seed] === CLS_BLOCKED || forwardKnown(seed)) return;
    if (surveying) {
      if (surveying.grid === grid && surveyQueue.length < 2 && !surveyQueue.includes(seed)) surveyQueue.push(seed);
      return;
    }
    const gr = grid;
    surveying = { grid: gr, seed };
    const began = now();
    let busy = 0, sliceEnd = 0;
    const it = floodSteps(gr, seed, () => now() > sliceEnd);
    const finish = () => {
      surveying = null;
      while (surveyQueue.length) { const next = surveyQueue.shift(); if (grid === gr) { survey(next); if (surveying) break; } }
    };
    const step = () => {
      if (grid !== gr) { surveyQueue.length = 0; surveying = null; return; }
      const sliceAt = now();
      sliceEnd = sliceAt + SURVEY_SLICE_MS;
      const r = it.next();
      busy += now() - sliceAt;
      if (!r.done) { setTimeout(step, 0); return; }
      stats.lastSurvey = { cells: r.value, busyMs: Math.round(busy), wallMs: Math.round(now() - began) };
      finish();
    };
    setTimeout(step, 0);
  }
  /**
   * SURVEYED REACH's flood as steps (T-4164: shared by survey()'s own slices and a planner job):
   * every cell `seed` walks to, kept as a reach set when done. Gives way when `spent()`; a grid
   * changed under it ends it, keeping nothing. Returns the cells reached, or null.
   */
  function* floodSteps(gr, seed, spent) {
    const { N, cols, rows, cls, hgt, fine } = gr;
    const bits = new Uint8Array((N + 7) >> 3);
    let queue = new Int32Array(65536), head = 0, tail = 0, count = 0, cells = 0;
    const put = (k) => {
      if (count === queue.length) {
        const q2 = new Int32Array(queue.length * 2);
        for (let i = 0; i < count; i++) q2[i] = queue[(head + i) % queue.length];
        queue = q2; head = 0; tail = count;
      }
      queue[tail] = k; tail = (tail + 1) % queue.length; count++;
      bits[k >> 3] |= 1 << (k & 7);
    };
    const has = (k) => (bits[k >> 3] & (1 << (k & 7))) !== 0;
    put(seed);
    let n = 0;
    while (count) {
      if ((++n & 255) === 0 && spent()) {
        yield;
        if (grid !== gr) return null;
      }
      const cur = queue[head]; head = (head + 1) % queue.length; count--;
      cells++;
      const ci = cur % cols, cj = (cur / cols) | 0;
      const hc = hgt[cur];
      for (let d = 0; d < 8; d++) {
        const ni = ci + DIRS[d][0], nj = cj + DIRS[d][1];
        if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
        const nb = nj * cols + ni;
        if (cls[nb] === CLS_BLOCKED || has(nb)) continue;
        if (d >= 4 && (cls[cj * cols + ni] === CLS_BLOCKED || cls[nj * cols + ci] === CLS_BLOCKED)) continue;
        if (hgt[nb] - hc > stepUp) continue;
        if ((fine[cur] | fine[nb]) && !lineOfSight(centreE(ci), centreN(cj), centreE(ni), centreN(nj))) continue;
        put(nb);
      }
    }
    const sets = gr.reach;
    const same = sets.filter((x) => x.large);
    if (same.length >= REACH_LARGE) sets.splice(sets.indexOf(same[0]), 1);
    sets.push({ reverse: false, has, large: true, cells, surveyed: true });
    stats.reachSets = sets.length;
    stats.surveyed = (stats.surveyed ?? 0) + 1;
    return cells;
  }
  /** T-4164: cells a job's plain search tries before it asks the start's reach. */
  const FLOOD_AFTER = 1200000;
  /** Cells a goal-side probe expands before the full search is left to decide. */
  const PROBE_CELLS = 4096;

  /**
   * Resolve a metre point to the cell the search should use: its own cell when
   * free, else the nearest free cell within `snapCells` rings (a visitor may be
   * standing against a wall; a footprint centre is blocked by definition).
   * Returns { k, e, n, snapped } or null when nothing free is near.
   */
  function anchor(p, snapCells = 4, reverse = false) {
    const k = indexAt(p.e, p.n);
    if (k >= 0 && grid.cls[k] !== CLS_BLOCKED) return { k, e: p.e, n: p.n, snapped: false };
    // T-3691: off a window but in the world is ground the planner has not looked at: no plan
    // (a straight line from the window's edge would cross whatever stands there).
    if (k < 0 && windowed && inWorld(p.e, p.n)) return null;
    // Outside the grid: clamp toward the grid before searching.
    const e = Math.min(grid.e0 + grid.cols * cell - cell * 0.5, Math.max(grid.e0 + cell * 0.5, p.e));
    const n = Math.min(grid.n0 + grid.rows * cell - cell * 0.5, Math.max(grid.n0 + cell * 0.5, p.n));
    const nk = nearestCell(e, n, snapCells, -1, (ce, cn) => reverse
      ? clearSegment(ce, cn, p.e, p.n) : clearSegment(p.e, p.n, ce, cn));
    if (nk < 0) return null;
    return { k: nk, e: centreE(nk % grid.cols), n: centreN((nk / grid.cols) | 0), snapped: true };
  }

  /**
   * String-pulling within runs of one cost class. A run of track cells is
   * straightened only against other track cells, so a street leg stays a
   * street leg instead of being pulled into a chord across the lots; an open
   * ground leg is straightened against the blocked mask alone, which is what
   * "cut across the grass" should mean.
   */
  function pull(pts, allowed = null) {
    if (pts.length <= 2) return pts;
    const out = [pts[0]];
    let a = 0;
    while (a < pts.length - 1) {
      const c = pts[a].c;
      let end = a;
      while (end + 1 < pts.length && pts[end + 1].c === c) end++;
      // Greedy forward: extend while the straight line stays walkable.
      let k = a + 1;
      // Matching endpoint classes did not previously constrain the intervening
      // cells: an L-shaped street could be pulled straight across its block.
      while (k < end && lineOfSight(pts[a].e, pts[a].n, pts[k + 1].e, pts[k + 1].n,
        i => grid.cls[i] === c && (!allowed || allowed(i)))) k++;
      out.push(pts[k]);
      a = k;
    }
    return out;
  }

  // ---------------------------------------------------------------- API

  function now() {
    return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  }

  /**
   * @param {{e:number,n:number}} from
   * @param {{e:number,n:number}} to
   * @returns {{points:number[][], length_m:number}|null}
   */
  /**
   * T-3405: the line a route takes through a gateway, as a gateLane(): the offset along
   * the span whose line, out either side until it is in the open, stands furthest from
   * every other footprint and wall (the 1835 south gate's west half is behind the guard
   * house's corner, and the way on runs between it and the store house). Null when no
   * line clears the capsule; cached per span.
   */
  const gateLines = new Map();
  function gateLine(w) {
    if (gateLines.has(w)) return gateLines.get(w);
    const half = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) / 2;
    const reach = GATE_APPROACH_M + 0.5;
    const probe = gateLane(w);
    const box = bboxOf(probe.lane);
    const near = footprints.filter(f => {
      if (f.ground) return false;
      const b = bboxOf(f.pts);
      return b.e1 + 2 >= box.e0 && b.e0 - 2 <= box.e1 && b.n1 + 2 >= box.n0 && b.n0 - 2 <= box.n1;
    });
    const clearance = (e, n) => {
      let d = Infinity;
      for (const f of near) {
        if (Array.isArray(f.walls)) {
          for (const x of f.walls) if (!x.span && !(x.gate && x.blocks)) d = Math.min(d, segDist(e, n, x.a[0], x.a[1], x.b[0], x.b[1]) - (x.half ?? 0));
        } else d = Math.min(d, inside(e, n, f.pts) ? -1 : boundaryDist(e, n, f.pts));
      }
      return d;
    };
    let best = null, score = -Infinity;
    for (let o = -half + radius; o <= half - radius + 1e-9; o += 0.05) {
      const lane = gateLane(w, o);
      // Out from the span both ways, until the line is in the open (or the lane ends):
      // through a second row of pickets, or a passage between buildings, it must clear too.
      let worst = Infinity;
      for (const side of [1, -1]) {
        for (let t = 0; t <= GATE_LANE_M + 1e-9; t += 0.25) {
          const c = clearance(lane.mid[0] + lane.normal[0] * t * side, lane.mid[1] + lane.normal[1] * t * side);
          worst = Math.min(worst, c);
          if (c > OPEN_CLEAR_M && t > reach) break;
        }
      }
      // Ties go to the middle: the same clearance nearer the centre is the better line.
      if (worst > score + 0.02 || (Math.abs(worst - score) <= 0.02 && Math.abs(o) < Math.abs(best?.o ?? Infinity))) {
        score = Math.max(score, worst); best = { o, lane };
      }
    }
    const lane = best && score >= radius ? best.lane : null;
    gateLines.set(w, lane);
    return lane;
  }

  function plan(from, to, { mode = null, inWindow = false } = {}) {
    if (![from?.e, from?.n, to?.e, to?.n].every(Number.isFinite)) return null;
    // T-4164: while a job builds a window, anyone's but the visitor's plan answers as off it.
    if (building) {
      const who = typeof focus === 'function' ? focus() : null;
      if (!(who && Math.hypot(from.e - who.e, from.n - who.n) < 5)) return null;
    }
    return drain(planSteps(from, to, { mode, inWindow }, false));
  }

  /** The frame's search as a step (it never gives way): the grid's scratch, or, while a job's
   *  search holds that part way, a scratch of its own (searchSteps). */
  function* searchNow(s, t, o) { return denseBusy ? drain(searchSteps(s, t, o)) : search(s, t, o); }

  /**
   * plan()'s steps: in the frame (`live` false: the window moved at once, search()), or in a job
   * (`live`: the window built a slice at a time, searchSteps()). Both find the same route.
   * `hop` (a job's, the visitor's own walk): a walk too long for one window goes as far as one
   * window holding `hold` (where the visitor stands meanwhile) and the start can take it, toward
   * the goal; the route then says `partial` and where it got to (`end`), and the rest is planned
   * from there when the visitor nears it (travel.js).
   */
  function* planSteps(from, to, { mode = null, hop = false, hold = [], inWindow = false } = {}, live = false) {
    const S0 = live ? searchDense : searchNow;
    // T-4164: a job's long search that has not found its goal after FLOOD_AFTER cells asks the
    // start's reach (SURVEYED REACH's flood, a plain sweep with no costs, kept for later plans)
    // whether the goal can be reached at all; refused, it stops there. Lee's place to the fort
    // in 1812 expanded the whole west bank first: 6-11 s in one go.
    let check = null;
    const S = (s0, t0, o = {}) => S0(s0, t0, check && !o.limit && !o.stopWhen ? { ...o, check } : o);
    // T-3691: the visitor's own walk (it starts where they stand) may move the window to hold
    // both its ends; anyone else's plan is made in the window the visitor keeps.
    const me = windowed && typeof focus === 'function' ? focus() : null;
    // T-4164: `inWindow` (townspeople's ways, human-days.js): never theirs, even beside the visitor
    // (one setting off at the visitor's elbow moved the window in the frame: 0.7 s in 1871).
    const own = !inWindow && !!me && Math.hypot(from.e - me.e, from.n - me.n) < 5;
    if (live) {
      if (hop || own) {
        measureWorld();
        const keep = hold.filter(q => q && Number.isFinite(q.e) && Number.isFinite(q.n));
        if (!(yield* coverSteps([from, to, ...keep]))) {
          // Too long for one window: as far toward the goal as a window holding the start (and
          // the visitor) reaches, on the nearest open cell there; nearer, if that is not walkable.
          if (hop && windowed && inWorld(to.e, to.n)) {
            for (const f of HOP_TRIES) {
              const p = reachToward(from, to, keep, f);
              if (!p || !(yield* coverSteps([from, p, ...keep]))) continue;
              const k = nearestCell(p.e, p.n, HOP_SNAP_CELLS);
              if (k < 0) continue;
              const q = { e: centreE(k % grid.cols), n: centreN((k / grid.cols) | 0) };
              const r = yield* planSteps(from, q, { mode }, true);
              if (r?.points?.length) { stats.hops = (stats.hops ?? 0) + 1; return { ...r, partial: true, end: q }; }
            }
            return null;
          }
          yield* ensureSteps(from);
        }
      } else yield* ensureSteps(from);
    } else if (!(own && cover(from, to))) ensure(from);
    const gr = grid;
    const fresh = () => { if (live && grid !== gr) throw STALE; };
    const t0 = now();
    stats.plans++;
    const a = anchor(from);
    const b = anchor(to, 4, true);
    if (!a || !b) { stats.lastPlanMs = now() - t0; return null; }
    // The visitor's own plans seed the surveys (SURVEYED REACH): their start, and a goal they
    // could not reach, so the way back is answered at once too.
    const who = typeof focus === 'function' ? focus() : null;
    const mine = !!who && Math.hypot(from.e - who.e, from.n - who.n) < 5;
    if (mine) survey(a.k);
    const lost = () => { if (mine) survey(b.k); stats.lastPlanMs = now() - t0; return null; };
    if (mode === 'run') mode = 'walk'; // running is on foot: the walker's network (T-2651)
    // T-3695: a goal a kept reach set rules out, or one in a small closed pocket (a look back
    // from it runs out of cells before PROBE_CELLS), is refused before any long search. Every
    // route of any mode is a walk the plain search allows, so the refusal holds for them all.
    if (a.k !== b.k) {
      if (unreachable(a.k, b.k)) { stats.refused = (stats.refused ?? 0) + 1; return lost(); }
      const probe = yield* S(b.k, a.k, { reverse: true, limit: PROBE_CELLS }); fresh();
      if (!probe && searched === 'exhausted') {
        stats.refused = (stats.refused ?? 0) + 1; return lost();
      }
      if (live && !forwardKnown(a.k)) {
        const ak = a.k, bk = b.k;
        check = { after: FLOOD_AFTER, asked: false, *run() {
          if (!forwardKnown(ak)) yield* floodSteps(grid, ak, over);
          const no = unreachable(ak, bk);
          if (no) stats.refused = (stats.refused ?? 0) + 1;
          return no;
        } };
      }
    }

    let cells;
    const mask = mode === 'walk' ? 3 : 1;
    const onStreet = k => !!(grid.network[k] & mask);
    const hasStreets = streetRecords().length + (streetGrid?.carriageways?.length ?? 0) > 0;
    if (mode && hasStreets) {
      // Three legs: collision-safe access, a street-only journey, then access
      // to the requested destination. The backwards search respects step-up
      // in the direction the final approach will actually be walked.
      const preferred = k => mode === 'walk' ? !!(grid.network[k] & 2) : onStreet(k);
      const enter = yield* S(a.k, a.k, { stopWhen: preferred, cost: () => 1 }); fresh();
      const leave = yield* S(b.k, b.k, { stopWhen: preferred, cost: () => 1, reverse: true }); fresh();
      if (!enter || !leave) return null;
      // T-3264: two points off the network that are nearer each other than the street
      // is to them (two stands in one courtyard) are walked between directly: out to
      // the sidewalk and back in by the same gate is not a route. Tried only when the
      // straight line is shorter than the two access legs, so a ride between houses
      // that stand at their walks still keeps to the street.
      const access = (enter.length - 1) + (leave.length - 1);
      const straight = Math.hypot(b.e - a.e, b.n - a.n);
      const onFoot = mode === 'walk';
      if ((enter.length > 1 && leave.length > 1 && straight < access * cell) || (onFoot && straight < DIRECT_TRY_M)) {
        const direct = yield* S(a.k, b.k); fresh();
        // T-3691 (the owner, 2026-11-21: "the default walk should follow sidewalks etc ...
        // unless possible to walk straight"): a way across the yards near as short as the
        // straight line is walked, not out to the walk and round the block.
        if (direct && (direct.length - 1 <= access
          || (onFoot && (direct.length - 1) * cell <= DIRECT_STRAIGHT_RATIO * straight + cell))) cells = direct;
      }
      if (!cells) {
        let middle = yield* S(enter.at(-1), leave.at(-1), {
          allowed: onStreet,
          cost: k => mode === 'walk'
            ? (grid.cls[k] === CLS_WALK || grid.cls[k] === CLS_CROSSING ? 0.35 : grid.cls[k] === CLS_TRACK ? 8 : 1)
            : 0.35,
        });
        fresh();
        // The teen playtest, 2026-12-05 ("I picked Horse and flew 169 ft up"): where the drawn
        // carriageways do not join (no cart bridge drawn across a branch), a ride keeps to the
        // ground the walker's way, at its own pace, rather than being sent up into the air.
        if (!middle && mode !== 'walk' && searched !== 'refused') {
          middle = yield* S(enter.at(-1), leave.at(-1), { allowed: k => !!(grid.network[k] & 3),
            cost: k => (grid.network[k] & 1 ? 0.35 : 1) });
          fresh();
          if (middle) stats.rideOnFoot = (stats.rideOnFoot ?? 0) + 1;
        }
        if (!middle) return lost();
        cells = [...enter, ...middle.slice(1), ...leave.reverse().slice(1)];
      }
    }
    else if (a.k === b.k) cells = [a.k];
    else {
      cells = yield* S(a.k, b.k); fresh();
      if (!cells) return lost();
    }

    // Cell centres with their classes. The start is where the visitor actually
    // stands (a wall they lean on makes their cell blocked, but the few metres
    // to the snapped cell are theirs to walk); the goal is the snapped centre
    // when the asked-for point was blocked — nobody can be sent inside a wall.
    const { cols, cls } = grid;
    const pts = [{ e: from.e, n: from.n, c: cls[a.k] }];
    if (!clearSegment(from.e, from.n, centreE(a.k % cols), centreN((a.k / cols) | 0))) return null;
    for (let i = 0; i < cells.length; i++) {
      const k = cells[i];
      pts.push({ e: centreE(k % cols), n: centreN((k / cols) | 0), c: cls[k] });
    }
    pts.push({ e: b.e, n: b.n, c: cls[b.k] });

    const points = [];
    for (const p of pull(pts)) {
      const last = points[points.length - 1];
      if (last && Math.abs(last[0] - p.e) < 1e-6 && Math.abs(last[1] - p.n) < 1e-6) continue;
      points.push([p.e, p.n]);
    }
    const walked = throughGates(points, footprints.flatMap(f => Array.isArray(f.walls) ? f.walls.filter(w => w.span) : []), gateLine);
    let length = 0;
    for (let i = 1; i < walked.length; i++) {
      length += Math.hypot(walked[i][0] - walked[i - 1][0], walked[i][1] - walked[i - 1][1]);
    }
    stats.lastPlanMs = now() - t0;
    return { points: walked, length_m: length };
  }

  /** T-3264: the passages of a footprint that clear `passageNeed` (walker.js laneAt). */
  function lanesOf(fp) {
    return (fp?.passages ?? []).filter(l => l.clear >= passageNeed && l.lane?.length >= 3);
  }
  /** Inside a passage's lane and at least `clear` metres off each of its side walls. */
  function inLane(lane, e, n, clear) {
    return inside(e, n, lane.lane)
      && lane.walls.every(([[ax, ay], [bx, by]]) => segDist(e, n, ax, ay, bx, by) >= clear);
  }

  /** Exact capsule check for the short connection from an arbitrary start to
   * the grid, and for the controller's next step. No snapping across a wall. */
  function clearSegment(ae, an, be, bn) {
    // T-4164: while a job moves the window the frame is answered as off it (nothing blocked).
    if (movingInJob()) return true;
    ensure({ e: ae, n: an });
    const near = footprintsIn(Math.min(ae, be), Math.max(ae, be), Math.min(an, bn), Math.max(an, bn), radius);
    const steps = Math.max(1, Math.ceil(Math.hypot(be - ae, bn - an) / 0.2));
    let prev = exactHeight(ae, an);
    if (prev === null) return false;
    for (let i = 0; i <= steps; i++) {
      const e = ae + (be - ae) * i / steps, n = an + (bn - an) * i / steps;
      if (near.some(f => !f.ground && (Array.isArray(f.walls)
        // T-3405: an enclosure blocks at its walls, its gateways open (see build()).
        ? f.walls.some(w => !w.span && segDist(e, n, w.a[0], w.a[1], w.b[0], w.b[1]) < radius + (w.half ?? 0))
        : (inside(e, n, f.pts) || boundaryDist(e, n, f.pts) < radius)
          && !lanesOf(f).some(l => inLane(l, e, n, radius))))) return false;
      const h = exactHeight(e, n);
      if (h === null || h - prev > stepUp) return false;
      prev = h;
    }
    return true;
  }

  /**
   * Where to stand to look at a building: `max(8, radiusM + 5)` m from its
   * centre toward the nearest street track (its front, in a town where every
   * building faces the road), tested unblocked; failing that the same distance
   * at 30° steps around; failing that the nearest free cell. No search.
   *
   * @param {string} id  the structure (unused by the geometry; kept for callers)
   * @param {{e:number,n:number}} centre
   * @param {number} radiusM
   * @returns {{e:number,n:number}}
   */
  /**
   * Which way a building FACES, as the router reads it: the bearing from its
   * centre to the nearest street track (radians, compass), or south-west when
   * no street is within 150 m — the walker's own default stance.
   */
  function frontBearing(centre) {
    ensure(centre, true);
    const track = nearestCell(centre.e, centre.n, Math.ceil(150 / cell), CLS_TRACK);
    if (track < 0) return 200 * DEG;
    return Math.atan2(centreE(track % grid.cols) - centre.e, centreN((track / grid.cols) | 0) - centre.n);
  }

  function frontage(id, centre) {
    const key = `${id}:${centre.e}:${centre.n}`;
    if (fronts.has(key)) return fronts.get(key);
    ensure(centre, true);
    // A corner house fronts its addressed parcel's street, which need not be
    // the closest street to its centroid (Glessner's long side is on 18th).
    const parcel = streetGrid?.parcels?.find(p => inside(centre.e, centre.n, p.polygon_local_m));
    const face = streetGrid?.faces?.find(f => f.id === parcel?.street_face);
    // Kevin 2026-12-17 ("Go to lands in an alley with no view ... should stop in a normal
    // street with a view of the structure"): without a parcel face (1871's context city), a
    // building fronts the widest street along its sides, not the closest track, which for a
    // big block-filler like the Palmer House was the alley behind it.
    const fp0 = footprints.find(f => f.id === id) ?? grid?.ex?.footprints?.find(f => f.id === id);
    let reach = 0;
    for (const [e, n] of fp0?.pts ?? []) reach = Math.max(reach, Math.hypot(e - centre.e, n - centre.n));
    const near = [];
    let nearest = Infinity;
    for (const r of streetRecords()) {
      let d = Infinity, at = null;
      for (let i = 1; i < r.path.length; i++) {
        const q = segDist(centre.e, centre.n, ...r.path[i - 1], ...r.path[i]);
        if (q < d) { d = q; at = i; }
      }
      if (!Number.isFinite(d)) continue;
      near.push({ r, d, at });
      nearest = Math.min(nearest, d);
    }
    const width = (r) => Math.round(r.track_width_m ?? 6);
    const along = near.filter(x => x.d <= nearest + 6 + 0.6 * reach)
      .sort((x, y) => width(y.r) - width(x.r) || x.d - y.d)[0] ?? null;
    const road = along?.r ?? null;
    let bearing = frontBearing(centre);
    if (!face && along && width(road) > Math.min(...near.filter(x => x.d <= nearest + 0.5).map(x => width(x.r)))) {
      // Face the chosen street: the bearing to its nearest point.
      const [a0, a1] = road.path[along.at - 1], [b0, b1] = road.path[along.at];
      const de = b0 - a0, dn = b1 - a1, len2 = de * de + dn * dn || 1;
      const t = Math.max(0, Math.min(1, ((centre.e - a0) * de + (centre.n - a1) * dn) / len2));
      bearing = Math.atan2(a0 + de * t - centre.e, a1 + dn * t - centre.n);
    }
    if (face) {
      const line = face.street_line_local_m;
      const a = line[0], b = line.at(-1);
      const de = b[0] - a[0], dn = b[1] - a[1], len = Math.hypot(de, dn);
      let e = -dn / len, n = de / len;
      if ((a[0] - centre.e) * e + (a[1] - centre.n) * n < 0) { e = -e; n = -n; }
      bearing = Math.atan2(e, n);
    }
    const normal = { e: Math.sin(bearing), n: Math.cos(bearing) };
    const fp = footprints.find(f => f.id === id);
    let depth = 0, lo = Infinity, hi = -Infinity;
    for (const [e, n] of fp?.pts ?? []) {
      depth = Math.max(depth, (e - centre.e) * normal.e + (n - centre.n) * normal.n);
      const along = (e - centre.e) * normal.n - (n - centre.n) * normal.e;
      lo = Math.min(lo, along); hi = Math.max(hi, along);
    }
    const mid = Number.isFinite(lo) ? (lo + hi) / 2 : 0;
    const result = { bearing, street: parcel?.street ?? road?.id ?? null, width: Number.isFinite(lo) ? hi - lo : 12,
      e: centre.e + normal.e * depth + normal.n * mid,
      n: centre.n + normal.n * depth - normal.e * mid };
    fronts.set(key, result);
    return result;
  }

  /**
   * A free standing point in front of a building. `distance` (metres from the
   * centre) is the caller's when given — main.js's framing rule computes the one
   * that fits the whole building in view (T-0824) — else the old stand-off,
   * `max(8, radius + 5)`.
   */
  function standOff(id, centre, radiusM = 0, { distance = null, mode = 'walk' } = {}) {
    if (!centre || !Number.isFinite(centre.e) || !Number.isFinite(centre.n)) return centre;
    ensure(centre, true);
    const d = Number.isFinite(distance) && distance > 0 ? distance : Math.max(8, (Number(radiusM) || 0) + 5);
    const all = occluderList();
    const key = `${id}:${centre.e}:${centre.n}:${d}:${mode}`;
    if (stands.has(key)) return stands.get(key);
    const front = frontage(id, centre);
    const bearing = front.bearing;
    // Only what stands within the search box can come between a candidate and the front.
    const near = all.filter(o => Math.abs(o.e - front.e) < 110 && Math.abs(o.n - front.n) < 110);
    // Look from the actual street, never a radius that happens to land on a
    // neighbouring lawn. Prefer the opposite sidewalk for a full facade view.
    const mask = mode === 'horse' || mode === 'wagon' ? 1 : 2;
    const ne = Math.sin(bearing), nn = Math.cos(bearing);
    const road = streetRecords().find(r => r.id === front.street);
    let best = null, score = Infinity;
    for (let j = Math.max(0, cellJ(front.n - 100)); j <= Math.min(grid.rows - 1, cellJ(front.n + 100)); j++) {
      for (let i = Math.max(0, cellI(front.e - 100)); i <= Math.min(grid.cols - 1, cellI(front.e + 100)); i++) {
        const k = j * grid.cols + i;
        if (grid.cls[k] === CLS_BLOCKED || !(grid.network[k] & mask)) continue;
        if (mask === 2 && streetGrid && grid.cls[k] !== CLS_WALK) continue;
        if (mask === 2 && (grid.cls[k] === CLS_TRACK || grid.cls[k] === CLS_CROSSING)) continue;
        const e = centreE(i), n = centreN(j), de = e - front.e, dn = n - front.n;
        const out = de * ne + dn * nn, along = Math.abs(de * nn - dn * ne);
        if (out < 3 || along > Math.max(3, out)) continue;
        // Stop at the same frontage, not at the next parallel street beyond a
        // row of houses. Visibility excludes occluding neighbours.
        if (streetGrid && front.street && !(streetGrid.faces ?? []).some(f => f.street === front.street
          && (f.bands?.walk ?? []).some(q => inside(e, n, q))) && mask === 2) continue;
        if (streetGrid && front.street && mask === 1 && !(streetGrid.carriageways ?? []).some(r => r.street === front.street
          && (r.quads_local_m ?? []).some(q => inside(e, n, q)))) continue;
        if (road) {
          const line = mask === 1 ? road.drawn ?? road.path : road.path;
          const half = (mask === 1 ? road.track_width_m ?? 6 : road.corridor_width_m ?? 24.384) / 2;
          if (!line.some((p, i) => i && segDist(e, n, ...line[i - 1], ...p) <= half)) continue;
        }
        let v = Math.abs(out - d) + along * 4 + (grid.cls[k] === CLS_WALK ? 0 : mask === 2 ? 1000 : 0);
        if (v >= score) continue;
        // T-3840: the parcel street's walk asks what sideStand already asks: never a stand on a
        // stoop, area wall or railing. On the heightfield's own 1 m grid the walk cell nearest
        // 1736 Prairie's front was its stoop, and only the gate's differently anchored grid hid it.
        if (typeof standClear === 'function' && !standClear(e, n)) continue;
        if (!clearView(e, n, front.e + ne * (radius + 0.1), front.n + nn * (radius + 0.1), id)) continue;
        // T-3263: a trunk or post between the eye and the front costs its share of the
        // front, and a stand it blocks badly loses to any clear one a few metres along
        // the walk — the house's own parkway trees, which every stand sees past, cost
        // only their share.
        const view = near.length ? frontView({ e, n }, front, near) : null;
        if (view) v += view.hidden * VIEW_COST + (view.near > VIEW_NEAR_BLOCKED || view.hidden > VIEW_BLOCKED ? VIEW_REFUSED : 0);
        if (v >= score) continue;
        score = v; best = { e, n, front, blocked: view?.hidden ?? 0 };
      }
    }
    if (best) { stands.set(key, best); return best; }
    // T-3691 (the owner, 2026-11-22, Pullman's Other Son at the Pullman conservatory: "one more
    // jaunt that ended in a blocked path"): a building behind another on its own lot — the palm
    // house behind the Pullman house — has no clear view from its parcel's street, and the ring
    // below stood the visitor on the house's front stoop, where the walk stopped against the
    // stone. Look from any street's walk that sees the side of it turned that way instead
    // (where the street grid draws its walks: 1904).
    const side = streetGrid && sideStand(id, centre, d, mask, all.filter(o => Math.abs(o.e - centre.e) < 110 && Math.abs(o.n - centre.n) < 110));
    if (side) { stands.set(key, side); return side; }
    // 0, +30, -30, +60, -60, … 180; the first with a clear view of the front, else the
    // first free one (T-3263).
    let free = null;
    for (let step = 0; step <= 6; step++) {
      for (const sign of (step === 0 || step === 6) ? [1] : [1, -1]) {
        const th = bearing + sign * step * 30 * DEG;
        const e = centre.e + Math.sin(th) * d;
        const n = centre.n + Math.cos(th) * d;
        const k = indexAt(e, n);
        if (k < 0 || grid.cls[k] === CLS_BLOCKED) continue;
        const view = near.length ? frontView({ e, n }, front, near) : null;
        if (!view || (view.near <= VIEW_NEAR_BLOCKED && view.hidden <= VIEW_BLOCKED)) return { e, n };
        free ??= { e, n };
      }
    }
    if (free) return free;
    const cellFree = nearestCell(centre.e, centre.n, Math.ceil(60 / cell));
    if (cellFree >= 0) return { e: centreE(cellFree % grid.cols), n: centreN((cellFree / grid.cols) | 0) };
    return { e: centre.e, n: centre.n };
  }

  /**
   * standOff's second look (T-3691): the same rule as the parcel street's (out near the
   * framing distance, little along, a clear and unshaded view), asked of every face of the
   * building — each outward edge normal of its footprint — from a public walk of ANY street
   * (a carriageway on horseback) within 100 m, seen clear of every other footprint. So the
   * Pullman palm house is seen head-on across its court from 18th Street, as J. W. Taylor
   * photographed it, not at a slant past the house. Null when no walk sees a face.
   */
  function sideStand(id, centre, d, mask, near) {
    const fp = footprints.find(f => f.id === id);
    const pts = fp?.pts ?? [];
    if (pts.length < 3) return null;
    let area = 0;
    for (let i = 0; i < pts.length; i++) {
      const [ae, an] = pts[i], [be, bn] = pts[(i + 1) % pts.length];
      area += ae * bn - be * an;
    }
    // Each face's outward bearing, from edges 2 m or longer, one per 10 degrees.
    const bearings = [];
    for (let i = 0; i < pts.length; i++) {
      const [ae, an] = pts[i], [be, bn] = pts[(i + 1) % pts.length];
      const len = Math.hypot(be - ae, bn - an);
      if (len < 2) continue;
      // Counter-clockwise (area > 0) puts the outside on the right of each edge.
      const oe = (area > 0 ? bn - an : an - bn) / len, on = (area > 0 ? ae - be : be - ae) / len;
      const b = Math.atan2(oe, on);
      if (!bearings.some(x => Math.abs(Math.atan2(Math.sin(x - b), Math.cos(x - b))) < 10 * DEG)) bearings.push(b);
    }
    const onPublic = (e, n) => (mask === 2
      ? (streetGrid?.faces ?? []).some(f => (f.bands?.walk ?? []).some(q => inside(e, n, q)))
      : (streetGrid?.carriageways ?? []).some(r => (r.quads_local_m ?? []).some(q => inside(e, n, q))));
    let best = null, score = Infinity;
    for (const bearing of bearings) {
      const ne = Math.sin(bearing), nn = Math.cos(bearing);
      let depth = -Infinity, lo = Infinity, hi = -Infinity;
      for (const [pe, pn] of pts) {
        depth = Math.max(depth, (pe - centre.e) * ne + (pn - centre.n) * nn);
        const along = (pe - centre.e) * nn - (pn - centre.n) * ne;
        lo = Math.min(lo, along); hi = Math.max(hi, along);
      }
      const mid = (lo + hi) / 2;
      const front = { bearing, street: null, width: hi - lo,
        e: centre.e + ne * depth + nn * mid, n: centre.n + nn * depth - ne * mid };
      for (let j = Math.max(0, cellJ(front.n - 100)); j <= Math.min(grid.rows - 1, cellJ(front.n + 100)); j++) {
        for (let i = Math.max(0, cellI(front.e - 100)); i <= Math.min(grid.cols - 1, cellI(front.e + 100)); i++) {
          const k = j * grid.cols + i;
          if (grid.cls[k] === CLS_BLOCKED || !(grid.network[k] & mask)) continue;
          if (mask === 2 && grid.cls[k] !== CLS_WALK) continue;
          const e = centreE(i), n = centreN(j), de = e - front.e, dn = n - front.n;
          const out = de * ne + dn * nn, along = Math.abs(de * nn - dn * ne);
          if (out < 3 || along > Math.max(3, out)) continue;
          let v = Math.abs(out - d) + along * 4;
          if (v >= score) continue;
          if (!onPublic(e, n)) continue;
          if (typeof standClear === 'function' && !standClear(e, n)) continue;
          if (!clearView(e, n, front.e + ne * (radius + 0.1), front.n + nn * (radius + 0.1), id)) continue;
          const view = near.length ? frontView({ e, n }, front, near) : null;
          if (view) v += view.hidden * VIEW_COST + (view.near > VIEW_NEAR_BLOCKED || view.hidden > VIEW_BLOCKED ? VIEW_REFUSED : 0);
          if (v >= score) continue;
          score = v; best = { e, n, front, blocked: view?.hidden ?? 0 };
        }
      }
    }
    return best;
  }

  /**
   * CLEAR VIEW BY BOX (Bill's PC, 2026-11-29): a stand candidate's sight line was tested at
   * every metre against every footprint in town (1835's grade-level jaunts: 2.1 s of a 3.7 s
   * freeze starting "Across Wolf Point"). A point is never inside a footprint outside its
   * box, so only the footprints whose box meets the line's box are sampled; same answer.
   */
  const ptsBoxes = new WeakMap();
  function boxOfPts(pts) {
    let b = ptsBoxes.get(pts);
    if (!b) { b = bboxOf(pts); ptsBoxes.set(pts, b); }
    return b;
  }
  function clearView(ae, an, be, bn, id) {
    const steps = Math.ceil(Math.hypot(be - ae, bn - an));
    const e0 = Math.min(ae, be), e1 = Math.max(ae, be), n0 = Math.min(an, bn), n1 = Math.max(an, bn);
    for (const f of footprints) {
      if (f.id === id) continue;
      const b = f.pts && typeof f.pts === 'object' ? boxOfPts(f.pts) : null;
      if (b && (b.e1 < e0 || b.e0 > e1 || b.n1 < n0 || b.n0 > n1)) continue;
      for (let i = 0; i <= steps; i++) {
        const t = i / Math.max(1, steps);
        if (inside(ae + (be - ae) * t, an + (bn - an) * t, f.pts)) return false;
      }
    }
    return true;
  }

  /** True where the planner will not put a route: footprint, water, off-grid. */
  function blockedAt(e, n) {
    // T-4164: while a job moves the window, the frame is answered as off it (not finished here).
    if (movingInJob()) return !(windowed && inWorld(e, n));
    ensure({ e, n });
    const k = indexAt(e, n);
    // T-3691: off a window, but in the world, the planner has not looked: as before it is built.
    if (k < 0) return !(windowed && inWorld(e, n));
    return grid.cls[k] === CLS_BLOCKED;
  }

  /** The cost class under a point, by name — a debugging aid for harnesses. */
  function classAt(e, n) {
    if (movingInJob()) return 'outside';
    ensure({ e, n });
    const k = indexAt(e, n);
    if (k < 0) return 'outside';
    const c = grid.cls[k];
    return c === CLS_BLOCKED ? 'blocked' : CLASS_NAME[c];
  }

  /** The walk surface the grid sampled under a point (NaN off-grid). */
  function heightAt(e, n) {
    if (movingInJob()) return NaN;
    ensure({ e, n });
    const k = indexAt(e, n);
    return k < 0 ? NaN : grid.hgt[k];
  }

  function invalidate() { grid = null; fronts.clear(); stands.clear(); gateLines.clear(); }

  return {
    plan,
    clearSegment,
    standOff,
    frontBearing,
    frontage,
    blockedAt,
    classAt,
    heightAt,
    /** Nothing drawn between two points but the footprint `id` (jaunt-start.js: a stop's subject in view). */
    clearView,
    invalidate,
    /** T-3405 harness aid: the line a route takes through a gateway span, or null. */
    gateLine,
    /**
     * ONE WINDOW FOR A RIDE (Bill's PC, 2026-11-30): a ground ride across 1871 moved the window
     * twice, to the destination for its stand (standOff pins it) and then to the middle for the
     * walk (cover), 1-1.3 s each on an i5-10400. travel.js asks for the walk's window first; the
     * stand then finds its building well inside it. True when the grid now holds both points
     * (cover()'s answer); a whole-world grid is built if it is not yet, and holds them.
     */
    prepare(a, b) { return cover(a, b); },
    /**
     * T-4164: plan() as a job, off the frame: the window moved and the route searched a slice of
     * SLICE_MS at a time between frames. A promise of plan()'s answer (null: no way), with
     * `cancel()`. `hop` and `hold`: see planSteps (a walk longer than a window, in hops).
     */
    planLater(from, to, { mode = null, hop = false, hold = [], tryMs = 0, inWindow = false } = {}) {
      if (![from?.e, from?.n, to?.e, to?.n].every(Number.isFinite)) return Object.assign(Promise.resolve(null), { settled: true, value: null });
      return later(() => planSteps(from, to, { mode, hop, hold, inWindow }, true), tryMs);
    },
    /** prepare() as a job: the window that holds both points, built between frames. */
    prepareLater(a, b, tryMs = 0) { return later(() => coverSteps([a, b]), tryMs); },
    /** The window that holds every point, built between frames (a walk's next hop). */
    coverLater(pts) { return later(() => coverSteps(pts)); },
    /** The grid (whole, or the window round `at`) built between frames; a harness's warm(). */
    warmLater(at = null, pin = false) { return later(() => ensureSteps(at, pin)); },
    /** True when a plan here would build a grid or move the window first: worth a job. */
    wouldBuild(a, b = null) {
      measureWorld();
      if (building) return true;
      if (!windowed) return !grid;
      const pts = [a, b].filter(q => q && Number.isFinite(q.e) && Number.isFinite(q.n));
      return !grid || !holds(grid, ...pts);
    },
    /** Every job waiting, finished now (travel's simulate(), harnesses). */
    flush,
    /** Jobs waiting or running. */
    get pending() { return jobs.length + (building ? 1 : 0); },
    /** Build the grid now rather than on the first plan (harness convenience). */
    warm() { ensure(); return stats; },
    stats,
    get cell() { return cell; },
    get built() { return grid !== null; },
    get bounds() {
      if (!grid) return null;
      return { e0: grid.e0, e1: grid.e0 + grid.cols * cell, n0: grid.n0, n1: grid.n0 + grid.rows * cell, cols: grid.cols, rows: grid.rows };
    },
  };
}
