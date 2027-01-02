// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The Rookery, 209 S. LaSalle, southeast corner of LaSalle and Adams. Burnham & Root, 1886-88.
 *
 * Dimensions: HABS IL-1030, sheets 2-7 (measured 1967; the outside walls had not changed above the
 * ground floor). Ornament: the Inland Architect plates of July 1888 and the c. 1888-93 views.
 * Origin is the lot corner at LaSalle and Adams; u east along Adams, v north.
 * The covered court, the lobby and the light court above it are in rookery-court.js; the fine carving,
 * ironwork and marble are painted in rookery-figures.js.
 */
import { mat, FAMILY as F, outline } from '../city-kit-1893.js';
import { drawCourt, COURT } from './rookery-court.js';
import { figures } from './rookery-figures.js';

const LA = 53.9, AD = 50.9;                          // 177 ft on LaSalle, 167 ft on Adams
const S = { west: 0, south: LA, east: LA + AD, north: 2 * LA + AD };   // where each front starts on the ring
const C = { // the Tribune, 17 June 1888: brick 'of a dark brown color', brown terra cotta; 1886: dark red granite below
  brick: mat('#7a5f50', F.carved), brickDark: mat('#4e3c32', F.carved), tc: mat('#876b59', F.carved), tcLight: mat('#927463', F.carved), tcMid: mat('#664d3f', F.carved), tcDark: mat('#463329', F.carved),
  // red granite of the street storey: rock-faced blocks in near tones, a dark joint, and dressed work
  rocks: ['#705b51', '#665148', '#776157', '#6b564c', '#5f4b43', '#735d53'].map((c) => mat(c, F.rock)), rock: mat('#6b564c', F.rock), joint: mat('#33251f', F.carved),
  granite: mat('#755a50', F.carved), polished: mat('#6a4f46', F.carved), shade: mat('#3c2b25', F.carved),
  sash: mat('#3b2d26', F.sash), iron: mat('#65544a', F.signpaint), ironDark: mat('#37302d', F.iron), frame: mat('#3b2d26', F.signpaint), bar: mat('#2a2c2e', F.signpaint), pane: mat('#2d2a27', F.iron),
  dim: mat('#4a5350', F.signpaint), common: mat('#8f6c56', F.brick), oak: mat('#4a3021', F.signpaint), oakDark: mat('#35231a', F.signpaint),
  plaster: mat('#6e6557', F.carved), dado: mat('#4a3526', F.signpaint), blind: mat('#b3aa94', F.cloth), floor: mat('#57483a', F.signpaint), tin: mat('#8a867c', F.iron), lamp: mat('#4a443d', F.signpaint), lampGlass: mat('#8f897b', F.signpaint),
};

// Storeys, metres over the LaSalle Street sidewalk. [sill, head] of each row of windows.
const ROW = { 3: [9.38, 11.85], 4: [13.12, 15.6], 5: [17.65, 20.12], 6: [21.58, 24.0], 7: [25.32, 28.15], 8: [29.55, 32.0], 9: [33.45, 35.85], 10: [37.15, 39.74], 11: [42.28, 44.95] };
const GROUPS = [{ y0: 9.15, y1: 15.62, rows: [3, 4] }, { y0: 17.5, y1: 28.15, rows: [5, 6, 7], arch: true }, { y0: 29.35, y1: 39.74, rows: [8, 9, 10], arch: true }];
const W_PAIR = 3.24, DEEP = 0.5, SIDE = 0.1;

// Bay centres along each front, in that front's own s (left to right from outside). `n` lights.
const pairs = (...c) => c.map((s) => ({ s, w: W_PAIR, n: 2 }));
const LASALLE = pairs(3.95, 8.6, 13.27, 17.95, 35.95, 40.63, 45.3, 49.95);
const fromEast = (u) => AD - u;
const ADAMS = [...pairs(3.95, 8.6, 20.5, 25.25, 30.0, 42.0, 46.7), { s: 14.65, w: 4.72, n: 3, bow: true }, { s: 36.05, w: 4.72, n: 3, bow: true }].map((b) => ({ ...b, s: fromEast(b.s) }));
// On the side streets the seventh storey has one arch, in the bay next the front street (Quincy Street, view of 1912).
const QUINCY = [...pairs(4.2, 9.35, 14.5, 19.55, 31.3, 36.35, 41.45, 46.45), { s: 25.42, w: 4.72, n: 3 }].map((b) => ({ ...b, square7: b.s > 5 }));
const EAST = pairs(4.4, 9.5, 14.55, 19.65, 24.7, 29.6, 34.6, 39.7, 44.8, 49.6).map((b) => ({ ...b, s: LA - b.s, square7: b.s > 5 }));  // no view shows Rookery Place; it is taken as Quincy Street's twin

const PAV = { c: 26.95, half: 6.3, turret: 5.8, z: 0.5 };  // the LaSalle centre
const ENTRY = 36.05;                                        // the Adams Street entrance, u

/** Phones get the same masses and openings with plain mouldings, six-sided turning and open-backed blocks. */
function plain(full) {
  const few = (p, n, off) => { // keep the ends and the points that stand furthest off the line between them
    let q = p.slice(); while (q.length > n) { let k = 1, least = Infinity; for (let i = 1; i < q.length - 1; i++) { const [a, b, c] = [q[i - 1], q[i], q[i + 1]], area = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])); if (area < least) { least = area; k = i; } } q.splice(k, 1); } void off; return q; };
  const y1Of = (p) => p[p.length - 1][0] - p[0][0];
  const wallOf = (w) => {
    const moulding = w.moulding; w.moulding = (a, b, p, m) => moulding(a, b, few(p, y1Of(p) > 1.5 ? 4 : 3), m, { caps: false });
    w.box = (a, b, y0, y1, z0, z1, m) => { w.rect(a, b, y0, y1, z1, m); if (z1 - z0 > 0.25) for (const s of [a, b]) w.poly([[s, y0, z0], [s, y0, z1], [s, y1, z1], [s, y1, z0]], m); };
    return w;
  };
  return { ...full, wall: (...a) => wallOf(full.wall(...a)), lathe: (e, n, p, m, s = 6, ph = 0) => full.lathe(e, n, few(p, p[p.length - 1][0] < 0.01 || p[0][0] < 0.01 ? 4 : 3), m, Math.min(s, 6), ph) };
}

