// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * la-rabida-1893.js — the Convent of La Rábida at the 1893 fair (T-4616).
 *
 * The record's outline (the Union News plan) was drawn as one olive stone box with tall sheets
 * of glass. Official Views of the World's Columbian Exposition, plate 84 ("Convent of La
 * Rabida"), and the W. B. Conkey halftone in Views of the World's Fair and Midway Plaisance
 * (1894) show the building from across the inlet: whitewashed walls two low storeys high with a
 * few small dark openings, hipped roofs of clay tile, a square bell tower in two arched stages
 * under a tiled cap, and a low square lantern with a pyramid roof over the chapel.
 *
 * What is from the pictures: the whitewash, the tile, the small sparse openings, the eaves about
 * four and a half times a visitor's height, the tower and the lantern. What is ours
 * (L-1893-la-rabida-4616): the ranges are laid round the record's own outline, one range deep
 * from every wall, and the two cloister courts are the ground that is left inside; the church
 * is the record's raised part, with the tower and lantern at its lake end, the end the pictures
 * show them at. No plan of the Chicago copy was found, so the rooms behind the walls are not
 * claimed. The outline itself is unchanged.
 */
import * as THREE from 'three';
import { facadeKit, counterClockwise } from './facade-frame-1893.js';

export const RABIDA = Object.freeze({
  eave: 7.4,        // two low storeys (plate 84: the wall about 4.5 visitors high)
  range: 3.8,       // half the depth of a range: the ridge stands this far in from the wall
  cell: .8,         // the grid the courts are found on, metres
  navePad: 3.2,     // a court keeps this far from the church
  courtMin: 4,      // the smallest court worth opening, metres a side
  tower: { half: 1.75, top: 16.4, apex: 18 },
  lantern: { half: 1.9, wall: 2.3, cap: 1.5 },
});

const WASH = '#f1ecdf', WASH_SHADE = '#e3dccb', TILE = '#b0623f', TILE_EDGE = '#96523a';
const LINTEL = '#a39c8d', OPENING = '#3d4548', SHUTTER = '#583c2b', PAVING = '#c7b08c', BED = '#6f8b4a', IRON = '#343c3c';

const dist = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};
const toRing = (p, ring) => ring.reduce((best, a, i) => Math.min(best, dist(p, a, ring[(i + 1) % ring.length])), Infinity);
function inside(p, ring) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
const toRect = (p, [x0, y0, x1, y1]) => Math.hypot(Math.max(x0 - p[0], 0, p[0] - x1), Math.max(y0 - p[1], 0, p[1] - y1));

/** The largest all-true rectangle of a grid of rows: [row0, col0, row1, col1] (inclusive), or null. */
function largestRectangle(grid) {
  const cols = grid[0].length, heights = new Array(cols).fill(0);
  let best = null, area = 0;
  grid.forEach((row, r) => {
    for (let c = 0; c < cols; c++) heights[c] = row[c] ? heights[c] + 1 : 0;
    const stack = [];
    for (let c = 0; c <= cols; c++) {
      const h = c < cols ? heights[c] : 0;
      let start = c;
      while (stack.length && stack[stack.length - 1][1] >= h) {
        const [s, sh] = stack.pop();
        if (sh * (c - s) > area) { area = sh * (c - s); best = [r - sh + 1, s, r, c - 1]; }
        start = s;
      }
      stack.push([start, h]);
    }
  });
  return best;
}

/**
 * The convent's plan in its own frame (x along the church, origin at the church's middle):
 * the outline and the church counter-clockwise, and the cloister courts as [x0, y0, x1, y1].
 */
