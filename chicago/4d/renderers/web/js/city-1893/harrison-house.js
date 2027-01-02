// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The Carter H. Harrison residence, 231 Ashland Boulevard (old numbering), with its grounds.
 *
 * Origin: the lot corner at the south-west corner of Ashland and Jackson; u east, v north. The
 * front faces Ashland (east). Every front dimension is read back through the solved camera of the
 * undated photograph Chicagology prints; Harper's Weekly (11 November 1893) gives the north flank,
 * the chimneys and the porch's balustrade; the Inter Ocean's plan (29 October 1893) the hall through
 * the middle. The yard lies below the boulevard, at the old grade: the picture looks down into it.
 */
import { mat, M, FAMILY as F, offsetRing } from '../city-kit-1893.js';

const S = -10, C = -25.1, HW = 7.25, DEEP = 14;      // front plane, centre line, half width, depth
const YARD = -0.35;                                  // the yard under the sidewalk
const WATER = 0.95, EAVE = 11.17;
const WALL = mat('#ddd4bc', F.carved), FLANKS = mat('#d6ccb3', F.carved), LIGHT = mat('#d6cbb0', F.signpaint);
const STONE = mat('#d2c8b2', F.carved), DRAB = mat('#a39680', F.signpaint), DEEPDRAB = mat('#7b6f5c', F.signpaint);
const BASE = mat('#71695d', F.stone), SASH = mat('#7c705c', F.signpaint), OAK = mat('#4a3324', F.signpaint);
const SHADE = mat('#c2b493', F.cloth), SHADE_UP = mat('#d9cfb6', F.cloth), ROOF = mat('#77736a', F.iron), IRON = mat('#23221f', F.iron);
const TIN = mat('#b9b4a6', F.iron), FLAG = mat('#b7ae9c', F.ground), WALK = mat('#c3bbaa', F.ground), LAWN = mat('#5d6b3f', F.ground);
const BOARDS = mat('#857b69', F.wood), VOID = mat('#1d1a16', F.signpaint), RISER = mat('#a79c87', F.carved);
const RED = mat('#8a5540', F.brick);

const rect = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];

/** A bell capital in two rings of small curling leaves under a square abacus. */
function leafCap(kit, e, n, y0, y1, r, m, { turn = 0, ab = r * 3.2 } = {}) {
  if (kit.light) return kit.lathe(e, n, [[r, y0], [r * 1.8, y1]], m, 5);
  const h = y1 - y0, top = y1 - h * .18;
  kit.lathe(e, n, [[r, y0], [r * 1.18, y0 + h * .05], [r * 1.02, y0 + h * .1], [r * 1.05, y0 + h * .45], [r * 1.5, top]], m, kit.light ? 6 : 10);
  kit.at(e, n, turn, () => kit.box(0, 0, ab, ab, top, y1, m, { bottom: m }));
  kit.fine(() => { for (const [a, b, off, k] of [[.1, .5, 0, 8], [.42, .95, 22.5, 8]]) for (let i = 0; i < k; i++) kit.at(e, n, turn + off + i * 360 / k, () => {
    const y = (q) => y0 + h * (a + (b - a) * q) * .82 + h * .05, w = r * .36, P = [[r * 1.06, y(0), w * .8], [r * 1.22, y(.45), w], [r * 1.5, y(.88), w * .75], [r * 1.78, y(.93), w * .1]];
    for (let j = 0; j < 3; j++) { const [x0, h0, w0] = P[j], [x1, h1, w1] = P[j + 1]; kit.quad([x0, -w0, h0], [x0, w0, h0], [x1, w1, h1], [x1, -w1, h1], m); }
  }); });
}

/** A moulded band swept over an arch: `prof` lists [distance outside the opening, projection]; `lim` is the line where it meets its neighbour. */
function archBand(W, s, half, spring, rise, prof, m, { foot = spring, lim = null, n = 14 } = {}) {
  const at = (i, d) => { let x, y; if (i < 0) { x = half + d; y = foot; } else if (i > n) { x = -half - d; y = foot; } else { const a = Math.PI * i / n; x = (half + d) * Math.cos(a); y = spring + (rise + d) * Math.sin(a); } x += s; if (lim !== null) x = lim > s ? Math.min(x, lim) : Math.max(x, lim); return [x, y]; };
  for (let i = foot < spring - .01 ? -1 : 0; i < (foot < spring - .01 ? n + 1 : n); i++) for (let k = 0; k < prof.length - 1; k++) {
    const [d0, z0] = prof[k], [d1, z1] = prof[k + 1], a = at(i, d0), b = at(i, d1), c = at(i + 1, d1), e = at(i + 1, d0);
    if (Math.abs(a[0] - e[0]) + Math.abs(a[1] - e[1]) + Math.abs(b[0] - c[0]) + Math.abs(b[1] - c[1]) > 1e-4) W.poly([[...a, z0], [...b, z1], [...c, z1], [...e, z0]], m);
  }
}

/** A rope-twisted colonnette with its base and leaf capital. */
function twisted(kit, e, n, y0, y1, r, m) {
  const a = y0 + .14, b = y1 - .24;
  if (!kit.light) kit.lathe(e, n, [[r * 1.5, y0], [r * 1.5, y0 + .06], [r * 1.15, y0 + .1], [r, y0 + .14]], m, 8);
  if (kit.light) { kit.lathe(e, n, [[r * 1.3, y0], [r, a], [r, b], [r * 1.8, y1]], m, 5); return; }
  else {
    const rows = Math.round((b - a) / .045), segs = 10;
    const at = (i, k) => { const t = 2 * Math.PI * i / segs, y = a + (b - a) * k / rows, q = r * (1 + .17 * Math.cos(2 * t - y * 34)); return [e + q * Math.cos(t), n + q * Math.sin(t), y]; };
    for (let k = 0; k < rows; k++) for (let i = 0; i < segs; i++) kit.quad(at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1), m);
  }
  leafCap(kit, e, n, b, y1, r, m);
}

