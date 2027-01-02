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
import { C, brickwork, twoBricks, grid, scrollwork, shopWindow, entry, druggist, drygoods, cafe, awning, scallops } from './holmes-parts.js';

const WEST = -13.76, ALLEY_N = -30.75, SOUTH = -35.0;
const Y = { soffit: 4.69, ledge: 5.1, sill2: 5.23, head2: 7.5, sill3: 8.57, head3: 10.73, brick: 11.5, top: 12.78 };
// the corner bay: a round of five windows, flattened where it leaves the Wallace wall. Degrees from
// east; the first window stands in the flat, and each light is a chord
const ROUND = { e: -0.975, n: -0.645, r: 1.625, from: -18, windows: [7.5, 46, 85, 123.5], foot: -2.5 };
const BAYS_63 = [[-5.42, -6.09, -7.98, -8.5], [-10.01, -10.59, -12.52, -12.98]];   // wall, front, front, wall
const BAYS_WALLACE = [[-10.8, -9.86, -7.63, -6.75], [-19.45, -18.72, -16.63, -15.98], [-29.1, -28.63, -26.71, -26.25]];
const WINDOWS_WALLACE = [-33.5, -31.4, -24.6, -20.85, -15.05, -12.65, -4.95];

export function draw(kit, place = {}) {
  const burnt = place.state === 'aug_1895';
  const arcPts = [[0, ROUND.foot]], glazed = [0];
  const at = (deg) => { const a = deg * Math.PI / 180; return [ROUND.e + ROUND.r * Math.cos(a), ROUND.n + ROUND.r * Math.sin(a)]; };
  const turn = (from, to, last) => { const k = Math.max(1, Math.round((to - from) / (kit.light ? 16 : 7))); for (let i = 0; i < k + (last ? 1 : 0); i++) arcPts.push(at(from + (to - from) * i / k)); };
  let from = ROUND.from;
  for (const d of ROUND.windows) { turn(from, d - 14.5); glazed.push(arcPts.length); arcPts.push(at(d - 14.5)); from = d + 14.5; }
  turn(from, 180 - Math.asin(-ROUND.n / ROUND.r) * 180 / Math.PI, true); arcPts.at(-1)[1] = 0;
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
  // The brick changes where a storey was added: paler work stands on the darker, with a level joint
  // above the belt on 63rd and the north half of Wallace, a lower one between the middle and south
  // bays, and a ragged, weathered edge at the alley. The steps between them fall behind the bays.
  const ragged = [[-35, 9.2], [-34.5, 9.2], [-34.5, 9.35], [-33.95, 9.35], [-32.9, 9.5], [-32.9, 9.58], [-32.3, 9.58], [-32.3, 9.42], [-31.95, 9.42], [-30.7, 9.5], [-30.7, 9.42], [-30.1, 9.42], [-30.1, 9.6], [-28.9, 9.6]];
  brickwork(kit, E, { y0: 4.75, y1: 11.5 }, C.brick, wins, { joint: { m: C.brickNew, at: [...ragged, [-26.6, 6.88], [-19.2, 6.94], [-16.3, 8.3], [-10.5, 8.36], [-7, 8.44], [SOUTH + E.length, 8.44]].map(([v, y]) => [e(v), y]) } });
  twoBricks(N, { y0: 5.13, y1: 11.52 }, C.brickDark, { m: C.brickNew, at: [[0, 9.12], [N.length, 9.12]] });
  kit.fine(() => worn(E, e, N, n));
  // pale stone belts, over the second storey and at its sills
  const belt = (W, a, b, y0, y1, out = 0.03) => W.box(a, b, y0, y1, 0, out, C.stone);
  for (const [a, b] of [[0, n(-5.42)], [n(-8.5), n(-10.01)], [n(-12.98), N.length]]) { belt(N, a, b, 7.58, 7.87); belt(N, a, b, 5.13, 5.33, 0.07); }
  belt(E, e(-6.75), e(-5.45), 7.62, 7.87); belt(E, e(-4.45), E.length, 7.62, 7.87); belt(E, e(-6.75), E.length, 5.13, 5.3, 0.07);
  // iron lintel over the shops
  N.moulding(0, N.length, [[4.36, 0], [4.36, 0.08], [4.44, 0.12], [4.48, 0.03], [4.72, 0.03], [4.75, 0.09], [5.0, 0.09], [5.04, 0.15], [5.13, 0.17], [5.13, 0]], C.ironWork);
  E.moulding(0, e(-13.05), [[4.45, 0], [4.45, 0.05], [4.72, 0.05], [4.76, 0.09], [4.78, 0]], C.beam);
}

