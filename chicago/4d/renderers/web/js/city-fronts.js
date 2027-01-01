/**
 * city-fronts.js — T-3686: the 1871 city's fronts, and their full detail around
 * the jaunt stops.
 *
 * Two halves, one look.
 *
 *  * The COLOUR of a front (`facadeTint`): brick, cream stone ("Athens marble",
 *    Joliet and Lemont stone), painted brick or painted weatherboard. The cheap
 *    instanced stand-in (city-context.js) and the detail built here wear the same
 *    tint, so a front keeps its colour as it crosses the ring's edge.
 *  * The DETAIL (`buildFronts`): within `radius_m` of a ring in
 *    data/context/1871/detail-rings.json, each street front is built over its
 *    stand-in from the kit's own wall textures (the 1835 brick and white-lead
 *    clapboard, the 1904 Lemont limestone, the 1835 brick under paint) and a
 *    parts atlas: cast-iron storefronts with plate glass and a door in every
 *    shop, painted signboards and awnings, window openings with sills, hoods
 *    and keystones, string courses, a bracketed cornice; houses get their door,
 *    and where a front yard was laid out, a picket fence with a gate on the
 *    1835 town's dimensions (gates.js). Proportions follow the 1904 kit: K10
 *    cornices, K09 hoods and keystones, K06 sills, K07 doors and steps.
 *
 * Everything here is reconstructed (L-1871-city-baseline, Fronts): generic period fronts on
 * generated lots, never a record of a particular building. T-3803: inside the rings
 * each shop's signs are the firm Edwards' 1871 directory lists at the number its
 * place on the block face falls on, or a trade of that street, lettered at runtime
 * by city-signs-1871.js (L-1871-directory-signs); the kit's trade boards are the
 * fallback when that file or the lettering is missing.
 *
 * Cost. The detail is merged per 100 m cell and per material (five draws a
 * cell at most) and shown only within `show_m` of the camera; the stand-ins
 * beneath keep drawing, so a hidden cell costs nothing but its memory.
 */
import * as THREE from 'three';
import { StreetMesh } from './fixed-street-matrices.js';
import { onesAttribute } from './shared-ones.js';
import { gateBoxes } from './gates.js';
import { compactStreams } from './compact-streams.js';
// T-4180: a shop window's goods by its trade, carried in its glass's green
import { showOf, showGreen } from './shop-windows-1871.js';

// 2026-12-01 (1871 crashing on the owner's phone): unit normals as Int8 x 4 (compact-streams.js),
// 4 bytes a vertex for 12, on the page and on the GPU; readers decode through getX/fromBufferAttribute.
const { compactNormals } = compactStreams(THREE);

/** Atlas rows of the kit's facade families (city_context_emit.py). */
export const FAMILY_ROW = { brick: 0, timber: 1, stone: 2, weathered: 3 };
/** Which atlas row a front's facade wears: painted brick is the stone row, tinted. */
export const FACADE_ROW = { brick: 0, frame: 1, stone: 2, painted: 2 };

// Reconstructed palettes (L-1871-city-baseline, Fronts). Multipliers over the atlas row.
// Stone: the cream and buff of new-cut Athens marble and Joliet stone.
const STONE_TINT = [[1.02, 1.01, .99], [1, .99, .95], [.98, .97, .95], [1.02, .99, .92], [.96, .95, .92], [1.01, .98, .9]];
// Painted brick: stone colour, cream, buff, drab, grey, olive drab, brown.
const PAINTED_TINT = [[1.08, 1.06, 1.02], [1.08, 1.03, .9], [1.02, .95, .8], [.9, .86, .76], [.9, .9, .9], [.86, .86, .74], [.78, .68, .58]];
// Brick: red, brown and salmon kilns.
const BRICK_TINT = [[1, 1, 1], [1.05, 1.02, .98], [.92, .88, .88], [1.04, .97, .9], [.88, .82, .8], [1.08, 1.06, 1.02]];
// T-3683: a frame house's paint over the pale weatherboard: mostly white,
// some buff, grey or drab, a few unpainted or barn red.
export const FRAME_PAINT = [[.98, .97, .94], [.98, .97, .94], [.96, .95, .91], [.98, .97, .94], [.95, .94, .90],
  [.97, .88, .70], [.83, .83, .81], [.80, .76, .64], [.76, .80, .72], [.62, .55, .45], [.66, .58, .48], [.72, .50, .40]];
// a season's sun and soot on the duck: none of it new white (the photograph's are all a weathered grey)
/** T-4125: how far the kit stand-in's plinth stands out of its walls, in kit metres
 *  (city_context_emit.py: `m.box(-w/2-.04, w/2+.04, 0, .30, ...)`), and how far a facing laid
 *  over a stand-in's wall keeps clear of the plinth's face so the two never share a plane. */
export const PLINTH_OUT_M = .04;
export const PLINTH_CLEAR_M = .015;
/** T-4626: a corner's open side wall has recessed window openings within this distance of a stop's
 * line (metres); beyond it, to the ring's edge, its windows are laid on the wall's face. */
export const SIDE_RECESS_M = 100;
/** A valance tab's foot, half an ellipse in six from its left top corner to its right (city-fronts' `shade`). */
const SCALLOP = [0, 1, 2, 3, 4, 5, 6].map(k => [.5 - .5 * Math.cos(Math.PI * k / 6), Math.sin(Math.PI * k / 6)]);
const AWNING_TINT = [[.9, .89, .86], [.9, .86, .8], [.8, .82, .77], [.92, .85, .76], [.84, .8, .73]];

export const jitterOf = (e, n) => ((Math.sin(e * 12.9898 + n * 78.233) * 43758.5453) % 1 + 1) % 1;
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/** The facade a placement wears: its row's own, else its template family's. A frame store takes
 *  no masonry face: where the 1868-9 Sanborn sheet reads frame, the town's draw (sanborn_draw_1871.py)
 *  turned the building's form to a frame store and left the brick, stone or painted-brick face of the
 *  form it had before, so 407 board shops stood in ashlar with round-headed side windows
 *  (Kevin, 2026-12-25, A. L. Katz at 255 Lake Street). */
export function facadeOf(facade, material) {
  if (facade && material === 'timber' && facade !== 'frame') return 'frame';
  if (facade) return facade;
  return material === 'stone' ? 'stone' : material === 'brick' ? 'brick' : 'frame';
}

/** The tint of a front over its atlas row, shared by stand-in and detail. */
export function facadeTint(facade, tone, jitter, out = [1, 1, 1]) {
  const t = Number(tone) || 0;
  let base, k;
  if (facade === 'stone') { base = STONE_TINT[t % STONE_TINT.length]; k = .96 + .06 * jitter; }
  else if (facade === 'painted') { base = PAINTED_TINT[t % PAINTED_TINT.length]; k = .95 + .06 * jitter; }
  else if (facade === 'brick') { base = BRICK_TINT[t % BRICK_TINT.length]; k = .9 + .12 * jitter; }
  else { base = FRAME_PAINT[t % FRAME_PAINT.length]; k = .95 + .05 * jitter; }
  out[0] = base[0] * k; out[1] = base[1] * k; out[2] = base[2] * k;
  return out;
}

const WALL_OF = { brick: 'brick', stone: 'stone', painted: 'painted', frame: 'clapboard' };
const HOUSE_FLOOR = { brick_rowhouse: 1.36, brick_mansard: 1.19, villa_hip: 1.02, brick_cottage: .51,
  timber_cottage: .34, timber_house: .51, timber_hip: .34 };
const PORCH = new Set(['timber_house', 'timber_hip', 'timber_cottage']);
// 1835 dooryard pickets (enclosures.js / gates.js): pale 0.075 m on a 0.17 m pitch.
const PALE_PITCH_M = .17, PALE_W_M = .075, FENCE_H_M = 1.1, POST_PITCH_M = 2.4, GATE_W_M = 1.07;

// T-4480. Newberry no. 95 shows paired open blinds above the porch.
// Keep the existing plain, upper-only and fully shuttered arrangements.
// Compare built neighbours once, before the fixed and walking batches split.
export function houseBlindRows(id, storeys, seed = hash(id)) {
  return seed % 20 < 7 ? 0 : storeys === 1 || (seed & 32) ? storeys : storeys - 1;
}

export function houseBlindOverrides(rows, value) {
  const homes = [];
  for (const r of rows) {
    if (!PORCH.has(r.t?.id) || !/^context1871_core_\d+_\d+_[ns]_\d{2}$/.test(r.id)) continue;
    // A numbered slot on a generated block face. Leave named fronts,
    // attached shops and houses with individual street treatments alone.
    if (r.wall || value(r.row, 'row') === 'attached' || value(r.row, 'avenue') ||
        value(r.row, 'facade') || value(r.row, 'sanborn')) continue;
    homes.push(r);
  }
  homes.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const changed = new Map();
  for (let i = 1; i < homes.length; ++i) {
    const a = homes[i - 1], b = homes[i];
    if (a.t !== b.t || a.bearing !== b.bearing ||
        a.id.slice(0, -2) !== b.id.slice(0, -2) || +b.id.slice(-2) !== +a.id.slice(-2) + 1) continue;
    // Same kit variant, similar bay pitch and eave, with no vacant lot
    // between them. These are visual thresholds for the comparison.
    const spacing = Math.abs((b.e - a.e) * a.cos + (b.n - a.n) * a.sin);
    if (spacing > (a.w + b.w) / 2 + 3 || Math.abs(a.w - b.w) > .9 || Math.abs(a.h - b.h) > .45) continue;
    const levels = b.t.storeys;
    const prev = changed.get(a.id) ?? houseBlindRows(a.id, levels);
    const seed = hash(b.id);
    if (prev !== houseBlindRows(b.id, levels, seed)) continue;
    const bay = b.w / b.t.front_bays;
    if (bay <= 2 * Math.min(bay * .42, 1) + .22) continue;
    changed.set(b.id, (prev + 1 + ((seed >>> 10) % levels)) % (levels + 1));
  }
  return changed;
}

/** T-3984: the avenue a generated house fronts in detail (city_1871_emit.py MICHIGAN), or null. */
const avenueOf = (r, value) => (r.row && !Array.isArray(r.row) ? r.row.avenue : value?.(r.row, 'avenue', null)) ?? null;

/** Distance from (e, n) to a ring's point or polyline. */
function ringDistance(ring, e, n) {
  const p = ring.points;
  if (p.length === 1) return Math.hypot(e - p[0][0], n - p[0][1]);
  let best = Infinity;
  for (let i = 0; i + 1 < p.length; i++) {
    const [ax, ay] = p[i], [bx, by] = p[i + 1];
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, ((e - ax) * dx + (n - ay) * dy) / L)) : 0;
    best = Math.min(best, Math.hypot(e - ax - t * dx, n - ay - t * dy));
  }
  return best;
}

/** Is (e, n) inside the polygon `pts` ([[e, n], ...])? */
function insidePts(e, n, pts) {
  let result = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a[1] > n) !== (b[1] > n) && e < (b[0] - a[0]) * (n - a[1]) / (b[1] - a[1]) + a[0]) result = !result;
  }
  return result;
}

/**
 * The 1871 smooth sweep, third round (the owner, 2026-12-20: "anything that's supposed to be rounded
 * and is faceted blocky"): a front's curves (window and arcade arches, cornice brackets, an awning's
 * scallops and its roll) are laid at three levels over the SAME corners, by cell: every joint of the
 * curve NEAR the eye (`near` metres, the `cap` nearest cells); every other joint past it (MID); and
 * past `mid`, where a hood's 12 cm returns are a pixel deep, without those (FAR). One index holds
 * [near][plain][far][mid], so a cell changes level by its draw range alone: no buffer rewritten, no
 * draw added.
 */
export const FRONT_LEVELS = { full: { near: 40, mid: 80, cap: 9 }, balanced: { near: 30, mid: 60, cap: 6 }, light: { near: 6, mid: 35, cap: 1 } };
const NEAR = 0, MID = 1, FAR = 2;
/** One front mesh at a level (0 near, 1 mid, 2 far). */
export function setFrontLevel(mesh, level) {
  const lod = mesh.userData.lod;
  if (!lod || lod.level === level) return;
  lod.level = level;
  if (level === NEAR) mesh.geometry.setDrawRange(0, lod.near + lod.plain);
  else mesh.geometry.setDrawRange(lod.near, lod.plain + lod.far + (level === MID ? lod.mid : 0));
  mesh.userData.triangles = mesh.geometry.drawRange.count / 3;
}
/** Each cell of fronts (`box`: x0, z0, x1, z1 on the ground) at the level its distance asks, with 5 m of slack going out. */
export function levelFronts(cells, camera, detail) {
  const { x, y, z } = camera.position, reach = FRONT_LEVELS[detail] ?? FRONT_LEVELS.full, close = [];
  const away = ({ box: [x0, z0, x1, z1] }) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1), Math.max(0, y - 30));
  for (const cell of cells) {
    const d = away(cell);
    cell.want = d < reach.mid + (cell.level <= MID ? 5 : 0) ? MID : FAR;
    if (d < reach.near + (cell.level === NEAR ? 5 : 0)) close.push([Math.hypot((cell.box[0] + cell.box[2]) / 2 - x, (cell.box[1] + cell.box[3]) / 2 - z) - (cell.level === NEAR ? 5 : 0), cell]);
  }
  if (close.length > reach.cap) close.sort((a, b) => a[0] - b[0]);
  for (const [, cell] of close.slice(0, reach.cap)) cell.want = NEAR;
  for (const cell of cells) if (cell.want !== cell.level) { cell.level = cell.want; for (const mesh of cell.meshes) setFrontLevel(mesh, cell.level); }
}

