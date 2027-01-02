// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * holton-drugstore.js — 700 W. 63rd Street, the north-west corner at Wallace, Englewood: the store
 * where Dr. E. S. Holton kept the drugstore in which H. H. Holmes worked and which he bought.
 *
 * Frame: origin its own lot corner at 63rd and Wallace, e east, n north, y from the sidewalk; the
 * building stands back from both lot lines and lies at negative e and positive n.
 * Outline, two frame storeys and the second store behind it (6254 Wallace): sheet 46 of the 1895
 * Sanborn. Upper front (pale boards, windows, deep dark cornice): the far distance of the Wallace
 * Street photograph of August 1895, where its awning reads WEISZ BAZAAR. The shop front itself, the
 * Wallace side and the back are ours.
 * place.state: unset is 1 July 1893 (tenant unrecorded, no name); 'drugstore_1886' letters it as
 * Holton's; 'aug_1895' lets down the awning of the photograph.
 */
import { mat, FAMILY as F } from '../city-kit-1893.js';
import { C, shopWindow, entry, druggist, drygoods, awning } from './holmes-parts.js';

const EAST = -1.45, WEST = -7.25, SOUTH = 1.5, NORTH = 16.4, BREAK = 11.0;   // BREAK: front store | 6254
const Y = { shop: 3.45, sign: 4.3, frieze: 7.14, top: 8.19 };
const BOARD = mat('#d2cab6', F.frame), TRIM = mat('#ded8c8', F.signpaint), DARK = mat('#4a4038', F.signpaint), ROOF = mat('#827f79', F.signpaint), GREEN = mat('#39463b', F.signpaint);

