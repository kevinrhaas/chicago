// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The Exchange Building of the Union Stock Yard, with the stepped-gable pavilions of the bank and
 * the offices before its two ends.
 *
 * Origin: the middle of the main arch of the Union Stock Gate; u east, v north, so this stands
 * 114 to 207 m west of it. Plan: Rascher's atlas, sheet 22, August 1891. Heights, openings and
 * the gables: the 1893 photograph from the pens, through its solved camera.
 */
import { mat, M, FAMILY as F, offsetRing } from '../city-kit-1893.js';

const BRICK = mat('#84503f', F.brick), REAR = mat('#7e5041', F.brick), COPE = mat('#a79c88', F.carved), BASE = mat('#9c917c', F.stone), SILL = mat('#aba08b', F.carved);
const SLATE = mat('#4f5052', F.stone), TRIM = mat('#4b382c', F.signpaint), SASH = mat('#5d4a3c', F.signpaint), BARS = mat('#a89f8c', F.signpaint), DARK = mat('#3a2e28', F.signpaint), EAVE = mat('#5a463a', F.signpaint), FRAME = mat('#8a7c66', F.frame);
const AWNING = mat('#8f8774', F.cloth);
const box4 = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
const sash = { frame: SASH };
const round = (s, w, y, top, o = {}) => ({ s, w, y, h: top - y, head: 'round', reveal: .17, sill: { m: SILL, h: .12, out: .07, over: .08 }, steps: 6, sash, ...o });

/** A wall with its openings; from afar (light) the openings are flat panes on it. */
export function skin(kit, W, region, m, ops = []) {
  if (!kit.light) return W.skin(region, m, ops);
  W.skin(region, m);
  for (const o of ops) if (o.h * o.w > .8) W.rect(o.s - o.w / 2, o.s + o.w / 2, Math.max(.05, o.y), o.y + o.h - (o.head === 'round' ? o.w * .12 : 0), .03, o.sash?.type === 'door' ? M.dark : M.glass);
}

/** The bars that fan out in an arched head, from a rail at the spring. */
function fans(kit, W, ops) {
  kit.fine(() => { for (const o of ops) if (o.fan) { const r = o.w / 2 - .05, y = o.y + o.h - o.w / 2, z = -o.reveal + .0; for (const a of [-.62, 0, .62]) { const c = Math.sin(a), d = Math.cos(a), n = [d * .018, -c * .018]; W.poly([[o.s - n[0], y - n[1], z], [o.s + n[0], y + n[1], z], [o.s + c * r + n[0], y + d * r + n[1], z], [o.s + c * r - n[0], y + d * r - n[1], z]].reverse(), SASH); } } });
}
const fanned = (s, w, y, top) => round(s, w, y, top, { fan: 1, steps: 10, sash: { frame: SASH, transom: .03, bar: .06 } });

