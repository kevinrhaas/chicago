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

const BRICK = mat('#875440', F.brick), ARCH = mat('#7a4a38', F.brick), STONE = mat('#a9a08c', F.carved), BASE = mat('#8f8674', F.stone), WOOD = mat('#726d5b', F.signpaint), DARKWOOD = mat('#4f4c40', F.signpaint);
const SASH = mat('#8b8674', F.signpaint), SLATE = mat('#565b5c', F.stone), LEAD = mat('#5d6462', F.iron), PAINT = mat('#b5af9c', F.signpaint), BOARD = mat('#837a68', F.frame), IRON = mat('#2c2a27', F.iron);
const box4 = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
const ROWS = [[2.04, 4.52], [6.05, 7.95], [9.42, 11.15], [12.38, 13.95]], TOP = 15.05, EAVE = 16.75;
const win = (s, [a, b], w = 1) => ({ s, w, y: a, h: b - a, head: 'round', reveal: .16, steps: 6, sill: { m: STONE, h: .13, out: .07, over: .07 }, sash: { frame: SASH } });
const cellar = (s) => ({ s, w: .95, y: .3, h: .85, reveal: .2, sash: { type: 'sash', frame: SASH } });

/** A keystone and two springers in stone on each arched head. */
function keys(kit, W, ops) { kit.fine(() => { for (const o of ops) if (o.head === 'round') { const t = o.y + o.h, c = t - o.w / 2; W.box(o.s - .09, o.s + .09, t - .03, t + .3, 0, .09, STONE); for (const d of [-1, 1]) W.box(Math.min(o.s + d * o.w / 2, o.s + d * (o.w / 2 + .2)), Math.max(o.s + d * o.w / 2, o.s + d * (o.w / 2 + .2)), c - .12, c + .06, 0, .075, STONE); } }); }

/** The deep wooden cornice: a panelled frieze, paired brackets and a broad eave. */
function cornice(kit, W, s0, s1, y0, y1, out = 1.05) {
  const h = y1 - y0;
  W.moulding(s0, s1, [[y0 - .06, 0], [y0, .07], [y0 + .1, .07], [y0 + .14, .03], [y1 - .42, .05], [y1 - .4, .16], [y1 - .3, .2], [y1 - .28, out - .1], [y1 - .14, out - .08], [y1 - .04, out], [y1, out]], WOOD, { caps: false });
  const n = Math.max(1, Math.round((s1 - s0) / 1.45));
  for (let i = 0; i <= n; i++) {
    const c = s0 + .2 + (s1 - s0 - .4) * i / n;
    kit.fine(() => {
      for (const d of [-.16, .16]) { const a = c + d - .055, b = c + d + .055, p = [[y0 - .15, .14], [y0 + h * .35, .24], [y1 - .3, .82]]; for (let k = 0; k < 2; k++) W.poly([[a, ...p[k]], [b, ...p[k]], [b, ...p[k + 1]], [a, ...p[k + 1]]], WOOD); for (const [s, f] of [[a, 1], [b, -1]]) { const q = [[s, y0 - .18, .03], ...p.map(([y, z]) => [s, y, z]), [s, y1 - .3, .03]]; W.poly(f > 0 ? q.reverse() : q, WOOD); } }
      if (i < n) { const e = s0 + .2 + (s1 - s0 - .4) * (i + 1) / n; W.rect(c + .34, e - .34, y0 + .28, y1 - .62, .06, DARKWOOD); }
    });
  }
}

/** One storeyed wall: path, bays as distances along it, and the rows to open. */
function wall(kit, path, bays, { rows = ROWS, top = TOP, extra = [], cellars = true, gable = null, eave = EAVE, cor = true } = {}) {
  const W = kit.wall(path), L = W.length, ops = [...bays.flatMap((s) => rows.map((r) => win(s, r))), ...(cellars ? bays.map(cellar) : []), ...extra];
  skin(kit, W, { y0: 1.5, y1: gable ? top : eave - .1 }, BRICK, ops.filter((o) => o.y > 1.5)); skin(kit, W, { y0: 0, y1: 1.5 }, BASE, ops.filter((o) => o.y < 1.5));
  W.box(0, L, 1.42, 1.58, 0, .08, STONE); keys(kit, W, ops);
  if (cor && !gable) cornice(kit, W, 0, L, top, eave);
  return W;
}

