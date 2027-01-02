// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The Whitechapel Club's own house, 173 Calhoun Place, from March 1892: a two-storey brick
 * building on the alley behind 173 Madison Street, facing the back of the Herald building.
 *
 * Plan, height, skylight and the two windows a floor: Sanborn 1906, sheet 30S. The clubroom:
 * the members' photograph and a newspaper sketch of 1890, which both show the FIRST rooms, in
 * Koster's saloon; the tables and the wall trophies were carried over to this house.
 * docs/RESEARCH/worlds-fairs/1893/city/WHITECHAPEL-CLUB-1893.md.
 *
 * Skulls, skeletons, Native belongings and nooses stood and hung in these rooms. They are told
 * of on the card and are not drawn.
 *
 * Frame: u east, v north, origin on the alley's south line at the building's east corner. Rooms
 * are drawn in (X, Y): X south from the camera of the photograph, Y east from the west wall.
 */
import { mat, FAMILY } from '../city-kit-1893.js';

const W = 5.45, FRONT = -1.68, BACK = -18.23, WALL = 0.305, FLOOR = 0.3, CEIL = 3.5, ROOF = 8.15, TOP = 8.53;
const DOOR = { s: 1.02, w: 1.12 }, D = 4.8, NP = -2.47, SP = 3.7, E0 = 1.6, EY = 2.86, XF = -6.04, XR = 9.875, TABLE = 0.76;
const P = {
  brick: mat('#8f6b5a', FAMILY.brick), side: mat('#8d7867', FAMILY.brick), stone: mat('#8d8475', FAMILY.carved), soot: mat('#3d3531', FAMILY.brick),
  oak: mat('#5f4128', FAMILY.signpaint), oakDark: mat('#4b3a2b', FAMILY.signpaint), iron: mat('#232325', FAMILY.iron), frame: mat('#3f382f', FAMILY.signpaint),
  paper: mat('#b3a684', FAMILY.signpaint), page: mat('#ab9a72', FAMILY.signpaint), page2: mat('#a08f68', FAMILY.signpaint), rule: mat('#7f6f4e', FAMILY.signpaint),
  bronze: mat('#7e6444', FAMILY.cloth), bronze2: mat('#6e573b', FAMILY.cloth), bronzeRule: mat('#9d8157', FAMILY.cloth),
  trim: mat('#d3c8a9', FAMILY.signpaint), flute: mat('#8f8468', FAMILY.signpaint), groove: mat('#5c4d34', FAMILY.signpaint), dark: mat('#1c1815', FAMILY.signpaint), night: mat('#29231d', FAMILY.signpaint),
  floor: mat('#54473a', FAMILY.signpaint), seam: mat('#443a30', FAMILY.signpaint), ceil: mat('#b8a984', FAMILY.signpaint), red: mat('#7a2420', FAMILY.signpaint), black: mat('#201c1a', FAMILY.signpaint), shingle: mat('#4a3424', FAMILY.wood), shingle2: mat('#3c2a1d', FAMILY.wood),
  cloth: mat('#35291f', FAMILY.signpaint), apron: mat('#8f7a56', FAMILY.signpaint), edge: mat('#bfa97f', FAMILY.signpaint), chair: mat('#3b2d23', FAMILY.signpaint), worn: mat('#54443a', FAMILY.signpaint), strap: mat('#2e1f16', FAMILY.signpaint), stein: mat('#cfc8b8', FAMILY.signpaint), card: mat('#d8d0ba', FAMILY.signpaint), ink: mat('#6b6354', FAMILY.signpaint), leaf: mat('#3b3229', FAMILY.signpaint), leafIn: mat('#4a3f33', FAMILY.signpaint),
  brass: mat('#96793f', FAMILY.iron), steel: mat('#6f6e6b', FAMILY.iron), bottle: mat('#232e25', FAMILY.signpaint), gleam: mat('#a9b3a0', FAMILY.signpaint), sheet: mat('#c6bca2', FAMILY.signpaint), clay: mat('#d6cebb', FAMILY.signpaint), clay2: mat('#b9ad94', FAMILY.signpaint), hide: mat('#4a3c31', FAMILY.signpaint), breast: mat('#b0a17b', FAMILY.signpaint), board: mat('#5d4833', FAMILY.signpaint), globe: mat('#e2dcc8', FAMILY.signpaint), brickIn: mat('#846253', FAMILY.brick), wood: mat('#6d543d', FAMILY.signpaint),
  blueGlass: mat('#41607a', FAMILY.signpaint), amber: mat('#b9853a', FAMILY.signpaint), raven: mat('#14161c', FAMILY.signpaint), quill: mat('#d9d3bf', FAMILY.signpaint), ruby: mat('#7f2b2a', FAMILY.signpaint), lead: mat('#2a2a2c', FAMILY.iron),
};

export function draw(kit) {
  shell(kit); front(kit);
  kit.at(-W + 0.345, -8.05, -90, () => { hall(kit); buffet(kit); sitting(kit); ante(kit); rear(kit); }, FLOOR);
}

/* ---- the brick box ---- */
function shell(kit) {
  const S = kit.wall([[-W, BACK], [0, BACK]]), E = kit.wall([[0, BACK], [0, FRONT]]), O = kit.wall([[-W, FRONT], [-W, BACK]]);
  const win = (s, y, h) => ({ s, w: 0.95, y, h, head: 'seg', rise: 0.12, reveal: 0.14, sash: { frame: P.frame }, sill: { h: 0.12, out: 0.06, m: P.stone }, hood: { m: P.brick, w: 0.22, out: 0.01 } });
  S.skin({ y0: 0, y1: TOP }, P.side, [win(1.3, 4.9, 2), win(4.1, 4.9, 2), win(1.3, 1.2, 1.9), { s: 4.1, w: 0.95, y: 0.3, h: 2.5, head: 'seg', rise: 0.12, reveal: 0.14, sash: { type: 'door', frame: P.oakDark, solid: 1 } }]);
  S.box(3.5, 4.7, 0, 0.28, 0, 0.5, P.stone);
  E.rect(0, E.length, 0, TOP, 0, P.side); O.rect(0, O.length, 0, TOP, 0, P.side);
  const ring = [[-W, BACK], [0, BACK], [0, FRONT], [-W, FRONT]], i = WALL;
  const inner = [[-W + i, BACK + i], [-i, BACK + i], [-i, FRONT - i], [-W + i, FRONT - i]];
  kit.flat(ring, TOP, P.stone, { holes: [inner] });
  for (let k = 0; k < 4; k++) { const a = inner[k], b = inner[(k + 1) % 4]; kit.quad([...b, ROOF], [...a, ROOF], [...a, TOP], [...b, TOP], P.side); }
  const sky = [[-3.7, -10], [-1.77, -10], [-1.77, -7.5], [-3.7, -7.5]];
  kit.flat(inner, ROOF, kit.M.gravel);
  kit.prism(sky, ROOF, ROOF + 0.35, P.iron); kit.gable(...sky, ROOF + 0.35, ROOF + 0.85, kit.M.glass, { ends: P.iron });
  kit.box(-4.6, -13.2, 0.6, 1.1, ROOF, ROOF + 1.7, P.side, { top: P.soot }); kit.box(-4.6, -13.2, 0.72, 1.22, ROOF + 1.45, ROOF + 1.6, P.brick);
  kit.box(-0.55, -11.55, 0.55, 1.2, ROOF, ROOF + 1.9, P.side, { top: P.soot }); kit.box(-0.55, -11.55, 0.67, 1.32, ROOF + 1.65, ROOF + 1.8, P.brick);
}

