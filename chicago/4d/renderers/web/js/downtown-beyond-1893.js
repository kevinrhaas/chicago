// SPDX-License-Identifier: GPL-3.0-or-later
// The city past the edge of the mapped downtown: the streets west of Dearborn and south of Van Buren,
// with plain period fronts, and lower masses out to the haze. Chicago was built up for miles here in
// 1893; this stands where no surveyed lot has been laid yet.
//
// Everything gives way to the scene document. A street the document holds is not repeated, and no
// building here stands on one of its lots or roads, so a block drops out when it is surveyed.
//
// Lines: the city's street centre lines (data/sources/chicago_street_center_lines.json), moved a few
// metres to meet the 1892 registration at Dearborn. The buildings of Printing House Row, the Post
// Office, the Union League Club, the Phenix and the Board of Trade take their place, frontage, storeys
// and height from Rand, McNally's 1893 guide (rand_mcnally_1893_downtown_views). Every other lot, and
// the face of every building, is reconstructed.
import * as THREE from 'three';
import { createDowntownFronts } from './downtown-fronts-1893.js';

const GUIDE = ['rand_mcnally_1893_downtown_views', 'chicago_street_center_lines'];
const WALL = 10.9;
// Centre lines: an avenue as [north, east] and a cross street as [east, north].
const AVENUES = {
  clark: ['Clark Street', [[6, 580], [-253, 583], [-531, 585], [-816, 589], [-1096, 592], [-1362, 597], [-1616, 600], [-2153, 610], [-2700, 614]]],
  lasalle: ['La Salle Street', [[6, 457], [-253, 459], [-532, 463], [-816, 467], [-957, 469]]],
  pacific: ['Pacific Avenue', [[-957, 504], [-1097, 508], [-1362, 512], [-1618, 516]]],
  fifth: ['Fifth Avenue', [[6, 334], [-252, 338], [-533, 341], [-817, 345], [-1099, 348], [-1362, 351], [-1620, 354]]],
  franklin: ['Franklin Street', [[6, 212], [-252, 215], [-533, 218], [-818, 222], [-1100, 225], [-1364, 230], [-1622, 233]]],
};
const CROSS = {
  lake: ['Lake Street', [[100, -114], [701.81, -117]]], randolph: ['Randolph Street', [[100, -254.9], [704.95, -256.86]]],
  washington: ['Washington Street', [[100, -385.5], [705.31, -388.26]]], madison: ['Madison Street', [[100, -526], [709.81, -522.56]]],
  monroe: ['Monroe Street', [[100, -680.5], [710.23, -674.93]]], adams: ['Adams Street', [[100, -817], [710.61, -811.93]]],
  jackson: ['Jackson Street', [[100, -954.5], [713.74, -950.39]]], van_buren: ['Van Buren Street', [[100, -1095.5], [715.5, -1090.22]]],
  harrison: ['Harrison Street', [[100, -1368], [717.5, -1362], [846.6, -1362.4]]], polk: ['Polk Street', [[100, -1624], [722, -1612], [851.9, -1610]]],
};
const along = (list, t) => { // linear between, and on past the ends
  let k = 1; const up = list[1][0] > list[0][0];
  while (k < list.length - 1 && (up ? t > list[k][0] : t < list[k][0])) k++;
  const [a, x] = list[k - 1], [b, y] = list[k];
  return x + (y - x) * (t - a) / (b - a);
};
const northOf = (key, e) => along(CROSS[key][1], e);
const meet = (avenue, key) => { let n = northOf(key, 600), e = 0; for (let i = 0; i < 3; i++) { e = along(avenue, n); n = northOf(key, e); } return [e, n]; };
const DEARBORN = [[-1090.22, 715.5], [-1362, 717.5], [-1612, 722]];
const CUSTOM = [[-950.6, 678.5], [-1090.5, 680], [-1362, 680.5], [-1612.7, 684]], PLYMOUTH = [[-1092.3, 760], [-1362.1, 761.5], [-1611.4, 764]];

