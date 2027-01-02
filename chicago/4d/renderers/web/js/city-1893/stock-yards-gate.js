// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The Union Stock Gate, Exchange Avenue, with the police station built against its south end.
 *
 * Origin: the middle of the main arch on the line of the gate's east face; u east, v north. The
 * gate's figures are the Historic American Buildings Survey's measured drawings (IL-1219-A), with
 * the street 0.12 m lower as the 1891 photograph shows it. The same photograph gives what is gone
 * now: the hanging grille, the turrets' bowls and finials, and the whole station; Rascher's atlas
 * of August 1891 gives the station's plan.
 */
import { mat, M, FAMILY as F, offsetRing } from '../city-kit-1893.js';

const G = 0.12, H = (h) => h + G;                     // the survey's heights, from the street of 1893
const ROCK = ['#cabfa7', '#c0b59c', '#d1c7af', '#b8ad94', '#c5baa1'].map((c) => mat(c, F.rock));
const SOOTY = ['#8a816d', '#7f7764', '#918873', '#787060', '#857c69'].map((c) => mat(c, F.rock));
const BED = mat('#786e5b', F.carved), COVE = mat('#7b705c', F.carved), SMOOTH = mat('#c0b59b', F.carved), BAND = mat('#aa9f86', F.carved);
const METAL = mat('#5b5955', F.signpaint), TIN = mat('#75736d', F.signpaint), SEAM = mat('#33322f', F.signpaint), SOOT = mat('#4a443b', F.carved), TURRET = mat('#b7ab91', F.rock), IRON = mat('#25231f', F.iron), SLATE = mat('#4b4a4c', F.stone);
const DARKWORK = mat('#544b3b', F.carved), LEAFWORK = mat('#675c48', F.carved), SASH = mat('#3b3129', F.signpaint), DOOR = mat('#33261c', F.signpaint), LEAF = [mat('#33422a', F.cloth), mat('#3d4d30', F.cloth), mat('#2a3723', F.cloth)];
const hash = (i) => { const x = Math.sin(i * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };

/** One rock-faced block: its face swells from the top edge to a broken lower edge that throws a shadow on the course below. */
function block(W, a, b, y0, y1, out, g, m) {
  const t0 = out * (.18 + .3 * g(0)), t1 = out * (.18 + .3 * g(1)), b0 = out * (.55 + .45 * g(2)), b1 = out * (.55 + .45 * g(3)), d = (y1 - y0) * .16, l = y0 + d * g(6), r = y0 + d * g(7);
  if (b - a > .34) { // a long one breaks forward somewhere near its middle
    const c = a + (b - a) * (.35 + .3 * g(8)), p = out * (.7 + .3 * g(5)), q = y0 + d * g(4), t = out * (.3 + .3 * g(9));
    W.poly([[a, l, b0], [c, q, p], [c, y1, t], [a, y1, t0]], m); W.poly([[c, q, p], [b, r, b1], [b, y1, t1], [c, y1, t]], m); W.poly([[a, l, 0], [c, q, 0], [c, q, p], [a, l, b0]], m); W.poly([[c, q, 0], [b, r, 0], [b, r, b1], [c, q, p]], m);
  } else { W.poly([[a, l, b0], [b, r, b1], [b, y1, t1], [a, y1, t0]], m); W.poly([[a, l, 0], [b, r, 0], [b, r, b1], [a, l, b0]], m); }
  W.poly([[a, l, 0], [a, l, b0], [a, y1, t0]], m); W.poly([[b, r, b1], [b, r, 0], [b, y1, t1]], m);
}

/** Rock-faced courses over part of a wall, as uneven blocks with open joints. `gaps(y)` lists the [s0, s1] runs to leave bare at that height. */
export function rock(kit, W, s0, s1, y0, y1, gaps = () => [], { course = .28, long = .52, seed = 1, out = .12, over = null, sooty = 99 } = {}) {
  if (kit.light) return;
  const rows = Math.max(1, Math.round((y1 - y0) / course)), lines = [y0];
  for (let r = 1; r < rows; r++) lines.push(y0 + (y1 - y0) * (r + (hash(seed + r * 7.7) - .5) * .62) / rows);
  lines.push(y1);
  for (let r = 0; r < rows; r++) {
    const a = lines[r], b = lines[r + 1], j = .007, cut = [...gaps(a + .02), ...gaps(b - .02), ...gaps((a + b) / 2)].sort((p, q) => p[0] - q[0]);
    const TONE = b > sooty ? SOOTY : ROCK; // the rain never washes the stones under the ledge
    let runs = [[s0, s1]];
    for (const [c, d] of cut) runs = runs.flatMap(([p, q]) => (d <= p || c >= q ? [[p, q]] : [[p, c], [d, q]].filter(([m, n]) => n - m > .05)));
    // blocks cut to the curve where a course meets the back of an arch
    if (over) for (const [c, d] of cut.reduce((u, [p, q]) => { const t = u.at(-1); if (t && p <= t[1]) t[1] = Math.max(t[1], q); else u.push([p, q]); return u; }, []).map(([p, q]) => [Math.max(s0, p), Math.min(s1, q)]).filter(([p, q]) => q > p)) {
      const n = Math.ceil((d - c) / .36);
      for (let i = 0; i < n; i++) {
        const x0 = c + (d - c) * i / n + j, x1 = c + (d - c) * (i + 1) / n - j, l0 = Math.min(b - .015, Math.max(a + j, over(x0))), l1 = Math.min(b - .015, Math.max(a + j, over(x1)));
        if (b - Math.min(l0, l1) < .05) continue;
        const g = (k) => hash(seed + r * 11.3 + i * 3.7 + k), z0 = out * (.5 + .4 * g(0)), z1 = out * (.5 + .4 * g(1));
        W.poly([[x0, l0, z0], [x1, l1, z1], [x1, b - j, out * .35], [x0, b - j, out * .35]], TONE[Math.floor(g(2) * 5)]);
      }
    }
    runs.forEach(([p, q], k) => {
      const n = Math.max(1, Math.round((q - p) / (long * (.75 + .5 * hash(seed + r * 3.3))))), cuts = [p];
      for (let i = 1; i < n; i++) cuts.push(p + (q - p) * (i + (hash(seed + r * 31 + i * 7 + k * 13) - .5) * .75) / n);
      cuts.push(q);
      for (let i = 0; i < n; i++) {
        const g = (c) => hash(seed + r * 17.3 + i * 5.1 + k * 2.9 + c * 1.37), m = TONE[Math.floor(g(9) * 5)];
        // now and then a tall block gives way to two thin ones
        if (b - a > .3 && g(4) < .3) { const h = a + (b - a) * (.4 + .2 * g(5)); block(W, cuts[i] + j, cuts[i + 1] - j, a + j, h - j, out * .8, g, m); block(W, cuts[i] + j, cuts[i + 1] - j, h + j, b - j, out * .8, (c) => g(c + 20), TONE[Math.floor(g(2) * 5)]); } else block(W, cuts[i] + j, cuts[i + 1] - j, a + j, b - j, out, g, m);
      }
    });
  }
}

/** A moulding swept round a segmental arch. `bands` are [material, [[out from the soffit, projection], …]]. */
function archMould(kit, W, s, a, bands) {
  const R = (a.c * a.c + a.r * a.r) / (2 * a.r), cy = a.y + a.r - R, T = Math.asin(a.c / R), n = kit.light ? 6 : 24, P = (t, [o, z]) => [s + (R + o) * Math.sin(t), cy + (R + o) * Math.cos(t), z];
  for (const [m, prof] of bands) for (let k = 0; k < prof.length - 1; k++) for (let i = 0; i < n; i++) { const t0 = -T + 2 * T * i / n, t1 = -T + 2 * T * (i + 1) / n; W.poly([P(t0, prof[k]), P(t1, prof[k]), P(t1, prof[k + 1]), P(t0, prof[k + 1])].reverse(), m); }
  const all = bands.flatMap((b) => b[1]);
  for (const e of [-1, 1]) for (let i = 0; i < all.length - 1; i++) { const [p, q] = [all[i], all[i + 1]]; if (q[0] - p[0] < 1e-4) continue; const f = [P(e * T, [p[0], 0]), P(e * T, [q[0], 0]), P(e * T, q), P(e * T, p)]; W.poly(e > 0 ? f : f.reverse(), bands.at(-1)[0]); }
}

/** One carved leaf: a small ridged blade lying on the wall. */
function leaf(W, s, y, a, len, wide, z, m) {
  const c = Math.cos(a), d = Math.sin(a), P = (t, w, h) => [s + c * t * len - d * w * wide, y + d * t * len + c * w * wide, z + h], tip = P(1, 0, .008), foot = P(0, 0, 0), r1 = P(.3, 0, len * .28), r2 = P(.68, 0, len * .22), l = P(.4, .5, .004), q = P(.4, -.5, .004);
  for (const t of [[foot, r1, l], [l, r1, r2], [l, r2, tip], [foot, q, r1], [q, r2, r1], [q, tip, r2]]) W.poly(t, m);
}

/** Half the clear width of a segmental arch ring (chord half `c`, spring `y`, rise `r`, ring `w`) at height q; 0 above it. */
function halfAt(c, y, r, w, q) {
  if (q <= y) return c;
  const R = (c * c + r * r) / (2 * r), cy = y + r - R, e = R + w, d = e * e - (q - cy) * (q - cy);
  return d > 0 ? Math.sqrt(d) : 0;
}

/** Half the width a whole arch takes at height q, its moulded ring and the ring's slanting ends included. */
function ringAt(a, q) {
  const R = (a.c * a.c + a.r * a.r) / (2 * a.r);
  return Math.min(halfAt(a.c, a.y, a.r, a.w, q), a.c + Math.max(0, q - a.y) * a.c / (R - a.r));
}

/** The height of a moulded arch's back, `x` from its middle; far below it beyond the arch's foot. */
function backAt(a, x) {
  const R = (a.c * a.c + a.r * a.r) / (2 * a.r), e = R + a.w + .02;
  return Math.abs(x) > e * a.c / R ? -9 : a.y + a.r - R + Math.sqrt(e * e - x * x);
}

/** Four sloping faces between two rings with the same corners. */
function loft(kit, a, y0, b, y1, m) { a.forEach((p, i) => { const j = (i + 1) % a.length; kit.quad([...p, y0], [...a[j], y0], [...b[j], y1], [...b[i], y1], m); }); }
const box4 = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];

