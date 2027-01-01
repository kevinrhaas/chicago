/**
 * river-front-1871.js — T-3947: the 1871 docks and the goods and gear on them.
 *
 * The pre-fire views of the river (Carbutt's "188. Chicago River from Rush Street Bridge",
 * Art Institute of Chicago 198675; Copelin & Melander's "71. Chicago River, North from Randolph
 * St.", LOC LC-DIG-stereo-1s12616; Carbutt's "53. Clark Street Bridge", LOC LC-DIG-stereo-1s47906;
 * Whitefield's 1861 "View of Rush St. Bridge", LOC LC-DIG-pga-08309; Ruger's 1868 panorama) show
 * the docks as working ground: a timber crib face down to the water with a capping log, snubbing
 * posts along its edge and fender piles against it, derricks, and freight, lumber and barrels
 * piled on the docks and the yards behind them, drays standing among them. This module draws:
 *
 *  * DOCKS. Each quay bay (doc.walk_decks kind `quay`) has a crib or an open pile front
 *    under its capping timber, with snubbing posts along its edge.
 *  * GOODS AND GEAR, from data/context/1871/river_front_1871.json (tools/build_river_front_1871.py):
 *    derricks on the docks, freight piled on the quay decks (crates, barrels, sacks, bales), goods
 *    on South Water Street's walks, and in the dock yards behind the quays more freight, lumber
 *    piles, rows of barrels and drays standing with their shafts down.
 *
 * The goods burn: each quay's (or front's) goods are one `detail` range for city-fire.js, on a
 * record of their own at the goods' place, so the fire chars them and brings them down to a heap
 * when it reaches them, and leaves them be where it never came. The crib faces, posts and piles are
 * drawn as the quay decks are and do not burn with the goods.
 *
 * What is ours (L-1871-river-front-3947): the posts' and piles' spacing, every derrick, pile and
 * dray, their kinds, sizes and places. No firm, vessel or cargo is identified.
 *
 * COST. Merged per 250 m cell, one draw a cell per material; shown within a reach that depends on
 * the detail level and never from high in the air, as the detailed fronts are.
 */
import * as THREE from 'three';
import { onesAttribute } from './shared-ones.js';
import { spokedWheelGeometry, weather } from './weathering.js';
import { WATER_Y } from './terrain.js';
import { compactStreams } from './compact-streams.js';

// 2026-12-01: unit normals as Int8 x 4 (compact-streams.js), as city-fronts.js does.
const { compactNormals } = compactStreams(THREE);

const CELL_M = 250;
const SHOW_M = { full: 760, balanced: 560, light: 340 };
/**
 * The 1871 smooth sweep, third round (2026-12-24, the owner: "anything that's supposed to be rounded
 * and is faceted blocky, please improve the fidelity of it"): the docks' round and soft things at
 * three levels on Full and Balanced. `far` is what the merged cells draw out to SHOW_M, plain, its
 * facets about a pixel past the ring; `mid` and `close` are drawn again round the eye alone, out to
 * NEAR_M metres, nearest first and within NEAR_CAP triangles (nearLevel, below). The snubbing posts
 * and fender piles have one near level. Light (a phone's) has no near level and draws what it drew.
 */
const SIDES = Object.freeze({
  far: Object.freeze({ caskSides: 6, rimSides: 8, sparSides: 6, sack: 'pillow' }),
  mid: Object.freeze({ caskSides: 12, rimSides: 14, sparSides: 10, sack: 'loaf' }),
  close: Object.freeze({ caskSides: 16, rimSides: 28, sparSides: 16, sack: 'full', close: true }),
});
const DOCK_SIDES = Object.freeze({ far: 5, near: 12 });
export const NEAR_M = Object.freeze({
  full: Object.freeze({ close: 14, mid: 36, dock: 34 }),
  balanced: Object.freeze({ close: 8, mid: 22, dock: 24 }),
});
export const NEAR_CAP = Object.freeze({ full: 26000, balanced: 13000 });

// The palette is written as display (sRGB) values, as one reads them off a photograph; a vertex
// colour is linear, so each is converted once here (lin below) or the docks render washed out.
const lin = (v) => (Array.isArray(v) ? v.map(lin) : v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const C = lin_({
  crib: [0.3, 0.24, 0.18], cribSeam: [0.17, 0.14, 0.11], cap: [0.36, 0.29, 0.21], post: [0.24, 0.19, 0.14],
  pile: [0.26, 0.21, 0.16],
  mast: [0.33, 0.26, 0.18], iron: [0.16, 0.15, 0.15], rope: [0.36, 0.31, 0.24], sill: [0.28, 0.22, 0.16],
  crate: [[0.62, 0.5, 0.34], [0.55, 0.43, 0.29], [0.68, 0.57, 0.4]], crateEdge: [0.38, 0.3, 0.21],
  // T-4145: oak casks a shade lighter, so a stack reads as casks and not as a dark lump at dusk
  barrel: [[0.46, 0.35, 0.23], [0.4, 0.3, 0.2], [0.52, 0.4, 0.27]], hoop: [0.2, 0.18, 0.16],
  sack: [[0.72, 0.66, 0.52], [0.66, 0.6, 0.46], [0.78, 0.72, 0.58]],
  bale: [[0.74, 0.7, 0.6], [0.63, 0.58, 0.46]], baleBand: [0.25, 0.22, 0.2],
  basket: [[0.6, 0.48, 0.28], [0.54, 0.43, 0.25]],
  lumber: [0.66, 0.54, 0.37], lumberDark: [0.3, 0.24, 0.17], lumberCap: [0.42, 0.4, 0.36],
  wagon: [0.36, 0.27, 0.18], wagonSide: [0.42, 0.33, 0.22], wheel: [0.22, 0.17, 0.12], tilt: [0.82, 0.79, 0.7],
});
function lin_(o) { return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, lin(v)])); }

function rnd(seed) {
  let h = (Number(seed) >>> 0) || 1;
  return () => { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return h / 4294967296; };
}

/** T-4025: the goods' surface patterns (the goods material's shader draws them from `aGoods`). */
const PAT = Object.freeze({ none: 0, crate: 1, barrel: 2, sack: 3, bale: 4, lumber: 5, lumberEnd: 6, head: 7, basket: 8 });

