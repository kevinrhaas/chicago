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
 * T-4953: redrawn from both plates side by side. Plate 49 turns the house's gable to the water, so
 * its long open front, the one plate 50 shows, looks north over the garden. It also shows the
 * hall roofed in split canes, the water pavilion in lapped shingles, a boarded lean-to south of
 * the house, a striped canopy on poles, a thatched shelter, a notice board under its own roof,
 * and a fence of separate canes.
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
  water: { at: [1.3, 9.3, 1.3, 7.7], deck: .9, eave: 3.5, rise: 1.6, over: .9 },
  hall: { at: [7.2, 19.2, 14.6, 20.8], deck: .3, eave: 3.1, rise: 1.9, over: .8 },
  house: { at: [20.6, 26.4, 5.2, 14], deck: .5, pent: 3, eave: 4.85, rise: 2.5, over: 1 },
  lean: [26.45, 28.4, 7, 10.6],
  canopy: [15, 19, 4.6, 8.8],
  shelter: [11.4, 14, 5.2], notice: [10.6, 10.8],
  lanterns: [[15.6, 10.6], [18.4, 12.4], [19.6, 3.2]],
  benches: [[13.4, 11.4, .3], [17.2, 10.2, 1.2]],
  // low lattice hurdles either side of the landing, then canes along the shore and round the back
  hurdles: [[[11.2, .6], [13.2, .6]], [[15.4, .6], [17.4, .6]]],
  fence: [[20.6, .6], [28.5, .6], [28.5, 22], [.5, 22], [.5, 9.6]],
});

