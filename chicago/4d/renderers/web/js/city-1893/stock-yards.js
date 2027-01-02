// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The Union Stock Yard: pens, roofed pens, elevated drives, sheep houses, the water works and its
 * tower, the tracks at the gate, and the small offices.
 *
 * Origin: the middle of the main arch of the Union Stock Gate; u east, v north. Plan: Rascher's
 * atlas of August 1891 (stock-yards-plan.js). Fence heights and plank work: the 1893 photograph
 * from the pens; drives, sheds and tower: postcard photographs of about 1905 to 1910.
 */
import { mat, M, FAMILY as F, offsetRing } from '../city-kit-1893.js';
import { OPEN, ROOFED, GATES, SHIPPING, DRIVES, SHEEP } from './stock-yards-plan.js';
import { skin } from './stock-yards-exchange.js';
import { house } from './stock-yards-town.js';

const PLANK = ['#7d7264', '#6a6053', '#877c6c', '#74695a', '#5f564a'].map((c) => mat(c, F.signpaint)), POST = mat('#5b5145', F.signpaint), CAP = mat('#978d7c', F.signpaint), MUD = mat('#71685a', F.ground), DECK = mat('#786d5d', F.wood);
const SHINGLE = mat('#67635b', F.frame), TAR = mat('#5b5852', F.ground), BOARD = mat('#8a7d69', F.frame), PALE = mat('#a59a83', F.frame), RAIL = mat('#8f8c86', F.iron), RUST = mat('#55493f', F.iron), TIE = mat('#5a4f43', F.wood), BALLAST = mat('#857b6c', F.ground);
const BRICK = mat('#7e4c3b', F.brick), COMMON = mat('#8a5d48', F.brick), STONE = mat('#a79d88', F.carved), SLATE = mat('#505356', F.stone), SASH = mat('#6b5c4b', F.signpaint), WHITE = mat('#b9b19e', F.signpaint);
const box4 = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
const hash = (a, b = 0) => { const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return x - Math.floor(x); };