class Buf {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; this.g = []; this.kind = 0; this.endKind = null; }
  get vertices() { return this.p.length / 3; }
  quad(a, b, c, d, nrm, col, kind = this.kind) {
    const v = this.vertices;
    for (const q of [a, b, c, d]) { this.p.push(q[0], q[1], q[2]); this.n.push(nrm[0], nrm[1], nrm[2]); this.c.push(col[0], col[1], col[2]); }
    // T-4025: the face's own metres (a to b along it, b to c up it) and its size, for the pattern
    const W = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), H = Math.min(15.9, Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]));
    const k = kind * 16 + H;
    this.g.push(0, 0, W, k, W, 0, W, k, W, H, W, k, 0, H, W, k);
    // wind counter-clockwise seen from the normal's side
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (cr[0] * nrm[0] + cr[1] * nrm[1] + cr[2] * nrm[2] >= 0) this.i.push(v, v + 1, v + 2, v, v + 2, v + 3);
    else this.i.push(v, v + 2, v + 1, v, v + 3, v + 2);
  }
  tri(a, b, c, nrm, col) {
    const v = this.vertices;
    for (const q of [a, b, c]) { this.p.push(q[0], q[1], q[2]); this.n.push(nrm[0], nrm[1], nrm[2]); this.c.push(col[0], col[1], col[2]); }
    const k = this.kind === PAT.barrel ? PAT.head * 16 : 0;
    // a flat face's own plane: the ground plane on a top, along and up a head that stands on edge
    const up = Math.abs(nrm[1]) > 0.5, tx = -nrm[2], tz = nrm[0];
    const G = (q) => (up ? [q[0], q[2]] : [q[0] * tx + q[2] * tz, q[1]]);
    this.g.push(...G(a), 1, k, ...G(b), 1, k, ...G(c), 1, k);
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (cr[0] * nrm[0] + cr[1] * nrm[1] + cr[2] * nrm[2] >= 0) this.i.push(v, v + 1, v + 2); else this.i.push(v, v + 2, v + 1);
  }
  /** A box in a frame: o its foot's centre (world x, y, z), u the unit along its width (xz),
   *  s the unit outward (xz); w along u, d along s, h up. `skipBack` leaves out the face on -s. */
  box(o, u, s, w, h, d, col, skipBack = true, top = col) {
    const P = (a, y, b) => [o[0] + u[0] * a + s[0] * b, o[1] + y, o[2] + u[1] * a + s[1] * b];
    const x = w / 2, z = d / 2;
    const up = [0, 1, 0], out = [s[0], 0, s[1]], back = [-s[0], 0, -s[1]], rt = [u[0], 0, u[1]], lt = [-u[0], 0, -u[1]];
    const ends = this.endKind ?? this.kind;
    // the top of a piece is flagged (kind + 8): its pattern takes no tier courses
    this.quad(P(-x, h, -z), P(x, h, -z), P(x, h, z), P(-x, h, z), up, top, this.kind ? this.kind + 8 : 0);
    this.quad(P(-x, 0, z), P(x, 0, z), P(x, h, z), P(-x, h, z), out, col);
    this.quad(P(x, 0, -z), P(x, 0, z), P(x, h, z), P(x, h, -z), rt, col, ends);
    this.quad(P(-x, 0, -z), P(-x, 0, z), P(-x, h, z), P(-x, h, -z), lt, col, ends);
    if (!skipBack) this.quad(P(-x, 0, -z), P(x, 0, -z), P(x, h, -z), P(-x, h, -z), back, col);
  }
  /** A flat panel on a wall: centre (a along u, y up) on the plane o + s * off. */
  panel(o, u, s, a, y0, w, h, off, col) {
    const P = (aa, y) => [o[0] + u[0] * aa + s[0] * off, o[1] + y, o[2] + u[1] * aa + s[1] * off];
    this.quad(P(a - w / 2, y0), P(a + w / 2, y0), P(a + w / 2, y0 + h), P(a - w / 2, y0 + h), [s[0], 0, s[1]], col);
  }
  /** A square timber between two points, t thick (its four long faces). */
  beam(a, b, t, col) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 1;
    const f = [d[0] / L, d[1] / L, d[2] / L];
    let u = [f[2], 0, -f[0]];
    const ul = Math.hypot(u[0], u[2]);
    u = ul > 1e-3 ? [u[0] / ul, 0, u[2] / ul] : [1, 0, 0];
    const v = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]];
    const h = t / 2;
    const at = (p, su, sv) => [p[0] + (u[0] * su + v[0] * sv) * h, p[1] + (u[1] * su + v[1] * sv) * h, p[2] + (u[2] * su + v[2] * sv) * h];
    const neg = (w) => w.map((x) => -x);
    for (const [c0, c1, n] of [[[1, -1], [1, 1], u], [[-1, -1], [-1, 1], neg(u)], [[-1, 1], [1, 1], v], [[-1, -1], [1, -1], neg(v)]]) {
      this.quad(at(a, ...c0), at(b, ...c0), at(b, ...c1), at(a, ...c1), n, col);
    }
  }
  /** An upright n-sided drum: foot centre o, radius r, height h (barrels, posts). */
  drum(o, r, h, sides, col, top = col) {
    const ring = [];
    for (let k = 0; k < sides; k++) { const a = (k / sides) * Math.PI * 2; ring.push([Math.cos(a), Math.sin(a)]); }
    for (let k = 0; k < sides; k++) {
      const [c0, s0] = ring[k], [c1, s1] = ring[(k + 1) % sides];
      const nm = [(c0 + c1) / 2, 0, (s0 + s1) / 2];
      this.quad([o[0] + c0 * r, o[1], o[2] + s0 * r], [o[0] + c1 * r, o[1], o[2] + s1 * r], [o[0] + c1 * r, o[1] + h, o[2] + s1 * r], [o[0] + c0 * r, o[1] + h, o[2] + s0 * r], nm, col);
    }
    for (let k = 1; k < sides - 1; k++) {
      const P = (j) => [o[0] + ring[j][0] * r, o[1] + h, o[2] + ring[j][1] * r];
      this.tri(P(0), P(k), P(k + 1), [0, 1, 0], top);
    }
  }
  /**
   * The 1871 smooth sweep, second round (2026-12-24, the owner: "anything that's supposed to be
   * rounded and is faceted blocky"): the docks' round timbers and soft goods were boxes. An upright
   * round timber (a snubbing post, a fender pile, a winch's drum): foot centre o, radius r, height
   * h, `sides` round it, shaded round, its sawn top flat. Its side normals are level.
   */
  round(o, r, h, sides, col, top = col) {
    const v0 = this.vertices;
    for (let j = 0; j < 2; j++) for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      this.p.push(o[0] + ca * r, o[1] + j * h, o[2] + sa * r); this.n.push(ca, 0, sa); this.c.push(col[0], col[1], col[2]);
      this.g.push(0, 0, 1, 0);
    }
    for (let k = 0; k < sides; k++) { const a = v0 + k, b = v0 + (k + 1) % sides; this.i.push(a, a + sides, b + sides, a, b + sides, b); }
    const was = this.kind; this.kind = 0;
    const P = (k) => { const a = (k / sides) * Math.PI * 2; return [o[0] + Math.cos(a) * r, o[1] + h, o[2] + Math.sin(a) * r]; };
    for (let k = 1; k < sides - 1; k++) this.tri(P(0), P(k), P(k + 1), [0, 1, 0], top);
    this.kind = was;
  }
  /** A round spar from a to b (a derrick's mast or boom), radius ra at a and rb at b, shaded round. */
  spar(a, b, ra, rb, sides, col) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 1, A = d.map((x) => x / L);
    const ref = Math.abs(A[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let U = [A[1] * ref[2] - A[2] * ref[1], A[2] * ref[0] - A[0] * ref[2], A[0] * ref[1] - A[1] * ref[0]];
    const ul = Math.hypot(...U); U = U.map((x) => x / ul);
    const V = [A[1] * U[2] - A[2] * U[1], A[2] * U[0] - A[0] * U[2], A[0] * U[1] - A[1] * U[0]];
    const v0 = this.vertices;
    for (const [q, r] of [[a, ra], [b, rb]]) for (let k = 0; k < sides; k++) {
      const t = (k / sides) * Math.PI * 2, ct = Math.cos(t), st = Math.sin(t);
      const rd = [U[0] * ct + V[0] * st, U[1] * ct + V[1] * st, U[2] * ct + V[2] * st];
      this.p.push(q[0] + rd[0] * r, q[1] + rd[1] * r, q[2] + rd[2] * r); this.n.push(rd[0], rd[1], rd[2]); this.c.push(col[0], col[1], col[2]);
      this.g.push(0, 0, 1, 0);
    }
    for (let k = 0; k < sides; k++) { const i = v0 + k, j = v0 + (k + 1) % sides; this.i.push(i, j, j + sides, i, j + sides, i + sides); }
  }
  /**
   * A soft or round piece, shaded round: its points, its faces (threes of points, wound either way:
   * each is turned to look away from `inside`, a point within the piece), and G(q) the goods
   * pattern's [along, up, width, kind * 16 + height] at point q.
   */
  soft(pts, faces, { inside, col, G = null }) {
    const v0 = this.vertices, nrm = pts.map(() => [0, 0, 0]);
    for (let f = 0; f < faces.length; f += 3) {
      const a = faces[f], b = faces[f + 1], c = faces[f + 2], A = pts[a], B = pts[b], C = pts[c];
      const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
      let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const m = [(A[0] + B[0] + C[0]) / 3 - inside[0], (A[1] + B[1] + C[1]) / 3 - inside[1], (A[2] + B[2] + C[2]) / 3 - inside[2]];
      if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) { n = n.map((x) => -x); this.i.push(v0 + a, v0 + c, v0 + b); } else this.i.push(v0 + a, v0 + b, v0 + c);
      for (const q of [a, b, c]) { nrm[q][0] += n[0]; nrm[q][1] += n[1]; nrm[q][2] += n[2]; }
    }
    pts.forEach((pt, q) => {
      const n = nrm[q], l = Math.hypot(...n) || 1;
      this.p.push(pt[0], pt[1], pt[2]); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.c.push(col[0], col[1], col[2]);
      const g = G ? G(q) : [0, 0, 1, 0];
      this.g.push(g[0], g[1], g[2], g[3]);
    });
  }
  /** A sheet of rows by cols points P(i, j) as a soft piece; `wrap` closes it round its columns. */
  sheet(rows, cols, P, { wrap = false, inside, col, G = null }) {
    const pts = [], faces = [];
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) pts.push(P(i, j));
    const span = wrap ? cols : cols - 1;
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < span; j++) {
      const a = i * cols + j, b = i * cols + (j + 1) % cols, c = a + cols, d = b + cols;
      faces.push(a, b, d, a, d, c);
    }
    this.soft(pts, faces, { inside, col, G: G ? (q) => G(Math.floor(q / cols), q % cols) : null });
  }
  /** A stuffed sack lying on its side (Full): its foot's centre o, w along u, d across s, h high;
   *  its flanks bellied, its top rounded over, its two ends drawn in to their sewn seams. 22 triangles. */
  sack(o, u, s, w, h, d, col) {
    // across (of its half depth) and up (of its height), flank to flank over the top
    const SEC = [[-0.85, 0], [-1, 0.45], [-0.6, 1], [0.6, 1], [1, 0.45], [0.85, 0]], N = SEC.length;
    const at = (a, b, y) => [o[0] + u[0] * a * w / 2 + s[0] * b * d / 2, o[1] + y * h, o[2] + u[1] * a * w / 2 + s[1] * b * d / 2];
    const pts = [], g = [], k = PAT.sack * 16 + Math.min(15.9, h);
    for (const a of [-0.78, 0.78]) SEC.forEach(([b, y], j) => { pts.push(at(a, b, y)); g.push([(a + 1) * w / 2, (j / (N - 1)) * h, w, k]); });
    // the seams: a line across each end at the sack's middle height
    for (const a of [-1, 1]) for (const b of [-0.7, 0.7]) { pts.push(at(a, b, 0.45)); g.push([(a + 1) * w / 2, (b < 0 ? 0.2 : 0.8) * h, w, k]); }
    const faces = [];
    for (let j = 0; j < N - 1; j++) faces.push(j, j + 1, N + j + 1, j, N + j + 1, N + j);
    [0, 1].forEach((e) => {
      const r = e * N, E0 = 2 * N + 2 * e, E1 = E0 + 1;
      faces.push(E0, r, r + 1, E0, r + 1, r + 2, E0, r + 2, r + 3, E0, r + 3, E1, E1, r + 3, r + 4, E1, r + 4, r + 5);
    });
    this.soft(pts, faces, { inside: [o[0], o[1] + h * 0.45, o[2]], col, G: (q) => g[q] });
  }
  /** The same sack in a box's ten triangles (Balanced): its top drawn in an eighth all round and
   *  every corner's normal turned outward, so its faces shade as a stuffed thing's do. */
  pillow(o, u, s, w, h, d, col) {
    const P = (a, y, b) => { const k = y ? 0.875 : 1; return [o[0] + u[0] * a * k + s[0] * b * k, o[1] + y, o[2] + u[1] * a * k + s[1] * b * k]; };
    const x = w / 2, z = d / 2, U = [u[0], 0, u[1]], S = [s[0], 0, s[1]];
    const face = (corners, n) => {
      const v = this.vertices;
      this.quad(...corners.map(([a, y, b]) => P(a, y, b)), n, col, n[1] > 0.5 ? this.kind + 8 : this.kind);
      corners.forEach(([a, y, b], q) => {
        const c = [Math.sign(a) * U[0] + Math.sign(b) * S[0], y ? 0.7 : -0.25, Math.sign(a) * U[2] + Math.sign(b) * S[2]];
        const m = [n[0] + 0.55 * c[0], n[1] + 0.55 * c[1], n[2] + 0.55 * c[2]], l = Math.hypot(...m);
        this.n[(v + q) * 3] = m[0] / l; this.n[(v + q) * 3 + 1] = m[1] / l; this.n[(v + q) * 3 + 2] = m[2] / l;
      });
    };
    face([[-x, h, -z], [x, h, -z], [x, h, z], [-x, h, z]], [0, 1, 0]);
    face([[-x, 0, z], [x, 0, z], [x, h, z], [-x, h, z]], S);
    face([[-x, 0, -z], [x, 0, -z], [x, h, -z], [-x, h, -z]], S.map((q) => -q));
    face([[x, 0, -z], [x, 0, z], [x, h, z], [x, h, -z]], U);
    face([[-x, 0, -z], [-x, 0, z], [-x, h, z], [-x, h, -z]], U.map((q) => -q));
  }
  /** A splint basket: round, a little wider at its rim than its foot, full to the rim. */
  basket(o, r, h, sides, col) {
    const W = 2 * Math.PI * r, k = PAT.basket * 16 + Math.min(15.9, h);
    // near the eye its side swells, and a border is rolled round its rim
    const up = this.close ? [[0, 0.8], [0.3, 0.92], [0.65, 0.99], [0.9, 1], [0.94, 1.04], [1, 1.02], [1, 0.95]] : [[0, 0.8], [1, 1]];
    this.sheet(up.length, sides + 1, (i, j) => {
      const a = (j / sides) * Math.PI * 2, R = r * up[i][1];
      return [o[0] + Math.cos(a) * R, o[1] + up[i][0] * h, o[2] + Math.sin(a) * R];
    }, { inside: [o[0], o[1] + h / 2, o[2]], col, G: (i, j) => [(j / sides) * W, up[i][0] * h, W, k] });
    const was = this.kind; this.kind = 0;
    const P = (j) => { const a = (j / sides) * Math.PI * 2; return [o[0] + Math.cos(a) * r, o[1] + h, o[2] + Math.sin(a) * r]; };
    for (let j = 1; j < sides - 1; j++) this.tri(P(0), P(j), P(j + 1), [0, 1, 0], col);
    this.kind = was;
  }
  /** A wagon's tilt: canvas over bows, its sides upright to the bows' spring and arched over; its
   *  foot's centre o, w across u, d along s, h to the crown; closed at both ends. */
  tilt(o, u, s, w, h, d, col) {
    const SEC = [[-1, 0], [-1, 0.45], [-0.87, 0.72], [-0.5, 0.93], [0, 1], [0.5, 0.93], [0.87, 0.72], [1, 0.45], [1, 0]];
    // near the eye the same arch on fourteen chords
    if (this.close) SEC.splice(1, 7, ...Array.from({ length: 15 }, (_, k) => { const t = Math.PI * (1 - k / 14); return [Math.cos(t), 0.45 + 0.55 * Math.sin(t)]; }));
    const at = (j, b) => [o[0] + u[0] * SEC[j][0] * w / 2 + s[0] * b, o[1] + SEC[j][1] * h, o[2] + u[1] * SEC[j][0] * w / 2 + s[1] * b];
    this.sheet(2, SEC.length, (i, j) => at(j, (i ? 1 : -1) * d / 2), { inside: [o[0], o[1] + h * 0.4, o[2]], col });
    const was = this.kind; this.kind = 0;
    for (const e of [-1, 1]) for (let j = 1; j < SEC.length - 1; j++) this.tri(at(0, e * d / 2), at(j, e * d / 2), at(j + 1, e * d / 2), [s[0] * e, 0, s[1] * e], col);
    this.kind = was;
  }
  /**
   * T-4145 (Kevin's walk, 2026-12-11: "barrels are octagons"): a cask, its staves bellied out to the
   * bilge and drawn in to the heads, smooth-shaded so it reads round. o is its foot's centre (an
   * upright cask) or its centre (one on its side, `axis` horizontal); `sides` round it and `segs`
   * along it (2: head, bilge, head; 1: a plain drum for the light tier). The staves and hoops are the
   * goods shader's (PAT.barrel), laid continuously round it; its heads are PAT.head. `heads` 1 draws
   * the far end's (+axis) head only, 2 both.
   */
  cask(o, axis, r, len, sides, segs, col, heads = 1) {
    const A = axis, ref = Math.abs(A[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let U = [A[1] * ref[2] - A[2] * ref[1], A[2] * ref[0] - A[0] * ref[2], A[0] * ref[1] - A[1] * ref[0]];
    const ul = Math.hypot(...U); U = U.map((x) => x / ul);
    const V = [A[1] * U[2] - A[2] * U[1], A[2] * U[0] - A[0] * U[2], A[0] * U[1] - A[1] * U[0]];
    const base = A[1] > 0.9 ? o : [o[0] - A[0] * len / 2, o[1] - A[1] * len / 2, o[2] - A[2] * len / 2];
    const kH = segs > 1 ? 0.86 : 1;
    const rad = (v) => r * (kH + (1 - kH) * Math.sin(Math.PI * v));
    const slope = (v) => (r * (1 - kH) * Math.PI * Math.cos(Math.PI * v)) / len;
    const H = Math.min(15.9, len), W = 2 * Math.PI * r, g = PAT.barrel * 16 + H;
    const v0 = this.vertices;
    for (let j = 0; j <= segs; j++) {
      const v = j / segs, R = rad(v), sl = slope(v), nl = Math.hypot(1, sl);
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        const rd = [U[0] * ca + V[0] * sa, U[1] * ca + V[1] * sa, U[2] * ca + V[2] * sa];
        this.p.push(base[0] + A[0] * v * len + rd[0] * R, base[1] + A[1] * v * len + rd[1] * R, base[2] + A[2] * v * len + rd[2] * R);
        this.n.push((rd[0] - A[0] * sl) / nl, (rd[1] - A[1] * sl) / nl, (rd[2] - A[2] * sl) / nl);
        this.c.push(col[0], col[1], col[2]);
        this.g.push((k / sides) * W, v * len, W, g);
      }
    }
    const w = sides + 1;
    for (let j = 0; j < segs; j++) for (let k = 0; k < sides; k++) {
      const a = v0 + j * w + k, b = a + 1, c = a + w, d = c + 1;
      // counter-clockwise seen from outside: around +A by (U, V), up the axis
      this.i.push(a, b, d, a, d, c);
    }
    if (this.close) {
      for (const end of heads > 1 ? [0, 1] : [1]) {
        const at = 3 * (v0 + end * segs * w), rim = Array.from({ length: sides }, (_, k) => this.p.slice(at + 3 * k, at + 3 * k + 3));
        this.flip = !end;
        this.head(rim, [0, 1, 2].map((k) => base[k] + A[k] * end * len), end ? A : A.map((x) => -x), col);
      }
      // the iron hoops stand off the staves, over the ones the shader draws (PAT.barrel)
      for (const v of [0.09, 0.26, 0.74, 0.91]) {
        const q = [v - 0.024, v + 0.024].map((t) => base.map((x, k) => x + A[k] * t * len));
        this.spar(q[0], q[1], rad(v - 0.024) + 0.006, rad(v + 0.024) + 0.006, sides, C.hoop);
      }
      return;
    }
    const was = this.kind;
    this.kind = PAT.barrel;
    for (const end of heads > 1 ? [0, 1] : [1]) {
      // T-4479. Use the same rim as the staves. Smaller recessed
      // heads left an open seam showing daylight through both ends.
      const nrm = end ? A : A.map((x) => -x);
      const start = 3 * (v0 + end * segs * w);
      const P = (k) => this.p.slice(start + 3 * k, start + 3 * (k + 1));
      for (let k = 1; k < sides - 1; k++) this.tri(P(0), P(k), P(k + 1), nrm, col);
    }
    this.kind = was;
  }
  /** A wheel or a barrel on its side: centre c, axis unit (xz) ax, radius r, width w. */
  disc(c, ax, r, w, sides, col, rim = false) {
    const side = [-ax[1], ax[0]];
    const ring = [];
    for (let k = 0; k < sides; k++) { const a = (k / sides) * Math.PI * 2; ring.push([Math.cos(a), Math.sin(a)]); }
    const P = (k, sgn) => [c[0] + side[0] * ring[k][0] * r + ax[0] * w / 2 * sgn, c[1] + ring[k][1] * r, c[2] + side[1] * ring[k][0] * r + ax[1] * w / 2 * sgn];
    if (rim) for (let k = 0; k < sides; k++) {
      const j = (k + 1) % sides, cm = (ring[k][0] + ring[j][0]) / 2, sm = (ring[k][1] + ring[j][1]) / 2;
      this.quad(P(k, -1), P(j, -1), P(j, 1), P(k, 1), [side[0] * cm, sm, side[1] * cm], col);
    }
    for (const sgn of [-1, 1]) for (let k = 1; k < sides - 1; k++) this.tri(P(0, sgn), P(k, sgn), P(k + 1, sgn), [ax[0] * sgn, 0, ax[1] * sgn], col);
  }
  /** A spoked wheel (the owner, 2026-12-04: "machines with block wheels"): centre c, axle along
   *  ax (xz unit), radius r, tread w; the rim's two faces and its tread over `seg` sides, `spokes`
   *  flat spokes and the hub's faces. About 76 triangles at seg 8. */
  spoked(c, ax, r, w, seg, spokes, col) {
    const A = [ax[0], 0, ax[1]], U = [-ax[1], 0, ax[0]], h = w / 2, ri = r * 0.84, rh = r * 0.17;
    const P = (rad, t, off) => [c[0] + U[0] * Math.cos(t) * rad + A[0] * off, c[1] + Math.sin(t) * rad, c[2] + U[2] * Math.cos(t) * rad + A[2] * off];
    const nA = [-A[0], 0, -A[2]];
    for (let k = 0; k < seg; k++) {
      const t0 = (k / seg) * Math.PI * 2, t1 = ((k + 1) / seg) * Math.PI * 2, tm = (t0 + t1) / 2;
      this.quad(P(ri, t0, h), P(r, t0, h), P(r, t1, h), P(ri, t1, h), A, col);
      this.quad(P(ri, t0, -h), P(r, t0, -h), P(r, t1, -h), P(ri, t1, -h), nA, col);
      this.quad(P(r, t0, -h), P(r, t1, -h), P(r, t1, h), P(r, t0, h), [U[0] * Math.cos(tm), Math.sin(tm), U[2] * Math.cos(tm)], col);
    }
    const sw = Math.max(0.025, r * 0.07);
    for (let k = 0; k < spokes; k++) {
      const t = (k / spokes) * Math.PI * 2 + Math.PI / spokes, dt = sw / (2 * r);
      for (const [off, n] of [[h * 0.3, A], [-h * 0.3, nA]]) {
        const Q = (rad, s) => P(rad, t + s * dt * (r / Math.max(rad, 1e-3)), off);
        this.quad(Q(rh, -1), Q(ri, -1), Q(ri, 1), Q(rh, 1), n, col);
      }
    }
    for (const [off, n] of [[h * 0.8, A], [-h * 0.8, nA]]) this.quad(P(rh, 0, off), P(rh, Math.PI / 2, off), P(rh, Math.PI, off), P(rh, Math.PI * 1.5, off), n, col);
  }
  /** A round bar with flat ends from a to b (a winch's drum, a tackle block), shaded round. */
  puck(a, b, r, sides, col) {
    this.spar(a, b, r, r, sides, col);
    const start = this.p.length - sides * 6, L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
    const was = this.kind; this.kind = 0;
    for (const e of [0, 1]) {
      const n = [0, 1, 2].map((q) => (e ? 1 : -1) * (b[q] - a[q]) / L);
      const P = (k) => { const at = start + (e * sides + k) * 3; return this.p.slice(at, at + 3); };
      for (let k = 1; k < sides - 1; k++) this.tri(P(0), P(k), P(k + 1), n, col);
    }
    this.kind = was;
  }
  /** A near snubbing post or pile over its plain far one: `round`, outside its corners and a little
   *  over its head, its sawn edge worn off. */
  worn(o, r, h, sides, col, top) {
    const R = r / Math.cos(Math.PI / sides) + 0.002, H = h + 0.005, k = 0.011;
    this.sheet(3, sides, (i, j) => {
      const a = (j / sides) * Math.PI * 2, q = R - (i === 2 ? k : 0);
      return [o[0] + Math.cos(a) * q, o[1] + (i === 0 ? 0 : i === 1 ? H - k : H), o[2] + Math.sin(a) * q];
    }, { wrap: true, inside: [o[0], o[1] + h / 2, o[2]], col });
    const at = this.p.length - sides * 3, P = (j) => this.p.slice(at + j * 3, at + j * 3 + 3);
    const rim = Array.from({ length: sides }, (_, j) => P(j));
    for (let j = 1; j < sides - 1; j++) this.tri(rim[0], rim[j], rim[j + 1], [0, 1, 0], top);
  }
  /**
   * A stuffed thing near the eye, its foot's centre o, w along u, d across s, h high, as rings of
   * `n` points [t (its length, -1..1), its half width, its height, its middle's height] from end to
   * end, each a rounded rectangle (`square`: 1 round, less squarer). `pinch` gathers a sack's ends to
   * their seams with a tied ear at each corner. Its wrinkles come of its place, not of the seed the
   * piles are laid by.
   */
  stuffed(o, u, s, w, h, d, col, { rings, n, square, pinch = 0 }) {
    const ph = o[0] * 7.3 + o[2] * 3.1 + o[1] * 5.7, k = this.kind * 16 + Math.min(15.9, h), M = n + 1;
    const pow = (x) => Math.sign(x) * Math.abs(x) ** square, pts = [], g = [], faces = [];
    rings.forEach(([t, wide, tall, mid], i) => {
      const end = i === 0 || i === rings.length - 1;
      for (let j = 0; j < M; j++) {
        const a = -Math.PI / 2 + ((j % n) / n) * Math.PI * 2, c = pow(Math.cos(a)), y = pow(Math.sin(a));
        const wr = 1 + pinch * (0.05 * Math.sin(3 * a + ph + t * 2) * t * t + 0.06 * Math.sin(5 * a + ph * 1.7) * t ** 6);
        const ear = pinch && end && Math.abs(c) > 0.8 ? 1 : 0;
        const b = c * wide * wr * (1 + 0.12 * ear) * d / 2, al = t * w / 2 + Math.sign(t) * ear * 0.05;
        const up = Math.max(0, (mid + y * tall * (y > 0 ? 1 : wr) / 2) * h);
        pts.push([o[0] + u[0] * al + s[0] * b, o[1] + up, o[2] + u[1] * al + s[1] * b]);
        g.push([(t + 1) * w / 2, (j / n) * h, w, k]);
      }
    });
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * M + j, c = a + M; faces.push(a, a + 1, c + 1, a, c + 1, c); }
    const inside = [o[0], o[1] + h * 0.45, o[2]];
    this.soft(pts, faces, { inside, col, G: (q) => g[q] });
    for (const e of [0, rings.length - 1]) {
      const sg = e ? 1 : -1;
      for (let j = 1; j < n - 1; j++) this.tri(pts[e * M], pts[e * M + j], pts[e * M + j + 1], [u[0] * sg, 0, u[1] * sg], col);
    }
  }
  /** A spoked wheel near the eye: weathering.js's, its tread, felloes and hub lit round. */
  wheel(c, ax, r, w, seg, spokes, col) {
    const g = spokedWheelGeometry(r, w, { spokes, seg, rim: 0.16, hub: 0.17, hubSides: 12 }), P = g.attributes.position, N = g.attributes.normal;
    const v0 = this.vertices;
    const put = (A, i, at) => [at[0] + ax[0] * A.getX(i) - ax[1] * A.getZ(i), at[1] + A.getY(i), at[2] + ax[1] * A.getX(i) + ax[0] * A.getZ(i)];
    for (let i = 0; i < P.count; i++) {
      this.p.push(...put(P, i, c)); this.n.push(...put(N, i, [0, 0, 0])); this.c.push(col[0], col[1], col[2]); this.g.push(0, 0, 1, 0); this.i.push(v0 + i);
    }
    g.dispose();
  }
  /** A cask's head near the eye, set in from its chime: the staves' cut ends, the chime's inner
   *  face, and the head's boards behind it. `rim` the staves' last ring, `n` the way it looks. */
  head(rim, centre, n, col) {
    const ring = (q, back) => rim.map((p) => [0, 1, 2].map((k) => centre[k] + (p[k] - centre[k]) * q - n[k] * back));
    const lip = ring(0.94, 0), deep = ring(0.93, 0.035), N = rim.length, was = this.kind;
    this.kind = 0;
    const face = (A, B, nrm, c) => {
      const v = this.vertices;
      for (const R of [A, B]) R.forEach((p, j) => { this.p.push(...p); this.n.push(...nrm(j)); this.c.push(...c); this.g.push(0, 0, 1, 0); });
      for (let j = 0; j < N; j++) { const k = (j + 1) % N; this.i.push(v + j, v + k, v + N + k, v + j, v + N + k, v + N + j); }
    };
    // around (U, V) by the +axis: wound to look out at the +axis end, turned about at the other
    if (this.flip) { rim = rim.slice().reverse(); lip.reverse(); deep.reverse(); }
    face(rim, lip, () => n, col);
    face(lip, deep, (j) => { const q = [0, 1, 2].map((k) => centre[k] - lip[j][k]), l = Math.hypot(...q) || 1; return q.map((x) => x / l); }, col.map((x) => x * 0.45));
    this.kind = PAT.barrel;
    for (let k = 1; k < N - 1; k++) this.tri(deep[0], deep[k], deep[k + 1], n, col);
    this.kind = was;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', compactNormals(this.n));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('_confidence', onesAttribute(this.vertices));
    if (this.g.some((v, i) => i % 4 === 3 && v >= 16)) g.setAttribute('aGoods', new THREE.Float32BufferAttribute(this.g, 4));
    g.setIndex(this.vertices > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

/** A compass heading (clockwise from north) as a unit in world xz (x east, z south). */
const dirOf = (deg) => { const a = deg * Math.PI / 180; return [Math.sin(a), -Math.cos(a)]; };
// a filled sack and a pressed bale as `stuffed` rings; the bale is drawn in where its two bands go round it
const SACK = Object.freeze({ n: 14, square: 0.72, pinch: 1, rings: [[-1, 0.8, 0.12, 0.4], [-0.94, 0.86, 0.36, 0.42], [-0.8, 0.94, 0.68, 0.44], [-0.5, 1, 0.92, 0.48], [0, 1, 1, 0.5],
  [0.5, 1, 0.92, 0.48], [0.8, 0.94, 0.68, 0.44], [0.94, 0.86, 0.36, 0.42], [1, 0.8, 0.12, 0.4]] });
const BALE = Object.freeze({ n: 16, square: 0.34, rings: [[-1, 0.88, 0.86, 0.48], [-0.94, 0.97, 0.96, 0.49], [-0.75, 1, 1, 0.5], [-0.52, 0.965, 0.965, 0.488], [-0.25, 1, 1, 0.5],
  [0.25, 1, 1, 0.5], [0.52, 0.965, 0.965, 0.488], [0.75, 1, 1, 0.5], [0.94, 0.97, 0.96, 0.49], [1, 0.88, 0.86, 0.48]] });
const pick = (list, r) => list[Math.floor(r() * list.length) % list.length];

/** Goods piled at (x, y, z) in a frame u (along) / s (across): crates, barrels, sacks, bales or baskets.
 *  T-4025 (the owner's survey, 2026-12-06: the docks' goods "plain light-brown cubes"): each tier is
 *  its own crate, sack or bale, laid as goods are stacked by hand (sacks crosswise course on course,
 *  barrels on end or on their sides in a rack), and the goods' shader draws their boards, battens,
 *  staves, hoops, bands and burlap (PAT). */
function goodsPile(buf, x, y, z, u, s, kind, r, size, sides) {
  let [W, D] = size;
  const was = buf.kind;
  if (kind === 'barrels') {
    const rr = 0.31, cols = Math.max(1, Math.floor(W / 0.66)), rows = Math.max(1, Math.floor(D / 0.66));
    buf.kind = PAT.barrel;
    if (!buf.light && r() < 0.35 && cols >= 2) {
      // a rack of barrels on their sides, a second tier in the hollows of the first
      // T-4479. Keep surplus space at the rack ends. Spreading the
      // barrels over W left the upper course hanging above its supports.
      // Their widest section is a regular polygon. Place its bottom on
      // the deck, then touch two opposing facets across half the pitch.
      const ax = s, pitch = 2 * rr + .02;
      const step = 2 * Math.PI / buf.caskSides;
      const bottom = rr * Math.sin(Math.round(buf.caskSides / 4) * step);
      const normal = (Math.floor(Math.acos(pitch / (4 * rr)) / step) + .5) * step;
      const rise = (2 * rr * Math.cos(step / 2) - pitch / 2 * Math.cos(normal)) / Math.sin(normal);
      for (let tier = 0; tier < 2; tier++) {
        const n = cols - tier;
        for (let i = 0; i < n; i++) {
          if (tier === 1 && r() < 0.25) continue;
          const a = (i - (n - 1) / 2) * pitch;
          const c = [x + u[0] * a, y + bottom + tier * rise, z + u[1] * a];
          buf.cask(c, [ax[0], 0, ax[1]], rr, Math.min(D, 0.86), buf.caskSides, buf.caskSegs, pick(C.barrel, r), 2);
        }
      }
    } else {
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        if (r() < 0.12) continue;
        const a = -W / 2 + (i + 0.5) * W / cols, b = -D / 2 + (j + 0.5) * D / rows;
        const tiers = r() < 0.3 && i > 0 && i < cols - 1 ? 2 : 1;
        // the light tier keeps one drum a stack (its hoops drawn by the tier, PAT), as before
        if (buf.light) { buf.cask([x + u[0] * a + s[0] * b, y, z + u[1] * a + s[1] * b], [0, 1, 0], rr, 0.86 * tiers, buf.caskSides, 1, pick(C.barrel, r)); continue; }
        for (let tier = 0; tier < tiers; tier++) {
          const o = [x + u[0] * a + s[0] * b + (r() - 0.5) * 0.05, y + tier * 0.86, z + u[1] * a + s[1] * b + (r() - 0.5) * 0.05];
          buf.cask(o, [0, 1, 0], rr, 0.86, buf.caskSides, buf.caskSegs, pick(C.barrel, r));
        }
      }
    }
    buf.kind = was;
    return;
  }
  if (kind === 'sacks' || kind === 'bales' || kind === 'baskets' || kind === 'crates') {
    const dims = { sacks: [0.85, 0.5, 0.34], bales: [1.15, 0.75, 0.72], baskets: [0.6, 0.6, 0.5], crates: [1.05, 0.8, 0.72] }[kind];
    // at most four stacks along and two across: a pile reads by its stacks' heights, not their count
    const cols = Math.min(4, Math.max(1, Math.floor(W / (dims[0] + 0.04)))), rows = Math.min(2, Math.max(1, Math.floor(D / (dims[1] + 0.04))));
    W = cols * (dims[0] + 0.04); D = rows * (dims[1] + 0.04);
    const tiersMax = { sacks: 4, bales: 2, baskets: 2, crates: 2 }[kind];   // a man's reach: goods on a dock are stacked by hand
    const palette = { sacks: C.sack, bales: C.bale, baskets: C.basket, crates: C.crate }[kind];
    buf.kind = { sacks: PAT.sack, bales: PAT.bale, baskets: PAT.basket, crates: PAT.crate }[kind];
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      // a pile that rises to its middle, as goods are stacked
      const centre = 1 - Math.max(Math.abs((i + 0.5) / cols - 0.5), Math.abs((j + 0.5) / rows - 0.5)) * 2;
      const tiers = Math.max(1, Math.round(tiersMax * (0.35 + 0.65 * centre) * (0.7 + 0.5 * r())));
      const a = -W / 2 + (i + 0.5) * W / cols + (r() - 0.5) * 0.08, b = -D / 2 + (j + 0.5) * D / rows + (r() - 0.5) * 0.08;
      const colour = pick(palette, r);
      if (buf.light) {
        // the light tier keeps one block a stack, as before; its tiers are drawn by the pattern (PAT)
        buf.box([x + u[0] * a + s[0] * b, y, z + u[1] * a + s[1] * b], u, s, dims[0], tiers * dims[2], dims[1], colour, false);
        continue;
      }
      for (let tier = 0; tier < tiers; tier++) {
        // each tier its own piece, set down a little off the one under it; sacks crosswise course on course
        const cross = kind === 'sacks' && tier % 2 === 1;
        const fu = cross ? s : u, fs = cross ? [-u[0], -u[1]] : s;
        const dw = (cross ? dims[1] * 1.6 : dims[0]) * (0.96 + r() * 0.06), dd = (cross ? dims[0] * 0.6 : dims[1]) * (0.96 + r() * 0.06);
        const h = dims[2]; // each piece supports the next one at exactly its top
        const o = [x + u[0] * a + s[0] * b + (r() - 0.5) * 0.06, y + tier * dims[2], z + u[1] * a + s[1] * b + (r() - 0.5) * 0.06];
        const tone = tier ? pick(palette, r) : colour;
        // the sweep's second round: a sack is stuffed and a basket round (Full and Balanced)
        if (kind === 'sacks') {
          if (buf.close) buf.stuffed(o, fu, fs, dw, h, dd, tone, SACK); else if (buf.sackShape === 'loaf') buf.sack(o, fu, fs, dw, h, dd, tone); else buf.pillow(o, fu, fs, dw, h, dd, tone);
        } else if (kind === 'bales' && buf.close) buf.stuffed(o, fu, fs, dw, h, dd, tone, BALE);
        else if (kind === 'baskets') buf.basket(o, Math.min(dw, dd) / 2, h, buf.caskSides, tone);
        else buf.box(o, fu, fs, dw, h, dd, tone, false);
      }
    }
    buf.kind = was;
  }
}

