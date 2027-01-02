// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * holmes-building.js — H. H. Holmes's building, 701-703 W. 63rd Street at Wallace, Englewood.
 *
 * Frame: origin the lot corner at 63rd and Wallace, e east, n north, y from the sidewalk.
 * Every dimension comes from three photographs solved together (mean miss 0.25 % of the picture)
 * on the 1895 Sanborn outline, 45 ft by 101 ft with the upper storeys carried over the alley.
 * place.state: unset is 1 July 1893; 'aug_1895' is after the fire of August 1895, which took the
 * sheet-metal cornice and the metal of the upper bays. The two share every other line.
 * The cornice of 1893 follows the one seen on the building in the 1930s, whose foot sits
 * exactly where the brick stops in 1895 (docs/RESEARCH/worlds-fairs/1893/city/HOLMES-BUILDING-1893.md).
 */
import { mat, FAMILY as F } from '../city-kit-1893.js';
import { C, brickwork, grid, shopWindow, entry, druggist, drygoods, awning } from './holmes-parts.js';

const WEST = -13.76, ALLEY_N = -30.75, SOUTH = -35.0;
const Y = { soffit: 4.69, ledge: 5.1, sill2: 5.23, head2: 7.5, sill3: 8.57, head3: 10.73, brick: 11.5, top: 12.78 };
const ROUND = { c: -1.05, r: 1.77, windows: [-29, 11, 50.5, 85, 120.5] };   // the corner bay; degrees from east
const BAYS_63 = [[-5.42, -6.09, -7.98, -8.5], [-10.01, -10.59, -12.52, -12.98]];   // wall, front, front, wall
const BAYS_WALLACE = [[-10.8, -9.86, -7.63, -6.75], [-19.45, -18.72, -16.63, -15.98], [-29.1, -28.63, -26.71, -26.25]];
const WINDOWS_WALLACE = [-33.5, -31.4, -24.6, -20.85, -15.05, -12.65, -4.95];

export function draw(kit, place = {}) {
  const burnt = place.state === 'aug_1895';
  // the round bay in plan: one flat light to each window, the piers turned between them
  const arcPts = [], glazed = [];
  const at = (deg) => { const a = deg * Math.PI / 180; return [ROUND.c + ROUND.r * Math.cos(a), ROUND.c + ROUND.r * Math.sin(a)]; };
  const turn = (from, to, last) => { const k = Math.max(1, Math.round((to - from) / (kit.light ? 16 : 7))); for (let i = 0; i < k + (last ? 1 : 0); i++) arcPts.push(at(from + (to - from) * i / k)); };
  let from = -53.9;
  for (const d of ROUND.windows) { turn(from, d - 13); glazed.push(arcPts.length); arcPts.push(at(d - 13)); from = d + 13; }
  turn(from, 143.9, true);
  const bay63 = ([a, b, c, d]) => [[a, 0], [b, 0.58], [c, 0.58], [d, 0]];
  const bayW = ([a, b, c, d], p = 0.85) => [[0, a], [p, b], [p, c], [0, d]];
  const E = kit.wall([[0, SOUTH], [0, arcPts[0][1]]]), N = kit.wall([[arcPts.at(-1)[0], 0], [WEST, 0]]);
  const e = (v) => v - SOUTH, n = (u) => arcPts.at(-1)[0] - u;     // along each street front

  upperWalls(kit, { E, N, e, n, burnt });
  const bays = [
    ...BAYS_63.map((b, i) => ({ path: bay63(b), top: burnt ? C.sooted : C.metal, footless: burnt && i === 0 })),
    ...BAYS_WALLACE.map((b, i) => ({ path: bayW(b, [0.85, 0.8, 0.9][i]), low: i === 0, stripped: burnt && i === 1, top: burnt ? C.scorched : C.metal })),
  ];
  for (const b of bays) bay(kit, b, burnt);
  roundBay(kit, arcPts, glazed, burnt);
  // the roof line, in and out of every bay, from the alley round to the west wall
  const line = [[0, SOUTH], ...BAYS_WALLACE.flatMap((b, i) => bayW(b, [0.85, 0.8, 0.9][i])), ...arcPts, ...BAYS_63.flatMap(bay63), [WEST, 0]];
  if (burnt) skeleton(kit, { E, N, e, n, bays, arcPts }); else cornice(kit, line);
  street63(kit, N, n, burnt);
  streetWallace(kit, E, e, burnt);
  corner(kit, burnt);
  backs(kit, line, burnt);
}

