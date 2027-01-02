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
 * RECONSTRUCTED: the panels' figures and the spandrels' (only their places and sizes are read),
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

// Bedford limestone, buff grey and close-jointed: the joints are drawn here, block by block, so the
// stone wears the smooth carved surface and not the rough masonry photograph.
const LS = mat('#c9bfa9', F.carved), LSL = mat('#cfc5b0', F.carved), LSN = mat('#d6cdb9', F.carved);
const TINTS = ['#c9bfa9', '#ccc2ad', '#c5bba4', '#cdc4af', '#c3b9a2', '#cac0ab'].map((c) => mat(c, F.carved));
const PALES = ['#d5ccb9', '#d8d0be', '#d0c7b3', '#d6cebb', '#d2c9b5', '#dad2c0'].map((c) => mat(c, F.carved));
const JT = mat('#7a7263', F.carved), CARVE = mat('#cabfa9', F.carved), TRIM = mat('#d0c6b1', F.carved);
const BASE = mat('#dcd6c9', F.carved), SHADE = mat('#6f685c', F.carved), DEEP = mat('#36322c', F.carved);
// under the cornices, where soot and shade keep the stone dark in every picture
const UNDER = mat('#80776a', F.carved), SOOT = mat('#91887a', F.carved), LIGHTS = mat('#b3b6ae', F.iron);
const CREST = mat('#8c8679', F.carved), ROOF = mat('#a19c8f', F.iron), COPPER = mat('#80766a', F.iron);
const JAMB = mat('#c4baa4', F.signpaint), MID = mat('#b3a994', F.carved);
const TREAD = mat('#cbc4b4', F.signpaint);   // a tread: smooth stone, without the flagstone photograph
const SCROLL = mat('#a89e8b', F.carved);
const PORCH = mat('#575146', F.carved);
const SASH = mat('#3a2f26', F.signpaint), DOOR = mat('#3d2a1c', F.signpaint), BLIND = mat('#d8d1bf', F.cloth);
const STEP = mat('#bdb6a7', F.carved), WALK = mat('#b9b1a0', F.ground), LAWN = mat('#656a44', F.ground);
const COURT = mat('#a98f70', F.brick), PINE = mat('#a58d68', F.wood), FELT = mat('#5d574e', F.ground), BLACK = mat('#15140f', F.signpaint);