/** A pavilion 17.3 m wide: two storeys, a third in the roof, and a stepped gable with its stack at each end. */
function pavilion(kit, c, v0, v1, lean, { bays, square = false, inner = bays, single = null, sign = null, board = null, stack = 1.2, rear = { half: 1.2, shift: 0, top: 16.2 } } = {}) {
  const hw = 8.65, EAVE_Y = 9.15, step = (hw - 1.2) / 8, tops = [10.25, 11.05, 11.8, 12.52, 13.24, 14, 14.78, 15.55], deep = Math.abs(v1 - v0);
  for (const north of [true, false]) {
    const v = north ? v0 : v1, W = kit.wall(north ? [[c + hw, v], [c - hw, v]] : [[c - hw, v], [c + hw, v]]);
    const TOP = north ? 17.66 : rear.top, sm = hw + (north ? 0 : rear.shift), sh = north ? stack : rear.half;
    const ring = [[0, 0], [2 * hw, 0]];
    for (let i = 0; i < 8; i++) ring.push([2 * hw - i * step, tops[i]], [2 * hw - (i + 1) * step, tops[i]]);
    ring.push([sm + sh, tops[7]], [sm + sh, TOP], [sm - sh, TOP], [sm - sh, tops[7]]);
    for (let i = 7; i >= 0; i--) ring.push([(i + 1) * step, tops[i]], [i * step, tops[i]]);
    const ops = [], low = [3.4, 8.75, 14.05];
    if (north) for (const s of low) ops.push({ s, w: 3.06, y: .87, h: square ? 2.86 : 2.98, head: square ? 'flat' : 'seg', rise: .42, reveal: .25, steps: 8, sill: { m: SILL, h: .16, out: .08, over: .06 }, sash: { frame: BARS, lights: [1, 1], panes: '1', transom: square ? .95 : .6, bar: .05 } });
    for (const s of north ? [[2.5, 4.23], [7.8, 9.53], [13.2, 14.9]].flat() : [3, 8.65, 14.3]) ops.push(fanned(s, 1.38, 5.38, 8.12));
    if (!north) for (const s of low) ops.push(round(s, 1.38, .9, 3.7));
    for (const s of [6.97, 8.62, 10.27]) ops.push(round(s, 1, 9.72, 11.62));
    const slits = tops.flatMap((t, i) => [[(i + .52) * step, t], [2 * hw - (i + .52) * step, t]]);
    if (!kit.light) for (const [s, t] of slits) ops.push({ s, w: .48, y: t - 1.62, h: 1.34, head: 'round', reveal: .14, steps: 4, sash: { type: 'board', frame: DARK } });
    skin(kit, W, { ring }, BRICK, ops); fans(kit, W, ops);
    // back of the parapet, above the roof
    for (let i = 0; i < 8; i++) for (const s0 of [i * step, 2 * hw - (i + 1) * step]) { const r = .1 + i * .02; W.box(s0 - .04, s0 + step + .04, tops[i] - .02, tops[i] + .1, -.42, .07, COPE, { back: true }); W.box(s0, s0 + step, tops[i] - 1.25, tops[i], -.42, -.26, BRICK, { back: true }); }
    W.box(sm - sh, sm + sh, 14.6, TOP, -.75, -.001, BRICK, { back: true }); if (sh < 1.2) for (const [a, b] of [[hw - 1.24, sm - sh], [sm + sh, hw + 1.24]]) if (b - a > .05) W.box(a, b, tops[7] - .02, tops[7] + .1, -.42, .07, COPE, { back: true }); W.box(sm - sh - .07, sm + sh + .07, TOP, TOP + .12, -.82, .07, COPE, { back: true });
    W.box(-.02, 2 * hw + .02, 0, .5, 0, .07, BASE);
    if (north) kit.fine(() => { for (const o of ops) if (o.w > 3) { W.hood(o, { m: BRICK, w: .32, out: .03 }); } });
    if (north && sign) W.sign({ text: sign, s: 3.62, y: 4.92, w: 7.05, h: .6, z: .12, thick: .09, bg: '#2c2622', color: '#b9ab86', border: '#8d8064' });
    if (north && board) W.sign({ lines: board, s: 14.25, y: 4.82, w: 5.2, h: .58, z: .12, thick: .09, bg: '#b9ae96', color: '#4a4034' });
  }
  for (const side of [1, -1]) {
    const u = c + side * hw, W = kit.wall(side > 0 ? [[u, v1], [u, v0]] : [[u, v0], [u, v1]]), S = (v) => (side > 0 ? v - v1 : v0 - v), L = deep, ops = [], own = side === lean ? inner : bays;
    own.forEach((v, i) => {
      for (const d of [-.78, .78]) ops.push(fanned(S(v) + d, 1.3, 5.32, 8.08));
      if (side === lean && i === 1) ops.push({ s: S(v), w: 1.75, y: .02, h: 3.2, head: 'round', reveal: .4, steps: 8, sash: { type: 'door', frame: DARK, lights: [1, 1], transom: .02, solid: .5 } });
      else ops.push({ s: S(v), w: 2.85, y: i === 2 && side === lean ? .9 : .87, h: i === 2 && side === lean ? 1.9 : 2.95, head: square || (i === 2 && side === lean) ? 'flat' : 'seg', rise: .4, reveal: .25, steps: 8, sill: { m: SILL, h: .16, out: .08, over: .06 }, sash: { frame: BARS, lights: [1, 1], panes: '1', transom: i === 2 && side === lean ? 0 : square ? .95 : .6, bar: square ? .09 : .05 }, lintel: square && side === lean && i !== 2 });
    });
    if (single && side > 0) { ops.push(fanned(S(single), 1.3, 5.32, 8.08), { s: S(single), w: 1.3, y: .9, h: 2.9, head: 'seg', rise: .2, reveal: .2, steps: 6, sill: { m: SILL, h: .16, out: .08, over: .06 }, sash }); }
    skin(kit, W, { y0: 0, y1: EAVE_Y + .05 }, BRICK, ops); fans(kit, W, ops);
    W.box(0, L, 0, .5, 0, .07, BASE);
    W.cornice(0, L, EAVE_Y, { h: .5, out: .5, m: EAVE });
    for (const o of ops) { if (o.head === 'seg') W.hood(o, { m: BRICK, w: .32, out: .03 }); if (o.lintel) W.box(o.s - o.w / 2 - .12, o.s + o.w / 2 + .12, o.y + o.h, o.y + o.h + .2, 0, .04, SILL); }
    if (sign && side > 0) { W.sign({ text: sign + '   LIVE STOCK COMMISSION', s: L - 8.35, y: 4.92, w: 16.6, h: .6, z: .12, thick: .09, bg: '#2c2622', color: '#b9ab86', border: '#8d8064' }); for (const i of [0, 2]) { const s = S(bays[i]); W.awning(s - 1.6, s + 1.6, 7.35, { reach: 1.45, drop: 1.25, stripes: ['#b3ab98', '#a9a08c'] }); for (const q of [s - 1.6, s + 1.6]) { const t = [[q, 7.35, 0], [q, 6.1, 1.45], [q, 6.1, 0]]; W.poly(t, AWNING); } } }
    if (side === lean && !sign) { const s = S(own[1]) + (side > 0 ? .55 : -.55); W.box(s - 1.15, s + 1.15, 3.75, 4.75, .22, .3, DARK, { back: true }); W.rect(s - 1.05, s + 1.05, 3.85, 4.65, .31, FRAME); for (const q of [s - .9, s + .9]) W.box(q - .04, q + .04, 3.85, 4.65, 0, .22, DARK); }
    // the roof slope and its three hooded dormers, whose fronts stand on the eave
    const e = .5, r0 = EAVE_Y - .02, RIDGE = 15.1, k = (RIDGE - r0) / (hw + e), x = (y) => side * (hw + e - (y - r0) / k), g = [[c + side * (hw + e), side > 0 ? v1 + .36 : v0 - .36, r0], [c + side * (hw + e), side > 0 ? v0 - .36 : v1 + .36, r0], [c, side > 0 ? v0 - .36 : v1 + .36, RIDGE], [c, side > 0 ? v1 + .36 : v0 - .36, RIDGE]];
    kit.quad(...g, SLATE); kit.quad(...[g[1], g[0], [c + side * (hw - .1), g[0][1], r0], [c + side * (hw - .1), g[1][1], r0]], EAVE);
    for (const v of own) {
      const f = side * (hw + .06), y1 = 11.75, D = kit.wall(side > 0 ? [[c + f, v - 1.3], [c + f, v + 1.3]] : [[c + f, v + 1.3], [c + f, v - 1.3]]);
      skin(kit, D, { y0: EAVE_Y - .03, y1 }, TRIM, [{ s: 1.3, w: 2.1, y: 9.72, h: 1.82, reveal: .1, sash: { frame: SASH, lights: [1, 1] } }]);
      for (const d of [-1.3, 1.3]) { const p = [[c + f, v + d, EAVE_Y - .03], [c + x(y1), v + d, y1], [c + f, v + d, y1]]; kit.tri(...(side * d > 0 ? p : [p[0], p[2], p[1]]), SLATE); }
      // steep hood: a hipped front running back to the slope behind
      const o = .22, top = 13.75, a = [c + f + side * o, v - 1.3 - o, y1 - .05], b = [c + f + side * o, v + 1.3 + o, y1 - .05], t0 = [c + side * (hw - 2.3), v, top], back0 = [c + x(top), v, top], a1 = [c + x(y1 - .05), v - 1.3 - o, y1 - .05], b1 = [c + x(y1 - .05), v + 1.3 + o, y1 - .05], flip = side > 0 ? (q) => q : (q) => q.slice().reverse();
      kit.tri(...flip([a, b, t0]), SLATE); kit.quad(...flip([a1, a, t0, back0]), SLATE); kit.quad(...flip([b, b1, back0, t0]), SLATE);
      kit.box(c + f + side * (o - .03), v, .1, 2.6 + 2 * o, y1 - .2, y1 - .04, TRIM); 
    }
  }
}