export function rabidaPlan(record) {
  const [body, church] = record.parts;
  const nave = counterClockwise(church.pts);
  const long = Math.hypot(nave[1][0] - nave[0][0], nave[1][1] - nave[0][1]) > Math.hypot(nave[2][0] - nave[1][0], nave[2][1] - nave[1][1]) ? 0 : 1;
  const a = nave[long], b = nave[long + 1];
  const run = Math.hypot(b[0] - a[0], b[1] - a[1]);
  // x runs toward the lake (east), so the chapel end is +x
  const sign = b[0] > a[0] ? 1 : -1;
  const u = [sign * (b[0] - a[0]) / run, sign * (b[1] - a[1]) / run], v = [-u[1], u[0]];
  const o = [nave.reduce((s, p) => s + p[0], 0) / 4, nave.reduce((s, p) => s + p[1], 0) / 4];
  const toFrame = (p) => [(p[0] - o[0]) * u[0] + (p[1] - o[1]) * u[1], (p[0] - o[0]) * v[0] + (p[1] - o[1]) * v[1]];
  const toWorld = (q) => [o[0] + u[0] * q[0] + v[0] * q[1], o[1] + u[1] * q[0] + v[1] * q[1]];
  const ring = counterClockwise(body.pts).map(toFrame), naveF = nave.map(toFrame);
  const xs = naveF.map((p) => p[0]), ys = naveF.map((p) => p[1]);
  const naveBox = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const bx = ring.map((p) => p[0]), by = ring.map((p) => p[1]);
  const box = [Math.min(...bx), Math.min(...by), Math.max(...bx), Math.max(...by)];
  const c = RABIDA.cell, depth = 2 * RABIDA.range;
  const cols = Math.ceil((box[2] - box[0]) / c), rows = Math.ceil((box[3] - box[1]) / c);
  const grid = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, k) => {
    const p = [box[0] + (k + .5) * c, box[1] + (r + .5) * c];
    return inside(p, ring) && toRing(p, ring) >= depth + c * .71 && toRect(p, naveBox) >= RABIDA.navePad;
  }));
  const courts = [], pad = Math.ceil(depth / c);
  for (let n = 0; n < 2; n++) {
    const hit = largestRectangle(grid);
    if (!hit) break;
    const [r0, c0, r1, c1] = hit;
    if ((r1 - r0 + 1) * c < RABIDA.courtMin || (c1 - c0 + 1) * c < RABIDA.courtMin) break;
    courts.push([box[0] + c0 * c, box[1] + r0 * c, box[0] + (c1 + 1) * c, box[1] + (r1 + 1) * c]);
    for (let r = Math.max(0, r0 - pad); r <= Math.min(rows - 1, r1 + pad); r++) {
      for (let k = Math.max(0, c0 - pad); k <= Math.min(cols - 1, c1 + pad); k++) grid[r][k] = false;
    }
  }
  return { ring, nave: naveF, naveBox, box, courts, toFrame, toWorld, u, v, eave: RABIDA.eave, top: body.height_m };
}

/** The roof's height over the eave at a point of the plan's frame. */
export function rabidaRise(plan, q) {
  const pitch = (plan.top - plan.eave) / RABIDA.range;
  let d = Math.min(RABIDA.range, toRing(q, plan.ring));
  for (const court of plan.courts) d = Math.min(d, toRect(q, court));
  return pitch * d;
}

// The outline clipped to one cell of the roof grid (Sutherland-Hodgman against the cell).
function clip(ring, [x0, y0, x1, y1]) {
  let pts = ring;
  const cut = (keep, cross) => {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], ia = keep(a), ib = keep(b);
      if (ia) out.push(a);
      if (ia !== ib) out.push(cross(a, b));
    }
    pts = out;
  };
  const atX = (x) => (a, b) => [x, a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])];
  const atY = (y) => (a, b) => [a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]), y];
  cut((p) => p[0] >= x0, atX(x0)); if (pts.length < 3) return [];
  cut((p) => p[0] <= x1, atX(x1)); if (pts.length < 3) return [];
  cut((p) => p[1] >= y0, atY(y0)); if (pts.length < 3) return [];
  cut((p) => p[1] <= y1, atY(y1));
  return pts.filter((p, i) => {
    const q = pts[(i + 1) % pts.length];
    return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-4;
  });
}