/** A plank fence, 1.65 m to its cap. near: every plank and post. */
function fence(kit, a, b, near = false) {
  const L = dist(a, b); if (L < .4) return;
  const d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [d[1], -d[0]], P = (s, o, y) => [a[0] + d[0] * s + n[0] * o, a[1] + d[1] * s + n[1] * o, y], pick = (i, j = 0) => PLANK[Math.floor(hash(i + 3.1 * a[0], j + b[1] + a[1]) * 5)];
  const both = (y0, y1, o, mm) => { kit.quad(P(0, o, y0), P(L, o, y0), P(L, o, y1), P(0, o, y1), mm); kit.quad(P(L, -o, y0), P(0, -o, y0), P(0, -o, y1), P(L, -o, y1), mm); };
  if (kit.light) { both(.15, 1.62, .03, pick(0)); return; }
  const k = Math.max(1, Math.round(L / (near ? 2.7 : 3.4)));
  if (!near) { // the far fences: whole-length boards, and each post as the two faces that show
    for (let i = 0; i < 5; i++) { const y = .1 + i * .292 + .02 * hash(i, L); both(y, y + .24, .03, pick(i)); }
    kit.quad(P(0, .13, 1.6), P(L, .13, 1.6), P(L, -.13, 1.6), P(0, -.13, 1.6), CAP);
    for (let i = 0; i <= k; i++) { const s = Math.min(L - .08, Math.max(.08, L * i / k)); for (const f of [1, -1]) { const q = [P(s - .075, f * .075, 0), P(s + .075, f * .075, 0), P(s + .075, f * .075, 1.59), P(s - .075, f * .075, 1.59)]; kit.quad(...(f > 0 ? q : q.reverse()), POST); } }
    return;
  }
  // boards two bays long, broad and close, none quite level with the next
  const J = Math.max(1, Math.round(k / 2));
  for (let j = 0; j < J; j++) for (let i = 0; i < 5; i++) {
    const s = L * j / J, e = L * (j + 1) / J, y = .09 + i * .296, w = .215 + .035 * hash(i, j + L), t = .022 * (hash(j, i + a[0]) - .5) * 2, u = .022 * (hash(j + 9, i + a[1]) - .5) * 2, o = .03 + .008 * ((i + j) % 2), m = pick(i, j);
    kit.quad(P(s, o, y + t), P(e, o, y + u), P(e, o, y + w + u), P(s, o, y + w + t), m); kit.quad(P(e, -o, y + u), P(s, -o, y + t), P(s, -o, y + w + t), P(e, -o, y + w + u), m);
  }
  both(1.57, 1.615, .15, CAP); kit.quad(P(0, .15, 1.615), P(L, .15, 1.615), P(L, -.15, 1.615), P(0, -.15, 1.615), CAP); kit.quad(P(0, -.15, 1.57), P(L, -.15, 1.57), P(L, .15, 1.57), P(0, .15, 1.57), CAP);
  for (let i = 0; i <= k; i++) { const s = L * i / k, c = P(s, i === 0 || i === k ? 0 : -.09, 0), h = i === 0 || i === k ? 1.95 : 1.56, r = .075; for (const [x, y, e, f] of [[-r, -r, r, -r], [r, -r, r, r], [r, r, -r, r], [-r, r, -r, -r]]) kit.quad([c[0] + x, c[1] + y, 0], [c[0] + e, c[1] + f, 0], [c[0] + e, c[1] + f, h], [c[0] + x, c[1] + y, h], POST); kit.flat(box4(c[0] - r, c[1] - r, c[0] + r, c[1] + r), h, CAP); }
}
/** A hung gate: five boards on a braced frame between two taller posts. */
function gate(kit, a, b, swing = 0) {
  const L = dist(a, b), deg = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
  for (const p of [a, b]) kit.box(p[0], p[1], .2, .2, 0, 2.05, POST, { top: CAP });
  kit.at(a[0], a[1], deg + swing, () => { const q = (x0, y0, x1, y1, o, w, m) => { const l = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / l * w, ny = (x1 - x0) / l * w; for (const s of [1, -1]) { const r = [[x0 - nx, y0 - ny], [x1 - nx, y1 - ny], [x1 + nx, y1 + ny], [x0 + nx, y0 + ny]].map(([x, y]) => [x, -s * o, y]); kit.quad(...(s > 0 ? r : r.reverse()), m); } };
    for (let i = 0; i < 5; i++) q(.14, .24 + i * .3, L - .14, .24 + i * .3, .02, .09, PLANK[i % 3]);
    for (const x of [.22, L - .22]) q(x, .12, x, 1.62, .045, .07, CAP); q(L - .24, .16, .1, 1.95, .05, .06, CAP); if (L > 4) q(L * .5, .12, L * .5, 1.62, .045, .07, CAP); });
}
/** A feed rack and its trough against a fence. */
function trough(kit, e, n, deg, L = 3) { kit.at(e, n, deg, () => { kit.box(0, 0, L, .5, .28, .32, DECK, { bottom: DECK }); for (const d of [-.25, .25]) kit.box(0, d, L, .05, .28, .62, PLANK[0]); for (const x of [-L / 2 + .2, 0, L / 2 - .2]) kit.box(x, 0, .1, .44, 0, .28, POST); kit.bar([-L / 2, -.25, .62], [-L / 2, .5, 1.45], .04, POST); kit.bar([L / 2, -.25, .62], [L / 2, .5, 1.45], .04, POST); kit.bar([-L / 2, -.25, 1.3], [L / 2, -.25, 1.3], .04, PLANK[2]); }); }

