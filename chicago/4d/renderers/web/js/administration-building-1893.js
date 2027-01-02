// SPDX-License-Identifier: GPL-3.0-or-later
// Richard M. Hunt's Administration Building. Official Views (1893), plates 23, 25 and 33 fix its
// shape: three cameras fitted together against one set of dimensions agree within about two pixels
// in 1,800 (data/traces/fairgrounds/1893/landmark-views/administration.json). Flinn's Official
// Guide, pp. 43-45, gives the 84 ft pavilions, the 32 ft recesses and the 65 ft stages; the
// Authentic Portfolio gives 264 ft to the crown of the outer dome. Faces that no plate shows
// repeat the ones that do. Carved figures keep each group's outline, and their modelling is ours.
import * as THREE from 'three';
import { telegraphOffice } from './telegraph-office-1893.js';
import { skin, limb } from './peristyle-figures-1893.js';
import { flagPanels } from './roof-cloth-1893.js';
import { tagFairCloth } from './fair-wind-1893.js';
import { lettering } from './fair-signs-1893.js';

const quarter = Math.PI / 2, TAN = Math.tan(Math.PI / 8);
const plaster = 0xf3e9d6, trim = 0xfff8e9, cornice = 0xd5c6ac;
const shade = 0xb4a896, glazing = 0x454446, recess = 0x232224;
// The fields between the ribs read clearly darker than the ribs in plates 23, 25 and 33.
const gilt = 0xd9a147, field = 0xa06d2a, highlight = 0xffde91, bronze = 0x876036;

// Metres above the ground, and out from the centre, read from the three plates together.
const Y = { base: 3.39, belt: 4.42, sill: 4.52, spring: 12.9, architrave: 16.31, frieze: 16.95, corona: 18.1,
  ledge: 19.05, parapet: 22.1, attic: 23.5, floor: 24.9, soffit: 36.4, upperFrieze: 37.2, dentil: 37.9,
  upperCorona: 38.5, terrace: 39.9, blocks: 43.7, drumLip: 52.93, band: 54.2, garland: 56.15, skirt: 56.9 };
const PIER = 15.95, CHAMFER = 18.1, OPENING = 13.35, BAY = 3.41, BEND = 4.85;
const ENTRY = { r: 5.5, centre: 9.2, wall: 27.25, column: 8.52, axis: 29.75 };
// The gilded shell: height above the ground and distance from the axis to the middle of a face.
const SHELL = [[56.9, 19.6], [58.7, 19.25], [61.2, 18.65], [64.2, 17.72], [67.2, 16.45], [70.2, 14.8],
  [72.6, 12.95], [74.6, 11.1], [75.5, 10.2], [77.5, 8.2], [79.6, 6.1]];
const RAIL = [74.6, 75.5];
function shellAt(y) {
  let i = 0;
  while (i < SHELL.length - 2 && y > SHELL[i + 1][0]) i++;
  const [a, b] = [SHELL[i], SHELL[i + 1]], p = SHELL[i - 1] ?? a, q = SHELL[i + 2] ?? b;
  const h = b[0] - a[0], t = (y - a[0]) / h, m = (b[1] - a[1]) / h;
  const sa = p === a ? m : (b[1] - p[1]) / (b[0] - p[0]), sb = q === b ? m : (q[1] - a[1]) / (q[0] - a[0]);
  return a[1] * (2*t**3 - 3*t*t + 1) + sa * h * (t**3 - 2*t*t + t) + b[1] * (3*t*t - 2*t**3) + sb * h * (t**3 - t*t);
}
export const ADMINISTRATION_1893 = { Y, PIER, CHAMFER, OPENING, BAY, BEND, ENTRY, shellAt };

/**
 * T-4416: where the dome's lamps ran, in the building's own frame (x, y up from the ground, z), as
 * polylines: down each of the eight corner ribs from the neck to the drum, and round the drum's
 * cornice, the rail and the corona ("lights along the cornices, down the dome ribs, and around the
 * corona", Hartford Courant 1893; fair-lighting-1893.js). The same profile as the dome drawn below,
 * each line set a little proud of the gilt so a lamp is not buried in it.
 */
export function administrationLampLines() {
  const corner = (k) => Math.PI / 8 + k * Math.PI / 4, far = Math.cos(Math.PI / 8);
  const at = (a, r, y) => [r / far * Math.sin(a), y, r / far * Math.cos(a)];
  const ring = (r, y) => Array.from({ length: 9 }, (_, k) => at(corner(k), r, y));
  const lines = [];
  for (let k = 0; k < 8; k++) lines.push(SHELL.map(([y, r]) => at(corner(k), r + .5, y)));
  lines.push(ring(20.95, Y.drumLip + .1));                     // the drum's cornice
  lines.push(ring(shellAt(75.05) + .6, 75.05));                 // the rail
  lines.push(ring(6.85, 80.6));                                 // the corona at the neck
  return lines;
}

