// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The Transit House, the hotel of the Union Stock Yard, built in 1865 as the Hough House.
 *
 * Origin: the middle of the main arch of the Union Stock Gate; u east, v north, so the hotel
 * stands south-east of the gate on Halsted Street. Plan: Rascher's atlas, sheet 23, August 1891.
 * Heights and details: a postcard photograph from the south-east, through its solved camera, with
 * a lithograph of 1866 for the chimneys and the curb round the cupola.
 */
import { mat, M, FAMILY as F, offsetRing } from '../city-kit-1893.js';
import { skin } from './stock-yards-exchange.js';

const BRICK = mat('#875440', F.brick), ARCH = mat('#7a4a38', F.brick), STONE = mat('#a9a08c', F.carved), WOOD = mat('#625e51', F.signpaint), COWL = mat('#3f4344', F.signpaint);
const SASH = mat('#b3ac98', F.signpaint), FRIEZE = mat('#5d594d', F.signpaint), PANEL = mat('#3c3a33', F.signpaint), TRIM = mat('#a59e88', F.signpaint), SLATE = mat('#565b5c', F.stone), LEAD = mat('#50585a', F.signpaint), PAINT = mat('#b5af9c', F.signpaint), BOARD = mat('#837a68', F.frame), IRON = mat('#2c2a27', F.iron);
const box4 = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
const OUT = 1.05, ROWS = [[2.04, 4.52], [6.05, 7.95], [9.42, 11.15], [12.38, 13.95]], TOP = 15.05, EAVE = 16.75;
const win = (s, [a, b], w = 1) => ({ s, w, y: a, h: b - a, head: 'round', reveal: .16, steps: 6, sill: { m: STONE, h: .13, out: .07, over: .07 }, sash: { frame: SASH } });
const cellar = (s) => ({ s, w: .95, y: .3, h: .85, reveal: .2, sash: { type: 'sash', frame: SASH } });

/** A stone key in each arched head, a stone lintel over each cellar light. */
function keys(kit, W, ops) { kit.fine(() => { for (const o of ops) { const t = o.y + o.h; if (o.head === 'round') W.poly([[o.s - .07, t - .05, .09], [o.s + .07, t - .05, .09], [o.s + .11, t + .34, .09], [o.s - .11, t + .34, .09]], STONE), W.box(o.s - .07, o.s + .07, t - .05, t + .33, 0, .085, STONE); else if (t < 1.5) W.box(o.s - o.w / 2 - .14, o.s + o.w / 2 + .14, t, 1.44, 0, .05, STONE); } }); }

/** The deep wooden cornice: one pale moulding, a tall dark frieze, and scrolled brackets in pairs with a dark panel between each two. */
function cornice(kit, W, s0, s1, y0, y1, out = 1.05) {
  const soffit = y1 - .24, L = s1 - s0, foot = y0 + .15;
  W.moulding(s0, s1, [[y0 - .05, 0], [y0 - .02, .09], [y0 + .1, .13], [foot, .06]], TRIM, { caps: false });
  W.moulding(s0, s1, [[foot, .06], [soffit - .1, .06], [soffit, .16]], FRIEZE, { caps: false });
  W.moulding(s0, s1, [[soffit, .16], [soffit, out - .12], [soffit + .05, out - .1], [y1 - .09, out - .06], [y1, out]], WOOD, { caps: true });
  kit.fine(() => W.moulding(s0, s1, [[y1 - .1, out - .058], [y1 - .07, out - .045]], TRIM, { caps: false }));
  if (L < 1) return;
  const n = Math.round((L - 1.4) / 2.45), at = Array.from({ length: n + 1 }, (_, i) => (n ? s0 + .7 + (L - 1.4) * i / n : (s0 + s1) / 2)), w = .065, h = soffit - foot;
  kit.fine(() => {
    at.forEach((c, i) => {
      for (const d of [-.23, .23]) {
        const a = c + d - w, b = c + d + w, p = [[foot + .04, .1], [foot + h * .3, .2], [foot + h * .58, .2], [soffit - h * .2, .42], [soffit - .06, .68], [soffit, .7]];
        for (let k = 0; k < p.length - 1; k++) W.poly([[a, ...p[k]], [b, ...p[k]], [b, ...p[k + 1]], [a, ...p[k + 1]]], WOOD);
        for (const [s, f] of [[a, 1], [b, -1]]) { const q = [...p.map(([y, z]) => [s, y, z]), [s, soffit, .05], [s, foot + .04, .05]]; W.poly(f > 0 ? q.reverse() : q, WOOD); }
        W.box(a - .015, b + .015, soffit - .22, soffit - .06, .62, .72, TRIM);
      }
      if (i < n) W.rect(c + .5, at[i + 1] - .5, foot + .14, soffit - .2, .066, PANEL);
    });
  });
}

