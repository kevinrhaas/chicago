// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * fair-attractions-1893.js — the fair's small attractions that stood on the map as names only (T-4427).
 *
 * The owner, 2026-12-19, choosing the missing attractions ("F"): the model Eiffel Tower, the Siamese
 * pavilion, the Australian squatter's hut, the Ferris Wheel's power house and the Rolling Chair
 * Company. Each is one record in data/traces/fairgrounds/1893 (`custom`), placed and described by its
 * sources there (chiefly Rand, McNally & Co.'s Handbook of the World's Columbian Exposition, 1893);
 * this module draws it. A record's plan is one rectangle; its first edge (pts[0] to pts[1]) is the
 * front, and the model faces out of it. Forms, colours and details the sources do not give are
 * reconstructed (L-1893-attractions-4427).
 */
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';

const foot = 0.3048;

/** The record's frame: the plan's middle, its width along the front and depth behind it, the yaw that
 *  turns the model's +z (its front) out of the first edge, and the ground under it. */
export function attractionFrame(record, ground) {
  const pts = record.parts[0].pts;
  const ce = pts.reduce((s, p) => s + p[0], 0) / pts.length, cn = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const [a, b, c] = pts;
  const width = Math.hypot(b[0] - a[0], b[1] - a[1]), depth = Math.hypot(c[0] - b[0], c[1] - b[1]);
  // Out of the front edge: from the middle toward that edge's midpoint.
  const me = (a[0] + b[0]) / 2 - ce, mn = (a[1] + b[1]) / 2 - cn;
  const yaw = Math.atan2(me, -mn);
  const grades = pts.map(([e, n]) => ground(e, n)).filter(Number.isFinite);
  const base = grades.length ? Math.min(...grades) : 0;
  return { e: ce, n: cn, width, depth, yaw, base, top: grades.length ? Math.max(...grades) : 0 };
}

