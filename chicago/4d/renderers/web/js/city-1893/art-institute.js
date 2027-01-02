// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The World's Congress Auxiliary building (the Art Institute), Michigan Avenue at Adams,
 * as it stood on 1 July 1893. Shepley, Rutan & Coolidge.
 *
 * Frame: origin at the middle of the west front, u = east (into the building; the wing wall's
 * ground floor is u 0), v = north. y 0 is the level of the walk before the steps; the lawn the
 * building stands on is G above it, and every height below is from that lawn at the wall's foot.
 *
 * MEASURED, by one solution of three photographs together (before the lions, c. 1893; the front
 * elevation; Johnson's 1898 frontispiece) scaled by the 98.1 m front: every height, bay, opening
 * and projection of the west front, the south side, the pavilion roof's ridge, the steps.
 * FROM THE PLANS (Inland Architect, Dec. 1893, built walls in black): the two wings and no east
 * range, the three windows in each wing's east end, the court's canted corners, the loggias' depth.
 * INFERRED: the north side (the south mirrored, as the plans have it), the court walls' stone and
 * upper windows, the roofs behind the cresting, the two temporary halls' outsides (their inside
 * walls were upright boards).
 * RECONSTRUCTED: the carving. The panels are known copies of the Parthenon's frieze; how many
 * figures, where they stand and roughly what they carry are read off the front elevation, the rest is
 * modelled after the type. So too the spandrels' winged figures and the roundels' devices;
 * the plain rooms seen through the ground floor's plate glass; the white screen in the south side's
 * third window is in the picture of 1893, what it was is not known;
 * the stone's colour, the door leaves before their fittings, the lawn beyond the pictures.
 * LEFT OFF: the lions, lamps and their carved pedestals, the painters' names and the building's
 * own name in the frieze, the loggia statues, the flagpole. Later pictures show them; the one
 * picture before the lions is too small to read the frieze, and shows none of the rest.
 */
import { mat, FAMILY as F, ringArea } from '../city-kit-1893.js';

const G = 1.1;                       // lawn at the wall's foot, over the walk
const HG = 48.64, TU = 0.21, TB = 0.45;  // half the front at the ground floor; the upper wall's set-back; the base's spread
const D = 52.6, PU = -4.05, PV = 14.34;  // wings' depth; the pavilion's face and half width
const R0 = 13.2, R1 = 40, RS = 0.25;     // the side's recessed middle
const CV = 32.2, WU = 13.2, KV = 8.2, KU = 19.5; // court wall, west range's back, central block
const BAY = [44.23, 39.66, 35.09, 30.52, 25.95, 21.38, 16.81];
const SIDE = [15.8, 21.2, 26.6, 32, 37.4], EAST = [40.35 + 4.57, 40.35, 40.35 - 4.57];
const AP = 23.48, SL = 0.3987, PE = 15.06; // the gable's apex, slope and eave
const ROOF_BACK = 13.2;

export const PARTS = [
  { ring: [[0, 49.1], [0, 14.8], [0, -14.8], [0, -49.1], [14, -49.1], [14, 49.1]], top: 18.8 },
  { ring: [[-4.5, -14.8], [0, -14.8], [0, 14.8], [-4.5, 14.8]], top: 21 },
  { ring: [[14, 31.8], [53.05, 31.8], [53.05, 49.1], [14, 49.1]], top: 18.8 },
  { ring: [[14, -49.1], [53.05, -49.1], [53.05, -31.8], [14, -31.8]], top: 18.8 },
  { ring: [[14, -8.2], [19.5, -8.2], [19.5, 8.2], [14, 8.2]], top: 22 },
  { ring: [[14, 9.2], [49.2, 9.2], [49.2, 29.4], [14, 29.4]], top: 12 },
  { ring: [[14, -29.4], [49.2, -29.4], [49.2, -9.2], [14, -9.2]], top: 12 },
  { ring: [[-15.3, -18.3], [-4.5, -18.3], [-4.5, 18.3], [-15.3, 18.3]], top: 2.2, solid: false },
];

const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
// Bedford limestone, buff grey and close-jointed: the joints are drawn here, block by block, so the
// stone wears the smooth carved surface and not the rough masonry photograph.
const LS = mat('#c9bfa9', F.carved), LSL = mat('#cfc5b0', F.carved), LSN = mat('#d6cdb9', F.carved);
const TINTS = ['#c9bfa9', '#ccc2ad', '#c5bba4', '#cdc4af', '#c3b9a2', '#cac0ab'].map((c) => mat(c, F.carved));
const PALES = ['#d5ccb9', '#d8d0be', '#d0c7b3', '#d6cebb', '#d2c9b5', '#dad2c0'].map((c) => mat(c, F.carved));
const JT = mat('#7a7263', F.carved), JOINT = mat('#a0967f', F.carved), CARVE = mat('#cabfa9', F.carved), TRIM = mat('#d0c6b1', F.carved);
const BASE = mat('#dcd6c9', F.carved), SHADE = mat('#6f685c', F.carved), DEEP = mat('#36322c', F.carved);
// under the cornices, where soot and shade keep the stone dark in every picture
const UNDER = mat('#8d8474', F.carved), SOOT = mat('#a0967f', F.carved), LIGHTS = mat('#b3b6ae', F.iron);
const CREST = mat('#777165', F.carved), COPPER = mat('#80766a', F.iron);
const CARVING = range(13, (i) => { const t = i / 2, k = Math.min(5, Math.floor(t)), S = [[106, 97, 80], [133, 123, 104], [160, 149, 127], [185, 174, 152], [202, 191, 169], [216, 205, 184], [226, 217, 198]]; return mat('#' + S[k].map((v, c) => Math.round(v + (S[k + 1][c] - v) * (t - k)).toString(16).padStart(2, '0')).join(''), F.carved); });
// The roofs. Both photographs from the southwest show the pavilion's slope pale, close to the sky in tone,
// from the gable back; Flinn (1893) calls the roof copper and glass. So: pale sheet metal and glass. No
// photograph shows the wings' roofs, which lie behind the cresting: they are given the pavilion's.
const SHEET = mat('#c2c5c0', F.signpaint), SEAM = mat('#a2a6a1', F.signpaint), RIDGE = mat('#85877f', F.signpaint), PANE = mat('#b3bdbd', F.signpaint), ASTRAGAL = mat('#87908f', F.signpaint), 
  GLASS = mat('#56616a', F.signpaint), DIM = mat('#404344', F.signpaint), WALLS = mat('#7d7568', F.signpaint), CHEEK = mat('#6b6458', F.signpaint), DADO = mat('#4b4339', F.signpaint), CEIL = mat('#8f887b', F.signpaint), BOARDS = mat('#5a4d3f', F.signpaint);
const BASES = ['#dcd6c9', '#d5cfc1', '#e0dbcf', '#d1cabb'].map((c) => mat(c, F.carved)), DUSKS = ['#5d5548', '#60584b', '#5a5346'].map((c) => mat(c, F.carved)), DUSK = mat('#4a443a', F.carved);
// the front loggia's back wall: even stone, darker towards its ceiling as the pictures have it
const grey = (t, k) => mat('#' + [[152, 141, 121], [98, 90, 76]].reduce((a, b) => a.map((v, i) => Math.round((v + (b[i] - v) * t) * k))).map((v) => v.toString(16).padStart(2, '0')).join(''), F.carved);
const BACKS = range(6, (i) => [1, 0.98, 1.02].map((k) => grey(i / 5, k))), GROUT = range(6, (i) => grey(i / 5, 0.8));
const JAMB = mat('#c4baa4', F.signpaint), MID = mat('#b3a994', F.carved);
const TREAD = mat('#cbc4b4', F.signpaint);   // a tread: smooth stone, without the flagstone photograph
const SCROLL = mat('#a89e8b', F.carved);
const PORCH = mat('#575146', F.carved);
const SASH = mat('#3a2f26', F.signpaint), DOOR = mat('#3d2a1c', F.signpaint), BLIND = mat('#d8d1bf', F.cloth), HOLLAND = mat('#f4efe3', F.signpaint);
const STEP = mat('#bdb6a7', F.carved), WALK = mat('#b9b1a0', F.ground), LAWN = mat('#656a44', F.ground);
const COURT = mat('#a98f70', F.brick), PINE = mat('#a58d68', F.wood), FELT = mat('#5d574e', F.ground), BLACK = mat('#15140f', F.signpaint);

const mirror = (ring) => ring.map(([u, v]) => [u, -v]).reverse();
const near = (path, u, v) => {        // metres along a wall to the point nearest (u, v)
  let best = [Infinity, 0];
  for (let i = 0; i < path.points.length - 1; i++) {
    const [a, b] = [path.points[i], path.points[i + 1]], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
    const t = Math.max(0, Math.min(l, ((u - a[0]) * dx + (v - a[1]) * dy) / l)), d = Math.hypot(a[0] + dx * t / l - u, a[1] + dy * t / l - v);
    if (d < best[0] - 1e-6) best = [d, path.at[i] + t];
  }
  return best[1];
};
/** The outer wall, set in by `t`, from the north wing's court corner round by the west to the south wing's. */
const outer = (t, step = RS) => {
  const h = HG - t, d = D - t, n = [[d, CV], [d, h], [R1 + t, h], [R1 + t, h - step], [R0 - t, h - step], [R0 - t, h], [t, h], [t, PV - t], [PU + t, PV - t]];
  return [...n, ...mirror(n)];
};

/**
 * A wall on `path` whose depths run true. The kit's point() spreads a corner's mitre along the whole
 * of each straight, so anything set back or forward slides along the wall; a plan point a little in
 * from either end keeps the mitre at the corner. `bends` are the real corners, `s` along the wall.
 */
const truer = (kit, path) => {
  const pts = [], real = [];
  path.forEach((a, i) => {
    real.push(pts.length); pts.push(a);
    const b = path[i + 1]; if (!b) return;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), c = Math.min(0.85, l / 2 - 0.1); if (l < 1) return;
    for (const t of [c / l, 1 - c / l]) pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  });
  const W = kit.wall(pts); W.bends = real.map((i) => W.at[i]);
  // the skin piece by piece between plan points: fewer, squarer triangles
  W.hide = ({ y0, y1, s0 = 0, s1 = W.length }, m, ops = [], o = {}) => { for (let i = 0; i < W.at.length - 1; i++) { const a = Math.max(s0, W.at[i]), b = Math.min(s1, W.at[i + 1]); if (b - a > 1e-3) W.skin({ s0: a, s1: b, y0, y1 }, m, ops.filter((q) => q.s > a && q.s < b), o); } };
  return W;
};

export function draw(kit, place = {}) { kit.at(0, 0, 0, () => building(kit, place), G); }

