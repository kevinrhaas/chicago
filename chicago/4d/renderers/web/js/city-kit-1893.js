// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * city-kit-1893.js — the drawing kit for 1893 city buildings matched to photographs.
 *
 * A building module draws in its own frame, metres: e east, n north, y up from its grade. The
 * kit has no opinion about any building. It gives walls with real openings cut through them
 * (flat, segmental, round or pointed heads, with reveals, sash and glass set back), mouldings
 * that mitre round corners and bays, and the usual solids. Everything lands in a few merged
 * meshes, whose vertex colour and surface family (fair-photo-1893.js FAMILY) pick the
 * photographed brick, stone, slate, iron and boards already shipped.
 *
 * Walls follow a plan path. WALK THE FOOTPRINT COUNTER-CLOCKWISE: the outside is on your right,
 * and seen from outside `s` runs left to right. On a wall a point is (s, y, z): metres along the
 * path, height, and metres OUT from the wall face (negative is into the building). Offsets mitre
 * at every corner of the path, so a cornice turns a bay or a round corner by itself.
 *
 * `light` detail (phones) keeps every silhouette and opening; put ornament a phone can lose
 * inside `kit.fine(() => …)`.
 */
import * as THREE from 'three';
import { FAMILY as F } from './fair-photo-1893.js';
import { paneQuads } from './fair-openings-1893.js';
import { roundNormals, CREASE_DEG } from './round-normals-1893.js';

/** A surface: a colour and the family that chooses its photograph. */
export const mat = (c, f) => Object.freeze({ c, f });
export const M = Object.freeze({
  brickRed: mat('#8d4a37', F.brick), brickDark: mat('#6f3a2e', F.brick), brickBuff: mat('#b98f63', F.brick),
  commonBrick: mat('#a8795a', F.brick),
  // smooth pressed brick: fine joints, an even tone
  pressedRed: mat('#8d4a37', F.pressed), pressedBrown: mat('#6f4334', F.pressed), pressedBuff: mat('#b98f63', F.pressed),
  // rock-faced (quarry-faced) stone: the face is broken by the shader, the joints are yours to draw
  rockLimestone: mat('#b3a78f', F.rock), rockGranite: mat('#7f5348', F.rock), rockBrown: mat('#6d4b3c', F.rock),
  brownstone: mat('#6d4b3c', F.stone), sandstone: mat('#a98f6f', F.stone), limestone: mat('#cfc4ad', F.stone),
  granite: mat('#9a938a', F.stone), redGranite: mat('#7f5348', F.stone),
  // carved or moulded work: a faint wander and no courses
  terracotta: mat('#9a553f', F.carved), carvedStone: mat('#c9bda5', F.carved), carvedBrown: mat('#6d4b3c', F.carved),
  plaster: mat('#cfc6b2', F.carved),
  slate: mat('#3c4046', F.stone), gravel: mat('#77706a', F.ground), tin: mat('#6d6a63', F.iron),
  copper: mat('#5f8a78', F.iron), iron: mat('#2b2c2e', F.iron), ironGreen: mat('#2f3a33', F.iron),
  clapboard: mat('#c9c0a8', F.frame), boards: mat('#8a7458', F.wood),
  paintWhite: mat('#d9d3c4', F.signpaint), paintGreen: mat('#33473b', F.signpaint), paintBrown: mat('#4d3527', F.signpaint),
  paintBlack: mat('#26231f', F.signpaint), paintCream: mat('#cdbf9c', F.signpaint), oak: mat('#6b4a2e', F.signpaint),
  cloth: mat('#cfc7b4', F.cloth),
  glass: mat('#233240', F.stone),     // read as a window by fair-openings-1893.js, with a room behind
  dark: mat('#17161a', F.signpaint),  // an unlit interior
});
export { F as FAMILY };

const EPS = 1e-6;
const lerp = (a, b, t) => a + (b - a) * t;

/** Signed area of a plan ring: positive when it runs counter-clockwise. */
export const ringArea = (r) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;

/** Mitred offset of a path or ring; positive is out (to the right of travel). */
function offsets(points, closed) {
  const n = points.length, normals = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = points[i], b = points[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    normals.push([(b[1] - a[1]) / l, -(b[0] - a[0]) / l]);
  }
  return points.map((_, i) => {
    const before = i > 0 ? normals[i - 1] : closed ? normals[n - 1] : normals[0];
    const after = i < normals.length ? normals[i] : normals[normals.length - 1];
    const d = 1 + before[0] * after[0] + before[1] * after[1];
    if (d < 0.15) return after;
    return [(before[0] + after[0]) / d, (before[1] + after[1]) / d];
  });
}
export function offsetRing(ring, by) {
  const m = offsets(ring, true);
  return ring.map((p, i) => [p[0] + m[i][0] * by, p[1] + m[i][1] * by]);
}
/** Points of an arc in plan, centre (e,n), degrees counter-clockwise from east. */
export function arc(e, n, r, from, to, segs) {
  return Array.from({ length: segs + 1 }, (_, i) => {
    const a = lerp(from, to, i / segs) * Math.PI / 180;
    return [e + r * Math.cos(a), n + r * Math.sin(a)];
  });
}

