// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * fork-south-1893.js — three buildings at the south side of the Midway by the Ferris Wheel (T-4953).
 *
 * Official Views of the World's Columbian Exposition, plate 91 (from the south-west, above the roofs)
 * and plate 105 (from the west) show them:
 *
 *   - the Fire and Guard Station: a white two-storey block under a bracketed cornice and a balustrade,
 *     plain on three sides with a ball at the corners, and tall turned finials with poles on the Midway. Groups of three arched lights over tall engine doors and little gabled porches on the
 *     Midway; single arched windows over a rusticated storey on the west; eight arched windows south;
 *   - the building for the model of St. Peter's: one white storey in Corinthian pilasters, with a
 *     cornice, a balustrade and low hipped roofs behind it;
 *   - the French Cider Press: an oval shelter on rustic posts under a great shingled roof whose eave
 *     lifts in low curves over its openings.
 *
 * Their plans follow the coloured ground plan of the Midway. Heights come from plate 91 with its
 * camera fitted to the wheel. The sides no plate shows, the interiors and all colours are ours.
 */
import { facadeKit } from './facade-frame-1893.js';
import { lettering } from './fair-signs-1893.js';
import { roofFlag } from './roof-cloth-1893.js';

const WHITE = '#f4f0e5', PALE = '#ebe4d3', SHADE = '#cfc2a8', DARK = '#3a3430', ROOF = '#7f7a70', TAR = '#8b8678';

/** Cornice, modillions and a balustrade with pedestals round a ring of frames. */
function crown(kit, f, { y, top, out = .55, step = 3.2, ball = false, tall = false, light }) {
  const brackets = Math.round(f.len / .62);
  f.block(-.12, f.len + .12, 0, .12, y - .95, y - .72, WHITE, true);
  if (!light) for (let i = 0; i <= brackets; i++) { const x = i * f.len / brackets; f.block(x - .09, x + .09, .1, out * .85, y - .42, y - .2, SHADE, true); }
  f.block(-.2, f.len + .2, 0, .2, y - .5, y - .2, PALE, true);
  f.block(-out, f.len + out, 0, out, y - .2, y, WHITE, true);
  const n = Math.max(2, Math.round(f.len / step)), rail = top - .14;
  f.box(0, f.len, -.3, 0, y, y + .28, WHITE);
  f.box(0, f.len, -.28, -.02, rail - .1, rail, WHITE); f.down(0, f.len, rail - .1, -.28, -.02, PALE);
  for (let i = 0; i < n; i++) {
    const x = i * f.len / n, next = (i + 1) * f.len / n;
    f.box(x - .22, x + .22, -.37, .07, y, top, WHITE);
    f.box(x - .28, x + .28, -.43, .13, top - .1, top + .02, WHITE);
    if (tall && (i === 1 || i === 3)) {
      // a broad pedestal, a turned base in leaves and a tall flagpole (plate 91)
      f.box(x - .46, x + .46, -.61, .31, y, top + .1, WHITE); f.box(x - .54, x + .54, -.69, .39, top + .1, top + .24, WHITE);
      kit.turned(f.P(x, -.15), light ? [[top + .24, .44], [top + 1, .4], [top + 1.9, .07], [top + 7.2, .04]]
        : [[top + .24, .36], [top + .4, .5], [top + .66, .56], [top + .8, .4], [top + 1, .3], [top + 1.12, .46], [top + 1.3, .44], [top + 1.5, .22], [top + 1.72, .16], [top + 1.86, .2], [top + 1.98, .08], [top + 7.1, .045], [top + 7.16, .11], [top + 7.3, .11], [top + 7.38, 0]], light ? 6 : 12, WHITE);
      if (!light) for (let k = 0; k < 8; k++) {             // leaves curling out of the base
        const a = Math.PI * k / 4, c0 = f.P(x, -.15), at = (r, q) => [c0[0] + r * Math.cos(a) - q * Math.sin(a), c0[1] + r * Math.sin(a) + q * Math.cos(a)];
        const g = kit.frame(at(.5, -.11), at(.5, .11));
        g.face(PALE, [0, top + .44, 0], [.22, top + .44, 0], [.18, top + .86, .16], [.04, top + .86, .16]); g.face(SHADE, [.04, top + .86, .16], [.18, top + .86, .16], [.11, top + .72, .26]);
      }
    } else if (ball && !i) kit.turned(f.P(x, -.15), [[top, .1], [top + .08, .2], [top + .26, .32], [top + .46, .32], [top + .62, .18], [top + .68, 0]], light ? 6 : 12, WHITE);
    if (light) { for (let k = 1; k < 5; k++) { const c = x + .22 + (next - x - .44) * k / 5; f.panel(c - .07, c + .07, y + .28, rail - .1, WHITE, -.15); f.panel(c + .07, c - .07, y + .28, rail - .1, WHITE, -.16); } continue; }
    const m = Math.round((next - x - .44) / .31), h = rail - .1 - y - .28;
    for (let k = 0; k < m; k++) {
      const c = x + .22 + (k + .5) * (next - x - .44) / m;
      kit.turned(f.P(c, -.15), [[y + .28, .055], [y + .28 + h * .32, .085], [y + .28 + h * .7, .045], [y + .28 + h, .06]], 5, WHITE);
    }
  }
}