function building(kit, place) {
  const { light } = kit, M = kit.M;
  const steps = light ? 6 : 12;
  const V = (W, s, y, z) => W.point(s, y, z);

  /** A stone standing `lift` proud of the wall: its face and rim. */
  function stone(W, ring, m, z1 = 0, z0 = -0.045) {
    const r = ringArea(ring) < 0 ? ring.slice().reverse() : ring;
    W.face(r, z1, m);
    if (light) return;
    r.forEach((a, i) => { const b = r[(i + 1) % r.length]; if (a[1] > TOP - 1e-3 && b[1] > TOP - 1e-3 && z1 < 0.02) return; W.poly([[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]], m); });
  }
  /** On a phone an opening is its reveal and one dark pane; the frames are left to the full drawing. */
  const plain = (W, ops, z = 0, pane = M.glass, always = false) => { if (!light && !always) return ops; for (const o of ops) { const r = o.reveal ?? 0.22; W.rect(o.s - o.w / 2, o.s + o.w / 2, o.y, o.y + o.h, z - r + 0.005, pane); } return ops.map((o) => ({ ...o, sash: { type: 'none' }, sill: null })); };
  /** Raised disc or ring on a wall. */
  function disc(W, s, y, r0, r1, z0, z1, m, n = light ? 8 : 16) {
    const P = (r, a, z) => [s + r * Math.cos(a), y + r * Math.sin(a), z];
    for (let i = 0; i < n; i++) {
      const a = 2 * Math.PI * i / n, b = 2 * Math.PI * (i + 1) / n;
      W.poly([P(r1, a, z0), P(r1, b, z0), P(r1 * 0.94 + r0 * 0.06, b, z1), P(r1 * 0.94 + r0 * 0.06, a, z1)], m);
      if (r0 > 0) { W.poly([P(r1 * 0.94 + r0 * 0.06, a, z1), P(r1 * 0.94 + r0 * 0.06, b, z1), P(r0, b, z1), P(r0, a, z1)], m); W.poly([P(r0, a, z1), P(r0, b, z1), P(r0 * 0.94, b, z0), P(r0 * 0.94, a, z0)], m); }
      else W.poly([P(r1 * 0.94, a, z1), P(r1 * 0.94, b, z1), P(0, 0, z1 * 1.15)], m);
    }
  }
  /**
   * Blocks laid over a rectangle of wall, the joints showing between them. `holes` are [s0, s1, y0, y1]
   * left out; `arch` [s, y, r, inside] keeps the blocks in or out of a circle; `hi(s)` is a slope over them.
   */
  function ashlar(W, s0, s1, y0, y1, tints, { z = 0.012, h = 0.455, w = 1.3, seed = 0, holes = [], arches = [], hi = null, g = 0.009 } = {}) {
    if (light) return;
    const rows = Math.max(1, Math.round((y1 - y0) / h));
    const lay = (a, b, c, d, m) => {
      const q = holes.find((q) => q[0] < b - 0.02 && q[1] > a + 0.02 && q[2] < d - 0.02 && q[3] > c + 0.02);
      if (q) { if (q[0] > a + 0.05) lay(a, q[0], c, d, m); if (q[1] < b - 0.05) lay(q[1], b, c, d, m); const l = Math.max(a, q[0]), r = Math.min(b, q[1]); if (q[2] > c + 0.05) lay(l, r, c, q[2], m); if (q[3] < d - 0.05) lay(l, r, q[3], d, m); return; }
      const arch = arches.find(([x, y, R, inside]) => (inside ? c >= y - 0.01 : a < x + R && b > x - R && c < y + R && Math.hypot(Math.max(a - x, x - b, 0), Math.max(c - y, 0)) < R));
      if (arch) {
        const [x, y, R0, inside] = arch, R = R0 + (inside ? -g : g), half = (v) => (v <= y ? R : Math.sqrt(Math.max(0, R * R - (v - y) ** 2))), top = y + R, ys = [...range(4, (i) => c + (d - c) * i / 3), top].filter((v) => v >= c && v <= d).sort((p, q) => p - q);
        for (let i = 0; i < ys.length - 1; i++) {
          const [l, u] = [ys[i], ys[i + 1]]; if (u - l < 1e-3) continue;
          const clip = (v) => Math.max(a, Math.min(b, v)), put = (p, q, t, w) => { if (q - p > 1e-3 || t - w > 1e-3) W.poly([[p, l, z], [Math.max(p, q), l, z], [Math.max(t, w), u, z], [w, u, z]], m); };
          if (inside) put(clip(x - half(l)), clip(x + half(l)), clip(x + half(u)), clip(x - half(u)));
          else if (l >= top - 1e-6) put(a, b, b, a);
          else { if (x - half(u) > a) put(a, clip(x - half(l)), clip(x - half(u)), a); if (x + half(u) < b) put(clip(x + half(l)), b, b, clip(x + half(u))); }
        }
        return;
      }
      if (!hi || (hi(a) >= d && hi(b) >= d)) return W.rect(a, b, c, d, z, m);
      const at = (v) => hi(v) - g - c, e = 1e-3, cross = (p, q, k) => p + (q - p) * (at(p) - k) / (at(p) - at(q)), xs = [a, b];
      for (const k of [0, d - c]) { if ((at(a) - k) * (at(b) - k) < 0) xs.push(cross(a, b, k)); }
      xs.sort((p, q) => p - q);
      for (let i = 0; i < xs.length - 1; i++) { const [p, q] = [xs[i], xs[i + 1]], P = Math.min(d - c, Math.max(0, at(p))), Q = Math.min(d - c, Math.max(0, at(q))); if (P > e || Q > e) W.poly([[p, c, z], [q, c, z], [q, c + Q, z], [p, c + P, z]], m); }
    };
    for (let r = 0; r < rows; r++) {
      const a = y0 + (y1 - y0) * r / rows, b = y0 + (y1 - y0) * (r + 1) / rows, n = Math.max(1, Math.round((s1 - s0) / w));
      const off = n > 1 && r % 2 ? 0.5 * (s1 - s0) / n : 0, cut = [s0, ...range(n - (off ? 0 : 1), (i) => s0 + (i + 1) * (s1 - s0) / n - off).filter((x) => x > s0 + 0.2 && x < s1 - 0.2), s1];
      for (let i = 0; i < cut.length - 1; i++) {
        const k = Math.abs(Math.sin((r + 1) * 12.9898 + (i + 1) * 78.233 + seed * 37.7 + s0) * 43758.5453) % 1;
        lay(cut[i] + (i ? g : 0), cut[i + 1] - (i < cut.length - 2 ? g : 0), a + g, b - g, tints[Math.floor(k * tints.length)]);
      }
    }
  }
  /**
   * Carving as a field of heights: every limb is a rounded bar [x0, y0, r0, x1, y1, r1, depth, folds],
   * the nearest to the eye wins, and the stone is toned by how deep it lies among its neighbours.
   */
  function sculpt(W, s0, s1, y0, y1, limbs, cell, { z = 0, inside = null, flip = false, max = 0.17 } = {}) {
    const nx = Math.round((s1 - s0) / cell), ny = Math.round((y1 - y0) / cell), dx = (s1 - s0) / nx, dy = (y1 - y0) / ny, H = new Float32Array((nx + 1) * (ny + 1)), id = (i, j) => j * (nx + 1) + i;
    for (const [ax, ay, ar, bx, by, br, depth = 0.03, folds = 0] of limbs) {
      const R0 = Math.max(ar, br), vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy || 1e-6, l = Math.sqrt(l2);
      for (let j = Math.max(1, Math.floor((Math.min(ay, by) - R0) / dy)); j <= Math.min(ny - 1, Math.ceil((Math.max(ay, by) + R0) / dy)); j++) for (let i = Math.max(1, Math.floor((Math.min(ax, bx) - R0) / dx)); i <= Math.min(nx - 1, Math.ceil((Math.max(ax, bx) + R0) / dx)); i++) {
        const px = i * dx - ax, py = j * dy - ay, t = Math.max(0, Math.min(1, (px * vx + py * vy) / l2)), r = ar + (br - ar) * t, d = Math.hypot(px - vx * t, py - vy * t); if (d >= r) continue;
        const c = (px * vy - py * vx) / l; let v = depth + Math.sqrt(1 - (d / r) ** 2) * Math.min(r, 0.13) * 0.85;
        if (folds) v -= folds * (0.5 + 0.5 * Math.cos(c * 48 + t * 1.5));
        const k = id(i, j); if (v > H[k]) H[k] = Math.min(max, v);
      }
    }
    const ao = new Float32Array(H.length);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { let m = 0, n = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const x = i + a, y = j + b; if (x < 0 || y < 0 || x > nx || y > ny) continue; m += H[id(x, y)]; n++; } ao[id(i, j)] = 6.8 + (H[id(i, j)] - m / n) * 105 + (H[id(i, Math.max(0, j - 1))] - H[id(i, Math.min(ny, j + 1))]) * 14; }
    const tone = (...q) => CARVING[Math.max(0, Math.min(CARVING.length - 1, Math.round(q.reduce((t, k) => t + ao[k], 0) / q.length)))];
    const P = (i, j) => [flip ? s1 - i * dx : s0 + i * dx, y0 + j * dy, z + H[id(i, j)]];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx;) {
      if (inside && !inside((i + 0.5) * dx, (j + 0.5) * dy)) { i++; continue; }
      const flat = (q) => !H[id(q, j)] && !H[id(q + 1, j)] && !H[id(q, j + 1)] && !H[id(q + 1, j + 1)], t = (q) => tone(id(q, j), id(q + 1, j), id(q, j + 1), id(q + 1, j + 1));
      let e = i + 1; const put = (m, ...q) => W.poly(flip ? q.reverse() : q, m);
      if (flat(i)) { while (e < nx && flat(e) && t(e) === t(i) && (!inside || inside((e + 0.5) * dx, (j + 0.5) * dy))) e++; put(t(i), P(i, j), P(e, j), P(e, j + 1), P(i, j + 1)); }
      else if (Math.abs(H[id(i, j)] - H[id(e, j + 1)]) < Math.abs(H[id(e, j)] - H[id(i, j + 1)])) { put(tone(id(i, j), id(e, j), id(e, j + 1)), P(i, j), P(e, j), P(e, j + 1)); put(tone(id(i, j), id(e, j + 1), id(i, j + 1)), P(i, j), P(e, j + 1), P(i, j + 1)); }
      else { put(tone(id(i, j), id(e, j), id(i, j + 1)), P(i, j), P(e, j), P(i, j + 1)); put(tone(id(e, j), id(e, j + 1), id(i, j + 1)), P(e, j), P(e, j + 1), P(i, j + 1)); }
      i = e;
    }
  }
  const arcPts = (s, y, r, a0, a1, n) => range(n + 1, (i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [s + r * Math.cos(a), y + r * Math.sin(a)]; });

  // ---------------------------------------------------------------- the base, and its windows
  const BW = truer(kit, outer(-TB));
  const low = [];
  for (const side of [1, -1]) {
    for (const u of SIDE) low.push({ s: near(BW, u, side * (HG + TB - RS)), w: 1.85 });
    for (const u of [42.6, 46.2, 49.8]) low.push({ s: near(BW, u, side * (HG + TB)), w: 1.6 });
    for (const v of EAST) low.push({ s: near(BW, D + TB, side * v), w: 1.85 });
  }
  const lows = low.map((o) => ({ ...o, y: -0.95, h: 1.33, reveal: 0.14, jamb: BASE, sash: { type: 'plate', frame: SASH, lights: [1, 1], bar: 0.06 } }));
  BW.hide({ y0: -2.2, y1: 0.97 }, light ? BASE : mat('#b3ab9a', F.carved), plain(BW, lows, 0, BLACK), { z: -0.012 });
  for (let i = 0; i < BW.bends.length - 1; i++) { const [a, b] = [BW.bends[i], BW.bends[i + 1]], of = lows.filter((o) => o.s > a && o.s < b).map((o) => [o.s - o.w / 2, o.s + o.w / 2, o.y, o.y + o.h]); ashlar(BW, a, b, 0.385, 0.97, BASES, { z: 0, w: 1.7, seed: i }); ashlar(BW, a, b, -0.75, 0.385, BASES, { z: 0, h: 0.57, w: 1.7, seed: i + 3, holes: of }); }
  for (const o of lows) BW.rect(o.s - o.w / 2, o.s + o.w / 2, o.y, o.y + o.h, -0.55, BLACK);
  const GW = truer(kit, outer(0)), L = GW.length;
  // the courses stop at the doorways' piers, so that the doors stand on the top step
  const DOORS = [5.16, 0, -5.16], between = (W, x, f) => { const s = [0, ...DOORS.flatMap((v) => { const c = near(W, x, v); return [c - 1.6, c + 1.6]; }), W.length]; for (let i = 0; i < s.length; i += 2) f(s[i], s[i + 1]); };
  between(BW, PU - TB, (a, b) => BW.moulding(a, b, [[0.97, 0], [1.0, -0.04], [1.18, -0.17], [1.3, -0.2]], TRIM));
  between(GW, PU, (a, b) => GW.moulding(a, b, [[1.3, 0.25], [1.34, 0.22], [1.74, 0.2], [1.78, 0.23], [1.85, 0.23], [1.86, -0.05]], LSL));

  // ---------------------------------------------------------------- the rusticated ground floor
  const J = range(10, (i) => 6.48 - 0.446 * i).reverse(), FOOT = 1.86, TOP = 6.94;
  const rows = [FOOT, ...J, TOP];
  const flats = [], arches = [];
  const west = (v) => near(GW, 0, v), south = (u, side) => near(GW, u, side * (HG - RS)), east = (v) => near(GW, D, v);
  const pav = (v) => near(GW, PU, v);
  const WIN = { w: 2.49, y: 2.34, h: 3.63, reveal: 0.55, jamb: JAMB };
  // July 1893: the sash at either end of the south wing stand open on their middle pivots
  for (const v of BAY) { flats.push({ s: west(v), v, ...WIN }); flats.push({ s: west(-v), v: -v, ...WIN }); }
  for (const side of [1, -1]) {
    SIDE.forEach((u, i) => flats.push({ s: south(u, side), u, i, ...WIN, w: 2.36, reveal: 0.4 }));
    for (const v of EAST) flats.push({ s: east(side * v), ...WIN });
  }
  for (const v of [10.8, 5.16, 0, -5.16, -10.8]) arches.push({ s: pav(v), v, w: 2.68, y: 1.06, h: 4.72, head: 'round', reveal: Math.abs(v) > 6 ? 0.55 : 0.8, jamb: JAMB, steps: light ? 8 : 16 });
  const plate = { type: 'plate', frame: SASH, lights: [1], bar: 0.07, glass: GLASS };
  const openings = [...plain(GW, flats.map((o) => ({ ...o, sash: o.v === -BAY[0] || o.v === -BAY[6] ? { type: 'none' } : plate })), -0.045, DIM), ...arches.map((o) => ({ ...o, sash: { type: 'none' } }))];
  GW.hide({ y0: 1.0, y1: TOP + 0.05 }, JT, openings, { z: -0.045 });
  // a room behind the plate glass, 3.6 m deep, so the pane has something in it and the eye moves past it
  const room = (s, w, y, h, z0) => kit.fine(() => {
    const z1 = z0 - 3.6, l = s - w / 2 - 0.85, r = s + w / 2 + 0.85, y0 = y - 0.9, y1 = y + h + 0.45, d = l + 0.4 + 1.9 * (Math.abs(Math.sin(s * 7.3)) % 1);
    GW.rect(l, r, y0 + 1.1, y1, z1, WALLS); GW.rect(l, r, y0, y0 + 1.1, z1, DADO); GW.rect(d - 0.1, d + 1.2, y0, y0 + 2.75, z1 + 0.03, CEIL); GW.rect(d, d + 1.1, y0, y0 + 2.65, z1 + 0.05, DADO);
    for (const x of [l, r]) { GW.poly([[x, y0 + 1.1, z1], [x, y0 + 1.1, z0], [x, y1, z0], [x, y1, z1]], CHEEK); GW.poly([[x, y0, z1], [x, y0, z0], [x, y0 + 1.1, z0], [x, y0 + 1.1, z1]], DADO); }
    GW.poly([[l, y0, z0], [r, y0, z0], [r, y0, z1], [l, y0, z1]], BOARDS); GW.poly([[l, y1, z1], [r, y1, z1], [r, y1, z0], [l, y1, z0]], CEIL);
  });
  // a sheet of plate glass [s0, s1, y0, y1] on a wall, `z` back from its face
  const sheet = (W, s0, s1, y0, y1, z) => W.skin({ s0, s1, y0, y1 }, SASH, [{ s: (s0 + s1) / 2, w: s1 - s0, y: y0, h: y1 - y0, reveal: 0.01, jamb: SASH, sash: { type: 'plate', frame: SASH, lights: [1], glass: GLASS } }], { z: z + 0.04 });
  for (const o of flats) {
    const a = o.s - o.w / 2, b = o.s + o.w / 2;
    room(o.s, o.w, o.y, o.h, -0.17 - o.reveal);
    for (const [x0, x1] of [[a, a + 0.1], [b - 0.1, b]]) kit.fine(() => GW.box(x0, x1, o.y, o.y + o.h, -o.reveal - 0.11, -o.reveal + 0.02, SASH));
    stone(GW, [[a - 0.03, FOOT], [b + 0.03, FOOT], [b, o.y], [a, o.y]], LSN, 0.03, -0.3);
    GW.box(a, b, o.y, o.y + 0.13, -o.reveal - 0.11, -o.reveal + 0.05, SASH); GW.box(a, b, o.y + o.h - 0.12, o.y + o.h, -o.reveal - 0.11, -o.reveal + 0.05, SASH);
    if (o.v === -BAY[0] || o.v === -BAY[6]) {       // open on the pivot, seen edge on
      const [deg, off] = o.v === -BAY[0] ? [66, 0.32] : [43, -0.15], turn = deg * Math.PI / 180, c = o.s + off, half = 1.1, paint = mat('#a89f8d', F.signpaint), y0 = o.y + 0.13, y1 = o.y + o.h - 0.13;
      const Q = (t, y, d = 0) => GW.point(c + t * Math.cos(turn) - d * Math.sin(turn), y, -o.reveal + 0.03 + t * Math.sin(turn) + d * Math.cos(turn));
      kit.fine(() => sheet(kit.wall([Q(-half + 0.05, 0).slice(0, 2), Q(half - 0.05, 0).slice(0, 2)]), 0, 2 * half - 0.1, y0 + 0.05, y1 - 0.05, -0.004));
      for (const d of [-1, 1]) {
        const face = (t0, t1, h0, h1, m, k) => { const q = [Q(t0, h0, k), Q(t1, h0, k), Q(t1, h1, k), Q(t0, h1, k)]; kit.quad(...(d > 0 ? q : q.reverse()), m); };
        if (light) face(-half + 0.09, half - 0.09, y0 + 0.1, y1 - 0.1, DIM, d * 0.004);
        for (const [t0, t1, h0, h1] of [[-half, -half + 0.09, y0, y1], [half - 0.09, half, y0, y1], [-half + 0.09, half - 0.09, y0, y0 + 0.1], [-half + 0.09, half - 0.09, y1 - 0.1, y1]]) face(t0, t1, h0, h1, paint, d * 0.028);
        const e = [Q(d * half, y0, -0.028), Q(d * half, y0, 0.028), Q(d * half, y1, 0.028), Q(d * half, y1, -0.028)]; kit.quad(...(d > 0 ? e.reverse() : e), paint);
      }
    }
    if (o.v === -BAY[4] || o.v === -BAY[5]) GW.rect(a + 0.08, b - 0.08, o.y + 0.13, o.y + 0.72, -o.reveal - 0.05, BLIND); // half screens
    if (o.i === 2) { GW.box(a + 0.03, b - 0.03, o.y + 0.02, o.y + o.h - 0.3, -0.2, -0.13, HOLLAND); GW.rect(a + 0.08, b - 0.08, o.y + 0.13, o.y + o.h - 0.13, -o.reveal - 0.05, BLIND); } // the picture of 1893 has this opening closed by a white screen, well forward of the sash
  }
  // stones between the openings, course by course
  const edges = GW.bends.slice(1, -1).map((s) => ({ s, corner: true }));
  const things = [...flats.map((o) => ({ ...o, flat: true })), ...arches].sort((a, b) => a.s - b.s);
  const YC = 4.44, RM = 1.6, RB = 2.15, gap = 0.018, CROWN = 4.44 + Math.sqrt(1.6 * 1.6 - 0.36);
  const side = (o, y, sign) => {     // where a course meets an opening
    if (o.flat) { const x = y <= 5.97 ? o.w / 2 : o.w / 2 + 0.5 * (y - 5.97) ** 0.9; return [[o.s + sign * x, y]]; }
    if (y <= YC) return [[o.s + sign * RM, y]];
    if (y > 6.4) { const x = 0.6 + 0.25 * (y - CROWN) / (TOP - CROWN); return y > 6.48 ? [[o.s + sign * x, y]] : [[o.s + sign * x, y], [o.s + sign * 0.6, CROWN]]; }
    const a = Math.asin((y - YC) / RB); return [[o.s + sign * RB * Math.cos(a), y], [o.s + sign * RM * Math.cos(a), YC + RM * Math.sin(a)]];
  };
  const spans = [0, ...edges.map((e) => e.s), L];
  for (let k = 0; k < spans.length - 1; k++) {
    const [a, b] = [spans[k], spans[k + 1]], inside = things.filter((o) => o.s > a && o.s < b);
    if (b - a < 0.3) { for (let r = 0; r < rows.length - 1; r++) GW.rect(a, b, rows[r], rows[r + 1] - 0.03, 0, LS); continue; }
    for (let p = 0; p <= inside.length; p++) {
      const l = inside[p - 1], r = inside[p + 1 - 1];
      for (let i = 0; i < rows.length - 1; i++) {
        const y0 = rows[i] + gap, y1 = rows[i + 1] - gap, low0 = !l?.flat && !r?.flat ? 1.42 : 0;
        if (y1 < low0 && (l || r) && !(l?.flat || r?.flat)) continue;
        const left = (y, up) => (l ? side(l, y, 1) : [[a, y]]), right = (y) => (r ? side(r, y, -1) : [[b, y]]);
        // anticlockwise: bottom left → bottom right → top right → top left
        const bl = left(y0), br = right(y0), tr = right(y1), tl = left(y1);
        const ring = [...bl.slice().reverse(), ...br, ...tr.slice().reverse(), ...tl].filter((q, n, all) => { const z = all[(n + 1) % all.length]; return Math.hypot(q[0] - z[0], q[1] - z[1]) > 1e-4; });
        if (ring.length === 4 && !light) { const [a, b] = [ring[0][0], ring[1][0]]; GW.rect(a, b, y0, y1, 0, LS); GW.poly([[a, y0, -0.045], [b, y0, -0.045], [b, y0, 0], [a, y0, 0]], LS); if (y1 < 3) GW.poly([[a, y1, 0], [b, y1, 0], [b, y1, -0.045], [a, y1, -0.045]], LS); } else stone(GW, ring, LS);
        if (ring.length === 4 && (l?.flat || r?.flat) && y1 > 6 && !light) { stone(GW, ring, LS, 0.001); }
      }
    }
  }
  for (const o of flats) {           // flat arches: five wedges
    const h0 = o.y + o.h, x0 = o.w / 2, x1 = x0 + 0.5 * (TOP - h0) ** 0.9;
    for (let i = 0; i < 5; i++) { const t0 = i / 5 * 2 - 1, t1 = (i + 1) / 5 * 2 - 1, g = 0.012; stone(GW, [[o.s + t0 * x0 + g, h0], [o.s + t1 * x0 - g, h0], [o.s + t1 * x1 - g, TOP], [o.s + t0 * x1 + g, TOP]], i === 2 ? LSN : LSL, 0.012); }
  }
  for (const o of arches) {          // the arches' crowns, their moulding, their blocks
    const a0 = Math.acos(0.6 / RM) * 180 / Math.PI, g = 0.014;      // one broad stone closes the arch
    stone(GW, [...arcPts(o.s, YC, RM, a0 + 0.5, 179.5 - a0, 6), [o.s - 0.85 + g, TOP], [o.s + 0.85 - g, TOP]], LSL, 0.004);
    for (const [w, r, z] of [[0.13, 2.68, 0.0], [0.13, 2.94, 0.05]]) GW.hood({ s: o.s, w: r, y: 1.42, h: 4.72 - 0.36 + (r - 2.68) / 2, head: 'round', steps }, { m: TRIM, w, out: z + 0.03, legs: Math.abs(o.v) > 6 ? 3.02 : YC - 1.06 }, -0.02);
  }
  // pier feet between the doors
  const feet = [PV, 12.4, 9.2, 6.76, 3.56, 1.6, -1.6, -3.56, -6.76, -9.2, -12.4, -PV];
  for (let i = 0; i < feet.length; i += 2) {
    const a = pav(feet[i]), b = pav(feet[i + 1]), x0 = i === 0 ? a : a, x1 = b;
    GW.box(x0, x1, FOOT - 0.8, 1.42, -0.1, 0.1, LSN);
  }
  for (const v of [13.4, 8.03, 2.62, -2.62, -8.03, -13.4]) {     // blank cartouches
    const s = pav(v); disc(GW, s, 6.05, 0.24, 0.42, 0, 0.1, CARVE); disc(GW, s, 6.05, 0, 0.26, 0, 0.03, MID); disc(GW, s, 6.05, 0, 0.18, 0, 0.05, CARVE);
    kit.fine(() => { for (const y of [6.4, 5.7]) GW.box(s - 0.27, s + 0.27, y - 0.05, y + 0.05, 0, 0.1, CARVE); });
    for (const k of [-1, 1]) kit.fine(() => disc(GW, s + k * 0.27, 6.38, 0, 0.08, 0, 0.12, CARVE, 8));
  }
  // the pavilion's two arched windows
  for (const v of [10.8, -10.8]) {
    const s = pav(v), z = -0.55, a = s - 1.34, b = s + 1.34;
    GW.rect(a, b, 1.0, 1.82, -0.3, LS); GW.box(a, b, 1.72, 1.84, -0.6, -0.22, LSN);
    if (light) GW.face([[a, 1.8], [b, 1.8], ...arcPts(s, YC, 1.34, 0, 180, steps)], z - 0.2, DIM); else { room(s, 2.68, 1.8, 2.7, z - 0.1); sheet(GW, a + 0.1, b - 0.1, 2.15, 4.35, z - 0.01); }
    for (const x of [a, b - 0.13]) GW.box(x, x + 0.13, 1.84, YC, z, z + 0.12, SASH);
    GW.box(a, b, 1.84, 2.2, z, z + 0.12, SASH); GW.box(a, b, 4.33, 4.45, z, z + 0.12, SASH);
    GW.face([[a + 0.13, 2.2], [b - 0.13, 2.2], [b - 0.13, 3.0], [a + 0.13, 3.0]], z, BLIND);
    GW.face(arcPts(s, YC + 0.02, 1.22, 0, 180, steps), z + 0.02, mat('#aba594', F.cloth));
    GW.hood({ s, w: 2.44, y: 1, h: YC - 1 + 1.22, head: 'round', steps }, { m: SASH, w: 0.12, out: 0.12 }, z);
  }

  // ---------------------------------------------------------------- the porch behind the doors
  {
    const u0 = PU + 0.75, u1 = -0.6, h = 8.3;
    const back = kit.wall([[u1, h], [u1, -h]]), doors = [5.16, 0, -5.16].map((v) => ({ s: h - v, w: 2.05, y: 1.06, h: 4.05, head: 'round', reveal: 0.3, jamb: PORCH, steps, sash: { type: 'none' } }));
    back.skin({ y0: 1.06, y1: 6.4 }, PORCH, doors);
    for (const o of doors) {
      back.rect(o.s - 1.1, o.s + 1.1, 1.06, 5.2, -0.5, BLACK);
      for (const k of [-1, 0]) {
        const a = o.s + k * 1.025, b = a + 1.025;
        back.box(a + 0.01, b - 0.01, 1.06, 4.05, -0.34, -0.28, DOOR);
        kit.fine(() => { for (const y of [1.25, 2.2, 3.15]) { back.box(a + 0.16, b - 0.16, y, y + 0.72, -0.28, -0.25, DOOR); back.box(a + 0.28, b - 0.28, y + 0.14, y + 0.58, -0.25, -0.21, mat('#4d3625', F.signpaint)); } });
      }
      back.box(o.s - 1.025, o.s + 1.025, 4.05, 4.2, -0.34, -0.22, DOOR);
      back.face(arcPts(o.s, 4.1, 0.95, 0, 180, steps), -0.32, mat('#37352f', F.signpaint));
    }
    for (const [a, b] of [[[u0, h], [u1, h]], [[u1, -h], [u0, -h]]]) kit.wall([a, b]).rect(0, u1 - u0, 1.06, 6.4, 0, PORCH);
    kit.flat([[u0 - 0.9, -h], [u1, -h], [u1, h], [u0 - 0.9, h]], 1.058, TREAD);
    kit.flat([[u0, -h], [u1, -h], [u1, h], [u0, h]], 6.4, DEEP, { down: true });
  }

  // ---------------------------------------------------------------- the belt and the upper wall
  GW.moulding(0, L, [[6.9, 0], [6.94, 0.05], [7.02, 0.1], [7.07, 0.19], [7.24, 0.23], [7.3, 0.25], [7.35, 0.22], [7.36, -TU - 0.3]], TRIM);
  const UW = truer(kit, outer(TU)), UL = UW.length;
  const uw = (v) => near(UW, TU, v), up = (v) => near(UW, PU + TU, v), ue = (v) => near(UW, D - TU, v);
  const u = (x, sd, out = 0) => near(UW, x, sd * (HG - TU - out));
  const NICHE = { w: 2.73, y: 7.5, h: 6.76, head: 'round', reveal: 0.28, jamb: JAMB, steps, sash: { type: 'none' } };
  const niches = [...BAY.flatMap((v) => [v, -v]).map((v) => uw(v)), ...EAST.flatMap((v) => [ue(v), ue(-v)])].map((s) => ({ s, ...NICHE }));
  // stretches of upper wall: [s0, s1]; the loggias are left open
  const runs = [[0, u(R1 + TU, 1)], [u(R0 - TU, 1), up(8.38)], [up(-8.38), u(R0 - TU, -1)], [u(R1 + TU, -1), UL]];
  const PROF = {
    plinth: [[7.35, 0.19], [7.93, 0.18], [7.98, 0.2], [8.07, 0.2], [8.1, 0.14], [8.14, 0.09], [8.18, 0.11], [8.24, 0.1], [8.3, 0.0]],
    neck: [[12.05, 0], [12.07, 0.03], [12.11, 0.03], [12.13, 0]],
    impost: [[12.44, 0], [12.48, 0.05], [12.56, 0.08], [12.6, 0.14], [12.7, 0.15], [12.73, 0]],
  };
  const PANELS = [[up(13.2), up(9.25), 13.15, 14.93], [up(-9.25), up(-13.2), 13.15, 14.93], ...[1, -1].flatMap((sd) => [[1.45, 12], [41.9, 51.2]].map((q) => [...q.map((x) => u(x, sd)).sort((a, b) => a - b), 13.17, 14.95]))];
  const sunk = PANELS.map(([a, b, c, d]) => ({ s: (a + b) / 2, w: b - a, y: c, h: d - c, reveal: 0.1, jamb: TRIM, sash: { type: 'none' } }));
  for (const [a, b] of runs) {
    const mine = niches.filter((o) => o.s > a && o.s < b).sort((x, y) => x.s - y.s);
    UW.hide({ s0: a, s1: b, y0: 7.3, y1: 15.3 }, light ? LS : JOINT, [...mine, ...sunk.filter((o) => o.s > a && o.s < b)]);
    let x = a;
    const pieces = [];
    for (const o of mine) { pieces.push([x, o.s - o.w / 2]); x = o.s + o.w / 2; }
    pieces.push([x, b]);
    for (const [p, q] of pieces) {
      for (const k of ['plinth', 'impost', ...(light ? [] : ['neck'])]) UW.moulding(p, q, PROF[k], TRIM, { caps: true });
      // the cap and foot return into the niches
      for (const [e, d] of [[p, -1], [q, 1]]) if (e !== a && e !== b) {
        const l = Math.min(e, e + d * 0.1), r = Math.max(e, e + d * 0.1);
        UW.box(l, r, 12.58, 12.72, -0.28, 0.14, TRIM, { back: false }); kit.fine(() => { UW.box(l, r, 7.35, 8.07, -0.28, 0.17, TRIM); });
      }
    }
    // the blocks: piers and ends below the imposts, and the wall above clear of the arches
    const bends = [a, ...UW.bends.filter((v) => v > a + 0.01 && v < b - 0.01), b];
    for (let i = 0; i < bends.length - 1; i++) {
      const ins = mine.filter((o) => o.s > bends[i] && o.s < bends[i + 1]), ends = [bends[i], ...ins.flatMap((o) => [o.s - 1.365, o.s + 1.365]), bends[i + 1]];
      if (bends[i + 1] - bends[i] < 0.5) continue;
      for (let j = 0; j < ends.length; j += 2) { ashlar(UW, ends[j], ends[j + 1], 8.3, 12.05, TINTS, { seed: i * 7 + j }); ashlar(UW, ends[j], ends[j + 1], 12.13, 12.46, TINTS, { seed: j }); }
      ashlar(UW, bends[i], bends[i + 1], 12.73, 15.25, TINTS, { seed: i, arches: ins.map((o) => [o.s, 12.895, 1.82, false]), w: 1.14, holes: PANELS.map(([p, q, c, d]) => [p - 0.08, q + 0.08, c - 0.08, d + 0.08]) });
    }
    for (const o of mine) {
      ashlar(UW, o.s - 1.365, o.s + 1.365, 7.95, 12.9, PALES, { z: -0.268, seed: o.s, w: 1.1 });
      ashlar(UW, o.s - 1.365, o.s + 1.365, 12.9, 14.26, PALES, { z: -0.268, seed: o.s + 3, w: 1.1, arches: [[o.s, 12.895, 1.365, true]] });
      UW.face([[o.s - 1.365, 7.5], [o.s + 1.365, 7.5], ...arcPts(o.s, 12.895, 1.365, 0, 180, steps)], -0.28, light ? LSN : JOINT);
      UW.poly([[o.s - 1.365, 7.35, 0.12], [o.s + 1.365, 7.35, 0.12], [o.s + 1.365, 7.62, 0.1], [o.s - 1.365, 7.62, 0.1]], LSN);
      UW.poly([[o.s - 1.365, 7.62, 0.1], [o.s + 1.365, 7.62, 0.1], [o.s + 1.365, 7.95, -0.28], [o.s - 1.365, 7.95, -0.28]], LSN);
      if (light) { UW.hood({ ...o, y: 12.73, h: 1.53 }, { m: TRIM, w: 0.46, out: 0.11, legs: 0.17 }); continue; }
      UW.hood({ ...o, y: 12.73, h: 1.53 }, { m: TRIM, w: 0.2, out: 0.05, legs: 0.17 });
      UW.hood({ ...o, y: 12.73, h: 1.73, w: 3.13 }, { m: TRIM, w: 0.17, out: 0.09, legs: 0.17 });
      UW.hood({ ...o, y: 12.73, h: 1.9, w: 3.47 }, { m: TRIM, w: 0.11, out: 0.14, legs: 0.17 });
    }
  }
  // roundels beside the arches
  const rounds = [...range(7, (i) => BAY[i] + 2.285).flatMap((v) => [uw(v), uw(-v)]), ...[-1.5, -0.5, 0.5, 1.5].flatMap((k) => [ue(40.35 + k * 4.57), ue(-40.35 - k * 4.57)])];
  // north from the corner, then south from the pavilion, as the front elevation shows them
  const KINDS = { shield: 1, beast: 2, sun: 3, plain: 4 }, NORTH = ['shield', 'beast', 'shield', 'beast', 'sun', 'beast', 'sun'], SOUTH = ['shield', 'beast', 'plain', 'shield', 'beast', 'sun', 'plain'];
  rounds.forEach((s, i) => {
    if (s < 0.6 || s > UL - 0.6) return;
    const y = 14.43, kind = i < 14 ? (i % 2 ? SOUTH : NORTH)[i >> 1] : ['shield', 'beast', 'sun', 'plain'][i % 4];
    if (light) return disc(UW, s, y, 0, 0.42, 0, 0.09, CARVE);
    const P = (r, a, z) => [s + r * Math.cos(a), y + r * Math.sin(a), z], n = kind === 'plain' ? 20 : 16;
    UW.face(arcPts(s, y, 0.45, 0, 337.5, 15), 0.022, CARVING[1]); disc(UW, s, y, 0.26, kind === 'plain' ? 0.4 : 0.33, 0, 0.1, LSL);
    if (kind !== 'plain') for (let k = 0; k < n; k++) { const a = 2 * Math.PI * k / n, w = Math.PI / n * 0.86; for (const d of [-1, 1]) { const q = [P(0.3, a, 0.11), P(0.37, a + d * w, 0.03), P(0.45, a, 0.06)]; UW.poly(d > 0 ? q.reverse() : q, d > 0 ? LSN : CARVING[4]); } }
    if (kind === 'sun') for (let k = 0; k < 10; k++) { const a = 2 * Math.PI * k / 10, w = 0.24; for (const d of [-1, 1]) { const q = [P(0.03, a, 0.11), P(0.17, a + d * w, 0.04), P(0.25, a, 0.08)]; UW.poly(d > 0 ? q.reverse() : q, d > 0 ? LSN : CARVING[4]); } }
    else if (kind === 'beast') sculpt(UW, s - 0.27, s + 0.27, y - 0.27, y + 0.27, [[0.15, 0.27, 0.07, 0.34, 0.3, 0.09], [0.34, 0.33, 0.08, 0.41, 0.42, 0.06], [0.17, 0.25, 0.04, 0.13, 0.08, 0.03], [0.24, 0.24, 0.035, 0.27, 0.08, 0.028], [0.36, 0.25, 0.04, 0.42, 0.1, 0.028], [0.34, 0.24, 0.035, 0.34, 0.08, 0.025], [0.1, 0.3, 0.03, 0.08, 0.43, 0.035]], 0.045, { z: 0.024, inside: (x, v) => Math.hypot(x - 0.27, v - 0.27) < 0.27, max: 0.12 });
    else stone(UW, kind === 'plain' ? arcPts(s, y, 0.24, 0, 337, 15) : [[s - 0.13, y + 0.15], [s - 0.15, y], [s - 0.09, y - 0.13], [s, y - 0.2], [s + 0.09, y - 0.13], [s + 0.15, y], [s + 0.13, y + 0.15]], LSN, 0.09, 0.02);
  });

  // The carved panels, after the Parthenon's frieze: maidens, lyre and jar bearers on the front, the
  // horsemen down the sides. A figure is a handful of limbs; `d` is how far forward it stands.
  const body = (x, o = {}) => {
    const { d = 0.03, face = 1, robe = true, lean = 0, hands = [[0.3, 0.95], [0.26, 1.1]], stride = 0.1, jar = 0, bowl = 0, lyre = 0, cloak = 0, bow = 0 } = o, f = face, X = (a, y) => x + f * a + lean * (y - 0.9), out = [];
    const put = (a, ya, ra, b, yb, rb, e = 0, folds = 0) => out.push([X(a, ya), ya, ra, X(b, yb), yb, rb, d + e, folds]);
    put(0.02 + bow, 1.5, 0.095, 0.05 + bow, 1.47, 0.085, 0.03); put(-0.05 + bow, 1.54, 0.085, -0.07 + bow, 1.47, 0.06, 0.015); put(0.01 + bow * 0.6, 1.4, 0.05, 0, 1.28, 0.06, 0.01);
    put(-0.01, 1.24, 0.15, 0, 0.95, 0.125, 0.01, robe ? 0.022 : 0.006);
    if (robe) { put(0, 0.92, 0.15, -0.02, 0.1, 0.2, 0.005, 0.045); put(-0.14, 1.27, 0.07, 0.14, 0.82, 0.08, 0.045, 0.02); put(0.1, 0.9, 0.08, 0.02, 0.3, 0.05, 0.045, 0.02); put(0.02, 0.07, 0.05, 0.17, 0.05, 0.035, 0.02); }
    else {
      put(0.03, 0.9, 0.11, 0.05 + stride, 0.52, 0.075, 0.03); put(0.05 + stride, 0.52, 0.07, 0.06 + stride * 0.8, 0.1, 0.042, 0.03); put(0.05 + stride * 0.8, 0.06, 0.042, 0.2 + stride * 0.8, 0.05, 0.03, 0.02);
      put(-0.03, 0.9, 0.11, -0.06 - stride * 0.9, 0.52, 0.07, 0); put(-0.06 - stride * 0.9, 0.52, 0.065, -0.14 - stride * 2, 0.12, 0.04, 0); put(-0.16 - stride * 2, 0.07, 0.04, -0.04 - stride * 2, 0.05, 0.03, 0);
      if (cloak) { put(-0.12, 1.28, 0.09, -0.2, 0.55, 0.13, -0.015, 0.04); put(-0.1, 0.95, 0.07, 0.16, 0.9, 0.07, 0.05, 0.025); }
    }
    hands.forEach(([hx, hy], i) => { const sx = i ? -0.13 : 0.12, ex = (sx + hx) / 2 + (i ? -0.1 : 0.03), ey = Math.min(1.24, (1.26 + hy) / 2 - 0.09); put(sx, 1.27, 0.058, ex, ey, 0.05, 0.055 + 0.02 * i); put(ex, ey, 0.05, hx, hy, 0.038, 0.07 + 0.02 * i); });
    if (jar) { put(0.27, 1.53, 0.1, 0.36, 1.52, 0.11, 0.05); put(0.2, 1.53, 0.05, 0.16, 1.53, 0.055, 0.045); }
    if (bowl) put(0.28, 0.82, 0.11, 0.29, 0.81, 0.1, 0.045);
    if (lyre) { put(0.3, 1.0, 0.04, 0.27, 1.33, 0.03, 0.06); put(0.42, 1.0, 0.04, 0.45, 1.33, 0.03, 0.06); put(0.28, 0.98, 0.07, 0.44, 0.98, 0.07, 0.05); put(0.25, 1.3, 0.022, 0.47, 1.3, 0.022, 0.07); }
    return out;
  };
  const horse = (x, o = {}) => {
    const { d = 0.02, rear = 0, nod = 0, foot = 0, fly = 0.2, cap = 0 } = o, out = [], put = (ax, ay, ar, bx, by, br, e = 0, folds = 0) => out.push([x + ax, ay + rear * (ax + 0.35) * 0.35, ar, x + bx, by + rear * (bx + 0.35) * 0.35, br, d + e, folds]);
    put(-0.34, 0.78, 0.2, 0.0, 0.74, 0.19); put(0.0, 0.74, 0.19, 0.32, 0.8, 0.205, 0.005);
    put(0.36, 0.88, 0.17, 0.56, 1.2 + nod, 0.095, 0.015); put(0.56, 1.24 + nod, 0.09, 0.78, 1.02 + nod, 0.05, 0.03); put(0.36, 1.1, 0.04, 0.5, 1.34 + nod, 0.045, 0.045, 0.02); put(0.6, 1.3 + nod, 0.03, 0.58, 1.39 + nod, 0.02, 0.05);
    put(0.36, 0.7, 0.09, 0.62 + foot, 0.56 + rear * 0.15, 0.055, 0.045); put(0.62 + foot, 0.56 + rear * 0.15, 0.05, 0.5 + foot, 0.27 + rear * 0.2, 0.034, 0.045); put(0.5 + foot, 0.25 + rear * 0.2, 0.04, 0.55 + foot, 0.2 + rear * 0.2, 0.035, 0.045);
    put(0.28, 0.66, 0.08, 0.36 - foot, 0.36, 0.045, 0); put(0.36 - foot, 0.36, 0.042, 0.28 - foot, 0.07, 0.032, 0);
    put(-0.42, 0.72, 0.15, -0.3 - foot, 0.44, 0.065, 0.035); put(-0.3 - foot, 0.44, 0.055, -0.46 - foot, 0.08, 0.036, 0.035); put(-0.46 - foot, 0.06, 0.035, -0.37 - foot, 0.05, 0.03, 0.03);
    put(-0.4, 0.66, 0.11, -0.52 + foot, 0.42, 0.055, 0); put(-0.52 + foot, 0.42, 0.05, -0.68 + foot, 0.08, 0.034, 0);
    put(-0.52, 0.86, 0.045, -0.66, 0.6, 0.06, 0.01, 0.02); put(-0.66, 0.6, 0.06, -0.62, 0.36, 0.035, 0.01, 0.02);
    const up = (ax, ay, ar, bx, by, br, e = 0, folds = 0) => out.push([x + ax, ay, ar, x + bx, by, br, d + e, folds]);
    up(-0.03, 1.0, 0.13, 0.01, 1.25, 0.135, 0.04, 0.025); up(0.05, 1.49, 0.088, 0.07, 1.46, 0.08, 0.06); if (cap) up(-0.05, 1.56, 0.07, 0.1, 1.56, 0.07, 0.065); up(0.03, 1.38, 0.05, 0.02, 1.28, 0.06, 0.04);
    up(0.0, 0.97, 0.095, 0.24, 0.78, 0.075, 0.075); up(0.24, 0.78, 0.07, 0.12, 0.43, 0.045, 0.08); up(0.12, 0.41, 0.04, 0.24, 0.36, 0.032, 0.08);
    up(0.08, 1.27, 0.055, 0.2, 1.06, 0.048, 0.075); up(0.2, 1.06, 0.045, 0.38, 1.13 + nod * 0.5, 0.036, 0.085);
    up(-0.08, 1.3, 0.08, -0.16 - fly, 1.18, 0.11, 0.02, 0.045); up(-0.16 - fly, 1.18, 0.1, -0.2 - fly * 1.5, 0.98, 0.07, 0.015, 0.045);
    return out;
  };
  const scale = (limbs, k) => limbs.map(([a, b, c, d, e, f, ...r]) => [a, b * k + 0.03, c, d, e * k + 0.03, f, ...r]);
  const LEFT = [body(0.3, { robe: false, cloak: 1, stride: 0.17, lyre: 1, hands: [[0.34, 1.2], [0.3, 1.02]] }), body(0.92, { d: 0, face: -1, hands: [[0.16, 0.95], [0.1, 1.05]] }), body(1.1, { d: 0.035, bowl: 1, hands: [[0.27, 0.84], [0.2, 0.78]] }), body(1.56, { robe: false, cloak: 1, stride: 0.16, lean: -0.1, hands: [[0.36, 0.98], [0.3, 0.72]], bow: 0.03 }), body(2.3, { d: 0.005, hands: [[0.2, 1.0], [-0.05, 0.84]] }), body(2.5, { d: 0.035, bowl: 1, hands: [[0.26, 0.86], [0.2, 0.9]] }), body(3.02, { face: -1, hands: [[0.2, 0.74], [0.14, 0.78]] }), body(3.58, { lean: 0.02, hands: [[0.3, 0.86], [-0.3, 0.88]] })];
  const RIGHT = [...[0.34, 0.98, 1.62, 2.28].map((x, i) => body(x, { robe: i % 3 === 1, cloak: 1, jar: 1, d: 0.02 + 0.015 * (i % 2), stride: 0.08 + 0.05 * (i % 3), hands: [[0.24, 1.42], [i % 2 ? 0.26 : -0.05, i % 2 ? 1.0 : 0.82]] })), body(2.88, { face: -1, robe: false, cloak: 1, stride: 0.22, lean: -0.14, hands: [[0.14, 1.08], [-0.3, 1.0]] }), body(3.5, { lean: 0.05, robe: false, cloak: 1, stride: 0.14, hands: [[0.32, 1.02], [0.2, 0.9]] })];
  const ride = (w, from, seed, stand) => { const out = []; let x = from, i = seed; while (x < w - 0.62) { const k = (i * 7 + 3) % 5; if (stand(i)) { out.push(body(x, { robe: k === 1, cloak: 1, d: 0.045, stride: 0.06 + 0.04 * (k % 3), face: k % 2 ? 1 : -1, lean: 0.05 * (k - 2), hands: [[0.3, 0.9 + 0.13 * k], [0.16, 0.85 + 0.1 * (k % 3)]] })); x += 0.44; } else { out.push(horse(x + 0.16, { d: 0.012 + 0.03 * (i % 2), rear: [0, 0.5, 0.25, 0.7, 0.1][k], nod: [0, -0.12, 0.05, -0.04, -0.18][k], foot: [0.05, -0.06, 0.12, 0, 0.08][(k + i) % 5], fly: 0.1 + 0.07 * k, cap: i % 3 === 0 })); x += 0.66 + 0.07 * k; } i++; } return out; };
  const panel = ([a, b, c, d], limbs, cell, flip = false) => {
    for (const [l, r, p, q] of [[a - 0.08, b + 0.08, d, d + 0.08], [a - 0.08, b + 0.08, c - 0.08, c], [a - 0.08, a, c, d], [b, b + 0.08, c, d]]) UW.box(l, r, p, q, 0, 0.05, TRIM);
    sculpt(UW, a, b, c, d, scale(limbs.flat(), 1.04), light ? 0.3 : cell, { z: -0.1, flip });
  };
  panel(PANELS[0], LEFT, 0.05); panel(PANELS[1], RIGHT, 0.05);
  PANELS.slice(2).forEach((q, i) => { const w = q[1] - q[0]; panel(q, ride(w, 0.5, i * 3 + 1, i % 2 ? (k) => k % 3 !== 1 : (k) => k % 8 === 7), i < 2 ? 0.155 : 0.0768, i < 2 ? false : true); });

  // ---------------------------------------------------------------- columns
  function capital(e, n, y0, y1, r, deg = 0) {
    kit.lathe(e, n, light ? [[r, y0], [r, y0 + 0.3], [r * 1.25, y1 - 0.16]] : [[r, y0], [r * 1.12, y0 + 0.03], [r * 1.0, y0 + 0.07], [r * 0.98, y0 + 0.3], [r * 1.25, y1 - 0.16]], CARVE, light ? 8 : 14);
    kit.box(e, n, r * 2.75, r * 2.75, y1 - 0.13, y1, CARVE, { deg, bottom: CARVE });
    kit.fine(() => {
      for (const [k, t, w, o] of [[0, 0.4, 0.17, 1.3], [0.5, 0.68, 0.17, 1.42]]) for (let i = 0; i < 8; i++) {
        const a = 2 * Math.PI * (i + k) / 8, c = Math.cos(a), s = Math.sin(a), y = y0 + 0.07, top = y0 + (y1 - y0) * t;
        const P = (q, x, h) => [e + q * c - x * s, n + q * s + x * c, h];
        kit.quad(P(r * 1.04, -w, y), P(r * 1.04, w, y), P(r * 1.12, w * 0.9, top - 0.1), P(r * 1.12, -w * 0.9, top - 0.1), CARVE);
        kit.quad(P(r * 1.12, -w * 0.9, top - 0.1), P(r * 1.12, w * 0.9, top - 0.1), P(r * o, w * 0.5, top), P(r * o, -w * 0.5, top), CARVE);
      }
      for (let i = 0; i < 4; i++) { const a = (45 + 90 * i + deg) * Math.PI / 180; kit.lathe(e + r * 1.5 * Math.cos(a), n + r * 1.5 * Math.sin(a), [[0, y1 - 0.36], [0.1, y1 - 0.3], [0.11, y1 - 0.2], [0.05, y1 - 0.13]], CARVE, 6); }
    });
  }
  function shaft(e, n, y0, y1, r, fluted) {
    const foot = light ? [[r * 1.3, y0], [r * 1.3, y0 + 0.14], [r * 1.02, y0 + 0.3]] : [[r * 1.3, y0], [r * 1.34, y0 + 0.07], [r * 1.13, y0 + 0.15], [r * 1.2, y0 + 0.24], [r * 1.04, y0 + 0.3]];
    kit.lathe(e, n, foot, TRIM, light ? 8 : 16);
    if (!fluted || light) return kit.lathe(e, n, [[r * 1.02, y0 + 0.3], [r, y0 + 2.4], [r * 0.88, y1]], LSL, light ? 8 : 16);
    const N = 20, ring = (y, k) => range(N * 2, (i) => { const a = Math.PI * i / N, q = r * k * (i % 2 ? 0.93 : 1); return [e + q * Math.cos(a), n + q * Math.sin(a), y]; });
    const A = ring(y0 + 0.3, 1.02), B = ring(y0 + 2.4, 1), C = ring(y1, 0.88);
    for (const [p, q] of [[A, B], [B, C]]) for (let i = 0; i < N * 2; i++) { const j = (i + 1) % (N * 2); kit.quad(p[i], p[j], q[j], q[i], LSL); }
  }

  // ---------------------------------------------------------------- the front loggia
  {
    const f = PU + TU, zc = f - 0.1, back = -0.55;
    const cols = [7.79, 2.6, -2.6, -7.79];
    for (const v of cols) { shaft(zc + 0.05, v, 8.09, 14.2, 0.365, true); capital(zc + 0.05, v, 14.2, 15.25, 0.33); }
    const A = kit.wall([[f + 0.35, 8.38], [f + 0.35, -8.38]]);
    const ops = [5.19, 0, -5.19].map((v) => ({ s: 8.38 - v, w: 3.58, y: 7.6, h: 6.98, head: 'round', reveal: 0.75, jamb: JAMB, steps: light ? 8 : 16, sash: { type: 'none' } }));
    A.skin({ y0: 7.3, y1: 15.3 }, LS, ops);
    for (const o of ops) {
      A.hood({ ...o, y: 12.7, h: 1.88 }, { m: TRIM, w: 0.2, out: 0.06 }); A.hood({ ...o, w: 3.98, y: 12.7, h: 2.08 }, { m: TRIM, w: 0.18, out: 0.12 });
      for (const [w, c, d, q] of [[0.23, 15.06, 15.22, 0.3], [0.19, 14.86, 15.06, 0.27], [0.165, 14.56, 14.86, 0.2]]) A.box(o.s - w, o.s + w, c, d, 0, q, CARVE); kit.fine(() => { for (const x of [-0.1, 0, 0.1]) A.box(o.s + x - 0.025, o.s + x + 0.025, 14.6, 15.04, 0.2, 0.29, LSN); });
      for (const k of [-1, 1]) {
        const e = o.s + k * 1.79, l = Math.min(e, e + k * 0.48), r = Math.max(e, e + k * 0.48);
        A.moulding(l, r, [[12.13, 0], [12.16, 0.04], [12.42, 0.05], [12.5, 0.1], [12.6, 0.14], [12.7, 0.14], [12.71, 0]], TRIM);
        A.box(Math.min(e, e - k * 0.1), Math.max(e, e - k * 0.1), 12.5, 12.7, -0.7, 0.13, TRIM);
        A.moulding(l, r, [[8.0, 0], [8.04, 0.1], [8.16, 0.1], [8.24, 0.05], [8.44, 0.03], [8.46, 0]], TRIM); A.box(l, r, 7.4, 8.0, 0, 0.1, LSL);
        // winged figures in the spandrels
        kit.fine(() => {
          // a winged figure by the pier, one arm up to the ribbon that runs to the console
          const J = (ax, ay, ar, bx, by, br, d, folds = 0) => [ax - 0.5, ay - 13.02, ar, bx - 0.5, by - 13.02, br, d, folds];
          const L = [J(1.79, 14.72, 0.09, 1.8, 14.69, 0.085, 0.07), J(1.84, 14.73, 0.08, 1.86, 14.68, 0.07, 0.05), J(1.83, 14.5, 0.12, 1.95, 14.1, 0.11, 0.045, 0.01), J(1.76, 14.54, 0.055, 1.6, 14.72, 0.048, 0.07), J(1.6, 14.72, 0.048, 1.46, 14.9, 0.045, 0.07), J(1.93, 14.5, 0.055, 2.08, 14.34, 0.05, 0.06), J(2.08, 14.34, 0.045, 1.9, 14.2, 0.045, 0.08),
            J(1.95, 14.06, 0.13, 2.08, 13.55, 0.13, 0.03, 0.045), J(1.9, 14.05, 0.08, 2.0, 13.6, 0.06, 0.06), J(2.08, 13.55, 0.1, 2.14, 13.15, 0.05, 0.02, 0.02),
            ...range(6, (i) => J(1.92 - 0.02 * i, 14.58 - 0.03 * i, 0.07, 1.3 + 0.07 * i, 15.02 - 0.085 * i, 0.055, 0.008 + 0.012 * (i % 2))), ...range(4, (i) => J(1.98, 14.56, 0.07, 1.96 + 0.1 * i, 15.1 - 0.07 * i, 0.055, 0.006 + 0.012 * (i % 2))),
            ...range(9, (i) => { const y = (t) => 14.93 + 0.05 * Math.sin(t * 1.5), x = (t) => 1.46 - 0.105 * t; return J(x(i), y(i), 0.045, x(i + 1), y(i + 1), 0.045, 0.02); })];
          const a = o.s + k * 0.5, b = o.s + k * 2.6;
          sculpt(A, Math.min(a, b), Math.max(a, b), 13.02, 15.22, L, 0.056, { z: 0.01, flip: k < 0, inside: (x, y) => Math.hypot(x + 0.5, y + 0.23) > 2.03, max: 0.15 });
        });
      }
      // the low front between the piers, pale in the picture of 1893
      A.box(o.s - 1.79, o.s + 1.79, 7.3, 7.62, -0.5, 0.14, LSN);
      A.box(o.s - 1.79, o.s + 1.79, 7.62, 8.2, -0.16, -0.08, mat('#a79d89', F.carved));
      A.box(o.s - 1.79, o.s + 1.79, 8.2, 8.3, -0.22, -0.02, LSN);
      kit.fine(() => { for (let i = 0; i < 20; i++) A.box(o.s - 1.7 + i * 0.179 - 0.035, o.s - 1.7 + i * 0.179 + 0.035, 7.62, 8.2, -0.08, -0.05, LSN); });
    }
    // pedestals, and the plinth joining them
    const P = kit.wall([[f, 8.38], [f, -8.38]]), ped = (v0, v1) => { const a = 8.38 - v0, b = 8.38 - v1; P.moulding(a, b, [[7.35, 0.19], [7.93, 0.18], [7.98, 0.2], [8.07, 0.2], [8.09, 0.19], [8.09, -0.35]], TRIM); for (const s of [a, b]) P.poly([[s, 7.35, -0.35], [s, 7.35, 0.19], [s, 8.08, 0.19], [s, 8.08, -0.35]], TRIM); };
    ped(8.38, 7.13); ped(3.25, 1.95); ped(-1.95, -3.25); ped(-7.13, -8.38);
    for (const k of [-1, 1]) { const R = kit.wall(k > 0 ? [[f + 0.35, 8.38], [f, 8.38]].reverse() : [[f + 0.35, -8.38], [f, -8.38]]); R.rect(0, 0.35, 7.35, 15.3, 0, LS); }
    kit.flat([[f - 0.2, -8.4], [back, -8.4], [back, 8.4], [f - 0.2, 8.4]], 7.45, SHADE);
    kit.flat([[f + 0.3, -8.4], [back, -8.4], [back, 8.4], [f + 0.3, 8.4]], 15.27, DEEP, { down: true });
    { const W = kit.wall([[back, 8.4], [back, -8.4]]); for (let i = 0; i < 6; i++) { const y = 7.44 + 1.305 * i; W.rect(0, 16.8, y, y + 1.305, 0, light ? BACKS[i][0] : GROUT[i]); ashlar(W, 0, 16.8, y, y + 1.305, BACKS[i], { seed: 11 + i, w: i % 2 ? 1.5 : 1.3, h: 0.435, g: 0.006 }); }  }
    for (const k of [-1, 1]) { const e = kit.wall(k > 0 ? [[f + 1, 8.3], [back, 8.3]] : [[back, -8.3], [f + 1, -8.3]]); e.rect(0, e.length, 7.4, 15.3, 0, SHADE); }
  }

  // ---------------------------------------------------------------- the side loggias, north and south
  for (const sd of [1, -1]) {
    const f = HG - TU, pl = (x, d) => [x, sd * (f - d)];
    const wall = (d) => kit.wall(sd < 0 ? [pl(R0 - TU, d), pl(R1 + TU, d)] : [pl(R1 + TU, d), pl(R0 - TU, d)]);
    const S = (x) => (sd < 0 ? x - R0 + TU : R1 + TU - x), A = wall(0.9), len = A.length, back = wall(3.7);
    const span = (W, a, b, ...r) => W.box(Math.min(S(a), S(b)), Math.max(S(a), S(b)), ...r);
    const ops = SIDE.map((x) => ({ s: S(x), w: 3.36, y: 12.46, h: 2.07, head: 'round', reveal: 0.5, jamb: SHADE, steps, sash: { type: 'none' } })).sort((p, q) => p.s - q.s);
    A.skin({ y0: 12.46, y1: 15.3 }, CARVE, ops);
    const foot = [0, ...ops.flatMap((o) => [o.s - 1.92, o.s + 1.92]), len];
    for (let i = 0; i < foot.length; i += 2) A.box(foot[i], foot[i + 1], 7.4, 12.47, -0.5, 0, MID);
    for (const o of ops) {
      A.hood({ ...o, y: 12.7, h: 1.83 }, { m: TRIM, w: 0.2, out: 0.06 }); A.hood({ ...o, w: 3.76, y: 12.7, h: 2.03 }, { m: TRIM, w: 0.16, out: 0.12 });
      A.box(o.s - 0.17, o.s + 0.17, 14.5, 15.2, 0, 0.22, CARVE);
      for (const k of [-1, 1]) {
        const c = o.s + k * 1.6, [e, n] = A.point(c, 0, 0.05);
        kit.lathe(e, n, light ? [[0.19, 8.15], [0.17, 9.6], [0.16, 12.14]] : [[0.24, 8.15], [0.17, 8.36], [0.15, 12.0], [0.2, 12.08]], LSL, light ? 6 : 10);
        const l = Math.min(c - k * 0.27, c + k * 0.4), r = Math.max(c - k * 0.27, c + k * 0.4);
        A.box(l, r, 12.14, 12.46, -0.5, 0.26, CARVE, { back: true }); A.box(l - 0.06, r + 0.06, 12.46, 12.72, -0.52, 0.33, TRIM, { back: true });
        A.box(c - 0.3, c + 0.3, 7.4, 8.15, -0.5, 0.5, LSL);
      }
    }
    const cols = [18.5, 23.9, 29.3, 34.7];
    for (const x of [R0, ...cols, R1]) { const [e, n] = pl(x, 0.48); shaft(e, n, 8.1, 14.25, 0.37, false); capital(e, n, 14.25, 15.25, 0.33); kit.box(e, n, 1.15, 0.95, 7.35, 8.1, LSL, { top: TRIM }); }
    for (const x of SIDE) {          // balconies standing out between the columns
      const a = pl(x - 2.1, 0.75), b = pl(x - 2.1, -0.42), c = pl(x + 2.1, -0.42), e = pl(x + 2.1, 0.75);
      const B = kit.wall(sd < 0 ? [a, b, c, e] : [e, c, b, a]);
      B.moulding(0, B.length, [[6.94, -0.1], [6.95, 0.0], [7.02, 0.06], [7.1, 0.14], [7.26, 0.17], [7.35, 0.14], [7.36, 0], [7.95, -0.02], [8.0, 0.06], [8.1, 0.08], [8.15, 0.05], [8.15, -0.5]], TRIM, { caps: false });
      kit.flat(sd < 0 ? [a, b, c, e] : [e, c, b, a], 6.96, TRIM, { down: true }); kit.flat(sd < 0 ? [a, b, c, e] : [e, c, b, a], 8.14, TRIM);
      for (const k of light ? [-1.45, 1.45] : [-1.75, -0.6, 0.6, 1.75]) { // consoles under it
        const c0 = near(GW, x + k, sd * (HG - RS));
        GW.moulding(c0 - 0.2, c0 + 0.2, [[6.25, 0], [6.3, 0.1], [6.55, 0.16], [6.72, 0.42], [6.94, 0.52]], UNDER);
      }
      const c1 = near(GW, x, sd * (HG - RS)); GW.moulding(c1 - 2.05, c1 + 2.05, [[6.62, 0], [6.7, 0.1], [6.85, 0.16], [6.96, 0.3]], UNDER);
    }
    back.rect(0, len, 7.4, 15.3, 0, DUSK); ashlar(back, 0, len, 7.5, 15.26, DUSKS, { seed: 4, h: 0.6, w: 1.5 });
    kit.flat([pl(R0 - 0.3, 0), pl(R1 + 0.3, 0), pl(R1 + 0.3, 3.7), pl(R0 - 0.3, 3.7)], 7.5, SHADE); kit.flat([pl(R0 - 0.3, 0.7), pl(R1 + 0.3, 0.7), pl(R1 + 0.3, 3.7), pl(R0 - 0.3, 3.7)], 15.27, DEEP, { down: true });
    for (const x of [R0, R1]) { const q = [pl(x === R0 ? R0 - TU : R1 + TU, -0.0), pl(x === R0 ? R0 - TU : R1 + TU, 3.7)], W = kit.wall((x === R0) === (sd < 0) ? q.slice().reverse() : q); W.rect(0, W.length, 7.35, 15.3, 0, MID); }
    // the leader down the joint at the east end, as in the picture of 1893
    { const s = near(GW, R1 - 0.16, sd * (HG - RS)); const [e, n] = GW.point(s, 0, 0.12); kit.bar([e, n, 1.3], [e, n, 6.9], 0.09, mat('#4f4a42', F.iron), 6); }
  }

  // ---------------------------------------------------------------- entablature, cornice, cresting
  const c0 = near(UW, PU + TU, PV - TU), c1 = near(UW, PU + TU, -PV + TU);   // the pavilion's front
  UW.moulding(0, UL, [[15.25, -0.95], [15.25, -0.02], [15.38, -0.02], [15.39, 0.02], [15.52, 0.02], [15.53, 0.06], [15.64, 0.06], [15.68, 0.12], [15.76, 0.15], [15.77, -0.04]], TRIM);
  UW.rect(0, UL, 15.77, 16.46, -0.04, LSL);
  const BED = [[16.44, -0.04], [16.5, 0.03], [16.58, 0.07], [16.6, 0.1], [16.8, 0.11], [16.86, 0.18], [16.99, 0.2], [17.0, 0.68], [17.03, 0.72], [17.22, 0.74], [17.25, 0.79], [17.28, 0.8]];
  const CYMA = [[17.28, 0.8], [17.34, 0.82], [17.44, 0.9], [17.5, 0.92], [17.5, -0.4]];
  UW.moulding(0, UL, BED.slice(0, 8), UNDER, { caps: false }); UW.moulding(0, UL, BED.slice(7), TRIM, { caps: false });
  UW.moulding(0, c0, CYMA, TRIM, { caps: false }); UW.moulding(c1, UL, CYMA, TRIM, { caps: false });
  UW.moulding(c0, c1, [[17.28, 0.8], [17.29, -0.1]], TRIM, { caps: false });
  const toothed = (a, b, W = UW) => {
    const n = Math.max(1, Math.round((b - a) / 0.8));
    for (let i = 0; i < n; i++) { const c = a + (i + 0.5) * (b - a) / n; 
      if (!light) { W.rect(c - 0.15, c + 0.15, 16.87, 17.0, 0.66, LS); for (const q of [[[c - 0.15, 16.87, 0.18], [c + 0.15, 16.87, 0.18], [c + 0.15, 16.87, 0.66], [c - 0.15, 16.87, 0.66]], [[c - 0.15, 16.87, 0.18], [c - 0.15, 16.87, 0.66], [c - 0.15, 17, 0.66], [c - 0.15, 17, 0.18]], [[c + 0.15, 16.87, 0.66], [c + 0.15, 16.87, 0.18], [c + 0.15, 17, 0.18], [c + 0.15, 17, 0.66]]]) W.poly(q, SOOT); }
      else { W.rect(c - 0.15, c + 0.15, 16.87, 17.0, 0.66, SOOT); W.poly([[c - 0.15, 16.87, 0.18], [c + 0.15, 16.87, 0.18], [c + 0.15, 16.87, 0.66], [c - 0.15, 16.87, 0.66]], SOOT); }
    }
    if (W === UW) kit.fine(() => { const k = Math.round((b - a) / 0.24); for (let i = 0; i < k; i++) { const c = a + (i + 0.5) * (b - a) / k; W.poly([[c - 0.07, 16.63, 0.19], [c + 0.07, 16.63, 0.19], [c + 0.07, 16.79, 0.19], [c - 0.07, 16.79, 0.19]], MID); } });
  };
  const turns = [0, ...UW.bends.slice(1, -1), UL];
  for (let i = 0; i < turns.length - 1; i++) if (turns[i + 1] - turns[i] > 1) toothed(turns[i] + 0.1, turns[i + 1] - 0.1);
  for (const v of [PV - TU, -(PV - TU) - 0.66]) toothed(0, 0.66, kit.wall([[PU + TU, v + 0.66], [PU + TU, v]])); // the bracket under each overhanging corner of the pavilion's front

  /** A palm-leaf finial's outline about (0, 0): round head on a spreading foot. */
  const palm = (w, h, n) => [[-w * 1.15, 0], [w * 1.15, 0], [w * 0.62, h * 0.3], ...arcPts(0, h - w, w, -25, 205, n), [-w * 0.62, h * 0.3]];
  function slab(W, ring, s, y, z, t, m) {
    const r = ring.map(([a, b]) => [a + s, b + y]);
    W.face(r, z + t / 2, m); if (light) return;
    for (const tri of [r.slice().reverse()]) { const v = tri.map(([a, b]) => [a, b, z - t / 2]); for (let i = 1; i < v.length - 1; i++) { const q = [v[0], v[i], v[i + 1]].map((p) => V(W, ...p)); kit.tri(q[0], q[1], q[2], m); } }
    r.forEach((a, i) => { const b = r[(i + 1) % r.length]; W.poly([[a[0], a[1], z - t / 2], [b[0], b[1], z - t / 2], [b[0], b[1], z + t / 2], [a[0], a[1], z + t / 2]], m); });
  }
  // The cresting stands on the cornice's edge, one run to each straight with its own corner leaves:
  // 21 knobs to a front wing, 1.6 m apart, the first 1.06 m from the corner.
  const CZ = 0.84, knob = () => { return [[-0.8, 17.48], [0.8, 17.48], [0.8, 17.95], ...(light ? [[0.72, 17.74], [0.3, 17.84]] : [[0.735, 17.76], [0.31, 17.81], [0.2, 17.86]]), ...arcPts(0, 17.985, 0.2, -32, 212, light ? 3 : 6), ...(light ? [[-0.3, 17.84], [-0.72, 17.74]] : [[-0.2, 17.86], [-0.31, 17.81], [-0.735, 17.76]]), [-0.8, 17.95]]; };
  const leafEdge = light ? [[0, 17.48], [0.9, 17.48], [0.9, 17.72], [0.45, 17.8], [0.34, 18.05], [0.04, 18.24]] : [[0, 17.48], [0.9, 17.48], [0.9, 17.72], [0.62, 17.75], [0.45, 17.82], [0.37, 17.92], [0.38, 18.05], [0.31, 18.14], [0.2, 18.17], [0.1, 18.2], [-0.02, 18.27], [0.0, 18.1]];
  const KNOB = knob();
  function slice(W, ring, s, m, k = 1) {        // both faces and the upper edge
    const r = ring.map(([a, b]) => [s + a * k, b]), q = ringArea(r) < 0 ? r.slice().reverse() : r;
    W.face(q, 0.055, m); if (light) return;
    for (const t of [-0.055]) { const w0 = W.point(0, 0, t), w1 = W.point(W.length, 0, t); kit.wall([w1.slice(0, 2), w0.slice(0, 2)]).face(q.map(([a, b]) => [W.length - a, b]), 0, m); }
    q.forEach((a, i) => { const b = q[(i + 1) % q.length]; if (a[1] < 17.5 && b[1] < 17.5) return; W.poly([[a[0], a[1], -0.055], [b[0], b[1], -0.055], [b[0], b[1], 0.055], [a[0], a[1], 0.055]], m); });
  }
  {
    const ring = outer(TU - CZ, RS);
    for (let i = 0; i < ring.length - 1; i++) {
      const W = kit.wall([ring[i], ring[i + 1]]), l = W.length, p = ring[i], q = ring[i + 1];
      if (l < 1) { slice(W, [[0, 17.48], [l, 17.48], [l, 17.76], [0, 17.76]], 0, CREST); continue; }
      if (l < 3 || (p[0] < -3 && q[0] < -3)) continue;      // not the gable's foot
      const front = Math.abs(p[0] - q[0]) < 0.01 && p[0] < 1, pav = Math.min(p[0], q[0]) < -3;
      const e0 = !(i === 0 || (front && p[1] < 0)) && !(pav && p[0] < -3), e1 = !(i === ring.length - 2 || (front && p[1] > 0)) && !(pav && q[0] < -3);
      const inner = front ? false : Math.abs(Math.abs(p[1]) - Math.abs(q[1])) < 0.01 && Math.abs(p[1]) < HG - TU + CZ - 0.1 && !pav;
      if (pav) { const t = (l - 1.44) / 2; for (const k of [0.5, 1.5]) slice(W, KNOB, p[0] < -3 ? l - k * t : k * t, CREST, t / 1.6); continue; }   // unbroken from the corner palm to the wing
      const first = e0 ? 0.98 : l - 0.98 - 1.598 * Math.floor((l - 0.98) / 1.598), n = e0 && e1 ? Math.round((l - 1.96) / 1.598) : Math.floor((l - first - (e1 ? 0.9 : 0)) / 1.598), st = e0 && e1 ? (l - 1.96) / n : 1.598;
      if (inner) { const m = Math.round(l / 1.598), t = l / m; for (let k = 0; k < m; k++) slice(W, KNOB, (k + 0.5) * t, CREST, t / 1.6); continue; }
      for (let k = 0; k <= n; k++) slice(W, KNOB, first + k * st, CREST, st / 1.6);
      if (front) { const c = e0 ? first + n * st + st / 2 : 0, e = e0 ? l : first - st / 2; if (e - c > 0.05) slice(W, [[c, 17.48], [e, 17.48], [e, e0 ? 17.95 : 17.95], [(c + e) / 2, 17.76], [c, 17.95]], 0, CREST); }
      if (e0) slice(W, leafEdge.map(([a, b]) => [a * 0.22 / 0.9 + (a < 0.5 ? a * 0.75 : 0), b]), 0, CREST);
      if (e1) slice(W, leafEdge.map(([a, b]) => [-(a * 0.22 / 0.9 + (a < 0.5 ? a * 0.75 : 0)), b]), l, CREST);
    }
  }

  // ---------------------------------------------------------------- the gable
  const f = PU + TU, yl = (v) => AP - SL * Math.abs(v);
  kit.tri([f, 14.2, 17.2], [f, -14.2, 17.2], [f, 0, 17.2 + 14.2 * 0.398], light ? LSN : JOINT);
  ashlar(kit.wall([[f, 14], [f, -14]]), 0, 28, 17.3, 22.2, PALES, { seed: 5, hi: (x) => AP - 1.2 - SL * Math.abs(x - 14) });
  // raking cornice, top edge down: [drop, out from the gable wall]
  const RAKE = [[0, 0.95], [0.07, 0.92], [0.2, 0.83], [0.24, 0.8], [0.29, 0.77], [0.5, 0.74], [0.53, 0.7], [0.55, 0.22], [0.72, 0.18], [0.78, 0.12], [1.0, 0.1], [1.06, 0.06], [1.27, 0.03], [1.29, 0]];
  const clipY = (poly, y) => { const out = []; poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length], da = a[2] - y, db = b[2] - y; if (da >= 0) out.push(a); if ((da > 0) !== (db > 0) && Math.abs(da - db) > 1e-9) { const t = da / (da - db); out.push(a.map((c, k) => c + (b[k] - c) * t)); } }); return out; };
  const fan = (p, m) => { for (let i = 1; i < p.length - 1; i++) kit.tri(p[0], p[i], p[i + 1], m); };
  for (const sd of [1, -1]) {
    const at = (v, [d, o]) => [f - o, sd * v, yl(v) - d];
    for (let i = 0; i < RAKE.length - 1; i++) fan(clipY([at(0, RAKE[i]), at(0, RAKE[i + 1]), at(PE, RAKE[i + 1]), at(PE, RAKE[i])], 17.27), i < 5 ? TRIM : UNDER);
    fan(clipY([...RAKE.slice(0, 8).map((r) => at(PE, r)), [f, sd * PE, yl(PE) - 0.55], [f, sd * PE, yl(PE)]], 17.27), TRIM);
    const block = (v, w, d0, d1, o0, o1, m) => { // a small block following the slope
      const P = (x, d, o) => at(x, [d, o]), a = v - w / 2, b = v + w / 2;
      fan([P(a, d0, o1), P(a, d1, o1), P(b, d1, o1), P(b, d0, o1)], m); fan([P(a, d1, o0), P(a, d1, o1), P(b, d1, o1), P(b, d1, o0)], m);
      fan([P(a, d0, o0), P(a, d0, o1), P(a, d1, o1), P(a, d1, o0)], m); fan([P(b, d0, o0), P(b, d0, o1), P(b, d1, o1), P(b, d1, o0)], m);
    };
    for (let v = 0.4; v < 13.9; v += 0.79) block(v, 0.3, 0.53, 0.7, 0.18, 0.66, SOOT);
    kit.fine(() => { for (let v = 0.12; v < 13; v += 0.24) block(v, 0.14, 0.82, 0.98, 0.1, 0.19, MID); });
  }
  // acroteria: palm and scrolls at the apex, half a palm at each foot with its side turned to the street
  // outlines read off the front elevation, metres from the foot of the palm's axis
  const APEX = [[1.2, -0.48], [1.0, 0.0], [0.9, 0.2], [0.75, 0.38], [0.62, 0.5], [0.46, 0.66], [0.27, 0.6], [0.2, 0.78]];
  const FOOT1 = [[1.13, 0], [1.05, 0.14], [0.85, 0.24], [0.66, 0.42], [0.5, 0.46], [0.4, 0.52]];
  function finial(W, s, y, edge, r, cy, sides, slope = 0) {
    const ring = [], head = arcPts(0, cy, r, -40, 220, light ? 8 : 16);
    if (sides.includes(1)) ring.push(...edge, ...head.filter(([x]) => x >= 0)); else ring.push([0, 0], [0, cy + r]);
    if (sides.includes(-1)) ring.push(...head.filter(([x]) => x < 0), ...edge.map(([x, v]) => [-x, v]).reverse()); else ring.push([0, 0]);
    if (sides.length > 1) ring.push([0, slope ? -0.1 : 0]);
    const pts = ring.filter((p, i) => { const z = ring[(i + 1) % ring.length]; return Math.hypot(p[0] - z[0], p[1] - z[1]) > 1e-3; }).map(([x, v]) => [s + x, y + v]);
    slab(W, pts, 0, 0, 0, 0.26, SCROLL);
    const r2 = (ringArea(pts) < 0 ? pts.slice().reverse() : pts); W.face(r2, -0.13, SCROLL);
    kit.fine(() => {
      for (const z of [0.13, 0.17]) for (let i = 0; i < 9; i++) {        // the leaf's ribs
        const a = (22.5 * i) * Math.PI / 180; if (sides.length < 2 && Math.cos(a) * sides[0] < -0.01) continue;
        if (z > 0.13) continue;
        const P = (x, t) => [s + x * Math.cos(a) - t * Math.sin(a), y + cy - r * 0.35 + x * Math.sin(a) + t * Math.cos(a)], far = (i === 0 || i === 8 ? 0.8 : 1.2) * r;
        stone(W, [P(0.1, -0.02), P(far, -0.06), P(far, 0.06), P(0.1, 0.02)], LSN, 0.18, 0.13);
      }
      for (const k of sides) { disc(W, s + k * 0.5, y + 0.3, 0.07, 0.17, 0.13, 0.2, LSN, 9); disc(W, s + k * 0.86, y + (slope ? -0.05 : 0.12), 0.04, 0.11, 0.13, 0.19, LSN, 8); }
    });
  }
  /** The apex: an oval palm held by two small scrolls, over open scrolled foliage down either slope. */
  function apex(W, s, y) {
    const ribbon = (pts, w, t = 0.09, m = SCROLL) => {     // a stone strap bent along `pts`, its edges square
      const n = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), h = (typeof w === 'function' ? w(i / (pts.length - 1)) : w) / 2; return [-(b[1] - a[1]) / l * h, (b[0] - a[0]) / l * h]; });
      const E = (i, k, z) => [s + pts[i][0] + n[i][0] * k, y + pts[i][1] + n[i][1] * k, z];
      for (let i = 0; i < pts.length - 1; i++) { const q = (a, b) => [E(i, a[0], a[1]), E(i + 1, a[0], a[1]), E(i + 1, b[0], b[1]), E(i, b[0], b[1])]; W.poly(q([-1, t], [1, t]), m); W.poly(q([1, -t], [-1, -t]), m); W.poly(q([1, t], [1, -t]), CARVE); W.poly(q([-1, -t], [-1, t]), CARVE); }
    };
    const coil = (x, v, r, from, turns, n = 15) => range(n + 1, (i) => { const t = i / n, a = (from + 360 * turns * t) * Math.PI / 180, q = r * (1 - 0.72 * t); return [x + q * Math.cos(a), v + q * Math.sin(a)]; });
    const leaf = (x, v, deg, l, w) => { const a = deg * Math.PI / 180, c = Math.cos(a), d = Math.sin(a); slab(W, [[0, -w * 0.4], [l * 0.5, -w * 0.55], [l, 0], [l * 0.5, w * 0.55], [0, w * 0.4]].map(([p, q]) => [x + p * c - q * d, v + p * d + q * c]), s, y, 0.01, 0.14, LSN); };
    for (const k of [-1, 1]) {
      const X = (pts) => pts.map(([a, b]) => [k * a, b]), side = (x, v, deg, l, w) => leaf(k * x, v, k > 0 ? deg : 180 - deg, l, w), hold = (x) => 0.02 - SL * x;
      ribbon(X([[0, hold(0)], [0.5, hold(0.5)], [1.3, hold(1.3)]]), 0.09);                                  // the strap on the cornice
      ribbon(X([[0.05, 0.02], [0.1, 0.16], [0.22, 0.24], ...coil(0.47, 0.37, 0.24, 215, 1.3, 14)]), (t) => 0.115 - 0.04 * t);     // the great scroll
      ribbon(X([[0.28, -0.05], [0.42, 0.02], [0.58, -0.02], ...coil(0.86, 0.02, 0.215, 200, 1.25, 12)]), (t) => 0.105 - 0.035 * t);
      ribbon(X([[0.86, -0.28], [0.95, -0.24], ...coil(1.13, -0.24, 0.13, 200, 1.1, 9)]), (t) => 0.085 - 0.025 * t);
      ribbon(X(coil(0.21, 0.67, 0.14, 120, -1.1, 9)), 0.075, 0.12);                                          // the palm's own scrolls
      ribbon(X([[0.0, 0.1], [0.05, 0.35], [0.1, 0.58]]), 0.13, 0.11);
      for (const q of [[0.56, 0.55, 65, 0.24, 0.2], [0.4, 0.54, 108, 0.2, 0.16], [0.68, 0.43, 35, 0.25, 0.19], [0.92, 0.2, 62, 0.19, 0.16], [1.04, 0.07, 25, 0.18, 0.15], [1.22, -0.2, 25, 0.13, 0.12], [0.19, 0.28, 75, 0.2, 0.15], [0.45, 0.37, 10, 0.1, 0.14], [0.84, 0.02, 10, 0.1, 0.13], [0.7, -0.12, 75, 0.16, 0.13], [0.28, 0.02, 60, 0.15, 0.13], [0.62, 0.12, 80, 0.12, 0.12]]) side(...q);
    }
    for (const z of [0.02, -0.02]) for (const k of [-1, 1]) W.face((k * z > 0 ? (q) => q : (q) => q.slice().reverse())([[0.05, 0.02], [1.12, -0.41], [1.0, -0.02], [0.72, 0.2], [0.62, 0.46], [0.4, 0.54], [0.2, 0.46], [0.06, 0.3]]).map(([x, v]) => [s + k * x, y + v]), z, UNDER);   // the stone left dark between the scrolls
    { const B = kit.wall([[f - 0.68, 0], [f + 1.6, 0]]); slab(B, [[0, 0], [1.9, 0], [1.75, 0.1], [1.2, 0.2], [0.75, 0.42], [0.42, 0.72], [0.2, 1.1], [0, 1.3]], 0, y, 0, 0.2, SCROLL); }   // and its brace sweeping back along the ridge, as the frontispiece shows
    const oval = range(20, (i) => { const a = 2 * Math.PI * i / 20; return [0.5 * Math.cos(a), 1.2 + 0.57 * Math.sin(a)]; });
    slab(W, oval, s, y, 0, 0.2, SCROLL);
    for (const z of [1, -1]) for (let i = 0; i < 13; i++) {        // the palm's ribs, both faces
      const a = (-48 + 23 * i) * Math.PI / 180, c = Math.cos(a), d = Math.sin(a), y0 = 0.98, B = c * c / 0.25 + d * d / 0.325, C = (y0 - 1.2) * d / 0.325, far = (-C + Math.sqrt(C * C - B * ((y0 - 1.2) ** 2 / 0.325 - 1))) / B * 1.03;
      const P = (x, t, h) => [s + x * c - t * d, y + y0 + x * d + t * c, z * h], q = [[P(0.08, -0.012, 0.11), P(far, -0.05, 0.1), P(far, 0, 0.15), P(0.08, 0, 0.14)], [P(0.08, 0, 0.14), P(far, 0, 0.15), P(far, 0.05, 0.1), P(0.08, 0.012, 0.11)]];
      for (const e of q) W.poly(z > 0 ? e : e.slice().reverse(), LSN);
    }
    disc(W, s, y + 0.96, 0, 0.1, 0.1, 0.17, LSN, 10);
  }
  {
    const W = kit.wall([[f - 0.72, 2], [f - 0.72, -2]]); if (light) finial(W, 2, AP - 0.02, APEX, 0.53, 1.18, [-1, 1], 1); else apex(W, 2, AP - 0.02);
    for (const sd of [1, -1]) {
      const C = kit.wall([[f - 0.72, sd * 14.87 + 2], [f - 0.72, sd * 14.87 - 2]]);
      finial(C, 2, 17.96, FOOT1, 0.55, 0.53, [sd]);
      { const y = (x) => yl(14.87 - x) - 0.02, w = [[2, y(0)], [2 + sd * 1.12, y(1.12)], [2, 17.98]]; slab(C, w, 0, 0, 0, 0.26, CARVE); } // a wedge on the slope; the raking cornice runs past it to the corner
      const S = kit.wall(sd < 0 ? [[f - 2.8, -14.8], [f + 3, -14.8]] : [[f + 3, 14.8], [f - 2.8, 14.8]]);
      const s = sd < 0 ? 2.45 : 3.35; finial(S, s, 17.96, FOOT1.map(([x, y]) => [x * 0.84, y]), 0.6, 0.6, [-1, 1]);
      S.box(s - (sd < 0 ? 0.46 : 0.97), s + (sd < 0 ? 0.97 : 0.46), 17.45, 17.97, -0.16, 0.13, CARVE, { back: true });
    }
  }

  // ---------------------------------------------------------------- roofs
  const eave = 17.47, PITCH = 2 / 8.115, MID_U = (TU + WU) / 2;      // one pitch to all the low roofs, so that they meet cleanly
  const valley = (x) => (AP - 0.03 - eave - PITCH * Math.max(0, Math.min(x - TU, WU - x))) / SL;   // where the pavilion's roof comes down to the wing's
  for (const sd of [1, -1]) {
    const e = PE - 0.02, P = (x, v) => [x, sd * v, yl(v) - 0.03];
    const quad = (a, b, c, d, m) => (sd > 0 ? kit.quad(a, b, c, d, m) : kit.quad(d, c, b, a, m));
    quad(P(f - 0.9, 0), P(f - 0.9, e), P(ROOF_BACK, e), P(ROOF_BACK, 0), SHEET);
    quad(P(ROOF_BACK, 0), P(ROOF_BACK, KV + 0.35), P(KU + 0.3, KV + 0.35), P(KU + 0.3, 0), SHEET);
    const Q = (x, v, h = 0.05) => [x, sd * v, yl(v) + h];   // standing glass over the stair hall and the front rooms
    quad(Q(0.5, 1), Q(0.5, 8.5), Q(12.4, 8.5), Q(12.4, 1), PANE);
    kit.fine(() => { for (let i = 0; i <= 16; i++) { const x = 0.5 + 11.9 * i / 16, w = i % 4 ? 0.022 : 0.04; quad(Q(x - w, 1, 0.08), Q(x - w, 8.5, 0.08), Q(x + w, 8.5, 0.08), Q(x + w, 1, 0.08), ASTRAGAL); } });
    kit.fine(() => {
      for (let x = f - 0.5; x < KU; x += 0.7) { const end = x < ROOF_BACK ? Math.min(14.95, valley(x)) : KV + 0.3, S = (a, v) => [x + a, sd * v, yl(v) - 0.005]; for (const [v0, v1] of x > 0.5 && x < 12.4 ? [[0.1, 1], [8.5, end]] : [[0.1, end]]) quad(S(-0.02, v0), S(-0.02, v1), S(0.02, v1), S(0.02, v0), SEAM); }
      for (const v of [1, 3.5, 6, 8.5]) quad(Q(0.5, v - 0.05, 0.09), Q(0.5, v + 0.05, 0.09), Q(12.4, v + 0.05, 0.09), Q(12.4, v - 0.05, 0.09), ASTRAGAL);
    });
    for (const x of [TU, WU]) kit.bar([x, sd * valley(x), yl(valley(x))], [MID_U, sd * valley(MID_U), yl(valley(MID_U))], 0.07, SEAM, 4);   // the valley where the wing's roof meets it
  }
  kit.bar([f - 0.8, 0, AP - 0.02], [KU + 0.3, 0, AP - 0.02], 0.09, RIDGE, 4);
  // behind the cresting: low hips of the same metal with glass along the ridge
  const hip = (e0, e1, n0, n1, h, along, glazed) => {
    const pts = along ? [[e0, n0], [e1, n0], [e1, n1], [e0, n1]] : [[e1, n0], [e1, n1], [e0, n1], [e0, n0]], half = (along ? n1 - n0 : e1 - e0) / 2;
    kit.gable(...pts, eave, eave + h, SHEET, { hip: half });
    const g = 0.06, at = (x, t) => { const c = along ? (n0 + n1) / 2 : (e0 + e1) / 2; return along ? [x, c + t] : [c + t, x]; }, [a, b] = glazed;
    // on each long slope: standing seams from eave to ridge, and a glazed light with its bars
    for (const k of [-1, 1]) {
      const y = (t, up = 0) => eave + h * (1 - Math.abs(t) / half) + up, strip = (x, t0, t1, w, up, m) => { const p = [[x - w, t0], [x + w, t0], [x + w, t1], [x - w, t1]].map(([c, t]) => [...at(c, k * t), y(t, up)]); kit.quad(...((k > 0) === along ? p : p.slice().reverse()), m); };
      const c = (a + b) / 2, w = (b - a) / 2; strip(c, half * 0.62, 0.5, w, g, PANE);
      kit.fine(() => {
        const n = Math.round((b - a) / 0.75); for (let i = 0; i <= n; i++) strip(a + (b - a) * i / n, half * 0.62, 0.5, i % 4 ? 0.022 : 0.045, g + 0.03, ASTRAGAL);
        for (const t of [0.5, half * 0.24, half * 0.43, half * 0.62]) strip(c, t + 0.035, t - 0.035, w, g + 0.03, ASTRAGAL);
        const c0 = along ? e0 : n0, c1 = along ? e1 : n1; for (let x = c0 + 0.7; x < c1 - 0.5; x += 0.7) { const o = Math.abs(x), out = along ? half - 0.02 : o < 15.06 ? half - (AP - 0.03 - SL * o - eave) / PITCH - 0.05 : half - 0.02, top = x > a && x < b ? half * 0.64 : Math.max(0.05, half - Math.min(x - c0, c1 - x)); if (out > top + 0.05) strip(x, out, top, 0.02, 0.025, SEAM); }
      });
    }
  };
  const hu = HG - TU;
  for (const sd of [1, -1]) {
    const [a, b] = sd > 0 ? [CV, hu] : [-hu, -CV];
    hip(TU, D - TU, a, b, 2, true, [11, D - TU - 9.1]);
    const [c, d] = sd > 0 ? [3, hu] : [-hu, -3]; hip(TU, WU, c, d, PITCH * (WU - TU) / 2, false, sd > 0 ? [16.5, 34] : [-34, -16.5]);
    kit.flat([[WU, sd * 28.8], [16.6, sd * 32.2], [WU, sd * 32.2]], eave, SHEET);
  }

  // ---------------------------------------------------------------- the court side
  for (const sd of [1, -1]) {
    const pts = [[D, CV], [16.6, CV], [WU, 28.8], [WU, KV]], W = kit.wall(sd < 0 ? pts.map(([a, b]) => [a, -b]) : pts.slice().reverse());
    const s = (x, v) => near(W, x, sd * v), ops = [];
    for (const x of [21.5, 28.5, 35.5, 42.5]) for (const k of [-0.85, 0.85]) for (const [y, h] of [[2.5, 3.2], [8.6, 3.4], [-0.7, 1.3]]) ops.push({ s: s(x + k, CV), w: 1.25, y, h });
    for (const v of [13.5, 18.5, 23.5]) for (const k of [-0.85, 0.85]) ops.push({ s: s(WU, v + k), w: 1.25, y: 12.6, h: 2.6 });
    ops.push({ s: s(14.9, 30.5), w: 1.5, y: 8.6, h: 3.4 }, { s: s(14.9, 30.5), w: 1.5, y: 2.5, h: 3.2 });
    for (const o of ops) if (o.y < 8) W.rect(o.s - o.w / 2, o.s + o.w / 2, o.y, o.y + o.h, -0.175, BLACK);
    W.skin({ y0: -2.2, y1: 17.1 }, COURT, plain(W, ops.filter((o) => !light || o.y > 0).map((o) => (o.y < 8 ? { ...o, blind: true } : o)).map((o) => ({ ...o, head: light ? 'flat' : 'seg', reveal: 0.18, sill: o.blind ? null : { m: LSL }, sash: o.blind ? { type: 'none' } : { frame: M.paintCream, lights: [1] } }))));
    W.cornice(0, W.length, 17.48, { h: 0.45, out: 0.25, m: LSL });
    W.box(0, W.length, 7.0, 7.3, 0, 0.06, LSL);
  }
  {
    const W = kit.wall([[WU, -KV], [KU, -KV], [KU, KV], [WU, KV]]), top = yl(KV);
    W.skin({ y0: -2.2, y1: top }, COURT, [5.2, 0, -5.2].flatMap((v) => [{ s: near(W, KU, v), w: 2.2, y: 9, h: 3.6 }, { s: near(W, KU, v), w: 2.2, y: 2.4, h: 3.4 }]).map((o) => ({ ...o, head: 'seg', reveal: 0.2, sill: { m: LSL }, sash: { frame: M.paintCream, lights: [1, 1] } })));
    kit.tri([KU, -KV, top], [KU, KV, top], [KU, 0, AP - 0.03], COURT);
    for (const sd of [1, -1]) { const a = [WU, sd * KV, eave - 0.4], b = [WU, sd * PE, eave - 0.4], c = [WU, sd * PE, yl(PE)], e = [WU, sd * KV, yl(KV)]; kit.quad(a, b, c, e, COURT); W.box; }
  }

  // ---------------------------------------------------------------- the Halls of Columbus (north) and Washington (south)
  for (const sd of [1, -1]) {
    const n0 = 9.3, n1 = 29.3, u0 = WU + 0.02, u1 = 49, ev = 8.6, rg = 11.6, mid = (n0 + n1) / 2;
    const ring = sd > 0 ? [[u0, n0], [u1, n0], [u1, n1], [u0, n1]] : [[u0, -n1], [u1, -n1], [u1, -n0], [u0, -n0]];
    const W = kit.wall(ring, { closed: true }), sN = (x, v) => near(W, x, sd * v), ops = [];
    for (let x = 18; x < 47; x += 5.6) for (const v of [n0, n1]) ops.push({ s: sN(x, v), w: 1.5, y: 4.6, h: 2.1, sash: { frame: M.paintCream, lights: [1] } });
    for (const k of [-5.5, 0, 5.5]) ops.push({ s: sN(u1, mid + k), w: 2.4, y: -1.0, h: 3, sash: { type: 'door', frame: PINE, lights: [1, 1], solid: 1 } }, { s: sN(u1, mid + k), w: 1.8, y: 4.6, h: 2.1, sash: { frame: M.paintCream, lights: [1, 1] } });
    W.skin({ y0: -1.3, y1: ev }, PINE, plain(W, ops.filter((o) => !light || o.y > 0).map((o) => ({ ...o, reveal: 0.1, sill: null }))));
    kit.fine(() => { for (const s of W.at.slice(0, 4)) W.box(s, s + 0.16, -1.1, ev, 0, 0.04, PINE); W.box(0, W.length, 3.9, 4.05, 0, 0.05, PINE); });
    const over = 0.4, a = [u0, sd * (n0 - over)], b = [u1 + over, sd * (n0 - over)], c = [u1 + over, sd * (n1 + 0.3)], d = [u0, sd * (n1 + 0.3)];
    const box = sd > 0 ? [a, b, c, d] : [d, c, b, a];
    kit.gable(...box, ev, rg, FELT, { ends: PINE });
    kit.flat(box, ev - 0.01, PINE, { down: true });
    // a lantern along the ridge
    const m0 = 18, m1 = 45, L1 = kit.wall([[m0, sd * mid - 1.8], [m1, sd * mid - 1.8], [m1, sd * mid + 1.8], [m0, sd * mid + 1.8]], { closed: true });
    L1.skin({ y0: 10.8, y1: 12.5 }, PINE, plain(L1, range(9, (i) => i).flatMap((i) => [1.5, 1.5 + 27 + 3.6].map((o) => ({ s: o + i * 3, w: 2.2, y: 11.35, h: 0.9, reveal: 0.06, sash: { frame: M.paintCream, lights: [1] } }))), 0, M.glass, true));
    kit.gable([m0 - 0.3, sd * mid - 2.1], [m1 + 0.3, sd * mid - 2.1], [m1 + 0.3, sd * mid + 2.1], [m0 - 0.3, sd * mid + 2.1], 12.5, 13.3, FELT, { ends: PINE });
    kit.flat([[m0 - 0.3, sd * mid - 2.1], [m1 + 0.3, sd * mid - 2.1], [m1 + 0.3, sd * mid + 2.1], [m0 - 0.3, sd * mid + 2.1]], 12.49, PINE, { down: true });
  }

  grounds(kit, place);
}