/** Brick of the second and third storeys, its windows, belts and the iron lintel under it. */
function upperWalls(kit, { E, N, e, n, burnt }) {
  const wins = WINDOWS_WALLACE.flatMap((v) => [{ s: e(v), y: 5.32, h: 2.28 }, { s: e(v), y: 8.82, h: 2.07 }]);
  brickwork(kit, E, { y0: 4.75, y1: 11.5 }, C.brick, wins);
  N.skin({ y0: 5.13, y1: 11.52 }, C.brickDark);
  // pale stone belts, over the second storey and at its sills
  const belt = (W, a, b, y0, y1, out = 0.03) => W.box(a, b, y0, y1, 0, out, C.stone);
  for (const [a, b] of [[0, n(-5.42)], [n(-8.5), n(-10.01)], [n(-12.98), N.length]]) { belt(N, a, b, 7.58, 7.87); belt(N, a, b, 5.13, 5.33, 0.07); }
  belt(E, e(-6.75), e(-5.45), 7.62, 7.87); belt(E, e(-4.45), E.length, 7.62, 7.87); belt(E, e(-6.75), E.length, 5.13, 5.3, 0.07);
  // iron lintel over the shops
  N.moulding(0, N.length, [[4.36, 0], [4.36, 0.08], [4.44, 0.12], [4.48, 0.03], [4.72, 0.03], [4.75, 0.09], [5.0, 0.09], [5.04, 0.15], [5.13, 0.17], [5.13, 0]], C.ironWork);
  E.moulding(0, e(-13.05), [[4.45, 0], [4.45, 0.05], [4.72, 0.05], [4.76, 0.09], [4.78, 0]], C.iron);
}

/** A canted bay of two windows and a light in each cant, clad in pressed metal. */
function bay(kit, { path, top, low = false, stripped = false, footless = false }, burnt) {
  const W = kit.wall(path), [a, b] = [W.at[1], W.at[2]], L = W.length, y0 = low ? 2.64 : Y.soffit;
  const fw = b - a, w = Math.min(0.8, fw * 0.385), front = [a + fw * 0.262, a + fw * 0.738], cants = [a / 2, (b + L) / 2];
  const face = [[0, a], [a, b], [b, L]];
  const zone = (y, h, m) => {
    const sash = { lights: [1], frame: m };
    const ops = [...front.map((s) => ({ s, w, y, h, reveal: 0.08, jamb: m, sash })), ...cants.map((s, i) => ({ s, w: Math.min(0.81, (i ? L - b : a) * 0.68), y, h, reveal: 0.08, jamb: m, sash }))];
    return ops;
  };
  // second storey
  W.skin({ y0: Y.sill2, y1: Y.head2 }, C.metal, zone(5.34, 2.1, C.metal));
  W.moulding(0, L, [[5.1, 0], [5.12, 0.07], [5.2, 0.09], [5.26, 0.03], [5.26, 0]], C.metal);
  // the panelled foot, its stamped scroll worn to lumps in the photographs
  if (low) lowBay(kit, W, [a, b, L], front, cants, burnt);
  W.rect(0, L, low ? 4.6 : y0, 5.12, 0, C.metal);
  for (const [l, r] of face) {
    W.box(l + 0.07, r - 0.07, 4.98, 5.02, 0, 0.035, C.metalShade);
    if (!low) kit.fine(() => scrolls(kit, W, l + 0.12, r - 0.12, 4.84, C.metalShade));
  }
  if (footless) W.box(a + 0.03, b - 0.03, y0 + 0.02, 5.08, 0, 0.012, C.plank);   // the sheet was off this one in 1895
  if (low) kit.fine(() => { for (let s = 0.05; s < L - 0.05; s += 0.075) W.box(s, s + 0.04, 5.04, 5.1, 0, 0.045, C.metalShade); });
  // the grid between the storeys; the middle Wallace bay had lost its sheet by 1895
  const mid = stripped ? C.plank : C.metal;
  W.rect(0, L, Y.head2, Y.sill3, 0, mid);
  if (stripped) for (let y = 7.62; y < 8.5; y += 0.145) W.box(0, L, y, y + 0.015, 0, 0.008, C.char);
  else for (const [l, r] of face) grid(kit, W, l + 0.05, r - 0.05, 7.62, 8.38, C.metal, C.metalShade);
  W.moulding(0, L, [[7.46, 0], [7.48, 0.06], [7.55, 0.07], [7.58, 0]], stripped ? C.plank : C.metal);
  W.moulding(0, L, [[8.38, 0], [8.42, 0.05], [8.5, 0.07], [8.57, 0.12], [8.6, 0]], stripped ? C.plank : C.metal);
  // third storey
  W.skin({ y0: 8.57, y1: 10.8 }, top, zone(8.7, 2.0, top));
  const ring = path;
  kit.flat(ring, y0, C.metalShade, { down: true });
  kit.flat(ring, 12.3, kit.M.tin);
  if (burnt) return;
  // the blank frieze panel over the windows, as the 1930s photographs show it
  W.moulding(0, L, [[10.72, 0], [10.74, 0.07], [10.82, 0.08], [10.86, 0]], C.metal);
  W.rect(0, L, 10.8, 11.52, 0, C.metal);
  for (const [l, r] of face) { W.box(l + 0.08, r - 0.08, 10.96, 11.0, 0, 0.02, C.metalShade); W.box(l + 0.08, r - 0.08, 11.38, 11.42, 0, 0.02, C.metalShade); }
}
function scrolls(kit, W, a, b, y, m) {
  const k = Math.max(2, Math.round((b - a) / 0.24));
  for (let i = 0; i < k; i++) {
    const s = a + (i + 0.5) * (b - a) / k, up = i % 2 ? 1 : -1;
    W.box(s - 0.085, s + 0.03, y - 0.03 + up * 0.02, y + 0.01 + up * 0.02, 0, 0.03, m);
    W.box(s, s + 0.085, y - 0.01 - up * 0.02, y + 0.03 - up * 0.02, 0, 0.03, m);
  }
}
/** The north Wallace bay runs down past the second floor to light a room between the floors. */
function lowBay(kit, W, [a, b, L], front, cants, burnt) {
  const sash = { lights: [1], frame: C.metal };
  W.skin({ y0: 2.64, y1: 4.62 }, C.metal, [
    ...front.map((s, i) => ({ s: s + (i ? -0.1 : 0.06), w: 0.68, y: i ? 3.42 : 3.1, h: i ? 1.0 : 1.32, reveal: 0.06, jamb: C.metal, sash })),
    { s: cants[0], w: 0.86, y: 3.02, h: 1.42, reveal: 0.06, jamb: C.metal, sash }, { s: cants[1], w: 0.62, y: 3.95, h: 0.45, reveal: 0.06, jamb: C.metal, sash }]);
  W.moulding(0, L, [[2.64, 0], [2.64, 0.05], [2.78, 0.06], [2.84, 0]], C.metalShade);
  kit.fine(() => { for (let y = 2.9; y < 3.5; y += 0.13) W.box(0, L, y, y + 0.012, 0, 0.012, C.metalShade); });
}