export function createAdministrationBuilding(spec, ground, confidence, detail, walk) {
  const groundLevel = Math.min(...spec.footprints[0].pts.map(([e, n]) => ground(e, n)));
  const light = detail === 'light';
  const H = spec.span_m / 2;
  const A = H - spec.dimensions_m.pavilion;      // a pavilion's inner side
  const C = 26.25;                               // the walls at the back of the recesses

  // Every planar face goes into one indexed mesh, so the whole building draws once.
  const vertices = [], colors = [], indices = [], palette = new Map();
  const cloth = [];
  let s = 0, c = 1;
  function turn(angle) {
    s = Math.sin(angle);
    c = Math.cos(angle);
  }
  function pointIndex(color, [x, y, z]) {
    if (!palette.has(color)) palette.set(color, new THREE.Color(color).toArray().map(channel => Math.round(255 * channel)));
    vertices.push(x*c + z*s, y, z*c - x*s);
    colors.push(...palette.get(color));
    return vertices.length / 3 - 1;
  }
  function facet(color, ...points) {
    const start = vertices.length / 3;
    for (const p of points) pointIndex(color, p);
    for (let i = 2; i < points.length; i++) indices.push(start, start + i - 1, start + i);
  }
  const quad = (a, b, d, e) => indices.push(a, b, d, a, d, e);
  function panel(x, y, z, w, h, color) {
    const l = x - w/2, r = x + w/2, b = y - h/2, t = y + h/2;
    facet(color, [l, b, z], [r, b, z], [r, t, z], [l, t, z]);
  }
  const face = (l, r, b, t, z, color) => panel((l + r)/2, (b + t)/2, z, r - l, t - b, color);
  function block(x, y, z, w, h, d, color, engaged = false) {
    const l = x - w/2, r = x + w/2, b = y - h/2, t = y + h/2, f = z + d/2, a = z - d/2;
    panel(x, y, f, w, h, color);
    if (!engaged) facet(color, [r, b, a], [l, b, a], [l, t, a], [r, t, a]);
    facet(color, [l, b, a], [l, b, f], [l, t, f], [l, t, a]);
    facet(color, [r, b, f], [r, b, a], [r, t, a], [r, t, f]);
    facet(color, [l, t, f], [r, t, f], [r, t, a], [l, t, a]);
    facet(color, [l, b, a], [r, b, a], [r, b, f], [l, b, f]);
  }
  // Low open-ended turned profiles abut the adjoining courses.
  function course(x, z, y, r, top, r2, color, n = 8, cap = false) {
    const pt = (i, h, a) => [x + a*Math.sin((i - .5)*4*quarter/n), h, z + a*Math.cos((i - .5)*4*quarter/n)];
    for (let i = 0; i < n; i++) {
      const u = pt(i, top, r2), v = pt(i + 1, top, r2);
      facet(color, pt(i, y, r), pt(i + 1, y, r), v, u);
      if (cap) facet(color, [x, top, z], u, v);
    }
  }
  // A turned piece: rows of [radius, height, colour]. The run stays smooth round the axis, and
  // through any row whose colour is left out; every other row is a sharp arris. `from` and `to`
  // keep only an arc, for a shaft engaged in its wall.
  function turned(x, z, rows, n, from = -Math.PI, to = Math.PI) {
    const whole = to - from > 6.28;
    const ring = ([r, y], color) => r < 1e-6 ? [pointIndex(color, [x, y, z])]
      : Array.from({ length: whole ? n : n + 1 }, (_, i) => {
        const a = from + (to - from)*i/n;
        return pointIndex(color, [x + r*Math.sin(a), y, z + r*Math.cos(a)]);
      });
    let color, low;
    for (let j = 1; j < rows.length; j++) {
      const sharp = rows[j - 1][2] !== undefined;
      if (sharp) { color = rows[j - 1][2]; low = ring(rows[j - 1], color); }
      const high = ring(rows[j], color);
      for (let i = 0; i < n; i++) {
        const at = (r, k) => r.length === 1 ? r[0] : r[k % r.length];
        const [a, b, d, e] = [at(low, i), at(low, i + 1), at(high, i + 1), at(high, i)];
        if (a !== b) indices.push(a, b, d);
        if (d !== e) indices.push(a, d, e);
      }
      low = high;
    }
  }
  // Run a moulding along a plan path of [x, z] points, the outside on the left of travel. Rows are
  // [height, projection, colour of the strip up to the next row]. Corners are mitred; a bend of
  // less than about 30 degrees is a curve and lights as one.
  function sweep(path, rows, closed = false) {
    const m = path.length, last = closed ? m : m - 1, normal = [];
    for (let i = 0; i < last; i++) {
      const [x, z] = path[i], [u, v] = path[(i + 1) % m], l = Math.hypot(u - x, v - z);
      normal.push([-(v - z)/l, (u - x)/l]);
    }
    const mitre = path.map((_, i) => {
      const a = normal[i - 1] ?? (closed ? normal[last - 1] : normal[i]), b = normal[i] ?? normal[i - 1];
      const dot = a[0]*b[0] + a[1]*b[1];
      return [(a[0] + b[0])/(1 + dot), (a[1] + b[1])/(1 + dot), dot > .86];
    });
    for (let j = 0; j + 1 < rows.length; j++) {
      const [y, o, color] = rows[j], [t, q] = rows[j + 1];
      const put = (i, h, d) => pointIndex(color, [path[i][0] + d*mitre[i][0], h, path[i][1] + d*mitre[i][1]]);
      const first = [];
      let low, high;
      for (let i = 0; i < last; i++) {
        const k = (i + 1) % m;
        if (!i || !mitre[i][2]) { low = put(i, y, o); high = put(i, t, q); }
        if (!i) first.push(low, high);
        const wrap = k === 0 && mitre[0][2];
        const a = wrap ? first[0] : put(k, y, o), b = wrap ? first[1] : put(k, t, q);
        quad(low, a, b, high);
        low = a; high = b;
      }
    }
  }
  // Repeat one front's path round all four sides.
  const round = path => [0, 1, 2, 3].flatMap(k => path.map(([x, z]) => {
    const a = Math.round(Math.cos(k*quarter)), b = Math.round(Math.sin(k*quarter));
    return [x*a + z*b, z*a - x*b];
  }));
  // A level slab over a star-shaped plan, seen from above (or from below).
  function slab(path, y, color, up = true) {
    for (let i = 0; i < path.length; i++) {
      const [a, b] = [path[i], path[(i + 1) % path.length]];
      if (Math.abs(a[0]*b[1] - a[1]*b[0]) < 1e-6) continue;
      const p = [a[0], y, a[1]], q = [b[0], y, b[1]];
      if (up) facet(color, [0, y, 0], p, q);
      else facet(color, [0, y, 0], q, p);
    }
  }
  // A round boss facing out from a wall: rows of [radius, projection, colour], from the rim inward.
  function boss(x, y, z, rows, n) {
    for (let j = 1; j < rows.length; j++) {
      const [r, d, color] = rows[j - 1], [q, e] = rows[j];
      const ring = (k, h) => Array.from({ length: n }, (_, i) =>
        pointIndex(color, [x + k*Math.cos(4*quarter*i/n), y + k*Math.sin(4*quarter*i/n), z + h]));
      const a = ring(r, d), b = q ? ring(q, e) : null, tip = b ? 0 : pointIndex(color, [x, y, z + e]);
      for (let i = 0; i < n; i++) {
        const k = (i + 1) % n;
        if (b) quad(a[i], a[k], b[k], b[i]);
        else indices.push(a[i], a[k], tip);
      }
    }
  }
  // A wall with a round-headed opening, its reveal and the moulded band round it.
  function archWall(l, r, b, t, z, x, R, sill, spring, deep, color, band, n) {
    if (x - R > l) face(l, x - R, b, t, z, color);
    if (x + R < r) face(x + R, r, b, t, z, color);
    if (sill > b) face(x - R, x + R, b, sill, z, color);
    const arc = (i, k, d) => [x - k*Math.cos(Math.PI*i/n), spring + k*Math.sin(Math.PI*i/n), d];
    const [low, high] = [[], []];
    for (let i = 0; i <= n; i++) {
      low.push(pointIndex(shade, arc(i, R, z)));
      high.push(pointIndex(shade, arc(i, R, z - deep)));
    }
    for (let i = 0; i < n; i++) {
      const p = arc(i, R, z), q = arc(i + 1, R, z);
      facet(color, p, q, [q[0], t, z], [p[0], t, z]);
      quad(low[i], high[i], high[i + 1], low[i + 1]);
    }
    for (const k of [-1, 1]) {
      const [u, v] = k < 0 ? [z, z - deep] : [z - deep, z];
      facet(cornice, [x + k*R, sill, u], [x + k*R, sill, v], [x + k*R, spring, v], [x + k*R, spring, u]);
    }
    facet(trim, [x - R, sill, z], [x + R, sill, z], [x + R, sill, z - deep], [x - R, sill, z - deep]);
    for (let j = 1; j < band.length; j++) {
      const [e, d, tone] = band[j - 1], [f, g] = band[j];
      const a = [], h = [];
      for (let i = 0; i <= n; i++) {
        a.push(pointIndex(tone, arc(i, R + e, z + d)));
        h.push(pointIndex(tone, arc(i, R + f, z + g)));
      }
      for (let i = 0; i < n; i++) quad(a[i], a[i + 1], h[i + 1], h[i]);
    }
  }
  const windowBand = light ? [[0, .14, trim], [.62, .14]]
    : [[0, .02, shade], [0, .12, trim], [.3, .12, shade], [.34, .2, trim], [.62, .2, cornice], [.68, 0]];
  // The tall pavilion windows (plates 23 and 25): four panes across, a deep transom at the spring,
  // a second rail below it, and lights with leaded stars over plainer ones.
  function sash(x, z, R, sill, spring, open) {
    const top = dx => spring + Math.sqrt(R*R - dx*dx);
    facet(glazing, ...Array.from({ length: (light ? 10 : 20) + 1 }, (_, i, n = light ? 10 : 20) =>
      [x + R*Math.cos(Math.PI*i/n), spring + R*Math.sin(Math.PI*i/n), z]));
    face(x - R, x + R, sill, spring, z, glazing);
    for (let i = -1; i <= 1; i++) face(x + i*R/2 - .07, x + i*R/2 + .07, sill, top(i*R/2) - .01, z + .1, trim);
    if (light) { face(x - R, x + R, spring - .97, spring - .02, z + .3, trim); face(x - R, x + R, 7.67, 8.23, z + .2, trim); }
    else { block(x, spring - .5, z + .3, 2*R - .01, .95, .6, trim, true); block(x, 7.95, z + .2, 2*R - .01, .56, .4, trim, true); }
    for (const h of [6.1, 10.1]) face(x - R, x + R, h - .06, h + .06, z + .11, trim);
    const half = Math.sqrt(R*R - 1.45*1.45);
    face(x - half, x + half, spring + 1.39, spring + 1.51, z + .11, trim);
    if (light) return;
    for (const e of [-1, 1]) face(x + e*(R - .06) - .06, x + e*(R - .06) + .06, sill, spring, z + .11, trim);
    const rib = (a, b, d, e) => {
      const l = Math.hypot(d - a, e - b), u = -(e - b)/l*.022, v = (d - a)/l*.022;
      facet(cornice, [x + a - u, b - v, z + .06], [x + d - u, e - v, z + .06], [x + d + u, e + v, z + .06], [x + a + u, b + v, z + .06]);
    };
    // Plate 25: stars in every light of the lowest row, in one light above it, and none in the arch.
    for (const [b, t] of [[6.2, 7.64], [10.2, 11.9]]) for (let i = 0; i < 4; i++) {
      if (b > 9 && i !== (open < 0 ? 1 : 2)) continue;
      const l = (i - 2)*R/2 + .1, r = l + R/2 - .2, m = (l + r)/2, y = (b + t)/2;
      rib(l, b + .04, r, t - .04); rib(l, t - .04, r, b + .04); rib(m, b + .04, m, t - .04); rib(l, y, r, y);
    }
    // Three hinged lights stand partly open, as on the day of plate 23.
    if (open) for (let i = open > 0 ? 1 : 0; i < (open > 0 ? 4 : 3); i++) {
      const u = x + (i - 1.5)*R/2, p = (a, b) => [u + a, 8.35 + b, z + .12 + b*.3];
      for (const a of [-.5, .5]) facet(trim, p(a - .035, 0), p(a + .035, 0), p(a + .035, 1.5), p(a - .035, 1.5));
      for (const b of [0, 1.44]) facet(trim, p(-.53, b), p(.53, b), p(.53, b + .07), p(-.53, b + .07));
    }
  }
  const shaftSides = light ? 7 : 14;
  function doric(x, z, base, top, r) {
    block(x, base + .16, z, 2.55*r, .32, 2.55*r, trim);
    turned(x, z, light ? [[r, base + .32, trim], [r*.86, top - .7, trim], [r*1.2, top - .3]]
      : [[r*1.2, base + .32, trim], [r*1.27, base + .44], [r*1.2, base + .56, cornice], [r, base + .68, trim],
        [r*.98, base + (top - base)*.4], [r*.86, top - 1.02, cornice], [r*.94, top - .96], [r*.86, top - .88, trim], [r*.86, top - .62, cornice], [r*1.2, top - .3]], shaftSides);
    block(x, top - .15, z, 2.6*r, .3, 2.6*r, trim);
  }
  // Ionic shafts of the open gallery. `bearing` turns a capital square to the curved corner.
  function ionic(k, x, z, bearing = 0) {
    turn(k*quarter + bearing);
    const a = x*Math.cos(bearing) - z*Math.sin(bearing), b = x*Math.sin(bearing) + z*Math.cos(bearing), r = .66;
    block(a, Y.floor + .15, b, 1.72, .3, 1.72, cornice);
    turned(a, b, light ? [[r, Y.floor + .3, trim], [.57, Y.soffit - .75]]
      : [[.84, Y.floor + .3, trim], [.87, Y.floor + .4], [.72, Y.floor + .58, trim],
        [r, Y.floor + .7], [r, Y.floor + 4.4], [.57, Y.soffit - .95, cornice], [.66, Y.soffit - .88], [.58, Y.soffit - .78, trim], [.78, Y.soffit - .5]], light ? 7 : 12);
    if (!light) block(a, Y.soffit - .1, b, 1.86, .2, 1.6, trim);
    if (light) block(a, Y.soffit - .38, b, 2.1, .76, 1.3, trim);
    else {
      block(a, Y.soffit - .33, b, 1.5, .27, 1.3, trim);
      for (const e of [-1, 1]) {
        const u = a + e*.74, y = Y.soffit - .56, n = 10, ring = (d, t) => Array.from({ length: n }, (_, i) =>
          pointIndex(t, [u + .4*Math.cos(4*quarter*i/n), y + .4*Math.sin(4*quarter*i/n), b + d]));
        const near = ring(.7, cornice), far = ring(-.7, cornice);
        for (let i = 0; i < n; i++) quad(near[(i + 1) % n], near[i], far[i], far[(i + 1) % n]);
        boss(u, y, b + .7, [[.4, 0, trim], [.3, .03, shade], [.26, -.03, trim], [0, .07]], n);
      }
    }
    turn(k*quarter);
  }
  function statuary(k) {
    let wall = ENTRY.wall - .006;
    function mould(x, y, u, v, radius, depth, bow, color, steps = 3) {
      const length = Math.hypot(u - x, v - y);
      const nx = (v - y)/length, ny = (x - u)/length;
      const at = (t, r, i) => {
        const a = i*Math.PI/steps;
        const offset = 4*t*(1 - t)*bow + radius*r*Math.cos(a);
        return pointIndex(color, [k*.815*(x + (u - x)*t + offset*nx), ENTRY.centre + .815*(y + (v - y)*t + offset*ny - 7.9),
          wall + r*depth*Math.sin(a)]);
      };
      const bottom = at(0, 0, 0), top = at(1, 0, 0);
      // Share each profile across adjacent strips. The normals follow
      // the curve continuously and stop at the edge of each feather.
      const profile = i => [at(.22, .78, i), at(.5, 1, i), at(.79, .66, i)];
      let left = profile(0);
      for (let i = 0; i < steps; i++) {
        const right = profile(i + 1);
        const [a, b, c] = k > 0 ? left : right;
        const [d, e, f] = k > 0 ? right : left;
        indices.push(bottom, a, d, d, a, b, d, b, e, e, b, c, e, c, f, f, c, top);
        // Preserve the sharp ridge on the narrower arms and hands.
        left = steps === 2 && i === 0 ? profile(1) : right;
      }
    }
    // Fan of feathers behind the shoulder, the outstretched arm,
    // and folds of the robe following the outer curve of the arch.
    for (let i = 0; i < 4; i++) {
      mould(5.7 + i*.24, 16.92 - i*.25, 9.36 - i*.17, 13.49 - i*.64,
        .238, .294, -1.02 + i*.14, i%2 ? cornice : plaster);
    }
    // The relief fills the whole corner: a second wing toward the keystone and blown drapery down the pier.
    for (let i = 0; i < 4; i++) {
      mould(5.5 - i*.1, 16.98 - i*.11, 1.9 + i*.62, 17.12 - i*.17, .17, .26, -.3 + i*.09, i%2 ? trim : plaster);
      mould(8.1 + i*.24, 16.9 - i*.5, 9.25 - i*.06, 12.6 - i*1.1, .2, .26, -.5 + i*.12, i%2 ? plaster : cornice);
    }
    mould(6.44, 14.98, 8.93, 9.54, .42, .43, -.44, cornice);
    mould(6.22, 14.77, 8.52, 10.18, .286, .55, -.37, trim);
    mould(6.52, 15.02, 9.04, 11.31, .33, .62, -.43, plaster);
    mould(6.91, 14.68, 8.84, 12.18, .31, .65, -.29, trim);
    mould(6.09, 16.02, 7.17, 13.61, .612, .83, .18, plaster, 4);
    mould(6.41, 14.83, 8.12, 13, .53, .847, .14, plaster, 4);
    mould(6.47, 15.42, 4.61, 15.82, .236, .68, .1, plaster);
    mould(5.35, 15.64, 3.44, 16.28, .179, .51, .048, trim);
    mould(3.93, 16.14, 3.08, 16.24, .15, .37, -.032, plaster, 2);
    mould(6.01, 15.81, 7.93, 14.56, .251, .79, -.18, trim);
    mould(7.27, 15.26, 8.54, 13.01, .227, .74, -.12, plaster);
    mould(5.84, 16.32, 6.44, 15.15, .27, .573, .04, cornice);
    mould(6.31, 16.71, 5.92, 15.74, .429, .64, .13, trim, 5);
    mould(6.12, 16.87, 6.36, 16.1, .36, .45, -.08, cornice);
    mould(5.73, 16.47, 5.57, 16.04, .116, .59, .034, plaster);

  }

  // The entrance glazing: three stout uprights, two transoms and a close lattice (plate 33), over the doors.
  // On the court and the canal sides the arch stands almost black, with the bars barely showing (plates 23
  // and 25); through the north one the light of the hall comes from behind and the lattice reads pale.
  function entranceSash(r, base, y, z, lit) {
    const n = light ? 14 : 40, glass = lit ? 0x9a968b : 0x171618, lower = 5.1;
    const bar = lit ? trim : 0x5d574e, mesh = lit ? cornice : 0x35322e;
    facet(glass, ...Array.from({ length: n + 1 }, (_, i) => [r*Math.cos(Math.PI*i/n), y + r*Math.sin(Math.PI*i/n), z]));
    face(-r, r, base, y, z, glass);
    const top = x => y + Math.sqrt(r*r - x*x);
    for (const i of [-3, -2, -1, 0, 1, 2, 3]) {
      const x = i*1.48, w = Math.abs(i) < 2 ? .2 : .13;
      block(x, (lower + top(Math.abs(x) + w/2) - .02)/2, z + .1, w, top(Math.abs(x) + w/2) - .02 - lower, .2, bar, true);
    }
    block(0, 8.5, z + .2, 2*r - .01, .8, .4, trim, true);
    block(0, lower, z + .2, 2*r - .01, .44, .4, trim, true);
    const half = Math.sqrt(r*r - 2.6*2.6);
    block(0, y + 2.6, z + .09, 2*half - .1, .13, .18, bar, true);
    if (!light) {
      for (let x = -5.18; x < 5.3; x += .37) if (Math.abs(x/1.48 - Math.round(x/1.48)) > .1) face(x - .022, x + .022, lower + .2, top(Math.abs(x) + .03) - .05, z + .03, mesh);
      for (let h = 5.7; h < 14.2; h += .47) {
        const e = h > y ? Math.sqrt(r*r - (h - y)**2) - .08 : r - .03;
        if (Math.abs(h - 8.5) > .5) face(-e, e, h - .022, h + .022, z + .035, mesh);
      }
    }
    // Closed doors with glazed upper halves, in four leaves between the uprights.
    for (const i of [-2, -1, 0, 1, 2]) block(i*1.48, (base + lower - .2)/2, z + .1, .18, lower - .2 - base, .2, bar, true);
    for (const i of [-1.5, -.5, .5, 1.5]) {
      const x = i*1.48;
      face(x - .64, x + .64, base, base + 1.3, z + .08, 0x574538);
      face(x - .64, x + .64, base + 1.3, base + 1.42, z + .1, bronze);
      face(x - .64, x + .64, 3.4, 3.55, z + .1, bronze);
      if (!light) {
        face(x - .5, x + .5, base + .16, base + 1.12, z + .11, 0x382f29);
        block(x + (i % 1 && Math.sign(i)*-.48), base + 1.55, z + .162, .063, .4, .15, highlight, true);
      }
    }
  }
  function flag(x, z, base, striped) {
    const h = striped ? 7.16 : 6.54;
    course(x, z, base, .112, base + h, .082, bronze, 5);
    // facet turns each elevation into the building frame. Store the
    // attachment in that same frame, before the building's map bearing.
    const poleX = x*c + z*s, poleZ = z*c - x*s;
    const fly = [x + c*.08 - s*2.79, z + s*.08 + c*2.79];
    flagPanels((color, ...points) => {
      const start = vertices.length / 3;
      points.forEach(({wind}, i) => {
        cloth[start+i] = [poleX, poleZ, wind[2], wind[3]];
      });
      facet(color, ...points.map(p => p.xyz));
    }, [x,z], fly, base + h - .55, striped ? 2 : 2.05, light, striped
      ? {colors:[0xb6463e, trim], bands:13, canton:0x263c58, split:1/3}
      : {colors:[0x374f69, highlight, 0x374f69], tip:.107});
  }

  // T-4576: a turned skin (peristyle-figures-1893.js) enters this building's one indexed
  // mesh in the current face's frame. Its vertices stay shared, so it lights round.
  function carve(geo, color, x, y, z, size, facing = 0) {
    const p = geo.getAttribute('position'), start = vertices.length/3, u = Math.cos(facing), v = Math.sin(facing);
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i)*size, b = p.getZ(i)*size;
      pointIndex(color, [x + a*u + b*v, y + p.getY(i)*size, z + b*u - a*v]);
    }
    for (const i of geo.index.array) indices.push(start + i);
    geo.dispose();
  }
  // Staff figures after the groups on plates 23, 25 and 33: gowned or bare, standing or seated,
  // winged or not. Bitter's casts are too small in the prints to copy; the pose, height and reach
  // of each follow the plates, and the modelling between them is ours.
  function figure(x, y, z, size, facing, { seat = false, bare = false, wings = false, horn = 0, hands, lean = 0 }) {
    const put = (geo, color = trim) => carve(geo, color, x, y, z, size, facing);
    const mass = (rows, n, options) => skin(rows.map(([h, a, b, r, d = r]) => [[a, h, b], [r, 0, 0], [0, 0, d]]), n, options);
    const hip = seat ? .5 : .92, sway = h => lean*(h - hip), top0 = hip + .44;
    put(mass([[hip - .04, 0, 0, .165, .13], [hip + .13, sway(hip + .13), .01, .14, .11], [hip + .32, sway(hip + .32), .02, .185, .13],
      [hip + .45, sway(hip + .45), 0, .19, .1], [hip + .5, sway(hip + .5), 0, .07, .065], [hip + .56, sway(hip + .56), .015, .055, .06],
      [hip + .64, sway(hip + .62), .03, .078, .092], [hip + .74, sway(hip + .7), .02, .08, .095], [hip + .8, sway(hip + .74), 0, .055, .06]],
    8, { sub: 1, dome: .6, poles: 1 }));
    const crownAt = [sway(hip + .74), hip + .73, -.02];
    put(skin([[[crownAt[0], hip + .62, -.07], [.06, 0, 0], [0, 0, .05]], [crownAt, [.098, 0, 0], [0, 0, .1]], [[crownAt[0], hip + .82, -.01], [.07, 0, 0], [0, 0, .08]]], 7, { dome: .6, poles: 1 }), cornice);
    if (!bare) put(limb([[sway(top0), top0 + .03, .07], [sway(hip + .2) + .05, hip + .24, .16], [-.16, hip - .02, .1], [-.24, hip - .4, .06]], [.07, .1, .11, .06], 6, { sub: 1, dome: .8, poles: 1 }), plaster);
    else put(mass(seat ? [[hip - .1, 0, .14, .22, .24], [hip + .1, 0, .06, .2, .18]] : [[hip - .3, 0, .02, .2, .15], [hip + .08, 0, 0, .18, .135]], 10, { dome: .1, poles: 1, folds: 5, depth: .14 }), plaster);
    if (seat) {
      if (bare) for (const k of [-1, 1]) put(limb([[k*.1, hip, .02], [k*.15, hip + .05, .42], [k*.16, .04, .46 + k*.06]], [.1, .085, .05], 5, { dome: .7, poles: 1 }));
      else put(mass([[0, 0, .36, .33, .25], [.26, 0, .34, .25, .2], [.5, 0, .2, .24, .25], [.62, 0, .02, .2, .15]], 14, { sub: 1, dome: .1, poles: 1, folds: 7, depth: .13 }), plaster);
      put(mass([[0, 0, -.06, .34, .24], [hip - .02, 0, -.06, .26, .2]], 8, { dome: .1, poles: 1 }), cornice);
    } else if (bare) {
      for (const k of [-1, 1]) put(limb([[k*.08, hip + .02, 0], [k*.1, .48, .05 + k*.03], [k*.11, .04, -.02 + k*.05]], [.1, .075, .045], 5, { dome: .7, poles: 1 }));
    } else put(mass([[0, 0, .02, .29, .25], [.45, 0, .03, .2, .19], [.8, 0, .02, .18, .15], [hip + .06, 0, 0, .15, .12]], 14, { sub: 1, dome: .1, poles: 1, folds: 7, depth: .15 }), plaster);
    const top = hip + .42;
    hands.forEach(([a, b, d], i) => {
      const k = i ? 1 : -1, sx = sway(top) + k*.18, ex = (sx + a)/2 + k*.07, ey = (top + b)/2 - .05;
      put(limb([[sx, top, 0], [ex, ey, d/2 - .02], [a, b, d]], [.062, .05, .036], 5, { dome: .7, poles: 1 }));
      if (horn === k) put(limb([[a - k*.06, b - .01, d], [a + k*.42, b + .09, d + .07], [a + k*.52, b + .11, d + .09]], [.018, .03, .085], 5, { dome: .1, poles: 1 }));
    });
    if (wings) for (const k of [-1, 1]) {
      const o = [sway(top) + k*.07, top - .05, -.1];
      put(limb([o, [o[0] + k*.42, top + .42, -.2], [o[0] + k*1.28, top + 1.02, -.12]], [.09, .085, .035], 5, { dome: .6, poles: 1 }), cornice);
      for (let i = 0; i < 8; i++) {
        const t = i/7;
        put(limb([[o[0] + k*(.1 + .4*(1 - t)), top + .36*(1 - t) - .04, -.14], [o[0] + k*(.95 - .45*t), top + .66 - .66*t, -.16],
          [o[0] + k*(1.3 - .5*t), top + 1.02 - 1.42*t, -.1]], [.07, .14, .04], 5, { dome: .8, poles: 1, flat: .22 }), i % 2 ? plaster : trim);
      }
    }
  }
  // Light: abbreviated raised crests keep each group's outline against the sky.
  function crest(x, y, z, size, winged) {
    const p = (a, b, d) => [x + a*size, y + b*size, z + d*size];
    if (winged) for (const k of [-1, 1]) {
      const a = p(k*.06, .95, 0), b = p(k*.5, 1.5, .05), q = p(k*.85, 2.5, 0), d = p(k*.12, 1.35, .1);
      facet(plaster, ...(k > 0 ? [a, b, q, d] : [d, q, b, a]));
      facet(cornice, ...(k > 0 ? [d, q, b, a] : [a, b, q, d]));
    }
    turned(x, z, [[size*.42, y, plaster], [size*.24, y + size*.75], [size*.22, y + size*1.2, trim], [size*.09, y + size*1.38],
      [size*.1, y + size*1.56], [0, y + size*1.7]], 5);
  }
  // Two boys with trumpets crouch at the feet of each winged figure beside the small domes.
  function wingedGroup(x, y, z, k) {
    if (light) return crest(x, y, z, 2.5, true);
    figure(x, y + .25, z, 2.9, -k*.25, { wings: true, horn: k, hands: k > 0 ? [[-.42, 1.1, .2], [.62, 1.62, .24]] : [[-.62, 1.62, .24], [.42, 1.1, .2]], lean: k*.1 });
    block(x, y + .13, z, 2.3, .26, 1.9, plaster);
    figure(x - k*1.05, y + .2, z + .4, 2.1, -k*.9, { bare: true, seat: true, horn: -1, hands: [[-.5, 1.02, .3], [.24, .74, .32]], lean: -.1 });
    figure(x + k*.95, y + .1, z + .55, 2.05, k*.7, { bare: true, seat: true, hands: [[-.3, .8, .32], [.36, 1.12, .2]], lean: .12 });
  }
  // The seated groups on the pavilion corners: a large draped figure, one arm out, a youth at its side.
  function seatedGroup(x, y, z, facing, k) {
    if (light) return crest(x, y, z, 2.6, false);
    const u = Math.cos(facing), v = Math.sin(facing), at = (a, b) => [x + a*u + b*v, z + b*u - a*v];
    figure(x, y + .15, z, 3.1, facing, { seat: true, hands: k > 0 ? [[-.46, 1.12, .2], [.3, .7, .34]] : [[-.3, .7, .34], [.46, 1.12, .2]] });
    const [a, b] = at(k*1.15, .55), [d, e] = at(-k*1.2, .35);
    figure(a, y, b, 2.15, facing + k*.35, { bare: true, seat: k > 0, hands: [[-.3, .9, .26], [.28, .66, .3]], lean: -k*.14 });
    carve(skin([[[0, 0, 0], [.55, 0, 0], [0, 0, .5]], [[.05, .5, -.05], [.42, 0, 0], [0, 0, .4]], [[0, .95, -.1], [.2, 0, 0], [0, 0, .2]]], 8, { sub: 2, dome: .4, poles: 1 }), cornice, d, y, e, 1);
  }
  // Tall groups of the elements stand on pedestals in the recesses beside each entrance (plates 23, 33).
  function recessGroup(x, z, k) {
    sweep([[x - 1.5, z - 1.5], [x - 1.5, z + 1.25], [x + 1.5, z + 1.25], [x + 1.5, z - 1.5]],
      [[0, .2, cornice], [.5, .2, cornice], [.6, 0, plaster], [3.5, 0, trim], [3.6, .18, trim], [4.1, .18, trim], [4.2, -1.3]]);
    if (light) return crest(x, 4.1, z, 4.9, false);
    carve(skin([[[0, 0, 0], [1.45, 0, 0], [0, 0, 1.1]], [[.1*k, 1.3, -.1], [1.15, 0, 0], [0, 0, .9]], [[0, 2.5, -.3], [.55, 0, 0], [0, 0, .5]]], 10, { sub: 2, dome: .25, poles: 1 }), trim, x, 4, z, 1);
    // Plate 33: the group is one rough pyramid, eight metres from pedestal to point, of cloth and figures
    // crowded together, with deep hollows between them.
    for (let i = 0; i < 11; i++) {
      const b = (i/10 - .5)*3.1, m = Math.abs(b), fore = i % 2 ? .62 : .25, w = .22*Math.sin(i*2.4);
      carve(limb([[b, .1, fore + .25], [b*.92 + w, 2, fore + .2], [b*.84 - w, 4.3 - .2*m, fore + .15], [b*.56 + w*.7, 6.3 - .7*m, fore], [b*.24 + k*.25, 8.2 - 1.3*m, .1]],
        [.44, .52, .5, .4, .1], 9, { sub: 2, dome: .7, poles: 1, flat: .8 }), trim, x, 4, z, 1);          // the trim colour alone is drawn without joints
    }
    figure(x + k*.35, 4.5, z + 1.2, 2.75, k*.1, { bare: true, seat: true, hands: [[-.42, .5, .36], [.4, 1.3, .16]], lean: k*.1 });
    figure(x, 6.1, z + .95, 3.7, -k*.2, { hands: k > 0 ? [[-.34, 1.95, .12], [.44, .95, .22]] : [[-.44, .95, .22], [.34, 1.95, .12]], lean: k*.08 });
    figure(x - k*.95, 5.5, z + .9, 3, -k*.5, { bare: true, seat: true, hands: [[-.44, .6, .4], [.3, .98, .3]], lean: -k*.16 });
    figure(x + k*.95, 4.25, z + .95, 3, k*.45, { bare: true, seat: true, hands: [[-.3, .62, .42], [.5, .74, .3]], lean: k*.18 });
  }

  const mirror = path => path.map(([x, z]) => [-x, z]).reverse();
  function prism(path, rows) {
    sweep(path, rows, true);
    const [y, , color] = rows.at(-1);
    facet(color ?? trim, ...path.map(([x, z]) => [x, y, z]));
  }
  const M = 27, W = 4.26, R = 2.69, pier = 36.3, inner = 17.7, set = H - .9, pane = .65, front = 9.45, jut = 30.45;
  const back = 33.08;                           // the window in the side of each recess
  // Rusticated courses on the corner piers and round the recesses: sunk joints 70 cm apart.
  const courses = [];
  if (light) courses.push([Y.belt, 0, plaster], [Y.architrave, 0]);
  else {
    const n = 17, h = (Y.architrave - Y.belt)/n;
    for (let j = 0; j < n; j++) {
      const y = Y.belt + j*h;
      courses.push([y, 0, plaster], [y + h - .11, 0, shade], [y + h - .11, -.07, shade], [y + h, -.07, shade]);
    }
    courses.push([Y.architrave, 0]);
  }
  const lowerPlan = round([[-A, H], [-A, C], [-front, C], [-front, jut], [-7.6, jut], [-7.6, ENTRY.wall + .1],
    [7.6, ENTRY.wall + .1], [7.6, jut], [front, jut], [front, C], [A, C], [A, H], [H, H]]);
  // One Doric entablature runs round the pavilions, into the recesses and out over the columns.
  sweep(lowerPlan, light ? [[Y.architrave, -.9, shade], [Y.architrave, 0, plaster], [Y.corona, 0, shade], [Y.corona + .12, 1, trim],
    [Y.corona + .62, 1.15, trim], [Y.ledge, -.3]]
    : [[Y.architrave, -.9, shade], [Y.architrave, 0, trim], [16.55, 0, trim], [16.55, .05, trim], [16.82, .05, trim], [16.82, .14, trim],
      [Y.frieze, .14, trim], [Y.frieze, 0, plaster], [17.9, 0, shade], [17.9, .1, cornice], [18.02, .28, trim], [Y.corona, .3, shade],
      [Y.corona, .98, trim], [18.38, .98, cornice], [18.48, 1.05, trim], [18.66, 1.18, trim], [18.74, 1.18, trim], [Y.ledge, -.3]], true);
  const deck = (l, r, b, t, y, color = 0xb9ac97) => facet(color, [l, y, t], [r, y, t], [r, y, b], [l, y, b]);
  // The ledge under the great order, and the plain basement below it.
  const belt = [[Y.base - .02, 0, shade], [Y.base, .22, trim], [3.75, .22, cornice], [3.85, .12, trim], [4.2, .12, trim], [4.28, .28, trim], [Y.belt, .28, trim], [Y.belt + .02, -1.4]];
  const podium = [[0, .3, cornice], [.75, .3, cornice], [.86, 0]];

  for (let k = 0; k < 4; k++) {
    turn(k*quarter);
    sweep([[pier, set], [pier, H], [H, H], [H, pier], [set, pier]], courses);
    sweep([[-inner, set], [-inner, H], [-A, H], [-A, back + 3.4]], courses);
    sweep([[A, back + 3.4], [A, H], [inner, H], [inner, set]], courses);
    sweep([[-A, back - 3.4], [-A, C], [-front, C], [-front, ENTRY.wall]], courses);
    sweep([[front, ENTRY.wall], [front, C], [A, C], [A, back - 3.4]], courses);
    // From one entrance round the corner pavilion to the next. The telegraph office opens off one recess.
    const side0 = [[front, ENTRY.wall], [front, C], [A, C], [A, H], [H, H], [H, A]], side1 = [[C, A], [C, front], [ENTRY.wall, front]];
    sweep([...side0, ...side1], belt);
    for (const path of k ? [[...side0, ...side1]] : [side0, side1]) sweep(path, podium);
    for (const path of [[[-A, C], [-front, C], [-front, ENTRY.wall]], [[front, ENTRY.wall], [front, C], [A, C]]]) sweep(path, [[.85, 0, plaster], [Y.base, 0]]);
    deck(A + .2, H - .6, A + .2, H - .6, Y.ledge + .1);
    for (const side of [-1, 1]) deck(side*8.525 - .9, side*8.525 + .9, C, jut, Y.ledge);

    for (const side of [-1, 1]) {
      const u = a => side*a;
      // The basement's wide light between two narrow ones under each tall window.
      const [l, r] = side < 0 ? [-H, -A] : [A, H];
      face(l, r, .86, 1.46, H, plaster); face(l, r, 3.24, Y.base, H, plaster);
      const cuts = [];
      for (const q of [M - W, M + W]) for (const [a, w] of [[-2.32, 1.08], [0, 2.4], [2.32, 1.08]]) cuts.push([u(q) + a, w]);
      cuts.sort((a, b) => a[0] - b[0]);
      let edge = l;
      for (const [x, w] of cuts) {
        face(edge, x - w/2, 1.46, 3.24, H, plaster);
        face(x - w/2, x + w/2, 1.46, 3.24, H - .45, recess);
        facet(shade, [x - w/2, 1.46, H], [x - w/2, 1.46, H - .45], [x - w/2, 3.24, H - .45], [x - w/2, 3.24, H]);
        facet(shade, [x + w/2, 1.46, H - .45], [x + w/2, 1.46, H], [x + w/2, 3.24, H], [x + w/2, 3.24, H - .45]);
        facet(shade, [x - w/2, 3.24, H - .45], [x + w/2, 3.24, H - .45], [x + w/2, 3.24, H], [x - w/2, 3.24, H]);
        facet(trim, [x - w/2, 1.46, H], [x + w/2, 1.46, H], [x + w/2, 1.46, H - .45], [x - w/2, 1.46, H - .45]);
        if (!light && w > 2) face(x - .05, x + .05, 1.46, 3.24, H - .4, cornice);
        edge = x + w/2;
      }
      face(edge, r, 1.46, 3.24, H, plaster);
      // Two tall arched windows stand back between three engaged columns.
      for (const q of [M - W, M + W]) {
        const [a, b] = q < M ? [inner, M] : [M, pier], x = u(q);
        archWall(Math.min(u(a), u(b)), Math.max(u(a), u(b)), Y.belt, Y.architrave, set, x, R, Y.sill, Y.spring, pane, plaster, windowBand, light ? 10 : 20);
        sash(x, set - pane, R, Y.sill, Y.spring, !light && (q < M ? -1 : 1));
        for (const e of [-1, 1]) {
          face(x + e*(R + .33) - .33, x + e*(R + .33) + .33, Y.belt, 11.95, set + .12, trim);
          if (light) face(x + e*(R + .36) - .43, x + e*(R + .36) + .43, 11.95, 12.9, set + .2, trim);
          else block(x + e*(R + .36), 12.42, set + .17, .86, .95, .34, trim, true);
          if (!light) block(x + e*(R + .36), 12.78, set + .22, 1, .2, .44, cornice, true);
        }
        if (!light) block(x, 15.95, set + .17, .6, .72, .34, trim, true);
      }
      for (const a of [inner + 1.02, M, pier - 1.02]) doric(u(a), H - .78, Y.belt, Y.architrave, .62);

      // The side of the recess carries one window of the same size.
      turn((k - side)*quarter);
      const x = side*back, z = -A, [a, b] = side < 0 ? [-H, -C] : [C, H], office = k === 1 && side === -1;
      archWall(x - 3.4, x + 3.4, Y.belt, Y.architrave, z, x, R, Y.sill, Y.spring, pane, plaster, windowBand, light ? 10 : 20);
      sash(x, z - pane, R, Y.sill, Y.spring, 0);
      if (!light) for (const e of [-1, 1]) block(x + e*(R + .36), 12.42, z + .17, .7, .95, .34, trim, true);
      if (office) {
        telegraphOffice(spec, walk, groundLevel - .04, x, z, { block, panel, facet, course, light, plaster, recess, top: Y.base, jamb: 2.86 });
      } else {
        face(a, b, .86, 1.46, z, plaster); face(a, b, 3.24, Y.base, z, plaster);
        face(a, x - 2.86, 1.46, 3.24, z, plaster); face(x + 2.86, b, 1.46, 3.24, z, plaster);
        face(x - 2.86, x + 2.86, 1.46, 3.24, z - .3, recess);
        for (const e of [-1, 1]) block(x + e*1.49, 2.35, z - .15, .58, 1.78, .3, plaster, true);
        for (const e of [-1, 1]) {
          const [v, w] = e < 0 ? [z, z - .3] : [z - .3, z], j = x + e*2.86;
          facet(shade, [j, 1.46, v], [j, 1.46, w], [j, 3.24, w], [j, 3.24, v]);
        }
        facet(trim, [x - 2.86, 1.46, z], [x + 2.86, 1.46, z], [x + 2.86, 1.46, z - .3], [x - 2.86, 1.46, z - .3]);
        facet(shade, [x - 2.86, 3.24, z - .3], [x + 2.86, 3.24, z - .3], [x + 2.86, 3.24, z], [x - 2.86, 3.24, z]);
      }
      turn(k*quarter);
    }
    // The parapet round each pavilion: panels of pierced eight-pointed stars between solid pedestals.
    const top = H - .2, wall = [[Y.ledge - .05, .25, trim], [19.5, .25, trim], [19.6, 0, plaster], [20.15, 0, plaster]];
    const rim = [[21.8, 0, shade], [21.8, .2, trim], [Y.parapet, .2, trim], [Y.parapet, -.95, trim], [21.8, -.95, plaster], [Y.ledge, -.75]];
    const walk0 = [[A + .2, C], [A + .2, top], [top, top], [top, A + .2], [C, A + .2]];
    sweep(walk0, wall); sweep(walk0, rim);
    const stars = [inner + 1.5, M + .7].flatMap(a => [0, 1, 2, 3].map(j => a + 1.87*(j + .5)));
    const openings = (from, to, list, z) => {
      let edge = from;
      for (const x of list) {
        face(edge, x - .84, 20.15, 21.8, z, plaster);
        face(x - .84, x + .84, 20.15, 21.8, z - .22, 0x80786e);
        for (const e of [-1, 1]) if (!light) {
          const [v, w] = e < 0 ? [z, z - .22] : [z - .22, z];
          facet(shade, [x + e*.84, 20.15, v], [x + e*.84, 20.15, w], [x + e*.84, 21.8, w], [x + e*.84, 21.8, v]);
        }
        face(x - .09, x + .09, 20.15, 21.8, z - .07, trim);
        face(x - .84, x + .84, 20.89, 21.06, z - .06, trim);
        for (const d of [-1, 1]) facet(trim, [x - .84, 20.975 - d*.76 - .07, z - .05], [x + .84, 20.975 + d*.76 - .07, z - .05],
          [x + .84, 20.975 + d*.76 + .07, z - .05], [x - .84, 20.975 - d*.76 + .07, z - .05]);
        if (!light) boss(x, 20.975, z - .06, [[.24, 0, trim], [.2, .08, trim], [0, .12]], 8);
        edge = x + .84;
      }
      face(edge, to, 20.15, 21.8, z, plaster);
    };
    for (const side of [-1, 1]) {
      openings(...(side < 0 ? [-top, -A - .2, stars.map(x => -x).reverse()] : [A + .2, top, stars]), top);
      turn((k - side)*quarter);
      openings(...(side < 0 ? [-top, -C] : [C, top]), [0, 1, 2, 3].map(j => side*(C + 2.1 + 1.87*(j + .5))).sort((a, b) => a - b), -A - .2);
      turn(k*quarter);
      // A seated group on each outer corner pedestal, and flags on urns between them (plate 23).
      const seat = Y.parapet - .02;
      seatedGroup(side*(A + 1.75), seat, top - 1.1, -side*.25, side);
      if (side > 0) seatedGroup(H - 1.75, seat, H - 1.75, quarter/2, 1);
      for (const [a, striped] of light ? [[M + .05, side > 0]] : [[inner + .55, true], [M + .05, side > 0], [34.9, side < 0]]) {
        const x = side*a, z = top - .4;
        block(x, seat + .15, z, .8, .3, .8, trim);
        turned(x, z, light ? [[.2, seat + .3, plaster], [.45, seat + .9], [.3, seat + 1.6]]
          : [[.16, seat + .3, plaster], [.42, seat + .62], [.44, seat + .95], [.16, seat + 1.22, trim],
            [.45, seat + 1.62, trim], [.47, seat + 1.7, shade], [.1, seat + 1.7]], light ? 5 : 9);
        flag(x, z, seat + 1.6, striped);
      }
    }

    // The entrance. Its arch wall steps out of the recess and single Doric columns stand clear in front.
    const e = ENTRY, n = light ? 14 : 40, deep = 1.5;
    archWall(-front, front, .28, Y.architrave, e.wall, 0, e.r, .28, e.centre, deep, plaster, light
      ? [[0, .3, trim], [1.3, .3, trim], [1.45, 0]]
      : [[0, .03, shade], [0, .28, trim], [.42, .28, shade], [.48, .4, trim], [1.02, .4, shade], [1.08, .5, trim], [1.38, .5, cornice], [1.45, .02]], n);
    entranceSash(e.r, .28, e.centre, e.wall - deep, k === 2);
    block(0, .14, 27.2, 2*front, .28, 3, cornice);
    block(0, .07, 29.05, 13.5, .14, .7, cornice);
    for (const side of [-1, 1]) {
      const x = side*e.column;
      block(side*6.25, 4.2, e.wall + .2, 1.5, 7.56, .4, trim, true);
      block(side*6.25, .9, e.wall + .27, 1.66, 1.24, .54, cornice, true);
      for (const [y, h, w, d] of light ? [[8.44, .92, 1.9, .6]] : [[8.1, .24, 1.66, .5], [8.46, .48, 1.8, .6], [8.8, .2, 2, .72]]) block(side*6.3, y, e.wall + d/2, w, h, d, trim, true);
      block(x, 10.3, e.wall + .12, 1.5, 12, .24, plaster, true);
      prism([[x - .95, e.axis - .95], [x - .95, e.axis + .95], [x + .95, e.axis + .95], [x + .95, e.axis - .95]],
        light ? [[0, .2, cornice], [.9, .2, cornice], [1, 0, plaster], [4.8, 0, trim], [4.9, .15, trim], [5.27, .15]]
          : [[0, .22, cornice], [.8, .22, cornice], [.95, .1, cornice], [1.05, 0, plaster], [4.6, 0, trim], [4.7, .08, trim], [4.95, .2, trim], [5.27, .2, trim], [5.27, .1]]);
      doric(x, e.axis, 5.27, Y.architrave, .7);
      recessGroup(side*11.75, 28.3, side);
      // A standing figure over each column, against the attic.
      block(x, 19.5, e.axis - .2, 1.5, .95, 1.5, trim);
      if (light) crest(x, 19.97, e.axis - .2, 1.85, false);
      else figure(x, 19.97, e.axis - .2, 1.95, -side*.1, { hands: side > 0 ? [[-.2, 1.28, .2], [.2, .98, .24]] : [[-.24, .92, .24], [.26, 1.2, .16]], lean: side*.06 });
      if (light) for (const [a, b] of [[4.4, 13.3], [5.3, 12]]) {
        const wing = [[side*a, b + 2.6, e.wall + .05], [side*(a + 1.5), b, e.wall + .05], [side*(a + 1.9), b + 2.2, e.wall + .3]];
        facet(cornice, ...(side > 0 ? wing : wing.reverse()));
      }
      else {
        statuary(side);
        // The spandrel round each winged figure is filled with scrolled leaf (plates 23 and 33).
        for (let i = 0; i < 9; i++) {
          const q = .32 + i*.125, r0 = e.r + .95 + .5*(i % 2), a = side*r0*Math.cos(q), y = e.centre + r0*Math.sin(q);
          if (y > 15.6 || Math.abs(a) > 7.7) continue;
          const w = Math.min(.85, 7.75 - Math.abs(a)), h = Math.min(.95, 15.9 - y);
          carve(limb([[0, 0, .04], [side*w*.45, h*.3, .16], [side*w, h*.95, .1], [side*w*.5, h*1.02, .2], [side*w*.45, h*.7, .08]], [.1, .2, .17, .14, .05], 6, { dome: .7, poles: 1, flat: .5 }), trim, a, y, e.wall, 1);
        }
      }
    }
    const key = [[-.36, 14.5], [.36, 14.5], [.6, Y.architrave], [-.6, Y.architrave]];
    facet(trim, ...key.map(([x, y]) => [x, y, e.wall + .78]));
    for (const i of [1, 3]) {
      const [a, b] = [key[i], key[(i + 1) % 4]];
      facet(cornice, [a[0], a[1], e.wall], [b[0], b[1], e.wall], [b[0], b[1], e.wall + .78], [a[0], a[1], e.wall + .78]);
    }
    facet(shade, [-.36, 14.5, e.wall], [.36, 14.5, e.wall], [.36, 14.5, e.wall + .78], [-.36, 14.5, e.wall + .78]);

    // The attic over the entrance carries an inscription. The court face reads on plate 23; its third
    // line is partly hidden there, and the other three faces are too faint to read.
    const attic = [[-A - .2, C + .1], [-front, C + .1], [-front, e.wall + .05], [front, e.wall + .05], [front, C + .1], [A + .2, C + .1]];
    sweep(attic, [[Y.ledge - .2, .25, trim], [19.6, .25, trim], [19.7, 0, plaster], [23.05, 0, cornice], [23.12, .12, trim], [23.3, .25, trim], [Y.attic, .25, trim], [Y.attic, -1.6]]);
    if (k === 1 && !light) {
      const lines = ['COLUMBUS SAILED FROM PALOS', 'WITH THREE SMALL VESSELS AUGUST 3,', 'AND LANDED ON THE BAHAMA ISLANDS,', 'OCTOBER 12, 1492.'];
      lines.forEach((text, i) => lettering(facet, text, 0, 22.25 - i*.66, e.wall + .09, [8.4, 10.2, 11, 4.7][i], .4, shade, 'roman'));
    } else if (!light) for (const [i, w] of [9, 10.4, 10.8, 5].entries()) face(-w/2, w/2, 22.36 - i*.66, 22.56 - i*.66, e.wall + .065, 0xe4d9c4);

    // Plinth of the upper stage, its low openings between the columns, and the colonnade.
    for (let j = -3; j <= 3; j++) face(j*BAY - .52, j*BAY + .52, 23.78, 24.2, C + .47, recess);
    for (let j = 0; j < 8; j++) ionic(k, (j - 3.5)*BAY, C - .45);
    for (const a of [-1, 1]) {
      const q = quarter/2 + a*.59;
      ionic(k, CHAMFER + 4.05*Math.sin(q), CHAMFER + 4.05*Math.cos(q), q);
    }
    const shaft = [[OPENING, 22.4], [OPENING, C], [PIER, C], [CHAMFER, C - 2.15], [CHAMFER, 22.4]];
    for (const path of [shaft, mirror(shaft)]) {
      sweep(path, light ? [[Y.floor, 0, plaster], [Y.soffit, 0]] : [[Y.floor, .16, cornice], [Y.floor + .35, .16, cornice], [Y.floor + .5, 0, plaster],
        [Y.soffit - .8, 0, cornice], [Y.soffit - .72, .07, trim], [Y.soffit - .5, .07, trim], [Y.soffit - .45, 0, trim], [Y.soffit - .2, .1, trim], [Y.soffit, .1]], true);
    }
    if (!light) for (const side of [-1, 1]) face(side*14.85 - .03, side*14.85 + .03, Y.floor + .5, Y.soffit - .8, C + .012, shade);
  }
  turn(0);
  // The plain wall of the telegraph office stands a hand's breadth forward; close its outer end.
  block(H + .08, Y.base/2, A - .06, .23, Y.base - .01, .27, plaster);

  // The upper stage: a broad front on each side, splayed piers, and a bowed bay set back in every corner.
  const bend = Array.from({ length: (light ? 4 : 10) + 1 }, (_, i, a = quarter*i/(light ? 4 : 10)) =>
    [CHAMFER + BEND*Math.sin(a), CHAMFER + BEND*Math.cos(a)]);
  const stage = round([[-PIER, C], [PIER, C], [CHAMFER, C - 2.15], ...bend, [C - 2.15, CHAMFER]]);
  sweep(stage, [[Y.attic - .1, .46, trim], [24.45, .46, trim], [24.52, .3, trim], [Y.floor, .3, 0xb9ac97], [Y.floor, -.6]], true);
  slab(stage.map(([x, z]) => [x*.99, z*.99]), Y.floor - .01, 0xb9ac97);
  sweep(stage, light ? [[Y.soffit, -.95, shade], [Y.soffit, 0, trim], [Y.upperFrieze, .14, plaster], [Y.dentil, 0, shade], [Y.upperCorona, .95, trim], [39.45, 1.2, trim], [Y.terrace, -.2]]
    : [[Y.soffit, -.95, shade], [Y.soffit, 0, trim], [36.78, 0, trim], [36.78, .06, trim], [37.1, .06, trim], [37.16, .15, cornice], [Y.upperFrieze, .15, trim],
      [Y.upperFrieze, 0, plaster], [37.86, 0, cornice], [Y.dentil, .12, shade], [38.36, .12, cornice], [38.42, .36, trim], [Y.upperCorona, .4, shade],
      [Y.upperCorona, .95, trim], [38.9, .95, cornice], [38.98, 1.03, trim], [39.3, 1.2, trim], [39.45, 1.2, trim], [Y.terrace, -.2]], true);
  slab(stage.map(([x, z]) => [x*.99, z*.99]), Y.terrace, 0xb9ac97);
  if (!light) {
    for (let i = 0; i < stage.length; i++) {
      const [x, z] = stage[i], [u, v] = stage[(i + 1) % stage.length], l = Math.hypot(u - x, v - z), n = Math.round(l/.44);
      if (l < .6) continue;
      const a = [(u - x)/l, (v - z)/l], o = [-a[1], a[0]], p = (t, d, y) => [x + a[0]*t + o[0]*d, y, z + a[1]*t + o[1]*d];
      for (let j = 0; j < n; j++) {
        const t = l*(j + .5)/n - .12, w = t + .24, b = 37.96, h = 38.3, f = .3;
        facet(trim, p(t, f, b), p(w, f, b), p(w, f, h), p(t, f, h));
        facet(shade, p(t, .12, b), p(w, .12, b), p(w, f, b), p(t, f, b));
        facet(cornice, p(t, .12, b), p(t, f, b), p(t, f, h), p(t, .12, h));
        facet(cornice, p(w, f, b), p(w, .12, b), p(w, .12, h), p(w, f, h));
      }
    }
  }
  // The dark hall behind the gallery, with the two rails that cross it on plates 23 and 33.
  const octagon = Array.from({ length: 8 }, (_, k) => {
    const a = Math.PI/8 - k*Math.PI/4 + Math.PI, r = 20/Math.cos(Math.PI/8);
    return [-r*Math.sin(a), -r*Math.cos(a)];
  }).reverse();
  const hall = round([[-17.75, 20.15], [17.75, 20.15]]);
  sweep(hall, [[Y.floor - .1, 0, recess], [Y.soffit + .1, 0]], true);
  for (const y of [26.9, 32]) sweep(hall, [[y, .05, 0x5b5346], [y + .2, .05]], true);
  slab(stage.map(([x, z]) => [x*.985, z*.985]), Y.soffit + .05, shade, false);
  const around = (rows) => sweep(octagon, rows.map(([y, r, color]) => [y, r - 20, color]), true);

  for (let k = 0; k < 4; k++) {
    turn(k*quarter);
    const wall = C - .1, edge = 13.6;
    sweep([[-edge, wall], [edge, wall]], [[Y.terrace - .1, .1, trim], [40.12, .1, trim], [40.16, 0, plaster], [40.62, 0, trim], [40.68, .1, trim], [40.85, .1, trim], [40.85, -.7, plaster], [Y.terrace, -.7]]);
    const plinth = [[edge, 23], [edge, C + .05], [PIER, C + .05], [CHAMFER + .03, C - 2.1], [CHAMFER + .03, 23]];
    for (const path of [plinth, mirror(plinth)]) prism(path, light ? [[Y.terrace - .1, 0, plaster], [Y.blocks, 0]]
      : [[Y.terrace - .1, .12, trim], [40.26, .12, trim], [40.32, 0, plaster], [42.95, 0, cornice], [43, .12, trim], [43.2, .2, trim], [43.42, .2, trim], [Y.blocks, .08, trim]]);
    for (const side of [-1, 1]) wingedGroup(side*16.3, Y.blocks, C - 1.25, side);
    // Lamps on iron stems above the columns, with shells and scrolls linking their feet.
    for (let j = 0; j < 8; j++) {
      const x = (j - 3.5)*BAY, z = C - .45;
      if (!light) boss(x, 39.22, C + 1.14, [[.2, 0, trim], [.16, .15, trim], [0, .22]], 7);
      turned(x, z, light ? [[.3, 40.85, trim], [.16, 42.05]] : [[.42, 40.85, trim], [.42, 41.05, cornice], [.22, 41.2, trim], [.34, 41.5], [.13, 41.95, trim], [.2, 42.1, trim], [.06, 42.2]], light ? 4 : 7);
      turned(x, z, [[.06, 42.05, recess], [.05, 45.4, recess], [.5, 45.68, recess], [.5, 45.76, bronze], [0, 45.78]], light ? 3 : 6);
      if (light || j === 7) continue;
      const m = x + BAY/2;
      boss(m, 41.3, z, [[.42, -.1, cornice], [.44, .06, trim], [.3, .18, shade], [.2, .14, trim], [0, .3]], 10);
      for (let i = 0; i < 5; i++) {
        const a = quarter*(.3 + .35*i);
        carve(limb([[.3*Math.cos(a), .3*Math.sin(a), 0], [.56*Math.cos(a), .56*Math.sin(a), 0]], [.1, .12], 5, { dome: .9, poles: 1, flat: .5 }), trim, m, 41.3, z, 1);
      }
      for (const s of [-1, 1]) carve(limb([[s*.4, 41.25, 0], [s*.62, 41.5, 0], [s*.85, 41.2, 0], [s*1.08, 41.06, 0], [s*1.32, 41.5, 0]], [.08, .1, .1, .1, .07], 4, { sub: 1, dome: .5, poles: 1 }), plaster, m, 0, z, 1);
    }
    // Each corner's small dome, smooth and dark, rises from the round parapet between two blocks.
    const q = CHAMFER, n = light ? 12 : 28;
    turned(q, q, light ? [[4.75, Y.terrace - .1, plaster], [4.75, 43, trim], [5, 44.6, trim], [4.35, 44.75, bronze], [4, 46.4], [2.9, 47.8], [0, 48.65]]
      : [[4.88, Y.terrace - .1, trim], [4.88, 40.2, trim], [4.75, 40.28, plaster], [4.75, 42.9, cornice], [4.9, 42.98, trim], [4.98, 43.25, trim], [4.75, 43.36, plaster],
        [4.75, 43.95, trim], [5, 44.2, trim], [5, 44.6, trim], [4.38, 44.72, bronze], [4.33, 45.4], [4.08, 46.2], [3.62, 47], [2.95, 47.7], [2.1, 48.22], [1, 48.54]], n);
    if (!light) turned(q, q, [[1.15, 48.5, trim], [1.2, 48.66, trim], [1, 48.76, trim], [.3, 48.86, cornice], [.3, 49.06, plaster], [.66, 49.5], [.7, 49.62, shade], [.5, 49.68, plaster], [.66, 49.95], [.58, 50.35], [.3, 50.75], [0, 50.95]], 12);
  }
  turn(0);

  // The eight-sided drum, its cornice, and the gilded attic with the dark band of garlands.
  const band = 0x725131;
  around(light ? [[Y.terrace, 20.5, trim], [44.95, 20.6, plaster], [46.7, 20.2, trim], [46.95, 19.45, plaster], [51.5, 19.45, shade], [52.3, 20.5, trim], [Y.drumLip, 20.74, gilt], [Y.band, 19.6, band],
    [Y.garland, 19.6, highlight], [Y.skirt, 20, highlight], [Y.skirt, 19.4]]
    : [[Y.terrace, 20.5, plaster], [44.7, 20.5, trim], [44.75, 20.64, trim], [44.95, 20.64, trim], [44.95, 20.1, plaster], [46.6, 20.1, trim], [46.68, 20.3, trim], [46.9, 20.3, trim], [46.95, 19.45, plaster],
      [51.3, 19.45, cornice], [51.36, 19.65, trim], [51.6, 19.7, trim], [51.66, 19.85, cornice], [51.95, 19.9, trim], [52.05, 20.1, shade], [52.3, 20.15, shade], [52.3, 20.62, trim], [52.6, 20.66, cornice], [52.68, 20.74, trim], [Y.drumLip, 20.74, trim],
      [53.02, 20.35, gilt], [53.9, 20.25, highlight], [54.06, 20.32, highlight], [Y.band, 20.1, bronze], [Y.band, 19.6, band], [Y.garland, 19.6, bronze], [Y.garland, 19.9, highlight], [56.4, 19.95, gilt], [56.5, 20.12, highlight], [56.74, 20.14, highlight], [Y.skirt, 19.5]]);

  const levels = light ? [56.9, 60, 63.5, 67, 70.2, 72.9, 74.6, 75.5, 77.6, 79.6]
    : [56.9, 58.6, 60.5, 62.5, 64.5, 66.5, 68.4, 70.2, 71.9, 73.4, 74.6, 75.5, 77, 78.4, 79.6];
  const railTop = levels.indexOf(RAIL[1]), railFoot = levels.indexOf(RAIL[0]);
  for (let side = 0; side < 8; side++) {
    turn(side*quarter/2);
    // A point on the gilded shell: x along the face in metres, height, and how proud it stands.
    const wide = (y, d) => TAN*(shellAt(y) + d);
    const skinAt = (x, y, d) => {
      const e = .05, slope = (shellAt(Math.min(79.6, y + e)) - shellAt(Math.max(56.9, y - e)))/(2*e), l = Math.hypot(1, slope);
      return [x, y - d*slope/l, shellAt(y) + d/l];
    };
    // Three sunk fields on a face. The ribs between them keep their width, so the fields narrow as
    // the dome closes in; the ribs at the corners take up the rest.
    const half = y => 1.47 - .95*Math.min(1, (y - 56.9)/17.7);
    const profile = y => {
      const f = half(y), w = .98, e = wide(y, 0), o = 3*f + 2*w, k = Math.max(.42, (e - o)/2);
      if (light) return [[-f, 0], [f, 0], [f + w, .24], [f + 2*w, 0], [o, 0], [e, .3]];
      return [[-f, -.16], [f, -.16], [f + .05, .02], [f + .42, .06], [f + .5, -.02], [f + w - .2, -.02], [f + w - .13, .14], [f + w, .2], [f + w + .13, .14], [f + w + .2, -.02],
        [f + 2*w - .5, -.02], [f + 2*w - .42, .06], [f + 2*w - .05, .02], [f + 2*w, -.16], [o, -.16], [o + .05, .02], [o + .3*k, .06], [o + .34*k, 0],
        [e - .92*k, 0], [e - .86*k, .15], [e - .62*k, .17], [e - .55*k, .04], [e - .4*k, .26], [e, .36]];
    };
    const tones = light ? [field, highlight, highlight, field, highlight]
      : [field, bronze, highlight, gilt, highlight, highlight, highlight, highlight, highlight, highlight, gilt, highlight, bronze, field, gilt, highlight, gilt, gilt, gilt, highlight, gilt, highlight, highlight];
    for (const way of [-1, 1]) {
      const strips = profile(60).length - 1;
      for (let i = way < 0 ? 1 : 0; i < strips; i++) {
        let low;
        for (let j = 0; j <= railFoot; j++) {
          const y = levels[j], row = profile(y), end = (q) => {
            const [x, d] = row[q], p = skinAt(x, y, d);
            if (q === strips) p[0] = TAN*p[2];
            return [way*p[0], p[1], p[2]];
          };
          const a = end(i), b = end(i + 1), pair = (way > 0 ? [a, b] : [b, a]).map(p => pointIndex(tones[i], p));
          if (low) quad(low[0], low[1], pair[1], pair[0]);
          low = pair;
        }
      }
    }
    // Plain trapezoids above the rail, each in a raised frame, close in to the crown.
    const level = (y, d, x = 1) => { const p = skinAt(0, y, d); return [x*TAN*p[2], p[1], p[2]]; };
    const ring = (a, d, b, e, color, x = 1) => facet(color, level(a, d, -x), level(a, d, x), level(b, e, x), level(b, e, -x));
    ring(RAIL[0] - .2, -.3, RAIL[0] - .1, .34, bronze);
    ring(RAIL[0] - .1, .34, RAIL[1], .34, highlight);
    ring(RAIL[1], .34, RAIL[1] + .06, 0, gilt);
    for (let j = railTop; j < levels.length - 1; j++) ring(levels[j], .02, levels[j + 1], .02, gilt, .8);
    for (const way of [-1, 1]) {
      const strip = (x, d, u, e, color) => {
        let low;
        for (const y of levels.slice(railTop)) {
          const a = level(y, d, way*x), b = level(y, e, way*u), pair = (way > 0 ? [a, b] : [b, a]).map(p => pointIndex(color, p));
          if (low) quad(low[0], low[1], pair[1], pair[0]);
          low = pair;
        }
      };
      strip(.8, .02, .82, .2, bronze); strip(.82, .2, .93, .2, highlight);
      strip(.93, .2, 1, .36, highlight);
    }
    if (!light) {
      // Beads strung along every rib, in short runs between narrow reels.
      const bead = (x, y, d, r) => {
        const a = skinAt(x, y, d), b = skinAt(x, y + .66, d), m = skinAt(x, y + .33, d + r*.9), l = skinAt(x - r, y + .33, d - .02), e = skinAt(x + r, y + .33, d - .02);
        facet(0xffedbe, a, e, m); facet(0xffedbe, a, m, l); facet(0xb47728, l, m, b); facet(0xffedbe, m, e, b);
      };
      for (let y = 57.5; y < 73.6; y += .92) {
        const f = half(y), e = wide(y, .2), k = Math.max(.42, (e - 3*f - 1.96)/2);
        for (const way of [-1, 1]) { bead(way*(f + .98), y, .14, .22); bead(way*(e - .74*k), y, .16, .17); }
      }
      // The casting hung in each field (plates 23 and 33): flowers and ribbon over leaves, a tilted shield and a pendant.
      for (const j of [-1, 0, 1]) {
        const on = (x, y, d) => { const q = skinAt(j*2*(half(y) + .98) + x, y, d - .16); return q; };
        const stem = (list, radii, n, color, o = {}) => carve(limb(list.map(p => on(...p)), radii, n, { dome: .8, poles: 1, ...o }), color, 0, 0, 0, 1);
        // A leaf or petal: base, tip and breadth, its midrib raised.
        const leaf = (a, b, u, v, w, color = highlight) => {
          const l = Math.hypot(u - a, v - b), p = -(v - b)/l*w, q = (u - a)/l*w, x = a + (u - a)*.55, y = b + (v - b)*.55;
          const foot = on(a, b, .06), tip = on(u, v, .14), m = on(x, y, .1 + w*.75), g = on(x + p, y + q, .03), h = on(x - p, y - q, .03);
          facet(0xbc873d, foot, m, g); facet(color, foot, h, m); facet(0xbc873d, g, m, tip); facet(color, m, h, tip);
        };
        stem([[0, 65, .08], [.04, 66.6, .14], [0, 68.4, .1]], [.1, .1, .06], 5, gilt);
        for (const way of [-1, 1]) for (const [a, b, u, v, w] of [[.05, 68.3, .5, 68.5, .17], [.05, 68.4, .36, 69, .17], [.06, 67.3, .72, 67.5, .2], [.06, 67.5, .56, 68.1, .17],
          [.06, 66.3, .8, 66.9, .2], [.06, 66.2, .62, 66.1, .17], [.1, 65.4, .78, 66.2, .22], [.4, 64.4, 1, 63.9, .2], [.1, 63.9, .6, 63.3, .2]]) leaf(way*a, b, way*u, v, w);
        leaf(0, 68.5, 0, 69.35, .22);
        const [x, y, z] = on(0, 64.75, .1), lean = (shellAt(66) - shellAt(63.5))/2.5, tilt = .3;
        const u = [Math.cos(tilt), Math.sin(tilt), Math.sin(tilt)*lean], v = [-Math.sin(tilt), Math.cos(tilt), Math.cos(tilt)*lean];
        const disc = (r, t, d) => Array.from({ length: 14 }, (_, i) => {
          const a = r*Math.cos(Math.PI*i/7), b = t*Math.sin(Math.PI*i/7);
          return [x + a*u[0] + b*v[0], y + a*u[1] + b*v[1] + d*.3, z + a*u[2] + b*v[2] + d];
        });
        const rows = [disc(.95, .76, 0), disc(.9, .71, .26), disc(.7, .54, .26), disc(.64, .48, .16)].map((p, i) => p.map(q => pointIndex([bronze, highlight, gilt, highlight][i], q)));
        const core = pointIndex(highlight, [x, y + .14, z + .5]);
        for (let i = 0; i < 14; i++) {
          const m = (i + 1) % 14;
          for (let r = 0; r < 3; r++) quad(rows[r][i], rows[r][m], rows[r + 1][m], rows[r + 1][i]);
          indices.push(rows[3][i], rows[3][m], core);
        }
        for (const way of [-1, 1]) stem([[way*.1, 64, .1], [way*.46, 63.55, .2], [way*.34, 62.95, .16], [way*.1, 62.75, .1]], [.1, .12, .12, .08], 5, highlight);
        stem([[0, 64.1, .1], [0, 62.95, .2]], [.1, .16], 5, highlight);
        stem([[-.42, 62.72, .12], [.42, 62.72, .12]], [.13, .13], 5, gilt);
        leaf(0, 62.7, 0, 62.15, .24);
      }
    }
    // Drum wall: three framed roundels to a face, each holding a dark globe, between flat pilasters.
    const z = 19.45, mid = 49.02;
    for (const x of [-5.25, 0, 5.25]) {
      if (!light) for (const [l, r, b, t] of [[-1.75, 1.75, 50.75, 50.87], [-1.75, 1.75, 47.3, 47.42], [-1.87, -1.75, 47.3, 50.87], [1.75, 1.87, 47.3, 50.87]]) face(x + l, x + r, b, t, z + .035, shade);
      boss(x, mid, z, light ? [[1.25, .05, trim], [.9, .2, 0x716456], [0, .45]] : [[1.26, 0, cornice], [1.26, .1, trim], [1.1, .24, trim], [.96, .24, shade], [.87, .06, 0x655749], [.84, .1, 0x716456], [.66, .36, 0x716456], [.36, .5, 0x716456], [0, .55]], light ? 7 : 16);
    }
    for (const x of [-7.56, -2.62, 2.62, 7.56]) {
      if (light) face(x - .43, x + .43, 46.95, 51.25, z + .14, trim);
      else block(x, 49.1, z + .07, .86, 4.3, .14, trim, true);
      if (!light) { block(x, 51.05, z + .12, 1.02, .42, .24, trim, true); block(x, 47.12, z + .1, .98, .3, .2, cornice, true); }
    }
    // Masks and shells on the cornice, then two garlands to each dark panel, with the corner herms.
    if (!light) for (const x of [-2.9, 2.9]) {
      boss(x, 52.62, 20.72, [[.24, 0, trim], [.2, .2, trim], [0, .3]], 8);
      boss(x, 53.45, 20.4, [[.5, -.05, bronze], [.48, .1, highlight], [.3, .02, bronze], [0, .2]], 10);
    }
    for (const x of [-2.72, 2.72]) {
      if (light) face(x - .39, x + .39, Y.band, Y.garland, 19.85, gilt);
      else block(x, (Y.band + Y.garland)/2, 19.72, .78, Y.garland - Y.band, .26, gilt, true);
      if (!light) face(x - .25, x + .25, Y.band + .2, Y.garland - .2, 19.865, highlight);
    }
    const span = TAN*19.9/3, drop = light ? 3 : 6;
    for (let i = -3; i < 3; i++) {
      const at = t => [(i + t)*span, 55.85 - 1.05*Math.sin(Math.PI*t), 19.98 + .12*Math.sin(Math.PI*t)];
      if (light) {
        for (let j = 0; j < drop; j++) {
          const a = at(j/drop), b = at((j + 1)/drop);
          facet(highlight, [a[0], a[1] - .18, a[2] + .1], [b[0], b[1] - .18, b[2] + .1], [b[0], b[1] + .18, b[2]], [a[0], a[1] + .18, a[2]]);
        }
        continue;
      }
      carve(limb(Array.from({ length: drop + 1 }, (_, j) => at(j/drop)), Array.from({ length: drop + 1 }, (_, j) => .13 + .12*Math.sin(Math.PI*j/drop)), 5, { dome: 0 }), gilt, 0, 0, 0, 1);
      if (i > -3) carve(limb([[i*span, 56.05, 20.1], [i*span, 55.55, 20.22], [i*span, 54.75, 20.08]], [.14, .2, .05], 6, { dome: .6, poles: 1 }), highlight, 0, 0, 0, 1);
    }
    // Antefixes, masks and scrolled horns stand round the crown.
    const crown = light ? [[.52, 81.2], [0, 82.15]] : [[.3, 81.2], [.46, 81.6], [.36, 82], [0, 82.3]];
    const outline = [...crown.map(([x, y]) => [x, y]), ...crown.slice(0, -1).reverse().map(([x, y]) => [-x, y])];
    facet(bronze, ...outline.map(([x, y]) => [x, y, 6.78])); facet(bronze, ...outline.reverse().map(([x, y]) => [x, y, 6.55]));
    if (!light) {
      boss(0, 80.9, 6.78, [[.34, 0, gilt], [.28, .2, gilt], [.12, .28, bronze], [0, .2]], 8);
      for (const way of [-1, 1]) carve(limb([[way*.4, 80.7, 6.86], [way*1, 81, 6.9], [way*1.6, 80.72, 6.86], [way*2.2, 80.95, 6.8]], [.07, .1, .1, .06], 5, { sub: 2, dome: .6, poles: 1 }), gilt, 0, 0, 0, 1);
    }
    turn((side + .5)*quarter/2);
    const r = 20/Math.cos(Math.PI/8), far = 6.9/Math.cos(Math.PI/8);
    if (light) { block(0, 55.3, r - .1, .7, 3.1, .8, gilt, true); facet(gilt, [0, 80.5, far], [0, 80.6, far + .7], [0, 81.9, far + .6]); facet(gilt, [0, 81.9, far + .6], [0, 80.6, far + .7], [0, 80.5, far]); }
    else {
      block(0, 54.6, r - .05, .86, 1.9, .9, gilt, true);
      carve(limb([[0, 53.3, r + .6], [0, 54.2, r + .42], [0, 55.2, r + .56], [0, 56.1, r + .4], [0, 57.2, r + .1]], [.2, .3, .4, .36, .24], 7, { sub: 1, dome: .7, poles: 1 }), highlight, 0, 0, 0, 1);
      carve(limb([[0, 57.1, r + .12], [0, 57.75, r + .12]], [.24, .17], 8, { dome: 1, poles: 1 }), gilt, 0, 0, 0, 1);
      carve(limb([[0, 57.9, r + .1], [0, 58.5, r + .02], [0, 59.2, r + .2]], [.14, .1, .03], 6, { dome: .8, poles: 1 }), highlight, 0, 0, 0, 1);
      for (const way of [-1, 1]) carve(limb([[way*.1, 57.8, r + .1], [way*.36, 58.2, r + .05], [way*.26, 58.75, r + .15]], [.09, .08, .03], 5, { dome: .8, poles: 1 }), gilt, 0, 0, 0, 1);
carve(limb([[0, 80.5, far - .2], [0, 80.5, far + .16], [0, 80.9, far + .36], [0, 81.35, far + .2], [0, 81.68, far + .28], [0, 81.72, far + .52]], [.26, .36, .32, .22, .18, .13], 6, { sub: 1, dome: .9, poles: 1 }), bronze, 0, 0, 0, 1);
    }
  }
  turn(0);
  around(light ? [[79.5, 6.3, highlight], [80.3, 6.7, bronze], [81.3, 6.7, bronze], [81.3, 6.2]]
    : [[79.5, 6.2, highlight], [79.72, 6.3, highlight], [79.8, 6.55, highlight], [80.05, 6.62, bronze], [80.12, 6.4, gilt], [80.3, 6.4, bronze], [80.36, 6.72, bronze], [81.15, 6.72, gilt], [81.25, 6.86, gilt], [81.42, 6.86, bronze], [81.42, 6.2, bronze], [80.9, 6.2]]);
  slab(octagon.map(([x, z]) => [x*.32, z*.32]), light ? 81.28 : 80.9, bronze);

  // The pedestals that stand clear of the traced walls stop a visitor too.
  const part = spec.footprints[0], walls = walk?.walls.get(part);
  if (walls) for (let k = 0; k < 4; k++) for (const side of [-1, 1]) for (const [x, z, w, d] of [[side*ENTRY.column, ENTRY.axis, 2.34, 2.34], [side*11.75, 28.2, 3.4, 2.9]]) {
    turn(k*quarter - spec.bearing_deg*Math.PI/180);
    const at = (a, b) => [spec.e + (x + a*w/2)*c + (z + b*d/2)*s, spec.n - (z + b*d/2)*c + (x + a*w/2)*s];
    const ring = [at(-1, 1), at(1, 1), at(1, -1), at(-1, -1)];
    ring.forEach((a, i) => walls.push({ a, b: ring[(i + 1) % 4] }));
  }
  turn(0);

  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  // Pack the linear palette to keep the denser relief under the prior buffer size.
  geometry.setAttribute('color', new THREE.Uint8BufferAttribute(colors, 3, true));
  geometry.computeVertexNormals();
  const count = vertices.length/3;
  // Reconstructed exterior on the confidence channel, separately from its
  // attested building identity. No textures or additional render passes.
  geometry.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(count).fill(1), 1));
  tagFairCloth(geometry, cloth);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 });
  confidence?.patch(material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'context:fair:administration-building-1893';
  mesh.rotation.y = -THREE.MathUtils.degToRad(spec.bearing_deg);
  mesh.position.set(spec.e, groundLevel - 0.04, -spec.n);
  mesh.receiveShadow = true;
  return [mesh];
}