/** Streets a visitor can reach, as [east, north, east, north, key, name, curb, wall]. */
function reachable() {
  const out = [], run = (points, key, name, ...width) => points.slice(1).forEach((p, i) => out.push([...points[i], ...p, key, name, ...width]));
  const cross = ['van_buren', 'harrison', 'polk'];
  run([[715.5, -1090.22], ...['harrison', 'polk'].map(k => meet(DEARBORN, k))], 'beyond_dearborn', 'Dearborn Street');
  run(['jackson', ...cross].map(k => meet(CUSTOM, k)), 'custom_house_place', 'Custom House Place', 3.4, 6.2);
  run([[759.9, -1088.1], ...['harrison', 'polk'].map(k => meet(PLYMOUTH, k))], 'plymouth_place', 'Plymouth Place', 3.4, 6.2);
  for (const key of Object.keys(CROSS)) {
    const [name, line] = CROSS[key], ends = [meet(AVENUES.clark[1], key)], south = cross.includes(key);
    if (south || key === 'jackson') ends.push(meet(CUSTOM, key));
    ends.push(south && key !== 'van_buren' ? meet(DEARBORN, key) : line[1]);
    if (south && key !== 'van_buren') ends.push(meet(PLYMOUTH, key), line[2]);
    run(ends, 'beyond_' + key, name);
  }
  return out;
}
/** Streets seen from a distance only. */
function distant() {
  const out = [], cross = Object.keys(CROSS);
  for (const key of Object.keys(AVENUES)) {
    const line = AVENUES[key][1], stops = cross.filter(k => { const n = northOf(k, 400); return n <= line[0][0] + 9 && n >= line.at(-1)[0] - 9; });
    for (let i = 1; i < stops.length; i++) out.push([...meet(line, stops[i - 1]), ...meet(line, stops[i])]);
  }
  for (const key of cross) out.push([118, northOf(key, 118), ...meet(AVENUES.clark[1], key)]);
  return out;
}

// ---- what the document already holds --------------------------------------------------------

const bounds = (pts) => { let b = [1e9, 1e9, -1e9, -1e9]; for (const [x, y] of pts) b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)]; return b; };
/** Two convex plans share ground (separating axis, with a hand's breadth to spare). */
function share(a, b) {
  for (const poly of [a, b]) for (let i = 0; i < poly.length; i++) {
    const [x, y] = poly[i], [u, v] = poly[(i + 1) % poly.length], l = Math.hypot(u - x, v - y) || 1, m = [(v - y) / l, (x - u) / l];
    const span = (p) => { const s = p.map(q => q[0] * m[0] + q[1] * m[1]); return [Math.min(...s), Math.max(...s)]; };
    const [p, q] = span(a), [r, s] = span(b);
    if (q <= r + .12 || s <= p + .12) return false;
  }
  return true;
}
const band = ([a, b, c, d], w) => { const l = Math.hypot(c - a, d - b), x = (d - b) / l * w, y = (a - c) / l * w; return [[a - x, b - y], [a + x, b + y], [c + x, d + y], [c - x, d - y]]; };
function held(doc) {
  const plans = [...(doc.downtown_fronts ?? []), ...(doc.south_fronts ?? [])].map(f => f.pts);
  for (const p of doc.city_places ?? []) {
    const a = p.deg * Math.PI / 180, place = ([u, v]) => [p.e + u * Math.cos(a) - v * Math.sin(a), p.n + u * Math.sin(a) + v * Math.cos(a)];
    for (const part of p.parts ?? []) { const [w, s, e, n] = bounds(part.ring); plans.push([[w, s], [e, s], [e, n], [w, n]].map(place)); }
  }
  const rows = doc.batches.filter(b => b.map_street).flatMap(b => b.rows.map(r => ({ r, w: b.width_m / 2 })));
  for (const { r, w } of rows) plans.push(band(r, w + .6));
  return { rows, plans };
}
const taken = (plans, pts) => { const b = bounds(pts); return plans.some(p => { const c = p.box ??= bounds(p); return c[0] < b[2] && b[0] < c[2] && c[1] < b[3] && b[1] < c[3] && share(p, pts); }); };
/** The document already has a street along most of this row. */
function repeated(rows, [a, b, c, d], tries = [.25, .5, .75]) {
  const l = Math.hypot(c - a, d - b), t = [(c - a) / l, (d - b) / l];
  return tries.filter(k => rows.some(({ r: [e, n, u, v] }) => {
    const m = Math.hypot(u - e, v - n), s = [(u - e) / m, (v - n) / m], x = a + (c - a) * k - e, y = b + (d - b) * k - n;
    const on = x * s[0] + y * s[1];
    return Math.abs(t[0] * s[0] + t[1] * s[1]) > .95 && Math.abs(x * s[1] - y * s[0]) < 16 && on > -2 && on < m + 2;
  })).length > 1;
}