/* ---- the alley front ---- */
function front(kit) {
  const N = kit.wall([[0, FRONT], [-W, FRONT]]), { s, w } = DOOR, l = s - w / 2, r = s + w / 2;
  const up = [1.25, 3.75].map((c) => ({ s: c, w: 1.05, y: 4.85, h: 2.15, head: 'seg', rise: 0.15, reveal: 0.13, sash: { frame: P.frame }, sill: { h: 0.14, out: 0.07, m: P.stone }, hood: { m: P.brick, w: 0.3, out: 0.015 } }));
  const low = { s: 3.75, w: 1.35, y: 1.15, h: 2.1, head: 'seg', rise: 0.17, reveal: 0.13, sash: { frame: P.frame }, sill: { h: 0.16, out: 0.08, m: P.stone }, hood: { m: P.brick, w: 0.3, out: 0.015 } };
  N.skin({ y0: 0, y1: TOP }, P.brick, [...up, low, { s, w, y: FLOOR, h: 3.05, head: 'seg', rise: 0.17, reveal: WALL, sash: { type: 'none' }, hood: { m: P.brick, w: 0.3, out: 0.02 } }]);
  N.moulding(0, W, [[0, 0], [0, 0.06], [0.55, 0.06], [0.62, 0]], P.stone);
  N.box(l - 0.12, r + 0.12, 0, FLOOR - 0.02, -0.25, 0.42, P.stone); N.box(l - 0.2, r + 0.2, 0, 0.14, 0.42, 0.78, P.stone);
  // corbelled brick cornice and coping
  N.moulding(0, W, [[7.55, 0], [7.6, 0.05], [7.7, 0.05], [7.74, 0.1], [7.98, 0.1], [8.02, 0.16], [8.2, 0.18], [8.24, 0.02]], P.brick);
  kit.fine(() => { for (let a = 0.15; a < W - 0.1; a += 0.29) N.box(a, a + 0.14, 7.74, 7.98, 0.1, 0.155, P.brick); });
  N.moulding(-0.03, W + 0.03, [[TOP - 0.02, 0], [TOP - 0.02, 0.09], [TOP + 0.08, 0.1], [TOP + 0.1, -0.33]], P.stone);
  // frame, transom bar, and the raven on a pen in stained glass
  const bar = FLOOR + 2.28, sp = FLOOR + 3.05 - 0.17;
  N.box(l, l + 0.09, FLOOR, sp, -0.28, -0.1, P.oakDark); N.box(r - 0.09, r, FLOOR, sp, -0.28, -0.1, P.oakDark); N.box(l, r, bar, bar + 0.1, -0.28, -0.08, P.oakDark);
  glass(kit, N, l + 0.09, r - 0.09, bar + 0.1, FLOOR + 3.05, -0.19);
  // the door, swung in against the hall's east wall: planks, straps and studs
  kit.at(-0.47, FRONT - 0.3, 0, () => leaf(kit, w - 0.2, 2.24), FLOOR);
  kit.fine(() => N.sign({ text: '173', s: l - 0.23, y: 2.45, w: 0.32, h: 0.17, color: '#d8cfb4', bg: '#1d1d1f', font: '700 Georgia, "Times New Roman", serif' }));
  // a gas lamp on a bracket
  const q = r + 0.34, y = 2.95;
  const at = (z, h) => N.point(q, h, z);
  kit.bar(at(0, y + 0.3), at(0.5, y + 0.3), 0.018, P.iron, 6); kit.bar(at(0, y - 0.12), at(0.42, y + 0.28), 0.012, P.iron, 5); N.box(q - 0.05, q + 0.05, y - 0.2, y + 0.42, 0, 0.03, P.iron);
  const [e, n] = at(0.5, 0);
  kit.lathe(e, n, [[0.02, y + 0.28], [0.17, y + 0.2], [0.19, y + 0.17], [0.19, y + 0.14]], P.iron, 6); kit.lathe(e, n, [[0.11, y - 0.24], [0.17, y + 0.14]], P.globe, 6); kit.lathe(e, n, [[0.0, y - 0.3], [0.05, y - 0.28], [0.12, y - 0.24]], P.iron, 6);
  kit.fine(() => { for (let i = 0; i < 6; i++) { const a = Math.PI * i / 3; kit.bar([e + 0.11 * Math.cos(a), n + 0.11 * Math.sin(a), y - 0.24], [e + 0.172 * Math.cos(a), n + 0.172 * Math.sin(a), y + 0.14], 0.007, P.iron, 4); } });
}
/** Leaded glass: a raven standing on a quill, flat pieces as a glazier cuts them. */
function glass(kit, N, a, b, y0, y1, z) {
  const c = (a + b) / 2, m = (y0 + y1) / 2 - 0.03, w = b - a;
  N.rect(a, b, y0, y1 - 0.02, z - 0.02, P.lead);
  const pane = (pts, mt, d = 0) => N.face(pts.map(([s, y]) => [c + s, m + y]), z + d, mt);
  const h = y1 - y0 - 0.02, t = h / 2 + 0.02, k = w / 2;
  pane([[-k, -t], [-k + 0.09, -t], [-k + 0.09, t - 0.1], [-k, t - 0.14]], P.ruby); pane([[k - 0.09, -t], [k, -t], [k, t - 0.14], [k - 0.09, t - 0.1]], P.ruby);
  for (const [s0, s1, mt] of [[-k + 0.1, -0.13, P.amber], [-0.12, 0.17, P.blueGlass], [0.18, k - 0.1, P.amber]]) for (const [v0, v1] of [[-t, -0.06], [-0.05, t - 0.09]]) pane([[s0, v0], [s1, v0], [s1, v1], [s0, v1]], mt);
  const arcS = Array.from({ length: 9 }, (_, i) => { const u = i / 8; return [-0.38 + u * 0.76, -0.235 + 0.09 * u * u]; });
  pane([...arcS, ...arcS.slice().reverse().map(([s, y], i) => [s, y + (s > 0.02 ? 0.02 + 0.055 * Math.sin(Math.PI * Math.min(1, (s - 0.02) / 0.36)) : 0.016)])], P.quill, 0.006);
  // body, head and bill, wing, tail, legs
  pane([[-0.16, 0.13], [-0.115, 0.145], [-0.08, 0.17], [-0.035, 0.165], [0.0, 0.13], [0.05, 0.085], [0.12, 0.03], [0.2, -0.05], [0.235, -0.1], [0.19, -0.095], [0.1, -0.085], [0.03, -0.1], [-0.04, -0.085], [-0.075, -0.03], [-0.085, 0.04], [-0.1, 0.1]], P.raven, 0.01);
  pane([[0.0, 0.07], [0.06, 0.05], [0.14, -0.02], [0.17, -0.065], [0.08, -0.06], [0.0, -0.03], [-0.03, 0.02]], P.night, 0.014);
  pane([[-0.02, -0.1], [-0.008, -0.1], [-0.012, -0.19], [-0.045, -0.2], [-0.024, -0.185]], P.raven, 0.01); pane([[0.05, -0.1], [0.062, -0.1], [0.058, -0.185], [0.026, -0.195], [0.046, -0.18]], P.raven, 0.01);
}
function leaf(kit, w, h) {
  const n = 5, t = 0.06;
  for (let i = 0; i < n; i++) kit.box(0, -w * (i + 0.5) / n, t, w / n - (kit.light ? 0 : 0.012), 0.01, h, P.oak);
  if (kit.light) return;
  for (const y of [0.35, 1.12, 1.9]) { kit.box(-t / 2 - 0.006, -w * 0.47, 0.012, w * 0.9, y, y + 0.075, P.iron); for (const q of [-1, 1]) { let p = [-t / 2 - 0.01, -w * 0.62, y + 0.037]; for (let i = 1; i <= 7; i++) { const a = i * 0.62, z = [p[0], -w * 0.62 - 0.05 * i * Math.cos(a * 0.6), y + 0.037 + q * 0.13 * Math.sin(a * 0.72)]; kit.bar(p, z, 0.011 - 0.001 * i, P.iron, 4); p = z; } } }
  for (let y = 0.15; y < h; y += 0.24) for (let i = 0; i < n; i++) kit.box(-t / 2 - 0.006, -w * (i + 0.5) / n, 0.014, 0.022, y, y + 0.022, P.iron);
  kit.lathe(-t / 2 - 0.05, -w + 0.12, [[0, 0.98], [0.03, 0.99], [0.035, 1.02], [0.02, 1.05], [0, 1.05]], P.brass, 8);
}

/* ---- rooms: small tools ---- */
const wall = (kit, a, b) => kit.wall([a, b]);
/** The diaper paper of the photograph: small slanting strokes, three and three, turning block by block. */
function diaper(kit, R, s0, s1, y0, y1, holes) {
  const T = 1.244, b = T / 20 / Math.SQRT1_2 / 2; // ten repeats a sheet, so its edges meet
  const uv = kit.figure(T, T, (g) => {
    g.fillStyle = '#b5a885'; g.fillRect(-1, -1, 4, 4); g.lineCap = 'butt';
    const c = Math.SQRT1_2, n = Math.ceil(T / b) + 3;
    for (let i = -n; i <= 2 * n; i++) for (let j = -2 * n; j <= 2 * n; j++) {
      const u = (i + 0.5) * b, v = (j + 0.5) * b, x = (u - v) * c, y = (u + v) * c; if (x < -b || y < -b || x > T + b || y > T + b) continue;
      const even = (i + j) % 2 === 0, dx = even ? c : -c, k = b * 0.47;
      for (let q = -1; q <= 1; q++) for (const [tone, off, w] of [['#8f815c', 0.16, 0.12], ['#d3c8a6', 0, 0.19]]) {
        const o = (q / 3 + off / 1.6) * b, px = x - c * o * (even ? 1 : -1), py = y + c * o;
        g.strokeStyle = tone; g.lineWidth = w * b; g.beginPath(); g.moveTo(px - dx * k, py - c * k); g.lineTo(px + dx * k, py + c * k); g.stroke();
      }
    }
  }, { res: kit.light ? 180 : 420 });
  if (!uv) return;
  const cut = (v, e) => e.filter((q) => q > v[0] + 1e-4 && q < v[1] - 1e-4), sort = (a) => [...new Set(a)].sort((p, q) => p - q);
  const grid = (a, c, ends) => { const o = [a, c]; for (let v = T; v < c; v += T) if (v > a) o.push(v); return sort([...o, ...cut([a, c], ends)]); };
  const X = grid(s0, s1, holes.flatMap((h) => [h[0], h[1]])), Y = grid(y0, y1, holes.flatMap((h) => [h[2], h[3]]));
  for (let i = 0; i < X.length - 1; i++) for (let j = 0; j < Y.length - 1; j++) {
    const a = X[i], c = X[i + 1], d = Y[j], e = Y[j + 1], ms = (a + c) / 2, my = (d + e) / 2;
    if (holes.some((h) => ms > h[0] && ms < h[1] && my > h[2] && my < h[3])) continue;
    const fs = Math.floor(ms / T) * T, fy = Math.floor(my / T) * T, U = (v) => uv[0] + (uv[2] - uv[0]) * (v - fs) / T, V = (v) => uv[1] + (uv[3] - uv[1]) * (v - fy) / T;
    R.figure(a, c, d, e, 0.003, [U(a), V(d), U(c), V(e)]);
  }
}
/** Walls lined with the papier-mache moulds of newspaper pages: a page, its columns, its head. */
function pages(kit, R, s0, s1, y0, y1, holes, [m1, m2, line]) {
  if (kit.light) return;
  const n = Math.max(1, Math.round((s1 - s0) / 0.47)), w = (s1 - s0) / n, k = Math.max(1, Math.round((y1 - y0) / 0.6)), h = (y1 - y0) / k;
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) {
    const a = s0 + i * w + 0.008, b = a + w - 0.016, c = y0 + j * h + 0.008, d = c + h - 0.016;
    if (holes.some((o) => b > o[0] && a < o[1] && d > o[2] && c < o[3])) continue;
    R.rect(a, b, c, d, 0.006, (i * 7 + j * 5) % 3 ? m1 : m2); R.rect(a + 0.02, b - 0.02, d - 0.075, d - 0.03, 0.009, line);
    for (let q = 1; q < 6; q++) { const s = a + (b - a) * q / 6; R.rect(s - 0.004, s + 0.004, c + 0.015, d - 0.09, 0.009, line); }
    for (let q = 0; q < 4; q++) { const s = a + (b - a) * ((i * 3 + j + q * 4) % 6 + 0.12) / 6, y = c + 0.05 + ((i + j * 2 + q * 3) % 7) * 0.055; R.rect(s, s + (b - a) * 0.11, y, y + 0.012, 0.009, line); }
  }
}
/** A reeded casing, the kind round the windows in the photograph. */
function reeds(kit, R, s0, s1, y0, y1, z = 0, n = 5) {
  R.box(s0, s1, y0, y1, z, z + 0.022, P.trim); if (kit.light) return;
  const w = s1 - s0, p = (w - 0.03) / n;
  for (let i = 0; i < n; i++) { const a = s0 + 0.015 + i * p; R.box(a + 0.0035, a + p - 0.0035, y0, y1, z + 0.022, z + 0.04, P.trim); R.rect(a - 0.0045, a + 0.0045, y0, y1, z + 0.0405, P.flute); }
}
function cased(kit, R, a, b, y0, y1, w = 0.17) { reeds(kit, R, a - w, a, y0, y1); reeds(kit, R, b, b + w, y0, y1); R.moulding(a - w, b + w, [[y1, 0], [y1, 0.04], [y1 + 0.14, 0.05], [y1 + 0.17, 0.09], [y1 + 0.2, 0.1], [y1 + 0.2, 0]], P.trim); }
const skirt = (R, s0, s1) => R.moulding(s0, s1, [[0, 0], [0, 0.022], [0.17, 0.022], [0.2, 0.006], [0.2, 0]], P.trim);

