// SPDX-License-Identifier: GPL-3.0-or-later
// The six rostral columns, each crowned by Neptune: four at the corners where the canals met the Grand
// Basin and two at its lake end (Official Views, 1893, plate 24, and distantly plates 15, 17 and 115).
// Heights and widths are scaled from plate 24 by its fitted camera. The prows and wreaths are read
// from plate 25; their detail and the modelling of the figure are ours.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { skin, limb } from './peristyle-figures-1893.js';
import { sculpture } from './basin-mesh.js';

const STAFF = '#eee4cb', PALE = '#f6eeda', DUSK = '#c9bfa8';
const { PI, sin, cos } = Math;
/** [along, across] of each column. Plate 25 puts the south-west column just north of the bridge, where
 *  the plan leaves no room beside the electric fountain; it stands at the nearest free ground, eight metres west. Two more stood at the lake end, before the corners of Manufactures and
 *  Agriculture (plates 12, 16 and 115; the north one is sighted from plate 115 and Campbell's view). */
export const ROSTRAL = Object.freeze([[141, -87], [215.5, -91], [143.5, 79.5], [212.5, 83.2], [499, -88.7], [499, 91]]);

function column(g, light) {
  const square = (rows, color = STAFF) => {
    for (let j = 1; j < rows.length; j++) for (let k = 0; k < 4; k++) {
      const at = ([h, w], q) => [w * [1, -1, -1, 1][q % 4], h, w * [1, 1, -1, -1][q % 4]];
      if (!rows[j][1]) g.tri(at(rows[j - 1], k + 1), at(rows[j - 1], k), at(rows[j], k), color);
      else if (rows[j - 1][1]) g.quad(at(rows[j - 1], k + 1), at(rows[j - 1], k), at(rows[j], k), at(rows[j], k + 1), color);
      else g.tri(at(rows[j - 1], k), at(rows[j], k), at(rows[j], k + 1), color);
    }
  };
  const turn = (rows, color, n = light ? 10 : 28) => g.lathe([0, 0, 0], rows, color, n);
  square([[-1.9, 2.05], [1.02, 2.05], [1.1, 1.96], [1.1, 1.75], [1.24, 1.75], [1.4, 1.62], [1.5, 1.55]]);
  square([[1.5, 1.55], [3.72, 1.55], [3.8, 1.64], [3.94, 1.64], [4.06, 1.86], [4.22, 1.92], [4.3, 1.92], [4.34, 1.7], [4.34, 0]], PALE);
  for (let k = 0; k < 4; k++) {
    const a = k * PI / 2, o = [sin(a), cos(a)], s = [cos(a), -sin(a)], at = (u, h, d) => [o[0] * d + s[0] * u, h, o[1] * d + s[1] * u];
    if (light) continue;
    // A sunk panel with a wreath and ribbons on each face of the pedestal.
    for (const [p, q] of [[[-1.2, 1.78], [1.2, 1.78]], [[1.2, 1.78], [1.2, 3.5]], [[1.2, 3.5], [-1.2, 3.5]], [[-1.2, 3.5], [-1.2, 1.78]]]) g.rod(at(...p, 1.56), at(...q, 1.56), .05, .05, PALE, 5);
    for (let i = 0; i < 16; i++) { const t = i * PI / 8, v = t + PI / 8; g.rod(at(.46 * cos(t), 2.5 + .46 * sin(t), 1.58), at(.46 * cos(v), 2.5 + .46 * sin(v), 1.58), .1, .1, i % 2 ? STAFF : PALE, 6, false); }
    for (const d of [-1, 1]) for (const [p, q, r] of [[[.3 * d, 2.95], [.75 * d, 3.16], .07], [[.75 * d, 3.16], [1.05 * d, 2.9], .05], [[.2 * d, 2.06], [.5 * d, 1.9], .05]]) g.rod(at(...p, 1.58), at(...q, 1.58), r, r * .6, PALE, 5);
  }
  // An eagle with half-raised wings at each corner of the pedestal (plate 5).
  if (!light) for (let k = 0; k < 4; k++) {
    const t = PI / 4 + k * PI / 2, at = (o, h, w) => [sin(t) * o + cos(t) * w, 4.34 + h, cos(t) * o - sin(t) * w];
    g.oval(at(2.02, .36, 0), [.2, .36, .2], STAFF, 10, 7); g.oval(at(2.12, .74, 0), [.11, .13, .11], PALE, 8, 6); g.rod(at(2.2, .74, 0), at(2.34, .68, 0), .05, .02, DUSK, 5);
    for (const e of [-1, 1]) for (let i = 0; i < 5; i++) g.rod(at(1.95, .5 - .07 * i, .14 * e), at(1.86 - .05 * i, .92 - .2 * i, (.62 + .05 * i) * e), .1, .035, i % 2 ? PALE : STAFF, 6);
  }
  // A swelling band of leaves, the shaft, and a round capital under a square slab.
  turn(light ? [[4.34, 1.38], [4.7, 1.34], [5.3, .9]] : [[4.34, 1.34], [4.5, 1.42], [4.72, 1.34], [4.9, 1.1], [5.1, .98], [5.2, 1.02], [5.3, .9]], PALE);
  if (!light) for (let i = 0; i < 20; i++) { const a = i * PI / 10; g.oval([1.36 * sin(a), 4.56, 1.36 * cos(a)], [.13, .2, .13], i % 2 ? STAFF : PALE, 7, 5); }
  turn([[5.3, .84], [18.5, .76]], STAFF);
  turn(light ? [[18.5, .84], [19, .82], [19.5, 1.3], [19.9, 1.06], [20.4, 1.34]] : [[18.5, .8], [18.62, .86], [18.72, .86], [18.8, .78], [18.95, .8], [19.15, 1.02], [19.3, 1.08], [19.42, 1.3], [19.55, 1.3], [19.62, 1.08], [19.9, 1.06], [20.15, 1.1], [20.3, 1.32], [20.4, 1.34]], PALE);
  if (!light) for (const [n, r, h] of [[22, 1.1, 19.22], [20, 1.16, 20.16]]) for (let i = 0; i < n; i++) { const a = 2 * PI * i / n; g.box([r * sin(a), h, r * cos(a)], [.15, .17, .2], STAFF, a); }
  square([[20.4, 0], [20.4, 1.42], [20.62, 1.5], [20.9, 1.66], [21, 1.68], [21.08, 1.6], [21.08, 0]], PALE);
  turn(light ? [[21.08, .98], [21.3, .84], [22.58, .84], [22.58, 0]] : [[21.08, .98], [21.22, .98], [21.3, .84], [22.34, .76], [22.44, .84], [22.58, .84], [22.58, 0]], STAFF, light ? 8 : 24);
  // Plate 25 shows three tiers of ships' prows on two sides of the shaft. Each is a deep round hull with a
  // high curled stem and three rams, a figure crouched over it and garlands hung along its side; the
  // garlands run round the shaft to a wreath between the tiers.
  for (const h of [8.2, 11.75, 15.1]) for (const d of [-1, 1]) {
    const at = (x, y, z) => [d * x, h + y, z], m = light ? 3 : 8;
    const hull = light ? [[.62, .62, .72, .5], [1.45, .6, .74, .48], [1.95, .14, .34, .82]] : [[.62, .62, .72, .5], [1.05, .68, .78, .44], [1.45, .6, .74, .48], [1.75, .4, .6, .6], [1.95, .14, .34, .82]];
    const ring = ([x, w, deep, sheer]) => Array.from({ length: m + 1 }, (_, i) => { const t = PI * i / m; return at(x, sheer * (1 - sin(t)) - deep * sin(t) * (sin(t) * .35 + .65), w * cos(t)); });
    for (let i = 1; i < hull.length; i++) {
      const p = ring(hull[i - 1]), q = ring(hull[i]);
      for (let k = 0; k < m; k++) g.quad(...(d > 0 ? [p[k], q[k], q[k + 1], p[k + 1]] : [p[k + 1], q[k + 1], q[k], p[k]]), k % 4 === 1 ? PALE : STAFF);
      const deck = [p[0], p[m], q[m], q[0]]; g.quad(...(d > 0 ? deck : deck.reverse()), DUSK);
      if (!light) for (const k of [0, m]) g.rod(p[k], q[k], .09, .09, PALE, 6, false);
    }
    if (light) { g.rod(at(1.85, .2, 0), at(2.02, 1.5, 0), .16, .12, STAFF, 4); continue; }
    const curl = [[1.78, -.4], [1.98, .1], [2.02, .62], [1.92, 1.08], [2.02, 1.42], [2.24, 1.5], [2.3, 1.3]];
    for (let i = 1; i < curl.length; i++) g.rod(at(...curl[i - 1], 0), at(...curl[i], 0), .17 - .015 * i, .165 - .015 * i, PALE, 9);
    for (const y of [-.42, -.24, -.06]) { g.rod(at(1.6, y, 0), at(2.35, y + .03, 0), .12, .05, PALE, 7); g.oval(at(1.72, y, 0), [.2, .08, .2], STAFF, 9, 5); }
    // The crouched figure, its arms thrown back to the gunwales, and a crest behind it.
    g.oval(at(1.3, .72, 0), [.34, .3, .3], STAFF, 11, 7); g.oval(at(1.42, 1.1, 0), [.2, .34, .24], STAFF, 11, 8); g.oval(at(1.52, 1.52, 0), [.14, .17, .13], PALE, 9, 7);
    for (const k of [-1, 1]) {
      g.rod(at(1.44, 1.28, .2 * k), at(1.22, .98, .5 * k), .09, .07, STAFF, 7); g.rod(at(1.22, .98, .5 * k), at(1.5, .6, .56 * k), .07, .05, STAFF, 7);
      for (let i = 0; i < 4; i++) g.rod(at(1.22, 1.2 - .08 * i, .12 * k), at(.84 - .05 * i, 1.72 - .22 * i, (.5 + .07 * i) * k), .1, .03, i % 2 ? PALE : STAFF, 6);
      // Round shields and a looped garland along the hull.
      for (const [x, w] of [[.92, .68], [1.34, .65]]) { g.oval(at(x, .18, (w - .02) * k), [.19, .19, .08], PALE, 11, 6); g.oval(at(x, .18, (w + .05) * k), [.08, .08, .06], DUSK, 7, 5); }
      const loop = Array.from({ length: 7 }, (_, i) => { const t = i / 6; return at(.72 + .95 * t, .42 - .62 * sin(PI * t) ** .8, (.7 - .2 * t * t - .1 * sin(PI * t)) * k); });
      for (let i = 1; i < 7; i++) g.rod(loop[i - 1], loop[i], .09, .09, i % 2 ? PALE : STAFF, 5, false);
      // From the root of the prow a garland sweeps round the shaft to the wreath.
      const ropes = Array.from({ length: 7 }, (_, i) => { const t = .5 * PI * i / 6, r = .88; return [d * r * cos(t), h + .7 - .5 * sin(2 * t) + .25 * i / 6, r * sin(t) * k]; });
      for (let i = 1; i < 7; i++) g.rod(ropes[i - 1], ropes[i], .09, .09, i % 2 ? STAFF : PALE, 5, false);
    }
  }
  if (!light) for (const d of [-1, 1]) for (const h of [8.95, 12.5, 15.85]) {
    const at = (u, y, k = 0) => [u, h + y, d * (.84 + k)];
    for (const [y, r] of [[0, .24], [-1.15, .34]]) for (let i = 0; i < 10; i++) { const t = i * PI / 5, v = t + PI / 5; g.rod(at(r * cos(t), y + r * sin(t)), at(r * cos(v), y + r * sin(v)), .085, .085, i % 2 ? PALE : STAFF, 5, false); }
    g.oval(at(0, -1.15, -.02), [.16, .16, .1], DUSK, 9, 5);
    for (const s of [-1, 1]) { g.rod(at(s * .1, -.22, .02), at(s * .2, -.5, .03), .06, .05, PALE, 6); g.rod(at(s * .2, -.5, .03), at(s * .1, -.85, .02), .05, .05, PALE, 6); g.rod(at(s * .2, -1.45, 0), at(s * .38, -1.95, -.12), .06, .02, PALE, 6); }
  }
}

