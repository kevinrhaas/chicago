// SPDX-License-Identifier: GPL-3.0-or-later
// The Fire and Guard Station and the Army Hospital before the north end of Manufactures (T-4953).
// Official Views plate 54 looks over the Wooded Island at both. Its solved camera puts the corners of
// the two outlines on the printed plan where the two buildings stand in the plate, and gives their
// heights. The station has two storeys: engine doors and a pedimented doorway toward the lagoon,
// grouped round-headed windows over them, a bracketed cornice and a balustrade. The hospital has a
// two-storey block under a hipped roof and a low wing with a veranda. Nothing shows their other
// sides, so those repeat the sides in view. Colours, doors and joinery are estimates.
import { facadeKit, counterClockwise } from './facade-frame-1893.js';

const STAFF = '#e7dfca', TRIM = '#f4eee0', SHADE = '#cfc5ab', VOID = '#2e2c28', DOOR = '#5b4632', ROOF = '#8d8777';
const BOARD = '#cfc2a2', POST = '#ece4cf', EDGE = '#6d6757', FLOOR = '#8a7757';

export function drawFireGuard(record, datum, bottom, api) {
  const { light, slab } = api, kit = facadeKit(api, datum), { Y } = kit, foot = bottom - datum;
  const ring = counterClockwise(record.parts[0].pts), sides = kit.frames(ring);
  const nose = (f) => (f.b[1] - f.a[1]) / f.len;      // the outward normal's east part
  const front = sides.reduce((p, f) => (nose(f) < nose(p) ? f : p)), rear = sides[(sides.indexOf(front) + 2) % 4];
  const S = 5.3, C = 10.1, T = 11.6;                   // string course, cornice and top of the balustrade
  for (const f of sides) {
    const ends = f === front || f === rear;
    f.panel(0, f.len, foot, .5, SHADE, .06); f.up(0, f.len, .5, 0, .06, SHADE);
    if (ends) {
      // a doorway under a small pediment between two wide openings for the engines
      const c = f.len / 2, cuts = [0, c - 1.5, c + 1.5, f.len], w = Math.min(1.75, (c - 2.1) / 2);
      for (const i of [0, 2]) {
        const x = (cuts[i] + cuts[i + 1]) / 2;
        f.wall(cuts[i], cuts[i + 1], .5, S, STAFF, 0, { x, w, y0: .5, y1: 4.1, fill: f === front ? VOID : 'glass', rec: .35, jamb: SHADE });
        if (f === front && !light) for (const s of [-1, 1]) f.box(x + s * w - .14, x + s * w + .14, -.3, .03, .5, 3.9, DOOR);
        f.block(x - w - .2, x + w + .2, 0, .1, 4.1, 4.38, TRIM, true);
      }
      f.wall(cuts[1], cuts[2], .5, S, STAFF, 0, { x: c, w: .62, y0: .5, y1: 3.1, fill: 'door', rec: .3, jamb: TRIM });
      for (const s of [-1, 1]) f.block(c + s * .86 - .15, c + s * .86 + .15, 0, .26, .5, 3.25, TRIM);
      f.block(c - 1.15, c + 1.15, 0, .36, 3.25, 3.5, TRIM, true);
      f.face(TRIM, [c - 1.2, 3.5, .36], [c + 1.2, 3.5, .36], [c, 4.1, .36]);
      f.face(TRIM, [c - 1.2, 3.5, 0], [c - 1.2, 3.5, .36], [c, 4.1, .36], [c, 4.1, 0]);
      f.face(TRIM, [c + 1.2, 3.5, .36], [c + 1.2, 3.5, 0], [c, 4.1, 0], [c, 4.1, .36]);
      // above, three groups of round-headed windows on small columns
      for (let g = 0; g < 3; g++) {
        const a = g * f.len / 3, b = (g + 1) * f.len / 3, m = (a + b) / 2, n = 3, step = .92;
        f.panel(a, m - n * step / 2, S, C, STAFF); f.panel(m + n * step / 2, b, S, C, STAFF);
        for (let i = 0; i < n; i++) {
          const l = m + (i - n / 2) * step;
          f.wall(l, l + step, S, C, STAFF, 0, { x: l + step / 2, w: .33, y0: 6.1, y1: 8.55, arch: true, rec: .28, jamb: SHADE });
          if (i && !light) kit.turned(f.P(l, .03), [[6.1, .1], [6.22, .07], [7.95, .06], [8.1, .12], [8.2, .12]], 8, TRIM);
        }
        f.block(m - n * step / 2 - .1, m + n * step / 2 + .1, 0, .14, 5.95, 6.1, TRIM, true);
      }
    } else {
      const n = 6, bay = f.len / n;
      for (let i = 0; i < n; i++) {
        const l = i * bay, x = l + bay / 2;
        f.wall(l, l + bay, .5, S, STAFF, 0, { x, w: .42, y0: 1.5, y1: 3.4, rec: .22, jamb: SHADE });
        f.wall(l, l + bay, S, C, STAFF, 0, { x, w: .42, y0: 6, y1: 8.6, arch: true, rec: .22, jamb: SHADE });
        if (!light) for (const [y, w] of [[1.38, .56], [5.88, .56]]) f.block(x - w, x + w, 0, .09, y, y + .12, TRIM, true);
      }
    }
    f.block(-.1, f.len + .1, 0, .1, S - .12, S + .2, TRIM, true);
    // cornice: a frieze line, brackets, a wide shelf
    f.block(-.06, f.len + .06, 0, .06, C - .75, C - .62, TRIM, true);
    if (!light) for (let i = 0, n = Math.round(f.len / .55); i < n; i++) f.block((i + .25) * f.len / n, (i + .7) * f.len / n, 0, .34, C - .32, C, TRIM, true);
    f.block(-.5, f.len + .5, -.1, .5, C, C + .3, TRIM, true);
    // balustrade between pedestals
    const n = Math.max(3, Math.round(f.len / 3.4));
    f.box(0, f.len, -.3, 0, C + .3, C + .52, TRIM); f.box(0, f.len, -.32, .02, T - .2, T, TRIM);
    for (let i = 0; i < n; i++) {
      const x = i * f.len / n; f.box(x, x + .42, -.34, .04, C + .3, T + .02, TRIM);
      if (light) { f.panel(x + .42, x + f.len / n, C + .52, T - .2, SHADE, -.15); f.panel(x + f.len / n, x + .42, C + .52, T - .2, SHADE, -.16); continue; }
      for (let k = 1, m = Math.round((f.len / n - .42) / .3); k < m; k++)
        kit.turned(f.P(x + .42 + k * (f.len / n - .42) / m, -.15), [[C + .52, .06], [C + .7, .085], [C + .95, .045], [T - .2, .065]], 6, TRIM);
    }
  }
  slab(ring, Y(C + .28), ROOF);
  // a small bell-shaped base and the staff it carries, over the front
  const at = front.P(front.len * .32, -3), n = light ? 6 : 14;
  kit.turned(at, [[C + .28, .95], [C + 1.2, .95], [C + 1.5, .8], [C + 2, .45], [C + 2.6, .3], [C + 2.8, .1]], n, TRIM);
  kit.turned(at, [[C + 2.8, .07], [C + 8.4, .035], [C + 8.5, 0]], light ? 4 : 7, EDGE);
}