/* ---- the hall, hung with bronzed moulds of the Chicago papers ---- */
function hall(kit) {
  const Y0 = 3.2, x0 = XF, x1 = NP - 0.12, BR = [P.bronze, P.bronze2, P.bronzeRule];
  const E = wall(kit, [x0, D], [x1, D]), Wt = wall(kit, [x1, Y0], [x0, Y0]), S = wall(kit, [x1, D], [x1, Y0]), N = wall(kit, [x0, Y0], [x0, D]);
  const L = x1 - x0, door = { s: L - 1.35, w: 0.95, y: 0, h: 2.35, reveal: 0.12, sash: { type: 'none' }, jamb: P.trim };
  E.rect(0, L, 0, CEIL, 0, P.bronze2); pages(kit, E, 0, L, 0.95, 3.35, [], BR); skirt(E, 0, L);
  Wt.skin({ y0: 0, y1: CEIL }, P.bronze2, [door]); pages(kit, Wt, 0, L, 0.95, 3.35, [[door.s - 0.64, door.s + 0.64, 0, 2.5]], BR); cased(kit, Wt, door.s - 0.475, door.s + 0.475, 0, 2.35, 0.13); skirt(Wt, 0, door.s - 0.61); skirt(Wt, door.s + 0.61, L);
  const way = { s: D - 4.33, w: 0.86, y: 0, h: 2.45, reveal: 0.12, sash: { type: 'none' }, jamb: P.leaf };
  S.skin({ y0: 0, y1: CEIL }, P.bronze2, [way]); reeds(kit, S, way.s + 0.43, way.s + 0.54, 0, 2.45); S.box(0, 0.04, 0, 2.45, 0, 0.03, P.leaf); S.box(0, way.s + 0.56, 2.45, 2.62, 0, 0.05, P.trim);
  // round the street door, seen from inside
  const c = D + 0.345 - 0.345 - (DOOR.s - WALL), hw = DOOR.w / 2; // the door's centre in Y, from the east inner face
  N.skin({ y0: 0, y1: CEIL }, P.bronze2, [{ s: c - Y0, w: DOOR.w, y: 0, h: 3.05, head: 'seg', rise: 0.17, reveal: 0.02, sash: { type: 'none' } }]);
  for (const [R, p, q] of [[E, 0, L], [Wt, 0, door.s - 0.61], [Wt, door.s + 0.61, L]]) R.moulding(p, q, [[0.85, 0], [0.86, 0.03], [0.93, 0.04], [0.95, 0]], P.trim);
  for (const R of [E, Wt]) { R.moulding(0, L, [[3.35, 0], [3.37, 0.05], [3.44, 0.1], [CEIL, 0.12]], P.trim); }
  kit.flat([[x0, Y0], [x1, Y0], [x1, D], [x0, D]], 0, P.floor); kit.flat([[x0 - 0.33, c - hw], [x0, c - hw], [x0, c + hw], [x0 - 0.33, c + hw]], 0.004, P.stone);
  kit.flat([[x0, Y0], [x1, Y0], [x1, D], [x0, D]], CEIL, P.ceil, { down: true });
  kit.flat([[x1, 3.9], [NP, 3.9], [NP, 4.76], [x1, 4.76]], 0.004, P.wood);
  // the sitting-room door stands open against the east wall
  const Lf = kit.wall([[x1 - 0.83, D - 0.05], [x1 - 0.01, D - 0.05]]); Lf.box(0, 0.82, 0.01, 2.42, 0, 0.04, P.leaf);
  for (const [a, b] of [[0.09, 0.36], [0.47, 0.74]]) for (const [y0, y1] of [[0.2, 0.95], [1.1, 1.75], [1.9, 2.32]]) { Lf.rect(a, b, y0, y1, 0.042, P.strap); Lf.rect(a + 0.02, b - 0.012, y0 + 0.012, y1 - 0.03, 0.046, P.leafIn); }
  Lf.box(0.775, 0.79, 1.78, 2.03, 0.045, 0.06, P.clay); // a long clay pipe hung on the leaf
  lamp(kit, (x0 + x1) / 2, 4, 1);
}
/** A gas pendant with plain glass globes. */
function lamp(kit, x, y, arms, drop = 1.15) {
  const t = CEIL, b = t - drop; kit.lathe(x, y, [[0, t - 0.06], [0.09, t - 0.04], [0.1, t]], P.brass, 10); kit.bar([x, y, t], [x, y, b], 0.012, P.brass, 6);
  for (let i = 0; i < arms; i++) {
    const a = 2 * Math.PI * i / arms + 0.3, r = arms > 1 ? 0.36 : 0, e = x + r * Math.cos(a), n = y + r * Math.sin(a);
    if (r) { kit.bar([x, y, b + 0.05], [e, n, b - 0.03], 0.01, P.brass, 5); } kit.bar([e, n, b - 0.05], [e, n, b + 0.06], 0.01, P.brass, 5);
    kit.lathe(e, n, [[0.045, b + 0.04], [0.09, b + 0.07], [0.115, b + 0.13], [0.1, b + 0.2], [0.065, b + 0.24]], P.globe, kit.light ? 6 : 12);
  }
}

