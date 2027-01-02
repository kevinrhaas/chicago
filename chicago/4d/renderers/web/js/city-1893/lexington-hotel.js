// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The Lexington Hotel, north-east corner of Michigan Avenue and Twenty-second Street (Cermak Road
 * today). Clinton J. Warren, opened 1892; demolished 1995.
 *
 * Origin: the south-west corner of the lot, at the sidewalk, where the two street fronts would meet
 * if the corner were square; u east along Twenty-second Street, v north along Michigan Avenue. The
 * plan, 161 by 125 feet with both street corners round, is the 1911 insurance map's. Two photographs,
 * of about 1895 and 1905, were solved together on that plan; each gives every floor line on its own
 * and the two agree within about 15 cm. The alley and north sides and the light court, which no
 * picture shows, are reconstructions on the map's outline.
 */
import { mat, M, FAMILY as F, arc } from '../city-kit-1893.js';
import { relief, foliage, undergrowth, curledLeaf, flower, volute } from './carved-relief.js';

const BRICK = mat('#b09c80', F.pressed), COMMON = mat('#9c7459', F.brick);
const TERRA = mat('#99866c', F.carved), DARK = mat('#786750', F.carved), PALE = mat('#b3a085', F.carved), STONE = mat('#a39580', F.carved), DEEP = mat('#4c4032', F.carved);
const SASH = mat('#4a3c2f', F.signpaint), OAK = mat('#5a3c26', F.signpaint), SHOP = mat('#3f3a30', F.signpaint), PIPE = mat('#3a332b', F.iron), TAR = M.gravel, ROOM = M.dark;

const E1 = 49.07, N1 = 38.1;
const T = { u: 2.03, v: 1.9, r: 2.71 }, C = { u: 47.3, v: 1.5, r: 1.72 };      // the round corners
// windows stand on an even beat: nineteen on Twenty-second Street, seventeen on Michigan Avenue
const S = (k) => 6.06 + 2.127 * (k - 1), A = (k) => 4.99 + 1.79 * (k - 1);
const SILL = { 3: 11.38, 4: 14.78, 5: 18.22, 6: 21.68, 7: 25.1, 8: 28.78, 9: 32.02, 10: 35.5 }, TALL = { 3: 2.3, 4: 2.32, 5: 2.32, 6: 2.32, 7: 2.28, 8: 2.15, 9: 2.28, 10: 2.22 };
const Y = { beam: 4.1, line: 4.78, band: 9.15, swag: 9.52, ledge: 10.5, sill3: 11.18, frieze: 27.46, belt: 28.68, string: 35.05, arcade: 35.48, dentil: 38.2, top: 39.95, roof: 39.4 };
// the map's light court, open to the north over two low floors
const WELL = { w: 17.2, e: 35.5, s: 15.1 }, LOW = 9.4;

const ring = (c, from, to, n) => arc(c.u, c.v, c.r, from, to, n);
export const PARTS = [
  { ring: [[0, T.v], [T.u, 0], [C.u, 0], [E1, C.v], [E1, WELL.s], [0, WELL.s]], top: 40 },
  { ring: ring(T, 0, 330, 11), top: 40 }, { ring: ring(C, 0, 330, 11), top: 40 },
  { ring: [[0, WELL.s], [WELL.w, WELL.s], [WELL.w, N1], [0, N1]], top: 40 },
  { ring: [[WELL.e, WELL.s], [E1, WELL.s], [E1, N1], [WELL.e, N1]], top: 40 },
  { ring: [[WELL.w, WELL.s], [WELL.e, WELL.s], [WELL.e, N1], [WELL.w, N1]], top: 9 },
];

