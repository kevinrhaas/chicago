// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The packing houses west of the Union Stock Yard: Armour, Swift, Fairbank and Nelson Morris, and the
 * smaller firms round them, drawn as the plain brick skyline that the yards were seen against.
 *
 * Origin: the middle of the main arch of the Union Stock Gate; u east, v north. Places: the index map
 * of Rascher's atlas of August 1891 (sheet 1), fixed to the large sheets along Centre Avenue. Heights
 * and stacks: the atlas's own bird's-eye drawings (sheets 34 to 39), by counting storeys.
 */
import { mat, M, FAMILY as F } from '../city-kit-1893.js';
import { skin } from './stock-yards-exchange.js';

const B = [mat('#6e493d', F.brick), mat('#77523f', F.brick), mat('#654338', F.brick), mat('#80644f', F.brick)], WOOD = mat('#857a66', F.frame), TAR = mat('#57544e', F.ground), COPE = mat('#8f8674', F.carved), PANE = mat('#3a3d3c', F.signpaint), STACK = mat('#6b4a3e', F.brick), IRON = mat('#3b3836', F.iron), POST = mat('#6f6455', F.wood), PLANK = mat('#958c7e', F.wood), SASH = mat('#9a9280', F.signpaint), DOOR = mat('#5f5546', F.wood), LIGHT = mat('#857b69', F.sash);
const pane = (W, c, w, y0, y1) => { W.rect(c - w - .07, c + w + .07, y0 - .12, y0, .05, COPE); W.poly([[c - w, y0, .03], [c + w, y0, .03], [c + w, y1, .03], [c - w, y1, .03]], LIGHT, undefined, [c - w, y0, 2 * w, y1 - y0]); };
// index map pixels to metres
const U = (x) => (x - 1345) / .92 - 579, V = (y) => -6 - (y - 603) / .87;

