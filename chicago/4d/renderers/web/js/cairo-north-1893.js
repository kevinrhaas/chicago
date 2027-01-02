// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * cairo-north-1893.js — the four tall houses on the north side of the Street in Cairo that the
 * view down the street shows (T-4953), each drawn on its own.
 *
 * Measured on `picturesquechicagostreetofcairo.jpg` (Picturesque Chicago, Chicagology) with the
 * camera solved on the printed plan: a storey carried out on beams with one great screened bay; a
 * pale house a step behind it; a narrow plain one; and a corner house whose upper storey stands out
 * on stepped courses under a wide tiled eave. Heights that agree with the skyline behind the mosque
 * in Official Views plate 103 put these fronts one and a half to three and a half metres south of
 * the line the small printed plan gives the row, so they have outlines of their own.
 * Camera: data/traces/fairgrounds/1893/landmark-views/street-in-cairo.json.
 */
const PALE = '#efe7d5', CREAM = '#e6d8bd', BUFF = '#cdb08a', GROUND = '#b58f76', ROSE = '#a9826c', TIMBER = '#4a3127', OAK = '#6d4733';
const VOID = '#241c1a', STONE = '#bca27e', TILE = '#a8553c', TILE2 = '#964834', FRET = '#d9c6a0', ROOF = '#a48167';

export const CAIRO_NORTH = Object.freeze({ from: -20.6, to: 7.9 });