/** Neptune, his left arm bent to a tall trident, a cloth hanging from the other hand. Forward is +x. */
function neptune(light) {
  const parts = [], n = light ? 6 : 14, sub = light ? 1 : 3;
  const mass = (rows, k = n, o = {}) => parts.push([skin(rows.map(([v, u, d, a, b]) => [[u, v, d], [a, 0, 0], [0, 0, b]]), k, { sub, dome: .5, poles: 1, ...o }), STAFF]);
  const run = (pts, r, c = STAFF, o = {}) => parts.push([limb(pts, r, light ? 4 : 10, { sub: light ? 1 : 2, dome: .6, poles: 1, ...o }), c]);
  parts.push([skin([[[0, 0, 0], [.72, 0, 0], [0, 0, .72]], [[0, .16, 0], [.64, 0, 0], [0, 0, .66]]], light ? 6 : 14, { sub: 1, dome: .05 }), DUSK]);
  // Weight on the right leg, the left eased forward.
  run([[-.02, 2.02, .2], [-.02, 1.55, .25], [.02, 1.08, .24], [-.06, .68, .24], [-.04, .26, .23]], [.22, .225, .145, .15, .09]); run([[-.1, .23, .23], [.06, .22, .24], [.24, .19, .26]], [.1, .09, .06]);
  run([[.02, 2.0, -.17], [.14, 1.55, -.22], [.26, 1.1, -.25], [.14, .7, -.27], [.06, .28, -.29]], [.215, .215, .14, .145, .085]); run([[.0, .24, -.29], [.14, .22, -.31], [.32, .19, -.34]], [.1, .09, .06]);
  mass([[1.82, 0, 0, .2, .26], [2.05, 0, .01, .245, .34], [2.3, 0, .02, .21, .285], [2.62, .03, .03, .245, .33], [2.9, .03, .03, .25, .37], [3.08, .0, .02, .17, .3], [3.18, 0, .02, .09, .11]]);
  run([[0, 3.12, .02], [.03, 3.3, .01]], [.12, .11]);
  mass([[3.26, .06, 0, .1, .1], [3.38, .06, -.01, .16, .135], [3.52, .04, -.02, .175, .15], [3.66, .01, -.02, .14, .13], [3.72, 0, -.02, .07, .07]]);
  mass([[3.1, .1, 0, .07, .09], [3.24, .15, 0, .09, .12], [3.36, .14, -.01, .08, .11]], light ? 5 : 10); mass([[3.28, -.1, -.01, .1, .15], [3.5, -.1, -.01, .13, .19], [3.7, -.04, -.01, .11, .14]], light ? 5 : 10);
  run([[0, 3.0, -.33], [-.02, 2.62, -.58], [.14, 2.56, -.62], [.3, 2.86, -.74]], [.13, .11, .1, .075]);
  run([[0, 3.0, .38], [-.08, 2.6, .62], [.0, 2.3, .6], [.14, 2.06, .5]], [.13, .11, .09, .075]);
  run([[.1, 2.14, .46], [.06, 1.9, .62], [-.02, 1.4, .72], [-.04, 1.06, .66]], [.09, .17, .2, .05], DUSK, { flat: .45 });
  run([[.34, .2, -.76], [.34, 2.4, -.77], [.34, 4.1, -.78]], [.035, .035, .035], DUSK);
  run([[.34, 4.05, -1.0], [.34, 4.05, -.56]], [.035, .035], DUSK); for (const d of [-.22, 0, .22]) run([[.34, 4.05, -.78 + d], [.34, 4.42, -.78 + d * .9], [.34, 4.56, -.78 + d * .8]], [.035, .04, .006], DUSK);
  return parts;
}