/** The corner bay: five windows round it, a drum below, the same grid between. */
function roundBay(kit, pts, glazed, burnt) {
  const W = kit.wall(pts), L = W.length;
  const wins = glazed.map((i) => [(W.at[i] + W.at[i + 1]) / 2, W.at[i + 1] - W.at[i] - 0.03]);
  const top = burnt ? C.sooted : C.metal;
  const zone = (y, h, m) => wins.map(([s, w]) => ({ s, w, y, h, reveal: 0.08, jamb: m, sash: { lights: [1], frame: m } }));
  W.skin({ y0: 5.23, y1: 7.5 }, C.metal, zone(5.36, 2.08, C.metal));
  W.moulding(0, L, [[4.42, -0.1], [4.42, 0], [4.5, 0.06], [4.56, 0.04], [5.06, 0.04], [5.1, 0.1], [5.24, 0.13], [5.3, 0]], burnt ? C.scorched : C.metal);
  grid(kit, W, 0.02, L - 0.02, 7.62, 8.38, C.metal, C.metalShade);
  W.moulding(0, L, [[7.44, 0], [7.47, 0.06], [7.58, 0.07], [7.62, 0]], C.metal);
  W.moulding(0, L, [[8.38, 0], [8.42, 0.05], [8.52, 0.08], [8.6, 0.1], [8.62, 0]], C.metal);
  kit.fine(() => { for (let s = 0.05; s < L; s += 0.11) W.box(s, s + 0.05, 8.42, 8.52, 0.03, 0.09, C.metalShade); });
  W.skin({ y0: 8.57, y1: 10.8 }, top, zone(8.72, 1.98, top));
  for (const [s, w] of wins) for (const k of [-1, 1]) { const p = s + k * (w / 2 + 0.09); W.box(p - 0.03, p + 0.03, 5.3, 7.44, 0, 0.04, C.metal); W.box(p - 0.03, p + 0.03, 8.62, 10.7, 0, 0.04, top); }
  const disc = Array.from({ length: kit.light ? 16 : 32 }, (_, i) => [ROUND.c + ROUND.r * Math.cos(i * Math.PI / (kit.light ? 8 : 16)), ROUND.c + ROUND.r * Math.sin(i * Math.PI / (kit.light ? 8 : 16))]);
  kit.flat(disc, 4.42, C.metalShade, { down: true }); kit.flat(disc, burnt ? 10.8 : 12.3, burnt ? C.char : kit.M.tin);
  if (burnt) return;
  W.moulding(0, L, [[10.68, 0], [10.7, 0.08], [10.8, 0.1], [10.86, 0]], C.metal);
  W.rect(0, L, 10.8, 11.52, 0, C.metal);
}

