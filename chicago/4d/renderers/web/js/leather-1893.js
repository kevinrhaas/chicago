// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * leather-1893.js — the Shoe and Leather Building at the 1893 fair (T-4616).
 *
 * The record's rectangle was drawn as one buff box under a gable. Two pictures show the hall:
 *
 *   - Official Views of the World's Columbian Exposition, plate 87 ("The Krupp Building"), has
 *     its north end and lake side at the left edge: a white hall two storeys high, the bays
 *     marked off by flat pilasters, each bay with a group of tall narrow windows on both
 *     storeys and small lights over them, a round-arched door, flagstaffs along the eave.
 *   - "In Shoe and Leather Building", from the Werner Company's Columbian Gallery (1893; Field
 *     Museum print GN90799d_CG_153w, on Commons), shows what the roof covered: a nave open to
 *     timber trusses, a gallery down each side, and a clerestory of windows over the galleries.
 *
 * So the hall is drawn as that section: aisles two storeys high under lean-to roofs, a
 * clerestory band, the nave's low gable above. What is ours (L-1893-leather-4616): every
 * dimension (the bay, the storey heights, the aisles' depth), the south end and the west side,
 * which no picture found shows and which repeat the pictured sides, and the ends' doors. The
 * record's rectangle and its ridge height are unchanged.
 */
import { facadeKit, endFirst } from './facade-frame-1893.js';

export const LEATHER = Object.freeze({
  bay: 5.7, aisle: 9.6,
  sill: 1.05, head: 3.9, floor: 4.8, sill2: 5.65, head2: 8.3, eave: 9.6,
  lean: 11.3, clerestory: 13.4,
});

const WALL = '#ece6d6', TRIM = '#f6f1e5', SHADE = '#d2cab6', ROOF = '#7b806c', POLE = '#d8d2c2';

export function drawLeather(record, datum, bottom, api) {
  const { light } = api;
  const kit = facadeKit(api, datum), G = LEATHER, foot = bottom - datum;
  const body = record.parts[0], ridge = body.height_m;
  const mid = body.pts.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4], [0, 0]);
  const ring = endFirst(body.pts, [mid[0] - 1000, mid[1] + 1000]); // side 0: the end toward Krupp
  const sides = kit.frames(ring), W = sides[0].len, L = sides[1].len;

  function windows(f, l, r, lo, hi, y0, y1, count) {
    const w = (r - l) / count;
    for (let i = 0; i < count; i++) {
      f.wall(l + i * w, l + (i + 1) * w, lo, hi, WALL, 0, { x: l + (i + .5) * w, w: count === 1 ? w * .36 : Math.min(w * .3, .4), y0, y1, rec: .26, jamb: SHADE });
    }
  }
  function pilaster(f, x, top) {
    f.block(x - .36, x + .36, 0, .2, foot, top - .5, TRIM);
    if (!light) { f.block(x - .46, x + .46, 0, .28, foot, .7, TRIM); f.block(x - .46, x + .46, 0, .28, top - .9, top - .5, TRIM, true); }
  }
  function entablature(f, l, r, top) {
    f.block(l, r, 0, .14, top - .5, top - .22, TRIM, true);
    f.block(l, r, 0, .34, top - .22, top, TRIM, true);
  }
  function door(f, x, half, top) {
    f.wall(x - half - .7, x + half + .7, foot, top, WALL, .22, { x, w: half, y0: .05, y1: Math.min(top - .5, 2.6 + half), arch: true, fill: 'door', rec: .6, jamb: SHADE });
    f.left(x - half - .7, 0, .22, foot, top, TRIM); f.right(x + half + .7, 0, .22, foot, top, TRIM);
  }
  /** A two-storey run of bays between l and r with a door in the bays listed. */
  function storeys(f, l, r, doors = []) {
    const n = Math.max(1, Math.round((r - l) / G.bay)), w = (r - l) / n, group = light ? 1 : 4;
    for (let i = 0; i < n; i++) {
      const a = l + i * w + .36, b = l + (i + 1) * w - .36;
      if (doors.includes(i)) {
        const x = (a + b) / 2;
        f.panel(a, x - 2.2, foot, G.floor, WALL); f.panel(x + 2.2, b, foot, G.floor, WALL);
        door(f, x, 1.5, G.floor);
      } else {
        if (light) f.wall(a, b, foot, G.floor, WALL, 0, { x: (a + b) / 2, w: (b - a) * .36, y0: G.sill, y1: G.head, rec: .26, jamb: SHADE });
        else windows(f, a, b, foot, G.floor, G.sill, G.head, group);
      }
      if (light) f.wall(a, b, G.floor, G.eave - .5, WALL, 0, { x: (a + b) / 2, w: (b - a) * .36, y0: G.sill2, y1: G.head2, rec: .26, jamb: SHADE });
      else {
        windows(f, a, b, G.floor, G.head2 + .22, G.sill2, G.head2, group);
        // the small lights over each group
        windows(f, a, b, G.head2 + .22, G.eave - .5, G.head2 + .42, G.eave - .68, group);
        f.block(a, b, 0, .1, G.floor - .14, G.floor + .1, TRIM, true);
      }
      f.panel(a - .36, a, foot, G.eave - .5, WALL); f.panel(b, b + .36, foot, G.eave - .5, WALL);
      pilaster(f, l + i * w, G.eave);
      if (i % 3 === 0 && !light) staff(f, l + i * w, G.eave);
    }
    pilaster(f, r, G.eave);
    entablature(f, l, r, G.eave);
    f.block(l, r, 0, .12, foot, .5, TRIM);
  }
  function staff(f, x, base) {
    kit.turned(f.P(x, -.3), [[base - .2, .07], [base + 5.2, .04], [base + 5.3, 0]], 4, POLE);
  }

  // ---- the long sides: aisles two storeys high under lean-to roofs, the clerestory above ----
  const nBays = Math.round(L / G.bay);
  for (const i of [1, 3]) {
    const f = sides[i];
    storeys(f, 0, f.len, [Math.floor(nBays / 2)]);
    // lean-to roof up to the clerestory wall
    f.face(ROOF, [0, G.eave, 0], [f.len, G.eave, 0], [f.len, G.lean, -G.aisle], [0, G.lean, -G.aisle]);
    // the clerestory: a light over every bay
    const n = light ? Math.round(nBays / 2) : nBays, w = f.len / n;
    for (let k = 0; k < n; k++) {
      f.wall(k * w, (k + 1) * w, G.lean, G.clerestory - .3, WALL, -G.aisle, { x: (k + .5) * w, w: w * .34, y0: G.lean + .45, y1: G.clerestory - .55, rec: .2, jamb: SHADE });
    }
    f.block(0, f.len, -G.aisle, -G.aisle + .3, G.clerestory - .3, G.clerestory, TRIM, true);
    // the nave's slope to the ridge
    f.face(ROOF, [0, G.clerestory, -G.aisle + .3], [f.len, G.clerestory, -G.aisle + .3], [f.len, ridge, -W / 2], [0, ridge, -W / 2]);
  }

  // ---- the ends: the section shown as a front, the nave between the two aisles ----
  for (const i of [0, 2]) {
    const f = sides[i], a = G.aisle, b = f.len - G.aisle, c = f.len / 2;
    storeys(f, 0, a); storeys(f, b, f.len);
    // the aisles' lean-to ends
    f.face(WALL, [0, G.eave, 0], [a, G.eave, 0], [a, G.lean, 0]);
    f.face(WALL, [b, G.eave, 0], [f.len, G.eave, 0], [b, G.lean, 0]);
    // the nave front: three bays, the door in the middle one, a great lunette over it
    const w = (b - a) / 3;
    f.panel(a, a + w, foot, G.floor, WALL); f.panel(b - w, b, foot, G.floor, WALL);
    door(f, c, 2.1, G.floor);
    f.panel(a + w, c - 2.8, foot, G.floor, WALL); f.panel(c + 2.8, b - w, foot, G.floor, WALL);
    for (const k of [0, 2]) {
      const l = a + k * w + .36, r = a + (k + 1) * w - .36;
      if (!light) {
        // windows over the plain ground storey of the side bays
        for (let j = 0; j < 3; j++) {
          const x = l + (j + .5) * (r - l) / 3;
          f.face('#789198', [x - .4, G.sill, .02], [x + .4, G.sill, .02], [x + .4, G.head, .02], [x - .4, G.head, .02]);
        }
      }
      windows(f, l, r, G.floor, G.eave, G.sill2, G.head2, light ? 1 : 3);
      f.panel(l - .36, l, G.floor, G.eave, WALL); f.panel(r, r + .36, G.floor, G.eave, WALL);
    }
    f.wall(a + w, b - w, G.floor, G.clerestory, WALL, 0, { x: c, w: Math.min(w / 2 - .7, 3.2), y0: G.floor + .9, y1: G.clerestory - .9, arch: true, rec: .35, jamb: SHADE });
    f.panel(a, a + w, G.eave, G.clerestory, WALL); f.panel(b - w, b, G.eave, G.clerestory, WALL);
    for (const x of [a, a + w, b - w, b]) pilaster(f, x, G.clerestory);
    entablature(f, a, b, G.clerestory);
    f.block(a, b, 0, .12, G.floor - .14, G.floor + .1, TRIM, true);
    // the gable
    f.face(WALL, [a, G.clerestory, 0], [b, G.clerestory, 0], [c, ridge, 0]);
    const rake = (x0, h0, x1, h1) => {
      f.face(TRIM, [x0, h0 - .32, .3], [x1, h1 - .32, .3], [x1, h1, .3], [x0, h0, .3]);
      f.face(TRIM, [x0, h0, .3], [x1, h1, .3], [x1, h1, 0], [x0, h0, 0]);
    };
    rake(a, G.clerestory, c, ridge + .05); rake(c, ridge + .05, b, G.clerestory);
    if (!light) staff(f, c, ridge);
  }
}