/** One storeyed wall: path, bays as distances along it, and the rows to open. */
function wall(kit, path, bays, { rows = ROWS, top = TOP, extra = [], cellars = true, gable = null, eave = EAVE, cor = false } = {}) {
  const W = kit.wall(path), L = W.length, ops = [...bays.flatMap((s) => rows.map((r) => win(s, r))), ...(cellars ? bays.map(cellar) : []), ...extra];
  skin(kit, W, { y0: 1.5, y1: gable ? top : eave - .1 }, BRICK, ops.filter((o) => o.y > 1.5)); skin(kit, W, { y0: 0, y1: 1.5 }, BRICK, ops.filter((o) => o.y < 1.5));
  W.box(0, L, 1.44, 1.62, 0, .08, STONE); keys(kit, W, ops);
  if (cor && !gable) cornice(kit, W, 0, L, top, eave);
  return W;
}

/** A gable over a wall block from s0 to s1: brick to the rake, a pair of attic lights, a plain raked frieze and a smooth soffit. */
function gableEnd(kit, W, s0, s1, apex, lights = true) {
  const c = (s0 + s1) / 2, half = (s1 - s0) / 2, ops = lights ? [-.43, .43].map((d) => win(c + d, [15.15, 16.75], .62)) : [], k = (apex - EAVE) / (half + OUT), rake = (x) => apex - k * x, e = .24;
  skin(kit, W, { ring: [[s0, TOP], [s1, TOP], [s1, rake(half) - e], [c, apex - e], [s0, rake(half) - e]] }, BRICK, ops); keys(kit, W, ops);
  for (const d of [-1, 1]) {
    const P = (x, drop, z) => [c + d * x, rake(x) - drop, z], f = (q, m) => W.poly(d > 0 ? q : q.slice().reverse(), m), a = half + OUT;
    f([P(a, e, OUT - .08), P(a, 0, OUT), P(0, 0, OUT), P(0, e, OUT - .08)], WOOD); f([P(a, e, 0), P(a, e, OUT - .08), P(0, e, OUT - .08), P(0, e, 0)], WOOD);
    f([P(half, .98, .06), P(half, e, .06), P(0, e, .06), P(0, .98, .06)], FRIEZE);
    f([P(half, e + .2, .06), P(half, e, .22), P(0, e, .22), P(0, e + .2, .06)], FRIEZE);
    f([P(half, 1.1, .13), P(half, .98, .13), P(0, .98, .13), P(0, 1.1, .13)], TRIM); f([P(half, 1.1, 0), P(half, 1.1, .13), P(0, 1.1, .13), P(0, 1.1, 0)], TRIM); f([P(half, .98, .13), P(half, .98, .06), P(0, .98, .06), P(0, .98, .13)], TRIM);
  }
}