/** A bracketed gable over a wall block from s0 to s1: brick to the rake, a pair of attic lights, and the eave turned back at its feet. */
function gableEnd(kit, W, s0, s1, apex) {
  const c = (s0 + s1) / 2, half = (s1 - s0) / 2, ops = [-.43, .43].map((d) => win(c + d, [15.15, 16.75], .62));
  skin(kit, W, { ring: [[s0, TOP], [s1, TOP], [s1, EAVE - .1], [c, apex - .15], [s0, EAVE - .1]] }, BRICK, ops); keys(kit, W, ops);
  cornice(kit, W, s0 - .02, s0 + 1.05, TOP, EAVE); cornice(kit, W, s1 - 1.05, s1 + .02, TOP, EAVE);
  const out = 1.05, k = (apex - EAVE) / half;
  for (const d of [-1, 1]) {
    const P = (x, y, z) => [c + d * x, y, z], f = (q) => W.poly(d > 0 ? q : q.slice().reverse(), WOOD), a = half + 1.05, lo = EAVE - 1.05 * k, e = .34;
    f([P(a, lo - e, out), P(a, lo, out), P(0, apex, out), P(0, apex - e, out)]); f([P(a, lo - e, 0), P(a, lo - e, out), P(0, apex - e, out), P(0, apex - e, 0)]);
    f([P(half - .9, EAVE + .9 * k - e - .75, .12), P(half - .9, EAVE + .9 * k - e, .12), P(0, apex - e, .12), P(0, apex - e - .75, .12)]);
    kit.fine(() => { for (let i = 1; i < 6; i++) { const x = (half - .8) * i / 6, y = apex - e - x * k; for (const q of [-.1, .1]) { const s = c + d * x + q; W.box(s - .05, s + .05, y - .85, y - .05, .1, .45 + .1 * (i % 2), WOOD); } } });
  }
}

const roofPair = (kit, axis, a0, a1, c, half, y0, y1) => { // a plain two-sided roof: axis 'v' runs north-south
  const k = (y1 - y0) / half, o = half + 1.05, lo = y0 - 1.05 * k + .03, hi = y1 + .03, P = (along, off, y) => (axis === 'v' ? [c + off, along, y] : [along, c + off, y]);
  for (const d of [-1, 1]) { const q = [P(a0, d * o, lo), P(a1, d * o, lo), P(a1, 0, hi), P(a0, 0, hi)], up = axis === 'v' ? d < 0 : d > 0; kit.quad(...(up ? q.reverse() : q), SLATE); }
};

function stack(kit, u, v, y0, y1, w = .75) { kit.box(u, v, w, w, y0, y1 - .5, BRICK); kit.box(u, v, w + .16, w + .16, y1 - .5, y1 - .38, BRICK, { bottom: BRICK }); kit.box(u, v, w, w, y1 - .38, y1 - .18, BRICK); kit.box(u, v, w + .2, w + .2, y1 - .18, y1, ARCH, { bottom: ARCH, top: M.dark }); }

