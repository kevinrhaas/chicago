// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * city-fabric-1893.js — the streets and ordinary buildings of an 1893 city district (T-4935).
 *
 * The matched buildings stand in city-1893/. Everything between them comes from the `district`
 * block of the scene's context document (tools/build_district_contexts_1893.py): plan rings read
 * from insurance sheets, walks, curbs, rails, platforms, poles, lamps, fences and lumber, all in
 * the district's own frame (metres, u east, v north, origin a lot corner). The plans, storeys and
 * walls are the sheets'. Doors, windows, roofs, colours and porches are reconstructions, chosen
 * by a seed from each plan so a house never changes between visits (L-1893-districts-fabric-4935).
 *
 * Houses are merged by tile with the city kit, so a phone draws a few dozen meshes. Light detail
 * keeps every wall, roof and window and leaves out casings, steps, rails and joints.
 */
import * as THREE from 'three';
import { cityKit, mat, M, FAMILY as F, outline, ringArea } from './city-kit-1893.js';
import { projectWalk, walkMaterial } from './prairie-walks-1893.js';
import { placed, carried } from './city-places-1893.js';

const TILE = 90, CASED = 0.03;
const PAINT = ['#d8d0bb', '#c9bfa0', '#b8ae94', '#a59a7e', '#8f9078', '#9a8f86', '#b59f7d', '#7d6a58', '#8c8a84', '#a2714f', '#6f7560', '#cbc6b8']
  .map((c) => mat(c, F.frame));
const TRIM = ['#e2dccb', '#d6cbb0', '#5b4634', '#6b3f31', '#4d5646', '#efe9da'].map((c) => mat(c, F.signpaint));
const BRICK = ['#8f4d3a', '#7f4434', '#99604a', '#a3765a', '#86503f', '#a98460'];
const STONE = ['#b6aa92', '#a79a85', '#8b6b58', '#c0b6a0', '#98897a'].map((c) => mat(c, F.stone));
const ROOF = ['#5d544a', '#6a5f52', '#4f4a45', '#70645a'].map((c) => mat(c, F.wood));
const TAR = mat('#5a554e', F.ground), TIN = mat('#6b655c', F.iron), POST = mat('#54402f', F.wood);
const DOOR = ['#4a3324', '#5c2f24', '#33402f', '#3a3833'].map((c) => mat(c, F.signpaint));
const PLANKS = ['#857663', '#7f715f', '#8b7c69', '#7b6d5b', '#817361'].map((c) => mat(c, F.wood)); // worn crossing planks
const BOARDS = ['#8b7c67', '#7a6c5a', '#94866f', '#74513f'].map((c) => mat(c, F.wood));
const SASH = mat('#d8d2c2', F.sash), SASH_DARK = mat('#4c3f33', F.sash), PLATE = mat('#3a332c', F.light);

/** A steady number in 0..1 from a plan point, `k` picking another draw. */
const seed = (p, k = 0) => { const x = Math.sin(p[0] * 12.9898 + p[1] * 78.233 + k * 37.719) * 43758.5453; return x - Math.floor(x); };
const pick = (list, p, k) => list[Math.floor(seed(p, k) * list.length)];

/** Plan ring and its wall letters, turned counter-clockwise. */
function plan(b) {
  if (ringArea(b.ring) >= 0) return { ring: b.ring, walls: b.walls };
  const n = b.ring.length;
  return { ring: b.ring.slice().reverse(), walls: b.ring.map((_, k) => b.walls[(2 * n - 2 - k) % n]).join('') };
}
const middle = (ring) => { const u = ring.map((p) => p[0]), v = ring.map((p) => p[1]); return [(Math.min(...u) + Math.max(...u)) / 2, (Math.min(...v) + Math.max(...v)) / 2]; };
const FACING = { e: [1, 0], w: [-1, 0], n: [0, 1], s: [0, -1] };

/** Storey heights and the height of the first floor over the ground, metres. */
function storeys(b) {
  const tall = b.grand ? 0.5 : 0, whole = Math.floor(b.storeys), half = b.storeys % 1;
  const [foot, first, upper] = ['store', 'hotel', 'flats'].includes(b.use) && b.use !== 'flats' ? [0.05, 4, 3.25]
    : b.use === 'flats' ? [0.9, 3.2, 3.1] : b.use === 'dwelling' ? [b.material === 'frame' ? 0.6 : 0.95 + tall, 3.05 + tall, 2.85 + tall]
      : b.use === 'church' ? [0.5, 5.2, 3.6] : b.use === 'station' ? [0.3, 3.5, 3] : ['stable', 'mill', 'shop', 'laundry'].includes(b.use) ? [0.05, 3.3, 2.7] : [0.05, 2.6, 2.5];
  const floors = [foot];
  for (let i = 0; i < Math.max(1, whole); i++) floors.push(floors[i] + (i ? upper : first));
  if (half) floors.push(floors.at(-1) + 1.1);
  return { foot, floors, top: floors.at(-1), count: Math.max(1, whole) };
}

