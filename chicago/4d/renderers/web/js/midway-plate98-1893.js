// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * midway-plate98-1893.js — the German and Turkish villages and the Barre Sliding Railway as the
 * camera on the Ferris Wheel saw them (1893).
 *
 * Official Views of the World's Columbian Exposition, plate 98, looks down and east over both
 * villages: the domed mosque with its arched west front and latticed windows, a white tapered
 * minaret, an obelisk, a long boarded hall with skylights against the Woodlawn viaduct, a gabled
 * bazaar hall crossed by a wing, a striped building before the panorama drum, sheds and huts, and
 * behind them a raised double-railed way along the south edge. Across the walk are a pale-roofed
 * timbered hall set at an angle, a row of dark sheds, a white lookout tower, a great gabled house and
 * a thatched one. Places and heights were measured with the plate's solved camera (about 5 m at the
 * far end). Wade's Rand McNally handbook (pp. 212-215) puts the elevated Barre Sliding Railway at
 * "the extreme southern edge", with a station south-east of the Moorish Palace.
 *
 * Not in the plate, so estimated: every colour, the sides turned away, the rooms, the trestle under
 * the raised way and its steps.
 */
const { sin, cos, PI, hypot } = Math, TAU = 2 * PI;
const WHITE = '#ece5d6', CREAM = '#ddd0b8', BOARD = '#8d7a66', BOARD_2 = '#83715e', ROOF = '#7d7064', ROOF_2 = '#87796b';
const DARK = '#2f2b29', TIMBER = '#4a372a', GLASS = '#3a474d', SKY = '#a9b6b6', TILE = '#6b5a4c', TILE_2 = '#57493f', STONE = '#b7ab96', PALE_ROOF = '#9b948a';