/** The curled horn at a ridge's end, in the plane of the ridge. `d` is the way it curls. */
function horn(kit, u, v, y, d, k = 1) {
  const pts = [[0, 0], [-.46, 0], [-.45, .1], [-.38, .14], [-.34, .23], [-.24, .27], [-.19, .37], [-.1, .42], [-.03, .52], [.07, .58], [.02, .46], [.02, .3], [.05, .14], [.04, 0]];
  const at = pts.map(([a, b]) => [v + d * a * k, y + b * k]), w = .1;
  const c = [v - d * .18 * k, y + .05 * k];
  for (const e of [-w, w]) for (let i = 0; i < at.length - 1; i++) { const t = [[u + e, ...c], [u + e, ...at[i]], [u + e, ...at[i + 1]]]; kit.tri(...(e > 0 ? t : [t[0], t[2], t[1]]), METAL); }
  for (let i = 0; i < at.length - 1; i++) kit.quad([u - w, ...at[i]], [u + w, ...at[i]], [u + w, ...at[i + 1]], [u - w, ...at[i + 1]], METAL);
}

/** A steep metal roof on a wing or the middle: standing seams, a roll, an upright crest and its horns. */
function metalRoof(kit, lo, y0, hi, y1, crest, ends, seam = .66, skin = METAL) {
  loft(kit, lo, y0, hi, y1, skin); kit.flat(hi, y1, skin);
  const [u0, v0] = hi[0], [u1, v1] = hi[2], mid = (u0 + u1) / 2;
  kit.fine(() => {
    for (const [i, j, e] of [[1, 2, 1], [0, 3, -1]]) { const n = Math.round(Math.abs(hi[j][1] - hi[i][1]) / seam); for (let k = 0; k <= n; k++) { const t = k / n, f = (r, a) => r[i][a] + (r[j][a] - r[i][a]) * t; const b = [f(hi, 0) + e * .012, f(hi, 1), y1]; const s = lo[i][0] + (lo[j][0] - lo[i][0]) * t, run = Math.min(Math.max(f(hi, 1), Math.min(lo[i][1], lo[j][1])), Math.max(lo[i][1], lo[j][1])); kit.bar([s + e * .006, run, y0], b, .013, SEAM, 3); } }
  });
  kit.bar([mid, v0 - .04, y1 + .03], [mid, v1 + .04, y1 + .03], .075 + (u1 - u0) * .25, METAL, 8);
  // the crest is a cove that flares to its top edge
  const cove = [[.1, y1 + .05], [.07, y1 + .12], [.08, y1 + (crest - y1) * .6], [.13, crest - .03], [.15, crest]].map(([w, y]) => [box4(mid - w, v0 + .1 - w * .8, mid + w, v1 - .1 + w * .8), y]);
  for (let i = 1; i < cove.length; i++) loft(kit, cove[i - 1][0], cove[i - 1][1], cove[i][0], cove[i][1], skin);
  kit.flat(cove.at(-1)[0], crest, skin);
  for (const [v, d, k = 1] of ends) horn(kit, mid, v, y1 + .08, d, k);
}

