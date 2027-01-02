// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * holmes-row.js — the buildings that touch Holmes's: six one-storey frame stores, 705-715 W. 63rd,
 * and the two-storey brick double store at 6310-6312 Wallace, south of the alley.
 *
 * Same frame as holmes-building.js: origin the lot corner at 63rd and Wallace, e east, n north.
 * Outlines from sheet 65 of the 1895 Sanborn; the brick row and the easternmost shop from two
 * photographs of August 1895. place.state 'aug_1895' hangs the signs of that month; what the
 * brick row's signs said in July 1893 is not recorded and it is left unlettered.
 */
import { mat, FAMILY as F } from '../city-kit-1893.js';
import { C, brickwork, shopWindow, entry, drygoods } from './holmes-parts.js';

const PARTY = -42.09, HALF = 7.05, WEST = -13.8;
const PAINT = mat('#5f5348', F.signpaint), PAINT_DARK = mat('#40362f', F.signpaint), IRON = mat('#7f766a', F.signpaint), TIN = mat('#cfc9bb', F.iron);
const SHOPS = [   // u east, u west, rear, top of the false front, paint
  { n: 705, a: -14.27, b: -20.1, back: -17.1, top: 6.16, wall: '#bcb3a0' }, { n: 707, a: -20.1, b: -26.6, back: -17.1, top: 5.5, wall: '#a39883' },
  { n: 709, a: -26.6, b: -32.9, back: -17.1, top: 5.9, wall: '#8f8a7d' }, { n: 711, a: -32.9, b: -37.8, back: -17.1, top: 5.4, wall: '#a79a7c' },
  { n: 713, a: -37.8, b: -42.6, back: -13.3, top: 5.7, wall: '#9a8f80' }, { n: 715, a: -42.6, b: -46.7, back: -13.3, top: 5.4, wall: '#b0a68f' },
];

export function draw(kit, place = {}) {
  const burnt = place.state === 'aug_1895';
  brickRow(kit, burnt);
  SHOPS.forEach((s, i) => frameShop(kit, s, i, burnt));
}

