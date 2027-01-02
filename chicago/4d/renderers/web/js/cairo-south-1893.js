// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * cairo-south-1893.js — the side of the Street in Cairo that faces the Midway (T-4953).
 *
 * Official Views plate 103 looks at it from the south-east, past the corner of the Zoopraxographical
 * Hall. Its camera was solved against the coloured ground plan of 1893, and the walls below stand where
 * its sight lines cross that plan: a blank yard wall, the low wing with paired lights, the crested
 * mosque with a slim dome, and plain stuccoed houses with CAIRO painted high on the last. Backs and
 * depths that no photograph shows are plain. Camera and points:
 * data/traces/fairgrounds/1893/landmark-views/street-in-cairo.json.
 */
const { sin, cos, PI } = Math;
const C = Object.freeze({ wall: '#efe7d5', cream: '#e6d8bd', buff: '#cdb08a', cope: '#bda98a', roof: '#a48167', dark: '#2c2523', oak: '#6d4733', timber: '#4a3127', umber: '#5b4237', stone: '#b9a68b', dome: '#d8c9ab' });

// Metres east of E 3314 and north of N −11070.3: the frame the photograph was measured in.
export const SOUTH = Object.freeze({
  origin: [3314, -11070.3], yard: 3.78, wing: [0.4, 18, 7.9, 19.4, 6.56], body: [7.8, 19.3, 16.3, 23.6, 9.32], court: [14.9, 19.3, 20.4, 9.95],
  dome: [17.9, 23.3, 9.6, 0.64, 11.75, 12.3], minaret: [9.15, 22.3], house: [29.2, 6.72], plain: [24.3, 28.8, 1.9, 6.62],
});

