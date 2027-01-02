// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The banks of the North and South Canals and the raised walks before the four halls.
 *
 * Official Views (1893) plates 3, 5, 12, 20, 21, 22 and 27 and plate 115 show one arrangement
 * all round the Court: a white wall out of the water with squat domed posts and two pipe rails, a
 * walk, a strip of close grass behind a chain, then a walled bed of dark shrubs and a balustrade
 * with tubs of palm and agave before the hall. Two draught horses with their drivers stand on
 * Machinery's bank either side of a boat landing with a small white ticket booth (plate 21); the
 * same booths stand at the two landings by the west door of Manufactures (plate 3).
 *
 * The walls follow the water. Plates 3, 5, 17 and 21 agree that the North Canal ran eleven to
 * fourteen metres farther east than the survey plan draws it, and the water was moved there (docs/
 * RESEARCH/worlds-fairs/1893/SHORELINES.md). The South Canal keeps the plan. The level ground of the scene is one plane, so the drop of five feet
 * or so from the halls to the lower walk is not built; the wall under the balustrade stands for it.
 * Spacing, wall heights and every length no plate shows are estimates.
 */
const { PI, sin, cos, hypot, atan2, round } = Math;

/** Lengths of canal quay in the Court's frame (metres along, across), each walked with the water on its left. */
export const CANALS = Object.freeze({
  // Manufactures' bank of the North Canal, from the Basin bridge's landing to the north bridge's.
  northEast: [[200, -99, 201.3, -99, 'post'], [200, -105.6, 201.3, -105.6, 'post'], [200, -105.8, 208.4, -105.8, 'post'], [199, -180, 208.4, -180, 'post'], [198.1, -250, 208.4, -250, 'post'],
    [197.5, -302, 208.4, -302, 'steps'], [197.5, -320, 208.4, -320, 'post'], [197.5, -325.1, 208.4, -325.1, 'post'], [197.5, -325.3, 199.9, -325.3, 'post'], [197.5, -331.4, 199.9, -331.4, null]],
  // The last of that wall runs on past the foot of the bridge's own steps.
  northEastEnd: [[197.5, -331.4, 198.15, -331.4, null], [197.5, -332.4, 198.15, -332.4, null]],
  // Electricity's bank.
  northWest: [[158.5, -320.1, 147.2, -318, 'post'], [158.5, -316.5, 147.2, -316, 'steps'], [158.5, -299, 147.2, -299, 'post'],
    [158.5, -210, 147.2, -210, 'post'], [158.5, -112, 147.2, -112, 'post'], [158.5, -102.8, 149.5, -102.8, null]],
  // Machinery's bank of the South Canal, round its head and back along Agriculture.
  south: [[162.2, 108, 153.6, 108, 'post'], [162.3, 150, 153.3, 150, 'post'], [162.3, 174, 148, 163, 'steps'], [163.1, 190.8, 148, 190.8, 'post'],
    [163.4, 199, 150.4, 198, 'post'], [163.2, 203, 150.4, 203, 'post'], [161.9, 236, 150.4, 236, 'post'], [161.6, 254, 150.4, 256, 'post'], [165.9, 263, 158, 270, 'post'],
    [173.5, 268.8, 168, 277, 'post'], [184, 271.2, 184, 279, 'post'], [194.5, 269.5, 199, 277.5, 'post'], [201.4, 262, 208.6, 268, 'post'],
    [202.4, 250, 211, 250, 'post'], [200.9, 226, 210.4, 226, 'post'], [200.8, 198, 209.8, 198, 'post'], [203.8, 160, 212.6, 160, 'post'],
    [207.6, 120, 216.6, 120, 'post'], [208.9, 106.6, 217.8, 106.6, null]],
  // Plate 2: the terrace before Manufactures' north-west pavilion, with a broad flight to the boats.
  northWestTerrace: [[206.2, -588, 222, -588, null], [205.6, -604, 222, -604, 'steps'], [205.6, -610.6, 222, -610.6, null], [205.6, -634.6, 222, -622, null], [222, -634.6, 223.4, -627, null]],
});
export const canalOutline = () => Object.values(CANALS).map((rows) => ({ side: 1, canal: true,
  rows: rows.map(([a, r, b, s, top]) => ({ edge: [a, r], inland: [b, s], top })) }));