// ---- the lots -------------------------------------------------------------------------------

const chance = (...k) => { const s = Math.sin(k.reduce((a, x, i) => a + x * (12.9898 + 65.2 * i), 4.7)) * 43758.5453; return s - Math.floor(s); };
const FEET = .3048;
function lots() {
  const out = [], plain = 'A plain front of the period. No photograph or survey of this lot has been read; its width, height and face are reconstructed.';
  // One building between two avenue faces, from `north` down to `south`.
  const add = (id, label, note, [west, east], north, south, faces, stories, height, style) => {
    const pts = [[west(south), south], [east(south), south], [east(north), north], [west(north), north]];
    out.push({ id: 'downtown_1893_beyond_' + id, label, note, confidence: 'reconstructed', source_ids: GUIDE, e: pts.reduce((a, p) => a + p[0], 0) / 4, n: (north + south) / 2, pts, faces, stories, height_m: height, style, plain: note === plain });
  };
  const line = (list, d) => (n) => along(list, n) + d, at = (e) => () => e;
  const west = [line(CUSTOM, 6.5), line(DEARBORN, -WALL)], east = [line(DEARBORN, WALL), line(PLYMOUTH, -6.5)];
  const named = (id, label, note, span, north, frontage, faces, stories, feet, style) => add(id, label, note + ' The face is reconstructed.', span, north, north - frontage * FEET, faces, stories, feet * FEET, style);
  const both = [1, 3];
  named('girard', 'Girard Building', 'At 298 to 306 Dearborn Street: 100 feet of front, seven storeys and 80 feet high, built in 1888.', west, -1126, 100, both, 7, 80, 'brick');
  named('monon', 'Monon Building', 'At 320 to 326 Dearborn Street: 75 feet of front, thirteen storeys and 160 feet high, built in 1890 for the Monon railroad.', west, -1190.4, 75, both, 13, 160, 'steel');
  named('caxton', 'Caxton Building', 'At 328 to 334 Dearborn Street: 80 feet of front, twelve storeys and 150 feet high, built in 1890 for printers and binders.', west, -1213.4, 80, both, 12, 150, 'brick');
  named('pontiac', 'Pontiac Building', 'At the northwest corner of Dearborn and Harrison Streets: 100 feet of front and fourteen storeys. The guide gives no height.', west, -1320.6, 100, [0, 1, 3], 14, 165, 'brick');
  named('old_colony', 'Old Colony Building', 'At the southeast corner of Dearborn and Van Buren Streets: 148 feet of front, seventeen storeys and 210 feet high, finished in 1893. Its round corner bays are not drawn.', east, -1102.4, 148, [1, 2, 3], 17, 210, 'stone');
  named('manhattan', 'Manhattan Building', 'At 317 to 321 Dearborn Street: 150 feet of front, sixteen storeys and 200 feet high, built in 1890.', east, -1163, 150, both, 16, 200, 'steel');
  named('como', 'Como Block', 'At 323 and 325 Dearborn Street: 40 feet of front, eight storeys and 95 feet high, built in 1888.', east, -1208.9, 40, both, 8, 95, 'brick');
  named('ellsworth', 'Ellsworth Building', 'At 353 to 359 Dearborn Street: 71 feet of front, fourteen storeys and 170 feet high, built in 1892.', east, -1275, 71, both, 14, 170, 'steel');
  named('donohue', 'Donohue and Henneberry Building', 'At 407 to 425 Dearborn Street, before the Dearborn Station: 180 feet of front and 120 feet high.', east, -1545, 180, [0, 1, 3], 8, 120, 'brick');
  named('dearborn_station', 'Dearborn Station', 'At the head of Dearborn Street on Polk Street: 212 feet of front, three storeys and 80 feet high, with a tower of 166 feet, built in 1885.', [at(689.7), at(754.3)], -1623.5, 80, [1, 2, 3], 3, 80, 'brick');
  named('union_league', 'Union League Club', 'At 110 to 114 Jackson Street: 100 feet of front, 60 feet deep, five storeys and 100 feet to the roof, built in 1887.', [line(CUSTOM, -6.5 - 100 * FEET), line(CUSTOM, -6.5)], -962, 60, [1, 2], 5, 100, 'mansard');
  named('phenix', 'Phenix Building', 'At the southwest corner of Clark and Jackson Streets: 50 feet on Clark and 217 on Jackson, thirteen storeys, built in 1886. The height is read from a later photograph of the Monadnock.', [line(AVENUES.pacific[1], WALL), line(AVENUES.clark[1], -WALL)], -962.6, 50, [1, 2, 3], 13, 180, 'mansard');
  named('post_office', 'Post Office and Custom House', 'In the middle of the square between Adams, Clark, Jackson and Dearborn Streets: 212½ by 305 feet, four storeys and 102 feet to the roof, of Buena Vista sandstone.', [at(618.4), at(683.2)], -834.5, 305.2, [0, 1, 2, 3], 4, 102, 'mansard');
  named('board_of_trade', 'Board of Trade Building', 'At the head of La Salle Street on Jackson Street: 175 by 225 feet and nine storeys, with a clock tower of 322 feet. The height of the main block is an estimate.', [at(440), at(493.3)], -964, 225, [1, 2, 3], 9, 150, 'stone');
  // The corner roof stands in the foreground of the south view of the Monadnock, 17.8 m over the street.
  add('van_buren_corner', 'Corner of Dearborn and Van Buren Streets', 'Its flat roof and height are read from a later photograph of the Monadnock. The fronts are reconstructed.', west, -1102, -1126, [1, 2, 3], 5, 17.8, 'soot');
  add('van_buren_gables', 'Corner of Van Buren Street and Custom House Place', 'A gabled building about 24 m high stands here in a later photograph of the Monadnock. Its faces are reconstructed.', [line(CUSTOM, -33), line(CUSTOM, -6.5)], -1052, -1079.5, [0, 1], 5, 24, 'mansard');
  // Rows of plain lots: [name, faces west-to-east, from, to, outward faces, tallest].
  const styles = ['soot', 'stone', 'brick', 'mansard', 'soot', 'steel'];
  const row = (name, span, north, south, faces, tall = 6) => {
    const count = Math.max(1, Math.round((north - south) / 17)), cut = Array.from({ length: count + 1 }, (_, i) => north + (south - north) * (i + (i && i < count ? .5 * chance(north, i) - .25 : 0)) / count);
    for (let i = 0; i < count; i++) {
      const stories = 3 + Math.floor(chance(i, south) * (tall - 2));
      add(name + '_' + i, 'Commercial building', plain, span, cut[i], cut[i + 1], faces, stories, 1.9 + stories * (3.6 + .5 * chance(south, i, 3)), styles[Math.floor(chance(i, north, 7) * 6)]);
    }
  };
  const P = [line(PLYMOUTH, 6.5), line(PLYMOUTH, 30)], C = [line(CUSTOM, -30), line(CUSTOM, -6.5)];
  row('dearborn_w1', west, -1156.5, -1190.4, both); row('dearborn_w2', west, -1237.8, -1320.6, both, 8); row('dearborn_w3', west, -1373, -1601, both);
  row('dearborn_e1', east, -1147.5, -1163, both, 7); row('dearborn_e2', east, -1221.1, -1275, both, 7); row('dearborn_e3', east, -1296.6, -1351, both, 7); row('dearborn_e4', east, -1373, -1545, both);
  row('plymouth_1', P, -1103, -1351, [3]); row('plymouth_2', P, -1373, -1601, [3], 5);
  row('state_w', [() => 805.5, (n) => 823.1 + (n + 1096) * -.0304], -1103, -1254, [1]);
  row('custom_1', C, -980.3, -1052, [1]); row('custom_2', C, -1102, -1351, [1], 5); row('custom_3', C, -1373, -1601, [1], 4);
  return out;
}