/** A fence with a lane gate let into it near its start. */
function fenceGate(kit, a, b, near) {
  const L = dist(a, b); if (kit.light || !near || L < 7) return fence(kit, a, b, near);
  const p = mix(a, b, .5 / L), q = mix(a, b, 3.7 / L); fence(kit, a, p, near); gate(kit, p, q); fence(kit, q, b, near);
}

function scaleHouse(kit, [u0, v0, u1, v1], name) {
  const ring = box4(u0, v0, u1, v1);
  for (let i = 0; i < 4; i++) { const W = kit.wall([ring[i], ring[(i + 1) % 4]]), L = W.length, n = Math.max(1, Math.round(L / 3.2)); skin(kit, W, { y0: 0, y1: 3.1 }, BOARD, Array.from({ length: n }, (_, k) => (k === (i ? -1 : Math.floor(n / 2)) ? { s: L * (k + .5) / n, w: 1, y: .1, h: 2.1, reveal: .1, sash: { type: 'door', frame: SASH, lights: [1] } } : { s: L * (k + .5) / n, w: 1, y: 1, h: 1.35, reveal: .1, sash: { frame: WHITE } }))); for (let k = 0; k < n; k++) { const s = L * (k + .5) / n; if (k !== (i ? -1 : Math.floor(n / 2))) { kit.fine(() => { W.box(s - .62, s - .5, .9, 2.47, 0, .05, WHITE); W.box(s + .5, s + .62, .9, 2.47, 0, .05, WHITE); W.box(s - .62, s + .62, 2.35, 2.47, 0, .05, WHITE); W.box(s - .66, s + .66, .88, .98, 0, .08, WHITE); }); } } if (name && !i) W.sign({ text: name, s: L / 2, y: 2.78, w: Math.min(L * .8, 7), h: .36, z: .05, bg: '#b8b09c', color: '#3b3229' }); }
  const r = offsetRing(ring, .5); if (u1 - u0 > v1 - v0) kit.gable(...r, 3, 4.6, SHINGLE, { ends: BOARD }); else kit.gable(r[1], r[2], r[3], r[0], 3, 4.6, SHINGLE, { ends: BOARD });
}

function openPens(kit) {
  const yard = [[-223.3, 11, -52, 66], [-111.5, -127, -14.8, -6.5]], within = (r) => yard.some((y) => r[0] >= y[0] && r[1] >= y[1] && r[2] <= y[2] && r[3] <= y[3]);
  for (const y of yard) kit.flat(box4(...y), .02, MUD);
  for (const b of OPEN) {
    if (!within(b.r)) kit.flat(box4(...b.r), .02, MUD);
    const [u0, v0, u1, v1] = b.r, near = !!b.near, full = (l, lo, hi) => l.map((x) => (Array.isArray(x) ? x : [x, lo, hi])), U = full(b.u, v0, v1), V = full(b.v, u0, u1);
    const clear = (p) => b.scale && p[0] > b.scale[0] - .1 && p[0] < b.scale[2] + .1 && p[1] > b.scale[1] - .1 && p[1] < b.scale[3] + .1;
    const run = (p, q, g) => { const m = mix(p, q, .5); if (!clear(m)) (g && (!b.gates || b.gates.includes(g)) ? fenceGate : fence)(kit, p, q, near); };
    // the outline, broken at every fence that meets it, with a gate to each pen
    for (const v of [v0, v1]) { const c = [u0, ...U.filter((x) => (v === v0 ? x[1] <= v0 + .1 : x[2] >= v1 - .1)).map((x) => x[0]).sort((a, e) => a - e), u1]; for (let i = 0; i < c.length - 1; i++) v === v1 ? run([c[i + 1], v], [c[i], v], 'N') : run([c[i], v], [c[i + 1], v], 'SN'[+(v === v1)]); }
    for (const u of [u0, u1]) { const c = [v0, ...V.filter((x) => (u === u0 ? x[1] <= u0 + .1 : x[2] >= u1 - .1)).map((x) => x[0]).sort((a, e) => a - e), v1]; for (let i = 0; i < c.length - 1; i++) u === u0 ? run([u, c[i + 1]], [u, c[i]], 'W') : run([u, c[i]], [u, c[i + 1]], 'E'); }
    for (const [u, a, e] of U) { const c = [a, ...V.filter((x) => x[1] <= u + .1 && x[2] >= u - .1 && x[0] > a && x[0] < e).map((x) => x[0]).sort((p, q) => p - q), e]; for (let i = 0; i < c.length - 1; i++) run([u, c[i]], [u, c[i + 1]], false); }
    for (const [v, a, e] of V) { const c = [a, ...U.filter((x) => x[1] <= v + .1 && x[2] >= v - .1 && x[0] > a && x[0] < e).map((x) => x[0]).sort((p, q) => p - q), e]; for (let i = 0; i < c.length - 1; i++) run([c[i], v], [c[i + 1], v], false); }
    if (b.racks) kit.fine(() => { for (const [e, n, deg, L] of b.racks) trough(kit, e, n, deg, L); }); else if (near) kit.fine(() => { for (const [u, a, e] of U) if (e - a > 8) trough(kit, u + .6, (a + e) / 2 + 4, 90); for (const [v, a, e] of V) if (e - a > 8) trough(kit, (a + e) / 2, v - .6, 180); });
    if (b.scale) scaleHouse(kit, b.scale, b.name);
  }
  kit.fine(() => { for (const [a, b] of GATES) gate(kit, a, b); });
}