function lumberPile(buf, x, y, z, u, s, W, D, r, light) {
  const H = 1.6 + r() * 1.6;
  const was = buf.kind;
  buf.box([x, y, z], u, s, W * 0.92, 0.3, D * 0.9, C.lumberDark, true);
  // T-4025: the boards' edges along the pile and their sawn ends at its ends (PAT)
  buf.kind = PAT.lumber; buf.endKind = PAT.lumberEnd;
  buf.box([x, y + 0.3, z], u, s, W, H - 0.3, D, C.lumber, false);
  buf.kind = was; buf.endKind = null;
  if (!light) for (let yy = 0.9; yy < H - 0.25; yy += 0.7) buf.box([x, y + yy, z], u, s, W + 0.04, 0.05, D + 0.04, C.lumberDark, false);
  buf.box([x, y + H, z], u, s, W + 0.25, 0.1, D + 0.25, C.lumberCap, false);
}

function dray(buf, x, y, z, f, r, sides, loaded, spoked = true) {
  // a dray with its shafts down: bed on two axles, four wheels, a load on some
  const side = [-f[1], f[0]];
  const bedY = y + 0.95;
  // T-4922. Close the floor underneath, carrying the sideboards down to its
  // edge instead of building hidden walls under them. Same 46 triangles
  // for the body and running gear, including on Light.
  const at = (a, b, h) => [x + f[0] * a + side[0] * b, h, z + f[1] * a + side[1] * b];
  const along = (sg) => [sg * f[0], 0, sg * f[1]];
  const down = [0, -1, 0], top = bedY + .14;
  buf.quad(at(-1.7, -.65, top), at(1.7, -.65, top), at(1.7, .65, top), at(-1.7, .65, top), [0, 1, 0], C.wagon);
  buf.quad(at(-1.7, -.71, bedY), at(1.7, -.71, bedY), at(1.7, .71, bedY), at(-1.7, .71, bedY), down, C.wagon);
  for (const sg of [-1, 1]) {
    const a = sg * 1.7;
    buf.quad(at(a, -.65, bedY), at(a, .65, bedY), at(a, .65, top), at(a, -.65, top), along(sg), C.wagon);
    buf.box(at(0, .68 * sg, bedY), f, [side[0] * sg, side[1] * sg], 3.4, .5, .06, C.wagonSide, false);
  }
  for (const [a, rad] of [[-1.15, 0.62], [1.2, 0.52]]) {
    for (const sg of [-1, 1]) {
      const c = [x + f[0] * a + side[0] * 0.82 * sg, y + rad, z + f[1] * a + side[1] * 0.82 * sg];
      if (buf.close) buf.wheel(c, side, rad, 0.1, buf.rimSides, 8, C.wheel); else if (spoked) buf.spoked(c, side, rad, 0.1, buf.rimSides, 8, C.wheel); else buf.disc(c, side, rad, 0.1, sides, C.wheel);
    }
    // A bolster between each pair of hubs, narrower at the bed to
    // clear the wheels. The front one tapers to a ridge inside the floor.
    const foot = y + rad - .05, front = a > 0, head = bedY + (front ? .04 : 0);
    const lo = (s, t) => at(a + s * .09, t * .81, foot);
    const hi = (s, t) => at(a + (front ? 0 : s * .09), t * .64, head);
    buf.quad(lo(-1, -1), lo(-1, 1), lo(1, 1), lo(1, -1), down, C.wheel);
    for (const sg of [-1, 1]) {
      const n = along(sg);
      n[1] = front ? .09 / (head - foot) : 0;
      buf.quad(lo(sg, -1), lo(sg, 1), hi(sg, 1), hi(sg, -1), n, C.wheel);
      const end = [side[0] * sg, .17 / (head - foot), side[1] * sg];
      if (front) buf.tri(lo(-1, sg), lo(1, sg), hi(1, sg), end, C.wheel);
      else buf.quad(lo(-1, sg), lo(1, sg), hi(1, sg), hi(-1, sg), end, C.wheel);
    }
  }
  for (const sg of [-1, 1]) {
    const a0 = at(1.6, .5 * sg, bedY + .055);
    const a1 = [x + f[0] * 4.2 + side[0] * 0.42 * sg, y + 0.08, z + f[1] * 4.2 + side[1] * 0.42 * sg];
    if (buf.near) buf.spar(a0, a1, 0.04, 0.04, 8, C.wagon); else buf.beam(a0, a1, 0.08, C.wagon);
  }
  if (loaded === 'tilt') {
    // canvas over bows (the sweep's second round); the light tier keeps its box
    if (buf.light) buf.box([x, bedY + 0.5, z], side, f, 1.3, 1.0, 2.6, C.tilt, false);
    else buf.tilt([x, bedY + 0.5, z], side, f, 1.3, 1.0, 2.6, C.tilt);
  } else if (loaded) {
    goodsPile(buf, x, bedY + 0.14, z, side, f, loaded, r, [1.2, 3.0], sides);
  }
}