/** A round column or a three-quarter shaft with its base and a leafed capital. */
function column(kit, c, lo, hi, r, light, leafed = true) {
  const n = light ? 6 : 12;
  kit.turned(c, [[lo, r * 1.35], [lo + r * .5, r * 1.35], [lo + r * .8, r], [hi - r * 2.6, r * .86], [hi - r * 2.5, r * 1.05], [hi - r * 2.3, r * .9], [hi - r * .6, r * 1.4], [hi - r * .2, r * 1.55], [hi, r * 1.55]], n, WHITE);
  if (light || !leafed) return;
  for (let k = 0; k < 8; k++) {
    const a = Math.PI * k / 4, at = (q, d) => [c[0] + Math.cos(a) * d - Math.sin(a) * q, c[1] + Math.sin(a) * d + Math.cos(a) * q];
    const g = kit.frame(at(-r * .3, r * .95), at(r * .3, r * .95));
    g.face(PALE, [0, hi - r * 2.2, 0], [r * .6, hi - r * 2.2, 0], [r * .5, hi - r * 1.1, r * .42], [r * .1, hi - r * 1.1, r * .42]);
    g.face(SHADE, [r * .1, hi - r * 1.1, r * .42], [r * .5, hi - r * 1.1, r * .42], [r * .3, hi - r * 1.3, r * .6]);
  }
}

