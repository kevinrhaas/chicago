// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * venice-murano-1893.js — the Venice-Murano Company's glass works on the Midway (T-4618).
 *
 * The record's outline was drawn as a plain gabled hall in red, which read as a modern brick
 * factory. No photograph of the building was found. A Week at the Fair (Rand McNally, 1893,
 * p. 240) describes it: "a building in the Italian-Gothic style, richly decorated with glass
 * enamel, and surmounted by the winged lion of St. Mark". Flinn's Official Guide (1893, p. 24)
 * lists the Venice-Murano Company's glassware exhibit at 25 cents.
 *
 * Built from that sentence alone (L-1893-venice-murano-4618): pale plaster walls, an arcade of
 * pointed windows with enamel heads, an enamel frieze under a cornice of Venetian merlons, a
 * gabled centre toward the Midway with the door, the company's name and an enamel roundel, and
 * a gilt winged lion on the gable. Every dimension, the colours, the number of bays, the name
 * board and the three walls away from the Midway are ours. The record's outline is unchanged.
 */
import { facadeKit, counterClockwise } from './facade-frame-1893.js';
import { lettering } from './fair-signs-1893.js';

export const VENICE = Object.freeze({
  base: .9, sill: 1.5, spring: 3.7, apex: 5, frieze: 5.7, cornice: 6.5, parapet: 6.8, merlon: 7.5,
  half: 4.4, out: .3, top: 7.7, gable: 9.2, bay: 3.7,
});

const WALL = '#eee3d0', WHITE = '#f6f1e4', BASE = '#cdbfa6', BLUE = '#274c66', RED = '#8e3327';
const GOLD = '#c9a24a', INK = '#2a2420', ROOF = '#8d5744';