/** A wooden porch on turned posts with a balustraded flat roof. `posts` and `steps` are distances along its front. */
function porch(kit, path, posts, steps, side) {
  const W = kit.wall(path), L = W.length, FL = 1.75, r = kit.light ? .3 : .17;
  const ring = [...path]; kit.prism(ring, FL - .2, FL, PAINT, { top: BOARD }); kit.prism(offsetRing(ring, .22), 4.72, 5.0, PAINT, { bottom: WOOD }); kit.prism(offsetRing(ring, .05), 4.42, 4.72, PAINT, { bottom: PAINT });
  const rail = (a, b, y, h) => { if (b - a < .2) return; W.box(a, b, y + h - .1, y + h, -.13, .03, PAINT, { back: true }); W.box(a, b, y + .08, y + .16, -.1, 0, PAINT, { back: true }); const n = Math.max(1, Math.round((b - a) / r)); for (let i = 0; i < n; i++) { const [e, v] = W.point(a + (b - a) * (i + .5) / n, 0, -.05); if (kit.light) kit.bar([e, v, y + .12], [e, v, y + h - .06], .03, PAINT, 4); else kit.lathe(e, v, [[.028, y + .14], [.05, y + .3], [.022, y + h * .62], [.03, y + h - .08]], PAINT, 5); } };
  const at = [0, side, ...posts.map((p) => side + p), L - side, L];
  for (let i = 0; i < at.length - 1; i++) { rail(at[i], at[i + 1], 5.0, .86); if (!steps.includes(i)) rail(at[i], at[i + 1], FL, .84); }
  for (const s of at) { const [e, v] = W.point(s, 0, -.1); kit.lathe(e, v, [[.13, FL], [.13, FL + .9], [.085, FL + .98], [.1, FL + 1.1], [.085, 4.02], [.14, 4.1], [.15, 4.42]], PAINT, kit.light ? 5 : 10); kit.box(e, v, .24, .24, 5.0, 5.98, PAINT); kit.box(e, v, .22, .22, 0, FL - .2, BASE); }
  for (const i of steps) {
    const a = at[i] + .12, b = at[i + 1] - .12, n = 9; for (let k = 0; k < n; k++) W.box(a, b, 0, FL - (k + 1) * FL / n + .03, .3 * k, .3 * (k + 1) + .03, BOARD);
    if (i === steps[0] || !steps.includes(i - 1)) hand(a); if (!steps.includes(i + 1)) hand(b);
  }
  function hand(s) { const p = W.point(s, FL + .84, 0), q = W.point(s, .98, 2.7); kit.bar(p, q, .05, PAINT); kit.bar([p[0], p[1], FL + .1], [q[0], q[1], .2], .05, PAINT); const c = W.point(s, 0, 2.75); kit.box(c[0], c[1], .2, .2, 0, 1.2, PAINT); kit.fine(() => { for (let i = 1; i < 14; i++) { const t = i / 14, e = W.point(s, 0, 2.7 * t); kit.bar([e[0], e[1], FL + .1 - (FL - .1) * t], [e[0], e[1], FL + .84 - (FL - .14) * t], .024, PAINT); } }); }
}

/** The iron balconies and ladders of a fire escape on an east wall, its middle at v. */
function escape(kit, u, v) {
  for (const y of [5.9, 9.25, 12.2]) { kit.box(u + .45, v, .9, 1.9, y - .05, y, IRON, { bottom: IRON }); for (const h of [.45, .9]) { kit.bar([u + .88, v - .95, y + h], [u + .88, v + .95, y + h], .016, IRON); for (const d of [-.95, .95]) kit.bar([u, v + d, y + h], [u + .88, v + d, y + h], .016, IRON); } kit.fine(() => { for (let i = 0; i <= 8; i++) kit.bar([u + .88, v - .95 + i * .2375, y], [u + .88, v - .95 + i * .2375, y + .9], .01, IRON); }); for (const d of [-.9, .9]) kit.bar([u, v + d, y - .75], [u + .8, v + d, y - .04], .02, IRON); }
  for (const [a, b] of [[2.6, 5.9], [5.9, 9.25], [9.25, 12.2], [12.2, 17.6]]) { const lean = b > 15 ? 0 : .5; for (const d of [-.2, .2]) kit.bar([u + .4 + lean * .6, v + d, a], [u + .4 - (lean ? 0 : .25), v + d, b], .018, IRON); kit.fine(() => { for (let y = a + .3; y < b; y += .3) { const t = (y - a) / (b - a), x = u + .4 + lean * .6 * (1 - t) - (lean ? 0 : .25 * t); kit.bar([x, v - .2, y], [x, v + .2, y], .01, IRON, 3); } }); }
}