// --- The model Eiffel Tower -------------------------------------------------------------------------
// The 1889 tower at one-fiftieth: 300 m to the top of the flagstaff (6.0 m), its base 125 m square
// (2.5 m), the first platform at 57.6 m (1.15 m) and some 70 m across, the second at 115.7 m (2.31 m)
// and 40 m across, the top at 276 m (5.52 m) under the lantern; four legs leaning in on a curve.
const EIFFEL = Object.freeze({ height: 6.0, base: 2.5, levels: [[0, 1.25], [1.15, 0.7], [2.31, 0.4], [5.52, 0.09]] });
/** Half-width of the tower at height y (metres, model scale): the legs' curve through its platforms. */
export function eiffelHalf(y) {
  const L = EIFFEL.levels;
  for (let i = 1; i < L.length; i++) {
    if (y <= L[i][0]) {
      const [y0, h0] = L[i - 1], [y1, h1] = L[i], t = (y - y0) / (y1 - y0);
      // Ease between the platforms so the legs read as one curve.
      return h0 + (h1 - h0) * (i === 1 ? Math.sin(t * Math.PI / 2) : t * (2 - t) * .5 + t * .5);
    }
  }
  return L.at(-1)[1];
}
function eiffel(g, f, light) {
  const W = f.width, D = f.depth, x0 = -W / 2, z0 = -D / 2;
  const iron = '#6e4a34', dark = '#4a3526', gilt = '#b89252';
  const lawn = '#4f6e3c', gravel = '#b9a88a', water = '#2f4b5a', bed = '#9a3d3a', fence = '#ddd3bf';
  // The ground: lawns either side of a gravel axis, two little lakes, flower beds.
  g.quad([x0, .04, z0], [x0, .04, -z0], [-x0, .04, -z0], [-x0, .04, z0], lawn);
  g.quad([-1.6, .06, z0 + .6], [-1.6, .06, -z0], [1.6, .06, -z0], [1.6, .06, z0 + .6], gravel);
  const tz = -D * .18; // the tower stands back of the middle, the lakes before it
  for (const s of [-1, 1]) {
    g.oval([s * W * .25, .05, D * .12], [W * .11, .03, D * .13], water, light ? 10 : 18, 2);
    g.oval([s * W * .25, .02, D * .12], [W * .12, .03, D * .14], '#8b8670', light ? 10 : 18, 2);
    for (let k = 0; k < (light ? 2 : 4); k++) g.box([s * (W * .42), .15, z0 + 1.5 + k * D * .22], [1.1, .3, 2.4], k % 2 ? '#b8823a' : bed);
    // Bronze figures on their pedestals, as the guide says the statuary was copied.
    g.box([s * 2.6, .35, tz + 3.2], [.5, .7, .5], '#c9c1ad');
    g.rod([s * 2.6, .7, tz + 3.2], [s * 2.6, 1.25, tz + 3.2], .12, .07, '#5a4a32', 6);
  }
  // The tower: four legs, each a box-girder, joined at the platforms; arches over the base.
  const legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const steps = light ? 8 : 18;
  const at = (sx, sz, y, inset = 0) => { const h = eiffelHalf(y) - inset; return [sx * h, y, tz + sz * h]; };
  for (const [sx, sz] of legs) {
    for (let i = 0; i < steps; i++) {
      const y0 = EIFFEL.levels[3][0] * i / steps, y1 = EIFFEL.levels[3][0] * (i + 1) / steps;
      const r0 = .13 * (1 - y0 / 6.2) + .02, r1 = .13 * (1 - y1 / 6.2) + .02;
      g.rod(at(sx, sz, y0), at(sx, sz, y1), r0, r1, iron, 5, false);
      // The lattice: the leg's inner chord and its zig-zag web.
      if (!light && y0 < 2.31) {
        g.rod(at(sx, sz, y0, .18 * (1 - y0 / 3)), at(sx, sz, y1, .18 * (1 - y1 / 3)), .025, .025, dark, 4, false);
        g.rod(at(sx, sz, y0), at(sx, sz, y1, .18 * (1 - y1 / 3)), .012, .012, dark, 3, false);
      }
    }
  }
  // Arches between the legs at the base (decorative, under the first platform).
  for (let side = 0; side < 4; side++) {
    const [ax, az] = legs[side], [bx, bz] = legs[(side + 1) % 4];
    const n = light ? 6 : 12;
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n;
      const p = (t) => {
        const h = eiffelHalf(.25) * .98, x = (ax + (bx - ax) * t) * h, z = tz + (az + (bz - az) * t) * h;
        return [x, .25 + .78 * Math.sin(Math.PI * t), z];
      };
      g.rod(p(t0), p(t1), .03, .03, iron, 4, false);
    }
  }
  // The platforms: the first with its gallery, the second, the top and lantern, the flagstaff.
  for (const [y, h, t] of [[1.15, .72, .12], [2.31, .42, .07]]) {
    g.box([0, y, tz], [h * 2, t, h * 2], iron);
    if (!light) g.box([0, y + t, tz], [h * 2 + .04, .05, h * 2 + .04], gilt);
  }
  g.box([0, 5.52, tz], [.2, .1, .2], iron);
  g.rod([0, 5.57, tz], [0, 5.78, tz], .07, .05, gilt, 8);
  g.oval([0, 5.8, tz], [.06, .05, .06], gilt, 8, 4);
  g.rod([0, 5.8, tz], [0, EIFFEL.height, tz], .008, .006, dark, 4);
  // The booth: a low railing round the garden and a ticket house at the gate (25 cents).
  const post = (x, z) => g.box([x, .45, z], [.08, .9, .08], fence);
  const rail = (a, b) => { g.rod([a[0], .82, a[1]], [b[0], .82, b[1]], .025, .025, fence, 4, false); g.rod([a[0], .4, a[1]], [b[0], .4, b[1]], .02, .02, fence, 4, false); };
  const ring = [[x0, -z0], [-x0, -z0], [-x0, z0], [x0, z0]];
  for (let i = 0; i < 4; i++) {
    const a = ring[i], b = ring[(i + 1) % 4];
    const segs = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.5));
    for (let k = 0; k < segs; k++) {
      const p = [a[0] + (b[0] - a[0]) * k / segs, a[1] + (b[1] - a[1]) * k / segs];
      const q = [a[0] + (b[0] - a[0]) * (k + 1) / segs, a[1] + (b[1] - a[1]) * (k + 1) / segs];
      // The gate: the middle of the front is open beside the ticket house.
      if (i === 0 && Math.abs((p[0] + q[0]) / 2) < 1.7) continue;
      post(...p); rail(p, q);
    }
  }
  const bx = 3.2, bz = -z0 - 1.3;
  g.box([bx, 1.2, bz], [2.2, 2.4, 1.9], '#e8dcc0');
  g.box([bx, 1.3, bz + .96], [1.1, .7, .04], '#2e2a26');
  g.quad([bx - 1.3, 2.4, bz - 1.15], [bx - 1.3, 2.4, bz + 1.15], [bx, 3.05, bz + 1.15], [bx, 3.05, bz - 1.15], '#7a3a32');
  g.quad([bx, 3.05, bz - 1.15], [bx, 3.05, bz + 1.15], [bx + 1.3, 2.4, bz + 1.15], [bx + 1.3, 2.4, bz - 1.15], '#7a3a32');
  for (const s of [-1, 1]) g.tri([bx - 1.1, 2.4, bz + s * .95], [bx + 1.1, 2.4, bz + s * .95], [bx, 3, bz + s * .95], '#e8dcc0');
  // A painted board over the gate.
  g.box([0, 2.6, -z0 + .05], [3.4, .55, .06], '#2c3f5e');
  for (const s of [-1, 1]) g.box([s * 1.7, 1.3, -z0 + .05], [.1, 2.6, .1], fence);
}

