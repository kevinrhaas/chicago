// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-facial-bind.js — facial hair held to the skin under its root (T-4302, People H16).
 *
 * human-hair.js grows a moustache, a beard or side whiskers from points drawn over the face's
 * own skin triangles. Until now each card took the bone weights and the morph deltas of the
 * ONE skin vertex nearest its root. Near the mouth that vertex can belong to a lip whose
 * weights differ from the point's own: with the jaw turned for speech the root slid over the
 * upper lip (1.8 mm at a voice's full 12 degrees on John Glessner's body; Node, T-4302 test).
 * And a strand laid by projection onto its piece's region could end a millimetre or two
 * inside the skin next to it (the underside of the upper lip, a fold before the ear), where
 * the depth test cuts it into a hard edge.
 *
 * Three small things fix them, and nothing else changes:
 *  - weightsAt / deltaAt: a facial root takes the weights and the morph deltas of the skin
 *    at its own point, its triangle's three vertices blended by the point's barycentric
 *    coordinates (four largest weights kept), so under linear skinning it rides the surface;
 *  - a moustache's roots stay on the upper lip: skin the jaw carries more than half of (the
 *    lower lip) takes none. On John's body half the roots of `moustache_full` stood there and
 *    rode the jaw down when he spoke, parting the moustache;
 *  - clearOfSkin: a card's vertices are lifted, along the skin's interpolated normal, to at
 *    least FACIAL_BIND.clearance_m off the nearest skin, measured to the triangles round the
 *    nearest vertex. A vertex already clear is not moved.
 *
 * No random numbers are drawn, so every person's hair is seeded as before; lashes keep their
 * own rim binding. Geometry made at load only: no draw, texture or per-frame work is added.
 * A rendering choice (liberty L418's hair supplement), not a record of anyone's grooming.
 */
import * as THREE from 'three';

/**
 * clearance_m        the least a facial card's vertex stands off the skin beside it
 * moustache_jaw_max  the most of a moustache root's skin the jaw may carry: more is the lower lip
 */
export const FACIAL_BIND = Object.freeze({ clearance_m: .0004, moustache_jaw_max: .5 });

/**
 * Bone weights at a point of a skin triangle: the three vertices' weights blended by `bary`,
 * the four largest kept and summed to one. `toBones` maps the skin's joint to the card's.
 * Null where the skin has no weights or the triangle is not given.
 */
export function weightsAt(mesh, tri, bary, toBones) {
  const j = mesh?.geometry.attributes.skinIndex, w = mesh?.geometry.attributes.skinWeight;
  if (!j || !w || !tri || !bary) return null;
  const sum = new Map();
  for (let c = 0; c < 3; c++) for (let k = 0; k < 4; k++) {
    const x = w.getComponent(tri[c], k) * bary[c];
    if (!(x > 0)) continue;
    const b = toBones(j.getComponent(tri[c], k));
    sum.set(b, (sum.get(b) ?? 0) + x);
  }
  // Largest first; equal weights by bone, so the result never depends on Map order.
  const top = [...sum].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 4);
  const total = top.reduce((a, e) => a + e[1], 0);
  if (!(total > 0)) return null;
  const index = [0, 0, 0, 0], weight = [0, 0, 0, 0];
  top.forEach(([b, x], k) => { index[k] = b; weight[k] = x / total; });
  return { index, weight };
}

/** How much of the skin at a drawn point (`{ tri, bary }`) the bone `jaw` (the card skeleton's index) carries. */
export function jawShare(mesh, at, toBones, jaw) {
  if (jaw < 0) return 0;
  const w = weightsAt(mesh, at.tri, at.bary, toBones);
  let share = 0;
  if (w) for (let k = 0; k < 4; k++) if (w.index[k] === jaw) share += w.weight[k];
  return share;
}

/** A morph target's delta at a card's root: its triangle's (barycentric), or its nearest vertex's. */
export function deltaAt(attr, card, out = new THREE.Vector3()) {
  if (!card.tri) return out.fromBufferAttribute(attr, card.vertex);
  const [a, b, c] = card.tri, [u, v, w] = card.bary;
  return out.set(
    attr.getX(a) * u + attr.getX(b) * v + attr.getX(c) * w,
    attr.getY(a) * u + attr.getY(b) * v + attr.getY(c) * w,
    attr.getZ(a) * u + attr.getZ(b) * v + attr.getZ(c) * w);
}

/**
 * Where a face's pieces (`region_cm`, in the frame `f`: x across, y up, z forward, from its
 * origin) can put hair, grown by `margin_cm`: a test of a point in metres, for skinLookup.
 */
export function facialBox(f, pieces, margin_cm = 3) {
  let x = 0, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const piece of pieces) {
    const r = piece?.region_cm;
    if (!r) continue;
    x = Math.max(x, r.x[1]); y0 = Math.min(y0, r.y[0]); y1 = Math.max(y1, r.y[1]); z0 = Math.min(z0, r.z_min ?? -Infinity); z1 = Math.max(z1, r.z_max ?? Infinity);
  }
  if (!(y1 >= y0)) return () => false;
  const m = margin_cm, l = new THREE.Vector3();
  return (px, py, pz) => {
    l.set(px, py, pz).sub(f.o);
    const a = Math.abs(l.dot(f.x)) * 100, b = l.dot(f.y) * 100, c = l.dot(f.z) * 100;
    return a <= x + m && b >= y0 - m && b <= y1 + m && c >= z0 - m && c <= z1 + m;
  };
}

