// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The Montauk Block, 111-117 Monroe Street, north side between Dearborn and Clark
 * (Burnham & Root, 1881-82; pulled down in 1902).
 *
 * Origin: the building's southwest corner on the Monroe Street lot line; u east, v north, metres
 * over the sidewalk. Width 89 ft, from Robinson's atlas of 1886. Heights and depth: solved from
 * J. W. Taylor's photograph from the southwest, which fits a width of 27.13 m and a west wall of
 * 19.1 m to a few pixels. Andreas's engraving of 1882-86 gives the brickwork, the cornice, the
 * ornament and the east wall.
 */
import { outline, mat, M as STOCK, FAMILY as F } from '../city-kit-1893.js';
import { relief, lay } from './carved-relief.js';

const brick = mat('#7a5146', F.pressed), plain = mat('#744b41', F.pressed), deep = mat('#4e2c25', F.carved), night = mat('#2a1a17', F.carved), dusty = mat('#6f594f', F.carved), pale = mat('#7d4c40', F.carved), terra = mat('#6f4338', F.carved);
const party = mat('#7f584c', F.pressed), coping = mat('#857a71', F.carved), stone = mat('#a79f94', F.carved), iron = mat('#4a4744', F.iron), ironPale = mat('#77736d', F.iron);
const joint = mat('#56352d', F.carved);
const sash = mat('#3a2c25', F.signpaint), shutter = mat('#57463d', F.signpaint), lead = mat('#63625f', F.iron), canvas = mat('#c2baa9', F.cloth), linen = mat('#b5ac98', F.cloth), canvasDim = mat('#7c7266', F.cloth);
const SASH = { frame: sash, lights: [1] };

const U = 27.13, VW = 19.16, VE = 20.66, UR = 13.48;        // width, west and east depths, where the rear steps
const BL = 6.4, BR = 17.5, OUT = 0.42;                       // the centre bay
const B = [2.83, 8.61, 12.99, 17.06, 21.0, 24.7, 28.5, 32.26, 36.0], CB = 39.9, TOP = 42.45, ROOF = 41.1;
// each storey over its belt: p plain with arched hoods, r windows set in tall shallow recesses
const KIND = ['first', 'r', 'r', 'p', 'r', 'r', 'p', 'r', 'p'];
const STEP = 0.96; // rise of the steps in the passage
const AXIS = 11.85;                                          // the entrance
const WIN = [2.15, 5.0, 9.05, 11.85, 14.6, 19.1, 21.75, 24.55], EAST = [3.07, 7.9, 12.7, 17.57], W0 = 1.66;