/** A frame set out from a front corner: x to the right along the front as you face it, z into the building. */
function kit(o, front, api, datum) {
  const [ox, on] = o, u = [cos(front), sin(front)], v = [-u[1], u[0]];
  const xy = (x, z) => [ox + u[0] * x + v[0] * z, on + u[1] * x + v[1] * z];
  const { vertex, light } = api;
  const face = (t, ...p) => { for (let i = 1; i + 1 < p.length; i++) for (const q of [p[0], p[i], p[i + 1]]) vertex(xy(q[0], q[2]), datum + q[1], t); };
  const panel = (l, r, z, y, h, t) => face(t, [l, y, z], [r, y, z], [r, h, z], [l, h, z]);
  const side = (x, a, b, y, h, t) => face(t, [x, y, a], [x, y, b], [x, h, b], [x, h, a]);   // seen from +x when b > a
  const box = (l, r, f, b, y, h, t, top = t) => {
    panel(l, r, f, y, h, t); side(r, f, b, y, h, t); face(t, [r, y, b], [l, y, b], [l, h, b], [r, h, b]); side(l, b, f, y, h, t);
    face(top, [l, h, f], [r, h, f], [r, h, b], [l, h, b]); if (y > .2) face(t, [l, y, b], [r, y, b], [r, y, f], [l, y, f]);
  };
  /** Gable roof, the ridge along z (`along` 'z') or along x. */
  const gable = (l, r, f, b, y, h, t, end, along = 'x') => {
    if (along === 'x') {
      const m = (f + b) / 2;
      face(t, [l, y, f], [r, y, f], [r, h, m], [l, h, m]); face(t, [r, y, b], [l, y, b], [l, h, m], [r, h, m]);
      face(end, [r, y, f], [r, y, b], [r, h, m]); face(end, [l, y, b], [l, y, f], [l, h, m]);
    } else {
      const m = (l + r) / 2;
      face(t, [r, y, f], [r, y, b], [m, h, b], [m, h, f]); face(t, [l, y, b], [l, y, f], [m, h, f], [m, h, b]);
      face(end, [l, y, f], [r, y, f], [m, h, f]); face(end, [r, y, b], [l, y, b], [m, h, b]);
    }
  };
  const hip = (l, r, f, b, y, h, t, inset = .45) => {
    const k = Math.min(r - l, b - f) * inset, p = [[l, y, f], [r, y, f], [r, y, b], [l, y, b]], q = [[l + k, h, f + k], [r - k, h, f + k], [r - k, h, b - k], [l + k, h, b - k]];
    for (let i = 0; i < 4; i++) face(t, p[i], p[(i + 1) % 4], q[(i + 1) % 4], q[i]);
    face(t, ...q);
  };
  const beam = (x, y, a, b, w, z, t) => { const k = w / 2 / hypot(a - x, b - y), i = (y - b) * k, j = (a - x) * k; face(t, [x - i, y - j, z], [a - i, b - j, z], [a + i, b + j, z], [x + i, y + j, z]); };
  const spin = (x, z, rows, n) => {
    let last;
    for (const [h, r, t] of rows) {
      const row = Array.from({ length: n }, (_, i) => [x + r * cos(TAU * i / n), h, z + r * sin(TAU * i / n)]);
      if (last) for (let i = 0; i < n; i++) { const j = (i + 1) % n, c = typeof t === 'function' ? t(i) : t; if (r > .001) face(c, last[i], last[j], row[j], row[i]); else face(c, last[i], last[j], row[j]); }
      last = row;
    }
  };
  /** A window with an ogee point, its light lattice clipped to the opening. */
  const ogee = (x, z, y, spring, w, t, rise, lattice) => {
    const half = h => h <= spring ? w / 2 : w / 2 * Math.pow(Math.max(0, 1 - (h - spring) / rise), .62), n = light ? 3 : 6;
    panel(x - w / 2, x + w / 2, z, y, spring, t);
    for (let i = 0; i < n; i++) { const a = spring + rise * i / n, b = spring + rise * (i + 1) / n, p = half(a), q = half(b); q > .001 ? face(t, [x - p, a, z], [x + p, a, z], [x + q, b, z], [x - q, b, z]) : face(t, [x - p, a, z], [x + p, a, z], [x, b, z]); }
    if (!lattice || light) return;
    const step = .44, d = z - .03;
    for (const s of [-1, 1]) for (let i = -4; i <= 4; i++) for (let h = y + .05; h < spring + rise - .2; h += step) {
      const k = Math.round((h - y) / step), u = x + (i + (k % 2 ? .5 : 0) * 1) * step, v = u + s * step / 2, e = h + step;
      if (Math.abs(u - x) < half(h) - .03 && Math.abs(v - x) < half(e) - .03) beam(u, h, v, e, .05, d, lattice);
    }
  };
  /** A pointed or round-headed opening, n steps to each side. */
  const arch = (x, z, y, spring, w, t, rise = w / 2) => {
    panel(x - w / 2, x + w / 2, z, y, spring, t); const n = light ? 4 : 8, at = i => [x + w / 2 * cos(PI * i / n), spring + rise * sin(PI * i / n), z];
    for (let i = 0; i < n; i++) face(t, [x, spring, z], at(i), at(i + 1));
  };
  return { xy, face, panel, side, box, gable, hip, beam, spin, arch, ogee, light };
}
/** A rectangle's corners for the record: [e, n] from a front corner. */

/* ---------------------------------------------------------------- Turkish Village */
const WEST_FRONT = -PI / 2;   // facing west: x runs north to south, z runs east