const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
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
    r.forEach((a, i) => { const b = r[(i + 1) % r.length]; W.poly([[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]], m); });
  }
  /** On a phone an opening is its reveal and one dark pane; the frames are left to the full drawing. */
  const plain = (W, ops, z = 0, pane = M.glass) => { if (!light) return ops; for (const o of ops) { const r = o.reveal ?? 0.22; W.rect(o.s - o.w / 2, o.s + o.w / 2, o.y, o.y + o.h, z - r + 0.005, pane); } return ops.map((o) => ({ ...o, sash: { type: 'none' }, sill: null })); };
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
  /** Close-jointed blocks laid over a rectangle of wall, `keep(s0, s1, y0, y1)` leaving some out. */
  function ashlar(W, s0, s1, y0, y1, tints, { z = 0.012, h = 0.455, w = 1.3, seed = 0, keep = null } = {}) {
    if (light) return;
    const rows = Math.max(1, Math.round((y1 - y0) / h)), g = 0.008;
    for (let r = 0; r < rows; r++) {
      const a = y0 + (y1 - y0) * r / rows, b = y0 + (y1 - y0) * (r + 1) / rows, n = Math.max(1, Math.round((s1 - s0) / w - 0.3 * (r % 2)));
      const off = n > 1 && r % 2 ? 0.5 * (s1 - s0) / n : 0, cut = [s0, ...range(n - (off ? 0 : 1), (i) => s0 + (i + 1) * (s1 - s0) / n - off).filter((x) => x > s0 + 0.2 && x < s1 - 0.2), s1];
      for (let i = 0; i < cut.length - 1; i++) {
        if (keep && !keep(cut[i], cut[i + 1], a, b)) continue;
        const k = Math.abs(Math.sin((r + 1) * 12.9898 + (i + 1) * 78.233 + seed * 37.7 + s0) * 43758.5453) % 1;
        W.rect(cut[i] + g, cut[i + 1] - g, a + g, b - g, z, tints[Math.floor(k * tints.length)]);
      }
    }
  }
  const arcPts = (s, y, r, a0, a1, n) => range(n + 1, (i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [s + r * Math.cos(a), y + r * Math.sin(a)]; });

  // ---------------------------------------------------------------- the base, and its windows
  const BW = kit.wall(outer(-TB));
  const low = [];
  for (const side of [1, -1]) {
    for (const u of SIDE) low.push({ s: near(BW, u, side * (HG + TB - RS)), w: 1.85 });
    for (const u of [42.6, 46.2, 49.8]) low.push({ s: near(BW, u, side * (HG + TB)), w: 1.6 });
    for (const v of EAST) low.push({ s: near(BW, D + TB, side * v), w: 1.85 });
  }
  const lows = low.map((o) => ({ ...o, y: -0.95, h: 1.33, reveal: 0.14, jamb: BASE, sash: { type: 'plate', frame: SASH, lights: [1, 1], bar: 0.06 } }));
  BW.skin({ y0: -2.2, y1: 0.97 }, BASE, plain(BW, lows, 0, BLACK));
  for (const o of lows) BW.rect(o.s - o.w / 2, o.s + o.w / 2, o.y, o.y + o.h, -0.55, BLACK);
  const GW = kit.wall(outer(0)), L = GW.length;
  BW.moulding(0, BW.length, [[0.97, 0], [1.0, -0.04], [1.18, -0.17], [1.3, -0.2]], TRIM);
  GW.moulding(0, L, [[1.3, 0.25], [1.34, 0.22], [1.74, 0.2], [1.78, 0.23], [1.85, 0.23], [1.86, -0.05]], LSL);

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
  const plate = { type: 'plate', frame: SASH, lights: [1], bar: 0.07 };
  const openings = [...plain(GW, flats.map((o) => ({ ...o, sash: plate })), -0.045, BLACK), ...arches.map((o) => ({ ...o, sash: { type: 'none' } }))];
  GW.skin({ y0: 1.3, y1: TOP + 0.05 }, JT, openings, { z: -0.045 });
  for (const o of flats) {
    const a = o.s - o.w / 2, b = o.s + o.w / 2;
    GW.rect(a, b, o.y, o.y + o.h, -0.045 - o.reveal - 0.16, BLACK);
    stone(GW, [[a - 0.03, FOOT], [b + 0.03, FOOT], [b, o.y], [a, o.y]], LSN, 0.03, -0.3);
    GW.box(a, b, o.y, o.y + 0.13, -o.reveal - 0.11, -o.reveal + 0.05, SASH); GW.box(a, b, o.y + o.h - 0.12, o.y + o.h, -o.reveal - 0.11, -o.reveal + 0.05, SASH);
    if (o.v === -BAY[0] || o.v === -BAY[6]) {       // open on the pivot, seen edge on
      const s = o.s + 0.28;
      const paint = mat('#c9c1ae', F.signpaint), y0 = o.y + 0.13, y1 = o.y + o.h - 0.13;
      for (const [z0, z1, a0, a1] of [[-0.95, -0.87, y0, y1], [0.17, 0.25, y0, y1], [-0.87, 0.17, y0, y0 + 0.1], [-0.87, 0.17, y1 - 0.1, y1]]) GW.box(s - 0.035, s + 0.035, a0, a1, z0, z1, paint, { back: true });
    }
    if (o.v === -BAY[4] || o.v === -BAY[5]) GW.rect(a + 0.08, b - 0.08, o.y + 0.13, o.y + 0.72, -0.6, BLIND); // half screens
    if (o.i === 2) GW.rect(a + 0.08, b - 0.08, o.y + 0.13, o.y + o.h - 0.5, -0.6, BLIND);
  }
  // stones between the openings, course by course
  const edges = GW.at.slice(1, -1).map((s) => ({ s, corner: true }));
  const things = [...flats.map((o) => ({ ...o, flat: true })), ...arches].sort((a, b) => a.s - b.s);
  const YC = 4.44, RM = 1.6, RB = 2.15, gap = 0.018;
  const side = (o, y, sign) => {     // where a course meets an opening
    if (o.flat) { const x = y <= 5.97 ? o.w / 2 : o.w / 2 + 0.5 * (y - 5.97) ** 0.9; return [[o.s + sign * x, y]]; }
    if (y <= YC) return [[o.s + sign * RM, y]];
    if (y > 6.48) return [[o.s + sign * Math.sqrt(RB * RB - (6.48 - YC) ** 2), y]];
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
        if (ring.length === 4 && !light) GW.box(ring[0][0], ring[1][0], y0, y1, -0.045, 0, LS) ; else stone(GW, ring, LS);
        if (ring.length === 4 && (l?.flat || r?.flat) && y1 > 6 && !light) { stone(GW, ring, LS, 0.001); }
      }
    }
  }
  for (const o of flats) {           // flat arches: five wedges
    const h0 = o.y + o.h, x0 = o.w / 2, x1 = x0 + 0.5 * (TOP - h0) ** 0.9;
    for (let i = 0; i < 5; i++) { const t0 = i / 5 * 2 - 1, t1 = (i + 1) / 5 * 2 - 1, g = 0.012; stone(GW, [[o.s + t0 * x0 + g, h0], [o.s + t1 * x0 - g, h0], [o.s + t1 * x1 - g, TOP], [o.s + t0 * x1 + g, TOP]], i === 2 ? LSN : LSL, 0.012); }
  }
  for (const o of arches) {          // the arches' crowns, their moulding, their blocks
    const a0 = Math.asin((6.48 - YC) / RB) * 180 / Math.PI;
    const cuts = [a0, a0 + (90 - a0) * 0.62, 180 - a0 - (90 - a0) * 0.62, 180 - a0];
    for (let i = 0; i < 3; i++) {
      const p = arcPts(o.s, YC, RM, cuts[i] + 0.5, cuts[i + 1] - 0.5, 3), up = (a) => { const r = a * Math.PI / 180; return [o.s + (TOP - YC) / Math.tan(r), TOP]; };
      const outerR = (a) => [o.s + RB * Math.cos(a * Math.PI / 180), YC + RB * Math.sin(a * Math.PI / 180)];
      const top = [up(cuts[i + 1] - 0.5), up(cuts[i] + 0.5)], jog = [outerR(i ? 180 - a0 : a0), [outerR(i ? 180 - a0 : a0)[0], TOP]];
      stone(GW, [...p, ...(i === 1 ? top : i ? [...jog, top[1]] : [top[0], jog[1], jog[0]])], i === 1 ? LSN : LS, i === 1 ? 0.014 : 0.002);
    }
    for (const [w, r, z] of [[0.13, 2.68, 0.0], [0.13, 2.94, 0.05]]) GW.hood({ s: o.s, w: r, y: 1.42, h: 4.72 - 0.36 + (r - 2.68) / 2, head: 'round', steps }, { m: TRIM, w, out: z + 0.03, legs: 3.02 }, -0.02);
  }
  // pier feet between the doors
  const feet = [PV, 12.55, 9.05, 6.91, 3.41, 1.75, -1.75, -3.41, -6.91, -9.05, -12.55, -PV];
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
    GW.face([[a, 1.8], [b, 1.8], ...arcPts(s, YC, 1.34, 0, 180, steps)], z - 0.2, BLACK);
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
  const UW = kit.wall(outer(TU)), UL = UW.length;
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
  for (const [a, b] of runs) {
    const mine = niches.filter((o) => o.s > a && o.s < b).sort((x, y) => x.s - y.s);
    UW.skin({ s0: a, s1: b, y0: 7.3, y1: 15.3 }, LS, mine);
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
    const bends = [a, ...UW.at.filter((v) => v > a + 0.01 && v < b - 0.01), b];
    for (let i = 0; i < bends.length - 1; i++) {
      const ins = mine.filter((o) => o.s > bends[i] && o.s < bends[i + 1]), ends = [bends[i], ...ins.flatMap((o) => [o.s - 1.365, o.s + 1.365]), bends[i + 1]];
      if (bends[i + 1] - bends[i] < 0.5) continue;
      for (let j = 0; j < ends.length; j += 2) { ashlar(UW, ends[j], ends[j + 1], 8.3, 12.05, TINTS, { seed: i * 7 + j }); ashlar(UW, ends[j], ends[j + 1], 12.13, 12.46, TINTS, { seed: j }); }
      const clear = (p, q, y0, y1) => ins.every((o) => { const x = Math.max(p - o.s, o.s - q, 0), y = Math.max(y0 - 12.895, 0); return Math.hypot(x, y) > 1.88; });
      ashlar(UW, bends[i], bends[i + 1], 12.73, 15.25, TINTS, { seed: i, keep: clear, w: 1.14 });
    }
    for (const o of mine) {
      ashlar(UW, o.s - 1.365, o.s + 1.365, 7.95, 12.9, PALES, { z: -0.268, seed: o.s, w: 1.1 });
      ashlar(UW, o.s - 1.365, o.s + 1.365, 12.9, 14.26, PALES, { z: -0.268, seed: o.s + 3, w: 0.9, keep: (p, q, y0, y1) => Math.hypot(Math.max(Math.abs(p - o.s), Math.abs(q - o.s)), y1 - 12.895) < 1.36 });
      UW.face([[o.s - 1.365, 7.5], [o.s + 1.365, 7.5], ...arcPts(o.s, 12.895, 1.365, 0, 180, steps)], -0.28, LSN);
      UW.poly([[o.s - 1.365, 7.35, 0.12], [o.s + 1.365, 7.35, 0.12], [o.s + 1.365, 7.62, 0.1], [o.s - 1.365, 7.62, 0.1]], LSN);
      UW.poly([[o.s - 1.365, 7.62, 0.1], [o.s + 1.365, 7.62, 0.1], [o.s + 1.365, 7.95, -0.28], [o.s - 1.365, 7.95, -0.28]], LSN);
      UW.hood({ ...o, y: 12.73, h: 1.53 }, { m: TRIM, w: 0.2, out: 0.05 });
      UW.hood({ ...o, y: 12.73, h: 1.73, w: 3.13 }, { m: TRIM, w: 0.17, out: 0.09 });
      UW.hood({ ...o, y: 12.73, h: 1.9, w: 3.47 }, { m: TRIM, w: 0.11, out: 0.14 });
    }
  }
  // roundels beside the arches
  const rounds = [...range(7, (i) => BAY[i] + 2.285).flatMap((v) => [uw(v), uw(-v)]), ...[-1.5, -0.5, 0.5, 1.5].flatMap((k) => [ue(40.35 + k * 4.57), ue(-40.35 - k * 4.57)])];
  for (const s of rounds) if (s > 0.6 && s < UL - 0.6) { disc(UW, s, 14.43, light ? 0 : 0.27, 0.42, 0, 0.09, CARVE); kit.fine(() => { disc(UW, s, 14.43, 0, 0.46, 0, 0.02, MID); disc(UW, s, 14.43, 0, 0.17, 0, 0.12, CARVE, 8); }); }

  // carved panels: a procession of figures on a sunk ground
  function relief(W, s0, s1, y0, y1, n) {
    W.rect(s0, s1, y0, y1, 0.02, mat('#8b806b', F.carved));
    for (const [a, b, c, d] of [[s0 - 0.08, s1 + 0.08, y1, y1 + 0.08], [s0 - 0.08, s1 + 0.08, y0 - 0.08, y0], [s0 - 0.08, s0, y0, y1], [s1, s1 + 0.08, y0, y1]]) W.box(a, b, c, d, 0, 0.05, TRIM);
    if (light) { for (let i = 0; i < n; i++) { const c = s0 + (i + 0.5) * (s1 - s0) / n; W.rect(c - 0.16, c + 0.16, y0 + 0.05, y1 - 0.12, 0.05, CARVE); } return; }
    for (let i = 1; i < n; i++) {        // a further row, lower in relief
      const c = s0 + i * (s1 - s0) / n, t = y1 - 0.3 - 0.12 * (i % 3), w = 0.15, b = y0 + 0.03, d = 0.1 * ((i % 4) - 1.5);
      stone(W, [[c - w - d, b], [c + w - d, b], [c + w * 1.2, t - 0.3], [c + w * 0.5, t], [c - w * 0.5, t], [c - w * 1.2, t - 0.3]], CARVE, 0.06, 0.02);
      disc(W, c, t + 0.09, 0, 0.11, 0.02, 0.08, CARVE, 6);
    }
    for (let i = 0; i < n; i++) {
      const c = s0 + (i + 0.5) * (s1 - s0) / n, h = y1 - y0 - 0.12 - 0.1 * ((i * 7) % 3) / 2, lean = (((i * 5) % 7) - 3) * 0.035, y = y0 + 0.02, k = h / 1.65;
      const P = (x, t) => [c + (x + lean * t) * k, y + t * k];
      const body = [P(-0.2, 0), P(0.24, 0), P(0.19, 0.55), P(0.16, 0.95), P(0.22, 1.28), P(0.07, 1.42), P(-0.07, 1.42), P(-0.22, 1.28), P(-0.14, 0.95), P(-0.17, 0.5)];
      stone(W, body, LSL, 0.1, 0);
      disc(W, c + lean * 1.53 * k, y + 1.53 * k, 0, 0.115 * k, 0, 0.12, LSL, 7);
      const m = i % 2 ? 1 : -1;
      stone(W, [P(m * 0.2, 1.28), P(m * 0.42, 0.95 + 0.35 * (i % 3 === 0)), P(m * 0.36, 0.86 + 0.35 * (i % 3 === 0)), P(m * 0.12, 1.1)], LSL, 0.12, 0);
      for (const f of [-0.08, 0.05]) stone(W, [P(f, 0.03), P(f + 0.05, 0.03), P(f + 0.06, 0.85), P(f + 0.02, 0.85)], TRIM, 0.13, 0.08);
    }
  }
  relief(UW, up(13.2), up(9.25), 13.15, 14.93, 7); relief(UW, up(-9.25), up(-13.2), 13.15, 14.93, 8);
  for (const sd of [1, -1]) {
    const q = [u(1.45, sd), u(12, sd)].sort((a, b) => a - b), r = [u(41.9, sd), u(51.2, sd)].sort((a, b) => a - b);
    relief(UW, ...q, 13.17, 14.95, 17); relief(UW, ...r, 13.17, 14.95, 15);
  }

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
    const foot = light ? [[r * 1.3, y0], [r * 1.3, y0 + 0.14], [r * 1.02, y0 + 0.3]] : [[r * 1.3, y0], [r * 1.34, y0 + 0.06], [r * 1.3, y0 + 0.12], [r * 1.13, y0 + 0.15], [r * 1.12, y0 + 0.2], [r * 1.2, y0 + 0.25], [r * 1.04, y0 + 0.3]];
    kit.lathe(e, n, foot, TRIM, light ? 10 : 20);
    if (!fluted || light) return kit.lathe(e, n, [[r * 1.02, y0 + 0.3], [r, y0 + 2.4], [r * 0.88, y1]], LSL, light ? 10 : 20);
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
      A.box(o.s - 0.2, o.s + 0.2, 14.56, 15.22, 0, 0.24, CARVE); kit.fine(() => A.box(o.s - 0.13, o.s + 0.13, 14.66, 15.1, 0.24, 0.3, CARVE));
      for (const k of [-1, 1]) {
        const e = o.s + k * 1.79, l = Math.min(e, e + k * 0.48), r = Math.max(e, e + k * 0.48);
        A.moulding(l, r, [[12.13, 0], [12.16, 0.04], [12.42, 0.05], [12.5, 0.1], [12.6, 0.14], [12.7, 0.14], [12.71, 0]], TRIM);
        A.box(Math.min(e, e - k * 0.1), Math.max(e, e - k * 0.1), 12.5, 12.7, -0.7, 0.13, TRIM);
        A.moulding(l, r, [[8.0, 0], [8.04, 0.1], [8.16, 0.1], [8.24, 0.05], [8.44, 0.03], [8.46, 0]], TRIM); A.box(l, r, 7.4, 8.0, 0, 0.1, LSL);
        // winged figures in the spandrels
        kit.fine(() => {
          const c = o.s + k * 1.72, y = 14.15;
          A.face([[o.s + k * 2.28, 13.0], [o.s + k * 2.28, 15.1], [o.s + k * 0.55, 15.1], ...range(7, (i) => { const a = (74 - 10.5 * i) * Math.PI / 180; return [o.s + k * 2.14 * Math.cos(a), 12.79 + 2.14 * Math.sin(a)]; })], 0.01, MID);
          stone(A, [[c - k * 0.1, y - 0.55], [c + k * 0.3, y - 0.75], [c + k * 0.42, y + 0.1], [c + k * 0.2, y + 0.5], [c - k * 0.25, y + 0.55], [c - k * 0.05, y + 0.1]], CARVE, 0.12, 0);
          stone(A, [[c - k * 0.3, y + 0.62], [c + k * 0.35, y + 0.5], [c + k * 0.44, y + 0.95], [c - k * 0.1, y + 0.9]], CARVE, 0.09, 0);
          stone(A, [[c - k * 0.75, y + 0.78], [c - k * 0.2, y + 0.62], [c - k * 0.1, y + 0.85], [c - k * 0.8, y + 0.95]], CARVE, 0.08, 0);
          disc(A, c + k * 0.05, y + 0.62, 0, 0.13, 0, 0.16, CARVE, 7);
        });
      }
      // the low front between the piers, pale in the picture of 1893
      A.box(o.s - 1.79, o.s + 1.79, 7.4, 7.62, -0.5, 0.12, LSN);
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
    kit.wall([[back, 8.4], [back, -8.4]]).rect(0, 16.8, 7.4, 15.3, 0, SHADE);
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
        kit.lathe(e, n, light ? [[0.19, 8.15], [0.17, 9.6], [0.16, 12.14]] : [[0.24, 8.15], [0.24, 8.3], [0.17, 8.36], [0.17, 9.6], [0.15, 12.0], [0.2, 12.06], [0.2, 12.14]], LSL, light ? 6 : 12);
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
    back.rect(0, len, 7.4, 15.3, 0, DEEP);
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
  const toothed = (a, b) => {
    const n = Math.max(1, Math.round((b - a) / 0.8));
    for (let i = 0; i < n; i++) { const c = a + (i + 0.5) * (b - a) / n; 
      if (!light) UW.box(c - 0.15, c + 0.15, 16.87, 17.0, 0.18, 0.66, SOOT);
      else { UW.rect(c - 0.15, c + 0.15, 16.87, 17.0, 0.66, SOOT); UW.poly([[c - 0.15, 16.87, 0.18], [c + 0.15, 16.87, 0.18], [c + 0.15, 16.87, 0.66], [c - 0.15, 16.87, 0.66]], SOOT); }
    }
    kit.fine(() => { const k = Math.round((b - a) / 0.24); for (let i = 0; i < k; i++) { const c = a + (i + 0.5) * (b - a) / k; UW.poly([[c - 0.07, 16.63, 0.19], [c + 0.07, 16.63, 0.19], [c + 0.07, 16.79, 0.19], [c - 0.07, 16.79, 0.19]], LS); UW.poly([[c - 0.07, 16.63, 0.1], [c + 0.07, 16.63, 0.1], [c + 0.07, 16.63, 0.19], [c - 0.07, 16.63, 0.19]], UNDER); } });
  };
  const turns = [0, ...UW.at.slice(1, -1), UL];
  for (let i = 0; i < turns.length - 1; i++) if (turns[i + 1] - turns[i] > 1) toothed(turns[i] + 0.1, turns[i + 1] - 0.1);

  /** A palm-leaf finial's outline about (0, 0): round head on a spreading foot. */
  const palm = (w, h, n) => [[-w * 1.15, 0], [w * 1.15, 0], [w * 0.62, h * 0.3], ...arcPts(0, h - w, w, -25, 205, n), [-w * 0.62, h * 0.3]];
  function slab(W, ring, s, y, z, t, m) {
    const r = ring.map(([a, b]) => [a + s, b + y]);
    W.face(r, z + t / 2, m); if (light) return;
    for (const tri of [r.slice().reverse()]) { const v = tri.map(([a, b]) => [a, b, z - t / 2]); for (let i = 1; i < v.length - 1; i++) { const q = [v[0], v[i], v[i + 1]].map((p) => V(W, ...p)); kit.tri(q[0], q[1], q[2], m); } }
    r.forEach((a, i) => { const b = r[(i + 1) % r.length]; W.poly([[a[0], a[1], z - t / 2], [b[0], b[1], z - t / 2], [b[0], b[1], z + t / 2], [a[0], a[1], z + t / 2]], m); });
  }
  const big = palm(0.2, 0.5, light ? 4 : 7), small = palm(0.085, 0.28, 3), corner = palm(0.27, 0.9, light ? 5 : 9);
  function cresting(a, b) {
    const z = 0.72, n = Math.max(1, Math.round((b - a) / 1.605)), st = (b - a) / n;
    UW.box(a, b, 17.48, 17.68, z - 0.06, z + 0.06, CREST, { back: true });
    for (let i = 0; i < n; i++) {
      const c = a + (i + 0.5) * st; slab(UW, big, c, 17.67, z, 0.1, CREST);
      kit.fine(() => { for (const k of [-1, 1]) slab(UW, [[0, 0], [0.42, 0], [0.1, 0.1], [0, 0.2]].map(([x, y]) => [k * x, y]), c + k * 0.16, 17.67, z, 0.1, CREST); });
      if (i < n - 1) slab(UW, small, a + (i + 1) * st, 17.67, z, 0.09, CREST);
    }
  }
  for (let i = 0; i < turns.length - 1; i++) {
    const [a, b] = [turns[i], turns[i + 1]]; if (b - a < 1 || (a >= c0 - 0.1 && b <= c1 + 0.1)) continue;
    cresting(a < 0.1 ? 0 : a - 0.45, b > UL - 0.1 ? UL : b + 0.45);
  }
  // the corner leaves stand on both faces
  const leaf = (e, n, deg, ring = corner) => kit.at(e, n, deg, () => { for (const d of [0, 90]) kit.at(0, 0, d, () => { const W = kit.wall([[-1, 0], [1, 0]]); slab(W, ring, 1, 0, 0, 0.14, CREST); }); }, 17.6);
  const q = 0.6;
  for (const sd of [1, -1]) for (const [e, n] of [[TU - q, HG - TU + q], [D - TU + q, HG - TU + q], [R0 - TU + q, HG - TU + q], [R1 + TU - q, HG - TU + q]]) leaf(e, sd * n, 0, e > 1 && e < 45 ? palm(0.19, 0.68, light ? 4 : 7) : corner);

  // ---------------------------------------------------------------- the gable
  const f = PU + TU, yl = (v) => AP - SL * Math.abs(v);
  kit.tri([f, 14.2, 17.2], [f, -14.2, 17.2], [f, 0, 17.2 + 14.2 * 0.398], LSN);
  ashlar(kit.wall([[f, 14], [f, -14]]), 0, 28, 17.3, 22.2, PALES, { seed: 5, keep: (p, q, y0, y1) => y1 < AP - 1.15 - SL * Math.max(Math.abs(p - 14), Math.abs(q - 14)) });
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
    kit.fine(() => { for (let v = 0.12; v < 13; v += 0.24) block(v, 0.14, 0.82, 0.98, 0.1, 0.19, LS); });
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
  {
    const W = kit.wall([[f - 0.72, 2], [f - 0.72, -2]]); finial(W, 2, AP - 0.02, APEX, 0.53, 1.18, [-1, 1], 1);
    for (const sd of [1, -1]) {
      const C = kit.wall([[f - 0.72, sd * 14.87 + 2], [f - 0.72, sd * 14.87 - 2]]);
      finial(C, 2, 17.96, FOOT1, 0.55, 0.53, [sd]);
      C.box(Math.min(2, 2 + sd * 1.13), Math.max(2, 2 + sd * 1.13), 17.4, 17.97, -0.25, 0.16, CARVE, { back: true });
      const S = kit.wall(sd < 0 ? [[f - 2.8, -14.8], [f + 3, -14.8]] : [[f + 3, 14.8], [f - 2.8, 14.8]]);
      const s = sd < 0 ? 2.45 : 3.35; finial(S, s, 17.96, FOOT1.map(([x, y]) => [x * 0.84, y]), 0.6, 0.6, [-1, 1]);
      S.box(s - 0.97, s + 0.97, 17.45, 17.97, -0.3, 0.16, CARVE, { back: true });
    }
  }

  // ---------------------------------------------------------------- roofs
  const eave = 17.47;
  for (const sd of [1, -1]) {
    const e = PE - 0.02, P = (x, v) => [x, sd * v, yl(v) - 0.03];
    const quad = (a, b, c, d, m) => (sd > 0 ? kit.quad(a, b, c, d, m) : kit.quad(d, c, b, a, m));
    quad(P(f - 0.9, 0), P(f - 0.9, e), P(ROOF_BACK, e), P(ROOF_BACK, 0), ROOF);
    quad(P(ROOF_BACK, 0), P(ROOF_BACK, KV + 0.35), P(KU + 0.3, KV + 0.35), P(KU + 0.3, 0), ROOF);
    const Q = (x, v, h = 0.05) => [x, sd * v, yl(v) + h];   // standing glass over the stair hall and the front rooms
    quad(Q(0.5, 1), Q(0.5, 8.5), Q(12.4, 8.5), Q(12.4, 1), LIGHTS);
    kit.fine(() => { for (let x = f; x < ROOF_BACK; x += 1.2) kit.bar([x, sd * 0.05, yl(0.05)], [x, sd * 14.9, yl(14.9)], 0.035, ROOF); for (const v of [1, 3.5, 6, 8.5]) kit.bar([0.5, sd * v, yl(v) + 0.06], [12.4, sd * v, yl(v) + 0.06], 0.05, ROOF); });
  }
  kit.bar([f - 0.8, 0, AP - 0.02], [KU + 0.3, 0, AP - 0.02], 0.09, ROOF, 4);
  // behind the cresting: low copper hips with glass along the ridge
  const hip = (e0, e1, n0, n1, h, along) => {
    const pts = along ? [[e0, n0], [e1, n0], [e1, n1], [e0, n1]] : [[e1, n0], [e1, n1], [e0, n1], [e0, n0]], half = (along ? n1 - n0 : e1 - e0) / 2;
    kit.gable(...pts, eave, eave + h, COPPER, { hip: half });
    const g = 0.06, at = (x, t) => { const c = along ? (n0 + n1) / 2 : (e0 + e1) / 2; return along ? [x, c + t] : [c + t, x]; }, [a, b] = along ? [e0 + half + 1, e1 - half - 1] : [n0 + half + 1, n1 - half - 1];
    for (const k of [-1, 1]) { const y = (t) => eave + h * (1 - Math.abs(t) / half) + g, p = [[a, k * 0.5], [b, k * 0.5], [b, k * half * 0.62], [a, k * half * 0.62]].map(([x, t]) => [...at(x, t), y(t)]); kit.quad(...((k > 0) === along ? p : p.slice().reverse()), LIGHTS); }
  };
  const hu = HG - TU;
  for (const sd of [1, -1]) {
    const [a, b] = sd > 0 ? [CV, hu] : [-hu, -CV];
    hip(TU, D - TU, a, b, 2, true);
    const [c, d] = sd > 0 ? [9, 44] : [-44, -9]; hip(TU, WU, c, d, 1.7, false);
    kit.flat([[WU, sd * 28.8], [16.6, sd * 32.2], [WU, sd * 32.2]], eave, COPPER);
  }

  // ---------------------------------------------------------------- the court side
  for (const sd of [1, -1]) {
    const pts = [[D, CV], [16.6, CV], [WU, 28.8], [WU, KV]], W = kit.wall(sd < 0 ? pts.map(([a, b]) => [a, -b]) : pts.slice().reverse());
    const s = (x, v) => near(W, x, sd * v), ops = [];
    for (const x of [21.5, 28.5, 35.5, 42.5]) for (const k of [-0.85, 0.85]) for (const [y, h] of [[2.5, 3.2], [8.6, 3.4], [-0.7, 1.3]]) ops.push({ s: s(x + k, CV), w: 1.25, y, h });
    for (const v of [13.5, 18.5, 23.5]) for (const k of [-0.85, 0.85]) ops.push({ s: s(WU, v + k), w: 1.25, y: 12.6, h: 2.6 });
    ops.push({ s: s(14.9, 30.5), w: 1.5, y: 8.6, h: 3.4 }, { s: s(14.9, 30.5), w: 1.5, y: 2.5, h: 3.2 });
    W.skin({ y0: -2.2, y1: 17.1 }, COURT, plain(W, ops.filter((o) => !light || o.y > 0).map((o) => ({ ...o, head: light ? 'flat' : 'seg', reveal: 0.18, sill: { m: LSL }, sash: { frame: M.paintCream } }))));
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
    for (let x = 18; x < 47; x += 5.6) for (const v of [n0, n1]) ops.push({ s: sN(x, v), w: 1.5, y: 4.6, h: 2.1, sash: { frame: M.paintCream, lights: [1, 1] } });
    for (const k of [-5.5, 0, 5.5]) ops.push({ s: sN(u1, mid + k), w: 2.4, y: -1.0, h: 3, sash: { type: 'door', frame: PINE, lights: [1, 1], solid: 1 } }, { s: sN(u1, mid + k), w: 1.8, y: 4.6, h: 2.1, sash: { frame: M.paintCream, lights: [1, 1] } });
    W.skin({ y0: -1.3, y1: ev }, PINE, plain(W, ops.filter((o) => !light || o.y > 0).map((o) => ({ ...o, reveal: 0.1, sill: o.y > 0 ? { m: PINE, h: 0.08 } : null }))));
    kit.fine(() => { for (const s of W.at.slice(0, 4)) W.box(s, s + 0.16, -1.1, ev, 0, 0.04, PINE); W.box(0, W.length, 3.9, 4.05, 0, 0.05, PINE); });
    const over = 0.4, a = [u0, sd * (n0 - over)], b = [u1 + over, sd * (n0 - over)], c = [u1 + over, sd * (n1 + 0.3)], d = [u0, sd * (n1 + 0.3)];
    const box = sd > 0 ? [a, b, c, d] : [d, c, b, a];
    kit.gable(...box, ev, rg, FELT, { ends: PINE });
    kit.flat(box, ev - 0.01, PINE, { down: true });
    // a lantern along the ridge
    const m0 = 18, m1 = 45, L1 = kit.wall([[m0, sd * mid - 1.8], [m1, sd * mid - 1.8], [m1, sd * mid + 1.8], [m0, sd * mid + 1.8]], { closed: true });
    L1.skin({ y0: 10.8, y1: 12.5 }, PINE, plain(L1, range(9, (i) => i).flatMap((i) => [1.5, 1.5 + 27 + 3.6].map((o) => ({ s: o + i * 3, w: 2.2, y: 11.35, h: 0.9, reveal: 0.06, sash: { frame: M.paintCream, lights: [1, 1, 1] } })))));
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