class Buffer {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; this.near = []; this.far = []; this.mid = []; }
  /** One corner a curve's levels share; its index. */
  corner(p, n, uv, c) {
    this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.uv.push(uv[0], uv[1]); this.c.push(c[0], c[1], c[2]);
    return this.vertices - 1;
  }
  /** A convex face over laid corners, wound to face `normal`, on `to` (one of this.near, far, mid). */
  face(to, ids, normal) {
    const at = (k, j) => this.p[ids[k] * 3 + j] - this.p[ids[0] * 3 + j], last = ids.length - 1;
    const [ax, ay, az, bx, by, bz] = [at(1, 0), at(1, 1), at(1, 2), at(last, 0), at(last, 1), at(last, 2)];
    const out = (ay * bz - az * by) * normal[0] + (az * bx - ax * bz) * normal[1] + (ax * by - ay * bx) * normal[2];
    for (let k = 1; k < last; k++) to.push(ids[0], ids[out < 0 ? k + 1 : k], ids[out < 0 ? k : k + 1]);
  }
  /** Quads between two rows of corners: every joint near, every `step` joints on `to` past it. */
  strip(a, b, normals, step = 2, to = this.far) {
    const rung = (to, k, j) => this.face(to, [a[k], a[j], b[j], b[k]], Array.isArray(normals[0]) ? normals[k].map((v, i) => v + normals[j][i]) : normals);
    for (let k = 0; k + 1 < a.length; k++) rung(this.near, k, k + 1);
    for (let k = 0; k + step < a.length; k += step) rung(to, k, k + step);
  }
  get vertices() { return this.p.length / 3; }
  /**
   * A quad (or triangle) wound to face `normal`; uvs follow the points. `round`: a normal for each
   * point, where the face is one facet of a curve (an arch's hood, a rolled awning) and is to be
   * lit as the curve; the face is still wound by `normal`.
   */
  poly(points, uvs, normal, color, round = null, to = this.i) {
    const [a, b, c] = points;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * normal[0] + ny * normal[1] + nz * normal[2] < 0) { points = [...points].reverse(); uvs = [...uvs].reverse(); if (round) round = [...round].reverse(); }
    const base = this.vertices;
    for (let k = 0; k < points.length; k++) {
      const n = round ? round[k] : normal;
      this.p.push(points[k][0], points[k][1], points[k][2]);
      this.n.push(n[0], n[1], n[2]);
      this.uv.push(uvs[k][0], uvs[k][1]);
      this.c.push(color[0], color[1], color[2]);
    }
    for (let k = 1; k + 1 < points.length; k++) to.push(base, base + k, base + k + 1);
  }
  geometry(atlas = false) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', compactNormals(this.n));
    // the parts atlas's uvs lie in 0..1: two bytes each, which pays for the curves' extra corners
    g.setAttribute('uv', atlas ? new THREE.Uint16BufferAttribute(this.uv.map(v => Math.round(v * 65535)), 2, true) : new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('_confidence', onesAttribute(this.vertices));
    const index = this.near.length ? this.near.concat(this.i, this.far, this.mid) : this.i;
    g.setIndex(this.vertices > 65535 ? new THREE.Uint32BufferAttribute(index, 1) : new THREE.Uint16BufferAttribute(index, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

/** Is a placement a shop or house front inside the rings at this tier? */
function ringKind(r, rings, radius, value) {
  if (r.isTree) return null;
  const t = r.t;
  const shop = !!t.shop || value(r.row, 'row', null) === 'attached';
  const house = !shop && HOUSE_FLOOR[t.id] != null;
  if (!shop && !house) return null;
  let near = Infinity;
  for (const ring of rings.rings ?? []) near = Math.min(near, ringDistance(ring, r.e, r.n));
  // T-3984: Michigan Avenue's houses along Lake Park are built in detail wherever they stand,
  // as if on a stop's ring: they face the park the visitor crosses, and are few (about a hundred).
  // T-3985: the Wabash row behind them is built in detail only in a ring, as any house.
  if (house && avenueOf(r, value) === 'michigan') near = 0;
  if (near > radius) return null;
  return { shop, near };
}

// T-4380: only the seven house forms, excluding the fixed rings, Michigan
// Avenue and attached buildings whose storefront belongs to the sign layer.
export function outlyingHouse(r, rings, radius, value) {
  return !r.isTree && HOUSE_FLOOR[r.t?.id] != null && !r.t.shop && value(r.row, 'row', null) !== 'attached'
    && !ringKind(r, rings, radius, value);
}

/** A shop front's storefront and storey heights, shared by the fronts and their signs. */
function shopDims(r) {
  const storeys = Math.max(1, r.t.storeys ?? 2);
  // T-3947-fronts: the storefront is the kit stand-in's own ground storey (city_context_emit.py
  // storey_bands: a shop storey 1.32 to an upper storey's 1, the first floor 1.12, the top 0.94),
  // so the stand-in's storefront cornice stays inside this one's.
  const bands = storeys === 1 ? [1] : storeys === 2 ? [1.32, 1] : [1.32, 1.12, ...Array(storeys - 3).fill(1), .94];
  const gf = r.t.shop ? r.h * bands[0] / bands.reduce((a, b) => a + b, 0) : Math.min(4.6, Math.max(3.6, r.h / storeys * 1.2));
  // T-4075 (Kevin 2026-12-11: an open door drawn shut, and Open door that let no one in): a shop's
  // storefront keeps its stand-in's bays, so its door stands in the bay the stand-in paints it in,
  // where the building's own door is hung and walked through (interiors/lib/exterior.mjs: a shop's
  // door is the middle bay of its template's front bays, between the pilasters)
  const kitBays = r.t.shop && r.t.front_bays > 0 ? r.t.front_bays : 0;
  const bays = kitBays || Math.max(2, Math.round(r.w / 2.9));
  const sh = storeys > 1 ? (r.h - gf - .62) / (storeys - 1) : 0;
  const h0 = hash(String(r.id));
  // the door's half-width: the building's own door, its bay less the pilasters at the stand-in's scale
  const doorHalf = kitBays && r.t.width_m > 0 ? Math.max(.6, r.t.width_m / kitBays - .34) * (r.w / r.t.width_m) / 2 : .76;
  // Kevin 2026-12-07 (Dearborn Street north from Madison, c. 1871): nearly every shop has one let down.
  return { storeys, gf, bays, bw: r.w / bays, sh, h0, awning: h0 % 10 < 9, doorHalf };
}

/**
 * T-4530: how high over its foot a stand-in's first upper storey's sills stand: its storey levels
 * (city_context_emit.py storey_bands, the stand-in scaled to the row's eave) and the atlas's window
 * cells, whose lowest frame or sill is drawn about 0.17 of the storey up from its floor. Null for a
 * front of one storey. A far front's name board (city-signs-1871.js buildFasciae) keeps under it.
 */
export function firstSillOf(r) {
  const t = r.t ?? {}, n = Math.max(1, t.storeys ?? 2);
  if (n < 2 || !(r.h > 0)) return null;
  const bands = t.shop ? (n === 2 ? [1.32, 1] : [1.32, 1.12, ...Array(n - 3).fill(1), .94])
    : t.warehouse || t.factory ? [1.18, ...Array(n - 1).fill(1)]
      : t.material === 'brick' || t.material === 'stone' ? [1.08, ...Array(n - 1).fill(1)] : Array(n).fill(1);
  const sum = bands.reduce((a, b) => a + b, 0);
  return r.h * (bands[0] + .17 * bands[1]) / sum;
}

/** T-4075: the bay a shop's door is drawn in, counted from the front's a = 0 (local x = +w/2). */
function doorBayOf(r, bays) {
  return r.t.shop && r.t.front_bays > 0 ? bays - 1 - Math.floor(bays / 2) : bays >= 3 ? Math.floor(bays / 2) : 0;
}
/** T-4337: pavement-side targets for a passing look. Keep neither the frame nor its building alive. */
export function shopWindows(frames) {
  const windows = [];
  for (const { r, bays, bw, centre, out: [oe, on], far } of frames) {
    if (far && !r.t.shop) continue;
    const door = doorBayOf(r, bays);
    for (let bay = 0; bay < bays; bay++) {
      if (bay === door) continue;
      const x = ((bays - 1) / 2 - bay) * bw;
      windows.push({ e: centre[0] + x * on, n: centre[1] - x * oe, oe, on, front: r.id, half: bw / 2 });
    }
  }
  return windows;
}

/** T-4075: the drawn door's half-width, the building's own between the bay's iron piers. */
const doorWidthOf = (doorHalf, bw) => Math.min(doorHalf, bw / 2 - .17);
/**
 * T-4075: where a shop's storefront draws its door, in the building's own frame: `x` the centre
 * across the width (as interiors/lib/exterior.mjs measures it, from -w/2 to +w/2), `half` its
 * half-width. The interiors hang the building's door there (tools/test_interiors_door.mjs).
 */
export function shopDoorOf(r) {
  const { bays, bw, doorHalf } = shopDims(r), bay = doorBayOf(r, bays);
  return { bay, x: r.w / 2 - (bay + .5) * bw, half: doorWidthOf(doorHalf, bw) };
}

/**
 * A shop's canvas awning, as Kevin's photograph of Dearborn Street north from Madison before the
 * fire (Chicago History Museum ICHi-050225) shows them all down the block: hung from just under
 * the storefront's head, let down deep and steep over most of the walk, a scalloped valance along
 * its front and a triangular cheek at either end. Kevin, 2026-12-07: "the awnings pictured look
 * taller than the ones you depict". Metres: `top` at the wall, `low` the canvas's front edge, `out`
 * from the wall, `valance` its depth, `tooth` the scallops' drop below it. The far fronts
 * (city-signs-1871.js) hang theirs to the same form.
 */
export function awningForm(gf, h0 = 0, kerbM = null, fasciaM = 0) {
  // T-4481. The board hangs 5 cm below the lintel. Keep the canvas head
  // 3 cm below even the deeper, single-line boards on the phone tier.
  const top = gf - Math.max(.82, .05 + fasciaM + .03);
  // never past the walk: its front a good half metre short of the kerb, where the lamps stand
  const reach = Number.isFinite(kerbM) ? Math.max(1.2, kerbM - .6) : Infinity;
  // its scallops' foot well over the head of anyone on a raised walk (2.3 m and more)
  const low = Math.min(top - .45, Math.min(2.95, Math.max(2.65, top - 1.5)));
  return { top, low, out: Math.min(reach, 2.75 + ((h0 >>> 8) % 4) * .08), valance: .3, tooth: .07 };
}

/**
 * How far a front's wall stands from the kerb of the street it faces: (e, n) on the wall, (oe, on)
 * out of it; the nearest street ahead running along the wall (doc.streets: a, b, width_m), less
 * its half width; null where none is within 9 m. For awningForm.
 */
export function kerbFinder(streets, cellM = 200) {
  const cells = new Map();
  for (const r of streets ?? []) {
    if (!r || Array.isArray(r) || !Array.isArray(r.a) || !Array.isArray(r.b) || !(r.width_m > 0)) continue;
    const i0 = Math.floor(Math.min(r.a[0], r.b[0]) / cellM), i1 = Math.floor(Math.max(r.a[0], r.b[0]) / cellM);
    const j0 = Math.floor(Math.min(r.a[1], r.b[1]) / cellM), j1 = Math.floor(Math.max(r.a[1], r.b[1]) / cellM);
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > 400) continue;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = `${i},${j}`;
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(r);
    }
  }
  return (e, n, oe, on) => {
    let best = null;
    const i = Math.floor(e / cellM), j = Math.floor(n / cellM);
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) for (const r of cells.get(`${i + di},${j + dj}`) ?? []) {
      const dx = r.b[0] - r.a[0], dy = r.b[1] - r.a[1], L = Math.hypot(dx, dy);
      if (L < 1 || Math.abs((dx * oe + dy * on) / L) > .35) continue;
      const t = ((e - r.a[0]) * dx + (n - r.a[1]) * dy) / (L * L);
      if (t < -2 / L || t > 1 + 2 / L) continue;
      const ahead = (r.a[0] + dx * t - e) * oe + (r.a[1] + dy * t - n) * on, kerb = ahead - r.width_m / 2;
      if (ahead > 0 && kerb > -.5 && kerb < 9 && (best == null || kerb < best)) best = kerb;
    }
    return best;
  };
}

/** T-3947-fronts: is this placement a shop front the rings build at this tier (its stand-in then
 * wears the kit's `ring` form, which keeps inside the detail front's storefront and cornice)? */
export function ringedShop(r, rings, detail, value) {
  const radius = rings?.radius_m?.[detail] ?? 200;
  return !!ringKind(r, rings ?? {}, radius, value)?.shop;
}

export const cellKeyOf = (e, n, cellM = 100) => `${Math.floor(e / cellM)},${Math.floor(n / cellM)}`;

/** T-4144: the window heads each facade family's fronts are drawn with, in the street views. */
const HEADS_OF = { brick: ['segmental', 'round', 'hood', 'flat'], stone: ['round', 'segmental', 'hood', 'flat'],
  painted: ['segmental', 'hood', 'flat', 'round'], frame: ['flat', 'hood', 'segmental'] };
/** T-4144: how wide a front's windows are drawn on its bays, a share of the widest. */
const WINDOW_WIDTH = [1, .86, .74];
/** T-4144: the paint of a front's cast iron and trim: its own stone or paint, a brown, a slate grey, a stone buff.
 *  T-4180: and the iron fronts' bronze green and Indian red, and a dark drab (colours ours). */
const TRIM_PAINT = [null, [.5, .42, .34], [.62, .63, .62], [.86, .8, .68], [.3, .36, .28], [.56, .3, .23], [.4, .37, .3]];
/** T-4180: a blocking course over a front's cornice (metres; 0 none): the roofline steps along a block
 *  without a storey added or a footprint changed (both stay the records' and the lots'). */
const BLOCKING_M = [0, 0, .45, .8, 1.15];

/** T-4144: what a window head costs to draw, in rank: an arch's segments over a lintel. */
const HEAD_COST = { flat: 0, hood: 1, segmental: 2, round: 3 };
/** T-4144: what makes two fronts the same template to the eye: facade, heads, pairing, window width, top storey, cornice. */
const templateKey = (facade, k) => `${facade}|${k.heads}|${k.pair ? 1 : 0}|${k.ww}|${k.top || k.attic ? 1 : 0}|${k.cornice === 'heavy' ? 1 : 0}`;

/**
 * T-4144 (Kevin's 1871 walk, 2026-12-11: "block after block downtown shows the same cream five-storey
 * Italianate front"): each generic shop front round the stops drawn to its own template, and never
 * to its neighbour's. A front's window heads, round-headed top storey, cornice, window
 * width and the paint of its iron and trim are drawn from its id (on the light tier no dearer than
 * its family's own); where that would repeat the front
 * beside it on the same face, the next draw is taken. A pictured building (street_walls.json
 * `building`) keeps its own front, and whatever a street profile restyled a front with (its heads,
 * pairing, cornice) is kept, only the rest varied. The same shared template, other parameters: no
 * new kind of geometry. Returns Map(row id -> look).
 */
export function frontLooks({ rows, rings, detail = 'full', value }) {
  const radius = rings.radius_m?.[detail] ?? 200, lite = detail === 'light';
  const shops = [];
  for (const r of rows) if (!r.wall?.building && ringKind(r, rings, radius, value)?.shop) shops.push(r);
  const G = 24, grid = new Map(), at = (e, n) => `${Math.floor(e / G)},${Math.floor(n / G)}`;
  for (const r of shops) { const k = at(r.e, r.n); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(r); }
  const looks = new Map();
  let repeats = 0;
  shops.sort((a, b) => (String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0));
  for (const r of shops) {
    const facade = facadeOf(value(r.row, 'facade', null), r.t.material), st = r.wall ?? {};
    const near = [];
    const i0 = Math.floor(r.e / G), j0 = Math.floor(r.n / G);
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) for (const q of grid.get(`${i},${j}`) ?? []) {
      if (q === r || !looks.has(q.id) || r.cos * q.cos + r.sin * q.sin < .9) continue;
      const de = q.e - r.e, dn = q.n - r.n;
      // beside it on the same face: along the face within their half widths and a gap, not across it
      if (Math.abs(de * -r.sin + dn * r.cos) > 4 || Math.abs(de * r.cos + dn * r.sin) > (r.w + q.w) / 2 + 3) continue;
      near.push(looks.get(q.id));
    }
    // the light tier (phones) draws no head dearer than its family's own
    const heads = (HEADS_OF[facade] ?? HEADS_OF.brick).filter((x, i, all) => !lite || HEAD_COST[x] <= HEAD_COST[all[0]]);
    let look = null;
    for (let k = 0; k < 10; k++) {
      const h = hash(`${r.id}:look:${k}`);
      const cand = {
        heads: st.heads ?? heads[k === 0 ? 0 : h % heads.length],
        // paired windows only where a street profile drew them: a pair doubles a front's openings,
        // and the downtown is held to its triangle ceilings (T-4009/T-4010)
        pair: st.pair,
        // the light tier (phones) draws no round-headed top storey: its arches would add to its triangles
        top: st.top ?? (!lite && !st.attic && (h >>> 7) % 4 === 0),
        attic: st.attic,
        // T-4180: a heavy cornice on the phones too: its brackets stand wider apart, so it costs fewer triangles
        cornice: st.cornice ?? ((h >>> 9) % 4 === 0 ? 'heavy' : undefined),
        ww: WINDOW_WIDTH[(h >>> 11) % WINDOW_WIDTH.length],
        trimIx: (h >>> 13) % TRIM_PAINT.length,
        // T-4180: a blocking course over the cornice, where the street profile drew no parapet, mansard or belvedere
        block: st.cornice || st.mansard || st.tower ? 0 : BLOCKING_M[(h >>> 17) % BLOCKING_M.length],
      };
      cand.key = templateKey(facade, cand);
      look = cand;
      if (!near.some(q => q.key === cand.key)) break;
    }
    if (near.some(q => q.key === look.key)) repeats++;
    // T-4180: and never its neighbour's paint or blocking course (no triangles: kept out of the key,
    // whose heads would cost arches)
    for (let k = 0; k < TRIM_PAINT.length && near.some(q => q.trimIx === look.trimIx); k++) look.trimIx = (look.trimIx + 1) % TRIM_PAINT.length;
    if (look.block > 0) for (let k = 0; k < BLOCKING_M.length && near.some(q => q.block === look.block); k++) look.block = BLOCKING_M[(BLOCKING_M.indexOf(look.block) + 1) % BLOCKING_M.length] || BLOCKING_M[2];
    look.trim = TRIM_PAINT[look.trimIx];
    looks.set(r.id, look);
  }
  looks.repeats = repeats;
  return looks;
}

/**
 * T-3843: what stands against a front's sides. Every placement near the rings, and the
 * scene's own structures (`blockers`), by 16 m cell: `coverAt` is the top of the tallest
 * placement over a point, Infinity on a structure, -Infinity on open ground. (T-3870: shared
 * by the fronts and by the sign planner, which letters the party walls they leave bare.)
 */
export function coverIndex(rows, rings, radius, blockers = []) {
  const CM = 16, near = new Map();
  const index = (item, pts) => {
    const es = pts.map(p => p[0]), ns = pts.map(p => p[1]);
    for (let i = Math.floor(Math.min(...es) / CM); i <= Math.floor(Math.max(...es) / CM); i++) {
      for (let j = Math.floor(Math.min(...ns) / CM); j <= Math.floor(Math.max(...ns) / CM); j++) {
        const key = `${i},${j}`;
        if (!near.has(key)) near.set(key, []);
        near.get(key).push(item);
      }
    }
  };
  const ringNear = (e, n) => { let b = Infinity; for (const ring of rings.rings ?? []) b = Math.min(b, ringDistance(ring, e, n)); return b; };
  for (const q of rows) if (!q.isTree && q.pts && (ringNear(q.e, q.n) < radius + 40 || avenueOf(q) === 'michigan')) index({ q, pts: q.pts }, q.pts);
  for (const f of blockers) if (f.pts?.length >= 3 && ringNear(f.pts[0][0], f.pts[0][1]) < radius + 150) index({ q: null, pts: f.pts }, f.pts);
  return (e, n, self) => {
    let top = -Infinity;
    for (const it of near.get(`${Math.floor(e / CM)},${Math.floor(n / CM)}`) ?? []) {
      if (it.q === self || !insidePts(e, n, it.pts)) continue;
      if (!it.q) return Infinity;
      top = Math.max(top, it.q.base + it.q.h);
    }
    return top;
  };
}

/**
 * T-3843: a front's two sides as the side walls build them: for each side not wholly covered,
 * whether it stands open (on a street or an alley) or is a party wall, and its runs of one
 * cover height from the front's wall plane back ({ a0, a1, y0 }: bare from y0 up to the eave).
 * `O` is how far the front stands out of the stand-in.
 */