function brickRow(kit, signs) {
  const S = PARTY - HALF, W = kit.wall([[0, S], [0, PARTY + HALF]]), at = (d, k) => HALF + k * d;   // k = 1 is the north half, -1 the south
  const ops = [1, -1].flatMap((k) => [{ s: at(1.49, k), y: 5.35, h: 2.1 }, { s: at(4.54, k), w: 2.05, y: 5.35, h: 2.14 }]);
  brickwork(kit, W, { y0: 4.62, y1: 9.0 }, C.brick, ops);
  for (const o of ops) W.hood({ w: 0.95, head: 'seg', rise: o.w ? 0.24 : 0.15, ...o }, { m: C.brickDark, w: 0.2, out: 0.015 });
  // corbelled brick course under a tin coping
  W.moulding(0, W.length, [[8.5, 0], [8.5, 0.09], [8.72, 0.09], [8.74, 0.05], [8.98, 0.05], [8.98, 0]], C.brick);
  kit.fine(() => { for (let s = 0.06, i = 0; s < W.length - 0.1; s += 0.23, i++) { W.box(s, s + 0.12, 8.34, 8.5, 0, 0.08, C.brick); W.box(s + 0.02, s + 0.1, 8.25, 8.34, 0, 0.045, C.brickDark); } });
  W.box(0, W.length, 8.98, 9.07, -0.32, 0.09, mat('#8f8377', F.stone));
  // the painted cornice over the shops, tinned on top
  W.moulding(-0.02, W.length + 0.02, [[4.4, 0], [4.4, 0.06], [4.47, 0.08], [4.5, 0.05], [4.62, 0.07], [4.68, 0.2], [4.74, 0.24], [4.74, 0]], PAINT_DARK);
  W.moulding(-0.02, W.length + 0.02, [[4.74, 0], [4.74, 0.26], [4.79, 0.26], [4.86, 0]], TIN);
  for (const k of [1, -1]) shopHalf(kit, W, (d0, d1) => { const a = at(d0, k), b = at(d1, k); return a < b ? [a, b] : [b, a]; }, k);
  // the pier the two stores share
  brickPier(W, HALF - 0.29, HALF + 0.29);
  if (signs) {
    W.sign({ lines: [{ text: 'B. M. GOOKIN', size: 0.82 }, { text: 'VAL. BLATZ', size: 1.1 }, { text: '      TABLE BEERS', size: 0.9 }], s: HALF + 4.7, y: 3.69, w: 3.05, h: 0.8, z: 0.34, color: '#4f463c', bg: '#dcd6c6', thick: 0.05, spacing: 0.05 });
    W.sign({ lines: [{ text: 'FOR RENT', size: 0.95 }, ' '], s: at(2.72, -1), y: 1.62, w: 0.55, h: 0.5, z: -0.08, color: '#39332c', bg: '#ddd8cb' });
  }
  if (signs) {   // blinds, papers and a curtain as they hung that month
    const l = at(2.95, -1), r = at(1.5, -1), n0 = at(1.9, 1), c0 = at(4.8, 1), c1 = at(6.2, 1);
    W.rect(l, r, 2.1, 2.94, -0.13, C.paper); W.rect(c0, c1, 0.75, 2.9, -0.13, mat('#a39a89', F.cloth));
    for (const [s0, y0, w, h] of [[0, 1.5, 0.62, 0.72], [0.05, 0.95, 0.55, 0.5], [-0.3, 1.25, 0.28, 0.6]]) W.rect(n0 + s0, n0 + s0 + w, y0, y0 + h, -0.12, C.paper);
  }
  // the other sides: common brick, and the two-storey frame galleries on sheet 65
  const back = (s, y) => ({ s, w: 0.95, y, h: 1.95, head: 'seg', rise: 0.12, reveal: 0.12, sash: { frame: C.white }, sill: { m: C.stone } });
  const door = (s, y) => ({ s, w: 0.9, y, h: 2.25, reveal: 0.12, sash: { type: 'door', frame: C.wood } });
  kit.wall([[0, PARTY + HALF], [WEST, PARTY + HALF]]).skin({ y1: 9.0 }, C.common);
  kit.wall([[WEST, S], [0, S]]).skin({ y1: 9.0 }, C.common);
  kit.wall([[WEST, PARTY + HALF], [WEST, S]]).skin({ y1: 8.3 }, C.common, [1, 2].flatMap((h) => { const o = (h - 1) * HALF; return [back(o + 1.6, 1), door(o + 3.5, 0.15), back(o + 5.4, 1), back(o + 1.6, 5.2), door(o + 3.5, 4.3), back(o + 5.4, 5.2)]; }));
  const out = WEST - 1.7;
  for (const y of [4.1, 7.35]) kit.prism([[out, S + 0.5], [WEST, S + 0.5], [WEST, PARTY + HALF - 0.5], [out, PARTY + HALF - 0.5]], y, y + 0.14, kit.M.boards);
  for (const n of [S + 0.55, S + 3.7, PARTY - 0.3, PARTY + 0.3, PARTY + 3.4, PARTY + HALF - 0.55]) kit.box(out + 0.08, n, 0.13, 0.13, 0, 7.35, kit.M.boards);
  kit.fine(() => {
    kit.box(out + 0.08, PARTY, 0.06, 2 * HALF - 1, 5.15, 5.22, kit.M.boards);
    for (let n = S + 0.7; n < PARTY + HALF - 0.6; n += 0.22) kit.box(out + 0.08, n, 0.03, 0.05, 4.24, 5.15, kit.M.boards);
    for (const [n, d] of [[S + 2.4, 1], [PARTY + 2.2, 1]]) for (let i = 0; i < 14; i++) kit.box(out + 0.65, n + i * 0.24 * d, 0.9, 0.27, i * 0.3, i * 0.3 + 0.05, kit.M.boards);
    for (const n of [S + 2.4, PARTY + 2.2]) for (const u of [0.22, 1.08]) kit.bar([out + u, n - 0.1, 0], [out + u, n + 3.4, 4.2], 0.05, kit.M.boards);
  });
  // roof falling to the rear behind its parapets, the party wall and two stacks
  kit.quad([WEST, S, 8.3], [0, S, 8.75], [0, PARTY + HALF, 8.75], [WEST, PARTY + HALF, 8.3], kit.M.gravel);
  for (const n of [S + 0.13, PARTY, PARTY + HALF - 0.13]) { kit.box(WEST / 2, n, -WEST, 0.26, 8.3, 9.0, C.common); kit.box(WEST / 2, n, -WEST, 0.34, 9.0, 9.06, mat('#8f8377', F.stone)); }
  for (const n of [S + 0.35, PARTY + HALF - 0.35]) kit.box(-8.5, n, 0.9, 0.5, 8.4, 10.1, C.common, { top: C.char });
  // two flues stood against and beside the taller building in August 1895
  kit.lathe(-2.05, -35.3, [[0.1, 8.6], [0.1, 12.5], [0.14, 12.52], [0.14, 12.7], [0, 12.7]], IRON, 8); kit.lathe(-6.2, -36, [[0.08, 8.4], [0.08, 11.66], [0, 11.66]], IRON, 8);
  kit.box(-0.18, PARTY, 0.36, 2 * HALF, 8.6, 9.0, C.common);
}
function brickPier(W, a, b) {
  W.box(a, b, 0, 4.4, -0.35, 0.02, C.brick);
  for (const [y0, y1, o] of [[2.37, 2.57, 0.05], [4.22, 4.4, 0.04]]) W.box(a - 0.01, b + 0.01, y0, y1, -0.3, o, C.rough);
}
/** One store: the upstairs door by the party pier, a window, the shop's recessed entry, a window. */
function shopHalf(kit, W, span, k) {
  const post = (d, w = 0.16) => {
    const [a, b] = span(d, d + w), m = (a + b) / 2;
    W.box(a, b, 0, 4.4, -0.1, 0.03, IRON);
    kit.fine(() => { for (const y of [0.55, 1.05, 2.55, 2.92, 3.28, 4.0]) W.box(a - 0.025, b + 0.025, y, y + 0.06, -0.05, 0.06, IRON); W.box(m - 0.035, m + 0.035, 1.15, 2.5, 0.03, 0.065, IRON); });
  };
  brickPier(W, ...span(6.27, 7.05));
  post(1.3); post(2.98, 0.24); post(4.56);
  // the stair door, set back, with its light over
  const [a, b] = span(0.29, 1.3);
  W.rect(a, b, 0, 0.14, 0, C.rough);
  W.skin({ s0: a, s1: b, y0: 0.14, y1: 4.4 }, PAINT, [{ s: (a + b) / 2, w: b - a - 0.14, y: 0.16, h: 2.66, reveal: 0.05, sash: { type: 'door', solid: 1, frame: PAINT } },
    { s: (a + b) / 2, w: b - a - 0.14, y: 3.02, h: 1.3, reveal: 0.05, sash: { type: 'plate', frame: PAINT } }], { z: -0.34 });
  W.rect(a, b, 0.14, 4.4, -0.6, C.inside);
  kit.fine(() => { for (let y = 0.3; y < 2.7; y += 0.48) { W.box(a + 0.18, b - 0.18, y, y + 0.36, -0.37, -0.34, PAINT); W.box(a + 0.16, b - 0.16, y + 0.36, y + 0.39, -0.37, -0.32, IRON); } });
  for (const s of [a, b]) kit.quad(W.point(s, 0.14, 0), W.point(s, 0.14, -0.34), W.point(s, 4.4, -0.34), W.point(s, 4.4, 0), PAINT);
  W.poly([[a, 4.4, -0.34], [b, 4.4, -0.34], [b, 4.4, 0], [a, 4.4, 0]], PAINT);
  for (const [d0, d1] of [[1.47, 2.97], [4.73, 6.26]]) {
    const [l, r] = span(d0, d1);
    shopWindow(kit, W, l, r, { sill: 0.56, top: 4.4, transom: 1.42, frame: PAINT, z: -0.06, blind: k < 0 && d0 < 2 ? 1.1 : 0, goods: k > 0 ? drygoods(kit) : null });
    lights(kit, W, l, r, -0.05);
    kit.fine(() => W.box((l + r) / 2 - 0.02, (l + r) / 2 + 0.02, 3.23, 4.38, -0.08, -0.03, PAINT));
  }
  const [l, r] = span(3.23, 4.56);
  entry(kit, W, l, r, { y: 0.14, top: 4.4, depth: 0.95, splay: 0.12, frame: PAINT, door: PAINT_DARK, doorH: 2.5, z: -0.04 });
  W.rect(l, r, 0, 0.14, 0, C.rough);
}
/** A strip of small lights between the shop glass and the transom. */
function lights(kit, W, l, r, z) {
  W.box(l, r, 2.95, 3.0, z, z + 0.07, IRON); W.box(l, r, 3.2, 3.25, z, z + 0.07, IRON);
  W.rect(l, r, 3.0, 3.2, z + 0.01, C.inside);
  kit.fine(() => { for (const s of [l + 0.05, (l + r) / 2, r - 0.05]) W.box(s - 0.025, s + 0.025, 3.0, 3.2, z, z + 0.06, IRON); });
}