/** Roofed pens: low hipped roofs side by side on posts, planked round. */
function roofedPens(kit) {
  for (const b of ROOFED) {
    const [u0, v0, u1, v1] = b.r, ring = b.ring ?? box4(...b.r), near = !!b.near;
    ring.forEach((p, i) => fenceGate(kit, p, ring[(i + 1) % ring.length], near));
    for (let i = 0; i < b.n; i++) {
      const t0 = i / b.n, t1 = (i + 1) / b.n;
      let q;
      if (b.ring) { const e = (v) => { const [a, z] = [ring[1], ring[2]], t = (v - a[1]) / (z[1] - a[1]); return a[0] + (z[0] - a[0]) * t; }, a = v0 + (v1 - v0) * t0, z = v0 + (v1 - v0) * t1; q = [[ring[0][0], a], [e(a), a], [e(z), z], [ring[3][0], z]]; }
      else if (b.ridge === 'u') q = box4(u0, v0 + (v1 - v0) * t0, u1, v0 + (v1 - v0) * t1);
      else { const a = u0 + (u1 - u0) * t0, z = u0 + (u1 - u0) * t1; q = [[z, v0], [z, v1], [a, v1], [a, v0]]; }
      const w = dist(q[1], q[2]), h = Math.min(1.9, w * .17), r = offsetRing(q, .02); kit.gable(...r, 3.05, 3.05 + h, SHINGLE, { hip: w * .45, ends: SHINGLE }); kit.flat(q, 3.04, DECK, { down: true });
      kit.fine(() => { const L = dist(q[0], q[1]), n = Math.max(1, Math.round(L / (near ? 4 : 11))); for (let k = 0; k <= n; k++) for (const [p0, p1] of i ? [[q[3], q[2]]] : [[q[0], q[1]], [q[3], q[2]]]) { const c = mix(p0, p1, k / n), x = .08; for (const [e, f, g, j] of [[-x, -x, x, -x], [x, -x, x, x], [x, x, -x, x], [-x, x, -x, -x]]) kit.quad([c[0] + e, c[1] + f, 0], [c[0] + g, c[1] + j, 0], [c[0] + g, c[1] + j, 3.05], [c[0] + e, c[1] + f, 3.05], POST); } });
    }
    if (b.scale) scaleHouse(kit, b.scale, 'SCALE No. 2. DIV. A');
  }
}