export function sideRuns(r, coverAt, O) {
  const { w, d, h, base } = r, c = r.cos, s = r.sin;
  const out = [];
  for (const sx of [1, -1]) {
    const nSeg = Math.max(2, Math.ceil(d / 3.2)), seg = d / nSeg;
    const sidePoint = (x, z) => [r.e + c * x + s * z, r.n + s * x - c * z];
    const cover = [];
    for (let i = 0; i < nSeg; i++) {
      const [pe, pn] = sidePoint(sx * (w / 2 + .45), -d / 2 + (i + .5) * seg);
      const top = coverAt(pe, pn, r);
      // A landmark against the side is its own wall; a placement's top is its eave.
      cover.push(top === Infinity ? Infinity : Math.max(0, Math.min(h, top - base)));
    }
    if (cover.every(y => y > h - .4)) continue;
    // Open onto a street or an alley: nothing within 7 m of the side's front end.
    const open = cover[0] === 0 && [3, 7].every(x => {
      const [pe, pn] = sidePoint(sx * (w / 2 + x), -d / 2 + 1.2);
      return coverAt(pe, pn, r) === -Infinity;
    });
    // Runs of segments with one cover height (the first runs from the front's wall plane).
    const runs = [];
    for (let i = 0; i < nSeg; i++) {
      const y0 = cover[i] === Infinity ? h : Math.round(cover[i] / .25) * .25;
      const a0 = i === 0 ? 0 : O + i * seg, a1 = O + (i + 1) * seg;
      if (runs.length && runs[runs.length - 1].y0 === y0) runs[runs.length - 1].a1 = a1;
      else runs.push({ a0, a1, y0 });
    }
    out.push({ sx, open, runs, sidePoint });
  }
  return out;
}

/**
 * T-3870: the painted advertisement a bare party wall carries (Carbutt's "Lake street, East
 * from Clark": "... & Co. / CAPS & FURS / 118" on a whitewashed ground high on the wall above
 * a lower neighbour): the run with the most bare wall, the board's size in metres, its centre
 * along the run and its top. Null when no run is big enough to letter.
 */
export function partyWallAd(r, sides) {
  let best = null;
  for (const side of sides) {
    if (side.open) continue;
    for (const run of side.runs) {
      const len = run.a1 - run.a0, rise = r.h - run.y0 - .6; // clear of the coping
      if (len < 5.5 || rise < 3) continue;
      const wM = Math.min(len - 1.4, 15), hM = Math.min(rise - .3, wM * .46, 5.5);
      if (wM < 4 || hM < 2.4) continue;
      if (!best || wM * hM > best.wM * best.hM) best = { sx: side.sx, ac: (run.a0 + run.a1) / 2, top: r.h - .6, wM, hM };
    }
  }
  return best;
}

/**
 * T-3803: the shop fronts the rings build at this tier, as the sign planner wants
 * them — the front's centre and outward direction in local e/n, its size, and the
 * heights of the bands its signs can take.
 */
export function shopFrames({ rows, rings, detail = 'full', value, blockers = null, kerb = null }) {
  const radius = rings.radius_m?.[detail] ?? 200;
  const out = [];
  // T-3870: the bare party walls near the stops, for their painted advertisements.
  const coverAt = blockers ? coverIndex(rows, rings, radius, blockers) : null;
  for (const r of rows) {
    const k = ringKind(r, rings, radius, value);
    if (!k?.shop) continue;
    const d = shopDims(r), c = r.cos, s = r.sin;
    // The front's centre: local x = 0, z = -d/2 (P() below), and OUT = (-s, c) in e/n.
    const centre = [r.e + s * (-r.d / 2), r.n - c * (-r.d / 2)];
    out.push({ r, w: r.w, h: r.h, gf: d.gf, storeys: d.storeys, bays: d.bays, bw: d.bw, awning: d.awning,
      bandH: d.storeys > 1 ? d.sh * .2 - .2 : 0, upperH: d.storeys > 2 ? d.sh * .48 - .35 : 0,
      out: [-s, c], centre, focus: k.near < 70, near: k.near, cell: cellKeyOf(r.e, r.n),
      wallAd: coverAt && k.near < 45 ? partyWallAd(r, sideRuns(r, coverAt, .16)) : null });
  }
  return out;
}

/**
 * T-3885: the shop fronts OUTSIDE the rings at this tier, in the districts named, for the city's
 * own far signs (city-signs-1871.js planFasciae): the same frame shopFrames gives, by
 * FAR_CELL_M cell. A front the rings build is never one of these.
 */
export function farShopFrames({ rows, rings, detail = 'full', value, districts = ['central_business'], cellM = 250, kerb = null }) {
  const radius = rings.radius_m?.[detail] ?? 200;
  const out = [];
  for (const r of rows) {
    if (r.isTree || !districts.includes(r.district)) continue;
    const t = r.t;
    if (t.vegetation || !(t.shop || value(r.row, 'row', null) === 'attached')) continue;
    let near = Infinity;
    for (const ring of rings.rings ?? []) near = Math.min(near, ringDistance(ring, r.e, r.n));
    if (near <= radius) continue;
    const d = shopDims(r), c = r.cos, s = r.sin;
    const centre = [r.e + s * (-r.d / 2), r.n - c * (-r.d / 2)];
    // T-4025: a shop's canvas awning over the walk, as the rings' fronts let theirs down
    out.push({ r, w: r.w, h: r.h, gf: d.gf, storeys: d.storeys, bays: d.bays, bw: d.bw, awning: !!t.shop && d.awning,
      bandH: 0, upperH: 0, sill: firstSillOf(r), out: [-s, c], centre, focus: false, near, far: true, cell: cellKeyOf(r.e, r.n, cellM),
      kerbM: kerb ? kerb(centre[0], centre[1], -s, c) : null });
  }
  return out;
}

/**
 * T-4025: the bare party walls of the far shop fronts (farShopFrames, three storeys and up), for
 * their painted advertisements, as partyWallAd finds them round the stops: every placement and
 * every structure (`blockers`) near the frames indexed once by 16 m cell. Sets `fr.wallAd`; returns
 * how many walls carry one.
 */
export function farWallAds(frames, rows, blockers = []) {
  const CM = 16, near = new Map(), want = new Set();
  for (const fr of frames) if (fr.storeys >= 3) {
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) want.add(`${Math.floor(fr.r.e / CM) + i},${Math.floor(fr.r.n / CM) + j}`);
  }
  if (!want.size) return 0;
  const index = (item, pts) => {
    const es = pts.map(p => p[0]), ns = pts.map(p => p[1]);
    for (let i = Math.floor(Math.min(...es) / CM); i <= Math.floor(Math.max(...es) / CM); i++) {
      for (let j = Math.floor(Math.min(...ns) / CM); j <= Math.floor(Math.max(...ns) / CM); j++) {
        const key = `${i},${j}`;
        if (!want.has(key)) continue;
        if (!near.has(key)) near.set(key, []);
        near.get(key).push(item);
      }
    }
  };
  for (const q of rows) if (!q.isTree && q.pts) index({ q, pts: q.pts }, q.pts);
  for (const f of blockers) if (f.pts?.length >= 3) index({ q: null, pts: f.pts }, f.pts);
  const coverAt = (e, n, self) => {
    let top = -Infinity;
    for (const it of near.get(`${Math.floor(e / CM)},${Math.floor(n / CM)}`) ?? []) {
      if (it.q === self || !insidePts(e, n, it.pts)) continue;
      if (!it.q) return Infinity;
      top = Math.max(top, it.q.base + it.q.h);
    }
    return top;
  };
  let count = 0;
  for (const fr of frames) {
    if (fr.storeys < 3) continue;
    fr.wallAd = partyWallAd(fr.r, sideRuns(fr.r, coverAt, .02));
    if (fr.wallAd) count++;
  }
  return count;
}

/**
 * Build the detail cells. `rows` are city-context placements ({e, n, w, d, h,
 * base, cos, sin, t, row}); `fronts` is kit.json's `fronts` section; `materials`
 * maps its material names to the loaded kit materials.
 */
export function buildFronts(options) {
  const steps = buildFrontsSteps(options);
  let step;
  while (!(step = steps.next()).done) { /* every front, in one go */ }
  return step.value;
}

/**
 * T-4107 (the low-end PC, 2026-12-11): the 1871 fronts were one 4 s task there. The same
 * build, asking `pause()` every FRONTS_PER_STEP rows and after each cell (boot-phases.js
 * createCheckpoint returns a promise when the page is due a paint). Same result.
 */
export async function buildFrontsAsync(options, pause = () => null) {
  const steps = buildFrontsSteps(options);
  let step;
  while (!(step = steps.next()).done) { const p = pause(); if (p) await p; }
  return step.value;
}

