// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * vienna-cafe-1893.js — the Vienna Café of Koenig and Griesser, before the Ferris Wheel (T-4953).
 *
 * Official Views plate 105 gives the west front square on: a broad gable over three bays, with a
 * pierced panel band, painted names and a small boarded peak; awnings over an open gallery with a
 * clapboard front; a dark draped portal under a white board; short flights climbing to the gallery
 * from either side behind slanted white parapets; lower wings; an eight-sided lantern tower at the
 * corner. Plate 91 shows the long roof, the corner towers and the small end gable from the
 * south-west, and the south end's two open galleries, linen awnings and railed terrace. Heights are the mean of the two fitted cameras, which differ by about a metre.
 * The east side, the rooms, the tread sizes and every colour are ours.
 */
import { facadeKit } from './facade-frame-1893.js';
import { lettering } from './fair-signs-1893.js';
import { roofFlag } from './roof-cloth-1893.js';

const TIMBER = '#5b4331', BOARD = '#9a8260', FRET = '#b79a70', CREAM = '#e9dbbb', LINEN = '#e2d4b4';
const SHADE = '#2f2622', GLASS = '#3d484c', ROOF = '#5b5148', ROOF2 = '#50473f', LEAF = '#4b5a38';
export const CAFE = { land: 1.95, front: 1.1, gallery: 3.32, back: 5.8, floor: 5.04, count: 28, run: .2375,
  eave: 10.6, ridge: 14.75, gable: 9.1, post: 7.5, mid: 2.5, apex: 15.5, tower: 2.3, inset: 2.85 };