export function drawVeniceMurano(record, datum, bottom, api) {
  const { light, slab } = api;
  const kit = facadeKit(api, datum), { Y } = kit, K = VENICE, foot = bottom - datum;
  const ring = counterClockwise(record.parts[0].pts);
  const walls = kit.frames(ring);
  const mid = (f) => (f.a[1] + f.b[1]) / 2;
  const front = walls.reduce((m, f) => (mid(f) > mid(m) ? f : m));
  const both = (f, tint, ...ps) => { f.face(tint, ...ps); f.face(tint, ...ps.slice().reverse()); };

  // A pointed head over an opening: a gilt border, an enamel field and a boss.
  function head(f, x, w, spring, apex, d) {
    const h = apex - spring;
    const shape = (k, z) => [[x - w * k, spring, z], [x + w * k, spring, z], [x + w * k * .93, spring + h * .45 * k, z],
      [x + w * k * .6, spring + h * .8 * k, z], [x, spring + h * k, z], [x - w * k * .6, spring + h * .8 * k, z], [x - w * k * .93, spring + h * .45 * k, z]];
    f.face(GOLD, ...shape(1.12, d + .03));
    f.face(BLUE, ...shape(.86, d + .05));
    if (light) return;
    const c = spring + h * .36, r = w * .24;
    f.face(GOLD, ...Array.from({ length: 6 }, (_, i) => [x + r * Math.cos(i * Math.PI / 3), c + r * Math.sin(i * Math.PI / 3), d + .07]));
  }

  // One window bay between l and r at depth d: the wall, the sash, colonnettes and the head.
  function bay(f, l, r, d, door = false) {
    const x = (l + r) / 2, w = door ? 1.3 : .8, y0 = door ? foot + .05 : K.sill, spring = door ? K.spring + .2 : K.spring;
    const apex = door ? K.apex + .5 : K.apex;
    f.wall(l, r, door ? foot : K.base, K.frieze, WALL, d, { x, w, y0, y1: spring, fill: door ? 'door' : 'glass', rec: door ? .4 : .25, jamb: WHITE });
    for (const s of [-1, 1]) {
      const c = x + s * (w + .14);
      f.block(c - .09, c + .09, d, d + .1, y0, spring, WHITE);
      f.block(c - .15, c + .15, d, d + .15, spring - .16, spring, WHITE, true);
    }
    if (!door) f.block(x - w - .3, x + w + .3, d, d + .16, y0 - .14, y0, WHITE, true);
    head(f, x, w + .05, spring, apex, d);
  }

  // The base course, a run of bays, the enamel frieze, the cornice and its merlons.
  function range(f, l, r, d) {
    const len = r - l;
    f.block(l, r, d, d + .12, foot, K.base, BASE, true);
    const count = Math.max(1, Math.round(len / K.bay)), w = len / count;
    for (let i = 0; i < count; i++) {
      bay(f, l + i * w, l + (i + 1) * w, d);
      if (light || !i) continue;
      // an enamel roundel between the heads
      const c = l + i * w, y = K.spring + .75;
      for (const [rad, tint, z] of [[.36, WHITE, .02], [.28, RED, .04], [.12, GOLD, .06]]) {
        f.face(tint, ...Array.from({ length: 8 }, (_, k) => [c + rad * Math.cos(k * Math.PI / 4), y + rad * Math.sin(k * Math.PI / 4), d + z]));
      }
    }
    crown(f, l, r, d);
  }
  function crown(f, l, r, d) {
    const len = r - l;
    f.panel(l, r, K.frieze, K.cornice, WALL, d);
    f.block(l, r, d, d + .08, K.frieze, K.frieze + .12, WHITE, true);
    const lozenges = Math.round(len / (light ? 2.2 : 1.1));
    for (let i = 0; i < lozenges; i++) {
      const x = l + (i + .5) * len / lozenges, y = (K.frieze + K.cornice) / 2 + .06, tint = [BLUE, GOLD, RED][i % 3];
      f.face(tint, [x - .3, y, d + .03], [x, y - .24, d + .03], [x + .3, y, d + .03], [x, y + .24, d + .03]);
    }
    f.block(l, r, d, d + .26, K.cornice, K.parapet, WHITE, true);
    const merlons = Math.max(1, Math.round(len / (light ? 2.4 : 1.2)));
    for (let i = 0; i < merlons; i++) {
      const x = l + (i + .5) * len / merlons;
      f.box(x - .3, x + .3, d - .2, d + .06, K.parapet, K.merlon - .25, WALL);
      f.cap(x - .3, x + .3, d - .2, d + .06, K.merlon - .25, K.merlon + .1, WALL);
    }
  }

  for (const f of walls) {
    if (f !== front) { range(f, 0, f.len, 0); continue; }
    const c = f.len / 2, l = c - K.half, r = c + K.half, d = K.out;
    range(f, 0, l, 0); range(f, r, f.len, 0);
    // the gabled centre, standing out from the wall
    f.block(l, c - 1.62, 0, d + .12, foot, K.base, BASE); f.block(c + 1.62, r, 0, d + .12, foot, K.base, BASE);
    f.left(l, 0, d, K.base, K.top, WALL); f.right(r, 0, d, K.base, K.top, WALL);
    bay(f, l, c - 1.7, d); bay(f, c - 1.7, c + 1.7, d, true); bay(f, c + 1.7, r, d);
    f.panel(l, r, K.frieze, K.top, WALL, d);
    // the name on a pale board, in the dark letters of the Midway's other boards
    f.block(l + .5, r - .5, d, d + .05, K.frieze + .15, K.frieze + 1, WHITE, true);
    lettering((tint, ...ps) => f.face(tint, ...ps), 'VENICE-MURANO CO.', c, K.frieze + .36, d + .07,
      2 * K.half - 2, .42, INK, light ? 'sans' : 'roman');
    f.block(l - .1, r + .1, 0, d + .22, K.top, K.top + .25, WHITE, true);
    const eave = K.top + .25;
    f.face(WALL, [l, eave, d], [r, eave, d], [c, K.gable, d]);
    f.face(WALL, [r, eave, -d], [l, eave, -d], [c, K.gable, -d]);
    both(f, ROOF, [l - .1, eave, d + .1], [c, K.gable + .08, d + .1], [c, K.gable + .08, -d - .1], [l - .1, eave, -d - .1]);
    both(f, ROOF, [c, K.gable + .08, d + .1], [r + .1, eave, d + .1], [r + .1, eave, -d - .1], [c, K.gable + .08, -d - .1]);
    // the enamel roundel in the gable
    const y = eave + .62;
    for (const [rad, tint, z] of [[.56, GOLD, .02], [.46, BLUE, .04], [.16, GOLD, .06]]) {
      const sides = light ? 8 : 12;
      f.face(tint, ...Array.from({ length: sides }, (_, k) => [c + rad * Math.cos(k * 2 * Math.PI / sides), y + rad * Math.sin(k * 2 * Math.PI / sides), d + z]));
    }
    // the winged lion of St. Mark on the gable: a gilt mass on a block
    const p = K.gable - .15, top = p + .5;
    f.box(c - .7, c + .7, -.22, .22, p, top, WHITE);
    for (const x of [-.45, .35]) f.box(c + x - .09, c + x + .09, -.12, .12, top, top + .32, GOLD);
    f.box(c - .62, c + .5, -.15, .15, top + .3, top + .68, GOLD);
    f.box(c + .38, c + .78, -.13, .13, top + .58, top + .98, GOLD);
    for (const z of [.16, -.16]) both(f, GOLD, [c - .5, top + .62, z], [c + .28, top + .62, z], [c - .12, top + 1.02, z], [c - .78, top + 1.34, z]);
    if (!light) both(f, GOLD, [c - .62, top + .6, 0], [c - .98, top + .95, 0], [c - .9, top + .56, 0]);
  }
  slab(ring, Y(K.parapet), ROOF);
}