/** The pressed-metal cornice: architrave, egg row, bracketed cove and crown. */
function cornice(kit, line) {
  const W = kit.wall(line), L = W.length;
  W.moulding(0, L, [[11.5, 0], [11.5, 0.05], [11.56, 0.09], [11.6, 0.05], [11.78, 0.05], [11.84, 0.1], [11.96, 0.12], [12.0, 0.16], [12.28, 0.24], [12.32, 0.42], [12.44, 0.46], [12.5, 0.42], [12.62, 0.5], [12.76, 0.58], [12.8, 0.58], [12.8, 0]], C.metal);
  kit.fine(() => {
    for (let s = 0.06; s < L; s += 0.115) W.box(s, s + 0.065, 11.83, 11.94, 0.08, 0.15, C.metal);
    const k = Math.round(L / 0.62);
    for (let i = 0; i < k; i++) { const s = (i + 0.5) * L / k; W.moulding(s - 0.07, s + 0.07, [[11.99, 0.14], [12.02, 0.22], [12.2, 0.3], [12.26, 0.4], [12.34, 0.42]], C.metalShade); }
  });
}

/** August 1895: studs and nailing strips where the metal had been, and the charred roof edge. */
function skeleton(kit, { E, N, e, n, bays, arcPts }) {
  // the gap left over the brick where the cornice stood: `back` is what stood behind it
  const gap = (W, a, b, back) => {
    if (back) W.rect(a, b, 11.5, back, -0.32, C.char);
    W.poly([[a, 11.5, 0], [b, 11.5, 0], [b, 11.5, -0.32], [a, 11.5, -0.32]], C.brickPale);
    W.box(a, b, 12.66, 12.79, -0.3, 0.06, C.char);
  };
  for (const [a, b] of [[0, e(-29.1)], [e(-26.25), e(-19.45)], [e(-15.98), e(-10.8)], [e(-6.75), E.length]]) gap(E, a, b, 12.7);
  for (const [a, b] of [[-30.6, -29.95], [-23.95, -23.5], [-13.95, -13.55]]) E.box(e(a), e(b), 11.45, 12.68, -0.3, 0, C.common);
  // on 63rd the sky showed through beside the round bay and in a slit between the other two
  gap(N, 0, n(-5.42), 0); gap(N, n(-8.5), n(-10.01), 12.32); gap(N, n(-12.98), N.length, 12.25);
  N.box(0, n(-3.62), 12.28, 12.7, -0.25, -0.02, C.char); N.box(n(-4.3), n(-5.42), 11.5, 11.9, -0.25, -0.05, C.char);
  N.box(n(-3.62), n(-4.3), 11.45, 12.68, -0.3, 0, C.common);
  for (const u of [-4.36, -5.3]) N.box(n(u) - 0.04, n(u) + 0.04, 11.5, 12.7, -0.2, -0.08, C.stud);
  const frame = (W, stations, sheet, dark = []) => {
    const L = W.length;
    W.rect(0, L, 10.8, 11.56, -0.14, C.char); W.rect(0, L, 11.56, 12.72, -0.14, sheet);
    for (const [a, b, y0, y1, m] of dark) W.rect(a, b, y0, y1, -0.125, m);
    kit.fine(() => { for (let y = 10.95; y < 12.7; y += 0.19) W.box(0, L, y, y + 0.022, -0.14, -0.12, y < 11.56 ? C.plank : C.char); });
    for (const y of [10.78, 11.5, 12.7]) W.box(0, L, y, y + 0.1, -0.1, 0.02, C.stud);
    for (const s of stations) W.box(Math.max(0, s - 0.045), Math.min(L, s + 0.045), 10.8, 12.72, -0.1, 0, C.stud);
  };
  bays.forEach(({ path }, i) => {
    const W = kit.wall(path), [a, b] = [W.at[1], W.at[2]], L = W.length, third = (b - a) / 3;
    const st = [0.04, a / 2, a, a + third, a + 2 * third, b, (b + L) / 2, L - 0.04];
    // patches: an opening burnt through at one corner of each
    const dark = [[[a + 2 * third, b, 11.95, 12.7, C.char]], [[a + third, a + 2 * third, 11.6, 12.3, C.char]], [[a + 2 * third, b, 11.3, 12.1, C.paper]], [[a, a + third, 11.6, 12.7, C.char], [a / 2, a, 12.0, 12.6, C.paper]], []][i];
    frame(W, st, i === 4 ? C.plank : C.lath, dark);
    // the southern bay kept a dark skin of roofing below its top row of openings
    if (i === 4) W.box(a - 0.02, b + 0.02, 10.8, 12.24, 0, 0.03, C.tarred);
  });
  const R = kit.wall(arcPts), L = R.length;
  frame(R, [0.05, 0.18 * L, 0.36 * L, 0.54 * L, 0.7 * L, 0.86 * L, L - 0.05], C.lath, [[0.54 * L, 0.7 * L, 11.6, 12.7, C.plank], [0.7 * L, 0.86 * L, 12.0, 12.6, C.char]]);
}