/** A plain wing: two storeys of round-headed windows and an attic under a slate gable. `along` is the ridge's way. */
function wing(kit, u0, v0, u1, v1, { eave = 8.3, rise = 3.6, along = 'v', bays = 3.1, storeys = [[.9, 3.35], [5.15, 7.2]], skip = [], attic = true, brick = REAR, stacks = [] } = {}) {
  const ring = box4(u0, v1, u1, v0), hip = { E: [[u1, v1], [u1, v0]], N: [[u1, v0], [u0, v0]], W: [[u0, v0], [u0, v1]], S: [[u0, v1], [u1, v1]] };
  for (const [k, p] of Object.entries(hip)) {
    if (skip.includes(k)) continue;
    const W = kit.wall(p), L = W.length, end = along === 'v' ? k === 'N' || k === 'S' : k === 'E' || k === 'W', n = Math.max(1, Math.round((L - 1.2) / bays)), ops = [];
    for (let i = 0; i < n; i++) for (const [a, b] of storeys) ops.push(round(L * (i + .5) / n, 1.02, a, b));
    if (end && attic) ops.push(round(L / 2, .9, eave + .6, eave + 2.2));
    skin(kit, W, end ? { ring: [[0, 0], [L, 0], [L, eave], [L / 2, eave + rise], [0, eave]] } : { y0: 0, y1: eave }, brick, ops);
    W.box(0, L, 0, .45, 0, .05, BASE);
    if (!end) W.cornice(0, L, eave, { h: .4, out: .4, m: EAVE });
  }
  const o = .4, d = o * rise / ((along === 'v' ? u1 - u0 : Math.abs(v1 - v0)) / 2);
  const q = offsetRing(ring, o), [a, b, c, e] = q, r = along === 'v' ? [b, c, e, a] : [a, b, c, e];
  kit.gable(...r, eave - d + .06, eave + rise + .06, SLATE, { ends: null });
  for (const [u, v, h] of stacks) { kit.box(u, v, .8, .8, eave, eave + rise + h - .25, brick); kit.box(u, v, .98, .98, eave + rise + h - .25, eave + rise + h, COPE); }
}