// --- The Royal Pavilion of Siam ---------------------------------------------------------------------
// 26 ft square with a 32 ft front: a raised base, a hall of red-lacquered walls between gilded posts,
// and a two-tiered roof of steep gables, its gable faces carved and gilded, finished with finials
// (chofa) at the peaks and the ends of the barge boards. The royal standard flies above.
/** T-4431: a carved, gilded leaf of flame-scroll ornament standing `depth` proud of a wall plane at z
 *  (facing +z when `face` is 1, -z when -1): a pointed blade `w` wide and `h` tall about (cx, cy), leaned
 *  by `lean` radians, its sides returned to the wall so the relief catches the light. */
function leaf(g, cx, cy, z, face, w, h, lean, color, depth = .05) {
  const c = Math.cos(lean), s = Math.sin(lean);
  const at = (x, y, d) => [cx + x * c - y * s, cy + x * s + y * c, z + face * d];
  const outline = [[-w / 2, -h / 2], [-w * .42, h * .05], [-w * .12, h * .32], [0, h / 2], [w * .12, h * .32], [w * .42, h * .05], [w / 2, -h / 2], [0, -h * .3]];
  const front = outline.map(([x, y]) => at(x, y, depth)), back = outline.map(([x, y]) => at(x, y, 0));
  const mid = at(0, 0, depth * 1.4);
  for (let i = 0; i < outline.length; i++) {
    const j = (i + 1) % outline.length;
    if (face > 0) g.tri(mid, front[i], front[j], color); else g.tri(mid, front[j], front[i], color);
    if (face > 0) g.quad(back[i], back[j], front[j], front[i], color); else g.quad(back[j], back[i], front[i], front[j], color);
  }
}

/** T-4431: a gable's carved field: rows of flame-scroll leaves leaning in pairs, a medallion at the heart,
 *  a beaded frieze along the foot, all standing proud of a darker gilded ground ("facade and roof carved
 *  and gilded", Rand McNally Handbook pp. 172-173). The pattern is the Siamese gable's (kranok), drawn
 *  from no photograph of this building (L-1893-siam-carving-4431). */
function carvedGable(g, hw, yb, rise, z, face, light, colors) {
  const { gold, deepGold, red } = colors;
  // the ground: a darker gilt field set just in from the gable's face
  g.tri([-hw * .92, yb + .12, z + face * .01], [0, yb + rise * .9, z + face * .01], [hw * .92, yb + .12, z + face * .01], deepGold);
  // the frieze: beads along the foot
  const beads = light ? 8 : 16;
  for (let k = 0; k < beads; k++) {
    const x = -hw * .85 + (k + .5) * (1.7 * hw) / beads;
    g.oval([x, yb + .22, z + face * .03], [.09, .09, .05], gold, 6, 4);
  }
  // rows of leaves, fewer to the apex, leaning outward from the middle like flames in a draught
  const rows = light ? 3 : 6;
  for (let r = 0; r < rows; r++) {
    const y = yb + .55 + r * (rise * .72) / rows, half = hw * (1 - (y - yb) / rise) * .82;
    const size = Math.min(.55, rise * .72 / rows * 1.05);
    const n = Math.max(1, Math.floor((2 * half) / (size * .75)));
    for (let k = 0; k < n; k++) {
      const x = -half + (k + .5) * (2 * half) / n;
      const lean = -Math.sign(x) * (.25 + .35 * Math.abs(x) / (hw || 1));
      leaf(g, x, y, z, face, size * .62, size, lean, r % 2 ? gold : '#d9ad45', .04 + .02 * (r % 2));
    }
  }
  // the medallion at the heart: a raised disc in a ring of small leaves
  const my = yb + rise * .38;
  g.oval([0, my, z + face * .06], [.42, .42, .08], gold, light ? 8 : 14, 5);
  g.oval([0, my, z + face * .12], [.2, .2, .05], red, 8, 4);
  if (!light) for (let k = 0; k < 10; k++) {
    const t = k * Math.PI / 5;
    leaf(g, Math.cos(t) * .62, my + Math.sin(t) * .62, z, face, .2, .34, t - Math.PI / 2, gold, .05);
  }
}