/** Point a share t along a path. */
function along(path, t) { const l = path.slice(1).map((p, i) => dist(path[i], p)), all = l.reduce((a, b) => a + b, 0); let s = t * all; for (let i = 0; i < l.length; i++) { if (s <= l[i] + 1e-6) return mix(path[i], path[i + 1], Math.min(1, s / l[i])); s -= l[i]; } return path.at(-1); }
function shipping(kit) {
  for (const s of SHIPPING) for (let i = 0; i <= s.n; i++) {
    const a = along(s.a, i / s.n), b = along(s.b, i / s.n); fence(kit, a, b, i < 6); if (i === s.n) break;
    const a1 = along(s.a, (i + 1) / s.n), b1 = along(s.b, (i + 1) / s.n); fenceGate(kit, a, a1, i < 4); fenceGate(kit, b, b1, i < 4);
    // the loading chute to the cars: a ramp between board sides
    if (kit.light) continue;
    const m = mix(b, b1, .55), d = mix(b1, b, 1).map((x, k) => x - b1[k]), l = Math.hypot(...d), o = [-d[1] / l, d[0] / l], out = o[0] < 0 ? o.map((x) => -x) : o, deg = Math.atan2(out[1], out[0]) * 180 / Math.PI;
    if (Math.abs(m[1]) < 9) continue;
    kit.at(m[0], m[1], deg, () => { const L = 2.6, h = 1.05; for (const y of [-.95, .95]) { const q = [[0, y, .1], [L, y, h], [L, y, h + 1.5], [0, y, 1.6]]; kit.quad(...q, PLANK[1]); kit.quad(...q.slice().reverse(), PLANK[1]); } kit.quad([0, -.95, .08], [L, -.95, h], [L, .95, h], [0, .95, .08], DECK); kit.box(L - .08, -.95, .14, .14, 0, h + 1.6, POST); kit.box(L - .08, .95, .14, .14, 0, h + 1.6, POST); });
  }
}