/** A hipped roof over a wall ring's rectangle: eave `over` out, its ridge along the longer way. */
function hipped(kit, sides, eave, rise, over, tint, light) {
  const f = sides[0].len >= sides[1].len ? sides[0] : sides[1], depth = f === sides[0] ? sides[1].len : sides[0].len;
  f.cap(-over, f.len + over, -depth - over, over, eave, eave + rise, tint, Math.max(.01, f.len - depth));
  f.down(-over, f.len + over, eave - .02, -depth - over, over, EDGE);
  if (!light) for (const g of sides) g.box(-over, g.len + over, over - .06, over + .02, eave - .16, eave + .02, POST);
}

export function drawArmyHospital(record, datum, bottom, api) {
  const { light, slab } = api, kit = facadeKit(api, datum), { Y } = kit, foot = bottom - datum;
  const p = record.parts[0].pts;
  // The plan is a deep block with a narrower wing toward the lagoon.
  const block = counterClockwise([p[7], p[6], p[5], p[4]]), wing = counterClockwise([p[0], p[1], p[2], p[3]]);
  const inset = (ring, d) => ring.map((q, i) => {
    const a = ring[(i + 3) % 4], b = ring[(i + 1) % 4], u = (r) => { const g = Math.hypot(r[0] - q[0], r[1] - q[1]); return [(r[0] - q[0]) / g, (r[1] - q[1]) / g]; };
    const s = u(a), t = u(b); return [q[0] + d * (s[0] + t[0]), q[1] + d * (s[1] + t[1])];
  });
  const windows = (f, lo, hi, y0, y1, pitch, d = 0) => {
    const n = Math.max(1, Math.round(f.len / pitch)), bay = f.len / n;
    for (let i = 0; i < n; i++) {
      const x = (i + .5) * bay;
      f.wall(i * bay, (i + 1) * bay, lo, hi, BOARD, d, { x, w: .45, y0, y1, rec: .14, jamb: POST });
      if (light) continue;
      for (const s of [-1, 1]) f.block(x + s * .53 - .08, x + s * .53 + .08, d, d + .05, y0 - .1, y1 + .14, POST);
      f.block(x - .7, x + .7, d, d + .09, y1, y1 + .16, POST, true); f.block(x - .68, x + .68, d, d + .1, y0 - .12, y0, POST, true);
    }
    if (!light) for (let y = lo + .32; y < hi - .1; y += .64) for (let i = 0; i < n; i++) {
      const w = .63, x = (i + .5) * bay; // lapped boards read as thin shadow lines
      if (y < y0 - .14 || y > y1 + .18) { f.panel(i * bay, (i + 1) * bay, y, y + .025, SHADE, d + .006); continue; }
      f.panel(i * bay, x - w, y, y + .025, SHADE, d + .006); f.panel(x + w, (i + 1) * bay, y, y + .025, SHADE, d + .006);
    }
  };
  // ---- the block: two storeys, a hipped roof with a louvred dormer on each slope ----
  const tall = kit.frames(inset(block, .15));
  for (const f of tall) {
    f.panel(0, f.len, foot, 1, SHADE, .03);
    windows(f, 1, 5.3, 2.1, 4.2, 2.6); windows(f, 5.3, 9.4, 6.3, 8.3, 2.6);
    f.block(-.05, f.len + .05, 0, .06, 5.2, 5.36, POST, true);
  }
  hipped(kit, tall, 9.4, 3.5, .75, ROOF, light);
  for (const f of tall) {
    const c = f.len / 2, run = Math.min(tall[0].len, tall[1].len) / 2 + .75, y = (d) => 9.4 + 3.5 * (.75 - d) / run;
    f.panel(c - 1.3, c + 1.3, y(-1), 10.95, VOID, -1);
    f.face(ROOF, [c - 1.6, 10.9, -.8], [c + 1.6, 10.9, -.8], [c + 1.6, 11.35, -3], [c - 1.6, 11.35, -3]);
    for (const s of [-1, 1]) { const q = [[c + s * 1.3, y(-1), -1], [c + s * 1.3, 10.95, -1], [c + s * 1.3, 11.3, -2.9], [c + s * 1.3, y(-2.9), -2.9]]; f.face(BOARD, ...(s > 0 ? q.reverse() : q)); }
  }
  // ---- the wing: one raised storey inside a veranda with its own lower roof ----
  const outer = kit.frames(wing), body = kit.frames(inset(wing, 1.45)), F = 1, H = 4.2;
  slab(wing, Y(F), FLOOR);
  for (const f of outer) {
    f.panel(0, f.len, foot, F, SHADE);
    const n = Math.max(2, Math.round(f.len / 2.5));
    for (let i = 0; i <= n; i++) {
      const x = Math.min(f.len - .09, Math.max(.09, i * f.len / n));
      f.box(x - .07, x + .07, -.16, -.02, F, H, POST);
      if (!light && i < n) for (const s of [1, -1]) { // a small curved bracket either side
        const b = s > 0 ? x : x + f.len / n, q = [[b + s * .07, H - .6, -.09], [b + s * .16, H - .25, -.09], [b + s * .5, H, -.09], [b + s * .07, H, -.09]];
        f.face(POST, ...(s > 0 ? q : q.slice().reverse())); f.face(POST, ...(s > 0 ? q.slice().reverse() : q));
      }
    }
    for (const h of [.42, .95]) f.box(0, f.len, -.12, -.05, F + h - .05, F + h, POST);
    if (!light) for (let i = 1, m = Math.round(f.len / .22); i < m; i++) f.panel(i * f.len / m - .018, i * f.len / m + .018, F + .42, F + .9, POST, -.08);
    f.box(0, f.len, -.18, 0, H - .02, H + .16, POST);
    f.face(ROOF, [-.35, H + .1, .35], [f.len + .35, H + .1, .35], [f.len - 1.45, H + .95, -1.45], [1.45, H + .95, -1.45]);
    f.face(EDGE, [1.45, H + .9, -1.45], [f.len - 1.45, H + .9, -1.45], [f.len + .35, H + .05, .35], [-.35, H + .05, .35]);
  }
  for (const f of body) { windows(f, F, 4.9, 1.9, 3.9, 2.5); f.panel(0, f.len, 4.9, 5.7, BOARD); }
  hipped(kit, body, 5.7, 2.5, .55, ROOF, light);
  const c = body[0], stack = c.len > body[1].len ? c.P(c.len * .4, -body[1].len / 2) : c.P(c.len / 2, -body[1].len * .4);
  kit.frame([stack[0] - .35, stack[1] - .35], [stack[0] + .35, stack[1] - .35]).box(0, .7, -.7, 0, 7.2, 9.3, '#8c5a45');
}