export function draw(kit) {
  const { light, M } = kit;
  const W = kit.wall([[0, VW], [0, 0], [BL, 0], [BL, -OUT], [BR, -OUT], [BR, 0], [U, 0], [U, VE], [UR, VE], [UR, VW]], { closed: true });
  const fr = (u) => VW + u + (u > BL ? OUT : 0) + (u > BR ? OUT : 0), ea = (v) => VW + U + 2 * OUT + v, we = (v) => VW - v, re = (u) => W.at[7] + (U - u) + (u < UR ? VE - VW : 0);
  const poly = (pts, m) => W.poly(pts, m);
  const ringOf = (o) => outline({ ...o, steps: light ? 4 : 8 });
  const seg = (s, y, top, w = W0) => ({ s, w, y, h: top - y, head: 'seg', rise: w * 0.2, steps: 8 });

  const boss = (s, y, r, z, m, n = 6) => { for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n, b = 2 * Math.PI * (i + 1) / n; poly([[s + r * Math.cos(a), y + r * Math.sin(a), z], [s + r * Math.cos(b), y + r * Math.sin(b), z], [s, y, z + r * 0.7]], m); } };
  /** A raised ribbon winding in to a bud. */
  const scroll = (s, y, r, z, m, turn = 1, a0 = 0, n = 10, t0 = 0.24) => {
    const at = (i, e) => { const t = i / n, a = a0 + turn * 2 * Math.PI * 1.25 * t, q = r * (1 - 0.72 * t) * e; return [s + q * Math.cos(a), y + q * Math.sin(a)]; };
    for (let i = 0; i < n; i++) {
      const h = z + r * 0.16, k = [1, 1 - t0, 1 - 2 * t0].map((e) => [at(i, e), at(i + 1, e)]);
      for (const q of [[[...k[0][0], z], [...k[0][1], z], [...k[1][1], h], [...k[1][0], h]], [[...k[1][0], h], [...k[1][1], h], [...k[2][1], z], [...k[2][0], z]]]) poly(turn > 0 ? q : q.reverse(), m);
    }
    boss(s, y, r * 0.24, z, m);
  };

  /* ---- openings ---- */
  // one light over one, as the photograph and the engraving show, with a linen shade drawn part way in most
  const glass = (o, z, m, reveal = 0.26) => sashWindow(kit, W, { ...o, reveal }, m, z);
  /** One storey of one front: the wall, its belts' sills and its windows. */
  function storey(k, s0, s1, list) {
    const y0 = B[k], y1 = k < 8 ? B[k + 1] : CB + 0.1, kind = KIND[k], w = W0;
    if (!list.length) { W.rect(s0, s1, y0, y1, 0, brick); return; }
    if (kind !== 'r') {
      const os = list.map((s) => seg(s, y0 + 0.06, kind === 'first' ? 7.25 : y1 - 0.77, w));
      W.face([[s0, y0], [s1, y0], [s1, y1], [s0, y1]], 0, brick, os.map(ringOf));
      os.forEach((o) => { glass(o, 0, plain); arch(o, 0, 0.4); });
      return;
    }
    const top = y1 - 0.4, hole = (s) => [[s - w / 2, y0 + 0.002], [s + w / 2, y0 + 0.002], [s + w / 2, top], [s - w / 2, top]], d = 0.2;
    W.face([[s0, y0], [s1, y0], [s1, y1], [s0, y1]], 0, brick, list.map(hole));
    list.forEach((s) => {
      const a = s - w / 2, b = s + w / 2, o = seg(s, y0 + 0.06, y1 - 0.95, w - 0.1);
      poly([[a, y0, -d], [a, y0, 0], [a, top, 0], [a, top, -d]].reverse(), plain); poly([[b, y0, 0], [b, y0, -d], [b, top, -d], [b, top, 0]].reverse(), plain);
      W.face(hole(s), -d, plain, [ringOf({ ...o, y: o.y })]); glass(o, -d, plain, 0.16);
      // the head steps out to the wall in courses over a flat arch of bricks on end
      if (light) poly([[a, top - 0.3, -d], [b, top - 0.3, -d], [b, top, 0], [a, top, 0]], deep);
      else for (let i = 0; i < 3; i++) W.box(a, b, top - 0.3 + i * 0.1, top - 0.19 + i * 0.1, -d, -d + 0.05 * (i + 1), plain);
      arch(o, -d, 0.24, b - a);
    });
  }
  /** Bricks on end round a flat arched head. */
  function arch(o, z, t = 0.3, limit = 0) {
    kit.fine(() => {
      const r = o.rise, R = (o.w * o.w / 4 + r * r) / (2 * r), cy = o.y + o.h - R, half = Math.asin(o.w / 2 / R) * (limit ? 1 : 1.1), n = 11;
      for (let i = 0; i < n; i++) {
        const a = -half + 2 * half * i / n + 0.008, b = -half + 2 * half * (i + 1) / n - 0.008, P = (q, e) => [o.s + e * Math.sin(q), cy + e * Math.cos(q), z + 0.014];
        poly([P(b, R), P(b, R + t), P(a, R + t), P(a, R)], i % 2 ? pale : terra);
      }
    });
  }

  const F0 = fr(0), F1 = fr(BL - 1e-4), F2 = fr(BL + 1e-4), F3 = W.at[4], F4 = W.at[5], F5 = W.at[6], E1 = W.at[7];
  for (let k = 0; k < 9; k++) {
    storey(k, F0, W.at[2], WIN.slice(0, 2).map(fr));
    if (k) storey(k, W.at[3], F3, WIN.slice(2, 5).map(fr)); // the entrance storey of the bay is drawn below
    storey(k, F4, F5, WIN.slice(5).map(fr));
    storey(k, F5, E1, EAST.map(ea));
    W.rect(W.at[2], W.at[3], B[k], k < 8 ? B[k + 1] : CB, 0, brick); W.rect(F3, F4, B[k], k < 8 ? B[k + 1] : CB, 0, brick);
  }
  void F1; void F2;

  /* ---- belts: under the sills, round the front and the east side ---- */
  const r0 = F0 - 0.16, r1 = E1;
  B.forEach((y, k) => {
    if (!k) return;
    W.moulding(r0, r1, light ? [[y - 0.34, 0], [y - 0.1, 0.17], [y + 0.04, 0.17], [y + 0.07, 0]] : [[y - 0.4, 0], [y - 0.38, 0.05], [y - 0.27, 0.06], [y - 0.24, 0.1], [y - 0.15, 0.11], [y - 0.1, 0.18], [y + 0.03, 0.18], [y + 0.07, 0]], k === 1 ? pale : terra);
  });
  // the broad sill over the ground storey, paler with dust, on a course of bricks on end
  const gaps = [[r0, fr(AXIS - 1.55)], [fr(AXIS + 1.55), r1]];
  for (const [a, b] of gaps) {
    W.moulding(a, b, light ? [[2.3, 0], [2.42, 0.24], [2.56, 0.28]] : [[2.3, 0.05], [2.34, 0.1], [2.38, 0.1], [2.4, 0.2], [2.44, 0.24], [2.52, 0.28], [2.57, 0.28]], terra);
    W.moulding(a, b, [[2.57, 0.28], [2.6, 0.25], [2.74, 0.16], [2.76, 0.12], [2.92, 0]], dusty);
    W.moulding(a, b, [[1.98, 0], [1.99, 0.05], [2.3, 0.05], [2.31, 0.02]], terra);
    kit.fine(() => { for (let s = a + 0.05; s < b - 0.1; s += 0.17) W.rect(s, s + 0.015, 2.0, 2.3, 0.054, deep); });
  }

  /* ---- ground storey: brick laid in sunk courses, spreading a little at the foot ---- */
  const ground = (s0, s1, list) => {
    const os = list.map(([s, w, , y = 0.06, flat]) => flat ? { s, w, y, h: 2.24 - y, head: 'flat' } : { ...seg(s, y, 1.96, w), rise: 0.16 });
    W.face([[s0, 0], [s1, 0], [s1, B[0]], [s0, B[0]]], 0, brick, os.map(ringOf).map((r) => r.map(([s, y]) => [s, Math.max(0.003, y)])));
    os.forEach((o, i) => { const door = list[i][2]; W.opening({ ...o, reveal: 0.3, steps: light ? 4 : 8, sash: door ? { type: 'door', frame: sash, lights: o.w > 1.3 ? [1, 1] : [1], solid: 0.35, transom: 0 } : { type: 'plate', frame: sash, lights: [1], panel: 0.3 } }, plain, 0);
      W.face(ringOf({ ...o, w: o.w - 0.02 }), -1.4, kit.M.dark); });
    const cuts = [s0, ...os.flatMap((o) => [o.s - o.w / 2, o.s + o.w / 2]).sort((a, b) => a - b), s1];
    for (let i = 0; i < cuts.length; i += 2) if (cuts[i + 1] - cuts[i] > 0.05) {
      W.moulding(cuts[i], cuts[i + 1], [[0, 0.16], [0.12, 0.14], [0.3, 0.06], [0.5, 0]], plain);
      // the brick stands a little forward over the foot, its sunk courses drawn as lines so that jambs and corners run clean
      kit.fine(() => { const a = cuts[i], b = cuts[i + 1]; W.box(a, b, 0.45, 1.98, 0, 0.036, brick); for (let y = 0.5; y < 1.95; y += 0.21) W.rect(a, b, y, y + 0.03, 0.039, joint); });
    }
  };
  ground(F0, W.at[2], [[fr(2.15), 1.66], [fr(5.0), 1.66, true]]);
  ground(W.at[3], fr(AXIS - 1.55), [[fr(8.5), 1.2, true]]); ground(fr(AXIS + 1.55), F3, [[fr(15.2), 1.2, true]]);
  ground(F4, F5, [[fr(19.1), 1.66], [fr(21.75), 1.66, true], [fr(24.55), 1.66]]);
  ground(F5, E1, [[ea(3.07), 1.5, false, 0.06, true], [ea(8.0), 2.4, true, 0.06, true], [ea(12.7), 1.5, false, 0.06, true], [ea(17.57), 1.5, false, 0.06, true]]);
  kit.fine(() => kit.prism([[U, -0.036], [U + 0.036, -0.036], [U + 0.036, 0], [U, 0]], 0.45, 1.98, brick));
  passage(kit);
  W.rect(W.at[2], W.at[3], 0, B[0], 0, brick); W.rect(F3, F4, 0, B[0], 0, brick);

  entrance(kit, { W, fr, seg, ringOf, glass, arch, scroll, boss });

  /* ---- cornice and parapet ---- */
  const prof = light ? [[39.9, 0], [40.1, 0.12], [40.9, 0.16], [41.1, 0.42], [41.3, 0.44], [41.4, 0.2], [41.95, 0.2], [42.1, 0.36], [TOP, 0.38], [TOP, -0.35]]
    : [[39.9, 0], [39.95, 0.06], [40.05, 0.13], [40.18, 0.12], [40.2, 0.05], [40.62, 0.05], [40.64, 0.1], [40.7, 0.11], [40.72, 0.16], [41.04, 0.18], [41.06, 0.4], [41.14, 0.46], [41.28, 0.47], [41.33, 0.28], [41.42, 0.22], [41.58, 0.2], [41.62, 0.25], [41.7, 0.25], [41.74, 0.2], [42.04, 0.2], [42.1, 0.3], [42.2, 0.33], [42.24, 0.4], [TOP, 0.42], [TOP, -0.35]];
  W.moulding(F0 - 0.28, E1 + 0.28, prof, terra);
  kit.fine(() => {
    for (const [a, b] of [[F0, W.at[2]], [W.at[3], F3], [F4, F5], [F5, E1]]) {
      const n = Math.round((b - a) / 0.62); for (let i = 0; i < n; i++) { const s = a + (i + 0.5) * (b - a) / n; W.box(s - 0.2, s + 0.2, 40.74, 41.02, 0.1, 0.36, pale); }
      const m = Math.round((b - a) / 0.95); for (let i = 0; i < m; i++) { const s = a + (i + 0.5) * (b - a) / m; boss(s, 40.41, 0.14, 0.05, deep, 8); boss(s, 40.41, 0.07, 0.11, pale, 6); }
    }
  });

  /* ---- moulded ornaments beside the windows ---- */
  kit.fine(() => {
    const rosette = (s, y) => { const k = 0.8; boss(s, y, 0.6 * k, 0.004, night, 14); for (let i = 0; i < 12; i++) { const a = 2 * Math.PI * i / 12, c = Math.cos(a), q = Math.sin(a), P = (r, t, z) => [s + k * (r * c - t * q), y + k * (r * q + t * c), k * z]; poly([P(0.15, 0, 0.3), P(0.42, -0.1, 0.2), P(0.56, 0, 0.12), P(0.42, 0, 0.26)], pale); poly([P(0.15, 0, 0.3), P(0.42, 0, 0.26), P(0.56, 0, 0.12), P(0.42, 0.1, 0.2)], pale); } boss(s, y, 0.12, 0.24, terra, 8); };
    const cross = (s0, y0) => { const e = 1.25, on = (q) => q.map(([a, h]) => [s0 + a * e, y0 + h * e]), shape = (g) => [[-0.16 - g, -0.58 - g], [0.16 + g, -0.58 - g], [0.06 + g, -0.13 - g], [0.3 + g * 1.4, 0], [0.06 + g, 0.13 + g], [0.11 + g, 0.46 + g], [-0.11 - g, 0.46 + g], [-0.06 - g, 0.13 + g], [-0.3 - g * 1.4, 0], [-0.06 - g, -0.13 - g]]; W.face(on(shape(0.055)), 0.05, night); W.face(on(shape(0)), 0.08, pale); boss(s0, y0, 0.16, 0.08, night, 8); boss(s0, y0, 0.08, 0.17, pale, 6); };
    const spray = (s, y) => { const e = 1.5; W.box(s - 0.07, s + 0.07, y - 0.85 * e, y + 0.25 * e, 0, 0.09, night); for (const k of [-1, 1]) { scroll(s + k * 0.29 * e, y + 0.14 * e, 0.28 * e, 0.012, night, k, k > 0 ? Math.PI : 0); scroll(s + k * 0.17 * e, y - 0.45 * e, 0.18 * e, 0.012, night, -k, 0); } W.poly([[s - 0.18, y + 0.3, 0.05], [s + 0.18, y + 0.3, 0.05], [s, y + 0.93, 0.05]], night); };
    const pair = [fr(7.15), fr(16.75)], east = [ea(5.5), ea(10.3), ea(15.1)];
    for (const s of [...pair, ...east]) { rosette(s, 39.15); cross(s, 30.95); spray(s, 19.45); }
    for (const s of east) spray(s, 7.35);
  });

  west(kit, { W, we, seg, ringOf });
  rear(kit, { W, re, ringOf, seg });
  ladder(kit);
  roof(kit);
  // folding canvas hoods under the arches of three windows, hinged at the jambs, with striped sides
  for (const [u, w, foot, R] of [[2.15, 1.5, 5.72, 1.28], [5.0, 1.5, 5.72, 1.28], [8.5, 1.0, 4.6, 0.8]]) {
    const s = fr(u), n = light ? 4 : 14, fold = light ? 1 : 3, open = 0.4, P = (i, f, e = 1) => { const a = Math.PI * i / n, q = Math.pow(Math.sin(a), 0.7) * R * e; return [s - w / 2 * Math.cos(a), foot + q * Math.cos(f), -0.16 + q * Math.sin(f)]; };
    const both = (q, m) => { poly(q, m); poly(q.slice().reverse(), m); };
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < fold; k++) both([P(i, open * k / fold), P(i + 1, open * k / fold), P(i + 1, open * (k + 1) / fold), P(i, open * (k + 1) / fold)], i % 2 ? canvas : linen);
      // a narrow band hangs from the front hoop, its lower edge in shallow scallops
      const a = P(i, open), b = P(i + 1, open), hang = (t, d) => { const q = a.map((v, j) => v + (b[j] - v) * t), k = (q[0] - s) / (w / 2); return [q[0] - 0.55 * k * d, q[1] - d * (1 - 0.55 * Math.abs(k)), q[2] + 0.015]; }, m = i % 2 ? canvas : linen;
      if (light) both([a, b, hang(1, 0.13), hang(0, 0.13)], m); else both([a, b, ...[1, 0.75, 0.5, 0.25, 0].map((t) => hang(t, 0.085 + 0.035 * Math.sin(Math.PI * t)))], m);
    }
    // long narrow striped sides hang straight, the far one turned out to the street and the near one folded to its jamb
    for (const k of [-1, 1]) {
      const e = light ? 1 : 13, top = foot + R * (k > 0 ? 0.68 : 0.3), L = R * (k > 0 ? 1.12 : 0.88), x = s + k * (w / 2 - 0.01), g = R * (k > 0 ? 0.21 : 0.02), at = (t, f) => [x + k * 0.015 * f, top - L * t - 0.11 * f * (1 - t), -0.1 + (g + 0.1) * f * (t > 0.86 ? 1 - 2.4 * (t - 0.86) : 1)];
      for (let i = 0; i < e; i++) { const a = i / e, b = (i + 1) / e; both(light ? [at(a, 0), at(a, 1), at(b, 1), at(b, 0)] : [at(a, 0), at(a, 1), at((a + b) / 2, 1.07), at(b, 1), at(b, 0)], i % 2 ? canvasDim : canvas); }
    }
  }
  // a small white board on the corner of the bay; its words cannot be read
  kit.fine(() => W.box(W.at[2] - 0.85, W.at[2] - 0.05, 2.24, 2.56, 0.26, 0.31, mat('#d8d4c8', F.signpaint)));
}

