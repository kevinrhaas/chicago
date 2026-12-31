// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * krupp-1893.js — the Krupp Gun pavilion at the 1893 fair (T-4616).
 *
 * The record's rectangle and four equal corner towers were drawn as a plain hall. Official Views
 * of the World's Columbian Exposition, plate 87 ("The Krupp Building"), shows the end toward the
 * convent of La Rábida from across the inlet, and plate 84 shows the same end behind the convent:
 *
 *   - a low castle range in grey stone-coloured staff, rusticated below, with tall square-headed
 *     windows in groups, a belt course, and a battlemented parapet hung with shields;
 *   - two round-arched portals in that front, each under a scrolled gable carrying an eagle, and
 *     a third beside the tower on the lake side;
 *   - at the lake corner a tall square tower: a great arched lattice window below, a carved
 *     achievement of arms on the shaft, KRUPP lettered on each face of a corbelled top between
 *     four ball-capped corner turrets, a low pyramid roof;
 *   - behind the range and toward the other corner, the gun hall's end: three glazed bays under
 *     a low arched gable lettered DEUTSCHLAND; a slim turret under a bell-cast roof at that corner;
 *   - between tower and hall a lower hipped roof with a chimney.
 *
 * What is ours (L-1893-krupp-4616): every dimension, read off the plate against the record's
 * 34 m front and its heights; the two long sides beyond the tower and the far end, which no
 * picture found shows, repeat the front's range; the far corners carry the slim turret. The
 * record's rectangle is unchanged.
 */
import { facadeKit, endFirst } from './facade-frame-1893.js';
import { lettering } from './fair-signs-1893.js';

export const KRUPP = Object.freeze({
  sill: 2.4, head: 5.3, belt: 5.9, deck: 7.3, parapet: 8.2,   // the low range
  tower: { side: 5.8, back: 2.2, base: 10, shaft: 18, top: 21 },
  turret: { side: 4.1, eave: 13.6, apex: 19.4 },
  hall: { width: 16, inset: 3.9, setback: 5.5, spring: 12.9 },
  portals: [[8.3, .95, 3.9], [15, 1.25, 4.4]],                // [along the front from the lake corner, half width, crown]
});

const STONE = '#cdc3aa', TRIM = '#ddd4bd', SHADE = '#b6ab92', DARK = '#9b917b', SLATE = '#756b61';
const BRONZE = '#514334', LETTER = '#f6f1e4', SHIELD = ['#9a3b2f', '#e9d9a0', '#2f4a6b', '#3d3a36'];