/** [along, across] of the three great flagstaffs before the Administration Building (plates 23 and 115). */
export const STAFFS = Object.freeze([[60.5, -30.5], [60.5, .5], [60.5, 31.5]]);
const STAFF_M = 31.2;

/** A battered eight-sided base, a drum of small figures, a white socket and a dark pole. The outer pair
 *  carry long banners hung from a yard; the middle one's United States flag is a furnishing row. */
function flagstaff(g, light, banner) {
  g.lathe([0, 0, 0], [[-.3, 1.62], [.35, 1.62], [.42, 1.5], [.7, 1.46], [.78, 1.36], [3.7, .98], [3.78, 1.06], [4, 1.1], [4.1, 1.24], [4.42, 1.26], [4.46, 1], [4.46, 0]], STAFF, 8);
  const n = light ? 6 : 16;
  g.lathe([0, 0, 0], [[4.46, .78], [4.7, .8], [4.95, .58], [5.3, .46], [5.45, .5], [5.55, .36], [7.3, .36], [7.38, .5], [7.55, .5], [7.62, .32], [11.3, .24], [11.36, .31], [11.5, .31], [11.52, 0]], PALE, n);
  if (!light) {
    for (let i = 0; i < 8; i++) { const a = (i + .5) * PI / 4; g.box([1.2 * sin(a), 4.58, 1.2 * cos(a)], [.34, .24, .2], PALE, a); }
    for (let i = 0; i < 6; i++) { const a = i * PI / 3, q = (r, h) => [r * sin(a), h, r * cos(a)]; // figures with lifted arms round the drum
      g.rod(q(.44, 5.5), q(.42, 6.5), .17, .12, STAFF, 7); g.oval(q(.43, 6.55), [.17, .28, .15], STAFF, 7, 5); g.oval(q(.45, 6.98), [.1, .12, .1], STAFF, 7, 5);
      for (const d of [-1, 1]) g.rod([.46 * sin(a) + d * .13 * cos(a), 6.72, .46 * cos(a) - d * .13 * sin(a)], [.43 * sin(a) + d * .2 * cos(a), 7.28, .43 * cos(a) - d * .2 * sin(a)], .05, .04, STAFF, 5); }
  }
  if (!banner) return;
  g.rod([0, 11.4, 0], [0, STAFF_M, 0], .17, .07, '#332e2a', light ? 5 : 10); g.oval([0, STAFF_M + .1, 0], [.17, .17, .17], '#b98a40', light ? 5 : 9, light ? 3 : 6);
  const yard = STAFF_M - 2.1;
  g.rod([0, yard, -1.3], [0, yard, 1.3], .07, .07, '#b98a40', 6); for (const z of [-1.3, 1.3]) g.rod([0, yard, z], [0, STAFF_M - .8, 0], .02, .02, '#6a5a44', 4);
  // The cloth swings away from the pole and ends in two tails; each side is drawn a hair apart.
  const at = (u, v, k) => { const d = 8.6 * v, bow = 1.5 * sin(v * 1.9); return [.2 + bow + .16 * sin(v * 7 + u * 2.4) + k * .006, yard - .05 - d + .22 * v * v * 3, (u - .5) * 2.3 + .3 * v]; };
  const rows = light ? 5 : 48, cols = light ? 2 : 22;
  for (const k of [-1, 1]) for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const u = (i + .5) / cols, v = (j + .5) / rows;
    if (v > .84 && Math.abs(u - .5) < (v - .84) * 2.2) continue;                                  // the cut between the tails
    const edge = u < .1 || u > .9, high = v < .42;
    const castle = high && v > .1 && v < .34 && Math.abs(u - .5) < .24 && !(v < .17 && Math.abs(Math.abs(u - .5) - .1) < .05);
    const lion = !high && v > .48 && v < .76 && Math.abs(u - .5 - .13 * sin(v * 24)) < .17;
    const p = [at(i / cols, j / rows, k), at((i + 1) / cols, j / rows, k), at((i + 1) / cols, (j + 1) / rows, k), at(i / cols, (j + 1) / rows, k)];
    g.quad(...(k < 0 ? p : p.reverse()), !light && edge ? '#7c2224' : castle ? '#c99a3c' : lion ? '#7c2224' : high ? '#8c2a2a' : '#e4dcc8');
  }
}

