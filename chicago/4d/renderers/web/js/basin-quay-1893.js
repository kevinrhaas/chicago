// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The Grand Basin's embankment (T-4612), laid out again from three photographs.
 *
 * Official Views (1893) plates 15 and 17, from the roof of the Peristyle, and plate 115, from the
 * roof of Administration, were fitted together as cameras on one plan
 * (data/traces/fairgrounds/1893/landmark-views/court-of-honor.json). All three put the long quays
 * 47.3 m either side of the axis, the landings between 333 and 371 m from the centre of
 * Administration, and the east end on one curve of 43.8 m radius. The banks of the survey plan
 * lie up to 20 m farther back on the north side, so the promenade here is carried out over the
 * terrain's slope to the wall. Each side has an ordinary lawn with cut corners, a planted bed
 * under a balustrade, squat posts with a pipe rail along the water, and two beasts with their
 * keepers by the landing (plates 12, 15, 16, 17 and 115).
 *
 * Reconstructed (docs/LIBERTIES.md L-1893-basin-quay-4612): the height of the wall over the
 * water, its courses, the steps, the bed of the planting, and every part of the west bank that
 * plate 115 does not show. The court before the halls is level here; the photographs show it
 * rising by a few steps at the foot of Manufactures and Agriculture.
 */
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';
import { insideDeck } from './deck-surface.js';
import { ROSTRAL, rostralColumns, STAFFS, courtStaffs } from './rostral-columns-1893.js';
import { FAMILY } from './fair-photo-1893.js';
import { canalOutline, courtSetting, CANAL_TEAMS, TERRACES } from './canal-banks-1893.js';
import { courtTeam } from './court-animals-1893.js';
import { courtAnimal } from './island-crossings-1893.js';

/** The embankment's paving above the datum: it covers the older walks (WALK_LIFT over 1.718 m). */
export const QUAY_TOP_M = 1.83;
export const QUAY = Object.freeze({ half: 47.3, west: 204.5, east: 492, centre: 500, radius: 43.8, gate: 6.5,
  landing: [335, 369], teams: [329, 375], lamp: 53.7, lawns: [[217, 311], [379, 469]], lawnIn: 57, lawnOut: 77.4, lawnCut: 10.5 });
const STAFF = 0xeee4cb, COPING = 0xf6eeda, WET = 0xa9a48f, PAVING = 0xdcd4c2, TREAD = 0xe4dac2, IRON = 0x34342f, SHOAL = 0x3c4a4c;
const FACE = .34, LIP = .43, STEPS = 9, TREAD_M = .36, LANDING_M = 1.8;
const { PI, sin, cos, hypot, atan2, round: near } = Math;

/** The plan's own frame: metres along the axis from Administration, and to the right of it. */
export function courtFrame(basin) {
  const a = basin?.sites?.find((s) => s.model === 'columbia'), b = basin?.sites?.find((s) => s.model === 'republic');
  if (!a || !b) return null;
  const l = hypot(b.e - a.e, b.n - a.n), x = (b.e - a.e) / l, y = (b.n - a.n) / l;
  const e0 = b.e - 509.7 * x, n0 = b.n - 509.7 * y;                 // the Republic stands 509.7 m along
  return { bearing: atan2(x, y) * 180 / PI, at: (u, v) => [e0 + u * x + v * y, n0 + u * y - v * x],
    of: (e, n) => [(e - e0) * x + (n - n0) * y, (e - e0) * y - (n - n0) * x] };
}

/** One bank's wall, west to east: [along, across, inland along, inland across, what stands on it]. */
function bank(side) {
  const back = side < 0 ? 94 : 80.5, q = QUAY, rows = [
    ...(side < 0 ? [[200, 86.2, 201.3, 86.2, 'post'], [200, 79.6, 201.3, 80.2, 'post'], [194, 69, 208, 84, 'post']]
      : [[199, 86.2, 206, 86.2, 'post'], [188, 78, 206, 80.5, 'post'], [188, 72, 208, 80.5, 'post']]),
    [191, 61, 214, back, 'post'], [q.west, q.half, 219, back, 'post'],
    [q.landing[0], q.half, q.landing[0], back, null], [q.landing[1], q.half, q.landing[1], back, 'post'],
    [q.east - 12, q.half, q.east - 12, back, 'post'], [q.east, q.half, q.east, 67, 'rail'],
    [q.east, q.radius, q.east + 1.5, 64, 'rail'], [q.centre, q.radius, q.centre, 61, 'rail']];
  const end = Math.acos(q.gate / q.radius), n = 9;
  for (let i = 1; i <= n; i++) {
    const t = end * i / n;
    const back2 = i < n - 1 ? 61 : 56.5;                              // the paving narrows to meet the Peristyle's quay
    rows.push([q.centre + q.radius * sin(t), q.radius * cos(t), i < n ? q.centre + back2 * sin(t) : 551, i < n ? back2 * cos(t) : 13, 'rail']);
  }
  rows.push([550, q.gate, 550.2, 12, null]);                            // the Peristyle's own quay begins here
  return rows;
}
/** The west bank: the wall under the elks, square across from the fountain's steps, then the electric fountains' terraces (plates 24 and 115). */
const westBank = (side) => [...(side < 0 ? [[120, 16.8, 116.9, 16.8, null], [120, 23.5, 96, 23.3, null], [120, 29.2, 97, 30, null]] : [[117, 23.5, 96, 23.3, null], [117, 29.2, 97, 30, null]]),
  [117, 33.2, 98, 36, side < 0 ? null : 'rail'], [117, 42, 102, 46, null], [117, 47, 106, 57, 'rail'],
  [127.5, 47.5, 114, 61, 'rail'], [135.5, 53.5, 121, 63, 'rail'], [141, 58.5, 131, 68, null]];