const roofPair = (kit, axis, a0, a1, c, half, y0, y1) => { // a plain two-sided roof from eave to eave: axis 'v' runs north-south
  const o = half + OUT + .02, lo = y0 + .02, hi = y1 + .03, P = (along, off, y) => (axis === 'v' ? [c + off, along, y] : [along, c + off, y]);
  for (const d of [-1, 1]) { const q = [P(a0, d * o, lo), P(a1, d * o, lo), P(a1, 0, hi), P(a0, 0, hi)], up = axis === 'v' ? d < 0 : d > 0; kit.quad(...(up ? q.reverse() : q), SLATE); }
};

function stack(kit, u, v, y0, y1, w = .75) { kit.box(u, v, w, w, y0, y1 - .5, BRICK); kit.box(u, v, w + .16, w + .16, y1 - .5, y1 - .38, BRICK, { bottom: BRICK }); kit.box(u, v, w, w, y1 - .38, y1 - .18, BRICK); kit.box(u, v, w + .2, w + .2, y1 - .18, y1, ARCH, { bottom: ARCH, top: M.dark }); }

/** A wooden porch on turned posts with a balustraded flat roof. `posts` and `steps` are distances along its front. */
function porch(kit, path, posts, steps, side) {
  const W = kit.wall(path), L = W.length, FL = 1.75, r = kit.light ? .45 : .17;
  const ring = [...path]; kit.prism(ring, FL - .2, FL, PAINT, { top: BOARD }); kit.prism(offsetRing(ring, .22), 4.72, 5.0, PAINT, { bottom: WOOD }); kit.prism(offsetRing(ring, .05), 4.42, 4.72, PAINT, { bottom: PAINT });
  const rail = (a, b, y, h) => { if (b - a < .2) return; W.box(a, b, y + h - .1, y + h, -.13, .03, PAINT, { back: true }); W.box(a, b, y + .08, y + .16, -.1, 0, PAINT, { back: true }); const n = Math.max(1, Math.round((b - a) / r)); for (let i = 0; i < n; i++) { const [e, v] = W.point(a + (b - a) * (i + .5) / n, 0, -.05); if (kit.light) kit.bar([e, v, y + .12], [e, v, y + h - .06], .03, PAINT, 4); else kit.lathe(e, v, [[.028, y + .14], [.05, y + .3], [.022, y + h * .62], [.03, y + h - .08]], PAINT, 5); } };
  const at = [0, side, ...posts.map((p) => side + p), L - side, L];
  for (let i = 0; i < at.length - 1; i++) { rail(at[i], at[i + 1], 5.0, .86); if (!steps.includes(i)) rail(at[i], at[i + 1], FL, .84); }
  for (const s of at) { const [e, v] = W.point(s, 0, -.1); kit.lathe(e, v, [[.13, FL], [.13, FL + .9], [.085, FL + .98], [.1, FL + 1.1], [.085, 4.02], [.14, 4.1], [.15, 4.42]], PAINT, kit.light ? 5 : 10); kit.box(e, v, .24, .24, 5.0, 5.98, PAINT); kit.box(e, v, .22, .22, 0, FL - .2, BRICK); }
  for (const i of steps) {
    const a = at[i] + (i === steps[0] ? .12 : 0), b = at[i + 1] - (i === steps[steps.length - 1] ? .12 : 0), n = 9; for (let k = 0; k < n; k++) { const top = FL - (k + 1) * FL / (n + 1); W.box(a, b, 0, top - .045, .3 * k, .3 * (k + 1), PAINT); W.box(a, b, top - .045, top, .3 * k, .3 * (k + 1) + .035, BOARD, { bottom: BOARD }); }
    if (i === steps[0] || !steps.includes(i - 1)) hand(a); if (!steps.includes(i + 1)) hand(b);
  }
  function hand(s) { const p = W.point(s, FL + .84, 0), q = W.point(s, .98, 2.7); kit.bar(p, q, .05, PAINT); kit.bar([p[0], p[1], FL + .1], [q[0], q[1], .2], .05, PAINT); const c = W.point(s, 0, 2.75); kit.box(c[0], c[1], .2, .2, 0, 1.2, PAINT); kit.fine(() => { for (let i = 1; i < 14; i++) { const t = i / 14, e = W.point(s, 0, 2.7 * t); kit.bar([e[0], e[1], FL + .1 - (FL - .1) * t], [e[0], e[1], FL + .84 - (FL - .14) * t], .024, PAINT); } }); }
}