/** A round corner turret on its bowl, with a cone of overlapping courses and a finial. */
function turret(kit, u, v) {
  const q = kit.light ? 8 : 20;
  kit.lathe(u, v, [[.43, H(4.27)], [.43, H(6.1)]], TURRET, q);
  // rough blocks a finger proud of the shaft, in five uneven courses
  kit.fine(() => { let y = H(4.3); for (let i = 0; i < 6; i++) { const h = .22 + .15 * hash(i * 3.3 + u + v), top = i === 5 ? H(6.05) : Math.min(H(6.0), y + h + .03), n = 5, off = hash(i * 9.1 + v) * 1.2; for (let k = 0; k < n; k++) { const a0 = off + k * 2 * Math.PI / n + .015, a1 = off + (k + 1) * 2 * Math.PI / n - .015, r = .436 + .016 * hash(i * 5 + k * 2.7 + v), m = ROCK[Math.floor(hash(i * 7 + k * 3.1 + u) * 5)], P = (t, q2, z) => [u + q2 * Math.cos(t), v + q2 * Math.sin(t), z], st = 4; for (let j = 0; j < st; j++) { const t0 = a0 + (a1 - a0) * j / st, t1 = a0 + (a1 - a0) * (j + 1) / st; kit.quad(P(t0, r, y + .008), P(t1, r, y + .008), P(t1, r, top - .008), P(t0, r, top - .008), m); } } y = top; } });
  kit.lathe(u, v, [[.43, H(6.06)], [.475, H(6.1)], [.49, H(6.18)], [.45, H(6.21)], [.465, H(6.58)], [.5, H(6.62)]], SMOOTH, q);
  const cone = [[6.62, .505, .46], [6.9, .445, .37], [7.17, .36, .28], [7.45, .27, .195], [7.73, .185, .115], [7.99, .105, .04]];
  cone.forEach(([y, a, b], i) => { const up = cone[i + 1], t = H(up?.[0] ?? 8.17); kit.lathe(u, v, [[b * .8, H(y)], [a, H(y)], [a, H(y) + .03], [(a + b) / 2 + .012, H(y) + .16], [up ? up[1] - .03 : .035, t]], SMOOTH, q); });
  kit.lathe(u, v, [[.035, H(8.16)], [.03, H(8.19)], [.07, H(8.23)], [.07, H(8.29)], [0, H(8.35)]], BAND, kit.light ? 5 : 9);
  // ring, roll and bowl
  kit.lathe(u, v, [[0, H(3.44)], [.07, H(3.46)], [.09, H(3.52)], [.06, H(3.57)], [.16, H(3.6)], [.3, H(3.68)], [.39, H(3.8)], [.41, H(3.9)], [.46, H(3.92)], [.46, H(3.99)], [.42, H(4.02)], [.43, H(4.08)], [.5, H(4.12)], [.5, H(4.22)], [.43, H(4.29)]], SMOOTH, q);
}

/** The carved panel in the gable: a dark leafy ground under an arch, and a steer's head with its horns standing out of it. */
function steer(kit, W, s, y0) {
  const cy = H(7), r = .5, hw = .76, n = kit.light ? 6 : 16, z0 = .065, HEAD = mat('#a69b84', F.carved), HORN = mat('#b7ad97', F.carved), LEAVES = [mat('#5d5341', F.carved), mat('#6a5f4b', F.carved), mat('#50472f', F.carved)], GROUND = mat('#3c3427', F.carved);
  const arch = Array.from({ length: n + 1 }, (_, i) => [s + r * Math.cos(Math.PI * i / n), cy + r * Math.sin(Math.PI * i / n)]);
  W.face([[s - hw, y0], [s + hw, y0], [s + hw, cy], ...arch, [s - hw, cy]], z0, GROUND);
  // a plain edge round the panel
  const rim = [[s - hw, y0], [s + hw, y0], [s + hw, cy], ...arch, [s - hw, cy]];
  rim.forEach((a, i) => { const b = rim[(i + 1) % rim.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .01) return; const t = [-(b[1] - a[1]) / l * .05, (b[0] - a[0]) / l * .05]; W.poly([[...a, z0 + .05], [...b, z0 + .05], [b[0] + t[0], b[1] + t[1], z0 + .05], [a[0] + t[0], a[1] + t[1], z0 + .05]], LEAVES[1]); W.poly([[a[0] + t[0], a[1] + t[1], z0 + .05], [b[0] + t[0], b[1] + t[1], z0 + .05], [b[0] + t[0], b[1] + t[1], z0], [a[0] + t[0], a[1] + t[1], z0]], GROUND); });
  const c = [s, H(6.93)];
  kit.fine(() => { for (let j = 0; j < 14; j++) for (let i = 0; i < 15; i++) { const x = s - .72 + .105 * (i + (j % 2) / 2), y = y0 + .06 + j * .085, d = Math.hypot(x - s, y - cy); if (Math.abs(x - s) > hw - .07 || (y > cy - .04 && d > r - .07)) continue; if (Math.abs(x - s) < .17 && y > c[1] - .4 && y < c[1] + .3) continue; const a = Math.atan2(y - c[1], x - c[0]) + (hash(i * 3.1 + j * 7.7) - .5) * 1.3; leaf(W, x - Math.cos(a) * .05, y - Math.sin(a) * .05, a, .12, .085, z0 + .004, LEAVES[(i + j * 2) % 3]); } });
  // the head, one modelled surface from the poll down to the muzzle
  const prof = [[.3, .05, .05], [.27, .14, .12], [.2, .195, .19], [.1, .215, .23], [.03, .2, .245], [-.06, .165, .25], [-.14, .145, .255], [-.21, .15, .27], [-.27, .145, .25], [-.31, .1, .18], [-.33, .02, .06]], m = kit.light ? 4 : 10;
  const P = (j, i) => { const [q, w, d] = prof[j], t = Math.PI * (i / m), x = -Math.cos(t) * w, e = Math.abs(x); let z = z0 + .02 + d * Math.pow(Math.sin(t), .7); if (j === 3) z += .035 * Math.exp(-(((e - .13) / .04) ** 2)); if (j === 4) z -= .03 * Math.exp(-(((e - .12) / .035) ** 2)); if (j === 7) z -= .035 * Math.exp(-(((e - .055) / .022) ** 2)); if (j === 2) z += .03 * Math.exp(-((x / .07) ** 2)); return [s + x, c[1] + q, z]; };
  for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < m; i++) { const q = [P(j + 1, i), P(j + 1, i + 1), P(j, i + 1), P(j, i)]; W.poly([q[0], q[1], q[2]], HEAD); W.poly([q[0], q[2], q[3]], HEAD); }
  for (const d of [-1, 1]) {
    const h = [[.12, .22, .14, .062], [.25, .235, .19, .058], [.37, .27, .22, .046], [.445, .35, .23, .032], [.45, .45, .23, .01]].map(([x, q, z, w]) => [W.point(s + d * x, c[1] + q, z0 + z), w]);
    for (let i = 0; i < h.length - 1; i++) kit.bar(h[i][0], h[i + 1][0], (h[i][1] + h[i + 1][1]) / 2, HORN, kit.light ? 4 : 7);
    W.poly([[s + d * .17, c[1] + .17, z0 + .14], [s + d * .29, c[1] + .06, z0 + .17], [s + d * .4, c[1] + .08, z0 + .1], [s + d * .3, c[1] + .18, z0 + .13]][d > 0 ? 'slice' : 'reverse'](), HEAD);
    W.poly([[s + d * .15, c[1] + .045, z0 + .2], [s + d * .19, c[1] + .055, z0 + .165], [s + d * .17, c[1] + .09, z0 + .185]], mat('#2c251b', F.carved));
  }
}

