// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * japanese-tea-1893.js — the Japanese Tea Garden by the canal north of the lagoon (T-4617).
 *
 * The record's rectangle was drawn as one brick-red block with arched windows. Official Views of
 * the World's Columbian Exposition shows the garden twice:
 *
 *   - plate 49, "View of Japanese Tea Garden from Lagoon", from across the water: on the left an
 *     open pavilion on posts at the water's edge under a hipped roof, striped awnings let down on
 *     its sides and JAPANESE TEA HOUSE lettered light on a dark board below its rail; in the
 *     middle and farther back a long low open hall under a hipped roof, again with striped
 *     awnings; on the right a two-storey house; stone lanterns on the grass between them and a
 *     bamboo fence along the shore on the right;
 *   - plate 50, "The Japanese Tea Garden", the two-storey house close to: a hip-and-gable roof,
 *     a pent roof round the ground floor, a band of paper screens under the upper eave, an open
 *     ground floor on posts hung with paper lanterns, and a stone lantern on the grass before it.
 *
 * A Week at the Fair (Rand McNally, 1893, pp. 168-169) says the tea house was two buildings and
 * the larger was chiefly of bamboo under a green bamboo roof, and served tea.
 *
 * What is ours (L-1893-japanese-tea-4617): every dimension, read off the two plates against the
 * record's 23 by 29 m; the place of each building inside the rectangle; all colours but the
 * green roof; the sides no plate shows. The record's rectangle is unchanged and stays one
 * footprint, so the garden is looked into over its fence and not walked.
 */
import { facadeKit } from './facade-frame-1893.js';
import { lettering } from './fair-signs-1893.js';

// Plan in metres from the garden's north-west corner: x south along the water side, y east
// from it. [x0, x1, y0, y1].
export const TEA = Object.freeze({
  water: { at: [1.3, 9.3, 1.3, 7.7], deck: .9, eave: 3.5, rise: 1.5, over: .8 },
  hall: { at: [7.2, 19.2, 14.6, 20.8], deck: .3, eave: 3.1, rise: 1.6, over: .8 },
  house: { at: [18.6, 26.6, 6.2, 12], deck: .5, pent: 3.1, eave: 5.5, rise: 2.1, over: 1 },
  lanterns: [[12.6, 8.6], [22, 3.3]],
  fence: [[11, .5], [28.5, .5], [28.5, 22], [.5, 22], [.5, 9.6]],
});

const WOOD = '#7d6a52', DARK = '#3d342b', PAPER = '#e8e0cb', ROOF = '#77705f', GREEN = '#75815c';
const BAMBOO = '#b79c5e', TIE = '#6f5a32', STONE = '#b9b4a6', CREAM = '#efe6cf', RED = '#a2503f';
const BOARD = '#3b3a36', LETTER = '#f3eee0';

export function teaPlan(record) {
  const pts = record.parts[0].pts;
  const e0 = Math.min(...pts.map((p) => p[0])), n1 = Math.max(...pts.map((p) => p[1]));
  const W = (x, y) => [e0 + y, n1 - x];
  /** A plan rectangle's corners counter-clockwise, its first side the one toward the water. */
  const ring = ([x0, x1, y0, y1]) => [W(x0, y0), W(x1, y0), W(x1, y1), W(x0, y1)];
  return { W, ring };
}