/** Scuffed and re-pointed courses in the upper brick, a few staggered bricks at a time. */
function worn(E, e, N, n) {
  const spot = (W, s, y, k) => { for (let i = 0; i < 2 + k % 3; i++) { const w = 0.22 + 0.11 * ((k * 7 + i * 3) % 4), x = s + 0.11 * ((k + i * 2) % 3) - w / 2; W.rect(x, x + w, y + i * 0.076, y + (i + 1) * 0.076, 0.012, C.brickWorn); } };
  [[-34.4, 10.9], [-32.6, 10.2], [-32.4, 11.1], [-30.1, 10.5], [-29.9, 9.9], [-25.7, 9.9], [-25.6, 8.3], [-23.4, 9.1], [-23.1, 10.4], [-22.6, 7.6], [-22.2, 8.5], [-21.9, 10.8], [-19.9, 9.4], [-13.8, 9.2], [-13.4, 10.4], [-14.2, 8.7], [-11.5, 9.9], [-11.4, 8.9], [-5.9, 10.6], [-3.6, 9.4], [-3.4, 10.8]].forEach(([v, y], k) => spot(E, e(v), y, k));
  [[-3.1, 10.6], [-4.3, 9.7], [-3.5, 9.3], [-4.9, 10.9], [-9.1, 10.2], [-9.4, 9.5], [-13.4, 10.5]].forEach(([u, y], k) => spot(N, n(u), y, k));
}