// ---- plain masses with windows in their surface ----------------------------------------------

const TONES = ['#8a6350', '#98796a', '#a3907a', '#7d5a4b', '#a89a86', '#8c7464', '#6f5a50'].map(c => new THREE.Color(c)), ROOF = new THREE.Color('#5f5a53');
class Masses {
  constructor() { this.p = []; this.n = []; this.c = []; this.uv = []; }
  quad(a, b, c, d, tone, u, v) {
    const x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], y = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const m = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = Math.hypot(...m);
    for (const [q, s, t] of [[a, 0, 0], [b, u, 0], [c, u, v], [a, 0, 0], [c, u, v], [d, 0, v]]) { this.p.push(...q); this.n.push(m[0] / l, m[1] / l, m[2] / l); this.c.push(tone.r, tone.g, tone.b); this.uv.push(s, t); }
  }
  /** A flat-roofed block, or one with a pointed roof. */
  box(pts, base, height, tone, point = 0) {
    const top = base + height, w = (k) => { const p = pts[k], q = pts[(k + 1) % 4]; return Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 3.7)); };
    for (let k = 0; k < 4; k++) { const [a, b] = pts[k], [c, d] = pts[(k + 1) % 4]; this.quad([a, base - .4, -b], [c, base - .4, -d], [c, top, -d], [a, top, -b], tone, w(k), Math.max(1, Math.round(height / 3.8))); }
    const at = ([e, n]) => [e, top, -n];
    if (!point) return this.quad(at(pts[0]), at(pts[1]), at(pts[2]), at(pts[3]), ROOF, 0, 0);
    const peak = [pts.reduce((a, p) => a + p[0], 0) / 4, top + point, -pts.reduce((a, p) => a + p[1], 0) / 4];
    for (let k = 0; k < 4; k++) this.quad(at(pts[k]), at(pts[(k + 1) % 4]), peak, peak.map((x, i) => x + (i === 1 ? .01 : 0)), ROOF, 0, 0);
  }
  mesh(material, name) {
    const g = new THREE.BufferGeometry();
    for (const [key, list, size] of [['position', this.p, 3], ['normal', this.n, 3], ['color', this.c, 3], ['uv', this.uv, 2]]) g.setAttribute(key, new THREE.Float32BufferAttribute(list, size));
    g.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(this.p.length / 3).fill(1), 1));
    const mesh = new THREE.Mesh(g, material); mesh.name = name; mesh.receiveShadow = true;
    return mesh;
  }
}
/** One window to a tile: a lintel, two sashes and a sill in a wall. */
function windows() {
  const pixels = new Uint8Array(32 * 32 * 4);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    const in_ = x > 8 && x < 23 && y > 7 && y < 26, trim = x > 6 && x < 25 && (y > 25 && y < 29 || y > 4 && y < 8), bar = x === 16 || y === 17;
    const v = in_ ? (bar ? 120 : 62 + y) : trim ? 255 : 226, k = (y * 32 + x) * 4;
    pixels[k] = pixels[k + 1] = pixels[k + 2] = v; pixels[k + 3] = 255;
  }
  const map = new THREE.DataTexture(pixels, 32, 32);
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.generateMipmaps = true; map.minFilter = THREE.LinearMipMapLinearFilter; map.magFilter = THREE.LinearFilter; map.anisotropy = 4; map.needsUpdate = true;
  return map;
}