/** [x0, y0, x1, y1 on the index map, height in metres, storeys, wood] */
const BLOCKS = [
  // Anglo-American Provision Company and its warehouses
  [963, 98, 1002, 165, 15, 4], [1019, 98, 1063, 212, 18, 5], [1076, 98, 1097, 206, 18, 5], [1105, 115, 1172, 210, 21, 6], [1097, 98, 1165, 110, 14, 4], [1192, 120, 1237, 165, 8, 2], [1200, 190, 1255, 204, 9, 2, 1], [1213, 160, 1265, 182, 7, 2, 1],
  // Allerton; Libby, McNeill and Libby
  [1027, 301, 1080, 388, 18, 5], [968, 330, 1020, 362, 10, 2], [908, 325, 950, 352, 8, 2, 1], [983, 473, 1040, 578, 16, 4], [1050, 480, 1083, 578, 13, 3],
  // Swift and Company
  [983, 405, 1045, 455, 15, 4], [893, 530, 938, 575, 16, 4], [895, 478, 938, 520, 9, 2], [941, 478, 966, 575, 11, 3], [832, 480, 890, 575, 14, 4], [710, 480, 758, 575, 14, 3, 1], [670, 480, 700, 560, 9, 2], [855, 600, 932, 705, 20, 5], [943, 600, 965, 700, 13, 3], [710, 600, 820, 648, 12, 3, 1], [985, 612, 1084, 655, 15, 4], [985, 655, 1012, 700, 9, 2], [650, 603, 692, 650, 12, 3], [1115, 590, 1158, 700, 20, 5], [1178, 590, 1212, 676, 17, 4], [1247, 605, 1290, 680, 17, 4], [1292, 612, 1306, 672, 10, 2], [650, 722, 692, 828, 14, 4], [712, 722, 763, 818, 12, 3],
  // Fairbank Canning Company and Nelson Morris and Company
  [1245, 460, 1290, 575, 17, 4], [1290, 480, 1312, 560, 13, 3], [1160, 490, 1188, 575, 17, 4], [1188, 470, 1215, 575, 15, 4], [880, 718, 955, 800, 22, 6], [880, 800, 945, 830, 18, 5], [828, 740, 878, 830, 16, 4], [910, 848, 957, 1018, 23, 6], [880, 848, 908, 990, 16, 4], [770, 722, 822, 830, 8, 2, 1],
  // Armour and Company
  [985, 722, 1065, 815, 19, 5], [1068, 722, 1088, 815, 11, 2], [1115, 718, 1172, 830, 23, 5], [1172, 718, 1230, 830, 23, 5], [1247, 718, 1320, 748, 15, 4], [1247, 748, 1322, 826, 20, 5], [1113, 840, 1160, 920, 17, 4], [1164, 840, 1230, 920, 20, 5], [1253, 845, 1322, 916, 20, 5], [1016, 842, 1087, 918, 14, 3], [990, 935, 1068, 1012, 18, 5], [1012, 1030, 1048, 1103, 13, 3], [992, 1030, 1012, 1085, 13, 3], [1060, 1020, 1095, 1100, 15, 4], [1002, 1115, 1080, 1193, 9, 2, 1], [1080, 1115, 1096, 1155, 9, 2],
  // Lipton, International, Hately, North American, Northwestern Fertilizing, Silberhorn, Jones and Stiles, Wells, Cudahy, Michener
  [1158, 938, 1206, 983, 18, 5], [1120, 965, 1150, 1007, 14, 4], [1247, 948, 1272, 1008, 12, 3, 1], [1288, 933, 1345, 950, 8, 2], [1158, 1028, 1195, 1060, 16, 4], [1135, 1060, 1195, 1103, 14, 4], [1247, 1020, 1350, 1062, 17, 4], [1247, 1062, 1285, 1090, 13, 3], [1115, 1115, 1150, 1193, 9, 2], [1155, 1120, 1228, 1193, 8, 2, 1], [1258, 1115, 1288, 1193, 9, 2, 1], [1290, 1168, 1325, 1193, 6, 1, 1], [1185, 1205, 1230, 1243, 14, 4], [1118, 1205, 1165, 1230, 10, 2, 1], [1143, 1247, 1225, 1285, 15, 4], [1330, 1243, 1360, 1285, 14, 4], [1254, 1233, 1295, 1270, 12, 3], [1176, 1298, 1232, 1338, 16, 4], [1122, 1310, 1170, 1378, 14, 4], [1178, 1338, 1232, 1378, 12, 3, 1], [1253, 1298, 1298, 1327, 12, 3], [1320, 1298, 1362, 1330, 10, 2, 1], [1253, 1337, 1360, 1375, 9, 2, 1], [1255, 1385, 1362, 1428, 17, 4], [1176, 1385, 1230, 1422, 15, 4], [1265, 1445, 1363, 1480, 16, 4], [1300, 1500, 1363, 1545, 15, 4],
];
/** Stacks: [x, y on the index map, height, brick?, how many abreast] */
const STACKS = [[1076, 735, 40, 1, 2], [1080, 805, 34, 0, 2], [998, 818, 36, 1, 1], [1300, 742, 38, 1, 2], [1282, 882, 36, 0, 2], [1040, 985, 32, 0, 2], [1086, 1092, 36, 1, 1], [1030, 438, 30, 0, 1], [953, 486, 36, 0, 2], [953, 690, 34, 1, 1], [998, 668, 32, 0, 2], [1252, 468, 34, 0, 2], [840, 660, 34, 1, 1], [955, 826, 36, 0, 2], [922, 900, 34, 0, 3], [1204, 570, 34, 1, 1], [1135, 205, 38, 1, 1], [1050, 226, 32, 0, 2], [1206, 126, 26, 0, 2], [990, 503, 32, 0, 2], [1010, 345, 34, 0, 2], [1330, 1420, 34, 1, 1], [1138, 1306, 32, 0, 2], [1150, 1054, 30, 0, 2], [1152, 944, 32, 1, 1], [1228, 1222, 32, 0, 2], [1290, 1262, 28, 0, 1], [1356, 1474, 30, 0, 2], [1262, 660, 34, 1, 1], [1140, 604, 34, 0, 2]];

function block(kit, r, h, storeys, m, near, real = false) {
  const [u0, v0, u1, v1] = r, ring = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], low = m === WOOD;
  ring.forEach((p, i) => {
    const W = kit.wall([p, ring[(i + 1) % 4]]), L = W.length, e = h / storeys;
    const walls = () => skin(kit, W, { y0: 0, y1: h }, m, ops), ops = [];
    if (!kit.light) W.box(0, L, h - .35, h + .05, 0, .16, low ? POST : COPE);
    if (i === 3 || (kit.light && (i !== 1 || !near)) || (!near && i !== 1)) return walls();
    const n = Math.max(2, Math.round(L / (kit.light ? 9 : near ? 5.2 : 6.8)));
    for (let s = 0; s < storeys; s++) for (let k = 0; k < n; k++) if (!low || (k + s) % 2 === 0) { const c = L * (k + .5) / n, door = s === 0 && k % 4 === 1, w = door ? 1.35 : .55, y0 = door ? .06 : s * e + 1.25, y1 = door ? 2.95 : Math.min(s * e + 2.95, h - .7);
      if (kit.light) W.rect(c - w, c + w, y0, y1, .04, door ? DOOR : PANE); else if (real && i < 2) ops.push(door ? { s: c, w: 2 * w, y: y0, h: y1 - y0, reveal: .22, sash: { type: 'door', frame: DOOR, solid: 1 } } : { s: c, w: 2 * w, y: y0, h: y1 - y0, reveal: .16, sill: { m: COPE, h: .12, out: .06 }, sash: { frame: SASH } });
      else if (door) { W.rect(c - w - .12, c + w + .12, .02, y1 + .14, .03, POST); W.rect(c - w, c + w, .02, y1, .045, DOOR); } else pane(W, c, w, y0, y1);
    }
    walls();
  });
  kit.flat(ring, h - .05, TAR);
  if (!kit.light && !low && u1 - u0 > 24 && v1 - v0 > 24) { const x = (u0 + u1) / 2, y = v0 + (v1 - v0) * .62; kit.box(x, y, (u1 - u0) * .34, 5, h - .1, h + 2.4, i3(u0) ? WOOD : m, { top: TAR }); kit.box(u0 + (u1 - u0) * .22, v0 + 6, 5, 4.4, h - .1, h + 3.1, m, { top: TAR }); }
}
const i3 = (x) => Math.abs(Math.round(x)) % 2 === 0;