/** The three flagstaffs as one mesh, and the squares their bases stand on. */
export function courtStaffs(frame, top, light, confidence) {
  const turn = (90 - frame.bearing) * PI / 180, parts = [], solids = [];
  STAFFS.forEach(([a, r], i) => {
    const g = sculpture(); flagstaff(g, light, i !== 1);
    const [e, n] = frame.at(a, r), m = new THREE.Matrix4().makeRotationY(turn); m.setPosition(e, top, -n);
    parts.push(g.geometry().applyMatrix4(m));
    solids.push([[a - 1.6, r - 1.6], [a + 1.6, r - 1.6], [a + 1.6, r + 1.6], [a - 1.6, r + 1.6]]);
  });
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .78, metalness: .02 });
  confidence?.patch(material);
  const mesh = new THREE.Mesh(mergeGeometries(parts), material);
  mesh.name = 'context:fair:basin:staffs'; mesh.castShadow = !light; mesh.receiveShadow = true;
  return { mesh, solids };
}

/** All six columns as one mesh, with the squares they stand on for a walker to go round. */
export function rostralColumns(frame, top, light, confidence) {
  const turn = (90 - frame.bearing) * PI / 180, color = new THREE.Color(), parts = [], solids = [];
  const g = sculpture(); column(g, light);
  const body = g.geometry(), figure = neptune(light);
  const bare = (geo, c) => {
    const out = geo.index ? geo : geo, p = out.getAttribute('position').count;
    if (c) { const rgb = new Float32Array(p * 3); color.set(c); for (let i = 0; i < p; i++) color.toArray(rgb, i * 3); out.setAttribute('color', new THREE.BufferAttribute(rgb, 3)); }
    for (const name of Object.keys(out.attributes)) if (!['position', 'normal', 'color'].includes(name)) out.deleteAttribute(name);
    return out;
  };
  const shaft = bare(body), man = mergeGeometries(figure.map(([geo, c]) => bare(geo, c))); man.translate(0, 22.56, 0);
  const one = mergeGeometries([shaft, man]);
  for (const [a, r] of ROSTRAL) {
    const [e, n] = frame.at(a, r), m = new THREE.Matrix4().makeRotationY(turn); m.setPosition(e, top, -n);
    parts.push(one.clone().applyMatrix4(m));
    solids.push([[a - 2.1, r - 2.1], [a + 2.1, r - 2.1], [a + 2.1, r + 2.1], [a - 2.1, r + 2.1]]);
  }
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .78, metalness: .02 });
  confidence?.patch(material);
  const mesh = new THREE.Mesh(mergeGeometries(parts), material);
  mesh.name = 'context:fair:basin:rostral'; mesh.castShadow = !light; mesh.receiveShadow = true;
  return { mesh, solids };
}
