// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Inside the Rookery as Burnham & Root left it in 1888: the LaSalle Street vestibule and elevator hall,
 * the passage from Adams Street, the glass-roofed court with its gallery, grand stair, double stair and
 * the foot of the oriel stair, and the white glazed brick light court above the glass.
 *
 * Plan: HABS IL-1030 sheets 2 and 3 (1967). Heights and ironwork: two plates of the court and one of the
 * vestibule in the Inland Architect, July 1888, whose cameras were solved together against that plan.
 * Wright's marble and gilding of 1905-07 and the changes of 1931 are not here.
 * Everything below is laid out in (s, u, y): s metres south of Adams, u metres east of LaSalle.
 */
import { mat, FAMILY as F } from '../city-kit-1893.js';

/** The light court's wall line, [s, u]. */
export const COURT = { ring: [[16.05, 18.1], [18.3, 15.95], [35.7, 15.95], [38.05, 18.1], [38.05, 35.15], [16.05, 35.15]] };

const MID = 27.05;                     // the axis of the court, lobby and stairs
const Y = { gallery: 3.5, ring: 7.85, eave: 7.05, west: 6.9, spring: 9.2, ridge: 9.85, landing: 6.1, second: 8.5 };
const K = {
  iron: mat('#3b342d', F.signpaint), ironMid: mat('#665b4d', F.signpaint), relief: mat('#51473c', F.signpaint), roof: mat('#5d564c', F.signpaint), girder: mat('#9a9284', F.signpaint), girderDark: mat('#6b6458', F.signpaint),
  marble: mat('#cfc9bc', F.signpaint), marbleDim: mat('#b3ac9e', F.signpaint), marbleDark: mat('#8c8577', F.signpaint), tread: mat('#d2ccbe', F.carved), riser: mat('#857c69', F.signpaint),
  carpet: mat('#5c554a', F.signpaint), pane: mat('#a6a193', F.signpaint), mosaic: mat('#bbb5a6', F.signpaint), line: mat('#5f594e', F.signpaint), ground: mat('#6e5527', F.signpaint), scroll: mat('#cfc6b0', F.signpaint), fascia: mat('#857c6c', F.signpaint), oak: mat('#4a3021', F.signpaint), oakDark: mat('#2f1f16', F.signpaint), frost: mat('#b9b5a8', F.signpaint), dark: mat('#26231f', F.signpaint), dim: mat('#4b463d', F.signpaint),
  plaster: mat('#cdc6b6', F.signpaint), panel: mat('#fbf5e6', F.signpaint), sky: mat('#f4f6f2', F.signpaint), bar: mat('#6d675d', F.signpaint), lamp: mat('#efe9d8', F.signpaint), gilt: mat('#8a7347', F.carved),
  tile: mat('#c9c8bf', F.carved), joint: mat('#a9a79d', F.carved), tc: mat('#b9b2a2', F.carved), frame: mat('#3a342d', F.signpaint), night: mat('#39403f', F.signpaint),
};
const P = (s, u, y) => [u, -s, y];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const mirror = (q) => q.map(([s, ...r]) => [2 * MID - s, ...r]);