/** A one-storey frame store behind a boarded false front. Only 705 is in a photograph. */
function frameShop(kit, { n, a, b, back, top, wall }, i, signs) {
  const front = -1.54, W = kit.wall([[a, front], [b, front]]), L = a - b, paint = mat(wall, F.frame), trim = i % 2 ? PAINT : PAINT_DARK, roof = 4.9;
  const half = n === 705 ? 3.65 : L;
  W.skin({ y0: 3.98, y1: 5.36 }, paint);
  W.rect(0, half, 5.36, top, 0, paint);
  if (half < L) W.box(half - 0.01, half, 5.36, top, -0.14, 0, paint);
  W.box(-0.02, half + 0.02, top, top + 0.07, -0.16, 0.05, trim); if (half < L) W.box(half, L, 5.36, 5.42, -0.16, 0.05, trim);
  W.rect(L, 0, 0, 0, 0, paint);
  // sign board and the moulding over the glass
  W.box(0.02, L - 0.02, 4.86, 5.34, 0, 0.05, mat('#2b2725', F.signpaint));
  W.moulding(0, L, [[3.5, 0], [3.5, 0.05], [3.6, 0.06], [3.68, 0.12], [3.9, 0.14], [3.94, 0.2], [4.0, 0.2], [4.02, 0]], trim);
  if (n === 705) {
    W.sign({ text: 'GREGSON', s: 1.62, y: 5.07, w: 1.95, h: 0.34, z: 0.07, color: '#ddd8ca', font: '700 Arial, Helvetica, sans-serif', spacing: 0.06 });
    if (signs) W.sign({ text: 'SCHE', s: 3.9, y: 5.05, w: 1.0, h: 0.32, z: 0.07, color: '#ddd8ca', font: '700 Arial, Helvetica, sans-serif', spacing: 0.06 });
  } else W.sign({ text: String(n), s: L / 2, y: 5.08, w: 0.7, h: 0.3, z: 0.07, color: '#cfc8b6' });
  // post, window, entry, window, post
  const e0 = L / 2 - 0.75, e1 = L / 2 + 0.75;
  for (const s of [0, L - 0.14]) W.box(s, s + 0.14, 0, 3.52, -0.12, 0.04, trim);
  for (const [l, r] of [[0.14, e0], [e1, L - 0.14]]) {
    shopWindow(kit, W, l, r, { sill: 0.62, top: 3.5, transom: 0.7, lights: r - l > 1.9 ? [1, 1] : [1], frame: trim, z: -0.05, goods: drygoods(kit) });
    if (n === 705) kit.fine(() => { for (let s = l + 0.2; s < r - 0.5; s += 0.95) { W.rect(s, s + 0.62, 2.75, 3.42, -0.14, C.white); W.box(s + 0.06, s + 0.56, 3.05, 3.09, -0.14, -0.13, C.shelf); W.box(s + 0.06, s + 0.5, 2.9, 2.93, -0.14, -0.13, C.shelf); } });
  }
  entry(kit, W, e0, e1, { top: 3.5, depth: 1.0, splay: 0.3, frame: trim, door: PAINT, doorH: 2.35, z: -0.03 });
  // the shed behind
  const side = (q, r, ops = []) => kit.wall([q, r]).skin({ y1: 3.9 }, kit.M.clapboard, ops);
  const opening = (s, y, w = 0.85, h = 1.5) => ({ s, w, y, h, reveal: 0.06, sash: { frame: C.white }, sill: { h: 0.06, out: 0.05, m: C.white } });
  const ends = [[a, front], [b, front], [b, back], [a, back]];
  side(ends[1], ends[2], i === SHOPS.length - 1 ? [opening(4, 1.3), opening(8, 1.3)] : []); side(ends[3], ends[0]);
  side(ends[2], ends[3], [opening(1.3, 1.2), { s: L - 1.5, w: 0.9, y: 0.1, h: 2.1, reveal: 0.06, sash: { type: 'door', frame: C.wood } }]);
  kit.quad([b, back, 3.9], [a, back, 3.9], [a, front - 0.12, roof], [b, front - 0.12, roof], kit.M.tin);
  for (const u of [a, b]) { kit.tri([u, back, 3.9], [u, front, 3.9], [u, front, roof], kit.M.clapboard); }
  kit.quad([a, front - 0.13, roof - 0.1], [b, front - 0.13, roof - 0.1], [b, front - 0.13, 5.36], [a, front - 0.13, 5.36], kit.M.boards);
  kit.quad([a, front - 0.13, 5.36], [a - half, front - 0.13, 5.36], [a - half, front - 0.13, top], [a, front - 0.13, top], kit.M.boards);
  kit.box((a + b) / 2 + 1, back + 3, 0.5, 0.5, 3.9, 5.7, C.common, { top: C.char });
  if (n === 705) kit.prism([[-18.3, back], [-18.3, -21], [-14.1, -21], [-14.1, back]], 0, 3.1, kit.M.clapboard, { top: kit.M.tin });
}