/** Lengths of quay in the plan's frame, each walked with the water on its right. */
export function quayOutline() {
  return [...[-1, 1].flatMap((side) => [bank(side), westBank(side)].map((rows) => ({ side,
    rows: rows.map(([a, r, b, s, top]) => ({ edge: [a, side * r], inland: [b, side * s], top })) }))), ...canalOutline()];
}
/** A lawn with cut and rounded corners (plates 12, 15 and 115), counterclockwise from above on the south bank. */
export function lawnOutline(k, side, grow = 0) {
  const [a, b] = QUAY.lawns[k], c = QUAY.lawnIn - grow, d = QUAY.lawnOut + grow, pts = [];
  const corner = (x, y, from, r) => { for (let i = 0; i <= 6; i++) { const t = from + PI / 2 * i / 6; pts.push([x + r * cos(t), side * (y + r * sin(t))]); } };
  const q = QUAY.lawnCut, x0 = a - grow + q, x1 = b + grow - q, y0 = c + q, y1 = Math.max(y0, d - q);
  corner(x1, y1, 0, q); corner(x0, y1, PI / 2, q); corner(x0, y0, PI, q); corner(x1, y0, 3 * PI / 2, q);
  return pts;
}

/** Everything that stood on the court's floor in these photographs, as furnishing rows. */
function furnish(frame, pedestals, fountain) {
  const rows = [], q = QUAY;
  const put = (kind, a, r, h, turn, width = 0, depth = 0) => {
    const [e, n] = frame.at(a, r);
    rows.push([kind, e, n, h, frame.bearing + turn, null, width, depth]);
  };
  const clear = (a, pad = 0) => a < q.landing[0] - 11 - pad || a > q.landing[1] + 11 + pad;
  for (const side of [-1, 1]) {
    const water = side < 0 ? 90 : 270;
    for (let a = 217; a < 488; a += 18.7) if (clear(a, -5)) put('lantern', a, side * q.lamp, 6.15, water);
    // Two ranks of benches, back to back, between the lamps and the grass.
    for (let a = 222, i = 0; a < 486; a += 2.9, i++) if (clear(a, 2)) {
      put('bench', a, side * (q.lamp + .9), .97, water);
      if (i % 4 === 1) put('bench', a + 1, side * (q.lamp + 2.05), .97, water + 180);
    }
    for (let k = 0; k < 2; k++) {
      // A low chain on posts runs round the grass.
      const line = lawnOutline(k, side, .25);
      for (let i = 0; i < line.length; i++) {
        const [a, r] = line[i], [b, s] = line[(i + 1) % line.length], l = hypot(b - a, s - r);
        if (l < .05) continue;
        const parts = Math.max(1, Math.round(l / 20));
        for (let j = 0; j < parts; j++) { const t = (j + .5) / parts;
          put('rope', a + (b - a) * t, r + (s - r) * t, .58, atan2(-(s - r), b - a) * -180 / PI + 90, l / parts, .14); }
      }
      const [a, b] = q.lawns[k];
      put('palm', k ? a + 6 : b - 6, side * 67, 3.4, 0);
      if (side < 0 && !k) put('palm', 237, -67.5, 3.4, 0);   // the tub on the grass in plate 23
      put('us_flag', k ? a + 19 : b - 41, side * 79.7, 24, 0);
    }
    for (const t of [.22, .72, 1.3]) put('lantern', q.centre + 48.6 * sin(t), side * 48.6 * cos(t), 6.15, water);
    for (const t of [.38, .55, .9, 1.06]) put('bench', q.centre + 47 * sin(t), side * 47 * cos(t), .97, atan2(-side * cos(t), -sin(t)) * 180 / PI);
  }
  for (const p of pedestals) put('urn', p[0], p[1], 1.42, 0);
  // Round the fountain's balustrade: lamps, agaves on the posts, ranks of benches
  // (plate 115). Angles run from the west, south positive.
  const ring = (t, d) => [fountain - (20.5 + d) * cos(t), (22.7 + d) * sin(t)];
  for (const t of [-1.29, -.65, 0, .63, 1.27]) put('lantern', ...ring(t, 3.1), 6.9, 90);
  for (const t of [-1.01, -.35, .35, .95]) put('urn', ...ring(t, .33), 1.7, 0);
  for (const [d, n, skip] of [[1.9, 21, 3], [4.6, 23, 4], [6.3, 25, 2]]) for (let i = 0; i < n; i++) {
    const t = -1.36 + 2.72 * i / (n - 1);
    if (i % skip === skip - 1 || Math.abs(t + .13) < .05) continue;
    put('bench', ...ring(t, d), .97, atan2(22.7 * sin(t), -20.5 * cos(t)) * 180 / PI + 180);
  }
  put('us_flag', ...STAFFS[1], 31.2, 0);                                      // the middle one of the three great staffs
  return rows;
}
const REPLACED = new Set(['balustrade', 'lantern', 'bench', 'urn', 'rope', 'palm', 'us_flag', 'planter']);
/** Older, estimated furnishings that stood where the photographs place others. */
function superseded(frame, fountain) {
  const [fa] = frame.of(fountain.e, fountain.n);
  return ([kind, e, n]) => {
    if (!REPLACED.has(kind)) return false;
    const [a, r] = frame.of(e, n), s = Math.abs(r);
    for (const [x, y] of [...ROSTRAL, ...STAFFS]) if (hypot(a - x, r - y) < 3.4) return true;
    if (a > 186 && a < 500 && s < 91) return true;
    if (a > 130 && a < 228 && ((r > -345 && r < -86) || (r > 95 && r < 262)) && kind !== 'us_flag') return true;   // the canals' banks
    if (a >= 500 && a < 590 && hypot(a - 500, r) < 62 && (s > 2 || a < 545)) return true;
    if (hypot(a - fa, r) < (kind === 'us_flag' ? 46 : 34) && a > 78) return true;                // round the Columbian Fountain
    if (kind === 'urn' && a > 118 && a < 130 && r > -36 && r < -26) return true;                 // the open shore beside the fountain's steps (plate 24)
    return a > 100 && a < 186 && s < 64 && kind === 'balustrade';
  };
}