/** An elevated drive: trestle bents, a planked floor 4.4 m up, board sides and, where the plan says covered, a roof. */
function drives(kit) {
  const Y = 4.4;
  for (const d of DRIVES) for (let i = 0; i < d.p.length - 1; i++) {
    const bend = (k) => { if (k < 1 || k > d.p.length - 2) return 0; const [p, q, r] = [d.p[k - 1], d.p[k], d.p[k + 1]], t = Math.atan2(r[1] - q[1], r[0] - q[0]) - Math.atan2(q[1] - p[1], q[0] - p[0]); return Math.tan(Math.atan2(Math.sin(t), Math.cos(t)) / 2); }, m0 = bend(i), m1 = bend(i + 1);
    const a = d.p[i], b = d.p[i + 1], L = dist(a, b), deg = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI, h = d.w / 2, ramp = d.end;
    kit.at(a[0], a[1], deg, () => {
      const y = (x) => (ramp ? .1 + (Y - .1) * (1 - x / L) : Y), S = (x, o, z) => [x === 0 ? o * m0 : x === L ? L - o * m1 : x, o, y(x) + z];
      kit.quad(S(0, -h, 0), S(L, -h, 0), S(L, h, 0), S(0, h, 0), DECK); kit.quad(S(0, h, -.35), S(L, h, -.35), S(L, -h, -.35), S(0, -h, -.35), POST);
      for (const e of [-1, 1]) { const f = (z0, z1, c, o = e * h) => { const q = [S(0, o, z0), S(L, o, z0), S(L, o, z1), S(0, o, z1)], r = e < 0 ? q : q.reverse(); kit.quad(...r, PLANK[c]); kit.quad(...r.slice().reverse(), PLANK[(c + 2) % 5]); }; if (kit.light) f(-.35, 1.5, 0); else { f(-.38, -.02, 4, e * (h + .03)); for (let g = 0; g < 4; g++) f(.03 + g * .37, .33 + g * .37, Math.floor(hash(g + e, a[0] + a[1]) * 5)); } }
      if (d.roof) { const o = h + .45, r = 2.75, q = 3.55; kit.quad(S(0, -o, r), S(L, -o, r), S(L, 0, q), S(0, 0, q), TAR); kit.quad(S(L, o, r), S(0, o, r), S(0, 0, q), S(L, 0, q), TAR); kit.quad(S(0, 0, q - .04), S(L, 0, q - .04), S(L, -o, r - .04), S(0, -o, r - .04), DECK); kit.quad(S(L, 0, q - .04), S(0, 0, q - .04), S(0, o, r - .04), S(L, o, r - .04), DECK); kit.tri(S(0, h, r), S(0, -h, r), S(0, 0, q), BOARD); kit.tri(S(L, -h, r), S(L, h, r), S(L, 0, q), BOARD); }
      const step = kit.light ? 24 : d.near ? 5.2 : 10.4, n = Math.max(1, Math.round(L / step));
      for (let k = 0; k <= n; k++) {
        const x = L * k / n, t = y(x), r = .13;
        for (const e of [-1, 1]) { const c = e * (h - .1), f = (w, y0, y1) => { kit.quad([x - w, c - w, y0], [x + w, c - w, y0], [x + w, c - w, y1], [x - w, c - w, y1], POST); kit.quad([x + w, c - w, y0], [x + w, c + w, y0], [x + w, c + w, y1], [x + w, c - w, y1], POST); kit.quad([x + w, c + w, y0], [x - w, c + w, y0], [x - w, c + w, y1], [x + w, c + w, y1], POST); kit.quad([x - w, c + w, y0], [x - w, c - w, y0], [x - w, c - w, y1], [x - w, c + w, y1], POST); }; f(r, 0, t - .35); if (!kit.light) f(.07, t - .35, t + (d.roof ? 2.9 : 1.56)); if (d.near) kit.fine(() => { for (const g of [-1, 1]) if (x + g * 1.4 > 0 && x + g * 1.4 < L) kit.bar([x, c, t - 1.7], [x + g * 1.35, c, t - .36], .07, POST); }); }
        if (d.near && !kit.light) { kit.box(x, 0, .26, d.w + .3, t - .62, t - .35, POST, { bottom: POST }); kit.bar([x, -h + .1, .5], [x, h - .1, t - .7], .05, POST); }
      }
    });
  }
}

/** Sheep houses: five parallel roofs, the middle one two storeys and the rest stepping down. */
function sheep(kit) {
  for (const [u0, v0, u1, v1] of SHEEP) {
    const V = [v1, v1 - 11, v1 - 25, v1 - 40.5, v1 - 53, v0], H = [3.6, 5.4, 7.6, 5.4, 3.6];
    for (let i = 0; i < 5; i++) {
      const a = V[i + 1], b = V[i], lo = i === 2 ? H[2] : H[i], hi = lo + 1.5;
      for (const [u, d] of [[u1, 1], [u0, -1]]) { const W = kit.wall(d > 0 ? [[u, a], [u, b]] : [[u, b], [u, a]]), L = W.length, n = Math.round(L / 3.6); W.skin({ ring: i === 2 ? [[0, 0], [L, 0], [L, lo], [L / 2, lo + 2], [0, lo]] : [[0, 0], [L, 0], [L, (i < 2) === (d > 0) ? lo : hi], [0, (i < 2) === (d > 0) ? hi : lo]] }, BOARD); for (let k = 0; k < n; k++) { const s = L * (k + .5) / n; W.rect(s - .6, s + .6, k % 2 ? 1.1 : .05, 2.5, .03, k % 2 ? M.glass : SASH); if (i === 2) W.rect(s - .6, s + .6, 4.6, 6.2, .03, M.glass); } }
      if (i === 2) { kit.gable([u0 - .3, a - .3], [u1 + .3, a - .3], [u1 + .3, b + .3], [u0 - .3, b + .3], lo - .05, lo + 2, TAR, { ends: null }); }
      else { const n = i < 2, y = n ? [hi, lo] : [lo, hi]; kit.quad([u0 - .3, a - (n ? 0 : .3), y[0]], [u1 + .3, a - (n ? 0 : .3), y[0]], [u1 + .3, b + (n ? .3 : 0), y[1]], [u0 - .3, b + (n ? .3 : 0), y[1]], TAR); }
    }
    for (const [v, y0, y1, d] of [[V[0], 0, 3.6, 1], [V[1], 5.1, 5.4, 1], [V[2], 6.9, 7.6, 1], [V[3], 6.9, 7.6, -1], [V[4], 5.1, 5.4, -1], [V[5], 0, 3.6, -1]]) { const W = kit.wall(d > 0 ? [[u1, v], [u0, v]] : [[u0, v], [u1, v]]), L = W.length; W.skin({ y0, y1 }, BOARD); if (!y0) for (let s = 2.2; s < L; s += kit.light ? 8.8 : 4.4) W.rect(s - .7, s + .7, 1, 2.5, .03, M.glass); }
  }
}

