// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * campus-women-1893.js — the three dormitories for women at the University of Chicago's south-east
 * corner, on Lexington (now University) Avenue north of 59th Street (1893).
 *
 * Foster's south front follows Official Views of the World's Columbian Exposition, plate 91, where it
 * stands behind the Vienna Café's flagpoles: five storeys of pale stone, a gabled bay with a slit
 * cross, a large octagonal corner turret and a small one under slate spires, and a pyramid roof. The
 * plate's solved camera gives its place, width and heights. Goodspeed (History of the University of
 * Chicago, pp. 229-230) gives the corner, the five storeys, and the four storeys of its two equal
 * neighbours with foundations between them. Foster was finished in October 1893, so the work still
 * to be done inside on a summer day is not shown. The sides, the back and the neighbours' places
 * along the avenue are not in the plate and are estimates.
 */
const STONE = '#aaa18f', PALE = '#d8cdb5', SLATE = '#5d5b58', GLASS = '#33444a', DARK = '#39352f';
export const FOSTER = { e: 3210.7, n: -10983, w: 19.4, d: 20 };
export const WOMENS_HALLS = [
  ['kelly', 'Kelly Hall', 3213.6, -10951], ['beecher', 'Beecher Hall', 3213.6, -10891],
];

/** Foster Hall about its own middle: +x east, +z south, 0 at the ground. */
export function fosterHall(g, light) {
  const a = FOSTER.w / 2, b = FOSTER.d / 2, eave = 20.7, apex = 31.4;
  const box = (x, y, z, w, h, d, c) => g.box([x, y, z], [w, h, d], c);
  // the east wall stands in from the corner turret
  const east = 8.7, wide = a + east, cx = (east - a) / 2;
  box(cx, eave / 2, 0, wide, eave, 2 * b, STONE);
  box(cx, .75, 0, wide + .4, 1.5, 2 * b + .4, '#8f8573');
  for (const [x0, z0, x1, z1] of [[-a, b, east, b], [east, b, east, -b], [east, -b, -a, -b], [-a, -b, -a, b]])
    g.tri([x0 * 1.03, eave, z0 * 1.02], [x1 * 1.03, eave, z1 * 1.02], [-.3, apex, 0], SLATE);
  for (const y of [15.95, 17.55, eave - .1]) box(cx, y, 0, wide + .3, .24, 2 * b + .3, PALE);
  g.rod([-.3, apex - .2, 0], [-.3, apex + .6, 0], .12, .04, DARK, 5);

  const rows = [[2.6, 4.8], [6.2, 8.4], [9.8, 12], [13.35, 15.7], [17.9, 20.2]];
  // one mullioned window on a face: c the middle, u along the wall, o out of it
  function light4(c, u, o, y0, y1, w, head) {
    const at = (s, y, q) => [c[0] + u[0] * s + o[0] * q, y, c[1] + u[1] * s + o[1] * q];
    const pane = (s0, s1, l, h, q, tint) => g.quad(at(s0, l, q), at(s1, l, q), at(s1, h, q), at(s0, h, q), tint);
    pane(-w / 2 - .14, w / 2 + .14, y0 - .2, y1 + .16, .03, PALE);
    pane(-w / 2, w / 2, y0, y1, .05, GLASS);
    if (light) return;
    pane(-w / 2, w / 2, y1 - .74, y1 - .6, .07, PALE);
    if (w > .9) pane(-.06, .06, y0, y1, .07, PALE);
    if (head) for (const s of [-1, 1]) g.tri(at(s * w / 2, y1 + .01, .08), at(s * w / 2, y1 - .5, .08), at(s * .08, y1 + .01, .08), PALE);
  }
  const S = [1, 0], N = [-1, 0], E = [0, -1], W = [0, 1];
  // the south front between its turrets, as measured
  const bay = [-6.4, 1.5], mid = (bay[0] + bay[1]) / 2, out = b + .55, peak = 26;
  box(mid, eave / 2, b + .2, bay[1] - bay[0], eave, .7, STONE);
  g.tri([bay[0], eave, out], [bay[1], eave, out], [mid, peak, out], STONE);
  for (const s of [-1, 1]) {
    const x = s < 0 ? bay[0] : bay[1];
    g.quad([x, eave, out], [mid, peak, out], [mid, peak, 4.3], [x, eave, b - .2], SLATE);
    g.rod([x + s * .1, eave - .1, out + .04], [mid, peak + .1, out + .04], .2, .2, PALE, 5);
    box(x, eave + .1, out, .7, .7, .5, PALE);
  }
  g.rod([mid, peak, out], [mid, peak + 1.5, out], .07, .05, PALE, 5); box(mid, peak + 1.05, out, .7, .12, .12, PALE);
  box(mid, 22.6, out + .05, .34, 2, .06, DARK); box(mid, 23.2, out + .05, 1.5, .3, .06, DARK);
  for (const [l, h] of rows.slice(0, 4)) for (const x of [-5.3, -2.5, .1]) light4([x, out], S, [0, 1], l, h, 1.2);
  for (const x of [-4.65, -2.45, -.3]) light4([x, out], S, [0, 1], rows[4][0], rows[4][1], 1.25, true);
  for (const y of [15.95, 17.55]) box(mid, y, b + .24, bay[1] - bay[0] + .2, .22, .8, PALE);
  for (const [l, h] of rows) { light4([-7.3, b], S, [0, 1], l, h, 1.1); light4([2.9, b], S, [0, 1], l, h, 1.1); }

  // corner turrets: [x, z, across the flats / 2, parapet top, spire top, spire half width]
  for (const [x, z, r, top, tip, sr] of [[7.3, 7.2, 2.9, 22.5, 31.1, 2.45], [-8.8, 8.7, 1.5, 21.4, 26, 1.05]]) {
    const ring = (q, y) => Array.from({ length: 8 }, (_, i) => { const t = (i + .5) * Math.PI / 4, k = q / Math.cos(Math.PI / 8); return [x + k * Math.sin(t), y, z + k * Math.cos(t)]; });
    const band = (q0, y0, q1, y1, tint) => { const p = ring(q0, y0), q = ring(q1, y1); for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; g.quad(p[i], p[j], q[j], q[i], tint); } };
    band(r, 0, r, top, STONE); band(r + .16, top - .5, r + .16, top - .05, PALE); band(r + .16, top - .05, sr, top + .02, PALE);
    band(r + .01, top - .5, r + .16, top - .5, PALE);
    { const p = ring(sr, top + .02); for (let i = 0; i < 8; i++) g.tri(p[i], p[(i + 1) % 8], [x, tip, z], i % 2 ? SLATE : '#666461'); }
    for (const y of [15.95, 17.55, eave - .1]) { band(r + .13, y - .12, r + .13, y + .12, PALE); band(r + .13, y + .12, r, y + .14, PALE); }
    for (let i = 0; i < 8; i++) {
      const t = i * Math.PI / 4, o = [Math.sin(t), Math.cos(t)], u = [Math.cos(t), -Math.sin(t)], c = [x + o[0] * r, z + o[1] * r];
      if (c[0] < east + .05 && c[0] > -a - .05 && c[1] < b + .05) continue;
      for (const [l, h] of rows) light4(c, u, o, l, h, r > 2 ? 1.05 : .55, l > 17);
    }
  }
  // the other three sides, in the same rows
  for (const [l, h] of rows) {
    for (const z of [2.2, -1, -4.4, -7.8]) { light4([east, z], E, [1, 0], l, h, 1.1); light4([-a, z], W, [-1, 0], l, h, 1.1); }
    for (const x of [-7.4, -4.4, -1.5, 1.5, 4.4, 7.4]) light4([x, -b], N, [0, -1], l, h, 1.1);
  }
  box(east + .3, 1.7, -2.7, .7, 3.4, 2.6, PALE); box(east + .67, 1.5, -2.7, .06, 2.8, 1.5, DARK);
  for (const [x, z] of [[-4.4, -7.4], [5.6, -7.4]]) { box(x, 24, z, 1.5, 6.6, 1, STONE); box(x, 27.4, z, 1.75, .3, 1.25, PALE); }
}