const MAIN = { c: 2.47, y: H(4.16), r: .83, w: .72 }, SOUTH = { v: -4.675, c: .925, y: H(1.87), r: .41, w: .48 }, NORTH = { v: 4.92, c: 1.245, y: H(1.93), r: .42, w: .56 };
const S_END = -6.88, N_END = 6.94, WEST = -1.5, T0 = -3.64, T1 = 3.71, LOW = -.35;

function gate(kit) {
  for (const east of [true, false]) {
    const W = east ? kit.wall([[0, S_END], [0, N_END]]) : kit.wall([[WEST, N_END], [WEST, S_END]]), L = W.length;
    const S = (v) => (east ? v - S_END : N_END - v), arches = [{ v: 0, ...MAIN }, SOUTH, NORTH];
    const ops = arches.map((a) => ({ s: S(a.v), w: 2 * a.c, y: LOW, h: a.y + a.r - LOW, head: 'seg', rise: a.r, reveal: .751, jamb: BAND, sash: { type: 'none' } }));
    const c = [S(T0), S(T1)].sort((a, b) => a - b), top = H(6.9);
    W.skin({ ring: [[0, LOW], [L, LOW], [L, H(4.3)], [c[1], H(4.3)], [c[1], top], [c[0], top], [c[0], H(4.3)], [0, H(4.3)]] }, BED, ops);
    // the mouldings cover the stones' ends, so only the openings themselves are left out
    const gap = (q) => arches.map((a) => [a, ringAt(a, q)]).filter(([a, h]) => h).map(([a, h]) => [S(a.v) - h - .03, S(a.v) + h + .03]);
    const feet = [[MAIN.c, NORTH.v - NORTH.c], [-(4.675 - .925), -MAIN.c]].map(([p, q]) => [S(p), S(q)].sort((m, n) => m - n)).map(([p, q]) => [p - .06, q + .06]), over = (x) => Math.max(...arches.map((a) => backAt(a, x - S(a.v)))), o = { seed: east ? 3 : 91, over, sooty: H(3.1) };
    rock(kit, W, 0, L, H(.52), H(3.27), gap, o); rock(kit, W, 0, L, LOW, H(.52), () => [...gap(.3), ...feet], { seed: 5 });
    rock(kit, W, c[0], c[1], H(4.34), H(6.06), gap, { seed: east ? 41 : 57, long: .6, over });
    rock(kit, W, c[0], c[1], H(6.32), H(6.6), () => [], { seed: east ? 7 : 19, long: .7, course: .28, out: .07 });
    // arch mouldings: a roll at the soffit, the flat lettered face, a deep hollow in shadow, and the hood
    for (const a of arches) {
      const w = a.w, big = a === arches[0], face = big ? .5 : .25;
      archMould(kit, W, S(a.v), a, [[SMOOTH, [[0, 0], [0, .1], [.03, .135], [.075, .135], [.1, .1]]], [COVE, [[.1, .1], [.115, .07]]], [SMOOTH, [[.115, .07], [face, .07]]], [COVE, [[face, .07], [face + .06, .065], [w - .1, .1], [w - .03, .2]]], [BAND, [[w - .03, .2], [w - .03, .27], [w, .31], [w + .06, .31], [w + .1, .27], [w + .1, 0]]]]);
      const R = (a.c * a.c + a.r * a.r) / (2 * a.r), end = a.c * (R + w) / R, foot = a.y + a.r - R + (R + w) * Math.sqrt(1 - (a.c / R) ** 2);
      for (const d of [-1, 1]) { const t = [S(a.v) + d * (end - .1), S(a.v) + d * (end + (big ? .13 : .2))].sort((m, n) => m - n); W.box(t[0], t[1], foot - .17, foot, 0, .29, BAND); }
    }
    if (east) {
      // the legend, letter by letter round the ring
      const text = 'UNION-STOCK-YARD-CHARTERED-1865', R = (MAIN.c ** 2 + MAIN.r ** 2) / (2 * MAIN.r), cy = MAIN.y + MAIN.r - R, q = R + .305, span = 2 * 2.7 / q;
      [...text].forEach((ch, i) => { const t = -span / 2 + span * (i + .5) / text.length; W.sign({ text: ch, s: S(0) + q * Math.sin(t), y: cy + q * Math.cos(t), w: .2, h: .3, tilt: -t * 180 / Math.PI, z: .078, color: '#4b4232', font: '400 Georgia, "Times New Roman", serif' }); });
    }
    // string course from turret to turret, and the gable over the arch
    W.moulding(c[0], c[1], [[H(6.05), 0], [H(6.08), .07], [H(6.13), .07], [H(6.16), .12], [H(6.25), .12], [H(6.29), 0]], SMOOTH);
    const t = (v, h, z) => [S(0) + (east ? v : -v), H(h), z], face = (p) => W.poly(east ? p : p.slice().reverse(), SMOOTH);
    W.face([[S(0) - 2.1, H(6.05)], [S(0) + 2.1, H(6.05)], [S(0), H(8.14)]], .06, BED);
    rock(kit, W, S(0) - 2, S(0) + 2, H(6.3), H(8.0), (q) => { const w = Math.max(0, 8.06 + G - q - .2); return [[S(0) - 3, S(0) - w], [S(0) + w, S(0) + 3]]; }, { seed: 77, course: .24, long: .42, out: .12 });
    for (const d of [-1, 1]) {
      // the rakes: a broad band with a moulded outer edge, down to a carved boss
      const run = (a, b, z0, z1, m) => {
        const p = [[d * 3.22, 4.94], [0, 8.16]], n = [-d * Math.SQRT1_2, -Math.SQRT1_2], q = (i, w) => [p[i][0] + n[0] * w, p[i][1] + n[1] * w];
        const A = q(0, a), B = [0, 8.16 - a * Math.SQRT2], C = [0, 8.16 - b * Math.SQRT2], D = q(0, b), order = (x) => (d > 0 ? x : x.slice().reverse()), g = ([x, h], z) => t(x, h, z);
        face(order([g(D, z1), g(A, z1), g(B, z1), g(C, z1)])); face(order([g(A, z0), g(B, z0), g(B, z1), g(A, z1)].reverse())); face(order([g(D, z0), g(C, z0), g(C, z1), g(D, z1)])); face(order([g(D, z0), g(A, z0), g(A, z1), g(D, z1)]));
      };
      run(-.02, .08, 0, .26, SMOOTH); run(.08, .22, 0, .17, SMOOTH); run(.22, .29, 0, .22, SMOOTH);
      // above the string the little roof behind shows as a dark edge over the coping
      { const a = [d * 1.2, 6.99], b = [0, 8.19], k = .09 * Math.SQRT1_2, z = .36, A = t(...a, z), B = t(...b, z), C = t(0, b[1] + .125, z), D = t(a[0] + d * k, a[1] + k, z), back = (q) => [q[0], q[1], 0]; face(d > 0 ? [A, D, C, B] : [B, C, D, A]); face((d > 0 ? [D, back(D), back(C), C] : [C, back(C), back(D), D])); face(d > 0 ? [back(A), A, B, back(B)] : [back(B), B, A, back(A)]); face(d > 0 ? [back(A), back(D), D, A] : [A, D, back(D), back(A)]); for (const f of [[A, D, C, B]]) W.poly((east === (d > 0) ? f : f.slice().reverse()).map(([x, h, q]) => [x, h, q + .002]), METAL); }
      const [e, n] = W.point(S(0) + d * 3.1, 0, .12); kit.lathe(e, n, [[.05, H(4.64)], [.17, H(4.7)], [.2, H(4.8)], [.17, H(4.9)], [.08, H(4.97)]], BAND, 9);
    }
    if (east) { const Z = { ...W, poly: (p, m) => W.poly(p.map(([a, b, z]) => [a, b, z + .1]), m), face: (p, z, m) => W.face(p, z + .1, m), point: (a, b, z) => W.point(a, b, z + .1) }; steer(kit, Z, S(0), H(6.3)); }
  }
  // ends
  for (const [a, b] of [[[0, N_END], [WEST, N_END]], [[WEST, S_END], [0, S_END]]]) { const W = kit.wall([a, b]); W.skin({ y0: LOW, y1: H(4.3) }, BED); rock(kit, W, 0, 1.5, LOW, H(3.27), () => [], { seed: a[1] > 0 ? 21 : 33 }); }
  // plinth blocks, string, smooth band and cornice, returned round each end
  for (const [v0, v1] of [[MAIN.c, NORTH.v - NORTH.c], [-(4.675 - .925), -MAIN.c]]) { kit.prism(box4(WEST - .06, v0 - .05, .06, v1 + .05), LOW, H(.14), BAND); kit.prism(box4(WEST - .05, v0 - .03, .05, v1 + .03), H(.14), H(.46), SMOOTH); kit.slope(box4(WEST - .05, v0 - .03, .05, v1 + .03), H(.46), H(.52), .05, SMOOTH); }
  for (const ring of [[[0, MAIN.c], [0, N_END], [WEST, N_END], [WEST, MAIN.c]], [[WEST, -MAIN.c], [WEST, S_END], [0, S_END], [0, -MAIN.c]]]) {
    const W = kit.wall(ring), L = W.length, e = 1.15;
    W.moulding(0, L, [[H(3.44), .03], [H(3.54), .03], [H(4.14), .03]], SMOOTH);
    // the string: a thin ledge far out from the wall, a dark hollow under it. It returns only a little round the gate's end
    ring.slice(1).forEach((b, i) => { const a = ring[i], face = a[0] === b[0], out = face ? .4 : .1, x = face ? .06 : 0, d = Math.sign(b[1] - a[1]); const V = face ? kit.wall([[a[0], a[1] - (Math.abs(a[1]) > 6 ? d * x : 0)], [b[0], b[1] + (Math.abs(b[1]) > 6 ? d * x : 0)]]) : kit.wall([a, b]); V.moulding(0, V.length, [[H(3.25), 0], [H(3.27), .03], [H(3.43), .05], [H(3.45), out - .03]], DARKWORK); V.moulding(0, V.length, [[H(3.45), out - .03], [H(3.46), out], [H(3.52), out], [H(3.56), .03]], SMOOTH); });
    W.moulding(e, L - e, [[H(4.1), .03], [H(4.14), .1], [H(4.2), .13], [H(4.25), .22], [H(4.34), .24], [H(4.36), 0]], SMOOTH, { caps: false });
  }
  const C = kit.wall([[0, T0], [0, T1], [WEST, T1], [WEST, T0]], { closed: true });
  C.skin({ s0: T1 - T0, s1: T1 - T0 + 1.5, y0: H(4.3), y1: H(6.9) }, BAND); C.skin({ s0: 2 * (T1 - T0) + 1.5, s1: C.length, y0: H(4.3), y1: H(6.9) }, BAND);
  // the middle roof's eave stops at the raking sides of the back gable
  const mid = T1 - T0 + 1.5 + T1; for (const [p, q] of [[0, mid - 1.4], [mid + 1.4, C.length]]) C.moulding(p, q, [[H(6.6), 0], [H(6.63), .05], [H(6.82), .07], [H(6.87), .12], [H(6.96), .14], [H(6.97), 0]], SOOT, { caps: false });
  // roofs
  const m = WEST / 2;
  metalRoof(kit, box4(WEST - .1, S_END - .1, .1, T0 - .2), H(4.34), box4(m - .1, -6.18, m + .1, T0 - .2), H(5.9), H(6.33), [[-6.18, -1, .5]]);
  metalRoof(kit, box4(WEST - .1, T1 + .2, .1, N_END + .1), H(4.34), box4(m - .1, T1 + .2, m + .1, 6.24), H(5.9), H(6.33), [[6.24, 1]]);
  metalRoof(kit, box4(m - .84, -3.6, m + .84, 3.64), H(6.94), box4(m - .17, -2.58, m + .17, 2.64), H(9.13), H(9.6), [], .67, TIN);
  // the gable's own ridge runs through the roof from face to face
  for (const d of [-1, 1]) { const p = [[WEST - .06, d * 2.1, H(6.05)], [.06, d * 2.1, H(6.05)], [.06, 0, H(8.14)], [WEST - .06, 0, H(8.14)]]; kit.quad(...(d > 0 ? p : p.slice().reverse()), SMOOTH); }
  for (const u of [.12, WEST - .12]) for (const v of [T0, T1]) turret(kit, u, v);

  ironwork(kit);
  buttress(kit);
}