/* ---- the buffet, red and black ---- */
function buffet(kit) {
  const x0 = XF, x1 = NP - 0.12, Y1 = 3.08, Y0 = 0.04, L = x1 - x0;
  const E = wall(kit, [x0, Y1], [x1, Y1]), S = wall(kit, [x1, Y1], [x1, Y0]), O = wall(kit, [x1, Y0], [x0, Y0]), N = wall(kit, [x0, Y0], [x0, Y1]);
  const door = { s: 1.35, w: 0.95, y: 0, h: 2.35, reveal: 0.01, sash: { type: 'none' } }, c = -3.75 + W - 0.345 - Y0;
  E.skin({ y0: 0, y1: CEIL }, P.red, [door]); cased2(kit, E, 0.875, 1.825, 2.35);
  S.rect(0, S.length, 0, CEIL, 0, P.red); O.rect(0, L, 0, CEIL, 0, P.red);
  N.skin({ y0: 0, y1: CEIL }, P.red, [{ s: c, w: 1.35, y: 0.85, h: 2.1, head: 'seg', rise: 0.17, reveal: 0.17, sash: { type: 'none' } }]); cased2(kit, N, c - 0.675, c + 0.675, 2.95, 0.85);
  for (const [R, a, b] of [[E, 0, 0.77], [E, 1.93, L], [S, 0, S.length], [O, 0, L]]) { R.box(a, b, 0, 1.0, 0, 0.02, P.black); R.moulding(a, b, [[1.0, 0], [1.0, 0.04], [1.06, 0.05], [1.08, 0]], P.black); R.box(a, b, 3.3, CEIL, 0, 0.05, P.black); }
  kit.flat([[x0, Y0], [x1, Y0], [x1, Y1], [x0, Y1]], 0, P.floor); kit.flat([[x0, Y0], [x1, Y0], [x1, Y1], [x0, Y1]], CEIL, P.ceil, { down: true });
  // the counter along the south wall, shelves and bottles behind it
  kit.box(x1 - 1.05, 1.2, 0.5, 2.2, 0, 1.0, P.black, { top: P.wood }); kit.box(x1 - 1.05, 1.2, 0.62, 2.3, 1.0, 1.06, P.wood);
  kit.fine(() => { const F = kit.wall([[x1 - 1.3, 2.3], [x1 - 1.3, 0.1]]); for (let i = 0; i < 4; i++) F.box(0.08 + i * 0.54, 0.5 + i * 0.54, 0.15, 0.88, 0, 0.02, P.red); });
  for (const y of [1.25, 1.7, 2.15]) kit.box(x1 - 0.13, 1.2, 0.24, 2.3, y, y + 0.03, P.wood);
  kit.fine(() => { for (const y of [1.28, 1.73, 2.18]) for (let i = 0; i < 14; i++) bottle(kit, x1 - 0.13, 0.17 + i * 0.158, y, i % 4 === 1 ? P.amber : P.bottle, 0.8 + ((i * 5 + y * 10) % 3) * 0.1); });
  lamp(kit, (x0 + x1) / 2, 1.6, 2);
}
const cased2 = (kit, R, a, b, y1, y0 = 0) => { R.box(a - 0.1, a, y0, y1, 0, 0.03, P.black); R.box(b, b + 0.1, y0, y1, 0, 0.03, P.black); R.box(a - 0.12, b + 0.12, y1, y1 + 0.14, 0, 0.04, P.black); if (y0) R.box(a - 0.14, b + 0.14, y0 - 0.05, y0, 0, 0.09, P.black); };
const bottle = (kit, x, y, z, m, k = 1, n = 10) => kit.lathe(x, y, [[0, 0], [0.037, 0.004], [0.038, 0.13], [0.031, 0.16], [0.017, 0.195], [0.0135, 0.27], [0.017, 0.272], [0.016, 0.29], [0, 0.29]].map(([r, h]) => [r * k, z + h * k]), m, n);
/** Turned work between any two points: profile [[part of the way, radius], …]. */
function spun(kit, p, q, profile, m, n = kit.light ? 5 : 10) {
  const d = q.map((v, i) => v - p[i]), l = Math.hypot(...d), k = d.map((v) => v / l), up = Math.abs(k[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
  const x = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], w = x(k, up), wl = Math.hypot(...w), u = w.map((v) => v / wl), v = x(k, u);
  const at = ([t, r], i) => { const a = 2 * Math.PI * i / n; return p.map((o, j) => o + d[j] * t + (u[j] * Math.cos(a) + v[j] * Math.sin(a)) * r); };
  for (let i = 0; i < profile.length - 1; i++) for (let j = 0; j < n; j++) { const A = profile[i], B = profile[i + 1], a = at(A, j), b = at(B, j), c = at(B, j + 1), e = at(A, j + 1); if (B[1] > 1e-5) kit.tri(a, b, c, m); if (A[1] > 1e-5) kit.tri(a, c, e, m); }
}
/** One smooth tube through a run of points, its ring carried along without a twist. */
function tube(kit, pts, r, tone, n = kit.light ? 5 : 10) {
  const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
  const x = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], last = pts.length - 1, loop = Math.hypot(...sub(pts[0], pts[last])) < 1e-6; let u = null;
  const rings = pts.map((p, i) => {
    const t = unit(sub(pts[i === last ? (loop ? 1 : last) : i + 1], pts[i === 0 ? (loop ? last - 1 : 0) : i - 1])); u = unit(u ? sub(u, t.map((v) => v * dot(u, t))) : x(t, Math.abs(t[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1])); const v = x(t, u);
    return Array.from({ length: n }, (_, j) => { const a = 2 * Math.PI * j / n; return p.map((o, k) => o + (u[k] * Math.cos(a) + v[k] * Math.sin(a)) * r); });
  });
  for (let i = 0; i < last; i++) for (let j = 0; j < n; j++) { const k = (j + 1) % n, m = typeof tone === 'function' ? tone(i / last) : tone; kit.quad(rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j], m); }
  if (!loop) for (const e of [0, last]) for (let j = 1; j < n - 1; j++) { const R = rings[e]; if (e) kit.tri(R[0], R[j], R[j + 1], typeof tone === 'function' ? tone(1) : tone); else kit.tri(R[0], R[j + 1], R[j], typeof tone === 'function' ? tone(0) : tone); }
}
const chance = (i) => { const v = Math.sin(i * 12.9898) * 43758.5453; return v - Math.floor(v); };