/** The porches' tapering eight-sided post on its panelled pedestal. */
function post(kit, e, n, deck, top, m, { ped = .37 } = {}) {
  const cap = deck + .78;
  kit.box(e, n, ped + .05, ped + .05, deck, deck + .1, m);
  kit.box(e, n, ped, ped, deck + .1, cap, m, { top: null });
  kit.box(e, n, ped + .13, ped + .13, cap, cap + .085, m, { bottom: m });
  kit.fine(() => {
    for (const d of [0, 90, 180, 270]) kit.at(e, n, d, () => {        // the sunk panel in each face
      const p = kit.wall([[ped / 2, -ped / 2], [ped / 2, ped / 2]]);
      p.rect(ped / 2 - .07, ped / 2 + .07, deck + .22, cap - .11, .004, VOID); p.rect(ped / 2 - .042, ped / 2 + .042, deck + .26, cap - .15, .008, m);
      for (const [a, b, c, d2] of [[-.1, -.065, .2, .1], [.065, .1, .2, .1]]) p.box(ped / 2 + a, ped / 2 + b, deck + c, cap - d2, 0, .018, m);
    });
  });
  const y = cap + .085, neck = top - .42;
  const at = (q) => .148 + (.088 - .148) * (q - y) / (neck - y);
  if (kit.light) { kit.lathe(e, n, [[.17, y], [.13, y + .1], [.095, neck], [.19, top - .08]], m, 6); kit.box(e, n, .47, .47, top - .08, top, m, { bottom: m }); return; }
  kit.lathe(e, n, [[.175, y], [.175, y + .07], [at(y + .09), y + .09], [at(y + .72), y + .72], [.155, y + .735], [.155, y + .765], [at(y + .78), y + .78], [at(neck), neck]], m, 8, .5);
  kit.lathe(e, n, [[.12, neck], [.12, neck + .04], [.1, neck + .05], [.13, neck + .12], [.19, neck + .2], [.2, neck + .28], [.24, neck + .34]], m, 8, .5);
  kit.fine(() => { for (let i = 0; i < 8; i++) kit.at(e, n, i * 45, () => { kit.quad([.1, -.05, neck + .05], [.1, .05, neck + .05], [.2, .04, neck + .17], [.2, -.04, neck + .17], m); kit.tri([.2, -.04, neck + .17], [.2, .04, neck + .17], [.235, 0, neck + .13], m); }); });
  kit.box(e, n, .42, .42, top - .08, top, m, { bottom: m });
}

/** A scrolled eave bracket standing on a wall. */
const bracket = (W, s, top, drop, out, w, m, light = false) => W.moulding(s - w / 2, s + w / 2, light ? [[top - drop, .03], [top - drop * .45, out * .4], [top, out], [top, 0]] :
  [[top - drop, .03], [top - drop * .93, out * .16], [top - drop * .6, out * .24], [top - drop * .38, out * .42], [top - drop * .2, out * .84], [top - drop * .06, out], [top, out], [top, 0]], m);

/** Blind drawn behind the upper sash, curtain behind the lower. */
function blind(W, s, w, y0, y1, z, m) { W.rect(s - w / 2, s + w / 2, y0, y1, z, m); }

/** The ground floor's three lights under one hood. */
function triple(kit, W, s) {
  const ops = [-.67, 0, .67].map((d) => ({ s: s + d, w: d ? .54 : .51, y: 1.47, h: 2.85, head: 'seg', rise: .15, reveal: .1, jamb: LIGHT, sash: { frame: SASH } }));
  return { ops, dress() {
    for (const o of ops) { blind(W, o.s, o.w - .1, 2.94, 4.17, -.115, SHADE); W.face([[o.s - o.w / 2 + .05, 4.17], [o.s + o.w / 2 - .05, 4.17], [o.s + .12, 4.28], [o.s - .12, 4.28]], -.115, SHADE); }
    W.box(s - .945, s - .93, 1.47, 4.3, 0, .05, LIGHT); W.box(s + .93, s + .945, 1.47, 4.3, 0, .05, LIGHT);
    for (const d of [-.335, .335]) { const [e, n] = W.point(s + d, 0, .05); twisted(kit, e, n, 1.47, 4.0, .068, STONE); W.box(s + d - .08, s + d + .08, 4.0, 4.18, 0, .1, LIGHT); }
    for (const d of [-1.1, 1.1]) {                                     // a round shaft between two thin rolls, and its leaf capital
      const [e, n] = W.point(s + d, 0, .07);
      W.box(s + d - .16, s + d + .16, 1.4, 1.56, 0, .2, LIGHT); W.box(s + d - .15, s + d + .15, 1.56, 4.56, 0, .035, LIGHT);
      if (kit.light) kit.lathe(e, n, [[.095, 1.56], [.092, 3.68]], LIGHT, 5); else kit.lathe(e, n, [[.13, 1.56], [.13, 1.6], [.105, 1.65], [.095, 1.68], [.092, 3.68]], LIGHT, kit.light ? 6 : 14, .4);
      if (!kit.light) for (const q of [-.125, .125]) { const [a, b] = W.point(s + d + q, 0, .035); kit.lathe(a, b, [[.022, 1.56], [.022, 3.72]], LIGHT, 6); }
      leafCap(kit, e, n, 3.68, 4.0, .1, LIGHT, { ab: .3 });
      W.box(s + d - .13, s + d + .13, 4.0, 4.56, 0, .13, LIGHT);
    }
    // the scalloped hood: a pale band, a deep shadow and a lip over each light
    if (!kit.light) for (const d of [-.67, 0, .67]) { const c = s + d, h = .335, y = (x) => 4.2 + .17 * (1 - (x / h) ** 2), N = 8, strip = (a, za, b, zb, m) => { for (let i = 0; i < N; i++) { const x0 = -h + 2 * h * i / N, x1 = x0 + 2 * h / N; W.poly([[c + x0, y(x0) + a, za], [c + x1, y(x1) + a, za], [c + x1, y(x1) + b, zb], [c + x0, y(x0) + b, zb]], m); } }; strip(-.03, .05, .05, .07, LIGHT); strip(.05, .07, .05, 0, LIGHT); strip(.05, .012, .115, .012, DEEPDRAB); strip(.115, .0, .105, .15, DRAB); strip(.105, .15, .145, .16, LIGHT); strip(.145, .16, .15, .1, LIGHT); for (let i = 0; i < N; i++) { const x0 = -h + 2 * h * i / N, x1 = x0 + 2 * h / N; W.poly([[c + x0, y(x0) + .15, .1], [c + x1, y(x1) + .15, .1], [c + x1, 4.56, .1], [c + x0, 4.56, .1]], LIGHT); } }
    else W.box(s - .95, s + .95, 4.42, 4.56, 0, .11, LIGHT);
    // sill board on its brackets
    W.box(s - 1.3, s + 1.3, 1.29, 1.4, 0, .36, LIGHT); W.box(s - 1.24, s + 1.24, 1.2, 1.29, 0, .28, DRAB);
    for (const d of [-1.05, 1.05]) bracket(W, s + d, 1.2, .34, .24, .2, LIGHT);
    // the hood: a dentilled frieze and a flat projecting cornice
    W.box(s - 1.32, s + 1.32, 4.56, 4.62, 0, .2, DRAB);
    W.rect(s - 1.28, s + 1.28, 4.62, 4.96, .16, DEEPDRAB);
    W.rect(s - 1.28, s - 1.27, 4.62, 4.96, .16, DRAB);
    for (const e of [-1.28, 1.27]) W.box(s + e, s + e + .01, 4.62, 4.96, 0, .16, DRAB);
    kit.fine(() => { for (let i = 0; i < 13; i++) { const c = s - 1.2 + i * .2; bracket(W, c, 4.93, .24, .3, .075, LIGHT); } });
    W.moulding(s - 1.56, s + 1.56, [[4.95, 0], [4.95, .42], [5.0, .44], [5.04, .44], [5.08, .5], [5.13, .52], [5.16, 0]], DRAB);
  } };
}