export function drawRabida(record, datum, bottom, api) {
  const { light, vertex, slab } = api;
  const kit = facadeKit(api, datum), { Y } = kit;
  const plan = rabidaPlan(record), R = RABIDA, foot = bottom - datum;
  const W = plan.toWorld, eave = plan.eave;
  const world = (ring) => ring.map(W);

  // ---- the tile roofs: one range deep from every wall, down again to each court ----
  const step = light ? 2 * R.cell : R.cell;
  const lines = (lo, hi, extra) => {
    const out = [];
    for (let x = lo; x < hi - 1e-6; x += step) out.push(x);
    out.push(hi, ...extra);
    return [...new Set(out.map((x) => Math.round(x * 1e4) / 1e4))].sort((a, b) => a - b);
  };
  const gx = lines(plan.box[0], plan.box[2], plan.courts.flatMap((c) => [c[0], c[2]]));
  const gy = lines(plan.box[1], plan.box[3], plan.courts.flatMap((c) => [c[1], c[3]]));
  const tileAt = (q) => vertex(W(q), Y(eave + rabidaRise(plan, q)), TILE);
  for (let i = 0; i + 1 < gx.length; i++) for (let j = 0; j + 1 < gy.length; j++) {
    const cell = [gx[i], gy[j], gx[i + 1], gy[j + 1]], mid = [(cell[0] + cell[2]) / 2, (cell[1] + cell[3]) / 2];
    if (plan.courts.some((c) => mid[0] > c[0] && mid[0] < c[2] && mid[1] > c[1] && mid[1] < c[3])) continue;
    const reach = Math.hypot(cell[2] - cell[0], cell[3] - cell[1]) / 2;
    if (inside(mid, plan.ring) && toRing(mid, plan.ring) > reach) {
      const q = [[cell[0], cell[1]], [cell[2], cell[1]], [cell[2], cell[3]], [cell[0], cell[3]]];
      const h = q.map((p) => rabidaRise(plan, p));
      // split along the diagonal the roof is flatter on, so hips and valleys stay crisp
      const order = Math.abs(h[0] - h[2]) <= Math.abs(h[1] - h[3]) ? [0, 1, 2, 0, 2, 3] : [0, 1, 3, 1, 2, 3];
      for (const k of order) tileAt(q[k]);
      continue;
    }
    const poly = clip(plan.ring, cell);
    if (poly.length < 3) continue;
    for (const tri of THREE.ShapeUtils.triangulateShape(poly.map(([x, y]) => new THREE.Vector2(x, y)), [])) {
      for (const k of tri) tileAt(poly[k]);
    }
  }

  // ---- whitewashed walls: a few small openings, a plank door on the long walls ----
  const eaveCourse = (f) => {
    f.block(0, f.len, 0, .2, eave - .16, eave + .02, TILE_EDGE, true);
  };
  function rangeWall(f, seed, court = false) {
    const n = Math.max(1, Math.round(f.len / 4.4)), w = f.len / n, mid = 3.75;
    for (let i = 0; i < n; i++) {
      const l = i * w, r = l + w, x = (l + r) / 2;
      const door = !court && f.len > 13 && i === Math.floor(n / 2);
      const low = door ? { x, w: .68, y0: .04, y1: 2.5, fill: SHUTTER, rec: .34, jamb: WASH_SHADE, soffit: LINTEL }
        : !court && f.len > 5 && (i + seed) % 2 === 0 ? { x, w: .3, y0: 1.75, y1: 2.65, fill: OPENING, rec: .32, jamb: WASH_SHADE, soffit: LINTEL } : null;
      const high = f.len > 3.4 && (court || (i + seed) % 3 !== 1) ? { x, w: .36, y0: 4.95, y1: 6.1, fill: OPENING, rec: .32, jamb: WASH_SHADE, soffit: LINTEL } : null;
      if (court) cloisterBay(f, l, r, mid);
      else f.wall(l, r, foot, mid, WASH, 0, low);
      f.wall(l, r, mid, eave - .16, WASH, 0, high);
    }
    eaveCourse(f);
  }
  // A cloister bay: a round arch on square piers, the walk behind it in shade.
  function cloisterBay(f, l, r, top) {
    const x = (l + r) / 2, half = Math.min(1.25, (r - l) / 2 - .32);
    f.wall(l, r, .0, top, WASH, 0, { x, w: half, y0: .05, y1: 2.05 + half, arch: true, fill: '#2f2a25', rec: .9, jamb: WASH_SHADE, soffit: LINTEL });
    if (!light) f.block(l, r, 0, .07, top - .12, top, WASH_SHADE, true);
  }
  kit.frames(world(plan.ring)).forEach((f, i) => rangeWall(f, i));
  for (const c of plan.courts) {
    // clockwise, so the walls face into the court
    const ring = [[c[0], c[1]], [c[0], c[3]], [c[2], c[3]], [c[2], c[1]]];
    kit.frames(world(ring)).forEach((f, i) => rangeWall(f, i, true));
    slab(world([[c[0], c[1]], [c[2], c[1]], [c[2], c[3]], [c[0], c[3]]]), Y(.04), PAVING);
    const inset = Math.min(1.5, (c[2] - c[0]) / 4, (c[3] - c[1]) / 4);
    slab(world([[c[0] + inset, c[1] + inset], [c[2] - inset, c[1] + inset], [c[2] - inset, c[3] - inset], [c[0] + inset, c[3] - inset]]), Y(.1), BED);
  }

  // ---- the church: the record's raised part, hipped in tile, small lights under its eave ----
  const churchTop = record.parts[1].height_m, nb = plan.naveBox, halfNave = (nb[3] - nb[1]) / 2;
  const churchEave = churchTop - .36 * halfNave;
  const naveRing = [[nb[0], nb[1]], [nb[2], nb[1]], [nb[2], nb[3]], [nb[0], nb[3]]];
  kit.frames(world(naveRing)).forEach((f, i) => {
    const n = i % 2 ? 0 : Math.max(2, Math.round(f.len / 6.5)), w = f.len / Math.max(1, n);
    if (!n) f.panel(0, f.len, eave - .6, churchEave, WASH);
    for (let k = 0; k < n; k++) {
      f.wall(k * w, (k + 1) * w, eave - .6, churchEave, WASH, 0,
        { x: (k + .5) * w, w: .3, y0: churchEave - 1.5, y1: churchEave - .45, fill: OPENING, rec: .3, jamb: WASH_SHADE, soffit: LINTEL });
    }
    f.block(0, f.len, 0, .2, churchEave - .16, churchEave + .02, TILE_EDGE, true);
    // the long sides carry the slopes; the ends are hipped
    if (i % 2 === 0) f.face(TILE, [0, churchEave, 0], [f.len, churchEave, 0], [f.len - halfNave, churchTop, -halfNave], [halfNave, churchTop, -halfNave]);
    else f.face(TILE, [0, churchEave, 0], [f.len, churchEave, 0], [f.len / 2, churchTop, -halfNave]);
  });

  // ---- the bell tower: beside the church at its lake end, two arched stages and a tiled cap ----
  const T = R.tower, towerAt = W([nb[2] - 9.5, nb[3] + T.half - .2]);
  const stages = [[eave - .6, 12.1, T.half, null], [12.1, 14.3, T.half, 13.75], [14.3, T.top, T.half - .22, T.top - .5]];
  for (const [lo, hi, half, crown] of stages) {
    for (const f of kit.shaft(towerAt, half, plan.u)) {
      f.wall(0, f.len, lo, hi, WASH, 0, crown ? { x: f.len / 2, w: .52, y0: lo + .5, y1: crown, arch: true, fill: '#2f2a25', rec: .45, jamb: WASH_SHADE, soffit: LINTEL } : null);
      f.block(-.08, f.len + .08, 0, .1, hi - .16, hi, WASH_SHADE, true);
    }
  }
  const [capSide] = kit.shaft(towerAt, T.half - .02, plan.u);
  capSide.cap(-.1, capSide.len + .1, -capSide.len - .1, .1, T.top, T.apex, TILE);
  cross(towerAt, T.apex);

  // ---- the lantern over the chapel end: a low square drum, round lights, a pyramid of tile ----
  const Lt = R.lantern, lanternAt = W([nb[2] - Lt.half - 1.1, (nb[1] + nb[3]) / 2]);
  const drumBase = churchEave + .2, drumTop = churchTop + Lt.wall - 1;
  for (const f of kit.shaft(lanternAt, Lt.half, plan.u)) {
    f.panel(0, f.len, drumBase, drumTop, WASH);
    const x = f.len / 2, h = (churchTop + drumTop) / 2 + .1, r = .34, n = light ? 6 : 10;
    for (let k = 0; k < n; k++) {
      const a0 = 2 * Math.PI * k / n, a1 = 2 * Math.PI * (k + 1) / n;
      f.face(OPENING, [x, h, .03], [x + r * Math.cos(a0), h + r * Math.sin(a0), .03], [x + r * Math.cos(a1), h + r * Math.sin(a1), .03]);
    }
    f.block(-.1, f.len + .1, 0, .16, drumTop - .14, drumTop + .02, TILE_EDGE, true);
  }
  const [lanternSide] = kit.shaft(lanternAt, Lt.half, plan.u);
  lanternSide.cap(-.14, lanternSide.len + .14, -lanternSide.len - .14, .14, drumTop, drumTop + Lt.cap, TILE);
  cross(lanternAt, drumTop + Lt.cap);

  function cross(c, base) {
    const [f] = kit.shaft(c, .045, plan.u);
    f.box(0, f.len, -f.len, 0, base - .1, base + 1.05, IRON);
    f.box(-.22, f.len + .22, -f.len, 0, base + .62, base + .71, IRON);
  }
}
