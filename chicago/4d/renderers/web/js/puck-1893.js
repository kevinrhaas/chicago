// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * puck-1893.js — the Puck Building, between the Woman's Building and Horticulture (T-4617).
 *
 * The record's outline was drawn as a plain hall in its recorded red, which read as a modern
 * brick block. A photograph of the building reproduced in Stanley Appelbaum, The Chicago World's
 * Fair of 1893: A Photographic Record (Dover, 1980; prints of the Avery Library and the Chicago
 * Historical Society) shows one end and one long side:
 *
 *   - a single tall storey of smooth tinted plaster with all its ornament in white: a plain
 *     base course, tall square-headed windows in white frames, a cartouche over each, garlands
 *     looped along the wall under the frieze with a drop between each pair of windows, a carved
 *     frieze, a strong cornice, and a balustraded parapet with flower bowls on its pedestals;
 *   - at the end a half-round portico up a flight of steps, its twisted columns on tall panelled
 *     pedestals under the same frieze and balustrade, and a figure group standing over it;
 *   - a small domed turret on the roof behind.
 *
 * A Week at the Fair (Rand McNally, 1893, pp. 154-155) names the group: Henry Baerer's bronze of
 * Puck with Humor and Satire at his feet, "which crowns the portico".
 *
 * What is ours (L-1893-puck-4617): every dimension, read off the photograph against the record's
 * outline and 10 m; the tint, which is the record's red greyed until it reads as coloured
 * plaster and not as brick, and which a monochrome print cannot give;
 * the two sides the photograph does not show, which repeat the long side; the group as a plain
 * bronze mass. The record's outline, with its bay for the portico, is unchanged.
 */
import { facadeKit, counterClockwise } from './facade-frame-1893.js';

export const PUCK = Object.freeze({
  base: 1.4, sill: 1.9, head: 5, frieze: 7, cornice: 7.9, deck: 8.4, rail: 9.4,
  floor: .9, pedestal: 2.3, capital: 6.2, bay: 4.4, shaft: .3,
});

const WHITE = '#f2ecdc', SHADE = '#cfc6b0', BRONZE = '#27211a', STEP = '#d8d0bb', LEAD = '#8d9189';