const WOOD = '#8a745a', PLANK = '#a38d6e', DARK = '#3d342b', VOID = '#241f1b', PAPER = '#e8e0cb', SHINGLE = '#99917e';
const TILE = '#8d8f8c', TILE2 = '#7d807e', CANE = '#8b9068', CANE2 = '#737a55';
const BAMBOO = '#b79c5e', TIE = '#6f5a32', STONE = '#b9b4a6', CREAM = '#efe6cf', RED = '#a2503f', THATCH = '#7a6a4b';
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
    const n = Math.max(2, Math.round(f.len / (light ? 1 : .2)));
    for (let i = 0; i < n; i++) {
      const a = i * f.len / n, b = (i + 1) * f.len / n, tint = i % 2 ? RED : CREAM;
      f.face(tint, [a, top - drop, out], [b, top - drop, out], [b, top, .04], [a, top, .04]);
      f.panel(a, b, top - drop - .22, top - drop, tint, out);
    }
    if (!light) f.face(CREAM, [0, top - .01, .04], [f.len, top - .01, .04], [f.len, top - drop - .01, out], [0, top - drop - .01, out]);
  };
  const curtain = (f, l, r, lo, hi, d) => {
    const n = Math.max(2, Math.round((r - l) / (light ? .6 : .13)));
    for (let i = 0; i < n; i++) {
      const a = l + i * (r - l) / n, b = l + (i + 1) * (r - l) / n, k = i % 2 ? .04 : 0;
      f.face(i % 2 ? RED : CREAM, [a, lo, d + k], [b, lo, d + .04 - k], [b, hi, d + .04 - k], [a, hi, d + k]);
    }
  };
  const rails = (f, base) => {
    for (const h of [.3, .58, .86]) f.box(0, f.len, -.06, 0, base + h, base + h + .05, WOOD);
    if (!light) for (let i = 1, n = Math.round(f.len / .62); i < n; i++) f.box(i * f.len / n - .02, i * f.len / n + .02, -.05, -.01, base, base + .86, WOOD);
  };
  // A paper lantern on its cord: a tall egg with dark rims, as plate 50 shows a row of them.
  const paper = (c, top) => {
    kit.turned(c, [[top - .82, .07], [top - .76, .15], [top - .58, .23], [top - .38, .25], [top - .2, .2], [top - .12, .1]], light ? 5 : 10, PAPER);
    if (light) return;
    kit.turned(c, [[top - .86, 0], [top - .85, .08], [top - .81, .08]], 8, DARK);
    kit.turned(c, [[top - .13, .1], [top - .09, .1], [top - .08, .012], [top, .012]], 8, DARK);
  };

  /**
   * One slope of a roof in its wall's frame. `half` is the plan run from eave to ridge, hips at 45
   * degrees in plan. With `stop` the long slopes carry a gable above that share of the rise and the
   * short ones end there.
   */
  const slope = (f, { half, over, eave, rise, stop = 0 }, long) => {
    const lo = (t) => stop && long && t > stop ? -over + stop * half - .4 : -over + t * half;
    const end = stop && !long ? stop : 1;
    const at = (x, t, up = 0) => [x, eave + rise * t + up, over - t * half];
    return { f, lo, hi: (t) => f.len - lo(t), end, at, over, half, stop: long ? stop : 0 };
  };
  const spans = (S) => S.stop ? [[0, S.stop], [S.stop + 1e-6, 1]] : [[0, S.end]];
  const sheet = (S, tint) => {
    for (const [a, b] of spans(S)) S.f.face(tint, S.at(S.lo(a), a), S.at(S.hi(a), a), S.at(S.hi(b), b), S.at(S.lo(b), b));
  };
  // Lapped courses: every course starts on a thin shadowed lip over the one below it.
  const shingled = (S, tint, lip, size) => {
    const n = light ? 1 : Math.max(2, Math.round(Math.hypot(S.half, 1.6) * S.end / size));
    for (let i = 0; i < n; i++) {
      const a = S.end * i / n, b = S.end * (i + 1) / n, up = light ? 0 : .028;
      S.f.face(tint, S.at(S.lo(a), a, up), S.at(S.hi(a), a, up), S.at(S.hi(b), b), S.at(S.lo(b), b));
      if (!light) S.f.face(lip, S.at(S.lo(a), a, i ? -.004 : -.05), S.at(S.hi(a), a, i ? -.004 : -.05), S.at(S.hi(a), a, up), S.at(S.lo(a), a, up));
    }
  };
  // Round tiles or canes running up the slope, cut off at the hips.
  const ribbed = (S, pitch, r, up, tint, other) => {
    const width = S.f.len + 2 * S.over, n = Math.round(width / (light ? pitch * 3 : pitch));
    for (let i = 0; i < n; i++) {
      const x = -S.over + (i + .5) * width / n, run = Math.min(x + S.over, S.f.len + S.over - x) / S.half;
      const top = S.stop && x > S.lo(1) + r && x < S.hi(1) - r ? 1 : Math.min(run, S.stop || S.end);
      if (top < .06) continue;
      const w = light ? r * 1.6 : r, c = i % 3 ? tint : other;
      if (light) { S.f.face(c, S.at(x - w, 0, up), S.at(x + w, 0, up), S.at(x + w, top, up), S.at(x - w, top, up)); continue; }
      const k = r * .5;
      S.f.face(c, S.at(x - w, 0), S.at(x - k, 0, up), S.at(x - k, top, up), S.at(x - w, top));
      S.f.face(c, S.at(x - k, 0, up), S.at(x + k, 0, up), S.at(x + k, top, up), S.at(x - k, top, up));
      S.f.face(c, S.at(x + k, 0, up), S.at(x + w, 0), S.at(x + w, top), S.at(x + k, top, up));
      S.f.face(DARK, S.at(x - w, 0), S.at(x + w, 0), S.at(x + k, 0, up), S.at(x - k, 0, up));
    }
  };
  // A raised line from a to b ([along, up, out] in one frame): hips, verges and ridges.
  const bar = (f, a, b, w, h, side, tint) => {
    const g = Math.hypot(b[0] - a[0], b[2] - a[2]), u = [(b[0] - a[0]) / g * w, (b[2] - a[2]) / g * w];
    const p = (q, s, y) => [q[0] + s * u[1], q[1] + y, q[2] - s * u[0]];
    f.face(tint, p(a, -1, h), p(b, -1, h), p(b, 1, h), p(a, 1, h));
    f.face(side, p(b, 1, -.04), p(a, 1, -.04), p(a, 1, h), p(b, 1, h));
    f.face(side, p(a, -1, -.04), p(b, -1, -.04), p(b, -1, h), p(a, -1, h));
    f.face(side, p(a, 1, -.04), p(a, -1, -.04), p(a, -1, h), p(a, 1, h));
    f.face(side, p(b, -1, -.04), p(b, 1, -.04), p(b, 1, h), p(b, -1, h));
  };
  const soffit = (f, len, depth, over, h) => f.down(-over, len + over, h, -(depth + over), over, DARK);
  const canes = (f, lo, hi, gap) => {
    const n = Math.max(1, Math.round(f.len / (light ? gap * 2.4 : gap)));
    for (let i = 0; i <= n; i++) {
      const x = i * f.len / n, t = hi + (light ? 0 : .07 * Math.sin(i * 2.7)), w = light ? .035 : .016;
      const l = Math.max(0, x - w), r = Math.min(f.len, x + w);
      if (light) { f.panel(l, r, lo, t, BAMBOO); f.panel(r, l, lo, t, BAMBOO, -.03); } else f.box(l, r, -.035, 0, lo, t, i % 9 ? BAMBOO : TIE);
    }
    for (const h of [lo + .2, hi - .25]) {
      f.panel(0, f.len, h, h + .05, TIE, .02); f.panel(f.len, 0, h, h + .05, TIE, -.055);
      if (!light) { f.up(0, f.len, h + .05, -.055, .02, TIE); f.down(0, f.len, h, -.055, .02, TIE); }
    }
  };

  // ---- the pavilion at the water (plate 49, left) ----
  {
    const T = TEA.water, sides = kit.frames(plan.ring(T.at)), front = sides[0];
    const depth = sides[1].len, head = T.eave - .25, half = depth / 2 + T.over;
    deck(plan.ring(T.at), sides, T.deck);
    sides.forEach((f, i) => {
      posts(f, T.deck, T.eave, i % 2 ? 3.2 : 4);
      f.box(0, f.len, -.14, 0, head, T.eave, WOOD);
      rails(f, T.deck);
      const S = slope(f, { ...T, half }, i % 2 === 0);
      shingled(S, SHINGLE, '#504a3f', .17);
      if (!light) bar(f, S.at(-T.over + .05, .012), S.at(S.lo(.98), .98), .05, .07, '#504a3f', SHINGLE);
    });
    bar(front, [half - T.over - .1, T.eave + T.rise - .03, -depth / 2], [front.len - half + T.over + .1, T.eave + T.rise - .03, -depth / 2], .09, .1, '#504a3f', SHINGLE);
    soffit(front, front.len, depth, T.over, T.eave - .05);
    for (const f of [sides[3], front, sides[1]]) awning(f, head, .7, 1.05);
    // The name on a dark board hung between the posts under the floor, toward the water.
    front.block(.1, front.len - .1, 0, .05, -.02, T.deck - .04, BOARD, true);
    lettering((c, ...ps) => front.face(c, ...ps), 'JAPANESE TEA HOUSE.', front.len / 2, .17, .06,
      front.len - .8, .58, LETTER, light ? 'sans' : 'block');
  }

  // ---- the long open hall behind (plate 49, middle; the guide's green bamboo roof) ----
  {
    const T = TEA.hall, sides = kit.frames(plan.ring(T.at)), front = sides[0];
    const depth = sides[1].len, head = T.eave - .22, half = depth / 2 + T.over;
    deck(plan.ring(T.at), sides, T.deck);
    sides.forEach((f, i) => {
      posts(f, T.deck, T.eave, 3);
      f.box(0, f.len, -.14, 0, head, T.eave, BAMBOO);
      const S = slope(f, { ...T, half }, i % 2 === 0);
      sheet(S, CANE2);
      ribbed(S, .21, .085, .07, CANE, '#9a9c77');
      bar(f, S.at(-T.over + .03, .008), S.at(S.lo(.985), .985), .07, .11, CANE2, CANE);
    });
    bar(front, [half - T.over - .2, T.eave + T.rise - .02, -depth / 2], [front.len - half + T.over + .2, T.eave + T.rise - .02, -depth / 2], .11, .14, CANE2, CANE);
    soffit(front, front.len, depth, T.over, T.eave - .03);
    // closed at the back with split bamboo, a pale paling behind the tables
    sides[2].panel(0, sides[2].len, T.deck, head, TIE, -.07);
    sides[2].panel(sides[2].len, 0, T.deck, head, DARK, -.1);
    if (!light) for (let i = 0, n = Math.round(sides[2].len / .3); i < n; i++) sides[2].panel(sides[2].len - i * .3 - .05, sides[2].len - i * .3 - .2, 1, 1.9, CREAM, -.11);
    // striped curtains: one let down across the first bay, one drawn back farther along
    curtain(front, .1, 3.9, T.deck + .35, head, .03);
    curtain(front, 7.6, 8.9, T.deck + 1.1, head, .03);
  }

  // ---- the two-storey house: its gable to the water, its open front to the north ----
  {
    const T = TEA.house, sides = kit.frames(plan.ring(T.at)), front = sides[3], west = sides[0];
    const L = front.len, D = west.len, over = T.over, half = D / 2 + over, stop = .46, out = 1.15;
    deck(plan.ring(T.at), sides, T.deck);
    sides.forEach((f, i) => {
      const open = f === front, n = Math.round(f.len / 1.75), bay = f.len / n;
      posts(f, T.deck, T.eave, bay);
      f.box(0, f.len, -.14, 0, T.pent - .3, T.pent, WOOD);
      // ground floor: open toward the garden and, in part, the water; boarded behind
      for (let k = 0; k < n; k++) {
        const a = k * bay + .07, b = (k + 1) * bay - .07;
        if (open || (f === west && k > 0)) {
          f.panel(a - .07, b + .07, T.deck, T.pent - .3, VOID, -1.5);
          if (!light && k % 2) f.panel(a, b, T.deck, 2.5, PAPER, -1.45);
          continue;
        }
        f.panel(a, b, T.deck, T.pent - .3, PLANK, -.08);
        if (light) continue;
        for (let h = T.deck + .42; h < T.pent - .4; h += .42) f.panel(a, b, h, h + .02, DARK, -.075);
        f.panel((a + b) / 2 - .02, (a + b) / 2 + .02, T.deck, T.pent - .3, WOOD, -.06);
      }
      // the pent roof round the ground floor, in thin lapped bark
      const courses = light ? 1 : 9;
      for (let k = 0; k < courses; k++) {
        const a = k / courses, b = (k + 1) / courses, y = (t) => T.pent - .42 + .78 * t, d = (t) => out * (1 - t), up = light ? 0 : .025;
        f.face(SHINGLE, [-d(a), y(a) + up, d(a)], [f.len + d(a), y(a) + up, d(a)], [f.len + d(b), y(b), d(b)], [-d(b), y(b), d(b)]);
        if (!light) f.face('#504a3f', [-d(a), y(a) - (k ? .004 : .05), d(a)], [f.len + d(a), y(a) - (k ? .004 : .05), d(a)], [f.len + d(a), y(a) + up, d(a)], [-d(a), y(a) + up, d(a)]);
      }
      f.face(DARK, [0, T.pent + .3, 0], [f.len, T.pent + .3, 0], [f.len + out, T.pent - .47, out], [-out, T.pent - .47, out]);
      // round posts carry its edge on the open sides
      if (open || f === west) for (const u of open ? [.02, .5, .98] : [.5]) kit.turned(f.P(u * f.len, out - .22), [[foot, .07], [T.pent - .36, .065]], light ? 4 : 8, WOOD);
      // upper floor: a belt of boarded sliding screens, dark above them under the eave
      const sill = T.pent + .36, top = sill + .74;
      f.panel(0, f.len, sill, top, PLANK, -.07);
      f.panel(0, f.len, top, T.eave - .2, VOID, -.1);
      f.box(0, f.len, -.14, .01, T.eave - .2, T.eave, WOOD);
      f.box(0, f.len, -.1, .02, sill - .05, sill + .05, WOOD);
      f.box(0, f.len, -.1, 0, top - .03, top + .03, WOOD);
      if (!light) {
        for (let k = 1, m = Math.round(f.len / .44); k < m; k++) f.box(k * f.len / m - .018, k * f.len / m + .018, -.07, -.045, sill, top, WOOD);
        for (const h of [.25, .5]) f.panel(0, f.len, sill + h, sill + h + .02, DARK, -.065);
      }
      // the tiled roof
      const S = slope(f, { ...T, half, stop }, i % 2 === 1);
      sheet(S, TILE2);
      ribbed(S, .27, .1, .075, TILE, '#9b9c97');
      if (!light) f.face(DARK, S.at(S.lo(0), 0, -.1), S.at(S.hi(0), 0, -.1), S.at(S.hi(0), 0), S.at(S.lo(0), 0));
      // hips with a second, shorter roll over them, and an end tile
      bar(f, S.at(S.lo(0) + .06, .012), S.at(-over + stop * half, stop), .1, .17, TILE2, TILE);
      if (i % 2) {
        // the verges come down from the ridge and turn up in a boss at the foot
        for (const x of [S.lo(1) + .14, S.hi(1) - .14]) {
          bar(f, S.at(x, stop - .05), S.at(x, .985), .13, .16, TILE2, TILE);
          if (!light) bar(f, S.at(x, stop - .08), S.at(x, stop - .02), .17, .26, TILE2, TILE);
        }
      }
      if (i % 2 === 0) {
        // the gable: pale bargeboards before a dark recess with a cross rail
        const w = half * (1 - stop), mid = f.len / 2, d = over - stop * half, y0 = T.eave + T.rise * stop, y1 = T.eave + T.rise;
        f.face(DARK, [mid - w, y0 - .02, d], [mid + w, y0 - .02, d], [mid, y1, d]);
        for (const s of [-1, 1]) {
          const a = [mid + s * w, y0 - .05, d + .37], b = [mid, y1 - .05, d + .37], g = [0, .2, 0];
          const q = [a, b, [b[0], b[1] - .24, b[2]], [a[0], a[1] - .1, a[2]]];
          f.face(PLANK, ...(s < 0 ? [q[3], q[2], q[1], q[0]] : q));
          if (!light) f.face(WOOD, ...(s < 0 ? q : [q[3], q[2], q[1], q[0]]).map(([x, y, z]) => [x, y, z - .05]));
        }
        f.box(mid - w * .55, mid + w * .55, d, d + .07, y0 + .32, y0 + .42, WOOD);
        if (!light) f.box(mid - .05, mid + .05, d, d + .06, y0, y1 - .25, WOOD);
      }
    });
    // ridge: plain courses under a roll of round tiles
    const r0 = -over + stop * half - .42, y = T.eave + T.rise - .05, mid = -D / 2;
    bar(front, [r0, y, mid], [L - r0, y, mid], .1, .2, TILE2, TILE2);
    bar(front, [r0 - .04, y + .2, mid], [L - r0 + .04, y + .2, mid], .14, .07, TILE, TILE);
    soffit(front, L, D, over, T.eave - .02);
    // paper lanterns under the edge of the pent roof
    const count = light ? 4 : 6;
    for (let k = 0; k < count; k++) paper(front.P((k + .6) * L / count, .72), T.pent - .32);
    for (let k = 0; k < 2; k++) paper(west.P(D * (.45 + .3 * k), .72), T.pent - .32);
    // the raised floor's edge, where guests sat
    front.box(.2, L - .2, .1, .62, foot, .42, PLANK);
  }

  // ---- the boarded lean-to south of the house (plate 49, right) ----
  {
    const sides = kit.frames(plan.ring(TEA.lean)), eave = 2.5, over = .4, half = (TEA.lean[1] - TEA.lean[0]) / 2 + over;
    sides.forEach((f, i) => {
      f.panel(0, f.len, foot, eave, PLANK);
      if (!light) for (let h = .35; h < eave - .1; h += .36) f.panel(0, f.len, h, h + .02, DARK, .006);
      shingled(slope(f, { half, over, eave, rise: .75 }, i % 2 === 1), SHINGLE, '#504a3f', .2);
    });
    soffit(sides[1], sides[1].len, sides[0].len, over, eave - .05);
    const f = sides[0], c = f.len / 2;
    f.panel(c - .5, c + .5, 1.45, 2.1, VOID, .01);
    if (!light) for (let k = 0; k <= 8; k++) f.box(c - .5 + k * .125 - .015, c - .5 + k * .125 + .015, .01, .035, 1.45, 2.1, WOOD);
  }

  // ---- the striped canopy on poles before the house ----
  {
    const sides = kit.frames(plan.ring(TEA.canopy)), f = sides[0], depth = sides[1].len;
    for (const x of [.06, f.len / 2, f.len - .06]) for (const d of [-.06, -depth + .06]) kit.turned(f.P(x, d), [[foot, .045], [2.75, .04]], light ? 4 : 6, WOOD);
    const n = Math.round(f.len / (light ? 1 : .2)), m = light ? 1 : 3;
    for (let i = 0; i < n; i++) {
      const a = i * f.len / n, b = (i + 1) * f.len / n, tint = i % 2 ? RED : CREAM;
      // the cloth sags between its poles
      for (let k = 0; k < m; k++) {
        const u = k / m, v = (k + 1) / m, y = (t) => 2.72 - .3 * Math.sin(Math.PI * t) * (light ? 0 : .5);
        const q = [[a, y(u), -depth * u], [b, y(u), -depth * u], [b, y(v), -depth * v], [a, y(v), -depth * v]];
        f.face(tint, ...q);
        if (!light) f.face(tint, ...q.map(([x, h, d]) => [x, h - .012, d]).reverse());
      }
      f.face(tint, [a, 2.5, .01], [b, 2.5, .01], [b, 2.72, .01], [a, 2.72, .01]);
    }
  }

  // ---- small things on the grass ----
  {
    const [x0, x1, y0] = TEA.shelter, f = kit.frame(plan.W(x0, y0), plan.W(x1, y0));
    for (const x of [.25, f.len - .25]) f.box(x - .05, x + .05, -.05, .05, foot, 1.5, WOOD);
    f.cap(-.15, f.len + .15, -.8, .8, 1.35, 1.95, THATCH, f.len + .1);
    f.down(-.15, f.len + .15, 1.34, -.8, .8, DARK);
    if (!light) for (let k = 1; k < 5; k++) for (const s of [-1, 1]) {
      const t = k / 5, y = 1.35 + .6 * t + .012, d = s * .8 * (1 - t), a = [-.1, y, d], b = [f.len + .1, y, d];
      const up = [0, .04, -s * .04], q = s > 0 ? [a, b] : [b, a];
      f.face('#62543a', q[0], q[1], q[1].map((v, j) => v + up[j]), q[0].map((v, j) => v + up[j]));
    }
    const [nx, ny] = TEA.notice, ring = [nx - .8, nx + .8, ny, ny + 1.1], k = kit.frames(plan.ring(ring));
    k.forEach((g, i) => {
      posts(g, foot, 2.2, 3);
      shingled(slope(g, { half: .95, over: .4, eave: 2.2, rise: .45 }, i % 2 === 0), SHINGLE, '#504a3f', .24);
    });
    soffit(k[0], 1.6, 1.1, .4, 2.15);
    k[0].block(.2, 1.35, -.03, .02, .5, 2, CREAM, true); k[0].panel(1.35, .2, .5, 2, CREAM, -.031);
    for (const [bx, by, turn] of TEA.benches) {
      const c = Math.cos(turn), q = Math.sin(turn), g = kit.frame(plan.W(bx - .75 * c, by - .75 * q), plan.W(bx + .75 * c, by + .75 * q));
      g.box(0, g.len, -.45, 0, .4, .46, CREAM); g.down(0, g.len, .4, -.45, 0, WOOD);
      for (const x of [.08, g.len - .08]) for (const d of [-.4, -.02]) g.box(x - .025, x + .025, d - .025, d + .02, foot, .4, BAMBOO);
    }
  }

  // ---- stone lanterns: a stepped foot, a ringed shaft, the lamp box, a broad curled cap and a ball ----
  for (const [x, y] of TEA.lanterns) {
    const at = plan.W(x, y), n = light ? 6 : 12;
    kit.turned(at, [[foot, .46], [.1, .46], [.1, .36], [.24, .32], [.3, .17], [.66, .15], [.69, .19], [.77, .19], [.8, .15], [1.14, .17],
      [1.24, .32], [1.34, .34], [1.36, .2]], n, STONE);
    kit.turned(at, [[1.36, .2], [1.68, .2]], n, light ? STONE : '#8b8678');
    if (!light) for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2 + .4, c = Math.cos(a), q = Math.sin(a), p = (u, r) => [at[0] + c * r - q * u, at[1] + q * r + c * u];
      kit.frame(p(-.06, .205), p(.06, .205)).panel(0, .12, 1.42, 1.62, VOID);
    }
    kit.turned(at, [[1.66, .2], [1.66, .44], [1.73, .49], [1.77, .44], [1.84, .26], [1.94, .11], [1.97, .07], [2.01, .12], [2.08, .13], [2.15, .09], [2.22, 0]], n, STONE);
  }

  // ---- bamboo: the hurdles by the landing, then canes along the shore and round the back ----
  for (const [a, b] of TEA.hurdles) canes(kit.frame(plan.W(...a), plan.W(...b)), foot, .95, .24);
  for (let i = 1; i < TEA.fence.length; i++) canes(kit.frame(plan.W(...TEA.fence[i - 1]), plan.W(...TEA.fence[i])), foot, 1.3, .2);
}