export function drawCairoNorth({ fronts, face, box, panel, stall, depth, light }) {
  const { bay, grille, door, arched, hood, plane, rect, rib, lattice, fringe, timber } = fronts;
  const back = depth - 0.06;
  const coping = (a, b, f, h) => box(a - 0.04, b + 0.04, f - 0.08, back - 0.04, h, h + 0.16, CREAM, STONE);

  // 1. The near house: dark shops, a beam, and a pale storey standing out with the great bay high on it.
  {
    const a = -20.6, b = -9.9, f = -1.4, F = -1.8, y = 6.2, h = 12;
    box(a, b, f, back, 0.1, h, PALE, ROOF);
    box(a, b - 0.02, F, f, y, h, PALE);
    coping(a, b, F, h);
    panel(a, b, f - 0.008, 0.12, y - 0.3, GROUND);
    box(a, b, F - 0.09, f, y - 0.3, y, TIMBER, OAK);
    for (const x of [-20, -17.4, -13.4, -10.4]) timber([x, y - 1.05, f - 0.04], [x, y - 0.28, F + 0.02], 0.15, TIMBER);
    stall(-18.15, f, 1, OAK);                                  // the plan counts a shop here
    shut(-14.95, f, 2.1, 3.95); door(-11.6, f, 1.2, 3.7, 3);
    for (const x of [-16.6, -13, -10.2]) grille(x, f, 0.3, 4.95, 5.7, OAK);
    for (const x of [-19.4, -17.5, -15.95]) grille(x, F, 0.95, 7.4, 10.4);
    bay(-12.75, F, 7, 2.3, 3.9, 0.75, { roof: 0.3 });
  }
  // 2. The pale house a step behind: a smaller bay, a little shuttered box, a blind arch over the doors.
  {
    const a = -9.9, b = -2.85, f = -1.2, h = 11.5;
    box(a, b, f, back, 0.1, h, PALE, ROOF);
    coping(a, b, f, h);
    panel(a, -6.4, f - 0.008, 0.12, 5.4, GROUND);
    box(a, b, f - 0.07, f, 5.4, 5.55, TIMBER, OAK);
    bay(-7.1, f, 6.9, 1.75, 2.45, 0.85, { roof: 0.32 });
    bay(-4.1, f, 9.35, 0.9, 1.1, 0.4, { tiers: 1, roof: 0.12 });
    grille(-4.75, f, 0.5, 6.7, 7.95, OAK);
    hood(-4.2, -3.1, f, 6.15, 0.5, 0.2, 0.1);
    arched(-4.9, f, 1.7, 4.02, 4.08, BUFF, CREAM);
    door(-8.2, f, 1.5, 3.8, 5, false); door(-4.8, f, 1.5, 3.65, 6);
  }
  // 3. The narrow plain one, its side wall bare to the west, with a hooded box low on its front.
  {
    const a = -2.85, b = -0.5, f = -2.2, h = 11.7;
    box(a, b, f, back, 0.1, h, CREAM, ROOF);
    coping(a + 0.05, b, f, h);
    box(a, b, f - 0.05, f, 3.3, 3.42, PALE, BUFF);
    grille(-1.1, f, 0.42, 8.7, 9.8, OAK);
    bay(-2, f, 5.65, 1.2, 1.75, 1.05, { tiers: 1, roof: 0.26 });
    door(-1.9, f, 0.7, 2.9, 8, false);
  }
  // 4. The corner house. Its upper storey comes out a metre on stepped courses.
  {
    const a = -0.5, b = 7.6, f = -2.6, F = -3.6, y = 4.65, e = 10.15, up = 8.35, n = light ? 2 : 5;
    box(a, b, f, back, 0.1, y, GROUND, ROOF);
    box(a + 0.01, b - 0.01, -2.2, back, y, e, CREAM, ROOF);
    for (let i = 0; i < n; i++) {
      const s = (y - 3.65) / n;
      box(a + 0.02, b - 0.02, f - (f - F) * (i + 0.6) / n, f, 3.65 + s * i, 3.65 + s * (i + 1), '#cdb896', STONE);
    }
    box(a, b, F, -2.1, y, e + 0.1, CREAM, ROOF);
    const west = plane([a, -2.15], [a, F]), W = west.L, south = plane([a, F], [b, F]);
    rect(west, ROSE, 0, W, up, e, 0.012); rect(south, ROSE, 0, b - a, up, e, 0.012);
    // the side that looks down the street: a pointed light over a pierced valance and a tall lattice
    const arch = (k, d) => [[-0.3, 0], [0.3, 0], [0.3, 0.55], [0.25, 0.8], [0.14, 0.97], [0, 1.06], [-0.14, 0.97], [-0.25, 0.8], [-0.3, 0.55]]
      .map(([u, v]) => west.at(0.66 + u * k, 8.98 + (v - 0.5) * k, d));
    const pts = arch(1, 0.026), rim = arch(1.16, 0.05), lip = arch(1, 0.05);
    for (let i = 1; i < pts.length - 1; i++) face(VOID, pts[0], pts[i], pts[i + 1]);
    if (!light) {
      for (let i = 0; i < pts.length; i++) { const k = (i + 1) % pts.length; face(OAK, lip[i], rim[i], rim[k], lip[k]); }
      for (let i = 1; i < 4; i++) rect(west, OAK, 0.36 + 0.15 * i - 0.013, 0.36 + 0.15 * i + 0.013, 8.48, 9.25, 0.034);
      for (let i = 1; i < 4; i++) rect(west, OAK, 0.36, 0.96, 8.48 + 0.19 * i - 0.012, 8.48 + 0.19 * i + 0.012, 0.036);
    }
    for (const p of [west, south]) { rib(p, OAK, 0, p.L, up, up + 0.08, 0.09); fringe(offset(p, 0.1), up, 0.3); }
    lattice(west, 0.78, 1.24, 5.95, 7.95, 0.02, FRET);
    for (const [u, v] of [[0.72, 0.78], [1.24, 1.3]]) rib(west, OAK, u, v, 5.87, 8.03, 0.05);
    rib(west, OAK, 0.72, 1.3, 7.95, 8.03, 0.05); rib(west, OAK, 0.69, 1.33, 5.86, 5.95, 0.07);
    bay(1.75, F, 5.65, 2.3, 2.95, 0.6, { roof: 0.16 });
    bay(5.5, F, 5, 1.4, 3, 0.55, { roof: 0.16 });
    grille(3.75, F, 0.55, 6, 7.9); grille(6.9, F, 0.45, 6, 7.6);
    door(1.2, f, 1.2, 2.8, 1, false); door(4.9, f, 1.3, 2.9, 2, false);
    for (const x of [-0.05, 3, 3.3, 6.7]) grille(x, f, 0.2, 2.75, 3.45, OAK);
    eave(a - 1.2, b + 0.28, -4.43, 0.6, e, 0.85, [a, F]);
  }
  // Taller walls behind: one over the corner house, one that plate 103 shows beyond the mosque's
  // court, and the long pale one that rises behind the pavilion farther along.
  for (const [a, b, f, y, h] of [[0.55, 3.9, -2.75, 7, 12.7], [20.6, 24.1, 3.6, 6, 12.6], [24.1, 26.6, 3.55, 6, 13.2], [26.6, 38.2, 3.6, 8.8, 11.9]]) {
    box(a, b, f, back, y, h, CREAM, ROOF); box(a - 0.04, b + 0.04, f - 0.06, back - 0.03, h, h + 0.14, CREAM, STONE);
  }
  { const p = plane([0.55, 0.9], [0.55, -2.75]); for (const [u, y] of [[1.9, 11.7], [2.75, 11.3]]) { rect(p, OAK, u, u + 0.3, y, y + 0.6, 0.02); rect(p, VOID, u + 0.05, u + 0.25, y + 0.05, y + 0.55, 0.03); } }
  for (const x of [22, 25.3, 30.4, 33.2, 36]) grille(x, x === 25.3 ? 3.55 : 3.6, 0.5, 9.9, 11, OAK);

  /** A shop closed with its plank shutters, as the nearest one stands in the view. */
  function shut(x, f, w, h) {
    const p = plane([x - w / 2, f], [x + w / 2, f]);
    for (const u of [-0.12, w]) rib(p, TIMBER, u, u + 0.12, 0.12, h, 0.1);
    rib(p, TIMBER, -0.3, w + 0.3, h, h + 0.18, 0.13);
    const n = light ? 2 : 8, s = w / n;
    for (let i = 0; i < n; i++) rib(p, i % 2 ? OAK : '#75503c', s * i + 0.008, s * (i + 1) - 0.008, 0.14, h, 0.05);
    for (const y of [0.6, h / 2, h - 0.5]) for (const k of [0, 1]) rib(p, TIMBER, w / 2 * k + 0.06, w / 2 * (k + 1) - 0.06, y, y + 0.12, 0.085);
  }
  function offset(p, o) { return { L: p.L, at: (u, y, q = 0) => p.at(u, y, o + q) }; }
  /** A tiled roof hipped on all four sides, its boards, soffit, pierced edge and raking struts. */
  function eave(x0, x1, z0, z1, y, rise, [wx, wz]) {
    const t = 0.06, top = y + rise, i0 = x0 + 1.5, i1 = x1 - 1, j0 = z0 + 1.1, j1 = z1 - 1;
    const sides = [[[x0, z1], [x0, z0], [i0, j0], [i0, j1]], [[x0, z0], [x1, z0], [i1, j0], [i0, j0]], [[x1, z0], [x1, z1], [i1, j1], [i1, j0]], [[x1, z1], [x0, z1], [i0, j1], [i1, j1]]];
    for (const [p, q, r, s] of sides) {
      const n = light ? 1 : Math.max(4, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.36));
      const mix = (u, v, k) => [u[0] + (v[0] - u[0]) * k, u[1] + (v[1] - u[1]) * k], v = ([x, z], h) => [x, h, z];
      for (let i = 0; i < n; i++) face(i % 2 ? TILE : TILE2, v(mix(p, q, i / n), y + t), v(mix(p, q, (i + 1) / n), y + t), v(mix(s, r, (i + 1) / n), top), v(mix(s, r, i / n), top));
      const e = plane(p, q);
      rect(e, OAK, 0, e.L, y - 0.02, y + t, 0.001); fringe(e, y - 0.02, 0.42);
    }
    face(ROOF, [i0, top, j0], [i1, top, j0], [i1, top, j1], [i0, top, j1]);
    face(TIMBER, [x1, y, z0], [x0, y, z0], [x0, y, z1], [x1, y, z1]);
    for (const z of light ? [-2.9] : [-3.45, -2.9, -2.35]) { timber([wx - 0.03, y - 1.25, z], [x0 + 0.2, y - 0.05, z], 0.1, TIMBER); if (!light) timber([wx - 0.05, y - 1.4, z], [wx - 0.05, y - 0.02, z], 0.1, TIMBER); }
    for (const x of light ? [3.7] : [-0.3, 0.3, 3.5, 4.3, 7]) timber([x, y - 1.05, wz - 0.03], [x, y - 0.05, z0 + 0.16], 0.1, TIMBER);
  }
}
