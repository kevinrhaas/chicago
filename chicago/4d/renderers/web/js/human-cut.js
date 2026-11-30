// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-cut.js — cloth cut clean along a line (T-3553, the owner 2026-11-29: "the collar of the
 * coats often have a jagged end").
 *
 * An opening made by folding the cloth inside it back behind the layer under it (the frock
 * coat's waistcoat V, human-frockcoat.js) shows its edge where the two surfaces cross, and they
 * cross triangle by triangle: drawn, the edge saws back and forth across the shirt in teeth as
 * wide as the cloth's faces. Cut instead, every triangle the line crosses is split on the line
 * itself (new points where the line meets its edges, every attribute carried there: position,
 * normal, UV, skin weights blended bone by bone), and what lies inside is left out, so the edge
 * runs along the line, as straight or as curved as it is, at every level.
 *
 * cutGeometry(geometry, f): `f(i)` is a signed value per vertex, kept where >= 0, cut where < 0.
 * Edges are shared (a point on an edge is made once, for both triangles on it), so no crack
 * opens; a UV seam's two copies of a point are cut at the same place. Returns { kept, cut,
 * added } (triangles kept whole, triangles split, vertices added), or null when nothing was cut.
 */
import * as THREE from 'three';

const EPS = 1e-7;

export function cutGeometry(geometry, f) {
  const idx = geometry.index; if (!idx) return null;
  const a = idx.array, n0 = geometry.attributes.position.count;
  const F = new Float64Array(n0);
  for (let i = 0; i < n0; i++) { const v = f(i); F[i] = Math.abs(v) < EPS ? (v < 0 ? -EPS : EPS) : v; }
  let any = false;
  for (let t = 0; t < a.length; t++) if (F[a[t]] < 0) { any = true; break; }
  if (!any) return null;
  // New points, one per cut edge: [i, j, t] (t from i to j).
  const made = new Map(), extra = [];
  const point = (i, j) => {
    const k = i < j ? i * n0 + j : j * n0 + i;
    let p = made.get(k);
    if (p === undefined) {
      const lo = Math.min(i, j), hi = Math.max(i, j), t = F[lo] / (F[lo] - F[hi]);
      p = n0 + extra.length; extra.push([lo, hi, t]); made.set(k, p);
    }
    return p;
  };
  const out = []; let kept = 0, cut = 0;
  for (let t = 0; t < a.length; t += 3) {
    const v = [a[t], a[t + 1], a[t + 2]], s = v.map((i) => F[i] >= 0);
    const ins = s.filter(Boolean).length;
    if (ins === 3) { out.push(v[0], v[1], v[2]); kept++; continue; }
    if (ins === 0) continue;
    cut++;
    // Rotate so the odd one out is first, keeping the winding.
    let r = 0; for (let k = 0; k < 3; k++) if ((ins === 1) === s[k]) { r = k; break; }
    const p0 = v[r], p1 = v[(r + 1) % 3], p2 = v[(r + 2) % 3];
    const q1 = point(p0, p1), q2 = point(p0, p2);
    if (ins === 1) out.push(p0, q1, q2);              // only p0 kept: a smaller triangle
    else out.push(q1, p1, p2, q1, p2, q2);            // p0 cut off: a quad, as two
  }
  // Grow every attribute by the new points, each stored as it was (a quantized UV or weight keeps
  // its whole steps, so the points kept read back exactly as before); a loaded body's attributes
  // may be interleaved, so every value goes through getComponent / setComponent.
  const n = n0 + extra.length;
  for (const [name, attr] of Object.entries(geometry.attributes)) {
    const size = attr.itemSize, src = attr.array.constructor, isInt = src !== Float32Array && src !== Float64Array;
    const Arr = name === 'skinIndex' ? (isInt ? src : Uint16Array) : attr.normalized && isInt ? src : Float32Array;
    const grown = new THREE.BufferAttribute(new Arr(n * size), size, name !== 'skinIndex' && attr.normalized && isInt);
    for (let i = 0; i < n0; i++) for (let d = 0; d < size; d++) grown.setComponent(i, d, attr.getComponent(i, d));
    if (name !== 'skinIndex' && name !== 'skinWeight') for (let e = 0; e < extra.length; e++) {
      const [i, j, t] = extra[e], o = n0 + e, v = [];
      for (let d = 0; d < size; d++) v.push(attr.getComponent(i, d) * (1 - t) + attr.getComponent(j, d) * t);
      if (name === 'normal') { const l = Math.hypot(v[0], v[1], v[2]) || 1; for (let d = 0; d < 3; d++) v[d] /= l; }
      for (let d = 0; d < size; d++) grown.setComponent(o, d, v[d]);
    }
    geometry.setAttribute(name, grown);
  }
  // Skin weights blended bone by bone, the four heaviest kept.
  const SI = geometry.attributes.skinIndex, SW = geometry.attributes.skinWeight;
  if (SI && SW) {
    const wOf = (i, k) => SW.getComponent(i, k);
    for (let e = 0; e < extra.length; e++) {
      const [i, j, t] = extra[e], acc = new Map();
      for (let k = 0; k < 4; k++) {
        const bi = SI.getComponent(i, k), bj = SI.getComponent(j, k);
        acc.set(bi, (acc.get(bi) ?? 0) + wOf(i, k) * (1 - t));
        acc.set(bj, (acc.get(bj) ?? 0) + wOf(j, k) * t);
      }
      const top = [...acc.entries()].filter((x) => x[1] > 0).sort((x, y) => y[1] - x[1]).slice(0, 4);
      const sum = top.reduce((s, x) => s + x[1], 0) || 1, o = n0 + e;
      let q = top.map((x) => x[1] / sum);
      if (SW.normalized && SW.array instanceof Uint8Array) {
        const ints = q.map((x) => Math.floor(x * 255)); let rest = 255 - ints.reduce((a, b) => a + b, 0);
        for (let k = 0; rest > 0 && ints.length; k = (k + 1) % ints.length, rest--) ints[k]++;
        q = ints.map((x) => x / 255);
      }
      for (let k = 0; k < 4; k++) { SI.setComponent(o, k, top[k]?.[0] ?? 0); SW.setComponent(o, k, q[k] ?? 0); }
    }
  }
  const Idx = n > 65535 ? Uint32Array : idx.array.constructor === Uint32Array ? Uint32Array : Uint16Array;
  geometry.setIndex(new THREE.BufferAttribute(new Idx(out), 1));
  geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  return { kept, cut, added: extra.length };
}