/** A fire escape on an east wall: each landing hangs on the brick south of its window (middle at v), the ladder straight up beside the glass. */
function escape(kit, u, v) {
  const a = v - 1.66, b = v - .54, l = v - .77, x = .15, D = .56;
  for (const y of [5.9, 9.25, 12.2, 14.7]) {
    kit.box(u + D / 2, (a + l - .24) / 2, D, l - .24 - a, y - .05, y, IRON, { bottom: IRON }); kit.box(u + D - .03, (l - .24 + b) / 2, .06, b - l + .24, y - .05, y, IRON, { bottom: IRON }); kit.box(u + D / 2, b - .03, D, .06, y - .05, y, IRON, { bottom: IRON });
    const r = y > 14 ? [.3] : kit.light ? [.9] : [.45, .9]; for (const h of r) { kit.bar([u + D - .02, a, y + h], [u + D - .02, b, y + h], .016, IRON); for (const q of [a, b]) kit.bar([u, q, y + h], [u + D - .02, q, y + h], .016, IRON); }
    kit.fine(() => { for (let i = 0; i <= 6; i++) { const q = a + (b - a) * i / 6; kit.bar([u + D - .02, q, y], [u + D - .02, q, y + r.at(-1)], .01, IRON, 3); } });
    kit.fine(() => { for (const q of [a + .04, b - .04]) kit.bar([u, q, y - .6], [u + D - .1, q, y - .04], .02, IRON, 4); });
  }
  for (const d of [-.17, .17]) {
    kit.bar([u + x, l + d, 2.6], [u + x, l + d, 16.4], .018, IRON, 4);
    kit.fine(() => { kit.bar([u + 1.08, l + d, 16.6], [u + 1.08, l + d, 17.45], .02, IRON, 4); kit.bar([u + 1.08, l + d, 17.45], [u + .5, l + d, 17.6], .02, IRON, 4); kit.bar([u + .5, l + d, 17.6], [u + .2, l + d, 17.1], .02, IRON, 4); }); // the rails turn over the eave on to the roof
  }
  kit.fine(() => { for (let y = 2.9; y < 15; y += .3) kit.bar([u + x, l - .17, y], [u + x, l + .17, y], .01, IRON, 3); });
}