/* ---- the clubroom of the photograph ---- */
const W1 = [-2.132, -0.979], W2 = [0.166, 1.284], SILL = 1.02, HEAD = 2.95, CAS = 0.17, RV = 0.295;
function sitting(kit) {
  const Wd = wall(kit, [NP, D], [SP, D]), No = wall(kit, [NP, 0.04], [NP, D]), So = wall(kit, [SP, D], [SP, EY]), En = wall(kit, [SP, EY], [E0, EY]), Ec = wall(kit, [E0, EY], [E0, 0.04]), We = wall(kit, [E0, 0.04], [NP, 0.04]);
  const s = (x) => x - NP, YL = [P.page, P.page2, P.rule];
  // east wall: two deep windows, shuttered, in reeded casings
  const win = [W1, W2].map(([a, b]) => ({ s: s((a + b) / 2), w: b - a, y: SILL, h: HEAD - SILL, reveal: RV, sash: { type: 'none' }, jamb: P.paper }));
  Wd.skin({ y0: 0, y1: CEIL }, P.paper, win);
  diaper(kit, Wd, 0, Wd.length, 0.2, CEIL, [W1, W2].map(([a, b]) => [s(a) - CAS, s(b) + CAS, SILL - 0.17, HEAD + 0.19]));
  for (const [a, b] of [W1, W2]) for (const q of [a - CAS - 0.014, b + CAS]) Wd.rect(s(q), s(q) + 0.014, SILL, HEAD + 0.18, 0.004, P.groove);
  for (const [a, b] of [W1, W2]) { cased(kit, Wd, s(a), s(b), SILL, HEAD, CAS); Wd.moulding(s(a) - CAS - 0.02, s(b) + CAS + 0.02, [[SILL - 0.175, 0], [SILL - 0.17, 0.02], [SILL - 0.13, 0.025], [SILL - 0.125, 0.012], [SILL - 0.06, 0.012], [SILL - 0.05, 0.03], [SILL - 0.03, 0.05], [SILL, 0.055], [SILL, -RV]], P.trim); }
  shutters(kit, Wd, s(W1[0]), s(W1[1])); darkWindow(kit, Wd, s(W2[0]), s(W2[1]));
  skirt(Wd, 0, Wd.length);
  // the partition to the hall, its door hard against the corner
  const way = { s: 4.33 - 0.04, w: 0.86, y: 0, h: 2.45, reveal: 0.01, sash: { type: 'none' } };
  No.skin({ y0: 0, y1: CEIL }, P.page2, [way]); pages(kit, No, 0, 3.5, 0.2, 3.4, [], YL); reeds(kit, No, way.s - 0.68, way.s - 0.43, 0, 2.45, 0, 5); No.box(4.715, 4.76, 0, 2.45, -0.02, 0.006, P.leaf); No.box(way.s - 0.7, 4.76, 2.45, 2.66, 0, 0.06, P.trim); skirt(No, 0, way.s - 0.68);
  We.rect(0, We.length, 0, CEIL, 0, P.page2); pages(kit, We, 0, We.length, 0.2, 3.4, [], YL); skirt(We, 0, We.length);
  Ec.rect(0, Ec.length, 0, CEIL, 0, P.page2); pages(kit, Ec, 0, Ec.length, 0.2, 3.4, [], YL); skirt(Ec, 0, Ec.length);
  // the south end: chimney breast, and the cased way to the back room
  const open = { s: SP - 2.25, w: 0.95, y: 0, h: 2.4, reveal: 0.12, sash: { type: 'none' }, jamb: P.trim };
  So.rect(0, So.length, 0, CEIL, 0, P.page2); En.skin({ y0: 0, y1: CEIL }, P.page2, [open]); cased(kit, En, open.s - 0.475, open.s + 0.475, 0, 2.4, 0.13); pages(kit, En, 0, 0.8, 0.2, 3.4, [], YL);
  hearth(kit); trophies(kit, Wd, s);
  const L = [[NP, 0.04], [E0, 0.04], [E0, EY], [SP, EY], [SP, D], [NP, D]];
  kit.flat(L, 0, P.floor); kit.flat(L, CEIL, P.ceil, { down: true }); kit.fine(() => { for (let y = 0.17; y < D; y += 0.135) kit.flat([[NP, y], [y < EY ? E0 : SP, y], [y < EY ? E0 : SP, y + 0.004], [NP, y + 0.004]], 0.002, P.seam); });
  // the two long tables that make the L
  const A = [-1.335, -0.461, 1.41, 3.366], B = [-1.335, 2.843, 3.37, 4.1];
  board(kit, A, [[-1.24, 1.5], [-0.55, 1.5], [-1.24, 3.2], [-0.55, 3.2]]); board(kit, B, [[-1.24, 3.95], [0.3, 3.5], [0.3, 3.97], [1.55, 3.5], [1.55, 3.97], [2.74, 3.5], [2.74, 3.97]]);
  for (const [x, y, a] of [[-1.207, 2.6, 2.9], [-0.363, 4.0, 0], [0.128, 3.84, 3.1], [1.004, 3.57, 0]]) stein(kit, x, y, a);
  kit.fine(() => {
    kit.lathe(-0.904, 2.348, [[0, 0.76], [0.033, 0.76], [0.041, 0.85], [0.036, 0.85], [0.03, 0.77]], P.stein, 10); // a glass
    kit.box(-0.8, 2.47, 0.15, 0.1, 0.76, 0.85, P.chair); for (const [dx, dy] of [[-0.045, 0.01], [-0.02, -0.02], [0.03, 0.015]]) kit.bar([-0.8 + dx, 2.47 + dy, 0.84], [-0.8 + dx, 2.47 + dy, 0.925], 0.008, P.card, 5); // matches
    kit.box(-0.38, 3.86, 0.24, 0.17, 0.762, 0.768, P.card, { deg: 12 }); kit.box(0.27, 4.0, 0.16, 0.2, 0.762, 0.768, P.card, { deg: -20 });
    for (const [a, b] of [[[-0.77, 1.49], [-0.5, 1.72]], [[-0.55, 1.41], [-0.717, 1.83]]]) { const q = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0.79]; spun(kit, q(0), q(0.37), [[0, 0], [0, 0.017], [0.04, 0.025], [0.1, 0.026], [0.14, 0.018], ...Array.from({ length: 15 }, (_, i) => [0.17 + i * 0.055, 0.0165 + (i % 2) * 0.0022 - i * 0.0002]), [1, 0.016]], P.clay2, 12);
      spun(kit, q(0.37), q(0.42), [[0, 0], [0, 0.022], [0.3, 0.033], [0.6, 0.033], [1, 0.02], [1, 0]], P.brass, 14); spun(kit, q(0.42), q(1), [[0, 0.011], [0.9, 0.008], [1, 0]], P.steel, 10); }
  });
  chair(kit, -0.13, 2.72, 30, 1.22); bowchair(kit, 0.6, 3.11, 0); stool(kit, 1.2, 3.13);
  // the plain bow-backs of the sketch, where the members sat behind the tables
  for (const [x, y, a] of [[-1.72, 4.3, 196], [-0.72, 4.42, 180], [0.1, 4.42, 177], [1.05, 4.42, 183], [-1.78, 3.0, 268]]) chair(kit, x, y, a, 0.95, false);
  lamp(kit, 0.6, 2.2, 3, 1.0);
}
/** Four inside shutters drawn across the north window: one panelled, two slatted, one plain. */
function shutters(kit, R, a, b) {
  const z = -RV, w = (b - a) / 4, S = P.groove; R.rect(a, b, SILL, HEAD, z, P.night);
  const C = [mat('#4c463c', FAMILY.signpaint), mat('#504a3f', FAMILY.signpaint), mat('#a39678', FAMILY.signpaint), mat('#8b8370', FAMILY.signpaint)];
  C.forEach((m, i) => { const l = a + i * w + 0.006, r = l + w - 0.012, t = [0.03, 0.03, 0.05, 0.03][i];
    R.box(l, l + 0.045, SILL, HEAD, z + 0.01, z + t, m); R.box(r - 0.045, r, SILL, HEAD, z + 0.01, z + t, m);
    for (const [y0, y1] of [[SILL, SILL + 0.07], [1.56, 1.62], [2.0, 2.06], [HEAD - 0.07, HEAD]]) R.box(l, r, y0, y1, z + 0.01, z + t, m);
    if (i === 0 || i === 3 || kit.light) R.rect(l, r, SILL, HEAD, z + 0.016, m);
    else { R.rect(l, r, SILL, HEAD, z + 0.008, P.dark); for (const [y0, y1] of [[SILL + 0.07, 1.56], [1.62, 2.0], [2.06, HEAD - 0.07]]) { for (let y = y0 + 0.01; y < y1 - 0.02; y += 0.034) R.poly([[l + 0.045, y, z + 0.026], [r - 0.045, y, z + 0.026], [r - 0.045, y + 0.024, z + 0.012], [l + 0.045, y + 0.024, z + 0.012]], C[1]); R.box((l + r) / 2 - 0.004, (l + r) / 2 + 0.004, y0 + 0.04, y1 - 0.04, z + 0.027, z + 0.034, m); } } });
}
/** The south window at night: dark panes, with papers and a stick left on the deep sill. */
function darkWindow(kit, R, a, b) {
  const z = -RV; R.rect(a, b, SILL, HEAD, z, P.night); R.box(a, a + 0.03, SILL, HEAD, z, z + 0.03, P.dark); R.box(b - 0.03, b, SILL, HEAD, z, z + 0.03, P.dark);
  kit.fine(() => {
    R.poly([[a + 0.02, SILL + 0.1, -0.1], [a + 0.25, SILL + 0.02, -0.02], [a + 0.27, SILL + 0.2, -0.16], [a + 0.05, SILL + 0.3, -0.2]], P.card); R.poly([[a + 0.02, SILL + 0.02, -0.03], [a + 0.22, SILL + 0.01, -0.01], [a + 0.21, SILL + 0.13, -0.05], [a + 0.03, SILL + 0.14, -0.06]], P.stein);
    R.box(b - 0.35, b - 0.02, SILL + 0.02, SILL + 0.33, -0.26, -0.25, P.card); for (let i = 0; i < 5; i++) R.rect(b - 0.31 + i * 0.055, b - 0.304 + i * 0.055, SILL + 0.06 + (i % 2) * 0.04, SILL + 0.27 - (i % 3) * 0.04, -0.248, P.ink);
    kit.bar(R.point(b - 0.2, SILL, -0.03), R.point(b - 0.09, SILL + 0.68, -0.22), 0.016, P.wood, 6); kit.bar(R.point(a + 0.62, SILL + 0.72, -0.24), R.point(b - 0.14, SILL + 1.06, -0.24), 0.014, P.wood, 6);
  });
}
/** What hung on the east wall and can be drawn: bottles, bills, a dagger, a sabre, irons. */
function trophies(kit, R, s) {
  const hang = (pts, r, m, z = 0.02) => tube(kit, pts.map(([x, y]) => R.point(s(x), y, z)), r, m);
  const sheet = (x0, x1, y0, y1, m = P.card, z = 0.008) => R.rect(s(x0), s(x1), y0, y1, z, m);
  const print = (x0, x1, y0, y1, paint, z = 0.008) => R.figure(s(x0), s(x1), y0, y1, z, kit.figure(x1 - x0, y1 - y0, paint, { res: kit.light ? 150 : 700 }));
  spun(kit, R.point(s(1.425), 1.812, 0.04), R.point(s(2.315), 1.43, 0.04), [[0, 0], [0, 0.021], [0.14, 0.018], [0.2, 0.013], [0.97, 0.009], [1, 0]], P.strap);
  // the bill under the pelt, and two drawings in a dark mount
  sheet(-0.809, -0.507, 1.055, 1.462, P.groove, 0.005);
  print(-0.577, -0.252, 1.573, 1.84, bill); print(-0.787, -0.52, 1.072, 1.43, (g, w, h) => drawing(g, w, h, 'a')); print(-0.496, -0.318, 1.108, 1.35, (g, w, h) => drawing(g, w, h, 'b'));
  sheet(1.524, 1.78, 1.525, 1.645); sheet(1.865, 2.04, 1.095, 1.36, P.sheet);
  if (kit.light) return;
  for (const x of [-0.682, -0.138]) {
    const [e, v] = R.point(s(x), 0, 0.045); bottle(kit, e, v, 1.578, P.bottle, 0.98, 14); hang([[x - 0.03, 1.81], [x + 0.035, 1.806]], 0.0025, P.strap, 0.026);
    for (const [y0, y1, w, z, o] of [[1.6, 1.69, 0.0045, 0.0822, -0.002], [1.76, 1.835, 0.002, 0.0605, 0.001]]) R.rect(s(x + o - w), s(x + o + w), y0, y1, z, P.gleam);
  }
  // a dark hide hung on two strings
  print(-0.5, -0.235, 1.825, 2.07, hide, 0.014); hang([[-0.45, 2.05], [-0.4, 2.24], [-0.31, 2.05]], 0.003, P.ink);
  // dagger laid across a looped thong
  spun(kit, R.point(s(-0.59), 1.484, 0.025), R.point(s(-0.475), 1.47, 0.025), [[0, 0], [0, 0.011], [0.1, 0.014], [0.5, 0.01], [0.9, 0.014], [1, 0.008]], P.strap); spun(kit, R.point(s(-0.475), 1.47, 0.025), R.point(s(-0.235), 1.39, 0.025), [[0, 0.009], [0.6, 0.011], [1, 0]], P.steel);
  hang(Array.from({ length: 19 }, (_, i) => [-0.415 + 0.09 * Math.cos(i * Math.PI / 9), 1.428 + 0.056 * Math.sin(i * Math.PI / 9)]), 0.0085, P.strap, 0.028); hang([[-0.335, 1.468], [-0.325, 1.48], [-0.305, 1.498]], 0.007, P.strap);
  // the gun's guard; two stirrups; a card with a rule; a padlock and hook over a sheet; bolts
  hang([[1.45, 1.77], [1.465, 1.742], [1.5, 1.73], [1.54, 1.735], [1.565, 1.755], [1.575, 1.785], [1.6, 1.79]], 0.006, P.strap, 0.05);
  for (const x of [1.652, 2.172]) { hang([[x - 0.07, 1.9], [x + 0.068, 1.9], [x + 0.06, 1.85], [x + 0.042, 1.795], [x + 0.014, 1.757], [x - 0.02, 1.752], [x - 0.042, 1.79], [x - 0.058, 1.85], [x - 0.07, 1.9]], 0.006, P.steel); hang([[x, 1.752], [x, 1.722]], 0.011, P.strap); }
  hang([[1.535, 1.627], [1.64, 1.629], [1.745, 1.629]], 0.006, P.strap, 0.014); hang([[1.88, 1.6], [1.905, 1.635], [1.925, 1.64], [1.94, 1.62], [1.935, 1.48]], 0.0055, P.strap);
  hang(Array.from({ length: 15 }, (_, i) => [1.95 + 0.03 * Math.cos(i * Math.PI / 7), 1.445 + 0.032 * Math.sin(i * Math.PI / 7)]), 0.0075, P.strap); spun(kit, R.point(s(1.962), 1.418, 0.02), R.point(s(1.978), 1.365, 0.02), [[0, 0.006], [0.5, 0.014], [1, 0.006], [1, 0]], P.strap);
  for (const [x, y] of [[-0.24, 1.185], [2.176, 1.195]]) { spun(kit, R.point(s(x), y, 0), R.point(s(x), y, 0.045), [[0, 0.036], [0.5, 0.036], [0.9, 0.026], [1, 0.012], [1, 0]], P.strap, 16); spun(kit, R.point(s(x), y, 0.044), R.point(s(x), y, 0.05), [[0, 0.008], [1, 0.005], [1, 0]], P.gleam); }
  const [e, v] = R.point(s(1.538), 0, 0.04); kit.lathe(e, v, [[0, 1.212], [0.022, 1.222], [0.036, 1.25], [0.034, 1.28], [0.017, 1.315], [0.01, 1.34]], P.chair, 14); kit.lathe(e, v, [[0.01, 1.338], [0.02, 1.35], [0.021, 1.375], [0.012, 1.392], [0, 1.394]], P.clay, 12);
  hang([[-0.757, 2.04], [-0.757, 2.6]], 0.009, P.strap); spun(kit, R.point(s(-0.679), 1.915, 0.02), R.point(s(-0.679), 2.14, 0.02), [[0, 0], [0.3, 0.007], [0.5, 0.01], [1, 0.006]], P.strap);
}
/** The bill: a stamp in the corner and six lines of writing, too faint in the photograph to read. */
function bill(g, w, h) {
  g.fillStyle = '#d6ceb8'; g.fillRect(-1, -1, 3, 3); g.lineWidth = 0.0016; g.strokeStyle = '#857c67';
  for (let i = 0; i < 6; i++) { const y = 0.09 + i * 0.028; let x = 0.02 + chance(i + 3) * 0.03; while (x < w - 0.04) { const l = 0.012 + chance(i * 9 + x * 300) * 0.03; g.globalAlpha = 0.35 + 0.5 * chance(x * 77 + i); g.beginPath(); g.moveTo(x, y); for (let q = 0; q < l; q += 0.003) g.lineTo(x + q, y - 0.0015 - chance(q * 991 + i * 7 + x * 50) * 0.008); g.stroke(); x += l + 0.008; } }
  g.globalAlpha = 0.75; g.beginPath(); g.ellipse(0.05, 0.045, 0.03, 0.026, -0.3, 0, 7); g.stroke(); g.fillStyle = '#8f8670'; g.beginPath(); g.ellipse(0.052, 0.047, 0.019, 0.017, -0.3, 0, 7); g.fill();
  g.globalAlpha = 1; g.fillStyle = '#4d4537'; for (const [x, y, r] of [[0.268, 0.02, 0.014], [0.276, 0.065, 0.014], [0.288, 0.12, 0.006]]) { g.beginPath(); g.ellipse(x, y, 0.005, r, 0.15, 0, 7); g.fill(); }
}
/**
 * The two drawings in pen and wash: the marks are the tones of the photograph itself, in runs of
 * four signs (across, down, length, strength). A man's head hides the foot of the larger one; its
 * legs follow the smaller.
 */