/** The grille hung in the slot of the main arch, the north arch's closed leaves, the south arch's folded back, and the fence. */
function ironwork(kit) {
  const u = WEST / 2, a = MAIN, R = (a.c ** 2 + a.r ** 2) / (2 * a.r), cy = a.y + a.r - R, soffit = (v) => cy + Math.sqrt(R * R - v * v), rod = (p, q, r = .012) => kit.bar(p, q, r, IRON, 4);
  const rails = [H(3.76), H(3.98)], n = kit.light ? 11 : 27;
  for (const y of rails) kit.box(u, 0, .05, 2 * a.c, y - .022, y + .022, IRON, { bottom: IRON });
  kit.box(u, 0, .035, 2 * 2.1, H(4.44) - .015, H(4.44) + .015, IRON, { bottom: IRON });
  for (let i = 0; i < n; i++) { const v = -a.c + 2 * a.c * (i + .5) / n; rod([u, v, rails[0]], [u, v, soffit(v) - .01], .011); }
  kit.fine(() => {
    for (let i = 0; i < 18; i++) scroll(kit, u, -a.c + 2 * a.c * (i + .5) / 18, H(3.87), .088, i % 2 ? 1 : -1);
    for (let i = 0; i < 9; i++) { const v = -a.c + 2 * a.c * (i + .5) / 9; kit.lathe(u, v, [[0, H(3.66)], [.022, H(3.7)], [.012, rails[0]]], IRON, 5); }
    for (const d of [-1, 1]) { rod([u, d * 2.2, H(4.0)], [u, d * .5, H(4.93)], .014); rod([u, d * 2.2, H(4.44)], [u, d * 1.2, H(4.0)], .01); }
  });
  const leaf = (e, n0, deg, w, h) => kit.at(e, n0, deg, () => {
    for (const [y, t] of [[.14, .02], [.34, .014], [h - .2, .014], [h - .02, .02]]) kit.box(w / 2, 0, w, .034, y - t, y + t, IRON, { bottom: IRON });
    for (const x of [.02, w - .02]) kit.box(x, 0, .045, .045, .05, h + .06, IRON);
    const k = Math.round(w / (kit.light ? .3 : .105));
    for (let i = 1; i < k; i++) { kit.bar([w * i / k, 0, .14], [w * i / k, 0, h + .05], .0095, IRON, 4); }
    kit.fine(() => { for (let i = 0; i < k; i += 1) scroll(kit, 0, w * (i + .5) / k, h - .11, .04, i % 2 ? 1 : -1, true); });
    kit.bar([.03, 0, .2], [w - .03, 0, h - .25], .012, IRON, 4);
  });
  leaf(u, NORTH.v - NORTH.c + .03, 90, NORTH.c - .04, H(1.34)); leaf(u, NORTH.v + NORTH.c - .03, -90, NORTH.c - .04, H(1.34));
  leaf(u, SOUTH.v - SOUTH.c + .04, 176, 1.75, H(1.34));
  // the fence from the buttress to the pens
  const W = kit.wall([[.02, 7.55], [.02, 10.6]]), L = W.length, k = Math.round(L / (kit.light ? .4 : .12));
  for (const [y, t] of [[.14, .016], [H(1.04), .014], [H(1.24), .018]]) W.box(0, L, y - t, y + t, -t, t, IRON, { back: true });
  for (let i = 0; i <= k; i++) { const [e, n1] = W.point(L * i / k, 0, 0); kit.bar([e, n1, .02], [e, n1, H(1.36)], i % 12 ? .009 : .02, IRON, 4); }
  kit.fine(() => { for (let i = 0; i < k; i++) { const [e, n1] = W.point(L * (i + .5) / k, 0, 0); scroll(kit, e, n1, H(1.14), .045, i % 2 ? 1 : -1); } });
}
/** One flat iron scroll in the plane of v and y (or of the frame's first axis). */
function scroll(kit, e, n, y, r, d, along = false) {
  let was = null;
  for (let i = 0; i <= 8; i++) { const t = Math.PI * 2 * 1.35 * i / 8, q = r * (1 - .55 * i / 8), a = q * Math.cos(t) * d, b = q * Math.sin(t), p = along ? [n + a, e, y + b] : [e, n + a, y + b]; if (was) kit.bar(was, p, .008, IRON, 3); was = p; }
}