/** One sash window: the glass is the pane shader's, the casing a board behind it. */
function pane(kit, W, s, y, w, h, casing, sash) {
  kit.fine(() => casing && W.rect(s - w / 2 - 0.1, s + w / 2 + 0.1, y - 0.12, y + h + 0.14, CASED, casing));
  const a = s - w / 2, c = s + w / 2;
  W.poly([[a, y, CASED + 0.02], [c, y, CASED + 0.02], [c, y + h, CASED + 0.02], [a, y + h, CASED + 0.02]], sash, undefined, [a, y, w, h]);
}

function shopFront(kit, W, s0, s1, foot, floor, at, trim) {
  // Iron or timber piers, plate glass over a panelled stall, a door set between, a blank fascia.
  const top = floor - 0.75, bays = Math.max(1, Math.round((s1 - s0) / 3.1)), step = (s1 - s0) / bays;
  W.rect(s0, s1, foot, floor, 0.02, trim);
  for (let i = 0; i < bays; i++) {
    const a = s0 + i * step + 0.14, c = a + step - 0.28, door = i === Math.floor(bays / 2);
    const sill = foot + (door ? 0.02 : 0.6);
    if (door) {
      const d = (a + c) / 2;
      W.rect(d - 0.55, d + 0.55, foot + 0.02, foot + 0.9, 0.05, pick(DOOR, at, 31));
      pane(kit, W, d, foot + 0.9, 0.86, 1.35, null, PLATE);
      for (const [x0, x1] of [[a, d - 0.62], [d + 0.62, c]]) if (x1 - x0 > 0.3) pane(kit, W, (x0 + x1) / 2, foot + 0.6, x1 - x0, top - foot - 0.6, null, PLATE);
      pane(kit, W, d, foot + 2.32, 1.1, top - foot - 2.32, null, PLATE);
    } else pane(kit, W, (a + c) / 2, sill, c - a, top - sill, null, PLATE);
  }
  W.box(s0, s1, top + 0.08, floor - 0.12, 0, 0.1, trim);
  W.moulding(s0, s1, [[floor - 0.14, 0.08], [floor + 0.02, 0.34], [floor + 0.07, 0.34], [floor + 0.09, 0]], trim, { caps: false });
  kit.fine(() => {
    for (let i = 0; i <= bays; i++) { const s = Math.min(s1 - 0.08, Math.max(s0 + 0.08, s0 + i * step)); W.box(s - 0.08, s + 0.08, foot, top + 0.08, 0, 0.09, trim); }
    if (seed(at, 33) > 0.45) W.awning(s0 + 0.25, s1 - 0.25, top + 0.02, { reach: 1.5, drop: 0.95, stripes: seed(at, 34) > 0.5 ? ['#cfc6b0', '#7a3b33'] : ['#a99f88'], scallop: false });
  });
}

function porch(kit, b, ring) {
  // Galleries and front porches drawn in broken line on the sheets: floors on posts, with rails.
  const n = Math.max(1, Math.floor(b.storeys)), at = ring[0], m = b.material === 'stone' ? pick(STONE, at, 3) : pick(TRIM, at, 4);
  const area = Math.abs(ringArea(ring)), high = n * 2.95 + 0.6;
  for (let i = 0; i < n; i++) kit.prism(ring, 0.48 + i * 2.95, 0.62 + i * 2.95, pick(BOARDS, at, 5));
  kit.prism(ring, high - 0.14, high, m, { top: TIN });
  if (area < 1.2) return;
  const posts = [];
  ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.max(1, Math.round(l / 2.8)); for (let j = 0; j < k; j++) posts.push([p[0] + (q[0] - p[0]) * j / k, p[1] + (q[1] - p[1]) * j / k]); });
  const c = middle(ring);
  if (posts.length <= 14) for (const p of posts) { const q = [p[0] + Math.sign(c[0] - p[0]) * 0.08, p[1] + Math.sign(c[1] - p[1]) * 0.08]; kit.bar([...q, 0], [...q, high - 0.1], 0.06, m); }
  kit.fine(() => ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length];
    if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 1.6) return;
    for (let f = 0; f < n; f++) for (const h of [0.95, 0.25]) kit.bar([...p, 0.6 + f * 2.95 + h], [...q, 0.6 + f * 2.95 + h], 0.03, m);
  }));
}

/** Front steps to the door at wall distance s. */
function stoop(kit, W, s, foot, m, hood) {
  const n = Math.max(1, Math.round(foot / 0.19));
  for (let i = 0; i < n; i++) W.box(s - 0.75, s + 0.75, -0.3, foot * (n - i) / n, i * 0.3 + (i ? 0 : 0), (i + 1) * 0.3 + 0.35, m);
  if (!hood) return;
  W.moulding(s - 1, s + 1, [[foot + 2.62, 0], [foot + 2.6, 0.95], [foot + 2.72, 1], [foot + 2.95, 0]], hood);
  for (const side of [-0.85, 0.85]) kit.bar(W.point(s + side, foot + 1.9, 0.03), W.point(s + side, foot + 2.58, 0.8), 0.045, hood);
}

