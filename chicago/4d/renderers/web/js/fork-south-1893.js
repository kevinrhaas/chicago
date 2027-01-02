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

const WHITE = '#efe7d5', PALE = '#e6d8bd', SHADE = '#cdb08a', DARK = '#3a3430', ROOF = '#7f7a70', TAR = '#8b8678';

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
    if (tall && i % 2) {
      kit.turned(f.P(x, -.15), light ? [[top, .34], [top + .9, .3], [top + 1.5, .05], [top + 5, .03]] : [[top, .3], [top + .1, .46], [top + .28, .46], [top + .36, .26], [top + .62, .2], [top + .7, .4], [top + .86, .42], [top + .94, .22], [top + 1.1, .18], [top + 1.3, .3], [top + 1.48, .24], [top + 1.62, .07], [top + 5, .035], [top + 5.1, 0]], light ? 5 : 12, WHITE);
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
  // Drawn to the proportions of plate 105 at 12.9 m high, then stretched to the recorded height.
  const k0 = record.parts[0].height_m / 12.9, up = (y) => datum + (y - datum) * k0;
  const { light } = api, slab = (pts, y, t) => api.slab(pts, up(y), t), low = bottom - datum;
  const kit = facadeKit({ ...api, strip: (a, b, lo, hi, ...rest) => api.strip(a, b, up(lo), up(hi), ...rest), vertex: (p, y, ...rest) => api.vertex(p, up(y), ...rest) }, datum);
  const sides = kit.frames(record.parts[0].pts);      // south, east, north, west
  const mid = 5, eaves = 10.7, top = 11.8;
  slab(record.parts[0].pts, kit.Y(eaves - .02), TAR);
  sides.forEach((f, i) => {
    const north = i === 2, south = i === 0, L = f.len;
    f.block(-.14, L + .14, 0, .14, low, .7, PALE);
    f.block(-.1, L + .1, 0, .1, mid - .12, mid + .2, WHITE, true);
    f.block(-.06, L + .06, 0, .06, 6, 6.16, WHITE, true);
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
      const n = south ? 8 : 4, w = L / n;
      for (let k = 0; k < n; k++) {
        const a = k * w, c = a + w / 2;
        f.wall(a, a + w, mid - .12, eaves - .4, WHITE, 0, { x: c, w: .48, y0: south ? 6.5 : 5.9, y1: 8.85, arch: true, fill: 'glass', rec: .28 });
        if (!light) {
          const m = 9; // a moulded label follows the arch
          for (let j = 0; j < m; j++) { const p = (q, r) => { const t = Math.PI * (j + q) / m; return [c + r * Math.cos(t), 8.37 + r * Math.sin(t), .07]; }; f.face(PALE, p(0, .6), p(0, .78), p(1, .78), p(1, .6)); }
        }
        for (const q of [-.78, .6]) f.block(c + q, c + q + .18, 0, .07, south ? 6.5 : 5.9, 8.37, PALE);
        f.wall(a, a + w, low, mid - .12, WHITE, 0, { x: c, w: .55, y0: 1.5, y1: 3.5, fill: 'glass', rec: .24 });
        f.block(c - .75, c + .75, 0, .12, 1.34, 1.5, PALE, true); f.block(c - .68, c + .68, 0, .09, 3.5, 3.68, PALE, true);
      }
    }
    if (!light) for (let k = 0, n = Math.round(L / 2.9); k <= n; k++) kit.turned(f.P(.3 + k * (L - .6) / n, .05), [[9.62, 0], [9.62, .2], [9.72, .2], [9.72, 0]], 8, PALE);
    crown(kit, f, { y: eaves, top, ball: true, tall: i === 2, light });
  });
  // hatches over the stalls
  const f = sides[0];
  for (const [x, d] of [[5, -6], [12, -7], [18, -12]]) { f.box(x - .8, x + .8, d - .8, d + .8, eaves, eaves + .9, PALE); f.cap(x - 1.1, x + 1.1, d - 1.1, d + 1.1, eaves + .9, eaves + 1.4, ROOF, 1); }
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
        f.block(c - 1, c + 1, 0, .06, 1.9, 5.4, PALE); f.panel(c - .84, c + .84, 2.06, 5.24, WHITE, .066);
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
  const f = sides[0], D = sides[1].len;
  f.cap(3, f.len - 3, -D + 3, -3.4, eaves, top, ROOF, f.len - 10);
  const c = f.P(f.len - 3.2, -D + 3.1); kit.turned(c, [[eaves, 1.5], [eaves + .5, 1.5], [eaves + .5, 1.75], [top, 0]], 4, ROOF, Math.PI / 4);
}

function ciderPress(record, datum, bottom, api) {
  const { light } = api, kit = facadeKit(api, datum), low = bottom - datum, apex = record.parts[0].height_m;
  const ring = record.parts[0].pts, C = [0, 1].map((j) => ring.reduce((s, p) => s + p[j] / ring.length, 0));
  const A = Math.max(...ring.map((p) => p[0])) - C[0], B = Math.max(...ring.map((p) => p[1])) - C[1];
  const at = (t, k, spine = 0) => { const s = Math.sin(t); return [C[0] + A * k * Math.cos(t), C[1] + B * k * s + spine * Math.sign(s) * Math.min(1, Math.abs(s) * 3)]; };
  // The eave stands low and lifts in an eyebrow over each of six openings.
  const lift = (t) => .85 * Math.pow(Math.max(0, Math.cos(3 * t)), 1.5), eave = 3.3;
  const P = (t, s) => { const k = .985 * (1 - s) + .012, h = eave + lift(t) * Math.pow(1 - s, 2.2) + (apex - eave) * (.55 * s + .45 * s * s); return [at(t, k, 1.5 * s), h]; };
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
}

export const forkSouth = [['midway_17', fireStation], ['midway_35', stPeters], ['midway_13', ciderPress]];