/** A canted bay of two windows and a light in each cant, clad in pressed metal. */
function bay(kit, { path, top, low = false, stripped = false, footless = false }, burnt) {
  const W = kit.wall(path), [a, b] = [W.at[1], W.at[2]], L = W.length, y0 = low ? 2.64 : Y.soffit;
  const fw = b - a, w = Math.min(0.8, fw * 0.385), front = [a + fw * 0.262, a + fw * 0.738], cants = [a / 2, (b + L) / 2];
  const face = [[0, a], [a, b], [b, L]];
  const zone = (y, h, m) => {
    const sash = { frame: C.sash };
    const ops = [...front.map((s) => ({ s, w, y, h, reveal: 0.1, jamb: m, sash })), ...cants.map((s, i) => ({ s, w: Math.min(0.81, (i ? L - b : a) * 0.68), y, h, reveal: 0.08, jamb: m, sash }))];
    return ops;
  };
  // second storey
  W.skin({ y0: Y.sill2, y1: Y.head2 }, C.metal, zone(5.34, 2.1, C.metal));
  W.moulding(0, L, [[5.1, 0], [5.12, 0.07], [5.2, 0.09], [5.26, 0.03], [5.26, 0]], C.metal);
  // the panelled foot: a sunk slot over a running scroll
  if (low) lowBay(kit, W, [a, b, L], burnt);
  else W.rect(0, L, y0, 5.12, 0, C.metal);
  for (const [l, r] of face) {
    if (low) continue;
    W.box(l + 0.1, r - 0.1, 5.0, 5.035, 0, 0.008, C.dullShade);
    if (kit.light) W.rect(l + 0.1, r - 0.1, 4.77, 4.95, 0.008, C.ground);
    else scrollwork(kit, W, l + 0.1, r - 0.1, 4.86, 0.145, footless ? C.plank : C.metal, footless ? C.tarred : C.ground);
  }
  if (footless) for (const [y, h] of [[y0 + 0.01, 0.05], [4.965, 0.03], [5.04, 0.05]]) W.box(a, b, y, y + h, 0, 0.01, C.plank);   // the sheet was sooted here
  if (low) kit.fine(() => { for (let s = 0.05; s < L - 0.05; s += 0.075) W.box(s, s + 0.04, 5.04, 5.1, 0, 0.045, C.metalShade); });
  // the grid between the storeys; the middle Wallace bay had lost its sheet by 1895
  const mid = stripped ? C.plank : C.metal;
  W.rect(0, L, Y.head2, Y.sill3, 0, mid);
  if (stripped) for (let y = 7.62; y < 8.5; y += 0.145) W.box(0, L, y, y + 0.015, 0, 0.008, C.char);
  else for (const [l, r] of face) grid(kit, W, l + 0.05, r - 0.05, 7.62, 8.38, C.metal, C.groove);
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
/** The north Wallace bay runs down past the second floor to light a room between the floors. */
function lowBay(kit, W, [a, b, L], burnt) {
  const sash = { frame: C.sash, panes: '1' }, m = C.dull, over = { m: C.metal, w: 0.1, out: 0.03, over: 0.1 };
  const wins = [{ s: 0.75, w: 0.8, y: 3.0, h: 1.41 }, { s: a + 0.91, w: 0.84, y: 3.17, h: 1.23 }, { s: a + 1.85, w: 0.72, y: 3.58, h: 0.82 }, { s: (b + L) / 2, w: 0.7, y: 3.58, h: 0.82 }];
  W.skin({ y0: 2.64, y1: 5.12 }, m, wins.map((o) => ({ ...o, reveal: 0.09, jamb: m, sash, sill: { h: 0.07, out: 0.05, m, over: 0.1 }, hood: over })));
  for (const o of wins) for (const k of [-1, 1]) { const s = o.s + k * (o.w / 2 + 0.05); W.box(s - 0.05, s + 0.05, o.y, o.y + o.h, 0, 0.03, C.metal); }
  W.moulding(0, L, [[2.64, 0], [2.64, 0.06], [2.82, 0.07], [2.88, 0.02], [2.9, 0]], m);
  W.moulding(0, L, [[2.9, 0], [2.92, 0.05], [2.96, 0.05], [2.97, 0]], C.dullShade);
  // corner boards and the panels over the lights
  kit.fine(() => {
    for (const s of [0.05, a - 0.05, a + 0.05, b - 0.05, b + 0.05, L - 0.05]) W.box(s - 0.045, s + 0.045, 2.97, 5.0, 0, 0.025, m);
    for (const [l, r] of [[0.14, a - 0.14], [a + 0.14, b - 0.14], [b + 0.14, L - 0.14]]) for (const [y0, y1] of [[4.58, 4.94]]) {
      W.box(l, r, y0, y0 + 0.025, 0, 0.018, C.dullShade); W.box(l, r, y1, y1 + 0.025, 0, 0.018, C.dullShade); W.box(l, l + 0.025, y0, y1, 0, 0.018, C.dullShade); W.box(r - 0.025, r, y0, y1, 0, 0.018, C.dullShade);
    }
  });
}

/** The corner bay: five windows round it, a drum below, the same grid between. */
function roundBay(kit, pts, glazed, burnt) {
  const W = kit.wall(pts), L = W.length;
  const wins = glazed.map((i) => [i ? (W.at[i] + W.at[i + 1]) / 2 : 0.95, i ? W.at[i + 1] - W.at[i] - 0.01 : 0.86]);
  const top = burnt ? C.sooted : C.metal;
  const zone = (y, h, m) => wins.map(([s, w]) => ({ s, w, y, h, reveal: 0.1, jamb: m, sash: { frame: C.sash } }));
  W.skin({ y0: 5.23, y1: 7.5 }, C.metal, zone(5.36, 2.08, C.metal));
  W.moulding(0, L, [[4.42, -0.1], [4.42, 0], [4.5, 0.06], [4.56, 0.04], [5.06, 0.04], [5.1, 0.1], [5.24, 0.13], [5.3, 0]], burnt ? C.scorched : C.metal);
  grid(kit, W, 0.02, L - 0.02, 7.62, 8.38, C.metal, C.groove);
  W.moulding(0, L, [[7.44, 0], [7.47, 0.06], [7.58, 0.07], [7.62, 0]], C.metal);
  W.moulding(0, L, [[8.38, 0], [8.42, 0.05], [8.52, 0.08], [8.6, 0.1], [8.62, 0]], C.metal);
  kit.fine(() => { for (let s = 0.05; s < L; s += 0.11) W.box(s, s + 0.05, 8.42, 8.52, 0.03, 0.09, C.metalShade); });
  W.skin({ y0: 8.57, y1: 10.8 }, top, zone(8.72, 1.98, top));
  for (const [s, w] of wins) for (const k of [-1, 1]) { const p = s + k * (w / 2 + 0.09); W.box(p - 0.03, p + 0.03, 5.3, 7.44, 0, 0.04, C.metal); W.box(p - 0.03, p + 0.03, 8.62, 10.7, 0, 0.04, top); }
  const disc = [...pts, [-1, -1], [-1, -2.4]];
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
  for (const [a, b] of [[0, e(-29.1)], [e(-26.25), e(-19.45)], [e(-15.98), e(-10.8)], [e(-6.75), E.length]]) gap(E, a, b, 0);
  E.rect(0, E.length, 11.5, 12.79, -0.32, C.char); { const q = SOUTH + E.length; kit.quad([-0.32, q, 11.5], [0, q, 11.5], [0, q, 12.79], [-0.32, q, 12.79], C.char); }   // the burnt boards ran on behind the bays
  for (const [a, b] of [[-30.3, -29.72], [-22.98, -22.62], [-13.86, -13.58]]) E.box(e(a), e(b), 11.45, 12.68, -0.3, 0, C.common);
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
  N.rect(n(-2.35), n(-7.05), 0, 0.2, 0.02, C.rough); N.rect(n(-7.6), n(-13.22), 0, 0.14, -0.05, C.rough);
  // gilt letters on the glass
  N.sign({ text: 'E. H. ROBINSON', s: n(-3.5), y: 1.86, w: 1.86, h: 0.27, z: -0.1, color: '#e8e2d0', font: '700 Arial, Helvetica, sans-serif' });
  N.sign({ text: 'DRUGGIST', s: n(-5.9), y: 1.86, w: 1.4, h: 0.27, z: -0.1, color: '#e8e2d0', font: '700 Arial, Helvetica, sans-serif' });
  // 703: a window, a wide recessed entry, a narrow window
  const goods = burnt ? drygoods(kit) : cafe();
  shopWindow(kit, N, n(-7.6), n(-9.21), { y0: 0.1, transom: 1.68, lights: [1, 1], goods });
  entry(kit, N, n(-9.2), n(-11.5), { top: 4.36, y: 0.22 });
  N.box(n(-9.17), n(-11.53), 0, 0.22, -0.1, 0.16, C.rough);
  shopWindow(kit, N, n(-11.49), n(-13.22), { y0: 0.1, transom: 1.68, lights: [1, 1], goods });
  N.rect(n(-2.35), N.length, 4.34, 4.7, -0.06, C.shop);   // the head board behind the iron
  N.rect(0, N.length, 0, 4.7, -3.2, C.inside); N.poly([[0, 4.4, -3.2], [N.length, 4.4, -3.2], [N.length, 4.4, -0.02], [0, 4.4, -0.02]], C.inside);
  if (burnt) {
    N.sign({ lines: [{ text: 'ICE CREAM', size: 0.95 }, { text: 'SODA', size: 0.95 }], s: n(-8.42), y: 0.42, w: 1.45, h: 0.4, z: 0.06, color: '#5f584c', bg: '#d8d2c2', thick: 0.05, spacing: 0.1 });
    N.box(n(-12.3), n(-13.1), 0.25, 0.6, 0, 0.06, C.white);
  } else {
    for (const u of [-8.42, -12.33]) N.sign({ text: 'RESTAURANT', s: n(u), y: 1.9, w: 1.3, h: 0.2, z: -0.1, color: '#e8e2d0', font: '700 Georgia, serif' });
  }
  awning703(kit, N, n, burnt);
}
/**
 * 703's awning stood half drawn: a shallow striped top, a pale valance with a scalloped edge,
 * two striped swags caught up along the bar, and the ends gathered into tapering curtains.
 */
function awning703(kit, N, n, burnt) {
  const a = n(-7.12), b = n(-12.95), z = 1.0, [pale, dark, mid] = ['#dcd7c9', '#4a423b', '#b5ad9d'].map((c) => mat(c, F.signpaint)), at = (t) => a + (b - a) * t;
  const k = kit.light ? 8 : 72;
  for (let i = 0; i < k; i++) N.poly([[at(i / k), 4.1, z], [at((i + 1) / k), 4.1, z], [at((i + 1) / k), 4.34, 0.05], [at(i / k), 4.34, 0.05]], kit.light ? mid : i % 2 ? dark : pale);
  N.box(a, b, 4.05, 4.12, z - 0.02, z + 0.03, pale);
  // a swag between s0 and s1: cloth hung from the bar, full in the belly, striped down its fall
  const swag = (s0, s1, sag) => {
    const c = kit.light ? 6 : 26, rows = [[0, 0], [0.45, 0.09], [0.82, 0.1], [1, 0.04]], low = (t) => sag * (0.16 + 0.84 * (1 - (2 * t - 1) ** 2)), P = (t, q) => [s0 + (s1 - s0) * t, 4.06 - low(t) * q[0], z + 0.02 + q[1]];
    for (let i = 0; i < c; i++) for (let r = 0; r < rows.length - 1; r++) N.poly([P(i / c, rows[r + 1]), P((i + 1) / c, rows[r + 1]), P((i + 1) / c, rows[r]), P(i / c, rows[r])], kit.light ? mid : i % 2 ? dark : pale);
    for (let i = 0; i < c; i++) { const q = [1.16, 0.03]; N.poly([P(i / c, q), P((i + 1) / c, q), P((i + 1) / c, [0.98, 0.05]), P(i / c, [0.98, 0.05])], pale); }
  };
  swag(at(0.13), at(0.375), 0.4); swag(at(0.375), at(0.63), 0.3);
  // the valance at the right, and the short end of it at the left
  N.rect(at(0.63), b, 3.77, 4.06, z + 0.02, pale); scallops(kit, N, at(0.63), b, 3.77, z + 0.02, pale, 0.11, 0.07);
  // a gathered end: folds that run down from the bar and are caught in at the foot
  const curtain = (s, o, widths, striped) => {
    const folds = kit.light ? 2 : 7, rows = widths.length - 1, top = striped ? 3.8 : 4.06, foot = striped ? 2.3 : 2.12;
    const P = (f, r) => { const y = top - (top - foot) * r / rows, w = widths[r]; return [s + o * w * f / folds, y - (striped ? (0.08 + 0.1 * r / rows) * Math.max(0, f - 2) / Math.max(1, folds - 2) : 0.05 * f / folds) * (r ? 1 : 0), z + 0.02 + (f % 2 ? 0.07 : 0) * (1 - 0.5 * r / rows)]; };
    for (let f = 0; f < folds; f++) for (let r = 0; r < rows; r++) {
      const cut = striped && f > 1 && !kit.light ? 3 : 1;
      for (let c = 0; c < cut; c++) {   // stripes run across the folds and droop toward the middle
        const L = (g, t) => { const u = P(g, r), v = P(g, r + 1); return [0, 1, 2].map((i) => u[i] + (v[i] - u[i]) * t); };
        N.poly([L(f, (c + 1) / cut), L(f + 1, (c + 1) / cut), L(f + 1, c / cut), L(f, c / cut)], cut > 1 && (c + r * 3) % 2 ? dark : f === 1 && !striped ? mid : pale);
      }
    }
    // the scalloped hem up the inner edge
    kit.fine(() => {
      for (let r = 0; r < rows; r++) for (let c = 0; c < 3; c++) {
        const u = P(folds, r), v = P(folds, r + 1), q = (t, d) => [0, 1, 2].map((i) => u[i] + (v[i] - u[i]) * (c + t) / 3 + (i ? 0 : o * d));
        N.poly([q(0, 0), q(0.18, 0.022), q(0.5, 0.034), q(0.82, 0.022), q(1, 0)], pale);
      }
    });
  };
  curtain(a, 1, [1.5, 0.92, 0.62, 0.5, 0.42, 0.34, 0.26, 0.2], false);
  curtain(b, -1, [0.5, 0.5, 0.47, 0.44, 0.4, 0.36, 0.32, 0.29], true);
  // the outer folds turn back to the wall
  for (const [s, o] of [[a, 1], [b, -1]]) {
    const e = N.point(s, 0, 0.1).slice(0, 2), f = N.point(s, 0, z).slice(0, 2), S = kit.wall(o > 0 ? [e, f] : [f, e]), q = kit.light ? 2 : 7;
    const foot = o > 0 ? 2.12 : 2.3, put = (t) => o > 0 ? S.length - 0.5 * t : 0.5 * t;
    for (let i = 0; i < q; i++) { const A = put(i / q), B = put((i + 1) / q), [l, h] = A < B ? [A, B] : [B, A], m = (l + h) / 2; S.poly([[l, foot, 0], [m, foot - (kit.light ? 0 : 0.03), 0.02], [h, foot, 0], [h, 4.08, 0], [m, 4.08, 0.02], [l, 4.08, 0]], i % 2 ? dark : pale); }
  }
  const ink = '#2e2925', number = (s) => N.sign({ text: '703', s, y: 3.92, w: 0.5, h: 0.24, z: z + 0.11, color: ink, font: '700 Arial, Helvetica, sans-serif' });
  number(a + 0.5); number(b - 0.38);
  if (burnt) N.sign({ text: 'FRUITS', s: at(0.77), y: 3.92, w: 0.95, h: 0.22, z: z + 0.04, color: ink, font: '700 Arial, Helvetica, sans-serif' });   // its last four letters can be read
}

/** Wallace Street: the corner shop's side window, a blank wall, then four shop fronts and the alley. */
function streetWallace(kit, E, e, burnt) {
  const pier = (a, b) => {
    E.box(e(a), e(b), 0, 4.45, -0.35, 0.02, C.brick);
    for (const [y0, y1, o] of [[2.36, 2.57, 0.05], [4.28, 4.45, 0.04]]) E.box(e(a) - 0.01, e(b) + 0.01, y0, y1, -0.3, o, C.rough);
  };
  // pale wooden posts a hand deep, standing clear of the glass
  const post = (v, w = 0.16) => { E.box(e(v) - w / 2, e(v) + w / 2, 0, 4.45, -0.3, 0.05, C.post); kit.fine(() => { E.box(e(v) - w / 2 - 0.03, e(v) + w / 2 + 0.03, 4.1, 4.2, -0.3, 0.08, C.post); E.box(e(v) - w / 2 - 0.02, e(v) + w / 2 + 0.02, 0, 0.3, -0.3, 0.07, C.post); }); };
  const P = { frame: C.shop, sillPaint: C.post }, D = { frame: C.shop, door: C.shop, solid: 0.3 };
  // the dark of the shops, closed behind and above
  E.rect(e(ALLEY_N) + 0.3, e(-4.72), 0, 4.75, -3.4, C.inside); E.poly([[e(ALLEY_N) + 0.3, 4.42, -3.4], [e(-1.35), 4.42, -3.4], [e(-1.35), 4.42, -0.02], [e(ALLEY_N) + 0.3, 4.42, -0.02]], C.inside);
  E.rect(e(ALLEY_N) + 0.3, e(-1.35), 4.37, 4.8, -0.06, C.shop);   // the head board behind the iron, so no day comes in over the fronts
  // the blank wall under the low bay
  E.skin({ s0: e(-13.55), s1: e(-4.72), y0: 0, y1: 4.76 }, C.brick); kit.quad([-0.35, -13.55, 0], [0, -13.55, 0], [0, -13.55, 4.45], [-0.35, -13.55, 4.45], C.brick);
  kit.quad([0, -4.72, 0], [-0.5, -4.72, 0], [-0.5, -4.72, 4.45], [0, -4.72, 4.45], C.brick);
  E.moulding(e(-4.78), E.length, [[4.36, 0], [4.36, 0.07], [4.44, 0.1], [4.5, 0.03], [4.72, 0.03], [4.78, 0.09], [4.8, 0]], C.ironWork);
  // 6308 (the south shop), 6306, 6304 and the stair
  pier(-30.8, -30.0); pier(-25.7, -25.22); pier(-20.45, -19.62); pier(-15.65, -15.05);
  // the side door's pier is one with that wall, and one course of stone runs through both
  E.box(e(-13.56), e(-11.3), 2.37, 2.68, -0.3, 0.05, C.rough); E.box(e(-13.56), e(-12.9), 4.28, 4.45, -0.3, 0.04, C.rough); E.box(e(-6.15), e(-4.9), 2.37, 2.7, 0, 0.05, C.rough);
  shopWindow(kit, E, e(-29.98), e(-28.85), { ...P, transom: 1.26, lights: [1, 1], goods: drygoods(kit) });
  post(-28.76); entry(kit, E, e(-28.68), e(-27.5), { ...D, splay: 0.1, depth: 0.9 }); post(-27.41);
  shopWindow(kit, E, e(-27.32), e(-26.05), { ...P, transom: 1.7, goods: drygoods(kit) }); post(-25.9); E.rect(e(-25.82), e(-25.68), 0, 4.45, -0.1, C.shop);
  shopWindow(kit, E, e(-25.2), e(-24.25), { ...P, sill: 2.08, transom: 1.2, lights: [1, 1] }); post(-24.15);
  entry(kit, E, e(-24.07), e(-22.98), { ...D, splay: 0.1, depth: 0.9 }); post(-22.9);
  shopWindow(kit, E, e(-22.82), e(-21.72), { ...P, sill: 2.07, transom: 1.2, lights: [1, 1] }); post(-21.62);
  entry(kit, E, e(-21.54), e(-20.43), { ...D, splay: 0.1, depth: 0.9 });
  shopWindow(kit, E, e(-19.64), e(-17.95), { ...P, cheeks: [true, false], goods: drygoods(kit) }); entry(kit, E, e(-17.96), e(-16.5), { ...D, splay: 0.2 }); shopWindow(kit, E, e(-16.52), e(-15.63), { ...P, cheeks: [false, true] });
  entry(kit, E, e(-15.07), e(-13.53), { ...D, splay: 0.12, depth: 0.5, doorH: 2.6, solid: 0.55 });
  awning(kit, E, e(-19.7), e(-15.35), 4.34, { reach: 1.97 });
  if (burnt) {
    // the board is half worn away; two words can be read
    const ink = { color: '#6b6253', font: '700 Arial, Helvetica, sans-serif', z: 0.105 }, white = { color: '#e6e0cf', z: -0.07, font: '900 Arial, Helvetica, sans-serif' };
    E.box(e(-25.3), e(-21.08), 3.0, 3.9, 0.05, 0.1, mat('#d9d3c3', F.signpaint));
    E.sign({ text: 'CARPET', s: e(-23.75), y: 3.46, w: 1.45, h: 0.38, spacing: 0.06, ...ink }); E.sign({ text: 'RENOVATORS', s: e(-23.75), y: 3.14, w: 1.45, h: 0.32, ...ink });
    'GARBAGE'.split('').forEach((c, i) => { const t = (i - 3) / 3; E.sign({ text: c, s: e(-29.38) + 0.41 * t, y: 2.2 - 0.17 * t * t, w: 0.17, h: 0.32, tilt: -24 * t, ...white }); });
    E.sign({ text: 'BOXES.', s: e(-29.4), y: 1.58, w: 1.05, h: 0.34, ...white });
    E.sign({ text: 'ASH', s: e(-26.7), y: 2.1, w: 0.68, h: 0.34, ...white }); E.sign({ text: 'BOXES.', s: e(-26.7), y: 1.58, w: 1.0, h: 0.34, ...white });
    E.box(e(-27.3), e(-26.3), 2.6, 2.84, -0.09, -0.07, C.paper); E.box(e(-27.3), e(-26.3), 2.71, 2.73, -0.07, -0.065, C.char);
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
  kit.lathe(...P, [[0.2, 0.18], [0.2, 0.3], [0.16, 0.36], [0.15, 0.85], [0.19, 0.92], [0.13, 1.02], [0.1, 1.06], [0.095, 4.24], [0.125, 4.27], [0.13, 4.34], [0.16, 4.36], [0.16, 4.42]], C.ironWork, seg);
  // the pale flared dish seen before it in the 1895 halftone hung out over the 63rd Street sidewalk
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
  flat([[wing, SOUTH], [0, SOUTH]], C.limewash, 4.45, 12.62);
  // the front wall's brick toothed into it
  kit.fine(() => { const S = kit.wall([[wing, SOUTH], [0, SOUTH]]), l = S.length; for (let y = 9.1, i = 0; y < 12.3; y += 0.14, i++) S.rect(l - 0.06 - 0.05 * ((i * 5) % 4), l, y, y + 0.14, 0.006, C.brickDark); });
  kit.flat([[wing, SOUTH], [0, SOUTH], [0, ALLEY_N], [wing, ALLEY_N]], 4.47, kit.M.boards, { down: true });
  const E = kit.wall([[0, SOUTH], [0, ALLEY_N]]); E.box(0, E.length, 4.45, 4.75, -0.35, 0.03, C.beam);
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