function fireStation(record, datum, bottom, api) {
  // Drawn at the twelve metres plate 91 gives its balustrade, and stretched if the record differs.
  const k0 = record.parts[0].height_m / 12, up = (y) => datum + (y - datum) * k0;
  const { light } = api, slab = (pts, y, t) => api.slab(pts, up(y), t), low = bottom - datum;
  const kit = facadeKit({ ...api, strip: (a, b, lo, hi, ...rest) => api.strip(a, b, up(lo), up(hi), ...rest), vertex: (p, y, ...rest) => api.vertex(p, up(y), ...rest) }, datum);
  const sides = kit.frames(record.parts[0].pts);      // south, east, north, west
  const mid = 5, eaves = 10.6, top = 11.95;
  slab(record.parts[0].pts, kit.Y(eaves - .02), TAR);
  sides.forEach((f, i) => {
    const north = i === 2, south = i === 0, L = f.len;
    f.block(-.14, L + .14, 0, .14, low, .7, PALE);
    f.block(-.1, L + .1, 0, .1, mid - .12, mid + .2, WHITE, true);
    f.block(-.06, L + .06, 0, .06, 5.3, 5.46, WHITE, true);
    f.block(-.08, L + .08, 0, .08, 9.02, 9.1, WHITE, true); f.block(-.11, L + .11, 0, .11, 9.1, 9.2, WHITE, true);   // the moulding under the plain frieze
    // the ground storey is channelled like stone
    if (!light) for (let y = 1.12; y < mid - .3; y += .42) for (const [a, b] of north ? [] : [[0, L]]) f.panel(a, b, y, y + .035, SHADE, .006);
    if (north) {
      // four bays: an engine door under each group of lights, a gabled porch between the pairs
      const w = L / 4;
      for (let k = 0; k < 4; k++) {
        const a = k * w, c = a + w * (k % 2 ? .36 : .64), porch = a + w * (k % 2 ? .82 : .18);
        f.wall(a, a + w, low, mid - .12, WHITE, 0, { x: c, w: 1.15, y0: .05, y1: 4.1, fill: DARK, rec: .45 });
        f.block(c - 1.4, c - 1.15, 0, .08, 0, 4.3, PALE); f.block(c + 1.15, c + 1.4, 0, .08, 0, 4.3, PALE); f.block(c - 1.4, c + 1.4, 0, .1, 4.1, 4.36, PALE, true);
        // the porch: paired columns, an entablature and a pediment before a small dark door
        f.panel(porch - .55, porch + .55, 0, 2.5, DARK, .012);
        for (const q of [-.72, .72]) column(kit, f.P(porch + q, .72), 0, 2.75, .15, light, false);
        f.block(porch - 1, porch + 1, 0, .98, 2.75, 3.12, WHITE, true);
        f.face(WHITE, [porch - 1.08, 3.12, 1.04], [porch + 1.08, 3.12, 1.04], [porch, 3.78, 1.04]);
        f.face(PALE, [porch + 1.08, 3.12, 1.04], [porch + 1.08, 3.12, 0], [porch, 3.78, 0], [porch, 3.78, 1.04]);
        f.face(PALE, [porch - 1.08, 3.12, 0], [porch - 1.08, 3.12, 1.04], [porch, 3.78, 1.04], [porch, 3.78, 0]);
        // three tall arched lights under one square hood
        for (let j = 0; j < 3; j++) {
          const x = c + (j - 1) * .78, l = j ? x - .39 : a, r = j < 2 ? x + .39 : a + w;
          f.wall(l, r, mid - .12, eaves - .4, WHITE, 0, { x, w: .27, y0: 6.3, y1: 8.7, arch: true, fill: 'glass', rec: .26 });
        }
        for (const q of [-1.17, -.39, .39, 1.17]) column(kit, f.P(c + q, .07), 6.3, 8.32, .09, light, false);
        f.block(c - 1.42, c + 1.42, 0, .14, 8.98, 9.16, WHITE, true);
        for (const q of [-1.42, 1.3]) f.block(c + q, c + q + .12, 0, .1, 6.3, 8.98, PALE);
        f.block(c - 1.42, c + 1.42, 0, .18, 6.1, 6.28, WHITE, true);
      }
    } else {
      const n = south ? 8 : 4, w = L / n, lo1 = 5.75, hi1 = 8.5;
      for (let k = 0; k < n; k++) {
        const a = k * w, c = a + w / 2;
        f.wall(a, a + w, mid - .12, eaves - .4, WHITE, 0, { x: c, w: .44, y0: lo1, y1: hi1, arch: true, fill: 'glass', rec: .28 });
        if (!light) {
          const m = 9; // a moulded label follows the arch
          for (let j = 0; j < m; j++) { const p = (q, r) => { const t = Math.PI * (j + q) / m; return [c + r * Math.cos(t), hi1 - .44 + r * Math.sin(t), .07]; }; f.face(PALE, p(0, .54), p(0, .72), p(1, .72), p(1, .54)); }
        }
        for (const q of [-.72, .54]) f.block(c + q, c + q + .18, 0, .07, lo1, hi1 - .44, PALE);
        f.wall(a, a + w, low, mid - .12, WHITE, 0, { x: c, w: .55, y0: 1.5, y1: 3.5, fill: 'glass', rec: .24 });
        f.block(c - .75, c + .75, 0, .12, 1.34, 1.5, PALE, true); f.block(c - .68, c + .68, 0, .09, 3.5, 3.68, PALE, true);
      }
    }
    crown(kit, f, { y: eaves, top, step: i % 2 ? 3.2 : 2.9, ball: true, tall: i === 2, light });
  });
  // Two low hatches under pyramid roofs, and the iron arms that stand out of the cornice (plate 91).
  const f = sides[0], d0 = -sides[1].len;
  for (const [x, d] of [[12.6, d0 + 3.2], [19.7, d0 + 3.6]]) { f.box(x - .75, x + .75, d - .75, d + .75, eaves, eaves + .55, PALE); f.cap(x - 1.15, x + 1.15, d - 1.15, d + 1.15, eaves + .55, eaves + 1.15, ROOF, .2); }
  if (!light) {
    const arm = (x, h, r) => { f.box(x - .035, x + .035, -.68, -.61, eaves, h, '#4a443d'); f.box(x - r, x + r, -.68, -.61, h, h + .07, '#4a443d'); };
    for (const x of [6.9, 10.7, 14.9]) arm(x, eaves + .95, .8);
    arm(11.5, eaves + 2.5, .12); f.face('#4a443d', [10, eaves + 2.05, -.64], [12.7, eaves + 2.75, -.64], [12.7, eaves + 2.83, -.64], [10, eaves + 2.13, -.64]); f.face('#4a443d', [10, eaves + 2.13, -.65], [12.7, eaves + 2.83, -.65], [12.7, eaves + 2.75, -.65], [10, eaves + 2.05, -.65]);
  }
}

