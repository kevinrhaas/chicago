// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The buildings between the Union Stock Yard gate and Halsted Street: hay barns, the Drovers' Journal
 * printing house, the fire engine house, meat markets and the sales stables of Dexter Park Avenue,
 * with the rail fence of the hotel lot.
 *
 * Origin: the middle of the main arch of the Union Stock Gate; u east, v north. Plans, walls, storeys
 * and names: Rascher's atlas of August 1891, sheet 23. No street photograph of them was found, so
 * their openings, colours and the wording of their signs are reconstructions.
 */
import { mat, M, FAMILY as F, offsetRing } from '../city-kit-1893.js';
import { skin } from './stock-yards-exchange.js';

const SHINGLE = mat('#67635b', F.frame), TAR = mat('#5b5852', F.ground), BOARD = mat('#8a7d69', F.frame), PALE = mat('#a59a83', F.frame), DECK = mat('#786d5d', F.wood);
const BRICK = mat('#70483b', F.brick), COMMON = mat('#7b5746', F.brick), STONE = mat('#a79d88', F.carved), SASH = mat('#6b5c4b', F.signpaint), WHITE = mat('#b9b19e', F.signpaint);
const RAILS = mat('#8f8676', F.signpaint), PANE = mat('#8d8371', F.sash);
const box4 = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];

/** A frame or brick building with a pitched, hipped or flat roof. `front` lists the walls that get built windows; the rest have panes. */
export function house(kit, r, h, { m = BOARD, storeys = 1, roof = 'flat', rise = 2.5, along: way = null, bay = 3.4, front = '', sign = null, trim = WHITE, door = true, top = SHINGLE, win = [1, 1.7] } = {}) {
  const [u0, v0, u1, v1] = r, ring = box4(u0, v0, u1, v1), side = 'SENW', e = h / storeys, ax = way ?? (u1 - u0 > v1 - v0 ? 'u' : 'v');
  const pane = (W, o) => { const [a, b, y, t] = [o.s - o.w / 2, o.s + o.w / 2, o.y, o.y + o.h], door = o.sash.type === 'door'; W.rect(a - .1, b + .1, door ? y : y - .1, t + .12, .025, trim); if (door) return W.rect(a, b, y, t, .04, SASH); const n = Math.max(1, Math.round(o.w / 1.3)); for (let k = 0; k < n; k++) { const c = a + o.w * k / n, e = a + o.w * (k + 1) / n; W.poly([[c, y, .04], [e, y, .04], [e, t, .04], [c, t, .04]], PANE, undefined, [c, y, e - c, t - y]); } };
  ring.forEach((p, i) => {
    const W = kit.wall([p, ring[(i + 1) % 4]]), L = W.length, n = Math.max(1, Math.round(L / bay)), fine = front.includes(side[i]), ops = [], gab = roof === 'gable' && (ax === 'u' ? i % 2 === 1 : i % 2 === 0);
    for (let s = 0; s < storeys; s++) for (let k = 0; k < n; k++) { const c = L * (k + .5) / n, main = s === 0 && door && k === Math.floor(n / 2) && (fine || i === 0); ops.push(main ? { s: c, w: Math.min(2.6, L / n * .8), y: .03, h: Math.min(2.9, e - .5), reveal: .2, sash: { type: 'door', frame: SASH, lights: [1, 1] } } : { s: c, w: win[0], y: s * e + .95, h: Math.min(win[1], e - 1.5), head: 'flat', reveal: .12, sill: { m: trim, h: .1, out: .06 }, sash: { frame: SASH } }); }
    if (!win[0]) ops.length = 0;
    const region = gab ? { ring: [[0, 0], [L, 0], [L, h], [L / 2, h + rise], [0, h]] } : { y0: 0, y1: h };
    if (kit.light) { W.skin(region, m); for (const o of ops) W.rect(o.s - o.w / 2, o.s + o.w / 2, o.y, o.y + o.h, .03, o.sash.type === 'door' ? SASH : M.glass); } else { if (fine) W.skin(region, m, ops); else { W.skin(region, m); for (const o of ops) pane(W, o); } if (fine) kit.fine(() => { for (const o of ops) W.box(o.s - o.w / 2 - .1, o.s + o.w / 2 + .1, o.y + o.h, o.y + o.h + .16, 0, .05, trim); }); if (roof === 'gable' && !gab) W.moulding(-.3, L + .3, [[h - .42, 0], [h - .4, .06], [h - .22, .08], [h - .2, .28], [h - .1, .33]], trim); }
    if (!kit.light && sign?.[side[i]]) for (const g of [sign[side[i]]].flat()) W.sign({ s: L / 2, y: e + .1, w: Math.min(L * .85, g.length * .42), h: .55, z: .1, thick: .05, bg: '#b9b09a', color: '#3a2f27', text: g });
  });
  const out = front ? .4 : .2, o = offsetRing(ring, roof === 'hip' ? (kit.light ? .35 : out + .03) : .35);
  if (!kit.light && roof !== 'gable') { const W = kit.wall(ring, { closed: true }), d = front ? .45 : .3; W.moulding(0, W.length, [[h - d, 0], [h - d * .86, out * .2], [h - d * .5, out * .35], [h - d * .45, out * .84], [h - d * .15, out * .9], [h, out], [h, 0]], trim, { caps: false }); }
  if (roof === 'gable') ax === 'u' ? kit.gable(...o, h - .1, h + rise, top, { ends: null }) : kit.gable(o[1], o[2], o[3], o[0], h - .1, h + rise, top, { ends: null }); else if (roof === 'hip') kit.slope(o, h, h + rise, Math.min(u1 - u0, v1 - v0) * .42, top, { top }); else { kit.flat(ring, h - .12, TAR); }
}

