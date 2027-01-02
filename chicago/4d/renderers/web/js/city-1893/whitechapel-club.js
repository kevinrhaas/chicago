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
const DOOR = { s: 1.02, w: 1.12 }, D = 4.8, NP = -2.33, SP = 3.7, E0 = 1.6, EY = 2.86, XF = -6.04, XR = 9.875, TABLE = 0.76;
const P = {
  brick: mat('#8f6b5a', FAMILY.brick), side: mat('#8d7867', FAMILY.brick), stone: mat('#8d8475', FAMILY.carved), soot: mat('#3d3531', FAMILY.brick),
  oak: mat('#5f4128', FAMILY.signpaint), oakDark: mat('#4b3a2b', FAMILY.signpaint), iron: mat('#232325', FAMILY.iron), frame: mat('#3f382f', FAMILY.signpaint),
  paper: mat('#9c8d68', FAMILY.cloth), fleck: mat('#afa07a', FAMILY.cloth), page: mat('#ab9866', FAMILY.cloth), page2: mat('#9c895a', FAMILY.cloth), rule: mat('#7f6f49', FAMILY.cloth),
  bronze: mat('#7e6444', FAMILY.cloth), bronze2: mat('#6e573b', FAMILY.cloth), bronzeRule: mat('#9d8157', FAMILY.cloth),
  trim: mat('#a8946a', FAMILY.carved), groove: mat('#6b5a3b', FAMILY.carved), dark: mat('#1c1815', FAMILY.signpaint), night: mat('#29231d', FAMILY.cloth),
  floor: mat('#7c6a53', FAMILY.wood), ceil: mat('#b8a984', FAMILY.carved), red: mat('#7a2420', FAMILY.signpaint), black: mat('#201c1a', FAMILY.signpaint), shingle: mat('#4a3424', FAMILY.wood), shingle2: mat('#3c2a1d', FAMILY.wood),
  cloth: mat('#35291f', FAMILY.signpaint), apron: mat('#a58a5d', FAMILY.signpaint), edge: mat('#c9b184', FAMILY.signpaint), chair: mat('#2e1f16', FAMILY.signpaint), stein: mat('#cfc8b8', FAMILY.carved), card: mat('#d8d0ba', FAMILY.cloth), ink: mat('#6b6354', FAMILY.cloth),
  brass: mat('#b08a3e', FAMILY.iron), steel: mat('#6f6e6b', FAMILY.iron), bottle: mat('#1d2a20', FAMILY.signpaint), globe: mat('#e2dcc8', FAMILY.signpaint), brickIn: mat('#846253', FAMILY.brick), wood: mat('#6d543d', FAMILY.signpaint),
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
/** The diaper paper of the photograph: short strokes that turn cell by cell. */
function diaper(kit, R, s0, s1, y0, y1, holes) {
  const g = 0.058;
  for (let i = 0, s = s0; s < s1 - 0.02; s += g, i++) for (let j = 0, y = y0; y < y1 - 0.02; y += g, j++) {
    const cs = s + g / 2, cy = y + g / 2; if (holes.some((h) => cs > h[0] - 0.03 && cs < h[1] + 0.03 && cy > h[2] - 0.03 && cy < h[3] + 0.03)) continue;
    const q = (i + j) % 2 ? 1 : -1, a = 0.025, b = 0.0085, x0 = Math.max(s0, cs - a), x1 = Math.min(s1, cs + a), ya = cy - q * a, yb = cy + q * a;
    R.poly([[x0, ya - b, 0.003], [x1, yb - b, 0.003], [x1, yb + b, 0.003], [x0, ya + b, 0.003]], P.fleck);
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
function reeds(kit, R, s0, s1, y0, y1, z = 0) {
  R.box(s0, s1, y0, y1, z, z + 0.022, P.trim); if (kit.light) return;
  const w = s1 - s0, n = 4, p = (w - 0.03) / n;
  for (let i = 0; i < n; i++) { const a = s0 + 0.015 + i * p; R.box(a + 0.007, a + p - 0.007, y0, y1, z + 0.022, z + 0.04, P.trim); R.rect(a - 0.006, a + 0.006, y0, y1, z + 0.0235, P.groove); }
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
  const way = { s: D - 4.27, w: 0.82, y: 0, h: 2.45, reveal: 0.12, sash: { type: 'none' }, jamb: P.trim };
  S.skin({ y0: 0, y1: CEIL }, P.bronze2, [way]); cased(kit, S, way.s - 0.41, way.s + 0.41, 0, 2.45, 0.1);
  // round the street door, seen from inside
  const c = D + 0.345 - 0.345 - (DOOR.s - WALL), hw = DOOR.w / 2; // the door's centre in Y, from the east inner face
  N.skin({ y0: 0, y1: CEIL }, P.bronze2, [{ s: c - Y0, w: DOOR.w, y: 0, h: 3.05, head: 'seg', rise: 0.17, reveal: 0.02, sash: { type: 'none' } }]);
  for (const [R, p, q] of [[E, 0, L], [Wt, 0, door.s - 0.61], [Wt, door.s + 0.61, L]]) R.moulding(p, q, [[0.85, 0], [0.86, 0.03], [0.93, 0.04], [0.95, 0]], P.trim);
  for (const R of [E, Wt]) { R.moulding(0, L, [[3.35, 0], [3.37, 0.05], [3.44, 0.1], [CEIL, 0.12]], P.trim); }
  kit.flat([[x0, Y0], [x1, Y0], [x1, D], [x0, D]], 0, P.floor); kit.flat([[x0 - 0.33, c - hw], [x0, c - hw], [x0, c + hw], [x0 - 0.33, c + hw]], 0.004, P.stone);
  kit.flat([[x0, Y0], [x1, Y0], [x1, D], [x0, D]], CEIL, P.ceil, { down: true });
  kit.flat([[x1, 3.86], [NP, 3.86], [NP, 4.68], [x1, 4.68]], 0.004, P.wood);
  // the sitting-room door stands open against the east wall
  const Lf = kit.wall([[x1 - 0.86, D - 0.06], [x1 - 0.04, D - 0.06]]); Lf.box(0, 0.82, 0.01, 2.42, 0, 0.04, P.dark);
  for (const [a, b, y0, y1] of [[0.1, 0.37, 0.2, 1.0], [0.45, 0.72, 0.2, 1.0], [0.1, 0.37, 1.15, 2.3], [0.45, 0.72, 1.15, 2.3]]) { Lf.box(a, b, y0, y1, 0.04, 0.052, P.oakDark); kit.fine(() => Lf.box(a + 0.05, b - 0.05, y0 + 0.05, y1 - 0.05, 0.052, 0.06, P.chair)); }
  Lf.box(0.06, 0.085, 1.72, 2.1, 0.06, 0.075, P.card); // a long clay pipe hung on the leaf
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
const bottle = (kit, x, y, z, m, k = 1) => kit.lathe(x, y, [[0, z], [0.036 * k, z], [0.037 * k, z + 0.16 * k], [0.014 * k, z + 0.22 * k], [0.013 * k, z + 0.29 * k], [0, z + 0.29 * k]], m, 8);

/* ---- the clubroom of the photograph ---- */
const W1 = [-2.132, -0.979], W2 = [0.166, 1.284], SILL = 1.02, HEAD = 2.95, CAS = 0.17, RV = 0.295;
function sitting(kit) {
  const Wd = wall(kit, [NP, D], [SP, D]), No = wall(kit, [NP, 0.04], [NP, D]), So = wall(kit, [SP, D], [SP, EY]), En = wall(kit, [SP, EY], [E0, EY]), Ec = wall(kit, [E0, EY], [E0, 0.04]), We = wall(kit, [E0, 0.04], [NP, 0.04]);
  const s = (x) => x - NP, YL = [P.page, P.page2, P.rule];
  // east wall: two deep windows, shuttered, in reeded casings
  const win = [W1, W2].map(([a, b]) => ({ s: s((a + b) / 2), w: b - a, y: SILL, h: HEAD - SILL, reveal: RV, sash: { type: 'none' }, jamb: P.paper }));
  Wd.skin({ y0: 0, y1: CEIL }, P.paper, win);
  kit.fine(() => diaper(kit, Wd, 0, Wd.length, 0.2, CEIL - 0.1, [W1, W2].map(([a, b]) => [s(a) - CAS, s(b) + CAS, SILL - 0.19, HEAD + 0.22])));
  for (const [a, b] of [W1, W2]) { cased(kit, Wd, s(a), s(b), SILL, HEAD, CAS); Wd.moulding(s(a) - CAS - 0.02, s(b) + CAS + 0.02, [[SILL - 0.175, 0], [SILL - 0.17, 0.02], [SILL - 0.13, 0.025], [SILL - 0.125, 0.012], [SILL - 0.06, 0.012], [SILL - 0.05, 0.03], [SILL - 0.03, 0.05], [SILL, 0.055], [SILL, -RV]], P.trim); }
  shutters(kit, Wd, s(W1[0]), s(W1[1])); darkWindow(kit, Wd, s(W2[0]), s(W2[1]));
  skirt(Wd, 0, Wd.length);
  // the partition to the hall, its door hard against the corner
  const way = { s: 4.27 - 0.04, w: 0.82, y: 0, h: 2.45, reveal: 0.01, sash: { type: 'none' } };
  No.skin({ y0: 0, y1: CEIL }, P.page2, [way]); pages(kit, No, 0, 3.5, 0.2, 3.4, [], YL); reeds(kit, No, way.s - 0.41 - 0.2, way.s - 0.41, 0, 2.45); reeds(kit, No, way.s + 0.41, 4.76, 0, 2.45); No.box(way.s - 0.63, 4.76, 2.45, 2.66, 0, 0.06, P.trim); skirt(No, 0, way.s - 0.61);
  We.rect(0, We.length, 0, CEIL, 0, P.page2); pages(kit, We, 0, We.length, 0.2, 3.4, [], YL); skirt(We, 0, We.length);
  Ec.rect(0, Ec.length, 0, CEIL, 0, P.page2); pages(kit, Ec, 0, Ec.length, 0.2, 3.4, [], YL); skirt(Ec, 0, Ec.length);
  // the south end: chimney breast, and the cased way to the back room
  const open = { s: SP - 2.25, w: 0.95, y: 0, h: 2.4, reveal: 0.12, sash: { type: 'none' }, jamb: P.trim };
  So.rect(0, So.length, 0, CEIL, 0, P.page2); En.skin({ y0: 0, y1: CEIL }, P.page2, [open]); cased(kit, En, open.s - 0.475, open.s + 0.475, 0, 2.4, 0.13); pages(kit, En, 0, 0.8, 0.2, 3.4, [], YL);
  hearth(kit); trophies(kit, Wd, s);
  const L = [[NP, 0.04], [E0, 0.04], [E0, EY], [SP, EY], [SP, D], [NP, D]];
  kit.flat(L, 0, P.floor); kit.flat(L, CEIL, P.ceil, { down: true }); kit.fine(() => { for (let y = 0.17; y < D; y += 0.135) kit.flat([[NP, y], [y < EY ? E0 : SP, y], [y < EY ? E0 : SP, y + 0.006], [NP, y + 0.006]], 0.002, P.wood); });
  // the two long tables that make the L
  const A = [-1.335, -0.461, 1.41, 3.366], B = [-1.335, 2.843, 3.37, 4.1];
  board(kit, A, [[-1.24, 1.5], [-0.55, 1.5], [-1.24, 3.2], [-0.55, 3.2]]); board(kit, B, [[-1.24, 3.95], [0.3, 3.5], [0.3, 3.97], [1.55, 3.5], [1.55, 3.97], [2.74, 3.5], [2.74, 3.97]]);
  for (const [x, y, a] of [[-1.207, 2.6, 2.9], [-0.363, 4.0, 0], [0.128, 3.84, 3.1], [1.004, 3.57, 0]]) stein(kit, x, y, a);
  kit.fine(() => {
    kit.lathe(-0.904, 2.348, [[0, 0.76], [0.033, 0.76], [0.041, 0.85], [0.036, 0.85], [0.03, 0.77]], P.stein, 10); // a glass
    kit.box(-0.8, 2.47, 0.15, 0.1, 0.76, 0.85, P.chair); for (const [dx, dy] of [[-0.045, 0.01], [-0.02, -0.02], [0.03, 0.015]]) kit.bar([-0.8 + dx, 2.47 + dy, 0.84], [-0.8 + dx, 2.47 + dy, 0.925], 0.008, P.card, 5); // matches
    kit.box(-0.38, 3.86, 0.24, 0.17, 0.762, 0.768, P.card, { deg: 12 }); kit.box(0.27, 4.0, 0.16, 0.2, 0.762, 0.768, P.card, { deg: -20 });
    for (const [a, b] of [[[-0.77, 1.49], [-0.5, 1.72]], [[-0.55, 1.41], [-0.717, 1.83]]]) { const q = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0.79]; kit.bar(q(0), q(0.38), 0.019, P.stein, 8); kit.bar(q(0.38), q(0.41), 0.034, P.brass, 8); kit.bar(q(0.41), q(1), 0.008, P.steel, 4); }
  });
  chair(kit, -0.13, 2.72, 30, 1.22); chair(kit, 0.625, 3.06, 0); stool(kit, 1.2, 3.13);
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
  const hang = (pts, r, m, z = 0.02) => { for (let i = 0; i < pts.length - 1; i++) kit.bar(R.point(s(pts[i][0]), pts[i][1], z), R.point(s(pts[i + 1][0]), pts[i + 1][1], z), r, m, 5); };
  const sheet = (x0, x1, y0, y1, m = P.card, z = 0.008) => R.rect(s(x0), s(x1), y0, y1, z, m);
  hang([[1.43, 1.81], [1.62, 1.745], [1.9, 1.625], [2.315, 1.43]], 0.017, P.chair, 0.04);
  sheet(-0.577, -0.252, 1.573, 1.84); sheet(-0.813, -0.537, 1.072, 1.43); sheet(-0.511, -0.318, 1.108, 1.35); sheet(1.524, 1.78, 1.525, 1.645); sheet(1.86, 2.048, 1.095, 1.36);
  if (kit.light) return;
  for (const x of [-0.682, -0.138]) { const [e, n] = R.point(s(x), 0, 0.045); bottle(kit, e, n, 1.58, P.bottle, 0.95); }
  // the bill under the pelt: a line of letters, a stamp, writing
  for (let i = 0; i < 6; i++) { const y = 1.79 - i * 0.033; for (let k = 0; k < 6 - (i % 2); k++) sheet(-0.555 + k * 0.05 + (i % 3) * 0.008, -0.52 + k * 0.05, y - (i ? 0.01 : 0.016), y, P.ink, 0.011); }
  // a dark hide on two strings
  R.face([[-0.485, 1.84], [-0.462, 1.87], [-0.47, 1.93], [-0.49, 2.0], [-0.47, 2.06], [-0.4, 2.05], [-0.33, 2.065], [-0.27, 2.05], [-0.262, 1.96], [-0.25, 1.9], [-0.29, 1.852], [-0.34, 1.87], [-0.37, 1.84], [-0.42, 1.87]].map(([x, y]) => [s(x), y]).reverse(), 0.014, P.chair); hang([[-0.45, 2.05], [-0.4, 2.24], [-0.31, 2.05]], 0.003, P.ink);
  // dagger laid across a looped thong
  hang([[-0.585, 1.485], [-0.5, 1.475]], 0.014, P.chair); hang([[-0.5, 1.475], [-0.36, 1.45], [-0.24, 1.395]], 0.007, P.steel); hang(Array.from({ length: 13 }, (_, i) => [-0.415 + 0.095 * Math.cos(i * Math.PI / 6), 1.43 + 0.06 * Math.sin(i * Math.PI / 6)]), 0.01, P.chair, 0.028); hang([[-0.33, 1.47], [-0.3, 1.5]], 0.008, P.chair);
  // two drawings
  for (const [x, y, k] of [[-0.675, 1.25, 1], [-0.41, 1.22, 0.7]]) { hang([[x - 0.02 * k, y - 0.09 * k], [x, y], [x + 0.03 * k, y - 0.1 * k]], 0.005, P.ink, 0.008); hang([[x - 0.04 * k, y], [x, y + 0.05 * k], [x + 0.04 * k, y + 0.01 * k]], 0.005, P.ink, 0.008); }
  // the sabre's guard; two shackles; a card with a rule; a padlock and hook over a sheet; bolts
  hang([[1.45, 1.77], [1.47, 1.735], [1.54, 1.735], [1.6, 1.78]], 0.008, P.chair, 0.05);
  for (const x of [1.652, 2.172]) { hang([[x - 0.075, 1.9], [x + 0.072, 1.9], [x + 0.055, 1.83], [x + 0.015, 1.755], [x - 0.02, 1.75], [x - 0.05, 1.82], [x - 0.075, 1.9]], 0.009, P.steel); hang([[x, 1.752], [x, 1.72]], 0.016, P.chair); }
  hang([[1.545, 1.628], [1.745, 1.63]], 0.008, P.chair, 0.014); hang([[1.88, 1.6], [1.91, 1.645], [1.935, 1.63], [1.935, 1.48]], 0.007, P.chair); hang(Array.from({ length: 9 }, (_, i) => [1.95 + 0.032 * Math.cos(i * Math.PI / 4), 1.445 + 0.032 * Math.sin(i * Math.PI / 4)]), 0.01, P.chair); hang([[1.96, 1.42], [1.97, 1.37]], 0.014, P.chair);
  for (const [x, y] of [[-0.24, 1.185], [2.176, 1.195]]) { const q = R.point(s(x), y, 0), t = R.point(s(x), y, 0.05); kit.bar(q, t, 0.034, P.chair, 10); }
  hang([[1.538, 1.38], [1.538, 1.34]], 0.016, P.stein); hang([[1.538, 1.34], [1.538, 1.22]], 0.034, P.chair, 0.035); hang([[-0.757, 2.04], [-0.757, 2.6]], 0.009, P.chair); hang([[-0.679, 1.92], [-0.679, 2.04]], 0.007, P.chair);
}
/** The fireplace of the 1890 sketch: an arched opening, panelled spandrels, a shelf, a pipe rack. */
function hearth(kit) {
  const X = 3.345, y0 = 3.25, y1 = 4.74, c = (y0 + y1) / 2, w = y1 - y0, R = wall(kit, [X, y1], [X, y0]), N = wall(kit, [X, y0], [SP, y0]); // R faces the room
  const shelf = 1.4, hole = { s: w / 2, w: 0.8, y: 0.02, h: 0.92, head: 'round', reveal: 0.3, jamb: P.soot, sash: { type: 'none' } };
  R.skin({ y0: 0, y1: shelf }, P.wood, [hole]); R.rect(0, w, shelf, CEIL, 0, P.page2); N.rect(0, SP - X, 0, CEIL, 0, P.page2); R.rect(w / 2 - 0.45, w / 2 + 0.45, 0, 1, -0.3, P.soot);
  for (const k of [0, 0.16]) R.hood({ ...hole, y: 0.02 }, { m: k ? P.oakDark : P.brickIn, w: k ? 0.05 : 0.13, out: k ? 0.05 : 0.03 });
  R.box(0, 0.13, 0, shelf - 0.1, 0, 0.05, P.wood); R.box(w - 0.13, w, 0, shelf - 0.1, 0, 0.05, P.wood);
  R.box(0.02, w - 0.02, shelf - 0.16, shelf - 0.1, 0, 0.06, P.oakDark); R.moulding(-0.06, w + 0.06, [[shelf - 0.1, 0.05], [shelf - 0.06, 0.1], [shelf - 0.04, 0.19], [shelf, 0.2], [shelf, 0]], P.wood);
  kit.fine(() => { for (const k of [-1, 1]) { const m = w / 2 + k * 0.42; R.face([[m - k * 0.14, 1.2], [m + k * 0.15, 1.2], [m + k * 0.15, 0.93], [m + k * 0.05, 1.08]].sort(() => 0), 0.012, P.oakDark); } R.box(w / 2 - 0.07, w / 2 + 0.07, 0.95, 1.22, 0, 0.08, P.wood); });
  R.box(w / 2 - 0.55, w / 2 + 0.55, 0, 0.04, 0, 0.42, P.stone);
  // a rail of long clay pipes, hung by the bowl
  R.box(0.12, w - 0.1, 1.98, 2.02, 0, 0.05, P.oakDark);
  kit.fine(() => { for (let i = 0; i < 14; i++) { const q = 0.2 + i * 0.087, a = (z, y) => R.point(q, y, z); kit.bar(a(0.06, 2.06), a(0.05, 1.62 - (i % 3) * 0.03), 0.011, P.stein, 5); kit.bar(a(0.06, 2.05), a(0.115, 2.11), 0.024, P.stein, 6); } });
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
  for (let i = 0; i < 4; i++) kit.bar(h[i], h[i + 1], 0.008, P.stein, 5);
}
/** A bow-back armchair, its back toward -y before turning. */
function chair(kit, x, y, deg, k0 = 1, arms = true) {
  kit.at(x, y, deg, () => {
    const m = P.chair, n = kit.light ? 6 : 12, seat = 0.45, top = 0.98;
    kit.prism(Array.from({ length: n }, (_, i) => { const a = 2 * Math.PI * i / n; const q = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.55); return [0.22 * k0 * q(Math.cos(a)) * (1 + 0.08 * Math.sin(a)), 0.21 * q(Math.sin(a))]; }), seat - 0.04, seat, m);
    const bow = Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * i / n; return [0.245 * k0 * Math.cos(a), -0.17 - 0.1 * Math.sin(a), seat + 0.02 + (top - seat - 0.02) * Math.pow(Math.sin(a), 0.62)]; });
    for (let i = 0; i < n; i++) kit.bar(bow[i], bow[i + 1], 0.015, m, 5);
    for (const q of kit.light ? [] : [-0.15, -0.09, -0.03, 0.03, 0.09, 0.15]) { const t = Math.acos(q / 0.245 / 1.0), h = seat + 0.02 + (top - seat - 0.02) * Math.pow(Math.sin(t), 0.62); kit.bar([q * 0.85 * k0, -0.17, seat], [q * k0, -0.17 - 0.1 * Math.sin(t), h], 0.007, m, 4); }
    if (arms) for (const v of [-1, 1]) { const k = v * k0, A = [[k * 0.225, -0.23, 0.69], [k * 0.28, -0.06, 0.685], [k * 0.275, 0.13, 0.68]]; kit.bar(A[0], A[1], 0.018, m, 5); kit.bar(A[1], A[2], 0.021, m, 5); kit.bar([k * 0.2, 0.08, seat], [k * 0.262, 0.09, 0.68], 0.012, m, 5); }
    const ft = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [[a * 0.13, b * 0.12, seat - 0.03], [a * 0.215, b * 0.2, 0]]), mid = (l, t) => l[0].map((v, i) => v + (l[1][i] - v) * t);
    for (const [a, b] of ft) kit.bar(a, b, 0.017, m, 6);
    for (let i = 0; i < 4; i++) for (const t of i % 2 ? [0.55] : [0.45, 0.72]) kit.bar(mid(ft[i], t), mid(ft[(i + 1) % 4], t), 0.009, m, 4);
  });
}
function stool(kit, x, y) {
  const m = P.chair; kit.box(x, y, 0.38, 0.34, 0.41, 0.45, m);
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