/** The corner drugstore and 703. Openings, iron posts and stone-trimmed brick piers as photographed. */
function street63(kit, N, n, burnt) {
  const post = (u) => { N.box(n(u) - 0.05, n(u) + 0.05, 0.1, 4.4, -0.12, 0.06, C.ironWork); kit.fine(() => { for (const y of [0.62, 2.0, 4.1]) N.box(n(u) - 0.08, n(u) + 0.08, y, y + 0.1, -0.1, 0.1, C.ironWork); }); };
  const pier = (a, b) => {
    N.box(n(a), n(b), 0, 4.4, -0.35, 0.02, C.brick);
    N.box(n(a) - 0.01, n(b) + 0.01, 0, 0.56, -0.3, 0.07, C.rough); N.box(n(a) - 0.01, n(b) + 0.01, 2.35, 2.55, -0.3, 0.06, C.rough); N.box(n(a) - 0.01, n(b) + 0.01, 4.14, 4.36, -0.3, 0.05, C.rough);
  };
  post(-2.36); post(-4.7); pier(-7.05, -7.62); pier(-13.2, -13.76);
  shopWindow(kit, N, n(-2.42), n(-4.62), { y0: 0.18, goods: druggist(kit) });
  shopWindow(kit, N, n(-4.8), n(-7.05), { y0: 0.18, goods: druggist(kit) });
  N.rect(n(-2.35), n(-7.05), 0, 0.2, 0.02, C.rough);
  // gilt letters on the glass
  N.sign({ text: 'E. H. ROBINSON', s: n(-3.5), y: 1.86, w: 1.86, h: 0.27, z: -0.1, color: '#e8e2d0', font: '700 Arial, Helvetica, sans-serif' });
  N.sign({ text: 'DRUGGIST', s: n(-5.9), y: 1.86, w: 1.4, h: 0.27, z: -0.1, color: '#e8e2d0', font: '700 Arial, Helvetica, sans-serif' });
  // 703: a window, a wide recessed entry, a narrow window
  shopWindow(kit, N, n(-7.66), n(-9.18), { y0: 0.1, transom: 1.68, lights: [1, 1], goods: drygoods(kit) });
  entry(kit, N, n(-9.2), n(-11.5), { top: 4.36, y: 0.22 });
  N.box(n(-9.2), n(-11.5), 0, 0.22, -0.1, 0.16, C.rough);
  shopWindow(kit, N, n(-11.52), n(-13.15), { y0: 0.1, transom: 1.68, lights: [1, 1], goods: drygoods(kit) });
  if (burnt) {
    N.sign({ lines: ['ICE CREAM', 'SODA'], s: n(-8.42), y: 0.42, w: 1.45, h: 0.36, z: 0.06, color: '#6f685c', bg: '#d8d2c2', thick: 0.05 });
    N.box(n(-12.3), n(-13.1), 0.25, 0.6, 0, 0.06, C.white);
  } else {
    for (const u of [-8.42, -12.33]) N.sign({ text: 'RESTAURANT', s: n(u), y: 1.9, w: 1.3, h: 0.2, z: -0.1, color: '#e8e2d0', font: '700 Georgia, serif' });
  }
  awning703(kit, N, n, burnt);
}
/** 703's awning stood half drawn: a shallow top, scalloped front and hanging ends. */
function awning703(kit, N, n, burnt) {
  const a = n(-7.12), b = n(-12.95), z = 1.0, k = kit.light ? 6 : 64, cloth = ['#dcd7c9', '#3f3833'].map((c) => mat(c, F.cloth));
  for (let i = 0; i < k; i++) {
    const l = a + (b - a) * i / k, r = a + (b - a) * (i + 1) / k, m = cloth[i % 2], t = (i + 0.5) / k;
    N.poly([[l, 4.1, z], [r, 4.1, z], [r, 4.34, 0.05], [l, 4.34, 0.05]], m);
    N.poly([[l, 3.82, z + 0.01], [r, 3.82, z + 0.01], [r, 4.1, z + 0.01], [l, 4.1, z + 0.01]], t < 0.17 || t > 0.66 ? cloth[0] : m);
    const sag = 0.16 * Math.abs(Math.sin(2 * Math.PI * t)) * (t > 0.06 && t < 0.72 ? 1 : 0);
    if (sag > 0.02) N.poly([[l, 3.82 - sag, z - 0.03], [r, 3.82 - sag, z - 0.03], [r, 3.84, z - 0.03], [l, 3.84, z - 0.03]], m);
  }
  N.box(a, b, 4.06, 4.12, z, z + 0.03, cloth[0]);
  for (const [s, o] of [[a, 1], [b, -1]]) {
    // the end curtains hang gathered, striped across, with a pale hem
    const w = (k) => 0.34 - 0.16 * k, rows = kit.light ? 1 : 19;
    for (let i = 0; i < rows; i++) {
      const k0 = i / rows, k1 = (i + 1) / rows, y0 = 3.9 - 1.66 * k0, y1 = 3.9 - 1.66 * k1, m = cloth[i % 2];
      N.poly([[s, y1, z], [s + o * w(k1), y1, z - 0.05], [s + o * w(k0), y0, z - 0.05], [s, y0, z]], m);
      N.poly([[s, y1, z - 0.3 * (1 - k1) - 0.1], [s, y1, z], [s, y0, z], [s, y0, z - 0.3 * (1 - k0) - 0.1]], m);
    }
    N.box(Math.min(s, s + o * 0.045), Math.max(s, s + o * 0.045), 2.22, 4.1, z, z + 0.015, cloth[0]);
  }
  N.sign({ text: '703', s: a + 0.38, y: 3.96, w: 0.5, h: 0.24, z: z + 0.03, color: '#2e2925' });
  N.sign({ text: '703', s: b - 0.38, y: 3.96, w: 0.5, h: 0.24, z: z + 0.03, color: '#2e2925' });
  if (burnt) N.sign({ text: 'FRUITS', s: a + 0.38 + 0.77 * (b - a - 0.76), y: 3.95, w: 0.95, h: 0.22, z: z + 0.03, color: '#2e2925' });   // its last four letters can be read
}