function mosque(k) {
  const { face, panel, spin, ogee, light } = k, W = 13.9, D = 13.9, c = W / 2, out = 6.3, mid = 4.35, n = light ? 10 : 24;
  const z = .5, wall = 5.35;
  k.box(.35, W - .35, z, D - .3, 0, wall, WHITE);
  // the great arch rises out of the flat shoulders
  const at = (r, i, q) => [c - r * cos(PI * i / n), mid + r * .78 * sin(PI * i / n), q];
  for (let i = 0; i < n; i++) {
    if (at(out, i + .5, 0)[1] > wall - .5) { face(WHITE, [c, mid, z - .02], at(out, i + 1, z - .02), at(out, i, z - .02)); }
    face(CREAM, at(out, i, z - .02), at(out, i + 1, z - .02), at(out, i + 1, z + 1.3), at(out, i, z + 1.3));
    for (const [r, w] of light ? [[6, .3]] : [[6.1, .24], [5.6, .14], [5.1, .2]]) face(STONE, at(r - w, i, z - .05), at(r - w, i + 1, z - .05), at(r, i + 1, z - .05), at(r, i, z - .05));
  }
  panel(.35, W - .35, z - .03, wall - .4, wall - .12, CREAM);
  for (const [x, w, y, h] of [[c, 2.1, 1, 4.3], [c - 2.65, 1.25, 1.05, 3], [c + 2.65, 1.25, 1.05, 3]]) {
    ogee(x, z - .08, y - .14, h - .5, w + .34, STONE, w * .9 + .2); ogee(x, z - .11, y, h - .5, w, GLASS, w * .9, WHITE);
  }
  for (const x of [1, W - 1]) {
    k.box(x - .62, x + .62, z - .1, z + 1.1, wall, wall + .9, WHITE);
    spin(x, z + .5, [[wall + .9, .5], [wall + 2.5, .5, WHITE], [wall + 2.6, .62, CREAM], [wall + 3, .58, STONE], [wall + 3.5, .32, STONE], [wall + 3.75, .06, STONE], [wall + 4.4, .0005, '#a98448']], light ? 6 : 10);
  }
  const m = light ? 14 : 28, tile = i => [TILE, '#62534a', '#5d4d41', '#70604f'][(i * 7 + (i >> 2)) % 4];
  spin(c, 7.2, [[wall - .1, 6.1], [9.1, 6.1, WHITE], [9.25, 6.35, CREAM], [9.5, 6.35, CREAM]], m);
  const dome = Array.from({ length: light ? 5 : 9 }, (_, i, a) => { const t = (i / (light ? 5 : 9)) * PI / 2; return [9.5 + 5 * sin(t), 6.3 * cos(t), q => tile(q + i * 3)]; });
  spin(c, 7.2, [...dome, [14.5, .5, TILE]], m);
  spin(c, 7.2, [[14.4, .85], [14.9, .9, WHITE], [15.5, .55, WHITE], [15.8, .18, WHITE], [17, .12, '#a98448'], [18.2, .001, '#a98448']], light ? 6 : 10);
}

function tallMinaret(k) {
  const n = k.light ? 10 : 18, t = WHITE;
  k.box(.15, 3.85, .15, 3.85, 0, 2.3, CREAM);
  k.spin(2, 2, [[2.3, 1.35], [3.2, 1.15, t], [9, .98, t], [9.3, 1.5, CREAM], [9.9, 1.78, CREAM], [10, 1.78, CREAM], [10, .95, CREAM], [13.5, .92, t], [13.7, 1.08, CREAM], [14, .98, CREAM], [23.5, .03, t], [24.4, .001, '#a98448']], n);
  if (!k.light) for (let i = 0; i < 12; i++) { const a = TAU * i / 12, x = 2 + 1.68 * cos(a), z = 2 + 1.68 * sin(a); k.box(x - .05, x + .05, z - .05, z + .05, 10, 10.95, t); }
  k.spin(2, 2, [[10.9, 1.62], [10.9, 1.76, CREAM], [11.02, 1.76, CREAM], [11.02, 1.62, CREAM]], n);
}

function obelisk(k) {
  const g = '#807466', r0 = 1.3, r1 = .86, c = 1.6, top = 18.2;
  k.box(.1, 3.1, .1, 3.1, 0, 1, STONE);
  const ring = (r, y) => [[c - r, y, c - r], [c + r, y, c - r], [c + r, y, c + r], [c - r, y, c + r]], a = ring(r0, 1), b = ring(r1, top);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; k.face(i % 2 ? g : '#897c6d', a[i], a[j], b[j], b[i]); k.face('#a59884', b[i], b[j], [c, top + 1.6, c]); }
  if (!k.light) for (let i = 0; i < 9; i++) { const y = 2.6 + i * 1.65, r = r0 + (r1 - r0) * (y - 1) / (top - 1); k.panel(c - r * .5, c + r * .5, c - r - .012, y, y + .8, i % 2 ? '#7c7164' : '#857a6b'); }
}

