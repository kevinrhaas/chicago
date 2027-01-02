// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The Cook County Jail behind the Criminal Court: the two-storey residence building on Dearborn
 * Avenue, and the cell houses on Illinois Street round a paved yard. Armstrong & Egan, 1872-74;
 * the residence gave way to a taller one before 1906, the last walls came down in 1936.
 *
 * Origin: the south-east corner of the block, as for the court (js/city-1893/criminal-court.js);
 * u east, v north. The lines are those of Robinson's atlas of 1886 and the insurance map of 1906, the
 * sizes those the Tribune printed on 16 February 1874. The Dearborn front is drawn from the Land
 * Owner's plate of December 1872 and Andreas's engraving. No picture of the cell house from outside was found:
 * its long barred windows follow the Tribune's account and its drawing of the corridor, 1 April 1894.
 */
import { mat, M, FAMILY as F } from '../city-kit-1893.js';

const BRICK = mat('#845347', F.pressed), SIDE = mat('#946e5f', F.pressed), COMMON = M.commonBrick, TRIM = mat('#c3b89f', F.carved), TRIM_DARK = mat('#9f957e', F.carved), FOOT = mat('#a39a86', F.rock), FOOT_SET = ['#a89f8b', '#b2a995', '#9d947f', '#aaa18c'].map((c) => mat(c, F.rock));
const SASH = mat('#d2c9b2', F.signpaint), DOOR = mat('#4a3424', F.signpaint), IRON = M.iron, BARS = mat('#3a3a3b', F.iron), TAR = M.gravel, PAVE = mat('#85796a', F.ground);

const R = { w: -12.8, s: 24.85, n: 66.4, base: 2.15, foot: 1.6, belt: 6.75, eave: 12.05, top: 13.3 };   // the residence
const J = { w: -62.5, e: -18.5, n: 66.4, s: 47.8, eave: 13.0, top: 13.7 };                    // the north ward
const WW = { e: -50.6, s: 32.0 }, EW = { w: -26.8, s: 36.4, eave: 12.2 };                     // the wings into the yard
const BAYS = [[R.s, 32.35, 0.42], [32.35, 41.45, 0], [41.45, 49.8, 0.42], [49.8, 58.9, 0], [58.9, R.n, 0.42]];