export function drawCourt(kit, { A, wrap, ROW, ENTRY }) {
  const { light, M } = kit, fine = kit.fine, painted = (name) => A[name];
  /** A wall along [s, u] points; its face looks to the right of travel. */
  const wall = (pts, o) => { const B = kit.wall(pts.map(([s, u]) => [u, -s]), o); if (light) B.moulding = (a, b, p, m) => { const q = p.reduce((v, w) => (w[1] > v[1] ? w : v)); B.poly([[a, p[0][0], 0], [b, p[0][0], 0], [b, q[0], q[1]], [a, q[0], q[1]]], m); }; return B; };
  const quad = (a, b, c, d, m) => kit.quad(P(...a), P(...b), P(...c), P(...d), m);
  const bar = (a, b, r, m, n = 4) => kit.bar(P(...a), P(...b), r, m, n);
  const post = (s, u, prof, m, n = 10) => { if (!light) { kit.lathe(u, -s, prof, m, n); return; } const q = prof[Math.floor(prof.length / 2)][0] * 1.7, y = prof.map((p) => p[1]); if (q > 0.1) kit.box(u, -s, q, q, Math.min(...y), Math.max(...y), m); };
  const row = (a, b, pitch, f) => { const n = Math.max(1, Math.round((b - a) / pitch)), p = (b - a) / n; for (let i = 0; i < n; i++) f(a + (i + 0.5) * p, p, i); };
  const arc = (cs, cu, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cs + r * Math.cos(a), cu + r * Math.sin(a)]; });
  const wander = (k) => { const v = Math.sin(k * 12.9898) * 43758.5453; return v - Math.floor(v); };

  // ---------------------------------------------------------------- painted work: ironwork, leaded glass, marble, mosaic
  /** A run of ornament standing on the line a-b, from `lo` to `hi` above it; `tiles` repeats, or as many as fit. */
  const strip = (a, b, lo, hi, name, tiles) => {
    const uv = light ? null : A[name]; if (!uv) return; const [w, h] = A.size[name], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = tiles ?? Math.max(1, Math.round(l / (w * Math.min(1.6, (hi - lo) / h)))), up = (q, v) => P(q[0], q[1], q[2] + v);
    for (let i = 0; i < n; i++) { const p = mix(a, b, i / n), q = mix(a, b, (i + 1) / n); kit.figured([up(p, lo), up(q, lo), up(q, hi), up(p, hi)], uv); }
  };
  /** A flat convex polygon of [s, u, y] wearing tiles of `names` (one picked for each cell) square to its own plane. */
  const clad = (pts, names, { turn = false, x: ax = null, z: az = null, o = [0, 0, 0], scale = 1 } = {}) => {
    if (light) return; const list = [names].flat(), [w, h] = A.size[list[0]].map((v) => v * scale), sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; let n = [0, 0, 0]; for (let i = 1; i < pts.length - 1; i++) n = n.map((v, k) => v + cross(sub(pts[i], pts[0]), sub(pts[i + 1], pts[0]))[k]); n = unit(n);
    let x = Math.abs(n[2]) > 0.98 ? [1, 0, 0] : unit([-n[1], n[0], 0]); let z = unit(cross(n, x)); if (z[2] < -1e-6) z = z.map((v) => -v); if (turn) [x, z] = [z, x]; if (ax) [x, z] = [ax, az];
    const poly = pts.map((p) => [dot(sub(p, o), x), dot(sub(p, o), z), p]), us = poly.map((p) => p[0] / w), vs = poly.map((p) => p[1] / h);
    const half = (q, k, edge, sign) => { const o = []; q.forEach((a, i) => { const b = q[(i + 1) % q.length], da = (a[k] - edge) * sign, db = (b[k] - edge) * sign; if (da >= 0) o.push(a); if (da * db < 0) { const t = da / (da - db); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, mix(a[2], b[2], t)]); } }); return o; };
    for (let j = Math.floor(Math.min(...vs) + 1e-6); j < Math.max(...vs) - 1e-6; j++) { let band = half(half(poly, 1, j * h, 1), 1, (j + 1) * h, -1); if (band.length < 3) continue; const a = Math.min(...band.map((p) => p[0])) / w, b = Math.max(...band.map((p) => p[0])) / w;
      for (let i = Math.floor(a + 1e-6); i < b - 1e-6; i++) { const q = half(half(band, 0, i * w, 1), 0, (i + 1) * w, -1); if (q.length < 3) continue; const uv = A[list[Math.floor(wander(i * 7 + j * 13 + 3) * list.length) % list.length]]; if (!uv) return;
        kit.figured(q.map((p) => P(...p[2])), q.map((p) => [uv[0] + (uv[2] - uv[0]) * (p[0] / w - i), uv[1] + (uv[3] - uv[1]) * (p[1] / h - j)])); } }
  };
  const SLABS = ['slab0', 'slab1', 'slab2'];

  // ---------------------------------------------------------------- iron pieces
  /** A pierced girder from a to b (its bottom edge), h deep, standing upright: two chords and a row of rings. */
  const girder = (a, b, h, m, { flange = 0.13, cell = 0.82 } = {}) => {
    const up = (q, v) => [q[0], q[1], q[2] + v], band = (v0, v1) => quad(up(a, v0), up(b, v0), up(b, v1), up(a, v1), m);
    if (light) { band(0, h); return; }
    band(0, h * 0.13); band(h * 0.87, h);
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / d * flange / 2, (b[0] - a[0]) / d * flange / 2], off = (q, k, v) => [q[0] + n[0] * k, q[1] + n[1] * k, q[2] + v];
    for (const v of [0, h]) quad(off(a, -1, v), off(b, -1, v), off(b, 1, v), off(a, 1, v), m);
    const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), N = Math.max(1, Math.round(l / (h * cell))), r = h * 0.32;
    for (let i = 0; i < N; i++) { const t = (i + 0.5) / N, at = (q, k) => { const w = 2 * Math.PI * k / 8; return up(mix(a, b, t + q * Math.cos(w) / l), h / 2 + q * Math.sin(w)); };
      // a plate with a round hole: from the hole's edge out to the edge of its cell
      const c = l / N / 2, e = h * 0.37, out = (k) => { const w = 2 * Math.PI * k / 8, x = Math.cos(w), v = Math.sin(w), q = Math.min(c / Math.max(1e-6, Math.abs(x)), e / Math.max(1e-6, Math.abs(v))); return up(mix(a, b, t + q * x / l), h / 2 + q * v); }, corner = (x, v) => up(mix(a, b, t + x * c / l), h / 2 + v * e);
      for (let k = 0; k < 8; k++) quad(out(k), out(k + 1), at(r, k + 1), at(r, k), m);
      for (const [x, v, k] of [[1, 1, 0], [-1, 1, 2], [-1, -1, 4], [1, -1, 6]]) { kit.tri(P(...out(k)), P(...corner(x, v)), P(...out(k + 1)), m); kit.tri(P(...out(k + 1)), P(...corner(x, v)), P(...out(k + 2)), m); } }
  };
  /** A railing along [s, u, y] points: turned newels, hand rail, panels of open scrollwork and a foot. */
  const railing = (path, { h = 0.92, step = 0.42, newels = [], m = K.iron, panel = 0.7, hand = K.ironMid } = {}) => {
    const q = [path[0]]; for (let i = 0; i < path.length - 1; i++) { const l = Math.hypot(path[i + 1][0] - path[i][0], path[i + 1][1] - path[i][1]), n = light ? 1 : Math.max(1, Math.round(l / step)); for (let k = 1; k <= n; k++) q.push(mix(path[i], path[i + 1], k / n)); }
    const up = (a, v) => [a[0], a[1], a[2] + v];
    for (let i = 0; i < q.length - 1; i++) {
      const [a, b] = [q[i], q[i + 1]];
      if (light) { quad(up(a, h - 0.06), up(b, h - 0.06), up(b, h), up(a, h), hand); continue; }
      bar(up(a, h), up(b, h), 0.035, hand, 4);
      bar(up(a, panel), up(b, panel), 0.014, m, 3); quad(up(a, 0.03), up(b, 0.03), up(b, 0.1), up(a, 0.1), m);
      bar(up(a, 0), up(a, h), 0.014, m, 3); strip(a, b, 0.1, panel, 'lace', 1);
    }
    if (!light) bar(up(q[q.length - 1], 0), up(q[q.length - 1], h), 0.02, m, 3);
    for (const [s, u, y] of newels) newel(s, u, y);
  };
  const newel = (s, u, y, h = 1.22) => { if (light) return; kit.prism([[u - 0.09, -s - 0.09], [u + 0.09, -s - 0.09], [u + 0.09, -s + 0.09], [u - 0.09, -s + 0.09]], y - 0.3, y + h - 0.16, K.iron); post(s, u, [[0.11, y + h - 0.18], [0.12, y + h - 0.12], [0.05, y + h - 0.09], [0.09, y + h - 0.02], [0.08, y + h + 0.05], [0, y + h + 0.1]], K.iron, 8); };
  /** A cast column: ringed shaft, patterned drum, leafy cap. */
  const column = (s, u, y0, y1, r = 0.17, m = K.iron) => {
    if (light) { kit.box(u, -s, 2 * r, 2 * r, y0, y1, m); return; }
    post(s, u, [[r + 0.1, y0], [r + 0.1, y0 + 0.14], [r + 0.03, y0 + 0.2], [r + 0.03, y0 + 0.75], [r + 0.07, y0 + 0.79], [r, y0 + 0.86], [r, y1 - 0.75], [r + 0.05, y1 - 0.72], [r, y1 - 0.68], [r + 0.01, y1 - 0.42], [r + 0.06, y1 - 0.38], [r + 0.02, y1 - 0.34], [r + 0.17, y1 - 0.08], [r + 0.17, y1]], m, 12);
    fine(() => { wrap(u, -s, r + 0.033, y0 + 0.21, r + 0.033, y0 + 0.74, 'stipple', 4, { steps: 3, rows: 2 }); wrap(u, -s, r + 0.025, y1 - 0.33, r + 0.172, y1 - 0.09, 'fascia', 5, { steps: 2 }); });
  };

  // ---------------------------------------------------------------- glass roofs
  const cut = (poly, axis, v) => { const o = []; poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]; if ((a[axis] - v) * (b[axis] - v) < 0) { const t = (v - a[axis]) / (b[axis] - a[axis]); o.push(a[1 - axis] + (b[1 - axis] - a[1 - axis]) * t); } }); return o.length > 1 ? [Math.min(...o), Math.max(...o)] : null; };
  /** One plane of roof glass. The first two points are its lower edge; bars run up from it. */
  const glazed = (pts, { purlin = true, glass = K.sky } = {}) => {
    kit.pane(pts.map((q) => P(...q)), glass); if (light) return;
    const [a, b] = pts, l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), x = b.map((v, i) => (v - a[i]) / l), c = pts.reduce((v, q) => v.map((w, i) => w + q[i] / pts.length), [0, 0, 0]);
    let z = c.map((v, i) => v - a[i]); const k = z.reduce((v, w, i) => v + w * x[i], 0); z = z.map((v, i) => v - k * x[i]); const zl = Math.hypot(...z); z = z.map((v) => v / zl);
    const flat = pts.map((q) => { const d = q.map((v, i) => v - a[i]); return [d.reduce((v, w, i) => v + w * x[i], 0), d.reduce((v, w, i) => v + w * z[i], 0)]; }), at = (p, q, dy = -0.015) => [0, 1, 2].map((i) => a[i] + x[i] * p + z[i] * q + (i === 2 ? dy : 0));
    const xs = flat.map((p) => p[0]), zs = flat.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z1 = Math.max(...zs);
    // small squares of lead between the bars, all set from the middle of the lower edge
    const T = 0.9, m0 = (x0 + x1) / 2 + T / 2; clad(pts, 'leads', { x, z, o: a.map((v, i) => v + x[i] * m0) });
    for (let v = m0 + T * Math.ceil((x0 - m0) / T + 0.05); v < x1 - 0.05; v += T) { const r = cut(flat, 0, v), w = 0.02; if (r) quad(at(v - w, r[0]), at(v + w, r[0]), at(v + w, r[1]), at(v - w, r[1]), K.bar); }
    for (let v = T; v < z1 - 0.05; v += T) { const r = cut(flat, 1, v); if (r) quad(at(r[0], v - 0.011), at(r[1], v - 0.011), at(r[1], v + 0.011), at(r[0], v + 0.011), K.bar); }
    if (!purlin) return;
    const v = z1 * (typeof purlin === 'number' ? purlin : 0.5), r = cut(flat, 1, v); if (!r) return;
    const w = r[1] - r[0], drop = (t) => 0.1 + 0.2 * Math.abs(2 * t - 1) ** 2.4, N = 10; // the purlin and the arch beneath it
    quad(at(r[0], v - 0.05, -0.03), at(r[1], v - 0.05, -0.03), at(r[1], v + 0.05, -0.03), at(r[0], v + 0.05, -0.03), K.roof);
    for (let i = 0; i < N; i++) { const t0 = i / N, t1 = (i + 1) / N; quad(at(r[0] + w * t0, v, -0.03), at(r[0] + w * t1, v, -0.03), at(r[0] + w * t1, v, -drop(t1)), at(r[0] + w * t0, v, -drop(t0)), K.girderDark); quad(at(r[0] + w * t0, v - 0.04, -drop(t0)), at(r[0] + w * t1, v - 0.04, -drop(t1)), at(r[0] + w * t1, v + 0.04, -drop(t1)), at(r[0] + w * t0, v + 0.04, -drop(t0)), K.girderDark); }
  };

  const R = { n: 20.55, s: 33.55, w: 22.45, e: 30.7, m: 26.45, a: 24.7, b: 29.4 }, E = { n: 16.05, s: 38.05, w: 18.4, e: 35.2 };
  const r = (s, u, y = Y.ring) => [s, u, y], e = (s, u) => [s, u, Y.eave], w = (s, u = E.w) => [s, u, Y.west];
  const POST = [24.4, 19.0];              // the oriel's front columns
  const foot = (k) => (k > 0 ? [2 * MID - 20.95, E.w, Y.west - 0.12] : [20.95, E.w, Y.west - 0.12]);
  const side = (pts, k) => (k > 0 ? mirror(pts) : pts);
  function roofs() {
    // lower roof: east, then north and south, then the corners
    for (const [p, q] of [[R.n, R.a], [R.a, R.b], [R.b, R.s]]) glazed([e(p, E.e), e(q, E.e), r(q, R.e), r(p, R.e)]);
    for (const k of [-1, 1]) {
      for (const [p, q] of [[R.w, R.m], [R.m, R.e]]) glazed(side([e(E.n, p), e(E.n, q), r(R.n, q), r(R.n, p)], k));
      glazed(side([e(E.n, R.e), e(E.n, E.e), r(R.n, R.e)], k)); glazed(side([e(E.n, E.e), e(R.n, E.e), r(R.n, R.e)], k));
      glazed(side([w(E.n), e(E.n, R.w), r(R.n, R.w)], k)); glazed(side([w(R.n), w(E.n), r(R.n, R.w)], k));
      glazed([foot(k), ...side([r(R.a, R.w), r(R.n, R.w)], k)], { purlin: false });
      glazed([foot(k), ...side([r(...POST), r(R.a, R.w)], k)], { purlin: false });
      // ribs
      const rib = (a, b, h = 0.3, m = K.roof) => girder(...side([a, b], k).map(([s, u, y]) => [s, u, y - h]), h, m, { flange: 0.16 });
      rib(e(R.n, E.e), r(R.n, R.e)); rib(e(R.a, E.e), r(R.a, R.e)); rib(e(E.n, R.e), r(R.n, R.e)); rib(e(E.n, R.m), r(R.n, R.m)); rib(e(E.n, R.w), r(R.n, R.w)); rib(w(R.n), r(R.n, R.w));
      rib(e(E.n, E.e), r(R.n, R.e), 0.34); rib(w(E.n), r(R.n, R.w), 0.34);
      girder(...[foot(k), ...side([r(R.a, R.w)], k)].map(([s, u, y]) => [s, u, y - 0.36]), 0.36, K.girder, { flange: 0.18 }); girder(...[foot(k), ...side([r(...POST)], k)].map(([s, u, y]) => [s, u, y - 0.4]), 0.4, K.girder, { flange: 0.18 });
      // an arched tie from rib to rib, across the glass by the foot of the oriel
      const tie = (a, b) => { const N = 8, drop = (t) => 0.1 + 0.2 * Math.abs(2 * t - 1) ** 2.4; bar([...a.slice(0, 2), a[2] - 0.05], [...b.slice(0, 2), b[2] - 0.05], 0.035, K.roof); fine(() => { for (let i = 0; i < N; i++) { const p = mix(a, b, i / N), q = mix(a, b, (i + 1) / N), f = (v, t) => [v[0], v[1], v[2] - drop(t)]; quad([p[0], p[1], p[2] - 0.03], [q[0], q[1], q[2] - 0.03], f(q, (i + 1) / N), f(p, i / N), K.girderDark); } }); }, mid = (a, b) => side([mix(a, b, 0.5)], k)[0], F = [20.95, E.w, Y.west - 0.12];
      tie(mid(w(R.n), r(R.n, R.w)), mid(F, r(R.a, R.w))); tie(mid(F, r(R.a, R.w)), mid(F, r(...POST)));
      // level braces across the court, side to middle
      girder(...side([r(R.n, R.m), r(R.a, R.e)], k), 0.36, K.girder, { flange: 0.2 }); girder(...side([r(R.n, R.m), r(R.a, R.w)], k), 0.36, K.girder, { flange: 0.2 });
    }
    // between the middle posts the glass runs level to the drum of the oriel stair
    const rim = arc(MID, 17.3, 3.08, 145, 35, light ? 4 : 10).map((q) => [...q, 8.35]), top = Y.ring + 0.36;
    for (let i = 0; i < rim.length - 1; i++) { const s = (j) => R.a + (R.b - R.a) * j / (rim.length - 1); kit.pane([P(...rim[i]), P(...rim[i + 1]), P(s(i + 1), R.w, top), P(s(i), R.w, top)], K.sky); if (i) fine(() => bar(rim[i], [s(i), R.w, top], 0.02, K.bar, 3)); fine(() => { for (let j = 1; j < 6; j++) bar(mix(rim[i], [s(i), R.w, top], j / 6), mix(rim[i + 1], [s(i + 1), R.w, top], j / 6), 0.012, K.bar, 3); }); }
    for (const k of [-1, 1]) kit.pane(side([[R.a, R.w, top], [...POST, Y.ring], [...rim[0]].map((v, i) => (i === 0 ? 24.5 : v))], k).map((q) => P(...q)), K.sky);

    // the ring: pierced girder, white band, cornice
    const ring = [[R.n, R.w], [R.n, R.e], [R.s, R.e], [R.s, R.w]];
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % 4], B = wall([a, b]), L = B.length;
      girder([...a, Y.ring], [...b, Y.ring], 0.42, K.girder, { flange: 0.22 });
      B.rect(0, L, Y.ring + 0.42, 9.02, 0, K.marble);
      if (light) return;
      B.moulding(0, L, [[8.3, 0.02], [8.33, 0.08], [8.42, 0.08], [8.45, 0.02]], K.girder, { caps: false }); B.moulding(0, L, [[8.84, 0.02], [8.88, 0.1], [8.95, 0.12], [9.0, 0.2], [9.12, 0.22], [9.2, 0.14], [9.22, 0]], K.girder, { caps: false });
      row(0, L, 0.74, (s, p) => { B.box(s + p / 2 - 0.05, s + p / 2 + 0.05, 8.58, 8.84, 0, 0.09, K.ironMid); B.rect(s - p / 2 + 0.08, s + p / 2 - 0.08, 8.5, 8.515, 0.004, K.girderDark); });
    });
    for (const [s, u] of [...ring, [R.a, R.w], [R.b, R.w], [R.a, R.e], [R.b, R.e], [R.n, R.m], [R.s, R.m]]) {
      kit.box(u, -s, 0.24, 0.24, Y.ring - 0.06, Y.spring, K.girder); post(s, u, [[0, Y.ring - 0.34], [0.09, Y.ring - 0.3], [0.1, Y.ring - 0.22], [0.05, Y.ring - 0.18], [0.19, Y.ring - 0.1], [0.19, Y.ring]], K.girderDark, 8);
    }
    // the upper roof, hipped to a short ridge with two hanging bosses
    const N = [24.9, R.m, Y.ridge], Z = [29.1, R.m, Y.ridge], c = ring.map((q) => [...q, Y.spring]);
    glazed([c[1], c[2], Z, N]); glazed([c[3], c[0], N, Z]); glazed([c[0], c[1], N]); glazed([c[2], c[3], Z]);
    // the ribs of the crown: a pierced web between two flanges, dropping in a curve to its foot
    const rib = (a, b, h = 0.2, knee = 0.75) => {
      const d = [b[1] - a[1], a[0] - b[0]], l = Math.hypot(...d) || 1, len = Math.hypot(l, b[2] - a[2]), deep = (t) => h + knee * (1 - t) ** 3.2, f = (t, o, v) => { const q = mix(a, b, t); return [q[0] + d[0] / l * o, q[1] + d[1] / l * o, q[2] + v]; };
      if (light) { quad(f(0, 0, -h), f(1, 0, -h), f(1, 0, 0), f(0, 0, 0), K.roof); return; }
      const T = [0]; while (T[T.length - 1] < 1) { const t = T[T.length - 1]; T.push(Math.min(1, t + Math.max(0.2, deep(t) * 0.8) / len)); } if (1 - T[T.length - 2] < 0.1 / len) T.splice(T.length - 2, 1);
      for (let i = 0; i < T.length - 1; i++) { const p = T[i], q = T[i + 1]; if (A.web) kit.figured([f(p, 0, -deep(p)), f(q, 0, -deep(q)), f(q, 0, 0), f(p, 0, 0)].map((v) => P(...v)), A.web);
        quad(f(p, -0.075, -deep(p)), f(q, -0.075, -deep(q)), f(q, 0.075, -deep(q)), f(p, 0.075, -deep(p)), K.roof); quad(f(p, 0.015, -deep(p)), f(q, 0.015, -deep(q)), f(q, 0.015, 0.035 - deep(q)), f(p, 0.015, 0.035 - deep(p)), K.girderDark); }
      quad(f(0, -0.075, -0.02), f(1, -0.075, -0.02), f(1, 0.075, -0.02), f(0, 0.075, -0.02), K.roof);
    };
    for (const q of [[R.n, R.w], [R.n, R.e], [R.n, R.m], [R.a, R.w], [R.a, R.e]]) rib([...q, Y.spring], N); for (const q of [[R.s, R.w], [R.s, R.e], [R.s, R.m], [R.b, R.w], [R.b, R.e]]) rib([...q, Y.spring], Z); rib(N, Z, 0.26, 0);
    for (const q of [N, Z]) { kit.box(q[1], -q[0], 0.34, 0.34, 9.42, Y.ridge + 0.05, K.girder); post(q[0], q[1], [[0, 9.4], [0.2, 9.42], [0.22, 9.47], [0.16, 9.5]], K.ironMid, 12); }
  }

  // ---------------------------------------------------------------- shop fronts round the floor, and the offices on the gallery
  const shop = (B, a, b, { door = false, base = K.marble, lit = 0, h = 3.12 } = {}) => {
    const r0 = 0.05; B.rect(a, b, 0, h, -0.05, K.dark);
    if (light) { B.rect(a + 0.1, b - 0.1, 0.5, 2.3, 0, K.dim); return; }
    for (const [p, q] of [[a, a + 0.1], [b - 0.1, b]]) B.box(p, q, 0, h, 0, 0.1, K.oakDark);
    B.box(a, b, 2.28, 2.42, 0, 0.11, K.oakDark); B.box(a, b, 2.96, h, 0, 0.14, K.oakDark); B.rect(a + 0.1, b - 0.1, 2.42, 2.96, r0 - 0.06, lit ? K.pane : K.dim);
    if (door) { const c = (a + b) / 2; for (const [p, q] of [[a + 0.1, c - 0.01], [c + 0.01, b - 0.1]]) { B.rect(p, q, 0.02, 2.28, 0.01, K.oak); B.rect(p + 0.14, q - 0.14, 0.92, 2.12, 0.018, K.dim); B.rect(p + 0.14, q - 0.14, 0.92, 1.62, 0.022, K.pane); for (const [y0, y1] of [[0.16, 0.4], [0.5, 0.78]]) { B.rect(p + 0.13, q - 0.13, y0, y1, 0.016, K.oakDark); B.box(p + 0.17, q - 0.17, y0 + 0.04, y1 - 0.04, 0.01, 0.03, K.oak); } } return; }
    B.box(a, b, 0, 0.46, -0.04, 0.08, base); B.rect(a + 0.1, b - 0.1, 0.46, 2.28, 0, K.dim); if (lit) B.rect(a + 0.12, b - 0.12, 0.5, lit, 0.006, K.pane);
  };
  const bays = (B, a, b, n, f) => { for (let i = 0; i < n; i++) f(a + (b - a) * i / n, a + (b - a) * (i + 1) / n, i); };
  function ground() {
    const y = 0.02;
    kit.flat([[18, -17.6], [33.7, -17.6], [33.7, -36.5], [18, -36.5]], y, K.mosaic); clad([[17.6, 18, y], [36.5, 18, y], [36.5, 33.7, y], [17.6, 33.7, y]], 'mosaic');
    fine(() => { for (const [d, t] of [[0.62, 0.02], [0.78, 0.045]]) { const q = [[17.6 + d, 18.1 + d], [17.6 + d, 33.7 - d], [36.5 - d, 33.7 - d], [36.5 - d, 18.1 + d]]; q.forEach((a, i) => { const b = q[(i + 1) % 4], k = a[0] === b[0]; quad([a[0], a[1], y + 0.005], [b[0], b[1], y + 0.005], [b[0] + (k ? t : 0), b[1] + (k ? 0 : t), y + 0.005], [a[0] + (k ? t : 0), a[1] + (k ? 0 : t), y + 0.005], K.line); }); } });
    // north: bank fronts, with the passage to Adams Street at u 28.4-30.7
    const n1 = wall([[19.35, 18.05], [17.65, 19.75]]), n2 = wall([[17.65, 19.75], [17.65, 28.3]]), n3 = wall([[17.65, 30.8], [17.65, 33.65]]), ea = wall([[17.65, 33.65], [25.3, 33.65]]), eb = wall([[28.85, 33.65], [33.7, 33.65]]);
    shop(n1, 0, n1.length, { lit: 1.7 }); fine(() => { const LT = { color: '#2a2621', font: '700 Georgia, "Times New Roman", serif' }; n1.sign({ text: 'BANK', s: 1.16, y: 1.64, w: 1.16, h: 0.36, z: 0.014, ...LT }); // through the clear glass above, a lit window of the bank with its own lettering
      n1.rect(1.56, 2.14, 1.7, 2.24, 0.008, K.lamp); n1.rect(1.56, 2.14, 2.44, 2.9, 0.008, K.lamp); n1.rect(1.83, 1.86, 2.44, 2.9, 0.01, K.iron); n1.rect(1.56, 2.14, 2.65, 2.68, 0.01, K.iron); n1.sign({ text: 'SAVINGS', s: 1.85, y: 1.88, w: 0.56, h: 0.15, z: 0.014, ...LT }); }); bays(n2, 0, n2.length, 5, (a, b, i) => shop(n2, a, b, { lit: i % 2 ? 1.55 : 1.8, door: i === 3 })); shop(n3, 0, 1.45, { lit: 2.1 }); shop(n3, 1.45, n3.length, { lit: 0 });
    for (const u of [28.3, 30.8]) { kit.box(u + (u < 29 ? -0.19 : 0.19), -17.49, 0.5, 0.56, 0, 3.15, K.marble); kit.box(u + (u < 29 ? -0.19 : 0.19), -17.49, 0.56, 0.62, 0, 0.18, K.marble); }
    shop(ea, 0, 2.95, { lit: 0 }); shop(ea, 2.95, 4.05, { lit: 2.2, base: K.oakDark }); shop(ea, 4.05, 5.75, { door: true }); shop(ea, 5.75, ea.length, { lit: 2.1, base: K.oakDark });
    shop(eb, 0, 1.3, { lit: 2.2, base: K.oakDark }); shop(eb, 1.3, 2.95, { door: true }); shop(eb, 2.95, eb.length, { lit: 2.1 });
    // south, and the dark passage toward Quincy Street at the corner
    const s1 = wall([[33.7, 33.65], [33.7, 36]]), s2 = wall([[36.45, 30.95], [36.45, 19.75]]), s3 = wall([[36.45, 19.75], [34.75, 18.05]]);
    s1.rect(0, 2.35, 0, 3.15, 0, K.dim); quad([33.7, 36, 0], [37.5, 36, 0], [37.5, 36, 3.15], [33.7, 36, 3.15], K.dim); quad([37.4, 36, 0], [37.4, 30.95, 0], [37.4, 30.95, 3.15], [37.4, 36, 3.15], K.line); kit.flat([[33.7, -33.6], [36, -33.6], [36, -37.4], [30.9, -37.4], [30.9, -36.5], [33.7, -36.5]], y, K.line);
    // two piers under the edge of the gallery, the nearer one seen past a low block
    kit.box(31.43, -36.62, 0.5, 0.55, 0, 3.15, K.marble); kit.box(31.43, -36.62, 0.6, 0.65, 0, 0.46, K.marble); { const r = light ? 4 : 10, bend = Array.from({ length: r + 1 }, (_, i) => { const a = Math.PI / 2 * i / r; return [31.9 + 1.64 * Math.sin(a), -(34.7 + 1.64 * Math.cos(a))]; }); kit.flat([[30.9, -37.4], [30.9, -36.34], ...bend, [33.54, -33.6], [37.5, -33.6], [37.5, -37.4]], 3.14, K.line, { down: true }); } // under the gallery only, to its curved edge
    kit.box(33.74, -33.48, 0.48, 0.45, 0, 3.15, K.marble); kit.box(30.75, -32.5, 0.62, 1.8, 0, 0.56, K.marble);
    bays(s2, 0.25, s2.length, 6, (a, b, i) => shop(s2, a, b, { lit: [1.5, 0, 2.1, 1.7, 0, 1.6][i], door: i === 1 || i === 4, base: K.oakDark })); shop(s3, 0, s3.length, { lit: 0 });
    // west: offices either side of the white frame that opens to the elevator hall
    for (const k of [-1, 1]) {
      const a = wall(k < 0 ? [[22.1, 18.05], [19.35, 18.05]] : [[34.75, 18.05], [32.0, 18.05]]), L = a.length, j = (v) => (k < 0 ? v : L - v), sh = (p, q, o) => shop(a, Math.min(j(p), j(q)), Math.max(j(p), j(q)), o);
      sh(0, 1.3, { door: true }); sh(1.62, L, { lit: 1.6 }); column(k < 0 ? 20.62 : 2 * MID - 20.62, 18.1, 0, 3.15, 0.17);
      const f = MID + k * 4.86; kit.box(18.05, -f, 0.3, 0.17, 0, 3.15, K.marble);
      column(MID + k * 2.52, 18.0, 0, 3.12, 0.13); kit.box(16, -(MID + k * 2.63), 0.42, 0.42, 0, 3.15, K.marble); kit.box(16, -(MID + k * 2.63), 0.56, 0.56, 0, 0.18, K.marble);
    }
    kit.box(18.05, -MID, 0.3, 9.72, 3.0, 3.15, K.marble);
  }
  // the gallery's edge, one side; the other is its mirror
  const edge = [[22.5, E.w], [20.1, E.w], ...arc(20.1, 20.7, 2.3, 270, 180, light ? 2 : 7).slice(1), [17.8, 31.9], ...arc(19.4, 31.9, 1.6, 180, 90, light ? 2 : 6).slice(1), [25.25, 33.5]];
  function gallery() {
    const g = Y.gallery, full = [...edge, ...mirror(edge).reverse()], hole = full.map(([s, u]) => [u, -s]), out = [[15.95, -18.3], [15.95, -35.7], [18.1, -38.05], [35.2, -38.05], [35.2, -16.05], [18.1, -16.05]];
    kit.flat(out, g, K.marbleDim, { holes: [hole] }); kit.flat(out, 3.15, K.plaster, { holes: [hole], down: true });
    const B = wall(full, { closed: true });
    B.moulding(0, B.length, [[3.02, -0.3], [3.03, 0.04], [3.08, 0.06], [3.33, 0.06], [3.34, 0.14], [3.38, 0.16], [3.4, 0.2], [3.5, 0.2], [3.5, 0]], K.fascia, { caps: false });
    fine(() => { if (A.fascia) B.figure(0, B.length, 3.08, 3.33, 0.064, A.fascia, 0.3); });
    const up = (pts) => pts.map(([s, u]) => [s, u, g]), in1 = edge.map(([s, u]) => [s, u]);
    for (const k of [-1, 1]) { const q = up(k < 0 ? in1 : mirror(in1)), at = (s, u) => [...(k < 0 ? [s, u] : [2 * MID - s, u]), g]; railing(q, { newels: [at(22.5, E.w), at(17.8, 24.2), at(17.8, 28.2), at(18.6, 33.25), at(21.9, 33.5), at(25.28, 33.5)] }); }
    // offices behind, glazed between the posts of the light court
    const office = (B2, a, b, n = 2, lit = true) => {
      const mid = [K.frost, K.frost, K.plaster, K.dim];
      B2.rect(a, b, g, 6.05, -0.04, K.frame); if (light) { B2.rect(a + 0.1, b - 0.1, 4.1, 5.9, 0, K.frost); return; }
      bays(B2, a, b, n, (p, q, i) => { B2.rect(p + 0.06, q - 0.06, 3.96, 5.26, 0, lit ? mid[Math.floor(wander(p * 7 + B2.length) * 3.3)] : K.dim); B2.rect(p + 0.06, q - 0.06, 5.36, 5.92, 0, K.frost); B2.box(p + 0.12, q - 0.12, 3.6, 3.88, -0.04, 0, K.oak); B2.box(p - 0.04, p + 0.04, g, 5.98, -0.04, 0.05, K.frame); void i; });
      B2.box(a, b, 5.28, 5.34, -0.04, 0.04, K.frame);
    };
    const pier = (B2, s) => { B2.box(s - 0.26, s + 0.26, g, 6.0, -0.1, 0.12, K.iron); fine(() => { B2.moulding(s - 0.32, s + 0.32, [[5.72, 0.12], [5.8, 0.18], [5.92, 0.22], [6.02, 0.24]], K.iron); if (A.stipple) row(g + 0.34, 5.62, 0.34, (y, h) => B2.figure(s - 0.17, s + 0.17, y - h / 2, y + h / 2, 0.124, A.stipple, 0.34)); for (const q of [-0.21, 0.21]) B2.rect(s + q - 0.02, s + q + 0.02, g + 0.3, 5.66, 0.128, K.ironMid); }); };
    const N = wall([[16.05, 18.1], [16.05, 35.2]]), S = wall([[38.05, 35.2], [38.05, 18.1]]), EA = wall([[16.05, 35.2], [38.05, 35.2]]), sc = (v) => v - 16.05;
    for (const B2 of [N, S]) { const c = B2 === N ? [0, 4.35, 8.7, 12.95, 17.1] : [0, 4.15, 8.4, 12.75, 17.1]; for (let i = 0; i < 4; i++) office(B2, c[i] + 0.26, c[i + 1] - 0.26, 3); c.forEach((s) => pier(B2, s)); }
    S.sign({ lines: ['AGRICULTURAL', 'INS. CO.'], s: 9.8, y: 5.64, w: 1.25, h: 0.42, z: 0.02, color: '#4a4033', font: '700 Georgia, "Times New Roman", serif' });
    for (const [a, b, n] of [[16.05, 20.25, 2], [20.25, 24.5, 3], [29.6, 33.85, 3], [33.85, 38.05, 2]]) office(EA, sc(a) + 0.26, sc(b) - 0.26, n); for (const c of [16.05, 20.25, 24.5, 29.6, 33.85, 38.05]) pier(EA, sc(c));
    for (const k of [-1, 1]) { const q = [[18.3, 15.95], [16.05, 18.1]], B2 = wall(k < 0 ? q : mirror(q).reverse()); office(B2, 0.2, B2.length - 0.2, 2); pier(B2, 0); pier(B2, B2.length);
      B2.rect(0, B2.length, 6.05, 8.25, 0.01, K.marble); B2.moulding(0, B2.length, [[6.02, 0.02], [6.08, 0.1], [6.2, 0.12], [6.24, 0.2], [6.34, 0.22], [6.36, 0]], K.marble, { caps: false });
      const B3 = wall(k < 0 ? [[24, 15.95], [18.3, 15.95]] : [[35.8, 15.95], [30.1, 15.95]]); for (const [a, b] of k < 0 ? [[2.0, 5.5]] : [[0.2, 3.7]]) office(B3, a, b, 2); pier(B3, k < 0 ? 1.8 : 3.9); B3.rect(0, B3.length, 6.05, 8.25, 0.01, K.marble); B3.moulding(0, B3.length, [[6.02, 0.02], [6.08, 0.1], [6.2, 0.12], [6.24, 0.2], [6.34, 0.22], [6.36, 0]], K.marble); }
    // the head of the grand stair: a glazed recess with a pair of doors
    { const B2 = wall([[24.76, 35.2], [25.35, 36.3], [28.75, 36.3], [29.34, 35.2]]), t = B2.at; for (const [a, b] of [[t[0], t[1]], [t[2], t[3]]]) office(B2, a, b, 1); B2.rect(t[1], t[2], g, 6.05, -0.04, K.frame);
      kit.flat([[35.2, -24.76], [36.3, -25.35], [36.3, -28.75], [35.2, -29.34]], g, K.marbleDim); kit.flat([[35.2, -24.76], [36.3, -25.35], [36.3, -28.75], [35.2, -29.34]], 6.02, K.plaster, { down: true });
      const c = (t[1] + t[2]) / 2; for (const [a, b, y0, y1] of [[t[1] + 0.08, c - 0.92, 3.56, 5.15], [c + 0.92, t[2] - 0.08, 3.56, 5.15], [t[1] + 0.08, c - 0.92, 5.25, 5.92], [c + 0.92, t[2] - 0.08, 5.25, 5.92], [c - 0.84, c + 0.84, 5.3, 5.92], [c - 0.72, c - 0.12, 4.0, 5.04], [c + 0.12, c + 0.72, 4.0, 5.04]]) B2.rect(a, b, y0, y1, 0.0, K.frost);
      fine(() => { for (const k of [-1, 1]) for (const [y0, y1] of [[3.56, 3.9]]) B2.box(c + k * 0.42 - 0.3, c + k * 0.42 + 0.3, y0, y1, -0.03, 0.01, K.oak); }); }
    // the iron entablature that carries the roof
    const frieze = (B2, a = 0, b = B2.length, z = 0) => {
      B2.moulding(a, b, [[5.98, z], [6.0, z + 0.16], [6.06, z + 0.2], [6.14, z + 0.2], [6.16, z + 0.26], [6.28, z + 0.28], [6.32, z + 0.1]], K.ironMid, { caps: false }); B2.rect(a, b, 6.32, 6.82, z + 0.1, K.iron); B2.moulding(a, b, [[6.8, z + 0.1], [6.84, z + 0.2], [6.9, z + 0.22], [6.92, z + 0.3], [7.04, z + 0.32], [7.06, z]], K.ironMid, { caps: false });
      fine(() => { if (A.reed) B2.figure(a, b, 6.33, 6.79, z + 0.104, A.reed, 0.24); });
    };
    frieze(N); frieze(S); frieze(EA);
    for (const k of [-1, 1]) { const q = [[20.95, E.w], [16.05, E.w]]; kit.at(0, 0, 0, () => frieze(wall(k < 0 ? q : mirror(q).reverse())), Y.west - Y.eave - 0.05); column(k < 0 ? 20.62 : 2 * MID - 20.62, E.w - 0.05, g, 6.05, 0.16); }
    // ceiling over the gallery where the roof stops short, west
    for (const k of [-1, 1]) kit.flat([[15.95, 18.3], [15.95, 24.4], [18.4, 24.4], [18.4, 16.05], [18.1, 16.05]].map(([u, s]) => [u, k < 0 ? -s : -(2 * MID - s)]), 8.25, K.marble, { down: true });
  }

  // ---------------------------------------------------------------- the grand stair and its lamps
  function grandStair() {
    const n = 22, rise = Y.gallery / n, run = 0.35, u0 = 25.85, half = 1.69, wide = [2.78, 2.5, 2.14, 1.98, 1.82, 1.72];
    const h = (i) => wide[i] ?? half;
    for (let i = 0; i < n; i++) {
      const u = u0 + i * run, y = (i + 1) * rise, w = h(i), last = i === n - 1 ? 0.05 : run + 0.03;
      if (i < 4) { const c = [0.5, 0.42, 0.3, 0.24][i], ends = light ? [[MID - w, u], [MID + w, u]] : [...arc(MID - w + c, u + c, c, 180, 270, 6), ...arc(MID + w - c, u + c, c, 270, 360, 6)], ring = [...ends, [MID + w, 27.4], [MID - w, 27.4]], B = wall(ring, { closed: true });
        kit.flat(ring.map(([s, v]) => [v, -s]), y, K.tread); B.rect(0, B.length, y - rise, y - 0.035, 0, K.riser); B.rect(0, B.length, y - 0.04, y, 0.02, K.tread); fine(() => { if (A.riser) B.figure(0, B.at[ends.length - 1], y - rise, y - 0.04, 0.004, A.riser, 0.32); }); continue; }
      quad([MID - w, u, y - rise], [MID + w, u, y - rise], [MID + w, u, y], [MID - w, u, y], K.riser); quad([MID - w, u - 0.03, y], [MID + w, u - 0.03, y], [MID + w, u + last, y], [MID - w, u + last, y], K.tread); quad([MID - w, u - 0.03, y - 0.04], [MID + w, u - 0.03, y - 0.04], [MID + w, u - 0.03, y], [MID - w, u - 0.03, y], K.tread);
      strip([MID - w, u - 0.005, y - rise], [MID + w, u - 0.005, y - rise], 0, rise - 0.04, 'riser');
    }
    const at = (u) => (u - u0) / run * rise;
    for (const k of [-1, 1]) {
      const s = MID + k * (half + 0.03), o = s + k * 0.06, f = (u, v) => [o, u, Math.max(0, at(u) + v)];
      quad(f(27.2, -0.62), f(33.5, -0.62), f(33.5, -0.14), f(27.2, -0.14), K.iron);
      fine(() => {
        for (let i = 3; i < n; i++) { const u = u0 + i * run, y = (i + 1) * rise; if (y > 3.48) break; quad([s, u + 0.02, y - rise], [s, u + run + 0.02, y - rise], [s, u + run + 0.02, y], [s, u + 0.02, y], K.iron); quad([o, u - 0.04, y - 0.055], [o, u + run, y - 0.055], [o, u + run, y], [o, u - 0.04, y], K.tread); quad([s, u - 0.04, y], [s, u + run, y], [o, u + run, y], [o, u - 0.04, y], K.tread); quad([o, u - 0.04, y - 0.055], [s, u - 0.04, y - 0.055], [s, u - 0.04, y], [o, u - 0.04, y], K.tread); }
        for (const v of [-0.6, -0.5, -0.16]) bar(f(27.3, v), f(33.4, v), 0.025, K.ironMid, 3);
        strip(f(27.3, 0).map((v, i) => (i === 0 ? o + k * 0.006 : i === 2 ? at(27.3) : v)), [o + k * 0.006, 33.4, at(33.4)], -0.48, -0.18, 'stipple');
      });
      // under the string: an iron apron in relief, pierced toward the court with a lattice
      const a = s + k * 0.02, lo = 0.58, edge = (u) => lo + Math.max(0, u - 28.95) * 0.4, q = a + k * 0.012;
      quad([a, 26.9, 0], [a, 27.3, 0], [a, 27.3, 0.2], [a, 26.9, 0.02], K.iron); quad([a, 27.3, 0], [a, 28.95, 0], [a, 28.95, lo], [a, 27.3, 0.2], K.iron); quad([a, 28.95, 0], [a, 33.5, 0], [a, 33.5, lo], [a, 28.95, lo], K.iron); { const U = [27.3, 28.95, 30.6, 32.2, 33.5]; for (let i = 0; i < 4; i++) quad([a, U[i], i ? edge(U[i]) : 0.2], [a, U[i + 1], edge(U[i + 1])], [a, U[i + 1], at(U[i + 1]) - 0.6], [a, U[i], Math.max(0.2, at(U[i]) - 0.6)], K.iron); }
      fine(() => {
        bar([q, 27, 0.05], [q, 33.4, 0.05], 0.03, K.ironMid, 3);
        const Q = (u, y) => [q, u, y]; clad([Q(27.5, 0.08), Q(33.4, 0.08), Q(33.4, lo - 0.02), Q(28.95, lo - 0.02), Q(27.5, 0.26)], 'scroll'); clad([Q(28.95, lo + 0.02), Q(33.4, edge(33.4) + 0.02), Q(33.4, at(33.4) - 0.62), Q(28.95, at(28.95) - 0.62)], 'scroll');
        bar([q, 28.95, lo], [q, 33.4, edge(33.4)], 0.02, K.ironMid, 3); bar([q, 28.95, lo], [q, 33.4, lo], 0.02, K.ironMid, 3);
        clad([[a, 28.97, lo], [a, 33.4, lo], [a, 33.4, edge(33.4)]], 'grille');
      });
      // balustrade, bending out to the newels
      const line = [[MID + k * 2.05, 26.95, 0.45], [MID + k * 1.8, 27.35, at(27.35) + 0.22], [s, 27.85, at(27.85) + 0.2], [s, 33.45, at(33.45) + 0.2]]; railing(line, { h: 0.9, step: 0.5, panel: 0.66 });
      lamp(MID + k * 2.22, 26.87);
    }
  }
  /** A great iron newel: drum, bell, twisted stem, and a basket of scrolls set with gas and electric lights. */
  function lamp(s, u) {
    if (light) { kit.lathe(u, -s, [[0.24, 0], [0.2, 1.8], [0.07, 2.2], [0.07, 3]], K.iron, 5); kit.lathe(u, -s, [[0.07, 3], [0.46, 3.66], [0, 4.5]], K.iron, 6); return; }
    post(s, u, [[0.3, 0], [0.3, 0.16], [0.26, 0.2], [0.25, 0.52], [0.28, 0.58], [0.22, 0.64], [0.21, 1.56], [0.25, 1.6], [0.25, 1.72], [0.2, 1.78], [0.2, 1.9], [0.15, 2.06], [0.11, 2.16], [0.12, 2.22], [0.075, 2.28], [0.07, 2.88], [0.1, 2.91], [0.1, 2.98], [0.05, 3.02], [0.04, 4.2], [0.065, 4.25], [0.03, 4.32], [0, 4.46]], K.iron, 16);
    kit.at(u, -s, 0, () => {
      const ring = (q, y, h) => { for (let i = 0; i < 20; i++) { const a = Math.PI * i / 10, b = Math.PI * (i + 1) / 10; kit.quad([q * Math.cos(a), q * Math.sin(a), y], [q * Math.cos(b), q * Math.sin(b), y], [q * Math.cos(b), q * Math.sin(b), y + h], [q * Math.cos(a), q * Math.sin(a), y + h], K.iron); } };
const BOWL = [[0.07, 3.0], [0.13, 3.12], [0.27, 3.27], [0.42, 3.45], [0.47, 3.6], [0.47, 3.7]], bulb = (q, y) => kit.lathe(q, 0, [[0.012, y - 0.02], [0.028, y + 0.025], [0.024, y + 0.055], [0, y + 0.085]], K.lamp, 6);
      ring(0.475, 3.58, 0.03); ring(0.48, 3.68, 0.045); ring(0.285, 3.27, 0.025); ring(0.26, 1.64, 0.05);
      for (let i = 0; i < 20; i++) kit.at(0, 0, 18 * i, () => { // short lamps round the rim on curved arms, and a few among the scrolls
        if (i % 2) for (let j = 0; j < 5; j++) kit.bar([BOWL[j][0] + 0.008, 0, BOWL[j][1]], [BOWL[j + 1][0] + 0.008, 0, BOWL[j + 1][1]], 0.012, K.iron, 3);
        kit.bar([0.47, 0, 3.7], [0.525, 0, 3.74], 0.011, K.iron, 3); kit.bar([0.525, 0, 3.74], [0.52, 0, 3.84], 0.011, K.iron, 3); bulb(0.52, 3.85);
      });
      for (let j = 0; j < 5; j++) wrap(0, 0, BOWL[j][0], BOWL[j][1], BOWL[j + 1][0], BOWL[j + 1][1], 'lace', 6, { steps: 3, v: [[0, 0.14], [0.14, 0.38], [0.38, 0.66], [0.66, 0.84], [0.84, 1]][j] });
      for (let i = 0; i < 6; i++) kit.at(0, 0, 60 * i + 20, () => { for (const [y, t] of [[3.94, 0.19], [4.17, 0.12]]) { let p = null; for (let j = 0; j <= 9; j++) { const a = -1.2 + j * 0.6, d = t * (1 - j / 12), v = [t + d * Math.cos(a) * 0.9, 0, y + d * Math.sin(a)]; if (p) kit.bar(p, v, 0.013, K.iron, 3); p = v; } } kit.bar([0.05, 0, 3.8], [0.24, 0, 4.0], 0.012, K.iron, 3); kit.bar([0.24, 0, 4.0], [0.36, 0, 4.08], 0.012, K.iron, 3); bulb(0.36, 4.09); });
    });
    fine(() => { for (let i = 0; i < 12; i++) kit.at(u, -s, 30 * i, () => { kit.lathe(0.25, 0, [[0, 1.61], [0.04, 1.66], [0, 1.72]], K.ironMid, 5); }); wrap(u, -s, 0.222, 0.68, 0.214, 1.52, 'stipple', 5, { steps: 3, rows: 3 }); wrap(u, -s, 0.254, 0.22, 0.254, 0.5, 'reed', 8, { steps: 2 }); });
  }

  // ---------------------------------------------------------------- the double stair and the oriel stair
  function westStairs() {
    const g = Y.gallery, L = Y.landing;
    kit.flat([[15.95, -22.3], [18.4, -22.3], [18.4, -31.8], [15.95, -31.8]], g - 0.02, K.marbleDim); kit.box(18.38, -MID, 0.14, 9.3, 3.14, 3.42, K.iron);
    // one flight, [half-width from the axis, u]: outer string and inner string
    const outer = [[4.58, 18.35], [4.56, 18.85], [4.36, 19.25], [3.9, 19.55], [3.1, 19.78], [1.9, 19.98], [0.76, 20.15]], inner = [[3.3, 18.15], [3.28, 18.3], [3.15, 18.45], [2.85, 18.58], [2.3, 18.7], [1.5, 18.8], [0.7, 18.9]];
    const along = (line) => { const d = [0]; for (let i = 1; i < line.length; i++) d.push(d[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])); return (t) => { const v = t * d[d.length - 1]; let i = 1; while (i < d.length - 1 && d[i] < v) i++; return mix(line[i - 1], line[i], (v - d[i - 1]) / (d[i] - d[i - 1])); }; };
    const O = along(outer), I = along(inner), n = 16, rise = (L - g) / n;
    for (const k of [-1, 1]) {
      const at = (q, y) => [MID + k * q[0], q[1], y], N = light ? 4 : n;
      for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, y = g + (i + 1) * rise; // open risers, pale treads
        quad(at(O(a), y), at(O(b), y), at(I(b), y), at(I(a), y), K.tread); fine(() => { quad(at(O(a), y - 0.04), at(I(a), y - 0.04), at(I(a), y), at(O(a), y), K.tread); quad(at(O(a), y - 0.045), at(O(b), y - 0.045), at(I(b), y - 0.045), at(I(a), y - 0.045), K.iron); }); }
      for (const f of [O, I]) for (let i = 0; i < N; i++) { const a = i / N, b = (i + 1) / N, ya = g + (L - g) * a, yb = g + (L - g) * b; quad(at(f(a), ya - 0.2), at(f(b), yb - 0.2), at(f(b), yb + 0.2), at(f(a), ya + 0.2), K.iron); if (f === O) { const w = (q) => { const [x, v] = f(q), c = [0, 17.5], l = Math.hypot(x, v - c[1]); return [x + x / l * 0.012, v + (v - c[1]) / l * 0.012]; }, uv = light ? null : A.string, pick = (t) => uv[0] + (uv[2] - uv[0]) * t; if (uv) kit.figured([at(w(a), ya - 0.18), at(w(b), yb - 0.18), at(w(b), yb + 0.18), at(w(a), ya + 0.18)].map((v) => P(...v)), [pick((i % 2) / 2), uv[1], pick((i % 2) / 2 + 0.5), uv[3]]); } fine(() => { bar(at(f(a), ya + 0.2), at(f(b), yb + 0.2), 0.03, K.ironMid, 3); bar(at(f(a), ya - 0.2), at(f(b), yb - 0.2), 0.03, K.ironMid, 3); }); }
      railing(Array.from({ length: N + 1 }, (_, i) => at(O(i / N), g + (L - g) * i / N + 0.2)), { h: 0.72, step: 0.4, panel: 0.62 }); railing(Array.from({ length: N + 1 }, (_, i) => at(I(i / N), g + (L - g) * i / N + 0.2)), { h: 0.72, step: 0.4, panel: 0.62 });
    }
    // the landing that stands out over the court, and the flight west to the second floor
    kit.flat([[18.55, -(MID - 0.76)], [20.15, -(MID - 0.76)], [20.15, -(MID + 0.76)], [18.55, -(MID + 0.76)]], L, K.tread); kit.flat([[18.55, -(MID - 0.76)], [20.15, -(MID - 0.76)], [20.15, -(MID + 0.76)], [18.55, -(MID + 0.76)]], L - 0.18, K.iron, { down: true });
    { const Q = wall([[MID - 3.25, 18.42], [MID + 3.25, 18.42]].reverse()); Q.box(0, Q.length, 3.14, 4.3, -0.12, 0, K.iron); Q.box(0, Q.length, 4.3, 4.36, -0.16, 0.04, K.fascia); fine(() => { if (A.string) Q.figure(0.05, Q.length - 0.05, 3.44, 4.26, 0.004, A.scroll, 1.6); }); }
    const B = wall([[MID + 0.76, 20.15], [MID - 0.76, 20.15]].reverse()); B.rect(0, B.length, L - 0.22, L + 0.2, 0, K.iron); fine(() => { if (A.string) B.figure(0, B.length, L - 0.2, L + 0.18, 0.006, A.string, 0.7); }); railing([[MID - 0.76, 20.15, L + 0.2], [MID + 0.76, 20.15, L + 0.2]], { h: 0.72, step: 0.38, panel: 0.62 });
    const m = 14; for (let i = 0; i < m; i++) { const u = 18.6 - i * 0.27, y = L + (i + 1) * (Y.second - L) / m; quad([MID - 1.1, u, y], [MID + 1.1, u, y], [MID + 1.1, u - 0.3, y], [MID - 1.1, u - 0.3, y], K.tread); quad([MID - 1.1, u, y - 0.17], [MID + 1.1, u, y - 0.17], [MID + 1.1, u, y], [MID - 1.1, u, y], K.ironMid); }
    for (const k of [-1, 1]) { quad([MID + k * 1.12, 18.7, L - 0.2], [MID + k * 1.12, 14.9, Y.second - 0.25], [MID + k * 1.12, 14.9, Y.second + 0.2], [MID + k * 1.12, 18.7, L + 0.2], K.iron); railing([[MID + k * 1.12, 18.6, L + 0.2], [MID + k * 1.12, 15, Y.second + 0.2]], { h: 0.72 }); quad([MID + k * 0.76, 18.6, L], [MID + k * 1.12, 18.6, L], [MID + k * 1.12, 18.6, L + 0.9], [MID + k * 0.76, 18.6, L + 0.9], K.iron); }
    // the hall behind: dark, with lit doors
    const H = wall([[31.8, 13.6], [22.3, 13.6]]); H.rect(0, H.length, g, 11, 0, K.dark); fine(() => { // tall glazed doors between dark posts
      bays(H, 0.3, H.length - 0.3, 9, (p, q, i) => { H.rect(p + 0.16, q - 0.1, g + 0.35, 6.3, 0.02, i % 3 === 1 ? K.pane : i % 3 ? K.night : K.dim); H.box(p - 0.05, p + 0.09, g, 6.5, 0, 0.16, K.ironMid); H.rect(p + 0.1, q - 0.05, 5.5, 5.58, 0.04, K.iron); H.rect((p + q) / 2, (p + q) / 2 + 0.05, g + 0.35, 6.3, 0.04, K.iron); }); });
    for (const s of [22.3, 31.8]) quad([s, 13.6, g], [s, 15.95, g], [s, 15.95, 11], [s, 13.6, 11], K.dim); kit.flat([[13.6, -22.3], [15.95, -22.3], [15.95, -31.8], [13.6, -31.8]], g - 0.02, K.marbleDim);
    for (const k of [-1, 1]) { const s = MID + k * (MID - POST[0]); column(s, POST[1], g + 2.35, Y.ring, 0.17, K.ironMid); column(MID + k * 2.52, 17.9, g, 6.2, 0.13); }
    oriel();
  }
  /** The stair that climbs the light court in a half-round oriel of iron and glass, a half turn to each storey. */
  function oriel() {
    const c = 17.3, R0 = 3.05, r0 = 1.2, n = light ? 6 : 14, ring = [[24, 15.95], ...arc(MID, c, R0, 180, 0, n), [30.1, 15.95]], W2 = wall(ring.slice().reverse().map((q) => q)), L = W2.length, top = 47.3;
    const B = W2; // its face looks out into the light court
    B.moulding(0, L, [[8.33, -0.1], [8.36, 0.06], [8.44, 0.1], [8.52, 0.12], [8.58, 0]], K.ironMid, { caps: false }); B.rect(0, L, 8.33, 9.08, 0, K.iron); { const I = wall([[24.02, 16.14], [30.08, 16.14]].reverse()); I.rect(0, I.length, 6.9, top, 0, K.dark); fine(() => { for (const q of [3, 4, 5, 6, 7, 8, 9, 10, 11]) for (let j = 0; j < 4; j++) { const a = 0.3 + j * 1.45, lo = ROW[q][0] - 0.3 - (q === 3 ? 0.9 : 0); I.rect(a, a + 1.2, lo, ROW[q][1], 0.02, K.night); for (let k = 0; k <= 3; k++) I.rect(a + k * 0.385, a + k * 0.385 + 0.045, lo, ROW[q][1], 0.04, K.ironMid); for (const h of [0.3, 0.62]) I.rect(a, a + 1.2, lo + (ROW[q][1] - lo) * h, lo + (ROW[q][1] - lo) * h + 0.05, 0.045, K.ironMid); if (j === 2) I.rect(a + 0.44, a + 0.75, lo + 0.1, ROW[q][1] - 0.1, 0.03, K.frost); }
      // the strings of the first flight cross the glass
      for (const d of [0, 1.1]) I.poly([[0.1, 11.6 - d, 0.3], [0.1, 11.3 - d, 0.3], [5.9, 7.2 - d, 0.3], [5.9, 7.5 - d, 0.3]], K.iron); }); }
    const rows = [3, 4, 5, 6, 7, 8, 9, 10, 11];
    rows.forEach((q, i) => { const y0 = ROW[q][0] - 0.3, y1 = ROW[q][1] + 0.25, next = i < 8 ? ROW[rows[i + 1]][0] - 0.3 : top; B.rect(0, L, y1, next, 0, K.tc); fine(() => { B.moulding(0, L, [[next - 0.14, 0], [next - 0.1, 0.06], [next, 0.06], [next, 0]], K.tc, { caps: false }); }); if (light) { B.rect(0, L, y0, y1, -0.05, K.night); return; }
      for (let k = 0; k < B.at.length - 1; k++) { const a = B.at[k], b = B.at[k + 1]; const A = B.point(a, y0, -0.05), D = B.point(b, y1, -0.05); kit.pane([A, B.point(b, y0, -0.05), D, B.point(a, y1, -0.05)], K.sky); B.box(a - 0.03, a + 0.03, y0, y1, -0.05, 0.04, K.frame); } });
    fine(() => { for (let k = 1; k < 8; k++) { const a = Math.PI * k / 8; post(MID + R0 * Math.cos(a), c + R0 * Math.sin(a), [[0.09, 9], [0.09, top]], K.tc, 6); } });
    kit.flat(ring.map(([s, u]) => [u, -s]), top, M.tin); B.moulding(0, L, [[46.9, 0], [46.96, 0.12], [47.2, 0.2], [47.35, 0.2], [47.35, 0]], K.tc, { caps: false });
    // the winding flights
    const floors = [Y.second, ...rows.slice(1).map((q) => ROW[q][0] - 0.75)], back = 15.95;
    floors.slice(0, light ? 0 : 8).forEach((y, i) => { const up = floors[i + 1] - y, N = 20;
      for (let j = 0; j < N; j++) { const t0 = Math.PI * (1 - j / N), t1 = Math.PI * (1 - (j + 1) / N), h = y + up * (j + 1) / N, q = (rr, t) => [MID + rr * Math.cos(t), c + rr * Math.sin(t)]; quad([...q(r0, t0), h], [...q(R0 - 0.1, t0), h], [...q(R0 - 0.1, t1), h], [...q(r0, t1), h], K.ironMid); quad([...q(r0, t0), h - up / N], [...q(R0 - 0.1, t0), h - up / N], [...q(R0 - 0.1, t0), h - 0.03], [...q(r0, t0), h - 0.03], K.roof);
        quad([...q(r0, t0), h - 0.3], [...q(r0, t1), h - 0.3 + up / N], [...q(r0, t1), h + 0.85], [...q(r0, t0), h + 0.85 - up / N], j % 2 ? K.iron : K.ironMid); }
      kit.flat([[back - 2, -24.05], [c, -24.05], [c, -25.8], [back - 2, -25.8]], y, K.marbleDim); kit.flat([[back - 2, -28.3], [c, -28.3], [c, -30.05], [back - 2, -30.05]], y + up, K.marbleDim); });
  }

  // ---------------------------------------------------------------- the light court above the glass: white glazed brick
  function lightCourt() {
    const rg = COURT.ring, A = [rg[5], rg[4], rg[3], rg[2], rg[1], rg[0]], path = A, B = wall(path, { closed: true }), t = B.at, top = 47.3;
    const q = []; const add = (base, list) => list.forEach(([a, b, n]) => q.push([base + a + 0.32, base + b - 0.32, n]));
    add(t[0], [[0, 4.2, 2], [4.2, 8.45, 2], [8.45, 13.55, 3], [13.55, 17.8, 2], [17.8, 22, 2]]);
    for (const k of [1, 5]) { const v = k === 1 ? [0, 4.15, 8.4, 12.75, 17.05] : [0, 4.3, 8.65, 12.9, 17.05]; add(t[k], v.slice(0, 4).map((a, i) => [a, v[i + 1], 2])); }
    add(t[2], [[-0.05, t[3] - t[2] + 0.05, 2]]); add(t[4], [[-0.05, t[5] - t[4] + 0.05, 2]]);
    add(t[3], [[0, 3.85, 2], [3.75, 5.75, 1], [11.6, 13.55, 1], [13.45, 17.4, 2]]);
    const rows = [3, 4, 5, 6, 7, 8, 9, 10, 11]; let low = 7.05;
    rows.forEach((rw, i) => {
      const [y0, y1] = ROW[rw], next = i < 8 ? y1 + 0.34 : top;
      if (light) { B.rect(0, B.length, low, next, 0, K.tile); q.forEach(([a, b]) => B.rect(a, b, y0, y1, 0.03, K.night)); low = next; return; }
      B.face([[0, low], [B.length, low], [B.length, next], [0, next]], 0, K.tile, q.map(([a, b]) => [[a, y0], [b, y0], [b, y1], [a, y1]]));
      B.moulding(0, B.length, [[y1 + 0.02, 0], [y1 + 0.03, 0.05], [y1 + 0.3, 0.05], [y1 + 0.33, 0]], K.tc, { caps: false }); B.moulding(0, B.length, [[y0 - 0.2, 0], [y0 - 0.18, 0.07], [y0 - 0.02, 0.09], [y0, 0]], K.tc, { caps: false });
      q.forEach(([a, b, n], j) => {
        for (const [s, d] of [[a, 1], [b, -1]]) B.poly(d > 0 ? [[s, y0, 0], [s, y0, -0.2], [s, y1, -0.2], [s, y1, 0]] : [[s, y0, -0.2], [s, y0, 0], [s, y1, 0], [s, y1, -0.2]], K.tile); B.poly([[a, y0, -0.2], [b, y0, -0.2], [b, y0, 0], [a, y0, 0]], K.tc); B.poly([[a, y1, 0], [b, y1, 0], [b, y1, -0.2], [a, y1, -0.2]], K.tc);
        const w = (b - a - 0.24 * (n - 1)) / n;
        for (let k = 0; k < n; k++) { const l = a + k * (w + 0.24), r1 = l + w, v = wander(j * 31 + i * 7 + k), m = v < 0.25 ? K.frost : K.night; B.rect(l, r1, y0, y1, -0.18, K.frame); B.rect(l + 0.09, r1 - 0.09, y0 + 0.1, (y0 + y1) / 2 - 0.03, -0.172, K.night); B.rect(l + 0.09, r1 - 0.09, (y0 + y1) / 2 + 0.03, y1 - 0.08, -0.172, m);
          if (k) { B.box(l - 0.24, l, y0, y1, -0.18, -0.02, K.ironMid); } }
      });
      low = next;
    });
    B.rect(0, B.length, 46.9, 47.5, 0.02, K.tc);
  }

  // ---------------------------------------------------------------- the way in from LaSalle Street
  /** A marble balustrade pierced with two rows of square holes, from a to b (its lower edge), standing on a solid curb. */
  const pierced = (a, b, h = 0.8) => {
    const up = (q, v) => [q[0], q[1], q[2] + v], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 0.27)), d = [-(b[1] - a[1]) / l * 0.105, (b[0] - a[0]) / l * 0.105], off = (q, k) => [q[0] + d[0] * k, q[1] + d[1] * k, q[2]];
    const R = [[0.05, 0.27], [0.335, 0.555]], g = light ? 0 : 0.16;
    for (const k of [-1, 1]) { const A = off(a, k), Z = off(b, k), at = (t, v) => up(mix(A, Z, t), v);
      if (light) { quad(at(0, 0), at(1, 0), at(1, h), at(0, h), K.marble); continue; }
      for (const [v0, v1] of [[0, R[0][0]], [R[0][1], R[1][0]], [R[1][1], h]]) { const v = [at(0, v0), at(1, v0), at(1, v1), at(0, v1)]; quad(...v, K.marble); if (v1 - v0 > 0.12) clad(v, SLABS); }
      for (let i = 0; i < n; i++) for (const [v0, v1] of R) for (const [p, q] of [[i / n, (i + g) / n], [(i + 1 - g) / n, (i + 1) / n]]) quad(at(p, v0), at(q, v0), at(q, v1), at(p, v1), K.marble); }
    for (let i = 0; i < (light ? 0 : n); i++) for (const t of [(i + g) / n, (i + 1 - g) / n]) for (const [v0, v1] of R) { const q = mix(a, b, t); quad(up(off(q, -1), v0), up(off(q, 1), v0), up(off(q, 1), v1), up(off(q, -1), v1), K.line); }
    for (const v of light ? [h] : [0, R[0][0], R[0][1], R[1][0], R[1][1], h]) quad(up(off(a, -1), v), up(off(b, -1), v), up(off(b, 1), v), up(off(a, 1), v), v === h || !v ? K.marble : K.marbleDark);
  };
  /** The solid, mitred corner between two pierced slabs: [end of one, corner, start of the next]. */
  const cornerOf = ([a, b, c], h) => {
    const dir = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; }, [d, e] = [dir(a, b), dir(b, c)], m = 0.105 / (1 + d[0] * e[0] + d[1] * e[1]);
    const off = (p, n, r) => [p[0] + n[0] * r, p[1] + n[1] * r, p[2]], N = [[-d[1] * 0.105, d[0] * 0.105], [(-d[1] - e[1]) * m, (d[0] + e[0]) * m], [-e[1] * 0.105, e[0] * 0.105]], up = (p, v) => [p[0], p[1], p[2] + v], F = [1, -1].map((k) => [a, b, c].map((p, i) => off(p, N[i], k)));
    for (const f of F) for (const i of [0, 1]) quad(f[i], f[i + 1], up(f[i + 1], h), up(f[i], h), K.marble);
    for (const i of [0, 1]) for (const v of [h, 0]) quad(up(F[0][i], v), up(F[0][i + 1], v), up(F[1][i + 1], v), up(F[1][i], v), K.marble);
  };
  /** A flattened arch in a wall: its outline from foot to foot. */
  const basket = (w, y0, spring, top, n = light ? 6 : 16, e = 0.6) => [[-w / 2, y0], ...Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * (1 - i / n), c = Math.cos(a), q = Math.sin(a); return [w / 2 * Math.sign(c) * Math.abs(c) ** e, spring + (top - spring) * q ** e]; }), [w / 2, y0]];
  /** A beam under a ceiling, with its soffit. */
  const beam = (u, s, w, l, y0, y1, m = K.plaster) => { kit.box(u, -s, w, l, y0, y1, m); kit.flat([[u - w / 2, -s - l / 2], [u + w / 2, -s - l / 2], [u + w / 2, -s + l / 2], [u - w / 2, -s + l / 2]], y0, m, { down: true }); };
  const ceiling = (s0, s1, u0, u1, y, ds, du, lines = null) => {
    kit.flat([[u0, -s0], [u1, -s0], [u1, -s1], [u0, -s1]], y, K.panel, { down: true }); if (light) return;
    if (lines) for (const s of lines) beam((u0 + u1) / 2, s, u1 - u0, 0.16, y - 0.16, y); else row(s0, s1, ds, (s, p, i) => { if (i) beam((u0 + u1) / 2, s - p / 2, u1 - u0, 0.16, y - 0.16, y); }); row(u0, u1, du, (u, p, i) => { if (i) beam(u - p / 2, (s0 + s1) / 2, 0.07, s1 - s0, y - 0.08, y); });
  };
  /** A scroll frieze, marble on a gilt ground (the Tribune, 1888: 'elaborate carvings brought out in gold'), over a rectangle of a wall. */
  const scrolls = (B, a, b, y0, y1, z = 0.012) => { B.rect(a, b, y0, y1, z, K.ground); fine(() => { const c = [a, ...B.at.filter((v) => v > a + 0.01 && v < b - 0.01), b]; for (let i = 0; i < c.length - 1; i++) { const seg = Math.max(0, B.at.findLastIndex((v) => v <= (c[i] + c[i + 1]) / 2)); clad([[c[i], y0], [c[i + 1], y0], [c[i + 1], y1], [c[i], y1]].map(([s, y]) => B.point(s, y, z + 0.004, seg)).map((v) => [-v[1], v[0], v[2]]), 'gilt'); } }); };
  const LM = 27.2, lm = (q) => q.map(([s, ...r]) => [2 * LM - s, ...r]);
  function lobby() {
    const g = Y.gallery, H = 8.05, u0 = 1.72, U = 7.76, back = 9.4, deep = 10.2;
    const both = (pts, k) => (k < 0 ? pts : lm(pts)), hall = (pts, k) => wall(k < 0 ? pts : lm(pts).reverse());
    const room = [[22.6, u0], [22.6, 3.75], [21.75, 5.35], [21.75, 7.6], [22.75, back]];
    kit.flat([...room, ...lm(room).reverse()].map(([s, u]) => [u, -s]), 0.02, K.carpet); clad([[21.75, u0, 0.02], [2 * LM - 21.75, u0, 0.02], [2 * LM - 21.75, back, 0.02], [21.75, back, 0.02]], 'carpet'); clad([[24.4, back, 0.02], [30, back, 0.02], [30, 15.05, 0.02], [24.4, 15.05, 0.02]], 'carpet'); kit.flat([[back, -24.4], [15.05, -24.4], [15.05, -30], [back, -30]], 0.02, K.carpet); kit.flat([[15, -22.2], [18.1, -22.2], [18.1, -31.9], [15, -31.9]], 0.016, K.mosaic);
    fine(() => { for (const u of [2.3, 2.42]) quad([24.9, u, 0.026], [29.5, u, 0.026], [29.5, u + 0.05, 0.026], [24.9, u + 0.05, 0.026], K.line); for (const k of [-1, 1]) for (const s of [24.9, 25.02]) quad(...both([[s, 2.3, 0.026], [s + 0.05, 2.3, 0.026], [s + 0.05, 17.9, 0.026], [s, 17.9, 0.026]], k), K.line); });
    const LETTER = { color: '#2a2621', font: '700 Georgia, "Times New Roman", serif' };
    for (const k of [-1, 1]) {
      // the side walls, bent at both ends, with windows into the banks
      const B = hall(room, k), L = B.length, t = B.at, x = (v) => (k < 0 ? v : L - v), span = (a, b) => [Math.min(x(a), x(b)), Math.max(x(a), x(b))]; const T = k < 0 ? t : t.map((v) => L - v).reverse();
      B.rect(0, L, 0, H, 0, K.marble); B.at.slice(1).forEach((b, i) => { const p = B.points[i], q = B.points[i + 1]; clad([[-p[1], p[0], 0], [-q[1], q[0], 0], [-q[1], q[0], H], [-p[1], p[0], H]], SLABS); void b; });
      const win = (a, b, y0, y1) => { const [p, q] = span(a, b); B.box(p - 0.1, q + 0.1, y0 - 0.08, y1 + 0.08, 0, 0.05, K.marbleDim); B.rect(p, q, y0, y1, 0.055, K.dark); if (light) return; B.rect(p + 0.05, q - 0.05, y0 + (y1 - y0) * 0.45, y1 - 0.05, 0.06, K.lamp); B.rect(p + 0.05, q - 0.05, y0 + 0.05, y0 + (y1 - y0) * 0.43, 0.058, K.dim); fine(() => { const cloth = painted('curtain'); if (cloth) B.figure(p + 0.05, q - 0.05, y0 + 0.05, y0 + (y1 - y0) * 0.43, 0.062, cloth, 0.9); }); }; // gathered curtains below, lamplight over them
      win(T[1] - 1.6, T[1] - 0.04, 3.62, 7.0); win(T[2] - 1.05, T[2] - 0.2, 3.95, 6.4); win(T[2] + 0.38, T[2] + 1.98, 3.95, 6.4); win(T[3] + 0.75, T[3] + 1.5, 3.95, 6.45); if (k < 0) B.sign({ text: 'NORTH WESTERN', s: T[2] + 1.18, y: 5.2, w: 1.35, h: 0.17, z: 0.066, ...LETTER });
      { const [a, b] = span(0, L); scrolls(B, a, b, 3.44, 3.62); scrolls(B, a, b, 7.24, 7.62); fine(() => { B.moulding(a, b, [[7.1, 0], [7.14, 0.05], [7.22, 0.06], [7.24, 0]], K.marble, { caps: false }); }); B.moulding(a, b, [[7.62, 0], [7.68, 0.1], [7.8, 0.16], [7.9, 0.3], [8.05, 0.34]], K.marble, { caps: false }); B.box(a, b, 0, 0.2, 0, 0.03, K.marbleDim); }

      // the first flight climbs from the floor to the side wall, eight risers
      const q = (pts) => both(pts, k), face = (pts, m) => { const v = q(pts); if (m === K.marble) clad(v, SLABS); for (let i = 1; i < v.length - 1; i++) kit.tri(P(...v[0]), P(...v[i]), P(...v[i + 1]), m); }, step = (a, b, c, d, y, r) => { face([[...a, y - r], [...b, y - r], [...b, y], [...a, y]], K.marbleDim); face([[...a, y], [...b, y], [...c, y], [...d, y]], K.tread); fine(() => face([[...a, y - 0.012], [...b, y - 0.012], [...b, y - 0.03], [...a, y - 0.03]], K.marbleDark)); };
      const ua = 4.4, ub = 5.76, sa = 22.62;
      for (let i = 0; i < 8; i++) { const s = 24.55 - i * 0.33; step([s, ua], [s, ub], [i < 7 ? s - 0.34 : 21.75, ub], [i < 7 ? s - 0.34 : 21.75, ua], (i + 1) * 0.16, 0.16); }
      const slab = (u) => { const z = 0.07, out = [[24.68, 0], [24.68, 0.98], [24.5, 1.1], [24.2, 1.3], [sa, 2.3], [sa, 0]]; for (const d of [-z, z]) face(out.map(([s, y]) => [s, u + d, y]), K.marble); for (let i = 0; i < 4; i++) face([[out[i][0], u - z, out[i][1]], [out[i][0], u + z, out[i][1]], [out[i + 1][0], u + z, out[i + 1][1]], [out[i + 1][0], u - z, out[i + 1][1]]], K.marble); }; slab(ub + 0.05); slab(ua - 0.05);
      // the second runs along the wall, over a low arch, to a corner landing
      const low = (u) => 1.95 + (u - 5.9) * 0.43, ud = 7.55;
      for (let i = 0; i < 6; i++) { const u = 5.8 + i * 0.32; step([21.75, u], [sa, u], [sa, i < 5 ? u + 0.33 : back], [21.75, i < 5 ? u + 0.33 : back], 1.28 + (i + 1) * 0.16, 0.16); }
      { const arch = basket(1.24, 0, 0.95, 1.36, light ? 4 : 10).map(([x, y]) => [sa, 6.62 + x, y]), at = (u, y) => [sa, u, y]; face([at(5.76, 0), at(6.0, 0), at(6.0, 1.9), at(5.76, 1.9)], K.marble); face([at(7.24, 0), at(ud, 0), at(ud, 1.9), at(7.24, 1.9)], K.marble); for (let i = 1; i < arch.length - 2; i++) face([arch[i], arch[i + 1], [sa, arch[i + 1][1], 1.9], [sa, arch[i][1], 1.9]], K.marble); face([at(5.76, 1.9), at(ud, 1.9), at(ud, low(ud)), at(5.76, low(5.76))], K.marble); face([[21.8, 5.9, 0.03], [21.8, 7.6, 0.03], [21.8, 7.6, 1.45], [21.8, 5.9, 1.45]], K.dark); }
      pierced(...q([[sa, 5.95, low(5.95)], [sa, 7.44, low(7.44)]]), 0.72);
      const stub = (s, u, y0, y1, r) => { const [[a, b]] = q([[s, u]]); post(a, b, [[0, y0 - 0.06], [r * 0.5, y0 - 0.04], [r, y0], [r, y1 - 0.05], [r * 0.8, y1], [0, y1 + 0.01]], K.marble, 14); }; stub(sa, 5.86, 1.9, 2.76, 0.155); stub(sa, 7.52, 2.25, 3.78, 0.15);
      // the last turns back over a round-headed niche to the bridge
      const B0 = [sa, 7.55], C0 = [23.84, U], bot = (t) => 2.98 + 0.8 * t, at = (t, y, o = 0) => [B0[0] + (C0[0] - B0[0]) * t + o * 0.17, B0[1] + (C0[1] - B0[1]) * t - o, y];
      for (let i = 0; i < 7; i++) { const s = 22.05 + i * 0.26; step([s, back], [s, U], [s + 0.27, U], [s + 0.27, back], 2.24 + (i + 1) * 0.18, 0.18); }
      { const t0 = k < 0 ? 0.2 : 0.55, t1 = t0 + 0.43, arch = Array.from({ length: light ? 5 : 11 }, (_, i, n = light ? 4 : 10) => { const w = Math.PI * (1 - i / n); return [(t0 + t1) / 2 + (t1 - t0) / 2 * Math.cos(w), 1.72 + 0.26 * Math.sin(w)]; }); face([at(0, 0), at(t0, 0), at(t0, 2.1), at(0, 2.1)], K.marble); face([at(t1, 0), at(1, 0), at(1, 2.1), at(t1, 2.1)], K.marble); face([at(0, 2.1), at(1, 2.1), at(1, bot(1)), at(0, bot(0))], K.marble); face([at(t0, 0), at(t1, 0), at(t1, 0.25), at(t0, 0.25)], K.marble); for (let i = 0; i < arch.length - 1; i++) face([at(...arch[i]), at(...arch[i + 1]), at(arch[i + 1][0], 2.1), at(arch[i][0], 2.1)], K.marble); { const e = k < 0 ? [t0, t1] : [0.1, 1.25]; face([at(e[0], 0, -0.3), at(e[1], 0, -0.3), at(e[1], 2.1, -0.3), at(e[0], 2.1, -0.3)], k < 0 ? K.marbleDark : K.dark); } }
      { const t = 1 - 0.08 / Math.hypot(C0[0] - B0[0], C0[1] - B0[1]); pierced(...q([at(0.1, bot(0.1)), at(t, bot(t))]), 0.79); cornerOf(q([at(t, bot(t)), [...C0, bot(1)], [...mix(C0, [24.25, 7.7], 0.08 / Math.hypot(0.41, 7.7 - U)), 3.78]]), 0.79); }

      // the jamb beside the way through, its bead, and the arch that leads aside beneath the bridge
      face([[23.84, U, 0], [24.33, U, 0], [24.33, U, 2.86], [23.84, U, 2.86]], K.marble); face([[23.8, U - 0.03, 0], [24.37, U - 0.03, 0], [24.37, U - 0.03, 0.3], [23.8, U - 0.03, 0.3]], K.marble); face([[24.37, U - 0.03, 0], [24.37, U + 0.45, 0], [24.37, U + 0.45, 0.3], [24.37, U - 0.03, 0.3]], K.marble);
      fine(() => { const r = [[23.9, 0.3], [23.9, 2.98], ...[18, 36, 54, 72, 90].map((d) => [23.9 + 0.42 * (1 - Math.cos(d * Math.PI / 180)), 2.98 + 0.42 * Math.sin(d * Math.PI / 180)])].map(([s, y]) => q([[s, U - 0.012, y]])[0]); for (let i = 0; i < r.length - 1; i++) bar(r[i], r[i + 1], 0.022, K.marbleDark, 4); });
      const A = hall([[24.33, U], [24.33, back]], k), c = A.length / 2; A.face([[0, 2.35], [A.length, 2.35], [A.length, g], [0, g]], 0, K.marble); for (const [a, b] of [[0, 0.16], [A.length - 0.16, A.length]]) A.rect(a, b, 0, 2.35, 0, K.marble); fine(() => { const v = basket(A.length - 0.32, 1.9, 1.95, 2.35, 10); for (let i = 1; i < v.length - 2; i++) A.poly([[c + v[i][0], v[i][1], 0], [c + v[i + 1][0], v[i + 1][1], 0], [c + v[i + 1][0], 2.35, 0], [c + v[i][0], 2.35, 0]], K.marble); });
      face([[22.6, U + 0.1, 0], [22.6, back, 0], [22.6, back, 2.4], [22.6, U + 0.1, 2.4]], K.dim); face([[22.6, back - 0.02, 0], [24.655, back - 0.02, 0], [24.655, back - 0.02, 3.2], [22.6, back - 0.02, 3.2]], K.marble); face([[24.655, back - 0.02, 0], [24.655, back + 0.03, 0], [24.655, back + 0.03, 3.2], [24.655, back - 0.02, 3.2]], K.marble); face([[22.6, U + 0.02, 2.36], [24.325, U + 0.02, 2.36], [24.325, back, 2.36], [22.6, back, 2.36]], K.marble); { const [[s]] = both([[24.5, back]], k); kit.box(back + 0.02, -s, 0.1, 0.46, 2.84, 3.5, K.marble); }
    }
    ceiling(21.75, 2 * LM - 21.75, u0, back, H, 20, 20);
    // boards laid from side to side, under crossing pairs of beams
    fine(() => { for (let u = u0 + 0.42; u < back; u += 0.44) kit.flat([[u, -22.3], [u + 0.022, -22.3], [u + 0.022, -32.1], [u, -32.1]], H - 0.004, K.joint, { down: true }); for (const u of [2.55, 2.97, 6.62, 7.04]) beam(u, LM, 0.15, 10.4, H - 0.13, H); for (const s of [23.85, 24.45, 29.95, 30.55]) beam(5.5, s, 7.6, 0.28, H - 0.22, H); });
    // above the doors, inside
    const D = wall([[2 * LM - 22.6, u0], [22.6, u0]]), dc = D.length / 2 + LM - 26.97; const fan = basket(5.7, 2.562, 2.95, 5.8, light ? 6 : 28, 1).map(([x, y]) => [x + dc, y]); D.face([[0, 2.56], ...fan, [D.length, 2.56], [D.length, H], [0, H]], 0, K.marble); fine(() => { for (let i = 1; i < fan.length - 2; i++) { const e = (v) => 2 * LM - 22.6 - v, [p, q] = [fan[i], fan[i + 1]]; clad([[e(p[0]), u0, p[1]], [e(q[0]), u0, q[1]], [e(q[0]), u0, 5.82], [e(p[0]), u0, 5.82]], SLABS); } }); for (const [a, b] of [[0, dc - 2.85], [dc + 2.85, D.length]]) { D.rect(a, b, 0, 2.56, 0, K.marble); const e = (v) => 2 * LM - 22.6 - v; clad([[e(a), u0, 0], [e(b), u0, 0], [e(b), u0, 5.82], [e(a), u0, 5.82]], SLABS); } clad([[2 * LM - 22.6, u0, 5.82], [22.6, u0, 5.82], [22.6, u0, H], [2 * LM - 22.6, u0, H]], SLABS);

    // the bridge: a flat front over the way through, its balustrade swinging back in the middle
    const X = wall([[23.84, U], [2 * LM - 23.84, U]]), cx = X.length / 2, W2 = 2.87;
    const head = [[cx - W2, 2.72], [cx - W2 + 0.06, 2.73], [cx - W2 + 0.08, 2.79], [cx - W2 + 0.14, 2.81], [cx - W2 + 0.16, 2.87]], h2 = [...head, ...head.map(([s, y]) => [2 * cx - s, y]).reverse()];
    X.face([[0, 2.86], ...h2, [X.length, 2.86], [X.length, 3.78], [0, 3.78]], 0, K.marble); clad([[23.84, U, 2.87], [2 * LM - 23.84, U, 2.87], [2 * LM - 23.84, U, 3.78], [23.84, U, 3.78]], SLABS);
    const half = [[23.84, U], [24.25, 7.7], [24.75, 7.78], [25.3, 8.05], [25.8, 8.42], [26.35, 8.68], [LM, 8.76]], line = [...(light ? [half[0], half[3], half[6]] : half)], rail = [...line, ...lm(line).reverse().slice(1)];
    for (let i = 0; i < rail.length - 1; i++) { const a = rail[i], b = rail[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), e = 0.03 / l, c = 0.08 / l; pierced([...mix(a, b, i ? -e : c), 3.78], [...mix(a, b, i === rail.length - 2 ? 1 - c : 1 + e), 3.78], 0.79); }
    kit.flat([[U, -23.84], ...rail.map(([s, u]) => [u, -s]), [U, -(2 * LM - 23.84)]], 3.77, K.marble); kit.flat([[U, -23.84], [back, -22.7], [13.6, -24.4], [13.6, -30], [back, -(2 * LM - 22.7)], [U, -(2 * LM - 23.84)]], g, K.carpet);
    ceiling(24.33, 2 * LM - 24.33, U + 0.02, back, 2.9, 1.45, 0.8, [25.8, 27.2, 28.6]);
    // the wall above it, one wide flattened arch framed in scrollwork
    const T = wall([[22.7, back], [2 * LM - 22.7, back]]), tc = T.length / 2, arch = basket(6.44, g, 4.9, 7.06, light ? 8 : 24, 0.77), open = arch.map(([x, y]) => [x + tc, y]);
    T.face([[0, g], ...open, [T.length, g], [T.length, H], [0, H]], 0, K.marble); scrolls(T, 0.9, T.length - 0.9, 7.34, 7.66, 0.014); T.moulding(0, T.length, [[7.66, 0], [7.72, 0.1], [7.82, 0.16], [7.92, 0.3], [8.05, 0.34]], K.marble, { caps: false });
    scrolls(T, tc - 3.6, tc - 3.36, 4.6, 7.34, 0.014); scrolls(T, 30.92 - 22.7, 31.5 - 22.7, 4.6, 7.34, 0.02);
    fine(() => {
      const f = (q, o) => [q[0] * (1 + o * 0.25 / 3.22), 4.9 + (q[1] - 4.9) * (1 + o / 2.16)], band = (o0, o1, z, m) => { for (let i = 1; i < arch.length - 2; i++) { const v = [f(arch[i], o0), f(arch[i + 1], o0), f(arch[i + 1], o1), f(arch[i], o1)].map(([x, y]) => [x + tc, y, z]); T.poly(v, m); } }; band(0.2, 0.235, 0.02, K.marbleDark);
      // scrolls fill the corners between the arch and its frame
      for (let i = 1; i < arch.length - 2; i++) { const [p, q] = [f(arch[i], 0.3), f(arch[i + 1], 0.3)].map(([x, y]) => [Math.abs(x) > 3.22 ? 3.29 * Math.sign(x) : x, Math.min(y, 7.25)]), U = (v) => T.point(tc + v[0], v[1], 0.008), lift = (v) => U([v[0], 7.25]); if (q[0] - p[0] < 1e-3 || p[1] + q[1] > 14.46) continue; const v = [U(p), U(q), lift(q), lift(p)]; kit.quad(...v, K.ground); clad(v.map((a) => [-a[1], a[0], a[2]]), 'gilt'); }
    });
    for (let i = 1; i < arch.length - 2; i++) quad([arch[i][0] + LM, back, arch[i][1]], [arch[i + 1][0] + LM, back, arch[i + 1][1]], [arch[i + 1][0] + LM, deep, arch[i + 1][1]], [arch[i][0] + LM, deep, arch[i][1]], K.marble); for (const k of [-1, 1]) quad([LM + k * 3.22, back, g], [LM + k * 3.22, deep, g], [LM + k * 3.22, deep, 4.95], [LM + k * 3.22, back, 4.95], K.marble);
    // the upper hall behind it, with its lifts and a drum lantern
    kit.at(0, 0, 0, () => { for (const k of [-1, 1]) { const B = hall([[23.95, deep], [23.95, 13.6]], k); cars(B, 0, 3.4, 2, 3.7, K.iron); const [[s, u]] = both([[24.5, 10.75]], k); post(s, u, [[0.28, 0], [0.24, 0.12], [0.22, 2.9], [0.3, 3.1], [0.3, 3.7]], K.marble, 12); } quad([23.9, 13.6, 0], [30.5, 13.6, 0], [30.5, 13.6, 3.7], [23.9, 13.6, 3.7], K.dim); fine(() => { for (const [a, b] of [[24.3, 25.4], [25.6, 26.9], [27.5, 28.8], [29, 30.1]]) quad([a, 13.58, 0.9], [b, 13.58, 0.9], [b, 13.58, 2.9], [a, 13.58, 2.9], K.frost); }); }, g);
    ceiling(23.9, 30.5, back + 0.05, 13.6, 7.2, 2.2, 0.9); { const a = [29.0, 10.9]; post(...a, [[0.02, 7.2], [0.02, 6.95]], K.iron, 6); post(...a, [[0.3, 6.5], [0.33, 6.52], [0.33, 6.9], [0.28, 6.96], [0, 6.97]], K.iron, 14); post(...a, [[0, 6.49], [0.29, 6.5]], K.lamp, 14); }
    // the elevator hall: three cars a side behind wrought grilles
    ceiling(24.4, 30, back, 15.05, 3.14, 1.38, 0.95, [25.8, 27.2, 28.6]); ceiling(22.25, 31.85, 15.05, 18.05, 3.14, 1.6, 1.5, [23.0, 24.4, 25.8, 27.2, 28.6, 30.0, 31.4]);
    for (const k of [-1, 1]) cars(hall([[24.65, back], [24.65, 15.05]], k), 0, 5.65, 3);
    for (const k of [-1, 1]) { const a = k < 0 ? 24.65 : 29.75, b = k < 0 ? 22.25 : 31.85; quad([a, 15.05, 0], [b, 15.05, 0], [b, 15.05, 3.16], [a, 15.05, 3.16], K.iron); quad([b, 15.05, 0], [b, 18.05, 0], [b, 18.05, 3.16], [b, 15.05, 3.16], K.marbleDim); }
  }
  const cars = (B, a, b, n, h = 3.2, stone = K.marbleDim) => {
    if (light) { B.rect(a, b, 0, h, 0, stone); bays(B, a, b, n, (p, q) => B.rect(p + 0.3, q - 0.3, 0, 2.5, 0.02, K.dark)); return; }
    const w = 0.34, d = Math.min(2.5, h - 0.4); B.rect(a, b, d + 0.1, h, 0, stone); if (stone === K.iron) row(a, b, 0.55, (s, p) => { B.rect(s - p / 2 + 0.06, s + p / 2 - 0.06, d + 0.2, h - 0.14, 0.01, K.pane); }); B.rect(a, b, 0, d + 0.1, -0.1, K.dark);
    bays(B, a, b, n, (p, q) => { for (const [l, r] of [[p, p + w], [q - w, q]]) { B.box(l, r, 0, d + 0.1, -0.1, 0, stone); B.box(l, r, 0, 0.2, 0, 0.02, K.marbleDim); } p += w; q -= w; for (const s of [p + 0.03, q - 0.03, (p + q) / 2]) B.box(s - 0.03, s + 0.03, 0, d + 0.1, -0.08, 0.01, K.iron); B.box(p, q, d, d + 0.1, -0.08, 0.02, K.iron);
      row(p, q, 0.1, (s) => B.rect(s - 0.008, s + 0.008, 0.02, d, -0.05, K.ironMid)); for (const y of [0.3, 1.0, 1.7, 2.1]) B.rect(p, q, y, y + 0.03, -0.045, K.ironMid); row(p, q, 0.2, (s, v) => { for (const y of [0.65, 1.9]) B.poly([[s - v / 2, y, -0.042], [s, y - 0.1, -0.042], [s + v / 2, y, -0.042], [s, y + 0.1, -0.042]], K.ironMid); }); });
  };

  // ---------------------------------------------------------------- the way in from Adams Street
  function adams() {
    const y = 0.02, h = 3.2, v0 = 1.62;
    kit.flat([[33.9, -v0], [39.3, -v0], [39.3, -5.2], [33.9, -5.2]], y, K.mosaic); kit.flat([[28.4, -5.2], [41.2, -5.2], [41.2, -9.5], [28.4, -9.5]], y, K.mosaic); kit.flat([[28.4, -9.5], [30.7, -9.5], [30.7, -17.7], [28.4, -17.7]], y, K.mosaic);
    const a = wall([[v0, 39.3], [5.2, 39.3]]), b = wall([[5.2, 33.9], [v0, 33.9]]); for (const B of [a, b]) { B.rect(0, B.length, 0, 4.6, 0, K.marble); B.box(0, B.length, 0, 0.16, 0, 0.03, K.marbleDark); }
    const d = wall([[v0, 33.9], [v0, 39.3]]); d.face([[0, 2.56], ...basket(4.0, 2.56, 2.58, 4.5, light ? 6 : 28, 1).map(([x, q]) => [x + ENTRY - 33.9, q]), [d.length, 2.56], [d.length, 4.6], [0, 4.6]], 0, K.marble); for (const [p, q] of [[0, ENTRY - 33.9 - 2.02], [ENTRY - 33.9 + 2.02, d.length]]) d.rect(p, q, 0, 2.56, 0, K.marble);
    ceiling(v0, 5.2, 33.9, 39.3, 4.6, 1.2, 1.1); const over = wall([[5.2, 33.9], [5.2, 39.3]].reverse()); over.rect(0, over.length, h, 4.6, 0, K.marble);
    for (const [p, q] of [[28.4, 33.9], [39.3, 41.2]]) { const B = wall([[5.2, p], [5.2, q]]); B.rect(0, B.length, 0, h, 0, K.marble); }
    cars(wall([[9.5, 41.2], [9.5, 30.7]]), 0, 10.5, 5); for (const [u, k] of [[41.2, 1], [28.4, -1]]) { const B = wall(k > 0 ? [[5.2, u], [9.5, u]] : [[9.5, u], [5.2, u]]); B.rect(0, B.length, 0, h, 0, K.marble); }
    for (const [u, k] of [[30.7, 1], [28.4, -1]]) { const B = wall(k > 0 ? [[9.5, u], [17.7, u]] : [[17.7, u], [9.5, u]]); B.rect(0, B.length, 0, h, 0, K.marbleDim); B.box(0, B.length, 0, 0.16, 0, 0.03, K.marbleDark); fine(() => bays(B, 0.4, B.length - 0.4, 4, (p, q, i) => { if (k > 0 && i > 1) return; B.rect(p + 0.2, q - 0.2, 0.9, 2.6, 0.01, K.frost); B.moulding(p + 0.12, q - 0.12, [[2.6, 0], [2.64, 0.05], [2.74, 0.05], [2.76, 0]], K.oak); B.box(p + 0.12, p + 0.2, 0.9, 2.6, 0, 0.04, K.oak); B.box(q - 0.2, q - 0.12, 0.9, 2.6, 0, 0.04, K.oak); B.box(p + 0.12, q - 0.12, 0.84, 0.9, 0, 0.06, K.oak); })); }
    ceiling(5.2, 9.5, 28.4, 41.2, h, 1.4, 1.28); ceiling(9.5, 17.7, 28.4, 30.7, h, 1.37, 1.15);
  }

  ground(); gallery(); grandStair(); westStairs(); roofs(); lightCourt(); lobby(); adams();
}