export function drawKrupp(record, datum, bottom, api) {
  const { light, strip, slab } = api;
  const kit = facadeKit(api, datum), { Y } = kit, K = KRUPP;
  const body = record.parts[0], top = body.height_m, towerTop = record.parts[1]?.height_m ?? 23.6;
  const mid = body.pts.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4], [0, 0]);
  // side 0 is the end toward the convent (north-west); it runs from the lake corner to the west one
  const ring = endFirst(body.pts, [mid[0] - 1000, mid[1] + 1000]);
  const sides = kit.frames(ring), front = sides[0], foot = bottom - datum;
  const W = front.len, L = sides[1].len;
  // plan coordinates: x along the front from the lake corner, z back from the front
  const at = (x, z) => front.P(x, -z);
  const letters = (f, text, x, y, d, width, height, tint) =>
    lettering((c, a, b, p, q) => f.face(c, a, b, p, q), text, x, y, d, width, height, tint, light ? 'sans' : 'block');

  // ---- the low range: a stretch of wall between two stations ----
  function windowsRun(f, l, r) {
    const n = Math.max(1, Math.round((r - l) / 1.25)), w = (r - l) / n;
    for (let i = 0; i < n; i++) {
      const x = l + (i + .5) * w;
      f.wall(l + i * w, l + (i + 1) * w, foot, K.belt, STONE, 0, { x, w: Math.min(.4, w * .36), y0: K.sill, y1: K.head, rec: .3, jamb: SHADE });
      if (!light) f.block(x - .52, x + .52, 0, .12, K.sill - .15, K.sill, TRIM, true);
    }
  }
  function parapet(f, l, r, seed = 0) {
    f.block(l, r, 0, .16, K.belt, K.belt + .3, TRIM, true);
    f.panel(l, r, K.belt + .3, K.deck + .1, STONE);
    f.block(l, r, 0, .12, K.deck + .1, K.deck + .3, TRIM, true);
    if (light) {
      f.panel(l, r, K.deck + .3, K.parapet, STONE);
      strip(f.P(r, -.4), f.P(l, -.4), Y(K.deck), Y(K.parapet), STONE);
      f.up(l, r, K.parapet, -.4, 0, TRIM);
      return;
    }
    const n = Math.max(1, Math.round((r - l) / 1.5)), w = (r - l) / n;
    for (let i = 0; i < n; i++) {
      const a = l + i * w, m = a + w * .5, b = a + w;
      // a merlon and the lower crenel beside it, both a wall thick
      f.box(a, m, -.4, 0, K.deck + .3, K.parapet, STONE);
      f.box(m, b, -.4, 0, K.deck + .3, K.parapet - .42, STONE);
      const tint = SHIELD[(i + seed) % SHIELD.length], x = a + w * .25;
      f.face(tint, [x - .2, K.parapet - .2, .03], [x - .2, K.parapet - .55, .03], [x, K.parapet - .78, .03], [x + .2, K.parapet - .55, .03], [x + .2, K.parapet - .2, .03]);
    }
  }
  function ball(f, x, h, r = .28) {
    const c = f.P(x, -.2), n = light ? 6 : 8;
    kit.turned(c, [[h, .12], [h + r * .3, r * .72], [h + r, r], [h + r * 1.7, r * .72], [h + r * 2, 0]], n, TRIM);
  }
  function pier(f, x) {
    f.block(x - .3, x + .3, 0, .16, foot, K.parapet + .12, TRIM);
    if (!light) ball(f, x, K.parapet + .12);
  }
  function eagle(f, x, h, s) {
    f.box(x - .2 * s, x + .2 * s, -.2 * s, .2 * s, h, h + .7 * s, BRONZE);
    f.box(x - .14 * s, x + .14 * s, .1 * s, .36 * s, h + .62 * s, h + .9 * s, BRONZE);
    for (const side of [-1, 1]) {
      const w = [[x + side * .15 * s, h + .25 * s, 0], [x + side * 1.25 * s, h + .95 * s, 0], [x + side * 1.1 * s, h + .5 * s, 0], [x + side * .2 * s, h + .62 * s, 0]];
      const order = side > 0 ? [w[0], w[2], w[1], w[3]] : [w[0], w[3], w[1], w[2]];
      f.face(BRONZE, ...order); f.face(BRONZE, ...order.slice().reverse());
    }
  }
  // A portal: a round arch in a bay that steps forward, a scrolled gable over the parapet, an eagle.
  function portal(f, x, half, crown) {
    const hw = half + 1.05, d = .5, gable = K.parapet + 1.1 + half * .9;
    f.left(x - hw, 0, d, foot, K.parapet, STONE); f.right(x + hw, 0, d, foot, K.parapet, STONE);
    f.wall(x - hw, x + hw, foot, K.belt, STONE, d, { x, w: half, y0: .05, y1: crown, arch: true, fill: 'door', rec: .7, jamb: SHADE });
    f.block(x - hw, x + hw, d, d + .14, K.belt, K.belt + .3, TRIM, true);
    f.panel(x - hw, x + hw, K.belt + .3, K.parapet, STONE, d);
    f.up(x - hw, x + hw, K.parapet, -.4, d, TRIM);
    strip(f.P(x + hw, -.4), f.P(x - hw, -.4), Y(K.deck), Y(K.parapet), STONE);
    // keystone cartouche and the scrolled gable
    f.face(BRONZE, [x - .32, crown + .15, d + .06], [x, crown - .18, d + .06], [x + .32, crown + .15, d + .06], [x + .26, crown + .75, d + .06], [x - .26, crown + .75, d + .06]);
    // fanned from the middle of its foot, where the whole outline can be seen from
    const outline = [[0, K.parapet], [hw, K.parapet], [hw * .82, K.parapet + .55], [hw * .5, K.parapet + .75], [hw * .42, gable - .5], [.3, gable], [-.3, gable], [-hw * .42, gable - .5], [-hw * .5, K.parapet + .75], [-hw * .82, K.parapet + .55], [-hw, K.parapet]];
    f.face(STONE, ...outline.map(([u, h]) => [x + u, h, d]));
    f.face(STONE, ...[outline[0], ...outline.slice(1).reverse()].map(([u, h]) => [x + u, h, d - .45]));
    for (let i = 1; i + 1 < outline.length; i++) {
      const [u0, h0] = outline[i], [u1, h1] = outline[i + 1];
      f.face(TRIM, [x + u0, h0, d], [x + u0, h0, d - .45], [x + u1, h1, d - .45], [x + u1, h1, d]);
    }
    if (!light) {
      for (const s of [-1, 1]) ball(f, x + s * (hw - .3), K.parapet + .5, .24);
      eagle(f, x, gable, half > 1 ? 1.15 : .85);
    }
  }
  /** One side of the range between l and r, with portals at the given stations [x, half, crown]. */
  function range(f, l, r, portals, seed) {
    let x = l;
    const stops = portals.slice().sort((a, b) => a[0] - b[0]);
    for (const [px, half, crown] of stops) {
      const hw = half + 1.05;
      section(f, x, px - hw, seed); portal(f, px, half, crown); x = px + hw;
    }
    section(f, x, r, seed);
  }
  function section(f, l, r, seed) {
    if (r - l < .3) return;
    if (r - l < 3) { f.panel(l, r, foot, K.belt, STONE); parapet(f, l, r, seed); f.block(l, r, 0, .1, foot, .9, TRIM); return; }
    // groups of four windows between piers
    const groups = Math.max(1, Math.round((r - l) / 4.3)), w = (r - l) / groups;
    for (let i = 0; i < groups; i++) {
      const a = l + i * w, b = a + w;
      f.panel(a, a + .3, foot, K.belt, STONE); f.panel(b - .3, b, foot, K.belt, STONE);
      windowsRun(f, a + .3, b - .3);
      parapet(f, a, b, seed + i);
      if (i) pier(f, a);
    }
    f.block(l, r, 0, .1, foot, .9, TRIM);
  }

  // the range passes in front of the tower on the convent side; on the lake side the tower
  // comes down to the ground (plate 87)
  const T = K.tower.side, S = K.turret.side, B = K.tower.back;
  range(front, 0, W - S, K.portals, 0);
  range(sides[1], S, L - S, [[L / 2, 1.1, 4.1]], 1);
  range(sides[2], S, W - S, [[W / 2, 1.25, 4.4]], 2);
  range(sides[3], S, L - T - B, [[L - T - B - 4.2, .95, 3.9]], 3);
  section(sides[3], L - B, L, 3);
  slab(ring, Y(K.deck), '#8f8676');

  // ---- the gun hall: a low arched roof over glazed walls, DEUTSCHLAND on the front gable ----
  const H = K.hall, x1 = W - H.inset, x0 = x1 - H.width, z0 = H.setback, z1 = L - H.setback;
  const rise = top - H.spring, hallRing = [at(x0, z0), at(x1, z0), at(x1, z1), at(x0, z1)];
  const hall = kit.frames(hallRing); // 0: front end (x0 to x1), 1: west side, 2: far end, 3: lake side
  const arc = (t) => H.spring + rise * (1 - (2 * t - 1) ** 2);
  const segs = light ? 6 : 12;
  function hallEnd(f, name) {
    const bays = 3, w = f.len / bays;
    for (let i = 0; i < bays; i++) {
      f.wall(i * w, (i + 1) * w, K.deck, H.spring - .5, STONE, 0, { x: (i + .5) * w, w: w / 2 - .55, y0: K.deck + 1.2, y1: H.spring - 1, rec: .3, jamb: SHADE });
      f.block(i * w - .3, i * w + .3, 0, .2, K.deck, H.spring - .5, TRIM);
    }
    f.block(f.len - .3, f.len + .02, 0, .2, K.deck, H.spring - .5, TRIM);
    f.block(0, f.len, 0, .24, H.spring - .5, H.spring - .2, TRIM, true);
    f.panel(0, f.len, H.spring - .2, H.spring, STONE);
    for (let i = 0; i < segs; i++) {
      const a = i / segs, b = (i + 1) / segs;
      f.face(STONE, [a * f.len, H.spring, 0], [b * f.len, H.spring, 0], [b * f.len, arc(b), 0], [a * f.len, arc(a), 0]);
      // the moulded edge of the gable
      f.face(TRIM, [a * f.len, arc(a) - .3, .22], [b * f.len, arc(b) - .3, .22], [b * f.len, arc(b), .22], [a * f.len, arc(a), .22]);
      f.face(TRIM, [a * f.len, arc(a), .22], [b * f.len, arc(b), .22], [b * f.len, arc(b), 0], [a * f.len, arc(a), 0]);
    }
    if (name) letters(f, name, f.len / 2, H.spring + .3, .05, f.len * .62, .78, '#4a4237');
  }
  hallEnd(hall[0], 'DEUTSCHLAND'); hallEnd(hall[2], null);
  for (const f of [hall[1], hall[3]]) {
    const bays = Math.max(2, Math.round(f.len / 5)), w = f.len / bays;
    for (let i = 0; i < bays; i++) {
      f.wall(i * w, (i + 1) * w, K.deck, H.spring, STONE, 0, light ? null : { x: (i + .5) * w, w: w / 2 - .6, y0: K.deck + 1.3, y1: H.spring - .9, rec: .25, jamb: SHADE });
      if (!light) f.block(i * w - .25, i * w + .25, 0, .16, K.deck, H.spring, TRIM);
    }
    f.block(0, f.len, 0, .3, H.spring - .2, H.spring + .05, TRIM, true);
  }
  for (let i = 0; i < segs; i++) {
    const a = i / segs, b = (i + 1) / segs, xa = x0 + a * H.width, xb = x0 + b * H.width;
    strip(at(xa, z1), at(xa, z0), Y(arc(a)), Y(arc(b)), SLATE, at(xb, z0), at(xb, z1));
  }

  // ---- between tower and hall: a lower hipped roof and its chimney ----
  const r0 = 3.4, r1 = x0, rz0 = B + T, rz1 = L - H.setback, eave = 9.6, ridge = 12.6, half = (r1 - r0) / 2;
  const low = kit.frames([at(r0, rz0), at(r1, rz0), at(r1, rz1), at(r0, rz1)]);
  low.forEach((f, i) => {
    f.panel(0, f.len, K.deck, eave, STONE);
    if (i % 2) f.face(SLATE, [0, eave, 0], [f.len, eave, 0], [f.len - half, ridge, -half], [half, ridge, -half]);
    else f.face(SLATE, [0, eave, 0], [f.len, eave, 0], [f.len / 2, ridge, -half]);
  });
  const [stack] = kit.shaft(at((r0 + r1) / 2 + 1.2, rz0 + 9), .55, [front.P(1)[0] - front.P(0)[0], front.P(1)[1] - front.P(0)[1]]);
  stack.box(0, stack.len, -stack.len, 0, ridge - 1.4, 17.2, '#8a7a66');
  stack.box(-.1, stack.len + .1, -stack.len - .1, .1, 17.2, 17.5, TRIM);

  // ---- the tower at the lake corner ----
  const along = [front.P(1)[0] - front.P(0)[0], front.P(1)[1] - front.P(0)[1]];
  const Tw = K.tower, tc = at(T / 2, B + T / 2);
  const outer = (i) => i === 3; // shaft side 3 (the lake side) stands on the ground; the others rise from the deck
  kit.shaft(tc, T / 2, along).forEach((f, i) => {
    // base stage: rusticated, a great arched lattice window on the two outward faces
    const lo = outer(i) ? foot : K.deck;
    f.wall(0, f.len, lo, Tw.base, STONE, 0, outer(i) ? { x: f.len / 2, w: 1.15, y0: 2.4, y1: 8.6, arch: true, rec: .45, jamb: SHADE } : null);
    if (outer(i)) { f.block(0, f.len, 0, .12, foot, .9, TRIM); if (!light) f.block(f.len / 2 - 1.5, f.len / 2 + 1.5, 0, .3, 2.15, 2.4, TRIM, true); }
    f.block(-.25, f.len + .25, 0, .25, Tw.base, Tw.base + .4, TRIM, true);
    f.panel(0, f.len, Tw.base + .4, Tw.shaft, STONE);
    // the achievement of arms on the two faces the plate shows: a shield and wheel under a crown
    if ((i === 0 || i === 3) && !light) {
      const x = f.len / 2, h = 13.6, d = .12;
      f.face(BRONZE, [x - 1.25, h + 1.5, d], [x - 1.25, h - .4, d], [x, h - 1.9, d], [x + 1.25, h - .4, d], [x + 1.25, h + 1.5, d]);
      const ringPts = Array.from({ length: 10 }, (_, k) => [x + .62 * Math.cos(2 * Math.PI * k / 10), h + .2 + .62 * Math.sin(2 * Math.PI * k / 10), d + .06]);
      f.face('#8b7a55', ...ringPts);
      f.box(x - .7, x + .7, d, d + .2, h + 1.6, h + 2.2, BRONZE);
      f.box(x - 1.9, x - 1.4, 0, d + .1, h - .6, h + 1.1, BRONZE); f.box(x + 1.4, x + 1.9, 0, d + .1, h - .6, h + 1.1, BRONZE);
    }
  });
  // the corbelled top with KRUPP on each face, four ball-capped corner turrets, a low pyramid
  const lip = .4, crownSides = kit.shaft(tc, T / 2 + lip, along);
  crownSides.forEach((f) => {
    for (let k = 0; k < 3; k++) f.block(0, f.len, -lip, -lip + (k + 1) * lip / 3, Tw.shaft + k * .28, Tw.shaft + (k + 1) * .28, TRIM, k === 0);
    f.panel(0, f.len, Tw.shaft + .84, Tw.top, STONE);
    f.panel(.9, f.len - .9, Tw.shaft + 1.15, Tw.top - .55, DARK, .03);
    letters(f, 'KRUPP', f.len / 2, Tw.shaft + 1.45, .07, f.len - 2.4, .9, LETTER);
    f.block(-.1, f.len + .1, 0, .14, Tw.top - .3, Tw.top, TRIM, true);
  });
  const [capSide] = crownSides;
  capSide.cap(0, capSide.len, -capSide.len, 0, Tw.top, towerTop, SLATE, .6);
  for (const [sx, sz] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    const c = at(sx ? T + lip : -lip, B + (sz ? T + lip : -lip)), n = light ? 6 : 10;
    kit.turned(c, [[Tw.shaft - .7, .1], [Tw.shaft + .3, .5], [Tw.top + .3, .5], [Tw.top + .4, .62], [Tw.top + .55, .62], [Tw.top + 1.05, .14]], n, TRIM);
    kit.turned(c, [[Tw.top + 1, .08], [Tw.top + 1.14, .24], [Tw.top + 1.36, .3], [Tw.top + 1.58, .24], [Tw.top + 1.7, 0]], n, TRIM);
  }
  kit.turned(tc, [[towerTop - .3, .09], [towerTop + 4.6, .05], [towerTop + 4.7, 0]], 5, '#6a5f4c');

  // ---- the slim turrets at the other corners: a bell-cast roof and a ball ----
  const Tu = K.turret;
  for (const [cx, cz] of [[W - S / 2, S / 2], [W - S / 2, L - S / 2], [S / 2, L - S / 2]]) {
    const c = at(cx, cz), faces = kit.shaft(c, S / 2, along);
    faces.forEach((f) => {
      f.panel(0, f.len, foot, K.parapet, STONE);
      f.block(-.12, f.len + .12, 0, .14, K.parapet, K.parapet + .3, TRIM, true);
      f.wall(0, f.len, K.parapet + .3, Tu.eave, STONE, 0, light ? null : { x: f.len / 2, w: .28, y0: 9.4, y1: 11.6, arch: true, rec: .25, jamb: SHADE });
      f.block(-.2, f.len + .2, 0, .2, Tu.eave - .3, Tu.eave, TRIM, true);
      f.block(0, f.len, 0, .1, foot, .9, TRIM);
    });
    const [f] = faces, h = S / 2 + .3;
    // bell-cast: a flared skirt, then the spire
    const rows = [[Tu.eave, h], [Tu.eave + .9, h * .62], [Tu.eave + 1.9, h * .46], [Tu.apex, .1]];
    for (let k = 1; k < rows.length; k++) {
      const [h0, a0] = rows[k - 1], [h1, a1] = rows[k], m = f.len / 2;
      const q0 = [[m - a0, -m + a0], [m + a0, -m + a0], [m + a0, -m - a0], [m - a0, -m - a0]];
      const q1 = [[m - a1, -m + a1], [m + a1, -m + a1], [m + a1, -m - a1], [m - a1, -m - a1]];
      for (let e = 0; e < 4; e++) {
        const n = (e + 1) % 4;
        strip(f.P(...q0[e]), f.P(...q0[n]), Y(h0), Y(h1), SLATE, f.P(...q1[n]), f.P(...q1[e]));
      }
    }
    kit.turned(c, [[Tu.apex - .1, .08], [Tu.apex + .15, .26], [Tu.apex + .42, .3], [Tu.apex + .7, .2], [Tu.apex + 1.9, .03], [Tu.apex + 2, 0]], light ? 5 : 8, TRIM);
  }
}