/** A raking eave along a gable's two slopes. */
function rakes(W, half, mid, y0, y1, out = .3) {
  for (const d of [-1, 1]) {
    const p = (s, y, z) => [mid + d * s, y, z], a = half + .35, lo = y0 - .35 * (y1 - y0) / half, f = (q) => W.poly(d > 0 ? q : q.slice().reverse(), EAVE);
    f([p(a, lo - .38, out), p(a, lo, out), p(0, y1, out), p(0, y1 - .38, out)]); f([p(a, lo - .38, 0), p(a, lo - .38, out), p(0, y1 - .38, out), p(0, y1 - .38, 0)]);
  }
}

function main(kit) {
  const E = -126.7, W0 = -200.5, FV = -27.25, BV = -45.6, EAVE_Y = 8.86, RIDGE = 13.35, MID = (FV + BV) / 2;
  const up = [5.28, 7.28], lo = [.85, 3.38], P = [[-152.8, -139], [-186.2, -171.8]];
  // the front between and beside the two gabled projections
  const front = (a, b, n) => { const W = kit.wall([[a, FV], [b, FV]]), L = W.length, ops = []; for (let i = 0; i < n; i++) for (const [y, t] of [lo, up]) ops.push(round(L * (i + .5) / n, 1.05, y, t)); skin(kit, W, { y0: 0, y1: EAVE_Y }, BRICK, ops); W.box(0, L, 0, .5, 0, .06, BASE); W.cornice(0, L, EAVE_Y, { h: .5, out: .5, m: EAVE }); };
  front(E, -139, 4); front(-152.8, -171.8, 7); front(-186.2, W0, 4);
  for (const [a, b] of P) {
    const v = -26.1, W = kit.wall([[b, FV], [b, v], [a, v], [a, FV]]), w = b - a, k = 1.15, half = w / 2, apex = 12.95, mid = k + half;
    skin(kit, W, { s0: 0, s1: k, y0: 0, y1: EAVE_Y }, BRICK); skin(kit, W, { s0: k + w, s1: W.length, y0: 0, y1: EAVE_Y }, BRICK);
    const ops = [-4.1, 4.1].flatMap((d) => [round(mid + d, 1.05, ...lo), round(mid + d, 1.05, ...up)]);
    ops.push(round(mid, 1.05, ...up), round(mid, .95, 9, 10.6), { s: mid, w: 1.9, y: .05, h: 3.35, head: 'round', reveal: .35, sash: { type: 'door', frame: DARK, lights: [1, 1], transom: .02, solid: .5 } });
    skin(kit, W, { ring: [[k, 0], [k + w, 0], [k + w, EAVE_Y], [mid, apex], [k, EAVE_Y]] }, BRICK, ops);
    W.hood(ops.at(-1), { m: COPE, w: .28, out: .05 }); W.box(mid - 1.3, mid + 1.3, 0, .05, 0, .8, BASE);
    W.box(0, W.length, 0, .5, 0, .06, BASE); rakes(W, half, mid, EAVE_Y, apex);
    // its roof, back to the main ridge
    const c = (a + b) / 2, o = .4, s = (apex - EAVE_Y) / half, hit = (y) => FV + .5 - (y - 8.62) * (FV + .5 - MID) / (RIDGE - 8.62), y0 = EAVE_Y - o * s + .05, y1 = apex + .05;
    for (const d of [-1, 1]) { const q = [[c + d * (half + o), v + .32, y0], [c, v + .32, y1], [c, hit(y1), y1], [c + d * (half + o), hit(y0), y0]]; kit.quad(...(d > 0 ? q.slice().reverse() : q).reverse(), SLATE); }
  }
  const back = kit.wall([[W0, BV], [E, BV]]), ops = [];
  for (let i = 0; i < 20; i++) { const s = back.length * (i + .5) / 20; for (const [y, t] of [lo, up]) ops.push(round(s, 1.02, y, t)); }
  skin(kit, back, { y0: 0, y1: EAVE_Y }, REAR, ops); back.cornice(0, back.length, EAVE_Y, { h: .5, out: .5, m: EAVE });
  const end = kit.wall([[W0, FV], [W0, BV]]), L = end.length, eo = [.14, .38, .62, .86].flatMap((t) => [round(L * t, 1.02, ...lo), round(L * t, 1.02, ...up)]);
  eo.push(round(L / 2, .95, 9.4, 11.2)); skin(kit, end, { ring: [[0, 0], [L, 0], [L, EAVE_Y], [L / 2, RIDGE], [0, EAVE_Y]] }, BRICK, eo); rakes(end, L / 2, L / 2, EAVE_Y, RIDGE); end.box(0, L, 0, .5, 0, .06, BASE);
  kit.gable([W0 - .35, BV - .5], [E + .25, BV - .5], [E + .25, FV + .5], [W0 - .35, FV + .5], 8.62, RIDGE + .04, SLATE, { ends: null });
  const ey = (v) => RIDGE + .04 - Math.abs(v - MID) * (RIDGE - 8.58) / (MID - BV + .5), strip = (a, b) => kit.quad([E, a, ey(a)], [-118.3, a, ey(a)], [-118.3, b, ey(b)], [E, b, ey(b)], SLATE);
  strip(BV - .5, MID); strip(MID, -32.85);
  // the east end, on the alley
  const X = kit.wall([[E, BV], [-118.65, BV], [-118.65, -33.2], [E, -33.2]]), xl = E * -1 - 118.65, g = [xl, xl + 12.4], xo = [];
  skin(kit, X, { s0: 0, s1: xl, y0: 0, y1: EAVE_Y }, REAR); skin(kit, X, { s0: g[1], s1: X.length, y0: 0, y1: ey(-33.2) }, BRICK); skin(kit, kit.wall([[E, -33.2], [E, FV]]), { ring: [[0, 0], [5.95, 0], [5.95, 8.8], [0, ey(-33.2)]] }, BRICK);
  for (const t of [.1, .3, .5, .7, .9]) xo.push(round(g[0] + 12.4 * t, 1.1, ...lo), round(g[0] + 12.4 * t, 1.1, ...up));
  xo.push(round(g[0] + 9.17 - .4, .95, 9.3, 11.1));
  skin(kit, X, { ring: [[g[0], 0], [g[1], 0], [g[1], ey(-33.2)], [g[0] + 9.17, RIDGE], [g[0], EAVE_Y]] }, BRICK, xo); X.box(g[0], g[1], 0, .5, 0, .06, BASE);
  // low rooms filling the corner behind the bank
  kit.prism([[-126.7, -33.2], [-118.65, -33.2], [-116.7, -31.3], [-116.7, -28.4], [-114.6, -25.6], [-114.6, -23.6], [-131.1, -23.6], [-131.1, -27.25], [-126.7, -27.25]], 0, 4.1, BRICK, { top: M.gravel });
  // stacks, and the staging on the ridge that carries the flagpole
  for (const [u, v, h] of [[-153.7, -34, 14], [-165.6, -36.4, 14.1], [-170.8, -32.2, 13.7], [-179, -32.2, 13.8], [-196.2, -36.4, 14.2], [-134, -36.4, 14.2], [-141, -40, 13.9]]) { kit.box(u, v, .95, .95, 9.5, h - .3, BRICK); kit.box(u, v, 1.15, 1.15, h - .3, h, COPE); }
  kit.box(-180.6, MID, 6.2, 2.2, 13, 14.15, M.tin); kit.box(-180.6, MID, 6.5, 2.5, 14.15, 14.3, COPE);
  kit.lathe(-180.1, MID, [[.09, 14.3], [.08, 18], [.05, 21.9], [.09, 22], [0, 22.1]], M.paintWhite, 8);
}

