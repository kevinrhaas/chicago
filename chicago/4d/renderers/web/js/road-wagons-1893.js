// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * road-wagons-1893.js — the delivery wagons, buggies and farm wagons of the 1893 city districts (T-4935).
 *
 * One geometry for each kind, painted by its owner, in the frame horse-railway-1871.js drives its
 * carriages in: x across, y up from the road, z forward. The wheels are not here: that module hangs
 * four turning ones on the axles (omnibusWheelPlaces), and its horses, harness, reins and driver go
 * with every kind. The measures come from data/context/1893_*.json `traffic.wagons`. The forms are
 * the common ones of the trade catalogues of the time; no one wagon is copied
 * (L-1893-district-transport-4935). No name is lettered on any of them.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const IRON = '#262422', WOOD = '#4a3a2a', LEATHER = '#1d1b1a', CUSHION = '#35302b';

function kit() {
  const parts = [];
  const paint = (g, color) => {
    const c = new THREE.Color(color), flat = g.index ? g.toNonIndexed() : g, n = flat.getAttribute('position').count;
    if (flat !== g) g.dispose();
    flat.deleteAttribute('uv');
    if (!flat.getAttribute('normal')) flat.computeVertexNormals();
    flat.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
    parts.push(flat);
  };
  const k = {
    box(w, h, d, x, y, z, color, rx = 0) { const g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); g.translate(x, y, z); paint(g, color); },
    bar(a, b, r, color, sides = 6) {
      const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), d = q.clone().sub(p), g = new THREE.CylinderGeometry(r, r, d.length(), sides, 1, true);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
      g.translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2); paint(g, color);
    },
    line(pts, r, color, sides = 5) { for (let i = 1; i < pts.length; i++) k.bar(pts[i - 1], pts[i], r, color, sides); },
    /** A thin skin over a grid of points, seen from both sides and lit as the curve it is. */
    skin(rows, color) {
      for (const turn of [false, true]) {
        const g = new THREE.BufferGeometry(), c = rows[0].length, idx = [];
        g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3));
        for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < c - 1; j++) { const a = i * c + j, b = a + c; idx.push(...(turn ? [a, b + 1, b, a, a + 1, b + 1] : [a, b, b + 1, a, b + 1, a + 1])); }
        g.setIndex(idx); g.computeVertexNormals(); paint(g, color);
      }
    },
    /** The axles, the reach between them and a spring over each: crosswise before, and behind. */
    gear(spec, color) {
      const [df, dr] = spec.wheel_d_m, zf = spec.wheelbase_m / 2 - .05, zr = -spec.wheelbase_m / 2 - .05, hr = spec.track_m / 2 + .05, hf = hr * .82 + .01;
      k.bar([-hr, dr / 2, zr], [hr, dr / 2, zr], .03, IRON); k.bar([-hf, df / 2, zf], [hf, df / 2, zf], .03, IRON);
      k.bar([0, dr / 2 + .02, zr], [0, df / 2 + .05, zf], .032, color);
      for (const [y, z, w] of [[df / 2, zf, hf * .72], [dr / 2, zr, hr * .72]]) {
        const top = spec.floor_m - .06, mid = (y + .04 + top) / 2, arc = (s) => Array.from({ length: 7 }, (_, i) => { const t = i / 3 - 1; return [w * t, mid + s * (top - mid) * (1 - t * t), z]; });
        k.line(arc(1), .018, IRON, 4); k.line(arc(-1), .018, IRON, 4);
      }
    },
    seat(w, y, z, color, back = .34) {
      k.box(w, .1, .44, 0, y - .05, z, CUSHION); k.box(w + .05, .05, .48, 0, y - .125, z, color);
      if (back) k.box(w + .03, back, .05, 0, y + back / 2 - .02, z - .25, color, -.14);
    },
    done() {
      const g = mergeGeometries(parts, false);
      for (const p of parts) p.dispose();
      g.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(1), 1));
      g.computeBoundingSphere();
      return g;
    },
  };
  return k;
}