export function draw(kit, place = {}) {
  const holton = place.state === 'drugstore_1886', weisz = place.state === 'aug_1895', goods = holton ? druggist(kit) : drygoods(kit);
  const S = kit.wall([[WEST, SOUTH], [EAST, SOUTH]]), E = kit.wall([[EAST, SOUTH], [EAST, NORTH]]);
  const win = (s, y = 4.6, h = 2.1, w = 1.0) => ({ s, w, y, h, reveal: 0.06, jamb: TRIM, sash: { frame: DARK }, sill: { h: 0.09, out: 0.07, m: TRIM, over: 0.14 }, hood: { m: TRIM, w: 0.16, out: 0.05, over: 0.13 } });
  const casing = (W, o) => { for (const k of [-1, 1]) { const c = o.s + k * (o.w / 2 + 0.06); W.box(c - 0.06, c + 0.06, o.y, o.y + o.h, 0, 0.035, TRIM); } };
  // second storey
  const mid = S.length / 2, south = [-1.85, 0.2, 2.25].map((d) => win(mid + d)), east = [2.3, 5.2, 8.1, 12.3].map((s) => win(s));
  S.skin({ y0: Y.sign, y1: Y.frieze }, BOARD, south); E.skin({ y0: Y.sign, y1: Y.frieze }, BOARD, east);
  for (const o of south) casing(S, o); for (const o of east) casing(E, o);
  const ring = [[WEST, SOUTH], [EAST, SOUTH], [EAST, NORTH], [WEST, NORTH]];
  kit.wall([[EAST, NORTH], [WEST, NORTH]]).skin({ y1: Y.frieze }, BOARD, [win(1.6), win(4.2), win(4.2, 1.2, 1.7), { s: 1.6, w: 0.9, y: 0.25, h: 2.2, reveal: 0.06, sash: { type: 'door', frame: DARK } }]);
  kit.wall([[WEST, NORTH], [WEST, SOUTH]]).skin({ y1: Y.frieze + 0.5 }, BOARD);
  // corner boards
  for (const [e, n] of [[EAST, SOUTH], [EAST, NORTH], [WEST, NORTH]]) kit.box(e, n, 0.2, 0.2, 0, Y.frieze, TRIM);
  // the deep dark cornice, leaning back from a moulded foot, round both streets
  const K = kit.wall([[WEST, SOUTH], [EAST, SOUTH], [EAST, NORTH]]);
  K.moulding(0, K.length, [[Y.frieze - 0.26, 0], [Y.frieze - 0.26, 0.05], [Y.frieze - 0.1, 0.06], [Y.frieze, 0.24]], TRIM);
  K.moulding(0, K.length, [[Y.frieze, 0.24], [Y.frieze + 0.03, 0.3], [Y.frieze + 0.06, 0.28]], DARK);
  K.moulding(0, K.length, [[Y.frieze + 0.06, 0.28], [Y.top - 0.1, 0.12]], ROOF);
  K.moulding(0, K.length, [[Y.top - 0.1, 0.12], [Y.top - 0.06, 0.18], [Y.top, 0.2], [Y.top, -0.3]], DARK);
  kit.quad([WEST, NORTH, Y.frieze + 0.35], [EAST, NORTH, Y.frieze + 0.35], [EAST, SOUTH, Y.top - 0.1], [WEST, SOUTH, Y.top - 0.1], kit.M.gravel);
  kit.quad([WEST, NORTH, Y.frieze], [EAST, NORTH, Y.frieze], [EAST, NORTH, Y.top], [WEST, NORTH, Y.frieze + 0.36], BOARD);
  kit.tri([WEST, SOUTH, Y.top], [WEST, SOUTH, Y.frieze], [WEST, NORTH, Y.frieze + 0.36], BOARD); kit.tri([WEST, NORTH, Y.frieze + 0.36], [WEST, SOUTH, Y.frieze], [WEST, NORTH, Y.frieze], BOARD);
  for (const [e, n] of [[WEST + 0.6, 14.2], [EAST - 0.9, 13.6]]) { kit.box(e, n, 0.5, 0.5, 7.4, 9.3, C.common, { top: C.char }); kit.box(e, n, 0.6, 0.6, 9.1, 9.22, C.common); }

  // the front on 63rd: two show windows and a recessed entry between slender posts
  const L = S.length, a = mid - 0.85, b = mid + 0.85;
  front(kit, S, [[0.28, a]], [a, b], goods); front(kit, S, [[b, L - 0.28]], null, goods);
  for (const s of [0.14, L - 0.14]) S.box(s - 0.14, s + 0.14, 0, Y.shop, -0.1, 0.05, GREEN);
  lintel(kit, S, 0, L);
  // Wallace: the corner store's side window, clapboard with the stair door, then 6254
  const n = (v) => v - SOUTH, B = n(BREAK);
  shopWindow(kit, E, 0.3, 2.7, { y0: 0.02, sill: 0.62, top: Y.shop, transom: 0.8, lights: [1, 1], frame: GREEN, z: -0.05, goods });
  E.box(0, 0.3, 0, Y.shop, -0.1, 0.05, GREEN); E.box(2.7, 2.95, 0, Y.shop, -0.1, 0.05, GREEN);
  E.skin({ s0: 2.95, s1: B, y0: 0, y1: Y.sign }, BOARD, [win(4.6, 1.3, 1.6, 0.9), { s: 8.3, w: 1.0, y: 0.14, h: 2.3, reveal: 0.1, jamb: TRIM, sash: { type: 'door', frame: DARK, solid: 1 } }, { s: 8.3, w: 1.0, y: 2.55, h: 0.45, reveal: 0.1, jamb: TRIM, sash: { type: 'plate', frame: TRIM } }]);
  E.rect(7.75, 8.85, 2.4, 3.05, -0.2, C.inside); E.box(7.7, 8.9, 0, 0.14, 0, 0.3, kit.M.boards);
  const c = E.length - 0.25, m0 = B + 2.0, m1 = B + 3.1;
  E.box(B, B + 0.25, 0, Y.shop, -0.1, 0.04, DARK); E.box(c, E.length, 0, Y.shop, -0.1, 0.04, DARK);
  shopWindow(kit, E, B + 0.25, m0, { y0: 0.02, sill: 0.62, top: Y.shop, transom: 0.8, frame: DARK, z: -0.05, goods: drygoods(kit) });
  entry(kit, E, m0, m1, { y: 0.14, top: Y.shop, depth: 0.7, splay: 0.15, frame: DARK, door: DARK, doorH: 2.3, z: -0.04 });
  shopWindow(kit, E, m1, c, { y0: 0.02, sill: 0.62, top: Y.shop, transom: 0.8, frame: DARK, z: -0.05, goods: drygoods(kit) });
  lintel(kit, E, 0, 2.95); lintel(kit, E, B, E.length); E.skin({ s0: 2.95, s1: B, y0: Y.sign - 0.01, y1: Y.sign }, BOARD);

  if (holton) {
    S.sign({ text: 'E. S. HOLTON', s: mid, y: 3.88, w: 4.2, h: 0.46, z: 0.1, color: '#e2d6b4', bg: '#2c2a26', thick: 0.05 });
    E.sign({ text: 'DRUGS', s: 1.5, y: 3.88, w: 2.0, h: 0.46, z: 0.1, color: '#e2d6b4', bg: '#2c2a26', thick: 0.05 });
  }
  if (weisz) {
    awning(kit, S, 0.05, L - 0.05, 3.76, { reach: 2.1, drop: 1.9, valance: 0.3, line: '#cbc4b5' });
    S.sign({ text: 'WEISZ BAZAAR', s: mid, y: 3.96, w: 4.3, h: 0.6, z: 0.14, color: '#5b5148', bg: '#d9d3c5', thick: 0.06, font: '700 Arial, Helvetica, sans-serif', spacing: 0.42 });
  }
}
function front(kit, S, windows, door, goods) {
  for (const [l, r] of windows) shopWindow(kit, S, l, r, { y0: 0.02, sill: 0.62, top: Y.shop, transom: 0.8, lights: [1], frame: GREEN, z: -0.05, goods });
  if (door) entry(kit, S, door[0], door[1], { y: 0.14, top: Y.shop, depth: 1.0, splay: 0.3, frame: GREEN, door: DARK, doorH: 2.3, z: -0.04 });
}
/** A plain sign board under a small moulded cornice, over a store. */
function lintel(kit, W, a, b) {
  W.rect(a, b, Y.shop, Y.sign, 0.03, GREEN);
  W.moulding(a, b, [[Y.shop, 0.03], [Y.shop + 0.02, 0.07], [Y.shop + 0.08, 0.08], [Y.shop + 0.1, 0.03]], TRIM);
  W.moulding(a, b, [[Y.sign - 0.14, 0.03], [Y.sign - 0.08, 0.12], [Y.sign - 0.02, 0.2], [Y.sign + 0.03, 0.2], [Y.sign + 0.06, 0]], TRIM);
}