const MARKS = { a: 'dTA1eTA2fTB1cUA1dUC2gUB1cVA1dVC2gVB1bWA1cWC2fWA1bXA1cXC2fXA1iXA1mXB1bYA1cYB2eYA1hYG1cZB1iZD1mZB2caB1iaC1laB2naA1dbA1hbD1lbB2nbA1hcF1tcA1gdC1ldB1rdD1geC1keC1oeD1ffC1jfB1lfA2mfD1fgB2jgA1kgB2mgB1ogA2pgA1ehA1fhA3ghA2jhA1khE2eiA2fiA3giA2hiA1jiA1kiE2', b: 'LNA1PNB1LOF1WOC1ZOA2aOB1iOB1LPA1MPA2NPB1PPB2RPA1WPC1ZPA2aPC1iPB1LQA1MQA2NQC1QQA2RQA1YQE1hQC1LRF1gRD1MSA1TSB1gSD1TTA1UTA2VTA1hTB1SUB1UUA2VUB1hUB1RVB1TVC2WVB1hVA1QWA1RWE2WWB1fWB1PXA1QXF2WXB1dXB1fXA2gXA1NYB1PYF2VYB1dYB1fYB2hYA1NZH1fZB1QaC1QbD1QcA1RcC2UcC1bcC1QdA1RdD2VdF1bdC2edA1QeA1ReC2UeF1aeD2eeA1RfA1SfB2UfD1YfE2dfA1RgB1TgA2UgD1YgD2cgB1ShF1YhC2bhB1SiB1UiA2ViC1YiC2biB1TjA1UjB2WjF1TkA1UkB2WkE1TlA1UlB2WlA1TmA1UmB2WmA1SnA1TnB2VnD1RoA1SoC2VoA1XoB1doB1QpA1RpC2UpB1cpC1QqE1bqC1QrC1brC1PsD1bsC1OtF1btC1NuD1cuA1NvA1OvA2PvB1cvB1NwB2PwB1cwB1NxC1' };
function drawing(g, w, h, which) {
  g.fillStyle = '#d9d2bf'; g.fillRect(-1, -1, 3, 3); g.fillStyle = '#4b4437'; g.strokeStyle = '#4b4437'; g.lineCap = 'round';
  const code = (c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'.indexOf(c);
  const lay = (marks, px, dx, dy, from) => { for (let i = 0; i < marks.length; i += 4) {
    const [x, y, l] = [0, 1, 2].map((k) => code(marks[i + k])), a = +marks[i + 3]; if (y < from) continue;
    g.globalAlpha = 0.16 + a * 0.13; g.beginPath(); g.ellipse(dx + (x + l / 2 + 0.5) * px, dy + (y + 0.5) * px, (l / 2 + 0.95) * px, 1.05 * px, 0, 0, 7); g.fill();
    g.globalAlpha = 0.5; g.lineWidth = 0.0009; if ((y + a) % 2) { g.beginPath(); g.moveTo(dx + (x - 0.4) * px, dy + (y + 1.3) * px); g.lineTo(dx + (x + l + 1.2) * px, dy + (y - 0.6) * px); g.stroke(); }
  } };
  if (which === 'a') { const k = w / 75; lay(MARKS.a, k, k * 1.2, k * 2.5, 0); lay(MARKS.b, k * 1.25, k * 7, k * -1, 29); } else { const k = w / 52; lay(MARKS.b, k, k * 2, k * 3, 0); }
  g.globalAlpha = 1;
}
/** A dark skin with a ragged foot. */
function hide(g, w, h) {
  const P0 = [[0.02, 0.0], [0.07, 0.014], [0.12, 0.006], [0.18, 0.01], [0.235, 0.004], [0.24, 0.07], [0.235, 0.12], [0.25, 0.17], [0.262, 0.212], [0.235, 0.2], [0.215, 0.208], [0.19, 0.222], [0.155, 0.241], [0.13, 0.232], [0.105, 0.212], [0.085, 0.204], [0.06, 0.222], [0.005, 0.205], [0.03, 0.17], [0.022, 0.11], [0.016, 0.05]];
  g.beginPath(); P0.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = '#433629'; g.fill(); g.save(); g.clip(); g.lineCap = 'round';
  const T = ['#57483a', '#30261d', '#64543f', '#392d23']; for (let i = 0; i < 620; i++) { const x = chance(i) * w, y = chance(i + 900) * h; g.strokeStyle = T[i % 4]; g.globalAlpha = 0.6; g.lineWidth = 0.0022; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 0.003, y + 0.01, x + (chance(i + 70) - 0.5) * 0.014, y + 0.02); g.stroke(); }
  g.restore(); g.globalAlpha = 1; g.strokeStyle = '#3a2e24'; g.lineWidth = 0.0024; for (let i = 0; i < 46; i++) { const a = P0[9 + (i % 9)], b = P0[10 + (i % 9)], t = chance(i * 5), x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t; g.beginPath(); g.moveTo(x, y - 0.004); g.lineTo(x + (chance(i) - 0.5) * 0.008, Math.min(h, y + 0.004 + chance(i + 9) * 0.007)); g.stroke(); }
}
/** The fireplace of the 1890 sketch: an arched opening, panelled spandrels, a shelf, a pipe rack. */
function hearth(kit) {
  const X = 3.345, y0 = 3.25, y1 = 4.74, w = y1 - y0, c = w / 2, R = wall(kit, [X, y1], [X, y0]), N = wall(kit, [X, y0], [SP, y0]); // R faces the room
  const shelf = 1.4, r = 0.32, yc = 0.66, hole = { s: c, w: 2 * r, y: 0.02, h: yc + r - 0.02, head: 'round', reveal: 0.3, jamb: P.soot, sash: { type: 'none' } };
  R.skin({ y0: 0, y1: shelf }, P.wood, [hole]); R.rect(0, w, shelf, CEIL, 0, P.breast); N.rect(0, SP - X, 0, CEIL, 0, P.breast); R.rect(c - r - 0.05, c + r + 0.05, 0, 1.03, -0.3, P.soot);
  // the breast's two edges, boarded
  for (const [a, b] of [[-0.012, 0.03], [w - 0.03, w + 0.012]]) R.box(a, b, shelf, CEIL, 0, 0.018, P.board); N.box(-0.018, 0.03, shelf, CEIL, 0, 0.012, P.board);
  // the arch: three deep rolls stepping in to the fire
  const n = kit.light ? 8 : 24, at = (q, rad) => [c + Math.cos(q) * rad, yc + Math.sin(q) * rad], A = (i) => Math.PI * i / n;
  const roll = [[r, -0.06], [r, 0.03], [r + 0.02, 0.055], [r + 0.045, 0.05], [r + 0.05, 0.03], [r + 0.075, 0.045], [r + 0.11, 0.09], [r + 0.14, 0.085], [r + 0.15, 0.04], [r + 0.17, 0.035], [r + 0.175, 0]];
  for (let k = 0; k < roll.length - 1; k++) {
    const [ra, za] = roll[k], [rb, zb] = roll[k + 1], m = k === 3 || k === 4 || k === 8 ? P.oakDark : P.wood;
    for (let i = 0; i < n; i++) { const a = A(i), b = A(i + 1); R.poly([[...at(a, ra), za], [...at(a, rb), zb], [...at(b, rb), zb], [...at(b, ra), za]], m); }
    for (const q of [-1, 1]) { const l = c + q * ra, e = c + q * rb; R.poly(q > 0 ? [[l, 0.12, za], [e, 0.12, zb], [e, yc, zb], [l, yc, za]] : [[e, 0.12, zb], [l, 0.12, za], [l, yc, za], [e, yc, zb]], m); }
  }
  for (const q of [-1, 1]) R.box(c + q * (r + 0.085) - 0.1, c + q * (r + 0.085) + 0.1, 0, 0.12, 0, 0.11, P.wood);
  // outer posts, frieze rail, shelf
  for (const [a, b] of [[0, 0.13], [w - 0.13, w]]) { R.box(a, b, 0, shelf - 0.14, 0, 0.05, P.wood); kit.fine(() => { R.rect(a + 0.03, b - 0.03, 0.2, shelf - 0.22, 0.0515, P.oakDark); R.rect(a + 0.04, b - 0.034, 0.21, shelf - 0.235, 0.053, P.wood); }); }
  R.box(0.02, w - 0.02, shelf - 0.16, shelf - 0.1, 0, 0.04, P.oakDark); R.moulding(-0.06, w + 0.06, [[shelf - 0.11, 0.04], [shelf - 0.1, 0.07], [shelf - 0.075, 0.1], [shelf - 0.06, 0.15], [shelf - 0.045, 0.19], [shelf - 0.005, 0.2], [shelf, 0.19], [shelf, 0]], P.wood);
  // spandrel panels, their inner side following the arch, in a raised frame
  const pane = (q, rad, top, out, key) => { const e = [], y = (v) => Math.sqrt(Math.max(0, rad * rad - v * v)); for (let i = 0; i <= (kit.light ? 4 : 12); i++) { const v = key + (Math.min(out, rad * 0.985) - key) * i / (kit.light ? 4 : 12); e.push([c + q * v, Math.min(top - 0.01, yc + y(v))]); } return [[c + q * key, top], ...e, [c + q * out, yc + y(Math.min(out, rad * 0.985))], [c + q * out, top]].filter((p, i, a) => !i || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 0.004); };
  for (const q of [-1, 1]) {
    const o = pane(q, r + 0.19, shelf - 0.175, 0.6, 0.1), i2 = pane(q, r + 0.235, shelf - 0.215, 0.555, 0.15);
    R.face(o, 0.012, P.board); R.face(i2, 0.014, P.strap);
    kit.fine(() => { for (const [ring, rad, z] of [[o, 0.011, 0.014], [i2, 0.008, 0.016]]) ring.forEach((p, i) => { const b = ring[(i + 1) % ring.length]; kit.bar(R.point(p[0], p[1], z), R.point(b[0], b[1], z), rad, P.wood, 8); }); });
  }
  // the key block, bevelled
  R.moulding(c - 0.075, c + 0.075, [[yc + r - 0.02, 0], [yc + r, 0.1], [shelf - 0.2, 0.13], [shelf - 0.17, 0.05], [shelf - 0.17, 0]], P.wood); kit.fine(() => R.poly([[c - 0.045, yc + r + 0.05, 0.1055], [c + 0.045, yc + r + 0.05, 0.1055], [c + 0.045, shelf - 0.23, 0.128], [c - 0.045, shelf - 0.23, 0.128]], P.oakDark));
  R.box(c - 0.62, c + 0.62, 0, 0.04, 0, 0.42, P.stone);
  // a dark board over the shelf, and on it two crowded rows of long clay pipes, hung by the bowl
  R.box(0.045, w - 0.1, shelf, 2.28, 0, 0.02, P.board); R.moulding(0.03, w - 0.085, [[2.28, 0], [2.28, 0.035], [2.31, 0.04], [2.32, 0]], P.wood);
  for (const [y, z] of [[1.93, 0.05], [1.77, 0.085]]) R.box(0.1, w - 0.15, y - 0.018, y, 0, z, P.oakDark);
  const N1 = 14, step = (w - 0.34) / (N1 - 1);
  for (const [y, z, off, foot] of [[1.93, 0.05, 0, 1.47], [1.77, 0.085, 0.5, 1.41]]) for (let i = 0; i < N1 - (off ? 1 : 0); i++) {
    const s = 0.14 + (i + off) * step, k = (i * 7) % 5, lean = (k - 2) * 0.006, end = foot + (k % 3) * 0.022, p = (ds, h, dz) => R.point(s + ds, h, dz);
    if (kit.light) { if (i % 2) continue; kit.bar(p(0, y + 0.03, z + 0.01), p(lean, end, z), 0.011, P.clay, 4); continue; }
    spun(kit, p(0.002, y + 0.012, z + 0.012), p(lean, end, z - 0.01), [[0, 0.0078], [0.5, 0.006], [1, 0.0045], [1, 0]], i % 3 ? P.clay : P.clay2, 8);
    spun(kit, p(0.002, y + 0.006, z + 0.012), p(0.03, y + 0.07, z + 0.02), [[0, 0], [0.02, 0.01], [0.3, 0.0165], [0.7, 0.0165], [1, 0.0135], [1, 0.0105], [0.7, 0.011], [0.7, 0]], i % 3 ? P.clay : P.clay2, 10);
  }
}
/** A plank table with a dark top, a bright edge and a pale apron, on tapered legs. */
function board(kit, [x0, x1, y0, y1], legs) {
  const r = (k) => [[x0 + k, y0 + k], [x1 - k, y0 + k], [x1 - k, y1 - k], [x0 + k, y1 - k]];
  kit.prism(r(0), TABLE - 0.032, TABLE - 0.004, P.edge, { top: P.edge, bottom: P.edge }); kit.flat(r(0.018), TABLE, P.cloth); kit.prism(r(0.05), TABLE - 0.155, TABLE - 0.032, P.apron);
  for (const [x, y] of legs) kit.lathe(x, y, [[0.014, 0], [0.034, TABLE - 0.155]], P.apron, 4, 0.5);
}
function stein(kit, x, y, a) {
  const z = TABLE; kit.lathe(x, y, [[0, z], [0.056, z], [0.056, z + 0.012], [0.051, z + 0.02], [0.048, z + 0.145], [0.051, z + 0.155], [0.044, z + 0.155], [0.043, z + 0.1], [0, z + 0.1]], P.stein, kit.light ? 7 : 14);
  if (kit.light) return; const q = (r, h) => [x + r * Math.cos(a), y + r * Math.sin(a), z + h], h = [q(0.048, 0.125), q(0.085, 0.12), q(0.092, 0.08), q(0.08, 0.045), q(0.05, 0.035)];
  tube(kit, h, 0.0075, P.stein, 8);
}
/** A bow-back armchair, its back toward -y before turning. */
function chair(kit, x, y, deg, k0 = 1, arms = true) {
  kit.at(x, y, deg, () => {
    const m = P.chair, n = kit.light ? 6 : 12, seat = 0.45, top = 0.98;
    kit.prism(Array.from({ length: n }, (_, i) => { const a = 2 * Math.PI * i / n; const q = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.55); return [0.22 * k0 * q(Math.cos(a)) * (1 + 0.08 * Math.sin(a)), 0.21 * q(Math.sin(a))]; }), seat - 0.04, seat, m, { top: P.worn });
    // the bow stands on the back of the seat and swells above it; its crown leans back
    const at = (a) => { const c = Math.cos(a), h = Math.pow(Math.sin(a), 0.62); return [k0 * c * (0.172 + 0.09 * Math.sin(a)) * (1 + 0.1 * Math.sin(2 * a) ** 2), -0.165 - 0.085 * h, seat - 0.01 + (top - seat + 0.01) * h]; };
    tube(kit, Array.from({ length: n + 5 }, (_, i) => at(Math.PI * i / (n + 4))), 0.0115, m);
    const onBow = (q) => { let b = at(0); for (let i = 1; i < 120; i++) { const p = at(Math.PI * i / 120); if (Math.abs(p[0] - q) < Math.abs(b[0] - q) && p[2] > seat + 0.2) b = p; } return b; };
    for (const q of kit.light ? [] : [-0.15, -0.09, -0.03, 0.03, 0.09, 0.15]) kit.bar([q * 0.82 * k0, -0.165, seat], onBow(q * k0), 0.0058, m, 5);
    if (arms) for (const v of [-1, 1]) { // a thin arm from the bow forward to its post, its end rounded
      let e = at(0); for (let i = 1; i < 60; i++) { const p = at(Math.PI / 2 * i / 60); if (p[2] < 0.685) e = p; }
      const A = [[v * e[0], e[1], e[2]], [v * k0 * 0.238, -0.07, 0.68], [v * k0 * 0.238, 0.06, 0.675], [v * k0 * 0.225, 0.135, 0.668]];
      tube(kit, A, 0.0115, m, 6); spun(kit, A[2], A[3], [[0, 0.0115], [0.6, 0.0165], [0.95, 0.014], [1, 0]], m);
      spun(kit, [v * k0 * 0.185, 0.09, seat - 0.005], [v * k0 * 0.236, 0.08, 0.675], [[0, 0.008], [0.4, 0.012], [0.7, 0.008], [1, 0.009]], m);
    }
    const ft = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [[a * 0.13, b * 0.12, seat - 0.03], [a * 0.215, b * 0.2, 0]]), mid = (l, t) => l[0].map((v, i) => v + (l[1][i] - v) * t);
    for (const [a, b] of ft) spun(kit, a, b, kit.light ? [[0, 0.015], [1, 0.015]] : [[0, 0.013], [0.2, 0.02], [0.36, 0.015], [0.39, 0.02], [0.42, 0.015], [0.6, 0.021], [0.86, 0.013], [0.89, 0.017], [0.92, 0.012], [1, 0.011]], m);
    for (let i = 0; i < 4; i++) for (const t of i % 2 ? [0.55] : [0.45, 0.72]) kit.bar(mid(ft[i], t), mid(ft[(i + 1) % 4], t), 0.009, m, 4);
  });
}
/** The slim armless chair in the middle of the photograph: a tall narrow bow on a square seat, upright legs. */
function bowchair(kit, x, y, deg) {
  kit.at(x, y, deg, () => {
    const m = P.chair, n = kit.light ? 8 : 20, H = 0.45, top = 0.99, w = 0.212, sq = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
    kit.box(0, 0, 0.42, 0.41, H - 0.035, H, m, { top: P.worn });
    const at = (a) => [w * sq(Math.cos(a), 0.55) * (0.9 + 0.1 * Math.sin(a)), -0.17 - 0.07 * Math.sin(a), H + (top - H) * Math.pow(Math.sin(a), 0.68)];
    tube(kit, Array.from({ length: n + 1 }, (_, i) => at(Math.PI * i / n)), 0.0105, m);
    if (!kit.light) for (const q of [-0.125, -0.075, -0.025, 0.025, 0.075, 0.125]) { const b = at(Math.acos(Math.abs(q / w) ** 1.82 * Math.sign(q))); kit.bar([q * 0.95, -0.17, H], [q, b[1], b[2]], 0.0055, m, 5); }
    for (const a of [-1, 1]) for (const b of [-1, 1]) kit.bar([a * 0.185, b * 0.175, H - 0.03], [a * 0.19, b * 0.18, 0], 0.0145, m, kit.light ? 4 : 8);
    for (const h of [0.15, 0.28]) for (const k of [-1, 1]) { kit.bar([-0.187, k * 0.178, h], [0.187, k * 0.178, h], 0.0085, m, 5); kit.bar([k * 0.187, -0.178, h + 0.03], [k * 0.187, 0.178, h + 0.03], 0.0085, m, 5); }
  });
}
function stool(kit, x, y) {
  const m = P.chair; kit.box(x, y, 0.38, 0.34, 0.41, 0.45, m, { top: P.worn });
  for (const a of [-1, 1]) for (const b of [-1, 1]) kit.bar([x + a * 0.15, y + b * 0.13, 0.42], [x + a * 0.18, y + b * 0.16, 0], 0.017, m, 5);
  for (const b of [-1, 1]) for (const h of [0.14, 0.27]) kit.bar([x - 0.17, y + b * 0.15, h], [x + 0.17, y + b * 0.15, h], 0.01, m, 4);
}