function derrick(buf, d, sides) {
  const x = d.e, z = -d.n, y = d.y ?? 3.32, f = dirOf(d.heading_deg ?? 0);
  const sw = (d.swing_deg ?? 0) * Math.PI / 180;
  const b = [f[0] * Math.cos(sw) - f[1] * Math.sin(sw), f[0] * Math.sin(sw) + f[1] * Math.cos(sw)];
  const side = [-f[1], f[0]], H = d.mast_m ?? 10, B = d.boom_m ?? 8;
  // sills crossed on the deck, the mast, two back stays to the sills' ends
  buf.box([x, y, z], f, side, 4.2, 0.28, 0.32, C.sill, false);
  buf.box([x, y, z], side, f, 4.2, 0.28, 0.32, C.sill, false);
  // the mast and the boom are sticks of round timber (the sweep's second round); the light tier keeps them square
  const stick = (a, b, t) => (buf.light ? buf.beam(a, b, t, C.mast) : buf.spar(a, b, t / 2, t / 2, buf.sparSides, C.mast));
  stick([x, y, z], [x, y + H, z], 0.32);
  for (const sg of [-1, 1]) buf.beam([x - f[0] * 2.0 + side[0] * 1.6 * sg, y + 0.2, z - f[1] * 2.0 + side[1] * 1.6 * sg], [x, y + H - 0.4, z], 0.16, C.mast);
  // the boom, from low on the mast out over the water, its topping lift and fall
  const foot = [x, y + 1.6, z], tip = [x + b[0] * B * 0.86, y + 1.6 + B * 0.5, z + b[1] * B * 0.86];
  stick(foot, tip, 0.24);
  const line = (a, b, t) => (buf.near ? buf.spar(a, b, t / 2, t / 2, 6, C.rope) : buf.beam(a, b, t, C.rope));
  line([x, y + H, z], tip, 0.05);
  const hang = [tip[0], y + 1.6 + B * 0.5 - Math.min(B * 0.5 + 0.8, 5.5), tip[2]];
  line(tip, hang, 0.04);
  // the fall's block: round-cheeked near the eye
  if (buf.near) buf.puck([hang[0] - side[0] * 0.09, hang[1] - 0.15, hang[2] - side[1] * 0.09], [hang[0] + side[0] * 0.09, hang[1] - 0.15, hang[2] + side[1] * 0.09], 0.15, buf.sparSides, C.iron);
  else buf.box([hang[0], hang[1] - 0.3, hang[2]], f, side, 0.26, 0.3, 0.18, C.iron, false);
  // The crab winch's drum. Light draws it on end, for cost. The third sweep round lays it across the
  // sill as a winch's drum lies, between two cheeks standing on the deck; it hung in the air.
  const wx = x - f[0] * 0.7, wz = z - f[1] * 0.7;
  if (buf.light) buf.drum([wx, y + 0.6, wz], 0.22, 0.5, sides, C.iron);
  else {
    const at = (t) => [wx + side[0] * t, y + 0.72, wz + side[1] * t];
    buf.puck(at(-0.25), at(0.25), 0.22, buf.sparSides + 2, C.iron);
    for (const sg of [-1, 1]) {
      buf.box([wx + side[0] * 0.33 * sg, y, wz + side[1] * 0.33 * sg], f, [side[0] * sg, side[1] * sg], 0.34, 0.98, 0.08, C.sill, false);
      if (buf.near) buf.puck(at(0.21 * sg), at(0.26 * sg), 0.29, buf.sparSides + 2, C.iron);
    }
  }
}