/** A double-hung window of two plain sheets; phones get the kit's flat pane. */
function sashWindow(kit, W, o, m, z) {
  const { light, M } = kit;
  if (light) { W.opening({ ...o, steps: 4, sash: SASH }, m, z); return; }
  W.opening({ ...o, steps: 8, sash: { type: 'plate', frame: sash, lights: [1] } }, m, z);
  const g = z - o.reveal, l = o.s - o.w / 2, r = o.s + o.w / 2, top = o.y + o.h, mid = o.y + (o.h - (o.rise ?? 0) * 0.5) * 0.5, seed = Math.sin(o.s * 12.9 + o.y * 7.7) * 43758.5, pick = seed - Math.floor(seed);
  W.face(outline({ ...o, steps: 8 }), g - 0.16, M.dark);
  W.box(l, r, mid - 0.045, mid + 0.045, g - 0.03, g + 0.015, sash);
  W.box(l, r, o.y, o.y + 0.09, g - 0.03, g + 0.015, sash);
  const down = [0.5, 0.5, 0.36, 0.62, 0.5, 0, 0.44][Math.floor(pick * 7)];
  if (down) W.rect(l + 0.05, r - 0.05, top - o.h * down, top - (o.rise ?? 0) * 0.55, g - 0.1, linen);
}