/** The stepped buttress at the north end, under its ivy. */
function buttress(kit) {
  const m = WEST / 2, steps = [[2.97, 2.42, .02, .3], [2.42, 1.86, .18, .5], [1.86, .36, .5, .5], [.36, .12, 1.0, 1.15], [.12, -.45, 1.3, 1.3]], half = .44;
  steps.forEach(([y1, y0, a, b], i) => { const w = half + i * .02, top = [[m - w, N_END], [m + w, N_END], [m + w, N_END + a], [m - w, N_END + a]], foot = [[m - w, N_END], [m + w, N_END], [m + w, N_END + b], [m - w, N_END + b]]; loft(kit, foot, H(y0), top, H(y1), ROCK[i % 4]); kit.flat(top, H(y1), ROCK[(i + 1) % 4]); });
  const side = kit.wall([[m + half, N_END], [m + half, N_END + .5]]); rock(kit, side, .02, .5, H(.4), H(1.86), () => [], { seed: 8, long: .4 });
  const end = kit.wall([[m + half, N_END + .5], [m - half, N_END + .5]]); rock(kit, end, 0, .88, H(.4), H(1.86), () => [], { seed: 18, long: .45 });
  // ivy: leaves laid over the end wall, the corner and the lower roof, thick at the top as photographed
  const count = kit.light ? 320 : 3400;
  for (let i = 0; i < count; i++) {
    const a = hash(i * 3.1), b = hash(i * 5.7 + 2), c = hash(i * 9.3 + 5), y = H(.2 + 4.3 * Math.sqrt(a)), r = (kit.light ? .17 : .075) * (.7 + .6 * c);
    const spread = y > H(3.3) ? .42 : y > H(2.4) ? .2 : .08, out = .04 + .2 * hash(i * 2.3), k = Math.floor(c * 3);
    let p; // most on the end, some round the two corners
    if (b < .62) p = [m + (b / .62 - .5) * 1.75, N_END + out + (y < H(2.9) && Math.abs(b / .62 - .5) < .27 ? Math.min(.52, (H(2.97) - y) * .5) : 0)]; else if (b < .86) p = [out, N_END - spread * ((b - .62) / .24) + .1]; else p = [WEST - out, N_END - spread * ((b - .86) / .14)];
    const t = hash(i * 7.7) * 6.283, tilt = (hash(i * 4.9) - .5) * .9, face = b < .62 ? [0, 1] : b < .86 ? [1, 0] : [-1, 0], side2 = [-face[1], face[0]];
    const q = (ang) => { const x = r * Math.cos(t + ang), w = r * Math.sin(t + ang); return [p[0] + side2[0] * x + face[0] * tilt * w, p[1] + side2[1] * x + face[1] * tilt * w, y + w]; };
    kit.tri(q(0), q(2.2), q(4.1), LEAF[k]);
  }
}