/** T-4025: the goods' boards, battens, staves, hoops, bands and burlap, drawn from `aGoods` (the
 *  face's own metres along and up it, its width, and its kind * 16 + its height). No texture. */
function patchGoods(material) {
  const prior = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prior === 'function' && prior !== THREE.Material.prototype.onBeforeCompile) prior.call(material, shader, renderer);
    shader.vertexShader = 'attribute vec4 aGoods;\nvarying vec4 vGoods;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vGoods = aGoods;');
    shader.fragmentShader = `varying vec4 vGoods;
float goodsHash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
// a line every pitch metres, hw metres either side of it, faded where it is finer than a pixel
float goodsLine(float t, float pitch, float hw) {
  float d = abs(fract(t / pitch + 0.5) - 0.5) * pitch;
  float w = fwidth(t);
  return (1.0 - smoothstep(hw, hw + w * 1.5, d)) * (1.0 - smoothstep(pitch * 0.25, pitch * 0.6, w));
}
` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  {
    float gk = floor(vGoods.w / 16.0 + 0.001);
    float gH = vGoods.w - gk * 16.0, gW = vGoods.z;
    vec2 g = vGoods.xy;
    // a piece's top takes no courses; a side's courses are its tiers (a stack drawn as one block
    // reads as its crates, sacks, bales or barrels one on another)
    float gTop = step(8.5, gk);
    gk -= 8.0 * gTop;
    float gTier = gk == 1.0 ? 0.72 : gk == 2.0 ? 0.86 : gk == 3.0 ? 0.34 : gk == 4.0 ? 0.72 : gk == 8.0 ? 0.5 : 0.0;
    if (gTier > 0.0 && gTop < 0.5 && gH > gTier * 1.2) { g.y = mod(g.y, gTier); gH = gTier; }
    vec3 c = diffuseColor.rgb;
    float fw = fwidth(g.x) + fwidth(g.y);
    if (gk > 0.5 && gk < 1.5) {
      // a crate: boards across its sides, a batten frame round each face, the boards each a shade
      float edge = min(min(g.x, gW - g.x), min(g.y, gH - g.y));
      float batten = 1.0 - smoothstep(0.07, 0.07 + fw, edge);
      c *= 0.88 + 0.24 * goodsHash(floor(g.y / 0.14) + gW * 7.1 + gH * 3.3);
      c *= 1.0 - 0.5 * goodsLine(g.y, 0.14, 0.004) * (1.0 - batten);
      c = mix(c, c * 0.8, batten);
      c *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, fw + 0.004, abs(edge - 0.07)));
    } else if (gk > 1.5 && gk < 2.5) {
      // a barrel: staves round it, iron hoops near its heads and its bilge, the bilge's light
      float v = g.y / max(gH, 0.01);
      c *= 0.9 + 0.2 * goodsHash(floor(g.x / 0.075) + gW * 3.7);
      c *= 1.0 - 0.45 * goodsLine(g.x, 0.075, 0.003);
      float hoop = 0.0;
      for (int k = 0; k < 4; k++) { float hv = k == 0 ? 0.09 : k == 1 ? 0.26 : k == 2 ? 0.74 : 0.91; hoop = max(hoop, 1.0 - smoothstep(0.022, 0.022 + fwidth(v), abs(v - hv))); }
      c = mix(c, vec3(0.03, 0.027, 0.024), hoop * 0.85);
      c *= 0.82 + 0.18 * sin(3.14159 * clamp(v, 0.0, 1.0));
    } else if (gk > 2.5 && gk < 3.5) {
      // a sack: stuffed full, darker toward its seams, the burlap's weave close to
      float px = clamp(g.x / max(gW, 0.01), 0.0, 1.0), py = clamp(g.y / max(gH, 0.01), 0.0, 1.0);
      c *= 0.66 + 0.34 * pow(sin(3.14159 * px) * sin(3.14159 * py), 0.45);
      float weave = (sin(g.x * 520.0) * sin(g.y * 520.0)) * (1.0 - smoothstep(0.0015, 0.006, fw));
      c *= 0.95 + 0.06 * weave;
    } else if (gk > 3.5 && gk < 4.5) {
      // a bale: pressed, two iron bands round it, the fibre's grain along it
      float px = clamp(g.x / max(gW, 0.01), 0.0, 1.0);
      c *= 0.9 + 0.12 * goodsHash(floor(g.y / 0.018) + floor(g.x / 0.35) * 0.37);
      float band = max(1.0 - smoothstep(0.012, 0.012 + fw, abs(g.x - gW * 0.24)), 1.0 - smoothstep(0.012, 0.012 + fw, abs(g.x - gW * 0.76)));
      c = mix(c, vec3(0.035, 0.03, 0.026), band * 0.9);
      c *= 0.82 + 0.18 * sin(3.14159 * px);
    } else if (gk > 4.5 && gk < 5.5) {
      // a lumber pile's side: the boards' edges course on course, each a shade, a stick between layers
      c *= 0.86 + 0.26 * goodsHash(floor(g.y / 0.045) * 1.7 + floor(g.x / 3.7));
      c *= 1.0 - 0.5 * goodsLine(g.y, 0.045, 0.003);
      c *= 1.0 - 0.6 * goodsLine(g.y + 0.3, 0.7, 0.02);
    } else if (gk > 5.5 && gk < 6.5) {
      // its ends: the boards' sawn ends, a grid of them, the courses staggered
      float row = floor(g.y / 0.045);
      float col = floor((g.x + goodsHash(row) * 0.3) / 0.28);
      c *= 1.08 + 0.22 * goodsHash(row * 3.1 + col * 7.7);
      c *= 1.0 - 0.6 * max(goodsLine(g.y, 0.045, 0.004), goodsLine(g.x + goodsHash(row) * 0.3, 0.28, 0.006));
    } else if (gk > 6.5 && gk < 7.5) {
      // a barrel's head: its boards across it
      c *= (0.62 + 0.22 * goodsHash(floor(g.x / 0.09))) * (0.85 + 0.15 * goodsHash(floor(g.y / 0.09) + 5.0));
      c *= 1.0 - 0.4 * goodsLine(g.x, 0.09, 0.003);
    } else if (gk > 7.5 && gk < 8.5) {
      // a basket: the splints woven over and under
      float a = goodsLine(g.x + g.y, 0.06, 0.008), b = goodsLine(g.x - g.y, 0.06, 0.008);
      c *= 1.0 - 0.35 * max(a, b);
    }
    diffuseColor.rgb = c;
  }`);
  };
  const priorKey = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey') ? String(material.customProgramCacheKey()) : '';
  material.customProgramCacheKey = () => `${priorKey}|chicago4d-goods-4025`;
  material.needsUpdate = true;
  return material;
}

/** Set a goods buffer to a level's shapes (SIDES). */
function levelled(buf, level) {
  const q = SIDES[level];
  buf.caskSides = q.caskSides; buf.caskSegs = q.close ? 4 : 2; buf.rimSides = q.rimSides; buf.sparSides = q.sparSides;
  buf.sackShape = q.sack; buf.close = !!q.close; buf.near = level !== 'far';
  return buf;
}

/**
 * The near level: the pieces round the eye drawn again, rounder, from the same seeds at the same
 * places, in one mesh of goods and one of posts and piles. A goods piece drawn here is folded flat in
 * its cell's index while it is (its far shape would stand inside it); a post or pile only covers its
 * plain one, which stands wholly within it. A piece the fire has touched is left to its cell, whose
 * vertices city-fire.js chars and brings down.
 */
function nearLevel({ cells, materials, detail, near }) {
  const cap = NEAR_CAP[detail] ?? NEAR_CAP.full, GOODS = 0, DOCK = 1;
  const meshes = materials.map((material, which) => {
    const mesh = new THREE.Mesh(new Buf().geometry(), material);
    mesh.name = `context:1871:river-front:near:${which === GOODS ? 'goods' : 'docks'}`;
    mesh.receiveShadow = true; mesh.castShadow = which === GOODS && detail === 'full'; mesh.visible = false; mesh.frustumCulled = false;
    mesh.userData = { nearLevel: true, layer: which === GOODS ? 'river-goods' : 'docks', triangles: 0, confidence: 'reconstructed', liberty: 'L-1871-river-front-3947' };
    mesh.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0);
    mesh.geometry.boundingBox = new THREE.Box3();
    return mesh;
  });
  const made = new Map();     // pieces built, newest last
  const build = (item, level) => {
    const key = `${item.id}:${level}`;
    let part = made.get(key);
    if (part) { made.delete(key); made.set(key, part); return part; }
    const buf = levelled(new Buf(), level);
    item.draw(buf);
    part = { p: Float32Array.from(buf.p), n: compactNormals(buf.n).array, c: Float32Array.from(buf.c), g: Float32Array.from(buf.g), i: Uint32Array.from(buf.i), vertices: buf.vertices, triangles: buf.i.length / 3 };
    made.set(key, part);
    return part;
  };
  const caps = [0, 0].map(() => ({ v: 0, i: 0 }));
  const dynamic = (attr) => attr.setUsage(THREE.DynamicDrawUsage);
  function fill(which, parts) {
    const mesh = meshes[which], geo = mesh.geometry, room = caps[which];
    let nv = 0, ni = 0;
    for (const part of parts) { nv += part.vertices; ni += part.i.length; }
    mesh.userData.triangles = ni / 3; mesh.visible = ni > 0;
    if (!ni) return;
    if (nv > room.v || ni > room.i) {
      geo.dispose();
      room.v = Math.ceil(Math.max(nv, room.v) * 1.3); room.i = Math.ceil(Math.max(ni, room.i) * 1.3);
      geo.setAttribute('position', dynamic(new THREE.BufferAttribute(new Float32Array(room.v * 3), 3)));
      geo.setAttribute('normal', dynamic(new THREE.BufferAttribute(new Int8Array(room.v * 4), 4, true)));
      geo.setAttribute('color', dynamic(new THREE.BufferAttribute(new Float32Array(room.v * 3), 3)));
      geo.setAttribute('_confidence', onesAttribute(room.v));
      if (which === GOODS) geo.setAttribute('aGoods', dynamic(new THREE.BufferAttribute(new Float32Array(room.v * 4), 4)));
      geo.setIndex(dynamic(new THREE.BufferAttribute(new Uint32Array(room.i), 1)));
    }
    const A = geo.attributes, lanes = [[A.position, 'p', 3], [A.normal, 'n', 4], [A.color, 'c', 3]];
    if (which === GOODS) lanes.push([A.aGoods, 'g', 4]);
    let v = 0, k = 0;
    for (const part of parts) {
      for (const [attr, key, size] of lanes) attr.array.set(part[key], v * size);
      for (let q = 0; q < part.i.length; q++) geo.index.array[k + q] = part.i[q] + v;
      v += part.vertices; k += part.i.length;
    }
    for (const [attr, , size] of lanes) { attr.clearUpdateRanges(); attr.addUpdateRange(0, nv * size); attr.needsUpdate = true; }
    geo.index.clearUpdateRanges(); geo.index.addUpdateRange(0, ni); geo.index.needsUpdate = true;
    geo.setDrawRange(0, ni);
  }
  /** A goods piece's far shape folded away (or put back) in its cell's index. */
  function fold(item, away) {
    if (item.away === away) return;
    item.away = away;
    const index = item.mesh.geometry.index, a = index.array;
    if (away) { item.kept = a.slice(item.i0, item.i1); a.fill(a[item.i0], item.i0, item.i1); } else { a.set(item.kept, item.i0); item.kept = null; }
    index.addUpdateRange(item.i0, item.i1 - item.i0); index.needsUpdate = true;
  }
  /** Whether the fire has been at a piece: its cell's own colour and height are not what was laid. */
  function touched(item, fire) {
    const { position, color } = item.mesh.geometry.attributes;
    // a phone lets go of its page copies (upload-release.js); with a fire lit they aren't read back to ask
    if (position.userData?.readBack || color.userData?.readBack || !position.array || !color.array) return fire;
    return color.array[item.v0 * 3] !== item.colour || position.array[item.v0 * 3 + 1] !== item.height;
  }
  let shown = [], at = null, lit = false;
  const chosen = [];
  function choose(x, y, z, fire) {
    chosen.length = 0;
    for (const cell of cells) {
      if (Math.hypot(cell.e - x, -cell.n - z) > near.dock + 20 + CELL_M * 0.71) continue;
      for (const item of cell.items) {
        const d = Math.hypot(Math.max(0, Math.hypot(item.x - x, item.z - z) - item.r), Math.max(0, y - item.y - 4));
        const reach = item.dock ? near.dock : near.mid;
        // a piece already near keeps its level a tenth farther out, so a step back and forth swaps nothing
        if (d > reach * (item.level ? 1.1 : 1) || (!item.dock && touched(item, fire))) continue;
        chosen.push({ item, d, level: 'close' });
      }
    }
    chosen.sort((a, b) => a.d - b.d);
    // the nearest first: every piece its mid shape while the cap lasts, then the close ones their finest
    let sum = 0;
    const kept = chosen.filter((c) => {
      const t = build(c.item, c.item.dock ? 'close' : 'mid').triangles;
      if (sum + t > cap) return false;
      sum += t; c.level = c.item.dock ? 'close' : 'mid';
      return true;
    });
    for (const c of kept) {
      if (c.item.dock) continue;
      if (c.d > near.close * (c.item.level === 'close' ? 1.1 : 1)) break;
      const more = build(c.item, 'close').triangles - build(c.item, 'mid').triangles;
      if (sum + more > cap) break;
      sum += more; c.level = 'close';
    }
    return kept;
  }
  return {
    meshes,
    update(camera, fire = false) {
      const { x, y, z } = camera.position;
      const moved = !at || Math.hypot(x - at[0], y - at[1], z - at[2]) > 0.75;
      if (!moved && fire === lit && !shown.some((c) => !c.item.dock && touched(c.item, fire))) return;
      at = [x, y, z]; lit = fire;
      const next = choose(x, y, z, fire);
      if (next.length === shown.length && next.every((c) => c.item.level === c.level)) return;
      const keep = new Set(next.map((c) => c.item));
      for (const { item } of shown) if (!keep.has(item)) { item.level = null; if (!item.dock) fold(item, false); }
      for (const { item, level } of next) { item.level = level; if (!item.dock) fold(item, true); }
      shown = next;
      for (const which of [GOODS, DOCK]) fill(which, next.filter((c) => !!c.item.dock === (which === DOCK)).map((c) => build(c.item, c.level)));
      for (const mesh of meshes) mesh.geometry.boundingSphere.set(camera.position, near.dock + 60);
      for (const key of made.keys()) { if (made.size <= 160) break; made.delete(key); }
    },
    get shown() { return shown.map(({ item, level }) => ({ id: item.id, dock: !!item.dock, level })); },
  };
}

export function buildRiverFront({ terrain, decks = [], props = null, detail = 'full', confidence = null } = {}) {
  const light = detail === 'light', sides = detail === 'full' ? 6 : 5, near = light ? null : NEAR_M[detail] ?? NEAR_M.full;
  const cells = new Map();
  const cellOf = (e, n) => {
    const key = `${Math.floor(e / CELL_M)},${Math.floor(n / CELL_M)}`;
    if (!cells.has(key)) cells.set(key, { e: (Math.floor(e / CELL_M) + 0.5) * CELL_M, n: (Math.floor(n / CELL_M) + 0.5) * CELL_M, goods: new Buf(), docks: new Buf(), ranges: [], meshes: [], items: [] });
    const cell = cells.get(key);
    cell.goods.light = light;
    levelled(cell.goods, 'far');
    return cell;
  };
  const census = { quays: 0, posts: 0, piles: 0, derricks: 0, goods: 0, yard: 0, triangles: 0 };
  const quays = decks.filter((q) => q.kind === 'quay' && Array.isArray(q.pts) && q.pts.length === 4);
  let nextId = 0;
  const dockNear = (cell, foot, draw) => cell.items.push({ id: nextId++, dock: true, x: foot[0], y: foot[1], z: foot[2], r: 0, level: null, draw });
  // the docks: open or crib faces below capping logs, snubbing posts and fender piles
  const deckY = (q) => Number(q.y) || 3.32;
  for (const q of quays) {
    // T-4388: city_1871_emit reverses one bank's polygon to keep winding.
    // Its last edge can be the land edge, including on the lumber slips.
    const [p0, p1, p2, p3] = q.pts;
    const reversed = q.land_edge?.some(([e, n]) => p3[0] === e && p3[1] === n);
    const y = deckY(q);
    const a = reversed ? p0 : p3, b = reversed ? p1 : p2;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.4) continue;
    const u = [(b[0] - a[0]) / len, -(b[1] - a[1]) / len];
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], land = reversed ? p3 : p0;
    let s = [-u[1], u[0]];
    if (s[0] * (mid[0] - land[0]) - s[1] * (mid[1] - land[1]) < 0) s = [-s[0], -s[1]];
    const cell = cellOf(mid[0], mid[1]), buf = cell.docks;
    const o = [mid[0], 0, -mid[1]];
    const bottom = WATER_Y - 0.6;
    // Carbutt 53 and Copelin & Melander 71 show daylight between piles,
    // with diagonal timbers on the South Branch. Keep solid crib fronts
    // too. The choice of bay and all sizes are inferred (QUAYS.md).
    const seed = Math.round(mid[0] * 13771 + mid[1] * 9413);
    const r = rnd(seed);
    const open = len >= 9 && !q.slip && r() < .57;
    const at = (t, h, out) => [o[0] + u[0] * t + s[0] * out, h, o[2] + u[1] * t + s[1] * out];
    const tone = (c, k) => c.map(v => v * k);
    const timber = tone(C.crib, .82 + .52 * r());
    if (!open) {
      // Separate courses, dark at the waterline. Put the seam and log
      // in one plane so they don't flicker from the opposite bank.
      const courses = light ? 4 : 8, rise = (y - bottom - .12) / courses;
      const foot = at(0, bottom, 0), grain = rnd(seed ^ 0x482c5a);
      for (let k = 0; k < courses; k++) {
        const joint = light || !k ? 0 : .035;
        if (joint) buf.panel(foot, u, s, 0, k * rise, len, joint, .02, C.cribSeam);
        const dry = bottom + k * rise > WATER_Y ? 1 : .55;
        buf.panel(foot, u, s, 0, k * rise + joint, len, rise - joint, .02, tone(timber, dry * (.77 + .5 * grain())));
      }
    } else {
      // The deck GLB already has the inner piles. An outer stringer
      // carries the capping log over them, with timber braces below.
      const h = y - .46, w = len / 2;
      buf.box(at(0, h, -.15), u, s, len, .34, .32, timber, false);
      buf.quad(at(-w, h, -.31), at(w, h, -.31), at(w, h, .01), at(-w, h, .01), [0, -1, 0], C.cribSeam);
    }
    // Back face visible from the walk. A paler sawn top catches the light.
    buf.box(at(0, y - .12, -.15), u, s, len, .3, .4, timber, false, C.cap);
    const posts = len >= 2 ? Math.max(1, Math.round(len / 10)) : 0;
    for (let k = 0; k < posts; k++) {
      const t = -len / 2 + (k + .5) * len / posts;
      const ph = .65 + .35 * r();
      if (near) {
        const foot = at(t, y, -.55);
        buf.round(foot, .17, ph, DOCK_SIDES.far, C.post, C.cap);
        dockNear(cell, foot, (b) => b.worn(foot, .17, ph, DOCK_SIDES.near, C.post, C.cap));
      } else buf.box(at(t, y, -.55), u, s, .34, ph, .34, C.post, false, C.cap);
      census.posts++;
    }
    if (!light && len >= 2) {
      // Inset the end fenders by half a step. Two adjacent bays
      // would otherwise draw coincident faces along their full height.
      const piles = Math.max(1, Math.round(len / (open ? 3.7 : 5)));
      const step = len / piles, reverse = r() > .5;
      for (let k = 0; k < piles; k++) {
        const t = -len / 2 + (k + .5) * step;
        const top = y + .18 + r() * .3;
        const foot = at(t, bottom, .18), col = tone(C.pile, .8 + r() * .6);
        buf.round(foot, .15, top - bottom, DOCK_SIDES.far, col, C.cap);
        dockNear(cell, foot, (b) => b.worn(foot, .15, top - bottom, DOCK_SIDES.near, col, C.cap));
        if (open && k % 2 === 0 && k + 1 < piles) {
          const low = reverse ? t + step : t, high = reverse ? t : t + step;
          // The bank can rise above the water between the piles. Seat the
          // whole brace above it, with both ends inside the fender timbers.
          const head = y - .53;
          let foot = WATER_Y + .48;
          if (terrain) {
            for (const f of [0, .5, 1]) {
              const p = at(low + (high - low) * f, 0, .09);
              foot = Math.max(foot, terrain.surfaceHeight(p[0], -p[2]) + .26);
            }
          }
          if (foot < head - .55) buf.beam(at(low, foot, .18), at(high, head, .18), .18, C.cap);
        }
        census.piles++;
      }
    }
    census.quays++;
  }
  // the goods and gear, grouped by the quay or front they belong to: each group one fire record
  const groups = new Map();
  const groupOf = (key, item) => {
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  };
  for (const d of props?.derricks ?? []) groupOf(`dock:${d.quay}`, { kind: 'derrick', d });
  (props?.freight ?? []).forEach((g, i) => { if (!light || i % 2 === 0) groupOf(`dock:${g.quay}`, { kind: 'freight', d: g }); });
  // the light tier keeps every other yard piece
  (props?.yard ?? []).forEach((g, i) => { if (!light || i % 2 === 0) groupOf(`yard:${g.quay}`, { kind: 'yard', d: g }); });
  for (const g of props?.walk_goods ?? []) groupOf(`walk:${g.building}`, { kind: 'walk', d: g });
  for (const [key, items] of groups) {
    let se = 0, sn = 0, y0 = Infinity;
    for (const { d } of items) { se += d.e; sn += d.n; y0 = Math.min(y0, d.y ?? 3.3); }
    const ce = se / items.length, cn = sn / items.length;
    const cell = cellOf(ce, cn), buf = cell.goods, v0 = buf.vertices;
    let ext = 2;
    for (const { kind, d } of items) {
      ext = Math.max(ext, Math.hypot(d.e - ce, d.n - cn) + 3);
      const x = d.e, z = -d.n, y = d.y ?? 3.3, f = dirOf(d.heading_deg ?? 0), side = [-f[1], f[0]];
      // one piece, laid by its own seed: the same at every level
      const draw = (b) => {
        const r = rnd(d.seed ?? Math.floor(d.e * 131 + d.n * 17));
        if (kind === 'derrick') { derrick(b, d, sides); return; }
        if (kind === 'freight') { goodsPile(b, x, y, z, side, f, d.goods, r, [2.4 + r() * 2.2, 1.6 + r() * 1.4], sides); return; }
        if (kind === 'walk') { goodsPile(b, x, y, z, side, f, d.goods, r, [1.8 + r() * 1.2, 0.9 + r() * 0.5], sides); return; }
        // the dock yards: u along the yard piece's heading
        const w = d.w ?? 3, dd = d.d ?? 2;
        // the light tier (phones, the weakest computers) keeps the plain discs: 300 drays' spoked wheels are ~90k triangles
        if (d.kind === 'wagon') dray(b, x, y, z, side, r, sides, r() < 0.45 ? null : r() < 0.3 ? 'tilt' : pick(['crates', 'barrels', 'sacks'], r), !light);
        else if (d.kind === 'lumber') lumberPile(b, x, y, z, f, side, w, dd, r, light);
        else if (d.kind === 'barrels') goodsPile(b, x, y, z, f, side, 'barrels', r, [w, dd], sides);
        else goodsPile(b, x, y, z, f, side, d.goods ?? 'crates', r, [w, dd], sides);
      };
      const i0 = buf.i.length, at = buf.vertices;
      draw(buf);
      if (kind === 'derrick') census.derricks++; else if (kind === 'yard') census.yard++; else census.goods++;
      // lumber and crates are square in life: they have no near shape
      if (near && buf.i.length > i0 && d.kind !== 'lumber' && !(d.kind !== 'wagon' && kind !== 'derrick' && (d.goods ?? (d.kind === 'barrels' ? 'barrels' : 'crates')) === 'crates')) {
        cell.items.push({ id: nextId++, x, y, z, r: kind === 'derrick' ? 1 : 1.2, level: null, draw, i0, i1: buf.i.length, v0: at,
          colour: Math.fround(buf.c[at * 3]), height: Math.fround(buf.p[at * 3 + 1]), away: false });
      }
    }
    if (buf.vertices > v0) {
      // a record for the fire: the goods' place and size, frame (they burn and fall to a heap)
      const row = { id: `river-goods:${key}`, e: ce, n: cn, base: y0, h: 3, w: ext * 2, d: ext * 2,
        t: { material: 'timber', storeys: 1, eave_m: 3, rise_m: 0 } };
      cell.ranges.push({ row, v0, v1: buf.vertices - 1 });
    }
  }
  const goodsMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.92, metalness: 0, name: 'context-1871-river-goods' });
  const dockMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.97, metalness: 0, name: 'context-1871-docks' });
  patchGoods(goodsMaterial);
  weather(goodsMaterial, 'goods'); weather(dockMaterial, 'goods');     // grime, faded paint, rust on the iron (weathering.js)
  confidence?.patch(goodsMaterial); confidence?.patch(dockMaterial);
  const meshes = [];
  for (const cell of cells.values()) {
    for (const [name, buf, material] of [['goods', cell.goods, goodsMaterial], ['docks', cell.docks, dockMaterial]]) {
      if (!buf.vertices) continue;
      const mesh = new THREE.Mesh(buf.geometry(), material);
      mesh.name = `context:1871:river-front:${cell.e},${cell.n}:${name}`;
      mesh.receiveShadow = true; mesh.castShadow = name === 'goods' && detail === 'full'; mesh.visible = false;
      const triangles = buf.i.length / 3;
      mesh.userData = name === 'goods'
        ? { contextTier: 'detail', triangles, confidence: 'reconstructed', ranges: cell.ranges, part: 'river-goods', liberty: 'L-1871-river-front-3947' }
        : { layer: 'docks', triangles, confidence: 'reconstructed', liberty: 'L-1871-river-front-3947' };
      // The owner's iPhone, 2026-12-08: the docks' cribs and posts are not picked and do not burn (only
      // the goods do, as a detail tier), so a phone lets their page copies go once uploaded.
      if (name === 'docks') mesh.geometry.userData.releaseKeep = [];
      census.triangles += triangles;
      if (near && name === 'goods') {
        // folded and unfolded as the eye comes and goes, so a phone keeps this index's page copy
        mesh.geometry.index.setUsage(THREE.DynamicDrawUsage);
        for (const item of cell.items) if (!item.dock) item.mesh = mesh;
      }
      cell.meshes.push(mesh); meshes.push(mesh);
    }
    delete cell.goods; delete cell.docks;
  }
  const list = [...cells.values()].filter((c) => c.meshes.length);
  const showM = SHOW_M[detail] ?? SHOW_M.full;
  const round = near ? nearLevel({ cells: list, materials: [goodsMaterial, dockMaterial], detail, near }) : null;
  if (round) meshes.push(...round.meshes);
  return {
    meshes, census, near: round, materials: [goodsMaterial, dockMaterial],
    /** Show the cells near the eye, and the pieces round it at their near level (`fire`: the 1871 fire
     *  is lit); returns the triangles and draws in view. */
    update(camera, frustum, fire = false) {
      let triangles = 0, draws = 0;
      if (round) {
        round.update(camera, fire);
        for (const mesh of round.meshes) if (mesh.visible) { triangles += mesh.userData.triangles; draws++; }
      }
      for (const cell of list) {
        const show = Math.hypot(cell.e - camera.position.x, -cell.n - camera.position.z) < showM + CELL_M * 0.71 && camera.position.y < showM;
        for (const mesh of cell.meshes) {
          mesh.visible = show;
          if (show && frustum.intersectsObject(mesh)) { triangles += mesh.userData.triangles; draws++; }
        }
      }
      return { triangles, draws };
    },
  };
}
