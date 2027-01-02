// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-hair-ears.js: the scalp's strands stop at the ear (T-3553; the owner, 2027-01-02, of John
 * Glessner at 1 m: "Looks like there is hair penetrating the ear").
 *
 * human-hair.js lays each strand card over the hair cap, and the cap runs on under the ear as if
 * there were none. A strand combed down and back from the temple therefore went in through the
 * ear's front rim and came out again in its bowl. Here each card is followed from its root, along
 * its middle and both edges, against the ear's own skin. Where it would enter the skin it ends;
 * where it is rooted inside the ear's flesh it is not drawn. Hair combed over the ear (a bun drawn
 * back, a girl's curls) never enters it and is left alone, and so is the hair behind the ear.
 *
 * The ear is found from the body itself: only the back of an ear, on the side of a head, has skin
 * facing the head. Nothing random is drawn, so every other strand of every person stays where it
 * was. Geometry made once at a near body's build: no draw, texture or per-frame work.
 */
import * as THREE from 'three';
import { SLICE } from './human-build-steps.js';

/**
 * seed_cm    where the back of an ear can be, in the face's frame (human-skin.js headFrame, cm)
 * cap_in_cm  how far the cap is drawn in under an ear, so that it does not show through the bowl
 * oval       the ear's outline as an oval (1 at its edge): all of that within the first, none past the second
 * inward     how far a triangle must face the head to be the back of an ear
 * grow_cm    the box round those triangles, grown to take in the ear's front and bowl
 * sink_m     how far past the skin a strand's end is carried, so that it meets it with no gap
 */
export const EARS = Object.freeze({
  seed_cm: Object.freeze({ x: 5, y: Object.freeze([-8, 5]), z: Object.freeze([-16, -4]) }),
  cap_in_cm: .25, oval: Object.freeze([.6, .95]),
  inward: .35, grow_cm: Object.freeze({ x: 1, y: .4, z: 1.2 }), sink_m: .0005, slice: 256,
});

/** The ears' skin: per side, its box in the face's frame (cm, x away from the head) and its triangles (metres). */
export function earSkin(face, f) {
  const { P, index } = face, o = f.o, X = f.x, Y = f.y, Z = f.z;
  const n = P.length / 3, L = new Float32Array(3 * n), S = EARS.seed_cm, near = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const a = P[3 * i] - o.x, b = P[3 * i + 1] - o.y, c = P[3 * i + 2] - o.z;
    const x = L[3 * i] = (a * X.x + b * X.y + c * X.z) * 100, y = L[3 * i + 1] = (a * Y.x + b * Y.y + c * Y.z) * 100, z = L[3 * i + 2] = (a * Z.x + b * Z.y + c * Z.z) * 100;
    near[i] = Math.abs(x) > S.x - 2 && y > S.y[0] - 2 && y < S.y[1] + 2 && z > S.z[0] - 2 && z < S.z[1] + 2 ? 1 : 0;
  }
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  const sides = [1, -1].map(side => ({ side, lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], tris: [] }));
  const kept = [];
  for (let t = 0; t < index.length; t += 3) if (near[index[t]] && near[index[t + 1]] && near[index[t + 2]]) kept.push(t);
  for (const t of kept) {
    const tri = [index[t], index[t + 1], index[t + 2]], x = L[3 * tri[0]];
    const ear = sides[x > 0 ? 0 : 1];
    // The triangle's own winding, not its smoothed normals: the rim's are turned outward.
    A.fromArray(L, 3 * tri[0]); B.fromArray(L, 3 * tri[1]).sub(A); C.fromArray(L, 3 * tri[2]).sub(A);
    B.cross(C); const len = B.length();
    if (!(len > 0) || B.x / len * ear.side > -EARS.inward) continue;
    if (!tri.every(i => L[3 * i] * ear.side > S.x && L[3 * i + 1] > S.y[0] && L[3 * i + 1] < S.y[1] && L[3 * i + 2] > S.z[0] && L[3 * i + 2] < S.z[1])) continue;
    for (const i of tri) for (let k = 0; k < 3; k++) { const v = k ? L[3 * i + k] : L[3 * i] * ear.side; ear.lo[k] = Math.min(ear.lo[k], v); ear.hi[k] = Math.max(ear.hi[k], v); }
  }
  for (const ear of sides) {
    if (!(ear.hi[1] - ear.lo[1] > 2)) { ear.hi[0] = -Infinity; continue; }   // no ear modelled here
    const g = EARS.grow_cm;
    ear.at = { lo: ear.lo.slice(), hi: ear.hi.slice() };   // the ear itself, before the box is grown
    ear.lo[0] -= g.x; ear.hi[0] += g.x; ear.lo[1] -= g.y; ear.hi[1] += g.y; ear.lo[2] -= g.y; ear.hi[2] += g.z;
  }
  for (const t of kept) {
    const i = index[t], j = index[t + 1], k = index[t + 2], ear = sides[L[3 * i] > 0 ? 0 : 1];
    let out = false;
    for (let d = 0; d < 3 && !out; d++) {
      const s = d ? 1 : ear.side, a = L[3 * i + d] * s, b = L[3 * j + d] * s, c = L[3 * k + d] * s;
      out = Math.max(a, b, c) < ear.lo[d] || Math.min(a, b, c) > ear.hi[d];
    }
    if (out) continue;
    const p = [P[3 * i], P[3 * i + 1], P[3 * i + 2], P[3 * j], P[3 * j + 1], P[3 * j + 2], P[3 * k], P[3 * k + 1], P[3 * k + 2]];
    ear.tris.push(p, [Math.min(p[0], p[3], p[6]), Math.min(p[1], p[4], p[7]), Math.min(p[2], p[5], p[8]), Math.max(p[0], p[3], p[6]), Math.max(p[1], p[4], p[7]), Math.max(p[2], p[5], p[8])]);
  }
  return sides;
}