/** The flag, hanging out to the north-west on a light wind. */
function flag(kit) {
  const u = -180.1, v = -36.4, a = Math.PI * .86, n = kit.light ? 4 : 14, L = 3.4, h = 2, red = mat('#8a3a34', F.cloth), white = mat('#cfc8b8', F.cloth), blue = mat('#3a4560', F.cloth);
  const P = (t, y) => { const d = L * t, w = .22 * Math.sin(t * 9) * t; return [u + Math.cos(a) * d - Math.sin(a) * w, v + Math.sin(a) * d + Math.cos(a) * w, y - 1.9 * t * t]; };
  const rows = kit.light ? 3 : 13;
  for (let i = 0; i < n; i++) for (let r = 0; r < rows; r++) { const y0 = 21.7 - h * (r + 1) / rows, y1 = 21.7 - h * r / rows, m = r < rows * 7 / 13 && i < n * .4 ? blue : r % 2 ? white : red, q = [P(i / n, y0), P((i + 1) / n, y0), P((i + 1) / n, y1), P(i / n, y1)]; kit.quad(...q, m); kit.quad(...q.slice().reverse(), m); }
}

export function draw(kit) {
  pavilion(kit, -122.45, -6, -25, -1, { bays: [-8.9, -14.35, -19.8], single: -23.75, inner: [-8.5, -12.7, -16.9, -21], sign: 'CLAY, ROBINSON & CO.', board: ['LIVE STOCK COMMISSION'] });
  pavilion(kit, -198.35, -6, -22.1, 1, { bays: [-9.5, -14.9, -19.9], square: true, stack: .9, rear: { half: .85, shift: .8, top: 16.1 } });
  main(kit); flag(kit);
  // the wings behind
  wing(kit, -200.5, -52.75, -184.4, -94.5, { bays: 3.2, stacks: [[-192.5, -62, .9], [-192.5, -84, .9]] });
  kit.prism(box4(-200.5, -52.75, -191, -45.6), 0, 7.4, REAR, { top: M.gravel });
  wing(kit, -171.25, -50.7, -156.1, -85.1, { bays: 3.2, stacks: [[-163.7, -60, .9], [-163.7, -78, .9]] }); kit.prism(box4(-165.6, -50.7, -160.6, -45.6), 0, 7.4, REAR, { top: M.gravel });
  wing(kit, -138.4, -52.25, -123.4, -94.6, { eave: 7.6, rise: 3, attic: false, bays: 3.3 });
  const low = (u0, v0, u1, v1, h, m, n = 0) => { const W = kit.wall([[u1, v1], [u1, v0], [u0, v0], [u0, v1]], { closed: true }), L = Math.abs(v1 - v0); skin(kit, W, { y0: 0, y1: h }, m, Array.from({ length: n }, (_, i) => ({ s: L * (i + .5) / n, w: 1, y: 1, h: 1.9, head: 'seg', rise: .15, reveal: .15, steps: 4, sill: { m: SILL }, sash }))); W.box(0, W.length, h - .2, h, 0, .08, COPE); kit.flat(box4(u0, v1, u1, v0), h - .15, M.gravel); };
  low(-123.3, -53.4, -118.7, -68.8, 4, REAR, 5); low(-123.3, -85.9, -118.7, -94.6, 4, REAR, 3); low(-126.2, -45.7, -118.7, -53.3, 4.2, REAR, 2); low(-166.9, -88.5, -153.8, -94.5, 3.6, REAR, 2);
  low(-147.6, -45.7, -138.5, -57.9, 3.5, FRAME, 3); low(-137.3, -45.7, -127, -49.8, 3.3, FRAME, 1);
  kit.slope(box4(-126.1, -53.4, -123.2, -50.6), 0, 11, .35, REAR, { top: REAR }); kit.box(-124.65, -52, 1.9, 1.9, 11, 17.5, REAR); kit.box(-124.65, -52, 2.25, 2.25, 17.5, 18, COPE, { top: M.dark, bottom: COPE });
}