/** T-4431: the rake's serrated blades (the Siamese bai raka) and the hooked finial at the ridge (chofa),
 *  gilded, in place of a plain barge board's end. */
function rakeBlades(g, hw, yb, top, z, light, gold) {
  const n = light ? 5 : 11;
  for (const s of [-1, 1]) for (let k = 1; k < n; k++) {
    const t = k / n, x = s * hw * (1 - t), y = yb + (top - yb) * t;
    // a blade standing up off the rake, leaning toward the eave
    g.tri([x, y + .05, z], [x + s * .18, y - .02, z], [x + s * .1, y + .42, z], gold);
    g.tri([x, y + .05, z], [x + s * .1, y + .42, z], [x + s * .18, y - .02, z], gold);
  }
  // the chofa: a slender hook rising off the ridge's end and curling back like a bird's head
  let p = [0, top, z];
  const curl = light ? 4 : 7;
  for (let k = 0; k < curl; k++) {
    // up, then hooking back over the ridge (kept within the plinth's plan)
    const a = (k + 1) / curl * Math.PI * .95, q = [0, top + .2 + Math.sin(a) * .7, z - Math.sign(z || 1) * ((1 - Math.cos(a)) * .32 - .06)];
    g.rod(p, q, .07 - k * .006, .065 - k * .006, gold, 5, false);
    p = q;
  }
  // the hang hong at the eaves' ends: a little upturned head
  for (const s of [-1, 1]) g.rod([s * hw, yb, z], [s * (hw + .28), yb + .5, z], .06, .025, gold, 5);
}