function stPeters(record, datum, bottom, api) {
  const { light, slab } = api, kit = facadeKit(api, datum), low = bottom - datum;
  const sides = kit.frames(record.parts[0].pts), eaves = 8, top = record.parts[0].height_m;
  slab(record.parts[0].pts, kit.Y(eaves - .02), TAR);
  sides.forEach((f, i) => {
    const L = f.len, n = Math.round(L / 3.5), w = L / n, door = i === 2 ? Math.floor(n / 2) : -1;
    f.block(-.12, L + .12, 0, .12, low, 1.1, PALE);
    for (let k = 0; k < n; k++) {
      const a = k * w, c = a + w / 2;
      if (k === door) f.wall(a, a + w, low, eaves - .6, WHITE, 0, { x: c, w: .95, y0: .1, y1: 4.2, arch: true, fill: 'door', rec: .4 });
      else {
        f.wall(a, a + w, low, eaves - .6, WHITE);
      }
    }
    for (let k = 0; k <= n; k++) {
      const c = Math.min(L - .3, Math.max(.3, k * w));
      f.block(c - .3, c + .3, 0, .16, 1.1, 1.45, WHITE, true); f.block(c - .25, c + .25, 0, .12, 1.45, 6.1, WHITE);
      f.block(c - .42, c + .42, 0, .3, 6.72, 6.86, WHITE, true); f.block(c - .26, c + .26, 0, .13, 6.1, 6.72, PALE);
      if (!light) for (let j = 0; j < 5; j++) for (const [y, q] of [[6.14, .16], [6.4, .24]]) {
        const x = c - .26 + j * .13; // two rows of leaves curling from the bell
        f.face(j % 2 ? SHADE : WHITE, [x - .065, y, .135], [x + .065, y, .135], [x + .05, y + .26, q + .06], [x - .05, y + .26, q + .06]);
      }
    }
    f.block(-.14, L + .14, 0, .14, 6.86, 7.25, WHITE, true);
    crown(kit, f, { y: eaves, top, out: .5, step: 3.5, light });
  });
  // Behind the balustrade: a low hipped roof over most of the hall, a dark pyramid at the
  // north-west corner and four flagpoles.
  const f = sides[0], D = sides[1].len;
  f.box(4.6, f.len - 1.6, -D + 3.2, -2.6, eaves, eaves + .5, WHITE);
  f.cap(4.2, f.len - 1.2, -D + 2.8, -2.2, eaves + .5, eaves + 2, ROOF, f.len - 11);
  f.box(1.2, 3.8, -D + 1.6, -D + 4.2, eaves, eaves + .7, PALE); f.cap(.9, 4.1, -D + 1.3, -D + 4.5, eaves + .7, eaves + 2.35, '#5d5348');
  for (const [x, d, y] of [[.9, -D + .5, 15.2], [f.len - .5, -D + .5, 15.6], [6.2, -D + 1.1, 14.6], [10.4, -D + 1.1, 14.8]])
    kit.turned(f.P(x, d), [[eaves, .07], [y, .035], [y, .08], [y + .14, .08], [y + .2, 0]], light ? 4 : 6, WHITE);
}