/** The upper floor's pair of round-headed lights under joined hoods. */
function pair(kit, W, s, y, { w = .83, h = 2.65, gap = .2, shade = SHADE_UP, drawn = .5 } = {}) {
  const d = (w + gap) / 2, spring = y + h - w / 2;
  const ops = [-d, d].map((q) => ({ s: s + q, w, y, h, head: 'round', reveal: .1, jamb: LIGHT, sash: { frame: SASH } }));
  return { ops, dress() {
    for (const o of ops) { blind(W, o.s, o.w - .1, y + h * drawn, spring, -.115, shade); W.face(headOf(o.s, w - .1, spring), -.115, shade); if (kit.light) { W.hood(o, { m: STONE, w: .21, out: .18 }); continue; } archBand(W, o.s, w / 2, spring, w / 2, [[0, 0], [0, .05], [.025, .075], [.05, .04], [.2, .075], [.205, .17], [.225, .2], [.255, .205], [.28, .18], [.285, 0]], STONE, { lim: s }); }
    const [e, n] = W.point(s, 0, .03); twisted(kit, e, n, y, spring - .02, .07, STONE);
    W.box(s - .11, s + .11, spring - .02, spring + .1, 0, .12, STONE);
    for (const q of [-1, 1]) {                                         // a small carved corbel under each end of the hood
      const c = s + q * (d + w / 2 + .17); W.box(c - .165, c + .165, spring - .07, spring, 0, .22, STONE);
      if (kit.light) { W.box(c - .09, c + .09, spring - .3, spring - .07, 0, .12, STONE); continue; }
      const [e, n] = W.point(c, 0, .07); leafCap(kit, e, n, spring - .3, spring - .07, .07, STONE, { ab: .2 });
      kit.lathe(e, n, [[0, spring - .42], [.03, spring - .4], [.035, spring - .37], [.022, spring - .345], [.05, spring - .325], [.07, spring - .3]], STONE, 8);
    }
    W.box(s - d - w / 2 - .16, s + d + w / 2 + .16, y - .13, y - .02, 0, .2, STONE); W.box(s - d - w / 2 - .12, s + d + w / 2 + .12, y - .22, y - .13, 0, .13, STONE);
  } };
}
const headOf = (s, w, spring) => [[s - w / 2, spring], ...Array.from({ length: 9 }, (_, i) => { const a = Math.PI * i / 8; return [s + w / 2 * Math.cos(a), spring + w / 2 * Math.sin(a)]; })];

/** The flanks' narrower pairs, each over a sill on a small corbel. */
function narrow(kit, W, s, y, h, hooded = false) {
  // the glass stands almost flush with the wall, in a thin frame: Harper's artist shows both lights from far round the corner
  const ops = [-.42, .42].map((q) => ({ s: s + q, w: .62, y, h, head: 'round', reveal: .02, jamb: LIGHT, sash: { type: 'none' } }));
  return { ops, dress() {
    for (const o of ops) { W.poly([[o.s - o.w / 2, y], [o.s + o.w / 2, y], ...headOf(o.s, o.w, y + h - o.w / 2).slice(1)].map(([a, b]) => [a, b, -.02]), mat(SASH.c, F.sash), undefined, [o.s - o.w / 2, y, o.w, h]); W.hood(o, { m: LIGHT, w: .07, out: .04 }); }
    if (hooded) archBand(W, s, .78, y + h - .26, .48, kit.light ? [[0, .2], [.17, .2]] : [[0, 0], [0, .06], [.04, .1], [.1, .09], [.105, .2], [.17, .22], [.18, 0]], DRAB, { n: kit.light ? 5 : 14, foot: y + h - .5 });
    W.box(s - .88, s + .88, y - .13, y, 0, .16, STONE);
    if (kit.light) W.box(s - .2, s + .2, y - .36, y - .13, 0, .18, DRAB); else { const [e, n] = W.point(s, 0, 0); kit.lathe(e, n, [[.02, y - .42], [.1, y - .39], [.18, y - .31], [.235, y - .21], [.25, y - .13]], DRAB, kit.light ? 6 : 16, .6); }
  } };
}