/** An opening's outline on the wall, counter-clockwise from its lower left. `h` is the whole height. */
export function outline({ s, w, y, h, head = 'flat', rise, steps = 10 }) {
  const l = s - w / 2, r = s + w / 2, top = y + h;
  if (head === 'flat') return [[l, y], [r, y], [r, top], [l, top]];
  const up = Math.min(h, rise ?? (head === 'seg' ? w * 0.14 : head === 'gothic' ? w * 0.85 : w / 2));
  const spring = top - up, pts = [[l, y], [r, y]];
  if (head === 'gothic') {
    // two arcs struck from the springing line
    const R = (up * up + w * w / 4) / w;
    for (const [c, from, to] of [[r - R, 0, Math.asin(Math.min(1, up / R))], [l + R, Math.PI - Math.asin(Math.min(1, up / R)), Math.PI]]) {
      for (let i = 0; i <= steps / 2; i++) { const a = lerp(from, to, i / (steps / 2)); pts.push([c + R * Math.cos(a), spring + R * Math.sin(a)]); }
    }
    return dedupe(pts);
  }
  if (Math.abs(up - w / 2) < 1e-3) {
    for (let i = 0; i <= steps; i++) { const a = Math.PI * i / steps; pts.push([s + w / 2 * Math.cos(a), spring + up * Math.sin(a)]); }
    return dedupe(pts);
  }
  const R = (w * w / 4 + up * up) / (2 * up), cy = top - R, half = Math.asin(Math.min(1, w / 2 / R));
  for (let i = 0; i <= steps; i++) { const a = lerp(half, -half, i / steps); pts.push([s + R * Math.sin(a), cy + R * Math.cos(a)]); }
  return dedupe(pts);
}
function dedupe(pts) {
  return pts.filter((p, i) => { const q = pts[(i + pts.length - 1) % pts.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-4; });
}

class Buffer {
  constructor() { this.p = []; this.c = []; this.f = []; this.uv = []; this.panes = []; }
}

export function cityKit({ detail = 'full', name = 'building' } = {}) {
  const light = detail === 'light';
  const solid = new Buffer(), plate = new Buffer(), daylit = new Buffer(), signs = new Buffer();
  const colours = new Map();
  const stack = [];
  let frame = null;
  const rgb = (c) => { let v = colours.get(c); if (!v) { const k = new THREE.Color(c); colours.set(c, v = [k.r, k.g, k.b]); } return v; };
  const place = (q) => (frame ? [frame[0] + q[0] * frame[2] - q[1] * frame[3], frame[1] + q[0] * frame[3] + q[1] * frame[2], frame[4] + q[2]] : q);

  function push(buffer, q, m, uv, pane) {
    const [e, n, y] = place(q);
    if (pane) buffer.panes.push(buffer.f.length, ...pane);
    buffer.p.push(e, y, -n);
    buffer.c.push(...rgb(m.c)); buffer.f.push(m.f);
    if (uv) buffer.uv.push(uv[0], uv[1]);
  }
  const kit = { light, M, F };
  kit.fine = (draw) => { if (!light) draw(); };
  /** Draw in a turned, moved frame: `deg` counter-clockwise. */
  kit.at = (e, n, deg, draw, y = 0) => {
    const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), was = frame;
    const [e0, n0, y0] = place([e, n, y]);
    frame = was ? [e0, n0, was[2] * c - was[3] * s, was[3] * c + was[2] * s, y0] : [e0, n0, c, s, y0];
    stack.push(was);
    try { draw(); } finally { frame = stack.pop(); }
  };
  /** Triangles and quads in [e, n, y], wound counter-clockwise seen from outside. */
  kit.tri = (a, b, c, m) => { push(solid, a, m); push(solid, b, m); push(solid, c, m); };
  kit.quad = (a, b, c, d, m) => { kit.tri(a, b, c, m); kit.tri(a, c, d, m); };
  /** Figured roof glass through 3 or more points in any plane: daylight comes through it, no shadow. */
  kit.pane = (pts, m = M.glass) => { for (let i = 1; i < pts.length - 1; i++) for (const q of [pts[0], pts[i], pts[i + 1]]) push(daylit, q, m); };
  const fan = (pts, m, flip) => { for (let i = 1; i < pts.length - 1; i++) flip ? kit.tri(pts[0], pts[i + 1], pts[i], m) : kit.tri(pts[0], pts[i], pts[i + 1], m); };
  function triangles(ring, holes = []) {
    const V = (r) => r.map(([x, y]) => new THREE.Vector2(x, y));
    const all = [ring, ...holes].flat();
    return THREE.ShapeUtils.triangulateShape(V(ring), holes.map(V)).map((t) => t.map((i) => all[i]));
  }
  /** A level polygon (any shape, holes allowed) at height y; `down` faces it to the ground. */
  kit.flat = (ring, y, m, { down = false, holes = [] } = {}) => {
    const r = ringArea(ring) < 0 ? ring.slice().reverse() : ring;
    for (const t of triangles(r, holes)) {
      const area = (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1]);
      const q = (area > 0) !== down ? t : [t[0], t[2], t[1]];
      kit.tri([...q[0], y], [...q[1], y], [...q[2], y], m);
    }
  };
  /** A vertical solid on a plan ring. */
  kit.prism = (ring, y0, y1, m, { top = m, bottom = null } = {}) => {
    const r = ringArea(ring) < 0 ? ring.slice().reverse() : ring;
    r.forEach((a, i) => { const b = r[(i + 1) % r.length]; kit.quad([...a, y0], [...b, y0], [...b, y1], [...a, y1], m); });
    if (top) kit.flat(r, y1, top);
    if (bottom) kit.flat(r, y0, bottom, { down: true });
  };
  kit.box = (e, n, w, d, y0, y1, m, { deg = 0, top, bottom } = {}) => kit.at(e, n, deg, () =>
    kit.prism([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], y0, y1, m, { top: top === undefined ? m : top, bottom: bottom ?? null }));
  /** Walls leaning in from one ring to its inset: a mansard, a batter, a hipped skirt. */
  kit.slope = (ring, y0, y1, inset, m, { top = null } = {}) => {
    const r = ringArea(ring) < 0 ? ring.slice().reverse() : ring, up = offsetRing(r, -inset);
    r.forEach((a, i) => { const j = (i + 1) % r.length; kit.quad([...a, y0], [...r[j], y0], [...up[j], y1], [...up[i], y1], m); });
    if (top) kit.flat(up, y1, top);
    return up;
  };
  kit.pyramid = (ring, y0, y1, m, apex = null) => {
    const r = ringArea(ring) < 0 ? ring.slice().reverse() : ring;
    const p = apex ?? [r.reduce((s, q) => s + q[0], 0) / r.length, r.reduce((s, q) => s + q[1], 0) / r.length];
    r.forEach((a, i) => kit.tri([...a, y0], [...r[(i + 1) % r.length], y0], [...p, y1], m));
  };
  /** A rectangle a,b,c,d (counter-clockwise): ridge parallel to ab, hipped in by `hip` at each end (0 is a gable). */
  kit.gable = (a, b, c, d, y0, y1, m, { hip = 0, ends = m } = {}) => {
    const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const w = mid(a, d), e = mid(b, c), l = Math.hypot(e[0] - w[0], e[1] - w[1]) || 1, t = hip / l;
    const r0 = [lerp(w[0], e[0], t), lerp(w[1], e[1], t), y1], r1 = [lerp(e[0], w[0], t), lerp(e[1], w[1], t), y1];
    const g = (p) => [...p, y0];
    kit.quad(g(a), g(b), r1, r0, m); kit.quad(g(c), g(d), r0, r1, m);
    if (ends) { kit.tri(g(b), g(c), r1, hip ? m : ends); kit.tri(g(d), g(a), r0, hip ? m : ends); }
    return [r0, r1];
  };
  /** Turned work standing at (e, n): profile [[radius, height], …] from the bottom up. */
  kit.lathe = (e, n, profile, m, segs = light ? 10 : 16, phase = 0) => {
    const at = (r, y, i) => { const a = 2 * Math.PI * (i + phase) / segs; return [e + r * Math.cos(a), n + r * Math.sin(a), y]; };
    for (let k = 0; k < profile.length - 1; k++) {
      const [r0, y0] = profile[k], [r1, y1] = profile[k + 1];
      for (let i = 0; i < segs; i++) {
        const a = at(r0, y0, i), b = at(r0, y0, i + 1), c = at(r1, y1, i + 1), d = at(r1, y1, i);
        if (r0 > EPS) kit.tri(a, b, r1 > EPS ? c : d, m);
        if (r1 > EPS) kit.tri(a, c, d, m);
      }
    }
  };
  /** A square or round bar between two points [e, n, y]. */
  kit.bar = (p, q, r, m, sides = 4) => {
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...d);
    if (l < EPS) return;
    const k = d.map((v) => v / l), up = Math.abs(k[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    let u = cross(k, up); const ul = Math.hypot(...u); u = u.map((v) => v / ul); const v = cross(k, u);
    const ring = (o) => Array.from({ length: sides }, (_, i) => { const a = 2 * Math.PI * (i + 0.5) / sides, c = Math.cos(a) * r, s = Math.sin(a) * r; return [0, 1, 2].map((j) => o[j] + u[j] * c + v[j] * s); });
    const A = ring(p), B = ring(q);
    for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; kit.quad(A[i], B[i], B[j], A[j], m); }
    fan(A, m, false); fan(B, m, true);
  };

  /** A wall along a plan path. Returns the drawing surface described in the header. */
  kit.wall = (points, { closed = false } = {}) => {
    const path = closed ? [...points, points[0]] : points;
    const miters = offsets(points, closed); if (closed) miters.push(miters[0]);
    const at = [0];
    for (let i = 1; i < path.length; i++) at.push(at[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
    const W = { length: at[at.length - 1], at, points: path };
    const segment = (s) => { let i = 0; while (i < at.length - 2 && s > at[i + 1] - 1e-9) i++; return i; };
    // z runs square to the wall's own face; only the corner itself stands on the mitre, and a
    // recessed point stops there.
    W.point = (s, y, z = 0, i = segment(s)) => {
      const a = path[i], b = path[i + 1], l = at[i + 1] - at[i], d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], m = miters[i], k = miters[i + 1];
      const lo = z * (m[0] * d[0] + m[1] * d[1]), hi = l + z * (k[0] * d[0] + k[1] * d[1]);
      let t = s - at[i];
      if (Math.abs(t) < 1e-6) t = lo;
      else if (Math.abs(t - l) < 1e-6) t = hi;
      else if (lo < hi) t = Math.min(Math.max(t, t > 0 ? Math.min(lo, l) : t), t < l ? Math.max(hi, 0) : t);
      return [a[0] + d[0] * t + d[1] * z, a[1] + d[1] * t - d[0] * z, y];
    };
    /** Plan path of this wall's own line between s0 and s1, pushed out by z. */
    W.run = (s0, s1, z = 0) => [s0, ...at.filter((v) => v > s0 + 1e-4 && v < s1 - 1e-4), s1].map((s) => W.point(s, 0, z).slice(0, 2));
    /** A convex polygon of [s, y, z], split where the path turns. */
    // `pane` [s, y, w, h]: this polygon is part of that window light (its lower left corner and size)
    function poly(pts, m, buffer = solid, pane = null) {
      const s0 = Math.min(...pts.map((p) => p[0])), s1 = Math.max(...pts.map((p) => p[0]));
      for (let i = 0; i < at.length - 1; i++) {
        const lo = i === 0 ? -Infinity : at[i], hi = i === at.length - 2 ? Infinity : at[i + 1];
        if (s1 <= lo + 1e-7 && !(s0 >= lo)) continue;
        if (s0 >= hi - 1e-7 && s1 > hi) continue;
        if (s0 >= hi || (s1 <= lo && s0 < lo)) continue;
        let q = pts;
        for (const [edge, sign] of [[lo, 1], [hi, -1]]) {
          if (!Number.isFinite(edge)) continue;
          const out = [];
          q.forEach((a, j) => {
            const b = q[(j + 1) % q.length], da = (a[0] - edge) * sign, db = (b[0] - edge) * sign;
            if (da >= -1e-7) out.push(a);
            if ((da > 1e-7 && db < -1e-7) || (da < -1e-7 && db > 1e-7)) { const t = da / (da - db); out.push([0, 1, 2].map((k) => lerp(a[k], b[k], t))); }
          });
          q = out; if (q.length < 3) break;
        }
        if (q.length < 3) continue;
        const v = q.map((p) => W.point(p[0], p[1], p[2], i));
        const in_ = pane ? q.map((p) => [p[0] - pane[0], p[1] - pane[1], pane[2], pane[3]]) : q;
        for (let j = 1; j < v.length - 1; j++) for (const k of [0, j, j + 1]) push(buffer, v[k], m, null, pane ? in_[k] : null);
      }
    }
    W.poly = poly;
    /** Any outline [[s, y], …] at depth z, with holes. */
    W.face = (ring, z, m, holes = []) => {
      const r = ringArea(ring) < 0 ? ring.slice().reverse() : ring;
      if (!holes.length && r.length === 4) return poly(r.map(([s, y]) => [s, y, z]), m);
      for (const t of triangles(r, holes)) {
        const area = (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1]);
        if (Math.abs(area) < 1e-9) continue;
        poly((area > 0 ? t : [t[0], t[2], t[1]]).map(([s, y]) => [s, y, z]), m);
      }
    };
    W.rect = (s0, s1, y0, y1, z, m) => poly([[s0, y0, z], [s1, y0, z], [s1, y1, z], [s0, y1, z]], m);
    /** A block standing between depths z0 (back) and z1 (front). */
    W.box = (s0, s1, y0, y1, z0, z1, m, { back = false } = {}) => {
      W.rect(s0, s1, y0, y1, z1, m);
      poly([[s0, y1, z1], [s1, y1, z1], [s1, y1, z0], [s0, y1, z0]], m);
      poly([[s0, y0, z0], [s1, y0, z0], [s1, y0, z1], [s0, y0, z1]], m);
      poly([[s0, y0, z0], [s0, y0, z1], [s0, y1, z1], [s0, y1, z0]].map((p) => p), m);
      poly([[s1, y0, z1], [s1, y0, z0], [s1, y1, z0], [s1, y1, z1]], m);
      if (back) poly([[s1, y0, z0], [s0, y0, z0], [s0, y1, z0], [s1, y1, z0]], m);
    };
    /** A moulding run from s0 to s1: profile [[y, z], …] bottom to top. Mitres at corners. */
    W.moulding = (s0, s1, profile, m, { caps = true } = {}) => {
      for (let i = 0; i < profile.length - 1; i++) {
        const [y0, z0] = profile[i], [y1, z1] = profile[i + 1];
        poly([[s0, y0, z0], [s1, y0, z0], [s1, y1, z1], [s0, y1, z1]], m);
      }
      if (!caps) return;
      const wallZ = Math.min(0, ...profile.map((p) => p[1]));
      const ends = [[profile[0][0], wallZ], ...profile, [profile[profile.length - 1][0], wallZ]];
      for (const [s, flip] of [[s0, false], [s1, true]]) {
        const ring = ends.map(([y, z]) => [z, y]);
        let list = [];
        try { list = triangles(ringArea(ring) < 0 ? ring.slice().reverse() : ring); } catch { list = []; }
        for (const t of list) { const q = t.map(([z, y]) => [s, y, z]); poly2(flip ? q : [q[0], q[2], q[1]], m); }
      }
    };
    const poly2 = (pts, m) => { const v = pts.map((p) => W.point(...p)); kit.tri(v[0], v[1], v[2], m); };
    /** The usual boxed cornice, or a string course when shallow. `y` is its top. */
    W.cornice = (s0, s1, y, { h = 0.5, out = 0.4, m = M.carvedStone, dentils = 0, brackets = 0, bracketH, bracketW = 0.16 } = {}) => {
      W.moulding(s0, s1, [[y - h, 0], [y - h * 0.86, out * 0.16], [y - h * 0.5, out * 0.3], [y - h * 0.42, out * 0.82], [y - h * 0.18, out * 0.88], [y, out], [y, 0]], m);
      if (light) return;
      if (dentils) for (let n = Math.max(1, Math.round((s1 - s0) / dentils)), i = 0; i < n; i++) { const c = s0 + (i + 0.5) * (s1 - s0) / n; W.box(c - dentils * 0.27, c + dentils * 0.27, y - h * 0.62, y - h * 0.44, 0, out * 0.55, m); }
      if (brackets) for (let n = Math.max(1, Math.round((s1 - s0) / brackets)), i = 0; i <= n; i++) {
        const c = Math.min(s1 - bracketW / 2, Math.max(s0 + bracketW / 2, s0 + i * (s1 - s0) / n)), b = bracketH ?? h * 1.1;
        const l = c - bracketW / 2, r = c + bracketW / 2, top = y - h * 0.42, zz = out * 0.76;
        W.moulding(l, r, [[top - b, 0.02], [top - b * 0.9, zz * 0.28], [top - b * 0.45, zz * 0.45], [top - b * 0.2, zz * 0.95], [top, zz]], m);
      }
    };
    /** A pilaster or pier. */
    W.pier = (s, w, y0, y1, out, m, { base = 0, cap = 0, trim = m } = {}) => {
      W.box(s - w / 2, s + w / 2, y0, y1, 0, out, m);
      if (base) W.box(s - w / 2 - 0.06, s + w / 2 + 0.06, y0, y0 + base, 0, out + 0.07, trim);
      if (cap) W.moulding(s - w / 2 - 0.08, s + w / 2 + 0.08, [[y1 - cap, out + 0.01], [y1 - cap * 0.6, out + 0.04], [y1 - cap * 0.3, out + 0.12], [y1, out + 0.14], [y1, 0]], trim);
    };
    /**
     * Sash and glass inside an opening, set back `reveal` from depth z.
     * type: 'sash' (drawn by the pane shader: `frame` is the sash's paint), 'plate' (one clear
     * sheet), 'door', 'louvre', 'board', 'none'. lights: shares across, e.g. [1, 2, 1].
     * transom: height of a bar measured down from the spring of the head; without one an arched
     * sash fills its head in one sheet. panes: '1/1' (the default), '1' (one fixed light) or '2/2'.
     */
    const PANES = { '1/1': F.sash, 1: F.light, '2/2': F.sash4 };
    function clipTo(ring, x0, x1, y0, y1) {
      let q = ring;
      for (const [k, edge, sign] of [[0, x0, 1], [0, x1, -1], [1, y0, 1], [1, y1, -1]]) {
        const out = [];
        q.forEach((a, j) => {
          const b = q[(j + 1) % q.length], da = (a[k] - edge) * sign, db = (b[k] - edge) * sign;
          if (da >= 0) out.push(a);
          if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const t = da / (da - db); out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]); }
        });
        q = out; if (q.length < 3) return null;
      }
      return dedupe(q);
    }
    function fill(o, z) {
      const { type = 'sash', frame: fm = M.paintWhite, lights = [1], transom = 0, bar = 0.07, panel = 0, glass = M.glass, panes = '1/1' } = o.sash ?? {};
      if (type === 'none') return;
      const ring = outline(o), l = o.s - o.w / 2, r = o.s + o.w / 2, top = o.y + o.h;
      const spring = o.head && o.head !== 'flat' ? Math.min(...ring.slice(2).map((p) => p[1])) : top;
      const arched = spring < top - 1e-4, jamb = Math.min(0.07, o.w * 0.06), g = z - 0.03;
      // one light: the part of the opening between x0 and x1, y0 and y1
      const sheet = (x0, x1, y0, y1, kind) => {
        const q = clipTo(ring, x0, x1, y0, y1);
        if (!q) return;
        if (type === 'plate') poly(q.map(([s, y]) => [s, y, g]), glass, plate);
        else if (type === 'louvre' || type === 'board') W.face(q, g, fm);
        else poly(q.map(([s, y]) => [s, y, g]), mat(fm.c, PANES[kind] ?? F.sash), solid, [x0, y0, x1 - x0, Math.min(y1, top) - y0]);
      };
      const inner = (a, b, y0, y1) => {
        if (type === 'door') {
          const k = y0 + (Math.min(y1, spring) - y0) * (o.sash.solid ?? 0.42);
          W.rect(a, b, y0, k, g + 0.02, fm);
          if (!light) W.box(a + 0.1, b - 0.1, y0 + 0.14, k - 0.1, g + 0.02, g + 0.045, fm);
          if (o.sash.solid !== 1) sheet(a, b, k, y1, '1');
          return;
        }
        if (panel) { W.rect(a, b, y0, y0 + panel, g + 0.03, fm); if (!light) W.box(a + 0.1, b - 0.1, y0 + 0.08, y0 + panel - 0.08, g + 0.03, g + 0.05, fm); y0 += panel; }
        sheet(a, b, y0, y1, panes);
        if (type === 'louvre' && !light) for (let y = y0 + 0.06; y < Math.min(y1, spring) - 0.04; y += 0.12) poly([[a, y, g + 0.05], [b, y, g + 0.05], [b, y + 0.07, g + 0.005], [a, y + 0.07, g + 0.005]], fm);
      };
      const bodyTop = transom ? spring - transom : top;
      const total = lights.reduce((a, b) => a + b, 0);
      let x = l + jamb; const span = o.w - 2 * jamb - bar * (lights.length - 1);
      lights.forEach((share, i) => {
        const w = span * share / total;
        inner(x, x + w, o.y, transom ? bodyTop - bar : arched ? top : top - 0.04);
        if (transom) sheet(x, x + w, bodyTop, arched ? top : top - 0.04, '1');
        if (i < lights.length - 1) W.box(x + w, x + w + bar, o.y, arched ? Math.min(top, archTop(ring, x + w + bar / 2)) : top, g, z + 0.01, fm);
        x += w + bar;
      });
      if (transom) W.box(l, r, bodyTop - bar, bodyTop, g, z + 0.02, fm);
      W.box(l, l + jamb, o.y, spring, g, z, fm); W.box(r - jamb, r, o.y, spring, g, z, fm);
      if (!arched) W.box(l, r, top - 0.04, top, g, z, fm);
      else {
        // the sash follows the head
        const head = ring.filter((p) => p[1] >= spring - 1e-6), mid = [o.s, spring], f = Math.max(0.055, jamb);
        const inset = head.map((p) => { const d = Math.hypot(p[0] - mid[0], p[1] - mid[1]) || 1, t = Math.max(0, 1 - f / d); return [mid[0] + (p[0] - mid[0]) * t, mid[1] + (p[1] - mid[1]) * t]; });
        for (let i = 0; i < head.length - 1; i++) poly([head[i], head[i + 1], inset[i + 1], inset[i]].map(([s, y]) => [s, y, g + 0.03]), fm);
      }
    }
    const archTop = (ring, s) => { let best = -Infinity; ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; if ((a[0] - s) * (b[0] - s) <= 0 && Math.abs(a[0] - b[0]) > 1e-9) best = Math.max(best, lerp(a[1], b[1], (s - a[0]) / (b[0] - a[0]))); }); return best; };
    /**
     * The wall's skin with openings cut through it. Region: {s0, s1, y0, y1} or a `ring` of
     * [s, y] for a gable. Each opening: {s, w, y, h, head, rise, reveal, sash, jamb, sill, hood}.
     *   sill: {h, out, m, over}          hood: {m, w, out, key, flat}   a band round the head
     */
    W.skin = (region, m, openings = [], { z = 0 } = {}) => {
      const { s0 = 0, s1 = W.length, y0 = 0, y1 = 3 } = region;
      const ring = region.ring ?? [[s0, y0], [s1, y0], [s1, y1], [s0, y1]];
      // a hole that reaches the region's foot would break the outline: lift it a hair
      const foot = Math.min(...ring.map((p) => p[1]));
      const holes = openings.map((o) => outline({ ...o, steps: light ? 6 : o.steps ?? 10 }).map(([s, y]) => [s, Math.max(y, foot + 0.002)]));
      W.face(ring, z, m, holes);
      openings.forEach((o) => W.opening(o, m, z));
    };
    /** Dress an opening already cut: reveal, sash, sill and hood. */
    W.opening = (o, m, z = 0) => {
      const reveal = o.reveal ?? 0.22, pts = outline({ ...o, steps: light ? 6 : o.steps ?? 10 }), j = o.jamb ?? m;
      pts.forEach((a, i) => {
        const b = pts[(i + 1) % pts.length];
        poly([[a[0], a[1], z], [b[0], b[1], z], [b[0], b[1], z - reveal], [a[0], a[1], z - reveal]].reverse(), j);
      });
      fill({ ...o, steps: light ? 6 : o.steps ?? 10 }, z - reveal);
      if (o.sill) { const { h = 0.14, out = 0.08, m: sm = M.limestone, over = 0.1 } = o.sill; W.box(o.s - o.w / 2 - over, o.s + o.w / 2 + over, o.y - h, o.y, z - 0.02, z + out, sm); }
      if (o.hood) W.hood(o, o.hood, z);
    };
    /** A lintel or an arch ring round an opening's head. */
    W.hood = (o, { m = M.limestone, w = 0.28, out = 0.05, key = 0, legs = 0, over = 0.12 } = {}, z = 0) => {
      const top = o.y + o.h;
      if (!o.head || o.head === 'flat') {
        W.box(o.s - o.w / 2 - over, o.s + o.w / 2 + over, top, top + w, z - 0.01, z + out, m);
      } else {
        const pts = outline({ ...o, steps: light ? 6 : o.steps ?? 12 }), spring = Math.min(...pts.slice(2).map((p) => p[1]));
        const head = pts.filter((p) => p[1] >= spring - 1e-6);
        // right to left over the head; push each point out along the curve's normal
        const ext = head.map((p, i) => {
          const a = head[Math.max(0, i - 1)], b = head[Math.min(head.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          const nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l, edge = i === 0 || i === head.length - 1;
          return edge && o.head !== 'seg' ? [p[0] + Math.sign(p[0] - o.s) * w, p[1]] : [p[0] + nx * w, p[1] + ny * w];
        });
        for (let i = 0; i < head.length - 1; i++) {
          const a = head[i], b = head[i + 1], c = ext[i + 1], d = ext[i];
          poly([[a[0], a[1], z + out], [d[0], d[1], z + out], [c[0], c[1], z + out], [b[0], b[1], z + out]], m);
          poly([[d[0], d[1], z], [c[0], c[1], z], [c[0], c[1], z + out], [d[0], d[1], z + out]], m);
          poly([[b[0], b[1], z], [a[0], a[1], z], [a[0], a[1], z + out], [b[0], b[1], z + out]], m);
        }
        if (legs) for (const side of [-1, 1]) { const a = o.s + side * o.w / 2, b = a + side * w; W.box(Math.min(a, b), Math.max(a, b), spring - legs, spring, z, z + out, m); }
      }
      if (key) W.box(o.s - key / 2, o.s + key / 2, top - (o.head && o.head !== 'flat' ? 0.05 : 0), top + w * 1.25, z, z + out * 2 + 0.03, m);
    };
    /** Engaged or standing column on the wall. */
    W.column = (s, y0, y1, r, m, { z = r, base = r * 0.9, cap = r * 1.6, trim = m, segs } = {}) => {
      const [e, n] = W.point(s, 0, z);
      kit.lathe(e, n, [[r * 1.35, y0], [r * 1.35, y0 + base * 0.35], [r * 1.15, y0 + base * 0.6], [r * 1.2, y0 + base * 0.85], [r, y0 + base]], trim, segs);
      kit.lathe(e, n, [[r, y0 + base], [r * 0.98, lerp(y0, y1, 0.4)], [r * 0.87, y1 - cap]], m, segs);
      kit.lathe(e, n, [[r * 0.87, y1 - cap], [r * 1.0, y1 - cap * 0.9], [r * 0.92, y1 - cap * 0.8], [r * 1.2, y1 - cap * 0.25], [r * 1.35, y1 - cap * 0.2]], trim, segs);
      W.box(s - r * 1.4, s + r * 1.4, y1 - cap * 0.22, y1, Math.max(0, z - r * 1.4), z + r * 1.4, trim);
    };
    /** Striped or plain canvas: hung at height y, falling `drop` over `reach`, with a valance. */
    W.awning = (s0, s1, y, { reach = 1.6, drop = 1.1, valance = 0.25, stripes = ['#d8d2c0', '#6b2b2a'], width = 0.22, sides = false, scallop = true, z = 0.05 } = {}) => {
      const n = light ? 1 : Math.max(1, Math.round((s1 - s0) / width));
      for (let i = 0; i < n; i++) {
        const a = lerp(s0, s1, i / n), b = lerp(s0, s1, (i + 1) / n), m = mat(stripes[i % stripes.length], F.signpaint);
        poly([[a, y - drop, z + reach], [b, y - drop, z + reach], [b, y, z], [a, y, z]], m);
        const low = y - drop - valance, mid = (a + b) / 2;
        poly([[a, low, z + reach], [b, low, z + reach], [b, y - drop, z + reach], [a, y - drop, z + reach]], m);
        if (scallop && !light) poly([[a, low, z + reach], [mid, low - width * 0.35, z + reach], [b, low, z + reach]], m);
      }
      if (sides) for (const s of [s0, s1]) poly([[s, y - drop, z], [s, y - drop, z + reach], [s, y, z]], mat(stripes[0], F.signpaint));
      kit.fine(() => { for (const s of [s0 + 0.05, s1 - 0.05]) kit.bar(W.point(s, y - drop, z), W.point(s, y - drop, z + reach), 0.014, M.iron); });
    };
    /** A painted ornament (kit.figure) laid on the wall, repeated about every `pitch` metres; it follows a turning wall. */
    W.figure = (s0, s1, y0, y1, z, uv, pitch = s1 - s0) => {
      if (!uv) return;
      const n = Math.max(1, Math.round((s1 - s0) / pitch)), p = (s1 - s0) / n;
      for (let k = 0; k < n; k++) {
        const a = s0 + k * p, cuts = [a, ...at.filter((v) => v > a + 1e-4 && v < a + p - 1e-4), a + p];
        for (let i = 0; i < cuts.length - 1; i++) {
          const q = [cuts[i], cuts[i + 1]], g = segment((q[0] + q[1]) / 2), u = q.map((v) => lerp(uv[0], uv[2], (v - a) / p));
          kit.figured([W.point(q[0], y0, z, g), W.point(q[1], y0, z, g), W.point(q[1], y1, z, g), W.point(q[0], y1, z, g)], [u[0], uv[1], u[1], uv[3]]);
        }
      }
    };
    /** Lettering. Give a ground colour `bg` for a board, or leave it out for cut or painted letters.
     *  `tilt` turns it on the wall, degrees counter-clockwise (letters round an arch). */
    W.sign = ({ text, s, y, w, h, tilt = 0, z = 0.04, color = '#e9dfc4', bg = null, font = '700 Georgia, "Times New Roman", serif', border = null, thick = 0, spacing = 0, lines = null }) => {
      if (thick && bg) W.box(s - w / 2, s + w / 2, y - h / 2, y + h / 2, z - thick, z - 0.004, mat(bg, F.signpaint));
      const uv = letter({ lines: lines ?? [text], w, h, color, bg, font, border, spacing });
      if (!uv) return;
      const [u0, v0, u1, v1] = uv, q = [[s - w / 2, y - h / 2, u0, v0], [s + w / 2, y - h / 2, u1, v0], [s + w / 2, y + h / 2, u1, v1], [s - w / 2, y + h / 2, u0, v1]];
      if (tilt) {
        const c = Math.cos(tilt * Math.PI / 180), n = Math.sin(tilt * Math.PI / 180);
        for (const k of [0, 1, 2, 0, 2, 3]) { const ds = q[k][0] - s, dy = q[k][1] - y; push(signs, W.point(s + ds * c - dy * n, y + ds * n + dy * c, z), SIGN, [q[k][2], q[k][3]]); }
        return q;
      }
      // split where the wall turns, so a board on a round corner follows it
      const cuts = [s - w / 2, ...at.filter((v) => v > s - w / 2 + 1e-4 && v < s + w / 2 - 1e-4), s + w / 2];
      for (let i = 0; i < cuts.length - 1; i++) {
        const ta = (cuts[i] - s + w / 2) / w, tb = (cuts[i + 1] - s + w / 2) / w, seg = segment((cuts[i] + cuts[i + 1]) / 2);
        const c = [[cuts[i], y - h / 2, lerp(u0, u1, ta), v0], [cuts[i + 1], y - h / 2, lerp(u0, u1, tb), v0], [cuts[i + 1], y + h / 2, lerp(u0, u1, tb), v1], [cuts[i], y + h / 2, lerp(u0, u1, ta), v1]];
        for (const k of [0, 1, 2, 0, 2, 3]) push(signs, W.point(c[k][0], c[k][1], z, seg), SIGN, [c[k][2], c[k][3]]);
      }
      return q;
    };
    return W;
  };
  const SIGN = mat('#ffffff', F.signpaint);

  // One lettering atlas per building, packed in rows.
  const SIZE = light ? 1024 : 2048;
  let canvas = null, cx = 0, cy = 0, row = 0;
  function letter({ lines, w, h, color, bg, font, border, spacing }) {
    if (typeof document === 'undefined') return [0, 0, 1, 1];
    canvas ??= Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE });
    const scale = Math.min((light ? 90 : 180), (SIZE - 8) / w, 400 / h), pw = Math.max(8, Math.round(w * scale)), ph = Math.max(8, Math.round(h * scale));
    if (cx + pw + 4 > SIZE) { cx = 0; cy += row + 4; row = 0; }
    if (cy + ph > SIZE) { console.warn('city kit: lettering atlas is full', name); return null; }
    const g = canvas.getContext('2d');
    g.save(); g.translate(cx, cy); g.beginPath(); g.rect(0, 0, pw, ph); g.clip();
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, pw, ph); }
    if (border) { g.strokeStyle = border; g.lineWidth = Math.max(2, ph * 0.035); g.strokeRect(ph * 0.06, ph * 0.06, pw - ph * 0.12, ph * 0.88); }
    g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
    const [weight, ...family] = font.split(' '), lh = ph / lines.length;
    lines.forEach((text, i) => {
      const t = typeof text === 'string' ? { text } : text, px = lh * (t.size ?? (bg ? 0.66 : 0.86));
      g.font = `${weight} ${px}px ${family.join(' ')}`;
      if ('letterSpacing' in g) g.letterSpacing = `${spacing * px}px`;
      const wide = g.measureText(t.text).width, room = pw * (bg ? 0.92 : 0.99);
      g.save(); g.translate(pw / 2, lh * (i + 0.54)); if (wide > room) g.scale(room / wide, 1);
      g.fillStyle = t.color ?? color; g.fillText(t.text, 0, 0); g.restore();
    });
    g.restore();
    const uv = [cx / SIZE, 1 - (cy + ph) / SIZE, (cx + pw) / SIZE, 1 - cy / SIZE];
    cx += pw + 4; row = Math.max(row, ph);
    return uv;
  }

  /**
   * An ornament painted once and laid on as often as you like: carving too fine to model, iron
   * lace (what is left clear is cut out), leaded glass, veined marble. `paint(g, w, h)` draws in
   * metres, y down from the top left; paint a little past the edges. Returns its place in the
   * atlas, for kit.figured and W.figure. `res` is pixels to the metre.
   */
  kit.figure = (w, h, paint, { res = light ? 50 : 150 } = {}) => {
    if (typeof document === 'undefined') return [0, 0, 1, 1];
    canvas ??= Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE });
    const pw = Math.round(w * res), ph = Math.round(h * res), pad = 4;
    if (cx + pw + 2 * pad > SIZE) { cx = 0; cy += row + 4; row = 0; }
    if (cy + ph + 2 * pad > SIZE) { console.warn('city kit: figure atlas is full', name); return null; }
    const g = canvas.getContext('2d'), x = cx + pad, y = cy + pad;
    g.save(); g.beginPath(); g.rect(cx, cy, pw + 2 * pad, ph + 2 * pad); g.clip(); g.translate(x, y); g.scale(pw / w, ph / h);
    paint(g, w, h);
    g.restore();
    cx += pw + 2 * pad; row = Math.max(row, ph + 2 * pad);
    return [x / SIZE, 1 - (y + ph) / SIZE, (x + pw) / SIZE, 1 - y / SIZE];
  };
  /** Four points [e, n, y], counter-clockwise from the ornament's lower left, wearing a kit.figure; or any
   *  convex polygon with its own [u, v] for each point. */
  kit.figured = (q, uv) => { if (!uv) return; const t = Array.isArray(uv[0]) ? uv : [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]]; for (let i = 1; i < q.length - 1; i++) for (const k of [0, i, i + 1]) push(signs, q[k], SIGN, t[k]); };

  /** Merge what was drawn. Returns [{ mesh, kind }] in the building's own frame. */
  kit.finish = (confidence, tier = 1) => {
    const out = [];
    const geometry = (b, uv) => {
      const g = new THREE.BufferGeometry(), n = b.p.length / 3;
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
      const c = new Uint16Array(b.c.length); for (let i = 0; i < c.length; i++) c[i] = Math.round(b.c[i] * 65535);
      const c4 = new Uint16Array(n * 4); for (let i = 0; i < n; i++) { c4[4 * i] = c[3 * i]; c4[4 * i + 1] = c[3 * i + 1]; c4[4 * i + 2] = c[3 * i + 2]; c4[4 * i + 3] = 65535; }
      g.setAttribute('color', new THREE.BufferAttribute(c4, 4, true));
      g.setAttribute('aFairFamily', new THREE.BufferAttribute(new Uint8Array(b.f), 1));
      g.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(n).fill(tier), 1));
      if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      g.computeVertexNormals();
      if (b.panes.length) {
        // plain M.glass rectangles are still found by size; the kit's own lights are measured here
        paneQuads(g);
        const data = g.attributes.aFairPane?.array ?? new Int16Array(n * 4);
        for (let i = 0; i < b.panes.length; i += 5) for (let k = 0; k < 4; k++) data[4 * b.panes[i] + k] = Math.round(b.panes[i + 1 + k] * 1000);
        g.setAttribute('aFairPane', new THREE.BufferAttribute(data, 4));
      }
      // curves shade round; a canted bay's corners stay corners
      const round = roundNormals(g, { corner: CREASE_DEG });
      g.setAttribute('aRoundNormal', new THREE.BufferAttribute(round?.normals ?? new Int8Array(n * 3), 3, true));
      g.computeBoundingSphere(); g.computeBoundingBox();
      return g;
    };
    const add = (kind, b, material, uv) => {
      if (!b.p.length) return;
      confidence?.patch?.(material);
      const mesh = new THREE.Mesh(geometry(b, uv), material);
      mesh.name = `context:fair:city:${name}:${kind}`;
      mesh.castShadow = kind === 'solid'; mesh.receiveShadow = true;
      out.push({ mesh, kind });
    };
    add('solid', solid, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide }));
    add('plate', plate, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide }));
    if (daylit.p.length) { // both faces take the light that falls on the top one
      const glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide });
      glass.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', 'normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);\n#include <lights_fragment_begin>'); };
      glass.customProgramCacheKey = () => 'daylit-roof-glass';
      add('daylit', daylit, glass);
    }
    if (canvas && signs.p.length) {
      // keep only the rows used
      let high = 64; while (high < Math.min(SIZE, cy + row)) high *= 2;
      const sheet = Object.assign(document.createElement('canvas'), { width: SIZE, height: high });
      sheet.getContext('2d').drawImage(canvas, 0, 0);
      for (let i = 1; i < signs.uv.length; i += 2) signs.uv[i] = 1 - (1 - signs.uv[i]) * SIZE / high;
      const map = new THREE.CanvasTexture(sheet); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
      add('signs', signs, new THREE.MeshStandardMaterial({ map, roughness: 0.85, alphaTest: 0.4, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), true);
    }
    return out;
  };
  return kit;
}