function cupola(kit, u, v) {
  const oct = (r, c = .3) => { const k = r * (1 - c); return [[u + r, v - k + 0], [u + r, v + k], [u + k, v + r], [u - k, v + r], [u - r, v + k], [u - r, v - k], [u - k, v - r], [u + k, v - r]]; };
  // the curb: a concave skirt, a deck, and its balustrade
  let r = box4(u - 4, v - 4.3, u + 4, v + 4.3);
  for (const [a, b, i] of [[20.6, 21.1, .5], [21.1, 21.6, .25], [21.6, 22, .1]]) r = kit.slope(r, a, b, i, SLATE);
  kit.prism(offsetRing(r, .14), 22, 22.16, WOOD, { bottom: WOOD, top: LEAD });
  const B = kit.wall([...offsetRing(r, -.1)], { closed: true });
  B.box(0, B.length, 22.78, 22.87, -.1, 0, WOOD, { back: true }); B.box(0, B.length, 22.22, 22.3, -.08, 0, WOOD, { back: true });
  for (let s = 0; s < B.length - .1; s += kit.light ? .8 : .27) { const [e, n] = B.point(s + .1, 0, -.05); kit.bar([e, n, 22.22], [e, n, 22.8], .03, WOOD, 4); }
  for (const p of offsetRing(r, -.15)) kit.box(...p, .26, .26, 22.16, 23, WOOD);
  // the lantern: eight sides, the four broad ones glazed
  const ring = oct(1.86, .42), W = kit.wall(ring, { closed: true }); let s = 0;
  for (let i = 0; i < 8; i++) {
    const a = ring[i], b = ring[(i + 1) % 8], l = Math.hypot(b[0] - a[0], b[1] - a[1]), broad = i % 2 === 0;
    skin(kit, W, { s0: s, s1: s + l, y0: 22.16, y1: 26.5 }, PAINT, broad ? [0].map((d) => ({ s: s + l / 2 + d, w: 1.5, y: 23.4, h: 2.7, reveal: .12, sash: { type: 'sash', frame: WOOD, lights: [1, 1] } })) : []);
    for (const q of [s + .1, s + l - .1]) W.box(q - .1, q + .1, 22.16, 26.4, 0, .09, PAINT); s += l;
  }
  W.moulding(0, W.length, [[26.3, 0], [26.34, .12], [26.55, .1], [26.6, .2], [26.85, .24], [26.95, .5], [27.15, .54], [27.25, .6], [27.3, .6]], WOOD, { caps: false });
  const prof = [[2.4, 27.3], [2.02, 27.5], [2, 27.9], [1.9, 28.5], [1.68, 29.1], [1.32, 29.65], [.92, 30.05], [.66, 30.2]];
  for (let i = 0; i < prof.length - 1; i++) { const a = oct(prof[i][0], .42), b = oct(prof[i + 1][0], .42); a.forEach((p, k) => { const j = (k + 1) % 8; kit.quad([...p, prof[i][1]], [...a[j], prof[i][1]], [...b[j], prof[i + 1][1]], [...b[k], prof[i + 1][1]], LEAD); }); }
  kit.lathe(u, v, [[.78, 30.15], [.74, 30.3], [.5, 30.55], [.3, 31.1], [.16, 31.7], [.1, 32.1], [.16, 32.25], [.05, 32.4], [.03, 33.6], [0, 33.65]], LEAD, 8, .5);
}