export function drawCairoSouth({ face, box, lathe, lettering, light }) {
  const prism = (pts, y, h, wall, top = C.roof) => {              // pts counter-clockwise from above, as the plan reads
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const [a, b] = [pts[i], pts[(i + 1) % n]], c = Array.isArray(wall) ? wall[i] : wall;
      if (c) face(c, [a[0], y, a[1]], [b[0], y, b[1]], [b[0], h, b[1]], [a[0], h, a[1]]);
    }
    for (let i = 1; i < n - 1; i++) face(top, ...[pts[0], pts[i], pts[i + 1]].map(([x, z]) => [x, h, z]));
  };
  /** A coping on a wall top, a hand proud of it. */
  const cope = (a, b, f, t, h) => box(a - 0.06, b + 0.06, f - 0.06, t, h, h + 0.1, C.cope, C.cope);

  // One floor of street paving under the mosque and its yard.
  box(0.01, 19.37, 0.06, 26.57, 0, 0.125, '#d3b795', '#d3b795');
  // The yard wall, blank to the Midway, steps up once toward the houses.
  const Y = SOUTH.yard;
  box(0.06, 19.4, 0.03, 0.5, 0.1, Y, C.wall, C.cope);
  cope(0.12, 19.3, 0.09, 0.56, Y);
  box(19.6, 29.2, 0.16, 0.56, 0.1, 3.94, C.wall, C.cope);
  cope(19.66, 29.1, 0.22, 0.6, 3.94);
  grating(23.9, 25.2, 0.15, 3.0, 3.62);
  function grating(a, b, z, y, h, p) {
    const at = p ?? ((u, v, o) => [u, v, z - o]), n = light ? 2 : 5, m = light ? 1 : 3;
    const q = (c, l, r, lo, hi, o) => face(c, at(l, lo, o), at(r, lo, o), at(r, hi, o), at(l, hi, o));
    q(C.dark, a, b, y, h, 0.012);
    for (let i = 1; i < n; i++) { const u = a + (b - a) * i / n; q(C.umber, u - 0.02, u + 0.02, y, h, 0.03); }
    for (let i = 1; i <= m; i++) { const v = y + (h - y) * i / (m + 1); q(C.umber, a, b, v - 0.02, v + 0.02, 0.036); }
    for (const [l, r, lo, hi] of [[a - 0.06, a, y - 0.06, h + 0.06], [b, b + 0.06, y - 0.06, h + 0.06], [a, b, h, h + 0.06], [a, b, y - 0.06, y]]) q(C.oak, l, r, lo, hi, 0.05);
  }

  // The low wing: three pairs of round-headed lights to the south, two to the east, a vent over each.
  const [w0, w1, wf, wt, wh] = SOUTH.wing;
  box(w0, w1, wf, wt, 0.1, wh, C.wall, C.roof);
  box(w0 - 0.05, w1 + 0.06, wf - 0.07, wt, wh, wh + 0.14, C.cope, C.roof);
  const south = (u, y, o) => [u, y, wf - o], side = (u, y, o) => [w1 + o, y, u];
  function light2(at, u, y = 4.72, top = 5.36, r = 0.17) {
    const n = light ? 5 : 12, q = (c, ...p) => face(c, ...p.map(([a, b, o]) => at(a, b, o)));
    for (const s of [-1, 1]) {
      const x = u + s * 0.21, arc = (i, k) => [x - (r + k) * cos(PI * i / n), top + (r + k) * sin(PI * i / n), 0.02];
      q(C.dark, [x - r, y, 0.02], [x + r, y, 0.02], [x + r, top, 0.02], [x - r, top, 0.02]);
      for (let i = 1; i < n; i++) q(C.dark, [x + r, top, 0.02], arc(n - i, 0), arc(n - i - 1, 0));
      if (light) continue;
      for (let i = 0; i < n; i++) q(C.cope, arc(i, 0.045), arc(i, 0), arc(i + 1, 0), arc(i + 1, 0.045));
      q(C.stone, [x - r, y, 0.03], [x - r + 0.05, y, 0.03], [x - r + 0.05, top, 0.03], [x - r, top, 0.03]);
      q(C.umber, [x - 0.012, y, 0.034], [x + 0.012, y, 0.034], [x + 0.012, top + r, 0.034], [x - 0.012, top + r, 0.034]);
    }
    disc(at, u, 5.79, 0.185);
  }
  function disc(at, u, y, r) {
    const n = light ? 8 : 16, p = (i, k) => at(u + k * cos(2 * PI * i / n), y + k * sin(2 * PI * i / n), 0.02);
    for (let i = 1; i < n - 1; i++) face(C.dark, p(0, r), p(i, r), p(i + 1, r));
    if (!light) for (let i = 0; i < n; i++) face(C.cope, p(i, r), p(i, r + 0.05), p(i + 1, r + 0.05), p(i + 1, r));
  }
  for (const u of [14.67, 15.73, 16.87]) light2(south, u);
  for (const u of [11.0, 17.25]) light2(side, u);
  disc(side, 14.05, 5.16, 0.17);
  // A dark tarred skylight house on the wing's roof, its lantern eight-sided under a flat cap.
  {
    const a = 7.9, b = 14.6, f = 11.6, t = 15.9, y = wh + 0.14;
    face(C.timber, [a, y, f], [b, y, f], [b, 7.16, f], [a, 7.62, f]);
    face(C.timber, [b, y, f], [b, y, t], [b, 7.16, t], [b, 7.16, f]);
    face(C.timber, [a, y, t], [a, y, f], [a, 7.62, f], [a, 7.62, t]);
    face(C.timber, [b, y, t], [a, y, t], [a, 7.62, t], [b, 7.16, t]);
    face(C.umber, [a - 0.2, 7.63, f - 0.22], [b + 0.2, 7.14, f - 0.22], [b + 0.2, 7.14, t], [a - 0.2, 7.63, t]);
    face(C.oak, [a - 0.2, 7.5, f - 0.22], [b + 0.2, 7.02, f - 0.22], [b + 0.2, 7.14, f - 0.22], [a - 0.2, 7.63, f - 0.22]);
    lathe(11.35, 13.5, [[7.35, 1.28], [8.32, 1.28, C.timber], [8.36, 1.55, C.umber], [8.5, 1.55, C.oak], [8.62, 0.01, C.umber]], 8, PI / 8);
    if (!light) for (let j = 0; j < 8; j++) {
      const t0 = j * PI / 4, e = 1.28 * cos(PI / 8) + 0.012, q = (u, v) => [11.35 + e * sin(t0) + u * cos(t0), v, 13.5 - e * cos(t0) + u * sin(t0)];
      face(C.dark, q(-0.36, 7.68), q(0.36, 7.68), q(0.36, 8.22), q(-0.36, 8.22));
    }
  }

  // The mosque: a blank west part, a wall standing back at the east, both crested.
  const [b0, b1, bf, bt, bh] = SOUTH.body, [c0, c1, cf, ch] = SOUTH.court;
  box(b0, c0, bf, bt, 0.1, bh, C.wall, C.roof);
  box(c0, c1, cf, bt, 0.1, ch - 0.16, C.cream, C.roof);
  box(c0 - 0.28, c0, bf, bt, bh, ch - 0.16, C.cream, C.cope);
  box(b0, c0, bf - 0.05, bf + 0.25, bh, bh + 0.1, C.cope, C.cope);
  box(c0 - 0.3, c1 + 0.04, cf - 0.05, cf + 0.24, ch - 0.16, ch, C.cope, C.cope);
  // the raking wall that runs down from the crest at the east corner
  face(C.cream, [c1, 6.7, 14.2], [c1, 6.7, cf], [c1, ch, cf], [c1, 7.0, 14.2]);
  face(C.cream, [c1 - 0.3, 6.7, cf], [c1 - 0.3, 6.7, 14.2], [c1 - 0.3, 7.0, 14.2], [c1 - 0.3, ch, cf]);
  face(C.cope, [c1 - 0.3, 7.0, 14.2], [c1, 7.0, 14.2], [c1, ch, cf], [c1 - 0.3, ch, cf]);
  face(C.cope, [c1 - 0.3, 6.7, 14.2], [c1, 6.7, 14.2], [c1, 7.0, 14.2], [c1 - 0.3, 7.0, 14.2]);
  box(c1 - 0.3, c1, 14.2, cf, 0.1, 6.7, C.wall, C.cope);
  // Cresting: a stem, two side leaves and a pointed middle one.
  function crest(at, from, to, y) {
    const n = Math.round(Math.abs(to - from) / 0.42), s = (to - from) / n;
    for (let i = 0; i < n; i++) {
      const u = from + s * (i + 0.5), leaf = light ? [[-0.13, 0.05], [0.13, 0.05], [0, 0.5]]
        : [[-0.07, 0], [0.07, 0], [0.07, 0.13], [0.17, 0.2], [0.15, 0.31], [0.08, 0.3], [0, 0.52], [-0.08, 0.3], [-0.15, 0.31], [-0.17, 0.2], [-0.07, 0.13]];
      const p = leaf.map(([a, b]) => at(u + a, y + b)), m = at(u, y + 0.2);
      if (light) { face(C.cream, ...p); face(C.cream, ...p.slice().reverse()); continue; }
      p.forEach((a, k) => { const b = p[(k + 1) % p.length]; face(C.cream, m, a, b); face(C.cope, m, b, a); });
    }
  }
  crest((u, y) => [u, y, cf + 0.02], c0 - 0.2, c1, ch);
  crest((u, y) => [c0 - 0.14, y, u], bf + 0.1, cf, ch - 0.16);
  crest((u, y) => [b0 + 0.06, y, u], bf, bt - 0.1, bh);
  crest((u, y) => [u, y, bt - 0.1], b0, c1, bh);
  // The dome is small: barely wider than a man is tall.
  const [dx, dz, dy, dr, dt, tip] = SOUTH.dome, rows = [[dy, dr], [dy + 0.95, dr, C.cream], [dy + 1, dr + 0.06, C.cope], [dy + 1.06, dr, C.cope]];
  const n = light ? 4 : 9, foot = dy + 1.06;
  for (let i = 1; i <= n; i++) { const t = i / n * PI / 2; rows.push([foot + (dt - foot) * sin(t), i === n ? 0.045 : Math.max(0.05, dr * cos(t) ** 0.82), C.dome]); }
  rows.push([dt + 0.08, 0.04, C.oak], [dt + 0.16, 0.085, C.oak], [dt + 0.24, 0.035, C.oak], [dt + 0.32, 0.06, C.oak], [tip, 0, C.oak]);
  lathe(dx, dz, rows, light ? 10 : 20);
  // Stove pipes and cisterns on the roofs.
  for (const [x, z, h, r, y] of [[16.1, 10.2, 10.0, 0.09, wh], [18.6, 12, 8.5, 0.08, 0.1]]) lathe(x, z, [[y, r], [h, r, C.timber], [h + 0.02, 0, C.dark]], light ? 6 : 10);
  for (const [x, z, y, h] of [[13.9, 9.2, wh + 0.14, 0.78], [25.3, 2.5, 6.72, 0.7]]) lathe(x, z, [[y, 0.27], [y + h / 2, 0.33, C.umber], [y + h, 0.28, C.umber], [y + h, 0, C.dark]], light ? 8 : 14);

  // The houses east of the mosque step forward to the last, which stands on the Midway itself.
  const slant = (z) => 34.0 - (z - 0.15) * 0.247;
  const [h0, hh] = SOUTH.house, [p0, p1, pf, ph] = SOUTH.plain;
  prism([[22.3, 5.8], [p0, 5.8], [p0, 9.9], [22.3, 9.9]], 0.1, 6.5, [C.cream, C.cream, null, C.cream]);
  grating(22.9, 23.55, 5.79, 4.55, 5.95);
  prism([[p0, pf], [h0, pf], [h0, 9.9], [p0, 9.9]], 0.1, ph, [C.wall, null, null, C.wall]);
  cope(p0, h0, pf, pf + 0.3, ph);
  prism([[h0, 0.18], [slant(0.18) - 0.05, 0.18], [slant(9.9) - 0.05, 9.9], [h0, 9.9]], 0.1, hh, [C.wall, C.wall, null, C.wall]);
  box(h0 - 0.05, slant(0.18) - 0.12, 0.14, 0.45, hh, hh + 0.12, C.cope, C.cope);
  grating(29.57, 30.07, 0.17, 5.44, 6.3); grating(30.57, 31.07, 0.17, 5.43, 6.29);
  if (!light) grating(32.1, 32.6, 0.17, 5.43, 6.29);
  grating(29.6, 30.6, 0.17, 3.0, 3.72);
  lettering(face, 'CAIRO', 31.12, 4.2, 0.165, 3.15, 0.6, C.dark, 'roman');
  // Taller houses behind them, along the mosque's court.
  prism([[21.4, 9.9], [slant(16.5), 9.9], [slant(16.5), 16.5], [21.4, 16.5]], 0.1, 7.75, C.cream);
  prism([[26.9, 10.3], [29.8, 10.3], [29.8, 16], [26.9, 16]], 7.75, 8.92, C.wall);
  for (const z of [10.3, 16]) { const q = [[26.2, 7.75, z], [26.9, 7.75, z], [26.9, 8.92, z]]; face(C.wall, ...(z < 11 ? q : q.reverse())); }
  face(C.cope, [26.2, 7.75, 10.3], [26.9, 8.92, 10.3], [26.9, 8.92, 16], [26.2, 7.75, 16]);
  box(21.5, 23.4, 11.5, 16, 7.75, 8.55, C.cream, C.roof);
  for (const x of [22.1, 22.9]) grating(x - 0.14, x + 0.14, 11.49, 7.95, 8.32);
  grating(28.1, 29.3, 10.29, 7.95, 8.5);
}