export function draw(whole, place) {
  const kit = whole.light ? plain(whole) : whole;
  const { M, light } = kit;
  const ring = [[0, 0], [0, -LA], [AD, -LA], [AD, 0]];
  const W = kit.wall(ring, { closed: true });
  const CORNERS = [0, LA, LA + AD, 2 * LA + AD, 2 * (LA + AD)];
  const fine = kit.fine;
  // ornament painted from the plates, repeated at its own size over a field, or wrapped round a turret
  const A = figures(kit);
  const FAR = ['attic', 'band', 'frieze']; // the light model keeps only what shows from across the street
  const deck = (s0, s1, y0, y1, z, name, wall = W) => { const uv = light && !FAR.includes(name) ? null : A[name]; if (!uv || s1 - s0 < 0.03) return; const [w, h] = A.size[name], n = Math.max(1, Math.round((y1 - y0) / h)), d = (y1 - y0) / n; for (let i = 0; i < n; i++) wall.figure(s0, s1, y0 + i * d, y0 + (i + 1) * d, z, uv, w * Math.min(1.5, d / h)); };
  /** The same on a face that leans out from (y0, z0) to (y1, z1). */
  const slope = (s0, s1, [y0, z0], [y1, z1], name, { pitch, v = [0, 1] } = {}) => { const uv = light ? null : A[name]; if (!uv) return; const n = Math.max(1, Math.round((s1 - s0) / (pitch ?? A.size[name][0]))), p = (s1 - s0) / n, V = (q) => uv[1] + (uv[3] - uv[1]) * q; for (let i = 0; i < n; i++) { const a = s0 + i * p, b = a + p; kit.figured([W.point(a, y0, z0), W.point(b, y0, z0), W.point(b, y1, z1), W.point(a, y1, z1)], [uv[0], V(v[0]), uv[2], V(v[1])]); } };
  const wrap = (e, n, r0, y0, r1, y1, name, tiles, { from = 0, steps = 3, rows = 1, v = [0, 1] } = {}) => { const uv = light ? null : A[name]; if (!uv) return; const N = tiles * steps; for (let j = 0; j < rows; j++) { const at = (q) => [r0 + (r1 - r0) * q, y0 + (y1 - y0) * q], [ra, ya] = at(j / rows), [rb, yb] = at((j + 1) / rows); for (let i = 0; i < N; i++) { const a = from + 2 * Math.PI * i / N, b = from + 2 * Math.PI * (i + 1) / N, u = (k) => uv[0] + (uv[2] - uv[0]) * k / steps, p = (q, t, y) => [e + q * Math.cos(t), n + q * Math.sin(t), y]; kit.figured([p(ra, a, ya), p(ra, b, ya), p(rb, b, yb), p(rb, a, yb)], [u(i % steps), uv[1] + (uv[3] - uv[1]) * v[0], u(i % steps + 1), uv[1] + (uv[3] - uv[1]) * v[1]]); } } };

  // ---------------------------------------------------------------- small ornament
  /** A raised block with sloped edges: rock-faced ashlar, whose broken face the stone shader gives, and moulded bosses. */
  const pillow = (a0, a1, y0, y1, z, d, m, k = 0, wall = W) => {
    const snap = (v) => (wall === W ? CORNERS.find((q) => Math.abs(q - v) < 0.025) : undefined), [c0, c1] = [snap(a0), snap(a1)], [s0, s1] = [c0 ?? a0, c1 ?? a1]; // at a corner of the building two blocks share the arris
    const r = (q) => { const v = Math.sin(k * 12.9898 + q * 78.233) * 43758.5453; return v - Math.floor(v); }, c = m === C.rock ? C.rocks[Math.floor(r(1) * 5.99)] : m, e = Math.min(0.06, (s1 - s0) / 5), g = Math.min(0.05, (y1 - y0) / 5);
    const o = [[s0, y0, z], [s1, y0, z], [s1, y1, z], [s0, y1, z]], l = c0 === undefined ? s0 + e : s0, q1 = c1 === undefined ? s1 - e : s1, q = [[l, y0 + g], [q1, y0 + g], [q1, y1 - g * 2.2], [l, y1 - g * 2.2]].map(([a, b], i) => [a, b, z + d * (0.55 + 0.35 * r(i + 2))]);
    wall.poly(q, c); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; wall.poly([o[i], o[j], q[j], q[i]], c); }
  };
  const HIGH = 13;  // above the third storey small ornament is cut with fewer faces
  const stud = (s, y, w, h, z, d, m, wall = W) => {
    if (y > HIGH) { wall.poly([[s - w / 2, y, z + 0.01], [s, y - h / 2, z + d * 0.5], [s + w / 2, y, z + 0.01], [s, y + h / 2, z + d * 0.7]], m); return; }
    const o = [[s - w / 2, y - h / 2, z], [s + w / 2, y - h / 2, z], [s + w / 2, y + h / 2, z], [s - w / 2, y + h / 2, z]], a = [s, y, z + d];
    for (let e = 0; e < 4; e++) wall.poly([o[e], o[(e + 1) % 4], a], m);
  };
  const row = (s0, s1, pitch, f) => { const n = Math.max(1, Math.round((s1 - s0) / pitch)), p = (s1 - s0) / n; for (let i = 0; i < n; i++) f(s0 + (i + 0.5) * p, p, i); };
  /** Coursed rock-faced granite between s0 and s1, standing out more at the foot. */
  const rust = (s0, s1, y0, y1, course, { z = 0, batter = 0.22, blocks = 1.5, edge = null } = {}) => {
    const n = Math.round((y1 - y0) / course), h = (y1 - y0) / n;
    for (let i = 0; i < n; i++) {
      const ya = y0 + i * h, out = z + batter * Math.max(0, 1 - ya / 7) ** 1.5;
      const l = edge ? edge(ya + h / 2, -1) ?? s0 : s0, r = edge ? edge(ya + h / 2, 1) ?? s1 : s1;
      if (r - l < 0.12) continue;
      if (light) { if (i % 2) W.rect(l, r, ya - h, ya + h, out, C.rock); else if (i === n - 1) W.rect(l, r, ya, ya + h, out, C.rock); continue; }
      W.rect(l, r, ya, ya + h, out - 0.03, C.joint);
      const m = Math.max(1, Math.round((r - l) / blocks)), cut = [l];
      for (let k = 1; k < m; k++) cut.push(l + (r - l) * (k + (i % 2 ? 0.22 : -0.12)) / m);
      cut.push(r);
      for (let k = 0; k < m; k++) pillow(cut[k] + 0.014, cut[k + 1] - 0.014, ya + 0.014, ya + h - 0.014, out, 0.085, C.rock, i * 17 + k * 5 + Math.round(s0 * 3));
    }
  };
  const disc = (s, y, r, z, d, m, sides = 8, wall = W) => {
    const p = Array.from({ length: sides }, (_, i) => { const a = 2 * Math.PI * (i + 0.5) / sides; return [s + r * Math.cos(a), y + r * Math.sin(a)]; });
    if (y > HIGH) { p.forEach((a, i) => wall.poly([[s, y, z + d * 1.1], [...a, z + 0.02], [...p[(i + 1) % sides], z + 0.02]], m)); return; }
    for (let i = 0; i < sides; i++) { const a = p[i], b = p[(i + 1) % sides]; wall.poly([[s, y, z + d], [...a, z + d * 0.8], [...b, z + d * 0.8]], m); wall.poly([[...a, z], [...b, z], [...b, z + d * 0.8], [...a, z + d * 0.8]], m); }
  };
  /** A raised ring, and `eye` a boss in it. */
  const ringlet = (s, y, r, z, d, m, { eye = true, sides = 9, wall = W, band = 0.34 } = {}) => {
    const at = (q, i) => { const a = 2 * Math.PI * i / sides; return [s + q * Math.cos(a), y + q * Math.sin(a)]; }, q = r * (1 - band);
    for (let i = 0; i < sides; i++) { wall.poly([[...at(r, i), z], [...at(r, i + 1), z], [...at(q, i + 1), z + d], [...at(q, i), z + d]], m); if (y < HIGH) wall.poly([[...at(q, i), z + 0.004], [...at(q, i), z + d], [...at(q, i + 1), z + d], [...at(q, i + 1), z + 0.004]], m === C.granite ? C.shade : C.tcDark); }
    if (eye) { const e = eye === true ? 0.6 : eye; stud(s, y, r * e, r * e, z, d, m, wall); }
  };
  /** A carved stem: a ridge with sloped sides along `pts` [[s, y, width], …], smoothed. */
  const stem = (pts, z, d, m, k = 1) => {
    const q = []; const at = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
    for (let i = 0; i < pts.length - 1; i++) for (let n = 0; n < 3; n++) { const u = n / 3, [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; q.push([0, 1, 2].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * c[j] - e[j]) * u * u + (3 * b[j] - a[j] - 3 * c[j] + e[j]) * u ** 3))); }
    q.push(pts[pts.length - 1]);
    const edge = q.map((p, i) => { const a = q[Math.max(0, i - 1)], b = q[Math.min(q.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / l * k, (b[0] - a[0]) / l * k], w = Math.max(0.02, p[2] / 2); return (f) => [p[0] + n[0] * w * f, p[1] + n[1] * w * f]; });
    for (let i = 0; i < q.length - 1; i++) { const A = edge[i], B = edge[i + 1];
      for (const [f0, f1, z0, z1] of [[-1, -0.62, 0, 0.8], [-0.62, 0, 0.8, 1], [0, 0.62, 1, 0.8], [0.62, 1, 0.8, 0]]) { const v = [[...A(f0), z + d * z0], [...B(f0), z + d * z0], [...B(f1), z + d * z1], [...A(f1), z + d * z1]]; W.poly(k > 0 ? v : v.reverse(), Math.abs(f0 + f1) > 1.5 ? C.tcMid : m); } }
  };
  /** Carved interlace read at street distance: the ground shows dark between light strands. */
  const lace = (s0, s1, y0, y1, z, m = C.tcDark, pitch = 0.26) => { const n = Math.max(1, Math.round((y1 - y0) / pitch)), h = (y1 - y0) / n; for (let j = 0; j < n; j++) row(s0, s1, h, (s, p, i) => { const y = y0 + (j + 0.5) * h, a = p * 0.43, b = h * ((i + j) % 2 ? 0.2 : 0.42), c = (i + j) % 2 ? a : a * 0.5; W.poly([[s - c, y, z], [s, y - b, z], [s + c, y, z], [s, y + b, z]], m); }); };

  // ---------------------------------------------------------------- windows in a bay
  /** One row of `n` lights between s0 and s1: glass, moulded mullions, no more. */
  /** A double-hung sash, one light over one. The pane shader paints its own pale bars; these dark ones stand over them. */
  const sash = (wall, a, b, y0, y1, z) => {
    wall.poly([[a, y0, z], [b, y0, z], [b, y1, z], [a, y1, z]], C.sash, undefined, [a, y0, b - a, y1 - y0]);
  };
  let D = DEEP; // the two street fronts are deeply cut; on Quincy Street and Rookery Place the sashes stand almost flush
  const lights = (s0, s1, y0, y1, n, z, { mull = 0.24, m = C.tc, cap = true, crosses = false, wall = W } = {}) => {
    const w = (s1 - s0 - mull * (n - 1)) / n;
    for (let i = 0; i < n; i++) {
      const a = s0 + i * (w + mull), c = a + w + mull / 2;
      sash(wall, a, a + w, y0, y1, z);
      if (i === n - 1) break;
      if (light) { wall.rect(c - mull / 2, c + mull / 2, y0, y1, z + 0.02, m); continue; }
      if (D < 0.2) { wall.box(c - mull / 2, c + mull / 2, y0, y1, z, z + 0.07, m); continue; }
      wall.box(c - mull / 2, c + mull / 2, y0, y1, z, z + 0.16, m);
      if (crosses) { deck(c - mull / 2, c + mull / 2, y0, y1, z + 0.165, 'cross', wall); continue; }
      if (cap) { wall.box(c - 0.085, c + 0.085, y0 + 0.5, y1 - 0.2, z + 0.16, z + 0.22, m); wall.moulding(c - 0.13, c + 0.13, [[y0, z + 0.3], [y0 + 0.14, z + 0.28], [y0 + 0.4, z + 0.18]], m); wall.moulding(c - 0.14, c + 0.14, [[y1 - 0.22, z + 0.18], [y1, z + 0.32]], m); }
    }
  };
  /** The terra cotta panel between two rows: a lip, a field, a sill. `field` is its ornament. */
  const spandrel = (s0, s1, y0, y1, z, field = 'diaper', wall = W) => {
    if (light) { wall.rect(s0, s1, y0, y1, z + (D < 0 ? 0.01 : 0.03), C.tc); return; }
    if (D < 0.2) { // the side streets: a plain sunk panel, with little arches or a diaper in the lower storeys
      const a = y0 + 0.24, b = y1 - 0.26;
      wall.rect(s0, s1, y0, y1, z + 0.03, C.tc);
      wall.moulding(s0, s1, [[y0, z + 0.03], [y0 + 0.02, z + 0.12], [a - 0.1, z + 0.13], [a, z + 0.03]], C.tc, { caps: false });
      wall.moulding(s0, s1, [[b, z + 0.03], [b + 0.08, z + 0.1], [b + 0.12, z + 0.15], [y1 - 0.04, z + 0.15], [y1, z]], C.tc, { caps: false });
      if (field) deck(s0 + 0.02, s1 - 0.02, a, b, z + 0.034, field, wall);
      return;
    }
    wall.moulding(s0, s1, [[y0, z], [y0, z + 0.22], [y0 + 0.16, z + 0.24], [y0 + 0.24, z + 0.16], [y1 - 0.34, z + 0.16], [y1 - 0.3, z + 0.28], [y1 - 0.2, z + 0.28], [y1 - 0.15, z + 0.22], [y1, z + 0.12], [y1, z]], C.tc, { caps: false });
    deck(s0, s1, y0 + 0.24, y1 - 0.34, z + 0.164, 'diaper', wall);
  };
  /** The big arch over three or four lights: a flattened curve, not a half circle. */
  const basket = (s, w, y0, spring, top) => {
    const n = light ? 8 : 18, pts = [[s - w / 2, y0], [s + w / 2, y0]];
    for (let i = 0; i <= n; i++) { const a = Math.PI * i / n, c = Math.cos(a), q = Math.sin(a); pts.push([s + w / 2 * Math.sign(c) * Math.abs(c) ** 0.84, spring + (top - spring) * q ** 0.84]); }
    return pts;
  };
  const reveal = (pts, z0, z1, m, openEnd = false) => pts.forEach((a, i) => { if (openEnd && i === pts.length - 1) return; const b = pts[(i + 1) % pts.length]; W.poly([[...b, z0], [...a, z0], [...a, z1], [...b, z1]], m); });

  /** Everything behind the hole of one window group. */
  const inside = (b, g) => {
    const s0 = b.s - b.w / 2, s1 = b.s + b.w / 2, z = (b.z ?? 0) - D;
    g.rows.forEach((r, i) => {
      const [y0, y1] = ROW[r], last = i === g.rows.length - 1;
      if (i) spandrel(s0, s1, ROW[g.rows[i - 1]][1], y0, z, [null, 'arches', 'diaper', null][Math.floor(r / 3)]);
      else W.moulding(s0, s1, [[g.y0, z + Math.min(0.3, D + 0.04)], [y0, z + 0.1], [y0, z]], C.tc, { caps: false });
      const spring = y1 - (g.rise ?? b.w / 2);
      if (!(last && g.arch)) { lights(s0, s1, y0, y1, b.n, z, { crosses: b.bow && r < 5 }); if (b.bow && r < 5) for (const q of [s0 - 0.27, s1 + 0.01]) { W.box(q, q + 0.26, y0 - 0.1, y1, 0, 0.05, C.tc); deck(q, q + 0.26, y0 - 0.1, y1, 0.055, 'cross'); } if (last) W.rect(s0, s1, y1, g.y1, z + 0.04, C.tc); return; }
      const head = (g.ring ?? outline({ s: b.s, w: b.w, y: y0, h: y1 - y0, head: 'round', steps: light ? 6 : 14 })), w = (s1 - s0 - 0.24 * (b.n - 1)) / b.n;
      const curve = head.filter((p) => p[1] >= spring - 1e-6);
      for (let k = 0; k < b.n; k++) {
        const l = s0 + k * (w + 0.24), q = l + w, top = topAt(curve, Math.min(Math.max(b.s, l), q)), on = curve.filter((p) => p[0] > l + 1e-4 && p[0] < q - 1e-4);
        const ring = [[l, y0], [q, y0], [q, k === b.n - 1 ? spring : topAt(curve, q)], ...on, [l, k ? topAt(curve, l) : spring]];
        if (light) { W.poly(ring.map((p) => [...p, z]), C.sash, undefined, [l, y0, w, top - y0]); if (k) W.rect(l - 0.24, l, y0, topAt(curve, l), z + 0.02, C.tc); continue; }
        const mid = [(l + q) / 2, (y0 + spring) / 2]; // a fan from the middle, so the pane stays one light
        ring.forEach((a, i) => { const c = ring[(i + 1) % ring.length]; if (Math.hypot(a[0] - c[0], a[1] - c[1]) > 1e-4) W.poly([[...mid, z], [...a, z], [...c, z]], C.sash, undefined, [l, y0, w, top - y0]); });
        if (k) W.box(l - 0.24, l, y0, Math.max(topAt(curve, l), topAt(curve, l - 0.24)), z, z + Math.min(0.14, D - 0.03), C.tc);
      }
      if (!light) for (let i = 0; i < curve.length - 1; i++) { const a = curve[i], c = curve[i + 1], f = (p) => [b.s + (p[0] - b.s) * 0.955, spring + (p[1] - spring) * 0.955]; W.poly([[...a, z + 0.04], [...c, z + 0.04], [...f(c), z + 0.04], [...f(a), z + 0.04]], C.frame); }
    });
  };
  const topAt = (head, s) => { let t = head[0][1]; head.forEach((a, i) => { const b = head[i + 1]; if (b && (a[0] - s) * (b[0] - s) <= 0 && Math.abs(a[0] - b[0]) > 1e-6) t = Math.max(t, a[1] + (b[1] - a[1]) * (s - a[0]) / (b[0] - a[0])); }); return t; };

  /** A front's brick from y 9.1 to 47.3, with its bays. Regions in `gaps` are left to the caller. */
  function front(base, length, bays, gaps = [], deep = DEEP) {
    D = deep;
    const clear = (s) => !gaps.some(([a, b]) => s > a && s < b);
    const spans = []; let at = 0;
    for (const [a, b] of [...gaps].sort((p, q) => p[0] - q[0])) { spans.push([at, a]); at = b; }
    spans.push([at, length]);
    const list = bays.map((b) => ({ ...b, s: base + b.s }));
    for (const [a, b] of spans) {
      const here = list.filter((q) => q.s > base + a && q.s < base + b);
      for (const g of GROUPS) {
        const top = g.y1 < 16 ? 16.8 : g.y1 < 29 ? 28.7 : 40.5, low = g.y0 < 10 ? 9.1 : g.y0 - 0.15;
        const arched = (q) => g.arch && !(g.rows[0] === 5 && q.square7);
        const round = here.filter((q) => q.n === 2), three = here.filter((q) => q.n === 3);
        const holes = round.map((q) => ({ s: q.s, w: q.w, y: g.y0, h: g.y1 - g.y0, head: arched(q) ? 'round' : 'flat', steps: 12, reveal: D, sash: { type: 'none' } }));
        // three-light bays take square heads below the balcony and one flattened arch at the top
        const wide = three.map((q) => (g.rows[0] === 8 || (arched(q) && !q.bow)) ? basket(q.s, q.w, g.y0, g.y1 - 1.62, g.y1) : [[q.s - q.w / 2, g.y0], [q.s + q.w / 2, g.y0], [q.s + q.w / 2, g.y1], [q.s - q.w / 2, g.y1]]);
        const solid = light && D < 0; // the light side streets are one sheet with the windows laid on it
        if (solid) W.rect(base + a, base + b, low, top, 0, C.brick); else W.face([[base + a, low], [base + b, low], [base + b, top], [base + a, top]], 0, C.brick, [...holes.map((o) => outline({ ...o, steps: light ? 4 : 12 })), ...wide]);
        if (solid) void 0; else if (light) holes.forEach((o) => { const a = outline({ ...o, steps: 4 }); reveal(a.slice(1).concat([a[0]]), 0, -D, C.brick, true); }); else holes.forEach((o) => W.opening(o, C.brick));
        if (!solid) wide.forEach((r) => reveal(r, 0, -D, C.brick));
        round.forEach((q) => inside(q, arched(q) ? g : { ...g, arch: false }));
        three.forEach((q, i) => inside(q, wide[i].length > 4 ? { ...g, ring: wide[i], rise: 1.62 } : { ...g, arch: false }));
        if (g.arch && !light) here.forEach((q) => { // a flush ring of moulded brick
          const o = { s: q.s, w: q.w, y: g.y0, h: g.y1 - g.y0, head: 'round', steps: 14 };
          if (q.n === 2 && arched(q)) W.hood(o, { m: C.brick, w: g.rows[0] === 8 ? 0.42 : 0.2, out: 0.035 });
        });
        // lintels: a moulded terra cotta label over the fourth-storey heads
        if (!g.arch) here.forEach((q) => { W.box(q.s - q.w / 2 - 0.12, q.s + q.w / 2 + 0.12, 15.6, 16.05, -0.05, 0.07, C.tc); W.moulding(q.s - q.w / 2 - 0.26, q.s + q.w / 2 + 0.26, [[15.97, 0.06], [16.0, 0.2], [16.28, 0.24], [16.34, 0.1], [16.34, 0]], C.tc); });
      }
      // attic storey
      const ops = here.flatMap((q) => Array.from({ length: q.n }, (_, i) => ({ s: q.s + (i - (q.n - 1) / 2) * 1.94 * (q.n === 3 ? 0.93 : 1), y: ROW[11][0], w: 1.46, h: ROW[11][1] - ROW[11][0] })));
      atticWall(base + a, base + b, 42.05, 45.45, ops, 0);
      W.rect(base + a, base + b, 45.4, 47.35, -0.02, C.brick);
      deck(base + a + 0.9, base + b - (b === length ? 0.9 : 0.1), 45.92, 47.18, -0.015, 'attic');
      for (const [p, q] of [[base + a, base + a + 0.9], ...(b === length ? [[base + b - 0.9, base + b]] : [])]) deck(p, q, 45.45, 47.3, -0.015, 'brick');
      // fine brick over the heads: smooth to the ninth storey, a raised chequer above the top arches
      fine(() => { for (const g of GROUPS) {
        const step = 0.306, [lo, hi, name] = g.rows[0] === 3 ? [15.62, 16.72, 'brick'] : g.rows[0] === 5 ? [26.52, 28.62, 'brick'] : [38.03, 40.42, 'chequer'], n = Math.round((hi - lo) / step), d = (hi - lo) / n, uv = A[name], [w, h] = A.size[name]; if (!uv) continue;
        for (let i = 0; i < n; i++) { const y = lo + i * d, cut = here.map((q) => { const sq = g.rows[0] === 5 && q.square7, rise = q.n === 3 ? 1.62 : q.w / 2, v = Math.max(0, y - (g.y1 - rise)) / rise, x = !g.arch || sq ? (y > g.y1 - 0.02 ? 0 : q.w / 2) : v < 1 ? q.w / 2 * (q.n === 3 ? (1 - v ** 2.2) ** 0.45 : Math.sqrt(1 - v * v)) : 0; return [q.s - x - (x ? 0.03 : 0), q.s + x + (x ? 0.03 : 0)]; }).sort((p, q) => p[0] - q[0]);
          const e = [base + a + (a ? 0.04 : 0), ...cut.filter(([p, q]) => q > p).flat(), base + b - (b === length ? 0 : 0.04)], k = Math.max(1, Math.round(h / d)), v0 = uv[1] + (uv[3] - uv[1]) * (i % k) / k, v1 = uv[1] + (uv[3] - uv[1]) * (i % k + 1) / k;
          for (let j = 0; j < e.length; j += 2) if (e[j + 1] - e[j] > 0.1) W.figure(e[j], e[j + 1], y, y + d, 0.004, [uv[0], v0, uv[2], v1], w); }
      } });
      const edges = [base + a, ...here.sort((p, q) => p.s - q.s).flatMap((q) => [q.s - q.w / 2, q.s + q.w / 2]), base + b];
      for (let i = 0; i < edges.length; i += 2) {
        const [l, r] = [edges[i], edges[i + 1]]; if (r - l < 0.1) continue;
        const side = deep < 0.2, last = edges.length - 2, lace7 = !side || (here.some((q) => !q.square7 && (Math.abs(q.s - q.w / 2 - r) < 0.01 || Math.abs(q.s + q.w / 2 - l) < 0.01)));
        for (const [y0, y1] of [[9.15, 15.36], [17.5, 26.52], [29.38, 38.03]]) deck(l + (i ? 0.01 : a ? 0.04 : 0), r - (i < last ? 0.01 : b === length ? 0 : 0.04), y0, y1, 0.004, 'brick');
        W.box(l, r, 15.36, 15.45, 0, 0.02, C.brick); W.box(l - 0.02, r + 0.02, 36.78, 37.12, 0, 0.07, C.tc); W.box(l - 0.02, r + 0.02, 37.55, 38.03, 0, 0.08, C.tc);
        if (!side) { deck(l, r, 36.8, 37.1, 0.075, 'run'); deck(l, r, 37.58, 38.0, 0.085, 'narrow'); } else deck(l, r, 37.6, 37.98, 0.085, 'run');
        if (!lace7) { W.box(l, r, 28.08, 28.15, 0, 0.015, C.brick); continue; }
        W.box(l, r, 26.15, 27.45, 0, 0.05, C.tc); W.box(l, r, 26.02, 26.15, 0, 0.09, C.tc); deck(l, r, 26.17, 27.43, 0.055, 'band');
      }
    }
    return clear;
  }
  // (the attic storey is the same on all four fronts)
  function atticWall(s0, s1, y0, y1, ops, z) {
    if (light) { W.rect(s0, s1, y0, y1, z, C.brick); ops.forEach((o) => sash(W, o.s - o.w / 2, o.s + o.w / 2, o.y, o.y + o.h, z + 0.03)); return; }
    W.skin({ s0, s1, y0, y1 }, C.brick, ops.map((o) => ({ ...o, reveal: Math.min(0.18, D), sash: { type: 'none' } })), { z });
    ops.forEach((o) => {
      const l = o.s - o.w / 2, r = o.s + o.w / 2;
      lights(l, r, o.y, o.y + o.h, 1, z - Math.min(0.18, D));
      fine(() => { // moulded brick architrave
        for (const [a, b] of [[l - 0.22, l - 0.03], [r + 0.03, r + 0.22]]) { W.box(a, b, o.y, o.y + o.h + 0.1, z, z + 0.05, C.tc); for (const q of [0.3, 0.68]) W.rect(a + (b - a) * q - 0.014, a + (b - a) * q + 0.014, o.y, o.y + o.h + 0.03, z + 0.055, C.tcDark); }
        W.box(l - 0.22, r + 0.22, o.y + o.h + 0.03, o.y + o.h + 0.2, z, z + 0.06, C.tc); W.box(l - 0.05, r + 0.05, o.y - 0.12, o.y, z - 0.05, z + 0.06, C.tc);
      });
    });
    const e = [s0, ...ops.slice().sort((p, q) => p.s - q.s).flatMap((o) => [o.s - o.w / 2, o.s + o.w / 2]), s1]; for (let i = 0; i < e.length; i += 2) deck(e[i], e[i + 1], Math.max(y0, 42.14), 45.44, z + 0.004, 'brick');
    for (let i = 1; i < e.length; i += 2) { deck(e[i], e[i + 1], 42.14, ROW[11][0], z + 0.004, 'brick'); deck(e[i], e[i + 1], ROW[11][1], 45.44, z + 0.004, 'brick'); }
  }

  // ---------------------------------------------------------------- cornices round the building
  // at a corner the round turret takes over from the straight mouldings
  const trim = (a, b) => { const near = (s) => [0, LA, LA + AD, 2 * LA + AD, 2 * (LA + AD)].some((q) => Math.abs(q - s) < 0.01); return [near(a) ? a + 1.2 : a, near(b) ? b - 1.2 : b]; };
  const string = (s0, s1, z, caps, full = true) => {
    const mould = (p, m = C.tc) => W.moulding(s0, s1, p.map(([y, o]) => [y, o + z]), m, { caps });
    mould([[16.72, 0], [16.78, 0.1], [16.92, 0.12], [16.94, 0.05], [17.24, 0.05], [17.27, 0.17], [17.4, 0.2], [17.5, 0.04], [17.5, 0]]);
    mould([[28.62, 0], [28.68, 0.1], [28.82, 0.13], [28.85, 0.04], [29.15, 0.04], [29.18, 0.17], [29.3, 0.2], [29.38, 0.06], [29.38, 0]]);
    deck(s0, s1, 16.95, 17.235, z + 0.055, 'run'); for (const [a, b] of [[s0, Math.min(s1, S.south)], [Math.max(s0, S.north), s1]]) if (b > a) deck(a, b, 28.86, 29.145, z + 0.045, 'run');
    void full;
  };
  const frieze = (a0, a1, z, caps) => {
    const [s0, s1] = caps ? [a0, a1] : trim(a0, a1);
    const mould = (p, m = C.tc) => W.moulding(s0, s1, p.map(([y, o]) => [y, o + z]), m, { caps });
    mould([[40.42, 0], [40.46, 0.05], [40.5, 0.05], [40.8, 0.07], [40.84, 0.25], [41.12, 0.27], [41.16, 0.36], [41.22, 0.36], [41.24, 0.22], [41.84, 0.22], [41.9, 0.4], [42.0, 0.44], [42.14, 0.1], [42.14, 0]]);
    fine(() => { const a = s0 + 0.02, b = s1 - 0.02; W.rect(a, b, 40.5, 40.8, z + 0.075, C.tcMid); slope(a, b, [40.84, z + 0.255], [41.12, z + 0.275], 'peg'); row(a, b, 0.536, (s) => W.box(s - 0.05, s + 0.05, 40.56, 40.84, z + 0.07, z + 0.2, C.tc)); });
    deck(s0, s1, 41.245, 41.835, z + 0.226, 'frieze');
  };
  const parapet = (a0, a1, caps) => {
    const [s0, s1] = trim(a0, a1);
    W.moulding(s0, s1, [[45.38, 0], [45.44, 0.05], [45.62, 0.08], [45.66, 0.2], [45.78, 0.22], [45.84, 0]], C.tc, { caps });
    W.moulding(s0, s1, [[47.28, 0], [47.33, 0.06], [47.55, 0.2], [47.6, 0.34], [47.82, 0.38], [47.86, 0.24], [48.8, 0.24], [48.8, -0.25]], C.tc, { caps });
    fine(() => { slope(s0, s1, [45.44, 0.054], [45.62, 0.084], 'run', { v: [0, 0.7], pitch: 0.4 }); row(s0 + 0.5, s1 - 0.5, 0.43, (s, p) => disc(s, 47.44, p * 0.45, 0.1, 0.12, C.tc, 6)); });
    W.moulding(s0, s1, [[48.72, 0.22], [48.86, 0.27], [48.86, -0.25]], C.tc, { caps: false });
    row(s0 + 0.25, s1 - 0.25, 0.615, (s, p) => petal(s, 47.9, 0.24, 1.06, p));
  };
  /** One leaf of the parapet, a drop with a bossed foot, and the square merlon that stands between it and the next (sheet 5). */
  const petal = (s, y, z, h, p) => {
    if (light) { W.rect(s + p / 2 - 0.115, s + p / 2 + 0.115, y + 0.9, y + h, z, C.tc); return; }
    W.box(s + p / 2 - 0.115, s + p / 2 + 0.115, y + 0.85, y + h, z - 0.3, z + 0.1, C.tc, { back: true });
    const o = [[-0.13, 0.05], [0, 0], [0.13, 0.05], [0.235, 0.2], [0.18, 0.84], [-0.18, 0.84], [-0.235, 0.2]].map(([a, b]) => [s + a, y + b]);
    o.forEach((a, i) => { const b = o[(i + 1) % o.length]; W.poly([[...a, z], [...b, z], [...b, z + 0.1], [...a, z + 0.1]], C.tcDark); });
    W.face(o, z + 0.1, C.tc);
    ringlet(s, y + 0.2, 0.17, z + 0.1, 0.05, C.tc, { eye: false, sides: 8, band: 0.4 }); W.poly([[s - 0.08, y + 0.2, z + 0.106], [s, y + 0.12, z + 0.106], [s + 0.08, y + 0.2, z + 0.106], [s, y + 0.28, z + 0.106]], C.tcDark);
    for (const k of [-1, 1]) W.poly([[s + k * 0.03, y + 0.5, z + 0.106], [s + k * 0.16, y + 0.42, z + 0.106], [s + k * 0.13, y + 0.66, z + 0.106]], C.tcDark);
  };
  /** A cupped leaf, hollow toward its curling top, with a long drop in it: the pavilion's parapet and every turret.
   *  `at(t, b, o)` gives the point t half-widths across, b of the height up and o metres out. */
  const cup = (at, drop = true) => {
    const L = [[-0.5, 0, 0], [-0.82, 0.14, 0.02], [-0.93, 0.42, 0.06], [-0.96, 0.76, 0.16], [-0.98, 0.93, 0.3]], R = L.map(([a, b, o]) => [-a, b, o]);
    for (let i = 0; i < 4; i++) { const C0 = [0, L[i][1], L[i][2] - 0.02], C1 = [0, L[i + 1][1], L[i + 1][2] * 0.7]; kit.quad(at(...L[i]), at(...C0), at(...C1), at(...L[i + 1]), C.tc); kit.quad(at(...C0), at(...R[i]), at(...R[i + 1]), at(...C1), C.tc);
      for (const k of [-1, 1]) { const f = (q, e) => at(k * (Math.abs(q[0]) - e), q[1] + e * 0.3, q[2] + 0.012); kit.quad(f(L[i], 0), f(L[i + 1], 0), f(L[i + 1], 0.13), f(L[i], 0.13), C.tcDark); } }
    const rim = [[-1, 0.93, 0.3], [-0.72, 1.03, 0.36], [0, 1.08, 0.38], [0.72, 1.03, 0.36], [1, 0.93, 0.3]];
    for (let i = 0; i < 4; i++) { kit.tri(at(0, 0.93, 0.2), at(...rim[i + 1]), at(...rim[i]), C.tcMid); const top = (q) => [q[0] * 0.96, q[1] - 0.02, q[2] + 0.07]; kit.quad(at(...top(rim[i])), at(...top(rim[i + 1])), at(...rim[i + 1]), at(...rim[i]), C.tc); kit.quad(at(...rim[i]), at(...rim[i + 1]), at(rim[i + 1][0], rim[i + 1][1], -0.2), at(rim[i][0], rim[i][1], -0.2), C.tc); }
    if (!drop) return;
    const d = [[-0.2, 0.06, 0.05], [0.2, 0.06, 0.05], [0.36, 0.17, 0.07], [0.32, 0.38, 0.1], [0.06, 0.92, 0.2], [-0.06, 0.92, 0.2], [-0.32, 0.38, 0.1], [-0.36, 0.17, 0.07]], m = [0, 0.3, 0.11];
    d.forEach((a, i) => { const b = d[(i + 1) % 8], f = ([x, y, o]) => [x * 1.45, y < 0.2 ? y - 0.05 : y, o - 0.015]; kit.tri(at(...m), at(...a), at(...b), C.tcLight); kit.quad(at(...f(a)), at(...f(b)), at(...b), at(...a), C.tcDark); });
    const ball = Array.from({ length: 7 }, (_, i) => [0.17 * Math.cos(2 * Math.PI * i / 7), 0.17 + 0.075 * Math.sin(2 * Math.PI * i / 7), 0.1]); ball.forEach((a, i) => kit.tri(at(0, 0.17, 0.17), at(...a), at(...ball[(i + 1) % 7]), C.tcMid));
  };

  // ---------------------------------------------------------------- turrets
  const segs = light ? 10 : 20;
  const fluted = (e, n, r, y0, y1) => {
    if (light) { kit.lathe(e, n, [[r, y0], [r, y1]], C.brick, segs); return; }
    const N = 22, p = []; for (let i = 0; i < N * 4; i++) { const a = 2 * Math.PI * (Math.floor(i / 4) + [0, 0.56, 0.62, 0.94][i % 4]) / N, q = i % 4 < 2 ? r : r - 0.09; p.push([e + q * Math.cos(a), n + q * Math.sin(a)]); }
    kit.prism(p, y0, y1, C.brick, { top: null });
  };
  /** The ringed cap: a beehive of five courses, each flaring at its foot, a neck, a collar and a twisted finial. */
  const dome = (e, n, r, y, h) => {
    const k = (a, b) => [r * a, y + h * b], H = [0.0, 0.13, 0.27, 0.43, 0.58, 0.7, 0.79], Rr = [1.0, 0.985, 0.945, 0.85, 0.7, 0.49, 0.25];
    kit.lathe(e, n, [k(1.0, -0.08), k(1.18, -0.065), k(1.18, -0.02), k(1.0, 0)], C.tc, segs);
    if (light) { kit.lathe(e, n, [k(1, 0), k(0.9, 0.38), k(0.25, 0.79)], C.tc, 8); kit.lathe(e, n, [k(0.25, 0.79), k(0.28, 0.88), k(0, 1)], C.tc, 5); return; }
    for (let i = 0; i < 6; i++) kit.lathe(e, n, [k(Rr[i] + 0.03, H[i]), k(Rr[i] + 0.03, H[i] + 0.016), k(Rr[i] - 0.01, H[i] + 0.022), k(Rr[i + 1], H[i + 1] - 0.004)], C.tc, segs);
    kit.lathe(e, n, [k(0.24, 0.79), k(0.19, 0.81), k(0.31, 0.825), k(0.31, 0.86), k(0.22, 0.865), k(0.26, 0.9), k(0.21, 0.96), k(0, 1)], C.tc, light ? 6 : 12);
  };
  /** The parapet's leaves carried round a turret. */
  const leaves = (e, n, r, y0, y1, count, out = 1) => {
    const h = y1 - y0, bulge = (b) => r + out * (0.05 + 0.3 * b ** 1.6);
    kit.lathe(e, n, [0, 0.3, 0.6, 0.85, 1].map((b) => [bulge(b), y0 + h * b]).concat([[bulge(1) + 0.05, y1], [bulge(1) + 0.05, y1 + 0.07], [r, y1 + 0.1]]), C.tc, segs);
    if (light) return;
    const P = (a, b, o) => [(bulge(b) + o) * Math.cos(a), (bulge(b) + o) * Math.sin(a), y0 + h * b], w = Math.PI / count;
    for (let i = 0; i < count; i++) kit.at(e, n, 360 * (i + 0.5) / count, () => { // arched leaf, dark at its heart, and the eyes between leaves
      const arch = [[-0.9, 0.04], [-0.92, 0.5], [-0.66, 0.8], [0, 0.96], [0.66, 0.8], [0.92, 0.5], [0.9, 0.04]];
      for (let k = 0; k < 6; k++) { const [a, b] = [arch[k], arch[k + 1]], f = (q) => [q[0] * 0.68, q[1] * 0.84]; kit.quad(P(a[0] * w, a[1], 0.02), P(b[0] * w, b[1], 0.02), P(f(b)[0] * w, f(b)[1], 0.07), P(f(a)[0] * w, f(a)[1], 0.07), C.tcLight); }
      for (const [s, b, p, q] of [[0, 0.52, 0.3, 0.14], [-0.34, 0.24, 0.2, 0.1], [0.34, 0.24, 0.2, 0.1], [1, 0.84, 0.3, 0.1]]) kit.quad(P((s - p) * w, b, 0.03), P(s * w, b - q, 0.03), P((s + p) * w, b, 0.03), P(s * w, b + q, 0.03), C.tcDark);
    });
  };
  const corner = (e, n) => {
    const r = 0.84;
    // a carved corbel clasping the corner; below it the arris is cut square again at 38.8
    kit.lathe(e, n, [[0.5, 38.6], [0.62, 38.8], [0.71, 39.1], [0.77, 39.6], [0.82, 40.42]], C.tc, segs);
    wrap(e, n, 0.63, 38.8, 0.717, 39.1, 'pendant', 3, { steps: 8, v: [0, 0.2] }); wrap(e, n, 0.717, 39.1, 0.777, 39.6, 'pendant', 3, { steps: 8, v: [0.2, 0.5] }); wrap(e, n, 0.777, 39.6, 0.827, 40.42, 'pendant', 3, { steps: 8, v: [0.5, 1] });
    wrap(e, n, r + 0.046, 45.43, r + 0.127, 45.62, 'run', 9); wrap(e, n, r + 0.085, 47.33, r + 0.165, 47.6, 'run', 9); wrap(e, n, r + 0.006, 45.9, r - 0.01, 47.2, 'brick', 3, { steps: 6 });
    kit.lathe(e, n, [[r, 40.42], [r, 41.05], [r + 0.16, 41.12], [r + 0.16, 41.24], [r + 0.06, 41.28], [r + 0.06, 41.86], [r + 0.24, 41.95], [r + 0.24, 42.06], [r + 0.04, 42.16]], C.tc, segs);
    fluted(e, n, r, 42.1, 45.38);
    kit.lathe(e, n, [[r, 45.36], [r + 0.04, 45.42], [r + 0.12, 45.62], [r + 0.22, 45.7], [r + 0.22, 45.8], [r, 45.86], [r - 0.02, 47.25], [r + 0.08, 47.32], [r + 0.16, 47.6], [r + 0.28, 47.66], [r + 0.28, 47.84], [r + 0.1, 47.9]], C.tc, segs);
    leaves(e, n, r - 0.04, 47.9, 48.9, 9, 0.5);
    kit.flat(Array.from({ length: segs }, (_, i) => [e + 0.94 * Math.cos(2 * Math.PI * i / segs), n + 0.94 * Math.sin(2 * Math.PI * i / segs)]), 48.95, C.tc);
    dome(e, n, 0.89, 49.2, 2.47);
  };

  // ---------------------------------------------------------------- the granite storey
  const column = (s, r, { y1 = 7.62, long = 0, half = 0 } = {}) => { // polished shaft, octagonal base and cap
    const z = -0.55, oct = (e, n, q) => Array.from({ length: 8 }, (_, i) => { const a = Math.PI / 4 * (i + 0.5); return [e + q * Math.cos(a), n + q * Math.sin(a)]; });
    if (light) { const [e, n] = W.point(s, 0, z), w = r + long / 2; kit.lathe(e, n, [[r, 0], [r, 7.0]], C.polished, 6); W.box(s - w - 0.22, s + w + 0.22, 6.94, 7.7, z, z + r + 0.16, C.granite); return; }
    for (const d of long ? [-long / 2, long / 2] : [0]) {
      const [e, n] = W.point(s + d, 0, z);
      kit.prism(oct(e, n, r + 0.2), 0, 0.32, C.granite); kit.lathe(e, n, [[r + 0.17, 0.32], [r + 0.14, 0.5], [r + 0.06, 0.56], [r + 0.08, 0.68], [r, 0.76], [r, 6.05]], C.polished, light ? 8 : 20);
      if (!light) kit.lathe(e, n, [[r, 6.02], [r + 0.07, 6.08], [r + 0.07, 6.16], [r + 0.01, 6.2], [r + 0.02, 6.85], [r + 0.1, 6.92]], C.granite, 8, 0.5);
      kit.prism(oct(e, n, r + 0.1), 6.9, 7.45, C.granite);
    }
    if (long) W.box(s - long / 2, s + long / 2, 0, 7.45, z - r, z + r, C.polished);
    // the capital: a rough block between two carved corners, under a moulded slab
    const w = r + long / 2, zf = z + r;
    W.box(s - w - 0.06, s + w + 0.06, 6.94, 7.42, z, zf + 0.02, C.granite);
    W.moulding(s - w - 0.24, s + w + 0.24, [[7.36, zf], [7.4, zf + 0.1], [7.46, zf + 0.16], [7.52, zf + 0.12], [7.58, zf + 0.2], [7.72, zf + 0.22], [7.72, z - r]], C.granite);
    fine(() => { pillow(s - w * 0.55, s + w * 0.55, 7.0, 7.34, zf + 0.02, 0.08, C.rock, s * 7 | 0);
      for (const k of [-1, 1]) { const [e, n] = W.point(s + k * (w - 0.04), 0, zf - 0.1); kit.lathe(e, n, [[0.15, 6.94], [0.19, 7.1], [0.27, 7.38]], C.granite, 9); wrap(e, n, 0.165, 6.94, 0.285, 7.38, 'acanthus', 4); } });
    void half;
  };
  /** One sheet of plate glass, clear, so the rooms of `rooms` show through it; phones get a dark pane. */
  const plateGlass = (wall, s0, s1, y0, y1, z) => { if (light) wall.rect(s0, s1, y0, y1, z, C.pane); else wall.opening({ s: (s0 + s1) / 2, w: s1 - s0, y: y0, h: y1 - y0, reveal: 0.002, sash: { type: 'plate', frame: C.iron, bar: 0.04 } }, C.iron, z); };
  /** A holland blind drawn part way behind the glass, at some of the windows. */
  const blind = (wall, a, b, y0, y1, z, k) => { const f = [0, 0.45, 0, 0.3, 0.7, 0, 0.38, 0.9, 0, 0.55][((k * 7) % 10 + 10) % 10]; if (f) wall.rect(a, b, y1 - (y1 - y0) * f, y1, z, C.blind); };
  /** The iron and glass bay that fills a street opening, ground floor and first floor. */
  const ironBay = (s, w, door) => {
    const cant = Math.min(0.85, w * 0.24), P = [[s - w / 2, -0.95], [s - w / 2 + cant, -0.16], [s + w / 2 - cant, -0.16], [s + w / 2, -0.95]].map(([a, z]) => W.point(a, 0, z).slice(0, 2));
    const B = kit.wall(P), t = B.at, n = w > 4.4 ? 2 : 1, L = B.length;
    if (light) { B.rect(0, L, 0.5, 8.06, -0.06, C.pane); B.rect(0, L, 0, 0.56, 0, C.iron); B.rect(0, L, 3.46, 4.48, 0, C.iron); for (const v of [0.05, t[1], t[2], L - 0.05]) B.rect(v - 0.05, v + 0.05, 0.5, 8.06, 0, C.iron); return; }
    const cell = (a, b, y0, y1, k = 0.075) => { B.box(a, a + k, y0, y1, -0.08, 0, C.iron); B.box(b - k, b, y0, y1, -0.08, 0, C.iron); B.rect(a, b, y0, y0 + k, 0, C.iron); B.rect(a, b, y1 - k, y1, 0, C.iron); };
    plateGlass(B, 0.03, L - 0.03, 2.5, 3.6, -0.06); plateGlass(B, 0.03, L - 0.03, 4.46, 8.06, -0.06);
    for (let i = 0; i < 3; i++) {
      const parts = i === 1 ? n : 1, q = (t[i + 1] - t[i]) / parts;
      for (let k = 0; k < parts; k++) {
        const a = t[i] + k * q, b = a + q, shut = i === 1 && door && k === 0;
        if (shut) { B.box(a, a + 0.1, 0, 2.5, -0.5, 0, C.iron); B.box(b - 0.1, b, 0, 2.5, -0.5, 0, C.iron); const h = (a + b) / 2; leafOf(B, a + 0.1, h - 0.008, -0.5, 2.44); leafOf(B, h + 0.008, b - 0.1, -0.5, 2.44); B.rect(a, b, 2.44, 2.5, -0.5, C.iron); }
        else { plateGlass(B, a + 0.03, b - 0.03, 0.56, 2.5, -0.06); B.rect(a, b, 0, 0.58, 0, C.iron); cell(a, b, 0.56, 2.5); fine(() => B.box(a + 0.14, b - 0.14, 0.12, 0.44, 0, 0.03, C.iron)); }
        cell(a, b, 2.5, 3.5); cell(a, b, 4.46, 6.95); cell(a, b, 6.95, 8.05);
        fine(() => { B.box(a + 0.16, b - 0.16, 3.92, 4.3, 0, 0.035, C.iron); blind(B, a + 0.05, b - 0.05, 4.5, 6.95, -0.13, Math.round(s * 3) + i + k); blind(B, a + 0.05, b - 0.05, 6.95, 8.05, -0.13, Math.round(s * 5) + i * 2 + k); });
      }
    }
    B.moulding(0, L, [[2.46, 0], [2.48, 0.05], [2.56, 0.05], [2.58, 0]], C.iron, { caps: false });
    B.moulding(0, L, [[3.44, 0], [3.5, 0.06], [3.68, 0.1], [3.76, 0.02], [4.38, 0.02], [4.42, 0.1], [4.5, 0.1], [4.5, 0]], C.iron, { caps: false });
    B.moulding(0, L, [[6.9, 0], [6.92, 0.07], [7.0, 0.07], [7.02, 0]], C.iron, { caps: false });
    for (const [y, m] of [[0.1, C.floor], [3.62, C.plaster], [4.0, C.floor], [8.05, C.plaster]]) kit.flat(P, y, m);
    fine(() => { for (const v of t) { const [e, m] = B.point(v, 0, 0); kit.bar([e, m, 0], [e, m, 8.05], 0.055, C.iron, 6); } });
  };
  /** The rooms seen through the street glass: bare offices and banks, 4.5 m deep. No picture shows one. */
  const rooms = (base, list) => {
    if (light) return;
    const d = -4.6;
    for (const [a, b, up] of list) {
      const l = base + a, r = base + b, levels = up ? [[5.0, 8.5]] : [[0.1, 3.62], [4.0, 8.5]];
      for (const [y0, y1] of levels) { W.rect(l, r, y0 + 0.95, y1, d, C.plaster); W.rect(l, r, y0, y0 + 0.95, d, C.dado); W.poly([[l, y0, -0.96], [r, y0, -0.96], [r, y0, d], [l, y0, d]], C.floor); W.poly([[l, y1, d], [r, y1, d], [r, y1, -0.96], [l, y1, -0.96]], C.plaster); }
      const n = Math.max(1, Math.round((r - l) / 9.4));
      for (let i = 0; i <= n; i++) for (const [y0, y1] of levels) { const s = l + (r - l) * i / n; W.box(s - 0.07, s + 0.07, y0, y1, d, -1.05, C.plaster); W.box(s - 0.09, s + 0.09, y0, y0 + 0.95, d, -1.05, C.dado); }
      if (!up) fine(() => { for (let i = 0; i < n * 2; i++) { const s = l + (r - l) * (i + 0.5) / (n * 2); W.box(s - 1.3, s + 1.3, 0.1, 1.15, -2.9, -2.3, C.oak); W.box(s - 1.36, s + 1.36, 1.15, 1.21, -2.96, -2.24, C.oak); W.box(s - 0.7, s + 0.7, 4.0, 4.78, -2.3, -1.5, C.oak); W.box(s - 1.1, s - 0.2, 4.0, 6.1, d, d + 0.05, C.oak); } });
    }
  };
  /** Granite over the columns: lintel stones, the sill course, and the cornice under the brick. */
  const entablature = (s0, s1, z, caps) => {
    W.moulding(s0, s1, [[8.56, z], [8.62, z + 0.1], [8.74, z + 0.12], [8.78, z + 0.24], [9.0, z + 0.3], [9.12, z + 0.3], [9.2, z], [9.2, z - 0.1]], C.granite, { caps });
  };
  const arcade = (base, list) => { // [s0, s1, openings] of stone over the openings
    for (const [a, b, ops] of list) {
      // behind the columns: the plain piers that close the wall between one iron bay and the next
      { const e = [a, ...[...ops].sort((p, q) => p[0] - q[0]).flatMap(([c, w]) => [c - w / 2 + 0.09, c + w / 2 - 0.09]), b]; for (let i = 0; i < e.length; i += 2) if (e[i + 1] > e[i]) W.rect(base + e[i], base + e[i + 1], 0, 8.64, -0.94, C.rock); if (light) W.rect(base + a, base + b, 0, 8.64, -0.98, C.pane); }
      W.face([[base + a, 7.7], [base + b, 7.7], [base + b, 8.64], [base + a, 8.64]], 0, C.rock, ops.map(([c, w]) => [[base + c - w / 2 + 0.25, 7.702], [base + c + w / 2 - 0.25, 7.702], [base + c + w / 2 - 0.25, 8.05], [base + c - w / 2 + 0.25, 8.05]]));
      ops.forEach(([c, w]) => { W.rect(base + c - w / 2 - 0.1, base + c + w / 2 + 0.1, 7.7, 8.64, -0.9, C.shade); W.poly([[base + c - w / 2 + 0.25, 8.05, -0.9], [base + c + w / 2 - 0.25, 8.05, -0.9], [base + c + w / 2 - 0.25, 8.05, 0], [base + c - w / 2 + 0.25, 8.05, 0]], C.rock); fine(() => { const l = base + c - w / 2 + 0.1, q = (w - 0.2) / 3; for (let i = 0; i < 3; i++) pillow(l + i * q, l + (i + 1) * q - 0.02, 8.08, 8.6, 0, 0.09, C.rock, i + c * 3 | 0); }); });
    }
  };
  const quoin = (s0, s1, flip) => { // a corner pier of rock-faced granite with its moulded cap
    W.box(s0, s1, 0, 0.52, -0.6, 0.3, C.rock);
    rust(s0, s1, 0.52, 6.25, 0.57); fine(() => { const n = 2; for (let i = 0; i < n; i++) pillow(s0 + (s1 - s0) * i / n, s0 + (s1 - s0) * (i + 1) / n, 0.02, 0.5, 0.3, 0.08, C.rock, i + 3); });
    W.moulding(s0, s1, [[6.2, 0.02], [6.26, 0.1], [6.42, 0.1], [6.46, 0.04], [6.88, 0.04], [6.92, 0.12], [7.02, 0.14], [7.06, 0.04], [7.5, 0.04], [7.55, 0.14], [7.7, 0.16], [7.74, 0]], C.granite, { caps: false });
    W.rect(s0, s1, 7.7, 8.64, 0, C.rock); fine(() => { pillow(s0 + 0.02, (s0 + s1) / 2 - 0.01, 7.76, 8.58, 0, 0.1, C.rock, 11); pillow((s0 + s1) / 2 + 0.01, s1 - 0.02, 7.76, 8.58, 0, 0.1, C.rock, 12); });
    // the pier's return into the building
    for (const s of [s0, s1]) W.poly([[s, 0, -0.95], [s, 0, 0.1], [s, 7.72, 0.05], [s, 7.72, -0.95]], C.rock);
    void flip;
  };
  /** An arched entrance: rock-faced voussoirs round a carved ring, in a rusticated wall. */
  const portal = (c, { half, r0, r1, spring, z, top, sill, lattice, jamb }) => {
    const n = light ? 10 : 32, foot = spring, circle = (r, k = n) => Array.from({ length: k + 1 }, (_, i) => { const a = Math.PI * i / k; return [c + r * Math.cos(a), spring + r * Math.sin(a)]; });
    const hole = [[c - r0, 0.002], [c + r0, 0.002], ...circle(r0)];
    W.face([[c - half, 0], [c + half, 0], [c + half, top], [c - half, top]], z, C.rock, [hole]);
    reveal(hole.slice(1).concat([hole[0]]).filter(Boolean), z, z - 1.0, C.granite);
    const rc = jamb ? r0 + 0.68 : r0 + 0.32;
    const edge = (y, side) => { if (y < foot - (jamb ? 0 : 0.95)) return c + side * (rc + 0.03); if (y < foot) return c + side * r1; const d = y - spring; return d < r1 ? c + side * Math.sqrt(r1 * r1 - d * d) : null; };
    const inner = (y) => lattice && y > spring + 0.55 ? lattice : 0;
    for (const side of [-1, 1]) {
      const lim = (y) => { const e = edge(y, side) ?? c; const l = inner(y); return l ? c + side * Math.max(l, Math.abs(e - c)) : e; };
      const a = side < 0 ? c - half + 0.55 : c, b = side < 0 ? c : c + half - 0.55;
      rust(a, b, 0.62, top, 0.57, { z, batter: 0.06, blocks: 1.45, edge: (y, q) => (q === -side ? (y > spring + r1 && !inner(y) ? null : lim(y)) : null) });
      // plinth, rounded corner shaft with its carved cap
      const p = [c + side * (r0 + 0.05), c + side * half].sort((x, y) => x - y);
      W.moulding(p[0], p[1], [[0, z + 0.26], [0.42, z + 0.26], [0.43, z + 0.31], [0.5, z + 0.31], [0.62, z + 0.12], [0.64, z]], C.granite); fine(() => { const q = (p[1] - p[0]) / 2; for (const i of [0, 1]) pillow(p[0] + i * q + 0.01, p[0] + (i + 1) * q - 0.01, 0.01, 0.42, z + 0.26, 0.05, C.rock, i + Math.round(c)); });
      const [e, m] = W.point(c + side * (half - 0.3), 0, z - 0.28);
      kit.lathe(e, m, [[0.5, 0], [0.5, 0.4], [0.36, 0.6], [0.34, 0.7], [0.34, top - 1.55], [0.4, top - 1.5], [0.4, top - 1.42], [0.35, top - 1.38], [0.36, top - 0.9], [0.5, top - 0.35]], C.granite, light ? 8 : 16);
      W.moulding(c + side * (half - 0.3) - 0.5, c + side * (half - 0.3) + 0.5, [[top - 0.36, z], [top - 0.3, z + 0.16], [top - 0.1, z + 0.22], [top, z + 0.22], [top, z]], C.granite);
      wrap(e, m, 0.375, top - 0.9, 0.52, top - 0.36, 'acanthus', 6);
      if (jamb) fine(() => { const l = c + side * (r0 + 0.34), w = 0.6; W.box(l - w / 2, l + w / 2, 0.64, spring - 0.6, z, z + 0.05, C.granite); 
        // three carved stones, a scrolled one over two bossed ones in strapwork, and leaves under the springing
        const y0 = 0.64, n = (spring - 0.6 - y0) / 3; for (const k of [0, 1, 2]) deck(l - 0.3, l + 0.3, y0 + k * n + 0.004, y0 + (k + 1) * n - 0.004, z + 0.055, `jamb${k}`);
        W.box(l - 0.32, l + 0.32, spring - 0.58, spring - 0.02, z, z + 0.13, C.granite); deck(l - 0.31, l + 0.31, spring - 0.57, spring - 0.03, z + 0.134, 'leafy'); });
    }
    const ringOf = (ra, rb, count, f) => { for (let i = 0; i < count; i++) f(Math.PI * i / count, Math.PI * (i + 1) / count, i, ra, rb); };
    const at = (a, r, q) => [c + r * Math.cos(a), spring + r * Math.sin(a), q];
    ringOf(rc, r1, light ? 9 : 17, (a, b, i) => { const g = light ? 0 : 0.008, d = light ? 0 : 0.1, A = a + g, B = b - g, h = z + 0.11, o = [at(A, rc, h), at(A, r1, h), at(B, r1, h), at(B, rc, h)], k = (b - a) * 0.06, q = [at(a + k, rc + 0.05, h + d), at(a + k, r1 - 0.05, h + d * 1.2), at(b - k, r1 - 0.05, h + d * 0.85), at(b - k, rc + 0.05, h + d * 1.1)]; if (light) W.poly(o, C.rock); else W.poly(q, C.rocks[(i * 5 + 2) % 6]); if (!light) for (let e = 0; e < 4; e++) { const f = (e + 1) % 4; W.poly([o[e], o[f], q[f], q[e]], C.rocks[(i * 5 + 2) % 6]); } W.poly([at(a, r1, z), at(b, r1, z), at(b, r1, h), at(a, r1, h)].reverse(), C.shade); });
    fine(() => { for (let i = 1; i < 17; i += 2) { const a = Math.PI * (i + 0.12) / 17, b = Math.PI * (i + 0.88) / 17, h = z + 0.135; W.poly([at(a, rc + 0.02, h), at(a, rc + 0.17, h + 0.06), at(b, rc + 0.17, h + 0.06), at(b, rc + 0.02, h)], C.rocks[2]); } });
    if (!jamb) for (const k of [-1, 1]) for (const j of [0, 1]) { const x = [c + k * (rc + 0.03), c + k * (r1 - 0.01)].sort((p, q) => p - q); pillow(x[0], x[1], spring - 0.475 * (j + 1) + 0.012, spring - 0.475 * j - 0.012, z + 0.1, 0.1, C.rock, 9 + k + j * 3); }
    // the carved inner ring: hearts and ovals by turns on LaSalle, discs with a lozenge on Adams
    const tiles = light ? 9 : jamb ? 25 : 19, mid = (r0 + rc) / 2, wide = rc - r0;
    ringOf(r0, rc, tiles, (a, b, i, ra, rb) => { W.poly([at(a, ra, z + 0.05), at(a, rb, z + 0.05), at(b, rb, z + 0.05), at(b, ra, z + 0.05)], C.granite); if (!i || light) return; W.poly([at(a - 0.003, ra, z + 0.054), at(a - 0.003, rb, z + 0.054), at(a + 0.003, rb, z + 0.054), at(a + 0.003, ra, z + 0.054)], C.joint); });
    fine(() => { const g = 0.005; for (let i = 0; i < tiles; i++) { const a = Math.PI * i / tiles + g, b = Math.PI * (i + 1) / tiles - g, m = z + 0.056, P = (t, q) => W.point(...at(t, q, m)), uv = A[jamb ? (i % 2 ? 'oval' : 'heart') : 'medal'];
      if (uv) { const h = (a + b) / 2, u = (uv[0] + uv[2]) / 2; kit.figured([P(b, r0 + 0.01), P(h, r0 + 0.01), P(h, rc - 0.01), P(b, rc - 0.01)], [uv[0], uv[1], u, uv[3]]); kit.figured([P(h, r0 + 0.01), P(a, r0 + 0.01), P(a, rc - 0.01), P(h, rc - 0.01)], [u, uv[1], uv[2], uv[3]]); } } });
    if (!jamb) for (const k of [-1, 1]) { // the discs run two below the springing and end on a carved leaf
      const s = c + k * (r0 + rc) / 2; W.rect(s - wide / 2, s + wide / 2, spring - 0.95, spring, z + 0.05, C.granite); W.rect(Math.min(c + k * r0, c + k * (rc + 0.05)), Math.max(c + k * r0, c + k * (rc + 0.05)), 0.62, spring - 0.93, z + 0.05, C.granite);
      fine(() => { for (const y of [spring - 0.32, spring - 0.64]) W.figure(s - wide / 2, s + wide / 2, y, y + 0.31, z + 0.056, A.medal ?? [0, 0, 1, 1]); W.figure(s - wide / 2, s + wide / 2, spring - 0.95, spring - 0.65, z + 0.056, A.acanthus ?? [0, 0, 1, 1]); });
    }
    if (lattice) { // the pierced screen carved over the haunches: pale tiles, dark piercings
      const n2 = light ? 8 : 24, out = [[c + lattice, spring + 0.62], [c + lattice, top - 0.02], [c - lattice, top - 0.02], [c - lattice, spring + 0.62]], R = r1 + 0.03, a0 = Math.asin((0.62) / R);
      for (let i = 0; i <= n2; i++) { const a = Math.PI - a0 - (Math.PI - 2 * a0) * i / n2; out.push([c + R * Math.cos(a), spring + R * Math.sin(a)]); }
      W.face(out, z + 0.02, C.granite);
      fine(() => { const H = 0.58, n = Math.round(2 * lattice / 0.41), p = 2 * lattice / n, uv = A.screen; if (uv) for (let y = top - 0.03; y > spring + 0.62; y -= H) for (let i = 0; i < n; i++) { const s = c - lattice + i * p, y0 = Math.max(y - H, spring + 0.62), far = Math.max(Math.abs(s - c), Math.abs(s + p - c)); if (Math.hypot(far, y - spring) < r1) continue; W.figure(s, s + p, y0, y, z + 0.024, [uv[0], uv[3] - (uv[3] - uv[1]) * (y - y0) / H, uv[2], uv[3]]); } });
    }
    void sill;
  };
  /** Oak doors under a glazed arch, `z` in. `open` names the pair that stands open. */
  const doors = (c, r0, spring, z, n, w, open) => {
    const head = 2.26, n2 = light ? 10 : 32, arch = Array.from({ length: n2 + 1 }, (_, i) => { const a = Math.PI * i / n2, q = r0 + 0.04; return [c + q * Math.cos(a), spring + q * Math.sin(a)]; });
    W.face([[c - r0, head + 0.3], [c + r0, head + 0.3], ...arch.filter((p) => p[1] > head + 0.31)], z, C.pane);
    for (const k of [-1, 1]) { const a = c + k * (w / 2 + (r0 - w / 2) * 0.5); void a; }
    W.box(c - r0, c + r0, head, head + 0.3, z - 0.08, z + 0.1, C.oak, { back: true }); fine(() => { W.moulding(c - r0, c + r0, [[head + 0.24, z + 0.1], [head + 0.28, z + 0.17], [head + 0.34, z + 0.17], [head + 0.34, z]], C.oak); lace(c - r0 + 0.1, c + r0 - 0.1, head + 0.08, head + 0.2, z + 0.104, C.oakDark, 0.12); });
    for (let i = 0; i <= n; i++) { const s = c - w / 2 + w * i / n, up = topAt(arch, s); W.box(s - 0.06, s + 0.06, 0, head + 0.3, z - 0.07, z + 0.12, C.oak, { back: true }); W.box(s - 0.03, s + 0.03, head + 0.3, up, z, z + 0.05, C.oakDark); fine(() => { const [e, m] = W.point(s, 0, z + 0.13); kit.lathe(e, m, [[0.05, 0], [0.055, 0.15], [0.045, 0.2], [0.045, 1.1], [0.06, 1.14], [0.045, 1.2], [0.045, 1.9], [0.06, 1.96], [0.05, 2.5], [0.06, 2.62], [0, 2.7]], C.oak, 7); }); }
    for (const k of [-1, 1]) { const a = c + k * (w / 2 + 0.05), b = c + k * r0, l = Math.min(a, b), r = Math.max(a, b); W.rect(l, r, 0, head, z, C.oak); fine(() => { // a pierced grille below, carved leaves above
      W.box(l, r, 1.14, 1.22, z, z + 0.06, C.oak); W.rect(l + 0.07, r - 0.07, 0.24, 1.04, z + 0.006, C.oakDark); const m = Math.max(3, Math.round((r - l - 0.14) / 0.09)), q = (r - l - 0.14) / m; for (let i = 0; i <= m; i++) W.rect(l + 0.07 + i * q - 0.012, l + 0.07 + i * q + 0.012, 0.24, 1.04, z + 0.016, C.oak); for (let j = 0; j <= 9; j++) W.rect(l + 0.07, r - 0.07, 0.24 + j * 0.089 - 0.012, 0.24 + j * 0.089 + 0.012, z + 0.02, C.oak);
      lace(l + 0.07, r - 0.07, 1.3, 2.16, z + 0.01, C.oakDark, 0.14); }); }
    for (let i = 0; i < n; i++) {
      const l = c - w / 2 + w * i / n + 0.06, r = c - w / 2 + w * (i + 1) / n - 0.06, mid = (l + r) / 2;
      if (i === open) { for (const [s, k] of [[l + 0.03, 1], [r - 0.03, -1]]) { const A = W.point(s, 0, z), B = W.point(s, 0, z - (r - l) / 2), leaf = kit.wall(k > 0 ? [A.slice(0, 2), B.slice(0, 2)] : [B.slice(0, 2), A.slice(0, 2)]); leafOf(leaf, 0, leaf.length, 0, head); } continue; }
      leafOf(W, l, mid - 0.005, z, head); leafOf(W, mid + 0.005, r, z, head);
    }
  };
  /** One leaf of a door: dark glass over one wide panel and four square ones. */
  const leafOf = (wall, l, r, z = 0, h = 2.44) => {
    wall.rect(l, r, 0.02, h, z, C.oak); wall.rect(l + 0.13, r - 0.11, 1.14, h - 0.14, z + 0.012, C.pane);
    fine(() => {
      wall.box(l + 0.1, r - 0.08, 1.08, 1.13, z, z + 0.03, C.oak);
      const w = (r - l - 0.33) / 2, box = (a, b, y0, y1) => { wall.rect(a, b, y0, y1, z + 0.006, C.oakDark); wall.box(a + 0.03, b - 0.03, y0 + 0.03, y1 - 0.03, z, z + 0.022, C.oak); };
      box(l + 0.13, r - 0.11, 0.84, 1.03); for (const y of [0.14, 0.49]) for (const k of [0, 1]) box(l + 0.13 + k * (w + 0.09), l + 0.13 + k * (w + 0.09) + w, y, y + 0.29);
    });
  };
  /** The carved cornice over an entrance: a roll of leaves and a band of eyes. */
  const eyes = (c, half, z) => {
    W.moulding(c - half, c + half, [[8.02, z], [8.08, z + 0.12], [8.3, z + 0.22], [8.44, z + 0.22], [8.47, z + 0.14], [8.58, z + 0.16], [8.62, z + 0.3], [8.95, z + 0.42], [9.0, z + 0.48], [9.18, z + 0.48], [9.2, z]], C.granite);
    slope(c - half, c + half, [8.62, z + 0.305], [8.95, z + 0.425], 'eye', { pitch: 0.585 });
    slope(c - half, c + half, [8.08, z + 0.124], [8.3, z + 0.224], 'tongue', { pitch: 0.31, v: [0, 0.62] }); slope(c - half, c + half, [8.3, z + 0.224], [8.44, z + 0.224], 'tongue', { pitch: 0.31, v: [0.62, 1] });
  };

  // ================================================================ LaSalle Street
  const gap = [PAV.c - PAV.half, PAV.c + PAV.half];
  front(S.west, LA, LASALLE, [gap]);
  string(0, gap[0], 0, false); string(gap[1], W.length, 0, false);
  for (const [a, b] of [[0, gap[0] - 0.2], [gap[1] + 0.2, LA], [S.south, S.east], [S.east, S.north], [S.north, W.length]]) { parapet(a, b, false); frieze(a, b, 0, false); }
  // granite: corner piers, polished columns, iron bays
  entablature(0, gap[0], 0, false); entablature(gap[1], W.length, 0, false);
  {
    const half = PAV.half, op = [[3.9, 3.7], [8.58, 3.7], [13.22, 3.7], [17.8, 3.7]];
    quoin(0, 1.62); quoin(LA - 1.62, LA);
    const right = op.map(([c, w]) => [2 * PAV.c - c, w]).reverse();
    arcade(0, [[1.62, PAV.c - half, op], [PAV.c + half, LA - 1.62, right]]);
    for (const s of [6.25, 10.9, 15.55]) { column(s, 0.5); column(2 * PAV.c - s, 0.5); }
    for (const s of [1.85, 19.95]) { column(s, 0.32); column(2 * PAV.c - s, 0.32); }
    op.forEach(([c, w], i) => ironBay(c, w - 0.15, i === 0)); right.forEach(([c, w], i) => ironBay(c, w - 0.15, i === 0 || i === 3));
    rooms(0, [[4.6, 21.6], [32.8, LA - 4.6]]);
  }
  // the entrance
  portal(PAV.c, { half: PAV.half, r0: 2.9, r1: 4.5, spring: 2.95, z: PAV.z, top: 7.65, lattice: 4.55, jamb: true });
  W.rect(gap[0], gap[1], 7.6, 9.15, PAV.z, C.rock); fine(() => row(gap[0], gap[1], 1.05, (s, p, i) => { pillow(s - p / 2 + 0.01, s + p / 2 - 0.01, 7.68, 8.1, PAV.z, 0.07, C.rock, i); if (s < PAV.c - 4.6 || s > PAV.c + 4.6) pillow(s - p / 2 + 0.01, s + p / 2 - 0.01, 8.12, 8.6, PAV.z, 0.07, C.rock, i + 4); }));
  entablature(gap[0], gap[1], PAV.z, true); eyes(PAV.c, 4.28, PAV.z);
  for (const s of gap) for (const [y0, y1, m] of [[0, 9.15, C.rock], [9.15, 29.4, C.brick]]) W.poly([[s, y0, -0.96], [s, y0, PAV.z], [s, y1, PAV.z], [s, y1, y0 ? -0.1 : -0.96]], m);
  doors(PAV.c, 2.9, 2.95, PAV.z - 2.2, 3, 4.5, 1);
  { const z = PAV.z - 1.0, hole = [[PAV.c - 2.9, 0], [PAV.c - 2.9, 2.95], ...Array.from({ length: 33 }, (_, i) => { const a = Math.PI * (1 - i / 32); return [PAV.c + 2.9 * Math.cos(a), 2.95 + 2.9 * Math.sin(a)]; }), [PAV.c + 2.9, 0]]; for (let i = 0; i < hole.length - 1; i++) { const a = hole[i], b = hole[i + 1]; W.poly([[...a, z], [...b, z], [...b, z - 1.25], [...a, z - 1.25]], C.granite); } }
  fine(() => { for (const k of [-1, 1]) { const s = PAV.c + k * (PAV.half - 0.32); carvedEnd(s, k); } });

  /** The carved block that ends the cornice over the entrance: curled leaves, kept general. */
  function carvedEnd(s, k) {
    W.moulding(s - 0.3, s + 0.3, [[8.3, PAV.z], [8.36, PAV.z + 0.12], [8.6, PAV.z + 0.3], [8.8, PAV.z + 0.52], [9.1, PAV.z + 0.56], [9.22, PAV.z + 0.42], [9.24, PAV.z]], C.granite);
    slope(s - 0.3, s + 0.3, [8.36, PAV.z + 0.124], [8.6, PAV.z + 0.304], 'leafy', { v: [0, 0.5] });
    for (const q of [-0.3, 0.3]) W.poly([[s + q, 8.3, PAV.z], [s + q, 8.36, PAV.z + 0.12], [s + q, 8.8, PAV.z + 0.52], [s + q, 9.22, PAV.z + 0.42], [s + q, 9.22, PAV.z]], C.granite);
    // a beast crouched on the block, its paws over the edge
    const ball = (a, y, d, r, h) => { const [e, n] = W.point(s + a, 0, PAV.z + d); kit.lathe(e, n, [[0, y - h], [r * 0.72, y - h * 0.7], [r, y], [r * 0.72, y + h * 0.7], [0, y + h]], C.granite, 9); };
    ball(0, 8.98, 0.5, 0.17, 0.19); ball(0, 9.1, 0.64, 0.11, 0.11); ball(0, 9.05, 0.74, 0.06, 0.06); for (const a of [-1, 1]) { ball(a * 0.17, 8.9, 0.5, 0.1, 0.2); ball(a * 0.15, 8.68, 0.58, 0.06, 0.07);  for (const q of [-0.035, 0, 0.035]) ball(a * 0.15 + q, 8.6, 0.6, 0.018, 0.07); }
    void k;
  }

  // brick piers of the centre, third storey to the balcony
  const bow = { half: 3.62, rise: 0.72 };
  for (const k of [-1, 1]) { const a = [PAV.c + k * bow.half, PAV.c + k * PAV.half].sort((x, y) => x - y); W.rect(a[0], a[1], 9.15, 28.7, PAV.z, C.brick); deck(a[0], a[1], 9.2, 16.72, PAV.z + 0.004, 'brick'); deck(a[0], a[1], 17.5, 28.62, PAV.z + 0.004, 'brick'); const s = PAV.c + k * bow.half; W.poly(k < 0 ? [[s, 9.15, PAV.z], [s, 9.15, -0.3], [s, 28.7, -0.3], [s, 28.7, PAV.z]] : [[s, 9.15, -0.3], [s, 9.15, PAV.z], [s, 28.7, PAV.z], [s, 28.7, -0.3]], C.brick); }
  string(gap[0], PAV.c - bow.half, PAV.z, true, false); string(PAV.c + bow.half, gap[1], PAV.z, true, false);
  { // the bowed bay: four lights, five storeys
    const R = (bow.half ** 2 + bow.rise ** 2) / (2 * bow.rise), at = (s, z0 = 0) => W.point(PAV.c + s, 0, z0 + Math.sqrt(R * R - s * s) - (R - bow.rise)).slice(0, 2);
    const P = [-1, -0.5, 0, 0.5, 1].map((t) => at(t * bow.half)), B = kit.wall(P), t = B.at, rows = [[9.3, 11.85, 0], [13.12, 15.95, 1], [17.6, 20.1, 0], [21.55, 24.0, 0], [25.25, 28.35, 1]];
    let low = 9.15;
    rows.forEach(([y0, y1, arched], i) => {
      const next = rows[i + 1]?.[0] ?? 28.75, ops = t.slice(0, 4).map((a, k) => ({ s: (a + t[k + 1]) / 2, w: t[k + 1] - a - 0.32, y: y0, h: y1 - y0, head: arched ? 'seg' : 'flat', rise: 0.42, steps: 8, reveal: 0.22, sash: { type: 'none' } }));
      if (light) { B.rect(0, B.length, low, y1 + 0.12, 0, C.tc); ops.forEach((o) => sash(B, o.s - o.w / 2, o.s + o.w / 2, y0, y1 - 0.1, 0.03)); } else B.skin({ y0: low, y1: y1 + 0.12 }, C.tc, ops, { z: 0 });
      if (!light) ops.forEach((o) => { const top = arched ? o.h - 0.42 : o.h; sash(B, o.s - o.w / 2, o.s + o.w / 2, y0, y0 + top + (arched ? 0 : 0.02), -0.218); if (arched) { B.face(outline({ ...o, steps: 8 }).filter((p) => p[1] >= y0 + top - 1e-6), -0.2, C.dim); B.box(o.s - o.w / 2, o.s + o.w / 2, y0 + top - 0.05, y0 + top + 0.04, -0.2, -0.13, C.frame); } fine(() => { if (arched) B.hood(o, { m: C.tc, w: 0.14, out: 0.05 }); }); });
      low = y1 + 0.12;
      fine(() => { for (let k = 0; k < 5; k++) { const [e, n] = B.point(t[k], 0, 0.02); kit.lathe(e, n, [[0.19, y0 - 0.1], [0.19, y0 + 0.12], [0.1, y0 + 0.42], [0.11, y1 - 0.5], [0.17, y1 - 0.3], [0.19, y1 - 0.1]], C.tc, 8); } });
      if (i === 4) { B.rect(0, B.length, low, 28.9, 0, C.tc); return; }
      if (i === 1) { B.rect(0, B.length, low, 16.75, 0, C.tc); B.moulding(0, B.length, [[16.72, 0], [16.78, 0.1], [16.92, 0.12], [16.94, 0.05], [17.24, 0.05], [17.27, 0.17], [17.4, 0.2], [17.5, 0.04], [17.5, 0]], C.tc, { caps: false }); deck(0, B.length, 16.95, 17.235, 0.055, 'run', B); low = 17.45; return; }
      B.rect(0, B.length, low, next, 0.02, C.tc);
      deck(0, B.length, low + 0.3, next - 0.26, 0.026, 'diaper', B);
      // rolls above and below each panel run on into the piers and end in scrolls
      for (const y of [low + 0.2, next - 0.16]) {
        for (let k = 0; k < 4; k++) kit.bar([...at((k - 2) * bow.half / 2, 0.1), y], [...at((k - 1) * bow.half / 2, 0.1), y], 0.085, C.tc, light ? 4 : 6);
        for (const k of [-1, 1]) { const s = PAV.c + k * (bow.half + 0.02); const A = W.point(s, y, PAV.z + 0.04), E = W.point(s + k * 0.95, y, PAV.z + 0.06); kit.bar(A, E, 0.085, C.tc, light ? 4 : 6); W.box(s + k * 0.95 - 0.17, s + k * 0.95 + 0.17, y - 0.2, y + 0.2, PAV.z, PAV.z + 0.16, C.tc); fine(() => disc(s + k * 0.95, y, 0.15, PAV.z + 0.16, 0.08, C.tc, 8)); }
      }
      low = next;
    });
  }
  balcony(PAV.c, 5.05, PAV.z, 1.05, [-1.8, 0, 1.8]);
  /** The bowed balcony over a bay: corbels, a moulded soffit and a pierced front. */
  function balcony(c, half, z, rise, corbels) {
    const R = (half ** 2 + rise ** 2) / (2 * rise), n = light ? 4 : 12, at = (s, q = 0) => W.point(c + s, 0, z + q + Math.sqrt(R * R - s * s) - (R - rise)).slice(0, 2);
    const line = Array.from({ length: n + 1 }, (_, i) => -half + 2 * half * i / n), B = kit.wall(line.map((s) => at(s))), I = kit.wall(line.map((s) => at(s, -0.3)).reverse());
    B.moulding(0, B.length, [[28.5, -0.35], [28.58, 0], [28.66, 0.08], [28.82, 0.1], [28.86, 0.02], [29.14, 0.02], [29.18, 0.15], [29.3, 0.17], [29.38, 0.02], [30.22, 0.02], [30.26, 0.1], [30.42, 0.1], [30.42, -0.3]], C.tc);
    I.rect(0, I.length, 29.38, 30.42, 0, C.tc);
    fine(() => { deck(0, B.length, 29.39, 30.21, 0.03, 'rosette', B); deck(0, B.length, 28.87, 29.13, 0.03, 'run', B); });
    const edge = line.map((s) => at(s)), back = [W.point(c + half, 0, z - 0.4).slice(0, 2), W.point(c - half, 0, z - 0.4).slice(0, 2)];
    kit.flat([...edge, ...back], 29.4, C.tc); kit.flat([...edge, ...back], 28.52, C.tcDark, { down: true });
    corbels.forEach((s) => { const q = Math.sqrt(R * R - s * s) - (R - rise); W.moulding(c + s - 0.16, c + s + 0.16, [[27.2, z + q * 0.25], [27.5, z + q * 0.55], [28.0, z + q * 0.6], [28.3, z + q * 0.95], [28.55, z + q]], C.tc); });
  }
  // centre, eighth storey to the attic: one tall framed opening between two round shafts
  {
    const c = PAV.c, z = PAV.z, l = gap[0], r = gap[1], op = basket(c, 6.9, 29.44, 38.1, 39.72), ow = [[c - 4.2, 29.41], [c + 4.2, 29.41], [c + 4.2, 40.3], [c - 4.2, 40.3]];
    W.face([[l, 29.38], [r, 29.38], [r, 40.5], [l, 40.5]], z, C.brick, [ow]);
    for (const s of gap) W.poly([[s, 29.38, -0.1], [s, 29.38, z], [s, 51.2, z], [s, 51.2, -0.5]], C.brick);
    const inset = (q) => ow.map(([s, y]) => [s + Math.sign(c - s) * q, y > 35 ? y - q : y]), flat = (a, b, d, m) => { const o = inset(a), i = inset(b); for (const [p, q] of [[0, 3], [3, 2], [2, 1]]) W.poly(p === 0 ? [[...o[0], d], [...i[0], d], [...i[3], d], [...o[3], d]] : p === 3 ? [[...i[3], d], [...i[2], d], [...o[2], d], [...o[3], d]] : [[...i[1], d], [...o[1], d], [...o[2], d], [...i[2], d]], m); };
    reveal(ow, z, z - 0.06, C.tc); if (!light) { flat(0, 0.46, z - 0.06, C.tc); reveal(inset(0.46), z - 0.06, z - 0.24, C.tc); }
    const zi = light ? z - 0.08 : z - 0.24;
    W.face(ow, zi, C.tc, [op]); reveal(op, zi, z - 0.62, C.tc);
    fine(() => { // the flat border of waves, and leaves in the spandrels of the flattened arch
      for (const k of [-1, 1]) { const uv = A.waves, [p, q] = [c + k * 3.97 - 0.19, c + k * 3.97 + 0.19]; if (uv) for (let y = 29.45, n = 40, d = (39.86 - 29.45) / n, i = 0; i < n; i++) { const v = [W.point(p, y + i * d, z - 0.055), W.point(q, y + i * d, z - 0.055), W.point(q, y + (i + 1) * d, z - 0.055), W.point(p, y + (i + 1) * d, z - 0.055)]; kit.figured([v[1], v[2], v[3], v[0]], uv); } } deck(c - 4.16, c + 4.16, 39.87, 40.25, z - 0.055, 'waves');
      const uv = A.spandrel, rise = (s) => { const q = Math.min(1, Math.abs(s) / 3.45); return q > 0.999 ? 37.85 : 38.1 + 1.62 * (1 - q ** (2 / 0.84)) ** 0.42; };
      if (uv) for (const k of [-1, 1]) for (let i = 0; i < 30; i++) { const f = (j) => (j > 29 ? 3.72 : 3.45 * (1 - (1 - j / 29) ** 1.7)), [p, q] = [f(i), f(i + 1)], U = (v) => uv[0] + (uv[2] - uv[0]) * v / 3.72, V = (y) => uv[1] + (uv[3] - uv[1]) * (y - 37.83) / 2, [a, b] = k > 0 ? [p, q] : [-q, -p], lo = Math.max(rise(a), rise(b)); if (lo < 39.8) kit.figured([W.point(c + a, rise(a) + 0.02, zi + 0.005), W.point(c + b, rise(b) + 0.02, zi + 0.005), W.point(c + b, 39.83, zi + 0.005), W.point(c + a, 39.83, zi + 0.005)], [U(Math.abs(a)), V(lo), U(Math.abs(b)), uv[3]]); }
    });
    const g = { ...GROUPS[2], ring: op, rise: 1.62 }; inside({ s: c, w: 6.9, n: 4, z: z - 0.14 }, g);
    frieze(l, r, z + 0.1, true);
    atticWall(l, r, 42.05, 45.75, [-2.98, -1, 1, 2.98].map((q) => ({ s: c + q, y: ROW[11][0], w: 1.46, h: ROW[11][1] - ROW[11][0] })), z);
    W.moulding(c - 5.35, c + 5.35, [[45.6, z], [45.64, z + 0.1], [45.78, z + 0.12], [45.82, z + 0.24], [45.95, z + 0.26], [46.0, z]], C.tc); fine(() => row(c - 5.3, c + 5.3, 0.27, (s) => W.box(s - 0.07, s + 0.07, 45.52, 45.66, z, z + 0.12, C.tc)));
    W.rect(l, r, 45.7, 49.6, z, C.brick); deck(l, r, 46.0, 49.1, z + 0.004, 'brick'); for (const k of [-1, 1]) { const [p, q] = [c + k * 4.2, c + k * PAV.half].sort((x, y) => x - y); deck(p, q, 29.4, 40.42, z + 0.004, 'brick'); }
    W.moulding(l, r, [[49.1, z], [49.14, z + 0.06], [49.24, z + 0.06], [49.26, z + 0.02], [49.78, z + 0.02], [49.84, z + 0.2], [50.0, z + 0.3], [50.1, z + 0.3], [50.18, z + 0.18], [51.2, z + 0.2], [51.2, -0.5]], C.tc);
    fine(() => row(c - 5.14, c + 5.14, 0.79, (s, p) => cup((a, b, o) => W.point(s + a * p / 2, 50.02 + b * 1.18, z + 0.16 + o))));
    if (light) W.rect(l, r, 50.1, 51.3, z + 0.3, C.tc);
    W.rect(l, r, 47.0, 51.2, -0.5, C.common);
    // the carved gable: scrolls climbing to the mast
    // the carved gable: stems traced from the plate of July 1888 (right half; the left is its mirror), plate units
    const G = (k) => (x, y) => [c + k * (x + 8) / 355, 45.83 + (1480 - y) / 372];
    const steps = [[835, 300, 490], [872, 490, 712], [946, 712, 802], [1103, 802, 905], [1300, 905, 1035], [1526, 1035, 1155], [1600, 1155, 1480]];
    const STEMS = [
      [[265, 205, 40], [300, 225, 52], [262, 262, 60], [205, 225, 70], [225, 140, 72], [315, 150, 62], [335, 235, 34]],
      [[205, 230, 76], [215, 350, 92], [265, 450, 96], [400, 560, 88], [560, 640, 80], [740, 745, 82], [900, 840, 84], [1090, 955, 84], [1300, 1085, 84], [1480, 1165, 88], [1575, 1260, 84], [1575, 1380, 84], [1480, 1440, 76], [1410, 1385, 70], [1420, 1280, 58], [1490, 1255, 50], [1530, 1330, 46], [1480, 1360, 50]],
      [[150, 1385, 36], [175, 1410, 46], [110, 1420, 54], [95, 1350, 52], [160, 1290, 66], [230, 1130, 90], [330, 970, 112], [410, 880, 98], [450, 760, 52], [435, 640, 44], [330, 560, 44], [210, 500, 50], [150, 470, 42], [185, 435, 36], [200, 465, 34]],
      [[230, 585, 50], [150, 640, 84], [160, 740, 96], [235, 830, 74], [265, 890, 52], [240, 945, 40], [185, 950, 32], [175, 912, 34]], [[240, 570, 50], [290, 640, 74], [270, 720, 54], [225, 770, 40]],
      [[340, 975, 96], [470, 890, 76], [590, 800, 66], [640, 760, 46]], [[575, 965, 62], [620, 870, 66], [645, 780, 56], [600, 712, 42], [530, 712, 32], [500, 755, 28], [530, 768, 34]],
      [[560, 975, 46], [620, 885, 52], [710, 850, 48], [775, 900, 44], [765, 965, 36], [725, 985, 28], [715, 955, 34]],
      [[310, 1100, 50], [345, 1030, 50], [440, 980, 48], [560, 980, 46], [650, 1025, 46], [760, 980, 74], [880, 975, 84], [975, 940, 62], [985, 880, 42], [945, 850, 32], [935, 880, 32]],
      [[700, 1085, 40], [665, 1050, 48], [615, 1110, 50], [650, 1185, 30]], [[690, 1045, 46], [780, 1060, 72], [818, 1150, 78], [750, 1240, 76], [665, 1300, 62], [680, 1385, 46], [735, 1415, 36], [748, 1370, 38]],
      [[835, 1040, 50], [850, 1130, 44], [815, 1230, 44], [720, 1290, 40]],
      [[295, 1372, 36], [250, 1400, 34], [228, 1330, 48], [300, 1275, 62], [420, 1320, 72], [550, 1395, 68], [700, 1440, 62], [840, 1420, 56], [950, 1340, 46], [1025, 1260, 36], [1075, 1205, 36]],
      [[475, 1200, 44], [510, 1235, 40], [542, 1165, 50], [490, 1105, 60], [400, 1120, 76], [355, 1190, 80], [385, 1270, 76], [470, 1340, 50]],
      [[775, 1240, 54], [870, 1345, 64], [980, 1425, 62], [1090, 1448, 56], [1200, 1395, 60], [1300, 1335, 62], [1375, 1345, 52], [1385, 1410, 42], [1335, 1440, 34], [1325, 1410, 34]],
      [[970, 1235, 36], [925, 1235, 44], [900, 1130, 72], [885, 1010, 84]], [[960, 1000, 40], [990, 1090, 40], [985, 1170, 38]],
      [[1122, 1018, 36], [1155, 1005, 34], [1120, 975, 44], [1045, 1030, 70], [1060, 1120, 96], [1160, 1180, 92], [1228, 1260, 76], [1210, 1350, 56]], [[1075, 1200, 42], [1060, 1260, 72], [1075, 1335, 66], [1105, 1395, 48], [1085, 1440, 36], [1058, 1430, 36]],
      [[1312, 1172, 42], [1270, 1180, 36], [1300, 1120, 44], [1375, 1145, 56], [1380, 1230, 60], [1300, 1300, 56], [1230, 1350, 50]],
      [[382, 350, 40], [350, 365, 38], [365, 415, 42], [450, 420, 36]], [[430, 540, 38], [440, 565, 34], [392, 545, 48], [400, 480, 54], [480, 430, 40]],
      [[532, 335, 38], [492, 330, 36], [490, 410, 62], [560, 465, 66], [640, 440, 60], [712, 490, 62], [700, 560, 48], [660, 585, 30]], [[555, 510, 44], [605, 570, 56], [655, 630, 46], [650, 685, 32], [620, 662, 34]],
      [[550, 375, 52], [660, 358, 56], [755, 410, 52], [800, 510, 50], [780, 620, 54], [705, 715, 66]], [[792, 330, 36], [765, 345, 26], [800, 420, 20]],
      [[182, 1050, 34], [145, 1070, 32], [150, 1028, 40], [212, 1035, 50], [225, 1110, 56], [195, 1190, 56]]];
    for (const k of [-1, 1]) {
      const g = G(k); for (const [x, y0, y1] of steps) { const a = [c, g(x, 0)[0]].sort((p, q) => p - q); W.rect(a[0], a[1], g(0, y1)[1], g(0, y0)[1], z + 0.012, C.brickDark); }
      fine(() => STEMS.forEach((q) => stem(q.map(([x, y, w]) => [...g(x, y), w * 1.4 / 355]), z + 0.02, 0.17, C.tcLight, -k)));
      fine(() => { for (const [x, y, r] of [[185, 455, 26], [180, 915, 26], [530, 765, 26], [728, 960, 26], [943, 866, 27], [700, 1085, 26], [742, 1372, 28], [296, 1372, 27], [480, 1205, 28], [970, 1235, 25], [1120, 1020, 26], [1078, 1206, 22], [1058, 1433, 22], [1308, 1175, 28], [1332, 1412, 26], [382, 350, 24], [430, 540, 24], [532, 332, 24], [622, 660, 22], [790, 328, 22], [184, 1052, 24], [145, 1380, 34], [1480, 1345, 46], [265, 205, 34]]) { const q = g(x, y); disc(q[0], q[1], r / 355, z + 0.05, 0.15, C.tcLight, 7); } });
      if (light) { const q = [[0, 1440], [1560, 1440], [1560, 1200], [700, 690], [0, 300]].map(([x, y]) => g(x, y)); W.face(q, z + 0.1, C.tcMid); }
    }
    const [e, n] = W.point(c, 0, z + 0.25);
    const mast = [[0, 45.88], [0.1, 45.92], [0.13, 46.02], [0.08, 46.1], [0.2, 46.16], [0.38, 46.4], [0.39, 46.62], [0.33, 46.7], [0.33, 46.84], [0.38, 46.88], [0.38, 47.02], [0.34, 47.06], [0.34, 48.62], [0.38, 48.66], [0.38, 48.8], [0.34, 48.84], [0.34, 48.98], [0.38, 49.02], [0.38, 49.16], [0.34, 49.2], [0.34, 49.68], [0.52, 49.76], [0.52, 50.06], [0.4, 50.14], [0.4, 50.34], [0.44, 50.38], [0.44, 50.5], [0.38, 50.54], [0.38, 50.78], [0.44, 50.82], [0.44, 50.94], [0.38, 50.98], [0.38, 51.18], [0.44, 51.22], [0.44, 51.34], [0.31, 51.4], [0.31, 52.4], [0.36, 52.5], [0.33, 52.56], [0.44, 52.85], [0.66, 52.95], [0.7, 53.05], [0.7, 53.18], [0.6, 53.22], [0.6, 53.32], [0.2, 53.42], [0, 53.45]];
    kit.lathe(e, n, light ? [[0, 45.88], [0.38, 46.5], [0.36, 49.7], [0.5, 50], [0.42, 51.3], [0.32, 52.4], [0.68, 53.1], [0, 53.45]] : mast, C.tc, light ? 8 : segs);
    fine(() => { for (let i = 0; i < 12; i++) kit.at(e, n, 30 * i, () => { kit.lathe(0.6, 0, [[0, 52.72], [0.09, 52.8], [0.09, 52.88], [0, 52.96]], C.tc, 6); kit.lathe(0.37, 0, [[0, 46.3], [0.07, 46.4], [0, 46.5]], C.tc, 6); kit.tri([0.34, -0.09, 52.4], [0.34, 0.09, 52.4], [0.5, 0, 52.82], C.tcMid); }); });
    fine(() => { for (const k of [-1, 1]) kit.bar(W.point(c + k * 0.3, 52.6, z + 0.1), W.point(c + k * 1.85, 51.1, z - 0.3), 0.05, C.ironDark); });
    kit.lathe(e, n, [[0.15, 53.4], [0.13, 58], [0.09, 61.9], [0.2, 62.15], [0.09, 62.4], [0.2, 62.7], [0.08, 62.95], [0.18, 63.2], [0.06, 63.45], [0, 63.95]], mat('#7a746b', F.signpaint), light ? 5 : 10);
    // round shafts from the corbels at the seventh storey to the finials
    for (const k of [-1, 1]) {
      const s = c + k * PAV.turret, [a, b] = W.point(s, 0, 0.05), q = 0.86;
      const [a2, b2] = W.point(s, 0, 0.2);
      kit.lathe(a2, b2, [[0.3, 26.1], [0.46, 26.3], [0.58, 27.0], [0.74, 27.8], [0.92, 28.45], [1.0, 28.62]], C.tc, segs); wrap(a2, b2, 0.31, 26.1, 0.6, 27.0, 'pendant', 3, { steps: 7 }); wrap(a2, b2, 0.6, 27.0, 0.96, 28.45, 'pendant', 3, { steps: 7 });
      const bands = [30.45, 32.0, 32.85, 35.85, 36.85, 37.55, 38.05]; const prof = [[0.96, 28.6], [1.02, 28.75], [1.02, 29.3], [q + 0.04, 29.4], [q + 0.04, 30.35]];
      for (const y of bands) prof.push([q, y - 0.02], [q + 0.06, y], [q + 0.06, y + 0.3], [q, y + 0.32]); prof.push([q, 40.45], [q + 0.1, 40.95], [q + 0.28, 41.12], [q + 0.28, 41.26], [q + 0.16, 41.3], [q + 0.16, 41.88], [q + 0.34, 41.96], [q + 0.34, 42.08], [q, 42.16]);
      kit.lathe(a, b, light ? [[0.96, 28.6], [0.98, 29.3], [q, 29.4], [q, 40.9], [q + 0.28, 41.2], [q + 0.28, 42.06], [q, 42.16]] : prof, C.brick, segs);
      for (const y of bands) wrap(a, b, q + 0.066, y + 0.01, q + 0.066, y + 0.29, 'run', 10); wrap(a, b, 1.026, 28.77, 1.026, 29.28, 'narrow', 10); wrap(a, b, q + 0.166, 41.31, q + 0.166, 41.87, 'frieze', 9); wrap(a, b, q + 0.046, 29.45, q + 0.046, 30.3, 'band', 5); for (const [y0, y1] of [[30.8, 31.95], [33.2, 35.8], [38.4, 40.4]]) wrap(a, b, q + 0.005, y0, q + 0.005, y1, 'brick', 3, { rows: Math.round((y1 - y0) / 1.5), steps: 6 });
      wrap(a, b, q + 0.035, 49.33, q + 0.035, 49.66, 'fascia', 8, { steps: 2 }); fluted(a, b, q - 0.06, 42.1, 47.3);
      kit.lathe(a, b, [[q - 0.06, 47.2], [q, 47.35], [q + 0.2, 47.55], [q + 0.22, 47.75], [q, 47.82], [q - 0.02, 49.1], [q + 0.03, 49.2], [q, 49.3], [q + 0.03, 49.68], [q + 0.17, 49.8], [q + 0.2, 50.0], [q + 0.04, 50.1]], C.tc, segs);
      kit.lathe(a, b, [[q, 50.06], [q, 51.1], [q + 0.06, 51.2]], C.tc, segs);
      fine(() => { for (let i = 0; i < 8; i++) kit.at(a, b, 45 * i, () => { const w = Math.PI / 8 * 0.99; cup((t, v, o) => { const d = q + o * 0.75, f = t * w; return [d * Math.cos(f), d * Math.sin(f), 50.06 + v * 1.2]; }); }); });
      kit.flat(Array.from({ length: segs }, (_, i) => [a + q * Math.cos(2 * Math.PI * i / segs), b + q * Math.sin(2 * Math.PI * i / segs)]), 51.3, C.tc);
      kit.lathe(a, b, [[q - 0.04, 51.3], [q - 0.04, 51.72]], C.tc, segs);
      dome(a, b, 0.84, 51.9, 2.98);
    }
  }

  // ================================================================ Adams Street
  front(S.north, AD, ADAMS);
  {
    const b = S.north, u = (v) => b + fromEast(v), half = 4.35, entry = [fromEast(ENTRY) - half, fromEast(ENTRY) + half];
    quoin(b, b + 1.62); quoin(b + AD - 1.62, b + AD);
    const op = [[3.95, 3.7], [8.85, 3.6], [14.85, 5.1], [20.9, 3.7], [25.6, 3.5], [30.05, 3.3], [42.45, 3.5], [47.1, 3.6]].map(([c, w]) => [fromEast(c), w]).sort((p, q) => p[0] - q[0]);
    arcade(b, [[1.62, entry[0], op.filter(([c]) => c < entry[0])], [entry[1], AD - 1.62, op.filter(([c]) => c > entry[1])]]);
    for (const v of [6.5, 23.3, 27.9, 44.8]) column(u(v), 0.5);
    for (const v of [11.5, 18.2]) column(u(v), 0.5, { long: 0.75 });
    for (const v of [1.85, 31.45, 40.65, AD - 1.85]) column(u(v), 0.32);
    op.forEach(([c, w]) => ironBay(b + c, w - 0.15, Math.abs(c - fromEast(3.95)) < 0.1 || Math.abs(c - fromEast(47.1)) < 0.1 || w > 5));
    const c = u(ENTRY), z = 0.18;
    // wall over the entrance stands under a low window of two lights with a stub column between
    portal(c, { half, r0: 2.02, r1: 2.95, spring: 2.5, z, top: 5.3, jamb: false });
    W.face([[c - half, 5.28], [c + half, 5.28], [c + half, 9.15], [c - half, 9.15]], z, C.rock, [[[c - 2.2, 5.74], [c + 2.2, 5.74], [c + 2.2, 7.5], [c - 2.2, 7.5]]]);
    reveal([[c - 2.2, 5.74], [c + 2.2, 5.74], [c + 2.2, 7.5], [c - 2.2, 7.5]], z, z - 0.55, C.granite);
    for (const k of [-1, 1]) { const a = [c + k * 0.24, c + k * 2.2].sort((p, q) => p - q); plateGlass(W, a[0], a[1], 5.8, 7.02, z - 0.5); W.rect(a[0], a[1], 7.0, 7.5, z - 0.46, C.oakDark); fine(() => { W.box(a[0], a[1], 5.74, 5.84, z - 0.52, z - 0.4, C.frame); W.box(a[0], a[1], 6.96, 7.02, z - 0.52, z - 0.42, C.frame); }); }
    { const [e, n] = W.point(c, 0, z - 0.24); kit.lathe(e, n, [[0.26, 5.74], [0.26, 5.98], [0.3, 6.0], [0.3, 6.15], [0.22, 6.2], [0.22, 6.72], [0.27, 6.76], [0.23, 6.8], [0.26, 7.1], [0.33, 7.2]], C.granite, light ? 6 : 12); W.box(c - 0.32, c + 0.32, 7.18, 7.5, z - 0.5, z + 0.1, C.granite); wrap(e, n, 0.25, 6.8, 0.345, 7.2, 'acanthus', 4); fine(() => W.moulding(c - 0.42, c + 0.42, [[7.18, z + 0.02], [7.24, z + 0.1], [7.36, z + 0.14], [7.5, z + 0.2], [7.5, z - 0.3]], C.granite)); fine(() => pillow(c - 0.27, c + 0.27, 5.78, 5.98, z + 0.02, 0.05, C.rock, 2)); }
    W.moulding(c - 3.37, c + 3.37, [[5.28, z], [5.34, z + 0.1], [5.46, z + 0.12], [5.5, z + 0.24], [5.72, z + 0.28], [5.74, z]], C.granite);
    W.box(c - 2.25, c + 2.25, 7.5, 7.86, z - 0.1, z + 0.08, C.granite); deck(c - 2.25, c + 2.25, 7.51, 7.85, z + 0.085, 'links'); 
    for (const k of [-1, 1]) { // capped piers beside the window, canted at the sides
      const plan = [[2.22, -0.2], [2.62, 0.2], [3.72, 0.2], [4.2, -0.12]].map(([a, o]) => [c + k * a, z + o]); if (k < 0) plan.reverse();
      const N = kit.wall(plan.map(([s, o]) => W.point(s, 0, o).slice(0, 2))), T = N.at, L = N.length;
      N.rect(0, L, 5.7, 6.26, -0.06, C.granite); N.moulding(0, L, [[6.24, -0.06], [6.27, 0.05], [6.31, 0.06], [6.34, 0], [6.72, 0], [6.74, 0.05], [6.79, 0.05], [6.8, 0.02], [6.83, 0.06], [6.87, 0.06], [6.88, -0.03], [7.2, -0.03], [7.22, 0.06], [7.32, 0.08], [7.34, 0.03], [7.38, 0.05], [7.42, 0.14], [7.56, 0.16], [7.57, -0.2]], C.granite, { caps: false });
      fine(() => {
        for (const [p, q] of [[0.02, T[1] - 0.02], [T[1] + 0.02, T[2] - 0.02], [T[2] + 0.02, L - 0.02]]) pillow(p, q, 5.96, 6.24, -0.06, 0.07, C.rock, q * 50 | 0, N);
        for (const [p, q] of [[0.02, T[1] - 0.2], [T[1] + 0.24, T[2] - 0.24], [T[2] + 0.2, L - 0.02]]) pillow(p, q, 6.9, 7.19, -0.03, 0.07, C.rock, q * 30 | 0, N); for (const v of [T[1], T[2]]) { const [e, m] = N.point(v, 0, -0.1); kit.lathe(e, m, [[0.16, 6.88], [0.2, 7.02], [0.3, 7.21]], C.granite, 10); wrap(e, m, 0.18, 6.88, 0.315, 7.2, 'acanthus', 4); }
      });
    }
    for (const k of [-1, 1]) { const [e, m] = W.point(c + k * 3.34, 0, z + 0.16); kit.lathe(e, m, [[0, 5.46], [0.12, 5.52], [0.15, 5.6], [0.12, 5.7], [0, 5.75]], C.granite, light ? 5 : 9); }
    fine(() => row(c - half, c + half, 1.0, (s, p, i) => { pillow(s - p / 2 + 0.01, s + p / 2 - 0.01, 7.88, 8.0, z, 0.05, C.rock, i); if (Math.abs(s - c) > 3.05) pillow(s - p / 2 + 0.01, s + p / 2 - 0.01, 8.08, 8.58, z, 0.08, C.rock, i + 7); }));
    eyes(c, 3.02, z);
    for (const s of [c - half, c + half]) W.poly([[s, 0, -0.95], [s, 0, z], [s, 9.15, z], [s, 9.15, -0.1]], C.rock);
    doors(c, 2.02, 2.5, z - 1.6, 2, 3.0, 1);
    rooms(b, [[entry[0], entry[1], true], [fromEast(46.3), entry[0] - 0.1], [entry[1] + 0.1, fromEast(4.6)]]);
    { const q = z - 1.0, hole = [[c - 2.02, 0], [c - 2.02, 2.5], ...Array.from({ length: 33 }, (_, i) => { const a = Math.PI * (1 - i / 32); return [c + 2.02 * Math.cos(a), 2.5 + 2.02 * Math.sin(a)]; }), [c + 2.02, 0]]; for (let i = 0; i < hole.length - 1; i++) { const a = hole[i], d = hole[i + 1]; W.poly([[...a, q], [...d, q], [...d, q - 0.65], [...a, q - 0.65]], C.granite); } }
    for (const v of [14.65, ENTRY]) { balcony(u(v), 2.85, 0, 0.95, [-1.6, 0, 1.6]); fine(() => { for (const y of [12.1, 12.95, 20.4, 21.35, 24.3, 25.1]) { const A = W.point(u(v) - 2.75, y, 0.06), E = W.point(u(v) + 2.75, y, 0.06); kit.bar(A, W.point(u(v) - 2.36, y, 0.06), 0.085, C.tc, 6); kit.bar(W.point(u(v) + 2.36, y, 0.06), E, 0.085, C.tc, 6); disc(u(v) - 2.8, y, 0.15, 0, 0.16, C.tc); disc(u(v) + 2.8, y, 0.15, 0, 0.16, C.tc); } }); }
  }

  // ================================================================ Quincy Street and Rookery Place
  // two storeys of cast iron and glass between granite corners; brick hangs from the girders above
  const ironFront = (base, length, bays, doorsAt) => {
    quoin(base, base + 2.65); quoin(base + length - 2.65, base + length);
    const edges = [2.65], cs = bays.map((b) => b.s).sort((p, q) => p - q);
    cs.forEach((c, i) => { edges.push(c); if (i < cs.length - 1) edges.push((c + cs[i + 1]) / 2); }); edges.push(length - 2.65);
    const z = 0.02, T = [2.58, 2.84, 3.34, 6.14, 6.26, 7.56], last = edges.length - 2;
    if (light) { W.rect(base + 2.65, base + length - 2.65, 0, 7.7, z, C.iron); edges.slice(0, -1).forEach((a, i) => { const l = base + a, r = base + edges[i + 1], m = l + (r - l) * (i % 2 ? 0.59 : 0.41), f = (p, q, y0, y1, c = C.pane) => W.rect(p, q, y0, y1, z + 0.02, c); if (doorsAt.includes(i)) f(l + 0.4, r - 0.4, 0.05, T[0], C.oak); else f(l + 0.1, r - 0.1, 0.55, T[0]); if (i === 0 || i === last) f(l + 0.1, r - 0.1, T[2], T[5]); else { f(l + 0.1, m - 0.06, T[2], T[5]); f(m + 0.06, r - 0.1, T[2], T[5]); } }); W.moulding(base + 2.3, base + length - 2.3, [[7.7, z], [7.96, z + 0.3], [8.72, z + 0.02]], C.iron); return; }
    edges.slice(0, -1).forEach((a, i) => {
      // a narrow and a wide light to each half bay, the two narrow ones together; the end strips hold one
      const l = base + a, r = base + edges[i + 1], one = i === 0 || i === last, mid = l + (r - l) * (i % 2 ? 0.59 : 0.41), door = doorsAt.includes(i), cells = one ? [[l, r]] : [[l, mid], [mid, r]];
      const holes = [...(door ? [[l, r, 0, 2.05], [l, r, 2.1, T[0]]] : cells.flatMap(([p, q]) => [[p, q, 0.55, 2.05], [p, q, 2.1, T[0]]])), ...cells.flatMap(([p, q]) => [[p, q, T[2], T[3]], [p, q, T[4], T[5]]])];
      W.face([[l, 0], [r, 0], [r, 7.7], [l, 7.7]], z, C.iron, (light ? [[l, r, 2.1, T[0]], ...cells.map(([p, q]) => [p, q, T[2], T[5]]), ...holes.filter((q) => q[3] < 2.08)] : holes).map(([p, q, y0, y1]) => [[p + 0.11, y0 + 0.02], [q - 0.11, y0 + 0.02], [q - 0.11, y1 - 0.02], [p + 0.11, y1 - 0.02]]));
      if (door) { const h = (l + r) / 2, w = 0.82; leafOf(W, h - w, h - 0.01, z - 0.25, 2.03); leafOf(W, h + 0.01, h + w, z - 0.25, 2.03); W.rect(l + 0.05, h - w, 0, 2.05, z - 0.2, C.iron); W.rect(h + w, r - 0.05, 0, 2.05, z - 0.2, C.iron); }
      else plateGlass(W, l + 0.03, r - 0.03, 0.5, 2.1, z - 0.04);
      fine(() => cells.forEach(([p, q], k) => { blind(W, p + 0.06, q - 0.06, T[2], T[3], z - 0.1, i * 2 + k + 3); if ((i * 2 + k) % 3 === 1) W.rect(p + 0.06, q - 0.06, 6.9, T[5], z - 0.1, C.blind); if (!door) W.box(p + 0.16, q - 0.16, 0.14, 0.44, z, z + 0.025, C.iron); }));
      if (!one && !light) W.box(mid - 0.06, mid + 0.06, T[1] + 0.3, 7.6, z, z + 0.03, C.iron);
      W.box(l - 0.09, l + 0.09, T[1] + 0.3, 7.6, z, z + 0.05, C.iron); if (i % 2 === 0 && !light) W.box(l - 0.1, l + 0.1, 0, T[0], z, z + 0.05, C.iron);
      fine(() => { W.moulding(l - 0.15, l + 0.15, [[7.42, z + 0.05], [7.56, z + 0.1], [7.62, z + 0.1], [7.62, z]], C.iron); W.box(l - 0.13, l + 0.13, T[2] - 0.06, T[2] + 0.12, z, z + 0.07, C.iron); });
    });
    plateGlass(W, base + 2.38, base + length - 2.38, 2.08, T[0] + 0.03, z - 0.04); plateGlass(W, base + 2.38, base + length - 2.38, T[2] - 0.03, T[5] + 0.03, z - 0.04); rooms(base, [[4.6, length - 4.6]]);
    for (const [y, m] of [[0.1, C.floor], [2.8, C.plaster], [3.12, C.floor], [7.9, C.plaster]]) W.poly([[base + 2.3, y, -0.05], [base + length - 2.3, y, -0.05], [base + length - 2.3, y, -0.97], [base + 2.3, y, -0.97]], m);
    const run = (p, m = C.iron) => W.moulding(base + 2.3, base + length - 2.3, p.map(([y, o]) => [y, z + o]), m);
    run([[T[0] + 0.02, 0], [T[0] + 0.04, 0.08], [T[1], 0.08], [T[1] + 0.04, 0.03], [3.16, 0.03], [3.2, 0.1], [3.28, 0.11], [T[2], 0]]);
    run([[T[3] - 0.02, 0], [T[3], 0.05], [T[4], 0.05], [T[4] + 0.02, 0]]);
    run([[7.6, 0], [7.64, 0.06], [7.74, 0.1], [7.8, 0.26], [7.96, 0.3], [8.02, 0.34], [8.1, 0.34], [8.14, 0.04], [8.72, 0.02], [8.72, -0.1]]);
    // the awnings of the shops, rolled up
    fine(() => { const e = [W.point(base + 2.7, 2.7, 0.2), W.point(base + length - 2.7, 2.7, 0.2)]; kit.bar(e[0], e[1], 0.075, mat('#8d8677', F.signpaint), 6); });
  };
  front(S.south, AD, QUINCY, [], light ? -0.03 : SIDE); front(S.east, LA, EAST, [], light ? -0.03 : SIDE); D = DEEP;
  ironFront(S.south, AD, QUINCY, [1, 8, 15]); ironFront(S.east, LA, EAST, [4, 11]);

  // ================================================================ corners
  for (const [e, n] of [[0.52, -0.52], [0.52, -LA + 0.52], [AD - 0.52, -LA + 0.52], [AD - 0.52, -0.52]]) corner(e, n);
  // the corner shops, glazed on both streets
  for (const [a, b] of [[0.94, -4.62], [AD - 4.62, -4.62], [0.94, -LA + 0.94], [AD - 4.62, -LA + 0.94]]) for (const [y, m] of [[0.1, C.floor], [3.62, C.plaster], [4.0, C.floor], [8.5, C.plaster]]) kit.flat([[a, b], [a + 3.68, b], [a + 3.68, b + 3.68], [a, b + 3.68]], y, m);
  // street names cut in terra cotta on the corner piers, third storey
  const plate = (s0, s1, text) => { const s = (s0 + s1) / 2, half = Math.min(0.98, (s1 - s0) / 2 - 0.12); W.moulding(s0, s1, [[9.8, 0], [9.82, 0.08], [9.93, 0.08], [9.95, 0.04], [10.66, 0.04], [10.68, 0.08], [10.79, 0.08], [10.81, 0]], C.tc, { caps: false }); deck(s0, s1, 9.96, 10.65, 0.046, 'vine'); fine(() => W.sign({ text, s, y: 10.3, w: half * 2, h: 0.5, z: 0.055, bg: '#5d483b', color: '#bb9a87', font: '700 Georgia, serif' })); };
  const near = (list) => [Math.min(...list.map((b) => b.s - b.w / 2)), Math.max(...list.map((b) => b.s + b.w / 2))];
  for (const [base, length, list, text] of [[S.west, LA, LASALLE, 'LA SALLE ST'], [S.south, AD, QUINCY, 'QUINCY ST'], [S.north, AD, ADAMS, 'ADAMS ST']]) { const [a, b] = near(list); plate(base, base + a, text); plate(base + b, base + length, text); }
  // the bracketed corner lamps on LaSalle Street
  for (const [e, n, a] of [[-0.02, 0.02, 135], [-0.02, -LA - 0.02, 225]]) kit.at(e, n, a, () => {
    // a thick post close to the corner, ending in a point well above the plinth, with scrolls in clusters
    const x = 0.5, m = C.lamp, tin = C.tin, few = light ? 6 : 12;
    kit.lathe(x, 0, [[0, 2.5], [0.05, 2.62], [0.13, 2.86], [0.07, 2.98], [0.1, 3.06], [0.1, 9.9], [0.15, 10.0], [0.15, 10.1], [0.1, 10.2], [0.12, 10.5]], m, few);
    for (const y of [3.1, 4.45, 6.7, 8.2]) { kit.lathe(x, 0, [[0.1, y - 0.1], [0.145, y - 0.06], [0.145, y + 0.06], [0.1, y + 0.1]], m, few); if (light) kit.bar([0, 0, y], [x, 0, y], 0.05, m); }
    fine(() => {
      const scroll = (y, k, r, turn, lean = 0) => { let p = null; for (let i = 0; i <= 12; i++) { const t = i / 12, a = turn * (0.5 - 1.5 * t) * Math.PI * 1.25, q = r * (1 - 0.74 * t), v = [x + lean * t, k * (r * 1.05 + 0.06 + q * Math.cos(a + (turn > 0 ? Math.PI * 0.45 : -Math.PI * 0.45))), y + q * Math.sin(a + (turn > 0 ? Math.PI * 0.45 : -Math.PI * 0.45))]; if (p) kit.bar(p, v, 0.045 - 0.016 * t, m, 4); p = v; } };
      const leafAt = (y, k, a, l) => { const c = Math.cos(a), q = Math.sin(a), b = l * 0.22, o = [[x, k * 0.08, y], [x, k * (0.08 + c * l * 0.5 - q * b), y + q * l * 0.5 + c * b], [x, k * (0.08 + c * l), y + q * l], [x, k * (0.08 + c * l * 0.5 + q * b), y + q * l * 0.5 - c * b]]; kit.tri(o[0], o[1], o[2], m); kit.tri(o[0], o[2], o[3], m); kit.tri(o[0], o[2], o[1], m); kit.tri(o[0], o[3], o[2], m); };
      for (const k of [-1, 1]) { for (const y of [4.45, 8.2]) { scroll(y + 0.27, k, 0.25, 1); scroll(y - 0.27, k, 0.25, -1); scroll(y + 0.62, k, 0.15, -1); scroll(y - 0.62, k, 0.15, 1); scroll(y, k, 0.11, 1); scroll(y + 0.87, k, 0.09, 1); scroll(y - 0.87, k, 0.09, -1); for (const [d, a] of [[0.05, 0.35], [-0.05, -0.35], [0.7, 1.2], [-0.7, -1.2]]) leafAt(y + d, k, a, 0.26); }
        for (const y of [3.1, 6.7]) { for (const a of [-0.9, -0.3, 0.3, 0.9]) leafAt(y, k, a, 0.34); scroll(y + 0.16, k, 0.16, 1); scroll(y - 0.16, k, 0.16, -1); } }
      // flat leafy arms back to the stone
      for (const y of [3.1, 4.45, 6.7, 8.2]) for (const [d, h] of [[0.06, 0.16], [-0.06, -0.16]]) { kit.bar([0, 0, y + h], [x, 0, y + d], 0.03, m, 4); kit.quad([0, 0.012, y], [x, 0.012, y], [x, 0.012, y + d], [0, 0.012, y + h], m); kit.quad([0, -0.012, y + h], [x, -0.012, y + d], [x, -0.012, y], [0, -0.012, y], m); }
      // spiked leaves and small bulbs under the hood
      for (let i = 0; i < 12; i++) kit.at(x, 0, 30 * i, () => { kit.tri([0.13, -0.07, 10.42], [0.13, 0.07, 10.42], [0.5, 0, 10.62], m); kit.tri([0.13, 0.07, 10.44], [0.13, -0.07, 10.44], [0.5, 0, 10.64], m); if (i % 2) kit.lathe(0.42, 0, [[0, 10.66], [0.05, 10.72], [0.05, 10.8], [0.02, 10.88]], C.lampGlass, 6); });
    });
    kit.lathe(x, 0, [[0.12, 10.5], [0.3, 10.66], [0.34, 10.84], [0.2, 10.9]], m, few);
    kit.lathe(x, 0, light ? [[0.3, 10.86], [0.78, 10.9], [0.3, 11.24], [0, 11.95]] : [[0.3, 10.86], [0.78, 10.88], [0.8, 10.94], [0.66, 10.98], [0.64, 11.04], [0.5, 11.07], [0.48, 11.13], [0.34, 11.17], [0.32, 11.24], [0.19, 11.29], [0.17, 11.37], [0.08, 11.42], [0.07, 11.5], [0.11, 11.56], [0.07, 11.63], [0.03, 11.7], [0, 12.05]], tin, light ? 8 : 18);
  });

  // ================================================================ roof
  const well = COURT.ring.map(([s, u]) => [u, -s]);
  const back = [[0.35, -0.35], [0.35, -LA + 0.35], [AD - 0.35, -LA + 0.35], [AD - 0.35, -0.35]];
  const inner = kit.wall(back.slice().reverse(), { closed: true }); inner.rect(0, inner.length, 47.0, 48.8, 0, C.common);
  kit.flat(back, 47.0, M.gravel, { holes: [well] });
  // the boiler flue and vault stacks on the HABS plan; penthouse sizes are not drawn anywhere
  kit.box(38.8, -42.3, 4.3, 3.2, 47.0, 51.6, C.common, { top: M.dark }); kit.box(38.8, -42.3, 4.6, 3.5, 51.3, 51.75, C.tc, { top: M.dark });
  for (const [u, s, w, d] of [[14.7, 12.2, 3.4, 3], [15, 41.8, 3.4, 3], [38.9, 17.1, 2.4, 3.6]]) kit.box(u, -s, w, d, 47.0, 49.2, C.common, { top: M.tin });
  kit.box(12.9, -23, 5.9, 2.4, 47.0, 50.0, C.common, { top: M.gravel }); kit.box(12.9, -31, 5.9, 2.4, 47.0, 50.0, C.common, { top: M.gravel }); kit.box(36.4, -11.5, 9.6, 2.8, 47.0, 50.0, C.common, { top: M.gravel });
  fine(() => { for (const [u, s] of [[7.5, 20], [7.5, 34], [43, 20], [43, 34], [25, 7.5], [25, 46]]) { kit.box(u, -s, 2.4, 1.6, 47.0, 47.4, M.tin); kit.gable([u - 1.2, -s - 0.8], [u + 1.2, -s - 0.8], [u + 1.2, -s + 0.8], [u - 1.2, -s + 0.8], 47.4, 48.0, mat('#8fa0a0', F.signpaint)); } });

  drawCourt(kit, { A, wrap, ROW, ENTRY });
  void place;
}