function siam(g, f, light) {
  // The plinth is the plan (26 ft); the hall stands back from its edge, the eaves within it.
  const P = 26 * foot, S = P - 1.6, H = 32 * foot, half = S / 2;
  const plinth = .9, wall = 3.4, red = '#9c2a22', gold = '#c99a35', deepGold = '#a77b26', white = '#ece4d2', tile = '#8d2c22', green = '#2f5d45';
  g.box([0, plinth / 2, 0], [P, plinth, P], white);
  // Front steps cut into the plinth's margin between two guardian posts.
  for (let k = 0; k < 3; k++) g.box([0, plinth * (k + 1) / 4 + .01, P / 2 - .02 - (2 - k) * .25 - .125], [2.4, .02, .25], '#d8d0bf');
  for (const s of [-1, 1]) g.box([s * 1.45, plinth + .45, half + .4], [.3, .9, .3], gold);
  const y0 = plinth;
  g.box([0, y0 + wall / 2, 0], [S - .4, wall, S - .4], red);
  // Gilded posts round the hall and the carved panels of the front.
  // T-4431: the posts turned, with lotus capitals and bases, not plain boxes.
  const posts = light ? 3 : 5;
  for (let i = 0; i < posts; i++) {
    const t = -half + .2 + i * (S - .4) / (posts - 1);
    for (const [x, z] of [[t, half - .2], [t, -half + .2], [half - .2, t], [-half + .2, t]]) {
      g.lathe([x, y0, z], [[0, .22], [.25, .2], [.32, .15], [wall - .45, .15], [wall - .3, .22], [wall - .12, .26], [wall, .18]], gold, light ? 6 : 10);
      if (!light) g.oval([x, y0 + wall - .3, z], [.24, .14, .24], deepGold, 8, 4);
    }
  }
  g.box([0, y0 + 1.25, half - .17], [1.6, 2.5, .08], '#3a1c14');
  // the door's carved surround: a raised frame and a pointed crown of leaves over it
  for (const s of [-1, 1]) g.box([s * .9, y0 + 1.3, half - .1], [.18, 2.6, .1], gold);
  g.box([0, y0 + 2.6, half - .1], [1.98, .18, .1], gold);
  g.tri([-1.0, y0 + 2.69, half - .08], [1.0, y0 + 2.69, half - .08], [0, y0 + 3.35, half - .08], deepGold);
  if (!light) for (const [x, y, l] of [[0, 3.02, 0], [-.42, 2.86, .5], [.42, 2.86, -.5]]) leaf(g, x, y0 + y, half - .08, 1, .22, .34, l, gold, .05);
  // carved panels each side of the door: a frame and a column of leaves in each
  if (!light) for (const s of [-1, 1]) for (const k of [0, 1]) {
    const x = s * (1.6 + k * 1.1), y = y0 + 1.9;
    g.box([x, y, half - .17], [.7, 1.5, .06], deepGold);
    for (const [dx, w] of [[-.33, .06], [.33, .06]]) g.box([x + dx, y, half - .12], [w, 1.5, .06], gold);
    for (const dy of [-.75, .75]) g.box([x, y + dy, half - .12], [.72, .06, .06], gold);
    for (let r = 0; r < 3; r++) leaf(g, x, y - .45 + r * .45, half - .14, 1, .26, .4, (r % 2 ? .3 : -.3) * s, gold, .04);
  }
  g.box([0, y0 + wall + .12, 0], [S + .1, .24, S + .1], gold);
  // the frieze across the front under the eaves: a carved band of leaves
  if (!light) for (let k = 0; k < 9; k++) leaf(g, -half + .5 + k * (S - 1) / 8, y0 + wall - .2, half - .18, 1, .3, .32, k % 2 ? .4 : -.4, gold, .04);
  // Two tiers of steep gabled roof along the front-to-back axis, the upper set back and higher.
  const tiers = [[y0 + wall + .2, half + .45, half + .7, 3.1], [y0 + wall + 2.3, half * .62, half * .75, H - (y0 + wall + 2.3) - .9]];
  for (const [yb, hw, hl, rise] of tiers) {
    const top = yb + rise;
    for (const s of [-1, 1]) g.quad([s * hw, yb, -hl], [s * hw, yb, hl], [0, top, hl], [0, top, -hl], tile);
    // The gable faces, front and back, carved and gilded (T-4431: in relief, not flat colour).
    for (const z of [hl, -hl]) {
      g.tri([-hw, yb, z], [hw, yb, z], [0, top, z], z > 0 ? gold : deepGold);
      carvedGable(g, hw, yb, rise, z, z > 0 ? 1 : -1, light, { gold, deepGold, red });
      // Barge boards in green and gold along the rakes, their blades and the hooked finials.
      for (const s of [-1, 1]) {
        g.rod([s * hw, yb, z], [0, top, z], .1, .1, green, 4, false);
        g.rod([s * hw, yb, z + .04], [0, top, z + .04], .05, .05, gold, 4, false);
      }
      rakeBlades(g, hw, yb, top, z, light, gold);
    }
  }
  // The spire over the ridge and the royal standard, a white elephant on red.
  const ridge = H - .9;
  g.rod([0, ridge, 0], [0, H + .3, 0], .22, .02, gold, 8);
  const fy = H + .3;
  g.rod([0, ridge, -half * .55], [0, fy + 2.2, -half * .55], .035, .03, '#d8d0c0', 5);
  g.quad([0, fy + 2.15, -half * .55], [0, fy + 1.15, -half * .55], [1.6, fy + 1.15, -half * .55], [1.6, fy + 2.15, -half * .55], '#b2231f', '#b2231f');
  g.quad([1.6, fy + 2.15, -half * .55], [1.6, fy + 1.15, -half * .55], [0, fy + 1.15, -half * .55], [0, fy + 2.15, -half * .55], '#b2231f', '#b2231f');
  for (const dz of [.012, -.012]) g.box([.85, fy + 1.62, -half * .55 + dz], [.6, .38, .005], '#f2eee6');
}