/** The police station: rock-faced below, a slate mansard over, and the oriel on the corner nearest the gate. */
function station(kit) {
  const UE = 2.28, V0 = -15.05, V1 = -8.78, N = -7.06, uN = 1.1, UW = -3.3, LS = 1.8, LW = -2.3, V2 = -18.5;
  const GUTTER = mat('#847d6f', F.carved), Y = { plinth: H(.41), belt: H(3.14), band: H(3.48), eave: H(3.84), top: H(6.34) }, low = { belt: H(2.95), band: H(3.27), eave: H(3.57), top: H(5.7) };
  const win = (s, w = 1.1) => ({ s, w, y: H(.5), h: 2.27, reveal: .3, jamb: SMOOTH, sash: { frame: SASH } });
  const wall = (path, y, ops, seed) => {
    const W = kit.wall(path), L = W.length;
    W.skin({ y0: LOW, y1: y.eave }, BED, ops);
    const gap = (q) => ops.filter((o) => q > o.y - .05 && q < o.y + o.h + .02).map((o) => [o.s - o.w / 2 - .07, o.s + o.w / 2 + .07]);
    rock(kit, W, 0, L, Y.plinth, y.belt - .02, gap, { seed, sooty: y.belt - .2 }); rock(kit, W, 0, L, LOW + .1, H(.28), () => [], { seed: seed + 9, long: .9, course: .3 });
    for (const o of ops) { const t = Math.min(y.belt, o.y + o.h + .02); W.box(o.s - o.w / 2 - .07, o.s - o.w / 2, Y.plinth, t, 0, .03, SMOOTH); W.box(o.s + o.w / 2, o.s + o.w / 2 + .07, Y.plinth, t, 0, .03, SMOOTH); }
    W.moulding(0, L, [[H(.28), 0], [H(.28), .09], [H(.38), .09], [H(.43), 0]], SMOOTH);
    return W;
  };
  const E = wall([[UE, V0], [UE, V1]], Y, [win(-13.66 - V0), win(-10.14 - V0)], 101);
  const corner = [[UE, V1], [uN, N]], K = kit.wall(corner), L = K.length, GV = -6.05;
  // the entrance: an opening as wide as the oriel over it, with a rough pier on its north side
  K.skin({ y0: LOW, y1: Y.eave }, BED, [{ s: .06 + 1.56 / 2, w: 1.56, y: .02, h: H(2.95) - .02, reveal: 1.25, jamb: mat('#3a342a', F.rock), sash: { type: 'board', frame: DOOR } }]);
  rock(kit, K, 1.66, L, .03, H(2.5), () => [], { seed: 171, long: .34, course: .25, out: .1 });
  K.box(.02, 1.72, LOW, .03, 0, .45, BAND);
  const J = kit.wall([[uN, N], [.02, GV]]); J.skin({ y0: LOW, y1: Y.eave }, BED); rock(kit, J, .02, J.length, LOW, Y.belt - .02, () => [], { seed: 181 });
  wall([[uN, N], [UW, N]], Y, [], 111);
  const Wt = wall([[UW, N], [UW, V0 + .55]], Y, [win(1.6), win(4), win(6.3)], 121), sR = wall([[UW, V0 + .55], [LW, V0 + .55]], Y, [], 131), sE = wall([[LS, V0], [UE, V0]], Y, [], 141);
  const LE = wall([[LS, V2], [LS, V0]], low, [win(-16.87 - V2, 1.05)], 151), LSo = wall([[LW, V2], [LS, V2]], low, [win(1.95, 1)], 161), LWe = wall([[LW, V0 + .55], [LW, V2]], low, [win(2, 1)], 171);
  for (const [W, y] of [[E, Y], [J, Y], [Wt, Y], [sR, Y], [sE, Y], [LE, low], [LSo, low], [LWe, low]]) {
    const l = W.length, a = y.belt, b = y.band, c = y.eave;
    W.moulding(0, l, [[a - .12, 0], [a - .08, .07], [a - .02, .12], [a + .01, .25], [a + .05, .31], [b, .31]], SMOOTH, { caps: false });
    W.moulding(0, l, [[b, .31], [b + .03, .24], [b + .14, .24], [b + .22, .33], [c, .35], [c + .01, 0]], GUTTER, { caps: false });
  }
  const main = [[UE, V0], [UE, V1], [uN, N], [UW, N], [UW, V0]], lower = [[LS, V2], [LS, V0 + .1], [LW, V0 + .1], [LW, V2]];
  for (const [ring, y] of [[main, Y], [lower, low]]) {
    const r = kit.slope(offsetRing(ring, .33), y.eave, y.top, 1.18, SLATE), q = offsetRing(r, .05);
    kit.prism(q, y.top - .05, y.top + .07, METAL, { bottom: METAL }); kit.flat(offsetRing(r, -.2), y.top + .09, M.gravel);
  }
  // its roof comes down from the oriel and runs against the gate's south roof
  { const a = [uN + .2, N - .05, Y.eave], b = [.1, GV + .2, Y.eave], c = [-.52, -6.1, H(5.68)], d = [.1, -7.55, H(6.05)], e = [-.6, -7.9, H(6.34)], f = [UW + 1, N - 1, H(6.34)]; kit.quad(a, b, c, d, SLATE); kit.tri(d, c, e, SLATE); kit.tri(a, d, e, SLATE); void f; kit.fine(() => { kit.bar(c, d, .035, METAL); kit.bar(b, c, .03, METAL); }); }
  // dormer on the street side
  const d0 = -12.56, d1 = -10.68, du = UE + .3, dw = kit.wall([[du, d0], [du, d1]]), mid = (d1 - d0) / 2;
  dw.skin({ y0: Y.eave - .02, y1: H(5.96) }, M.paintWhite, [{ s: mid, w: 1.28, y: H(4.05), h: 1.6, reveal: .12, sash: { frame: SASH } }]);
  for (const s of [.13, 2 * mid - .13]) { dw.box(s - .13, s + .13, Y.eave, H(5.3), 0, .03, M.paintWhite); dw.box(s - .15, s + .15, H(5.3), H(5.9), 0, .06, M.paintWhite); }
  dw.box(-.04, 2 * mid + .04, H(3.9), H(4.02), 0, .1, M.paintWhite);
  for (const v of [d0, d1]) { const p = [[du, v, Y.eave], [UE - 1.1, v, Y.eave], [UE - 1.1, v, H(5.96)], [du, v, H(5.96)]]; kit.quad(...(v === d1 ? p : p.slice().reverse()), SLATE); }
  kit.prism(box4(UE - 1.4, d0 - .1, du + .16, d1 + .1), H(5.92), H(6.02), METAL, { bottom: METAL }); kit.slope(box4(UE - 1.4, d0 - .06, du + .12, d1 + .06), H(6.02), H(6.42), .08, METAL); kit.prism(box4(UE - 1.3, d0 - .04, du + .1, d1 + .04), H(6.42), H(6.54), METAL);
  // oriel
  const [ax, ay] = K.point(L / 2, 0, 0), deg = Math.atan2(uN - UE, V1 - N) * 180 / Math.PI; // the chamfer's own frame: first axis out
  kit.at(ax, ay, Math.atan2(UE - uN, N - V1) * 180 / Math.PI, () => {
    const out = .62, hw = 1.03, leg = .38, P = kit.wall([[-.9, -hw], [out, -hw], [out, hw], [-.9, hw]]), l = .9 + out, f = 2 * hw;
    P.skin({ y0: H(2.9), y1: H(5.86) }, SMOOTH, [{ s: l + hw, w: f - 2 * leg, y: H(3.5), h: 2.03, reveal: .14, sash: { frame: SASH } }]);
    for (const s of [l + leg / 2, l + f - leg / 2]) {
      P.moulding(s - leg / 2, s + leg / 2, [[H(2.42), -.3], [H(2.5), -.02], [H(2.62), .05], [H(2.66), .1], [H(3.38), .1], [H(3.42), .05], [H(5.2), .05], [H(5.25), .1], [H(5.84), .1], [H(5.86), 0]], SMOOTH);
      kit.fine(() => { for (let i = 0; i < 9; i++) P.box(s - leg / 2, s + leg / 2, H(3.55 + i * .19), H(3.555 + i * .19), .05, .052, BED); });
    }
    P.box(l + leg, l + f - leg, H(3.38), H(3.5), 0, .1, SMOOTH); P.box(l + leg, l + f - leg, H(2.9), H(3.38), -.02, .03, DARKWORK);
    kit.fine(() => { for (const y of [3.02, 3.14, 3.26]) P.box(l + leg, l + f - leg, H(y) - .012, H(y) + .012, .03, .05, DARKWORK); for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) leaf(P, l + leg + .06 + (f - 2 * leg - .12) * (i + (j % 2) * .4 + .1) / 12, H(2.925 + j * .12), Math.PI / 2 + (j % 2 ? .5 : -.5), .1, .07, .032, LEAFWORK); });
    for (const q of [l, l + f - leg]) P.box(q, q + leg, H(2.55), H(2.95), -.3, .0, SMOOTH, { bottom: BAND });
    kit.flat([[-.9, -hw], [out, -hw], [out, hw], [-.9, hw]], H(2.9), mat('#4a4337', F.carved), { down: true });
    const roof = [[-1.3, -hw - .2], [out + .22, -hw - .2], [out + .22, hw + .2], [-1.3, hw + .2]], up = [[-.75, -.68], [out - .32, -.68], [out - .32, .68], [-.75, .68]];
    kit.prism(roof, H(5.82), H(5.9), BAND, { bottom: BAND }); const half = roof.map(([x, y], i) => [x + (up[i][0] - x) * .66, y + (up[i][1] - y) * .66]); loft(kit, roof, H(5.9), half, H(6.3), SLATE); loft(kit, half, H(6.3), up, H(6.76), SLATE); kit.prism(offsetRing(up, .07), H(6.74), H(6.82), METAL); kit.prism(up, H(6.82), H(6.96), METAL);
    for (const d of [-1, 1]) for (const x of [out - .36]) horn(kit, x, d * .68, H(6.8), d, .62);
  });
  // chimney where the two roofs meet, hopper and rain pipe, lamp
  const cu = UE - .28, cv = V0 - .22;
  kit.lathe(cu, cv, [[0, H(2.3)], [.2, H(2.42)], [.335, H(2.75)]], SMOOTH, 4, .5); kit.box(cu, cv, .6, .47, H(2.72), H(6.3), SMOOTH);
  kit.slope(box4(cu - .3, cv - .235, cu + .3, cv + .235), H(6.3), H(6.42), -.07, SOOT); kit.box(cu, cv, .78, .65, H(6.42), H(6.56), SOOT); kit.slope(box4(cu - .39, cv - .325, cu + .39, cv + .325), H(6.56), H(6.68), -.06, SOOT); kit.box(cu, cv, .92, .8, H(6.68), H(6.86), SOOT); kit.slope(box4(cu - .46, cv - .4, cu + .46, cv + .4), H(6.86), H(7.02), .14, SOOT, { top: M.dark });
  kit.lathe(cu, cv, [[.2, H(7.0)], [.2, H(7.1)], [.155, H(7.15)], [.14, H(7.78)], [.18, H(7.82)], [.18, H(7.92)], [.13, H(8.05)], [.1, H(8.05)]], mat('#6b4a3b', F.carved), kit.light ? 7 : 14);
  const pipe = mat('#4b4038', F.iron); kit.slope(box4(UE + .06, -11.97, UE + .34, -11.63), H(3.62), H(3.2), 0, pipe); kit.lathe(UE + .2, -11.8, [[.06, H(3.02)], [.08, H(3.22)], [.19, H(3.5)], [.21, H(3.72)]], pipe, 8); kit.lathe(UE + .2, -11.8, [[.075, LOW], [.075, H(3.05)]], pipe, 8);
  // the lamp stands on a curved iron bracket on the slanting wall beside the oriel, under a small cap
  const B = (z, y) => J.point(.52, H(y), z), [lu, lv] = B(.4, 0);
  kit.fine(() => { const q = [[.1, 2.3], [.2, 2.33], [.31, 2.42], [.38, 2.54], [.4, 2.72]]; for (let i = 1; i < q.length; i++) kit.bar(B(...q[i - 1]), B(...q[i]), .02, IRON, 5); kit.bar(B(.08, 2.62), B(.39, 2.62), .013, IRON, 4); J.box(.47, .57, H(2.2), H(2.72), 0, .13, IRON); kit.lathe(lu, lv, [[.12, H(3.14)], [.05, H(3.2)], [.02, H(3.28)]], IRON, 8); kit.lathe(lu, lv, [[.02, H(2.66)], [.09, H(2.74)]], IRON, 8); });
  kit.lathe(lu, lv, [[.03, H(3.2)], [.08, H(3.05)], [.13, H(2.9)], [.11, H(2.78)], [.03, H(2.72)]], mat('#e6dfc9', F.signpaint), 10);
  // the frame shed behind
  const shed = [[-2.45, -22.8], [-.1, -22.8], [-.1, V2], [-2.45, V2]], Bd = mat('#8d8069', F.frame);
  const Z = kit.wall(shed.slice(0, 3).concat([shed[3]])); Z.skin({ y0: 0, y1: 2.5 }, Bd); kit.wall([shed[3], shed[0]]).skin({ y0: 0, y1: 2.5 }, Bd, [{ s: 2, w: .9, y: .02, h: 2, sash: { type: 'board', frame: DOOR } }]); kit.slope(offsetRing(shed, .15), 2.5, 2.8, 1.2, METAL, { top: METAL });
}

export function draw(kit) { gate(kit); station(kit); }