/** Streets and buildings to add to a scene document: `rows` to pave, `far` roads and `grounds` to lay flat,
 *  `fronts` for the generic front drawing. */
export function beyondDowntown(doc, detail) {
  const { rows, plans } = held(doc), light = detail === 'light';
  const near = reachable().filter(r => !repeated(rows, r)), far = distant().filter(r => !repeated(rows, r));
  const roads = [...near.map(r => band(r, (r[6] ?? 6) + .5)), ...far.map(r => band(r, 6.5))];
  const fronts = [], boxes = [], stands = new Set(); // Light shows every one of these lots as a mass
  for (const f of lots()) {
    if (taken(plans, f.pts)) continue;
    plans.push(f.pts);
    stands.add(f.id.slice(21));
    if (light) boxes.push({ pts: f.pts, height: f.height_m }); else fronts.push(f);
  }
  const square = (e, n, r) => [[e - r, n - r], [e + r, n - r], [e + r, n + r], [e - r, n + r]];
  if (stands.has('dearborn_station')) boxes.push({ pts: square(722, -1630, 3.9), height: 41, point: 9.6 });
  if (stands.has('board_of_trade')) boxes.push({ pts: square(466.6, -971, 7), height: 78, point: 20 });
  // Blocks between the streets, filled round the edge with lots of uneven size and height.
  const cols = [[118, 118], ...['franklin', 'fifth', 'lasalle', 'clark'].map(k => [k, k])], keys = Object.keys(CROSS), grounds = [];
  const edge = (col, key) => (typeof col === 'number' ? [col, northOf(key, col)] : meet(col === 'lasalle' && northOf(key, 480) < -960 ? AVENUES.pacific[1] : AVENUES[col][1], key));
  const right = (key) => (['van_buren', 'harrison', 'polk'].includes(key) ? meet(CUSTOM, key) : CROSS[key][1][1]);
  for (let j = 0; j < keys.length - 1; j++) for (let i = 0; i < cols.length; i++) {
    const last = i === cols.length - 1, [north, south] = [keys[j], keys[j + 1]];
    // South of Jackson the third street in from the west is Pacific Avenue.
    const c = (k, key) => (k < cols.length ? edge(cols[k][0], key) : right(key));
    const ring = [c(i, south), c(i + 1, south), c(i + 1, north), c(i, north)];
    const inset = (d) => { const [sw, se, ne, nw] = ring, x = last && north !== 'van_buren' && north !== 'harrison' ? d : last ? d - 4.7 : d; return [[sw[0] + d, sw[1] + d], [se[0] - x, se[1] + d], [ne[0] - x, ne[1] - d], [nw[0] + d, nw[1] - d]]; };
    grounds.push({ pts: inset(last ? WALL : 6), walk: !last });
    const [sw, se, ne, nw] = inset(WALL), spot = (u, v) => [0, 1].map(k => (sw[k] * (1 - u) + se[k] * u) * (1 - v) + (nw[k] * (1 - u) + ne[k] * u) * v);
    const across = light ? 2 : 5, up = light ? 2 : 6, deep = .24;
    const put = (a, b, c, d) => {
      const pts = [spot(a, b), spot(c, b), spot(c, d), spot(a, d)];
      if (taken(plans, pts) || roads.some(r => share(r, pts))) return;
      const k = chance(i, j, a, b);
      boxes.push({ pts, height: 9 + 17 * k * k + (k > .93 ? 18 : 0) + 4 * chance(a, j, d) });
    };
    for (let k = 0; k < across; k++) { put(k / across, 0, (k + 1) / across, deep); put(k / across, 1 - deep, (k + 1) / across, 1); }
    for (let k = 0; k < up; k++) for (const [a, b] of [[0, deep], [1 - deep, 1]]) put(a, deep + (1 - 2 * deep) * k / up, b, deep + (1 - 2 * deep) * (k + 1) / up);
  }
  // Ground with no street row round it: the lots either side of Plymouth Place.
  for (const [north, south] of [['van_buren', 'harrison'], ['harrison', 'polk']]) {
    const n = north === 'van_buren' ? -1087 : -1362, s = south === 'polk' ? -1611 : -1362;
    for (const [a, b] of [[line0(CUSTOM, 5.8), line0(DEARBORN, -10.4)], [line0(DEARBORN, 10.4), line0(PLYMOUTH, -5.8)], [line0(PLYMOUTH, 5.8), line0([[-1087, 833.9], [-1237, 838.4], [-1388, 848.2], [-1611, 851.9]], -WALL)]])
      grounds.push({ pts: [[a(s), s + WALL], [b(s), s + WALL], [b(n), n - WALL], [a(n), n - WALL]] });
  }
  // The low city out to the haze: the West Side past the river, the streets south of Polk and the North Side.
  const low = [], sheets = [[-1700, -2900, 118, 90], [118, -2900, 797, -1622], [-1700, 350, 980, 1500]];
  for (const [w, s, e, n] of sheets) for (let x = w; x + 90 < e; x += light ? 244 : 122) for (let y = s; y + 90 < n; y += light ? 264 : 132) for (let k = 0; k < (light ? 1 : 3); k++) {
    const r = (q) => chance(x, y, k, q), wide = light ? 130 + 80 * r(1) : 24 + 34 * r(1), d = light ? 140 + 90 * r(2) : 26 + 44 * r(2), a = x + 9 + (light ? 0 : (92 - wide) * r(3)), b = y + 9 + (light ? 0 : (104 - d) * r(4));
    const pts = [[a, b], [a + wide, b], [a + wide, b + d], [a, b + d]];
    if (!taken(plans, pts)) low.push({ pts, height: 7 + 9 * r(5) + (r(6) > .96 ? 16 : 0) });
  }
  return { near, far, grounds, sheets, fronts, boxes, low };
}
const line0 = (list, d) => (n) => along(list, n) + d;