function house(kit) {
  const ring = rect(S - DEEP, C - HW, S, C + HW), x = (v) => v - (C - HW);
  const front = kit.wall([[S, C - HW], [S, C + HW]]), north = kit.wall([[S, C + HW], [S - DEEP, C + HW]]);
  const back = kit.wall([[S - DEEP, C + HW], [S - DEEP, C - HW]]), south = kit.wall([[S - DEEP, C - HW], [S, C - HW]]);
  const cellar = (s) => ({ s, w: .85, y: -.02, h: .82, head: 'seg', rise: .07, reveal: .25, jamb: LIGHT, sash: { frame: LIGHT, lights: [1, 1] } });
  const mid = HW, B = 4.39;

  // front: three bays, the middle one the porch and its door
  const t = [triple(kit, front, mid - B + .09), triple(kit, front, mid + B + .09)];
  const p = [-B, 0, B].map((d, i) => pair(kit, front, mid + d, 5.92, { drawn: i === 1 ? .45 : .54 }));
  const door = { s: mid, w: 1.62, y: 1.2, h: 3.1, reveal: .34, jamb: LIGHT, sash: { type: 'none' } };
  front.skin({ y0: YARD - .3, y1: WATER }, BASE, [cellar(mid - B), cellar(mid + B)]);
  front.skin({ y0: WATER, y1: 9.55 }, WALL, [...t.flatMap((q) => q.ops), ...p.flatMap((q) => q.ops), door]);
  for (const q of [...t, ...p]) q.dress();
  // double doors with arched lights, a transom over
  front.rect(mid - .81, mid + .81, 1.2, 3.5, -.34, OAK); front.rect(mid - .78, mid + .78, 3.6, 4.27, -.34, M.glass);
  front.box(mid - .81, mid + .81, 3.5, 3.6, -.34, -.25, LIGHT); front.box(mid - .81, mid + .81, 1.14, 1.22, -.34, .1, STONE);
  for (const d of [-.39, .39]) {
    front.face([[mid + d - .24, 2.05], [mid + d + .24, 2.05], ...headOf(mid + d, .48, 3.05).slice(1)], -.325, M.glass);
    kit.fine(() => { front.box(mid + d - .3, mid + d + .3, 1.35, 1.82, -.34, -.315, OAK); front.hood({ s: mid + d, w: .48, y: 2.05, h: 1.24, head: 'round' }, { m: OAK, w: .05, out: .03 }, -.33); });
  }
  front.box(mid - .025, mid + .025, 1.22, 3.5, -.34, -.305, OAK);
  for (const d of [-.95, .95]) front.box(mid + d - .13, mid + d + .13, 1.14, 4.4, 0, .1, LIGHT);
  front.box(mid - 1.1, mid + 1.1, 4.3, 4.46, 0, .14, LIGHT);

  // flanks: two bays of narrow pairs
  const sides = (W, places, low = places) => {
    const up = places.map((s) => narrow(kit, W, s, 6.0, 2.45, true)), down = low.map((s) => narrow(kit, W, s, 1.6, 2.6));
    W.skin({ y0: YARD - .3, y1: WATER }, BASE, places.map(cellar));
    return { up, down };
  };
  const n = sides(north, [3.5, 10.4]);
  north.skin({ y0: WATER, y1: 9.55 }, FLANKS, [...n.up, ...n.down].flatMap((q) => q.ops));
  const so = sides(south, [3.2, 10.4], [11.9]);
  const porchDoor = { s: 8.3, w: 1.1, y: .95, h: 2.9, reveal: .25, jamb: LIGHT, sash: { type: 'door', frame: OAK, transom: .5 } };
  south.skin({ y0: WATER, y1: 9.55 }, FLANKS, [...[...so.up, ...so.down].flatMap((q) => q.ops), porchDoor]);
  for (const q of [...n.up, ...n.down, ...so.up, ...so.down]) q.dress();
  // the rear, which nothing shows: plain sashes and the hall's back door
  const plain = (s, y, h, w = 1) => ({ s, w, y, h, head: 'seg', reveal: .2, sill: { m: STONE }, hood: { m: STONE, w: .18 }, sash: { frame: SASH } });
  back.skin({ y0: YARD - .3, y1: WATER }, BASE, [cellar(3), cellar(11)]);
  back.skin({ y0: WATER, y1: 9.55 }, FLANKS, [plain(2.2, 1.6, 2.4), plain(4.6, 1.6, 2.4), plain(2.2, 6, 2.2), plain(4.6, 6, 2.2), plain(7.25, 4.6, 2.6), plain(9.9, 6, 2.2),
    { s: 7.25, w: 1.1, y: 1, h: 2.6, reveal: .25, sash: { type: 'door', frame: OAK } }]);
  for (let i = 0; i < 7; i++) kit.box(S - DEEP - .75 - i * .27, C, .28, 1.5, YARD, 1 - .19 * i - .19, FLAG);
  kit.box(S - DEEP - .3, C, .62, 1.7, YARD, 1, FLAG);

  // water table
  const all = kit.wall(ring, { closed: true });
  all.moulding(0, all.length, [[WATER - .02, 0], [WATER - .02, .05], [WATER + .05, .05], [WATER + .07, 0]], LIGHT);
  // frieze, panelled, between paired brackets; a deep flat eave
  for (const W of [front, north, back, south]) {
    W.rect(0, W.length, 9.55, 10.74, .05, DRAB);
    W.moulding(0, W.length, [[9.47, 0], [9.47, .1], [9.53, .13], [9.58, .1], [9.74, .1], [9.77, .14], [9.82, .05]], DRAB, { caps: false });
    const L = W.length, pairs = [.55, L * .342, L * .658, L - .55];
    for (const c of pairs) for (const d of [-.19, .19]) bracket(W, c + d, 10.72, 1.16, .86, .15, DRAB, kit.light);
    for (let i = 0; i < 3; i++) {
      const a = pairs[i] + .42, b = pairs[i + 1] - .42, w = (b - a) / 3;
      for (let k = 0; k < 3; k++) {
        const l = a + k * w + .07, r = l + w - .14;
        W.rect(l, r, 9.93, 10.38, .055, LIGHT);
        if (!kit.light) for (const [s0, s1, y0, y1] of [[l, r, 9.89, 9.94], [l, r, 10.37, 10.42], [l, l + .05, 9.94, 10.37], [r - .05, r, 9.94, 10.37]]) W.box(s0, s1, y0, y1, .05, .09, DEEPDRAB);
      }
    }
  }
  all.moulding(0, all.length, [[10.72, 0], [10.72, .95], [10.8, .97], [10.84, .97], [10.87, 1.01], [10.96, 1.01], [10.99, 1.05], [11.06, 1.05], [11.1, 1.1], [EAVE, 1.1]], DRAB, { caps: false });
  kit.fine(() => { for (const [y, z] of [[10.855, 1.012], [10.975, 1.052]]) all.moulding(0, all.length, [[y, z], [y + .015, z]], LIGHT, { caps: false }); });
  kit.slope(offsetRing(ring, 1.1), EAVE, 11.85, 5.6, ROOF, { top: ROOF });

  // chimneys on the side walls, as the Harper's drawing has them
  for (const v of [C - HW + .5, C + HW - .5]) {
    const u = S - 4.6;
    kit.box(u, v, 1.2, .68, 10.9, 13.2, FLANKS, { top: null });
    kit.box(u, v, 1.3, .78, 11.9, 12.05, FLANKS, { bottom: FLANKS });
    kit.box(u, v, 1.32, .8, 13.05, 13.17, DRAB, { bottom: DRAB }); kit.box(u, v, 1.44, .92, 13.17, 13.3, DRAB, { bottom: DRAB }); kit.box(u, v, 1.24, .72, 13.3, 13.42, DRAB, { top: M.dark });
    kit.fine(() => { for (const [d, w, z] of [[0, .36, .6], [90, .84, .34], [180, .36, .6], [270, .84, .34]]) kit.at(u, v, d, () => { const W = kit.wall([[z, -w / 2], [z, w / 2]]); W.rect(0, w, 12.18, 12.95, .004, mat('#b3a78e', F.carved)); W.hood({ s: w / 2, w: w - .1, y: 12.2, h: .7, head: 'seg', rise: .08 }, { m: FLANKS, w: .05, out: .02, legs: .6 }); }); });
  }
  belvedere(kit, S - 7, C);
}