function ciderPress(record, datum, bottom, api) {
  const { light } = api, kit = facadeKit(api, datum), low = bottom - datum, apex = record.parts[0].height_m;
  const ring = record.parts[0].pts, C = [0, 1].map((j) => ring.reduce((s, p) => s + p[j] / ring.length, 0));
  const A = Math.max(...ring.map((p) => p[0])) - C[0], B = Math.max(...ring.map((p) => p[1])) - C[1];
  const at = (t, k, spine = 0) => { const s = Math.sin(t); return [C[0] + A * k * Math.cos(t), C[1] + B * k * s + spine * Math.sign(s) * Math.min(1, Math.abs(s) * 3)]; };
  // The eave stands low and lifts in an eyebrow over each of six openings.
  const lift = (t) => .95 * Math.pow(Math.max(0, Math.cos(3 * (t + .7))), 1.5), eave = 3.3;
  const P = (t, s) => { const k = .985 * (1 - s) + .012, h = eave + lift(t) * Math.pow(1 - s, 2.2) + (apex - eave) * (.86 * s + .14 * s * s); return [at(t, k, 1.9 * s), h]; };
  const put = (tint, ...q) => { for (const [p, h] of q) api.vertex(p, datum + h, tint); };
  const n = light ? 18 : 60, m = light ? 3 : 17, TILES = ['#7a6a4b', '#857560', '#6f6049'];
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const a = 2 * Math.PI * i / n, b = 2 * Math.PI * (i + 1) / n, s = j / m, q = (j + 1) / m, up = light ? 0 : .05;
    const A0 = P(a, s), B0 = P(b, s), C0 = P(b, q), D0 = P(a, q), tint = TILES[(i * 5 + j * 3 + (i * j) % 7) % 3];
    A0[1] += up; B0[1] += up;
    put(tint, A0, B0, C0); put(tint, A0, C0, D0);
    if (!light) { const a1 = [A0[0], A0[1] - up - (j ? .005 : .1)], b1 = [B0[0], B0[1] - up - (j ? .005 : .1)]; put(DARK, a1, b1, B0); put(DARK, a1, B0, A0); }
    if (!j) { const e = at(a, .6), g = at(b, .6); put(DARK, [A0[0], A0[1] - .12], [e, eave + 1.5], [g, eave + 1.5]); put(DARK, [A0[0], A0[1] - .12], [g, eave + 1.5], [B0[0], B0[1] - .12]); }
  }
  // rustic posts with curved braces, a counter round the press, the press itself
  for (let k = 0; k < 6; k++) {
    const t = Math.PI * (2 * k + 1) / 6, p = at(t, .86);
    kit.turned(p, [[low, .17], [1.2, .14], [2.4, .15], [eave + .4, .13]], light ? 5 : 8, '#6a5a45');
    for (const s of [-1, 1]) {
      const g = kit.frame(p, at(t + s * .32, .86)), y = eave + .15;
      g.box(.05, .2, -.06, .06, 1.9, y, '#6a5a45');
      g.face('#6a5a45', [.1, 2, .05], [.24, 1.9, .05], [1.1, y, .05], [.9, y, .05]); g.face('#6a5a45', [.9, y, -.05], [1.1, y, -.05], [.24, 1.9, -.05], [.1, 2, -.05]);
    }
  }
  const counter = Array.from({ length: light ? 12 : 24 }, (_, i) => at(2 * Math.PI * i / (light ? 12 : 24), .52));
  for (const f of kit.frames(counter)) { f.panel(0, f.len, 0, 1.02, '#8a745a'); f.box(-.02, f.len + .02, -.45, .1, 1.02, 1.09, '#a38d6e'); f.panel(f.len, 0, 0, 1.02, '#6a5a45', -.02); }
  kit.turned(C, [[0, 1.15], [1.1, 1.15], [1.1, 1.02], [.9, 1.02], [.9, 0]], light ? 8 : 18, '#8a745a');
  for (const s of [-1, 1]) kit.turned([C[0] + s * 1.35, C[1]], [[0, .14], [3.2, .14], [3.2, 0]], 6, '#6a5a45');
  kit.frame([C[0] - 1.6, C[1]], [C[0] + 1.6, C[1]]).box(0, 3.2, -.15, .15, 2.85, 3.2, '#6a5a45');
  kit.turned(C, [[1, .1], [2.9, .1]], 6, '#3d3b38');
  {
    const s = kit.frame(at(Math.PI / 2 - .3, .84), at(Math.PI / 2 + .3, .84));
    s.block(0, s.len, -.04, .04, 3.1, 3.62, PALE, true); s.panel(s.len, 0, 3.1, 3.62, PALE, -.05);
    lettering((c, ...ps) => s.face(c, ...ps), 'CIDER', s.len / 2, 3.2, .055, Math.min(2, s.len - .3), .32, '#44302b', 'block');
  }
  // Two eyebrow vents high on the roof, and flags on slender poles round it (plate 91).
  if (!light) for (const t of [-2.05, -.75]) {
    const q = (x, s) => { const [p, h] = P(t + x, s); return [p, h]; }, n = 8;
    for (let i = 0; i < n; i++) {
      const a = -1 + 2 * i / n, b = -1 + 2 * (i + 1) / n, y = (x) => .42 * Math.cos(x * Math.PI / 2);
      const A0 = q(a * .17, .56), B0 = q(b * .17, .56), A1 = q(a * .17, .74), B1 = q(b * .17, .74), up = (v, z) => [v[0], v[1] + z + .07];
      put('#2f2b28', up(A0, 0), up(B0, 0), up(B0, y(b))); put('#2f2b28', up(A0, 0), up(B0, y(b)), up(A0, y(a)));
      put(TILES[i % 3], up(A0, y(a)), up(B0, y(b)), up(B1, 0)); put(TILES[i % 3], up(A0, y(a)), up(B1, 0), up(A1, 0));
    }
  }
  const poles = [[-4.6, 7.2, 10.4, 0], [5.2, 7.4, 11.6, 1], [-7.4, -2.6, 8.2, 2], [6.6, -5.6, 8.6, 1]];
  for (const [e, v, y, kind] of poles) {
    const p = [C[0] + e, C[1] + v]; kit.turned(p, [[low, .06], [y, .03], [y, .06], [y + .1, 0]], light ? 4 : 6, '#d9cfb8');
    roofFlag(api.vertex, p, [p[0] + .62, p[1] - .78], datum + y - .1, .72, light, kind === 2 ? { colors: ['#a03e35', '#e9dbbb'], bands: 13, canton: '#294062', stars: true } : { colors: kind ? ['#31466d', '#e9dbbb', '#a03e35'] : ['#a03e35', '#e9dbbb'], bands: kind ? 3 : 2 });
  }
  {
    // a refreshment booth across the walk, before the café's terrace; the plate shows ICE COL...
    const f = kit.frame([C[0] - 1, C[1] + 14.25], [C[0] + 6, C[1] + 14.25]), L = f.len, back = -2.4;
    for (const x of [.15, L / 2, L - .15]) f.box(x - .07, x + .07, -.14, 0, low, 2.5, '#6a5a45');
    for (const x of [.15, L - .15]) f.box(x - .07, x + .07, back, back + .14, low, 3.1, '#6a5a45');
    f.panel(.1, L - .1, low, 1.05, '#8a745a', -.05); f.panel(L - .1, .1, low, 1.05, '#6a5a45', -.08); f.box(0, L, -.5, .12, 1.05, 1.12, '#a38d6e');
    f.panel(L, 0, low, 3, '#7a6750', back); f.panel(0, L, low, 3, '#4a4034', back + .02);
    f.face('#75654a', [-.3, 2.5, .5], [L + .3, 2.5, .5], [L + .3, 3.35, back - .2], [-.3, 3.35, back - .2]);
    f.face('#4a4034', [L + .3, 2.44, .5], [-.3, 2.44, .5], [-.3, 3.29, back - .2], [L + .3, 3.29, back - .2]);
    f.panel(-.3, L + .3, 2.06, 2.5, WHITE, .5); f.panel(L + .3, -.3, 2.06, 2.5, WHITE, .48);
    if (!light) lettering((c, ...ps) => f.face(c, ...ps), 'ICE COLD DRINKS', L / 2, 2.13, .512, L - .6, .3, '#44302b', 'block');
  }
}

export const forkSouth = [['midway_17', fireStation], ['midway_35', stPeters], ['midway_13', ciderPress]];