/** The long boarded hall with a skylit roof, its blank side to the viaduct. */
function skylitHall(k, W, D) {
  const eave = 4.7, ridge = 9, back = D - .3;
  k.box(.3, W - .3, .3, back, 0, eave, BOARD);
  if (!k.light) for (let y = .5; y < eave - .1; y += .62) k.panel(.3, W - .3, .285, y, y + .3, BOARD_2);
  k.gable(.05, W - .05, .05, D - .05, eave, ridge, ROOF, BOARD, 'x');
  const slope = z => eave + (ridge - eave) * (z - .05) / (D / 2 - .05);
  for (let i = 0, n = Math.floor((W - 2) / 3.95); i < n; i++) {
    const x = .8 + i * (W - 2) / n, w = 2.7, a = 2.1, b = D / 2 - .75, lift = .07;
    k.face(i < 5 ? SKY : '#8e9a99', [x, slope(a) + lift, a], [x + w, slope(a) + lift, a], [x + w, slope(b) + lift, b], [x, slope(b) + lift, b]);
    if (!k.light) for (let j = 0; j <= 6; j++) { const u = x + j * w / 6; k.face('#5c5148', [u - .04, slope(a) + .1, a], [u + .04, slope(a) + .1, a], [u + .04, slope(b) + .1, b], [u - .04, slope(b) + .1, b]); }
  }
  for (const x of [3.4, 15.9, 28.4]) if (x < W - 2) { k.arch(x, .26, 1.2, 2.5, 2.9, CREAM); k.arch(x, .23, 1.35, 2.5, 2.5, GLASS); if (!k.light) for (const a of [0, 1, 2, 3, 4]) k.beam(x, 2.5, x + 1.2 * cos(PI * a / 4), 2.5 + 1.2 * sin(PI * a / 4), .07, .21, WHITE); }
}

/** The gabled bazaar hall behind the lean-to shops, with its cross wing. Front z = 0 faces north. */
function bazaarHall(k, W, D) {
  const wing = [25.6, 41.6];
  const f = 9.8, b = 18, eave = 5.3, ridge = 8.7;
  k.box(.4, W - .4, f, b, 4, eave, BOARD); k.box(.4, W - .4, 12.2, b, 0, 4, BOARD);
  k.gable(.05, W - .05, f - .35, b + .15, eave, ridge, ROOF, CREAM, 'x');
  const mid = (f + b) / 2, rise = z => eave + (ridge - eave) * (z - f + .35) / (mid - f + .35);
  for (const x of [6, 15, 47.5, 58.5]) k.face('#aebabb', [x, rise(11) + .07, 11], [x + 2.2, rise(11) + .07, 11], [x + 2.2, rise(12.7) + .07, 12.7], [x, rise(12.7) + .07, 12.7]);
  // the front gable toward the wheel
  if (!k.light) { const x = W - .04; for (const [z, z2] of [[f - .2, mid], [b, mid]]) k.face(TIMBER, [x, eave + .1, z], [x, eave - .15, z], [x, ridge - .25, z2], [x, ridge, z2]); }
  // the wing crosses the hall and the shops before it
  const [l, r] = wing, y = 7.1, h = 10.1, wf = 2.5, wb = D - .5;
  k.box(l + .3, r - .3, wf, wb, 5.1, y, WHITE); k.box(l + .3, r - .3, b, wb, 0, 5.1, WHITE); k.gable(l, r, wf - .3, wb + .4, y, h, ROOF_2, WHITE, 'z');
  for (const s of [0, 1]) for (const c0 of [wf + 2.1, wf + 4.5, wb - 3, wb - 1.2]) for (const d of [0]) {
    const z = c0 + d, x = s ? r - .28 : l + .28, a = s ? z - .5 : z + .5, c = s ? z + .5 : z - .5, o = s ? .02 : -.02;
    k.side(x + o, a, c, 5.5, 6.8, TIMBER); k.side(x + 2 * o, a + (s ? .1 : -.1), c - (s ? .1 : -.1), 5.6, 6.7, GLASS);
  }
  for (const x of [l + 3.2, l + 5, l + 10, l + 11.8]) { k.panel(x - .55, x + .55, wf - .02, 5.7, 7.2, TIMBER); k.panel(x - .45, x + .45, wf - .04, 5.8, 7.1, GLASS); }
}

function stripedHall(k, W, D) {
  const h = 5.9, n = k.light ? 10 : 32, g = 4.2;
  k.box(g, W - .3, .3, D - .3, 0, h, CREAM, '#b3a794');
  for (let i = 0; i < n; i += 2) { const a = i * h / n, b = (i + 1) * h / n; k.panel(g, W - .3, .28, a, b, '#a39480'); k.side(W - .28, .3, D - .3, a, b, '#a39480'); k.side(g - .02, D - .3, .3, a, b, '#a39480'); }
  k.box(g - .2, W - .05, .05, D - .05, h, h + .3, STONE);
  for (const x of [12, W - 5]) { k.panel(x - .7, x + .7, .25, 2.2, 4, TIMBER); k.panel(x - .55, x + .55, .22, 2.35, 3.85, GLASS); }
  for (const x of [12.5, 21, 30.5]) { k.box(x - .7, x + .7, 5.5, 6.9, h + .3, h + .8, WHITE); k.hip(x - 1, x + 1, 5.2, 7.2, h + .8, h + 1.7, WHITE, .49); }
  k.box(.35, 9, 1.5, 12, 0, h + 2.6, CREAM); k.hip(0.05, 9.3, 1.2, 12.3, h + 2.6, h + 3.9, '#c9bfae', .3);
  for (let i = 0; i < n; i += 2) { const q = h + .3 + i * 2.3 / n; k.panel(.35, 9, 1.48, q, q + 2.3 / n, '#a39480'); }
  for (const x of [3.4, 5.9]) { k.box(x - .5, x + .5, 5.5, 6.5, h + 3.5, h + 5, TIMBER); k.hip(x - .7, x + .7, 5.3, 6.7, h + 5, h + 5.9, ROOF, .49); }
}