function belvedere(kit, u, v) {
  const sq = (h) => rect(u - h, v - h, u + h, v + h);
  kit.slope(sq(2.2), 11.8, 12.95, .15, TIN); kit.prism(sq(2.1), 12.95, 13.02, TIN); kit.slope(sq(2.03), 13.02, 13.36, .18, TIN, { top: TIN });
  const body = sq(1.7);
  for (let i = 0; i < 4; i++) {
    const W = kit.wall([body[i], body[(i + 1) % 4]]), m = 1.7;
    const ops = [-1.0, -.335, .335, 1.0].map((d) => ({ s: m + d, w: .57, y: 13.42, h: 1.44, head: 'seg', rise: .1, reveal: .12, jamb: DRAB, sash: { frame: DEEPDRAB } }));
    W.skin({ y0: 13.3, y1: 15.5 }, DRAB, ops);
    for (const s of [.16, 2 * m - .16]) { W.box(s - .15, s + .15, 13.36, 15.02, 0, .05, DRAB); kit.fine(() => { for (const y of [13.5, 14.0, 14.5]) W.box(s - .09, s + .09, y, y + .38, .05, .07, DEEPDRAB); }); }
    W.box(0, 2 * m, 14.93, 15.0, 0, .06, DRAB);
    for (const d of [-1.56, -1.38, -.74, -.6, -.07, .07, .6, .74, 1.38, 1.56]) bracket(W, m + d, 15.33, kit.light ? .36 : .42, .6, .08, DRAB, kit.light);
  }
  const eave = kit.wall(body, { closed: true });
  eave.moulding(0, eave.length, [[15.33, 0], [15.33, .74], [15.4, .76], [15.44, .81], [15.52, .85], [15.57, .85]], DRAB, { caps: false });
  // a low roof sweeping up to the finial
  let r = sq(2.55), y = 15.57;
  for (const [up, inset] of [[.2, .85], [.2, .6], [.25, .5]]) { r = kit.slope(r, y, y + up, inset, DRAB); y += up; }
  kit.pyramid(r, y, y + .42, DRAB);
  kit.lathe(u, v, [[.34, 16.2], [.36, 16.3], [.28, 16.42], [.36, 16.62], [.36, 16.68], [.2, 16.76], [.2, 16.95], [.26, 17.02], [.17, 17.1], [.17, 17.25], [.22, 17.31], [.14, 17.38], [.14, 17.5], [.19, 17.56], [.08, 17.66], [.05, 18.3], [.09, 18.36], [.04, 18.45], [.13, 18.66], [.02, 18.78]], DRAB, 8);
}

/** The front porch: paired posts, a balustraded flat roof, eight stone steps. */
function porch(kit) {
  const D = 1.14, out = 2.3, half = 2.28, col = [-1.98, -1.44, 1.44, 1.98];
  kit.prism(rect(S, C - half, S + out, C + half), D - .17, D, STONE, { bottom: STONE });
  kit.prism(rect(S, C - half + .1, S + out - .12, C + half - .1), YARD - .3, D - .17, BASE, { top: null });
  // the way in to the servants' floor, under the deck on the south
  const side = kit.wall([[S, C - half + .1], [S + out - .12, C - half + .1]]);
  side.box(.85, 2.1, YARD, .78, 0, .02, VOID);
  for (let i = 0; i < 7; i++) { const u = S + out + .14 + i * .29, y = D - (i + 1) * .186; kit.box(u, C, .3, 3.24, YARD - .1, y - .05, RISER, { top: null }); kit.box(u + .015, C, .33, 3.3, y - .05, y, STONE, { bottom: STONE }); }
  const top = 4.42;
  for (const d of [-1.71, 1.71]) for (const u of [S + 1.97, S + .1]) { kit.box(u, C + d, .37, .2, D, D + .68, STONE); kit.box(u, C + d, .5, .2, D + .78, D + .865, STONE, { bottom: STONE }); }
  for (const d of col) { post(kit, S + 1.97, C + d, D, top, STONE); post(kit, S + .1, C + d, D, top, LIGHT); }
  // a pierced lintel, arched between the posts, and the eave brackets
  const rows = [[[S + 1.97, C - 2.0], [S + 1.97, C + 2.0]], [[S + .1, C - 1.98], [S + 1.97, C - 1.98]], [[S + 1.97, C + 1.98], [S + .1, C + 1.98]]];
  rows.forEach((path, k) => {
    const W = kit.wall(path), L = W.length;
    W.box(0, L, top + .22, top + .56, -.09, .09, DRAB, { back: true });
    const spans = k ? [[.2, L - .2]] : [[.16, .5], [.68, L - .68], [L - .5, L - .16]];
    for (const [a, b] of spans) {
      const w = b - a, n = kit.light ? 4 : 12, rise = Math.min(.5, w / 2);
      for (let i = 0; i < n; i++) {                                   // fretted spandrels hung under it
        const f = (q) => top + .23 - rise * Math.pow(Math.abs(2 * q - 1), 3) * .8, a0 = a + w * i / n, a1 = a + w * (i + 1) / n;
        W.poly([[a0, f(i / n), .03], [a1, f((i + 1) / n), .03], [a1, top + .24, .03], [a0, top + .24, .03]], DRAB);
        kit.fine(() => { if (w > 1) W.box((a0 + a1) / 2 - .03, (a0 + a1) / 2 + .03, f((i + .5) / n) - .07, f((i + .5) / n), -.02, .04, LIGHT); });
      }
    }
  });
  kit.flat(rect(S, C - 2.4, S + 2.35, C + 2.4), 4.97, DEEPDRAB, { down: true });
  const E = kit.wall([[S, C - 2.07], [S + 2.06, C - 2.07], [S + 2.06, C + 2.07], [S, C + 2.07]]), L = E.length;
  for (const d of [.5, 1.3, 1.95]) for (const s of [d, L - d]) bracket(E, s, 4.96, .36, .32, .1, DRAB);
  for (const v of col) bracket(E, 2.06 + 2.07 + v, 4.96, .36, .32, .1, DRAB);
  E.moulding(0, L, [[4.94, 0], [4.94, .36], [4.99, .38], [5.02, .41], [5.1, .44], [5.15, .45], [5.17, 0]], DRAB, { caps: false });
  E.moulding(0, L, [[4.975, .385], [5.0, .385]], LIGHT, { caps: false });
  kit.flat(rect(S, C - 2.1, S + 2.1, C + 2.1), 5.165, TIN);
  // the balcony
  const q = 2.0, D1 = 1.95, B = kit.wall([[S, C - q], [S + D1, C - q], [S + D1, C + q], [S, C + q]]), K = B.length;
  B.box(0, K, 5.17, 5.27, -.12, .06, STONE, { back: true }); B.box(0, K, 5.8, 5.9, -.14, .09, STONE, { back: true }); B.box(0, K, 5.74, 5.8, -.12, .05, DRAB, { back: true });
  const solid = (a, b) => B.box(a, b, 5.17, 5.76, -.12, .02, STONE, { back: true });
  const arched = (s, w) => { B.box(s - w / 2, s + w / 2, 5.27, 5.76, -.13, .05, STONE, { back: true }); kit.fine(() => { B.hood({ s, w: w * .46, y: 5.36, h: .32, head: 'round' }, { m: LIGHT, w: .045, out: .03, legs: .18 }, .05); B.box(s - .03, s + .03, 5.64, 5.74, .05, .09, LIGHT); }); };
  // the ends are solid, with a row of slots under the rail; an arched panel stands at each front corner
  for (const [a, b] of [[0, D1], [K - D1, K]]) { solid(a, b); kit.fine(() => { for (let i = 0; i < 9; i++) B.box(a + .2 + i * .17, a + .29 + i * .17, 5.62, 5.73, .02, .022, VOID); B.box(a + .2, b - .2, 5.38, 5.41, .02, .04, DRAB); }); }
  arched(D1 + .31, .62); arched(K - D1 - .31, .62);
  const mid = K / 2, balusters = (a, b) => { for (let n2 = Math.round((b - a) / (kit.light ? .34 : .17)), i = 0; i < n2; i++) { const [e, n] = B.point(a + (i + .5) * (b - a) / n2, 0, -.03); if (kit.light) kit.bar([e, n, 5.27], [e, n, 5.78], .05, STONE); else kit.lathe(e, n, [[.05, 5.27], [.03, 5.33], [.055, 5.45], [.028, 5.64], [.05, 5.76]], STONE, 7); } };
  B.box(mid - .13, mid + .13, 5.27, 5.76, -.13, .04, STONE, { back: true });
  balusters(D1 + .64, mid - .14); balusters(mid + .14, K - D1 - .64);
  // the leaning rain pipe south of the porch
  kit.bar([S + .4, C - 2.35, 4.93], [S + .14, C - 2.72, 4.55], .05, LIGHT, 7); kit.bar([S + .14, C - 2.72, 4.55], [S + .12, C - 3.0, 1.1], .05, LIGHT, 7); kit.bar([S + .12, C - 3.0, 1.1], [S + .14, C - 3.0, YARD], .05, LIGHT, 7);
}