/** Wallace Street: the corner shop's side window, a blank wall, then four shop fronts and the alley. */
function streetWallace(kit, E, e, burnt) {
  const pier = (a, b) => {
    E.box(e(a), e(b), 0, 4.45, -0.35, 0.02, C.brick);
    for (const [y0, y1, o] of [[2.36, 2.57, 0.05], [4.28, 4.45, 0.04]]) E.box(e(a) - 0.01, e(b) + 0.01, y0, y1, -0.3, o, C.rough);
  };
  const post = (v, w = 0.14) => { E.box(e(v) - w / 2, e(v) + w / 2, 0, 4.45, -0.12, 0.04, C.ironWork); };
  // the blank wall under the low bay
  E.skin({ s0: e(-12.95), s1: e(-4.72), y0: 0, y1: 4.76 }, C.brick);
  kit.quad([0, -4.72, 0], [-0.5, -4.72, 0], [-0.5, -4.72, 4.45], [0, -4.72, 4.45], C.brick);
  E.moulding(e(-4.78), E.length, [[4.36, 0], [4.36, 0.07], [4.44, 0.1], [4.5, 0.03], [4.72, 0.03], [4.78, 0.09], [4.8, 0]], C.ironWork);
  // 6308 (the south shop), 6306, 6304 and the stair
  pier(-30.8, -30.0); pier(-25.57, -25.22); pier(-20.2, -19.62); pier(-13.55, -12.95); pier(-15.65, -15.05);
  shopWindow(kit, E, e(-29.98), e(-28.44), { transom: 1.28, lights: [1, 1], goods: drygoods(kit) });
  post(-28.3, 0.28); entry(kit, E, e(-28.16), e(-27.2), { splay: 0.06, depth: 0.7 }); post(-27.15);
  shopWindow(kit, E, e(-27.08), e(-25.6), { transom: 1.55, goods: drygoods(kit) });
  shopWindow(kit, E, e(-25.2), e(-24.25), { transom: 1.5, lights: [1, 1] }); post(-24.1, 0.28);
  entry(kit, E, e(-23.95), e(-22.95), { splay: 0.06, depth: 0.7 }); post(-22.85, 0.24);
  shopWindow(kit, E, e(-22.7), e(-21.65), { sill: 2.1, transom: 1.5, lights: [1, 1] }); post(-21.5, 0.28);
  entry(kit, E, e(-21.35), e(-20.22), { splay: 0.06, depth: 0.7 });
  shopWindow(kit, E, e(-19.6), e(-17.95), { goods: drygoods(kit) }); entry(kit, E, e(-17.9), e(-16.55), { splay: 0.2 }); shopWindow(kit, E, e(-16.5), e(-15.67), {});
  entry(kit, E, e(-15.03), e(-13.57), { splay: 0.12, depth: 0.5, doorH: 2.6, solid: 0.55 });
  awning(kit, E, e(-19.7), e(-15.35), 4.34, { reach: 1.97 });
  if (burnt) {
    E.sign({ lines: ['CARPET', 'RENOVATORS'], s: e(-23.35), y: 3.45, w: 4.15, h: 0.9, z: 0.1, color: '#6b6253', bg: '#d9d3c3', thick: 0.05 });
    E.sign({ lines: ['GARBAGE', 'BOXES'], s: e(-29.2), y: 1.9, w: 1.3, h: 0.95, z: -0.08, color: '#e6e0cf' });
    E.sign({ lines: ['ASH', 'BOXES'], s: e(-26.35), y: 1.9, w: 1.1, h: 0.95, z: -0.08, color: '#e6e0cf' });
  }
  // the corner shop's side window and its awning (a jeweller kept a counter in this store)
  shopWindow(kit, E, e(-4.68), e(-1.35), { y0: 0.18, lights: [1, 1], goods: druggist(kit) });
  E.rect(e(-4.72), e(-1.35), 0, 0.2, 0.02, C.rough);
  awning(kit, E, e(-4.72), e(-2.45), 4.22, { reach: 1.5, drop: 1.95, valance: 0.3 });
  for (const [path, at] of [[[[1.55, -2.44], [0.05, -2.44]], 0.75], [[[0.05, -4.73], [1.55, -4.73]], 0.75]]) {
    kit.wall(path).sign({ text: 'JEWELRY', s: at, y: 2.13, w: 1.44, h: 0.25, z: 0.02, color: '#4b423b', bg: '#d5cfc0', font: '700 Arial, sans-serif', spacing: 0.12 });
  }
}

