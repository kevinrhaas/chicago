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
  brick: mat('#927260', F.carved), brickDark: mat('#5e483c', F.carved), tc: mat('#a2806b', F.carved), tcLight: mat('#af8b77', F.carved), tcMid: mat('#7a5c4c', F.carved), tcDark: mat('#543d31', F.carved),
  // red granite of the street storey: rock-faced blocks in near tones, a dark joint, and dressed work
  rocks: ['#7f675c', '#735c51', '#866e62', '#796156', '#6b554c', '#82695e'].map((c) => mat(c, F.rock)), rock: mat('#796156', F.rock), joint: mat('#33251f', F.carved), bed: mat('#624d43', F.carved),
  granite: mat('#8a6b60', F.carved), soffit: mat('#8a6b60', F.signpaint), polished: mat('#78594f', F.carved), shade: mat('#44312a', F.carved),
  sash: mat('#3b2d26', F.sash), light: mat('#3b2d26', F.light), daylight: mat('#dfe4e2', F.signpaint), iron: mat('#65544a', F.signpaint), ironDark: mat('#37302d', F.iron), frame: mat('#3b2d26', F.signpaint), bar: mat('#2a2c2e', F.signpaint), pane: mat('#2d2a27', F.iron),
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
  /**
   * One split-faced stone over a plain core. `at(u, v, h)` gives the point u across, v up (0 to 1) and h metres
   * proud of the joint; the face swells unevenly inside a pitched edge, and hangs out a little at its foot.
   */
  const split = (at, w, h, d, k = 0, { pale = false, across = (u) => u } = {}) => {
    const r = (q) => { const v = Math.sin(k * 12.9898 + q * 78.233) * 43758.5453; return v - Math.floor(v); }, e = 0.02;
    const nu = Math.max(2, Math.min(5, Math.round(w / 0.3))), nv = h > 0.34 ? 3 : 2, U = [0, ...Array.from({ length: nu }, (_, i) => (i + 0.5 + 0.34 * (r(i + 40) - 0.5)) / nu), 1], V = [0, ...(nv === 3 ? [0.13, 0.5, 0.84] : [0.2, 0.72]), 1];
    const Vat = (i, j) => (j === 1 || j === V.length - 2 ? V[j] + (V.length === 5 ? 0.09 : 0.12) * (r(i * 3 + j * 11 + 60) - 0.5) : V[j]), H = V.map((v, j) => U.map((u, i) => (i && j && i < U.length - 1 && j < V.length - 1 ? d * (0.42 + 0.58 * r(i * 7 + j * 31 + 3)) : e)));
    const c = C.rocks[Math.floor(r(1) * 5.99)], uv = A[`split${pale ? 3 : Math.floor(r(2) * 2.99)}`], [tw, th] = A.size.split0, su = Math.min(1, w / tw), sv = h > 0.3 ? 1 : Math.min(1, h / th), ou = r(5) * (1 - su), ov = r(6) * (1 - sv) + (pale ? 0.16 * sv : 0), flip = r(7) > 0.5;
    // the core, which throws the shadow
    const o = [[0, 0], [1, 0], [1, 1], [0, 1]], q = [[U[1], V[1]], [U[nu], V[1]], [U[nu], V[nv]], [U[1], V[nv]]].map(([u, v]) => at(u, v, d * 0.48)), p = o.map(([u, v]) => at(u, v, e - 0.006)), b = o.map(([u, v]) => at(u, v, -0.04));
    kit.quad(...q, c); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; kit.quad(p[i], p[j], q[j], q[i], c); kit.quad(b[i], b[j], p[j], p[i], C.shade); }
    if (!uv) return;
    const t = (x, v) => { const u = Math.max(0, Math.min(1, across(x, v))); return [uv[0] + (uv[2] - uv[0]) * (ou + su * (flip ? 1 - u : u)), uv[1] + (uv[3] - uv[1]) * (ov + sv * (pale ? 0.84 : 1) * v)]; };
    for (let j = 0; j < V.length - 1; j++) for (let i = 0; i < U.length - 1; i++) { const g = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], turn = (i + j) % 2 ? [1, 2, 3, 0] : [0, 1, 2, 3]; kit.figured(turn.map((n) => at(U[g[n][0]], Vat(...g[n]), H[g[n][1]][g[n][0]])), turn.map((n) => t(U[g[n][0]], Vat(...g[n])))); }
  };
  /** A rock-faced block between s a0 and a1, y0 and y1, standing on depth z. At a corner of the building two blocks share the arris. */
  const pillow = (a0, a1, y0, y1, z, d, m, k = 0, wall = W, cut = null) => {
    const snap = (v) => (wall === W ? CORNERS.find((q) => Math.abs(q - v) < 0.025) : undefined), c0 = snap(a0), c1 = snap(a1);
    const mid = (a0 + a1) / 2, edge = wall.at, seg = Math.max(0, edge.findLastIndex((v) => v <= mid)); void m;
    split((u, v, h) => { const b = z + h; const [e0, e1] = cut ? cut(v) : [a0, a1]; let q = e0 + (e1 - e0) * u; if (c0 !== undefined) q += (1 - u) * (c0 - b - a0); if (c1 !== undefined) q += u * (c1 + b - a1); return wall.point(q, y0 + (y1 - y0) * v, b, seg); }, a1 - a0, y1 - y0, d, k, cut ? { across: (u, v) => { const [e0, e1] = cut(v); return (e0 + (e1 - e0) * u - a0) / (a1 - a0); } } : {});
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
      const end = (v, side) => edge?.(ya + 0.004 + (h - 0.008) * v, side) ?? (side < 0 ? s0 : s1), l = Math.min(end(0, -1), end(1, -1)), r = Math.max(end(0, 1), end(1, 1));
      if (r - l < 0.12) continue;
      if (light) { if (i % 2) W.rect(l, r, ya - h, ya + h, out, C.rock); else if (i === n - 1) W.rect(l, r, ya, ya + h, out, C.rock); continue; }
      if (edge) W.poly([[end(0, -1), ya, out - 0.03], [end(0, 1), ya, out - 0.03], [end(1, 1), ya + h, out - 0.03], [end(1, -1), ya + h, out - 0.03]], C.joint); else W.rect(l, r, ya, ya + h, out - 0.03, C.joint);
      const m = Math.max(1, Math.round((r - l) / blocks)), cut = [l];
      for (let k = 1; k < m; k++) cut.push(l + (r - l) * (k + (i % 2 ? 0.22 : -0.12)) / m);
      cut.push(r);
      for (let k = 0; k < m; k++) { // a stone beside the arch is cut to its curve
        const ends = (v) => { const a = end(v, -1), b = end(v, 1); return [Math.min(b - 0.02, Math.max(a, cut[k] + 0.009)), Math.max(a + 0.02, Math.min(b, cut[k + 1] - 0.009))]; }; if (Math.max(ends(0)[1] - ends(0)[0], ends(1)[1] - ends(1)[0]) < 0.06) continue;
        pillow(cut[k] + 0.009, cut[k + 1] - 0.009, ya + 0.009, ya + h - 0.009, out - 0.02, 0.13, C.rock, i * 17 + k * 5 + Math.round(s0 * 3), W, edge ? ends : null);
      }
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
  /** A carved stem: a round-backed roll along `pts` [[s, y, width], ...], smoothed; k -1 where the points are mirrored. */
  const ROLL = [[-1, 0], [-0.95, 0.5], [-0.7, 0.82], [-0.28, 0.98], [0.28, 0.98], [0.7, 0.82], [0.95, 0.5], [1, 0]];
  const stem = (pts, z, d, m, k = 1) => {
    const q = [], at = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
    for (let i = 0; i < pts.length - 1; i++) { const n = pts[i][3] ? 1 : 3; for (let j = 0; j < n; j++) { const u = j / n, [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; q.push([0, 1, 2].map((v) => 0.5 * (2 * b[v] + (c[v] - a[v]) * u + (2 * a[v] - 5 * b[v] + 4 * c[v] - e[v]) * u * u + (3 * b[v] - a[v] - 3 * c[v] + e[v]) * u ** 3))); } }
    q.push(pts[pts.length - 1]);
    const ring = q.map((p, i) => { const a = q[Math.max(0, i - 1)], b = q[Math.min(q.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / l * k, (b[0] - a[0]) / l * k], w = Math.max(0.02, p[2] / 2), h = d * Math.min(1, 0.45 + w * 5); return ROLL.map(([f, t]) => W.point(p[0] + n[0] * w * f, p[1] + n[1] * w * f, z + h * t)); });
    for (let i = 0; i < ring.length - 1; i++) for (let j = 0; j < 7; j++) { const v = [ring[i][j], ring[i + 1][j], ring[i + 1][j + 1], ring[i][j + 1]]; kit.quad(...(k > 0 ? v.reverse() : v), m); }
  };
  /** A round boss. */
  const knob = (s, y, r, z, d, m) => { const at = (q, h, i) => W.point(s + q * Math.cos(Math.PI * i / 5), y + q * Math.sin(Math.PI * i / 5), z + h), L = [[1, 0], [0.96, 0.5], [0.68, 0.85]]; for (let i = 0; i < 10; i++) { for (let j = 0; j < 2; j++) kit.quad(at(r * L[j][0], d * L[j][1], i), at(r * L[j][0], d * L[j][1], i + 1), at(r * L[j + 1][0], d * L[j + 1][1], i + 1), at(r * L[j + 1][0], d * L[j + 1][1], i), m); kit.tri(at(r * 0.68, d * 0.85, i), at(r * 0.68, d * 0.85, i + 1), W.point(s, y, z + d), m); } };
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
      // a smooth shaft stands before the outer half of the carved band at each side of the bowed bays
      if (!(last && g.arch)) { lights(s0, s1, y0, y1, b.n, z, { crosses: b.bow && r < 5 }); if (b.bow && r < 5) for (const q of [s0 - 0.27, s1 + 0.01]) { W.box(q, q + 0.26, y0 - 0.1, y1, 0, 0.05, C.tc); deck(q, q + 0.26, y0 - 0.1, y1, 0.055, 'cross'); const o = q < s0 ? q - 0.01 : q + 0.15; W.box(o, o + 0.12, y0 - 0.1, y1, 0, 0.1, C.tc); } if (last) W.rect(s0, s1, y1, g.y1, z + 0.04, C.tc); return; }
      const head = (g.ring ?? outline({ s: b.s, w: b.w, y: y0, h: y1 - y0, head: 'round', steps: light ? 6 : 14 })), w = (s1 - s0 - 0.24 * (b.n - 1)) / b.n;
      const curve = head.filter((p) => p[1] >= spring - 1e-6);
      for (let k = 0; k < b.n; k++) {
        const l = s0 + k * (w + 0.24), q = l + w, top = topAt(curve, Math.min(Math.max(b.s, l), q)), on = curve.filter((p) => p[0] > l + 1e-4 && p[0] < q - 1e-4);
        const ring = [[l, y0], [q, y0], [q, k === b.n - 1 ? spring : topAt(curve, q)], ...on, [l, k ? topAt(curve, l) : spring]];
        if (light) { W.poly(ring.map((p) => [...p, z]), C.sash, undefined, [l, y0, w, top - y0]); if (k) W.rect(l - 0.24, l, y0, topAt(curve, l), z + 0.02, C.tc); continue; }
        // a heavy rail a little over the springing, one light below it and two in the head, parted by a thin bar
        const rail = spring + 0.28, m = (l + q) / 2, cutAt = (keep) => { const o = []; ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], da = (a[1] - rail) * keep, db = (b[1] - rail) * keep; if (da >= 0) o.push(a); if (da * db < 0) o.push([a[0] + (b[0] - a[0]) * da / (da - db), rail]); }); return o; };
        for (const [o, pane] of [[cutAt(-1), [l, y0, w, rail - y0]], [cutAt(1), [l, rail, w, top - rail]]]) { if (o.length < 3) continue; const c = [o.reduce((v, p) => v + p[0], 0) / o.length, o.reduce((v, p) => v + p[1], 0) / o.length]; o.forEach((a, i) => { const b = o[(i + 1) % o.length]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-4) W.poly([[...c, z], [...a, z], [...b, z]], C.light, undefined, pane); }); }
        W.box(l, q, rail - 0.07, rail + 0.07, z, z + 0.06, C.frame); W.rect(m - 0.022, m + 0.022, rail, topAt(curve, m), z + 0.025, C.frame);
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
        deck(l, r, 36.8, 37.1, 0.075, 'run'); deck(l, r, 37.58, 38.0, 0.085, 'narrow');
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
  const trim = (a, b) => { const near = (s) => [0, LA, LA + AD, 2 * LA + AD, 2 * (LA + AD)].some((q) => Math.abs(q - s) < 0.01); return [near(a) ? a + 0.9 : a, near(b) ? b - 0.9 : b]; };
  const string = (s0, s1, z, caps, full = true) => {
    const mould = (p, m = C.tc) => W.moulding(s0, s1, p.map(([y, o]) => [y, o + z]), m, { caps });
    mould([[16.72, 0], [16.78, 0.1], [16.92, 0.12], [16.94, 0.05], [17.24, 0.05], [17.27, 0.17], [17.4, 0.2], [17.5, 0.04], [17.5, 0]]);
    mould([[28.62, 0], [28.68, 0.1], [28.82, 0.13], [28.85, 0.04], [29.15, 0.04], [29.18, 0.17], [29.3, 0.2], [29.38, 0.06], [29.38, 0]]);
    deck(s0, s1, 16.95, 17.235, z + 0.055, 'run'); for (const [a, b] of [[s0, Math.min(s1, S.south)], [Math.max(s0, S.north), s1]]) if (b > a) deck(a, b, 28.86, 29.145, z + 0.045, 'run');
    void full;
  };
  const frieze = (a0, a1, z, caps) => {
    const [s0, s1] = caps ? [a0, a1] : trim(a0, a1);
    const mould = (p, m = C.tc) => W.moulding(s0, s1, p.map(([y, o]) => [y, o + z]), m, { caps: true });
    mould([[40.42, 0], [40.46, 0.05], [40.5, 0.05], [40.8, 0.07], [40.84, 0.25], [41.12, 0.27], [41.16, 0.36], [41.22, 0.36], [41.24, 0.22], [41.84, 0.22], [41.9, 0.4], [42.0, 0.44], [42.14, 0.1], [42.14, 0]]);
    fine(() => { const a = s0 + 0.02, b = s1 - 0.02; W.rect(a, b, 40.5, 40.8, z + 0.075, C.tcMid); slope(a, b, [40.84, z + 0.255], [41.12, z + 0.275], 'peg'); row(a, b, 0.536, (s) => W.box(s - 0.05, s + 0.05, 40.56, 40.84, z + 0.07, z + 0.2, C.tc)); });
    deck(s0, s1, 41.245, 41.835, z + 0.226, 'frieze');
  };
  const parapet = (a0, a1, caps) => {
    const [s0, s1] = trim(a0, a1);
    W.moulding(s0, s1, [[45.38, 0], [45.44, 0.05], [45.62, 0.08], [45.66, 0.2], [45.78, 0.22], [45.84, 0]], C.tc);
    W.moulding(s0, s1, [[47.28, 0], [47.33, 0.06], [47.55, 0.2], [47.6, 0.34], [47.82, 0.38], [47.86, 0.24], [48.8, 0.24], [48.8, -0.25]], C.tc);
    fine(() => { slope(s0, s1, [45.44, 0.054], [45.62, 0.084], 'run', { v: [0, 0.7], pitch: 0.4 }); row(s0 + 0.5, s1 - 0.5, 0.43, (s, p) => disc(s, 47.44, p * 0.45, 0.1, 0.12, C.tc, 6)); });
    W.moulding(s0, s1, [[48.72, 0.22], [48.84, 0.26], [48.84, -0.25]], C.tc, { caps: false });
    // a solid crest of shallow leaves, with a square merlon between each and the next (sheet 5)
    deck(s0, s1, 47.88, 48.73, 0.245, 'crest');
    row(s0, s1, 0.615, (s, p) => { if (s + p / 2 > s1 - 0.2) return; if (light) W.rect(s + p / 2 - 0.13, s + p / 2 + 0.13, 48.8, 49.04, 0.24, C.tc); else W.box(s + p / 2 - 0.13, s + p / 2 + 0.13, 48.84, 49.04, -0.02, 0.26, C.tc, { back: true }); });
  };
  /** A cupped leaf, hollow toward its curling top, with a long drop in it: the pavilion's parapet and every turret.
   *  `at(t, b, o)` gives the point t half-widths across, b of the height up and o metres out. */
  const cup = (at) => {
    const uv = A.crest, O = [[0, 0], [0.14, 0.02], [0.42, 0.06], [0.74, 0.16], [0.87, 0.27]], cove = (b) => { const i = Math.max(1, O.findIndex(([q]) => q >= b)), [p, q] = [O[i - 1], O[i]]; return p[1] + (q[1] - p[1]) * (b - p[0]) / (q[0] - p[0]); };
    const U = (a, b) => [uv[0] + (uv[2] - uv[0]) * (a + 1) / 2, uv[1] + (uv[3] - uv[1]) * b / 0.87], face = (...p) => (uv ? kit.figured(p.map((q) => at(...q)), p.map(([a, b]) => U(a, b))) : kit.quad(...p.map((q) => at(...q)), C.tc));
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const [a, b] = [-1 + j / 2, -0.5 + j / 2], [p, q] = [O[i], O[i + 1]]; face([a, ...p], [b, ...p], [b, ...q], [a, ...q]); }
    // half of the drop that hangs between this cap and the next, on either side
    const D = [[0.03, 0.2, 0.015], [0.08, 0.36, 0.05], [0.18, 0.46, 0.085], [0.32, 0.43, 0.085], [0.6, 0.23, 0.055], [0.85, 0.05, 0.02]];
    for (const k of [-1, 1]) for (let i = 0; i < 5; i++) { const [p, q] = [D[i], D[i + 1]], f = ([b, w, o], e) => (e ? [k * (1 - w), b, cove(b) + o * 0.45] : [k, b, cove(b) + o]), g = ([b, w]) => [k * (1 - w), b, cove(b) - 0.02]; if (k < 0) { face(f(p, 0), f(p, 1), f(q, 1), f(q, 0)); kit.quad(at(...f(p, 1)), at(...g(p)), at(...g(q)), at(...f(q, 1)), C.tcDark); } else { face(f(p, 1), f(p, 0), f(q, 0), f(q, 1)); kit.quad(at(...g(p)), at(...f(p, 1)), at(...f(q, 1)), at(...g(q)), C.tcDark); } }
    const rim = [[-1, 0.86, 0.25], [-0.92, 0.95, 0.26], [-0.72, 1.02, 0.265], [-0.38, 1.07, 0.27], [0, 1.085, 0.27], [0.38, 1.07, 0.27], [0.72, 1.02, 0.265], [0.92, 0.95, 0.26], [1, 0.86, 0.25]], lip = (q) => [q[0] * 0.97, 0.84 + (q[1] - 0.84) * 0.7, q[2] + 0.045];
    for (let i = 0; i < 8; i++) { const [p, q] = [rim[i], rim[i + 1]]; kit.tri(at(0, 0.83, 0.25), at(...lip(q)), at(...lip(p)), C.tcLight); kit.quad(at(...lip(p)), at(...lip(q)), at(...q), at(...p), C.tcLight); kit.quad(at(...p), at(...q), at(q[0], q[1], -0.2), at(p[0], p[1], -0.2), C.tcLight); }
  };

  // ---------------------------------------------------------------- turrets
  const segs = light ? 10 : 20;
  const fluted = (e, n, r, y0, y1) => {
    if (light) { kit.lathe(e, n, [[r, y0], [r, y1]], C.brick, segs); return; }
    kit.lathe(e, n, [[r, y0], [r, y1]], C.brick, 24); wrap(e, n, r + 0.005, y0, r + 0.005, y1, 'flute', 24, { steps: 1 });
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
  const column = (s, r, { long = 0, z = -0.55, stone = null } = {}) => { // polished shaft, or one of jointed `stone`; octagonal base and cap
    const oct = (e, n, q) => Array.from({ length: 8 }, (_, i) => { const a = Math.PI / 4 * (i + 0.5); return [e + q * Math.cos(a), n + q * Math.sin(a)]; });
    if (light) { const [e, n] = W.point(s, 0, z), w = r + long / 2; kit.lathe(e, n, [[r, 0], [r, 7.0]], stone ?? C.polished, 6); W.box(s - w - 0.22, s + w + 0.22, 6.94, 7.7, z, z + r + 0.16, C.granite); return; }
    for (const d of long ? [-long / 2, long / 2] : [0]) {
      const [e, n] = W.point(s + d, 0, z);
      kit.prism(oct(e, n, r + 0.2), 0, 0.32, C.granite); kit.lathe(e, n, [[r + 0.17, 0.32], [r + 0.14, 0.5], [r + 0.06, 0.56], [r + 0.08, 0.68], [r, 0.76], [r, 6.05]], stone ?? C.polished, light ? 8 : 20); if (stone) fine(() => { for (let y = 1.24; y < 6; y += 0.6) kit.lathe(e, n, [[r, y - 0.007], [r + 0.002, y], [r, y + 0.007]], C.joint, 20); });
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
  };
  /** One sheet of plate glass, clear, so the rooms of `rooms` show through it; phones get a dark pane. */
  const plateGlass = (wall, s0, s1, y0, y1, z) => { if (light) wall.rect(s0, s1, y0, y1, z, C.pane); else wall.opening({ s: (s0 + s1) / 2, w: s1 - s0, y: y0, h: y1 - y0, reveal: 0.002, sash: { type: 'plate', frame: C.iron, bar: 0.04 } }, C.iron, z); };
  /** A holland blind drawn part way behind the glass, at some of the windows. */
  const blind = (wall, a, b, y0, y1, z, k) => { const f = [0, 0.45, 0, 0.3, 0.7, 0, 0.38, 0.9, 0, 0.55][((k * 7) % 10 + 10) % 10]; if (f) wall.rect(a, b, y1 - (y1 - y0) * f, y1, z, C.blind); };
  /** The iron and glass bay that fills a street opening, ground floor and first floor. */
  const ironBay = (s, w, door) => {
    const cant = Math.min(0.85, w * 0.24), P = [[s - w / 2, -0.95], [s - w / 2 + cant, -0.16], [s + w / 2 - cant, -0.16], [s + w / 2, -0.95]].map(([a, z]) => W.point(a, 0, z).slice(0, 2));
    const B = kit.wall(P), t = B.at, n = w > 4.4 ? 2 : 1, L = B.length;
    // the heads stand at 7.5 under the ledge of the lintel, the transom bar at 6.2, the first-floor glass begins at 3.34 (view of 1912)
    const DOOR = 2.05, LO = 2.84, HI = 3.34, BAR = 6.2, TOP = 7.52;
    if (light) { B.rect(0, L, 0.5, TOP, -0.06, C.pane); B.rect(0, L, 0, 0.56, 0, C.iron); B.rect(0, L, LO, HI, 0, C.iron); for (const v of [0.05, t[1], t[2], L - 0.05]) B.rect(v - 0.05, v + 0.05, 0.5, TOP, 0, C.iron); return; }
    const cell = (a, b, y0, y1, k = 0.075) => { B.box(a, a + k, y0, y1, -0.08, 0, C.iron); B.box(b - k, b, y0, y1, -0.08, 0, C.iron); B.rect(a, b, y0, y0 + k, 0, C.iron); B.rect(a, b, y1 - k, y1, 0, C.iron); };
    plateGlass(B, 0.03, L - 0.03, DOOR, LO + 0.06, -0.06); plateGlass(B, 0.03, L - 0.03, HI - 0.04, TOP, -0.06);
    for (let i = 0; i < 3; i++) {
      const parts = i === 1 ? n : 1, q = (t[i + 1] - t[i]) / parts;
      for (let k = 0; k < parts; k++) {
        const a = t[i] + k * q, b = a + q, shut = i === 1 && door && k === 0;
        if (shut) { B.box(a, a + 0.1, 0, DOOR, -0.5, 0, C.iron); B.box(b - 0.1, b, 0, DOOR, -0.5, 0, C.iron); const h = (a + b) / 2; leafOf(B, a + 0.1, h - 0.008, -0.5, DOOR - 0.04); leafOf(B, h + 0.008, b - 0.1, -0.5, DOOR - 0.04); B.rect(a, b, DOOR - 0.04, DOOR, -0.5, C.iron); B.poly([[a, DOOR, -0.5], [b, DOOR, -0.5], [b, DOOR, 0], [a, DOOR, 0]], C.iron); }
        else { plateGlass(B, a + 0.03, b - 0.03, 0.56, DOOR, -0.06); B.rect(a, b, 0, 0.58, 0, C.iron); cell(a, b, 0.56, DOOR); fine(() => B.box(a + 0.14, b - 0.14, 0.12, 0.44, 0, 0.03, C.iron)); }
        cell(a, b, DOOR, LO); cell(a, b, HI, BAR); cell(a, b, BAR, TOP);
        fine(() => { B.box(a + 0.16, b - 0.16, 3.02, 3.2, 0, 0.035, C.iron); blind(B, a + 0.05, b - 0.05, HI + 0.04, BAR, -0.13, Math.round(s * 3) + i + k); blind(B, a + 0.05, b - 0.05, BAR, TOP, -0.13, Math.round(s * 5) + i * 2 + k); });
      }
    }
    B.moulding(0, L, [[DOOR - 0.03, 0], [DOOR - 0.01, 0.05], [DOOR + 0.07, 0.05], [DOOR + 0.09, 0]], C.iron, { caps: false });
    B.moulding(0, L, [[LO - 0.06, 0], [LO, 0.06], [LO + 0.1, 0.1], [LO + 0.14, 0.02], [HI - 0.1, 0.02], [HI - 0.07, 0.1], [HI + 0.01, 0.1], [HI + 0.01, 0]], C.iron, { caps: false });
    B.moulding(0, L, [[BAR - 0.05, 0], [BAR - 0.03, 0.07], [BAR + 0.05, 0.07], [BAR + 0.07, 0]], C.iron, { caps: false });
    for (const [y, m] of [[0.1, C.floor], [2.8, C.plaster], [3.12, C.floor], [TOP - 0.01, C.plaster]]) kit.flat(P, y, m);
    fine(() => { for (const v of t) { const [e, m] = B.point(v, 0, 0); kit.bar([e, m, 0], [e, m, TOP], 0.055, C.iron, 6); } });
  };
  /** The rooms seen through the street glass: bare offices and banks, 4.5 m deep. No picture shows one. */
  const rooms = (base, list) => {
    if (light) return;
    const d = -4.6;
    for (const [a, b, up] of list) {
      const l = base + a, r = base + b, levels = up ? [[5.0, 8.5]] : [[0.1, 2.8], [3.12, 8.5]];
      for (const [y0, y1] of levels) { W.rect(l, r, y0 + 0.95, y1, d, C.plaster); W.rect(l, r, y0, y0 + 0.95, d, C.dado); W.poly([[l, y0, -0.96], [r, y0, -0.96], [r, y0, d], [l, y0, d]], C.floor); W.poly([[l, y1, d], [r, y1, d], [r, y1, -0.96], [l, y1, -0.96]], C.plaster); }
      const n = Math.max(1, Math.round((r - l) / 9.4));
      for (let i = 0; i <= n; i++) for (const [y0, y1] of levels) { const s = l + (r - l) * i / n; W.box(s - 0.07, s + 0.07, y0, y1, d, -1.05, C.plaster); W.box(s - 0.09, s + 0.09, y0, y0 + 0.95, d, -1.05, C.dado); }
      if (!up) fine(() => { for (let i = 0; i < n * 2; i++) { const s = l + (r - l) * (i + 0.5) / (n * 2); W.box(s - 1.3, s + 1.3, 0.1, 1.15, -2.9, -2.3, C.oak); W.box(s - 1.36, s + 1.36, 1.15, 1.21, -2.96, -2.24, C.oak); W.box(s - 0.7, s + 0.7, 3.12, 3.9, -2.3, -1.5, C.oak); W.box(s - 1.1, s - 0.2, 3.12, 5.2, d, d + 0.05, C.oak); } });
    }
  };
  /** Granite over the columns: lintel stones, the sill course, and the cornice under the brick. */
  const entablature = (s0, s1, z, caps) => {
    W.moulding(s0, s1, [[8.56, z], [8.62, z + 0.1], [8.74, z + 0.12], [8.78, z + 0.24], [9.0, z + 0.3], [9.12, z + 0.3], [9.2, z], [9.2, z - 0.1]], C.granite, { caps });
  };
  // over the openings, one high course of rough stone that comes down to the capitals. Over each bay its foot is a dressed
  // ledge with a row of piercings (plate of 1888, right edge; view of 1912). `cols` are [centre, half width] of the capitals.
  const arcade = (base, list, cols) => { // list: [s0, s1, openings]
    const wall = light ? C.rock : C.bed;
    for (const [a, b, unsorted] of list) {
      const ops = [...unsorted].sort((p, q) => p[0] - q[0]);
      // behind the columns: the plain piers that close the wall between one iron bay and the next
      const e = [a, ...ops.flatMap(([c, w]) => [c - w / 2 + 0.17, c + w / 2 - 0.17]), b];
      for (let i = 0; i < e.length; i += 2) if (e[i + 1] > e[i]) W.rect(base + e[i] - (i ? 0 : 0.12), base + e[i + 1] + (i + 2 < e.length ? 0 : 0.12), 0, 8.64, -0.94, wall);
      if (light) W.rect(base + a, base + b, 0, 8.64, -0.98, C.pane);
      W.rect(base + a, base + b, 7.7, 8.64, 0, wall); W.poly([[base + a, 7.7, -0.94], [base + b, 7.7, -0.94], [base + b, 7.7, 0], [base + a, 7.7, 0]], C.bed);
      const ledge = ops.map(([c, w]) => cols.reduce(([l, r], [q, h]) => [q < c ? Math.max(l, q + h - 0.02) : l, q > c ? Math.min(r, q - h + 0.02) : r], [Math.max(a, c - w / 2), Math.min(b, c + w / 2)]));
      const rough = (l, r, y, k) => { const n = Math.max(1, Math.round((r - l) / 1.7)); if (r - l > 0.08) for (let j = 0; j < n; j++) pillow(base + l + (r - l) * j / n + 0.006, base + l + (r - l) * (j + 1) / n - 0.006, y, 8.57, 0, 0.14, C.rock, k * 7 + j * 3 + 5); };
      ledge.forEach(([l, r], i) => {
        const L = base + l, R = base + r;
        W.poly([[L, 7.5, -0.94], [R, 7.5, -0.94], [R, 7.5, 0.1], [L, 7.5, 0.1]], C.bed); for (const q of [L, R]) W.poly([[q, 7.5, -0.94], [q, 7.5, 0.1], [q, 7.72, 0.1], [q, 7.72, -0.94]], C.granite);
        if (light) { W.box(L, R, 7.5, 7.86, 0, 0.2, C.granite); return; }
        W.moulding(L, R, [[7.5, 0], [7.5, 0.1], [7.53, 0.18], [7.57, 0.21], [7.81, 0.21], [7.86, 0.17], [7.87, 0]], C.granite); deck(L, R, 7.57, 7.81, 0.215, 'pierced');
        const before = i ? (ledge[i - 1][1] + l) / 2 : a, after = i + 1 < ledge.length ? (r + ledge[i + 1][0]) / 2 : b;
        rough(before, l, 7.73, i * 3); rough(l, r, 7.88, i * 3 + 1); rough(r, after, 7.73, i * 3 + 2);
      });
    }
  };
  /** Rough courses on the side of a block that stands out from the wall: at s, k the way the side faces, from depth z0 out to z1. */
  const flank = (s, k, z0, z1, y0, y1, course, batter = 0) => fine(() => { // it ends at the face of the stones in front, which batter as in rust()
    const n = Math.round((y1 - y0) / course), h = (y1 - y0) / n;
    for (let i = 0; i < n; i++) { const A0 = W.point(s, 0, z0).slice(0, 2), A1 = W.point(s, 0, z1 + 0.012 + batter * Math.max(0, 1 - (y0 + i * h) / 7) ** 1.5).slice(0, 2), F = kit.wall(k < 0 ? [A0, A1] : [A1, A0]); pillow(0.006, F.length - 0.006, y0 + i * h + 0.009, y0 + (i + 1) * h - 0.009, 0, 0.1, C.rock, i * 5 + Math.round(s), F); }
  });
  /** A leaf that curls out from under a square corner: `low` and `high` are three points [s, depth] each, along its foot and its top. */
  const bracket = (low, high, y0, y1) => fine(() => {
    const uv = A.acanthus, back = low[2][0] + high[1][0] < low[0][0] * 2, on = (L, u) => { const i = u < 0.5 ? 0 : 1, f = u * 2 - i; return [0, 1].map((j) => L[i][j] + (L[i + 1][j] - L[i][j]) * f); };
    const at = (u, v, d = 0) => { const [a, b] = [on(low, u), on(high, u)], g = Math.min(1, v) ** 1.7; return W.point(a[0] + (b[0] - a[0]) * g, y0 + (y1 - y0) * v, a[1] + (b[1] - a[1]) * g - d); };
    for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) { const g = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], o = back ? g.reverse() : g, q = o.map(([u, v]) => [u / 6, v / 5]); if (uv) kit.figured(q.map(([u, v]) => at(u, v)), q.map(([u, v]) => [uv[0] + (uv[2] - uv[0]) * u, uv[1] + (uv[3] - uv[1]) * v])); else kit.quad(...q.map(([u, v]) => at(u, v)), C.granite); }
    const s = high[1][0] + (back ? 1 : -1) * 0.06; ringlet(s, y1 - 0.08, 0.075, high[1][1] - 0.01, 0.05, C.granite, { sides: 12, band: 0.45 });
  });
  const quoin = (s0, s1, flip) => { // a corner pier of rock-faced granite with its moulded cap
    W.box(s0, s1, 0, 0.52, -0.6, 0.3, (light ? C.rock : C.bed));
    rust(s0 - (flip < 0 ? 0.03 : 0), s1 + (flip > 0 ? 0.03 : 0), 0.52, 6.25, 0.57); fine(() => { const n = 2; for (let i = 0; i < n; i++) pillow(s0 + (s1 - s0) * i / n, s0 + (s1 - s0) * (i + 1) / n, 0.02, 0.5, 0.3, 0.08, C.rock, i + 3); });
    // its cap: a smooth band between beads, a rough course, and a straight top moulding that reaches out over a leaf to the first bay (view of 1912)
    const LOW = [[6.2, 0.02], [6.24, 0.1], [6.33, 0.1], [6.36, 0.04], [6.74, 0.04], [6.77, 0.11], [6.83, 0.12], [6.85, 0.08], [6.87, 0.12], [6.93, 0.13], [6.95, 0]], TOP = [[7.42, 0], [7.44, 0.12], [7.47, 0.14], [7.54, 0.14], [7.56, 0.09], [7.58, 0.09], [7.61, 0.18], [7.7, 0.2], [7.74, 0]], stone = light ? C.rock : C.bed;
    const X = 0.38, l = s0 - (flip < 0 ? X : 0), r = s1 + (flip > 0 ? X : 0); W.moulding(s0, s1, LOW, C.granite, { caps: false }); W.moulding(l, r, TOP, C.granite, { caps: false });
    W.rect(s0, s1, 6.9, 7.45, 0, stone); fine(() => pillow(s0 + 0.01, s1 - 0.01, 6.965, 7.41, 0, 0.1, C.rock, 9));
    if (flip) { const s = flip > 0 ? s1 : s0, e = s + flip * X; W.box(Math.min(s, e), Math.max(s, e), 7.42, 7.74, -0.94, 0.02, C.granite); const end = TOP.map(([y, z]) => [e, y, z]); W.poly(flip > 0 ? end : end.reverse(), C.granite); bracket([[s - flip * 0.05, 0.1], [s, 0.1], [s, -0.3]], [[s, 0.13], [e - flip * 0.03, 0.13], [e - flip * 0.03, -0.3]], 6.94, 7.43); }
    W.rect(s0, s1, 7.7, 8.64, 0, (light ? C.rock : C.bed)); fine(() => { pillow(s0 + 0.02, (s0 + s1) / 2 - 0.01, 7.76, 8.58, 0, 0.1, C.rock, 11); pillow((s0 + s1) / 2 + 0.01, s1 - 0.02, 7.76, 8.58, 0, 0.1, C.rock, 12); });
    // the pier's return into the building
    for (const s of [s0, s1]) W.poly([[s, 0, -0.95], [s, 0, 0.1], [s, 7.72, 0.05], [s, 7.72, -0.95]], (light ? C.rock : C.bed));
    if (flip) { // the side toward the first bay: rough courses under the same cap
      const s = flip > 0 ? s1 : s0; flank(s, flip, -0.9, 0, 0.52, 6.25, 0.57, 0.22); flank(s, flip, -0.9, 0.3, 0.02, 0.5, 0.57);
      fine(() => { const A0 = W.point(s, 0, -0.92).slice(0, 2), A1 = W.point(s, 0, 0.04).slice(0, 2), F = kit.wall(flip < 0 ? [A0, A1] : [A1, A0]); F.moulding(0, F.length, LOW, C.granite); F.rect(0, F.length, 6.9, 7.45, 0, C.bed); pillow(0.006, F.length - 0.006, 6.965, 7.41, 0, 0.08, C.rock, 4, F); });
    }
  };
  /** An arched entrance: rock-faced voussoirs round a carved ring, in a rusticated wall. */
  const portal = (c, { half, r0, r1, spring, z, top, sill, lattice, jamb, shaft = null }) => {
    const n = light ? 10 : 32, foot = spring, circle = (r, k = n) => Array.from({ length: k + 1 }, (_, i) => { const a = Math.PI * i / k; return [c + r * Math.cos(a), spring + r * Math.sin(a)]; });
    const hole = [[c - r0, 0.002], [c + r0, 0.002], ...circle(r0)];
    W.face([[c - half, 0], [c + half, 0], [c + half, top], [c - half, top]], z, (light ? C.rock : C.bed), [hole]);
    reveal(hole.slice(1).concat([hole[0]]).filter(Boolean), z, z - 1.0, C.soffit);
    const rc = jamb ? r0 + 0.68 : r0 + 0.32;
    const ch = (top - 0.62) / Math.round((top - 0.62) / 0.57), step = 0.62 + ch * (jamb ? Math.floor((foot - 0.64) / ch) : Math.round(0.93 / ch)), screen = 0.62 + ch * Math.round(foot / ch); // the joints at which the ring and the screen start
    const edge = (y, side) => { if (y < step) return c + side * (rc + 0.06); if (y < foot) return c + side * r1; const d = y - spring; return d < r1 ? c + side * Math.sqrt(r1 * r1 - d * d) : null; };
    const inner = (y) => lattice && y > screen ? lattice : 0;
    for (const side of [-1, 1]) {
      const lim = (y) => { const e = edge(y, side) ?? c; const l = inner(y); return l ? c + side * l : e; };
      const end = half + (shaft ? -0.43 : 0.03), a = side < 0 ? c - end : c, b = side < 0 ? c : c + end;
      rust(a, b, 0.62, top, 0.57, { z, batter: 0.06, blocks: shaft ? 0.85 : 1.2, edge: (y, q) => (q === -side ? (y > spring + r1 && !inner(y) ? null : lim(y)) : null) });
      // plinth, rounded corner shaft with its carved cap
      const p = [c + side * (r0 + 0.05), c + side * half].sort((x, y) => x - y);
      if (shaft) { // on Adams Street a smooth moulded base, and a jointed shaft that runs up unbroken to the cap beside the low window
        W.moulding(p[0], p[1], [[0, z + 0.36], [0.27, z + 0.36], [0.29, z + 0.4], [0.35, z + 0.4], [0.39, z + 0.34], [0.44, z + 0.25], [0.5, z + 0.21], [0.52, z + 0.25], [0.58, z + 0.25], [0.6, z + 0.18], [0.65, z + 0.16], [0.66, z]], C.granite);
        const [e, m] = W.point(c + side * (half - shaft.in), 0, z + shaft.out), R = shaft.r; kit.lathe(e, m, [[R, 0.5], [R, shaft.top]], C.granite, light ? 8 : 20);
        fine(() => { for (let y = 0.62 + 0.585; y < shaft.top - 0.2; y += 0.585) kit.lathe(e, m, [[R, y - 0.007], [R + 0.002, y], [R, y + 0.007]], C.joint, 20); });
      } else {
        W.moulding(p[0], p[1], [[0, z + 0.26], [0.42, z + 0.26], [0.43, z + 0.31], [0.5, z + 0.31], [0.62, z + 0.12], [0.64, z]], C.granite); fine(() => { const q = (p[1] - p[0]) / 2; for (const i of [0, 1]) pillow(p[0] + i * q + 0.01, p[0] + (i + 1) * q - 0.01, 0.01, 0.42, z + 0.26, 0.06, C.rock, i + Math.round(c)); });
        flank(c + side * half, side, -0.9, z, 0.62, top, 0.57, 0.06); flank(c + side * half, side, -0.9, z + 0.01, top + 0.02, 8.57, 0.45);
      }
      if (jamb) fine(() => { const l = c + side * (r0 + 0.34), w = 0.6; W.box(l - w / 2, l + w / 2, 0.64, spring - 0.6, z, z + 0.05, C.granite); 
        // three carved stones, a scrolled one over two bossed ones in strapwork, and leaves under the springing
        const y0 = 0.64, n = (spring - 0.6 - y0) / 3; for (const k of [0, 1, 2]) deck(l - 0.3, l + 0.3, y0 + k * n + 0.004, y0 + (k + 1) * n - 0.004, z + 0.055, `jamb${k}`);
        W.box(l - 0.32, l + 0.32, spring - 0.58, spring - 0.02, z, z + 0.13, C.granite); deck(l - 0.31, l + 0.31, spring - 0.57, spring - 0.03, z + 0.134, 'leafy'); });
    }
    const ringOf = (ra, rb, count, f) => { for (let i = 0; i < count; i++) f(Math.PI * i / count, Math.PI * (i + 1) / count, i, ra, rb); };
    const at = (a, r, q) => [c + r * Math.cos(a), spring + r * Math.sin(a), q];
    const n1 = light ? 9 : 17, proud = z + 0.15; // voussoirs stand on a dark bed; every other one leaves room for a small stone at its foot
    ringOf(rc, r1, n1, (a, b) => { if (light) { W.poly([at(a, rc, proud), at(a, r1, proud), at(b, r1, proud), at(b, rc, proud)], C.rock); W.poly([at(b, r1, z), at(b, r1, proud), at(a, r1, proud), at(a, r1, z)], C.shade); return; }
      for (let i = 0; i < 4; i++) { const p = a + (b - a) * i / 4, q = a + (b - a) * (i + 1) / 4; W.poly([at(p, rc, proud), at(p, r1, proud), at(q, r1, proud), at(q, rc, proud)], C.joint); W.poly([at(q, r1, z), at(q, r1, proud), at(p, r1, proud), at(p, r1, z)], C.rocks[3]); W.poly([at(p, rc, z), at(p, rc, proud), at(q, rc, proud), at(q, rc, z)], C.shade); } });
    fine(() => { const stone = (a, b, ra, rb, k) => split((u, v, h) => { const r = ra + 0.006 + (rb - ra - 0.008) * v, g = 0.006 / r; return W.point(...at(b - g - (b - a - 2 * g) * u, r, proud + h)); }, (b - a) * (ra + rb) / 2, rb - ra, 0.1, k, { pale: true });
      ringOf(rc, r1, n1, (a, b, i) => { const k = i * 5 + Math.round(c); if (i % 2) { stone(a, b, rc + 0.19, r1, k); stone(a + (b - a) * 0.06, b - (b - a) * 0.06, rc, rc + 0.18, k + 2); } else stone(a, b, rc, r1, k); });
      for (let i = 0; i < 36; i++) { const a = Math.PI * i / 36, b = Math.PI * (i + 1) / 36; W.poly([at(a, r1 - 0.004, z + 0.06), at(a, r1 + 0.022, z + 0.06), at(b, r1 + 0.022, z + 0.06), at(b, r1 - 0.004, z + 0.06)], C.joint); } // the joint round the back of the arch
      const n3 = Math.max(1, Math.round((spring - step) / 0.42)), h3 = (spring - step) / n3; for (const k of [-1, 1]) for (let j = 0; j < n3; j++) { const x = [c + k * (rc + 0.01), c + k * r1].sort((p, q) => p - q), y = spring - h3 * (j + 1); W.box(x[0], x[1], y, y + h3, z, proud, C.rocks[3]); W.rect(x[0], x[1], y, y + h3, proud + 0.001, C.joint); pillow(x[0] + 0.006, x[1] - 0.004, y + 0.006, y + h3 - 0.006, proud, 0.1, C.rock, 9 + k + j * 3); } });
    // the carved inner ring: hearts and ovals by turns on LaSalle, discs with a lozenge on Adams
    const tiles = light ? 9 : jamb ? 25 : 19, mid = (r0 + rc) / 2, wide = rc - r0;
    ringOf(r0, rc, tiles, (a, b, i, ra, rb) => { W.poly([at(a, ra, z + 0.05), at(a, rb, z + 0.05), at(b, rb, z + 0.05), at(b, ra, z + 0.05)], C.granite); if (!i || light) return; W.poly([at(a - 0.003, ra, z + 0.054), at(a - 0.003, rb, z + 0.054), at(a + 0.003, rb, z + 0.054), at(a + 0.003, ra, z + 0.054)], C.joint); });
    fine(() => { const g = 0.005; for (let i = 0; i < tiles; i++) { const a = Math.PI * i / tiles + g, b = Math.PI * (i + 1) / tiles - g, m = z + 0.056, P = (t, q) => W.point(...at(t, q, m)), uv = A[jamb ? (i % 2 ? 'oval' : 'heart') : 'medal'];
      if (uv) { const h = (a + b) / 2, u = (uv[0] + uv[2]) / 2; kit.figured([P(b, r0 + 0.01), P(h, r0 + 0.01), P(h, rc - 0.01), P(b, rc - 0.01)], [uv[0], uv[1], u, uv[3]]); kit.figured([P(h, r0 + 0.01), P(a, r0 + 0.01), P(a, rc - 0.01), P(h, rc - 0.01)], [u, uv[1], uv[2], uv[3]]); } } });
    if (!jamb) for (const k of [-1, 1]) { // one disc stands below the springing, on a carved leaf over a plain smooth block
      const s = c + k * (r0 + rc) / 2; W.rect(s - wide / 2, s + wide / 2, spring - 0.66, spring, z + 0.05, C.granite); W.rect(Math.min(c + k * r0, c + k * (rc + 0.05)), Math.max(c + k * r0, c + k * (rc + 0.05)), 0.62, spring - 0.64, z + 0.05, C.granite);
      fine(() => { const l = s - wide / 2, r = s + wide / 2, y = spring - 0.335; W.figure(l, r, y + 0.01, spring - 0.005, z + 0.056, A.medal ?? [0, 0, 1, 1]); W.moulding(l, r, [[y - 0.33, z + 0.05], [y - 0.28, z + 0.07], [y - 0.16, z + 0.13], [y - 0.03, z + 0.16], [y, z + 0.16], [y, z + 0.05]], C.granite); slope(l, r, [y - 0.28, z + 0.074], [y - 0.16, z + 0.134], 'acanthus', { pitch: wide, v: [0, 0.45] }); slope(l, r, [y - 0.16, z + 0.134], [y - 0.03, z + 0.164], 'acanthus', { pitch: wide, v: [0.45, 1] }); });
    }
    if (lattice) { // the pierced screen carved over the haunches: pale tiles, dark piercings
      const n2 = light ? 8 : 24, out = [[c + lattice, screen], [c + lattice, top - 0.02], [c - lattice, top - 0.02], [c - lattice, screen]], R = r1 - 0.01, a0 = Math.asin((screen - spring) / R);
      for (let i = 0; i <= n2; i++) { const a = Math.PI - a0 - (Math.PI - 2 * a0) * i / n2; out.push([c + R * Math.cos(a), spring + R * Math.sin(a)]); }
      W.face(out, z + 0.02, C.granite);
      fine(() => { const H = 0.58, n = Math.round(2 * lattice / 0.41), p = 2 * lattice / n, uv = A.screen; if (uv) for (let y = top - 0.03; y > screen; y -= H) for (let i = 0; i < n; i++) { const s = c - lattice + i * p, y0 = Math.max(y - H, screen), far = Math.max(Math.abs(s - c), Math.abs(s + p - c)); if (Math.hypot(far, y - spring) < r1) continue; W.figure(s, s + p, y0, y, z + 0.024, [uv[0], uv[3] - (uv[3] - uv[1]) * (y - y0) / H, uv[2], uv[3]]); } });
    }
    void sill;
  };
  /**
   * An oak porch at the foot of an arch: doors and posts at depth `front`, level with the plinth, side panels that slant back to
   * the jambs at depth `jamb`, and a flat top at `top`. The glazed arch stands far behind it, at depth z. `open` names the pair that stands open.
   */
  const doors = (c, r0, spring, { z, front, jamb, n, w, open, head, top, studs = 0 }) => {
    const n2 = light ? 10 : 32, arch = Array.from({ length: n2 + 1 }, (_, i) => { const a = Math.PI * i / n2, q = r0 + 0.04; return [c + q * Math.cos(a), spring + q * Math.sin(a)]; });
    const ceil = Math.max(head + 0.06, top - 0.35), fan = [[c - r0, top], [c + r0, top], ...arch.filter((p) => p[1] > top + 0.01)]; W.face(fan, z, C.pane);
    fine(() => { kit.pane(fan.map(([a, b]) => W.point(a, b, z - 0.03)), C.daylight); // dark from the street; from within, the light of it
      for (let i = 0; i < n2; i++) for (const q of [z + 0.02, z - 0.05]) W.poly([0, 1].flatMap((e) => { const a = Math.PI * (i + e) / n2, r = [r0 - 0.06, r0 + 0.04]; return (e ? r.reverse() : r).map((v) => [c + v * Math.cos(a), spring + v * Math.sin(a), q]); }), C.oakDark); for (const k of [-1, 1]) W.box(c + k * (r0 - 0.01) - 0.05, c + k * (r0 - 0.01) + 0.05, 0, spring, z - 0.07, z + 0.03, C.oakDark, { back: true }); });
    W.box(c - r0, c + r0, ceil - 0.02, top + 0.06, z - 0.08, z + 0.1, C.oak, { back: true });
    for (let i = 0; i <= n; i++) { const s = c - w / 2 + w * i / n; W.box(s - 0.03, s + 0.03, top, topAt(arch, s), z - 0.08, z + 0.05, C.oakDark, { back: true }); }
    fine(() => { // before the glass, an iron grille of spokes and scrolls; the Adams Street plate shows parts of it, so its plan is kept general
      const o = [c, top + 0.1], at = (a, q) => W.point(o[0] + q * Math.cos(a), o[1] + q * Math.sin(a), z + 0.09), far = (a) => { let q = 0.3; while (q < 2 * r0 && Math.hypot(q * Math.cos(a), Math.max(0, o[1] + q * Math.sin(a) - spring)) < r0 - 0.05) q += 0.05; return q; };
      for (let i = 0; i < 9; i++) { const a = Math.PI * (i + 1) / 10; kit.bar(at(a, 0.12), at(a, far(a)), 0.011, C.ironDark, 3); }
      const curl = (a, q, k, size) => { let p = null; for (let i = 0; i <= 12; i++) { const v = k * (0.3 + i * 0.62), d = size * (1 - i / 15), [u, y] = [q * Math.cos(a) + k * size + -k * d * Math.cos(v), q * Math.sin(a) + k * d * Math.sin(v)], e = W.point(o[0] + u, o[1] + Math.max(0.01, y), z + 0.09); if (p) kit.bar(p, e, 0.01, C.ironDark, 3); p = e; } };
      for (const k of [-1, 1]) { curl(Math.PI / 2, 0.14, k, 0.15); for (const a of [0.5, 1.0]) curl(k > 0 ? a : Math.PI - a, r0 * 0.5, k, 0.11); }
    });
    for (const k of [-1, 1]) W.box(c + k * (r0 - 0.01) - 0.04, c + k * (r0 - 0.01) + 0.04, 0, top, jamb - 0.14, jamb + 0.005, C.oak, { back: true }); // no light between porch and jamb
    // the porch: its front, then the slanting sides, drawn along one path
    const path = [[c - r0, jamb], [c - w / 2 - 0.05, front], [c + w / 2 + 0.05, front], [c + r0, jamb]].map(([s, q]) => W.point(s, 0, q).slice(0, 2)), P = kit.wall(path), t = P.at, L = P.length, back = [W.point(c + r0, 0, z).slice(0, 2), W.point(c - r0, 0, z).slice(0, 2)];
    kit.flat([...path, ...back], top, C.oak); kit.flat([...path, ...back], ceil, C.oak, { down: true });
    P.rect(0, L, head, top, 0, C.oak); P.rect(0, L, head, ceil, -0.06, C.oak); P.poly([[t[1], head, 0], [t[2], head, 0], [t[2], head, -0.06], [t[1], head, -0.06]], C.oak);
    fine(() => { const h = top - head, y = (q) => head + h * q; P.moulding(0, L, [[head, 0], [head + 0.01, 0.04], [y(0.2), 0.05], [y(0.22), 0.01], [y(0.72), 0.01], [y(0.76), 0.06], [y(0.84), 0.07], [y(0.9), 0.13], [top, 0.14], [top, -0.1]], C.oak, { caps: false }); deck(0, L, y(0.25), y(0.7), 0.015, 'oakband', P);
      for (let i = 0; i < studs; i++) { const [e, m] = P.point(t[1] + (t[2] - t[1]) * (i + 0.7) / (studs + 0.4), 0, 0.1); kit.lathe(e, m, [[0.014, top], [0.02, top + 0.03], [0, top + 0.05]], C.blind, 5); } });
    for (let i = 0; i <= n; i++) { const s = c - w / 2 + w * i / n; W.box(s - 0.06, s + 0.06, 0, head, front - 0.07, front + 0.02, C.oak, { back: true }); W.box(s - 0.055, s + 0.055, head - 0.02, top + 0.13, front - 0.02, front + 0.16, C.oak); fine(() => { const [e, m] = W.point(s, 0, front + 0.05), y = (q) => head * q; kit.lathe(e, m, [[0.075, 0], [0.075, y(0.1)], [0.05, y(0.12)], [0.056, y(0.14)], [0.056, y(0.48)], [0.07, y(0.5)], [0.07, y(0.56)], [0.055, y(0.58)], [0.07, y(0.6)], [0.055, y(0.63)], [0.05, y(0.78)], [0.066, y(0.8)], [0.05, y(0.82)], [0.05, y(0.92)], [0.07, y(0.94)], [0.07, head]], C.oak, 8);
      for (let j = 0; j < 6; j++) { const q = y(0.825) + j * y(0.015), [x0, y0] = W.point(s - 0.045, 0, front + 0.085), [x1, y1] = W.point(s + 0.045, 0, front + 0.085); kit.bar([x0, y0, q], [x1, y1, q + 0.03], 0.009, C.oakDark, 3); } }); }
    for (const [a, b] of [[0, t[1]], [t[2], L]]) { P.rect(a, b, 0, head, 0, C.oak); P.rect(a, b, 0, head, -0.05, C.oakDark); fine(() => { const y = (q) => head * q, l = a + 0.05, r = b - 0.05; // a grille over a plain base, two rows of rosettes on a ledge, carved leaves above
      P.box(a, b, 0, y(0.13), 0, 0.04, C.oak); deck(l, r, y(0.16), y(0.5), 0.012, 'oakgrid', P); P.box(a, b, y(0.56), y(0.59), 0, 0.06, C.oak); deck(l, r, y(0.61), y(0.79), 0.012, 'oakrose', P); P.box(l, r, y(0.795), y(0.81), 0, 0.02, C.oak); deck(l, r, y(0.82), y(0.97), 0.012, 'oakleaf', P); }); }
    for (let i = 0; i < n; i++) {
      const l = c - w / 2 + w * i / n + 0.06, r = c - w / 2 + w * (i + 1) / n - 0.06, mid = (l + r) / 2, q = front - 0.04;
      if (i === open) { for (const [s, k] of [[l + 0.03, 1], [r - 0.03, -1]]) { const A = W.point(s, 0, q), B = W.point(s, 0, q - (r - l) / 2), leaf = kit.wall(k > 0 ? [A.slice(0, 2), B.slice(0, 2)] : [B.slice(0, 2), A.slice(0, 2)]); leafOf(leaf, 0, leaf.length, 0, head); } continue; }
      leafOf(W, l, mid - 0.005, q, head); leafOf(W, mid + 0.005, r, q, head); fine(() => { W.rect(mid - 0.02, mid + 0.02, 0, head, q - 0.01, C.oakDark); for (const k of [-1, 1]) { W.box(mid + k * 0.07 - 0.022, mid + k * 0.07 + 0.022, 0.8, 1.03, q + 0.02, q + 0.034, C.ironDark); W.box(mid + k * 0.07 - 0.009, mid + k * 0.07 + 0.009, 0.85, 0.97, q + 0.034, q + 0.07, C.blind); } });
    }
  };
  /** One leaf of a door: dark glass over one wide panel and four square ones. */
  const leafOf = (wall, l, r, z = 0, h = 2.44) => {
    wall.rect(l, r, 0.02, h, z, C.oak); wall.rect(l + 0.13, r - 0.11, 1.14, h - 0.14, z + 0.012, C.pane);
    fine(() => {
      wall.box(l + 0.1, r - 0.08, 1.08, 1.13, z, z + 0.03, C.oak);
      kit.pane([[l + 0.12, 1.14], [r - 0.12, 1.14], [r - 0.12, h - 0.14], [l + 0.12, h - 0.14]].map(([a, b]) => wall.point(a, b, z - 0.012)), C.daylight); // the same glass from within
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
    quoin(0, 1.62, 1); quoin(LA - 1.62, LA, -1);
    const right = op.map(([c, w]) => [2 * PAV.c - c, w]).reverse();
    // three polished columns between the bays on each side, and a slim jointed shaft against the block of the entrance
    const cols = [[6.25, 0.74], [10.9, 0.74], [15.55, 0.74], [20.2, 0.45]]; arcade(0, [[1.62, PAV.c - half, op], [PAV.c + half, LA - 1.62, right]], [...cols, ...cols.map(([s, h]) => [2 * PAV.c - s, h])]);
    for (const s of [6.25, 10.9, 15.55]) { column(s, 0.5); column(2 * PAV.c - s, 0.5); }
    for (const s of [20.2, 2 * PAV.c - 20.2]) column(s, 0.21, { z: -0.25, stone: C.granite });
    op.forEach(([c, w], i) => ironBay(c, w - 0.15, i === 0)); right.forEach(([c, w], i) => ironBay(c, w - 0.15, i === 0 || i === 3));
    rooms(0, [[4.6, 21.6], [32.8, LA - 4.6]]);
  }
  // the entrance
  portal(PAV.c, { half: PAV.half, r0: 2.9, r1: 4.5, spring: 2.95, z: PAV.z, top: 7.65, lattice: 4.55, jamb: true });
  W.rect(gap[0], gap[1], 7.6, 9.15, PAV.z, (light ? C.rock : C.bed)); fine(() => row(gap[0] - 0.03, gap[1] + 0.03, 1.05, (s, p, i) => { pillow(s - p / 2 + 0.01, s + p / 2 - 0.01, 7.68, 8.1, PAV.z, 0.07, C.rock, i); if (s < PAV.c - 4.6 || s > PAV.c + 4.6) pillow(s - p / 2 + 0.01, s + p / 2 - 0.01, 8.12, 8.6, PAV.z, 0.07, C.rock, i + 4); }));
  entablature(gap[0], gap[1], PAV.z, true); eyes(PAV.c, 4.28, PAV.z);
  for (const s of gap) for (const [y0, y1, m] of [[0, 9.15, light ? C.rock : C.bed], [9.15, 29.4, C.brick]]) W.poly([[s, y0, -0.96], [s, y0, PAV.z], [s, y1, PAV.z], [s, y1, y0 ? -0.1 : -0.96]], m);
  doors(PAV.c, 2.9, 2.95, { z: PAV.z - 1.02, front: 0.82, jamb: 0.28, n: 3, w: 4.5, open: 1, head: 2.2, top: 2.91 });
  { const z = PAV.z - 1.0, hole = [[PAV.c - 2.9, 0], [PAV.c - 2.9, 2.95], ...Array.from({ length: 33 }, (_, i) => { const a = Math.PI * (1 - i / 32); return [PAV.c + 2.9 * Math.cos(a), 2.95 + 2.9 * Math.sin(a)]; }), [PAV.c + 2.9, 0]]; for (let i = 0; i < hole.length - 1; i++) { const a = hole[i], b = hole[i + 1]; W.poly([[...a, z], [...b, z], [...b, z - 1.25], [...a, z - 1.25]], C.soffit); } }
  fine(() => { for (const k of [-1, 1]) { const s = PAV.c + k * (PAV.half - 0.32); carvedEnd(s, k); } });

  /** The carved block that ends the cornice over the entrance: curled leaves, kept general. */
  function carvedEnd(s, k) {
    const z = PAV.z;
    // a worn beast, one rough mass: the cornice runs out into its back, the head leans along the street over a heavy hanging paw.
    // each part is a capsule [a0, y0, a1, y1, radius, how far it stands out], `a` counted away from the centre of the front
    const PARTS = [[-0.56, 9.1, 0.02, 9.28, 0.15, 0.5], [-0.02, 9.24, 0.14, 9.23, 0.19, 0.6], [0.12, 9.18, 0.26, 9.1, 0.11, 0.58], [0.0, 9.1, 0.1, 8.86, 0.16, 0.52], [0.1, 8.86, 0.0, 8.62, 0.15, 0.48], [-0.34, 9.04, -0.26, 8.84, 0.2, 0.42], [-0.14, 9.1, -0.1, 8.84, 0.22, 0.44]];
    const near = (a, y, [a0, y0, a1, y1]) => { const l = (a1 - a0) ** 2 + (y1 - y0) ** 2, t = Math.max(0, Math.min(1, ((a - a0) * (a1 - a0) + (y - y0) * (y1 - y0)) / l)); return [a0 + t * (a1 - a0), y0 + t * (y1 - y0)]; };
    const rough = (i, j) => { const v = Math.sin(i * 12.9898 + j * 78.233 + k * 3.1) * 43758.5453; return v - Math.floor(v) - 0.5; }, step = 0.042, cols = 24, rows = 24;
    const G = Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: cols + 1 }, (_, i) => {
      let a = -0.66 + i * step + rough(i, j) * 0.012, y = 8.46 + j * step + rough(j, i + 40) * 0.012, h = 0, best = [-9];
      for (const p of PARTS) { const q = near(a, y, p), d = p[4] - Math.hypot(a - q[0], y - q[1]); if (d > best[0]) best = [d, q, p[4]]; if (d > 0) h += (p[5] * Math.sqrt(Math.min(1, 2.2 * d / p[4]) * 0.45 + 0.55 * (1 - (1 - d / p[4]) ** 2))) ** 6; }
      if (best[0] <= 0) { if (best[0] < -step * 1.45) return null; const [d, q, r] = best, l = Math.hypot(a - q[0], y - q[1]), f = r / l; void d; return [q[0] + (a - q[0]) * f, q[1] + (y - q[1]) * f, q[0] + (a - q[0]) * f > -0.28 ? -0.52 : 0, true]; }
      const gape = Math.hypot((a - 0.27) / 0.1, (y - 9.07) / 0.035), eye = Math.hypot(a - 0.1, y - 9.3);
      return [a, y, h ** (1 / 6) + rough(i + 7, j) * 0.022 - (gape < 1 ? 0.13 : 0) - (eye < 0.035 ? 0.05 : 0)];
    }));
    const pt = ([a, y, h]) => W.point(s + k * (0.46 + 0.6 * a), 8.97 + 0.68 * (y - 9), z + (h > 0 ? h * 0.85 : h)); // it wraps the corner of the centre, half beyond it
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const q = [G[j][i], G[j][i + 1], G[j + 1][i + 1], G[j + 1][i]].filter(Boolean); if (q.length < 3 || q.every((p) => p[3])) continue; if (k < 0) q.reverse(); const p = q.map(pt); kit.tri(p[0], p[1], p[2], C.rocks[2]); if (p[3]) kit.tri(p[0], p[2], p[3], C.rocks[2]); }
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
      if (light) { B.rect(0, B.length, low, y1 + 0.12, 0, C.tc); ops.forEach((o) => sash(B, o.s - o.w / 2, o.s + o.w / 2, y0, y1 - 0.1, 0.03)); } else if (i === 1) { // the four arches stand under a shallow hood, with a dark space over it beneath the string course
        const m = B.length / 2, hood = (q) => Array.from({ length: 13 }, (_, n) => { const t = 1 - n / 6; return [m + 2.47 * t, 16.07 + q + 0.4 * (1 - t * t)]; }), h = hood(0);
        B.skin({ ring: [[0, low], [B.length, low], [B.length, 16.07], ...h, [0, 16.07]] }, C.tc, ops, { z: 0 });
        h.slice(1).forEach((p, n) => { const o = h[n]; B.poly([[...p, 0], [...o, 0], [...o, 0.07], [...p, 0.07]].reverse(), C.tc); B.poly([[...p, 0.07], [...o, 0.07], [o[0], o[1] + 0.11, 0.07], [p[0], p[1] + 0.11, 0.07]].reverse(), C.tcLight); B.poly([[p[0], p[1] + 0.11, 0.07], [o[0], o[1] + 0.11, 0.07], [o[0], o[1] + 0.11, -0.4], [p[0], p[1] + 0.11, -0.4]].reverse(), C.tc); });
        B.rect(0, B.length, 16.05, 16.75, -0.36, C.tcDark); B.poly([[0, 16.73, -0.36], [B.length, 16.73, -0.36], [B.length, 16.73, 0.08], [0, 16.73, 0.08]].reverse(), C.tcDark);
      } else B.skin({ y0: low, y1: y1 + 0.12 }, C.tc, ops, { z: 0 });
      if (!light) ops.forEach((o) => { const top = arched ? o.h - 0.42 : o.h; sash(B, o.s - o.w / 2, o.s + o.w / 2, y0, y0 + top + (arched ? 0 : 0.02), -0.218); if (arched) { B.poly(outline({ ...o, steps: 8 }).filter((p) => p[1] >= y0 + top - 1e-6).map((p) => [...p, -0.2]), C.light, undefined, [o.s - o.w / 2, y0 + top, o.w, 0.42]); B.box(o.s - o.w / 2, o.s + o.w / 2, y0 + top - 0.06, y0 + top + 0.05, -0.2, -0.11, C.tc); } fine(() => { if (arched) B.hood(o, { m: C.tc, w: 0.14, out: 0.05 }); }); });
      low = y1 + 0.12;
      fine(() => { for (let k = 0; k < 5; k++) { const [e, n] = B.point(t[k], 0, 0.02); kit.lathe(e, n, [[0.19, y0 - 0.1], [0.19, y0 + 0.12], [0.1, y0 + 0.42], [0.11, y1 - 0.5], [0.17, y1 - 0.3], [0.19, y1 - 0.1]], C.tc, 8); } });
      if (i === 4) { B.rect(0, B.length, low, 28.9, 0, C.tc); return; }
      if (i === 1) { if (light) B.rect(0, B.length, low, 16.75, 0, C.tc); B.moulding(0, B.length, [[16.72, 0], [16.78, 0.1], [16.92, 0.12], [16.94, 0.05], [17.24, 0.05], [17.27, 0.17], [17.4, 0.2], [17.5, 0.04], [17.5, 0]], C.tc, { caps: false }); deck(0, B.length, 16.95, 17.235, 0.055, 'run', B); low = 17.45; return; }
      B.rect(0, B.length, low - 0.04, next, 0.02, C.tc);
      deck(0, B.length, low + 0.3, next - 0.26, 0.026, 'diaper', B);
      // rolls above and below each panel run on into the piers and end in scrolls
      for (const y of [low + 0.2, next - 0.16]) {
        for (let k = 0; k < 4; k++) kit.bar([...at((k - 2) * bow.half / 2, 0.1), y], [...at((k - 1) * bow.half / 2, 0.1), y], 0.085, C.tc, light ? 4 : 6);
        for (const k of [-1, 1]) { const s = PAV.c + k * (bow.half + 0.02); const A = W.point(s, y, PAV.z + 0.04), E = W.point(s + k * 1.17, y, PAV.z + 0.06); kit.bar(A, E, 0.1, C.tc, light ? 4 : 6); if (light) W.box(s + k * 1.17 - 0.24, s + k * 1.17 + 0.24, y - 0.26, y + 0.26, PAV.z, PAV.z + 0.16, C.tc); fine(() => { disc(s + k * 1.17, y, 0.27, PAV.z, 0.19, C.tc, 12); knob(s + k * 1.17, y, 0.19, PAV.z + 0.18, 0.08, C.tcLight); }); }
      }
      low = next;
    });
  }
  // up each edge of it, a ringed shaft on a carved and pointed foot
  for (const k of [-1, 1]) {
    const s = PAV.c + k * 3.98, z = PAV.z, r = 0.25, [e, n] = W.point(s, 0, z + 0.06), ring = (y, h = 0.07) => [[r, y - h - 0.03], [r + 0.07, y - h], [r + 0.07, y + h], [r, y + h + 0.03]];
    if (light) { kit.lathe(e, n, [[r, 9.2], [r, 28.4]], C.tc, 6); continue; }
    W.box(s - 0.24, s + 0.24, 9.2, 9.34, z, z + 0.26, C.tc); W.box(s - 0.22, s + 0.22, 9.34, 10.5, z, z + 0.2, C.tc); deck(s - 0.19, s + 0.19, 9.36, 10.44, z + 0.205, 'cross');
    W.poly([[s - 0.22, 10.5, z + 0.2], [s + 0.22, 10.5, z + 0.2], [s, 10.95, z + 0.27]], C.tc); for (const q of [-1, 1]) W.poly([[s + q * 0.22, 10.5, z + 0.2], [s + q * 0.22, 10.5, z], [s, 10.95, z + 0.27]], C.tc);
    kit.lathe(e, n, [[r, 10.3], ...ring(12.17), ...ring(12.96), [r, 15.9], [r + 0.06, 15.95], [r + 0.06, 16.0], [r + 0.02, 16.03], [r + 0.1, 16.68], [r + 0.1, 16.74]], C.tc, 16);
    kit.lathe(e, n, [[r, 17.45], ...ring(20.42), ...ring(21.39), ...ring(24.32), ...ring(25.09), [r, 26.5], [r + 0.06, 26.55], [r + 0.06, 26.68], [r, 26.72], [r, 27.1], [r + 0.07, 27.15], [r + 0.03, 27.25], [r + 0.12, 28.4], [r + 0.12, 28.55]], C.tc, 16);
    wrap(e, n, r + 0.025, 16.04, r + 0.105, 16.67, 'pendant', 2, { steps: 7, v: [0.1, 0.9] }); wrap(e, n, r + 0.035, 27.26, r + 0.125, 28.39, 'pendant', 2, { steps: 7 });
    W.moulding(s - 0.42, s + 0.42, [[16.94, z + 0.05], [16.95, z + 0.36], [17.24, z + 0.36], [17.27, z + 0.44], [17.4, z + 0.46], [17.5, z + 0.3], [17.5, z]], C.tc); deck(s - 0.42, s + 0.42, 16.96, 17.23, z + 0.365, 'run');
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
    // each stem [x, y, width] in the plate's own pixels; a curl at either end is [centre x, centre y, way round, turns, boss]
    const STEMS = [
      { a: [2336, 2906, 1, 1.25, 17], p: [[2378, 2888, 42], [2332, 2838, 46], [2250, 2785, 46], [2150, 2727, 46], [2050, 2668, 46], [1950, 2610, 46], [1870, 2563, 48], [1800, 2520, 48], [1745, 2478, 52], [1700, 2430, 56], [1670, 2385, 50], [1655, 2340, 42], [1657, 2306, 38]], b: [1694, 2309, 1, 1.25, 17] },
      { a: [1629, 2935, -1, 1, 12], p: [[1604, 2918, 28], [1625, 2870, 36], [1665, 2800, 44], [1710, 2725, 56], [1742, 2690, 64], [1767, 2640, 50], [1785, 2580, 34], [1780, 2535, 24], [1745, 2505, 18], [1700, 2492, 14], [1668, 2484, 12]] },
      { a: [1656, 2453, 1, 0.8, 13], p: [[1633, 2458, 20], [1637, 2482, 26], [1662, 2506, 32], [1694, 2527, 36], [1704, 2556, 38], [1690, 2584, 36], [1666, 2602, 36]] },
      { p: [[1656, 2512, 20], [1632, 2530, 28], [1625, 2564, 32], [1642, 2598, 38], [1670, 2628, 42], [1688, 2660, 36], [1681, 2690, 26], [1662, 2706, 20]], b: [1650, 2688, 1, 0.8, 12] },
      { p: [[1684, 2796, 26], [1672, 2762, 26], [1644, 2750, 22]], b: [1645, 2772, -1, 0.8, 12] },
      { a: [1714, 2928, -1, 0.9, 14], p: [[1698, 2893, 34], [1740, 2890, 36], [1800, 2920, 40], [1870, 2952, 36], [1940, 2966, 28], [2000, 2955, 24], [2040, 2930, 26], [2072, 2897, 26], [2098, 2862, 22]] },
      { p: [[1812, 2925, 16], [1775, 2902, 32], [1744, 2868, 38], [1738, 2832, 36], [1758, 2802, 30], [1800, 2794, 26], [1833, 2815, 24]], b: [1803, 2841, 1, 1.5, 15] },
      { p: [[1712, 2748, 30], [1750, 2724, 34], [1800, 2722, 30], [1850, 2732, 26], [1905, 2757, 24]] },
      { p: [[1940, 2738, 20], [1984, 2748, 34], [2003, 2790, 30], [1994, 2830, 28], [1972, 2856, 20]] },
      { p: [[1955, 2848, 16], [1985, 2885, 38], [2025, 2925, 42], [2080, 2955, 36], [2130, 2965, 32], [2185, 2945, 34], [2225, 2916, 34], [2262, 2912, 30]], b: [2254, 2950, 1, 0.95, 13] },
      { p: [[1940, 2756, 14], [1900, 2764, 26], [1884, 2796, 34], [1915, 2828, 46], [1958, 2812, 46], [1962, 2776, 28], [1942, 2752, 14]] },
      { p: [[1964, 2800, 46], [1940, 2846, 52], [1908, 2885, 42], [1898, 2922, 32], [1918, 2950, 26]], b: [1945, 2932, -1, 0.75, 15] },
      { p: [[1872, 2676, 34], [1915, 2662, 30], [1950, 2675, 26]], b: [1940, 2706, 1, 0.9, 13] }, { p: [[1850, 2722, 18], [1900, 2712, 20], [1940, 2728, 24], [1990, 2724, 38], [2036, 2712, 32], [2064, 2688, 24]], b: [2050, 2665, -1, 0.75, 14] }, { p: [[1948, 2646, 22], [2000, 2668, 28], [2042, 2694, 18]] },
      { p: [[1826, 2722, 14], [1856, 2695, 30], [1878, 2655, 40], [1884, 2620, 34], [1864, 2591, 26]], b: [1832, 2606, -1, 0.85, 13] }, { p: [[1768, 2688, 34], [1810, 2665, 32], [1850, 2640, 24], [1874, 2622, 12]] },
      { p: [[1800, 2428, 14], [1766, 2432, 24], [1738, 2412, 22]], b: [1757, 2383, 1, 0.75, 13] }, { p: [[1800, 2442, 16], [1768, 2455, 34], [1754, 2484, 28], [1766, 2504, 20]], b: [1783, 2488, -1, 0.65, 13] },
      { a: [1837, 2378, 1, 0.7, 13], p: [[1810, 2388, 18], [1814, 2425, 32], [1846, 2452, 44], [1890, 2456, 48], [1928, 2476, 42], [1924, 2506, 34], [1900, 2512, 30]] }, { p: [[1868, 2480, 34], [1884, 2512, 42], [1904, 2542, 32], [1906, 2568, 22]], b: [1883, 2560, 1, 0.75, 11] },
      { p: [[1852, 2412, 16], [1900, 2396, 26], [1950, 2415, 28], [1975, 2460, 28], [1968, 2510, 28], [1935, 2552, 26]] }, { p: [[1972, 2444, 18], [1960, 2410, 18]], b: [1981, 2392, 1, 0.7, 11] },
      { a: [2146, 2743, 1, 0.7, 14], p: [[2126, 2727, 22], [2102, 2750, 30], [2098, 2788, 36], [2128, 2826, 46], [2175, 2852, 48], [2202, 2890, 46], [2190, 2930, 34]] }, { p: [[2150, 2842, 30], [2117, 2868, 32], [2115, 2905, 36], [2138, 2935, 28], [2137, 2960, 18]], b: [2117, 2960, 1, 0.55, 13] },
      { p: [[2208, 2914, 14], [2256, 2894, 38], [2284, 2850, 30], [2273, 2812, 26]], b: [2245, 2825, -1, 1.2, 15] }, { p: [[2012, 2732, 36], [2037, 2775, 38], [2037, 2820, 28], [2046, 2852, 20]], b: [2068, 2858, -1, 0.6, 14] }];
    const BOSS = [[1720, 2796, 13]], EYES = [[1862, 2466, 11], [1903, 2478, 10], [2120, 2843, 12], [1900, 2847, 11], [1686, 2605, 12]], U = ([x, y]) => [(x - 1549) / 0.5333, (y - 2310) / 0.5333 + 205];
    const curl = (p, [x, y, way, turns, r]) => { const a0 = Math.atan2(p[1] - y, p[0] - x), d = Math.hypot(p[0] - x, p[1] - y), n = Math.round(11 * turns); return Array.from({ length: n }, (_, i) => { const t = (i + 1) / n, a = a0 + way * 2 * Math.PI * turns * t, q = d * (1 - t) + r * 0.7 * t; return [x + q * Math.cos(a), y + q * Math.sin(a), p[2] * (1 - t) + r * 0.9 * t, 1]; }); };
    for (const k of [-1, 1]) {
      const g = G(k); for (const [x, y0, y1] of steps) { const a = [c, g(x, 0)[0]].sort((p, q) => p - q); W.rect(a[0], a[1], g(0, y1)[1], g(0, y0)[1], z + 0.012, C.brickDark); }
      fine(() => STEMS.forEach(({ a, p, b }) => {
        const line = [...(a ? curl(p[0], a).reverse() : []), ...p, ...(b ? curl(p[p.length - 1], b) : [])];
        stem(line.map(([x, y, w, c]) => [...g(...U([x, y])), w * 1.12 / 189.3, c]), z + 0.015, 0.2, C.tcLight, -k);
        for (const [x, y, , , r] of [a, b].filter(Boolean)) knob(...g(...U([x, y])), r / 189.3, z + 0.03, 0.22, C.tcLight);
      }));
      fine(() => { for (const [x, y, r] of BOSS) knob(...g(...U([x, y])), r / 189.3, z + 0.03, 0.16, C.tcLight); for (const [x, y, r] of EYES) { const q = g(...U([x, y])); W.poly(Array.from({ length: 10 }, (_, i) => { const t = 2 * Math.PI * i / 10; return [q[0] + r / 189.3 * Math.cos(t), q[1] + r / 189.3 * Math.sin(t), z + 0.222]; }), C.tcDark); } });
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
      wrap(a, b, q + 0.035, 49.33, q + 0.035, 49.66, 'neck', 9, { steps: 3 }); fluted(a, b, q - 0.06, 42.1, 47.3);
      kit.lathe(a, b, [[q - 0.06, 47.2], [q, 47.35], [q + 0.2, 47.55], [q + 0.22, 47.75], [q, 47.82], [q - 0.02, 49.1], [q + 0.03, 49.2], [q, 49.3], [q + 0.03, 49.68], [q + 0.17, 49.8], [q + 0.2, 50.0], [q + 0.04, 50.1]], C.tc, segs);
      kit.lathe(a, b, [[q, 50.06], [q, 51.1], [q + 0.06, 51.2]], C.tc, segs);
      fine(() => { for (let i = 0; i < 8; i++) kit.at(a, b, 45 * i + 22.5, () => { const w = Math.PI / 8; cup((t, v, o) => { const d = q + o * 0.75, f = t * w; return [d * Math.cos(f), d * Math.sin(f), 50.06 + v * 1.2]; }); }); });
      kit.flat(Array.from({ length: segs }, (_, i) => [a + q * Math.cos(2 * Math.PI * i / segs), b + q * Math.sin(2 * Math.PI * i / segs)]), 51.3, C.tc);
      kit.lathe(a, b, [[q - 0.04, 51.3], [q - 0.04, 51.72]], C.tc, segs);
      dome(a, b, 0.84, 51.9, 2.98);
    }
  }

  // ================================================================ Adams Street
  front(S.north, AD, ADAMS);
  {
    const b = S.north, u = (v) => b + fromEast(v), half = 4.08, entry = [fromEast(ENTRY) - half, fromEast(ENTRY) + half];
    quoin(b, b + 1.62, 1); quoin(b + AD - 1.62, b + AD, -1);
    const op = [[3.95, 3.7], [8.85, 3.6], [14.85, 5.1], [20.9, 3.7], [25.6, 3.5], [30.05, 3.3], [42.45, 3.5], [47.1, 3.6]].map(([c, w]) => [fromEast(c), w]).sort((p, q) => p[0] - q[0]);
    arcade(b, [[1.62, entry[0], op.filter(([c]) => c < entry[0])], [entry[1], AD - 1.62, op.filter(([c]) => c > entry[1])]], [[6.5, 0.74], [23.3, 0.74], [27.9, 0.74], [44.8, 0.74], [11.5, 1.115], [18.2, 1.115]].map(([v, h]) => [fromEast(v), h]));
    for (const v of [6.5, 23.3, 27.9, 44.8]) column(u(v), 0.5);
    for (const v of [11.5, 18.2]) column(u(v), 0.5, { long: 0.75 });
    op.forEach(([c, w]) => ironBay(b + c, w - 0.15, Math.abs(c - fromEast(3.95)) < 0.1 || Math.abs(c - fromEast(47.1)) < 0.1 || w > 5));
    const c = u(ENTRY), z = 0.18;
    // wall over the entrance stands under a low window of two lights with a stub column between
    portal(c, { half, r0: 2.02, r1: 2.95, spring: 2.5, z, top: 5.3, jamb: false, shaft: { in: 0.24, r: 0.215, out: -0.02, top: 6.26 } });
    W.face([[c - half, 5.28], [c + half, 5.28], [c + half, 9.15], [c - half, 9.15]], z, (light ? C.rock : C.bed), [[[c - 2.2, 5.74], [c + 2.2, 5.74], [c + 2.2, 7.5], [c - 2.2, 7.5]]]);
    reveal([[c - 2.2, 5.74], [c + 2.2, 5.74], [c + 2.2, 7.5], [c - 2.2, 7.5]], z, z - 0.55, C.granite);
    for (const k of [-1, 1]) { const a = [c + k * 0.24, c + k * 2.2].sort((p, q) => p - q); plateGlass(W, a[0], a[1], 5.8, 7.02, z - 0.5); W.rect(a[0], a[1], 7.0, 7.5, z - 0.46, C.oakDark); fine(() => { W.box(a[0], a[1], 5.74, 5.84, z - 0.52, z - 0.4, C.frame); W.box(a[0], a[1], 6.96, 7.02, z - 0.52, z - 0.42, C.frame); }); }
    { const [e, n] = W.point(c, 0, z - 0.24); kit.lathe(e, n, [[0.26, 5.74], [0.26, 5.98], [0.3, 6.0], [0.3, 6.15], [0.22, 6.2], [0.22, 6.72], [0.27, 6.76], [0.23, 6.8], [0.26, 7.1], [0.33, 7.2]], C.granite, light ? 6 : 12); W.box(c - 0.32, c + 0.32, 7.18, 7.5, z - 0.5, z + 0.1, C.granite); wrap(e, n, 0.25, 6.8, 0.345, 7.2, 'acanthus', 4); fine(() => W.moulding(c - 0.42, c + 0.42, [[7.18, z + 0.02], [7.24, z + 0.1], [7.36, z + 0.14], [7.5, z + 0.2], [7.5, z - 0.3]], C.granite)); fine(() => pillow(c - 0.27, c + 0.27, 5.78, 5.98, z + 0.02, 0.05, C.rock, 2)); }
    W.moulding(c - 3.37, c + 3.37, [[5.28, z], [5.34, z + 0.1], [5.46, z + 0.12], [5.5, z + 0.24], [5.72, z + 0.28], [5.74, z]], C.granite);
    W.box(c - 2.25, c + 2.25, 7.5, 7.86, z - 0.1, z + 0.08, C.granite); deck(c - 2.25, c + 2.25, 7.51, 7.85, z + 0.085, 'links'); 
    for (const k of [-1, 1]) { // capped piers beside the window, canted at the sides under a straight, square-ended top
      const plan = [[2.24, -0.08], [2.67, 0.2], [3.7, 0.2], [4.04, -0.02]].map(([a, o]) => [c + k * a, z + o]); if (k < 0) plan.reverse();
      const N = kit.wall(plan.map(([s, o]) => W.point(s, 0, o).slice(0, 2))), T = N.at, L = N.length;
      N.rect(0, L, 5.7, 6.26, -0.06, C.granite); N.moulding(0, L, [[6.24, -0.06], [6.27, 0.05], [6.31, 0.06], [6.34, 0], [6.76, 0], [6.78, 0.05], [6.83, 0.05], [6.84, 0.02], [6.87, 0.06], [6.91, 0.06], [6.92, -0.03], [7.35, -0.03]], C.granite, { caps: false });
      const q = [c + k * 2.12, c + k * 4.23].sort((a, b) => a - b), CAP = [[7.33, -0.1], [7.33, 0.27], [7.35, 0.3], [7.44, 0.3], [7.455, 0.23], [7.48, 0.23], [7.5, 0.34], [7.575, 0.36], [7.59, 0]]; W.moulding(q[0], q[1], CAP.map(([y, o]) => [y, z + o]), C.granite);
      { const s = c + k * half, p = [W.point(s, 0, -0.94).slice(0, 2), W.point(s, 0, z + 0.02).slice(0, 2)], F = kit.wall(k < 0 ? p : p.reverse()); F.moulding(0, F.length, CAP.map(([y, o]) => [y, Math.max(0, o - 0.21)]), C.granite, { caps: false }); }
      fine(() => {
        const mid = (T[1] + T[2]) / 2; for (const [p, q] of [[T[1] + 0.2, mid - 0.01], [mid + 0.01, T[2] - 0.2]]) pillow(p, q, 5.95, 6.22, -0.07, 0.09, C.rock, q * 50 | 0, N); N.rect(0, L, 5.9, 5.915, -0.055, C.joint);
        pillow(T[1] + 0.04, T[2] - 0.04, 6.95, 7.31, -0.03, 0.1, C.rock, 23 + k, N);
        for (const [a, e, f] of [[2.67, 2.24, 2.15], [3.7, 4.04, 4.2]]) { const S = (v) => c + k * v; bracket([[S(a), z + 0.19], [S((a + e) / 2), z + 0.07], [S(e), z - 0.08]], [[S(a), z + 0.26], [S(f), z + 0.26], [S(f), z - 0.08]], 6.91, 7.335); }
        // over the cap one tall rough course; over the window only a strip shows
        for (const [a, b, y] of [[2.2, 2.83, 1], [2.83, 3.77, 2], [3.77, 4.12, 3]]) { const [l, r] = [c + k * a, c + k * b].sort((p, v) => p - v); pillow(l + 0.01, r - 0.01, 7.6, 8.57, z, 0.13, C.rock, y * 5 + k); }
        flank(c + k * half, k, -0.9, z + 0.01, 7.6, 8.57, 0.97);
      });
    }
    for (const k of [-1, 1]) { const [e, m] = W.point(c + k * 3.34, 0, z + 0.16); kit.lathe(e, m, [[0, 5.46], [0.12, 5.52], [0.15, 5.6], [0.12, 5.7], [0, 5.75]], C.granite, light ? 5 : 9); }
    fine(() => row(c - 2.19, c + 2.19, 1.0, (s, p, i) => pillow(s - p / 2 + 0.01, s + p / 2 - 0.01, 7.88, 8.0, z, 0.05, C.rock, i)));
    eyes(c, 3.02, z);
    for (const s of [c - half, c + half]) W.poly([[s, 0, -0.96], [s, 0, z], [s, 9.15, z], [s, 9.15, -0.96]], (light ? C.rock : C.bed));
    doors(c, 2.02, 2.5, { z: z - 1.6, front: 0.62, jamb: 0.25, n: 2, w: 2.89, open: 1, head: 2.1, top: 2.31, studs: 6 });
    rooms(b, [[entry[0], entry[1], true], [fromEast(46.3), entry[0] - 0.1], [entry[1] + 0.1, fromEast(4.6)]]);
    { const q = z - 1.0, hole = [[c - 2.02, 0], [c - 2.02, 2.5], ...Array.from({ length: 33 }, (_, i) => { const a = Math.PI * (1 - i / 32); return [c + 2.02 * Math.cos(a), 2.5 + 2.02 * Math.sin(a)]; }), [c + 2.02, 0]]; for (let i = 0; i < hole.length - 1; i++) { const a = hole[i], d = hole[i + 1]; W.poly([[...a, q], [...d, q], [...d, q - 0.65], [...a, q - 0.65]], C.soffit); } }
    fine(() => { for (const k of [-1, 1]) { // beside the window over the entrance a carved leaf cushion on a block, and a smooth strip above it
      const X = (q) => c + k * (2.63 + q * 0.3), box = (a, d, y0, y1, out, m) => W.box(Math.min(X(a), X(d)), Math.max(X(a), X(d)), y0, y1, 0, out, m); box(0, 1, 9.2, 9.58, 0.2, C.tc); box(0.04, 0.9, 9.58, 11.95, 0.03, C.tcLight);
      const P = Array.from({ length: 9 }, (_, i) => { const t = Math.PI / 2 * i / 8; return [Math.sin(t), 9.58 + 0.29 * Math.cos(t) ** 0.8]; }), uv = A.cushion, U = ([a, y]) => [uv[0] + (uv[2] - uv[0]) * (k < 0 ? 1 - a : a), uv[1] + (uv[3] - uv[1]) * (y - 9.58) / 0.3];
      for (let i = 0; i < 8; i++) { const [a, d] = [P[i], P[i + 1]], f = [[a[0], 9.58], [d[0], 9.58], d, a]; if (k < 0) f.reverse(); if (uv) kit.figured(f.map(([q, y]) => W.point(X(q), y, 0.19)), f.map(U)); W.poly([[X(a[0]), a[1], 0], [X(d[0]), d[1], 0], [X(d[0]), d[1], 0.19], [X(a[0]), a[1], 0.19]], C.tcMid); }
      W.poly([[X(0), 9.58, 0], [X(0), 9.87, 0], [X(0), 9.87, 0.19], [X(0), 9.58, 0.19]], C.tcMid);
    } });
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