// --- The Australian Squatter's Hut ------------------------------------------------------------------
// A bush hut of the period: walls of split slabs set upright, a roof of sheets of bark held down by
// poles laid over it, a slab-and-stone chimney at one end, a verandah of poles across the front.
function squattersHut(g, f, light) {
  const W = Math.min(8, f.width * .7), D = Math.min(5, f.depth * .5), h = 2.4, ridge = 4.1;
  const slab = '#7d6a55', slabDark = '#5f4f40', bark = '#5b4a3b', pole = '#8a7457', stone = '#8c8476', earth = '#7a6448';
  const ew = f.width / 2 - .8, ed = f.depth / 2 - .8;
  g.quad([-ew, .03, -ed], [-ew, .03, ed], [ew, .03, ed], [ew, .03, -ed], earth);
  // Slab walls: upright split slabs, alternately lighter and darker, with a door and a window.
  const n = light ? 10 : 26;
  for (let i = 0; i < n; i++) {
    const x = -W / 2 + (i + .5) * W / n, tint = i % 3 ? slab : slabDark;
    for (const z of [-D / 2, D / 2]) {
      if (z > 0 && Math.abs(x + .6) < .55) continue; // the door
      g.box([x, h / 2, z], [W / n * .96, h, .09], tint);
    }
  }
  const m = light ? 6 : 14;
  for (let i = 0; i < m; i++) {
    const z = -D / 2 + (i + .5) * D / m;
    for (const s of [-1, 1]) g.box([s * W / 2, h / 2, z], [.09, h, D / m * .96], i % 3 ? slab : slabDark);
  }
  for (const s of [-1, 1]) g.tri([s * W / 2, h, -D / 2], [s * W / 2, h, D / 2], [s * W / 2, ridge, 0], slab);
  g.box([-.6, 1, D / 2 - .03], [1.0, 2, .05], '#3c3128');
  g.box([1.9, 1.45, D / 2 + .02], [.8, .6, .04], '#2a2a2a');
  // The bark roof and the poles laid over it to hold it down.
  for (const s of [-1, 1]) g.quad([-W / 2 - .35, h - .1, s * (D / 2 + .35)], [W / 2 + .35, h - .1, s * (D / 2 + .35)], [W / 2 + .35, ridge, 0], [-W / 2 - .35, ridge, 0], bark);
  for (let k = 0; k < (light ? 3 : 5); k++) {
    const x = -W / 2 + .4 + k * (W - .8) / (light ? 2 : 4);
    for (const s of [-1, 1]) g.rod([x, h - .05, s * (D / 2 + .3)], [x, ridge + .12, s * .05], .055, .055, pole, 4, false);
  }
  g.rod([-W / 2 - .4, ridge + .05, 0], [W / 2 + .4, ridge + .05, 0], .07, .07, pole, 5);
  // The chimney at the west end: stone below, slabs above.
  g.box([-W / 2 - .55, .9, 0], [1.1, 1.8, 1.6], stone);
  g.box([-W / 2 - .5, (1.8 + ridge + .6) / 2, 0], [.8, ridge + .6 - 1.8, 1.0], slabDark);
  // The verandah: a skillion of bark on pole posts across the front.
  const vz = D / 2 + 2;
  for (let k = 0; k < 4; k++) g.rod([-W / 2 + k * W / 3, 0, vz], [-W / 2 + k * W / 3, 2.05, vz], .07, .06, pole, 5);
  g.quad([-W / 2, 2.05, vz + .2], [W / 2, 2.05, vz + .2], [W / 2, h - .15, D / 2], [-W / 2, h - .15, D / 2], bark);
  g.box([1.2, .4, vz - .6], [1.8, .08, .4], pole);
  for (const s of [-1, 1]) g.box([1.2 + s * .8, .2, vz - .6], [.08, .4, .35], pole);
}

