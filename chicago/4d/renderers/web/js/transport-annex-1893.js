// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * transport-annex-1893.js — the Transportation Annex's roofs at the 1893 fair (T-4616).
 *
 * The Annex's two outlines were each closed with one flat lid in the record's red-brown, which
 * the photographed surfaces read as planks: the elevated railroad's terminal seemed to stand on
 * a nine-acre red board deck. Rand, McNally & Co.'s A Week at the Fair (1893), on the
 * Transportation Building: "from this extends westward to Stony Island Avenue a triangular
 * annex covering about nine acres, and consisting of one-story buildings sixty-four feet wide,
 * set side by side. As there is a railway-track every sixteen feet..."
 *
 * So the roof is drawn as that: sheds sixty-four feet wide running east and west, side by
 * side, each under its own low gable, so that Stony Island Avenue sees a row of gable ends.
 * What is ours (L-1893-transport-annex-4616): the gables' pitch and eave (the ridges stand at
 * the record's height, so nothing rises into the elevated railroad's floor over the roof), where
 * the row of sheds starts, and the roofing, drawn as grey painted metal. No picture of the
 * roof was found. The outlines and walls are unchanged.
 */
import * as THREE from 'three';
import { counterClockwise } from './facade-frame-1893.js';

export const ANNEX = Object.freeze({ shed: 64 * .3048, eave: 7.8 });

const ROOFING = '#a9a79e';

// The polygon kept where keep(p) holds, cut along the line the crossing gives (Sutherland-Hodgman).
function cut(pts, keep, cross) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], ia = keep(a), ib = keep(b);
    if (ia) out.push(a);
    if (ia !== ib) out.push(cross(a, b));
  }
  return out;
}
const band = (pts, n0, n1) => {
  const at = (n) => (a, b) => [a[0] + (b[0] - a[0]) * (n - a[1]) / (b[1] - a[1]), n];
  let out = cut(pts, (p) => p[1] >= n0, at(n0));
  if (out.length >= 3) out = cut(out, (p) => p[1] <= n1, at(n1));
  return out.filter((p, i) => { const q = out[(i + 1) % out.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-4; });
};

/** The sheds' roof over one outline: triangles of [east, north, height above the datum]. */
export function annexRoof(pts, ridge, north) {
  const ring = counterClockwise(pts), A = ANNEX, half = A.shed / 2, tris = [], gables = [];
  const south = Math.min(...ring.map((p) => p[1]));
  const onRing = (m) => ring.some((a, i) => {
    const b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
    const t = Math.max(0, Math.min(1, ((m[0] - a[0]) * dx + (m[1] - a[1]) * dy) / l));
    return Math.hypot(m[0] - a[0] - t * dx, m[1] - a[1] - t * dy) < 1e-3;
  });
  const height = (n) => {
    const along = ((north - n) % A.shed + A.shed) % A.shed;
    return A.eave + (ridge - A.eave) * (1 - Math.abs(along - half) / half);
  };
  for (let top = north; top > south; top -= half) {
    const piece = band(ring, top - half, top);
    if (piece.length < 3) continue;
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(piece.map(([e, n]) => new THREE.Vector2(e, n)), [])) {
      const [p, q, r] = [piece[a], piece[b], piece[c]];
      const up = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) > 0;
      tris.push((up ? [p, q, r] : [p, r, q]).map(([e, n]) => [e, n, height(n)]));
    }
    // where the outline cuts a shed, its gable end stands on the wall
    piece.forEach((p, i) => {
      const q = piece[(i + 1) % piece.length];
      if (!onRing([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2])) return;
      gables.push([[p[0], p[1], height(p[1])], [q[0], q[1], height(q[1])]]);
    });
  }
  return { tris, gables };
}

export function drawTransportAnnex(record, datum, bottom, api) {
  const north = Math.max(...record.parts.flatMap((part) => part.pts.map((p) => p[1])));
  for (const part of record.parts) {
    // the walls as they were, to the eave
    api.draw({ ...part, height_m: ANNEX.eave }, datum, bottom);
    const { tris, gables } = annexRoof(part.pts, part.height_m, north);
    for (const tri of tris) for (const [e, n, h] of tri) api.vertex([e, n], datum + h, ROOFING);
    for (const [[e0, n0, h0], [e1, n1, h1]] of gables) {
      const lo = datum + ANNEX.eave - .02;
      api.vertex([e0, n0], lo, part.wall); api.vertex([e1, n1], lo, part.wall); api.vertex([e1, n1], datum + h1, part.wall);
      api.vertex([e0, n0], lo, part.wall); api.vertex([e1, n1], datum + h1, part.wall); api.vertex([e0, n0], datum + h0, part.wall);
    }
  }
}