export function draw(kit) {
  BLOCKS.forEach(([x0, y0, x1, y1, h, s, wood], i) => block(kit, [U(x0), V(y1), U(x1), V(y0)], h, s, wood ? WOOD : B[(i * 7) % 4], x1 > 1240));
  // the warehouses on Centre Avenue, from the large sheets: Swift 7 and 9, Armour P
  block(kit, [-600, -137, -579, -72], 17, 4, B[0], true, true); block(kit, [-600, -72, -579, -6], 19, 4, B[2], true, true); block(kit, [-600, -190, -575, -147], 16, 4, B[1], true, true); block(kit, [-601, -232, -577, -192], 20, 5, B[2], true, true); block(kit, [-599, -355, -581, -282], 20, 5, B[1], true, true);
  // the curved range of refrigerator warehouses beside the tracks
  const arc = [[1350, 578], [1353, 534], [1346, 494], [1331, 459], [1309, 430], [1285, 407], [1262, 388]].map(([x, y]) => [U(x), V(y)]);
  for (let i = 0; i < 6; i++) { const a = arc[i], b = arc[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L]; const q = [a, b, [b[0] - n[0] * 20, b[1] - n[1] * 20], [a[0] - n[0] * 20, a[1] - n[1] * 20]]; q.forEach((p, k) => { if (k === 1 && i < 5) return; const W = kit.wall([p, q[(k + 1) % 4]]); const ops = []; if (!kit.light && k % 2 === 0) for (let s = 3; s < W.length - 1; s += 4.5) ops.push({ s, w: 2.2, y: .06, h: 2.9, reveal: .22, sash: { type: 'door', frame: DOOR, solid: 1 } }); skin(kit, W, { y0: 0, y1: 11 }, B[i % 2 ? 0 : 1], ops); for (const o of ops) pane(W, o.s, .5, 6.3, 8); if (k % 2 === 0) { if (!kit.light) W.box(0, W.length, 10.6, 11.05, 0, .16, COPE); if (kit.light) for (let s = 3; s < W.length - 1; s += 9) W.rect(s - 1.1, s + 1.1, .05, 2.95, .04, DOOR); } }); kit.flat(q, 10.95, TAR); }
  for (const [x, y, h, brick, n] of STACKS) for (let k = 0; k < n; k++) { const r = brick ? 1.7 : .75, e = U(x) + (k - (n - 1) / 2) * (brick ? 5.5 : 3), v = V(y); if (brick) kit.lathe(e, v, [[r, 0], [r * .68, h - 1.6], [r * .86, h - 1.3], [r * .86, h], [r * .5, h], [r * .5, h - 1]], STACK, kit.light ? 5 : 10); else kit.lathe(e, v, [[r, 0], [r, h], [r * .7, h]], IRON, kit.light ? 4 : 8); }
  // the elevated drive that carried stock from the yards along Forty-second Street
  const y0 = 5.2, v = -143, a = -1330, b = -598; for (const s of [-1, 1]) { const c = v + s * 2.6, q = [[a, c, y0], [b, c, y0], [b, c, y0 + 1.6], [a, c, y0 + 1.6]]; kit.quad(...q, PLANK); kit.quad(...q.slice().reverse(), PLANK); } kit.quad([a, v - 2.6, y0], [b, v - 2.6, y0], [b, v + 2.6, y0], [a, v + 2.6, y0], PLANK); kit.quad([a, v + 2.6, y0 - .1], [b, v + 2.6, y0 - .1], [b, v - 2.6, y0 - .1], [a, v - 2.6, y0 - .1], POST);
  const n = kit.light ? 16 : 60; for (let i = 0; i <= n; i++) kit.box(a + (b - a) * i / n, v, .35, 5, 0, y0, POST);
}