// --- The Ferris Wheel's power house -----------------------------------------------------------------
// Three Heine boilers in a boiler room, two engines and four dynamos in an engine room; a brick shell
// with a monitor over each room and an iron stack for the oil-fired boilers (Barrett pp. 20-21).
function powerHouse(g, f, light) {
  // The stack stands inside the plan at its west end; the house fills the rest.
  const W = f.width - 5, D = f.depth, h = 6.2, ox = 2.5, brick = '#8a5a44', trim = '#b39a7e', roof = '#4e4c4a', glass = '#2f3c44', iron = '#3d3b39';
  const at = (x) => x + ox;
  g.box([ox, h / 2, 0], [W, h, D - .3], brick);
  g.box([ox, .35, 0], [W + .1, .7, D - .2], '#6d4a3a');
  g.box([ox, h + .15, 0], [W + .1, .3, D - .1], trim);
  // Two pitched roofs with a ventilating monitor each.
  for (const [x, w] of [[at(-W / 4), W / 2], [at(W / 4), W / 2]]) {
    const e = D / 2 - .1;
    for (const s of [-1, 1]) g.quad([x - w / 2, h + .3, s * e], [x + w / 2, h + .3, s * e], [x + w / 2, h + 2.6, 0], [x - w / 2, h + 2.6, 0], roof);
    for (const s of [-1, 1]) g.tri([x + s * w / 2, h + .3, -e], [x + s * w / 2, h + .3, e], [x + s * w / 2, h + 2.6, 0], brick);
    g.box([x, h + 3.0, 0], [w * .7, .8, 1.8], glass);
    g.box([x, h + 3.5, 0], [w * .74, .2, 2.4], roof);
  }
  // Tall arched windows and the doors; the engine room's big door faces the wheel.
  const bays = light ? 4 : 8;
  for (let i = 0; i < bays; i++) {
    const x = at(-W / 2 + (i + .5) * W / bays);
    for (const z of [D / 2 - .13, -D / 2 + .13]) {
      g.box([x, 3.2, z], [1.3, 3.2, .05], glass);
      g.box([x, 4.95, z], [1.5, .3, .07], trim);
    }
  }
  g.box([at(W / 4), 1.9, D / 2 - .11], [3.4, 3.8, .06], '#3a2c24');
  // The boilers' stack, banded iron on a brick base, at the boiler room's end.
  const sx = -f.width / 2 + 2.3;
  g.box([sx, 1.5, 0], [3, 3, 3], brick);
  g.rod([sx, 3, 0], [sx, 30, 0], .95, .8, iron, light ? 10 : 16);
  if (!light) for (const y of [8, 14, 20, 26]) g.rod([sx, y, 0], [sx, y + .25, 0], .98, .95, '#2a2928', 16);
  g.rod([sx, 30, 0], [sx, 30.5, 0], 1.0, 1.0, '#2a2928', 16);
  // The steam main leaves underground toward the wheel: its manhole and valve pit at the north wall.
  g.box([at(W / 2 - 2), .08, D / 2 - 1.2], [1.6, .16, 1.6], '#5a5753');
}

// --- The Columbia Rolling Chair Company ------------------------------------------------------------
// A small open-fronted pavilion with the company's board over it, chairs ranked before it for hire.
/** The sculpture with every point moved `dz` along the model's front axis. */
function shifted(g, dz) {
  const p = (q) => [q[0], q[1], q[2] + dz];
  return { ...g, tri: (a, b, c, k) => g.tri(p(a), p(b), p(c), k), quad: (a, b, c, d, k, o) => g.quad(p(a), p(b), p(c), p(d), k, o),
    box: (c, s, k, y) => g.box(p(c), s, k, y), rod: (a, b, ...r) => g.rod(p(a), p(b), ...r), oval: (c, ...r) => g.oval(p(c), ...r) };
}

function chairOffice(g, f, light) {
  // The pavilion stands at the back of the plan, the chairs ranked in front of it.
  const W = Math.min(f.width, 11) - .2, D = Math.min(f.depth, 7), oz = -(f.depth - D) / 2 + .4, h = 3.4, wall = '#e4d6b8', trim = '#2f4a6d', roof = '#6f7d8c';
  g = shifted(g, oz);
  g.box([0, .15, 0], [W, .3, D], '#cfc3a8');
  g.box([0, h / 2 + .3, -D / 2 + .15], [W, h, .3], wall);
  for (const s of [-1, 1]) g.box([s * (W / 2 - .15), h / 2 + .3, 0], [.3, h, D], wall);
  for (let k = 0; k < 4; k++) g.box([-W / 2 + .3 + k * (W - .6) / 3, h / 2 + .3, D / 2 - .2], [.22, h, .22], trim);
  for (const s of [-1, 1]) g.quad([-W / 2, h + .3, s * (D / 2 + .3)], [W / 2, h + .3, s * (D / 2 + .3)], [W / 2, h + 2, 0], [-W / 2, h + 2, 0], roof);
  for (const s of [-1, 1]) g.tri([s * W / 2, h + .3, -D / 2 - .3], [s * W / 2, h + .3, D / 2 + .3], [s * W / 2, h + 2, 0], wall);
  // The board across the front.
  g.box([0, h + .75, D / 2 + .55], [W * .8, .7, .08], trim);
  g.box([0, h + .75, D / 2 + .6], [W * .74, .5, .02], '#e9e0c8');
  g.box([0, 1.05, D / 2 - .8], [W * .5, 1.05, .5], '#7a5a3a'); // the counter
  const count = light ? 4 : 8;
  for (let i = 0; i < count; i++) drawRollingChair(g, -W / 2 + .7 + i * (W - 1.4) / Math.max(1, count - 1), D / 2 + 2.2, light);
}