function cupola(kit, u, v) {
  const oct = (r, c = .3) => { const k = r * (1 - c); return [[u + r, v - k + 0], [u + r, v + k], [u + k, v + r], [u - k, v + r], [u - r, v + k], [u - r, v - k], [u - k, v - r], [u + k, v - r]]; };
  // the curb: a concave skirt, a deck, and its balustrade
  let r = box4(u - 4.3, v - 4.6, u + 4.3, v + 4.6);
  for (const [a, b, i] of [[20.6, 21, .5], [21, 21.55, .34], [21.55, 22.2, .2], [22.2, 22.9, .11]]) r = kit.slope(r, a, b, i, SLATE);
  kit.prism(offsetRing(r, .14), 22.9, 23.06, WOOD, { bottom: WOOD, top: LEAD });
  const B = kit.wall([...offsetRing(r, -.1)], { closed: true });
  B.box(0, B.length, 23.68, 23.77, -.1, 0, WOOD, { back: true }); B.box(0, B.length, 23.12, 23.2, -.08, 0, WOOD, { back: true });
  for (let s = 0; s < B.length - .1; s += kit.light ? .8 : .27) { const [e, n] = B.point(s + .1, 0, -.05); kit.bar([e, n, 23.12], [e, n, 23.7], .03, WOOD, 4); }
  for (const p of offsetRing(r, -.15)) kit.box(...p, .26, .26, 23.06, 23.9, WOOD);
  // the lantern: eight sides, the four broad ones glazed
  const ring = oct(1.86, .42), W = kit.wall(ring, { closed: true }); let s = 0;
  for (let i = 0; i < 8; i++) {
    const a = ring[i], b = ring[(i + 1) % 8], l = Math.hypot(b[0] - a[0], b[1] - a[1]), broad = i % 2 === 0;
    skin(kit, W, { s0: s, s1: s + l, y0: 23.06, y1: 26.5 }, PAINT, broad ? [0].map((d) => ({ s: s + l / 2 + d, w: 1.5, y: 24, h: 2.1, reveal: .12, sash: { type: 'sash', frame: WOOD, lights: [1, 1] } })) : []);
    for (const q of [s + .1, s + l - .1]) W.box(q - .1, q + .1, 23.06, 26.4, 0, .09, PAINT); s += l;
  }
  W.moulding(0, W.length, [[26.3, 0], [26.34, .12], [26.55, .1], [26.6, .2], [26.85, .24], [26.92, .46], [27, .5]], COWL, { caps: false });
  const prof = [[2.36, 26.99], [2.38, 27.07], [2.16, 27.2], [2, 27.4], [1.92, 27.66], [1.9, 28.05], [1.82, 28.55], [1.62, 29.15], [1.28, 29.66], [.9, 30.02], [.6, 30.2]];
  for (let i = 0; i < prof.length - 1; i++) { const a = oct(prof[i][0], .42), b = oct(prof[i + 1][0], .42); a.forEach((p, k) => { const j = (k + 1) % 8; kit.quad([...p, prof[i][1]], [...a[j], prof[i][1]], [...b[j], prof[i + 1][1]], [...b[k], prof[i + 1][1]], LEAD); }); }
  kit.lathe(u, v, [[.62, 30.12], [.58, 30.34], [.68, 30.4], [.7, 30.5], [.6, 30.58], [.47, 30.62], [.3, 31.15], [.16, 31.75], [.1, 32.1], [.16, 32.25], [.05, 32.4], [.03, 33.6], [0, 33.65]], LEAD, 8, .5);
}