/** Grass: a small cut-blade texture laid in metres, so it holds close to. */
function grassMap() {
  const n = 128, data = new Uint8Array(n * n * 4);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n * n; i++) { const v = 150 + 40 * rnd(); data.set([v, v, v, 255], i * 4); }
  for (let k = 0; k < 2600; k++) {
    const x = rnd() * n, y = rnd() * n, a = rnd() * PI, l = 3 + 5 * rnd(), v = 120 + 130 * rnd();
    for (let t = 0; t < l; t += .5) { const i = (((y + t * sin(a)) | 0) % n + n) % n * n + (((x + t * cos(a)) | 0) % n + n) % n; data.set([v * .96, v, v * .84], i * 4); }
  }
  const map = new THREE.DataTexture(data, n, n);
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true; map.anisotropy = 4; map.colorSpace = THREE.SRGBColorSpace; map.needsUpdate = true;
  return map;
}
/** Clipped shrubs standing close in a bed: domes of uneven size on a loose grid (plates 3, 20 and 27). */
function shrubs(x, y, wide) {
  const cell = 1.45, jot = (i, j, k) => { const v = sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
  let h = .22;
  for (let i = Math.floor(x / cell) - 1; i <= Math.floor(x / cell) + 1; i++) for (let j = Math.floor(y / cell) - 1; j <= Math.floor(y / cell) + 1; j++) {
    const cx = (i + .25 + .5 * jot(i, j, 1)) * cell, cy = (j + .25 + .5 * jot(i, j, 2)) * cell, r = .72 + .36 * jot(i, j, 3);
    if (cy < .3 || cy > wide - .3) continue;
    const d = hypot(x - cx, y - cy) / r;
    if (d < 1) h = Math.max(h, (.72 + .62 * jot(i, j, 4)) * Math.sqrt(1 - d * d) ** .7);
  }
  return h;
}
function lawns(frame, confidence, light, setting) {
  const xyz = [], uv = [], rgb = [], index = [], top = QUAY_TOP_M + .045;
  const tone = { turf: new THREE.Color(0x4f7036), leaf: new THREE.Color(0x35532a), deep: new THREE.Color(0x1f3419) }, mix = new THREE.Color();
  const put = (a, r, y, c, u = a, v = r) => { const [e, n] = frame.at(a, r); xyz.push(e, y, -n); uv.push(u / 2.2, v / 2.2); rgb.push(c.r, c.g, c.b); return xyz.length / 3 - 1; };
  const flat = (pts, y, c) => {
    const first = xyz.length / 3;
    for (const [a, r] of pts) put(a, r, y, c);
    for (const t of THREE.ShapeUtils.triangulateShape(pts.map((p) => new THREE.Vector2(...p)), [])) index.push(...t.map((i) => first + i));
  };
  const spot = (b) => (x, y) => [b.from[0] + b.u[0] * x + b.out[0] * y, b.from[1] + b.u[1] * x + b.out[1] * y];
  for (const side of [-1, 1]) for (const k of [0, 1]) flat(lawnOutline(k, side), top, tone.turf);
  for (const b of setting.lawns) { const at = spot(b), m = Math.ceil(b.long / 12);
    for (let i = 0; i < m; i++) flat([at(b.long * i / m, 0), at(b.long * (i + 1) / m, 0), at(b.long * (i + 1) / m, b.wide), at(b.long * i / m, b.wide)], top, tone.turf); }
  for (const b of setting.beds) {
    const at = spot(b), m = Math.round(b.long / (light ? 3.6 : .46)), n = light ? 2 : Math.round(b.wide / .46), start = xyz.length / 3;
    for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) {
      const x = b.long * i / m, y = b.wide * j / n, rim = !i || !j || i === m || j === n;
      const h = rim ? -.14 : (light ? .95 + .25 * sin(i * 2.4) : shrubs(x + b.from[0] + b.from[1], y, b.wide)) * b.low;
      put(...at(x, y), QUAY_TOP_M + h, mix.copy(tone.deep).lerp(tone.leaf, Math.max(0, Math.min(1, h * .95 - .1))), x, y + h);
    }
    for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { const p = start + i * (n + 1) + j; index.push(p, p + 1, p + n + 2, p, p + n + 2, p + n + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
  g.setIndex(index);
  // Every face of a lawn or a bed looks up.
  const p = g.getAttribute('position'), va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
  for (let i = 0; i < index.length; i += 3) {
    va.fromBufferAttribute(p, index[i]); vb.fromBufferAttribute(p, index[i + 1]).sub(va); vc.fromBufferAttribute(p, index[i + 2]).sub(va);
    if (vb.cross(vc).y < 0) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
  }
  g.setIndex(index); g.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ map: grassMap(), vertexColors: true, roughness: .95, metalness: 0, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
  confidence?.patch(material);
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'context:fair:basin:lawns'; mesh.receiveShadow = true;
  return mesh;
}

/**
 * Build the embankment. Returns its meshes, the decks a visitor walks, the footprints that stop
 * them, `ground`: the given ground with the paving laid over it, for whatever stands there, and
 * `rows`: the furnishing rows with the court's own set out as the photographs show them.
 */
export function basinQuay1893(rows, ground, basin, confidence, detail) {
  const frame = courtFrame(basin), level = basin?.water_m ?? .193, light = detail === 'light';
  if (!frame) return { mesh: null, meshes: [], decks: [], footprints: [], ground, rows, solids: [], chains: 0, flights: 0 };
  const g = sculpture(), decks = [], footprints = [], terraces = [], pedestals = [];
  const top = QUAY_TOP_M, foot = level - 1, wet = level + .3, band = top - .24;
  const P = ([a, r], y) => { const [e, n] = frame.at(a, r); return [e, y, -n]; };
  let serial = 0;
  // Faces are listed for the south bank; the north bank is its mirror, so they turn about.
  let mirror = false;
  const quad4 = (a, b, c, d, tint) => mirror ? g.quad(d, c, b, a, tint) : g.quad(a, b, c, d, tint);
  const wall = (a, b, hi, lo, tint) => quad4(P(a, hi), P(b, hi), P(b, lo), P(a, lo), tint);
  const pad = (pts) => pts.map((p) => frame.at(...p));
  const solid = (pts, h) => footprints.push({ id: 'basin-quay:solid:' + (serial++), pts: pad(pts), top: top + h });
  // A squat post with a domed cap (plates 16, 23 and 115). Its sides are round enough to hold near by.
  const post = ([a, r]) => { const [e, n] = frame.at(a, r), w = light ? 4 : 10;
    if (light) g.lathe([e, 0, -n], [[top, .4], [top + .8, .36], [top + 1.05, 0]], STAFF, w);
    else g.lathe([e, 0, -n], [[top, .43], [top + .13, .43], [top + .15, .36], [top + .67, .36], [top + .7, .44], [top + .8, .44], [top + .96, .3], [top + 1.05, 0]], STAFF, w); };
  const pedestal = ([a, r], h = 1.13) => {
    const [e, n] = frame.at(a, r), turn = -(frame.bearing - 90) * PI / 180;
    if (light) return g.box([e, top + h / 2, -n], [.84, h, .84], STAFF, turn);
    g.box([e, top + h / 2 - .05, -n], [.78, h - .1, .78], STAFF, turn); g.box([e, top + .09, -n], [.9, .18, .9], COPING, turn); g.box([e, top + h - .05, -n], [.94, .1, .94], COPING, turn);
  };
  // One length of stone balusters between pedestals.
  const balusters = (p, q) => {
    const l = hypot(q[0] - p[0], q[1] - p[1]), u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const [e, n] = frame.at(...mid), turn = atan2(frame.at(...q)[1] - frame.at(...p)[1], frame.at(...q)[0] - frame.at(...p)[0]), long = l - .74;
    g.box([e, top + .1, -n], [long, .2, .46], STAFF, turn); g.box([e, top + .93, -n], [long, .16, .5], COPING, turn);
    const count = Math.round(long / (light ? 1.1 : .4));
    for (let i = 0; i < count; i++) {
      const t = .37 + long * (i + .5) / count, [x, y] = frame.at(p[0] + u[0] * t, p[1] + u[1] * t);
      g.lathe([x, 0, -y], light ? [[top + .2, .12], [top + .85, .09]] : [[top + .2, .1], [top + .38, .13], [top + .55, .065], [top + .72, .055], [top + .85, .1]], COPING, light ? 4 : 6);
    }
  };
  // The surveyed shore shelves out past the photographed wall in places; there it shows as a dark, wet toe.
  const shoal = (a, b, side) => {
    const l = hypot(b[0] - a[0], b[1] - a[1]), m = Math.ceil(l / (light ? 8 : 3)), deep = light ? 2.5 : 1.25, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], out = [side * u[1], -side * u[0]];
    const at = (i, d) => { const t = l * i / m, q = [a[0] + u[0] * t + out[0] * d, a[1] + u[1] * t + out[1] * d]; return [q, ground(...frame.at(...q))]; };
    for (let i = 0; i < m; i++) for (let d = 0; d < 6; d += deep) {
      const c = [at(i, d), at(i + 1, d), at(i + 1, d + deep), at(i, d + deep)];
      if (Math.max(...c.map((q) => q[1])) < level - .02) break;
      quad4(...c.map(([q, h]) => P(q, Math.min(Math.max(h, level - .3) + .05, top - .3))), SHOAL);
    }
  };
  // A flight of low steps out of a canal wall to the boats (plates 3 and 21), with pipe rails across it.
  let flights = 0;
  const flight = (p, q, out) => {
    const n = 8, deep = .33, land = 1.25, lift = (top - level - .2) / n, at = ([a, r], d) => [a + out[0] * d, r + out[1] * d];
    const reach = n * deep + land, l = hypot(q[0] - p[0], q[1] - p[1]), u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
    for (let s = 0; s < n; s++) {
      const d0 = .09 + s * deep, d1 = s === n - 1 ? reach : d0 + deep, y = top - (s + 1) * lift;
      wall(at(p, d0), at(q, d0), y + lift, y, STAFF);
      quad4(P(at(p, d0), y), P(at(q, d0), y), P(at(q, d1), y), P(at(p, d1), y), TREAD);
      for (const e of [p, q]) wall(at(e, d0), at(e, d1), y, foot, STAFF);
    }
    wall(at(p, reach), at(q, reach), level + .2, foot, WET);
    const c = frame.at(...p), f = frame.at(p[0] + out[0], p[1] + out[1]), fe = f[0] - c[0], fn = f[1] - c[1];
    decks.push({ id: 'basin-quay:steps:' + (serial++), pts: pad([p, q, at(q, reach), at(p, reach)]), y: level + .2,
      heightAt: (x, y) => top - Math.min(n, Math.max(0, Math.floor(((x - c[0]) * fe + (y - c[1]) * fn - .09) / deep) + 1)) * lift });
    flights++;
    if (!light) for (const t of [.2, .4, .6, .8]) {
      const e = [p[0] + u[0] * l * t, p[1] + u[1] * l * t], hi = P(at(e, .1), top + .86), lo = P(at(e, n * deep + .2), level + .2 + .86);
      g.rod(hi, lo, .03, .03, IRON, 6, false); g.rod(P(at(e, .1), top - .02), hi, .03, .03, IRON, 6, false); g.rod(P(at(e, n * deep + .2), level + .18), lo, .03, .03, IRON, 6, false);
    }
  };
  const outline = quayOutline(), setting = courtSetting(frame, top, light, (e, n) => ground(e, n) > level + .12);
  const lampLine = [];
  for (const { side, rows: line, canal } of outline) {
    mirror = side < 0;
    const unit = (p, q) => { const l = hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; };
    const offset = (k, d) => { // mitred toward the water
      const here = line[k].edge, t = [line[k - 1], line[k + 1]].filter(Boolean).map((o, i, all) => (all.length === 1 ? !!line[k + 1] : i) ? unit(here, o.edge) : unit(o.edge, here));
      const m = t.map(([x, y]) => [side * y, -side * x]), a = m[0], b = m.at(-1), dot = a[0] * b[0] + a[1] * b[1];
      return [here[0] + d * (a[0] + b[0]) / (1 + dot), here[1] + d * (a[1] + b[1]) / (1 + dot)];
    };
    const back = (k) => { // the foot of the apron, mitred along the inland line
      const [u, v] = line[k].inland, near2 = [line[k - 1], line[k + 1]].filter(Boolean).map((o) => o.inland);
      const d = near2.length > 1 ? unit(near2[0], near2[1]) : line[k + 1] ? unit([u, v], near2[0]) : unit(near2[0], [u, v]);
      return [u - side * d[1] * 1.4, v + side * d[0] * 1.4];
    };
    // The evening's line of lamps ran at the foot of the balustrade, on the water's side.
    if (line[0].edge[0] > 180 && !canal) for (let k = 0; k + 1 < line.length; k++) if (line[k].top) lampLine.push([offset(k, .16), offset(k + 1, .16)].map((q) => P(q, top + .12)));
    for (let k = 0; k + 1 < line.length; k++) {
      const a = line[k], b = line[k + 1], lip = [offset(k, .09), offset(k + 1, .09)];
      quad4(P(a.inland, top), P(b.inland, top), P(lip[1], top), P(lip[0], top), PAVING);
      wall(...lip, top, band, COPING);
      quad4(P(lip[0], band), P(lip[1], band), P(b.edge, band), P(a.edge, band), COPING);
      wall(a.edge, b.edge, band, wet, STAFF); wall(a.edge, b.edge, wet, foot, WET);
      if (!light) { const e = [offset(k, .05), offset(k + 1, .05)]; wall(...e, wet + .22, wet, COPING); quad4(P(e[0], wet + .22), P(e[1], wet + .22), P(b.edge, wet + .22), P(a.edge, wet + .22), COPING); }
      // The bank's edge turns down where it meets open ground.
      const quad = [a.inland, b.inland, b.edge, a.edge].map((p) => frame.at(...p));
      // The paving runs down to the court's own level with no kerb.
      // Along the canals and the lagoon the ground behind lies lower in places, and the paving slopes down to it.
      const backs = [back(k), back(k + 1)], low = backs.map((p) => canal ? Math.min(top - .16, ground(...frame.at(...p))) : top - .16);
      quad4(P(backs[0], low[0]), P(backs[1], low[1]), P(b.inland, top), P(a.inland, top), PAVING);
      if (Math.min(...low) < top - .3) {
        const c = frame.at(...a.inland), d = frame.at(...b.inland), long = hypot(d[0] - c[0], d[1] - c[1]), dn = [(d[1] - c[1]) / long, (c[0] - d[0]) / long];
        decks.push({ id: 'basin-quay:' + (serial++), pts: [a.inland, b.inland, backs[1], backs[0]].map((p) => frame.at(...p)), y: top, kind: 'apron',
          heightAt: (x, y) => { const t = Math.max(0, Math.min(1, ((x - c[0]) * (d[0] - c[0]) + (y - c[1]) * (d[1] - c[1])) / long ** 2)), m = Math.min(1, Math.abs((x - c[0]) * dn[0] + (y - c[1]) * dn[1]) / 1.4); return top - m * (top - low[0] * (1 - t) - low[1] * t); } });
      }
      shoal(a.edge, b.edge, side);
      terraces.push(quad); decks.push({ id: 'basin-quay:' + (serial++), pts: quad, y: top, kind: 'terrace' });
      const inset = (p, d) => { const o = offset(line.indexOf(p), -d); return o; };
      const p = inset(a, .48), q = inset(b, .48), l = hypot(q[0] - p[0], q[1] - p[1]), u = unit(p, q);
      const along = (t) => [p[0] + u[0] * t, p[1] + u[1] * t];
      if (a.top === 'post') {
        const count = Math.max(1, Math.round(l / (canal ? (light ? 7.8 : 3.9) : 4.5)));
        for (let i = 0; i <= count; i++) if (i || !k) {
          post(along(l * i / count));
          // Under each post the wall is built out in rough blocks down to the water (plates 5, 27 and 115).
          if (!light) for (let c = 0; c < 4; c++) { const [x, y] = along(l * i / count), m = .3 + (c % 2 ? 0 : .07), [e, n] = frame.at(x + side * u[1] * m, y - side * u[0] * m);
            g.box([e, band - .17 - c * .34, -n], [.86 - .1 * (c % 2), .29, .5], c % 2 ? STAFF : COPING, atan2(frame.at(u[0], u[1])[1] - frame.at(0, 0)[1], frame.at(u[0], u[1])[0] - frame.at(0, 0)[0])); }
        }
        for (let i = 0; i < count; i++) for (const h of light ? [.6] : [.3, .72]) g.rod(P(along(l * i / count), top + h), P(along(l * (i + 1) / count), top + h), .036, .036, IRON, light ? 3 : 6, false);
      } else if (a.top === 'steps') {
        flight(a.edge, b.edge, [u[1] * side, -u[0] * side]);
        for (const t of [0, 1]) post(along(l * t));
      } else if (a.top === 'rail') {
        pedestal(p); pedestals.push(p);
        if (l > 1.2) balusters(p, q);
        if (line[k + 1].top === null) { pedestal(q); pedestals.push(q); }
      }
      if (a.top && a.top !== 'steps') { const w = [u[1] * .3, -u[0] * .3]; solid([[p[0] + w[0], p[1] + w[1]], [q[0] + w[0], q[1] + w[1]], [q[0] - w[0], q[1] - w[1]], [p[0] - w[0], p[1] - w[1]]], 1.05); }
    }
    for (const k of [0, line.length - 1]) { wall(line[k].inland, line[k].edge, top, wet, STAFF); wall(line[k].inland, line[k].edge, wet, foot, WET); }
  }
  // The landings. Between the two beasts a broad flight goes down to the boats.
  const tall = top - (level + .22), rise = tall / STEPS;
  for (const side of [-1, 1]) {
    mirror = side < 0;
    const [l, r] = [QUAY.landing[0] + 7.6, QUAY.landing[1] - 7.6], at = (a, d) => [a, side * (QUAY.half - .09 - d)];
    for (let s = 0; s < STEPS; s++) {
      const d0 = s * TREAD_M, d1 = d0 + TREAD_M + (s === STEPS - 1 ? LANDING_M : 0), y = top - (s + 1) * rise;
      wall(at(l, d0), at(r, d0), y + rise, y, STAFF);
      quad4(P(at(l, d0), y), P(at(r, d0), y), P(at(r, d1), y), P(at(l, d1), y), TREAD);
      for (const a of [l, r]) wall(at(a, d0), at(a, d1), y, foot, STAFF);
    }
    const reach = STEPS * TREAD_M + LANDING_M, [e, n] = frame.at(...at((l + r) / 2, 0)), [fe, fn] = [frame.at(0, -side)[0] - frame.at(0, 0)[0], frame.at(0, -side)[1] - frame.at(0, 0)[1]];
    wall(at(l, reach), at(r, reach), level + .22, foot, WET);
    decks.push({ id: 'basin-quay:steps:' + (serial++), pts: pad([at(l, 0), at(r, 0), at(r, reach), at(l, reach)]), y: level + .22,
      heightAt: (x, y) => top - (Math.min(STEPS - 1, Math.max(0, Math.floor(((x - e) * fe + (y - n) * fn) / TREAD_M))) + 1) * rise });
    flights++;
    for (const [a, b] of [[QUAY.landing[0], l], [r, QUAY.landing[1]]]) solid([[a, side * (QUAY.half + .1)], [b, side * (QUAY.half + .1)], [b, side * (QUAY.half + .7)], [a, side * (QUAY.half + .7)]], 1);
    for (const [a, b] of [[QUAY.landing[0] + 1, l], [r, QUAY.landing[1] - 1]]) { for (const t of [0, .5, 1]) post([a + (b - a) * t, side * (QUAY.half + .48)]); g.rod(P([a, side * (QUAY.half + .48)], top + .52), P([b, side * (QUAY.half + .48)], top + .52), .055, .055, IRON, light ? 3 : 6, false); }
  }
  setting.build(g, courtAnimal);
  for (const pts of setting.solids) solid(pts, 1.6);
  // The quay laps the court's own paving, which is itself pulled forward (WALK_DEPTH_OFFSET): the quay must win from afar.
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, roughness: .78, metalness: .02 });
  confidence?.patch(material);
  const mesh = new THREE.Mesh(g.geometry(), material);
  mesh.name = 'context:fair:basin:quay'; mesh.receiveShadow = true; mesh.castShadow = !light;
  const teams = courtTeam(frame, QUAY, top, light, confidence, courtAnimal, CANAL_TEAMS);
  const rostral = rostralColumns(frame, 1.72, light, confidence);
  for (const pts of teams.solids) solid(pts, 3);
  for (const pts of rostral.solids) solid(pts, 20);
  const staffs = courtStaffs(frame, 1.79, light, confidence);
  for (const pts of staffs.solids) solid(pts, 11);
  // The posts of the fountain's balustrade, which carry agaves.
  const middle = frame.of(...['e', 'n'].map((k) => basin.sites.find((q) => q.model === 'columbia')[k]))[0];
  const posts = [-1.01, -.35, .35, .95].map((t) => frame.at(middle - 20.83 * cos(t), 23.03 * sin(t)));
  const raised = (e, n) => {
    for (const q of posts) if (hypot(q[0] - e, q[1] - n) < .2) return level + 2.68;
    for (const p of pedestals) { const q = frame.at(...p); if (hypot(q[0] - e, q[1] - n) < .2) return top + 1.13; }
    for (const [a, r, y] of setting.perches) { const q = frame.at(a, r); if (hypot(q[0] - e, q[1] - n) < .2) return y; }
    const [x, y] = frame.of(e, n);
    for (const { from: [a, r], to: [b, t], high } of setting.strips) if (x > Math.min(a, b) - .3 && x < Math.max(a, b) + .3 && y > Math.min(r, t) - .3 && y < Math.max(r, t) + .3) return top + high;
    for (const quad of terraces) if (insideDeck(e, n, quad)) return top;
    return ground(e, n);
  };
  // The same solids as furnishing rows ('solid'), for the crowd and the rolling chairs to keep clear of.
  const fountain = basin.sites.find((q) => q.model === 'columbia'), solids = [];
  const row = (a, r, la, lr) => { const [e, n] = frame.at(a, r); solids.push(['solid', e, n, 2, frame.bearing + 90, null, la, lr]); };
  for (let d = -20; d <= 20; d += 4) row(frame.of(fountain.e, fountain.n)[0] + d, 0, 4, 2 * 23.3 * Math.sqrt(1 - Math.min(Math.abs(d) - 2, 19) ** 2 / 21.1 ** 2));
  for (const pts of [...teams.solids, ...rostral.solids, ...staffs.solids]) row((pts[0][0] + pts[1][0]) / 2, (pts[1][1] + pts[2][1]) / 2, pts[1][0] - pts[0][0], Math.abs(pts[2][1] - pts[1][1]));
  for (const side of [-1, 1]) row(frame.of(fountain.e, fountain.n)[0] - 1.4, side * 23.6, 3.6, 3.6);
  for (const side of [-1, 1]) for (const [k, [a, b]] of QUAY.lawns.entries()) { row((a + b) / 2, side * 67.2, b - a, 20.4); }
  for (const { from: p, u, out, long, wide } of [...setting.beds, ...setting.lawns]) row(p[0] + u[0] * long / 2 + out[0] * wide / 2, p[1] + u[1] * long / 2 + out[1] * wide / 2, Math.abs(u[0] * long + out[0] * wide), Math.abs(u[1] * long + out[1] * wide));
  for (const piece of [...teams.meshes, rostral.mesh, staffs.mesh]) {     // modelled plaster, without masonry courses
    piece.geometry.setAttribute('aFairFamily', new THREE.BufferAttribute(new Uint8Array(piece.geometry.attributes.position.count).fill(FAMILY.carved), 1));
  }
  // Rushes and willows of the older shore do not grow through the paving or the modelled thickets.
  const plants = new Set(['willow', 'rush', 'shrub', 'deciduous', 'flowerbed', 'elm']), paved = [...terraces, ...decks.filter((d) => d.heightAt && d.kind !== 'apron').map((d) => d.pts)];
  const grown = setting.shore;
  const buried = ([kind, e, n]) => {
    if (!plants.has(kind)) return false;
    if (paved.some((pts) => insideDeck(e, n, pts))) return true;
    const [a, r] = frame.of(e, n);
    return kind !== 'deciduous' && grown.some((b) => { const x = (a - b.from[0]) * b.u[0] + (r - b.from[1]) * b.u[1], y = (a - b.from[0]) * b.out[0] + (r - b.from[1]) * b.out[1]; return x > 0 && x < b.long && y > -.5 && y < b.wide; });
  };
  // The lamps of Agriculture's north walk keep beside its new balustrade, so that the walk stays open down the middle.
  const aside = (row) => {
    const [a, r] = frame.of(row[1], row[2]), wall = 89.2, over = Math.abs(r) - wall;
    if (row[0] !== 'lantern' || !(over > 1.4 && over < 6) || !TERRACES.some((t) => t.walk && t.from[1] === Math.sign(r) * wall && a > t.from[0] && a < t.to[0])) return row;
    return [row[0], ...frame.at(a, Math.sign(r) * (wall + 1.4)), ...row.slice(3)];
  };
  const gone = superseded(frame, basin.sites.find((s) => s.model === 'columbia'));
  return { mesh, meshes: [mesh, lawns(frame, confidence, light, setting), ...teams.meshes, rostral.mesh, staffs.mesh], decks, footprints, ground: raised, frame, solids, lampLine,
    rows: [...rows.filter((row) => !gone(row) && !buried(row)).map(aside), ...furnish(frame, pedestals, middle), ...setting.rows], chains: outline.length, flights };
}
