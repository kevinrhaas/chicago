// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The Colonnade at the head of the South Canal, between Machinery Hall and Agriculture.
 *
 * Official Views (1893) plate 20 looks straight at it and plates 19 and 24 from across the Court.
 * They give: a rusticated ground storey with one round-headed doorway to a bay; over it a gallery
 * open to the sky behind, on pairs of Corinthian columns in two ranks; a middle section with one
 * great arch, its fan lettered INTRAMURAL ROAD STATION, figures in the spandrels, festoons above and
 * a team of horses with a wreath-bearer on each pier; an end pavilion at either side with six columns;
 * flags on figured pedestals over every pair. The bays are 6.17 m apart and the parapet stands
 * about 20.5 m over the ground, both measured in plate 24 through the camera fitted to it.
 *
 * Ours: the depth of the gallery, the south side, the west pavilion behind the palms of plate 20
 * (a copy of the east one), the colours, and the modelling of the figures.
 */
import * as THREE from 'three';
import { skin, limb } from './peristyle-figures-1893.js';
import { beast } from './court-beasts-1893.js';
import { courtFirst } from './music-hall-1893.js';

const H = Object.freeze({ plinth: .85, arch: 5.35, belt: 5.95, floor: 6.55, rail: 7.6, base: 7.7, cap: 16.5, band: 17.15, frieze: 17.95, cornice: 18.65, block: 19, top: 20.35 });
/** Metres from the east end: the middle of the arch, the pairs of columns either side of it, and the pavilions' ends. */
export const COLONNADE = Object.freeze({ centre: 56.7, pairs: [18.5, 24.6, 30.75, 36.9], pier: [6.35, 10.95], pavilion: 14, back: -3.5, gallery: 7.2 });
const WALL = '#f0e6cf', TRIM = '#fbf5e4', SHADE = '#ddd0b6', JOINT = '#c9bb9f', DARK = '#4a443c', DOOR = '#5d4a38', RED = '#9a4438', BLUE = '#3c5272', { PI, sin, cos, hypot } = Math;