/** The panel beside the arch, as the engraving draws it: a stem from a leaf by the arch rolls into one scroll and runs on into a second. */
function scrollPair(w = 2.95, h = 1.22) {
  const R = relief(w, h, 170), TAU = 2 * Math.PI;
  const coil = (x, y, r, a0, turn, turns) => Array.from({ length: 41 }, (_, i) => { const t = i / 40, a = a0 + turn * TAU * turns * t, q = r * (1 - 0.74 * t); return [x + q * Math.cos(a), y + q * Math.sin(a)]; });
  const c1 = [1.18, 0.56, 0.42], c2 = [2.08, 0.58, 0.43];
  // the stem: out of a leaf beside the first coil, and over from the first to the second
  R.tube([[0.34, 0.2], [0.5, 0.15], [0.66, 0.17], [0.78, 0.3], [0.765, 0.45], [0.76, 0.56]], 0.03, 0.075, { flat: 1.1 });
  R.tube(coil(...c1, Math.PI, -1, 1.35), 0.08, 0.045, { flat: 1.15 });
  R.tube([[1.25, 0.1], [1.42, 0.12], [1.56, 0.24], [1.63, 0.42], [1.65, 0.58]], 0.045, 0.08, { flat: 1.1 });
  R.tube(coil(...c2, Math.PI, -1, 1.35), 0.085, 0.045, { flat: 1.15 });
  for (const [x, y] of [c1, c2]) { R.ball(x, y, 0.1, 0.11); R.eye(x + 0.13, y - 0.09, 0.03); R.eye(x - 0.15, y + 0.03, 0.028); }
  for (const [x, y, a, l, b, q] of [[0.44, 0.17, 2.3, 0.4, 0.22, 0.4], [0.4, 0.18, 3.5, 0.3, 0.16, -0.3], [0.74, 0.35, 2.1, 0.38, 0.2, -0.5], [1.0, 0.93, 2.5, 0.34, 0.18, 0.5], [1.36, 0.94, 0.7, 0.34, 0.17, -0.5], [1.5, 0.3, -0.5, 0.36, 0.18, 0.4], [1.3, 0.13, 3.5, 0.34, 0.16, 0.4], [1.86, 0.97, 2.5, 0.32, 0.17, 0.5], [2.34, 0.93, 0.35, 0.46, 0.22, -0.6], [2.48, 0.72, -0.35, 0.42, 0.22, -0.5], [2.42, 0.34, -0.5, 0.44, 0.2, 0.5], [2.1, 0.16, 3.4, 0.34, 0.16, 0.3]]) R.leaf(x, y, a, l * 1.1, b * 1.3, { bend: q, top: b * 0.45 });
  for (const [x, y, r] of [[0.15, 0.42, 0.06], [2.74, 0.26, 0.065], [2.79, 0.92, 0.055]]) R.ball(x, y, r, r);
  return R;
}
/** The bay's first storey: the arched way in, its stair, the small windows, panels and balcony. */
function entrance(kit, { W, fr, seg, ringOf, glass, arch, scroll, boss }) {
  const { light, M } = kit, c = fr(AXIS), hw = 1.55, s0 = W.at[3], s1 = W.at[4], spring = 6.2, door = { s: c, w: 2 * hw, y: 0, h: spring + hw, head: 'round', steps: light ? 8 : 20 };
  const small = [fr(8.5), fr(15.2)].map((s) => seg(s, 3.15, 5.5, 1.16));
  const head = outline(door).slice(2);
  W.face([[s0, B[0]], [c - hw, B[0]], ...head.slice().reverse(), [c + hw, B[0]], [s1, B[0]], [s1, B[1]], [s0, B[1]]], 0, brick, small.map(ringOf));
  small.forEach((o) => { glass(o, 0, plain, 0.26); arch(o, 0, 0.34); });
  // impost belt
  for (const [a, b] of [[s0, c - hw], [c + hw, s1]]) W.moulding(a, b, light ? [[5.85, 0], [6.1, 0.16], [6.25, 0]] : [[5.82, 0], [5.84, 0.06], [5.96, 0.08], [5.99, 0.14], [6.12, 0.2], [6.2, 0.2], [6.25, 0]], terra);
  // three rolls round the arch
  const rings = light ? [[hw, hw + 0.5, 0.06]] : [[hw, hw + 0.15, 0.03], [hw + 0.17, hw + 0.33, 0.06], [hw + 0.35, hw + 0.52, 0.09]], n = light ? 8 : 24;
  for (const [a, b, z] of rings) for (let i = 0; i < n; i++) {
    const p = Math.PI * i / n, q = Math.PI * (i + 1) / n, P = (r, t, d) => [c + r * Math.cos(t), spring + r * Math.sin(t), d], m = (a + b) / 2;
    W.poly([P(a, p, 0), P(m, p, z + 0.03), P(m, q, z + 0.03), P(a, q, 0)], pale); W.poly([P(m, p, z + 0.03), P(b, p, 0), P(b, q, 0), P(m, q, z + 0.03)], pale);
  }
  // terra cotta panels each side: one bold pair of leafy scrolls over a row of small squares
  kit.fine(() => {
    const pair = scrollPair(), pairAt = kit.figure(pair.w, pair.h, pair.paint(['#3c211b', '#754b41', '#96644f'], { deep: 0.12 }), { res: pair.res });
    for (const k of [-1, 1]) {
      const a = k < 0 ? s0 + 0.15 : c + 2.35, b = k < 0 ? c - 2.35 : s1 - 0.15, L = Math.min(a, b), R = Math.max(a, b);
      W.rect(L, R, 6.9, 8.12, 0.01, plain); for (const [y0, y1] of [[6.84, 6.9], [8.12, 8.18]]) W.box(L, R, y0, y1, 0, 0.05, terra); for (const s of [L, R]) W.box(s - 0.03, s + 0.03, 6.84, 8.18, 0, 0.05, terra);
      lay(kit, pair, pairAt, (x, y, z) => W.point(k < 0 ? R - x * (R - L) / pair.w : L + x * (R - L) / pair.w, 6.9 + y, 0.014 + z), { step: 0.06, flip: k < 0 });
      W.rect(L, R, 6.36, 6.74, 0.01, deep); for (let s = L + 0.14; s < R - 0.05; s += 0.26) boss(s, 6.55, 0.1, 0.012, pale, 4);
      // the corner squares by the arch
      const q = c + k * 1.98; W.face([[q - 0.02, 8.18], [q + k * 0.34, 8.18], [q + k * 0.34, 7.3]], 0.012, deep); boss(q + k * 0.2, 7.98, 0.1, 0.014, pale, 6);
    }
  });
  // the way in: brick walls, a vault, and a stair climbing to the main floor
  const u0 = AXIS - hw, u1 = AXIS + hw, back = 5.4, y1 = B[0] + 0.02, rise = 0.177, run = 0.3, v0 = -1.42;
  kit.quad([u0, -OUT, 0], [u0, back, 0], [u0, back, spring], [u0, -OUT, spring], brick); kit.quad([u1, back, 0], [u1, -OUT, 0], [u1, -OUT, spring], [u1, back, spring], brick);
  for (let i = 0; i < n; i++) { const P = (t, v) => [AXIS + hw * Math.cos(t), v, spring + hw * Math.sin(t)], p = Math.PI * i / n, q = Math.PI * (i + 1) / n; kit.quad(P(p, -OUT), P(q, -OUT), P(q, back), P(p, back), plain); }
  const steps = Math.round(y1 / rise);
  for (let i = 0; i < steps; i++) {
    const v = v0 + i * run, y = (i + 1) * y1 / steps, out = v < -OUT - 0.02;
    if (out) { const e = (4 - i) * 0.2 + 0.25; kit.prism([[u0 - e, v], [u1 + e, v], [u1 + e, -OUT], [u0 - e, -OUT]], 0, y, stone); } else { kit.quad([u0, v, y - rise], [u1, v, y - rise], [u1, v, y], [u0, v, y], stone); }
    kit.quad([u0, v, y], [u1, v, y], [u1, i === steps - 1 ? back : v + run, y], [u0, i === steps - 1 ? back : v + run, y], stone);
  }
  const D = kit.wall([[u0, back], [u1, back]]), leaf = { s: hw, w: 2.0, y: y1, h: 2.5, reveal: 0.06, sash: { type: 'door', frame: sash, lights: [1, 1], solid: 0.4 } }, fan = { s: hw, w: 2 * hw - 0.3, y: y1 + 2.7, h: spring + hw - y1 - 2.85, head: 'seg', rise: 1.1, reveal: 0.06, steps: 10, sash: { frame: sash, lights: [1, 2, 1] } };
  D.skin({ s0: 0, s1: 2 * hw, ring: [[0, y1], [2 * hw, y1], [2 * hw, spring], ...Array.from({ length: n - 1 }, (_, i) => [hw + hw * Math.cos(Math.PI * (i + 1) / n), spring + hw * Math.sin(Math.PI * (i + 1) / n)]), [0, spring]] }, plain, [leaf, fan]);
  D.rect(0, 2 * hw, y1, spring + hw, -1.2, M.dark);
  kit.fine(() => { for (const u of [u0 + 0.09, u1 - 0.09]) kit.bar([u, -OUT + 0.2, 1.05 + 0.9], [u, 3.1, y1 + 0.95], 0.03, iron, 5); });
  // a lantern on a bracket at the west side of the door
  kit.fine(() => { const u = u0 - 0.35, v = -0.85; kit.bar([u, -OUT, 4.35], [u, v - 0.1, 4.35], 0.02, iron, 4); kit.bar([u, -OUT, 4.05], [u, v, 4.33], 0.014, iron, 3); kit.lathe(u, v, [[0.02, 4.34], [0.1, 4.22], [0.17, 4.12], [0.17, 4.08]], iron, 6); kit.lathe(u, v, [[0.16, 4.08], [0.09, 3.66]], mat('#8d9086', F.frame), 6); kit.lathe(u, v, [[0.1, 3.66], [0.08, 3.6], [0.01, 3.55]], iron, 6); });
  // the iron balcony over the door
  const yB = B[1] + 0.06, front = -OUT - 1.18, a = BL + 0.1, b = BR - 0.1, N = kit.wall([[a, -OUT], [a, front], [b, front], [b, -OUT]]), h = 0.92;
  kit.prism([[a, front], [b, front], [b, -OUT], [a, -OUT]], yB - 0.1, yB, iron, { bottom: iron });
  N.box(0, N.length, yB + 0.06, yB + 0.11, -0.03, 0.02, ironPale, { back: true }); N.box(0, N.length, yB + h - 0.06, yB + h, -0.03, 0.03, ironPale, { back: true });
  if (light) { const nn = 30; for (let i = 0; i < nn; i++) { const s = (i + 0.5) * N.length / nn; N.box(s - 0.06, s + 0.06, yB + 0.1, yB + h - 0.05, -0.01, 0.01, ironPale, { back: true }); } }
  kit.fine(() => {
    // running scrolls between the rails, both faces, and a row of balls on the top rail
    const cnt = Math.round(N.length / 0.62);
    for (let i = 0; i < cnt; i++) {
      const s = (i + 0.5) * N.length / cnt, y = yB + 0.47, r = 0.3, t = i % 2 ? 1 : -1, seq = 9, P = (k) => { const q = k / seq, ang = t * 2 * Math.PI * 1.2 * q + (t > 0 ? 0 : Math.PI), e = r * (1 - 0.7 * q); return N.point(s + e * Math.cos(ang), y + e * Math.sin(ang), 0); };
      for (let k = 0; k < seq; k++) kit.bar(P(k), P(k + 1), 0.022, ironPale, 3);
      for (const [dx, y0, yy] of [[-0.31, yB + 0.1, yB + h - 0.05], [0.2, yB + 0.1, yB + 0.28], [-0.2, yB + 0.68, yB + h - 0.05]]) kit.bar(N.point(s + dx, y0, 0), N.point(s + dx + (dx > -0.3 ? 0.12 : 0), yy, 0), 0.016, ironPale, 3);
      const p = N.point(s, 0, 0); kit.lathe(p[0], p[1], [[0.02, yB + h], [0.05, yB + h + 0.05], [0.01, yB + h + 0.1]], ironPale, 5);
    }
  });
  for (const u of [BL + 1.1, AXIS - 2.3, AXIS + 2.3, BR - 1.1]) { kit.bar([u, -OUT - 0.04, yB - 1.75], [u, front + 0.1, yB - 0.1], 0.045, iron, 4); kit.bar([u, -OUT - 0.04, yB - 0.1], [u, -OUT - 0.04, yB - 1.8], 0.04, iron, 4); }
}