/** How far out from the middle of an ear a point (y, z, cm) lies: 1 at the oval round it. */
const oval = ({ lo, hi }, y, z) => Math.hypot((2 * y - lo[1] - hi[1]) / (hi[1] - lo[1]), (2 * z - lo[2] - hi[2]) / (hi[2] - lo[2]));

const hit = { t: 0, out: false };
/** The first of `tris` the segment a..b passes through: how far along it (0..1), and whether outward. */
function firstSkin(tris, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  let best = Infinity, outward = false;
  for (let m = 0; m < tris.length; m += 2) {
    const B = tris[m + 1];
    if (Math.max(a[0], b[0]) < B[0] || Math.min(a[0], b[0]) > B[3] || Math.max(a[1], b[1]) < B[1] || Math.min(a[1], b[1]) > B[4]
      || Math.max(a[2], b[2]) < B[2] || Math.min(a[2], b[2]) > B[5]) continue;
    const T = tris[m], e1x = T[3] - T[0], e1y = T[4] - T[1], e1z = T[5] - T[2], e2x = T[6] - T[0], e2y = T[7] - T[1], e2z = T[8] - T[2];
    const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x, det = -(dx * nx + dy * ny + dz * nz);
    if (Math.abs(det) < 1e-18) continue;
    const ox = a[0] - T[0], oy = a[1] - T[1], oz = a[2] - T[2], t = (ox * nx + oy * ny + oz * nz) / det;
    if (t < 0 || t > 1 || t >= best) continue;
    const qx = oy * dz - oz * dy, qy = oz * dx - ox * dz, qz = ox * dy - oy * dx;
    const u = (e2x * qx + e2y * qy + e2z * qz) / det, v = -(e1x * qx + e1y * qy + e1z * qz) / det;
    if (u < 0 || v < 0 || u + v > 1) continue;
    best = t; outward = det < 0;
  }
  hit.t = best; hit.out = outward;
  return best <= 1;
}

/**
 * End the cards laid in `out` (human-hair.js growHair: vertices in pairs across each card, root
 * first, chiCard.y 0 at the root) where they would enter an ear. Vertices stay in place and in
 * number; the strips past the ear leave `out.index`. A card rooted in the ear's bowl, in front of
 * its skin, is not drawn either, unless the cut is worn `over` the ears. Returns { ended, dropped }.
 */