export function draw(kit) {
  const { light } = kit, seg = light ? 10 : 24;

  // ---- terra cotta too fine to model, carved once as a height map and laid on -------------------
  const clay = { brown: ['#463a2c', '#978369', '#bda98b'] }, res = light ? 50 : 130;
  const carve = (w, h, make, o = {}) => { if (typeof document === 'undefined') return [0, 0, 1, 1]; const R = relief(w, h, res, o.wrap ?? {}); make(R); return kit.figure(w, h, R.paint(clay.brown, { steep: 1.1, deep: 0.42, ...o.paint }), { res }); };
  const edge = (w, h, m = 0.03) => (x, y) => Math.min(x, w - x, y, h - y) - m;
  const fig = {
    // the panel under a bay window: two curling stems either side of a flower
    panel: carve(1.3, 0.72, (R) => { for (const d of [-1, 1]) { volute(R, 0.65 + d * 0.3, 0.36, 0.24, d, d > 0 ? 2.6 : 0.5, { leaves: 6 }); curledLeaf(R, 0.65 + d * 0.55, 0.14, 0.11, -d); curledLeaf(R, 0.65 + d * 0.55, 0.58, 0.11, d); } flower(R, 0.65, 0.36, 0.13); }),
    // the running frieze over the seventh floor and between the paired windows above
    frieze: carve(1.9, 0.6, (R) => { for (let i = 0; i < 4; i++) { volute(R, 0.24 + i * 0.475, 0.3, 0.23, i % 2 ? 1 : -1, i % 2 ? 2.4 : 0.7, { leaves: 6 }); } foliage(R, (x, y) => Math.min(y, 0.6 - y), [[0.09, 300], [0.06, 300]], { seed: 5, wrapX: 1.9 }); }, { wrap: { wrapX: true } }),
    // leafwork up the corner between its windows
    climb: carve(0.72, 2.2, (R) => { for (let i = 0; i < 4; i++) volute(R, 0.36 + (i % 2 ? 0.08 : -0.08), 0.28 + i * 0.55, 0.27, i % 2 ? 1 : -1, i, { leaves: 7 }); foliage(R, edge(0.72, 2.2, 0.01), [[0.1, 500], [0.06, 800]], { seed: 9 }); undergrowth(R, edge(0.72, 2.2, 0), 4, { r: 0.05, n: 1500 }); }),
    // festoons caught up on rosettes, over the second floor
    swag: carve(2.1, 0.94, (R) => {
      const hang = (x0, x1) => { for (let i = 0; i <= 16; i++) { const t = i / 16, x = x0 + (x1 - x0) * t, y = 0.72 - 0.46 * Math.sin(Math.PI * t), r = 0.035 + 0.06 * Math.sin(Math.PI * t); R.ball(x, y, r, r * 1.1); if (i % 2) { R.leaf(x, y, -1.9, r * 1.9, r * 1.3); R.leaf(x, y, 1.2, r * 1.9, r * 1.3); } } };
      hang(0.2, 1.9); flower(R, 1.05, 0.66, 0.14); flower(R, 0.08, 0.76, 0.12); flower(R, 2.02, 0.76, 0.12);
      for (const x of [0.1, 2.0]) { R.tube([[x, 0.7], [x + 0.04, 0.45], [x - 0.02, 0.18]], 0.035, 0.06); }
      for (const d of [-1, 1]) { R.tube([[1.05 + d * 0.16, 0.66], [1.05 + d * 0.36, 0.78], [1.05 + d * 0.6, 0.7]], 0.02, 0.012); }
    }, { paint: { deep: 0.2, hollow: 0.8 } }),
    // the shield under each bay
    shield: carve(1.5, 1.6, (R) => {
      for (const d of [-1, 1]) { volute(R, 0.75 + d * 0.5, 1.28, 0.24, d, 1.5, { leaves: 7 }); volute(R, 0.75 + d * 0.55, 0.72, 0.19, -d, 1, { leaves: 6 }); curledLeaf(R, 0.75 + d * 0.34, 0.3, 0.17, d, 2); R.tube([[0.75, 0.3], [0.75 + d * 0.3, 0.55], [0.75 + d * 0.36, 0.95], [0.75 + d * 0.2, 1.2], [0.75, 1.1]], 0.05, 0.05); }
      flower(R, 0.75, 1.38, 0.17); curledLeaf(R, 0.75, 0.16, 0.13, 1, 1);
    }),
    head: carve(2.6, 0.5, (R) => { for (let i = 0; i < 6; i++) curledLeaf(R, 0.22 + i * 0.43, 0.25, 0.2, i % 2 ? 1 : -1, i); foliage(R, edge(2.6, 0.5, 0), [[0.06, 400]], { seed: 3 }); }),
  };

  const string = (W, s0, s1, y0, y1, out, m = TERRA) => W.moulding(s0, s1, [[y0, 0], [y0 + (y1 - y0) * 0.2, out * 0.45], [y0 + (y1 - y0) * 0.55, out * 0.6], [y0 + (y1 - y0) * 0.68, out], [y1 - 0.02, out], [y1, 0]], m);
  const window = (s, w, y, h, more = {}) => ({ s, w, y, h, reveal: 0.16, jamb: BRICK, sash: { frame: SASH }, sill: { h: 0.16, out: 0.13, m: DARK, over: 0.12 }, ...more });
  const pair = (s, f) => window(s, 2.12, SILL[f], TALL[f], { sash: { frame: SASH, lights: [1, 1], bar: 0.2 } });
  /** The bracketed cornice. */
  function crown(W, s0, s1) {
    string(W, s0, s1, 37.95, 38.2, 0.16, DARK);
    kit.fine(() => { const n = Math.round((s1 - s0) / 0.3); for (let i = 0; i < n; i++) { const c = s0 + (i + 0.5) * (s1 - s0) / n; W.box(c - 0.085, c + 0.085, 38.3, 38.56, 0, 0.24, TERRA); } });
    W.moulding(s0, s1, [[38.2, 0.05], [38.3, 0.14], [38.58, 0.14], [38.62, 0.3], [38.74, 0.34], [38.78, 0.2], [39.42, 0.3]], TERRA);
    const n = Math.round((s1 - s0) / 0.88);
    if (!light) for (let i = 0; i <= n; i++) {
      const c = Math.min(s1 - 0.17, Math.max(s0 + 0.17, s0 + i * (s1 - s0) / n));
      W.moulding(c - 0.17, c + 0.17, [[38.82, 0.2], [38.92, 0.36], [39.1, 0.42], [39.2, 0.56], [39.42, 0.58]], PALE);
    }
    W.moulding(s0, s1, [[39.42, 0.28], [39.42, 0.62], [39.58, 0.64], [39.64, 0.68], [39.8, 0.74], [39.86, 0.78], [Y.top, 0.78], [Y.top + 0.03, -0.35], [39.3, -0.35]], DARK);
  }
  /** The belt over the seventh floor: carved frieze and a deep ledge. It follows every bay. */
  function belt(W, s0, s1, back = 0) {
    W.rect(s0, s1, Y.frieze, 28.06, 0.03, TERRA); W.figure(s0, s1, Y.frieze + 0.03, 28.04, 0.04, fig.frieze, 1.9);
    W.moulding(s0, s1, [[27.36, 0], [27.4, 0.09], [27.46, 0.03]], DARK);
    W.moulding(s0, s1, [[28.04, 0.03], [28.1, 0.16], [28.2, 0.2], [28.26, 0.4], [28.44, 0.45], [Y.belt - 0.03, 0.48], [Y.belt + 0.02, -back]], DARK);
  }
  /** Everything between the second floor's windows and the third floor's sills. */
  function swags(W, s0, s1, skip = []) {
    W.moulding(s0, s1, [[Y.band, 0], [Y.band + 0.05, 0.1], [Y.band + 0.2, 0.1], [Y.band + 0.24, 0.16], [Y.swag, 0.17], [Y.swag + 0.02, 0.04]], TERRA);
    W.rect(s0, s1, Y.swag, Y.ledge, 0.04, TERRA);
    let from = s0; for (const [a, b] of [...skip, [s1, s1]]) { if (a - from > 0.5) W.figure(from, a, Y.swag + 0.02, Y.ledge - 0.02, 0.055, fig.swag, 2.1); from = b; }
    W.moulding(s0, s1, [[Y.ledge, 0.04], [Y.ledge + 0.06, 0.14], [Y.ledge + 0.16, 0.18], [Y.ledge + 0.2, 0.34], [Y.ledge + 0.34, 0.38], [Y.ledge + 0.4, 0.14], [Y.sill3 - 0.05, 0.1], [Y.sill3, 0]], DARK);
  }
  /** A canted bay, floors three to seven, on its carved shield. `c` is its middle on wall W; `at(s, z)` a plan point. */
  function bay(at, c, { half = 1.7, front = 0.77, out = 0.94 } = {}) {
    const B = kit.wall([at(c - half - 0.06, -0.06), at(c - front, out), at(c + front, out), at(c + half + 0.06, -0.06)]), L = B.length, side = B.at[1], end = B.at[2];
    const mid = [[side * 0.53, side - 0.34], [(side + end) / 2, end - side - 0.24], [end + (L - end) * 0.47, L - end - 0.34]];
    const ops = []; for (let f = 3; f <= 7; f++) for (const [s, w] of mid) ops.push({ s, w, y: SILL[f], h: TALL[f], reveal: 0.16, jamb: TERRA, sash: { frame: SASH } });
    B.skin({ s0: 0, s1: L, y0: Y.ledge, y1: Y.frieze + 0.1 }, TERRA, ops);
    for (let f = 3; f <= 7; f++) {
      B.moulding(0, L, [[SILL[f] - 0.2, 0], [SILL[f] - 0.14, 0.07], [SILL[f] - 0.06, 0.1], [SILL[f] - 0.02, 0.1], [SILL[f], 0]], DARK);
      if (f < 7) {
        const a = SILL[f] + TALL[f] + 0.12, b = SILL[f + 1] - 0.24;
        B.moulding(0, L, [[a - 0.1, 0], [a - 0.07, 0.06], [a, 0.06], [a, 0]], DARK);
        for (const [s, w] of mid) B.figure(s - w / 2, s + w / 2, a + 0.04, b - 0.02, 0.012, fig.panel);
      }
    }
    kit.fine(() => { for (const s of [side, end]) for (let y = Y.sill3 + 0.1; y < Y.frieze - 0.3; y += 0.24) for (const d of [-0.07, 0.07]) B.box(s + d - 0.035, s + d + 0.035, y, y + 0.13, 0, 0.03, PALE); });
    belt(B, 0, L, 0.7);
    B.moulding(0, L, [[Y.ledge - 0.06, -0.3], [Y.ledge, 0.05], [Y.ledge + 0.16, 0.12], [Y.ledge + 0.2, 0.24], [Y.ledge + 0.34, 0.28], [Y.ledge + 0.4, 0.08], [Y.sill3 - 0.05, 0.06], [Y.sill3, 0]], DARK);
    // the trumpet below, narrowing to the wall
    const rows = [[8.62, 0.34, 0.16, 0.1], [8.78, 0.5, 0.34, 0.16], [9.3, 0.74, 0.56, 0.34], [9.9, 0.98, 0.72, 0.62], [Y.ledge - 0.04, 1.5, 0.8, 0.9]];
    for (let i = 0; i < rows.length - 1; i++) {
      const [q, r] = [rows[i], rows[i + 1]].map(([y, h, f, o]) => [[c - h, 0], [c - f, o], [c + f, o], [c + h, 0]].map(([s, z]) => [...at(s, z), y]));
      for (let k = 0; k < 3; k++) kit.quad(q[k], q[k + 1], r[k + 1], r[k], TERRA);
      if (!i) kit.quad(q[0], q[3], q[2], q[1], TERRA);
    }
    const lay = (i0, i1, v0, v1) => { const [q, r] = [rows[i0], rows[i1]].map(([y, , f, o]) => [[c - f, o + 0.02], [c + f, o + 0.02]].map(([s, z]) => [...at(s, z), y])), h = (v) => fig.shield[1] + (fig.shield[3] - fig.shield[1]) * v; kit.figured([q[0], q[1], r[1], r[0]], [fig.shield[0], h(v0), fig.shield[2], h(v1)]); };
    if (fig.shield) { lay(1, 2, 0, 0.32); lay(2, 3, 0.32, 0.7); lay(3, 4, 0.7, 1); }
  }
  /** The ornamented frame over a bay: a pair of arched windows above a pair of square ones. */
  const twin = (c) => [-0.76, 0.76].flatMap((d) => [
    { s: c + d, w: 1.02, y: SILL[8], h: TALL[8] - 0.06, reveal: 0.13, jamb: TERRA, sash: { frame: SASH } },
    { s: c + d, w: 1.02, y: SILL[9], h: TALL[9], head: 'round', reveal: 0.13, jamb: TERRA, sash: { frame: SASH } }]);
  function frame(W, c) {
    const h = 1.66, holes = twin(c), y1 = 34.66;
    W.skin({ s0: c - h, s1: c + h, y0: Y.belt, y1 }, TERRA, holes.map((o) => ({ ...o, reveal: 0.1, sash: { type: 'none' } })), { z: 0.05 });
    W.figure(c - h + 0.24, c + h - 0.24, 31.14, 31.78, 0.065, fig.frieze, 2.8);
    W.moulding(c - h, c + h, [[31.8, 0.05], [31.84, 0.14], [31.98, 0.14], [32.0, 0.05]], DARK);
    W.figure(c - 1.34, c + 1.34, 34.24, 34.52, 0.06, fig.head);
    for (const o of holes.filter((q) => q.head)) W.hood(o, { m: PALE, w: 0.14, out: 0.1 });
    W.moulding(c - h - 0.1, c + h + 0.1, [[y1 - 0.12, 0.05], [y1 - 0.06, 0.16], [y1 + 0.04, 0.18], [y1 + 0.06, 0]], DARK);
    for (const d of [-1, 1]) {
      W.box(c + d * (h - 0.04) - 0.1, c + d * (h - 0.04) + 0.1, Y.belt, y1 - 0.1, 0, 0.1, DARK);
      kit.fine(() => { for (let y = Y.belt + 0.1; y < y1 - 0.3; y += 0.23) W.box(c + d * (h - 0.04) - 0.065, c + d * (h - 0.04) + 0.065, y, y + 0.14, 0.1, 0.15, PALE); });
    }
    // slender shafts between and beside the arched pair
    for (const d of [-1.36, -0.13, 0.13, 1.36]) W.column(c + d, 32.02, 33.78, 0.07, PALE, { z: 0.09, cap: 0.2, base: 0.1, segs: 8 });
  }
  /** The brick wall of a street front from the third floor up, its bays, frames and crown. `beat(k)` is s of window k. */
  function front(W, s0, s1, { beat, count, bays, pairs, singles, at }) {
    const up = [], high = [];
    for (let f = 3; f <= 7; f++) { for (const k of pairs) up.push(pair(beat(k), f)); for (const k of singles) up.push(window(beat(k), 0.95, SILL[f], TALL[f])); }
    for (const f of [8, 9]) { for (const k of pairs) high.push(window(beat(k), 1.25, SILL[f], TALL[f])); for (const k of singles) high.push(window(beat(k), 0.95, SILL[f], TALL[f])); }
    for (const k of bays) high.push(...twin(beat(k)));
    const arcade = Array.from({ length: count }, (_, i) => ({ s: beat(i + 1), w: 1.12, y: Y.arcade + 0.02, h: TALL[10], head: 'round', reveal: 0.18, jamb: BRICK, sash: { frame: SASH } }));
    W.skin({ s0, s1, y0: Y.sill3 - 0.1, y1: Y.belt }, BRICK, up);
    W.skin({ s0, s1, y0: Y.belt, y1: Y.string + 0.1 }, BRICK, high);
    W.skin({ s0, s1, y0: Y.string + 0.1, y1: Y.top - 0.1 }, BRICK, arcade);
    string(W, s0, s1, Y.string, Y.arcade, 0.24, DARK);
    belt(W, s0, s1, 0);
    swags(W, s0, s1, bays.map((k) => [beat(k) - 1.5, beat(k) + 1.5]).sort((a, b) => a[0] - b[0]));
    for (const k of bays) { frame(W, beat(k)); bay(at, beat(k)); }
    // bricks set out in rows between the arched windows
    kit.fine(() => { const all = arcade.map((o) => o.s).sort((a, b) => a - b); for (let i = 0; i < all.length - 1; i++) { const m = (all[i] + all[i + 1]) / 2; for (let r = 0; r < 4; r++) for (const d of r % 2 ? [-0.2, 0.2] : [0]) W.box(m + d - 0.06, m + d + 0.06, 36 + r * 0.42, 36.07 + r * 0.42, 0, 0.035, DARK); } });
    crown(W, s0, s1);
  }

  // ---- Twenty-second Street ---------------------------------------------------------------------
  const U0 = 3.3, U1 = 47.4, SW = kit.wall([[U0, 0], [U1, 0]]), u = (e) => e - U0;
  front(SW, 0, SW.length, { beat: (k) => u(S(k)), count: 19, bays: [2, 6, 10, 14, 18], pairs: [4, 8, 12, 16], singles: [], at: (s, z) => [U0 + s, -z] });
  // ---- Michigan Avenue --------------------------------------------------------------------------
  const MW = kit.wall([[0, N1], [0, 3.1]]), v = (n) => N1 - n;
  front(MW, 0, MW.length, { beat: (k) => v(A(k)), count: 17, bays: [3, 7, 11, 15], pairs: [5, 9, 13], singles: [1, 17], at: (s, z) => [-z, N1 - s] });

  // ---- second floor -----------------------------------------------------------------------------
  const second = (s, w, y = 5.62) => ({ s, w, y, h: 8.5 - y, reveal: 0.2, jamb: TERRA, sash: { frame: SASH } });
  const dress = (W, o) => { const a = o.s - o.w / 2, b = o.s + o.w / 2, t = o.y + o.h; for (const [p, q] of [[a - 0.2, a], [b, b + 0.2]]) W.box(p, q, o.y, t, 0, 0.05, TERRA); W.moulding(a - 0.26, b + 0.26, [[t, 0.05], [t + 0.12, 0.06], [t + 0.17, 0.16], [t + 0.3, 0.2], [t + 0.33, 0]], DARK); W.moulding(a - 0.26, b + 0.26, [[o.y - 0.2, 0], [o.y - 0.16, 0.1], [o.y - 0.04, 0.16], [o.y, 0.16], [o.y, 0]], DARK); };
  const plinth = (W, s0, s1) => { W.rect(s0, s1, Y.line, 5.36, 0.05, TERRA); W.moulding(s0, s1, [[5.36, 0.05], [5.42, 0]], TERRA); W.moulding(s0, s1, [[Y.beam + 0.3, 0.06], [Y.beam + 0.36, 0.2], [Y.beam + 0.5, 0.24], [Y.beam + 0.54, 0.4], [Y.line - 0.05, 0.44], [Y.line, 0.05]], DARK); };
  const south2 = [2, 4, 6, 8, 10, 12, 14, 16, 18, 19.6].map((k) => second(u(S(k) + 0.18), 1.5));
  SW.skin({ s0: 0, s1: SW.length, y0: Y.line, y1: Y.band }, BRICK, south2); south2.forEach((o) => dress(SW, o)); plinth(SW, 0, SW.length);
  const LOG = { n0: 10.65, n1: 21.3, y: 5.5 }, pitch = (LOG.n1 - LOG.n0) / 6;
  const west2 = [[34.1, 0.8], [30.85, 0.95], [27.0, 1.05], [23.3, 1.1], [8.72, 1.0], [5.62, 0.9]].map(([n, w]) => ({ ...second(v(n), w), reveal: 0.1 }));
  const loggia = { s: v((LOG.n0 + LOG.n1) / 2), w: LOG.n1 - LOG.n0, y: LOG.y, h: 2.95, reveal: 0.5, jamb: TERRA, sash: { type: 'none' } };
  MW.skin({ s0: 0, s1: MW.length, y0: Y.line, y1: Y.band }, BRICK, [...west2, loggia]); west2.forEach((o) => dress(MW, o)); plinth(MW, 0, MW.length);

  // ---- the open loggia over the entrance --------------------------------------------------------
  {
    const a = v(LOG.n1), b = v(LOG.n0), top = loggia.y + loggia.h, arches = Array.from({ length: 6 }, (_, i) => ({ s: a + (i + 0.5) * pitch, w: pitch - 0.24, y: LOG.y + 0.01, h: 2.72, head: 'round', reveal: 0.42, jamb: PALE, steps: 14, sash: { type: 'none' } }));
    // spandrels only: the columns stand where the wall between the arches would be
    const spring = LOG.y + 2.73 - (pitch - 0.24) / 2;
    MW.skin({ s0: a, s1: b, y0: spring, y1: top }, TERRA, arches.map((o) => ({ ...o, y: spring + 0.003, h: LOG.y + 2.73 - spring })), { z: 0.0 });
    arches.forEach((o) => MW.hood({ ...o, y: spring, h: LOG.y + 2.73 - spring }, { m: PALE, w: 0.11, out: 0.05 }));
    for (let i = 0; i <= 6; i++) MW.column(Math.min(b - 0.16, Math.max(a + 0.16, a + i * pitch)), LOG.y, spring, 0.19, PALE, { z: -0.21, base: 0.26, cap: 0.44, trim: TERRA, segs: light ? 8 : 14 });
    for (const [p, q] of [[a - 0.42, a], [b, b + 0.42]]) { MW.box(p, q, LOG.y - 0.1, top + 0.4, 0, 0.09, TERRA); MW.figure(p + 0.08, q - 0.08, LOG.y, top, 0.1, fig.climb); }
    MW.box(a, b, top, top + 0.34, 0, 0.09, TERRA); MW.figure(a, b, top + 0.03, top + 0.32, 0.1, fig.head, 2.6);
    MW.moulding(a - 0.5, b + 0.5, [[top + 0.34, 0.09], [top + 0.4, 0.2], [top + 0.55, 0.24], [top + 0.58, 0]], DARK);
    // the room behind: floor, ceiling and a glazed wall eleven feet back
    const I = kit.wall([[3.35, LOG.n1], [3.35, LOG.n0]]);
    kit.flat([[0, LOG.n0], [3.35, LOG.n0], [3.35, LOG.n1], [0, LOG.n1]], LOG.y, DEEP); kit.flat([[0.4, LOG.n0], [3.35, LOG.n0], [3.35, LOG.n1], [0.4, LOG.n1]], top, DEEP, { down: true });
    I.skin({ s0: 0, s1: I.length, y0: LOG.y, y1: top }, DEEP, [1, 3, 5, 7, 9].map((i) => ({ s: I.length * i / 10, w: 1.25, y: LOG.y, h: 2.4, reveal: 0.1, sash: { type: 'door', frame: OAK, solid: 0.2 } })));
    for (const n of [LOG.n0, LOG.n1]) kit.quad([0.4, n, LOG.y], [3.35, n, LOG.y], [3.35, n, top], [0.4, n, top], DEEP);
  }

  // ---- ground floor, Michigan Avenue ------------------------------------------------------------
  {
    const P0 = 12.02, P1 = 20.5, deep = 3.35, shops = [[21.0, 24.95], [26.05, 29.35], [30.3, 35.7]];
    const open = { s: v((P0 + P1) / 2), w: P1 - P0, y: 0.1, h: 3.9, reveal: 0.55, jamb: STONE, sash: { type: 'none' } };
    const glass = shops.map(([a, b], i) => ({ s: v((a + b) / 2), w: b - a, y: i === 1 ? 0.12 : 0.55, h: i === 1 ? 3.5 : 3.1, reveal: i === 1 ? 1.1 : 0.35, jamb: SHOP, sash: i === 1 ? { type: 'door', frame: OAK, lights: [1, 1.2, 1], transom: 0.8, solid: 0.25 } : { type: 'plate', frame: SHOP, lights: i ? [1, 1.4, 1] : [1.5, 1], transom: 0.85, glass: M.glass } }));
    const stair = { s: v(8.5), w: 1.5, y: 0.12, h: 3.35, reveal: 0.5, jamb: STONE, sash: { type: 'door', frame: OAK, transom: 0.7, solid: 0.4 } };
    const slit = [6.9, 5.35].map((n) => ({ s: v(n), w: 0.62, y: 2.55, h: 0.75, reveal: 0.22, jamb: STONE, sash: { frame: SASH, panes: '1' } }));
    MW.skin({ s0: 0, s1: MW.length, y0: 0, y1: Y.line }, STONE, [open, ...glass, stair, ...slit]);
    MW.moulding(0, v(36), [[0, 0.12], [0.42, 0.12], [0.5, 0]], STONE); MW.moulding(v(P0) + 0.05, v(9.4), [[0, 0.12], [0.42, 0.12], [0.5, 0]], STONE); MW.moulding(v(7.6), MW.length, [[0, 0.12], [0.42, 0.12], [0.5, 0]], STONE);
    kit.fine(() => { for (const y of [0.95, 1.5, 2.05, 2.6, 3.15, 3.7]) for (const [a, b] of [[0, v(35.8)], [v(11.95), v(9.35)], [v(7.65), v(7.3)], [v(4.95), MW.length - 0.6]]) if (b - a > 0.2) MW.rect(a + 0.02, b - 0.02, y, y + 0.03, 0.006, DARK); });
    glass.forEach((o, i) => { if (i !== 1) MW.rect(o.s - o.w / 2, o.s + o.w / 2, 0.55, o.y + o.h, -1.9, ROOM); });
    // the porch: two pairs of columns in the wall's own line, the vestibule behind them
    for (const n of [12.5, 14.55, 17.9, 19.8]) { const [e, k] = [0.42, n]; kit.box(e, k, 0.95, 0.95, 0, 0.5, STONE); kit.lathe(e, k, [[0.45, 0.5], [0.45, 0.58], [0.38, 0.66], [0.41, 0.74], [0.34, 0.8]], STONE, light ? 10 : 18); kit.lathe(e, k, [[0.34, 0.8], [0.33, 2], [0.29, 3.35]], STONE, light ? 10 : 18); kit.lathe(e, k, [[0.29, 3.35], [0.33, 3.4], [0.3, 3.46], [0.42, 3.74], [0.46, 3.78]], TERRA, light ? 10 : 18); kit.box(e, k, 0.95, 0.95, 3.78, 4.0, TERRA, { bottom: TERRA }); }
    const I = kit.wall([[deep, P1], [deep, P0]]);
    I.skin({ s0: 0, s1: I.length, y0: 0.1, y1: 4 }, DEEP, [[I.length / 2, 3.1], [1.25, 1.5], [I.length - 1.25, 1.5]].map(([s, w]) => ({ s, w, y: 0.1, h: 3.2, reveal: 0.2, jamb: OAK, sash: { type: 'door', frame: OAK, lights: w > 2 ? [1, 1, 1] : [1], transom: 0.75, solid: 0.3 } })));
    for (const n of [P0, P1]) kit.quad([0.5, n, 0.1], [deep, n, 0.1], [deep, n, 4], [0.5, n, 4], DEEP);
    kit.flat([[-0.05, P0], [deep, P0], [deep, P1], [-0.05, P1]], 0.1, mat('#9d9482', F.ground)); kit.flat([[0.5, P0], [deep, P0], [deep, P1], [0.5, P1]], 4, DEEP, { down: true });
    // the balcony over it
    const a = v(22.6), b = v(10.0);
    MW.moulding(a, b, [[3.86, 0.04], [3.98, 0.3], [4.12, 0.34], [4.2, 0.62], [4.42, 0.7], [4.5, 0.62], [4.98, 0.62], [5.04, 0.74], [5.18, 0.74], [5.2, 0.42], [5.0, 0.42]], TERRA);
    MW.figure(a + 0.1, b - 0.1, 4.52, 4.96, 0.632, fig.head, 2.6);
    for (const n of [12.5, 14.55, 17.9, 19.8]) MW.moulding(v(n) - 0.24, v(n) + 0.24, [[3.5, 0.06], [3.7, 0.28], [3.98, 0.36], [4.18, 0.6]], TERRA);
    // area steps and their rail by the corner
    kit.fine(() => { const R = (n0, n1, e) => { for (const y of [0.55, 0.98]) kit.bar([e, n0, y], [e, n1, y], 0.022, M.iron); for (let n = n0; n <= n1 + 0.01; n += 0.4) kit.bar([e, n, 0], [e, n, 1.02], 0.018, M.iron); }; R(5.2, 7.4, -0.95); });
    for (const n of [11.4, 21.3]) { kit.bar([-0.05, n, 3.45], [-0.5, n, 3.6], 0.025, M.iron); kit.lathe(-0.5, n, [[0, 3.24], [0.13, 3.3], [0.17, 3.43], [0.12, 3.55], [0.05, 3.6]], mat('#e6e1d2', F.signpaint), 10); }
  }

  // ---- ground floor, Twenty-second Street: shops between piers every second window ---------------
  {
    const posts = [1, 3, 5, 7, 9, 11, 13, 15, 17, 19].map(S), ops = [];
    for (let i = 0; i < posts.length - 1; i++) {
      const a = posts[i] + 0.26, b = posts[i + 1] - 0.26, hall = i === 7, s = u((a + b) / 2), w = b - a;
      if (hall) ops.push({ s, w, y: 0.12, h: 3.75, reveal: 0.9, jamb: STONE, sash: { type: 'door', frame: OAK, lights: [0.8, 1, 1, 0.8], transom: 0.95, solid: 0.3 } });
      else { const d = i % 2 ? -1 : 1; ops.push({ s: s + d * 0.62, w: w - 1.24, y: 0.55, h: 3.35, reveal: 0.3, jamb: SHOP, sash: { type: 'plate', frame: SHOP, lights: [1, 1], transom: 0.9 } }, { s: s - d * (w / 2 - 0.58), w: 1.04, y: 0.12, h: 3.78, reveal: 0.95, jamb: SHOP, sash: { type: 'door', frame: OAK, transom: 0.9, solid: 0.3 } }); }
    }
    ops.push({ s: u(5.0), w: 1.25, y: 0.12, h: 3.78, reveal: 0.5, jamb: SHOP, sash: { type: 'door', frame: OAK, transom: 0.9, solid: 0.4 } });
    SW.skin({ s0: 0, s1: SW.length, y0: 0, y1: Y.line }, STONE, ops);
    for (const o of ops) if (o.sash.type === 'plate') { SW.rect(o.s - o.w / 2, o.s + o.w / 2, 0.55, 3.9, -2.2, ROOM); SW.box(o.s - o.w / 2, o.s + o.w / 2, 0.12, 0.55, -0.02, 0.04, SHOP); }
    for (const e of [4.2, ...posts]) { SW.column(u(e), 0, Y.beam, 0.23, STONE, { z: 0.12, base: 0.5, cap: 0.5, trim: TERRA, segs: light ? 8 : 14 }); }
    SW.box(0, SW.length, Y.beam, Y.beam + 0.3, 0, 0.07, TERRA);
    const sun = ['#d8d0ba', '#7b6a55'];
    for (const i of [0, 1, 2, 4, 5, 6, 8]) SW.awning(u(posts[i] + 0.1), u(posts[i + 1] - 0.1), 4.05, { reach: 2.0, drop: 1.45, valance: 0.26, stripes: i % 3 === 1 ? ['#ddd6c3', '#d2c9b2'] : sun, width: 0.3, sides: true, z: 0.1 });
  }

  // ---- the round corner -------------------------------------------------------------------------
  const turn = (c, a0, a1, n) => { const W = kit.wall(ring(c, a0, a1, n)); return [W, (deg) => W.length * (deg - a0) / (a1 - a0)]; };
  {
    const [R, at] = turn(T, 132, 318, seg), L = R.length, near = [202.6, 247.4], far = [157.8, 292.2], ops = [], tops = [];
    const open = (deg, w, f, more) => ({ s: at(deg), w, y: SILL[f], h: TALL[f], reveal: 0.2, jamb: BRICK, sash: { frame: SASH }, sill: { h: 0.16, out: 0.12, m: DARK, over: 0.16 }, ...more });
    for (let f = 3; f <= 7; f++) { for (const d of near) ops.push(open(d, 1.2, f)); for (const d of far) ops.push(open(d, 1.1, f)); }
    R.skin({ s0: 0, s1: L, y0: Y.sill3 - 0.1, y1: Y.belt }, BRICK, ops);
    for (const f of [8, 9]) { for (const d of near) tops.push(open(d, 1.2, f, { jamb: TERRA, sill: null })); for (const d of far) tops.push(open(d, 1.1, f)); }
    R.skin({ s0: 0, s1: L, y0: Y.belt, y1: Y.string + 0.1 }, BRICK, tops);
    R.skin({ s0: 0, s1: L, y0: Y.string + 0.1, y1: Y.top - 0.1 }, BRICK, [...near, ...far].map((d) => open(d, 1.25, 10, { head: 'round', sill: null, y: Y.arcade + 0.02 })));
    // the framed centre of the eighth and ninth floors
    const a = at(188), b = at(262), m = at(225), e0 = at(near[0]) + 0.62, e1 = at(near[1]) - 0.62;
    for (const [p, q] of [[a, a + 0.16], [b - 0.16, b]]) { R.box(p, q, Y.belt, 34.78, 0, 0.1, DARK); R.box(p < m ? p + 0.22 : p - 0.16, p < m ? p + 0.32 : p - 0.06, Y.belt, 34.6, 0, 0.06, PALE); }
    R.rect(e0, e1, Y.belt, 34.5, 0.03, TERRA); R.figure(e0 + 0.04, e1 - 0.04, Y.belt + 0.05, 30.95, 0.045, fig.climb); R.figure(e0 + 0.04, e1 - 0.04, 31.95, 34.3, 0.045, fig.climb);
    R.rect(a + 0.3, b - 0.3, 31.02, 31.78, 0.05, TERRA); R.figure(a + 0.3, b - 0.3, 31.05, 31.76, 0.062, fig.frieze, 1.9);
    R.moulding(a + 0.16, b - 0.16, [[31.78, 0.05], [31.84, 0.15], [31.96, 0.15], [32.0, 0]], DARK);
    R.moulding(a, b, [[34.46, 0], [34.52, 0.1], [34.7, 0.14], [34.82, 0.2], [34.86, 0]], TERRA);
    for (const d of far) { const s = at(d); R.rect(s - 0.62, s + 0.62, 31.02, 31.78, 0.02, TERRA); R.figure(s - 0.6, s + 0.6, 31.05, 31.74, 0.032, fig.panel); }
    string(R, 0, L, Y.string, Y.arcade, 0.24, DARK); belt(R, 0, L); swags(R, 0, L); crown(R, 0, L);
    // second floor: the taller windows, each in its own moulded frame
    const low = [...near.map((d) => ({ s: at(d), w: 1.24, y: 5.36, h: 3.2, reveal: 0.24, jamb: TERRA, sash: { frame: SASH } })), ...far.map((d) => ({ s: at(d), w: 1.1, y: 5.36, h: 3.2, reveal: 0.24, jamb: TERRA, sash: { frame: SASH } }))];
    R.skin({ s0: 0, s1: L, y0: Y.line, y1: Y.band }, TERRA, low);
    for (const o of low) { for (const d of [-1, 1]) R.box(o.s + d * (o.w / 2 + 0.16) - 0.08, o.s + d * (o.w / 2 + 0.16) + 0.08, o.y, 8.62, 0, 0.07, PALE); R.moulding(o.s - o.w / 2 - 0.26, o.s + o.w / 2 + 0.26, [[8.56, 0], [8.64, 0.08], [8.74, 0.12], [8.78, 0]], PALE); }
    plinth(R, 0, L);
    // it overhangs the doorway of the corner shop, which one column holds up
    kit.flat(ring({ ...T, r: T.r + 0.06 }, 0, 345, 23), Y.beam + 0.3, DARK, { down: true });
    R.moulding(0, L, [[Y.beam - 0.08, -0.5], [Y.beam + 0.02, -0.06], [Y.beam + 0.3, 0.06]], DARK);
    const [ce, cn] = [T.u - 1.95, T.v - 1.95];
    kit.box(ce, cn, 1.0, 1.0, 0, 0.16, STONE, { deg: 45 }); kit.lathe(ce, cn, [[0.45, 0.16], [0.45, 0.34], [0.36, 0.46], [0.4, 0.56], [0.33, 0.64]], STONE, light ? 10 : 20);
    kit.lathe(ce, cn, [[0.33, 0.64], [0.32, 1.9], [0.35, 1.94], [0.35, 2.02], [0.31, 2.06], [0.28, 3.3]], STONE, light ? 10 : 20); kit.lathe(ce, cn, [[0.28, 3.3], [0.33, 3.36], [0.29, 3.42], [0.42, 3.8], [0.5, 3.86], [0.5, 4.06]], TERRA, light ? 10 : 20);
    // its crest
    R.moulding(m - 0.95, m + 0.95, [[4.3, 0.44], [4.4, 0.52], [4.84, 0.5], [4.9, 0.44]], TERRA); kit.fine(() => { const f = fig.head; R.figure(m - 0.9, m + 0.9, 4.42, 4.84, 0.53, f); R.poly([[m - 0.75, 4.86, 0.46], [m + 0.75, 4.86, 0.46], [m + 0.4, 5.14, 0.42], [m, 5.3, 0.4], [m - 0.4, 5.14, 0.42]], TERRA); });
    // the shop's own walls, square to the streets behind the column
    const shop = kit.wall([[0.12, 3.9], [0.12, 1.55], [1.55, 0.12], [3.7, 0.12]]), [, c1, c2] = shop.at;
    shop.skin({ s0: 0, s1: shop.length, y0: 0, y1: Y.beam + 0.1 }, SHOP, [
      { s: c1 / 2 + 0.02, w: c1 - 0.5, y: 0.55, h: 3.2, reveal: 0.1, jamb: SHOP, sash: { type: 'plate', frame: SHOP, transom: 0.95, lights: [1, 1] } },
      { s: (c1 + c2) / 2, w: 1.5, y: 0.12, h: 3.6, reveal: 0.15, jamb: OAK, sash: { type: 'door', frame: OAK, lights: [1, 1], transom: 0.95, solid: 0.3 } },
      { s: (c2 + shop.length) / 2, w: shop.length - c2 - 0.35, y: 0.55, h: 3.2, reveal: 0.1, jamb: SHOP, sash: { type: 'plate', frame: SHOP, transom: 0.95, lights: [1, 1] } }]);
    shop.rect(0, shop.length, 0.1, 4, -1.9, ROOM);
    kit.flat([[-0.3, 4], [-0.3, -0.3], [4, -0.3], [4, 4]], 0.1, mat('#9d9482', F.ground));
  }
  // ---- the lesser round corner by the alley -----------------------------------------------------
  {
    const [R, at] = turn(C, 232, 375, light ? 8 : 16), L = R.length, d = at(306), one = (f, more = {}) => ({ s: d, w: 1.0, y: SILL[f], h: TALL[f], reveal: 0.18, jamb: BRICK, sash: { frame: SASH }, sill: { h: 0.16, out: 0.12, m: DARK, over: 0.14 }, ...more });
    R.skin({ s0: 0, s1: L, y0: Y.sill3 - 0.1, y1: Y.string + 0.1 }, BRICK, [3, 4, 5, 6, 7, 8, 9].map((f) => one(f)));
    R.skin({ s0: 0, s1: L, y0: Y.string + 0.1, y1: Y.top - 0.1 }, BRICK, [one(10, { head: 'round', sill: null, y: Y.arcade + 0.02 })]);
    R.skin({ s0: 0, s1: L, y0: 0, y1: Y.line }, STONE, [{ s: d, w: 1.1, y: 0.9, h: 2.9, reveal: 0.25, jamb: SHOP, sash: { type: 'plate', frame: SHOP, transom: 0.8 } }]); R.rect(d - 0.55, d + 0.55, 0.9, 3.8, -1, ROOM);
    R.skin({ s0: 0, s1: L, y0: Y.line, y1: Y.band }, BRICK, [second(d, 1.1)]); dress(R, second(d, 1.1));
    string(R, 0, L, Y.string, Y.arcade, 0.24, DARK); belt(R, 0, L); swags(R, 0, L); plinth(R, 0, L); crown(R, 0, L);
  }
  // rain pipes in the angles
  for (const [e, n] of [[4.12, -0.14], [-0.14, 3.72], [45.95, -0.12]]) { kit.bar([e, n, Y.line], [e, n, 38.1], e > 40 ? 0.06 : 0.1, PIPE, light ? 4 : 8); for (const y of [8.9, 14.2, 21, 27.2, 34.9]) kit.box(e, n, 0.3, 0.3, y, y + 0.12, PIPE, { bottom: PIPE }); }

  // ---- alley and north sides, and the light court: plain, as the map's outline allows ------------
  const plain = (W, n, { y0 = 0, from = 2, head = 'seg', w = 1.05 } = {}) => {
    const ops = []; for (let f = from; f <= 10; f++) { const y = f === 2 ? 5.9 : SILL[f], h = f === 2 ? 2.3 : 2.05; for (let i = 0; i < n; i++) ops.push({ s: W.length * (i + 0.5) / n, w, y, h, head, rise: 0.14, reveal: 0.18, jamb: COMMON, sash: { frame: SASH }, sill: { h: 0.14, out: 0.07, m: M.limestone, over: 0.06 } }); }
    W.skin({ s0: 0, s1: W.length, y0, y1: Y.top - 0.2 }, COMMON, ops); W.moulding(0, W.length, [[Y.top - 0.2, 0.04], [Y.top - 0.04, 0.04], [Y.top, -0.3], [Y.roof, -0.3]], M.limestone);
  };
  plain(kit.wall([[E1, 1.2], [E1, N1]]), 10);
  plain(kit.wall([[E1, N1], [WELL.e, N1]]), 3); plain(kit.wall([[WELL.w, N1], [0, N1]]), 4);
  plain(kit.wall([[WELL.e, N1], [WELL.e, WELL.s]]), 7, { y0: LOW, from: 3 }); plain(kit.wall([[WELL.e, WELL.s], [WELL.w, WELL.s]]), 6, { y0: LOW, from: 3 }); plain(kit.wall([[WELL.w, WELL.s], [WELL.w, N1]]), 7, { y0: LOW, from: 3 });
  kit.wall([[WELL.e, N1], [WELL.w, N1]]).skin({ s0: 0, s1: WELL.e - WELL.w, y0: 0, y1: LOW + 0.6 }, COMMON, [1, 2, 3, 4, 5].map((i) => ({ s: (WELL.e - WELL.w) * (i - 0.5) / 5, w: 1.2, y: 5.9, h: 2.2, head: 'seg', rise: 0.14, sash: { frame: SASH } })));
  kit.flat([[WELL.w, WELL.s], [WELL.e, WELL.s], [WELL.e, N1], [WELL.w, N1]], LOW, TAR);
  kit.gable([20.6, 16.6], [33.2, 16.6], [33.2, 23.6], [20.6, 23.6], LOW + 0.5, LOW + 2.4, mat('#77857f', F.stone), { hip: 3 }); kit.prism([[20.6, 16.6], [33.2, 16.6], [33.2, 23.6], [20.6, 23.6]], LOW, LOW + 0.5, TERRA, { top: null });
  // roofs, lift house, stacks
  const bar = (r) => kit.flat(r, Y.roof, TAR);
  bar([...ring(T, 180, 270, 6), ...ring(C, 270, 360, 6), [E1, WELL.s], [0, WELL.s]]); bar([[0, WELL.s], [WELL.w, WELL.s], [WELL.w, N1], [0, N1]]); bar([[WELL.e, WELL.s], [E1, WELL.s], [E1, N1], [WELL.e, N1]]);
  kit.box(13.2, 18.4, 7.4, 5.2, Y.roof, Y.roof + 3.4, COMMON, { top: TAR }); kit.box(37.2, 35.6, 2.6, 3.6, Y.roof, Y.roof + 6.2, COMMON);
  for (const [e, n] of [[7.3, 5.4], [24.5, 6.2], [44.2, 4.2], [5.2, 24.8]]) kit.box(e, n, 1.9, 0.9, Y.roof, Y.roof + 2.1, COMMON);
}