export function viennaCafe(record, datum, bottom, api) {
  const part = record.parts[0], { light, walkEdges, decks, vertex } = api, kit = facadeKit(api, datum), low = bottom - datum;
  const { land, front, gallery, back, floor, count, run, eave, ridge, gable, post, mid, apex, tower, inset } = CAFE;
  const [A, B, C, D] = part.pts, f = kit.frame(A, B), W = f.len, h = W / 2, depth = Math.hypot(D[0] - A[0], D[1] - A[1]);
  const xy = (x, z) => f.P(h + x, -z), rise = floor / count, foot = land + run * count, sides = [-1, 1];
  const block = (l, r, z, b, lo, hi, t, under = true) => f.block(h + l, h + r, -b, -z, lo, hi, t, under);
  const box = (l, r, z, b, lo, hi, t) => { f.box(h + l, h + r, -b, -z, lo, hi, t); f.down(h + l, h + r, lo, -b, -z, t); };
  const panel = (l, r, z, lo, hi, t) => f.panel(h + l, h + r, lo, hi, t, -z);
  const face = (t, ...p) => f.face(t, ...p.map(([x, y, z]) => [h + x, y, -z]));
  const sided = (s, t, ...p) => face(t, ...(s < 0 ? p.reverse() : p));
  const span = (a, b) => [Math.min(a, b), Math.max(a, b)];
  const bar = (x, y, u, v, z, w, t, d = .07) => {
    const k = w * .5 / Math.hypot(v - y, u - x), dx = k * (v - y), dy = k * (x - u);
    const P = [[x + dx, y + dy], [u + dx, v + dy], [u - dx, v - dy], [x - dx, y - dy]];
    const turn = P.reduce((s, p, i) => s + p[0] * P[(i + 1) % 4][1] - P[(i + 1) % 4][0] * p[1], 0);
    if (turn < 0) P.reverse();
    face(t, ...P.map(([a, b]) => [a, b, z]));
    if (!light) P.forEach((p, i) => { const q = P[(i + 1) % 4]; face(t, [p[0], p[1], z + d], [q[0], q[1], z + d], [q[0], q[1], z], [p[0], p[1], z]); });
  };
  const wall = (...points) => walkEdges?.(part, points.map(([x, z]) => xy(x, z)));
  const deck = (id, l, r, z, b, y) => decks?.push({ id: record.id + ':' + id, kind: 'step', pts: [xy(l, z), xy(r, z), xy(r, b), xy(l, b)], y: datum + y });
  const ends = h - inset * 2 + .25;      // the gallery stops at the towers

  // ---- where a visitor can stand
  deck('landing', -land, land, front, gallery, floor);
  deck('gallery', -ends, ends, gallery, back, floor);
  wall([-foot, front], [foot, front]);
  wall([-h, gallery], [-h, depth], [h, depth], [h, gallery]);
  wall([-ends, gallery], [-ends, back], [ends, back], [ends, gallery]);
  for (const s of sides) {
    wall([s * land, gallery], [s * ends, gallery]); wall([s * ends, gallery], [s * h, gallery]);
    for (let i = 0; i < count; i++) {
      const [l, r] = span(s * (foot - i * run), s * (foot - (i + 1) * run)), y = (i + 1) * rise;
      deck(`flight:${s}:${i}`, l, r, front, gallery, y);
      block(l, r, front + .04, gallery - .02, Math.max(low, y - rise * 2.2), y, TIMBER, false);
    }
  }
  // ---- the landing over the portal, draped, with the white board of plate 105 on its front
  f.wall(h - land, h + land, low, floor, TIMBER, -front, { x: h, w: 1.62, y0: .04, y1: 3.95, fill: SHADE, rec: 2.1 });
  f.left(h - land, -gallery, -front, low, floor, TIMBER); f.right(h + land, -gallery, -front, low, floor, TIMBER);
  f.up(h - land, h + land, floor, -gallery, -front, TIMBER);
  for (const s of sides) { block(...span(s * 1.62, s * 1.95), front - .12, front + .02, 0, 3.95, BOARD); block(...span(s * 1.56, s * 2.01), front - .18, front + .02, 0, .5, TIMBER); }
  block(-2.02, 2.02, front - .16, front + .02, 3.95, 4.2, BOARD); block(-2.06, 2.06, front - .2, front + .02, floor - .12, floor, TIMBER);
  box(-2.05, 2.05, front - .12, front + .04, floor, floor + 1.02, CREAM);
  panel(-1.9, 1.9, front - .128, floor + .12, floor + .9, LINEN);
  // a festoon of cloth: `drop` at its middle, and short tails
  const swag = (l, r, z, top, drop, t, n = light ? 6 : 14, w = .2) => {
    const y = (k) => top - drop * Math.sin(Math.PI * k / n);
    for (let k = 0; k < n; k++) { const a = l + (r - l) * k / n, b = l + (r - l) * (k + 1) / n; face(t, [a, y(k) - w, z], [b, y(k + 1) - w, z], [b, y(k + 1), z], [a, y(k), z]); }
  };
  { // the portal's drapery is drawn up into a low arch
    const n = light ? 8 : 20, x = (k) => -1.62 + 3.24 * k / n, y = (k) => 3.1 + .62 * Math.sin(Math.PI * k / n);
    for (let k = 0; k < n; k++) face(CREAM, [x(k), y(k), front + .04], [x(k + 1), y(k + 1), front + .04], [x(k + 1), 3.95, front + .04], [x(k), 3.95, front + .04]);
    for (const s of sides) face(CREAM, ...(s < 0 ? [[-1.62, 1.9, front + .05], [-1.4, 2.1, front + .05], [-1.2, 3.5, front + .05], [-1.62, 3.5, front + .05]] : [[1.4, 2.1, front + .05], [1.62, 1.9, front + .05], [1.62, 3.5, front + .05], [1.2, 3.5, front + .05]]));
  }
  // ---- the flights: slanted white parapets over a boarded front with a counter and its awning
  for (const s of sides) {
    const at = (x) => rise * (foot - x) / run;        // the nosing line, x from the middle
    for (const z of [front, gallery - .06]) {
      const a = foot + .1, b = 4.35, q = [[s * a, at(a) + .3, z], [s * b, at(b) + .3, z], [s * b, at(b) + 1.12, z], [s * a, at(a) + 1.12, z]];
      sided(-s, CREAM, ...q); sided(s, CREAM, ...q.map(([x, y]) => [x, y, z + .06]));
      const c = land, r = [[s * b, at(b) + .9, z], [s * c, floor + .9, z], [s * c, floor + 1.02, z], [s * b, at(b) + 1.02, z]];
      sided(-s, TIMBER, ...r); sided(s, TIMBER, ...r.map(([x, y]) => [x, y, z + .06]));
      sided(-s, TIMBER, [s * a, at(a) + 1.12, z], [s * b, at(b) + 1.12, z], [s * b, at(b) + 1.12, z + .06], [s * a, at(a) + 1.12, z + .06]);
      for (let k = 0; k < (light ? 4 : 11); k++) { const x = land + .1 + k * (4.2 - land) / (light ? 3 : 10); panel(s * x - .03, s * x + .03, z, at(x), at(x) + .95, TIMBER); }
    }
    sided(-s, BOARD, [s * foot, low, front + .03], [s * land, low, front + .03], [s * land, floor, front + .03], [s * foot, .02, front + .03]);
    sided(s, BOARD, [s * foot, low, gallery - .03], [s * land, low, gallery - .03], [s * land, floor, gallery - .03], [s * foot, .02, gallery - .03]);
    const [l, r] = span(s * 2.35, s * 5.5);
    panel(l, r, front + .01, 1.12, 2.75, SHADE); block(l - .06, r + .06, front - .32, front + .02, .98, 1.1, TIMBER);
    for (let k = 0; k <= 3; k++) { const x = l + (r - l) * k / 3; block(x - .05, x + .05, front - .03, front + .02, 0, 2.75, TIMBER); }
    if (!light) for (let k = 0; k < 3; k++) { const x = l + (r - l) * (k + .5) / 3; panel(x - .38, x + .38, front - .005, .16, .86, FRET); }
    awning(l - .05, r + .05, front - .85, front, 2.95, .8, CREAM);
    box(...span(s * (foot + .02), s * (foot + .22)), front - .1, front + .1, 0, 1.5, TIMBER); box(...span(s * (foot + .02), s * (foot + .22)), gallery - .2, gallery, 0, 1.5, TIMBER);
  }
  // ---- the ground storey under the gallery: posts, dark openings and looped garlands
  const posts = [0, mid, post, 11.1, ends].flatMap((x) => x ? [-x, x] : []).sort((a, b) => a - b);
  for (let i = 1; i < posts.length; i++) {
    const l = posts[i - 1] + .17, r = posts[i] - .17; if (r < l) continue;
    f.wall(h + l - .17, h + r + .17, low, floor - .5, BOARD, -gallery, { x: h + (l + r) / 2, w: (r - l) / 2 - .05, y0: .55, y1: 4, fill: SHADE, rec: .9 });
    if (Math.abs(l + r) > 2 * post) swag(l, r, gallery - .14, 4.1, .55, CREAM);
  }
  block(-ends, ends, gallery - .12, back, floor - .5, floor, TIMBER, false);
  block(-ends, ends, gallery - .2, gallery, floor - .62, floor - .5, FRET); block(-ends, ends, gallery - .2, gallery, floor - .1, floor, FRET);
  for (const s of sides) { // the clapboard gallery front, and the plants along it
    const [l, r] = span(s * land, s * ends);
    for (let k = 0, n = light ? 1 : 6; k < n; k++) panel(l, r, gallery - .1 - .012 * (n - k), floor + k * .9 / n, floor + (k + 1) * .9 / n, BOARD);
    panel(r, l, gallery - .02, floor, floor + .92, BOARD); block(l, r, gallery - .2, gallery + .02, floor + .9, floor + 1.02, TIMBER);
    if (!light) for (let x = land + 1; x < ends - .4; x += 1.15) kit.turned(xy(s * x, gallery - .08), [[floor + 1.02, .1], [floor + 1.24, .15], [floor + 1.24, .2], [floor + 1.42, .3], [floor + 1.62, .2], [floor + 1.75, .02]], 8, LEAF);
  }
  // ---- the upper storey: a glazed room set back behind the gallery
  block(-ends, ends, back, depth - .3, floor, eave - .1, BOARD, false);
  for (const s of sides) { // and the body below it, down to the ground at the ends and the rear
    const x = s * (h - .25), [p, q] = [[x, gallery + 1.6], [x, depth - .3]].map(([a, z]) => xy(a, z)), g = kit.frame(...(s > 0 ? [p, q] : [q, p])), n = 5, w = g.len / n;
    for (let k = 0; k < n; k++) {
      const c = (k + .5) * w;
      g.wall(k * w, (k + 1) * w, low, floor, BOARD, 0, { x: c, w: .68, y0: 1, y1: 3.4, fill: s > 0 ? SHADE : 'glass', rec: .16, jamb: CREAM });
      g.wall(k * w, (k + 1) * w, floor, eave, BOARD, 0, { x: c, w: .68, y0: 6.1, y1: 8.5, fill: s > 0 ? SHADE : 'glass', rec: .16, jamb: CREAM });
      if (!light) for (const y of [1, 6.1]) { g.block(c - .8, c + .8, 0, .09, y - .12, y, CREAM, true); g.block(c - .8, c + .8, 0, .09, y + 2.4, y + 2.54, CREAM, true); for (const t of [-.8, .68]) g.block(c + t, c + t + .12, 0, .05, y, y + 2.4, CREAM); }
      g.block(k * w - .09, k * w + .09, 0, .08, low, eave, TIMBER);
    }
    for (const y of [.7, floor, eave - .5]) g.block(0, g.len, 0, .1, y - .16, y, TIMBER, true);
    const side = span(s * ends, x); // the returns between the gallery's end and the end wall
    block(...side, back, depth - .3, floor, eave - .1, BOARD, false); f.up(h + side[0], h + side[1], floor, -depth + .3, -gallery - 1.6, TIMBER);
  }
  { // the rear
    const g = kit.frame(xy(h - .25, depth - .3), xy(-h + .25, depth - .3)), n = 12, w = g.len / n;
    for (let k = 0; k < n; k++) for (const [a, b, y] of [[low, floor, 1], [floor, eave, 6.1]]) {
      const c = (k + .5) * w;
      g.wall(k * w, (k + 1) * w, a, b, BOARD, 0, { x: c, w: .7, y0: y, y1: y + 2.3, fill: 'glass', rec: .16, jamb: CREAM });
      if (!light) { g.block(c - .82, c + .82, 0, .09, y + 2.3, y + 2.44, CREAM, true); g.block(c - .82, c + .82, 0, .09, y - .12, y, CREAM, true); }
    }
    for (const y of [.7, floor, eave - .5]) g.block(0, g.len, 0, .1, y - .16, y, TIMBER, true);
  }
  const bays = Math.round(2 * ends / 2.5), bw = 2 * ends / bays;
  for (let k = 0; k < bays; k++) {
    const l = -ends + k * bw;
    panel(l + .2, l + bw - .2, back - .03, floor + .05, floor + 3, SHADE); panel(l + .3, l + bw - .3, back - .05, floor + .8, floor + 2.9, GLASS);
    if (!light) { block(l + bw / 2 - .04, l + bw / 2 + .04, back - .09, back - .04, floor + .05, floor + 3, TIMBER); block(l + .2, l + bw - .2, back - .08, back - .04, floor + 2.2, floor + 2.28, TIMBER); }
  }
  for (const x of posts) {
    const z = Math.abs(x) <= post ? gallery - .18 : gallery, u = Math.min(h - .2, Math.abs(x)) * Math.sign(x);
    box(u - .13, u + .13, z - .02, z + .24, floor, eave, TIMBER);
    if (!light) for (const s of sides) bar(u + s * .1, 9.1, u + s * .85, 9.95, z + .05, .12, TIMBER);
  }
  // ---- awnings on the gallery, striped and scalloped
  function awning(l, r, z, b, top, drop, t) {
    const y = top - drop, n = light ? 1 : Math.round((r - l) / .34), w = (r - l) / n;
    for (let i = 0; i < n; i++) {
      const a = l + i * w, c = light ? t : i % 2 ? '#c9b48d' : CREAM;
      face(c, [a, y, z], [a + w, y, z], [a + w, top, b], [a, top, b]); face(c, [a + w, y - .01, z], [a, y - .01, z], [a, top - .01, b], [a + w, top - .01, b]);
      if (light) panel(a, a + w, z, y - .24, y, t); else face(c, [a, y - .14, z], [a + .25 * w, y - .28, z], [a + .75 * w, y - .28, z], [a + w, y - .14, z], [a + w, y, z], [a, y, z]);
    }
  }
  for (const [l, r] of [[-post, -mid], [-mid, mid], [mid, post]]) awning(l + .06, r - .06, gallery - 2.1, gallery - .22, 9.9, 2, LINEN);
  for (const s of sides) awning(...span(s * (post + .2), s * (ends - .1)), gallery - 1.5, gallery - .05, 9.1, 1.65, LINEN);
  { // ---- the south end: two open galleries under a railed roof terrace, with awnings (plate 91)
    const reach = 2.1, g = kit.frame(xy(h + reach - .1, gallery + .2), xy(h + reach - .1, depth - .2)), L = g.len, n = 7, w = L / n, deckY = eave;
    g.block(-.1, L + .1, -reach, .1, floor - .3, floor, TIMBER, true);
    g.up(-.2, L + .2, deckY, -reach - .2, 0, ROOF2); g.down(-.2, L + .2, deckY - .3, -reach - .2, 0, TIMBER);
    for (const [a, b, c, d] of [[[-1.1, 10.05, 1.1], [L + 1.1, 10.05, 1.1], [L + .2, deckY + .02, 0], [-.2, deckY + .02, 0]]]) { g.face(ROOF, a, b, c, d); g.face(TIMBER, [b[0], b[1] - .05, b[2]], [a[0], a[1] - .05, a[2]], [d[0], d[1] - .08, d[2]], [c[0], c[1] - .08, c[2]]); }
    for (const [x, o] of [[-.2, -1.1], [L + .2, L + 1.1]]) { const q = [[x, deckY + .02, 0], [x, deckY + .02, -reach - .2], [o, 10.05, -reach - .2], [o, 10.05, 1.1]]; if (x < 0) q.reverse(); g.face(ROOF, ...q); g.face(TIMBER, ...q.reverse().map(([a, y, z]) => [a, y - .05, z])); }
    g.panel(-1.1, L + 1.1, 9.85, 10.05, TIMBER, 1.1);
    for (let k = 0; k <= n; k++) {
      const x = k * w;
      g.box(x - .1, x + .1, -.2, 0, low, deckY - .3, TIMBER);
      kit.turned(g.P(x, -.1), [[deckY, .07], [deckY + 1.12, .07], [deckY + 1.14, .11], [deckY + 1.2, .05], [deckY + 1.28, .1], [deckY + 1.38, .07], [deckY + 1.42, 0]], light ? 4 : 8, TIMBER);
    }
    for (const y of [.3, .62, .98]) g.box(0, L, -.14, -.06, deckY + y, deckY + y + .07, TIMBER);
    for (const x of [0, L]) for (const y of [.3, .62, .98]) g.box(x - .04, x + .04, -reach, -.1, deckY + y, deckY + y + .07, TIMBER);
    const boards = light ? 1 : 6;                          // the clapboard front of the upper gallery
    for (let k = 0; k < boards; k++) g.panel(0, L, floor + k * .96 / boards, floor + (k + 1) * .96 / boards, BOARD, .012 * (boards - k));
    g.panel(L, 0, floor, floor + .96, BOARD, -.04); g.box(-.05, L + .05, -.12, .16, floor + .96, floor + 1.06, TIMBER);
    g.panel(0, L, 9.3, deckY - .3, TIMBER, -.05); g.panel(L, 0, 9.3, deckY - .3, TIMBER, -.07);
    if (!light) for (let x = .17; x < L; x += .34) g.face(FRET, [x - .11, 9.12, -.03], [x + .11, 9.12, -.03], [x + .15, 9.3, -.03], [x - .15, 9.3, -.03]);
    // linen awnings on the upper gallery, and lower ones over the west half of the ground storey
    const shade = (a, b, hi, lo, out) => {
      const m = light ? 1 : 9, v = (b - a) / m;
      for (let j = 0; j < m; j++) {
        const x = a + j * v, t = j % 2 ? LINEN : CREAM;
        g.face(t, [x, lo, out], [x + v, lo, out], [x + v, hi, .02], [x, hi, .02]); g.face(t, [x + v, lo - .01, out], [x, lo - .01, out], [x, hi - .01, .02], [x + v, hi - .01, .02]);
        if (!light) g.face(t, [x, lo - .12, out], [x + v * .25, lo - .24, out], [x + v * .75, lo - .24, out], [x + v, lo - .12, out], [x + v, lo, out], [x, lo, out]);
      }
    };
    for (let k = 1; k < n; k++) shade(k * w + .12, (k + 1) * w - .12, 8.3, 6.45, 1.25);
    for (let k = 2; k < 5; k++) shade(k * w + .12, (k + 1) * w - .12, 4.6, 3.3, 1.05);
  }
  // ---- the long roof, with a small gable at each end between the towers
  const rz = (gallery - 1 + depth) / 2, ez = gallery - 1;
  face(ROOF, [-h, eave, ez], [h, eave, ez], [h - 1.4, ridge, rz], [-h + 1.4, ridge, rz]);
  face(ROOF, [h, eave, depth], [-h, eave, depth], [-h + 1.4, ridge, rz], [h - 1.4, ridge, rz]);
  block(-h, h, ez, ez + .12, eave - .28, eave, TIMBER); f.down(h - h, h + h, eave - .02, -depth, -ez, TIMBER); f.panel(h + h, h - h, eave - .28, eave, TIMBER, -depth);
  if (!light) for (let x = -h + .17; x < h; x += .34) face(FRET, [x - .11, eave - .4, ez - .01], [x + .11, eave - .4, ez - .01], [x + .15, eave - .26, ez - .01], [x - .15, eave - .26, ez - .01]);
  for (const s of sides) {
    const e = s * h, i = s * (h - 1.4);
    sided(s, ROOF, [e, eave, ez], [e, eave, depth], [i, ridge, rz]);
    sided(s, BOARD, [e - s * .02, eave + .1, rz - 3.3], [e - s * .02, eave + .1, rz + 3.3], [e - s * .02, eave + 2.9, rz]);
    sided(s, ROOF2, [e, eave, rz - 3.6], [e, eave + 3.05, rz], [s * (h - 1.3), eave + 3.05, rz], [s * (h - .1), eave, rz - 3.6]);
    sided(-s, ROOF2, [e, eave, rz + 3.6], [e, eave + 3.05, rz], [s * (h - 1.3), eave + 3.05, rz], [s * (h - .1), eave, rz + 3.6]);
    if (!light) for (let k = -6; k <= 6; k++) { const z = rz + k * .45, g = kit.frame(...[xy(e, z - .04), xy(e, z + .04)][s > 0 ? 'slice' : 'reverse']()); g.panel(0, g.len, eave + .1, eave + 2.9 - Math.abs(k) * .4, TIMBER, .0); }
  }
  // ---- the front gable
  const gz = gallery - .36, slope = (apex - eave) / gable, top = (x) => apex - slope * Math.abs(x), kz = rz;
  for (const s of sides) {
    const over = gz - 1.05;
    sided(s, ROOF, [s * gable, eave, over], [s * gable, eave, ez], [0, ridge, kz], [0, apex, kz], [0, apex, over]);
    sided(-s, TIMBER, [s * gable, eave - .05, over], [s * gable, eave - .05, ez], [0, apex - .05, kz], [0, apex - .05, over]);
    bar(0, apex - .14, s * gable, eave - .14, over - .03, .34, FRET, .05);
    if (!light) for (let k = 0; k < 42; k++) { const x = s * (k + .5) * gable / 42, y = top(x) - .28; face(TIMBER, [x - .08, y - .2, over - .02], [x + .08, y - .2, over - .02], [x + .1, y, over - .02], [x - .1, y, over - .02]); }
    for (const x of [post, mid]) box(s * x - .1, s * x + .1, over + .1, gallery, eave - .3, eave - .1, TIMBER);
  }
  // the field behind the barge boards: a pierced band, framed fretwork, the names, the boarded peak
  const peak = 13.55, px = (apex - peak) / slope, lid = eave + .32;
  face(BOARD, [-gable + .2, eave, gz], [gable - .2, eave, gz], [0, apex - .12, gz]);
  box(-gable + .5, gable - .5, gz - .12, gz + .1, eave - .7, eave - .55, TIMBER); panel(-post - .2, post + .2, gz - .02, eave - .55, lid, FRET);
  block(-gable + .6, gable - .6, gz - .1, gz, lid, lid + .14, TIMBER);
  face(FRET, [-px, peak, gz - .5], [px, peak, gz - .5], [0, apex - .2, gz - .5]); block(-px - .1, px + .1, gz - .6, gz, peak - .36, peak, TIMBER);
  for (const s of sides) {
    const n = light ? 8 : 18; for (let k = 0; k < n; k++) { const q = (j, r) => [s * .48 + r * Math.cos(2 * Math.PI * j / n), peak + .5 + r * Math.sin(2 * Math.PI * j / n), gz - .52]; face(k % 2 ? CREAM : LINEN, [s * .48, peak + .5, gz - .56], q(k, .24), q(k + 1, .24)); }
    block(...span(s * 2.38, s * 2.56), gz - .12, gz, lid, 13.2, TIMBER);
    // squares of fretwork, smaller toward the eaves
    for (const [x, y, w, t] of [[3.15, lid + .2, .48, 1.5], [4.3, lid + .2, .42, 1.05], [5.35, lid + .2, .38, .6]]) {
      panel(s * x - w, s * x + w, gz - .02, y, y + t, TIMBER);
      panel(s * x - w + .09, s * x + w - .09, gz - .03, y + .09, y + t - .09, FRET);
      if (light) continue;
      bar(s * x - w + .1, y + .1, s * x + w - .1, y + t - .1, gz - .05, .08, TIMBER, .02); bar(s * x - w + .1, y + t - .1, s * x + w - .1, y + .1, gz - .05, .08, TIMBER, .02);
      panel(s * x - .13, s * x + .13, gz - .06, y + t / 2 - .13, y + t / 2 + .13, TIMBER);
    }
    if (!light) for (let k = 0; k < 11; k++) { const x = s * (2.85 + k * .42); bar(x - .17, eave - .42, x + .17, eave + .2, gz - .04, .06, TIMBER, .02); bar(x - .17, eave + .2, x + .17, eave - .42, gz - .04, .06, TIMBER, .02); }
  }
  for (let i = -2; i <= 2; i++) { // five oval holes
    const n = light ? 8 : 16, p = (k, r) => [i * .92 + .33 * r * Math.cos(2 * Math.PI * k / n), eave - .12 + .19 * r * Math.sin(2 * Math.PI * k / n), gz - .035 * r];
    for (let k = 0; k < n; k++) { face(SHADE, [i * .92, eave - .12, gz - .04], p(k, 1), p(k + 1, 1)); if (!light) { const q = (j) => { const a = p(j, 1.2); return a; }; face(TIMBER, p(k, 1), q(k), q(k + 1), p(k + 1, 1)); } }
  }
  panel(-2.36, 2.36, gz - .03, lid + .14, peak - .36, LINEN);
  const arc = (t, ...p) => face(t, ...p.map(([x, y, z]) => [x, y - .05 * x * x, z]));
  lettering(arc, 'VIENNA CAFE', 0, 12.4, gz - .06, 3.5, .5, TIMBER, 'roman');
  lettering(face, 'KOENIG & GRIESSER', 0, 11.35, gz - .06, 4.3, .55, TIMBER, 'roman');
  // the carved crest on the peak
  for (let k = 0; k < (light ? 3 : 7); k++) { const a = Math.PI * (k + .5) / (light ? 3 : 7), r = .8; face(FRET, [Math.cos(a) * .12 - .1, apex - .1, gz - 1.1], [Math.cos(a) * .12 + .1, apex - .1, gz - 1.1], [Math.cos(a) * r * .62 + .1, apex + Math.sin(a) * r, gz - 1.1], [Math.cos(a) * r * .62 - .1, apex + Math.sin(a) * r, gz - 1.1]); face(FRET, [Math.cos(a) * .12 + .1, apex - .1, gz - 1.06], [Math.cos(a) * .12 - .1, apex - .1, gz - 1.06], [Math.cos(a) * r * .62 - .1, apex + Math.sin(a) * r, gz - 1.06], [Math.cos(a) * r * .62 + .1, apex + Math.sin(a) * r, gz - 1.06]); }

  // ---- the corner towers, from the ground to an eight-sided lantern
  for (const s of sides) for (const rear of [false, true]) {
    const c = [s * (h - inset), rear ? depth - inset : gallery + inset - .5], at = (k, r) => xy(c[0] + r * Math.cos((k + .5) * Math.PI / 4), c[1] + r * Math.sin((k + .5) * Math.PI / 4));
    for (let k = 0; k < 8; k++) {
      const g = kit.frame(at(k, tower), at(k + 1, tower)), L = g.len;
      if (!rear) {
        g.wall(0, L, low, floor - .5, BOARD, 0, { x: L / 2, w: L / 2 - .16, y0: .6, y1: 3.9, fill: SHADE, rec: .3 });
        g.wall(0, L, floor + .95, eave, BOARD, 0, { x: L / 2, w: L / 2 - .16, y0: floor + 1.05, y1: 9.3, fill: SHADE, rec: .3 });
        g.panel(0, L, floor - .5, floor + .95, BOARD); g.block(0, L, 0, .1, floor - .12, floor, TIMBER, true); g.block(0, L, 0, .1, floor + .93, floor + 1.05, TIMBER, true);
        for (const [y, d] of [[3.85, 1.3], [9.45, 1.75]]) {
          const n = light ? 1 : 5, o = .7, q = (x, e) => [L / 2 + (x - L / 2) * (1 + .8 * e / tower), e];
          for (let j = 0; j < n; j++) { const a = L * j / n, b = L * (j + 1) / n, [a1] = q(a, o), [b1] = q(b, o), t = j % 2 ? '#c9b48d' : CREAM;
            g.face(t, [a1, y - d, o], [b1, y - d, o], [b, y, .02], [a, y, .02]); g.face(t, [b1, y - d - .01, o], [a1, y - d - .01, o], [a, y - .01, .02], [b, y - .01, .02]); g.panel(a1, b1, y - d - .22, y - d, t, o); }
        }
      }
      g.panel(0, L, eave - .1, 12.2, BOARD); g.block(-.03, L + .03, 0, .09, 12.05, 12.2, FRET, true); g.block(-.03, L + .03, 0, .06, 11.3, 11.4, TIMBER, true);
      g.wall(0, L, 12.2, 14.2, TIMBER, 0, { x: L / 2, w: L / 2 - .17, y0: 12.3, y1: 14, fill: 'glass', rec: .14 });
      if (!light) { g.block(L / 2 - .04, L / 2 + .04, -.13, -.06, 12.3, 14, CREAM); g.block(.17, L - .17, -.13, -.06, 13.1, 13.18, CREAM); g.block(-.08, .08, 0, .07, 12.2, 14.2, FRET); }
      const e = kit.frame(at(k, 2.98), at(k + 1, 2.98)), M = e.len;
      e.panel(0, M, 14.12, 14.34, TIMBER);
      if (!light) for (let j = 0; j < 7; j++) { const x = (j + .5) * M / 7; e.face(FRET, [x - .1, 13.98, .005], [x + .1, 13.98, .005], [x + .13, 14.14, .005], [x - .13, 14.14, .005]); }
      const put = (p, y, t) => vertex(p, datum + y, t), a = at(k, 2.98), b = at(k + 1, 2.98), ai = at(k, .22), bi = at(k + 1, .22), am = at(k, 1.5), bm = at(k + 1, 1.5);
      for (const q of [[a, 14.34], [b, 14.34], [bm, 15.5], [a, 14.34], [bm, 15.5], [am, 15.5], [am, 15.5], [bm, 15.5], [bi, 16.75], [am, 15.5], [bi, 16.75], [ai, 16.75]]) put(...q, k % 2 ? ROOF : ROOF2);
      const ao = at(k, tower), bo = at(k + 1, tower); for (const q of [[b, 14.12], [a, 14.12], [ao, 14.12], [b, 14.12], [ao, 14.12], [bo, 14.12]]) put(...q, TIMBER);
    }
    kit.turned(xy(...c), [[16.7, .24], [16.82, .28], [16.92, .1], [17.15, .16], [17.3, .05], [17.7, .02]], light ? 5 : 8, FRET);
  }
  // ---- the low shingled house behind, its ridge north and south (plate 91)
  if (record.parts[1]) {
    const q = record.parts[1], ring = kit.frames(q.pts), g = ring[3], L = g.len, D = ring[0].len, hi = q.height_m, lo = 4.05;
    ring.forEach((e, i) => {
      const m = Math.round(e.len / 2.6), v = e.len / m;
      for (let k = 0; k < m; k++) e.wall(k * v, (k + 1) * v, low, lo, '#7a6750', 0, { x: (k + .5) * v, w: i === 3 && k === 1 ? .6 : .5, y0: i === 3 && k === 1 ? .05 : 1, y1: i === 3 && k === 1 ? 2.3 : 2.4, fill: i === 3 && k === 1 ? 'door' : 'glass', rec: .14, jamb: CREAM });
      if (i % 2 === 0) e.face('#7a6750', [0, lo, 0], [e.len, lo, 0], [e.len / 2, hi - .05, 0]);
    });
    const rows = light ? 1 : 12;
    for (const [e, flip] of [[g, 1], [ring[1], 1]]) for (let k = 0; k < rows; k++) {
      const a = k / rows, b = (k + 1) / rows, y = (t) => lo - .25 + (hi - lo + .25) * t, z = (t) => .6 - (D / 2 + .6) * t, c = light ? 0 : .03;
      e.face(['#75654a', '#71614a', '#78684d'][k % 3], [-.5, y(a) + c, z(a)], [L + .5, y(a) + c, z(a)], [L + .5, y(b), z(b)], [-.5, y(b), z(b)]);
    }
    for (const e of [g, ring[1]]) { e.face('#4a4034', [L + .5, lo - .33, .6], [-.5, lo - .33, .6], [-.5, hi - .08, -D / 2], [L + .5, hi - .08, -D / 2]); e.panel(-.5, L + .5, lo - .35, lo - .22, TIMBER, .6); }
  }
  // ---- flagstaffs rising from the gable's posts
  const high = part.height_m;
  for (const [x, y, us] of [[-post, 17.4, false], [-mid, 18, false], [mid, high, false], [post, 17.6, true]]) {
    const p = xy(x, gz - .2); kit.turned(p, [[eave - .5, .075], [y - .14, .045], [y - .14, .09], [y, .03]], light ? 4 : 6, CREAM);
    if (x > 0) roofFlag(vertex, p, xy(x + 2, gz - .2), datum + y - .15, 1.15, light, us ? { colors: ['#a03e35', CREAM], bands: 13, canton: '#294062', stars: true } : { colors: ['#2f2c2a', '#c9a24a'], bands: 2 });
  }
}