/** The two draught horses of plate 21, each facing the canal, as far along the bank as that plate puts them. [along, across] */
export const CANAL_TEAMS = Object.freeze([[158.2, 171.8], [158.6, 193.1]]);

/** Walled beds with a balustrade: from, to, which way the bed lies from the wall, its width, and the pots on the posts. */
export const TERRACES = Object.freeze([
  { from: [231, 89.2], to: [313, 89.2], bed: -1, wide: 6.2, pots: 'palm', walk: 1 }, { from: [377, 89.2], to: [466, 89.2], bed: -1, wide: 6.2, pots: 'palm', walk: 1 },
  { from: [231, -89.2], to: [313, -89.2], bed: 1, wide: 6.2, pots: 'palm', walk: 1 }, { from: [377, -89.2], to: [466, -89.2], bed: 1, wide: 6.2, pots: 'palm', walk: 1 },
  { from: [213.3, -286], to: [213.3, -128], bed: -1, wide: 4.6, pots: 'urn' }, { from: [213.3, -322], to: [213.3, -296], bed: -1, wide: 4.6, pots: 'urn' },
  // Machinery's side steps back half way along; a tub of palm stands on every post (plate 21).
  { from: [144.6, 222], to: [144.6, 246], bed: 1, wide: 4.8, pots: 'palm', grass: true }, { from: [140.2, 192], to: [140.2, 222], wide: 0, pots: 'palm' }, { from: [140.9, 222], to: [143.9, 222], wide: 0, pots: 'none' },
  // Along the lagoon before Manufactures, and round the terrace at its north end (plates 2 and 3).
  { from: [209, -519], to: [209, -372], wide: 0, pots: 'urn', lamps: 1 }, { from: [201.6, -372], to: [209, -372], wide: 0, pots: 'urn' },
  { from: [212, -588], to: [212, -531], wide: 0, pots: 'urn', lamps: 1 },
  { from: [206.1, -599.8], to: [206.5, -588.3], wide: 0, pots: 'urn' }, { from: [205.9, -634.2], to: [205.9, -614.8], wide: 0, pots: 'urn' }, { from: [206.4, -634.2], to: [222, -634.2], wide: 0, pots: 'urn' },
  { from: [217.3, 128], to: [217.3, 240], bed: -1, wide: 3.1, pots: 'palm' },
]);
/** Open grass beside the quay walks, within a chain: along from, to; across from, to. */
export const CANAL_LAWNS = Object.freeze([[131.9, 146.8, -288, -150], [140.7, 149.4, 204, 221.5]]);

/** Ticket booths at the landings (plates 3 and 21), and one by the east balustrade (plate 15): [along, across]. */
export const BOOTHS = Object.freeze([[151.8, 184.4], [547.9, 9.8], [152.2, -310], [204.3, -309], [212.4, -606.4]]);
/** The polar bears either side of the flight in plate 2: [along, across], facing the lagoon. */
export const LAGOON_BEARS = Object.freeze([[207.2, -613], [207.2, -601.6]]);
/** Rough shrubbery running down to the lagoon (plates 1, 2 and 3): from, to, how wide, how tall. */
export const SHORE_BEDS = Object.freeze([
  { from: [208.6, -519], to: [208.6, -373], out: [-1, 0], wide: 13, tall: 1.15 }, { from: [211.6, -587], to: [211.6, -531], out: [-1, 0], wide: 8, tall: 1.15 },
  { from: [226.5, -706], to: [225, -637], out: [-1, 0], wide: 10, tall: 2.3 },
  { from: [10.2, -969], to: [15.6, -950], out: [-.963, .27], wide: 9, tall: 1.7 }, { from: [15.6, -950], to: [21, -930], out: [-.963, .27], wide: 4.2, tall: 1.5 }, { from: [24, -935], to: [25, -921], out: [-.9965, .083], wide: 3.4, tall: .9 }, { from: [-.6, -969], to: [6.5, -946], out: [-.956, .295], wide: 4.5, tall: 2 },
]);
/** Posts and pipe rails along the walk behind that growth, before the stags' bridge (plate 1). */
const WALK_RAIL = Object.freeze([[-8.6, -958], [1, -945.2], [8.4, -938], [16.2, -926.8], [20, -918.8], [22.2, -907.5]]);
/** The small eight-sided kiosk with a tiled roof behind the balustrade (plate 3). */
export const KIOSK = Object.freeze([212.5, -388]);