function hut(k, W, D, i) {
  const y = 3.5 + (i % 2) * .5, t = i % 3 ? ROOF : ROOF_2;
  k.box(.5, W - .5, .6, D - .5, 0, y, i % 2 ? BOARD : '#a3917a');
  if (i % 2) k.hip(.05, W - .05, .05, D - .05, y - .1, y + 2.3, t, .44); else k.gable(.05, W - .05, .05, D - .05, y - .1, y + 2.5, t, CREAM, i === 2 ? 'x' : 'z');
  k.panel(W / 2 - .6, W / 2 + .6, .58, 0, 2.15, DARK);
  for (const x of [W * .2, W * .8]) k.panel(x - .45, x + .45, .58, 1.1, 2.2, GLASS);
}

/** The concert café's west wall beside the minaret: three arched windows, a red-tiled parapet and its name. */
function cafeWest(k, W, lettering) {
  for (let i = 0; i < 3; i++) { const x = 2.9 + i * 4.3; k.arch(x, .06, 5, 6.6, 1.7, TIMBER); k.arch(x, .04, 5.1, 6.6, 1.45, GLASS); }
  k.panel(.05, W - .05, .07, 4.3, 4.55, CREAM);
  for (let i = 0; i < 16; i++) { const x = .3 + i * (W - .6) / 16; k.box(x, x + (W - .6) / 32, .03, .1, 9.3, 9.9, '#a05a42'); }
  lettering((t, ...p) => k.face(t, ...p), 'CAFE CONCERT', W / 2, 7.75, .03, 8.6, .8, '#9d8a6c', 'block');
}

export function turkishPlate98(record, datum, bottom, api, lettering) {
  const p = record.parts, by = id => p.filter(q => q.plate98 === id);
  const at = (q, fn) => { const [a, b, , d] = q.pts, W = hypot(b[0] - a[0], b[1] - a[1]), D = hypot(d[0] - a[0], d[1] - a[1]); fn(kit(a, Math.atan2(b[1] - a[1], b[0] - a[0]), api, datum), W, D); };
  for (const q of by('skylit')) at(q, skylitHall);
  for (const q of by('mosque')) at(q, mosque);
  for (const q of by('minaret')) at(q, tallMinaret);
  for (const q of by('obelisk')) at(q, obelisk);
  for (const q of by('bazaar')) at({ pts: [2, 3, 0, 1].map(i => q.pts[i]) }, bazaarHall);   // its record starts at the rear corner
  for (const q of by('striped')) at(q, stripedHall);
  by('hut').forEach((q, i) => at(q, (k, W, D) => hut(k, W, D, i)));
  for (const q of by('cafe')) at(q, (k, W) => cafeWest(k, W, lettering));
}

/** The plain white house south of the panorama drum. */
export function panoramaAnnex(record, datum, bottom, api) {
  const q = record.parts.find(p => p.plate98 === 'annex'); if (!q) return;
  const [a, b, , d] = q.pts, W = hypot(b[0] - a[0], b[1] - a[1]), D = hypot(d[0] - a[0], d[1] - a[1]), k = kit(a, Math.atan2(b[1] - a[1], b[0] - a[0]), api, datum);
  k.box(.15, W - .15, .15, D - .15, 0, 14.4, WHITE, '#6d6359'); k.box(.02, W - .02, .02, D - .02, 14.4, 14.9, CREAM, '#6d6359');
  for (const [x, y] of [[3.2, 10], [1.8, 5.2], [3.9, 5.2], [6, 5.2], [8.1, 5.2], [3.2, 1.4], [6.4, 1.4]]) { k.panel(x - .5, x + .5, .12, y, y + 1.7, TIMBER); k.panel(x - .4, x + .4, .1, y + .1, y + 1.6, GLASS); }
}