/** T-4684. One parked wicker chair facing +z. Keep the axle and pusher's grip on
 *  the same centres as a chair going out on hire (rolling-chairs-1893.js).
 *  The frame is shorter here to keep the standing ranks off the pier stair. */
export function drawRollingChair(g, x, z, light) {
  const cane = '#b8955c', wheel = '#2d2b29', iron = '#665949', axle = z - .08;
  const rod = (a, b, r, color) => g.rod(a, b, r, r, color, 5, false);
  g.box([x, .47, z], [.59, .1, .62], cane);
  g.box([x, .536, z], [.54, .032, .57], '#784c38');
  g.box([x, .356, z], [.54, .156, .54], '#906a3f');
  if (!light) for (let i = -4; i <= 4; i++) {
    rod([x + i * .057, .284, z + .271], [x + i * .057, .426, z + .271], .008, cane);
  }
  g.box([x, .801, z - .278], [.54, .52, .06], '#855740');
  g.box([x, .232, z + .432], [.48, .035, .25], cane);
  rod([x - .39, .33, axle], [x + .39, .33, axle], .017, iron);
  rod([x - .28, 1, axle - .42], [x + .28, 1, axle - .42], .023, '#4a3a2a');
  rod([x - .3, 1.063, z - .3], [x + .3, 1.063, z - .3], .023, cane);
  for (const s of [-1, 1]) {
    const side = x + s * .296, hub = x + s * .37;
    rod([side, .43, z - .3], [side, 1.07, z - .3], .024, cane);
    rod([side, .741, z - .3], [side, .741, z + .267], .024, cane);
    rod([side, .741, z + .267], [side, .44, z + .267], .023, cane);
    rod([side, .44, z + .267], [x + s * .22, .232, z + .41], .016, iron);
    rod([side, .45, axle], [side, .33, axle], .02, iron);
    const grip = x + s * .241;
    rod([grip, .67, z - .3], [grip, 1, axle - .42], .015, iron);
    if (!light) for (let i = -2; i <= 2; i++) {
      rod([side, .52, z + .102 * i], [side, .74, z + .102 * i], .011, cane);
    }
    const segments = light ? 10 : 16;
    const rim = k => [hub, .33 - .316 * Math.cos(2 * Math.PI * k / segments),
      axle + .316 * Math.sin(2 * Math.PI * k / segments)];
    for (let k = 0; k < segments; k++) {
      rod(rim(k), rim(k + 1), .016, wheel);
      rod([hub, .33, axle], rim(k), .005, iron);
    }
    g.rod([hub - .03, .33, axle], [hub + .03, .33, axle], .032, .032, iron, 8);
    const caster = x + s * .16;
    g.rod([caster - .014, .102, z + .42], [caster + .014, .102, z + .42], .102, .102, wheel, 8);
    rod([caster, .102, z + .42], [caster, .229, z + .372], .016, iron);
  }
}

const DRAW = { eiffel_model: eiffel, siam_pavilion: siam, squatters_hut: squattersHut, ferris_power_house: powerHouse, rolling_chair_office: chairOffice };
export const ATTRACTIONS_1893 = Object.freeze(Object.keys(DRAW));

/** fair-districts.js specialist: one mesh for the record, stood on its plan and turned to its front. */
export function createCustom(record, ground, confidence, detail) {
  const draw = DRAW[record.custom];
  if (!draw) throw new Error(`No 1893 attraction drawing for ${record.custom}`);
  const f = attractionFrame(record, ground);
  const g = sculpture();
  draw(g, f, detail === 'light');
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .78, metalness: 0, side: THREE.DoubleSide });
  confidence?.patch(material);
  const mesh = new THREE.Mesh(g.geometry(), material);
  mesh.name = `context:fair:${record.id}`;
  mesh.position.set(f.e, f.base, -f.n);
  mesh.rotation.y = f.yaw;
  mesh.castShadow = detail !== 'light';
  mesh.receiveShadow = true;
  mesh.geometry.computeBoundingSphere();
  return [mesh];
}