/** The side porch on the south flank, over a lattice. */
function sidePorch(kit) {
  const v1 = C - HW, v0 = v1 - 2.85, u1 = -13.75, u0 = -17.7, D = .93, top = 4.2;
  kit.prism(rect(u0, v0, u1, v1), D - .16, D, STONE, { bottom: STONE });
  kit.box((u0 + u1) / 2, (v0 + v1) / 2, u1 - u0 - .5, v1 - v0 - .5, YARD, D - .16, M.dark, { top: null });
  const edge = kit.wall([[u0, v0], [u1, v0], [u1, v1]]);
  edge.box(0, edge.length, YARD - .05, YARD + .2, -.12, -.02, LIGHT); edge.rect(0, edge.length, YARD + .2, D - .16, -.115, VOID);
  edge.box(0, edge.length, D - .07, D, 0, .05, DRAB);
  const slats = (a, b) => {
    const y0 = YARD + .15, y1 = D - .17, h = y1 - y0;
    for (const s of [a, b - .1]) edge.box(s, s + .1, y0, y1, -.1, -.01, LIGHT);
    if (kit.light) { edge.rect(a, b, y0, y1, -.08, LIGHT); return; }
    for (let s = a - h; s < b; s += .19) {
      const s0 = Math.max(a, s), s1 = Math.min(b, s + h), w = .08;
      if (s1 - s0 > .1) edge.poly([[s0, y0 + (s0 - s), -.07], [s1, y0 + (s1 - s), -.07], [s1, Math.min(y1, y0 + (s1 - s) + w * 1.4), -.07], [s0, Math.min(y1, y0 + (s0 - s) + w * 1.4), -.07]], LIGHT);
    }
  };
  slats(0, u1 - u0); slats(u1 - u0 + .02, edge.length);
  const f = u1 - .22, posts = [v1 - .62, v1 - 1.0, v1 - 2.12, v1 - 2.5];
  for (const v of posts) { post(kit, f, v, D, top, STONE, { ped: .3 }); post(kit, u0 + .25, v, D, top, LIGHT, { ped: .3 }); }
  for (const u of [f - 1.2, f - 1.55]) post(kit, u, v0 + .24, D, top, STONE, { ped: .3 });
  // panelled parapets between the posts
  const para = (a, b) => { const W = kit.wall([a, b]); W.box(0, W.length, D + .06, D + .72, -.07, .07, STONE, { back: true }); W.box(0, W.length, D + .78, D + .87, -.15, .15, DRAB, { back: true }); W.box(0, W.length, D + .72, D + .78, -.08, .08, STONE, { back: true }); };
  para([f, v0 + .2], [f, v0 + .85]); para([f, v1 - 1.05], [f, v1]); para([u0 + .25, v0 + .2], [u0 + .25, v1]);
  // stairs down to the south
  for (let i = 0; i < 6; i++) kit.box(f - .75, v0 - .14 - i * .28, 1.4, .29, YARD, D - (i + 1) * .18, STONE);
  for (const u of [f - .02, f - 1.48]) { kit.bar([u, v0, D + .82], [u, v0 - 1.7, .5], .04, LIGHT); for (let i = 0; i < 6; i++) kit.bar([u, v0 - .1 - i * .28, D - (i + 1) * .18], [u, v0 - .1 - i * .28, D + .8 - i * .21], .022, LIGHT); kit.box(u, v0 - 1.72, .14, .14, YARD, .62, LIGHT); }
  const E = kit.wall([[u0 + .1, v1], [u0 + .1, v0 + .1], [u1 - .08, v0 + .1], [u1 - .08, v1]]);
  E.box(0, E.length, top, top + .5, -.3, 0, LIGHT, { back: true });
  E.cornice(0, E.length, top + .84, { h: .36, out: .34, m: LIGHT, dentils: .16 });
  kit.flat(rect(u0, v0, u1, v1), top + .01, DEEPDRAB, { down: true }); kit.flat(rect(u0 + .1, v0 + .1, u1 - .08, v1), top + .83, TIN);
}