/* ------------------------------------------------------------ Barre Sliding Railway */
export function slidingRailway(record, datum, bottom, api) {
  const [p, b] = record.parts[0].pts, full = hypot(b[0] - p[0], b[1] - p[1]), W = full - .04;
  const u = [(b[0] - p[0]) / full, (b[1] - p[1]) / full], a = [p[0] + .02 * u[0] - .01 * u[1], p[1] + .02 * u[1] + .01 * u[0]];   // just inside the record's own corner
  const k = kit(a, Math.atan2(b[1] - a[1], b[0] - a[0]), api, datum), D = 5, deck = 4.6, light = api.light;
  // the walkway and its two rails, each a pale timber beam the car's shoes ran on
  k.box(0, W, .2, D - .2, deck - .3, deck, '#8c7c67', '#a39680');
  for (const z of [.2, D - .2]) { k.box(0, W, z - .12, z + .12, deck - .55, deck + .12, '#c9bda6'); }
  for (const z of [1.55, 3.25]) k.box(0, W, z - .16, z + .16, deck, deck + .32, '#6c6a66', '#b9b4a9');
  k.box(0, W, 2.25, 2.55, deck, deck + .24, '#54514d');       // the water main between them
  const bays = Math.round(W / 4), step = W / bays;
  for (let i = 0; i <= bays; i++) {
    const x = Math.min(W - .12, Math.max(.12, i * step));
    for (const z of [.35, D - .35]) { k.box(x - .11, x + .11, z - .11, z + .11, 0, deck - .3, TIMBER); if (!light) k.box(x - .05, x + .05, z > 1 ? D - .17 : .07, z > 1 ? D - .07 : .17, deck + .1, deck + 1.05, '#d8cdb8'); }
    if (!light && i < bays) for (const z of [.35, D - .35]) { const c = i % 2 ? [.3, deck - .5] : [deck - .5, .3], l = x + .08, r = Math.min(W - .1, x + step) - .08; k.beam(l, c[0], r, c[1], .12, z, '#5d4a3a'); k.beam(r, c[1], l, c[0], .12, z + .01, '#5d4a3a'); }
    k.box(x - .08, x + .08, .35, D - .35, deck - .5, deck - .3, TIMBER);
  }
  for (const z of [.12, D - .12]) for (const y of light ? [1.02] : [.55, 1.02]) k.box(0, W, z - .035, z + .035, deck + y, deck + y + .07, '#d8cdb8');
  // the boarded side toward the village
  if (!light) k.face('#54463a', [W, 2.4, .36], [0, 2.4, .36], [0, deck - .55, .36], [W, deck - .55, .36]);
  k.panel(0, W, .34, 2.4, deck - .55, '#4a3e35');
}

/** The railway's platform and steps, a wider deck on its north side at the west end. */
export function slidingStation(record, datum, bottom, api) {
  const [a, b, , d] = record.parts[1].pts, W = hypot(b[0] - a[0], b[1] - a[1]) - .03, D = hypot(d[0] - a[0], d[1] - a[1]) - .03;
  const k = kit(a, Math.atan2(b[1] - a[1], b[0] - a[0]), api, datum), deck = 4.6;
  k.box(6, W, .1, D, deck - .25, deck, '#8c7c67', '#a39680');
  for (let x = 6.2; x < W; x += 4) k.box(x - .1, x + .1, .2, .4, 0, deck - .25, TIMBER);
  const n = api.light ? 9 : 24;
  for (let i = 0; i < n; i++) { const x = .1 + 5.9 * i / n, y = deck * (i + 1) / n; k.box(x, x + 5.9 / n + .02, .3, D - .3, Math.max(.02, y - deck / n), y - .005, '#9a8b75'); }
  for (const y of [.55, 1.02]) k.box(6, W, .1, .17, deck + y, deck + y + .07, '#d8cdb8');
  for (let x = 6.05; x < W; x += 2) k.box(x, x + .08, .1, .18, deck, deck + 1.05, '#d8cdb8');
}