/** The corner entrance: recessed behind a cast-iron column with a flaring capital. */
function corner(kit, burnt) {
  const y = 0.2, top = 4.42, R = kit.wall([[0, -1.35], [-0.92, -0.95], [-2.25, -0.95], [-2.34, 0]]), [a, b] = [R.at[1], R.at[2]];
  const pane = (l, r) => ({ s: (l + r) / 2, w: r - l - 0.14, y: 0.78, h: 3.45, reveal: 0.04, sash: { type: 'plate', transom: 1.0, frame: C.ironWork } });
  R.skin({ s0: 0, s1: a, y0: y, y1: top }, C.ironWork, [pane(0, a)]);
  R.skin({ s0: b, s1: R.length, y0: y, y1: top }, C.ironWork, [pane(b, R.length)]);
  R.skin({ s0: a, s1: b, y0: y, y1: top }, C.wood, [
    { s: (a + b) / 2, w: 1.24, y: y + 0.01, h: 2.96, reveal: 0.06, sash: { type: 'door', lights: [1, 1], frame: C.wood, solid: 0.34, bar: 0.04 } },
    { s: (a + b) / 2, w: 1.24, y: 3.3, h: 0.95, reveal: 0.05, sash: { type: 'plate', frame: C.wood } }]);
  const room = kit.wall([[-2.45, -0.9], [-2.45, -1.62], [-0.85, -1.62], [-0.85, -0.9]]); room.rect(0, room.length, y, top, 0, C.inside);
  // the white beading on the door glass
  const d = (s0, s1, y0, y1) => R.box(s0, s1, y0, y1, 0, 0.02, C.white);
  kit.fine(() => { d(a + 0.05, b - 0.05, 3.18, 3.24); d(a + 0.05, a + 0.08, 1.24, 3.2); d(b - 0.08, b - 0.05, 1.24, 3.2); d(a + 0.05, b - 0.05, 1.2, 1.24); });
  const floor = [[0, -1.35], [0, 0], [-2.34, 0], [-2.25, -0.95], [-0.92, -0.95]];
  kit.prism(floor, 0, y, C.rough, { top: C.rough }); kit.flat(floor, top, C.metalShade, { down: true });
  const P = [-0.2, -0.2], seg = kit.light ? 8 : 16;
  kit.lathe(...P, [[0.2, 0.18], [0.2, 0.3], [0.16, 0.36], [0.15, 0.85], [0.19, 0.92], [0.13, 1.02], [0.1, 1.06], [0.095, 3.66], [0.12, 3.69]], C.ironWork, seg);
  kit.lathe(...P, [[0.12, 3.68], [0.23, 3.7], [0.22, 3.76], [0.13, 3.92], [0.115, 4.02], [0.2, 4.16], [0.38, 4.27], [0.43, 4.29], [0.43, 4.42]], C.metal, seg);
  if (burnt) kit.box(0.22, 0.3, 1.05, 0.03, 2.5, 3.5, C.white, { deg: 110 });
}