const WALL = .62, HIGH = 1.05, STAFF = 0xeee4cb, COPING = 0xf6eeda, WHITE = 0xf3ecdc, GLASS = 0x4b504b, ROOF = 0xe9e0cc;

/** What stands on the banks: walls, beds, booths and the furnishing rows with them. */
export function courtSetting(frame, top, light, dry = () => true) {
  const rows = [], beds = [], lawns = [], solids = [], perches = [], strips = [];
  const turnTo = (p, q) => { const a = frame.at(...p), b = frame.at(...q); return atan2(b[0] - a[0], b[1] - a[1]) * 180 / PI; };
  const put = (kind, p, h, yaw, width = 0, depth = 0) => { const [e, n] = frame.at(...p); rows.push([kind, e, n, h, yaw, null, width, depth]); };
  for (const t of TERRACES) {
    const l = hypot(t.to[0] - t.from[0], t.to[1] - t.from[1]), u = [(t.to[0] - t.from[0]) / l, (t.to[1] - t.from[1]) / l];
    // The bed lies to one side: `bed` gives the sign along whichever axis crosses the wall.
    const out = Math.abs(u[0]) > .5 ? [0, t.bed ?? 1] : [t.bed ?? 1, 0];
    const bays = Math.max(1, round(l / 7.4)), step = l / bays, at = (s, d = 0) => [t.from[0] + u[0] * s + out[0] * d, t.from[1] + u[1] * s + out[1] * d];
    // Beside the lawns of the Court the wall stands higher and whiter (plates 15 and 115).
    const high = t.walk ? HIGH : WALL;
    strips.push({ from: t.from, to: t.to, mid: at(l / 2), long: l, high });
    const yaw = turnTo(t.from, t.to) + 90;
    for (let i = 0; i < bays; i++) put('balustrade', at((i + .5) * step), 1.02, yaw, step - .78, .42);
    for (let i = 0; i <= bays; i++) { perches.push([...at(i * step), top + high + 1.14]); if (t.pots !== 'none' && (i % 2 === 0 || t.pots === 'palm')) put(t.pots, at(i * step), t.pots === 'palm' ? 2.3 : 1.5, yaw); }
    const w = .5;
    solids.push([at(0, -w), at(l, -w), at(l, .36), at(0, .36)]);
    if (t.wide) (t.grass ? lawns : beds).push({ from: at(.4, .42), u, out, long: l - .8, wide: t.wide, low: t.walk ? .5 : 1 });
    if (t.lamps) for (let s = 9; s < l; s += 22) put('lantern', at(s, 2.2), 5.9, yaw);
    if (t.grass) for (let s = 0; s < 3; s++) put('rope', at(l * (s + .5) / 3, t.wide + .7), .58, yaw, l / 3, .14);
  }
  // The growth on the lagoon's bank is planted with the fair's own willows and shrubs, close enough to shut out the ground.
  const jot = (i, j, k) => { const v = sin(i * 91.7 + j * 263.3 + k * 51.9) * 43758.5453; return v - Math.floor(v); }, shore = [];
  SHORE_BEDS.forEach((b, k) => { const l = hypot(b.to[0] - b.from[0], b.to[1] - b.from[1]), u = [(b.to[0] - b.from[0]) / l, (b.to[1] - b.from[1]) / l], gap = 1.5 + .55 * b.tall;
    shore.push({ ...b, u, long: l });
    for (let i = 0; i * gap < l; i++) for (let j = 0; j * gap < b.wide; j++) {
      const x = (i + .15 + .7 * jot(i, j, k)) * gap, y = .7 + (j + .7 * jot(j, i, k + 3)) * gap; if (x > l - .6 || y > b.wide - .4) continue;
      const p = [b.from[0] + u[0] * x + b.out[0] * y, b.from[1] + u[1] * x + b.out[1] * y];
      if (dry(...frame.at(...p))) put((i + 2 * j) % 3 ? 'willow' : 'shrub', p, b.tall * (.85 + .75 * jot(i, j, k + 7)), 360 * jot(j, i, k));
    } });
  for (const [a, b, r, s] of CANAL_LAWNS) {
    lawns.push({ from: [a, r], u: [0, 1], out: [1, 0], long: s - r, wide: b - a });
    const n = round((s - r) / 18), yaw = turnTo([b, r], [b, s]) + 90;
    for (let i = 0; i < n; i++) put('rope', [b + .25, r + (s - r) * (i + .5) / n], .58, yaw, (s - r) / n, .14);
  }
  // Lamps and benches on the quay walks: plates 3, 21 and 22 have both between the rail and the grass.
  const lamps = [...[-130, -152, -174, -196, -218, -240, -262, -284, -326].flatMap((r) => [[151.3, r], [203.4, r]]),
    ...[112, 134, 156, 198].map((r) => [154.6, r]), ...[164, 180, 196, 213, 230, 246].map((r) => [138.9, r]), ...[112, 134, 156, 178, 200, 222, 244].map((r) => [212.9 - Math.max(0, r - 112) * .075, r])];
  for (const p of lamps) put('lantern', p, 5.9, turnTo([0, 0], [0, 1]));
  const east = turnTo([0, 0], [1, 0]), west = east + 180;
  for (let r = -280; r <= -124; r += 6.5) { put('bench', [202.3, r], .97, west); if (round(r) % 2) put('bench', [154.3, r], .97, east); }
  for (let r = 112; r < 240; r += 6.5) put('bench', [213.6 - (r - 112) * .075, r + 2], .97, west);
  // A wooden booth with a low pyramid roof and sashes above a boarded front.
  const booth = (g, [a, r]) => {
    const [e, n] = frame.at(a, r), turn = -(frame.bearing - 90) * PI / 180;
    for (const [y, size, c] of [[.06, [2.1, .12, 1.9], COPING], [.66, [1.84, 1.1, 1.64], WHITE], [1.64, [1.66, .9, 1.46], GLASS], [2.2, [1.84, .24, 1.64], WHITE]]) g.box([e, top + y, -n], size, c, turn);
    const P = (x, y, z) => { const c = cos(turn), s = sin(turn); return [e + x * c + z * s, top + y, -n - x * s + z * c]; };
    for (const x of [-.89, -.3, .3, .89]) for (const z of [-.79, .79]) { const q = P(x, 1.64, z); g.box(q, [.09, .88, .07], WHITE, turn); }
    for (const z of [-.25, .25]) for (const x of [-.89, .89]) g.box(P(x, 1.64, z), [.07, .88, .08], WHITE, turn);
    if (!light) for (let i = -8; i <= 8; i++) for (const z of [-.83, .83]) g.box(P(i * .108, .62, z), [.018, 1, .02], ROOF, turn);
    const c = [[-1.35, -1.25], [1.35, -1.25], [1.35, 1.25], [-1.35, 1.25]], eave = c.map(([x, z]) => P(x, 2.34, z)), lip = c.map(([x, z]) => P(x, 2.42, z)), tip = P(0, 2.98, 0);
    g.quad(...eave, STAFF);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; g.quad(eave[j], eave[i], lip[i], lip[j], COPING); g.tri(lip[j], lip[i], tip, ROOF); }
    solids.push([[a - 1.05, r - .95], [a + 1.05, r - .95], [a + 1.05, r + .95], [a - 1.05, r + .95]]);
  };
  const kiosk = (g, [a, r]) => {
    const [e, n] = frame.at(a, r), y = top - .06, c = [e, 0, -n];
    const prism = (rows, color) => g.lathe(c, rows.map(([h, w]) => [y + h, w]), color, 8);
    prism([[0, 2.3], [.16, 2.3], [.16, 2.1], [1.05, 2.1], [1.05, 2.22], [1.15, 2.22], [1.15, 0]], 0x8d7a5c);
    prism([[2.55, 2.2], [2.8, 2.25], [2.8, 3.35], [2.92, 3.35], [3.5, 1.9], [3.95, .75], [4.3, .32], [4.42, .36], [4.75, 0]], 0x7c5a44);
    for (let i = 0; i < 8; i++) { const t = PI * (i + .5) / 4; g.rod([e + 2.06 * cos(t), y + 1.1, -n + 2.06 * sin(t)], [e + 2.06 * cos(t), y + 2.82, -n + 2.06 * sin(t)], .09, .09, 0x5d4a38, light ? 4 : 8, false); }
    solids.push([[a - 2.1, r - 2.1], [a + 2.1, r - 2.1], [a + 2.1, r + 2.1], [a - 2.1, r + 2.1]]);
  };
  // A white bear, walking with the head low, on a plain pedestal as high as a man.
  const bear = (g, animal, [a, r]) => {
    const [e, n] = frame.at(a, r), turn = -(frame.bearing - 90) * PI / 180, k = 1.75;
    for (const [y, h, x, z, c] of [[-.1, .34, 2.5, 3.3, COPING], [.2, 1.5, 2.16, 2.96, STAFF], [1.66, .2, 2.44, 3.24, COPING]]) g.box([e, top + y + h / 2, -n], [x, h, z], c, turn);
    animal({ full: !light, quad: (c, ...p) => g.quad(...p.map(([x, y, z]) => { const q = frame.at(a + z * k, r + x * k); return [q[0], top + 1.86 + y * k, -q[1]]; }), c), x: 0, h: 0, z: 0, facing: r < -607 ? 1 : -1, kind: 'bear', turn: 0 });
  };
  for (const [a, r] of LAGOON_BEARS) solids.push([[a - 1.25, r - 1.65], [a + 1.25, r - 1.65], [a + 1.25, r + 1.65], [a - 1.25, r + 1.65]]);
  const railing = (g) => {
    const y = top - .1, pts = [];
    for (let i = 0; i + 1 < WALK_RAIL.length; i++) { const p = WALK_RAIL[i], q = WALK_RAIL[i + 1], n = round(hypot(q[0] - p[0], q[1] - p[1]) / 3.9);
      for (let j = i ? 1 : 0; j <= n; j++) pts.push([p[0] + (q[0] - p[0]) * j / n, p[1] + (q[1] - p[1]) * j / n]); }
    const P = (p, h) => { const [e, n] = frame.at(...p); return [e, y + h, -n]; };
    pts.forEach((p, i) => { const [e, , z] = P(p, 0);
      g.lathe([e, 0, z], light ? [[y - .3, .36], [y + .8, .36], [y + 1.05, 0]] : [[y - .3, .43], [y + .13, .43], [y + .15, .36], [y + .67, .36], [y + .7, .44], [y + .8, .44], [y + .96, .3], [y + 1.05, 0]], STAFF, light ? 4 : 10);
      if (i) for (const h of light ? [.6] : [.3, .72]) g.rod(P(pts[i - 1], h), P(p, h), .036, .036, 0x34342f, light ? 3 : 6, false); });
  };
  for (let i = 0; i + 1 < WALK_RAIL.length; i++) { const [a, r] = WALK_RAIL[i], [b, s] = WALK_RAIL[i + 1], l = hypot(b - a, s - r), x = (s - r) / l * .3, y = (b - a) / l * .3; solids.push([[a - x, r + y], [b - x, s + y], [b + x, s - y], [a + x, r - y]]); }
  const build = (g, animal) => {
    railing(g);
    kiosk(g, KIOSK);
    for (const p of LAGOON_BEARS) bear(g, animal, p);
    for (const { mid, long, from, to, high } of strips) {
      const along = Math.abs(to[0] - from[0]) > Math.abs(to[1] - from[1]), [e, n] = frame.at(...mid), turn = -(frame.bearing - 90) * PI / 180;
      const size = (d, h, w) => (along ? [d, h, w] : [w, h, d]);
      g.box([e, top + high / 2 - .2, -n], size(long + .5, high + .2, .56), high > WALL ? COPING : STAFF, turn); g.box([e, top + high - .05, -n], size(long + .6, .1, .68), COPING, turn);
      g.box([e, top + .06, -n], size(long + .66, .24, .74), COPING, turn);
    }
    for (const [a, r, y] of perches) {
      const [e, n] = frame.at(a, r), turn = -(frame.bearing - 90) * PI / 180;
      if (light) { g.box([e, y - .57, -n], [.8, 1.14, .8], STAFF, turn); continue; }
      g.box([e, y - .62, -n], [.74, 1.04, .74], STAFF, turn); g.box([e, y - .05, -n], [.92, .1, .92], COPING, turn);
      for (const s of [-1, 1]) for (const k of [0, 1]) { const d = [s * .375 * (k ? 0 : 1), s * .375 * (k ? 1 : 0)], q = frame.at(a + d[0], r + d[1]); g.box([q[0], y - .62, -q[1]], k ? [.46, .66, .02] : [.02, .66, .46], COPING, turn); }
    }
    for (const p of BOOTHS) booth(g, p);
  };
  return { rows, beds, shore, lawns, solids, perches, strips, build };
}