export function draw(kit) {
  // north of Exchange Avenue, from the gate to Halsted Street
  house(kit, [51, 7.5, 69.5, 14.2], 4, { roof: 'hip', rise: 2, front: 'SE', sign: { S: 'UNION STOCK YARDS DEPOT' } });
  house(kit, [74.5, 7.5, 89.5, 46], 12.2, { m: BRICK, storeys: 3, front: 'SE', bay: 3, sign: { S: "DAILY DROVERS' JOURNAL", E: "DAILY DROVERS' JOURNAL" }, trim: STONE });
  house(kit, [96, 27.5, 103.5, 37.2], 6.4, { storeys: 2, roof: 'gable' }); house(kit, [103.5, 27.5, 122, 39.5], 4.6, { front: 'S', roof: 'hip', rise: 2.4, sign: { S: 'CHICAGO CITY RAILWAY' }, win: [1.4, 2] });
  house(kit, [125.5, 8, 133, 32.5], 8.4, { m: BRICK, storeys: 2, front: 'S', trim: STONE, sign: { S: 'ENGINE CO. 59' }, bay: 2.5 }); house(kit, [137, 8, 149.5, 32.5], 8, { m: COMMON, storeys: 2, front: 'S', trim: STONE, sign: { S: 'SWIFT & CO. BARN' } });
  house(kit, [173, 8.5, 210, 30.5], 8, { storeys: 2, front: 'SE', m: PALE, sign: { E: 'W. F. HARRINGTON. MEAT MARKET', S: 'W. F. HARRINGTON' } }); house(kit, [173.5, 48, 210, 67.5], 8, { storeys: 2, front: 'E', m: PALE, sign: { E: 'NELSON, MORRIS & CO. MEAT MARKET' } });
  kit.prism(box4(171, 67.5, 202, 74.5), 3.4, 3.6, TAR, { bottom: DECK }); house(kit, [97, 47, 124, 56.5], 6.6, { storeys: 2, roof: 'gable' }); house(kit, [84, 55, 90, 64], 3.4, { roof: 'hip', rise: 1.4 });
  for (const [a, w, deg, l] of [[[33.5, 21.5], 9.3, 84.2, 46], [[43, 73.5], 9.7, 69.5, 43.5], [[60.5, 121.5], 6.7, 60.5, 29]]) kit.at(a[0], a[1], deg, () => { for (let i = 0; i < 4; i++) { const p = box4(0, -w / 2, l, w / 2), W = kit.wall([p[i], p[(i + 1) % 4]]); W.skin(i % 2 ? { ring: [[0, 0], [w, 0], [w, 5], [w / 2, 7.9], [0, 5]] } : { y0: 0, y1: 5 }, BOARD); for (let s = i % 2 ? w / 2 : 5; s < W.length; s += 9) W.rect(s - 1.4, s + 1.4, .05, 3, .04, SASH); if (i === 1 || i === 3) W.sign({ text: 'HAY', s: w / 2, y: 5.5, w: 1.8, h: .7, z: .05, color: '#d0c8b4' }); } kit.gable(...offsetRing(box4(0, -w / 2, l, w / 2), .3), 4.85, 7.95, SHINGLE, { ends: null }); });
  kit.prism(box4(60, 17, 64.5, 69), 0, .9, DECK);
  // the sales stables on the south side
  const st = { m: COMMON, storeys: 2, trim: STONE, bay: 3.9, roof: 'flat' };
  house(kit, [40, -34.5, 92, -13], 8.6, { ...st, front: 'NE', sign: { E: ['J. S. COOPER. SALES STABLES'], N: 'J. S. COOPER. COMMISSION SALESMAN OF HORSES' } }); house(kit, [40, -61, 91.5, -39.3], 8.4, { ...st, front: 'E', sign: { E: 'F. J. BERRY. SALES STABLES' } });
  house(kit, [58, -88.5, 91.5, -65.7], 8.4, { ...st, sign: { E: 'UNION STOCK YARDS LIVERY' } }); house(kit, [40.5, -99.5, 58, -65.7], 8.4, st); house(kit, [64, -99, 91.5, -91.5], 6, { storeys: 2, roof: 'gable' });
  house(kit, [47, -126, 91.5, -103.5], 8.4, { ...st, sign: { E: 'A. D. EVANS. SALES STABLES' } }); house(kit, [47, -152, 91.5, -130], 8.4, { ...st, sign: { E: 'M. NEWGASS & SON' } }); house(kit, [50, -165.5, 91, -156.5], 6.4, { storeys: 2, roof: 'gable' });
  for (const [a, b] of [[18, 24.3], [28.5, 34.2]]) house(kit, [a, -51, b, -13], 3.6, { roof: 'hip', rise: 1.8, door: false, win: [0, 0] });
  house(kit, [20.5, -120.5, 24.7, -59], 3.3, { bay: 6, win: [3.4, 2] }); house(kit, [19, -130, 38, -121], 4.6, { roof: 'gable' }); house(kit, [23, -158, 38.5, -138], 7.4, { m: PALE, roof: 'gable', rise: 3.4, door: false, bay: 20 });
  // the post and rail fence round the hotel's lot, open at the south-east corner and behind
  for (const [a, b] of [[[210, -73], [210, -12.5]], [[210, -12.5], [115, -12.5]], [[201, -82.2], [190.9, -82.2]], [[148.5, -82.2], [115, -82.2]], [[115, -82.2], [115, -68]]]) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L / 3); kit.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI, () => { for (const y of [.4, .8]) kit.box(0, 0, L, .05, y, y + .17, RAILS, { bottom: RAILS }); kit.fine(() => { for (let i = 0; i <= n; i++) kit.box(-L / 2 + L * i / n, .07, .11, .11, 0, 1.08, RAILS); }); }); }
}