/** The blank west wall over the lower house next door: a flue, two rows of shuttered windows and the lettering. */
function west(kit, { W, we, seg, ringOf }) {
  const { light } = kit, rows = [36.5, 32.82, 28.95, 25.1, 21.3];
  const list = rows.flatMap((y) => [[5.85, 0.95], [11.6, 1.3]].map(([v, w]) => ({ ...seg(we(v), y, y + 2.72, w), col: v })));
  W.face([[0, 0], [W.at[1], 0], [W.at[1], TOP], [we(4.5), TOP], [we(4.5), 41.85], [0, 41.7]], 0, party, list.map(ringOf));
  for (const o of list) {
    sashWindow(kit, W, { ...o, reveal: 0.22, sill: { h: 0.12, out: 0.09, m: coping, over: 0.06 } }, party, 0);
    // iron shutters folded back
    const y0 = o.y + 0.03, y1 = o.y + o.h - 0.16, leaf = (a, b) => { W.box(a, b, y0, y1, 0.02, 0.06, shutter); kit.fine(() => { for (const y of [y0 + 0.06, (y0 + y1) / 2, y1 - 0.12]) W.box(a + 0.03, b - 0.03, y, y + 0.06, 0.06, 0.08, shutter); }); };
    leaf(o.s - o.w / 2 - 0.7, o.s - o.w / 2 - 0.03); if (o.col > 8) leaf(o.s + o.w / 2 + 0.03, o.s + o.w / 2 + 0.66);
  }
  W.box(we(4.95), we(4.12), 0, 43.9, 0, 0.35, party);
  W.sign({ text: 'OFFICES', s: we(2.25), y: 38.95, w: 3.2, h: 0.66, z: 0.05, color: '#5f4037' });
  W.sign({ text: 'HARTFORD', s: we(2.16), y: 37.44, w: 4.0, h: 0.95, z: 0.05, color: '#5f4037' });
  W.sign({ text: 'HARTFORD', s: we(2.1), y: 37.5, w: 4.0, h: 0.95, z: 0.06, color: '#a5897d' });
  W.sign({ text: 'FIRE INS. CO.', s: we(2.15), y: 35.8, w: 4.2, h: 0.66, z: 0.05, color: '#62433a' });
  // what is left of an older word beyond the flue: strokes only, too worn to read
  kit.fine(() => { const faint = mat('#6b4a3e', F.carved); for (const i of [0, 1, 2, 3, 7, 8]) { const s = we(12.5 - i * 0.66); W.rect(s, s + 0.11, 39.95 + (i % 3) * 0.05, 40.45, 0.012, faint); if (i % 4 !== 3) W.rect(s + 0.11, s + 0.36, 40.34 - (i % 2) * 0.2, 40.44 - (i % 2) * 0.2, 0.012, faint); if (i % 3 === 1) W.rect(s + 0.3, s + 0.4, 40.0, 40.3, 0.012, faint); } });
}