const CITY = { id: 'downtown_1893_beyond', label: 'The city beyond the mapped streets', confidence: 'reconstructed', source_ids: ['chicago_street_center_lines', 'rand_mcnally_1893_downtown_views'],
  note: 'Chicago was built up for miles to the west and south in 1893. These blocks follow the street lines, but their buildings are plain shapes that stand in for lots not yet studied. The South Branch of the river is not drawn.' };

/** The buildings, in the shape the other downtown makers return. */
export function buildBeyond(beyond, ground, confidence, detail) {
  const made = createDowntownFronts(beyond.fronts, ground, confidence, detail);
  for (const { piece } of made.pieces) piece.name = piece.name.replace('context:downtown-1893:', 'context:downtown-beyond:');
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, map: windows(), roughness: .9 });
  material.addEventListener('dispose', () => material.map.dispose());
  confidence?.patch(material);
  for (const [name, list, shadow] of [['blocks', beyond.boxes, true], ['distance', beyond.low, false]]) {
    const g = new Masses();
    list.forEach(({ pts, height, point }, i) => {
      const base = Math.min(...pts.map(p => ground(...p)));
      g.box(pts, base, height, TONES[Math.floor(chance(pts[0][0], pts[0][1]) * TONES.length)], point);
      if (pts[1][0] > 640) made.footprints.push({ id: 'downtown_1893_beyond:' + name + ':' + i, pts, top: base + height });
    });
    const piece = g.mesh(material, 'context:downtown-beyond:' + name);
    piece.castShadow = shadow;
    made.pieces.push({ piece, pick: () => CITY });
  }
  return made;
}