/** A top buggy: a shallow box on springs, one seat, a leather dash and a leather top on three bows. */
export function buggyGeometry(spec, livery) {
  const k = kit(), L = spec.body_m, zc = spec.body_z_m ?? 0, W = spec.width_m, y0 = spec.floor_m, hw = W / 2, zS = spec.box_z_m, yS = spec.box_m, yR = spec.roof_m;
  k.gear(spec, livery.trim);
  k.box(W, .05, L, 0, y0, zc, livery.trim);
  for (const s of [-1, 1]) { k.box(.03, .2, L, s * hw, y0 + .1, zc, livery.body); k.box(.036, .02, L + .01, s * hw, y0 + .2, zc, livery.trim); }
  for (const z of [zc - L / 2, zc + L / 2]) k.box(W, .2, .03, 0, y0 + .1, z, livery.body);
  k.box(W + .02, yS - y0 - .18, .44, 0, (y0 + yS) / 2 - .06, zS, livery.body);
  k.seat(W + .12, yS, zS, livery.body, .42);
  k.box(W - .04, .42, .03, 0, y0 + .34, spec.dash_z_m, LEATHER, -.16);
  // the top: sides to the seat's ends, the back closed, its roof a low arch over three bows
  const hx = hw + .1, root = [zS - .1, yS + .05], bows = [[zS - .42, yR - .26], [zS - .3, yR - .03], [zS + .2, yR], [zS + .74, yR - .13]];
  const arch = (z, y) => Array.from({ length: 7 }, (_, i) => { const t = i / 3 - 1; return [hx * t, y - .07 * t * t, z]; });
  k.skin(bows.map(([z, y]) => arch(z, y)), LEATHER);
  k.skin([arch(zS - .3, yS - .05), arch(zS - .42, yR - .26)], LEATHER);
  for (const s of [-1, 1]) {
    for (const [z, y] of bows) k.bar([s * (hw + .06), root[1], root[0]], [s * hx, y - .07, z], .012, IRON, 4);
    k.skin([[[s * hx, yS, zS - .3], [s * hx, yS + .1, zS - .02]], [[s * hx, yR - .33, zS - .42], [s * hx, yR - .07, zS + .16]]], LEATHER); // the quarter behind the seat
    k.box(.05, .03, .2, s * (hw + .1), y0 - .16, zc + .3, IRON);                                            // the step
  }
  return k.done();
}

/** A covered delivery wagon: a panelled body with a door behind, its roof carried on over the driver's seat. */
export function deliveryGeometry(spec, livery) {
  const k = kit(), L = spec.body_m, zc = spec.body_z_m ?? 0, W = spec.width_m, hw = W / 2, y0 = spec.floor_m, yE = spec.eaves_m, yR = spec.roof_m, zS = spec.box_z_m, yS = spec.box_m;
  const zB = zc - L / 2, zF = zS - .32, zN = spec.dash_z_m, yW = y0 + (yE - y0) * .46;
  k.gear(spec, livery.trim);
  k.box(W, .07, zN - zB, 0, y0, (zN + zB) / 2, livery.trim);
  for (const s of [-1, 1]) {
    k.box(.04, yW - y0, zF - zB, s * hw, (y0 + yW) / 2, (zB + zF) / 2, livery.panel);
    k.box(.035, yE - yW, zF - zB, s * (hw - .005), (yW + yE) / 2, (zB + zF) / 2, livery.body);
    for (const y of [y0 + .03, yW, yE - .05]) k.box(.05, .05, zF - zB + .02, s * (hw + .005), y, (zB + zF) / 2, livery.trim);
    const n = Math.max(2, Math.round((zF - zB) / .62));
    for (let i = 0; i <= n; i++) k.box(.05, yE - y0, .05, s * (hw + .004), (y0 + yE) / 2, zB + (zF - zB) * i / n, livery.trim);
    // the low side by the driver's feet, and the post that holds the roof before him
    k.box(.035, .36, zN - zF, s * hw, y0 + .18, (zF + zN) / 2, livery.panel);
    k.bar([s * (hw - .02), y0 + .3, zN - .02], [s * (hw - .02), yE, zN - .02], .02, livery.trim);
    k.box(.24, .04, .2, s * (hw + .06), y0 - .28, zN - .25, IRON);
  }
  k.box(W, yE - y0, .04, 0, (y0 + yE) / 2, zB, livery.body); k.box(W - .24, yE - y0 - .24, .05, 0, (y0 + yE) / 2, zB, livery.panel); k.box(.03, yE - y0 - .24, .06, 0, (y0 + yE) / 2, zB, livery.trim);
  k.box(W, yE - y0, .04, 0, (y0 + yE) / 2, zF, livery.body);
  k.seat(W - .12, yS, zS, livery.trim, 0); k.box(W - .16, yS - y0 - .16, .4, 0, (yS + y0) / 2 - .06, zS, livery.panel);
  k.box(W, .5, .04, 0, y0 + .26, zN, livery.panel, -.14);
  const arch = (z, d = 0) => Array.from({ length: 9 }, (_, i) => { const t = i / 4 - 1; return [(hw + .05) * t, yR - d - (yR - yE) * t * t, z]; });
  k.skin([arch(zB - .06), arch(zN + .14)], livery.roof ?? '#8d8674');
  for (const z of [zB, zF]) k.skin([arch(z), arch(z).map(([x, , q]) => [x, yE - .02, q])], livery.body);
  for (const z of [zB - .06, zN + .14]) k.line(arch(z, .02), .02, livery.trim, 4);
  return k.done();
}