const FRONTS_PER_STEP = 64;
function* buildFrontsSteps({ rows, rings, fronts, materials, detail = 'full', value, signs = null, blockers = [], kerb = null, rooms = null, localHouses = false }) {
  const radius = rings.radius_m?.[detail] ?? 200;
  // T-4144: no two neighbouring fronts drawn to one template
  const looks = localHouses ? { repeats: 0 } : frontLooks({ rows, rings, detail, value });
  const cellM = 100;
  const cells = new Map();
  // T-4831: group the rows before drawing. Holding every cell's temporary arrays
  // at once costs far more than the finished meshes on a 32-bit browser.
  // Preserve first-seen cell order and the original row order within each cell.
  const shops = [];
  const census = { buildings: 0, houses: 0, shops: 0, fences: 0, gates: 0, triangles: 0, nearTriangles: 0, cells: 0, cornerSides: 0, flatSides: 0, partySides: 0, wallAds: 0,
    templates: 0, repeatedTemplates: looks.repeats, rolled: 0, walkBoards: 0, frameBoards: 0, blockingCourses: 0 };
  const atlasCells = fronts.atlas_cells ?? 4;
  const inset = 1.5 / 1024;
  const cellUv = (name, top = 0, bottom = 1) => {
    const [col, row] = fronts.cells[name];
    return [(col + inset * atlasCells) / atlasCells, (row + top + inset * atlasCells) / atlasCells,
      (col + 1 - inset * atlasCells) / atlasCells, (row + bottom - inset * atlasCells) / atlasCells];
  };
  const match = name => fronts.materials[name]?.match ?? [1, 1, 1];
  // T-3804: the light tier keeps every form and spends fewer triangles on the iron and dormers.
  const lite = detail === 'light';
  const tint = [1, 1, 1];
  // T-3843: what stands against a front's sides (coverIndex).
  const coverAt = localHouses ? null : coverIndex(rows, rings, radius, blockers);

  let stepped = 0;
  for (const r of rows) {
    if (++stepped % FRONTS_PER_STEP === 0) yield;
    const k = localHouses ? { shop: false, near: 0 } : ringKind(r, rings, radius, value);
    if (!k) continue;
    const key = cellKeyOf(r.e, r.n, cellM);
    if (!cells.has(key)) cells.set(key, { e: (Math.floor(r.e / cellM) + .5) * cellM, n: (Math.floor(r.n / cellM) + .5) * cellM, fronts: [] });
    const front = { r, k };
    cells.get(key).fronts.push(front);
    if (signs && k.shop) shops.push(front);
  }

  function drawFront(cell, front) {
    const { r, k } = front;
    const t = r.t, kind = t.id, shop = k.shop;
    // T-3843: the light tier's economies for a front more than 60 m from its stop's ring.
    const thin = lite && k.near > 60;
    const buf = name => cell.buffers[name] ??= new Buffer();
    // T-3869: where each front's vertices start in its cell's buffers, so the fire (city-fire.js)
    // can char, bring down and unroof this front with its stand-in.
    const mark = Object.fromEntries(Object.entries(cell.buffers).map(([name, b]) => [name, b.vertices]));

    // Front frame: a runs left to right as the street sees the front, y up,
    // o outward from the stand-in's face. Local x = w/2 - a, z = -d/2 - o.
    const { w, d, h, base } = r, c = r.cos, s = r.sin;
    // T-3843: the helpers below draw in the current wall frame — the front's, or one of its
    // side walls' — so a corner's side wall is built with the same openings, courses and
    // cornice as its front. A frame is its left end on the wall line (e, n), the unit run
    // `A` along it and the unit `N` out of it; W is its length.
    let P, OUT, RIGHT, W, onFront = false;
    const UP = [0, 1, 0];
    const useFrame = (oe, on, A, N, len) => {
      P = (a, y, o) => [oe + A[0] * a + N[0] * o, base + y, -(on + A[1] * a + N[1] * o)];
      OUT = [N[0], 0, -N[1]]; RIGHT = [A[0], 0, -A[1]]; W = len; onFront = false;
    };
    // The front: a = 0 at local x = w/2, z = -d/2 (P(a, y, o): x = w/2 - a, z = -d/2 - o).
    const frontFrame = () => { useFrame(r.e + c * w / 2 - s * d / 2, r.n + s * w / 2 + c * d / 2, [-c, -s], [-s, c], w); onFront = true; };
    frontFrame();
    const neg = v => [-v[0], -v[1], -v[2]];
    const facade = facadeOf(value(r.row, 'facade', null), t.material);
    let wall = WALL_OF[facade];
    let span = fronts.materials[wall]?.span_m ?? 4;
    const jitter = jitterOf(r.e, r.n);
    facadeTint(facade, value(r.row, 'tone', 0), jitter, tint);
    const m = match(wall);
    let wallColor = [tint[0] * m[0], tint[1] * m[1], tint[2] * m[2]];
    const frontWall = [wall, span, wallColor];
    // Trim and cast iron are painted to the front's own stone or paint colour;
    // a brick front's are cream stone.
    let trimColor = facade === 'brick' ? [1, .97, .9] : facade === 'frame' ? [tint[0], tint[1], tint[2]] : [tint[0] * 1.05, tint[1] * 1.04, tint[2] * 1.02];
    const WHITE = [1, 1, 1];
    const wallQuad = (a0, a1, y0, y1, o) => {
      if (a1 - a0 < .01 || y1 - y0 < .01) return;
      buf(wall).poly([P(a0, y0, o), P(a1, y0, o), P(a1, y1, o), P(a0, y1, o)],
        [[a0 / span, -y0 / span], [a1 / span, -y0 / span], [a1 / span, -y1 / span], [a0 / span, -y1 / span]], OUT, wallColor);
    };
    const wallSide = (a, y0, y1, o0, o1, normal) => buf(wall).poly([P(a, y0, o0), P(a, y0, o1), P(a, y1, o1), P(a, y1, o0)],
      [[o0 / span, -y0 / span], [o1 / span, -y0 / span], [o1 / span, -y1 / span], [o0 / span, -y1 / span]], normal, wallColor);
    // T-4144: a pane's two seeds (what stands behind it, how far its blind is down) ride its colour's
    // green and blue over its red (city-weather-1871.js weatherParts), so every window is its own.
    let pane = 0;
    const GLAZED = new Set(['shop_glass', 'shop_door', 'sash']);
    // T-4077: with the rooms on (fake-rooms-1871.js), the blue carries instead the room kind its
    // form's table puts behind a front's pane (side walls: none, the shader picks one)
    const formEave = t.eave_m ?? h;
    // T-4180: a shop glass's green carries its window's show (shop-windows-1871.js), set per shop below
    let show = -1;
    const glassColor = (a0, a1, y0, y1, name) => {
      const g = hash(`${r.id}:pane:${pane++}`);
      const blue = rooms?.on ? rooms.paneBlue(onFront ? rooms.kindOf(r.frKey ?? kind, 0, 1 - (a0 + a1) / 2 / w, (y0 + y1) / 2 * formEave / h) : -1)
        : .5 + .5 * (((g >>> 10) & 1023) / 1023);
      return [1, name === 'shop_glass' && show >= 0 ? showGreen(show, (g & 1023) / 1023) : .5 + .5 * ((g & 1023) / 1023), blue];
    };
    const part = (name, a0, a1, y0, y1, o, color = WHITE, uv = cellUv(name)) => {
      if (color === WHITE && GLAZED.has(name)) color = glassColor(a0, a1, y0, y1, name);
      buf(name.startsWith('sign') ? name : 'parts').poly([P(a0, y0, o), P(a1, y0, o), P(a1, y1, o), P(a0, y1, o)],
        [[uv[0], uv[3]], [uv[2], uv[3]], [uv[2], uv[1]], [uv[0], uv[1]]], OUT, color);
    };
    // A box in the front frame; `faces` picks front/top/bottom/left/right.
    const box = (name, a0, a1, y0, y1, o0, o1, color, faces = 'ftblr') => {
      const uv = cellUv(name), q = [[uv[0], uv[3]], [uv[2], uv[3]], [uv[2], uv[1]], [uv[0], uv[1]]];
      const b = buf('parts');
      if (faces.includes('f')) b.poly([P(a0, y0, o1), P(a1, y0, o1), P(a1, y1, o1), P(a0, y1, o1)], q, OUT, color);
      if (faces.includes('t')) b.poly([P(a0, y1, o1), P(a1, y1, o1), P(a1, y1, o0), P(a0, y1, o0)], q, UP, color);
      if (faces.includes('b')) b.poly([P(a0, y0, o0), P(a1, y0, o0), P(a1, y0, o1), P(a0, y0, o1)], q, [0, -1, 0], color);
      if (faces.includes('l')) b.poly([P(a0, y0, o0), P(a0, y0, o1), P(a0, y1, o1), P(a0, y1, o0)], q, neg(RIGHT), color);
      if (faces.includes('r')) b.poly([P(a1, y0, o1), P(a1, y0, o0), P(a1, y1, o0), P(a1, y1, o1)], q, RIGHT, color);
    };

    // T-3947-fronts: a boarded door (a loading or hoist door): the boards cell turned a quarter so
    // its planks run up the leaves, a dark meeting stile and two strap hinges.
    const PLANK = [.62, .5, .38];
    const plankDoor = (a0, a1, y0, y1, o) => {
      const uv = cellUv('boards');
      buf('parts').poly([P(a0, y0, o), P(a1, y0, o), P(a1, y1, o), P(a0, y1, o)],
        [[uv[0], uv[1]], [uv[0], uv[3]], [uv[2], uv[3]], [uv[2], uv[1]]], OUT, PLANK);
      const mid = (a0 + a1) / 2;
      box('dark', mid - .025, mid + .025, y0, y1, o, o + .02, WHITE, 'f');
      for (const y of [y0 + (y1 - y0) * .2, y0 + (y1 - y0) * .75]) box('dark', a0 + .05, a1 - .05, y - .03, y + .03, o, o + .015, WHITE, 'f');
    };

    /**
     * One storey's row of openings in a wall plane at `O`: the wall around
     * them, the sash recessed behind, reveals, sill, and a head that is flat
     * (frame), segmental (brick, painted) or round (stone) under its hood.
     */
    const openings = (centres, ww, y0, y1, ys, wh, O, style, doorAt = -1, doorW = 1.1, doorH = 2.4, doorKind = 'house') => {
      const half = ww / 2;
      const rise = style === 'round' ? half : style === 'segmental' ? ww * .2 : 0;
      const yt = ys + wh, crown = yt + rise;
      const spans = centres.map((cx, k) => k === doorAt
        ? { cx, half: doorW / 2, ys: y0 + .02, yt: y0 + doorH, crown: y0 + doorH, rise: 0, door: true }
        : { cx, half, ys, yt, crown, rise, door: false });
      const top = Math.max(...spans.map(o => o.crown));
      const low = Math.min(...spans.map(o => o.ys));
      wallQuad(0, W, y0, low, O);
      wallQuad(0, W, top, y1, O);
      let from = 0;
      for (const o of spans) {
        wallQuad(from, o.cx - o.half, low, top, O);
        wallQuad(o.cx - o.half, o.cx + o.half, low, o.ys, O);
        wallQuad(o.cx - o.half, o.cx + o.half, o.crown, top, O);
        from = o.cx + o.half;
        const inner = .045;
        // Reveals: the wall's thickness at the jambs and sill.
        wallSide(o.cx - o.half, o.ys, o.yt, inner, O, RIGHT);
        wallSide(o.cx + o.half, o.ys, o.yt, inner, O, neg(RIGHT));
        if (o.door) {
          // T-3947-fronts: a loft's hoist door (plank leaves) or a house door.
          if (doorKind === 'hoist') plankDoor(o.cx - o.half, o.cx + o.half, o.ys, o.yt, inner);
          else part('house_door', o.cx - o.half, o.cx + o.half, o.ys, o.yt, inner);
          box('trim', o.cx - o.half - .12, o.cx + o.half + .12, o.yt, o.yt + .2, O, O + .1, trimColor, 'ftb');
          continue;
        }
        part('sash', o.cx - o.half, o.cx + o.half, o.ys, o.crown, inner);
        buf(wall).poly([P(o.cx - o.half, o.ys, inner), P(o.cx + o.half, o.ys, inner), P(o.cx + o.half, o.ys, O), P(o.cx - o.half, o.ys, O)],
          [[0, 0], [ww / span, 0], [ww / span, O / span], [0, O / span]], UP, wallColor);
        box('trim', o.cx - o.half - .08, o.cx + o.half + .08, o.ys - .1, o.ys, O, O + .06, trimColor, 'ftb');
        if (!o.rise) {
          if (style === 'hood') {
            // T-3804: a corniced hood on two consoles (McVicker's, the Tribune's neighbours).
            box('trim', o.cx - o.half - .2, o.cx + o.half + .2, o.yt + .1, o.yt + .34, O, O + .17, trimColor, 'ftb');
            box('trim', o.cx - o.half - .08, o.cx + o.half + .08, o.yt, o.yt + .1, O, O + .07, trimColor, 'f');
            for (const a of [o.cx - o.half - .13, o.cx + o.half + .13]) box('trim', a - .05, a + .05, o.yt - .3, o.yt + .1, O, O + .13, trimColor, 'flrb');
            continue;
          }
          // A flat head: a plain cap (frame) or a stone lintel.
          box('trim', o.cx - o.half - .1, o.cx + o.half + .1, o.yt, o.yt + .2, O, O + .08, trimColor, 'ftb');
          continue;
        }
        // The arched head: wall spandrels fill the corners above the arc, and
        // a hood (K09: 0.26 m deep, 0.12 m proud) follows the arc over it.
        const R = (o.half * o.half + o.rise * o.rise) / (2 * o.rise), yc = o.yt + o.rise - R;
        // T-3843: the light tier draws an arch in fewer segments, and a front away from its stop in
        // fewer still. The third smooth sweep: K pieces near the eye, K / 2 past it (FRONT_LEVELS);
        // the light tier's outer fronts keep one count at both.
        const K = (o.rise < o.half * .8 ? (lite ? 4 : 8) : lite ? 8 : 12) / (thin ? 2 : 1), step = thin ? 1 : 2;
        // The hood's back and its underside are lit as the arc they follow (the arc's own normal at
        // each joint), and the underside runs in to the glass as the opening's soffit.
        const phi = Math.asin(Math.min(1, o.half / R)), [u0, v0, u1, v1] = cellUv('trim'), under = trimColor.map(v => v * .82);
        const bw = buf(wall), bp = buf('parts'), rows = [[], [], [], [], [], [], []], out = [];
        const flat = (a, y) => bw.corner(P(a, y, O), OUT, [a / span, -y / span], wallColor);
        const ends = [flat(o.cx - o.half, o.crown), flat(o.cx + o.half, o.crown)];
        for (let k = 0; k <= K; k++) {
          const f = -phi + 2 * phi * k / K, sin = Math.sin(f), cos = Math.cos(f), n = [RIGHT[0] * sin, cos, RIGHT[2] * sin];
          // (the hood's inner edge 5 mm inside the wall's, so the wall's edge never shows through its soffit)
          const ri = R - .005, ai = o.cx + ri * sin, yi = yc + ri * cos, ah = o.cx + (R + .2) * sin, yh = yc + (R + .2) * cos;
          const u = u0 + (u1 - u0) * [0, .5, 1, .5][k % 4];
          out.push(n);
          [flat(o.cx + R * sin, yc + R * cos),
            bp.corner(P(ai, yi, O + .12), OUT, [u, v1], trimColor), bp.corner(P(ah, yh, O + .12), OUT, [u, v0], trimColor),
            bp.corner(P(ah, yh, O), n, [u, v1], trimColor), bp.corner(P(ah, yh, O + .12), n, [u, v0], trimColor),
            bp.corner(P(ai, yi, inner), neg(n), [u, v1], under), bp.corner(P(ai, yi, O + .12), neg(n), [u, v0], under),
          ].forEach((id, j) => rows[j].push(id));
        }
        // wall spandrels from the opening's upper corners to the arc
        for (let k = 0; k < K; k++) bw.face(bw.near, [ends[k < K / 2 ? 0 : 1], rows[0][k], rows[0][k + 1]], OUT);
        for (let k = 0; k < K; k += step) bw.face(bw.far, [ends[k < K / 2 ? 0 : 1], rows[0][k], rows[0][k + step]], OUT);
        bp.strip(rows[1], rows[2], OUT, step);
        bp.strip(rows[3], rows[4], out, step, bp.mid);
        bp.strip(rows[5], rows[6], out.map(neg), step, bp.mid);
        if (style === 'round') box('trim', o.cx - .1, o.cx + .1, o.crown - .06, o.crown + .3, O, O + .16, trimColor, 'ftlr');
      }
      wallQuad(from, W, low, top, O);
    };

    // K10's scrolled bracket on the wall line `a`, its foot on the wall at y0 (o0 out) and its head o1
    // out under the soffit at y1. Near, the scroll in four; past that the taper the kit's own
    // stand-in draws (city_context_emit.py bracket). The light tier draws the taper alone (four
    // triangles for the eight of the plain block it was), which pays for its arches' near level.
    const BRACKET = lite ? [[0, 0], [1, 1]] : [[0, 0], [.24, .2], [.38, .5], [.86, .72], [1, 1]];
    const scroll = (a, half, y0, y1, o0, o1, color = trimColor) => {
      const b = buf('parts'), [u0, v0, u1, v1] = cellUv('cornice'), S = BRACKET.length - 1;
      const left = [], right = [], round = [], dy = y1 - y0, dOut = o1 - o0, sides = [[a - half, neg(RIGHT)], [a + half, RIGHT]];
      const at = BRACKET.map(([x, y]) => [o0 + dOut * x, y0 + dy * y]);
      at.forEach(([o, y], k) => {
        // the normal of the curve through this joint's neighbours
        const [pa, qa] = [at[Math.max(0, k - 1)], at[Math.min(S, k + 1)]], tO = qa[0] - pa[0], tY = qa[1] - pa[1], l = Math.hypot(tO, tY);
        const n = [OUT[0] * tY / l, -tO / l, OUT[2] * tY / l], v = v1 + (v0 - v1) * k / S;
        round.push(n);
        left.push(b.corner(P(a - half, y, o), n, [u0, v], color)); right.push(b.corner(P(a + half, y, o), n, [u1, v], color));
      });
      for (let k = 0; k < S; k++) b.face(b.near, [left[k], left[k + 1], right[k + 1], right[k]], round[k].map((x, i) => x + round[k + 1][i]));
      b.face(b.far, [left[0], left[S], right[S], right[0]], [OUT[0] * dy, -dOut, OUT[2] * dy]);
      for (const [x, n] of sides) {
        const corner = (o, y) => b.corner(P(x, y, o), n, [u0 + (u1 - u0) * (o - o0) / dOut, v1 + (v0 - v1) * (y - y0) / dy], trimColor);
        const head = corner(o0, y1), edge = at.map(([o, y]) => corner(o, y));
        for (let k = 0; k < S; k++) b.face(b.near, [head, edge[k], edge[k + 1]], n);
        b.face(b.far, [head, edge[0], edge[S]], n);
      }
    };
    // T-3804: an iron railing from a0 to a1 at height y, `o` out: rails and posts.
    const balcony = (a0, a1, y, o, color) => {
      for (const yr of [y + .12, y + .55, y + 1]) box('iron', a0, a1, yr, yr + .05, o - .04, o, color, 'ftb');
      for (let a = a0; a <= a1 + 1e-6; a += lite ? 1.8 : .9) box('iron', a - .025, a + .025, y, y + 1.05, o - .045, o, color, 'flr');
    };
    // T-3804: a slated mansard over the front's whole depth, its dormers on the bays.
    const mansard = (y0, color, bays, bw) => {
      const slate = [.4, .41, .45], rise = 2.9, inset = 1.5, of = .16, ob = -d;
      const uv = cellUv('trim'), q = [[uv[0], uv[3]], [uv[2], uv[3]], [uv[2], uv[1]], [uv[0], uv[1]]];
      const y1 = y0 + rise, fT = of - inset, bT = ob + inset;
      const nf = [OUT[0] * rise, inset, OUT[2] * rise], Lf = Math.hypot(...nf);
      buf('parts').poly([P(0, y0, of), P(w, y0, of), P(w, y1, fT), P(0, y1, fT)], q, nf.map(v => v / Lf), slate);
      buf('parts').poly([P(0, y0, ob), P(w, y0, ob), P(w, y1, bT), P(0, y1, bT)], q, nf.map((v, i) => i === 1 ? v / Lf : -v / Lf), slate.map(v => v * .9));
      buf('parts').poly([P(0, y1, fT), P(w, y1, fT), P(w, y1, bT), P(0, y1, bT)], q, UP, slate.map(v => v * .85));
      for (const [a, nrm] of [[0, neg(RIGHT)], [w, RIGHT]]) {
        buf('parts').poly([P(a, y0, of), P(a, y1, fT), P(a, y1, bT), P(a, y0, ob)], [q[0], q[3], q[2], q[1]], nrm, slate.map(v => v * .95));
      }
      box('cornice', -.04, w + .04, y1 - .05, y1 + .12, fT - .1, fT + .1, color, 'ftb');
      for (let k = 0; k < bays; k++) {
        const cx = (k + .5) * bw, dw = Math.min(.95, bw * .4);
        // The dormer's face stands on the slope's foot; its cheeks run back into the slate.
        const yb = y0 + .35, yt = y0 + 2.05, oF = of - .25;
        wallQuad(cx - dw / 2 - .12, cx + dw / 2 + .12, yb, yt, oF);
        part('sash', cx - dw / 2, cx + dw / 2, yb + .2, yt - .2, oF + .02);
        if (!lite) { wallSide(cx - dw / 2 - .12, yb, yt, oF - 1.2, oF, neg(RIGHT)); wallSide(cx + dw / 2 + .12, yb, yt, oF, oF - 1.2, RIGHT); }
        box('trim', cx - dw / 2 - .25, cx + dw / 2 + .25, yt, yt + .2, oF - 1.2, oF + .12, color, 'ftb');
      }
    };
    if (shop) {
      census.shops++;
      const { storeys, gf, bays, bw, h0, doorHalf } = shopDims(r);
      // T-3804: the front's street style (street_walls.json): window heads, paired windows, a
      // round-headed top storey or an arcaded attic, the ground storey (iron piers, an iron
      // arcade, a colonnade, or a house front over an areaway), the cornice, a mansard, an
      // iron balcony, a belvedere. A front with none keeps the T-3686 rule by its facade.
      const look = looks.get(r.id);
      const st = { ...(r.wall ?? {}), ...(look ? { heads: look.heads, pair: look.pair, top: look.top, cornice: look.cornice } : {}) };
      if (look) census.templates++;
      if (look?.trim) trimColor = look.trim.map((v, i) => v * (.94 + .12 * jitter) * (i === 2 ? .97 : 1));
      const awning = st.awning ?? shopDims(r).awning;
      const ground = st.ground ?? 'piers';
      const O = .16;
      const plan = signs?.plans.get(r.id);
      // T-4180: the goods in its windows, by the trade its boards letter
      show = showOf(plan?.trade ?? plan?.firm?.trade, r.id);
      // T-3803: a lettered sign: a quad on its atlas page, `uv` [u0, vTop, u1, vBottom].
      const markSign = (sg, emit) => {
        const name = `sign${sg.page}`, b = buf(name), v0 = b.vertices;
        emit();
        if (b.vertices <= v0) return;
        (cell.signRanges[name] ??= []).push({ row:r, kind:sg.landmark ? 'landmark' : sg.kind, v0, v1:b.vertices-1, sign:sg });
        (front.kinds ??= new Set()).add(sg.kind);
      };
      const sign = (sg, a0, a1, y0, y1, o) => {
        if (!sg?.uv) return;
        markSign(sg,()=>part(`sign${sg.page}`, a0, a1, y0, y1, o, WHITE, sg.uv));
      };
      const signOf = kind => plan?.signs.find(sg => sg.kind === kind && sg.uv);
      // Canvas (awningForm): the slope from the wall's head (yTop at oIn) down to its front edge (yLow
      // at oFar), the valance hung below that with its scallops, a cheek at either end; both faces of
      // each, cut every `seg` metres so a striped one's ticking keeps its width.
      // each shop's canvas its own: `tone` seeds plain or striped, and the duck's tint
      const shade = (a0, a1, yTop, yLow, oIn, oFar, vd, tooth, seg, tone = h0, sag = 0) => {
        const striped = ((tone >>> 4) & 3) === 0;
        const [u0, v0, u1, v1] = cellUv('awning', striped ? 0 : .5, striped ? .5 : 1);
        const col = AWNING_TINT[(tone >>> 5) % AWNING_TINT.length], back = col.map(v => v * .7), b = buf('parts');
        const rise = yTop - yLow, run = oFar - oIn, L = Math.hypot(rise, run);
        const up = [OUT[0] * rise / L, run / L, OUT[2] * rise / L], down = up.map(v => -v);
        const both = (pts, uvs, nrm, c = col) => { b.poly(pts, uvs, nrm, c); b.poly(pts, uvs, nrm.map(v => -v), c === col ? back : c.map(v => v * .7)); };
        const n = Math.max(1, Math.round((a1 - a0) / seg)), segW = (a1 - a0) / n;
        const vAt = a => v0 + (v1 - v0) * Math.min(1, ((a - a0) % segW) / 8);
        for (let k = 0; k < n; k++) {
          const x0 = a0 + (a1 - a0) * k / n, x1 = a0 + (a1 - a0) * (k + 1) / n;
          const va = v0, vb = v0 + (v1 - v0) * Math.min(1, (x1 - x0) / 8);
          // the slope: across the cell's stripes along the width, down the cell's u along the fall.
          // T-4144: the duck sags between the frame's head and its front rail (a hand's depth at the
          // middle of a deep awning), in two pieces of slope each lit as it lies.
          const yM = yTop + (yLow - yTop) * .55 - sag, oM = oIn + (oFar - oIn) * .55, uM = u0 + (u1 - u0) * .55;
          // the two pieces of the sag are lit as one curve: they share their normal where they meet
          const lit = (yA, oA, yB, oB) => { const l = Math.hypot(yA - yB, oB - oA) || 1; return [OUT[0] * (yA - yB) / l, (oB - oA) / l, OUT[2] * (yA - yB) / l]; };
          const crease = lit(yTop, oIn, yLow, oFar);
          for (const [yA, oA, uA, yB, oB, uB] of sag > 0 ? [[yTop, oIn, u0, yM, oM, uM], [yM, oM, uM, yLow, oFar, u1]] : [[yTop, oIn, u0, yLow, oFar, u1]]) {
            const nUp = lit(yA, oA, yB, oB), nDown = neg(nUp), low = sag > 0 && yB === yM ? crease : nUp, high = sag > 0 && yA === yM ? crease : nUp;
            const round = [low, low, high, high];
            b.poly([P(x0, yB, oB), P(x1, yB, oB), P(x1, yA, oA), P(x0, yA, oA)], [[uB, va], [uB, vb], [uA, vb], [uA, va]], nUp, col, round);
            b.poly([P(x0, yB, oB), P(x1, yB, oB), P(x1, yA, oA), P(x0, yA, oA)], [[uB, va], [uB, vb], [uA, vb], [uA, va]], nDown, back, round.map(neg));
          }
          both([P(x0, yLow - vd, oFar), P(x1, yLow - vd, oFar), P(x1, yLow, oFar), P(x0, yLow, oFar)],
            [[u1, va], [u1, vb], [u1 - .02, vb], [u1 - .02, va]], OUT);
        }
        if (tooth > 0) {
          // The scallops: a tab every 0.4 m below the valance, its foot rounded in six near the eye;
          // past that narrower than its head (two triangles a face), which at the walk's distance
          // reads as the photograph's rounded tabs.
          const m = Math.max(2, Math.round((a1 - a0) / .4)), sw = (a1 - a0) / m, yb = yLow - vd;
          for (let k = 0; k < m; k++) {
            const x0 = a0 + k * sw, x1 = x0 + sw, v = vAt(x0 + sw / 2);
            for (const [n, c] of [[OUT, col], [neg(OUT), back]]) {
              const tab = SCALLOP.map(([x, y]) => b.corner(P(x0 + sw * x, yb - tooth * y, oFar), n, [u1, v], c));
              b.face(b.near, tab, n);
              b.face(b.far, [tab[0], tab[2], tab[4], tab[6]], n);
            }
          }
        }
        // The cheeks: a triangle of canvas under each end of the slope, from the wall's head to the valance's foot.
        for (const [a, nrm] of [[a0, neg(RIGHT)], [a1, RIGHT]]) {
          both([P(a, yTop, oIn), P(a, yLow, oFar), P(a, yLow - vd, oFar)], [[u0, v0 + (v1 - v0) * .02], [u1, v0 + (v1 - v0) * .02], [u1, v0 + (v1 - v0) * .03]], nrm);
        }
      };
      // T-4075: a shop on its stand-in's bays has its door in the bay the building's own door is in
      // (exterior.mjs bayKind: the middle of the template's bays counted from local x = -w/2; this
      // front's bays count from x = +w/2, so the same bay is the mirror of that index)
      const doorBay = doorBayOf(r, bays);
      // T-3947-fronts: a commission house's hoist column stands on the bay beside its door.
      const hoistBay = ground === 'commission' && storeys > 1 ? (bays >= 2 ? (doorBay + 1) % bays : 0) : -1;
      // An arch from x0 to x1 springing at ys with its crown at yc: the fill above the
      // arc up to `top` and an archivolt band along it, `o` out from the wall.
      const arch = (x0, x1, ys, yc, top, o, color, band = .16) => {
        const half = (x1 - x0) / 2, rise = yc - ys, cx = x0 + half;
        if (rise < .05 || half < .1) return;
        const R = (half * half + rise * rise) / (2 * rise), y0c = yc - R, phi = Math.asin(Math.min(1, half / R)), K = lite ? 8 : 12;
        const [u0, v0, u1, v1] = cellUv('iron'), q = [[u0, v1], [u1, v1], [u1, v0], [u0, v0]], lit = color.map(v => v * 1.06);
        const b = buf('parts'), ends = [b.corner(P(x0, top, o), OUT, q[3], color), b.corner(P(x1, top, o), OUT, q[2], color)];
        const fill = [], low = [], high = [];
        for (let k = 0; k <= K; k++) {
          const f = -phi + 2 * phi * k / K, sin = Math.sin(f), cos = Math.cos(f), u = u0 + (u1 - u0) * [0, .5, 1, .5][k % 4];
          fill.push(b.corner(P(cx + R * sin, y0c + R * cos, o), OUT, [u, v1], color));
          low.push(b.corner(P(cx + R * sin, y0c + R * cos, o + .03), OUT, [u, v1], lit));
          high.push(b.corner(P(cx + (R + band) * sin, y0c + (R + band) * cos, o + .03), OUT, [u, v0], lit));
        }
        for (let k = 0; k < K; k++) b.face(b.near, [ends[k < K / 2 ? 0 : 1], fill[k], fill[k + 1]], OUT);
        for (let k = 0; k < K; k += 2) b.face(b.far, [ends[k < K / 2 ? 0 : 1], fill[k], fill[k + 2]], OUT);
        b.strip(low, high, OUT);
        // The spandrel strip either side of the crown up to `top`.
        if (top > yc + band) buf('parts').poly([P(x0, yc + band, o), P(x1, yc + band, o), P(x1, top, o), P(x0, top, o)], q, OUT, color);
      };
      // T-4380. Carbutt 55 (Lake and Dearborn) and 139 (Washington) show supports grouped
      // over the pier lines, sometimes with small dark attic lights between.
      // This is a family resemblance for generic masonry shops. Keep pictured
      // buildings, explicit cornices, lettered friezes and the phone's outer
      // ring unchanged. The paired supports pay for the detail at street level.
      const heavy = st.cornice === 'heavy' || st.cornice === 'parapet';
      const count = Math.max(2, Math.round(w / (heavy ? .95 : .72) / (thin ? 2 : 1)));
      const iron = hash(`${r.id}:iron`);
      // At most 22 triangles per bay (8 brackets, 4 light, 4 pier trim,
      // 6 sill), less the sill at the door plus trim for the last half pier.
      const consoles = look && !thin && gf > 3.1 && storeys >= 2 && !t.half_storey
        && facade !== 'frame' && ground === 'piers'
        && !r.wall?.cornice && !st.mansard && !st.tower && !st.attic && !signOf('frieze')
        && (iron >>> 16) % 3 !== 0 && 22 * bays <= 8 * (count + 1);
      // T-4388. The low shops beside the Sherman House (Carbutt 52) and
      // the Post Office (68) have plain heads, light casings and dark bases.
      // For frame stores, spend the iron cornice's triangles on the joinery.
      const timber = look && kind === 'frame_shop' && facade === 'frame' && ground === 'piers'
        && storeys >= 2 && bays === 3 && gf > 3.1 && !r.wall?.cornice && !st.attic
        && !st.tower && !st.mansard && !st.pair && !signOf('frieze');
      // Four post feet + two boarded bases + bed mould + soffit <= 18 triangles.
      // Two sills, small panes, corner boards and entry cap add at most 32.
      const joinery = timber && !thin && count >= 6;
      const paint = timber && ((h0 >>> 13) % 3 ? [.97, .93, .83] : trimColor);
      const baseCoat = timber && trimColor.map(v => v * .35);
      // Rotate the boards cell so the seams run up. Narrow edge strips
      // mark the corners of the posts, wider boards the two stall risers.
      const upright = timber && ((a0, a1, y0, y1, o, color, v0, v1) => {
        const [u, v, U, V] = cellUv('boards', v0, v1);
        buf('parts').poly([P(a0, y0, o), P(a1, y0, o), P(a1, y1, o), P(a0, y1, o)],
          [[u, v], [u, V], [U, V], [U, v]], OUT, color);
      });
      if (ground === 'house') {
        // Crosby's west neighbour: no shop, a ground storey of windows and an arched door over an areaway.
        const centres = Array.from({ length: bays }, (_, k) => (k + .5) * bw);
        openings(centres, Math.min(bw * .45, 1.1), 0, gf, .9, gf - 1.6, O, 'round', doorBay, Math.min(1.2, bw * .7), Math.min(3, gf - .5));
        box('trim', 0, w, gf - .14, gf, O, O + .1, trimColor, 'ftb');
        balcony(0, w, 0, O + 1.14, [.2, .2, .2]);
      } else {
        // The storefront: cast-iron piers, plate glass on a panelled bulkhead,
        // a door in every shop, the lintel and a lettered signboard over it.
        // The pale foot and cap interrupt the darker upright. Both finishes
        // stay within the pier width, under the sign on either side of a door.
        const shaft = consoles ? trimColor.map(v => v * .48) : trimColor;
        for (let k = 0; k <= bays; k++) {
          const a = k * bw, x0 = Math.max(0, a - .17), x1 = Math.min(w, a + .17);
          if (timber) {
            // Square posts instead of fluted iron. A single painted board on
            // the face, with a dark foot below the pier signs at .55 m.
            box('boards', x0, x1, 0, gf - .7, 0, O + .06, trimColor, 'lr');
            part('boards', x0, x1, 0, .48, O + .06, baseCoat, cellUv('boards', 0, .18));
            upright(x0, x1, .48, gf - .7, O + .06, paint, .17, .265);
          } else box('iron', x0, x1, 0, gf - .7, 0, O + .06, shaft, consoles ? 'lr' : 'flr');
          if (consoles) {
            part('trim', x0, x1, 0, .43, O + .06, trimColor);
            part('iron', x0, x1, .43, gf - .96, O + .06, shaft);
            part('cornice', x0, x1, gf - .96, gf - .7, O + .06, trimColor);
          }
        }
        // An arcade (the Lake and Clark Street views): each bay's glass rises into a
        // segmental iron arch under the lintel, the door's bay too, clear of its transom.
        const archRise = ground === 'arcade' ? Math.max(0, Math.min(bw * .3, .75, gf - .7 - Math.min(3.05, gf - .8) - .12)) : 0;
        const glassTop = gf - .7;
        for (let k = 0; k < bays; k++) {
          const a0 = k * bw + .17, a1 = (k + 1) * bw - .17;
          if (k === doorBay) {
            // the door the building is entered by, as wide as its own (shopDims doorHalf), between the piers
            const cx = (k + .5) * bw, dh = doorWidthOf(doorHalf, bw);
            part('shop_door', cx - dh, cx + dh, 0, Math.min(3.05, gf - .8), .06);
            // T-4776/4782/4783. The kit's paired doors share one meeting stile.
            // A worn threshold and one bent brass pull, only on the nearest
            // cells. Both feet of the pull turn back to the active leaf.
            if (!thin && dh > .36) {
              const b = buf('parts'), [u, v, U, V] = cellUv('trim');
              const q = [[u, V], [U, V], [U, v], [u, v]];
              const sweep = (x, X, bottom, top, normal, paint) => {
                b.poly([P(x, ...bottom), P(X, ...bottom), P(X, ...top), P(x, ...top)], q, normal, paint, null, b.near);
              };
              const sill = [.64, .53, .36];
              sweep(cx - dh, cx + dh, [0, .165], [.046, .16], OUT, sill);
              sweep(cx - dh, cx + dh, [.046, .16], [.056, .06], UP, sill);
              const x = cx + .061 * dh, brass = [1.05, .68, .28];
              // Narrow backing plate and the two side faces of the grip.
              sweep(x - .023, x + .023, [.915, .062], [1.255, .062], OUT, [.23, .14, .075]);
              for (const side of [-1, 1]) {
                const a = x + side * .015;
                b.poly([P(a, .969, .113), P(a, .975, .125), P(a, 1.195, .125), P(a, 1.201, .113)],
                  q, side < 0 ? neg(RIGHT) : RIGHT, [.61, .39, .17], null, b.near);
              }
              sweep(x - .015, x + .015, [.94, .06], [.975, .125], neg(UP), brass);
              sweep(x - .015, x + .015, [.975, .125], [1.195, .125], OUT, brass);
              sweep(x - .015, x + .015, [1.195, .125], [1.23, .06], UP, brass);
            }
            part('dark', cx - dh, cx + dh, Math.min(3.05, gf - .8), glassTop, .06);
            if (joinery) box('cornice', a0, a1, glassTop - .095, glassTop, .06, O + .04, paint, 'fb');
            if (cx - dh - a0 > .3) part('shop_glass', a0, cx - dh, 0, glassTop, .06);
            if (a1 - cx - dh > .3) part('shop_glass', cx + dh, a1, 0, glassTop, .06);
          } else if (ground === 'commission' && (k - doorBay) % 2 !== 0) {
            // T-3947-fronts: a commission house's wide loading doors at the walk, a light over them.
            plankDoor(a0, a1, 0, Math.min(3.2, glassTop - .5), .06);
            part('shop_glass', a0, a1, Math.min(3.2, glassTop - .5), glassTop, .06);
          } else {
            part('shop_glass', a0, a1, 0, glassTop, .06);
            // The display sill projects at the top of the panelled bulkhead
            // (parts atlas, row 202 of 256), stopping at the flanking piers.
            const lip = glassTop * (1 - 202 / 256);
            if (consoles) box('trim', a0, a1, lip - .09, lip, .06, O + .045, trimColor, 'ftb');
            if (timber) {
              // Turn the boarding upright below the display. The panes keep
              // their own glass and goods, and any gold lettering at .072.
              upright(a0, a1, 0, lip, .12, baseCoat, 0, .625);
              if (joinery) {
                box('cornice', a0, a1, lip - .055, lip + .045, .06, O + .045, paint, 'ftb');
                const bar = cellUv('boards', .19, .245);
                // A meeting rail below the lettering. Some glaziers split
                // each of the atlas's two large lights once more.
                if (h0 % 7 < 3) for (const t of [.25, .75]) {
                  const x = a0 + t * (a1 - a0);
                  part('boards', x - .021, x + .021, lip, glassTop, .066, paint, bar);
                }
                part('boards', a0, a1, 1.52, 1.575, .069, paint, bar);
              }
            }
          }
          if (archRise > .1) arch(a0, a1, glassTop - archRise, glassTop - .02, glassTop, .1, trimColor);
        }
        box('cornice', 0, w, gf - .7, gf, 0, O + .12, trimColor, 'fb');
      }
      const boards = fronts.boards ?? [];
      let fasciaClear = 0;
      if (ground === 'house') { /* a house front carries no shop board */ }
      else if (plan) {
        const fascia = signOf('fascia'), fw = Math.min(w - .4, fascia?.wM ?? 0);
        // T-3843: a board as deep as its plan (the light tier's stops run deeper), hung from the lintel.
        // Kevin 2026-12-10 ("that sign does not make much sense", S. D. Haskell & Co., 23 and 25
        // Randolph): a shop of one storey has its storefront's head at the eave, where the main
        // cornice's brackets and crown stand out over the board; there the board hangs in the frieze
        // under the crown and the brackets keep to its ends (fasciaClear, below), as a lettered frieze's do.
        const top = Math.min(gf - .05, h - .14);
        sign(fascia, w / 2 - fw / 2, w / 2 + fw / 2, top - (fascia?.hM ?? .61), top, O + .135);
        if (fascia && top > h - (st.cornice === 'heavy' || st.cornice === 'parapet' ? .9 : .62)) fasciaClear = fw / 2 + .12;
        // Gilt letters on the glass of the first shop bay that is not the door's.
        const glass = signOf('glass');
        if (glass) {
          const k = doorBay === 0 ? 1 : 0, gw = Math.min(glass.wM, bw - .5), cx = (k + .5) * bw;
          sign(glass, cx - gw / 2, cx + gw / 2, 1.85, 1.85 + glass.hM * gw / glass.wM, .072);
        }
        // Narrow boards on the iron piers either side of the door.
        const pier = signOf('pier');
        if (pier) for (const kk of [doorBay, doorBay + 1]) {
          const a = kk * bw;
          if (a < .3 || a > w - .3) continue;
          sign(pier, a - .14, a + .14, .55, .55 + pier.hM, O + .075);
        }
      } else if (boards.length) {
        const b = boards[h0 % boards.length], sw = Math.min(w - .6, 5.4), top = Math.min(gf - .05, h - .14);
        part('board', w / 2 - sw / 2, w / 2 + sw / 2, top - .61, top, O + .13, WHITE, b);
        if (top > h - (st.cornice === 'heavy' || st.cornice === 'parapet' ? .9 : .62)) fasciaClear = sw / 2 + .12;
      }
      if (awning && ground !== 'house' && ground !== 'porch') {
        // A canvas awning let down over the walk (awningForm): plain duck mostly, as the photograph
        // shows them, now and then striped ticking, its stripes running down the slope.
        // Kevin, 2026-12-07: "the awning do not often appear as wide as what you have": as in the
        // photograph each shop lets down its own over its own bays (two, mostly), with the piers
        // bare between, and a shop here and there keeps its awning rolled up.
        const kerbM = kerb?.(r.e - s * d / 2, r.n + c * d / 2, -s, c), runs = [];
        for (let k = 0; k < bays; k += 2) runs.push([k, Math.min(bays, k + 2)]);
        const down = runs.map((_, k) => ((h0 >>> (12 + 3 * k % 18)) & 7) !== 0);
        if (!down.some(Boolean)) down[runs.findIndex(([k0, k1]) => doorBay >= k0 && doorBay < k1)] = true;
        const valance = signOf('valance'), fasciaM = signOf('fascia')?.hM;
        let lettered = false, framed = false;
        const frameBoard = signOf('frame');
        runs.forEach(([k0, k1], k) => {
          const tone = hash(`${r.id}:awning:${k}`), f = awningForm(gf, tone, kerbM, fasciaM), oIn = O + .13, oFar = O + f.out;
          const a0 = Math.max(.1, k0 * bw + (k0 ? .3 : 0)), a1 = Math.min(w - .1, k1 * bw - (k1 < bays ? .3 : 0));
          if (!down[k]) {
            // T-4144 (Kevin: "some rolled up"): the canvas rolled tight on its roller under the
            // storefront's head, its two iron arms folded up against the wall beside it.
            const striped = ((tone >>> 4) & 3) === 0, col = AWNING_TINT[(tone >>> 5) % AWNING_TINT.length].map(v => v * .92);
            const uv = cellUv('awning', striped ? 0 : .5, striped ? .5 : 1), b = buf('parts'), q = [[uv[0], uv[3]], [uv[2], uv[3]], [uv[2], uv[1]], [uv[0], uv[1]]];
            const y0 = f.top - .24, y1 = f.top - .02, o0 = oIn - .02, o1 = oIn + .2;
            // The 1871 smooth sweep, second round: the roll is lit as a roll. Each corner's normal
            // points out from the roller's axis, so its three flat faces shade as one round. No
            // triangle more, so the phones' tier has it too.
            const turn = (y, o) => { const dy = y - (y0 + y1) / 2, dOut = o - (o0 + o1) / 2, l = Math.hypot(dy, dOut) || 1; return [OUT[0] * dOut / l, dy / l, OUT[2] * dOut / l]; };
            const lowOut = turn(y0, o1), highOut = turn(y1, o1 - .04), highIn = turn(y1, o0), lowIn = turn(y0, o0);
            b.poly([P(a0, y0, o1), P(a1, y0, o1), P(a1, y1, o1 - .04), P(a0, y1, o1 - .04)], q, OUT, col, [lowOut, lowOut, highOut, highOut], b.far);
            b.poly([P(a0, y1, o1 - .04), P(a1, y1, o1 - .04), P(a1, y1, o0), P(a0, y1, o0)], q, UP, col.map(v => v * 1.04), [highOut, highOut, highIn, highIn], b.far);
            // (its underside and folded arms not on the light tier, which keeps to its triangles)
            if (!lite) b.poly([P(a0, y0, o0), P(a1, y0, o0), P(a1, y0, o1), P(a0, y0, o1)], q, [0, -1, 0], col.map(v => v * .7), [lowIn, lowIn, lowOut, lowOut], b.far);
            if (!lite) for (const a of [a0 + .06, a1 - .06]) box('iron', a - .02, a + .02, y0 - .9, y0, O, O + .05, [.2, .2, .2], 'f');
            // near the eye it is a round roll on the same roller, its two ends closed
            {
              const S = lite ? 8 : 14, yc = (y0 + y1) / 2, oc = (o0 + o1) / 2, rad = .11, ring = [[], []], normals = [];
              for (let k = 0; k <= S; k++) {
                const f = 2 * Math.PI * k / S, n = [OUT[0] * Math.cos(f), Math.sin(f), OUT[2] * Math.cos(f)], u = uv[0] + (uv[2] - uv[0]) * k / S;
                normals.push(n);
                [a0, a1].forEach((a, j) => ring[j].push(b.corner(P(a, yc + rad * n[1], oc + rad * Math.cos(f)), n, [u, uv[j ? 3 : 1]], col)));
              }
              for (let k = 0; k < S; k++) b.face(b.near, [ring[0][k], ring[0][k + 1], ring[1][k + 1], ring[1][k]], normals[k].map((v, i) => v + normals[k + 1][i]));
              for (const [a, n] of [[a0, neg(RIGHT)], [a1, RIGHT]]) {
                b.face(b.near, Array.from({ length: S }, (_, k) => b.corner(P(a, yc + rad * Math.sin(2 * Math.PI * k / S), oc + rad * Math.cos(2 * Math.PI * k / S)), n, [uv[0], uv[1]], col.map(v => v * .8))), n);
              }
            }
            census.rolled++;
            return;
          }
          // T-4144: the duck sags between its frame's head and front rail, most on a deep awning
          shade(a0, a1, f.top, f.low, oIn, oFar, f.valance, lite ? 0 : f.tooth, bw, tone, lite ? 0 : .05 + .05 * ((tone >>> 9) & 3) / 3);
          // the shop's name on the valance of the awning over its door
          if (valance && !lettered && doorBay >= k0 && doorBay < k1) {
            const vw = Math.min(a1 - a0 - .3, valance.wM), cx = (a0 + a1) / 2;
            if (vw > .8) { sign(valance, cx - vw / 2, cx + vw / 2, f.low - .27, f.low - .06, oFar + .012); lettered = true; }
          }
          // T-4144 (ICHi-050225: "boards on the walk and on the awning frames"): a lettered board
          // stood on the front rail of the shop's first awning, its back the plain boards.
          if (frameBoard && !framed) {
            const fh = Math.min(.46, frameBoard.hM), fw = Math.min(a1 - a0 - .2, frameBoard.wM * fh / frameBoard.hM), cx = (a0 + a1) / 2;
            if (fw > .8) {
              const y0 = f.low + .02, y1 = y0 + fh, o = oFar - .02;
              sign(frameBoard, cx - fw / 2, cx + fw / 2, y0, y1, o + .012);
              const uv = cellUv('boards'), q = [[uv[0], uv[3]], [uv[2], uv[3]], [uv[2], uv[1]], [uv[0], uv[1]]];
              buf('parts').poly([P(cx - fw / 2, y0, o), P(cx + fw / 2, y0, o), P(cx + fw / 2, y1, o), P(cx - fw / 2, y1, o)], q, neg(OUT), PLANK);
              for (const a of [cx - fw / 2 + .1, cx + fw / 2 - .1]) box('iron', a - .015, a + .015, f.low - .02, y0 + .05, o - .03, o, [.2, .2, .2], 'f');
              framed = true; census.frameBoards++;
            }
          }
        });
      }
      // T-4144 (ICHi-050225's boards on the walk): a lettered A-board stood on the walk against a pier
      // beside the door, its two leaves on a hinge at the top.
      const walkBoard = ground !== 'house' && ground !== 'porch' ? signOf('walk') : null;
      if (walkBoard) {
        const bh = .86, bwk = Math.min(.62, bh * walkBoard.wM / walkBoard.hM), foot = .24, oc = O + .55;
        const side = (h0 >>> 21) & 1 ? 1 : -1, pier = (doorBay + (side > 0 ? 1 : 0)) * bw;
        const ac = Math.min(w - bwk / 2 - .2, Math.max(bwk / 2 + .2, pier + side * (bwk / 2 + .3)));
        const a0 = ac - bwk / 2, a1 = ac + bwk / 2, L = Math.hypot(bh, foot);
        const nFront = [OUT[0] * bh / L, foot / L, OUT[2] * bh / L], nBack = [-OUT[0] * bh / L, foot / L, -OUT[2] * bh / L];
        const [u0, vt, u1, vb] = walkBoard.uv, bk = buf(`sign${walkBoard.page}`);
        markSign(walkBoard, () => bk.poly([P(a0, 0, oc + foot), P(a1, 0, oc + foot), P(a1, bh, oc), P(a0, bh, oc)], [[u0, vb], [u1, vb], [u1, vt], [u0, vt]], nFront, WHITE));
        const uv = cellUv('boards'), q = [[uv[0], uv[3]], [uv[2], uv[3]], [uv[2], uv[1]], [uv[0], uv[1]]];
        buf('parts').poly([P(a0, 0, oc - foot), P(a1, 0, oc - foot), P(a1, bh, oc), P(a0, bh, oc)], q, nBack, PLANK);
        census.walkBoards++;
      }
      if (ground === 'porch') {
        // McVicker's: an iron colonnade over the walk carrying a railed balcony at the first floor.
        const oc = O + 2.3, yd = gf - .05;
        box('iron', 0, w, yd - .3, yd, O, oc + .12, trimColor, 'ftblr');
        for (let k = 0; k <= bays; k++) {
          const a = Math.min(w - .12, Math.max(.12, k * bw));
          box('iron', a - .1, a + .1, 0, yd - .3, oc - .1, oc + .1, trimColor, 'flr');
          box('iron', a - .16, a + .16, yd - .48, yd - .3, oc - .16, oc + .16, trimColor, 'fblr');
        }
        balcony(0, w, yd, oc + .1, trimColor);
      }
      // Upper storeys: windows on the bays, hoods by material, string courses.
      const sh = storeys > 1 ? (h - gf - .62) / (storeys - 1) : 0;
      const style = st.heads ?? (facade === 'stone' ? 'round' : facade === 'frame' ? 'flat' : 'segmental');
      const bayCentres = Array.from({ length: bays }, (_, k) => (k + .5) * bw);
      const centres = st.pair ? bayCentres.flatMap(c => [c - bw * .19, c + bw * .19]) : bayCentres;
      const ww = (st.pair ? Math.min(bw * .27, .78) : Math.min(bw * .5, 1.2)) * (look?.ww ?? 1);
      // About one shop front in three hangs awnings over its first floor's windows too (not a named
      // building's, which keeps its own pictured front, nor one with a balcony, a hoist or an attic there).
      const windowAwnings = storeys > 1 && !st.building && !st.balcony && ground !== 'porch' && ground !== 'house'
        && hoistBay < 0 && !(storeys === 2 && st.attic) && ((h0 >>> 9) % 10) < 3;
      for (let k = 1; k < storeys; k++) {
        const y0 = gf + (k - 1) * sh, y1 = k === storeys - 1 ? h : y0 + sh;
        const top = k === storeys - 1;
        if (top && st.attic) {
          // An arcade of small round-headed attic lights under the cornice.
          const ac = bayCentres.flatMap(c => [c - bw * .25, c, c + bw * .25]), aw = Math.min(bw * .15, .42);
          openings(ac, aw, y0, y1, y0 + sh * .22, Math.max(.6, sh * .3), O, 'round');
        } else {
          let kStyle = top && st.top ? 'round' : style;
          // T-3947-fronts (the owner, 2026-12-01: every floor alike): a generic front's storeys
          // differ as Carbutt's Lake Street rows do: a corniced hood on the first floor's
          // segmental windows, round and segmental heads alternating on a stone front, and
          // windows a little shorter at every storey up. A named building keeps its own.
          let wk = 1;
          if (!st.building) {
            if (k === 1 && style === 'segmental' && storeys > 2 && ((h0 >>> 3) & 3)) kStyle = 'hood';
            else if (k > 1 && !top && style === 'round' && ((h0 >>> 5) & 1) && k % 2 === 0) kStyle = 'segmental';
            wk = Math.max(.72, 1 - .07 * (k - 1));
          }
          const wh = (sh * .5 - (kStyle === 'round' ? ww * .25 : 0)) * wk;
          if (hoistBay >= 0) {
            // The hoist column: a loading door on every loft storey, one above another.
            const rest = centres.filter(c => Math.abs(c - (hoistBay + .5) * bw) > bw * .3);
            const all = [...rest, (hoistBay + .5) * bw].sort((a, b) => a - b);
            openings(all, ww, y0, y1, y0 + sh * .2, Math.max(.8, wh), O, kStyle, all.indexOf((hoistBay + .5) * bw), Math.min(1.5, bw * .62), Math.min(sh - .7, 2.4), 'hoist');
          } else {
            openings(centres, ww, y0, y1, y0 + sh * .2, Math.max(.8, wh), O, kStyle);
            // The first floor's windows under awnings of their own, as along Speed's Block in Kevin's
            // photograph (awningForm): each a short steep hood from over the window's head, its
            // valance a third of the way down the glass.
            if (k === 1 && windowAwnings) {
              const sill = y0 + sh * .2, head = sill + Math.max(.8, wh);
              const crown = head + (kStyle === 'round' ? ww / 2 : kStyle === 'segmental' ? ww * .2 : kStyle === 'hood' ? .34 : 0);
              const low = head - (head - sill) * .38;
              for (const cx of centres) shade(cx - ww / 2 - .1, cx + ww / 2 + .1, crown + .12, low, O + .14, O + .9, .16, 0, 8);
            }
          }
        }
        if (k > 1 && facade !== 'frame') box('trim', 0, w, y0 - .1, y0 + .08, O, O + .07, trimColor, 'ftb');
      }
      if (storeys === 1) wallQuad(0, w, gf, h, O);
      if (hoistBay >= 0) {
        // The hoist beam over the column, its block hanging from the end (the river cards).
        const a = (hoistBay + .5) * bw;
        box('boards', a - .12, a + .12, h - 1.05, h - .8, O, O + 1.25, PLANK, 'ftblr');
        box('dark', a - .08, a + .08, h - 1.45, h - 1.05, O + 1, O + 1.16, WHITE, 'ftblr');
      }
      if (st.balcony && storeys > 1 && ground !== 'porch') {
        // An iron balcony along the first upper storey, on the storefront's cornice.
        box('iron', .1, w - .1, gf - .02, gf + .1, O, O + .95, [.22, .22, .22], 'ftb');
        balcony(.1, w - .1, gf + .1, O + .9, [.2, .2, .2]);
      }
      const band = signOf('band'), upper = signOf('upper'), frieze = signOf('frieze'), hanging = signOf('hanging');
      // A board nailed to the wall stands in front of everything on it: proud of the string
      // courses (0.07), sills (0.06) and hoods (0.12) it crosses, on a dark edge of its own
      // thickness, so the trim never reads over the lettering (the owner, 2026-11-27).
      const wallBoard = (sg, a0, a1, y0, y1) => {
        box('trim', a0 - .03, a1 + .03, y0 - .03, y1 + .03, O, O + .15, [.16, .14, .12], 'ftblr');
        sign(sg, a0, a1, y0, y1, O + .155);
      };
      // A board on the wall between the storefront and the first upper windows.
      if (band && storeys > 1 && !st.balcony && ground !== 'porch') {
        const bh = Math.min(band.hM, sh * .2 - .2), bw2 = band.wM * bh / band.hM;
        wallBoard(band, w / 2 - bw2 / 2, w / 2 + bw2 / 2, gf + .06, gf + .06 + bh);
      }
      // An upstairs office's board between the first and second upper storeys' windows.
      // It clears the first upper windows' arches and hoods and the next storey's sills.
      if (upper && storeys > 2 && hoistBay < 0) {
        const rise = style === 'round' ? ww / 2 : style === 'segmental' ? ww * .2 : style === 'hood' ? .34 : 0;
        const crown = gf + sh * .2 + Math.max(.8, sh * .5 - (style === 'round' ? ww * .25 : 0)) + rise;
        const y0 = crown + .4, uh = Math.min(upper.hM, gf + sh * 1.2 - .22 - y0), uw = upper.wM * uh / upper.hM;
        if (uh > .3) wallBoard(upper, w / 2 - uw / 2, w / 2 + uw / 2, y0, y0 + uh);
      }
      // Kevin 2026-12-07: a named block's name painted across the wall between the first and second
      // upper storeys (city-signs-1871.js matchBlocks), where an upstairs office's board would hang.
      const blockName = signOf('block');
      if (blockName && storeys > 2 && hoistBay < 0) {
        const rise = style === 'round' ? ww / 2 : style === 'segmental' ? ww * .2 : style === 'hood' ? .34 : 0;
        const crown = gf + sh * .2 + Math.max(.8, sh * .5 - (style === 'round' ? ww * .25 : 0)) + rise;
        const y0 = crown + .3, bh = Math.min(blockName.hM, gf + sh * 1.2 - .22 - y0), bw3 = blockName.wM * bh / blockName.hM;
        if (bh > .3) sign(blockName, w / 2 - bw3 / 2, w / 2 + bw3 / 2, y0, y0 + bh, O + .085);
      }
      // A board hung at right angles to the walk off an iron bracket, above the storefront.
      if (hanging && storeys > 1 && !st.balcony && ground !== 'porch') {
        const a = hanging.at ? w - .35 : .35, y0 = gf + .35, y1 = y0 + hanging.hM, o0 = O + .3, o1 = o0 + hanging.wM;
        const [u0, vt, u1, vb] = hanging.uv, b = buf(`sign${hanging.page}`);
        markSign(hanging,()=>{
          b.poly([P(a, y0, o1), P(a, y0, o0), P(a, y1, o0), P(a, y1, o1)], [[u0, vb], [u1, vb], [u1, vt], [u0, vt]], RIGHT, WHITE);
          b.poly([P(a, y0, o0), P(a, y0, o1), P(a, y1, o1), P(a, y1, o0)], [[u0, vb], [u1, vb], [u1, vt], [u0, vt]], neg(RIGHT), WHITE);
        });
        const iron = [.22, .22, .22], underside = y1 + .04;
        box('iron', a - .025, a + .025, underside, y1 + .1, O, o1 + .08, iron, 'ftblr');
        box('iron', a - .02, a + .02, y0 - .02, y1 + .06, O, O + .08, iron, 'flr');
        // T-4761/T-4763: reconstructed flat iron straps in the board's plane. Their
        // inset varies by shop (19–23% of width), clear of even a rounded end (15%).
        // Both faces use the iron batch, outside the lettering's pick range.
        const insetM = hanging.wM * (.19 + (h0 % 3) * .02);
        for (const o of [o0 + insetM, o1 - insetM]) {
          box('iron', a, a, y1, underside, o - .016, o + .016, iron, 'lr');
        }
      }
      // K10's bracketed cornice: frieze, brackets on a 0.72 m rhythm, crown. A lettered
      // frieze keeps its brackets to its ends. A heavy cornice (Booksellers' Row, the
      // marble front on Clark) is deeper, on larger brackets; a parapet cornice carries a
      // row of blocks (the St. James).
      const fz0 = heavy ? h - .9 : h - .62, bd = heavy ? .62 : .42, bwid = heavy ? .09 : .06;
      box('cornice', 0, w, fz0, h - .12, O, O + .04, trimColor, 'fb');
      const zw = Math.min(w - .6, frieze?.wM ?? 0);
      if (frieze) sign(frieze, w / 2 - zw / 2, w / 2 + zw / 2, h - .58, h - .16, O + .048);
      // T-3843: a front more than 60 m from its stop carries every other bracket on the light tier.
      if (timber) {
        // A plain bed mould below the projecting cap. Corner boards stop
        // at this frieze, outside the upper windows and their lintels.
        box('cornice', 0, w, h - .26, h - .12, O + .04, O + .19, paint, 'fb');
        if (joinery) for (const a of [0, w - .145]) {
          part('boards', a, a + .145, gf, fz0, O + .025, paint, cellUv('boards', .19, .245));
        }
      } else if (consoles) {
        // A tapered console bears on the frieze and meets the soffit. Its
        // two triangular cheeks and sloping face cost four triangles in all (`scroll`, past the near level).
        const y0 = fz0 + .014, y1 = h - .12, o0 = O + .04, o1 = O + bd;
        const underside = trimColor.map(v => v * .62), bracket = a => scroll(a, bwid, y0, y1, o0, o1, underside);
        for (let i = 0; i < bays; i++) {
          bracket(i * bw + .19);
          bracket((i + 1) * bw - .19);
          if (storeys >= 3 && (iron >>> 22) % 2) {
            const cx = (i + .5) * bw, half = Math.min(.52, bw * .19);
            part('trim', cx - half, cx + half, y0 + .055, y1 - .055, o0 + .015, trimColor);
            part('dark', cx - half + .065, cx + half - .065, y0 + .11, y1 - .11, o0 + .03);
          }
        }
      } else for (let k = 0; k <= count; k++) {
        const a = .15 + (w - .3) * k / count;
        if (frieze && Math.abs(a - w / 2) < zw / 2 + .12) continue;
        if (Math.abs(a - w / 2) < fasciaClear) continue;
        scroll(a, bwid, fz0 + .02, h - .12, O + .04, O + bd);
      }
      const crown = heavy ? .34 : .22, reach = heavy ? .85 : .62;
      box('cornice', -.04, w + .04, h - .12, h + crown, 0, O + reach, trimColor, 'ftb');
      // T-4180: a blocking course of the front's own wall over its cornice (frontLooks), with its coping:
      // the roofline steps from front to front along the block, no storey added
      if (look?.block > 0 && !st.mansard && !st.tower && st.cornice !== 'parapet') {
        const y0 = h + crown, y1 = y0 + look.block, o0 = O - .3, o1 = O + .08, uv = cellUv('trim');
        box('trim', -.02, w + .02, y0, y1, o0, o1, wallColor, 'flr');
        buf('parts').poly([P(w + .02, y0, o0), P(-.02, y0, o0), P(-.02, y1, o0), P(w + .02, y1, o0)],
          [[uv[0], uv[3]], [uv[2], uv[3]], [uv[2], uv[1]], [uv[0], uv[1]]], neg(OUT), wallColor);
        box('cornice', -.06, w + .06, y1, y1 + .12, o0 - .04, o1 + .07, trimColor, timber ? 'ftb' : 'ft');
        census.blockingCourses++;
      }
      if (st.cornice === 'parapet') {
        for (let a = .5; a < w - .3; a += 2.1) box('trim', a - .24, a + .24, h + crown, h + crown + .62, O - .2, O + .3, wallColor, 'ftlr');
      }
      if (st.mansard) mansard(h + crown, trimColor, bays, bw);
      if (st.tower) {
        // McVicker's belvedere: a storey over the middle of the front, its own cornice and flagstaff.
        // `tower` is [e, n, width]: the middle of the building's whole front, which may span rows.
        const [te, tn, tw] = Array.isArray(st.tower) ? st.tower : [r.e, r.n, Math.min(w * .4, 8)];
        const ac = w / 2 - (c * (te - r.e) + s * (tn - r.n));
        const a0 = ac - tw / 2, a1 = ac + tw / 2, y0 = h + crown, y1 = y0 + 4.2, of = O - .5, ob = -Math.min(8, d - 1);
        wallQuad(a0, a1, y0, y1, of);
        wallSide(a0, y0, y1, ob, of, neg(RIGHT)); wallSide(a1, y0, y1, of, ob, RIGHT);
        for (const cx of [ac - tw * .3, ac, ac + tw * .3]) {
          part('sash', cx - .38, cx + .38, y0 + 1, y0 + 2.9, of + .03);
          box('trim', cx - .55, cx + .55, y0 + 2.9, y0 + 3.15, of, of + .14, trimColor, 'ftb');
        }
        box('cornice', a0 - .3, a1 + .3, y1 - .1, y1 + .3, ob - .3, of + .5, trimColor, 'ftblr');
        box('iron', ac - .05, ac + .05, y1 + .3, y1 + 6.5, ob / 2 - .05, ob / 2 + .05, [.3, .28, .25], 'flr');
      }
      // T-3843: the side walls. Where a side stands open — on a corner, over a gap or an alley,
      // or above a lower neighbour — the kit's stand-in wall is faced with real brick. An open
      // side on a street or alley is finished as a second front, as the corner buildings in
      // Carbutt's Lake and Clark Street views are: the front's own wall, its windows storey by
      // storey, its string courses, the storefront's entablature returned round the corner and
      // the whole cornice carried down the side. A party wall a neighbour does not cover is
      // plain common brick, the cornice returned a short way onto it, as the views show the
      // taller fronts above their neighbours. What stands against each side is read from the
      // placements themselves (`coverAt`), never assumed.
      const sideRise = heavy ? .62 : .42, sideStep = thin ? Infinity : (heavy ? .95 : .72) * (lite ? 2 : 1);
      const sides = sideRuns(r, coverAt, O), wallAd = plan?.signs.some(sg => sg.kind === 'wall') ? partyWallAd(r, sides) : null;
      for (const { sx, open, runs, sidePoint } of sides) {
        if (open) census.cornerSides++; else census.partySides++;
        // The side's frame: a runs back from the front's wall plane, o out of the side.
        const A = [s, -c], N = [sx * c, sx * s];
        const [fe, fn] = sidePoint(sx * w / 2, -d / 2 - O);
        // An open side stands as far out of the stand-in as the front does, so its windows are
        // recessed as the front's are; a party wall is a facing just off the stand-in's.
        // T-4125 (the owner's recording, Wabash between Washington and Randolph, 2026-12-10:
        // "along the base of the building you can see the flicker"): the stand-in's plinth stands
        // PLINTH_OUT_M (kit metres) out of its walls, scaled with the placement's width, so on a
        // stand-in drawn at three quarters of its kit's width the 3 cm facing lay in the plinth's
        // own face and the two fought over the bottom 30 cm. Every facing now clears the plinth.
        const clear = PLINTH_OUT_M * (w / (Number(t.width_m) || w)) + PLINTH_CLEAR_M;
        const os = Math.max(open ? O : .03, clear);
        const L = d + O;
        const brick = [1, 1, 1];
        if (open) [wall, span, wallColor] = frontWall;
        else {
          facadeTint('brick', value(r.row, 'tone', 0), jitter, brick);
          const mb = match('brick');
          wall = 'brick'; span = fronts.materials.brick?.span_m ?? 4;
          wallColor = [brick[0] * mb[0], brick[1] * mb[1], brick[2] * mb[2]];
        }
        for (const run of runs) {
          if (run.y0 > h - .4) continue;
          const len = run.a1 - run.a0;
          useFrame(fe + A[0] * run.a0, fn + A[1] * run.a0, A, N, len);
          if (!(open && run.y0 === 0)) { wallQuad(0, len, run.y0, h, os); continue; }
          // A second front: windows on a ~3.2 m rhythm, clear of the corner and the run's end.
          const n = Math.max(1, Math.floor((len - 1.4) / 3.2));
          const pitch = (len - 1.4) / n, sideCentres = Array.from({ length: n }, (_, k) => .9 + (k + .5) * pitch);
          const sww = Math.min(1.05, pitch * .45);
          const gStyle = style === 'hood' ? 'flat' : style;
          // Recessed windows on the light tier's whole ring, and within SIDE_RECESS_M of a stop on
          // the others. T-4626 (the walkthrough audit, 2026-12-24: "corner buildings turn block-long
          // windowless walls to the side street, five storeys high"): past that the side was one
          // bare quad, so every corner between 100 m and the ring's edge stood blind to its side
          // street. Those sides now carry the same windows on the same rhythm, each a sash, a sill
          // and a lintel laid on the wall's face (three quads a window in place of a recessed
          // opening's twenty or more), and the string courses' faces: a corner's side wall is
          // lit by its windows from any street, at about 250 triangles a side.
          if (k.near > SIDE_RECESS_M) {
            wallQuad(0, len, 0, h, os);
            const flat = (cx, ys, wh) => {
              part('sash', cx - sww / 2, cx + sww / 2, ys, ys + wh, os + .012);
              box('trim', cx - sww / 2 - .08, cx + sww / 2 + .08, ys - .1, ys, os, os + .05, trimColor, 'f');
              box('trim', cx - sww / 2 - .1, cx + sww / 2 + .1, ys + wh, ys + wh + .2, os, os + .06, trimColor, 'f');
            };
            for (const cx of sideCentres) flat(cx, 1.05, Math.max(.9, gf - 2.1));
            for (let q = 1; q < storeys; q++) {
              const y0 = gf + (q - 1) * sh;
              for (const cx of sideCentres) flat(cx, y0 + sh * .2, Math.max(.8, sh * .5));
              if (q > 1) box('trim', 0, len, y0 - .1, y0 + .08, os, os + .05, trimColor, 'f');
            }
            census.flatSides++;
            continue;
          }
          openings(sideCentres, sww, 0, gf, 1.05, Math.max(.9, gf - 2.1 - (gStyle === 'round' ? sww / 2 : 0)), os, gStyle);
          for (let k = 1; k < storeys; k++) {
            const y0 = gf + (k - 1) * sh, y1 = k === storeys - 1 ? h : y0 + sh;
            const kStyle = k === storeys - 1 && (st.top || st.attic) ? 'round' : style;
            const wh = sh * .5 - (kStyle === 'round' ? sww * .25 : 0);
            openings(sideCentres, sww, y0, y1, y0 + sh * .2, Math.max(.8, wh), os, kStyle);
            if (k > 1) box('trim', 0, len, y0 - .1, y0 + .08, os, os + .07, trimColor, 'ftb');
          }
          if (storeys === 1) wallQuad(0, len, gf, h, os);
        }
        // T-3870: the advertisement painted on the bare party wall (city-signs-1871.js). The
        // far side's frame runs right to left as one faces the wall; the board is set in a frame
        // that reads left to right from outside, as the front's does.
        const ad = !open && wallAd?.sx === sx ? wallAd : null, adSign = ad ? signOf('wall') : null;
        if (adSign) {
          if (sx > 0) useFrame(fe + A[0] * L, fn + A[1] * L, [-A[0], -A[1]], N, L);
          else useFrame(fe, fn, A, N, L); // the runs above left the frame at the last run's start
          const ac = sx > 0 ? L - ad.ac : ad.ac;
          sign(adSign, ac - ad.wM / 2, ac + ad.wM / 2, ad.top - ad.hM, ad.top, os + .015);
          census.wallAds++;
          const at = P(ac, ad.top - ad.hM / 2, os);
          front.wallAd = [adSign.firm, +at[0].toFixed(1), +(-at[2]).toFixed(1), +at[1].toFixed(1), [+N[0].toFixed(2), +N[1].toFixed(2)]];
        }
        // Back to the front's line for what returns round the corner.
        useFrame(fe, fn, A, N, L);
        const back = Math.max(...runs.map(rn => rn.y0 > h - .4 ? -1 : rn.a1));
        if (open) {
          if (ground !== 'house') box('cornice', -.12, Math.min(L, 2.6), gf - .7, gf, 0, os + .12, trimColor, 'fblr');
          box('cornice', 0, back, fz0, h - .12, os, os + .04, trimColor, 'f');
          if (timber && back > .6) {
            // Return the plain bed mould along an exposed clapboard flank.
            box('cornice', -.19, back, h - .26, h - .12, 0, os + .19, paint, 'flb');
          } else for (let a = .4; a < back - .2; a += sideStep) scroll(a, bwid, fz0 + .02, h - .12, os + .04, os + sideRise);
          box('cornice', -reach, back, h - .12, h + crown, 0, reach, trimColor, 'ftblr');
        } else {
          // The cornice's return onto a party wall, and a stone coping along the wall's top.
          box('cornice', -reach, .6, h - .12, h + crown, 0, reach, trimColor, 'ftblr');
          if (back > .8) box('trim', .6, back, h - .06, h + .14, -.05, os + .12, trimColor, 'ftr');
          // The flues ran up the party walls: a stack on the wall's head (L-1871-side-walls-3843).
          if (back > 7) {
            const ac = back * .62, chimney = wallColor.map(v => v * .82);
            box('trim', ac - .38, ac + .38, h + .14, h + crown + 1.25, -.5, os + .06, chimney, 'ftlr');
            box('trim', ac - .45, ac + .45, h + crown + 1.25, h + crown + 1.4, -.57, os + .13, trimColor, 'ftblr');
          }
        }
        frontFrame();
        [wall, span, wallColor] = frontWall;
        // The corner itself, between the front's wall plane and the side's.
        if (open) wallQuad(sx > 0 ? -O : w, sx > 0 ? 0 : w + O, 0, h, O);
      }
    } else {
      census.houses++;
      // Follow the scaled landing, porch and first-storey band of the actual
      // kit variant (city_context_emit.py entrance/storey_levels). See HOMES.md.
      const avenue = avenueOf(r, value);
      const sx = w / (t.width_m || w), sy = h / (t.eave_m || h), sz = d / (t.depth_m || d);
      const floor = HOUSE_FLOOR[kind] * sy;
      const storeys = Math.max(1, t.storeys ?? 1);
      const bays = Math.max(1, t.front_bays ?? 3), bw = w / bays;
      const extra = t.material === 'brick' || t.material === 'stone' ? .08 : 0;
      // Clear the stand-in's projecting attic sill (.12 kit metres), or
      // it draws a second sill and cap above and below the inset sash.
      const O = t.gable_window ? .12 * sz + .015 : .1;
      const sh = (h - floor) / (storeys + extra);
      // T-3984: the avenue's stone and painted terraces wear corniced hoods on consoles over
      // their windows, its villas round heads (Carbutt nos. 175 and 176).
      const style = avenue && facade !== 'frame' && kind !== 'villa_hip' && facade !== 'brick' ? 'hood'
        : facade === 'stone' ? 'round' : facade === 'frame' ? 'flat' : 'segmental';
      const centres = Array.from({ length: bays }, (_, k) => (k + .5) * bw);
      // As in exterior.mjs bayKind, counting from local -x. On a four-bay
      // villa the door is off centre. Extend the kit's central landing up
      // to the jamb, keeping the approach on the axis of the actual steps.
      const doorAt = bays - 1 - Math.floor(bays / 2);
      const ww = Math.min(bw * .42, 1);
      const seed = hash(String(r.id));
      const porch = PORCH.has(kind);
      const paint = trimColor.map(v => Math.min(1.16, v * 1.18));
      // Newberry no. 95, the house beside First Presbyterian. Open blinds
      // stay wholly on the wall beyond each jamb, including on narrow lots.
      const blinds = porch ? (fronts.blindOverrides?.get(r.id) ?? houseBlindRows(r.id, storeys, seed)) : 0;
      const blind = [[.08, .15, .12], [.15, .11, .08], [.08, .1, .1]][(seed >>> 7) % 3];
      const leaf = ww / 2;
      // The dressed stone above the plinth continues across the front.
      part('trim', 0, w, .3 * sy, floor, O, trimColor);
      if (bays % 2 === 0) {
        box('trim', centres[doorAt] - .85 * sx, w / 2 - 1.05 * sx, 0, floor, 0, 1.1 * sz, WHITE, 'ftl');
      }
      for (let k = 0; k < storeys; k++) {
        const y0 = k === 0 ? floor : floor + (k + extra) * sh, y1 = floor + (k + 1 + extra) * sh;
        const ys = y0 + .75;
        const head = style === 'round' ? ww / 2 : style === 'segmental' ? ww * .2 : 0;
        const wh = Math.max(.9, Math.min(y1 - ys - .5 - head, 1.9));
        if (k === 0) {
          // The door stands at the floor, over the kit's own steps or porch.
          const doorH = Math.min(2.4, y1 - floor - .35, porch ? 2.5 * sy - .21 : Infinity);
          openings(centres, ww, floor, y1, ys, wh, O, style, doorAt, Math.min(1.1 * sx, bw - .3 * sx), doorH);
        } else openings(centres, ww, y0, y1, ys, wh, O, style);

        if (k >= storeys - blinds && bw > 2 * ww + .22) {
          for (const [i, cx] of centres.entries()) {
            if (k === 0 && i === doorAt) continue;
            for (const a of [cx - ww - .055, cx + leaf + .055]) {
              box('boards', a, a + leaf, ys + .01, ys + wh - .01, O, O + .052, blind, lite ? 'f' : 'flr');
              if (!lite) {
                const mid = ys + wh / 2;
                box('dark', a, a + leaf, mid - .04, mid + .04, O + .052, O + .068, WHITE, 'f');
              }
            }
          }
        }
        // Carbutt no. 133. A narrow railed balcony on a single upper
        // bay of some larger houses. Keep it well above the door head.
        if (k === 1 && avenue && !porch && (kind === 'villa_hip' || seed % 4 === 0) && bw > 2) {
          const cx = centres[doorAt], a = cx - .85, b = cx + .85;
          const top = ys - .12, edge = O + .67, iron = [.09, .095, .09];
          box('cornice', a, b, top - .15, top, O, edge, trimColor);
          const left = a + .05, right = b - .05, gaps = lite ? 5 : 9;
          for (let i = 0; i <= gaps; i++) {
            const x = left + i * (right - left) / gaps;
            box('iron', x - .016, x + .016, top, top + .92, edge - .06, edge - .02, iron, lite ? 'f' : 'flr');
          }
          for (const h of [.13, .92]) box('iron', a, b, top + h, top + h + .05, edge - .065, edge, iron, 'ftb');
          for (const x of [left, right]) {
            box('iron', x - .025, x + .025, top + .92, top + .97, O, edge - .065, iron, 'tblr');
            box('trim', x - .05, x + .05, top - .46, top - .15, O, edge - .13, trimColor, 'fblr');
          }
        }
      }
      // The light spandrels of the Ogden house veranda, simplified to
      // two cut knees. Leave a clear path between the posts on tight lots.
      if (porch) {
        const stock = Math.min((t.width_m || w) * .62, 5.2), post = (stock / 2 - .2) * sx;
        const cap = floor + 2.5 * sy, face = 1.78 * sz;
        const uv = cellUv('boards');
        const q = [[uv[0], uv[3]], [uv[2], uv[3]], [uv[2], uv[1]], [uv[0], uv[1]]];
        const half = (stock / 2 + .18) * sx;
        box('trim', w / 2 - half, w / 2 + half, cap - .04 * sy, cap + .09 * sy, 2.04 * sz, 2.11 * sz, paint, 'ftblr');
        for (const side of [-1, 1]) {
          const cx = w / 2 + side * post, a = cx - side * .08 * sx;
          if (!lite) box('trim', cx - .12 * sx, cx + .12 * sx, floor, floor + .31 * sy, 1.58 * sz, face + .04, paint, 'ftlr');
          box('cornice', cx - .15 * sx, cx + .15 * sx, cap - .14, cap, 1.57 * sz, face + .04, paint, 'fblr');
          const reach = Math.min(.7 * sx, post - .08 * sx - .82);
          if (reach > .25 && (seed & 3)) {
            const point = (x, y) => P(a - side * x * reach, cap - y * sy, face - .02);
            const elbow = point(.22, .26);
            buf('parts').poly([point(0, 0), point(1, 0), point(1, .12), elbow], q, OUT, paint);
            buf('parts').poly([point(0, 0), elbow, point(0, .64)], q, OUT, paint);
          }
        }
      }
      // Close the returns of the facing to the kit wall at each corner.
      const rise = t.roof === 'gable' && t.rise_m ? t.rise_m * sy : 0;
      const over = .34 * sx, run = w / 2 + over, end = h + rise * over / run;
      wallSide(0, .3 * sy, end, 0, O, neg(RIGHT));
      wallSide(w, .3 * sy, end, 0, O, RIGHT);
      // The verge board runs on the slope of the overhanging roof, whose
      // pitch is shallower than a triangle spanning only the wall width.
      if (rise) {
        const verge = .34 * sz, peak = h + rise;
        const tri = [[0, end], [w, end], [w / 2, peak]];
        wallQuad(0, w, h, end, O);
        const uv = cellUv('trim'), q = [[uv[0], uv[3]], [uv[2], uv[3]], [uv[2], uv[1]], [uv[0], uv[1]]];
        for (const a of [-over, w + over]) {
          const p = w / 2, lip = verge + .04, pitch = (a < p ? 1 : -1) * rise / run;
          const normal = RIGHT.map((v, i) => (v * pitch - UP[i]) / Math.hypot(1, pitch));
          const toe = P(a, h - .16, lip), ridge = P(p, peak - .16, lip);
          buf('parts').poly([toe, ridge, P(p, peak, lip), P(a, h, lip)], q, OUT, paint);
          buf('parts').poly([toe, ridge, P(p, peak - .16, verge - .055), P(a, h - .16, verge - .055)], q, normal, paint);
        }
        const piece = (pts) => buf(wall).poly(pts.map(([a, y]) => P(a, y, O)), pts.map(([a, y]) => [a / span, -y / span]), OUT, wallColor);
        if (!t.gable_window) piece(tri);
        else {
          // T-4102: a cottage of one and a half storeys lights its half storey by a window in
          // the front gable: the glass of the stand-in's gable window (interiors/lib/exterior.mjs
          // gableWindows and its GLASS, scaled with the house), with the gable's wall round it.
          const fh = 2.05 - .35;
          const a0 = w / 2 - .65 * sx * (.71 - .29), a1 = w / 2 + .65 * sx * (.71 - .29);
          const ys = h + (2.05 - fh * .78) * sy, yt = h + (2.05 - fh * .2) * sy;
          const g = (a) => peak - rise * Math.abs(a - w / 2) / run;
          piece([[0, end], [a0, end], [a0, g(a0)]]);
          piece([[a1, end], [w, end], [a1, g(a1)]]);
          piece([[a0, end], [a1, end], [a1, ys], [a0, ys]]);
          piece([[a0, yt], [a1, yt], [a1, g(a1)], [w / 2, h + rise], [a0, g(a0)]]);
          const inner = .03 * sz + .015;
          wallSide(a0, ys, yt, inner, O, RIGHT);
          wallSide(a1, ys, yt, inner, O, neg(RIGHT));
          part('sash', a0, a1, ys, yt, inner);
          box('trim', a0 - .08, a1 + .08, ys - .1, ys, O, O + .06, trimColor, 'ftb');
          box('trim', a0 - .08, a1 + .08, yt, yt + .1, O, O + .06, trimColor, 'ftb');
        }
      }
      const risers = Math.max(2, Math.round(HOUSE_FLOOR[kind] / .17));
      const stepFoot = ((porch ? 1.9 : 1.1) + .3 * (risers - 1)) * sz;
      // The front yard's fence, with a gate on the steps' line (1835 dooryard
      // pickets, gates.js leaf), and the path from the gate to the steps.
      const yard = localHouses ? 0 : +value(r.row, 'yard_m', 0);
      if (yard >= 2 && value(r.row, 'fence', null) === 'iron') {
        // T-3984: an avenue house's yard railed in iron on a stone coping, open at its gate,
        // as Carbutt's no. 176 shows the fronts on Michigan Avenue at Adams Street.
        census.fences++;
        const o = yard - .25, cx = w / 2, iron = [.16, .16, .15];
        const a0 = -.15, a1 = w + .15, g0 = cx - GATE_W_M / 2, g1 = cx + GATE_W_M / 2;
        box('trim', a0, a1, 0, .38, o - .18, o + .18, trimColor, 'ftlr');
        for (const [r0, r1] of [[a0, g0], [g1, a1]]) {
          if (r1 - r0 < .2) continue;
          for (const y of [.5, 1.24]) box('iron', r0, r1, y, y + .045, o - .02, o + .02, iron, 'ft');
          for (let a = r0 + .06; a < r1 - .03; a += lite ? .3 : .15) box('iron', a - .014, a + .014, .38, 1.36, o - .014, o + .014, iron, 'fl');
        }
        for (const a of [g0, g1]) box('trim', a - .16, a + .16, 0, 1.5, o - .16, o + .16, trimColor, 'ftlr');
        census.gates++;
        if (o - stepFoot > .2) {
          const uv = cellUv('flags');
          buf('parts').poly([P(cx - .7, .05, stepFoot), P(cx + .7, .05, stepFoot), P(cx + .7, .05, o), P(cx - .7, .05, o)],
            [[uv[0], uv[3]], [uv[2], uv[3]], [uv[2], uv[1]], [uv[0], uv[1]]], UP, [.95, .93, .9]);
        }
      } else if (yard >= 2) {
        census.fences++;
        const o = yard - .2, cx = w / 2;
        const paint = facade === 'frame' ? [tint[0], tint[1], tint[2]] : FRAME_PAINT[(hash(String(r.id)) >>> 3) % FRAME_PAINT.length];
        const color = paint.map(v => v * .98);
        const a0 = -.8, a1 = w + .8, g0 = cx - GATE_W_M / 2, g1 = cx + GATE_W_M / 2;
        // T-4869. Keep the front edge of the rail-and-pale assembly. The pales used to
        // float 9 cm behind the rails, which in turn hid their faces from the street.
        const face = o + .07, seat = face - .022, half = PALE_W_M / 2;
        const b = buf('parts'), [u0, v0, u1, v1] = cellUv('boards');
        const shadow = color.map(v => v * .68);
        const timber = (x0, x1, lo, hi, back, front, tone, faces) => {
          box('boards', x0, x1, lo, hi, back, front, tone, faces);
          if (!lite) b.poly([P(x0, lo, back), P(x1, lo, back), P(x1, hi, back), P(x0, hi, back)],
            [[u0, v1], [u1, v1], [u1, v0], [u0, v0]], neg(OUT), tone, null, b.near);
        };
        const pale = a => {
          // One plank's width of grain, standing on end. The saw cuts meet at
          // the original height. Keep the same outline at every distance.
          const v = v0 + (v1 - v0) * jitterOf(a, r.e) * .94, dv = (v1 - v0) * .06;
          const h = FENCE_H_M, shoulder = h - .065;
          const profile = [[a - half, .08], [a + half, .08], [a + half, shoulder], [a, h], [a - half, shoulder]];
          const uv = profile.map(([x, y]) => [u0 + (u1 - u0) * (h - y) / h, v + dv * (x - a + half) / PALE_W_M]);
          const at = depth => profile.map(([x, y]) => P(x, y, depth));
          const front = at(face);
          b.poly(front, uv, OUT, color);
          if (lite) return;
          // Only the nearest cells pay for the edges and the yard side.
          const back = at(seat);
          b.poly(back, uv, neg(OUT), shadow, null, b.near);
          for (let i = 1; i <= 4; i++) {
            const j = (i + 1) % 5, dx = profile[j][0] - profile[i][0], dy = profile[j][1] - profile[i][1];
            const len = Math.hypot(dx, dy), normal = [RIGHT[0] * dy / len, -dx / len, RIGHT[2] * dy / len];
            b.poly([front[i], front[j], back[j], back[i]],
              [uv[i], uv[j], [uv[j][0], v + dv / 2], [uv[i][0], v + dv / 2]], normal, color, null, b.near);
          }
        };
        for (let a = a0; a <= a1 + 1e-6; a += POST_PITCH_M) {
          // The two jambs below replace any post in the opening (T-4480).
          if (a + .06 > g0 - .07 && a - .06 < g1 + .07) continue;
          timber(a - .06, a + .06, 0, FENCE_H_M + .15, o - .06, o + .06, color, 'ftlr');
        }
        for (const a of [g0, g1]) timber(a - .07, a + .07, 0, FENCE_H_M + .2, o - .07, o + .07, color, 'ftlr');
        for (const [r0, r1] of [[a0, g0 - .07], [g1 + .07, a1]]) {
          if (r1 - r0 < .2) continue;
          for (const y of [.25, FENCE_H_M - .2]) timber(r0, r1, y, y + .08, seat - .03, seat + .003, shadow, 'ft');
          for (let a = r0 + PALE_PITCH_M / 2; a < r1 - PALE_W_M / 2; a += PALE_PITCH_M) {
            pale(a);
          }
        }
        // The 1835 house gate: one paled leaf, hung on the left post, shut.
        const toEnu = ([X, Y, Z]) => ({ e: X, n: -Z, y: Y });
        const ja = toEnu(P(g0, 0, o)), jb = toEnu(P(g1, 0, o)), into = P(cx, 0, 0);
        // The rail and stile are narrow stock. Keep their mip footprints
        // inside the boards cell when looking along the gate.
        const gateUv = [u0 + .02, v0 + .02, u1 - .02, v1 - .02];
        for (const bx of gateBoxes({ kind: 'gate', leaves: 1, leaf_stock: 'picket', swing_deg: 0 }, ja, jb, FENCE_H_M, [into[0], -into[2]])) {
          orientedBox(b, bx, gateUv, color);
        }
        census.gates++;
        if (o - stepFoot > .2) {
          const uv = cellUv(facade === 'frame' ? 'boards' : 'flags');
          buf('parts').poly([P(cx - .6, .05, stepFoot), P(cx + .6, .05, stepFoot), P(cx + .6, .05, o), P(cx - .6, .05, o)],
            [[uv[0], uv[3]], [uv[2], uv[3]], [uv[2], uv[1]], [uv[0], uv[1]]], UP, [.95, .93, .9]);
        }
      }
    }
    for (const [name, b] of Object.entries(cell.buffers)) {
      const v0 = mark[name] ?? 0;
      if (b.vertices > v0) (cell.ranges[name] ??= []).push({ row: r, v0, v1: b.vertices - 1 });
    }
    census.buildings++;
  }

  const meshes = [];
  for (const cell of cells.values()) {
    // Finish and release each cell's scratch buffers before drawing the next.
    cell.buffers = {}; cell.ranges = {}; cell.signRanges = {};
    for (const front of cell.fronts) {
      if (++stepped % FRONTS_PER_STEP === 0) yield;
      drawFront(cell, front);
    }
    delete cell.fronts;
    cell.meshes = [];
    for (const [name, b] of Object.entries(cell.buffers)) {
      const material = materials.get(name);
      if (!material || !b.vertices) continue;
      const mesh = new StreetMesh(b.geometry(name === 'parts'), material);
      mesh.name = `context:1871:fronts:${cell.e},${cell.n}:${name}`;
      mesh.receiveShadow = true; mesh.castShadow = false; mesh.visible = false;
      mesh.userData = { contextTier: 'detail', triangles: b.i.length / 3, confidence: 'reconstructed', ranges: cell.ranges[name] ?? [], part: name };
      if (b.near.length) { mesh.userData.lod = { near: b.near.length, plain: b.i.length, far: b.far.length, mid: b.mid.length, level: -1 }; setFrontLevel(mesh, FAR); }
      if (cell.signRanges[name]?.length) mesh.userData.signRanges=cell.signRanges[name];
      census.triangles += mesh.userData.triangles; census.nearTriangles += (b.i.length + b.near.length) / 3;
      cell.meshes.push(mesh); meshes.push(mesh);
    }
    const boxes = cell.meshes.map(m => m.geometry.boundingBox);
    cell.level = FAR;
    cell.box = [Math.min(...boxes.map(b => b.min.x)), Math.min(...boxes.map(b => b.min.z)), Math.max(...boxes.map(b => b.max.x)), Math.max(...boxes.map(b => b.max.z))];
    delete cell.buffers; delete cell.ranges; delete cell.signRanges;
    yield;
  }
  // Keep the sign inventory and wall advertisement census in placement order.
  const renderedKinds = new Map();
  for (const front of shops) {
    if (front.kinds) renderedKinds.set(front.r.id, front.kinds);
    if (front.wallAd) (census.wallAdAt ??= []).push(front.wallAd);
  }
  census.cells = cells.size;
  return { cells: [...cells.values()], meshes, census, showM: rings.show_m?.[detail] ?? 300, signPlans: signs?.plans ?? null, renderedKinds };
}

/** One gates.js box (world centre, horizontal axis u, half sizes) as six faces. */
function orientedBox(b, box, uv, color) {
  const ux = box.ux, uz = box.uz, L = Math.hypot(ux, uz) || 1;
  const u = [ux / L, 0, uz / L], v = [-uz / L, 0, ux / L], up = [0, 1, 0];
  const at = (su, sy, sv) => [box.cx + u[0] * su * box.halfLen + v[0] * sv * box.halfW,
    box.cy + sy * box.halfH, box.cz + u[2] * su * box.halfLen + v[2] * sv * box.halfW];
  const q = [[uv[0], uv[3]], [uv[2], uv[3]], [uv[2], uv[1]], [uv[0], uv[1]]];
  for (const sv of [-1, 1]) b.poly([at(-1, -1, sv), at(1, -1, sv), at(1, 1, sv), at(-1, 1, sv)], q, v.map(x => x * sv), color);
  b.poly([at(-1, 1, -1), at(1, 1, -1), at(1, 1, 1), at(-1, 1, 1)], q, up, color);
  for (const su of [-1, 1]) b.poly([at(su, -1, -1), at(su, -1, 1), at(su, 1, 1), at(su, 1, -1)], q, u.map(x => x * su), color);
}