/** One building of the plan. Heights run from the walk beside it. */
export function building(kit, b) {
  const { ring, walls } = plan(b), at = ring[0];
  if (b.use === 'porch') return porch(kit, b, ring);
  const L = storeys(b), frame = b.material === 'frame', plain = ['shed', 'stable', 'shop', 'mill', 'laundry', 'hut', 'office'].includes(b.use);
  const trim = pick(TRIM, at, 1), shop = ['store', 'hotel'].includes(b.use);
  const side = b.use === 'church' ? mat('#8a5546', F.rock) : frame ? plain && seed(at, 2) > 0.35 ? pick(BOARDS, at, 2) : pick(PAINT, at, 2) : mat(pick(BRICK, at, 2), F.brick);
  const face = frame || b.use === 'church' ? side : b.material === 'brick+stone' ? pick(STONE, at, 6) : mat(side.c, F.pressed);
  const pitched = !!b.roof, parapet = pitched || plain && frame ? 0 : 0.7, high = L.top + parapet;
  const W = kit.wall(ring, { closed: true });
  let entry = -1, widest = 0;
  ring.forEach((_, i) => { const l = W.at[i + 1] - W.at[i]; if (walls[i] === 'f' && l > widest) { widest = l; entry = i; } });
  const wide = plain ? 0.85 : b.use === 'church' ? 1.2 : 0.95, tall = plain ? 1.1 : b.grand ? 2.1 : 1.75, pitch = plain ? 4.2 : b.use === 'church' ? 4 : 2.35;
  const sash = trim === TRIM[2] || trim === TRIM[3] || trim === TRIM[4] ? SASH_DARK : SASH;
  const cut = frame ? trim : pick(STONE, at, 7);
  ring.forEach((p, i) => {
    const s0 = W.at[i], s1 = W.at[i + 1], l = s1 - s0, kind = walls[i], front = kind === 'f', m = front ? face : side;
    if (l < 0.02) return;
    W.rect(s0, s1, -0.7, high, 0, m);
    if (!plain && !shop && frame) kit.fine(() => W.rect(s0, s1, -0.7, L.foot - 0.1, 0.03, mat('#8b6a55', F.brick)));
    if (kind === 'p') return;
    if (parapet && front) W.cornice(s0, s1, high - 0.05, { h: b.grand ? 0.9 : 0.6, out: 0.45, m: frame || seed(at, 8) > 0.4 ? trim : cut, brackets: kit.light ? 0 : 1.2, bracketW: 0.12 });
    else if (kind !== 'b') kit.fine(() => W.box(s0, s1, high - 0.22, high - 0.02, 0, 0.06, trim));
    if (kind === 'b' || l < 1.15) return;
    for (let f = 0; f < L.floors.length - 1; f++) {
      const y = L.floors[f], room = L.floors[f + 1] - y;
      if (room < 2) continue;
      if (front && shop && f === 0) { shopFront(kit, W, s0, s1, L.foot, L.floors[1], [p[0] + i, p[1]], trim); continue; }
      const n = Math.max(1, Math.floor(l / pitch + 0.25)), door = front && f === 0 && i === entry;
      for (let k = 0; k < n; k++) {
        const s = s0 + l * (k + 0.5) / n;
        if (door && k === (n > 2 ? 0 : n - 1)) {
          if (plain) { const w = Math.min(l * 0.7, 2.6); W.rect(s - w / 2, s + w / 2, 0.04, 2.5, 0.05, pick(BOARDS, at, 9)); continue; }
          W.rect(s - 0.62, s + 0.62, y, y + 2.65, 0.02, cut);
          W.rect(s - 0.48, s + 0.48, y, y + 2.12, 0.05, pick(DOOR, at, 10));
          pane(kit, W, s, y + 2.14, 0.9, 0.4, null, PLATE);
          kit.fine(() => stoop(kit, W, s, L.foot, frame ? pick(BOARDS, at, 11) : cut, frame && seed(at, 12) > 0.3 ? trim : null));
          continue;
        }
        if (plain && seed([p[0] + k, p[1]], 13 + f) > 0.55) continue;
        if (b.use === 'church') { // one tall round-headed light in a stone surround
          if (f) continue;
          const o = { s, w: 1.15, y: y + 1.5, h: Math.min(4.6, high - y - 2), head: 'round' };
          kit.fine(() => W.hood(o, { m: cut, w: 0.3, out: 0.07, legs: 0.5 }, 0.03));
          const lit = outline({ ...o, steps: 8 });
          for (let q = 1; q < lit.length - 1; q++) W.poly([lit[0], lit[q], lit[q + 1]].map(([x, z]) => [x, z, 0.05]), PLATE, undefined, [s - o.w / 2, o.y, o.w, o.h]);
          continue;
        }
        const w = Math.min(wide, l - 0.3), h = Math.min(tall, room - 1);
        pane(kit, W, s, y + (plain ? 1.15 : 0.75), w, h, cut, sash);
        if (!frame && !plain) kit.fine(() => W.box(s - w / 2 - 0.12, s + w / 2 + 0.12, y + 0.56, y + 0.68, 0, 0.1, cut));
      }
    }
  });
  kit.flat(ring, pitched ? high : high - parapet + 0.05, pitched ? TIN : TAR);
  if (pitched) {
    const [u0, v0, u1, v1] = b.roof, o = 0.35, along = b.front === 'e' || b.front === 'w' ? 'u' : 'v';
    const flip = ['shed', 'station', 'mill'].includes(b.use) ? (u1 - u0 > v1 - v0 ? 'u' : 'v') : along;
    const span = flip === 'u' ? v1 - v0 : u1 - u0, rise = Math.min(b.use === 'church' ? 9 : plain ? 2.4 : 3.6, span * (b.use === 'church' ? 0.62 : plain ? 0.28 : 0.46));
    const r = flip === 'u' ? [[u0 - o, v0 - o], [u1 + o, v0 - o], [u1 + o, v1 + o], [u0 - o, v1 + o]] : [[u1 + o, v0 - o], [u1 + o, v1 + o], [u0 - o, v1 + o], [u0 - o, v0 - o]];
    const slate = pick(ROOF, at, 14);
    kit.gable(...r, high - 0.12, high + rise, slate, { ends: null });
    // the gables stand on the walls, under the eaves
    const ends = flip === 'u' ? [[[u1, v0], [u1, v1]], [[u0, v1], [u0, v0]]] : [[[u1, v1], [u0, v1]], [[u0, v0], [u1, v0]]];
    for (const [a, c] of ends) {
      const G = kit.wall([a, c]), t = rise * span / (span + 2 * o);
      G.face([[0, high - 0.05], [span, high - 0.05], [span / 2, high + t]], 0, side);
      if (b.use === 'church') { // a round window over the front and the rear
        const r = Math.min(1.7, rise * 0.26), c = Array.from({ length: 16 }, (_, q) => [span / 2 + r * Math.cos(q * Math.PI / 8), high + rise * 0.3 + r * Math.sin(q * Math.PI / 8)]);
        for (const [by, z, m, pane_] of [[1.22, 0.04, cut, undefined], [1, 0.07, PLATE, [span / 2 - r, high + rise * 0.3 - r, 2 * r, 2 * r]]]) {
          const d = c.map(([x, q]) => [span / 2 + (x - span / 2) * by, high + rise * 0.3 + (q - high - rise * 0.3) * by, z]);
          for (let q = 1; q < 15; q++) G.poly([d[0], d[q], d[q + 1]], m, undefined, pane_);
        }
      } else if (!plain && rise > 2) pane(kit, G, span / 2, high + 0.35, 0.8, Math.min(1.35, rise * 0.4), cut, sash);
    }
  }
  if (!plain || b.use === 'laundry') {
    const c = middle(ring), e = [c[0] + (seed(at, 15) - 0.5) * 2, c[1] + (seed(at, 16) - 0.5) * 2], y = high + (pitched ? 2.6 : 1.1);
    kit.box(e[0], e[1], 0.62, 0.45, high - 0.6, y, mat(pick(BRICK, at, 17), F.brick));
    kit.fine(() => kit.box(e[0], e[1], 0.74, 0.57, y - 0.22, y - 0.06, mat('#7a4536', F.brick)));
  }
  if (b.sign) { const i = b.sign.edge, s = (W.at[i] + W.at[i + 1]) / 2; W.sign({ text: b.sign.text, s, y: b.sign.y, w: b.sign.w, h: 0.5, z: 0.5, bg: '#2e2a25', color: '#e8e0cb', thick: 0.05 }); }
}