export function draw(kit) {
  const E = 189.95, P = 190.7, SF = -82.2, SM = -80.9, PS = -71.1, PN = -56, NN = -44.2, W0 = 149, A = [180.8, 189.95], B = [149, 158.7], NB = -70.1;
  // south front: two gabled ends and the middle behind its porch
  const sb = [1.5, 4.35, 7.15], S1 = wall(kit, [[A[0], SM], [A[0], SF], [A[1], SF]], sb.map((b) => 1.3 + A[1] - A[0] - b), { gable: true });
  gableEnd(kit, S1, 1.3, 1.3 + A[1] - A[0], 19.5);
  const mid = Array.from({ length: 9 }, (_, i) => 2.456 * (i + .5));
  wall(kit, [[B[1], SM], [A[0], SM]], mid.filter((_, i) => i !== 8 && i !== 4), { extra: [3.7, 8.5].flatMap((k, i) => { const s = mid[i ? 8 : 4]; return [...ROWS.slice(1).map((r) => win(s, r)), { s, w: 1.3, y: 1.78, h: 2.74, head: 'round', reveal: .2, sash: { type: 'door', frame: WOOD, lights: [1], transom: .6 } }]; }) });
  const S3 = wall(kit, [[B[0], SF], [B[1], SF], [B[1], SM]], [1.6, 4.85, 8.1], { gable: true }); gableEnd(kit, S3, 0, 9.7, 19.5);
  wall(kit, [[W0, NB], [W0, SF]], [1.6, 4.5, 7.4, 10.4]);
  wall(kit, [[176.2, NB], [W0, NB]], Array.from({ length: 9 }, (_, i) => 1.5 + i * 3.02));
  // east front
  wall(kit, [[E, SF], [E, PS]], [1.5, 4.2, 7.1, 9.8]);
  wall(kit, [[E, PN], [E, NN]], [1.15, 4.3, 7.65, 10.3]);
  const pb = [2, 4.85, 7.7, 10.6, 13.4], pv = wall(kit, [[E - 2, PS], [P, PS], [P, PN], [E - 2, PN]], [2.75].flatMap((k) => pb.filter((b) => b !== 7.7).map((b) => k + b)), { top: 18.3, eave: 19.65,
    extra: [...ROWS.slice(1).map((r) => win(10.45, r)), { s: 10.45, w: 1.9, y: 1.78, h: 2.74, head: 'round', reveal: .25, steps: 8, sash: { type: 'door', frame: WOOD, lights: [1, 1], transom: .65 } }, ...[2, 4.7, 7.5, 10.4, 13.2].flatMap((b) => [-.43, .43].map((d) => win(2.75 + b + d, [15.3, 16.8], .58)))] });
  pv.box(2.75, 2.75 + PN - PS, 14.92, 15.1, 0, .13, STONE);
  kit.at(183.45, (PS + PN) / 2, 0, () => { const q = kit.wall(box4(-7.25, -7.55, 7.25, 7.55), { closed: true }); skin(kit, q, { s0: 29.6, s1: 44.7, y0: 16, y1: 19.6 }, BRICK, [3, 7.5, 12].map((s) => win(29.6 + s, [16.9, 18.2], .8))); skin(kit, q, { s0: 44.7, s1: 59.2, y0: 14, y1: 19.6 }, BRICK); skin(kit, q, { s0: 0, s1: 0.001, y0: 0, y1: .01 }, BRICK); skin(kit, q, { s0: 0, s1: 12.6, y0: 14, y1: 19.6 }, BRICK); });
  const ring = box4(176.2, PS, P, PN), Cn = kit.wall([ring[1], ring[2], ring[3], ring[0]], { closed: true }); cornice(kit, Cn, 0, Cn.length, 18.3, 19.65, 1.1);
  const turn = (...path) => { const W = kit.wall(path); cornice(kit, W, 0, W.length, TOP, EAVE); }, q = 1.15;
  turn([E - q, SF], [E, SF], [E, PS]); turn([B[1] - q, SF], [B[1], SF], [B[1], SM], [A[0], SM], [A[0], SF], [A[0] + q, SF]); turn([176.2, NB], [B[1] - q, NB]); turn([W0 + q, NB], [W0, NB], [W0, SF], [W0 + q, SF]);
  turn([E, PN], [E, NN], [E - q, NN]); turn([180.2 + q, NN], [180.2, NN], [180.2, NN - 1.4], [176.2, NN - 1.4], [176.2, NN - 1.4 - q]);
  kit.slope(offsetRing(ring, 1.12), 19.67, 20.78, 3.6, SLATE, { top: SLATE });
  pv.sign({ text: 'TRANSIT HOUSE', s: 2.75 + 7.3, y: 11.92, w: 8.6, h: .62, z: .07, color: '#c9be97', spacing: .5 });
  pv.box(2.75 + 2.9, 2.75 + 11.7, 11.5, 11.6, 0, .1, TRIM);
  cupola(kit, 183.3, -62.8);
  // the north wing and the backs
  const N1 = wall(kit, [[E, NN], [180.2, NN], [180.2, NN - 1.4]], [1.7, 4.9, 8.1], { gable: true }); gableEnd(kit, N1, 0, 9.75, 19.6);
  wall(kit, [[180.2, NN - 1.4], [176.2, NN - 1.4]], [2], { rows: ROWS.slice(1) });
  wall(kit, [[176.2, NN - 1.4], [176.2, NB]], [1.8, 5, 8.2, 14.5, 18, 21.5], { rows: ROWS.slice(1) });
  // roofs
  roofPair(kit, 'v', SF - 1.04, PS + .1, 185.4, 4.575, EAVE, 19.5); roofPair(kit, 'v', SF - 1.04, NB + 1.04, 153.85, 4.85, EAVE, 19.5); roofPair(kit, 'u', 153.9, 185, (SM + NB) / 2, 5.4, EAVE, 19.3); roofPair(kit, 'v', PN - .1, NN + 1.04, 185.08, 4.88, EAVE, 19.6); roofPair(kit, 'u', 175.16, 185, -50.8, 5.2, EAVE, 19.3);
  gableEnd(kit, kit.wall([[176.2, NN - 1.4], [176.2, PN]]), 0, 10.4, 19.3, false);
  { const Z = kit.wall([[B[1], NB], [B[0], NB]]); gableEnd(kit, Z, 0, 9.7, 19.5); }
  for (const u of [161, 165, 169, 173, 177]) stack(kit, u, -74, 18.2, 21.3); for (const [u, v, h] of [[183.2, -78.5, 21.7], [187.5, -78.5, 21.4], [151.5, -78.5, 21.5], [156.3, -78.5, 21.5], [188.2, -52, 20.6], [182.6, -46.5, 21.5], [187.6, -46.5, 21.3], [178, -69, 22.3]]) stack(kit, u, v, 16.5, h);
  // porches: the front on Halsted Street, and the long one on the south side
  porch(kit, [[P, PS + 1], [193.5, PS + 1], [193.5, PN + .4], [P, PN + .4]], [3.7, 6.1, 8.5, 10.9], [2, 3, 4].map((i) => i), 2.8);
  porch(kit, [[B[1] + .1, SM], [B[1] + .1, -84.9], [A[0] + .1, -84.9], [A[0] + .1, SM]], [2.3, 5.6, 8.9, 12.2, 15.5, 18.8], [7], 4);
  escape(kit, E, -75); escape(kit, E, -51.7);
  // kitchens, dining room, laundry and engine house behind
  const low = (u0, v0, u1, v1, h, n, pitched = 0) => { const W = kit.wall([[u1, v1], [u1, v0], [u0, v0], [u0, v1]].reverse().reverse(), { closed: true }), ops = []; for (const [s, L] of [[0, 0]]) void s, L; const sides = [[u1, v1, u1, v0], [u1, v0, u0, v0], [u0, v0, u0, v1], [u0, v1, u1, v1]]; void ops;
    for (const [a, b, c, d] of sides) { const X = kit.wall([[c, d], [a, b]]), L = X.length, k = Math.max(1, Math.round(L / n)); skin(kit, X, { y0: 0, y1: h }, BRICK, Array.from({ length: k }, (_, i) => win(L * (i + .5) / k, [2.2, 4.4]))); X.box(0, L, 1.42, 1.56, 0, .06, STONE); X.cornice(0, L, h - .35, { h: .35, out: .3, m: WOOD }); }
    const r = offsetRing(box4(u0, Math.min(v0, v1), u1, Math.max(v0, v1)), .28); if (pitched) kit.slope(r, h, h + pitched, 3.4, SLATE, { top: SLATE }); else kit.flat(r, h, M.gravel); void W; };
  low(153.8, -55.4, 176.15, -45.6, 6.9, 3.1, 1.9); low(137.7, -52.1, 153.7, -39.8, 8.6, 3.2); low(146, -63.4, 164.9, -55.45, 5, 3); low(172.7, -69.9, 176.15, -55.45, 5, 3.4);
  kit.slope(box4(147.3, -50.6, 149.5, -48.4), 0, 20, .35, BRICK); kit.box(148.4, -49.5, 1.85, 1.85, 20, 20.5, ARCH, { bottom: ARCH, top: M.dark });
  for (const [u0, v0, u1, v1] of [[137, -68.7, 141.2, -55.9], [141.2, -68.7, 146, -64.5]]) { kit.prism(box4(u0, v0, u1, v1), 0, 3.2, BOARD); kit.slope(offsetRing(box4(u0, v0, u1, v1), .2), 3.2, 4, 1.6, M.tin, { top: M.tin }); }
}