/** The back, from the plan; no picture shows it. */
function rear(kit, { W, re, ringOf, seg }) {
  const list = [1.85, 3.6, 5.95, 7.6, 11.8].map((u) => [u, 1.15]).concat([15.55, 18.5, 21.7, 24.85].map((u) => [u, 1.5])), a = W.at[7], b = W.at[8], c = W.at[9], e = W.length;
  const os = B.flatMap((y, k) => list.map(([u, w]) => seg(re(u), y + 0.5, (k < 8 ? B[k + 1] : CB) - 0.95 + (k === 0 ? -1.3 : 0), w)));
  for (const [s0, s1] of [[a, b], [c, e]]) {
    const own = os.filter((o) => o.s > s0 && o.s < s1);
    W.face([[s0, 0], [s1, 0], [s1, 41.7], [s0, 41.7]], 0, party, kit.light ? [] : own.map(ringOf));
    own.forEach((o) => kit.light ? W.rect(o.s - o.w / 2, o.s + o.w / 2, o.y, o.y + o.h - 0.15, 0.02, kit.M.glass) : sashWindow(kit, W, { ...o, reveal: 0.22, sill: { h: 0.12, out: 0.08, m: coping } }, party, 0));
  }
  W.rect(b, c, 0, 41.7, 0, party);
}