/* ----------------------------------------------------------------- German Village */
/** Crossed timbers over plaster on a front between x = l and r. */
function framing(k, l, r, z, y, h, n) {
  k.panel(l, r, z, y, y + .2, TIMBER); k.panel(l, r, z, h - .22, h, TIMBER);
  for (let i = 0; i <= n; i++) { const x = l + (r - l) * i / n; k.panel(Math.max(l, x - .1), Math.min(r, x + .1), z, y, h, TIMBER); }
}
/** The concert hall set at an angle behind the fence: pale roof, timbered gable, a cross gable with a great fan window. */
export function germanHall(part, datum, api) {
  const [a, b, , d] = part.pts, W = hypot(b[0] - a[0], b[1] - a[1]), D = hypot(d[0] - a[0], d[1] - a[1]);
  const k = kit(a, Math.atan2(b[1] - a[1], b[0] - a[0]), api, datum), f = 3.2, eave = 3.2, ridge = 8.2, mid = (f + D - .3) / 2;
  k.box(.8, W - .8, f + .7, D - 1, 0, eave, WHITE);
  framing(k, .8, W - .8, f + .68, .1, eave, 22);
  for (let i = 0; i < 22; i++) { const x = .8 + (i + .5) * (W - 1.6) / 22; if (Math.abs(x - W * .57) > 6.6) k.panel(x - .8, x + .8, f + .66, 1.5, 2.8, '#8f9a98'); }
  k.gable(.1, W - .1, f, D - .3, eave, ridge, PALE_ROOF, WHITE, 'x');
  // west gable: collar, posts, an arched fan and braces
  for (const [x, s] of [[.08, -1], [W - .08, 1]]) {
    const z0 = s < 0 ? D - .3 : f, z1 = s < 0 ? f : D - .3, slope = z => eave + (ridge - eave) * (1 - Math.abs(z - mid) / (mid - f));
    const post = (z, y, h, w = .1) => { const p = s < 0 ? z + w : z - w, q = s < 0 ? z - w : z + w; k.side(x + s * .03, p, q, y, h, TIMBER); };
    for (let i = 1; i < 10; i++) { const z = z0 + (z1 - z0) * i / 10; post(z, eave, slope(z) - .1); }
    const wallX = s < 0 ? .78 : W - .78, zs = s < 0 ? [D - 1, f + .7] : [f + .7, D - 1];
    k.side(x + s * .035, z0, z1, eave - .1, eave + .16, TIMBER);
    for (let i = 0; i <= 8; i++) { const z = zs[0] + (zs[1] - zs[0]) * i / 8, w = s < 0 ? -.1 : .1; k.side(wallX + s * .02, z - w, z + w, 0, eave, TIMBER); }
  }
  // cross gable
  const c = W * .57, gw = 8.6, w = 5.9, z = .5, low = 4.1, apex = 10, back = mid, wall = low + (apex - low) * (1 - w / gw) - .15;
  k.side(c + w, z + 1, f + 2, 0, wall, WHITE); k.side(c - w, f + 2, z + 1, 0, wall, WHITE);
  k.face(WHITE, [c - w, 0, z + 1], [c + w, 0, z + 1], [c + w, wall, z + 1], [c, apex - .2, z + 1], [c - w, wall, z + 1]);
  for (const s of [-1, 1]) { const p = [c + s * gw, low, z], q = [c, apex, z], r = [c, apex, back], t = [c + s * gw, low, back]; s > 0 ? k.face(PALE_ROOF, p, t, r, q) : k.face(PALE_ROOF, t, p, q, r); k.beam(s < 0 ? c - gw : c, s < 0 ? low - .05 : apex - .1, s < 0 ? c : c + gw, s < 0 ? apex - .1 : low - .05, .32, z + .02, TIMBER); }
  framing(k, c - w, c + w, z + .97, .2, wall, 6);
  k.panel(c - 3.4, c + 3.4, z + .96, 7.1, 7.3, TIMBER);
  k.arch(c, z + .95, 1.9, 2.9, 5.4, TIMBER); k.arch(c, z + .93, 2, 2.9, 5, GLASS);
  if (!api.light) {
    for (let i = 1; i < 8; i++) k.beam(c, 2.9, c + 2.45 * cos(PI * i / 8), 2.9 + 2.45 * sin(PI * i / 8), .07, z + .91, WHITE);
    for (const s of [-1, 1]) for (const [x0, y0, x1, y1] of [[3.1, .4, 5.7, 2.2], [3.1, 2.2, 5.7, .4], [3.1, 2.6, 5.7, 4.9], [3.1, 4.9, 5.7, 2.6], [.4, 9, 2.8, 7.4], [.2, 7.4, 2.4, 8.6]]) { const l = s > 0 ? x0 : -x1, r = s > 0 ? x1 : -x0; k.beam(c + l, s > 0 ? y0 : y1, c + r, s > 0 ? y1 : y0, .12, z + .96, TIMBER); }
  }
  k.box(c - .06, c + .06, z + .2, z + .32, apex, apex + 5, TIMBER);
}
/** Low dark-roofed serving sheds between the hall and the viaduct fence. */
export function germanShed(part, datum, api, i) {
  const [a, b, , d] = part.pts, W = hypot(b[0] - a[0], b[1] - a[1]), D = hypot(d[0] - a[0], d[1] - a[1]);
  const k = kit(a, Math.atan2(b[1] - a[1], b[0] - a[0]), api, datum);
  const y = W > 14 ? 3.6 : 2.6;
  k.box(.5, W - .5, .5, D - .5, 0, y, WHITE); framing(k, .5, W - .5, .48, 0, y, 4);
  i % 2 ? k.hip(.05, W - .05, .05, D - .05, y - .1, y + 1.6, '#4f453d', .46) : k.gable(.05, W - .05, .05, D - .05, y - .1, y + 1.7, '#4f453d', WHITE, 'x');
}
/** The thatched peasant house: its roof sweeps low at the north, with a half-hipped timber gable to the walk. */
export function germanPeasantHouse(part, datum, api) {
  const [a, b, , d] = part.pts, L = hypot(b[0] - a[0], b[1] - a[1]), D = hypot(d[0] - a[0], d[1] - a[1]), light = api.light;
  const k = kit(a, Math.atan2(b[1] - a[1], b[0] - a[0]), api, datum), c = D / 2, e = L - .2, g = L - .9, thatch = '#7b6a54', T2 = '#857259';   // x north to south, z west to east
  for (const s of [0, 1]) {
    const z = q => s ? D - q : q, p = [[.1, 3.2, z(.2)], [e, 5, z(.2)], [e, 8.2, z(4.4)], [L - 3, 11.6, c], [5.2, 11.6, c]];
    k.face(thatch, ...(s ? p.reverse() : p));
    const w = [[.9, 0, z(1)], [g, 0, z(1)], [g, 5.4, z(1)], [.9, 3.9, z(1)]]; k.face(WHITE, ...(s ? w.reverse() : w));
  }
  k.face(T2, [.1, 3.2, D - .2], [.1, 3.2, .2], [5.2, 11.6, c]); k.face(T2, [e, 8.2, 4.4], [e, 8.2, D - 4.4], [L - 3, 11.6, c]);
  k.side(.9, D - 1, 1, 0, 3.9, WHITE);
  k.face(WHITE, [g, 0, 1], [g, 0, D - 1], [g, 5.4, D - 1], [g, 8.1, D - 4.5], [g, 8.1, 4.5], [g, 5.4, 1]);
  const at = (z, y, t, h, i = 1) => k.side(g + .025 * i, z, t, y, h, i === 1 ? TIMBER : GLASS);
  for (const y of [.02, 2.7, 5.1]) at(1, y, D - 1, y + .24); at(3, 7.9, D - 3.9, 8.1);
  for (let i = 0; i <= 8; i++) { const z = 1.1 + i * (D - 2.2) / 8; at(z - .1, 0, z + .1, i % 8 ? 7.6 : 5.3); }
  for (let i = 0; i < 8; i += 1) { const z = 1.1 + (i + .5) * (D - 2.2) / 8; if (i % 3 !== 1) { at(z - .5, .95, z + .5, 2.3, 2); at(z - .5, 3.3, z + .5, 4.7, 2); } }
  k.side(g + .05, c - .8, c + .8, 5.7, 7.2, GLASS);
  framing(k, .9, g, .97, .1, 3.9, 10);
  if (!light) for (const x of [4, 10.5, 15, 19]) { k.panel(x - .7, x + .7, .95, 1.2, 2.7, TIMBER); k.panel(x - .55, x + .55, .93, 1.35, 2.55, GLASS); }
  for (const [x, y] of [[4.9, 5.2], [9, 8.6]]) { const z = .2 + (y - 3.6) * .87; k.box(x - .55, x + .55, z - .2, z + 1.1, y, y + 1.1, TIMBER, thatch); }
  k.box(15.4, 16.5, c - .5, c + .5, 10.8, 13.6, '#5a4238');
}