/** The water works: pump and light house, its stack, the round pump room, and the brick tower, a hundred feet to its cornice. */
function waterWorks(kit) {
  house(kit, [-214, 134.5, -197.5, 152], 6.4, { m: BRICK, front: 'SE', trim: STONE, storeys: 1, win: [1.3, 2.9] }); house(kit, [-224.5, 142.3, -214, 152], 5.2, { m: BRICK, trim: STONE, door: false }); house(kit, [-216.5, 152, -206.5, 166], 4, { roof: 'gable', door: false });
  kit.lathe(-215.3, 155, [[1.75, 0], [1.75, 4], [1.25, 33.4], [1.5, 33.9], [1.5, 35.8], [1, 36], [1, 34]], COMMON, kit.light ? 6 : 16);
  const q = kit.light ? 12 : 28; kit.lathe(-188.3, 156.8, [[4.7, 0], [4.7, 3.3], [5.1, 3.35], [5.1, 3.5], [0, 6]], BOARD, q); house(kit, [-191, 164.5, -184.5, 176], 3.6, { roof: 'gable', rise: 1.6 }); kit.prism(box4(-205.3, 167.5, -191, 176), 0, 1.5, BOARD); kit.flat(box4(-204.9, 167.9, -191.4, 175.6), 1.51, mat('#45555a', F.iron));
  const t = [-188.5, 139.6], B = (p) => kit.lathe(...t, p, BRICK, q);
  kit.lathe(...t, [[3.55, 0], [3.55, 1], [3.38, 1.2]], STONE, q); B([[3.38, 1.2], [3.12, 11], [2.94, 22.8]]);
  kit.lathe(...t, [[2.94, 22.8], [3.16, 23.1], [3.2, 23.7], [3.02, 23.9]], STONE, q); B([[3.02, 23.9], [3.06, 29.7]]);
  kit.lathe(...t, [[3.06, 29.7], [3.32, 30.1], [3.36, 30.5]], STONE, q); kit.lathe(...t, [[3.36, 30.45], [1.7, 34.4], [.1, 38.2]], SLATE, q); kit.lathe(...t, [[.1, 38.1], [.05, 39.8], [.16, 39.95], [0, 40.15]], M.iron, 6);
  for (const [r, y, n, h] of [[3.06, 25.4, 8, 2.6], [3.24, 6, 2, 1.9], [3.08, 12, 2, 1.9], [3, 18, 2, 1.9]]) for (let i = 0; i < n; i++) kit.at(...t, 20 + i * 360 / n, () => { kit.box(r - .04, 0, .12, 1, y - .1, y + h + .15, STONE); kit.quad([r + .03, -.38, y + .05], [r + .03, .38, y + .05], [r + .03, .38, y + h], [r + .03, -.38, y + h], M.glass); });
}