/** Steps, their cheek blocks, the raised lawn and the paved approach. Heights still from the wall's foot. */
function grounds(kit, place) {
  const B = -TB, NV = 18.2, xs = [];
  // the upper flight between the cheeks: seven risers, 1.06 down to 0
  const flight = (u, y, n, rise, going, half, m = STEP) => { // from (u, y) down and out; returns the foot
    const H = typeof half === 'function' ? half : () => half;
    for (let i = 0; i < n; i++) {
      const h = H(i), y1 = y - i * rise, a = u - i * going;
      kit.quad([a, h, y1 - rise], [a, -h, y1 - rise], [a, -h, y1 - 0.04], [a, h, y1 - 0.04], m);
      kit.quad([a - 0.03, h, y1 - 0.04], [a - 0.03, -h, y1 - 0.04], [a - 0.03, -h, y1], [a - 0.03, h, y1], m);
      kit.quad([a, h, y1 - 0.04], [a, -h, y1 - 0.04], [a - 0.03, -h, y1 - 0.04], [a - 0.03, h, y1 - 0.04], m);
      if (i < n - 1 || true) kit.quad([a - 0.03, h, y1], [a - 0.03, -h, y1], [a + (i ? going : 0.9), -H(Math.max(0, i - 1)), y1], [a + (i ? going : 0.9), H(Math.max(0, i - 1)), y1], TREAD);
    }
  };
  flight(-4.95, 1.06, 7, 0.1514, 0.35, 13.1);
  kit.quad([-4.95, 13.1, 1.06], [-4.95, -13.1, 1.06], [PU, -13.1, 1.06], [PU, 13.1, 1.06], TREAD);
  // platform at 0, then four wide steps turning the corners of the cheeks
  kit.flat([[-8.35, -14.7], [-4.6, -14.7], [-4.6, 14.7], [-8.35, 14.7]], 0, TREAD);
  for (let i = 0; i < 4; i++) {
    const y1 = -i * 0.15, k = i * 0.35, ring = [[-8.35 - k, -14.7 - k], [-7.3, -14.7 - k], [-7.3, 14.7 + k], [-8.35 - k, 14.7 + k]];
    kit.prism(ring, y1 - 0.15, y1 - 0.04, STEP, { top: null });
    const lip = [[-8.38 - k, -14.73 - k], [-7.3, -14.73 - k], [-7.3, 14.73 + k], [-8.38 - k, 14.73 + k]];
    if (i) kit.prism(lip, y1 - 0.04, y1, STEP, { top: TREAD }); else kit.prism(lip, y1 - 0.04, y1 - 0.001, STEP, { top: null });
  }
  // landing, and the low wall that holds the lawn behind it
  kit.flat([[-14.6, -NV], [-7.3, -NV], [-7.3, NV], [-14.6, NV]], -0.6, TREAD);
  const F3 = [0, 1, 2];
  for (const i of F3) { const y1 = -0.6 - i * 0.1667, a = -14.6 - i * 0.35, h = NV; kit.quad([a, h, y1 - 0.167], [a, -h, y1 - 0.167], [a, -h, y1 - 0.04], [a, h, y1 - 0.04], STEP); kit.box(a - 0.015 + 0.17, 0, 0.37, 2 * h, y1 - 0.04, y1, STEP, { top: TREAD, bottom: STEP }); }
  for (const sd of [1, -1]) {
    for (const i of [1, 2]) { const a = -14.6 - i * 0.35, y = -0.6 - i * 0.1667; kit.quad([a, sd * NV, -1.1], [-14.6, sd * NV, -1.1], [-14.6, sd * NV, y], [a, sd * NV, y], STEP); }
    kit.box(-7.35, sd * (14.7 + (NV - 14.7) / 2 + 0.15), 0.35, NV - 14.7 + 0.3, -1.1, -0.1, LSN);
    // the cheek blocks, still without their lamp pedestals
    kit.box(-6.05, sd * 13.85, 4.2, 1.5, -1.1, 0.98, LSN); kit.box(-6.05, sd * 13.85, 4.32, 1.62, 0.98, 1.13, TRIM, { bottom: TRIM });
    for (const v of [8.1]) { kit.box(-5.35, sd * v, 2.3, 1.5, -0.2, 0.98, LSN); kit.box(-5.35, sd * v, 2.42, 1.62, 0.98, 1.13, TRIM, { bottom: TRIM }); }
    // kerb falling beside the landing
    const k = [[-7.3, -0.1], [-11, -0.45], [-15.4, -0.95]], v0 = sd * NV, v1 = sd * (NV + 0.3);
    for (let i = 0; i < 2; i++) { const [[a, ya], [b, yb]] = [k[i], k[i + 1]]; kit.quad([b, v1, yb], [a, v1, ya], [a, v0, ya], [b, v0, yb], TRIM); kit.quad([b, v0, -1.1], [a, v0, -1.1], [a, v0, ya], [b, v0, yb], LSN); kit.quad([a, v1, -1.1], [b, v1, -1.1], [b, v1, yb], [a, v1, ya], LSN); }
    kit.quad([-15.4, v0, -1.1], [-15.4, v1, -1.1], [-15.4, v1, -0.95], [-15.4, v0, -0.95], LSN);
  }
  if (place.grounds === false) return;
  // lawn: level at the walls, falling to the walk in front and to the railway side behind
  const FLAT = -G + 0.045, lift = (u, v) => {
    const dx = Math.max(B - u, 0, u - (D + TB)), dy = Math.max(Math.abs(v) - (HG + TB), 0), d = Math.hypot(dx, dy);
    const along = Math.max(0, Math.min(1, (u - 2) / 50)), b = -0.06 - 0.5 * along, t = Math.max(0, Math.min(1, (d - 1.5) / (u > D ? 6.3 : 13.4))), s = t * t * (3 - 2 * t) * 0.5 + t * 0.5;
    return b + (FLAT - b) * s;
  };
  const cell = (us, vs, sd) => { for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < vs.length - 1; j++) {
    const P = (a, b) => [a, sd * b, lift(a, b)], p = [P(us[i], vs[j]), P(us[i + 1], vs[j]), P(us[i + 1], vs[j + 1]), P(us[i], vs[j + 1])];
    kit.quad(...(sd > 0 ? p : p.reverse()), LAWN);
  } };
  const C = -B, hv = HG + TB, grid = kit.light ? 3 : 1;
  const pick = (a) => a.filter((_, i) => i === 0 || i === a.length - 1 || i % grid === 0);
  const du = [-28.5, -22, -18, -15.45, -13, -11, -9, -7.35, -5, -3.2, -1.9, B + 0.02];
  const out = [hv - 0.02, hv + 1.5, hv + 3, hv + 5, hv + 7, hv + 9, hv + 11, hv + 13, hv + 15.5];
  for (const sd of [1, -1]) {
    cell(pick(du.slice(3)), [NV + 0.3, 22, 30, 40, hv - 0.02], sd);                  // before the wing
    cell([-7.2, -5, -2.5, B + 0.02], [PV + TB - 0.02, NV + 0.3], sd);              // between the cheek and the wing
    cell(pick([...du.slice(0, -1), B + 0.02]), pick(out), sd);                      // the corner
    cell([B + 0.02, 10, 20, 30, 36, 41, 46, 51, D + TB - 0.02], pick(out), sd);      // the side
    cell(pick([D + TB - 0.02, 54.6, 56.5, 58.5, 60.5]), pick(out), sd);            // the far corner
    cell(pick([D + TB - 0.02, 54.6, 56.5, 58.5, 60.5]), [0, 20, hv - 0.02], sd);     // behind
    if (sd < 0) kit.quad([-28.5, -94, FLAT], [60.5, -94, FLAT], [60.5, -hv - 15.5, FLAT], [-28.5, -hv - 15.5, FLAT], LAWN); // the open park to the south, out of both pictures
    // the level lawn, its edge curving out from the steps to the avenue's walk
    const e = range(kit.light ? 5 : 11, (i) => { const t = i / (kit.light ? 4 : 10); return [-15.45 - 13.05 * t, NV + 0.3 + 13.5 * Math.sin(t * Math.PI / 2) ** 1.6]; });
    for (let i = 0; i < e.length - 1; i++) { const p = [[e[i][0], sd * e[i][1], FLAT], [e[i][0], sd * hv, FLAT], [e[i + 1][0], sd * hv, FLAT], [e[i + 1][0], sd * e[i + 1][1], FLAT]]; kit.quad(...(sd > 0 ? p : p.reverse()), LAWN); kit.quad([e[i][0], sd * e[i][1], -1.1], [e[i + 1][0], sd * e[i + 1][1], -1.1], [e[i + 1][0], sd * e[i + 1][1], FLAT + 0.03], [e[i][0], sd * e[i][1], FLAT + 0.03], WALK); }
    for (let i = 0; i < e.length - 1; i++) { const p = [[e[i][0], 0, -G + 0.02], [e[i][0], sd * e[i][1], -G + 0.02], [e[i + 1][0], sd * e[i + 1][1], -G + 0.02], [e[i + 1][0], 0, -G + 0.02]]; kit.quad(...(sd > 0 ? p : p.reverse()), WALK); }
  }
}