export function drawPuck(record, datum, bottom, api) {
  const { light, slab, vertex } = api;
  const kit = facadeKit(api, datum), { Y } = kit, K = PUCK, foot = bottom - datum;
  const part = record.parts[0];
  // The record's red, greyed two parts in three: the halls' coat lays smooth staff on a wall
  // only as pale and as little coloured as this, and courses of brick or ashlar on a redder one.
  const red = parseInt(part.wall.slice(1, 3), 16);
  const tint = '#' + [1, 3, 5].map((i) => { const v = parseInt(part.wall.slice(i, i + 2), 16); return Math.round(v + (red - v) * .68).toString(16).padStart(2, '0'); }).join('');
  const ring = counterClockwise(part.pts);
  const north = Math.max(...ring.map((p) => p[1]));
  // The portico's bay is the run of corners standing north of the body's own wall.
  const body = ring.filter((p) => p[1] < north - 5).reduce((m, p) => Math.max(m, p[1]), -Infinity);
  const out = (p) => p[1] > body + 2;
  const n = ring.length, bay = [];
  let start = ring.findIndex((p, i) => out(p) && !out(ring[(i + n - 1) % n]));
  // step back to the shoulder corner where the bay leaves the wall
  start = (start + n - 1) % n;
  for (let i = start; ; i = (i + 1) % n) { bay.push(ring[i]); if (bay.length > 1 && !out(ring[(i + 1) % n])) { bay.push(ring[(i + 1) % n]); break; } }
  const inBay = (a, b) => bay.includes(a) && bay.includes(b);

  // ---- frieze, cornice and balustrade, the same round the whole outline ----
  function crown(f) {
    f.panel(0, f.len, K.frieze, K.cornice, tint);
    f.block(0, f.len, 0, .07, K.frieze, K.frieze + .14, WHITE, true);
    f.block(0, f.len, 0, .3, K.cornice, K.deck, WHITE, true);
    f.box(0, f.len, -.32, 0, K.deck, K.deck + .14, WHITE);
    f.box(0, f.len, -.32, 0, K.rail - .15, K.rail, WHITE);
    const posts = Math.max(1, Math.round(f.len / 3.2));
    for (let i = 0; i <= posts; i++) {
      const x = Math.min(f.len - .28, Math.max(.28, i * f.len / posts));
      f.box(x - .28, x + .28, -.5, .05, K.deck, K.rail + .1, WHITE);
      if (!light) kit.turned(f.P(x, -.22), [[K.rail + .1, .1], [K.rail + .2, .3], [K.rail + .36, .36], [K.rail + .42, .22], [K.rail + .62, 0]], 6, WHITE);
    }
    if (light) { f.panel(0, f.len, K.deck + .14, K.rail - .15, WHITE, -.16); f.panel(f.len, 0, K.deck + .14, K.rail - .15, WHITE, -.16); return; }
    const count = Math.round(f.len / .34);
    for (let i = 0; i < count; i++) {
      const x = (i + .5) * f.len / count;
      f.panel(x - .08, x + .08, K.deck + .14, K.rail - .15, WHITE, -.16);
      f.panel(x + .08, x - .08, K.deck + .14, K.rail - .15, WHITE, -.16);
    }
    // the carved frieze, as a run of white scrolls on the tint
    const scrolls = Math.round(f.len / 1.05), mid = (K.frieze + K.cornice) / 2 + .05;
    for (let i = 0; i < scrolls; i++) {
      const x = (i + .5) * f.len / scrolls, w = .36, h = .22;
      f.face(WHITE, [x - w, mid, .03], [x - w / 2, mid - h, .03], [x + w / 2, mid - h, .03], [x + w, mid, .03], [x + w / 2, mid + h, .03], [x - w / 2, mid + h, .03]);
    }
  }

  // ---- a stretch of the long wall: base, windows in white frames, cartouches, garlands ----
  function wall(f) {
    f.block(0, f.len, 0, .1, foot, K.base, tint, true);
    f.block(0, f.len, 0, .14, K.base, K.base + .12, WHITE, true);
    const bays = Math.max(1, Math.round(f.len / K.bay)), w = f.len / bays;
    if (f.len < 3) { f.panel(0, f.len, K.base, K.frieze, tint); return; }
    for (let i = 0; i < bays; i++) {
      const l = i * w, x = l + w / 2;
      f.wall(l, l + w, K.base + .12, K.frieze, tint, 0, { x, w: .62, y0: K.sill, y1: K.head, rec: .28, jamb: WHITE });
      for (const s of [-1, 1]) f.block(x + s * .72 - .1, x + s * .72 + .1, 0, .07, K.sill - .12, K.head + .12, WHITE);
      f.block(x - .9, x + .9, 0, .12, K.sill - .22, K.sill - .08, WHITE, true);
      f.block(x - .86, x + .86, 0, .1, K.head + .02, K.head + .2, WHITE, true);
      // the cartouche over the window
      f.face(WHITE, [x - .36, K.head + .3, .08], [x + .36, K.head + .3, .08], [x + .52, K.head + .75, .08],
        [x + .3, K.head + 1.2, .08], [x, K.head + 1.36, .08], [x - .3, K.head + 1.2, .08], [x - .52, K.head + .75, .08]);
      if (light) continue;
      f.face(SHADE, [x - .2, K.head + .5, .1], [x + .2, K.head + .5, .1], [x + .26, K.head + .8, .1], [x, K.head + 1.08, .1], [x - .26, K.head + .8, .1]);
      // garlands looped from the frieze to either side of the cartouche, and a drop at the bay's edge
      for (const s of [-1, 1]) {
        const steps = 5, a = x + s * .6, b = x + s * w / 2, top = K.frieze - .12, sag = .62;
        const at = (t) => [a + (b - a) * t, top - sag * 4 * t * (1 - t)];
        for (let k = 0; k < steps; k++) {
          const p = at(k / steps), q = at((k + 1) / steps), lo = s > 0 ? p : q, hi = s > 0 ? q : p;
          f.face(WHITE, [lo[0], lo[1] - .1, .06], [hi[0], hi[1] - .1, .06], [hi[0], hi[1] + .1, .06], [lo[0], lo[1] + .1, .06]);
        }
      }
      if (i) f.face(WHITE, [l - .09, K.frieze - 1.5, .06], [l + .09, K.frieze - 1.5, .06], [l + .13, K.frieze - .2, .06], [l - .13, K.frieze - .2, .06]);
    }
  }

  // A twisted shaft: short drums stepped round the axis.
  function twisted(c, lo, hi, r) {
    const turns = light ? 6 : 14, dz = (hi - lo) / turns;
    for (let i = 0; i < turns; i++) {
      const a = i * 1.15, o = [c[0] + .09 * Math.cos(a), c[1] + .09 * Math.sin(a)];
      kit.turned(o, [[lo + i * dz, r * .8], [lo + (i + .5) * dz, r], [lo + (i + 1) * dz, r * .8]], light ? 5 : 8, WHITE, a);
    }
  }

  const sides = kit.frames(ring);
  sides.forEach((f, i) => {
    crown(f);
    if (!inBay(ring[i], ring[(i + 1) % n])) return wall(f);
    // the portico: an open bay over its floor, steps on its two middle sides
    f.panel(0, f.len, foot, K.floor, STEP);
    const k = bay.indexOf(ring[i]);
    if (k > 0 && k < bay.length - 2) {
      for (let s = 0; s < 3; s++) f.block(.1, f.len - .1, 0, .2 * (3 - s), foot, K.floor * (s + 1) / 4, STEP);
    }
    f.box(0, f.len, -.6, 0, K.capital + .4, K.frieze, WHITE);
  });
  // floor and ceiling of the bay
  slab(bay, Y(K.floor), STEP);
  for (let i = 1; i < bay.length - 1; i++) for (const p of [bay[0], bay[i + 1], bay[i]]) vertex(p, Y(K.capital + .4), SHADE);
  // its columns, set back from each outer corner, on panelled pedestals
  const mid = bay.reduce((s, p) => [s[0] + p[0] / bay.length, s[1] + p[1] / bay.length], [0, 0]);
  for (const p of bay.slice(1, -1)) {
    const d = Math.hypot(mid[0] - p[0], mid[1] - p[1]), c = [p[0] + (mid[0] - p[0]) * .55 / d, p[1] + (mid[1] - p[1]) * .55 / d];
    for (const f of kit.shaft(c, .36, [1, 0])) f.panel(0, f.len, K.floor, K.pedestal, WHITE);
    kit.turned(c, [[K.pedestal, .5], [K.pedestal + .12, .5], [K.pedestal + .2, K.shaft]], 8, WHITE);
    twisted(c, K.pedestal + .2, K.capital, K.shaft);
    kit.turned(c, [[K.capital, K.shaft * .8], [K.capital + .25, .46], [K.capital + .4, .5]], 8, WHITE);
  }
  // the wall behind the portico, with the door
  const back = kit.frame(bay[0], bay[bay.length - 1]);
  back.wall(0, back.len, K.floor, K.capital + .4, tint, 0, { x: back.len / 2, w: 1.1, y0: K.floor, y1: 4.5, fill: 'door', rec: .3, jamb: WHITE });
  back.block(back.len / 2 - 1.4, back.len / 2 + 1.4, 0, .1, 4.5, 4.75, WHITE, true);

  // ---- roof, the turret behind and Baerer's group over the portico ----
  slab(ring, Y(K.deck), LEAD);
  const centre = ring.reduce((s, p) => [s[0] + p[0] / n, s[1] + p[1] / n], [0, 0]);
  const turret = [centre[0], centre[1] - 6];
  kit.turned(turret, [[K.deck, 1.5], [K.deck + 1.1, 1.5], [K.deck + 1.2, 1.7], [K.deck + 1.3, 1.5], [K.deck + 1.9, 1.15], [K.deck + 2.3, .6], [K.deck + 2.5, .22], [K.deck + 3, .16], [K.deck + 3.2, 0]], light ? 8 : 12, WHITE);
  const group = [mid[0], mid[1] + .4];
  kit.turned(group, [[K.rail, .9], [K.rail + .5, .8], [K.rail + .6, .3], [K.rail + 1.5, .34], [K.rail + 1.9, .38], [K.rail + 2.1, .16], [K.rail + 2.22, .22], [K.rail + 2.45, .19], [K.rail + 2.56, 0]], light ? 6 : 9, BRONZE);
  if (!light) for (const s of [-1, 1]) kit.turned([group[0] + s * .75, group[1] - .1], [[K.rail + .5, .34], [K.rail + .95, .3], [K.rail + 1.15, .16], [K.rail + 1.36, .17], [K.rail + 1.45, 0]], 6, BRONZE);
}