/* ---- the passage and the back room with the coffin table ---- */
function ante(kit) {
  const x0 = E0 + 0.12, y1 = EY - 0.12, N = wall(kit, [x0, 0.04], [x0, y1]), E = wall(kit, [x0, y1], [SP, y1]), S = wall(kit, [SP, y1], [SP, 0.04]), O = wall(kit, [SP, 0.04], [x0, 0.04]), YL = [P.page, P.page2, P.rule];
  N.rect(0, N.length, 0, CEIL, 0, P.page2); O.rect(0, O.length, 0, CEIL, 0, P.page2); pages(kit, O, 0, O.length, 0.2, 3.4, [], YL);
  E.skin({ y0: 0, y1: CEIL }, P.page2, [{ s: 2.25 - x0, w: 0.95, y: 0, h: 2.4, reveal: 0.01, sash: { type: 'none' } }]);
  const way = { s: y1 - 1.3, w: 1.3, y: 0, h: 2.4, reveal: 0.12, sash: { type: 'none' }, jamb: P.trim }; S.skin({ y0: 0, y1: CEIL }, P.page2, [way]); cased(kit, S, way.s - 0.65, way.s + 0.65, 0, 2.4, 0.13);
  const r = [[x0 - 0.01, 0.04], [SP + 0.12, 0.04], [SP + 0.12, y1], [x0 - 0.01, y1]]; kit.flat(r, 0, P.floor); kit.flat([[1.775, y1], [2.725, y1], [2.725, EY], [1.775, EY]], 0.003, P.floor); kit.flat(r, CEIL, P.ceil, { down: true });
}
function rear(kit) {
  const x0 = SP + 0.12, N = wall(kit, [x0, 0.04], [x0, D]), E = wall(kit, [x0, D], [XR, D]), S = wall(kit, [XR, D], [XR, 0.04]), O = wall(kit, [XR, 0.04], [x0, 0.04]);
  const way = { s: 1.3 - 0.04, w: 1.3, y: 0, h: 2.4, reveal: 0.01, sash: { type: 'none' } };
  // openings of the south wall sit where the outside ones are: u = Y - 5.105
  const sw = [{ s: D - (1.3 - W + 5.105), w: 0.95, y: 0.9, h: 1.9, head: 'seg', rise: 0.12, reveal: 0.17, sash: { type: 'none' }, jamb: P.trim }];
  N.skin({ y0: 0, y1: CEIL }, P.shingle2, [way]); cased(kit, N, way.s - 0.65, way.s + 0.65, 0, 2.4, 0.13); S.skin({ y0: 0, y1: CEIL }, P.shingle2, sw); E.rect(0, E.length, 0, CEIL, 0, P.shingle2); O.rect(0, O.length, 0, CEIL, 0, P.shingle2);
  kit.fine(() => { for (const [R, gaps] of [[N, [[way.s - 0.8, way.s + 0.8, 0, 2.62]]], [E, []], [S, [[sw[0].s - 0.5, sw[0].s + 0.5, 0.85, 2.85]]], [O, []]]) for (let y = 0.2, j = 0; y < 3.4; y += 0.2, j++) {
    let runs = [[0, R.length]]; for (const [a, b, c, d] of gaps) if (y + 0.2 > c && y < d) runs = runs.flatMap(([p, q]) => [[p, Math.min(q, a)], [Math.max(p, b), q]]).filter(([p, q]) => q - p > 0.05);
    for (const [p, q] of runs) { R.poly([[p, y, 0.026], [q, y, 0.026], [q, y + 0.2, 0.006], [p, y + 0.2, 0.006]], j % 2 ? P.shingle : P.shingle2); R.poly([[p, y, 0.006], [q, y, 0.006], [q, y, 0.026], [p, y, 0.026]], P.dark); for (let s = p + 0.09 + (j % 3) * 0.05; s < q - 0.02; s += 0.15) R.rect(s, s + 0.006, y + 0.005, y + 0.12, 0.027, P.dark); }
  } });
  const r = [[x0, 0.04], [XR, 0.04], [XR, D], [x0, D]]; kit.flat(r, 0, P.floor); kit.flat(r, CEIL, P.ceil, { down: true });
  // the coffin table: shouldered plan, a lid with brass nails, handles down the sides
  const cx = 6.6, cy = 2.7, plan = (k, L = 1.3) => [[-L - k, -0.27 - k], [0.55, -0.48 - k], [L + k, -0.3 - k], [L + k, 0.3 + k], [0.55, 0.48 + k], [-L - k, 0.27 + k]].map(([a, b]) => [cx + a, cy + b]);
  kit.prism(plan(-0.03), 0.42, 0.68, P.oakDark); kit.prism(plan(0.03), 0.68, 0.72, P.wood); kit.prism(plan(-0.02), 0.72, 0.76, P.oakDark);
  for (const [a, b] of [[-1.0, -0.2], [-1.0, 0.2], [1.0, -0.25], [1.0, 0.25]]) kit.lathe(cx + a, cy + b, [[0.045, 0], [0.03, 0.05], [0.035, 0.42]], P.oakDark, 6);
  kit.fine(() => { const g = plan(-0.06); for (let i = 0; i < 6; i++) { const a = g[i], b = g[(i + 1) % 6], n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.13); for (let k = 0; k < n; k++) kit.lathe(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, [[0.019, 0.76], [0.012, 0.77], [0, 0.773]], P.brass, 7); }
    for (const k of [-1, 1]) for (const t of [-0.85, -0.1, 0.9]) { const y = (q) => cy + k * (q < 0.55 ? 0.27 + (q + 1.3) * 0.21 / 1.85 : 0.48 - (q - 0.55) * 0.24), h = (q, d, z) => [cx + t + q, y(t + q) + k * d, z]; kit.bar(h(-0.1, 0, 0.6), h(-0.08, 0.05, 0.55), 0.008, P.brass, 5); kit.bar(h(-0.08, 0.05, 0.55), h(0.08, 0.05, 0.55), 0.011, P.brass, 6); kit.bar(h(0.08, 0.05, 0.55), h(0.1, 0, 0.6), 0.008, P.brass, 5); } });
  for (const [x, y, a] of [[5.6, 1.85, 180], [6.6, 1.7, 175], [7.5, 1.8, 190], [5.7, 3.55, 0], [6.7, 3.7, 6], [7.6, 3.6, -8]]) chair(kit, x, y, a + 180);
  for (const [x, y, a] of [[6.1, 2.55, 1], [6.9, 2.9, 4], [7.4, 2.6, 2]]) stein(kit, x, y, a);
  lamp(kit, cx, cy, 3);
}