const DOOR_V = 45.625, FLIGHT = 3.4;
export const DECKS = [
  { id: 'residence-steps', ring: [[0.42, DOOR_V - 1.2 - FLIGHT], [1.85, DOOR_V - 1.2 - FLIGHT], [1.85, DOOR_V + 1.2 + FLIGHT], [0.42, DOOR_V + 1.2 + FLIGHT]], top: R.base, kind: 'steps', noFall: true, heightAt: (u, v) => Math.max(0.02, Math.min(R.base, R.base * (1.2 + FLIGHT - Math.abs(v - DOOR_V)) / FLIGHT)) },
];
export const PARTS = [
  { ring: [[R.w, R.s], [0, R.s], [0, R.n], [R.w, R.n]], top: 13 },
  { ring: [[J.w, J.s], [J.e, J.s], [J.e, J.n], [J.w, J.n]], top: 13 },
  { ring: [[J.w, WW.s], [WW.e, WW.s], [WW.e, J.s], [J.w, J.s]], top: 13 },
  { ring: [[EW.w, EW.s], [J.e, EW.s], [J.e, J.s], [EW.w, J.s]], top: 12 },
  { ring: [[WW.e, J.s - 4.4], [EW.w, J.s - 4.4], [EW.w, J.s], [WW.e, J.s]], top: 5 },
];
const rand = (k) => { const v = Math.sin(k * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

export function draw(kit) {
  const { light } = kit;
  /** Rough courses along a wall's foot, left open at the doors. */
  const foot = (W, s0, s1, top, gaps = [], out = 0.14) => {
    let a = s0;
    for (const [p, q] of [...gaps, [s1, s1]]) {
      if (p > a) { W.box(a, p, 0, top, 0, out, FOOT); if (!light) for (let r = 0, n = Math.round(top / 0.42), h = top / n; r < n; r++) for (let s = a, k = 0; s < p - 0.05; k++) { let w = 0.7 + 0.8 * rand(r * 9 + k * 3.7 + a); if (p - s - w < 0.4) w = p - s; W.rect(s + 0.015, s + w - 0.015, r * h + 0.015, (r + 1) * h - 0.015, out + 0.02, FOOT_SET[Math.floor(rand(k + r * 5 + a) * 3.99)]); s += w; } }
      a = Math.max(a, q);
    }
    W.moulding(s0, s1, [[top, out], [top + 0.06, out + 0.06], [top + 0.2, out + 0.06], [top + 0.3, 0.03]], TRIM);
  };
  const base = (W, L, gaps) => { foot(W, 0, L, R.foot, gaps); let a = 0; for (const [p, q] of [...(gaps ?? []), [L, L]]) { if (p > a) { W.box(a, p, R.foot + 0.1, R.base + 0.1, 0, 0.07, TRIM); W.moulding(a, p, [[R.base + 0.1, 0.07], [R.base + 0.16, 0.14], [R.base + 0.32, 0.14], [R.base + 0.38, 0]], TRIM); } a = q; } };
  const belt = (W, L) => W.moulding(0, L, [[R.belt - 0.06, 0], [R.belt, 0.1], [R.belt + 0.2, 0.1], [R.belt + 0.26, 0.05], [R.belt + 0.48, 0.05], [R.belt + 0.54, 0.14], [R.belt + 0.64, 0]], TRIM, { caps: false });
  const quoins = (W, s, dir, y0, y1, z = 0) => kit.fine(() => { for (let y = y0, k = 0; y < y1 - 0.3; y += 0.46, k++) { const w = k % 2 ? 0.42 : 0.66; W.box(Math.min(s, s + dir * w), Math.max(s, s + dir * w), y, y + 0.42, z, z + 0.05, TRIM); } });
  /** A round-headed light with its stone hood, keystone, legs and sill. */
  const light1 = (s, y, h, w = 1.2) => ({ s, w, y, h, head: 'round', reveal: 0.13, jamb: TRIM, sash: { frame: SASH }, hood: { m: TRIM, w: 0.26, out: 0.1, key: 0.3, legs: 1.5 }, sill: { m: TRIM, h: 0.18, out: 0.12 } });
  const urn = (e, n, y) => kit.lathe(e, n, [[0.24, y], [0.24, y + 0.1], [0.08, y + 0.2], [0.08, y + 0.34], [0.34, y + 0.5], [0.52, y + 0.66], [0.5, y + 0.72], [0.2, y + 0.82], [0.07, y + 1.0], [0, y + 1.06]], TRIM, light ? 6 : 12);
  const cornice = (W, s0, s1) => {
    W.rect(s0, s1, R.eave - 0.95, R.eave - 0.45, 0.04, TRIM);
    kit.fine(() => { const n = Math.round((s1 - s0) / 0.55), p = (s1 - s0) / n; for (let i = 0; i < n; i++) W.box(s0 + (i + 0.25) * p, s0 + (i + 0.72) * p, R.eave - 0.45, R.eave - 0.18, 0, 0.34, TRIM); });
    W.moulding(s0, s1, [[R.eave - 0.5, 0.04], [R.eave - 0.44, 0.12], [R.eave - 0.18, 0.4], [R.eave, 0.48], [R.eave + 0.05, 0.1]], TRIM);
  };
  const balustrade = (W, s0, s1, { solid = false } = {}) => {
    const y0 = R.eave + 0.05, y1 = R.top;
    if (solid) { W.rect(s0, s1, y0, y1 - 0.15, -0.1, TRIM); W.box(s0, s1, y1 - 0.15, y1, -0.36, -0.02, TRIM); return; }
    W.box(s0, s1, y0, y0 + 0.2, -0.34, -0.02, TRIM); W.box(s0, s1, y1 - 0.2, y1, -0.38, 0.03, TRIM);
    for (const s of [s0 + 0.3, s1 - 0.3]) W.box(s - 0.3, s + 0.3, y0, y1, -0.36, 0, TRIM);
    if (light) { W.rect(s0, s1, y0, y1, -0.2, TRIM_DARK); return; }
    const n = Math.round((s1 - s0 - 1.2) / 0.3), p = (s1 - s0 - 1.2) / n;
    for (let i = 0; i < n; i++) { const [e, v] = W.point(s0 + 0.6 + (i + 0.5) * p, 0, -0.18); kit.lathe(e, v, [[0.05, y0 + 0.2], [0.1, y0 + 0.42], [0.05, y0 + 0.75], [0.07, y1 - 0.2]], TRIM, 5); }
  };
  const doorway = (W, s, w = 1.55) => {
    for (const d of [-1, 1]) { W.box(s + d * (w / 2 + 0.16) - 0.14, s + d * (w / 2 + 0.16) + 0.14, R.base, R.base + 3.55, 0, 0.16, TRIM); W.box(s + d * (w / 2 + 0.16) - 0.16, s + d * (w / 2 + 0.16) + 0.16, R.base + 2.9, R.base + 3.55, 0, 0.34, TRIM); };
    W.moulding(s - w / 2 - 0.48, s + w / 2 + 0.48, [[R.base + 3.55, 0.05], [R.base + 3.7, 0.34], [R.base + 3.9, 0.46], [R.base + 3.96, 0.05]], TRIM);
    const a = s - w / 2 - 0.48, b = s + w / 2 + 0.48, y = R.base + 3.94; W.poly([[a, y, 0.3], [b, y, 0.3], [s, y + 0.72, 0.3]], TRIM); W.poly([[b, y, 0.4], [b, y, 0], [s, y + 0.8, 0], [s, y + 0.8, 0.4]], TRIM); W.poly([[s, y + 0.8, 0.4], [s, y + 0.8, 0], [a, y, 0], [a, y, 0.4]], TRIM);
  };

  // ---- the residence: five bays on Dearborn Avenue, three of them standing forward ----
  for (const [v0, v1, z] of BAYS) {
    const W = kit.wall(z ? [[0, v0], [z, v0], [z, v1], [0, v1]] : [[0, v0], [0, v1]]), L = W.length, a = z, b = L - z, c = L / 2, mid = v0 === 41.45, end = z && !mid;
    const at = mid ? [-2.05, 0, 2.05] : end ? [-1.25, 1.25] : [-3.15, -1.05, 1.05, 3.15], ops = [];
    for (const d of at) { ops.push(light1(c + d, 7.45, mid && !d ? 2.85 : 2.5, mid && !d ? 1.5 : z ? mid ? 0.9 : 1.1 : 1.0)); if (!(mid && !d)) ops.push(light1(c + d, 2.62, 3.1, mid ? 0.85 : z ? 1.1 : 1.0)); }
    if (mid) ops.push({ s: c, w: 1.55, y: R.base, h: 3.5, head: 'round', reveal: 0.34, jamb: TRIM, sash: { type: 'door', frame: DOOR, lights: [1, 1], transom: 0.02, solid: 0.55 } });
    W.skin({ y0: 0, y1: R.eave }, BRICK, ops);
    base(W, L, mid ? [[c - 1.2, c + 1.2]] : []); belt(W, L);
    if (end) { quoins(W, a, 1, R.base + 0.4, R.eave - 1, 0); quoins(W, b, -1, R.base + 0.4, R.eave - 1, 0); }
    if (mid) for (const s of [a + 0.3, b - 0.3]) for (const [p, q] of [[R.base + 0.4, R.belt - 0.06], [R.belt + 0.64, R.eave - 0.95]]) { W.box(s - 0.24, s + 0.24, p, q, 0, 0.1, TRIM); W.box(s - 0.3, s + 0.3, q - 0.24, q, 0, 0.17, TRIM); }
    cornice(W, 0, L);
    if (mid) {
      doorway(W, c); const y = R.eave + 0.04, h = 1.7; W.poly([[a - 0.5, y, 0], [b + 0.5, y, 0], [c, y + h, 0]], TRIM_DARK);
      for (const [p, q] of [[[a - 0.6, y], [c, y + h]], [[c, y + h], [b + 0.6, y]]]) { W.poly([[p[0], p[1], 0.42], [q[0], q[1], 0.42], [q[0], q[1] + 0.34, 0.42], [p[0], p[1] + 0.34, 0.42]], TRIM); W.poly([[p[0], p[1] + 0.34, 0.42], [q[0], q[1] + 0.34, 0.42], [q[0], q[1] + 0.34, -0.5], [p[0], p[1] + 0.34, -0.5]], TRIM); W.poly([[q[0], q[1], 0.42], [p[0], p[1], 0.42], [p[0], p[1], 0], [q[0], q[1], 0]], TRIM_DARK); W.poly([[q[0], q[1] + 0.34, -0.5], [p[0], p[1] + 0.34, -0.5], [p[0], p[1], -0.5], [q[0], q[1], -0.5]], TRIM_DARK); }
      const [e, n] = W.point(c, 0, 0); kit.lathe(e, n, [[0.34, y + h + 0.3], [0.3, y + h + 0.5], [0.45, y + h + 0.8], [0.4, y + h + 1.1], [0.16, y + h + 1.45], [0, y + h + 1.5]], TRIM, light ? 6 : 10);
    } else balustrade(W, a, b, { solid: !end });
    if (end) for (const s of [a + 0.3, b - 0.3]) urn(...W.point(s, 0, -0.18).slice(0, 2), R.top);
    if (!z) for (const s of [0.2, 0.4, 0.6, 0.8]) { const [e, n] = W.point(s * L, 0, -0.17); W.box(s * L - 0.26, s * L + 0.26, R.top - 0.3, R.top + 0.22, -0.36, 0.02, TRIM); kit.lathe(e, n, [[0.27, R.top + 0.22], [0.29, R.top + 0.38], [0.2, R.top + 0.55], [0, R.top + 0.62]], TRIM, light ? 5 : 9); }
  }
  {
    // the south end, with its own door, where the yard's drive goes in beside the court
    const S = kit.wall([[R.w, R.s], [0, R.s]]), L = S.length;
    S.skin({ y0: 0, y1: R.eave }, BRICK, [...[6.4, 10.2].map((s) => light1(s, 7.45, 2.6, 1.35)), light1(10.2, 2.62, 3.15, 1.35), light1(2.6, 2.62, 3.15, 1.35), { s: 6.4, w: 1.55, y: R.base, h: 3.5, head: 'round', reveal: 0.34, jamb: TRIM, sash: { type: 'door', frame: DOOR, transom: 0.02, solid: 0.6 } }]);
    base(S, L, [[5.3, 7.5]]); belt(S, L); quoins(S, L, -1, R.base + 0.35, R.eave - 1); doorway(S, 6.4); cornice(S, 0, L); balustrade(S, 0, L);
    const N = kit.wall([[0, R.n], [R.w, R.n]]); N.skin({ y0: 0, y1: R.eave }, BRICK, [2.6, 6.4, 10.2].flatMap((s) => [light1(s, 7.45, 2.6, 1.35), light1(s, 2.62, 3.15, 1.35)]));
    base(N, L); belt(N, L); quoins(N, 0, 1, R.base + 0.35, R.eave - 1); cornice(N, 0, L); balustrade(N, 0, L);
    const B = kit.wall([[R.w, R.n], [R.w, R.s]]), ops = []; for (let i = 0; i < 10; i++) for (const y of [2.95, 8.0]) ops.push({ s: 2.3 + i * 4.1, w: 1.15, y, h: 2.5, head: 'seg', sash: { frame: SASH }, sill: { m: TRIM } });
    B.skin({ y0: 0, y1: R.top }, COMMON, ops); B.box(0, B.length, R.top - 0.12, R.top, -0.3, 0.06, TRIM);
  }
  kit.flat([[R.w, R.s], [0, R.s], [0, R.n], [R.w, R.n]], R.eave, TAR);
  for (const [e, n] of [[-10.6, 30], [-10.6, 45.6], [-10.6, 61]]) { kit.box(e, n, 0.9, 1.9, R.eave, R.eave + 3.0, COMMON); kit.box(e, n, 1.1, 2.1, R.eave + 3.0, R.eave + 3.2, TRIM); }
  // the stone stair up to the Dearborn door: a landing, and a flight down each way along the front
  kit.box(1.27, DOOR_V, 1.7, 2.4, 0, R.base, TRIM);
  for (const d of [-1, 1]) for (let i = 0, k = light ? 5 : 11; i < k; i++) { const q = FLIGHT * (k - i) / k; kit.box(1.27, DOOR_V + d * (1.2 + q / 2), 1.7, q, R.base * i / (k + 1), R.base * (i + 1) / (k + 1), TRIM); }
  kit.fine(() => {
    const u = 1.98, rail = (p, q) => { kit.bar([u, p[0], p[1] + 0.95], [u, q[0], q[1] + 0.95], 0.1, TRIM); const n = Math.max(4, Math.round(Math.abs(q[0] - p[0]) / 0.3)); for (let i = 0; i <= n; i++) { const v = p[0] + (q[0] - p[0]) * i / n, y = p[1] + (q[1] - p[1]) * i / n; kit.bar([u, v, y], [u, v, y + 0.92], 0.055, TRIM); } };
    rail([DOOR_V - 1.2, R.base], [DOOR_V + 1.2, R.base]); for (const d of [-1, 1]) { rail([DOOR_V + d * 1.2, R.base], [DOOR_V + d * (1.2 + FLIGHT), 0.1]); kit.box(u, DOOR_V + d * 1.2, 0.34, 0.34, R.base, R.base + 1.15, TRIM); kit.box(u, DOOR_V + d * (1.3 + FLIGHT), 0.36, 0.36, 0, 1.2, TRIM); }
  });
  kit.box(R.w + 6.4, R.s - 0.75, 2.2, 1.5, R.base - 0.25, R.base, TRIM); for (const u of [-7.35, -5.45]) kit.box(u, R.s - 1.35, 0.26, 0.26, 0, R.base - 0.25, TRIM);
  for (let i = 0, k = light ? 5 : 11; i < k; i++) { const q = FLIGHT * (k - i) / k; kit.box(-5.3 + q / 2, R.s - 0.75, q, 1.4, R.base * i / (k + 1), R.base * (i + 1) / (k + 1), TRIM); }
  kit.fine(() => { const v = R.s - 1.42; kit.bar([-7.45, v, R.base + 0.95], [-5.3, v, R.base + 0.95], 0.1, TRIM); kit.bar([-5.3, v, R.base + 0.95], [-5.3 + FLIGHT, v, 1.05], 0.1, TRIM); for (let i = 0; i <= 18; i++) { const u = -7.45 + i * (2.15 + FLIGHT) / 18, y = u < -5.3 ? R.base : R.base * (1 - (u + 5.3) / FLIGHT); kit.bar([u, v, y], [u, v, y + 0.92], 0.05, TRIM); } });

  // ---- the cell houses: brick, stone-trimmed, lit by tall barred windows far above the ground ----
  const barred = (W, s, y, h, w = 1.52) => {
    W.rect(s - w / 2, s + w / 2, y, y + h - w * 0.2, -0.3, M.dark);
    const n = light ? 3 : 7; for (let i = 1; i < n; i++) W.box(s - w / 2 + i * w / n - 0.02, s - w / 2 + i * w / n + 0.02, y, y + h - 0.12, -0.16, -0.12, BARS);
    kit.fine(() => { for (let k = 1; k < 6; k++) W.box(s - w / 2, s + w / 2, y + k * h / 6.5 - 0.03, y + k * h / 6.5 + 0.03, -0.17, -0.11, BARS); });
  };
  const tall = (s, { y = 7.75, h = 4.27, w = 1.52 } = {}) => ({ s, w, y, h, head: 'seg', rise: 0.3, reveal: 0.42, jamb: SIDE, sash: { type: 'plate' }, hood: { m: TRIM, w: 0.3, out: 0.08, key: 0.3 }, sill: { m: TRIM, h: 0.24, out: 0.14 } });
  function ward(path, at, { eave = J.eave, top = J.top, m = SIDE, piers = true, low = null } = {}) {
    const W = kit.wall(path), L = W.length, ops = at.map((s) => tall(s));
    W.skin({ y0: 0, y1: eave }, m, [...ops, ...(low ?? [])]); for (const o of ops) barred(W, o.s, o.y, o.h);
    foot(W, 0, L, 1.5); W.moulding(0, L, [[6.9, 0], [6.95, 0.08], [7.15, 0.1], [7.2, 0]], TRIM);
    if (piers) { const edges = at.length > 1 ? [0.35, ...at.slice(1).map((s, i) => (s + at[i]) / 2), L - 0.35] : [0.35, L - 0.35]; for (const s of edges) W.box(s - 0.35, s + 0.35, 1.8, eave - 0.7, 0, 0.14, m); }
    W.box(0, L, eave - 0.75, eave - 0.45, 0, 0.16, TRIM); W.cornice(0, L, eave, { h: 0.45, out: 0.5, m: TRIM, brackets: { pitch: 0.9, w: 0.2, drop: 0.3 } }); W.rect(0, L, eave, top, 0, m); W.box(0, L, top - 0.16, top, -0.3, 0.1, TRIM);
  }
  const span = (L, n, in0 = 0) => Array.from({ length: n }, (_, i) => in0 + (L - in0) * (i + 0.5) / n);
  ward([[J.e, J.n], [J.w, J.n]], span(44, 7)); ward([[J.w, J.n], [J.w, WW.s]], [4.2, 13, 22, 30.5]); ward([[J.e, EW.s], [J.e, J.n]], [4, 15, 25.5]);
  ward([[J.w, WW.s], [WW.e, WW.s]], [3.9, 8.0], { m: COMMON }); ward([[WW.e, WW.s], [WW.e, J.s]], span(15.8, 3), { m: COMMON });
  ward([[WW.e, J.s], [EW.w, J.s]], span(23.8, 4), { m: COMMON });
  { // the east wing into the yard: three floors of small rooms
    const win = (s, y) => ({ s, w: 1.05, y, h: 2.2, head: 'seg', sash: { type: 'plate' }, sill: { m: TRIM } });
    for (const [path, at] of [[[[EW.w, J.s], [EW.w, EW.s]], [2.2, 5.7, 9.2]], [[[EW.w, EW.s], [J.e, EW.s]], [2.1, 6.2]]]) { const W = kit.wall(path), ops = at.flatMap((s) => [2.3, 5.8, 9.3].map((y) => win(s, y))); W.skin({ y0: 0, y1: J.top }, COMMON, ops); for (const o of ops) barred(W, o.s, o.y, o.h, 1.05); foot(W, 0, W.length, 1.5); W.box(0, W.length, J.top - 0.16, J.top, -0.3, 0.1, TRIM); }
    // the guard room under the ward's yard wall, reached by an iron stair
    const G = kit.wall([[WW.e, J.s - 4.4], [EW.w, J.s - 4.4]]), c = G.length / 2; G.skin({ y0: 0, y1: 5.6 }, COMMON, [...[2.4, 6.2, c + 5.8, c + 9.4].map((s) => win(s, 2.6)), { s: c, w: 1.3, y: 1.5, h: 2.7, reveal: 0.2, sash: { type: 'door', frame: mat('#33353a', F.iron), solid: 1 } }]); foot(G, 0, G.length, 1.5, [[c - 0.8, c + 0.8]]); G.box(0, G.length, 5.45, 5.6, -0.2, 0.1, TRIM);
    kit.flat([[WW.e, J.s - 4.4], [EW.w, J.s - 4.4], [EW.w, J.s], [WW.e, J.s]], 5.5, TAR);
    const [e, n] = G.point(c, 0); for (let i = 0; i < 7; i++) kit.box(e, n - 0.2 - (7 - i) * 0.28, 1.3, 0.3, 1.5 * (i + 1) / 7 - 0.05, 1.5 * (i + 1) / 7, IRON, { bottom: IRON });
  }
  for (const ring of [[[J.w, J.s], [J.e, J.s], [J.e, J.n], [J.w, J.n]], [[J.w, WW.s], [WW.e, WW.s], [WW.e, J.s], [J.w, J.s]], [[EW.w, EW.s], [J.e, EW.s], [J.e, J.s], [EW.w, J.s]]]) kit.flat(ring, J.eave, TAR);
  for (const u of [-52, -41, -30]) { kit.box(u, 57, 2.6, 5.5, J.eave, J.eave + 1.5, SASH); kit.gable([u + 1.4, 54], [u + 1.4, 60], [u - 1.4, 60], [u - 1.4, 54], J.eave + 1.5, J.eave + 2.4, TAR, { m: SASH }); }
  // the yard, its wall on the alley and its gates, and the covered iron bridge to the court
  kit.flat([[J.w, 22.9], [0, 22.9], [0, R.s], [R.w, R.s], [R.w, J.n], [J.e, J.n], [J.e, EW.s], [EW.w, EW.s], [EW.w, J.s - 4.4], [WW.e, J.s - 4.4], [WW.e, WW.s], [J.w, WW.s]], 0.04, PAVE);
  { const A = kit.wall([[J.w, WW.s], [J.w, 22.9]]), g = A.length; A.box(0, 2.4, 0, 4.57, -0.4, 0, COMMON); A.box(6.9, g, 0, 4.57, -0.4, 0, COMMON); A.box(2.4, 6.9, 4.0, 4.57, -0.4, 0, COMMON); A.box(2.4, 6.9, 0.1, 3.9, -0.3, -0.18, DOOR); A.box(0, g, 4.57, 4.75, -0.5, 0.1, TRIM); }
  for (const path of [[[J.e, J.n - 0.6], [R.w, J.n - 0.6]]].map((p) => [p[1], p[0]])) { const A = kit.wall(path), g = A.length; A.box(0, 0.5, 0, 4.4, -0.4, 0, SIDE); A.box(g - 0.5, g, 0, 4.4, -0.4, 0, SIDE); A.box(0.5, g - 0.5, 0.1, 3.8, -0.26, -0.16, BARS); A.box(0, g, 4.0, 4.5, -0.45, 0.05, TRIM); }
  { const A = kit.wall([[-0.2, 22.9], [-0.2, R.s]]); for (const y of [0.2, 1.5, 2.6]) A.box(0, A.length, y, y + 0.06, -0.05, 0, BARS); for (let i = 0, n = light ? 6 : 14; i <= n; i++) A.box(i * A.length / n - 0.015, i * A.length / n + 0.015, 0.06, 2.85, -0.04, -0.01, BARS); }
  kit.box(-10.2, (22.9 + R.s) / 2, 2.3, R.s - 22.9 + 0.1, 7.5, 10.4, mat('#5f625f', F.iron), { bottom: IRON });
}