/** The small frame offices and sheds inside the gate, and the railroad offices by Centre Avenue. */
function offices(kit) {
  // the small frame offices inside the gate
  house(kit, [-49, 7.5, -40.5, 14.8], 3.3, { front: 'SE', roof: 'hip', rise: 1.5 }); house(kit, [-49, 19, -39.3, 28], 3.6, { roof: 'gable', rise: 1.8 }); house(kit, [-7.3, -58, 1.3, -51.6], 3.4, { roof: 'hip', rise: 1.4, sign: { N: 'SANTA FE' } });
  // behind the Exchange
  house(kit, [-221.8, -94.5, -216.6, -5.6], 3, { bay: 5, win: [3.2, 1.9] }); house(kit, [-221.5, -109.5, -186.7, -101.7], 3.4, { bay: 5 }); house(kit, [-181.7, -111, -168.3, -101], 4, { roof: 'hip', rise: 1.8 }); house(kit, [-163.8, -105.3, -143, -101.7], 3.2, { bay: 5 });
  // railroad offices by Centre Avenue
  house(kit, [-541.5, -15.5, -527.5, -6.5], 7, { storeys: 2, roof: 'hip', rise: 2 }); house(kit, [-541.5, 5.8, -531, 15], 4, { roof: 'gable' });
}

/** Rails: four tracks that curve past the gate, two straight ones, and the yard by Centre Avenue. */
function tracks(kit) {
  const C = [[67, 177], [52, 150], [38, 125], [26, 100], [17, 75], [10.6, 50], [7, 25], [5.2, 8], [4.6, -10], [4.6, -60], [4, -85], [1.5, -100], [-4, -120], [-9.5, -140], [-15.5, -165]].reverse();
  const lay = (path, gauge = 1.435) => {
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1], L = dist(a, b), deg = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI, paved = Math.max(a[1], b[1]) < 10 && Math.min(a[1], b[1]) > -12;
      kit.at(a[0], a[1], deg, () => {
        if (!paved) kit.quad([0, -1.5, .012], [L, -1.5, .012], [L, 1.5, .012], [0, 1.5, .012], BALLAST);
        const top = paved ? .018 : .09; for (const d of [-gauge / 2, gauge / 2]) { kit.quad([0, d - .032, top], [L, d - .032, top], [L, d + .032, top], [0, d + .032, top], RAIL); if (!kit.light && !paved) { kit.quad([0, d - .032, 0], [L, d - .032, 0], [L, d - .032, top], [0, d - .032, top], RUST); kit.quad([L, d + .032, 0], [0, d + .032, 0], [0, d + .032, top], [L, d + .032, top], RUST); } }
        if (!kit.light && !paved && a[1] > -62 && a[1] < 62 && a[0] > -100) for (let x = .5; x < L; x += .9) kit.quad([x, -1.25, .03], [x + .24, -1.25, .03], [x + .24, 1.25, .03], [x, 1.25, .03], TIE);
      });
    }
  };
  for (let k = 0; k < 4; k++) lay(C.map(([u, v]) => [u + k * 3.3 * (1 + Math.max(0, v - 20) / 500), v]));
  // the spur between the two corn cribs, off the fourth track by the hay barns
  lay([[26.7, -53], [26.3, -30], [26.1, -12], [26, 9], [26.1, 30], [26.7, 40], [27.7, 50], [29.3, 60], [31.5, 70], [34.3, 82], [36.8, 93], [39.4, 103.5]]);
  for (let k = 0; k < (kit.light ? 3 : 6); k++) lay([[-566 + k * 3.6, -195], [-566 + k * 3.6, -60], [-567 + k * 3.7, 10], [-572 + k * 3.9, 50], [-590 + k * 4.2, 100]]);
}

export function draw(kit) { openPens(kit); roofedPens(kit); shipping(kit); drives(kit); sheep(kit); waterWorks(kit); offices(kit); tracks(kit); }