export function draw(kit) {
  const E = 189.95, P = 190.7, SF = -82.2, SM = -80.9, PS = -71.1, PN = -56, NN = -44.2, W0 = 149, A = [180.8, 189.95], B = [149, 158.7], NB = -70.1;
  // south front: two gabled ends and the middle behind its porch
  const sb = [1.5, 4.35, 7.15], S1 = wall(kit, [[A[0], SM], [A[0], SF], [A[1], SF]], sb.map((b) => 1.3 + A[1] - A[0] - b), { gable: true });
  gableEnd(kit, S1, 1.3, 1.3 + A[1] - A[0], 19.5); cornice(kit, S1, 0, 1.25, TOP, EAVE);
  const mid = Array.from({ length: 9 }, (_, i) => 2.456 * (i + .5));
  wall(kit, [[B[1], SM], [A[0], SM]], mid.filter((_, i) => i !== 8 && i !== 4), { extra: [3.7, 8.5].flatMap((k, i) => { const s = mid[i ? 8 : 4]; return [...ROWS.slice(1).map((r) => win(s, r)), { s, w: 1.3, y: 1.78, h: 2.74, head: 'round', reveal: .2, sash: { type: 'door', frame: WOOD, lights: [1], transom: .6 } }]; }) });
  const S3 = wall(kit, [[B[0], SF], [B[1], SF], [B[1], SM]], [1.6, 4.85, 8.1], { gable: true }); gableEnd(kit, S3, 0, 9.7, 19.5); cornice(kit, S3, 9.75, 11, TOP, EAVE);
  wall(kit, [[W0, NB], [W0, SF]], [1.6, 4.5, 7.4, 10.4]);
  wall(kit, [[176.2, NB], [W0, NB]], Array.from({ length: 9 }, (_, i) => 1.5 + i * 3.02));
  // east front
  wall(kit, [[E, SF], [E, PS]], [1.5, 4.2, 7.1, 9.8]);
  wall(kit, [[E, PN], [E, NN]], [1.15, 4.3, 7.65, 10.3]);
  const pb = [2, 4.85, 7.7, 10.6, 13.4], pv = wall(kit, [[E - 2, PS], [P, PS], [P, PN], [E - 2, PN]], [2.75].flatMap((k) => pb.filter((b) => b !== 7.7).map((b) => k + b)), { top: 18.3, eave: 19.65, cor: false,
    extra: [...ROWS.slice(1).map((r) => win(10.45, r)), { s: 10.45, w: 1.9, y: 1.78, h: 2.74, head: 'round', reveal: .25, steps: 8, sash: { type: 'door', frame: WOOD, lights: [1, 1], transom: .65 } }, ...[2, 4.7, 7.5, 10.4, 13.2].flatMap((b) => [-.43, .43].map((d) => win(2.75 + b + d, [15.3, 16.8], .58)))] });
  pv.box(2.75, 2.75 + PN - PS, 14.98, 15.12, 0, .09, ARCH);
  kit.at(183.45, (PS + PN) / 2, 0, () => { const q = kit.wall(box4(-7.25, -7.55, 7.25, 7.55), { closed: true }); skin(kit, q, { s0: 29.6, s1: 44.7, y0: 16, y1: 19.6 }, BRICK, [3, 7.5, 12].map((s) => win(29.6 + s, [16.9, 18.2], .8))); skin(kit, q, { s0: 44.7, s1: 59.2, y0: 14, y1: 19.6 }, BRICK); skin(kit, q, { s0: 0, s1: 0.001, y0: 0, y1: .01 }, BRICK); skin(kit, q, { s0: 0, s1: 12.6, y0: 14, y1: 19.6 }, BRICK); });
  const ring = box4(176.2, PS, P, PN), Cn = kit.wall([ring[1], ring[2], ring[3], ring[0]], { closed: true }); cornice(kit, Cn, 0, Cn.length, 18.3, 19.65, 1.1);
  kit.slope(offsetRing(ring, 1.08), 19.63, 20.78, 3.6, SLATE, { top: SLATE });
  pv.sign({ text: 'TRANSIT HOUSE', s: 2.75 + 7.75, y: 12.02, w: 8.5, h: .5, z: .07, color: '#c3b688', spacing: .12 });
  cupola(kit, 183.3, -62.8);
  // the north wing and the backs
  const N1 = wall(kit, [[E, NN], [180.2, NN], [180.2, NN - 1.4]], [1.7, 4.9, 8.1], { gable: true }); gableEnd(kit, N1, 0, 9.75, 19.6); cornice(kit, N1, 9.8, 11.15, TOP, EAVE);
  wall(kit, [[180.2, NN - 1.4], [176.2, NN - 1.4]], [2], { rows: ROWS.slice(1) });
  wall(kit, [[176.2, NN - 1.4], [176.2, NB]], [1.8, 5, 8.2, 14.5, 18, 21.5], { rows: ROWS.slice(1) });
  // roofs
  roofPair(kit, 'v', SF - 1.04, PS + .1, 185.4, 4.575, EAVE, 19.5); roofPair(kit, 'v', SF - 1.04, NB + 1.04, 153.85, 4.85, EAVE, 19.5); roofPair(kit, 'u', 153.9, 185, (SM + NB) / 2, 5.4, EAVE, 19.3); roofPair(kit, 'v', PN - .1, NN + 1.04, 185.08, 4.88, EAVE, 19.6); roofPair(kit, 'u', 175.2, 185, -50.8, 5.2, EAVE, 19.3); skin(kit, kit.wall([[176.2, NN - 1.4], [176.2, PN]]), { ring: [[0, EAVE - .1], [10.4, EAVE - .1], [5.2, 19.25]] }, BRICK);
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