/** Walks, turf, curbs, ballast: one vertex-coloured surface wearing the paving's own grain. */
class Surface {
  constructor() { this.p = []; this.c = []; }
  tri(a, b, c, tone) {
    const up = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    for (const q of up < 0 ? [a, c, b] : [a, b, c]) { this.p.push(q[0], q[2], -q[1]); this.c.push(tone.r, tone.g, tone.b); }
  }
  poly(ring, y, tone) {
    const V = ring.map(([u, v]) => new THREE.Vector2(u, v));
    for (const t of THREE.ShapeUtils.triangulateShape(V, [])) this.tri(...t.map((i) => [ring[i][0], ring[i][1], typeof y === 'function' ? y(...ring[i]) : y]), tone);
  }
  /** A standing face from a to b, y0 to y1. */
  wall(a, b, y0, y1, tone) {
    for (const q of [[...a, y0], [...b, y0], [...b, y1], [...a, y0], [...b, y1], [...a, y1]]) { this.p.push(q[0], q[2], -q[1]); this.c.push(tone.r, tone.g, tone.b); }
  }
}
/** The part of a ring between two lines square to one axis. */
function strip(ring, k, lo, hi) {
  let q = ring;
  for (const [edge, sign] of [[lo, 1], [hi, -1]]) {
    const out = [];
    q.forEach((a, j) => {
      const b = q[(j + 1) % q.length], da = (a[k] - edge) * sign, db = (b[k] - edge) * sign;
      if (da >= -1e-9) out.push(a);
      if ((da > 1e-9 && db < -1e-9) || (da < -1e-9 && db > 1e-9)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    });
    q = out.filter((p, i) => { const r = out[(i + 1) % out.length]; return Math.hypot(p[0] - r[0], p[1] - r[1]) > 1e-6; });
    if (q.length < 3) return null;
  }
  return Math.abs(ringArea(q)) > 1e-4 ? q : null;
}
const tone = (hex) => new THREE.Color(hex);
const FLAGS = ['#bfb7a4', '#c4bcaa', '#b9b2a1', '#c2b9a6', '#b4ad9d'].map(tone), JOINT = tone('#8f8678');
const TURF = ['#77844f', '#7c8753', '#727f4c', '#808957'].map(tone), CURB = tone('#b9b2a4'), CURB_FACE = tone('#8f887b');
/** The streets past the plan, over the ground they lie on (district-traffic-1893.js drives there). */
export const FAR_LIFT = 0.05;
const EARTH = tone('#726757'), CINDER = ['#6d655b', '#746b60', '#675f56'].map(tone);

export function createCityFabric(D, ground, confidence, detail) {
  const light = detail === 'light', pieces = [], footprints = [], decks = [], stems = [];
  ground = carried(D, ground);
  const turn = (D.deg ?? 0) * Math.PI / 180;
  const fall = (v) => (D.falls ?? []).reduce((y, f) => y + f.by_m * Math.min(1, Math.max(0, (v - f.v0) / (f.v1 - f.v0))), 0);
  const world = (p) => placed(D, p);
  // heights in the district's frame are from its grade; `low` reads the cut streets and tracks
  const low = (u, v) => { const [e, n] = world([u, v]); return ground(e, n) - D.grade_m; };
  const stand = (mesh) => {
    mesh.position.set(D.e, D.grade_m, -D.n); mesh.rotation.y = turn; mesh.updateMatrixWorld(true);
    pieces.push({ piece: mesh, pick: D });
    return mesh;
  };
  const close = (kit) => { for (const { mesh } of kit.finish(confidence)) stand(mesh); };
  const tiles = new Map();
  const tile = (u, v, size = TILE, tag = '') => {
    const key = `${tag}${Math.floor(u / size)}:${Math.floor(v / size)}`;
    if (!tiles.has(key)) tiles.set(key, cityKit({ detail, name: `${D.id}:${key}` }));
    return tiles.get(key);
  };

  for (const b of D.buildings) {
    const c = middle(b.ring), y = fall(c[1]);
    tile(...c).at(0, 0, 0, () => building(tile(...c), b), y);
    if (b.use !== 'porch') footprints.push({ id: D.id, pts: b.ring.map(world), top: D.grade_m + y + storeys(b).top });
  }

  // ---- ground
  const S = new Surface(), earth = new Surface();
  for (const [i, ring] of (D.earth ?? []).entries()) { // bare ground: alleys, a lumber yard, the stock yards
    const u = ring.map((p) => p[0]), v = ring.map((p) => p[1]), k = Math.max(...u) - Math.min(...u) > Math.max(...v) - Math.min(...v) ? 0 : 1, line = k ? v : u, lo = Math.min(...line), hi = Math.max(...line);
    for (let a = lo, j = i; a < hi; a += 60, j++) { const q = strip(ring, k, a, Math.min(hi, a + 60)); if (q) earth.poly(q, (_, n) => fall(n) + 0.012, EARTH); }
  }
  const walkDeck = (ring, y, id) => decks.push({ id: `${D.id}:${id}`, pts: ring.map(world), y: D.grade_m + y(ring[0][1]), heightAt: (e, n) => {
    const de = e - D.e, dn = n - D.n; return D.grade_m + y(dn * Math.cos(turn) - de * Math.sin(turn)); } });
  const level = (v) => fall(v) + 0.02;
  for (const [i, w] of (D.walks ?? []).entries()) {
    const u = w.ring.map((p) => p[0]), v = w.ring.map((p) => p[1]), du = Math.max(...u) - Math.min(...u), dv = Math.max(...v) - Math.min(...v);
    const k = du > dv ? 0 : 1, lo = Math.min(...(k ? v : u)), hi = Math.max(...(k ? v : u)), plank = w.kind === 'plank';
    walkDeck(w.ring, level, `walk:${i}`);
    if (plank) { // boards laid across the walk; the sides show the gap under them
      const kit = tile(...middle(w.ring)), m = pick(BOARDS, w.ring[0], 1), step = light ? 9 : 3;
      for (let a = lo; a < hi; a += step) { const q = strip(w.ring, k, a, Math.min(hi, a + step)); if (q) kit.at(0, 0, 0, () => kit.flat(q, 0, m), level(middle(q)[1])); }
      w.ring.forEach((p, j) => { const r = w.ring[(j + 1) % w.ring.length]; kit.quad([...p, level(p[1]) - 0.35], [...r, level(r[1]) - 0.35], [...r, level(r[1])], [...p, level(p[1])], POST); });
      continue;
    }
    const step = light ? 9 : 1.52;
    for (let a = lo, j = 0; a < hi - 0.01; a += step, j++) {
      const q = strip(w.ring, k, a + (light ? 0 : 0.02), Math.min(hi, a + step)), s = light ? null : strip(w.ring, k, a, a + 0.02);
      if (q) S.poly(q, (_, n) => level(n), FLAGS[(i * 3 + j * 7 + Math.floor(j / 3)) % FLAGS.length]);
      if (s) S.poly(s, (_, n) => level(n), JOINT);
    }
  }
  for (const [i, ring] of (D.grass ?? []).entries()) { S.poly(ring, (_, v) => fall(v) + 0.03, TURF[i % TURF.length]); walkDeck(ring, (v) => fall(v) + 0.02, `grass:${i}`); }
  for (const [u0, v0, u1, v1] of D.curbs ?? []) {
    const l = Math.hypot(u1 - u0, v1 - v0), n = Math.max(1, Math.ceil(l / (light ? 40 : 12))), w = 0.14, x = -(v1 - v0) / l * w, z = (u1 - u0) / l * w;
    for (let i = 0; i < n; i++) {
      const a = [u0 + (u1 - u0) * i / n, v0 + (v1 - v0) * i / n], b = [u0 + (u1 - u0) * (i + 1) / n, v0 + (v1 - v0) * (i + 1) / n], ya = level(a[1]) + 0.015, yb = level(b[1]) + 0.015;
      S.tri([a[0], a[1], ya], [b[0], b[1], yb], [b[0] + x, b[1] + z, yb], CURB); S.tri([a[0], a[1], ya], [b[0] + x, b[1] + z, yb], [a[0] + x, a[1] + z, ya], CURB);
      for (const [p, q] of [[a, b], [[a[0] + x, a[1] + z], [b[0] + x, b[1] + z]]]) S.wall(p, q, Math.min(ya, yb) - 0.5, Math.max(ya, yb), CURB_FACE);
    }
  }
  for (const ring of D.ballast ?? []) {
    const v = ring.map((p) => p[1]), lo = Math.min(...v), hi = Math.max(...v);
    for (let a = lo, j = 0; a < hi; a += 6, j++) { const q = strip(ring, 1, a, Math.min(hi, a + 6)); if (q) S.poly(q, low(middle(ring)[0], middle(q)[1]) + 0.05, CINDER[(j * 5) % 3]); }
  }
  for (const [u0, v0, u1, v1] of D.crosswalks ?? []) for (let a = u0, i = 0; a < u1 - 0.1; a += 1.2, i++) S.poly([[a + 0.02, v0], [Math.min(u1, a + 1.2), v0], [Math.min(u1, a + 1.2), v1], [a + 0.02, v1]], low(a, v0) + 0.09, FLAGS[i % 5]);

  // ---- rails, platforms, crossing
  for (const [i, r] of (D.rails ?? []).entries()) for (let k = 0; k < r.pts.length - 1; k++) {
    const [a, b] = [r.pts[k], r.pts[k + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), steps = Math.ceil(l / (light ? 12 : 6)), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    for (let j = 0; j < steps; j++) {
      const s0 = l * j / steps, s1 = l * (j + 1) / steps, at = (s, o) => [a[0] + d[0] * s + d[1] * o, a[1] + d[1] * s - d[0] * o], c = at((s0 + s1) / 2, 0), kit = tile(...c);
      for (const o of [-0.75, 0.75]) {
        const p = at(s0, o), q = at(s1, o), yp = low(...at(s0 + 0.5, 0)) + 0.2, yq = low(...at(s1 - 0.5, 0)) + 0.2, h = 0.035, x = d[1] * h, z = -d[0] * h, iron = mat(r.main ? '#8a837a' : '#6b5a4c', F.iron);
        kit.quad([p[0] - x, p[1] - z, yp], [p[0] + x, p[1] + z, yp], [q[0] + x, q[1] + z, yq], [q[0] - x, q[1] - z, yq], iron);
        kit.fine(() => { for (const g of [-1, 1]) kit.quad([p[0] + g * x, p[1] + g * z, yp - 0.13], [q[0] + g * x, q[1] + g * z, yq - 0.13], [q[0] + g * x, q[1] + g * z, yq], [p[0] + g * x, p[1] + g * z, yp], M.iron); });
      }
      const crossing = (v) => (D.planking ?? []).some(([, v0, , v1]) => v > v0 && v < v1);
      for (let s = s0 + 0.3; s < s1; s += light ? 1.8 : 0.72) {
        const q = at(s, 0); if (crossing(q[1])) continue;
        const y = low(...q) + 0.09, w = 0.11, A = at(s - w, -1.25), B = at(s - w, 1.25), C = at(s + w, 1.25), E = at(s + w, -1.25);
        kit.quad([...A, y], [...B, y], [...C, y], [...E, y], BOARDS[(i + Math.round(s)) % 3]);
      }
    }
  }
  for (const [u0, v0, u1, v1] of D.planking ?? []) { // boards between the rails at the crossing, level with them
    const kit = tile((u0 + u1) / 2, (v0 + v1) / 2), edges = [u0, ...(D.rails ?? []).filter((r) => r.main).flatMap((r) => [r.pts[0][0] - 0.75, r.pts[0][0] + 0.75]), u1];
    const bays = Math.ceil((v1 - v0) / 2.2), d = (v1 - v0) / bays, y = (v) => low((u0 + u1) / 2, v) + 0.185; // the boards bend with the street's fall, a bay at a time
    for (let i = 0; i < edges.length - 1; i++) {
      const lo = edges[i] + 0.035, hi = edges[i + 1] - 0.035, n = Math.max(1, Math.round((hi - lo) / 0.3)), w = (hi - lo) / n;
      for (let k = 0; k < bays; k++) {
        const a = v0 + k * d, c = a + d, ya = y(a), yc = y(c);
        kit.quad([lo, a, ya - 0.03], [hi, a, ya - 0.03], [hi, c, yc - 0.03], [lo, c, yc - 0.03], POST);
        for (let j = 0; j < n; j++) {
          const x = lo + j * w + 0.012, z = x + w - 0.024, joint = 1 + Math.floor(seed([i, j], 4) * (bays - 1)), m = PLANKS[Math.floor(seed([i * 7 + j, k >= joint ? 1 : 0], 6) * PLANKS.length)];
          const s = k === joint ? a + 0.012 : a; kit.quad([x, s, ya], [z, s, ya], [z, c, yc], [x, c, yc], m);
        }
      }
    }
  }
  for (const [i, p] of (D.platforms ?? []).entries()) {
    const v = p.ring.map((q) => q[1]), lo = Math.min(...v), hi = Math.max(...v);
    for (let a = lo; a < hi; a += 20) { const q = strip(p.ring, 1, a, Math.min(hi, a + 20)); if (q) tile(...middle(q)).prism(q, -0.5, p.y, BOARDS[0], { top: BOARDS[2] }); }
    walkDeck(p.ring, () => p.y, `platform:${i}`);
  }
  for (const [u, v, arm, deg] of D.gates ?? []) { // a post and a striped arm, standing up between trains
    const kit = tile(u, v), y = fall(v), a = deg * Math.PI / 180, up = 72 * Math.PI / 180;
    kit.lathe(u, v, [[0.13, y - 0.4], [0.13, y + 1.05], [0.17, y + 1.1], [0.05, y + 1.25]], mat('#d8d2c4', F.signpaint), 8);
    const n = light ? 3 : 8, step = arm / n, spot = (s) => [u + Math.cos(a) * s * Math.cos(up), v + Math.sin(a) * s * Math.cos(up), y + 1 + s * Math.sin(up)];
    for (let i = 0; i < n; i++) kit.bar(spot(i * step), spot((i + 1) * step), 0.045, mat(i % 2 ? '#3a3632' : '#ddd7ca', F.signpaint));
  }

  // ---- poles and wires, lamps, fences, lumber, trees
  for (const line of D.poles ?? []) {
    let last = null;
    for (const [u, v] of line.pts) {
      const kit = tile(u, v), y = low(u, v), h = line.h, run = line.pts.length > 1 ? Math.atan2(line.pts.at(-1)[1] - line.pts[0][1], line.pts.at(-1)[0] - line.pts[0][0]) : Math.PI / 2;
      const c = -Math.sin(run), s = Math.cos(run), heads = [];
      kit.lathe(u, v, [[0.15, y - 0.3], [0.12, y + h * 0.5], [0.085, y + h]], POST, light ? 5 : 8);
      for (const drop of [0.3, 0.85]) {
        kit.bar([u - c * 1.2, v - s * 1.2, y + h - drop], [u + c * 1.2, v + s * 1.2, y + h - drop], 0.05, POST);
        for (const o of [-1.1, -0.45, 0.45, 1.1]) { heads.push([u + c * o, v + s * o, y + h - drop + 0.13]); kit.fine(() => kit.bar([u + c * o, v + s * o, y + h - drop], [u + c * o, v + s * o, y + h - drop + 0.15], 0.025, mat('#7c9a8e', F.signpaint))); }
      }
      if (last && !light) for (let i = 0; i < heads.length; i++) {
        const [a, b] = [last[i], heads[i]], sag = Math.hypot(a[0] - b[0], a[1] - b[1]) * 0.012, N = 4, q = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t - sag * 4 * t * (1 - t)];
        for (let j = 0; j < N; j++) kit.bar(q(j / N), q((j + 1) / N), 0.007, M.iron, 3);
      }
      last = heads;
    }
  }
  for (const [u, v] of D.lamps ?? []) {
    const kit = tile(u, v), y = fall(v), g = mat('#2f3a33', F.iron);
    kit.lathe(u, v, [[0.16, y - 0.2], [0.16, y + 0.25], [0.09, y + 0.4], [0.065, y + 1.6], [0.05, y + 3], [0.11, y + 3.06], [0.05, y + 3.12]], g, light ? 6 : 10);
    const r4 = (r) => [[u - r, v - r], [u + r, v - r], [u + r, v + r], [u - r, v + r]];
    kit.slope(r4(0.13), y + 3.12, y + 3.55, -0.09, mat('#e6dcc0', F.signpaint)); kit.pyramid(r4(0.25), y + 3.55, y + 3.82, g);
    kit.fine(() => { kit.bar([u - 0.3, v, y + 2.85], [u + 0.3, v, y + 2.85], 0.018, g); });
  }
  for (const [u0, v0, u1, v1] of D.fences ?? []) {
    const l = Math.hypot(u1 - u0, v1 - v0), kit = tile((u0 + u1) / 2, (v0 + v1) / 2), y = fall((v0 + v1) / 2), m = BOARDS[Math.floor(seed([u0, v0]) * 4)];
    if (l < 0.3) continue;
    kit.quad([u0, v0, y - 0.4], [u1, v1, y - 0.4], [u1, v1, y + 1.7], [u0, v0, y + 1.7], m);
    kit.fine(() => { for (let s = 0; s <= l; s += 2.5) kit.bar([u0 + (u1 - u0) * s / l, v0 + (v1 - v0) * s / l, y], [u0 + (u1 - u0) * s / l, v0 + (v1 - v0) * s / l, y + 1.78], 0.055, POST); });
  }
  for (const [u0, v0, u1, v1, h] of D.lumber ?? []) { // piles on bearers, a gap every few courses
    const kit = tile((u0 + u1) / 2, (v0 + v1) / 2), y = fall((v0 + v1) / 2), n = light ? 1 : Math.max(1, Math.round(h / 0.9)), each = h / n;
    for (let i = 0; i < n; i++) { const e = (seed([u0 + i, v0]) - 0.5) * 0.2; kit.prism([[u0 + e, v0], [u1 + e, v0], [u1 + e, v1], [u0 + e, v1]], y + 0.15 + i * each, y + 0.1 + (i + 1) * each - 0.05, mat(['#b59a6c', '#a98e63', '#bfa579'][Math.floor(seed([u0, v0], 2) * 3)], F.wood)); }
    footprints.push({ id: D.id, pts: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(world), top: D.grade_m + y + h });
  }
  for (const [u, v, h] of D.trees ?? []) { const [e, n] = world([u, v]); stems.push({ e, n, y: ground(e, n), h }); }

  // ---- the city past the surveyed blocks: streets and plain houses in the usual lots
  const base = -0.1, onGround = (u, v) => low(u, v) + FAR_LIFT, plan = D.traffic?.area;
  /** A far line in pieces that lie on the ground: short ones by the plan's edge, where the cut streets run out. */
  const bends = (u0, v0, u1, v1, l) => {
    const at = (s) => [u0 + (u1 - u0) * s / l, v0 + (v1 - v0) * s / l], out = [];
    for (let s = 0; s < l;) {
      const [u, v] = at(s), off = plan ? Math.hypot(Math.max(plan[0] - u, 0, u - plan[2]), Math.max(plan[1] - v, 0, v - plan[3])) : Infinity;
      const t = Math.min(l, s + (off < 30 ? 3 : Math.min(60, off - 27)));
      out.push([at(s), at(t)]); s = t;
    }
    return out;
  };
  for (const [u0, v0, u1, v1, w] of D.far_streets ?? []) {
    // a wide street lies in strips, so that its rails run on the ground's own slope across it
    const l = Math.hypot(u1 - u0, v1 - v0), x = -(v1 - v0) / l, z = (u1 - u0) / l, k = w > 10 ? 8 : 1;
    for (const [a, b] of bends(u0, v0, u1, v1, l)) for (let i = 0; i < k; i++) {
      const o = w * (i / k - 0.5), q = w * ((i + 1) / k - 0.5);
      S.poly([[a[0] + x * o, a[1] + z * o], [b[0] + x * o, b[1] + z * o], [b[0] + x * q, b[1] + z * q], [a[0] + x * q, a[1] + z * q]], onGround, CINDER[1]);
    }
  }
  for (const [u0, v0, u1, v1, n, front, brick] of D.far_houses ?? []) {
    const c = [(u0 + u1) / 2, (v0 + v1) / 2], at = [u0, v0], kit = tile(...c, 360, 'far:');
    const m = brick ? mat(pick(BRICK, at, 2), F.brick) : pick(PAINT, at, 2), high = base + 0.5 + n * 3, y = base - 1;
    const r = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    r.forEach((a, i) => { const b = r[(i + 1) % 4]; kit.quad([...a, y], [...b, y], [...b, high], [...a, high], m); });
    if (brick) kit.flat(r, high - 0.3, TAR); else kit.gable(...r, high, high + (v1 - v0) * 0.42, pick(ROOF, at, 14), { ends: m });
    if (!light && Math.hypot(c[0], c[1]) < 520) {
      const W = kit.wall(front === 'e' ? [r[1], r[2]] : [r[3], r[0]]), l = W.length, k = Math.max(1, Math.round(l / 2.4));
      for (let f = 0; f < n; f++) for (let i = 0; i < k; i++) pane(kit, W, l * (i + 0.5) / k, base + 1.3 + f * 3, 0.9, 1.6, null, SASH);
    }
  }
  for (const [u, a, b] of D.rail_far ?? []) for (const [[, p], [, q]] of bends(u, a, u, b, b - a)) {
    S.poly([[u - 1.5, p], [u + 1.5, p], [u + 1.5, q], [u - 1.5, q]], (x, v) => low(x, v) + 0.1, CINDER[0]);
    for (const o of [-0.75, 0.75]) { const yp = low(u, p) + 0.2, yq = low(u, q) + 0.2; tile(u, (a + b) / 2, 360, 'far:').quad([u + o - 0.05, p, yp], [u + o + 0.05, p, yp], [u + o + 0.05, q, yq], [u + o - 0.05, q, yq], M.iron); }
  }

  for (const kit of tiles.values()) close(kit);
  for (const [surface, name, offset] of [[earth, 'earth', -1], [S, 'walks', -2]]) {
    if (!surface.p.length) continue;
    const g = new THREE.BufferGeometry(), n = surface.p.length / 3;
    g.setAttribute('position', new THREE.Float32BufferAttribute(surface.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(surface.c, 3));
    g.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1));
    g.computeVertexNormals();
    projectWalk(g);
    const m = walkMaterial(detail, confidence, THREE.DoubleSide);
    m.polygonOffset = true; m.polygonOffsetFactor = offset; m.polygonOffsetUnits = offset;
    const mesh = new THREE.Mesh(g, m); mesh.name = `context:fair:${D.id}:${name}`; mesh.receiveShadow = true;
    stand(mesh);
  }
  return { pieces, footprints, decks, stems, buildings: D.buildings.filter((b) => b.use !== 'porch').length };
}