/** The lower rear wing that shows past the side porch, and the coach house on the alley. */
function rear(kit) {
  const w = rect(-28, C - HW - 3.5, -20, C - HW), yE = 6.3;
  const plain = (s, y, h, wd = .9) => ({ s, w: wd, y, h, head: 'seg', reveal: .18, sill: { m: STONE }, hood: { m: STONE, w: .16 }, sash: { frame: SASH, lights: [1] } });
  const east = kit.wall([[-20, C - HW - 3.5], [-20, C - HW]]), south = kit.wall([w[0], w[1]]), west = kit.wall([w[3], w[0]]), nor = kit.wall([[-24, C - HW], [-28, C - HW]]);
  for (const W of [east, south, west, nor]) W.skin({ y0: YARD - .3, y1: WATER - .05 }, BASE);
  east.skin({ y0: WATER - .05, y1: yE }, WALL, [plain(1.1, 1.3, 1.8, .8), plain(1.75, 4.1, 1.5, .8)]);
  south.skin({ y0: WATER - .05, y1: yE }, FLANKS, [plain(1.6, 1.3, 1.9), plain(4, 1.3, 1.9), plain(6.4, 1.3, 1.9), plain(1.6, 4.1, 1.5), plain(4, 4.1, 1.5), plain(6.4, 4.1, 1.5)]);
  west.skin({ y0: WATER - .05, y1: yE }, FLANKS, [plain(1.75, 1.3, 1.9), plain(1.75, 4.1, 1.5)]);
  nor.skin({ y0: WATER - .05, y1: yE }, FLANKS, []);
  east.box(0, .32, WATER, yE, 0, .06, LIGHT); east.box(3.1, 3.5, WATER, yE, 0, .03, LIGHT);
  const all = kit.wall(w, { closed: true });
  all.cornice(0, all.length, yE + .22, { h: .4, out: .4, m: DRAB, brackets: .9 });
  kit.slope(offsetRing(w, .4), yE + .22, yE + .8, 2, ROOF, { top: ROOF });
  kit.box(-27.3, C - HW - 1.6, .6, .9, yE, yE + 2, RED, { top: M.dark });

  const c = rect(-52.3, -43.1, -44, -31.5), H = 6.9, q = (i) => kit.wall([c[i], c[(i + 1) % 4]]);
  const E = q(1), no = q(2), al = q(3), so = q(0);
  const loft = (s) => plain(s, 4.3, 1.5, .9);
  E.skin({ y0: YARD - .2, y1: H }, RED, [loft(1.6), loft(4.2), loft(7.4), loft(10), { s: 3.2, w: 3, y: YARD, h: 3.3, head: 'seg', rise: .3, reveal: .2, sash: { type: 'board', frame: mat('#5b4634', F.wood) } }, plain(7.4, 1.1, 1.5), { s: 10, w: 1.1, y: YARD, h: 2.6, reveal: .2, sash: { type: 'door', frame: OAK } }]);
  al.skin({ y0: YARD - .2, y1: H }, RED, [loft(2.4), loft(9.2), { s: 5.8, w: 3, y: YARD, h: 3.3, head: 'seg', rise: .3, reveal: .2, sash: { type: 'board', frame: mat('#5b4634', F.wood) } }]);
  no.skin({ y0: YARD - .2, y1: H }, RED, [loft(2.3), loft(5.8), plain(2.3, 1.1, 1.5), plain(5.8, 1.1, 1.5)]); so.skin({ y0: YARD - .2, y1: H }, RED);
  const cs = kit.wall(c, { closed: true }); cs.cornice(0, cs.length, H + .2, { h: .4, out: .3, m: DRAB, dentils: .25 });
  kit.slope(offsetRing(c, .28), H + .2, H + 1.1, 3, ROOF, { top: ROOF });
  kit.box(-48.1, -37.3, 1.3, 1.3, H + .9, H + 2, LIGHT, { top: null }); kit.pyramid(rect(-49, -38.2, -47.2, -36.4), H + 2, H + 2.8, ROOF);
}

/** Stone curb and iron pickets along a run of the lot line. */
function fence(kit, a, b, { curb = true, posts = true } = {}) {
  const W = kit.wall([a, b]), L = W.length, y = .2;
  if (curb) { W.box(0, L, YARD - .1, y, -.17, .17, STONE, { back: true }); }
  const step = kit.light ? 1.1 : .143, n = Math.max(1, Math.round(L / step)), r = .008, foot = curb ? y : .05;
  for (const [h, t] of [[1.055, .012], [.93, .008], [.33, .012]]) W.box(0, L, h - t, h + t, -t, t, IRON, { back: true });
  for (let i = 0; i < n; i++) {
    const s = (i + .5) * L / n;
    if (kit.light) { W.rect(s - .014, s + .014, foot, 1.25, 0, IRON); continue; }
    W.box(s - r, s + r, foot, 1.2, -r, r, IRON, { back: true });
    W.poly([[s - .022, 1.19, 0], [s + .022, 1.19, 0], [s, 1.27, 0]], IRON);
    // the row of rings under the top rail, and the scrolls along the foot
    const ring = (cy, q0, q1, from, to, k) => { for (let j = 0; j < k; j++) { const t0 = from + (to - from) * j / k, t1 = from + (to - from) * (j + 1) / k, c = s + L / n / 2; W.poly([[c + q0 * Math.cos(t0), cy + q0 * Math.sin(t0), 0], [c + q1 * Math.cos(t0), cy + q1 * Math.sin(t0), 0], [c + q1 * Math.cos(t1), cy + q1 * Math.sin(t1), 0], [c + q0 * Math.cos(t1), cy + q0 * Math.sin(t1), 0]], IRON); } };
    if (i < n - 1) { ring(.992, .035, .045, 0, 2 * Math.PI, 8); ring(.34, .045, .055, 0, Math.PI, 5); }
  }
  if (posts) for (const s of posts === true ? [0, L] : posts.map((k) => k * L)) { const [e, q] = W.point(s, 0, 0); kit.box(e, q, .07, .07, 0, 1.32, IRON); }
}