/** Party walls, the covered alley, the roof. */
function backs(kit, line, burnt) {
  const wing = -8.65, flat = (pts, m, y0, y1, ops = []) => kit.wall(pts).skin({ y0, y1 }, m, ops);
  const coping = (pts) => { const W = kit.wall(pts); W.box(0, W.length, 12.66, 12.74, -0.33, 0.03, mat('#968a7d', F.stone)); };
  const back = (s, y) => ({ s, w: 0.95, y, h: 2.0, head: 'seg', rise: 0.12, reveal: 0.15, sill: { m: C.stone }, sash: { frame: C.white } });
  // west wall: blank against the one-storey shops (sheet 65 marks it solid), lights only behind them
  flat([[WEST, 0], [WEST, ALLEY_N]], C.common, 0, 12.66, [17.5, 21, 24.5, 28].flatMap((s) => [back(s, 5.5), back(s, 8.9)]));
  flat([[WEST, ALLEY_N], [wing, ALLEY_N]], C.common, 0, 12.66, [1.3, 3.7].flatMap((s) => [back(s, 5.5), back(s, 8.9)]));
  // over the alley: the ground storey is only its two side walls
  flat([[wing, ALLEY_N], [0, ALLEY_N]], C.common, 0, 4.5, [{ s: 2.4, w: 1.1, y: 0.02, h: 2.3, reveal: 0.1, sash: { type: 'door', frame: C.wood, solid: 1 } }]);
  flat([[wing, ALLEY_N], [wing, SOUTH]], kit.M.boards, 4.45, 12.5, [back(2.1, 5.5), back(2.1, 8.9)]);
  flat([[wing, SOUTH], [0, SOUTH]], C.common, 4.45, 12.62);
  kit.flat([[wing, SOUTH], [0, SOUTH], [0, ALLEY_N], [wing, ALLEY_N]], 4.47, kit.M.boards, { down: true });
  const E = kit.wall([[0, SOUTH], [0, ALLEY_N]]); E.box(0, E.length, 4.45, 4.75, -0.35, 0.03, C.iron);
  coping([[WEST, 0], [WEST, ALLEY_N], [wing, ALLEY_N]]); coping([[wing, ALLEY_N], [wing, SOUTH], [0, SOUTH]]);
  const inner = [[WEST + 0.02, -0.02], [WEST + 0.02, ALLEY_N + 0.02], [wing, ALLEY_N + 0.02], [wing + 0.02, SOUTH + 0.02], [-0.02, SOUTH + 0.02], [-0.02, -2.48], [-2.48, -0.02]];
  if (burnt) {   // the roof was gone over the corner rooms
    kit.flat([...inner.slice(0, 5), [-0.02, -5.2], [-5.3, -5.2], [-5.3, -0.02]], 12.3, kit.M.gravel);
    kit.flat([[-0.3, -5.2], [-0.3, -0.3], [-5.3, -0.3], [-5.3, -5.2]], 10.8, C.char);
  } else kit.flat(inner, 12.3, kit.M.gravel);
  // the chimney of the 1930s photographs, and a light to the middle of the building
  if (!burnt) { kit.box(-3.96, -0.62, 1.05, 0.5, 12.3, 13.7, C.brick, { top: C.char }); kit.box(-3.96, -0.62, 1.15, 0.6, 13.5, 13.62, C.brick); }
  kit.box(-7.2, -14, 1.6, 2.6, 12.3, 12.7, kit.M.tin, { top: null }); kit.gable([-8, -15.3], [-6.4, -15.3], [-6.4, -12.7], [-8, -12.7], 12.7, 13.2, kit.M.tin);
  kit.box(-10.5, -27, 0.6, 0.6, 12.3, 13.7, C.common, { top: C.char });
}