export function drawColonnade(record, datum, bottom, { light, strip, vertex }) {
  const pts = record.parts[0].pts, ring = courtFirst(pts), foot = bottom - datum, Y = (h) => datum + h;
  // The long side toward the Court: outward is north-west.
  const k = [0, 1, 2, 3].map((i) => [i, ring[i], ring[(i + 1) % 4]]).filter(([, a, b]) => hypot(b[0] - a[0], b[1] - a[1]) > 60)
    .sort((p, q) => (q[1][1] + q[2][1]) - (p[1][1] + p[2][1]))[0], a = k[1], b = k[2];
  const L = hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], o = [t[1], -t[0]], D = 20.2, C = COLONNADE;
  const P = (x, d = 0) => [a[0] + t[0] * x + o[0] * d, a[1] + t[1] * x + o[1] * d];
  const put = (p, c) => vertex(P(p[0], p[2]), Y(p[1]), c);
  const face = (c, p, q, r, s) => { put(p, c); put(q, c); put(r, c); if (s) { put(p, c); put(r, c); put(s, c); } };
  const block = (l, r, d0, d1, lo, hi, c, under = lo > .1) => {
    strip(P(l, d1), P(r, d1), Y(lo), Y(hi), c); strip(P(r, d0), P(l, d0), Y(lo), Y(hi), c);
    strip(P(l, d0), P(l, d1), Y(lo), Y(hi), c); strip(P(r, d1), P(r, d0), Y(lo), Y(hi), c);
    face(c, [l, hi, d1], [r, hi, d1], [r, hi, d0], [l, hi, d0]); if (under) face(c, [l, lo, d0], [r, lo, d0], [r, lo, d1], [l, lo, d1]);
  };
  const turned = (x, d, rows, n, c) => rows.forEach(([h, r, tint], j) => { if (!j) return; const [g, q] = rows[j - 1];
    for (let i = 0; i < n; i++) { const u = -2 * PI * i / n, v = -2 * PI * (i + 1) / n;
      strip(P(x + q * cos(u), d + q * sin(u)), P(x + q * cos(v), d + q * sin(v)), Y(g), Y(h), tint ?? c, P(x + r * cos(v), d + r * sin(v)), P(x + r * cos(u), d + r * sin(u))); } });
  // A column of the gallery: pedestal level with the rail, shaft, leafed capital.
  const column = (x, d, rear = false) => {
    const r = .44, top = H.cap, n = light ? 5 : 16;
    if (light) { block(x - .68, x + .68, d - .68, d + .68, H.floor, H.base, WALL, false); return turned(x, d, [[H.base, .5], [top - .8, r * .86], [top, .68]], n, TRIM); }
    block(x - .68, x + .68, d - .68, d + .68, H.floor, H.base, WALL); block(x - .74, x + .74, d - .74, d + .74, H.base - .16, H.base, TRIM);
    turned(x, d, [[H.base, .6], [H.base + .14, .62, TRIM], [H.base + .2, .52, SHADE], [H.base + .28, .56, TRIM], [H.base + .38, r, TRIM], [H.base + 3.2, r * .985], [top - 1.1, r * .86], [top - 1.02, r * .96, TRIM], [top - .94, r * .86, TRIM], [top - .4, r * .98, SHADE], [top - .12, .62, SHADE]], n, WALL);
    block(x - .64, x + .64, d - .64, d + .64, top - .14, top, TRIM);
    if (light || rear) return;
    for (const [low, high, off] of [[.08, .48, 0], [.3, .78, .5]]) for (let i = 0; i < 8; i++) {
      const u = 2 * PI * (i + off) / 8, c = cos(u), s = sin(u), at = (q, w, h) => [x + c * q - s * w, top - .98 + h, d + s * q + c * w];
      const l = [at(r * .87, -.13, low), at(r * .87, .13, low), at(r + .12, .12, high), at(r + .12, -.12, high), at(r + .24, .05, high - .1), at(r + .24, -.05, high - .1)];
      face(TRIM, l[1], l[0], l[3], l[2]); face(TRIM, l[2], l[3], l[5], l[4]); face(SHADE, l[0], l[1], l[2], l[3]); face(SHADE, l[3], l[2], l[4], l[5]);
    }
    for (const u of [PI / 4, 3 * PI / 4, 5 * PI / 4, 7 * PI / 4]) block(x + .5 * cos(u) - .09, x + .5 * cos(u) + .09, d + .5 * sin(u) - .09, d + .5 * sin(u) + .09, top - .44, top - .16, TRIM);
  };
  // A round-headed opening [centre, half width, sill, crown] cut in a wall from l to r.
  const opening = (l, r, lo, hi, d, x, w, sill, crown, deep, door, ringW = .26) => {
    const n = light ? 5 : 18, spring = crown - w, arc = (i, q = w) => [x - q * cos(PI * i / n), spring + q * sin(PI * i / n)];
    strip(P(l, d), P(x - w, d), Y(lo), Y(hi), WALL); strip(P(x + w, d), P(r, d), Y(lo), Y(hi), WALL);
    if (sill > lo + .01) strip(P(x - w, d), P(x + w, d), Y(lo), Y(sill), WALL);
    for (let i = 0; i < n; i++) { const [p, g] = arc(i), [q, h] = arc(i + 1);
      face(WALL, [p, g, d], [q, h, d], [q, hi, d], [p, hi, d]); face(SHADE, [p, g, d - deep], [q, h, d - deep], [q, h, d], [p, g, d]);
      face(door, [x, spring, d - deep], [q, h, d - deep], [p, g, d - deep]);
      const [u, v] = arc(i, w + ringW), [s, z] = arc(i + 1, w + ringW); face(i % 2 && ringW < .5 ? TRIM : JOINT, [p, g, d + .07], [q, h, d + .07], [s, z, d + .07], [u, v, d + .07]);
      if (!light) face(TRIM, [u, v, d + .07], [s, z, d + .07], [s, z, d], [u, v, d]); }
    for (const s of [-1, 1]) { const e = x + s * w, q = [[e, sill, d], [e, sill, d - deep], [e, spring, d - deep], [e, spring, d]]; face(SHADE, ...(s < 0 ? q : q.reverse())); }
    strip(P(x - w, d - deep), P(x + w, d - deep), Y(sill), Y(spring), door);
    if (door === DOOR && !light) { block(x - .05, x + .05, d - deep, d - deep + .06, sill, spring, JOINT); block(x - w, x + w, d - deep, d - deep + .08, spring - .07, spring + .07, JOINT); }
  };
  const courses = (l, r, d) => { if (!light) for (let h = H.plinth + .5; h < H.belt - .3; h += .62) strip(P(l, d + .012), P(r, d + .012), Y(h), Y(h + .07), JOINT); };
  const ground = (l, r, d, doors) => { // one bay of the rusticated storey for each door
    for (let i = 0; i < doors.length; i++) { const x = doors[i], p = i ? (doors[i - 1] + x) / 2 : l, q = i + 1 < doors.length ? (doors[i + 1] + x) / 2 : r;
      opening(p, q, foot, H.belt, d, x, 1.3, foot, H.arch, .9, DARK); courses(p, x - 1.58, d); courses(x + 1.58, q, d); }
    if (!doors.length) { strip(P(l, d), P(r, d), Y(foot), Y(H.belt), WALL); courses(l, r, d); }
    block(l, r, d - .5, d + .16, H.belt, H.belt + .3, TRIM); block(l, r, d - .5, d + .06, H.belt + .3, H.floor, WALL);
  };
  const balusters = (l, r, d, lo, hi) => { if (r - l < .3) return;
    if (light) return block(l, r, d - .1, d + .1, lo, hi, SHADE, false);
    block(l, r, d - .17, d + .17, lo, lo + .14, TRIM); block(l, r, d - .19, d + .19, hi - .16, hi, TRIM);
    const n = Math.round((r - l) / .42); for (let i = 0; i < n; i++) turned(l + (r - l) * (i + .5) / n, d, light ? [[lo + .14, .1], [hi - .16, .08]] : [[lo + .14, .09], [lo + .34, .13], [lo + .6, .06], [hi - .16, .1]], light ? 4 : 6, TRIM); };
  // Architrave, frieze, bracketed cornice and the balustrade over it.
  const head = (l, r, d0, d1, posts) => {
    block(l, r, d0, d1, H.cap, H.band, WALL); block(l - .06, r + .06, d0 - .06, d1 + .06, H.band, H.band + .12, TRIM); block(l, r, d0, d1, H.band + .12, H.frieze, WALL);
    block(l - .2, r + .2, d0 - .2, d1 + .2, H.frieze, H.frieze + .2, TRIM); block(l - .75, r + .75, d0 - .75, d1 + .75, H.cornice - .3, H.cornice, TRIM);
    if (!light) for (let x = l; x <= r; x += .78) { block(x - .12, x + .12, d1 + .2, d1 + .66, H.frieze + .16, H.cornice - .3, TRIM); }
    block(l - .1, r + .1, d1 - .7, d1 + .1, H.cornice, H.block, WALL);
    const all = [l + .2, ...posts, r - .2];
    for (let i = 0; i + 1 < all.length; i++) balusters(all[i] + (i ? .95 : 0), all[i + 1] - (i + 2 < all.length ? .95 : 0), d1 - .25, H.block, H.top);
    for (const x of posts) { block(x - .95, x + .95, d1 - .62, d1 + .14, H.block, H.top, WALL); block(x - 1.02, x + 1.02, d1 - .68, d1 + .2, H.top - .14, H.top, TRIM); if (!light) for (const s of [-.5, .5]) turnedDisc(x + s, 19.7, d1 + .14, .2); }
  };
  const turnedDisc = (x, h, d, r) => { for (let i = 0; i < 10; i++) { const u = 2 * PI * i / 10, v = 2 * PI * (i + 1) / 10; face(SHADE, [x, h, d + .07], [x + r * cos(u), h + r * sin(u), d + .02], [x + r * cos(v), h + r * sin(v), d + .02]); } };
  const emit = (geo, at, tint, flip = false) => { const p = geo.getAttribute('position'), idx = geo.index?.array ?? Array.from({ length: p.count }, (_, i) => i);
    for (let i = 0; i < idx.length; i += 3) { const q = [0, 1, 2].map((j) => at([p.getX(idx[i + j]), p.getY(idx[i + j]), p.getZ(idx[i + j])]));
      for (const v of flip ? q.reverse() : q) put(v, tint); } geo.dispose(); };
  // A draped figure on a short staff pedestal, holding up the flagpole behind it.
  const flag = (x, d, i, tall = 5.6) => {
    if (light) { turned(x, d, [[H.top, .32], [H.top + 1.4, .22], [H.top + 2.2, .06]], 4, TRIM); turned(x, d, [[H.top + 2.1, .06], [H.top + tall + .1, .04]], 3, JOINT); }
    else { turned(x, d, [[H.top, .34], [H.top + .2, .3, TRIM], [H.top + .9, .2, SHADE], [H.top + 1.45, .25, TRIM], [H.top + 1.75, .13, SHADE], [H.top + 2, .15, TRIM], [H.top + 2.2, .03, TRIM]], light ? 5 : 9, TRIM);
    turned(x, d, [[H.top + 2.1, .05], [H.top + tall, .035]], 5, JOINT); turned(x, d, [[H.top + tall, .02], [H.top + tall + .1, .09], [H.top + tall + .2, .01]], 5, '#b79a56'); }
    const n = light ? 2 : 7, w = 1.7, top = H.top + tall - .15, at = (j, h) => [x + .05 + w * j / n, h - .28 * (j / n) ** 1.6, d + .16 * sin(j * 1.1) * j / n], c = [RED, BLUE, TRIM][i % 3];
    for (let j = 0; j < n; j++) { const q = [at(j, top - 1.05), at(j + 1, top - 1.05), at(j + 1, top), at(j, top)]; face(c, ...q); face(c, ...q.reverse()); }
  };
  const herm = (x, d) => light ? turned(x, d, [[H.top, .26], [H.top + .4, .16], [H.top + 1.1, .24], [H.top + 1.8, .05]], 4, TRIM) : turned(x, d, [[H.top, .26], [H.top + .25, .26, TRIM], [H.top + .3, .16, SHADE], [H.top + .9, .24, TRIM], [H.top + 1.2, .2, TRIM], [H.top + 1.42, .1, SHADE], [H.top + 1.55, .16, TRIM], [H.top + 1.8, .14, TRIM], [H.top + 1.95, .01, TRIM]], light ? 5 : 9, TRIM);

  // --- the two galleries of four open bays
  const back = C.back, deep = C.gallery, rank = [back - .75, back - deep + .7];
  for (const side of [-1, 1]) {
    const X = (q) => C.centre + side * q, span = (p, q) => [Math.min(X(p), X(q)), Math.max(X(p), X(q))];
    const [l, r] = span(C.pier[1], C.centre - C.pavilion), mid = C.pairs.map((q) => (q + (q === C.pairs[0] ? C.pier[1] + .6 : C.pairs[C.pairs.indexOf(q) - 1])) / 2);
    ground(l, r, back, [...mid, (C.pairs.at(-1) + C.centre - C.pavilion) / 2].map(X).sort((p, q) => p - q));
    // the floor of the gallery and the flat roof behind it
    face(JOINT, [l, H.floor, back], [r, H.floor, back], [r, H.floor, -D], [l, H.floor, -D]);
    strip(P(r, -D), P(l, -D), Y(foot), Y(H.floor), WALL);
    for (const q of C.pairs) for (const s of [-.77, .77]) for (const d of rank) column(X(q) + s, d, d === rank[1]);
    for (const d of rank) column(X(C.centre - C.pavilion - .9), d, d === rank[1]);
    const stops = [C.pier[1], ...C.pairs, C.centre - C.pavilion - .9];
    for (let i = 0; i + 1 < stops.length; i++) for (const d of rank) { const [p, q] = span(stops[i] + (i ? 1.48 : .1), stops[i + 1] - (i + 2 < stops.length ? 1.48 : .7)); balusters(p, q, d, H.floor, H.rail); }
    head(l, r, back - deep, back - .05, C.pairs.map(X).sort((p, q) => p - q));
    face(JOINT, [l, H.cornice + .01, back - .8], [r, H.cornice + .01, back - .8], [r, H.cornice + .01, back - deep - .7], [l, H.cornice + .01, back - deep - .7]);
    for (const [i, q] of C.pairs.entries()) flag(X(q), back - .32, i + (side > 0 ? 1 : 0));
  }

  // --- the great arch
  {
    const x = C.centre, w = C.pier[0], d = back + .55, W = 5.35, spring = H.rail + .55, crown = spring + W;
    ground(x - C.pier[1], x + C.pier[1], d, [x - 3.7, x, x + 3.7]);
    face(JOINT, [x - C.pier[1], H.floor, d], [x + C.pier[1], H.floor, d], [x + C.pier[1], H.floor, -D], [x - C.pier[1], H.floor, -D]); strip(P(x + C.pier[1], -D), P(x - C.pier[1], -D), Y(foot), Y(H.floor), WALL);
    opening(x - w, x + w, H.floor, H.cap, d - .35, x, W, H.floor, crown, 3.2, '#6f675a', .74);
    // The dark opening to the platforms under the lettered fan.
    block(x - W + .05, x + W - .05, d - 3.54, d - 3.45, H.floor + .1, 9.1, DARK); block(x - W + .05, x + W - .05, d - 3.5, d - 3.3, 9.1, 9.3, TRIM);
    balusters(x - W + .1, x + W - .1, d - .62, H.floor, H.rail); block(x - .5, x + .5, d - .8, d - .4, H.floor, H.rail, WALL);
    strip(P(x + w, d - 3.6), P(x - w, d - 3.6), Y(H.floor), Y(H.cap), WALL);
    for (const s of [-1, 1]) { // the piers: two columns before a niche door, a broad attic and the team above
      const l = Math.min(x + s * w, x + s * C.pier[1]), r = l + C.pier[1] - w;
      block(l, r, d - 3.6, d - .85, H.floor, H.cap, WALL); block((l + r) / 2 - .62, (l + r) / 2 + .62, d - .86, d - .7, H.floor + .9, 11, TRIM); block((l + r) / 2 - .45, (l + r) / 2 + .45, d - .86, d - .66, H.floor + 1, 10.7, DARK);
      if (!light) { turnedDisc((l + r) / 2, 11.9, d - .8, .62); block((l + r) / 2 - .9, (l + r) / 2 + .9, d - .86, d - .6, 11, 11.25, TRIM); }
      for (const q of [l + .7, r - .7]) column(q, d - .1);
      head(l, r, d - 3.6, d + .5, []); block(l + .1, r - .1, d - 3.3, d + .5, H.block, 20.5, WALL); block(l - .1, r + .1, d - 3.5, d + .7, 20.5, 20.85, TRIM); block(l + .3, r - .3, d - 3.1, d + .3, 20.85, 21.1, SHADE);
      team((l + r) / 2, d - .9, 21.1);
      herald(x + s * 5.6, 14.35, d - .33, -s);
    }
    head(x - w, x + w, d - 3.6, d - .35, []);
    if (!light) {
      const swag = (l, r, h, drop) => { const n = 9; let p; for (let i = 0; i <= n; i++) { const u = i / n, q = [l + (r - l) * u, h - drop * 4 * u * (1 - u), d - .26], g = .05 + .09 * sin(PI * u); if (p) for (const [lo, hi, c] of [[-g, 0, SHADE], [0, g, TRIM]]) face(c, [p[0], p[1] + lo, q[2] - (lo ? .06 : 0)], [q[0], q[1] + lo, q[2] - (lo ? .06 : 0)], [q[0], q[1] + hi, q[2] - (hi ? .06 : 0)], [p[0], p[1] + hi, q[2] - (hi ? .06 : 0)]); p = q; } };
      for (let i = 0; i < 6; i++) swag(x - w + 2 * w * i / 6, x - w + 2 * w * (i + 1) / 6, 15.95, .42);
      block(x - w, x + w, d - .35, d - .24, 15.15, 15.27, TRIM); block(x - .42, x + .42, d - .36, d + .08, crown - .2, crown + .95, TRIM);
      // INTRAMURAL ROAD round the fan, STATION across it.
      const strokes = { I: '0 1.5,0 1.5,1', N: '0,0 0,1 1,0 1,1', T: '.5,0 .5,1|0,1 1,1', R: '0,0 0,1 .8,1 1,.75 .8,.5 0,.5|.45,.5 1,0', A: '0,0 .5,1 1,0|.2,.35 .8,.35', M: '0,0 0,1 .5,.35 1,1 1,0', U: '0,1 0,.2 .3,0 .7,0 1,.2 1,1', L: '0,1 0,0 1,0', O: '.3,0 0,.25 0,.75 .3,1 .7,1 1,.75 1,.25 .7,0 .3,0', D: '0,0 0,1 .65,1 1,.7 1,.3 .65,0 0,0', S: '0,.12 .3,0 .75,0 1,.25 .8,.5 .2,.5 0,.75 .25,1 .7,1 1,.88' };
      strokes.I = '.5,0 .5,1';
      const draw = (c, at) => { for (const run of (strokes[c] ?? '').split('|')) { const q = run.split(' ').filter(Boolean).map((v) => v.split(',').map(Number));
        for (let i = 1; i < q.length; i++) { const [u, v] = q[i - 1], [m, z] = q[i], g = hypot(m - u, z - v) || 1, nx = -(z - v) / g * .11, ny = (m - u) / g * .11; face('#2f2a26', at(u - nx, v - ny), at(m - nx, z - ny), at(m + nx, z + ny), at(u + nx, v + ny)); } } };
      const text = 'INTRAMURAL ROAD', f = d - .35 - 3.17;
      [...text].forEach((c, i) => { const u = PI * (.84 - .68 * i / (text.length - 1)), R = 3.55; draw(c, (p, q) => { const m = (p - .5) * .52, z = R + q * .78; return [x + cos(u) * z + sin(u) * m, spring + sin(u) * z - cos(u) * m, f]; }); });
      [...'STATION'].forEach((c, i) => draw(c, (p, q) => [x - 2.1 + i * .6 + p * .42, spring + 1.75 + q * .8, f]));
    }
  }
  // A winged figure stretched along the curve of the arch, in low relief.
  function herald(x, h, d, s) {
    if (light) return;
    const R = (u, v, z) => [x + s * u, h + v, d + z], run = (q, r, c = TRIM, opt = {}) => emit(limb(q, r, 7, { sub: 2, dome: .6, poles: 1, ...opt }), ([u, v, z]) => R(u, v, z * .5), c, s < 0);
    run([[.9, .55, .1], [.35, .15, .16], [-.1, -.5, .16], [-.35, -1.5, .1], [-.5, -2.6, .05]], [.16, .3, .32, .24, .08], TRIM, { flat: .8 });
    run([[1.02, .82, .12], [1.12, 1.06, .12]], [.17, .15]); run([[.7, .55, .2], [1.2, .2, .2], [1.75, .5, .15]], [.1, .08, .06]); run([[1.7, .45, .12], [2.3, .62, .1]], [.05, .12], SHADE);
    for (let i = 0; i < 6; i++) { const v = .55 - i * .12; run([[.4, .3, .05], [-.25 - .1 * i, .95 - .24 * i, .04], [-.95 - .05 * i, 1 - .46 * i, .02]], [.09, .12, .03], i % 2 ? SHADE : TRIM, { flat: .5, sub: 1 }); }
  }
  // Four horses abreast, a groom at the outer side and a woman with a wreath held high behind them.
  function team(x, d, h) {
    const kSize = .6, tone = '#e9dfca';
    if (light) for (const u of [-1.35, -.45, .45, 1.35]) { // a plain trunk, neck and legs for each horse
      const run = (q, w) => emit(limb(q.map(([z, y]) => [u, y, .35 + z]), w, 4, { sub: 1, dome: .3, poles: 1 }), ([a, b, c]) => [x + a, h + b, d + c], tone);
      run([[-.75, 1.05], [.55, 1.1]], [.3, .32]); run([[.5, 1.15], [.95, 1.8], [1.3, 1.6]], [.24, .15, .08]); for (const z of [-.7, .5]) run([[z, .9], [z, 0]], [.16, .07]);
    } else for (const [i, u] of [-1.35, -.45, .45, 1.35].entries()) emit(mergeOf((add) => beast(add, 'horse', true)), ([p, q, r]) => [x + u - r * kSize * .62, h + q * kSize, d + .35 + p * kSize * .62 + (i === 1 || i === 2 ? .25 : 0)], i % 2 ? SHADE : tone);
    const person = (u, z, g, up) => { const at = ([p, q, r]) => [x + u + p * g, h + z[1] + q * g, d + z[0] + r * g], n = light ? 6 : 12, sub = light ? 1 : 2;
      emit(skin([[0, .36, .3], [.5, .27, .24], [1, .2, .17], [1.25, .24, .18], [1.48, .2, .13], [1.56, .07, .07]].map(([y, p, q]) => [[0, y, 0], [p, 0, 0], [0, 0, q]]), n, { sub, dome: .3, poles: 1, folds: light ? 0 : 7, depth: .1 }), at, TRIM);
      emit(skin([[1.54, .06], [1.62, .1], [1.75, .115], [1.86, .07]].map(([y, p]) => [[0, y, 0], [p, 0, 0], [0, 0, p]]), light ? 5 : 9, { sub, dome: .7, poles: 1 }), at, TRIM);
      emit(limb(up ? [[-.2, 1.45, 0], [-.32, 1.75, .02], [-.3, 2.15, .05]] : [[-.2, 1.45, 0], [-.42, 1.2, .1], [-.55, 1, .3]], [.075, .06, .04], 5, { dome: .5, poles: 1 }), at, TRIM); emit(limb([[.2, 1.45, 0], [.36, 1.15, .05], [.5, .95, .25]], [.075, .06, .04], 5, { dome: .5, poles: 1 }), at, TRIM); return at; };
    person(2.25, [.9, 0], 1.45, false);
    block(x - .9, x + .9, d - 2, d - .6, h, h + 1.5, tone);
    const at = person(0, [-1.25, 1.5], 1.9, true), n = light ? 7 : 14, c = [-.3, 2.55, .05];
    for (let i = 0; i < n; i++) { const u = 2 * PI * i / n, v = 2 * PI * (i + 1) / n, q = (w, r) => at([c[0] + r * cos(w), c[1] + r * sin(w), c[2]]); const f = [q(u, .25), q(v, .25), q(v, .38), q(u, .38)]; face(JOINT, ...f); face(JOINT, ...f.reverse()); }
  }
  function mergeOf(draw) { const list = []; draw((geo) => { list.push(geo); }); // one soup of positions
    const xyz = []; for (const g of list) { const p = g.getAttribute('position'), idx = g.index ? g.index.array : null, n = idx ? idx.length : p.count; for (let i = 0; i < n; i++) { const j = idx ? idx[i] : i; xyz.push(p.getX(j), p.getY(j), p.getZ(j)); } g.dispose(); }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3)); return out; }

  // --- the end pavilions, standing forward of the galleries
  for (const side of [0, 1]) {
    const X = (q) => (side ? L - q : q), box = (p, q, ...rest) => block(Math.min(X(p), X(q)), Math.max(X(p), X(q)), ...rest), W = C.pavilion, d = -.45, [l, r] = [Math.min(X(0), X(W)), Math.max(X(0), X(W))];
    ground(l, r, d, [3.45, 5.95, 8.65].map(X).sort((p, q) => p - q));
    for (const e of [l, r]) { strip(...(e === l ? [P(e, -D), P(e, d)] : [P(e, d), P(e, -D)]), Y(foot), Y(H.belt), WALL); }
    strip(P(r, -D), P(l, -D), Y(foot), Y(H.belt), WALL); block(l, r, -D - .1, d + .06, H.belt + .001, H.floor, WALL);
    // the loggia: six columns before a back wall with three doors, and a blank corner bay
    box(.35, W - .1, -D + .1, d - 3.2, H.floor, H.cap, WALL); box(.35, .9, d - 3.2, d, H.floor, H.cap, WALL); box(11.75, W - .1, d - 3.2, d, H.floor, H.cap, WALL);
    for (const q of [1.75, 2.95, 5.05, 7.55, 9.9, 11.1]) column(X(q), d - .55);
    for (const [p, q] of [[3.6, 4.4], [5.7, 6.9], [8.2, 9.25]]) balusters(Math.min(X(p), X(q)), Math.max(X(p), X(q)), d - .5, H.floor, H.rail);
    for (const q of [4, 6.3, 8.75]) { box(q - .72, q + .72, d - 3.2, d - 3.05, H.floor, 10.6, TRIM); box(q - .55, q + .55, d - 3.2, d - 3, H.floor, 10.35, DARK); if (!light) { box(q - .9, q + .9, d - 3.2, d - 2.9, 10.6, 10.85, TRIM); box(q - .55, q + .55, d - 3.2, d - 3.08, 12.6, 14.2, TRIM); box(q - .4, q + .4, d - 3.2, d - 3.04, 12.75, 14.05, DARK); } }
    // the window in the wall that faces the gallery
    { const e = side ? l : r, s = side ? -1 : 1; for (const [lo, hi, dd, c, g] of [[8.6, 11.4, .8, TRIM, .1], [8.8, 11.2, .6, DARK, .14], [11.4, 11.7, 1, TRIM, .2]]) block(Math.min(e - .1 * s, e + g * s), Math.max(e - .1 * s, e + g * s), -2.1 - dd, -2.1 + dd, lo, hi, c); }
    head(l, r, -D + .1, d, [1.75 + .6, 5.05, 7.55, 10.5, 12.9].map(X).sort((p, q) => p - q));
    block(l + .2, r - .2, -D + .3, d - .9, H.cornice, H.block + .25, JOINT);
    for (const q of [1.75, 2.95, 5.05, 7.55, 9.9, 11.1]) herm(X(q), d - .25);
    for (const q of [.55, 12.9]) flag(X(q), d - .25, side);
  }
}