/** The flight of steps across the 24 ft passage to the bank, from the engraving; its rise is cut to fit the photograph's storey. */
function passage(kit) {
  // the flight stands clear of the wall, so the doors and windows beside it open at the pavement
  const a = U + 1.3, b = 34.42, n = 6, v0 = 3.9, run = 0.32;
  for (let i = 0; i < n; i++) { const v = v0 + i * run, e = i === n - 1 ? VE : v + run; kit.prism([[a, v], [b, v], [b, e], [a, e]], 0, (i + 1) * STEP / n, stone); }
  // an iron rail along the open side
  const r = [[a + 0.08, v0 - 0.1, 0.9], [a + 0.08, v0 + n * run, STEP + 0.9], [a + 0.08, VE - 0.1, STEP + 0.9]];
  for (let k = 0; k < 2; k++) kit.bar(r[k], r[k + 1], 0.03, iron, 4);
  for (const [k, t] of [[0, 0], [0, 0.5], [0, 1], [1, 0.2], [1, 0.4], [1, 0.6], [1, 0.8], [1, 1]]) { const q = r[k].map((x, i) => x + (r[k + 1][i] - x) * t); kit.bar([q[0], q[1], q[2] - 0.92], q, 0.022, iron, 4); }
}

/** The fire ladder and standpipe beside the corner, with a small half-round landing over each belt. */
function ladder(kit) {
  const u = 1.18, v = -0.32, g = 0.2, foot = 8.3;
  for (const k of [-1, 1]) kit.bar([u + k * g, v, foot], [u + k * g, v, 42.6], 0.026, ironPale, 4);
  kit.fine(() => { for (let y = foot + 0.2; y < 42.5; y += 0.34) kit.bar([u - g, v, y], [u + g, v, y], 0.014, ironPale, 3); });
  // the pipe turns to the corner under the second belt and runs down it
  const pipe = [[u + 0.34, v, 42.3], [u + 0.34, v, 8.2], [u + 0.2, v, 7.85], [0.45, v, 7.45], [0.28, -0.22, 7.2], [0.28, -0.22, 2.95], [0.28, -0.4, 2.6], [0.28, -0.4, 1.0]];
  for (let i = 0; i < pipe.length - 1; i++) kit.bar(pipe[i], pipe[i + 1], 0.045, ironPale, 5);
  for (const y of B.slice(2)) {
    const n = kit.light ? 3 : 8, c = 0.9, a = 1.0, d = 0.72, P = (i, k = 1) => { const t = Math.PI * i / n; return [c - a * k * Math.cos(t), -0.16 - d * k * Math.sin(t)]; }, ring = Array.from({ length: n + 1 }, (_, i) => P(i));
    kit.prism(ring, y + 0.08, y + 0.13, iron, { bottom: iron });
    for (const q of [c - 0.7, c + 0.7]) kit.bar([q, -0.16, y - 0.5], [q, -0.6, y + 0.08], 0.028, iron, 4);
    kit.fine(() => { for (let i = 0; i < n; i++) for (const h of [0.45, 0.88]) kit.bar([...P(i), y + h], [...P(i + 1), y + h], 0.016, iron, 3); for (let i = 0; i <= n; i++) kit.bar([...P(i), y + 0.1], [...P(i), y + 0.89], 0.014, iron, 3); });
  }
}