export function drawTeaGarden(record, datum, bottom, api) {
  const { light, slab } = api;
  const kit = facadeKit(api, datum), { Y } = kit, foot = bottom - datum;
  const plan = teaPlan(record);

  const posts = (f, lo, hi, step) => {
    const n = Math.max(1, Math.round(f.len / step));
    for (let i = 0; i <= n; i++) {
      const x = Math.min(f.len - .07, Math.max(.07, i * f.len / n));
      f.box(x - .07, x + .07, -.14, 0, lo, hi, WOOD);
    }
  };
  const deck = (ring, sides, h) => {
    slab(ring, Y(h), WOOD);
    for (const f of sides) f.panel(0, f.len, foot, h, DARK);
  };
  // Striped canvas let down from a beam: a slope, its valance and (close to) its underside.
  const awning = (f, top, drop, out) => {
    const n = Math.max(2, Math.round(f.len / (light ? 1.2 : .6)));
    for (let i = 0; i < n; i++) {
      const a = i * f.len / n, b = (i + 1) * f.len / n, tint = i % 2 ? RED : CREAM;
      f.face(tint, [a, top - drop, out], [b, top - drop, out], [b, top, .04], [a, top, .04]);
      f.panel(a, b, top - drop - .22, top - drop, tint, out);
      if (!light) f.face(tint, [a, top, .04], [b, top, .04], [b, top - drop, out], [a, top - drop, out]);
    }
  };
  const hipped = (front, depth, eave, rise, over, tint) => {
    front.cap(-over, front.len + over, -(depth + over), over, eave, eave + rise, tint, Math.max(0, front.len - depth));
    front.down(-over, front.len + over, eave - .02, -(depth + over), over, DARK);
  };
  const rails = (f, base) => {
    for (const h of [.45, .82]) f.box(0, f.len, -.06, 0, base + h, base + h + .06, WOOD);
  };
  // A paper lantern on its cord.
  const paper = (c, top) => {
    kit.turned(c, [[top - .62, 0], [top - .56, .17], [top - .34, .23], [top - .12, .17], [top - .06, 0]], light ? 5 : 8, PAPER);
    if (!light) kit.turned(c, [[top - .06, .015], [top, .015]], 4, DARK);
  };

  // ---- the pavilion at the water (plate 49, left) ----
  {
    const T = TEA.water, ring = plan.ring(T.at), sides = kit.frames(ring), front = sides[0];
    const depth = sides[1].len, head = T.eave - .25;
    deck(ring, sides, T.deck);
    for (const f of sides) {
      posts(f, T.deck, T.eave, 2.7);
      f.box(0, f.len, -.14, 0, head, T.eave, WOOD);
      rails(f, T.deck);
    }
    for (const f of [sides[3], front, sides[1]]) awning(f, head, .75, 1.05);
    hipped(front, depth, T.eave, T.rise, T.over, ROOF);
    // The name on a dark board under the rail, toward the water.
    front.block(.5, front.len - .5, 0, .05, .1, T.deck - .06, BOARD, true);
    lettering((c, ...ps) => front.face(c, ...ps), 'JAPANESE TEA HOUSE', front.len / 2, .32, .06,
      front.len - 1.9, .34, LETTER, light ? 'sans' : 'block');
  }

  // ---- the long open hall behind (plate 49, middle; the guide's green bamboo roof) ----
  {
    const T = TEA.hall, ring = plan.ring(T.at), sides = kit.frames(ring), front = sides[0];
    const depth = sides[1].len, head = T.eave - .22;
    deck(ring, sides, T.deck);
    for (const f of sides) {
      posts(f, T.deck, T.eave, 2.4);
      f.box(0, f.len, -.14, 0, head, T.eave, BAMBOO);
    }
    // closed at the back with split bamboo
    sides[2].panel(0, sides[2].len, T.deck, head, BAMBOO, -.07);
    if (!light) for (const h of [1.1, 2]) sides[2].panel(0, sides[2].len, h, h + .07, TIE, -.06);
    awning(front, head, .7, 1);
    hipped(front, depth, T.eave, T.rise, T.over, GREEN);
  }

  // ---- the two-storey house (plate 50) ----
  {
    const T = TEA.house, ring = plan.ring(T.at), sides = kit.frames(ring), front = sides[0];
    const D = sides[1].len, L = front.len, over = T.over;
    deck(ring, sides, T.deck);
    sides.forEach((f, i) => {
      posts(f, T.deck, T.eave, 2);
      // ground floor: open toward the water and the garden's middle, boarded behind
      if (i === 0 || i === 3) {
        f.panel(0, f.len, T.deck, T.pent, DARK, -1.5);
        f.box(0, f.len, -.14, 0, T.pent - .3, T.pent, WOOD);
      } else {
        f.panel(0, f.len, T.deck, 1.5, WOOD, -.07);
        f.panel(0, f.len, 1.5, T.pent, PAPER, -.07);
        if (!light) {
          const n = Math.round(f.len / .55);
          for (let k = 1; k < n; k++) f.panel(k * f.len / n - .02, k * f.len / n + .02, 1.5, T.pent, WOOD, -.05);
          f.panel(0, f.len, 2.2, 2.25, WOOD, -.05);
        }
      }
      // the pent roof round the ground floor
      f.face(ROOF, [-1.2, T.pent - .4, 1.2], [f.len + 1.2, T.pent - .4, 1.2], [f.len, T.pent + .25, 0], [0, T.pent + .25, 0]);
      f.face(DARK, [0, T.pent + .23, 0], [f.len, T.pent + .23, 0], [f.len + 1.2, T.pent - .42, 1.2], [-1.2, T.pent - .42, 1.2]);
      // upper floor: boards, then the band of paper screens under the eave
      f.panel(0, f.len, T.pent + .2, T.pent + .75, WOOD, -.07);
      f.panel(0, f.len, T.pent + .75, T.eave - .25, PAPER, -.07);
      f.box(0, f.len, -.14, 0, T.eave - .25, T.eave, WOOD);
      if (!light) {
        const n = Math.round(f.len / .5);
        for (let k = 1; k < n; k++) f.panel(k * f.len / n - .018, k * f.len / n + .018, T.pent + .75, T.eave - .25, WOOD, -.05);
        f.panel(0, f.len, T.pent + 1.5, T.pent + 1.54, WOOD, -.05);
      }
    });
    // paper lanterns along the open front
    const count = light ? 4 : 8;
    for (let k = 0; k < count; k++) paper(front.P((k + .5) * L / count, .55), T.pent - .45);
    // hip-and-gable roof: a hipped skirt, then a gable over the middle
    const q = D * .28, h1 = T.eave + T.rise * .45, h2 = T.eave + T.rise, m = -D / 2;
    front.face(ROOF, [-over, T.eave, over], [L + over, T.eave, over], [L - q, h1, -q], [q, h1, -q]);
    front.face(ROOF, [L + over, T.eave, over], [L + over, T.eave, -(D + over)], [L - q, h1, -(D - q)], [L - q, h1, -q]);
    front.face(ROOF, [L + over, T.eave, -(D + over)], [-over, T.eave, -(D + over)], [q, h1, -(D - q)], [L - q, h1, -(D - q)]);
    front.face(ROOF, [-over, T.eave, -(D + over)], [-over, T.eave, over], [q, h1, -q], [q, h1, -(D - q)]);
    front.face(ROOF, [q, h1, -q], [L - q, h1, -q], [L - q, h2, m], [q, h2, m]);
    front.face(ROOF, [L - q, h1, -(D - q)], [q, h1, -(D - q)], [q, h2, m], [L - q, h2, m]);
    front.face(WOOD, [q, h1, -(D - q)], [q, h1, -q], [q, h2, m]);
    front.face(WOOD, [L - q, h1, -q], [L - q, h1, -(D - q)], [L - q, h2, m]);
    front.down(-over, L + over, T.eave - .02, -(D + over), over, DARK);
  }

  // ---- stone lanterns on the grass ----
  for (const [x, y] of TEA.lanterns) {
    kit.turned(plan.W(x, y), [[foot, .34], [.22, .34], [.3, .15], [1.1, .12], [1.16, .3], [1.24, .3],
      [1.52, .25], [1.58, .43], [1.76, .12], [1.96, .06], [2.02, 0]], light ? 5 : 8, STONE);
  }

  // ---- the bamboo fence along the shore and round the back ----
  for (let i = 1; i < TEA.fence.length; i++) {
    const f = kit.frame(plan.W(...TEA.fence[i - 1]), plan.W(...TEA.fence[i]));
    f.box(0, f.len, -.05, 0, foot, 1.25, BAMBOO);
    if (light) continue;
    for (const h of [.35, .95]) { f.panel(0, f.len, h, h + .06, TIE, .012); f.panel(f.len, 0, h, h + .06, TIE, -.062); }
  }
}