/** A slender openwork gate post of cast iron, with its urn. */
function gatePost(kit, e, n) {
  kit.box(e, n, .2, .2, 0, .07, IRON); kit.box(e, n, .15, .15, .07, .3, IRON); kit.box(e, n, .18, .18, .3, .34, IRON);
  const H = [[.06, .34], [.09, .46], [.085, .64], [.055, .8], [.042, .92], [.055, 1.06]];
  if (kit.light) kit.lathe(e, n, H, IRON, 5);
  else { for (const d of [45, 135, 225, 315]) kit.at(e, n, d, () => { for (let i = 0; i < 5; i++) kit.bar([H[i][0] * 1.3, 0, H[i][1]], [H[i + 1][0] * 1.3, 0, H[i + 1][1]], .011, IRON, 5); }); kit.bar([e, n, .34], [e, n, 1.06], .012, IRON, 6); for (const [r, y] of [[.05, .78], [.045, .92]]) kit.lathe(e, n, [[r, y - .012], [r + .01, y], [r, y + .012]], IRON, 8); }
  kit.lathe(e, n, [[.06, 1.05], [.085, 1.08], [.085, 1.11], [.035, 1.15], [.03, 1.24], [.045, 1.28], [.07, 1.33], [.092, 1.42], [.08, 1.45], [.035, 1.49], [.028, 1.54], [.045, 1.58], [.03, 1.64], [.006, 1.77]], IRON, kit.light ? 6 : 12);
  kit.bar([e - .05, n, .95], [e - .65, n, .05], .012, IRON);
}

function grounds(kit, open) {
  const south = -43.3, g0 = -23.37, g1 = -20.94, back = -43.9;
  fence(kit, [0, south], [0, g0 - .11], { posts: [0] }); fence(kit, [0, g1 + .11], [0, 0], { posts: [1] }); fence(kit, [0, 0], [back, 0]); fence(kit, [-31, south], [0, south], { posts: false });
  // board fences shut the yard from the alley and the neighbour's stable
  for (const [a, b] of [[[-52.3, south], [-31, south]], [[-52.3, -31.4], [-52.3, -.1]], [[-52.3, 0], [back, 0]]]) {
    const W = kit.wall([a, b]), n = Math.round(W.length / 2.4);
    W.box(0, W.length, YARD - .2, 1.45, -.03, 0, BOARDS, { back: true }); W.box(0, W.length, 1.45, 1.5, -.06, .03, BOARDS, { back: true });
    kit.fine(() => { for (let i = 0; i <= n; i++) W.box(Math.max(0, i * W.length / n - .06), Math.min(W.length, i * W.length / n + .06), YARD, 1.45, -.13, -.03, BOARDS, { back: true }); });
  }
  for (const v of [g0, g1]) gatePost(kit, 0, v);
  const mid = (g0 + g1) / 2;
  if (open) { fence(kit, [-1.03, g0 + .2], [0, g0 + .2], { curb: false, posts: false }); fence(kit, [-1.03, g1 - .2], [0, g1 - .2], { curb: false, posts: false }); }
  else { fence(kit, [0, g0 + .11], [0, g1 - .11], { curb: false, posts: false }); }
  // stone walks: from the gate to the steps, along the front, and away north to Jackson
  const ribbon = (line, w, lift) => {
    const L = offsetPath(line, w / 2), R = offsetPath(line, -w / 2);
    for (let i = 0; i < line.length - 1; i++) { const h0 = line[i][2] + lift, h1 = line[i + 1][2] + lift; kit.quad([...L[i], h0], [...L[i + 1], h1], [...R[i + 1], h1], [...R[i], h0], WALK); }
  };
  const Y = YARD;
  ribbon([[.17, mid, .0], [-1.2, mid + .05, -.08], [-2.6, -21.5, -.2], [-4.2, -19.9, Y], [-6.2, -18.1, Y], [-8.6, -16.4, Y], [-12, -14.3, Y], [-17, -11.2, Y], [-24, -6.2, Y], [-30, -2.2, Y], [-33.5, -.3, Y]], 1.15, .03);
  ribbon([[-1.6, -22.3, -.12], [-3.2, -23.3, Y], [-4.9, -24.4, Y], [-5.7, -25.1, Y]], 1.6, .035);
  ribbon([[-5.3, -23.4, Y], [-5.6, -26.5, Y], [-7.2, -29.4, Y], [-8.3, -32, Y], [-9.4, -34.8, Y], [-11.5, -37.2, Y], [-14, -37.9, Y], [-22, -38.3, Y], [-36, -38.3, Y], [-44, -39.5, Y]], 1.15, .03);
  // the grass runs up to the curb
  const lot = [[-.17, south + .1], [-.17, -.17], [back, -.17], [back, south + .1]], low = [[-3, south + .1], [-3, -3], [back, -3], [back, south + .1]];
  for (let i = 0; i < 2; i++) kit.quad([...low[i], Y], [...lot[i], -.04], [...lot[i + 1], -.04], [...low[i + 1], Y], LAWN);
  // the horse block with his name, and two hitching posts, at the curb
  kit.box(7.45, -21.3, .5, .92, 0, .49, STONE); kit.box(7.45, -21.93, .42, .3, 0, .23, STONE);
  const face = kit.wall([[7.7, -21.76], [7.7, -20.84]]); face.sign({ text: 'C.H. HARRISON', s: .46, y: .3, w: .78, h: .13, z: .004, color: '#7d7462' });
  for (const v of [-24.62, -17.96]) { kit.slope(rect(7.47, v - .12, 7.71, v + .12), 0, 1.15, .02, STONE); kit.slope(rect(7.49, v - .1, 7.69, v + .1), 1.15, 1.27, .045, STONE); kit.slope(rect(7.535, v - .055, 7.645, v + .055), 1.27, 1.32, .05, STONE, { top: STONE }); }
}
function offsetPath(line, d) {
  return line.map((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] - (b[1] - a[1]) / l * d, p[1] + (b[0] - a[0]) / l * d]; });
}

export function draw(kit, place) {
  house(kit); porch(kit); sidePorch(kit); rear(kit); grounds(kit, !!place?.gate_open);
}