/**
 * The skin's triangles by place, for clearOfSkin: those whose centre `near` keeps (all, with
 * none given), each listed in every `cell`-metre cell its box, grown by `pad`, overlaps; so
 * the cell a point is in lists every triangle within `pad` of it.
 */
export function skinLookup(surface, { near = null, cell = .005, pad = .0025 } = {}) {
  const { index, P } = surface, kept = [], box = [];
  let X0 = Infinity, Y0 = Infinity, Z0 = Infinity, X1 = -Infinity, Y1 = -Infinity, Z1 = -Infinity;
  for (let t = 0; t < index.length; t += 3) {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let k = 0; k < 3; k++) {
      const i = 3 * index[t + k], x = P[i], y = P[i + 1], z = P[i + 2];
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); z0 = Math.min(z0, z); x1 = Math.max(x1, x); y1 = Math.max(y1, y); z1 = Math.max(z1, z);
    }
    if (near && !near((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)) continue;
    kept.push(t); box.push(x0 - pad, y0 - pad, z0 - pad, x1 + pad, y1 + pad, z1 + pad);
    X0 = Math.min(X0, x0 - pad); Y0 = Math.min(Y0, y0 - pad); Z0 = Math.min(Z0, z0 - pad); X1 = Math.max(X1, x1 + pad); Y1 = Math.max(Y1, y1 + pad); Z1 = Math.max(Z1, z1 + pad);
  }
  const none = [];
  if (!kept.length) return { surface, around: () => none };
  // A dense grid over the kept triangles' box, its lists packed in one array (counted, then filled).
  const nx = Math.floor((X1 - X0) / cell) + 1, ny = Math.floor((Y1 - Y0) / cell) + 1, nz = Math.floor((Z1 - Z0) / cell) + 1;
  const start = new Uint32Array(nx * ny * nz + 1);
  const each = (b, fn) => {
    const i0 = Math.floor((box[b] - X0) / cell), i1 = Math.floor((box[b + 3] - X0) / cell), j0 = Math.floor((box[b + 1] - Y0) / cell), j1 = Math.floor((box[b + 4] - Y0) / cell);
    const k0 = Math.floor((box[b + 2] - Z0) / cell), k1 = Math.floor((box[b + 5] - Z0) / cell);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) fn((i * ny + j) * nz + k);
  };
  for (let m = 0; m < kept.length; m++) each(6 * m, c => { start[c + 1]++; });
  for (let c = 0; c < nx * ny * nz; c++) start[c + 1] += start[c];
  const fill = start.slice(0, -1), tris = new Uint32Array(start[nx * ny * nz]);
  for (let m = 0; m < kept.length; m++) each(6 * m, c => { tris[fill[c]++] = kept[m]; });
  /** The triangles listed where (x, y, z) is: every one within `pad` of it, and some further. */
  const around = (x, y, z) => {
    const i = Math.floor((x - X0) / cell), j = Math.floor((y - Y0) / cell), k = Math.floor((z - Z0) / cell);
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return none;
    const c = (i * ny + j) * nz + k;
    return tris.subarray(start[c], start[c + 1]);
  };
  return { surface, around };
}

/**
 * Lift the vertices `from`..`to` of `out.position` to `clearance` off the skin: for each,
 * the nearest point of the skin's triangles round it (skinLookup), along the skin's normal
 * interpolated there, a few passes where lifting off one surface meets another (two lips
 * shut on each other). A vertex already clear, or with no skin within skinLookup's `pad`
 * (2.5 mm: deeper than any lift a facial piece asks), is not moved. Returns how many moved.
 */
export function clearOfSkin(out, from, to, lookup, clearance = FACIAL_BIND.clearance_m) {
  const { P, N, index } = lookup.surface, T = new THREE.Triangle(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const p = new THREE.Vector3(), q = new THREE.Vector3(), best = new THREE.Vector3(), bary = new THREE.Vector3(), n = new THREE.Vector3();
  let moved = 0;
  for (let v = from; v < to; v++) {
    p.fromArray(out.position, 3 * v);
    let lifted = false;
    for (let pass = 0; pass < 3; pass++) {
      let d = Infinity, t0 = -1;
      for (const t of lookup.around(p.x, p.y, p.z)) {
        T.set(a.fromArray(P, 3 * index[t]), b.fromArray(P, 3 * index[t + 1]), c.fromArray(P, 3 * index[t + 2]));
        T.closestPointToPoint(p, q);
        const e = q.distanceToSquared(p);
        if (e < d) { d = e; t0 = t; best.copy(q); }
      }
      if (t0 < 0) break;
      T.set(a.fromArray(P, 3 * index[t0]), b.fromArray(P, 3 * index[t0 + 1]), c.fromArray(P, 3 * index[t0 + 2]));
      T.getBarycoord(best, bary);
      n.set(0, 0, 0);
      for (let k = 0; k < 3; k++) {
        const i = index[t0 + k], s = bary.getComponent(k);
        n.x += N[3 * i] * s; n.y += N[3 * i + 1] * s; n.z += N[3 * i + 2] * s;
      }
      if (n.lengthSq() < 1e-12) break;
      n.normalize();
      const h = q.copy(p).sub(best).dot(n);
      if (h >= clearance) break;
      p.addScaledVector(n, clearance - h + 1e-5);
      lifted = true;
    }
    if (!lifted) continue;
    out.position[3 * v] = p.x; out.position[3 * v + 1] = p.y; out.position[3 * v + 2] = p.z;
    moved++;
  }
  return moved;
}