export function* endAtEars(out, ears, f, { over = false } = {}) {
  const P = out.position, n = P.length / 3, done = { ended: 0, dropped: 0 };
  ears = ears.filter(e => e.tris.length);
  if (!ears.length) return done;
  const cut = new Uint8Array(n);   // 1: no strip starts at this pair
  const local = (i, k, v) => (P[3 * i] - f.o.x) * v.x + (P[3 * i + 1] - f.o.y) * v.y + (P[3 * i + 2] - f.o.z) * v.z;
  const a = [0, 0, 0], b = [0, 0, 0];
  let cards = 0;
  for (let first = 0; first < n;) {
    let last = first + 2;
    while (last < n && out.card[4 * last + 1] > 0) last += 2;
    if (++cards % EARS.slice === 0) yield SLICE;
    const x = local(first, 0, f.x) * 100, ear = ears.find(e => e.side * x > 0);
    let passes = false;
    for (let i = first; ear && i < last && !passes; i += 2) {
      const X = local(i, 0, f.x) * 100 * ear.side, Y = local(i, 1, f.y) * 100, Z = local(i, 2, f.z) * 100;
      passes = X > ear.lo[0] - 1 && X < ear.hi[0] + 1 && Y > ear.lo[1] - 1 && Y < ear.hi[1] + 1 && Z > ear.lo[2] - 1 && Z < ear.hi[2] + 1;
    }
    if (passes && !over && oval(ear.at, local(first, 1, f.y) * 100, local(first, 2, f.z) * 100) < EARS.oval[0]) {
      for (let k = 0; k < 3; k++) { a[k] = (P[3 * first + k] + P[3 * first + 3 + k]) / 2; b[k] = a[k] - f.x.getComponent(k) * ear.side * .015; }
      if (firstSkin(ear.tris, a, b) && !hit.out) {   // toward the head, the ear's skin is under it
        for (let k = 0; k < 3; k++) b[k] = a[k] + f.x.getComponent(k) * ear.side * .03;
        if (!firstSkin(ear.tris, a, b)) { for (let j = first; j < last; j++) cut[j] = 1; done.dropped++; passes = false; }
      }
    }
    for (let i = first; passes && i + 2 < last; i += 2) {
      let t = Infinity, inside = false;
      for (let side = 0; side < 3; side++) {   // the middle, then the two edges
        for (let k = 0; k < 3; k++) {
          a[k] = side ? P[3 * (i + side - 1) + k] : (P[3 * i + k] + P[3 * i + 3 + k]) / 2;
          b[k] = side ? P[3 * (i + side + 1) + k] : (P[3 * i + 6 + k] + P[3 * i + 9 + k]) / 2;
        }
        if (!firstSkin(ear.tris, a, b)) continue;
        if (hit.out) inside = true;
        t = Math.min(t, hit.t);
      }
      if (t > 1) continue;
      if (inside) {   // it comes OUT of the skin here, so it was rooted in the ear
        for (let j = first; j < last; j++) cut[j] = 1;
        done.dropped++;
      } else {
        // The strip that meets the skin ends just in it; the rest of the card is not drawn.
        const length = Math.hypot(...[0, 1, 2].map(k => (P[3 * i + 6 + k] + P[3 * i + 9 + k] - P[3 * i + k] - P[3 * i + 3 + k]) / 2));
        const s = Math.min(1, t + EARS.sink_m / Math.max(1e-6, length));
        for (let c = 0; c < 2; c++) {
          for (const [A, size] of [[P, 3], [out.normal, 3], [out.strand, 3]]) for (let k = 0; k < size; k++)
            A[size * (i + 2 + c) + k] = A[size * (i + c) + k] + (A[size * (i + 2 + c) + k] - A[size * (i + c) + k]) * s;
          out.card[4 * (i + 2 + c) + 1] = out.card[4 * (i + c) + 1] + (out.card[4 * (i + 2 + c) + 1] - out.card[4 * (i + c) + 1]) * s;
        }
        for (let j = i + 2; j < last; j++) cut[j] = 1;
        done.ended++;
      }
      break;
    }
    first = last;
  }
  if (done.ended + done.dropped) {
    let w = 0;
    const I = out.index;
    for (let q = 0; q < I.length; q += 6) { if (cut[I[q]]) continue; for (let k = 0; k < 6; k++) I[w++] = I[q + k]; }
    I.length = w;
  }
  return done;
}

/**
 * The cap under an ear, drawn in toward the head (`scalp`: its metricSurface). The cap is a few
 * points a centimetre apart, and between them it stood a hair's breadth outside the ear's bowl:
 * a dark fleck or two in the ear. Returns its points in metres with those moved, or null where
 * none is under an ear. The skin behind the ear shows in its place.
 */
export function capUnderEars(scalp, ears, f) {
  const P = Float32Array.from(scalp.P);
  let moved = 0;
  for (let i = 0; i < P.length; i += 3) {
    const a = P[i] - f.o.x, b = P[i + 1] - f.o.y, c = P[i + 2] - f.o.z;
    const x = (a * f.x.x + b * f.x.y + c * f.x.z) * 100, y = (a * f.y.x + b * f.y.y + c * f.y.z) * 100, z = (a * f.z.x + b * f.z.y + c * f.z.z) * 100;
    const ear = ears.find(e => e.at && e.side * x > 0);
    if (!ear || ear.side * x < ear.at.lo[0] - 2 || ear.side * x > ear.at.hi[0]) continue;
    const r = oval(ear.at, y, z), t = Math.min(1, Math.max(0, (EARS.oval[1] - r) / (EARS.oval[1] - EARS.oval[0])));
    if (!(t > 0)) continue;
    const by = -ear.side * EARS.cap_in_cm / 100 * t * t * (3 - 2 * t);
    P[i] += f.x.x * by; P[i + 1] += f.x.y * by; P[i + 2] += f.x.z * by; moved++;
  }
  return moved ? P : null;
}