/** A farm or stock-yard box wagon: an open plank box on bolsters, a spring seat across it, the brake beside. */
export function boxWagonGeometry(spec, livery) {
  const k = kit(), L = spec.body_m, zc = spec.body_z_m ?? 0, W = spec.width_m, hw = W / 2, y0 = spec.floor_m, yT = spec.eaves_m, zS = spec.box_z_m, yS = spec.box_m;
  const [df, dr] = spec.wheel_d_m, zf = spec.wheelbase_m / 2 - .05, zr = -spec.wheelbase_m / 2 - .05, hr = spec.track_m / 2 + .05;
  for (const [y, z, h] of [[df / 2, zf, hr * .82], [dr / 2, zr, hr]]) { k.box(2 * h - .1, .1, .1, 0, y, z, livery.trim); k.box(W + .12, y0 - y - .05, .1, 0, (y + y0) / 2, z, livery.trim); }
  k.bar([0, dr / 2, zr - .3], [0, df / 2 + .03, zf], .045, livery.trim);
  k.box(W, .05, L, 0, y0, zc, WOOD);
  const n = 3, h = (yT - y0) / n;
  for (let i = 0; i < n; i++) {
    for (const s of [-1, 1]) k.box(.035, h - .015, L, s * hw, y0 + h * (i + .5), zc, livery.body);
    for (const z of [zc - L / 2 + .03, zc + L / 2 - .03]) k.box(W - .04, h - .015, .035, 0, y0 + h * (i + .5), z, livery.body);
  }
  for (const s of [-1, 1]) {
    k.box(.05, .035, L + .02, s * hw, yT, zc, livery.trim);
    for (let i = 0; i <= 3; i++) k.box(.05, yT - y0 + .12, .07, s * (hw + .035), (y0 + yT) / 2 - .04, zc - L / 2 + .12 + (L - .24) * i / 3, livery.trim);
    k.line([[s * .34, yT - .02, zS - .26], [s * .34, yS - .16, zS + .1]], .02, IRON, 4); k.line([[s * .34, yT - .02, zS + .3], [s * .34, yS - .16, zS - .06]], .02, IRON, 4);
  }
  k.seat(W - .06, yS, zS, livery.body, .26);
  k.box(W - .1, .04, .3, 0, y0 + .24, spec.dash_z_m - .16, WOOD, -.5);
  k.bar([-hw - .09, y0 - .1, zS + .1], [-hw - .11, yS - .05, zS + .42], .016, IRON, 4);
  return k.done();
}

/** By `kind`, for horse-railway-1871.js `bodies`. */
export const WAGON_BODIES_1893 = Object.freeze({ buggy: buggyGeometry, delivery: deliveryGeometry, van: deliveryGeometry, wagon: boxWagonGeometry });