function roof(kit) {
  const { light } = kit, ring = [[0, VW], [0, 0], [BL, 0], [BL, -OUT], [BR, -OUT], [BR, 0], [U, 0], [U, VE], [UR, VE], [UR, VW]];
  kit.flat(ring, ROOF, kit.M.gravel);
  // parapet backs
  const I = kit.wall([...ring].reverse(), { closed: true }); I.moulding(0, I.length, [[ROOF, 0.35], [41.7, 0.35], [41.7, 0]], party, { caps: false });
  const F1 = kit.wall([[U - 0.35, 0.35], [0.35, 0.35]]); F1.rect(0, F1.length, 41.6, TOP, 0, party);
  const E1 = kit.wall([[U - 0.35, VE], [U - 0.35, 0.35]]); E1.rect(0, E1.length, 41.6, TOP, 0, party);
  // stacks along the west wall, as the photograph shows them
  const stack = (u0, u1, v0, v1, top, cap = true) => { kit.prism([[u0, v0], [u1, v0], [u1, v1], [u0, v1]], 41.0, top, party, { top: kit.M.dark }); if (cap) kit.prism([[u0 - 0.05, v0 - 0.05], [u1 + 0.05, v0 - 0.05], [u1 + 0.05, v1 + 0.05], [u0 - 0.05, v1 + 0.05]], top - 0.32, top - 0.12, party, { bottom: party }); };
  kit.prism([[-0.35, 4.12], [0.5, 4.12], [0.5, 4.95], [-0.35, 4.95]], 41.0, 43.9, party, { top: kit.M.dark });
  kit.prism([[0.02, 1.7], [0.5, 1.7], [0.5, 4.12], [0.02, 4.12]], 41.0, 43.25, party);
  stack(0.02, 1.9, 8.6, 10.6, 44.0, false); kit.lathe(0.6, 9.5, [[0.3, 44.0], [0.3, 44.8], [0.22, 45.1], [0.05, 45.2]], party, 8);
  stack(0.02, 0.75, 12.3, 13.4, 43.45); stack(0.02, 0.75, 15.6, 17.9, 43.6);
  // two more stand back from the front, as in the engraving
  stack(7.4, 9.4, 3.2, 4.0, 44.0); stack(14.6, 16.8, 3.2, 4.0, 44.0);
  // two short vent pipes at the front parapet
  for (const u of [17.4, 25.5]) kit.lathe(u, 0.1, [[0.09, ROOF], [0.09, 43.4], [0.19, 43.45], [0.17, 43.75], [0.02, 43.83]], lead, light ? 4 : 7);
  // the skylight over the stair court and the tank house the bird's-eye view draws
  const s = [[4.9, 10.0], [11.4, 10.0], [11.4, 12.6], [4.9, 12.6]]; kit.prism(s, ROOF, 41.7, lead, { top: null }); kit.gable(s[0], s[1], s[2], s[3], 41.7, 43.0, mat('#5b686c', F.iron), { hip: 1.1 });
  kit.box(20.5, 8.2, 3.6, 4.6, ROOF, 43.7, party, { top: lead });
}
