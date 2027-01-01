// T-4066: a plan (docs/INTERIORS.md) assembled into the arrays of one BatchedMesh per
// material class: floors, ceilings (sloped under a roof, T-4082), walls with their doors
// and windows cut through, glass in the windows, stair flights and the slab round each
// stair well.
//
// It is a job kernel in the street renderer's sense (renderers/web/js/jobs/kernels.js): a
// pure function of plain data that imports no bare specifier and answers in typed arrays,
// so the same code runs in a module worker (assemble-worker.mjs), on the main thread when
// there is no worker (assemble-job.mjs), and in node for the tests. The same plan always
// gives the same bytes.
//
// What comes out, per material class present, in MATERIAL_CLASSES order:
//   position, normal (Float32, xyz), uv (Float32, metres), index (Uint16 unless a part
//   reaches 65,535 vertices), and parts: [level, vertexStart, vertexCount, indexStart,
//   indexCount] per level, each a geometry of the class's BatchedMesh (batched.mjs) whose
//   index counts from its own vertexStart. One class is one BatchedMesh and one draw call;
//   a part is one entry of that multi-draw, a level, which the renderer can hide whole.
//
// Frame: the plan's own (x across, z front to back, y up from the base of the walls).
// Every face looks into its room; a partition is two faces back to back, one per room, and
// an outer wall is the inside face only (the street renderer draws the outside).

import { triangulate, signedArea, onSegment, strictlyInside } from './geometry.mjs';
import { Planes } from './planes.mjs';
import { dormers } from './exterior.mjs';
import { drawWindow, windowsOf, PLAIN } from './window.mjs';
import { shapedCeiling } from './shapes.mjs';
import { drawStage } from './stage.mjs';
import { houseFinish, housePatterns, PATTERN, REPEAT_M } from './crosby-patterns.mjs';
import { hotelFinish, hotelPatterns, hotelStairFinish } from './hotel-patterns.mjs';
import { dwellingFinish, dwellingPatterns, BORDER_M } from './cloth-patterns.mjs';   // T-4581: a house's carpet and paper
import { drawGuestDecor } from './hotel-guest-decor.mjs';
import { drawHotelPublicDecor } from './hotel-public-decor.mjs';
import { gasoliers } from './lamp-draw.mjs';
import { drawCrosbyDecor } from './crosby-decor.mjs';
import { drawCrosbyRoomsDecor } from './crosby-rooms-decor.mjs';
import { drawCivicDecor } from './civic-decor.mjs';
import { drawWorksDecor, timberStart } from './works-decor.mjs';
import { drawCommerceDecor } from './commerce-decor.mjs';
import { drawChurchDecor } from './church-decor.mjs';

export const MESH_SCHEMA = 'interior-mesh/1';
/** The material classes of the interior kit (T-4063's library ids), in draw order. */
export const MATERIAL_CLASSES = ['pine_boards', 'lime_plaster', 'wallpaper_ground', 'grained_wood', 'brick', 'cast_iron', 'textile', 'glass'];
/** A room-library finish (rooms-1871.json kinds[].finishes) to its material class. */
export const FINISH_CLASS = {
  pine_boards: 'pine_boards', carpet_on_pine: 'pine_boards', plank_and_earth: 'pine_boards',
  rough_boards: 'pine_boards', joists: 'pine_boards', rafters: 'pine_boards',
  // T-4075: limewash is a white coat: a back store's or a loft's walls read pale, not red brick
  brick_paving: 'brick', brick_limewashed: 'lime_plaster',
  lime_plaster: 'lime_plaster', lime_plaster_painted: 'lime_plaster', lime_plaster_whitewashed: 'lime_plaster',
  wallpaper: 'wallpaper_ground',
  grained_wainscot_plaster: 'wainscot',   // grained_wood to WAINSCOT_M, lime_plaster above
  // T-4585: the 1812 and 1835 rooms' own finishes (rooms-1812.json, rooms-1835.json). A log house's
  // hewn walls, its rough board partitions, its loft boards and rafters read as the timber they are,
  // where every name not listed here fell to white lime plaster (a log cabin drawn plastered inside)
  hewn_logs: 'pine_boards', hewn_logs_chinked: 'pine_boards', hewn_logs_or_boards: 'pine_boards',
  rough_boards_or_logs: 'pine_boards', rafters_and_gable_logs: 'pine_boards', plank_cribbing: 'pine_boards',
  boards_and_shelving: 'pine_boards', boards: 'pine_boards', joists_and_loft_boards: 'pine_boards',
  lime_plaster_or_boards: 'pine_boards',
};
/**
 * The I02 ceilings this assembly is held to: T-4056's, priced in tools/memory_ceilings.json
 * `interiors` (the phone's, the tightest tier): one building at most 25 MiB, at most 60 draws and
 * 150,000 triangles of rooms in view inside. tools/test_interiors_ceilings.mjs holds these to it.
 */
export const BUDGET = { drawCalls: 60, bytes: 25 * 1024 * 1024, triangles: 150000, priced: true,
  source: 'T-4056 tools/memory_ceilings.json interiors.tiers.mobile' };
export const WAINSCOT_M = 0.9;
export const STAIR_CLASS = 'grained_wood';
export const WELL_CLASS = 'lime_plaster';
/** Surface kinds, written per triangle only when a job asks for `debug` (the tests). */
export const TAG = { floor: 1, ceiling: 2, wall: 3, stair: 4, glass: 5, well: 6, sash: 7, dressing: 8, trim: 9, skirting: 10 };
/** T-4071: the walls of a finished room, which take a casing and a stool round a window. */
const FINE_WALLS = new Set(['lime_plaster', 'lime_plaster_painted', 'wallpaper', 'grained_wainscot_plaster']);

const ROOF_M = 0.15;      // roof.mjs ROOF_M: rafters and boards under a roof's outer surface
const OVER_M = 0.34;      // exterior.mjs: the roof overhangs every wall by this much
const SOFFIT_M = 0.18;    // a flight's depth below the line of its steps
const AREA_EPS = 1e-6;   // m²: a piece smaller than a square millimetre is dropped
// T-4075: the town lets attached neighbours overlap a building by up to 2 cm so no seam of sky
// shows between them, which put the neighbour's outer brick in front of the rooms' side walls.
// A blank wall on the footprint's side line is drawn this far in, so the room's own face is nearest.
export const PARTY_INSET_M = 0.03;
/** T-4075: a skirting board along every wall's foot, its height and how far it stands proud. */
export const SKIRTING = { height_m: 0.18, proud_m: 0.02 };
// A turned plaster ceiling rose with painted reeds, in the ceiling batch.
// Use plan-space coordinates for the plaster scan across every facet.
// Leave the cove, stair opening and their surrounds clear.
function ceilingRoses(B, plan, r, cls, y0, regions, stairs) {
  const profile = [[0.13, 0.036], [0.22, 0.036], [0.27, 0.016], [0.40, 0.016], [0.44, 0.033], [0.49, 0.033], [0.52, 0]];
  const gilt = [199, 125, 48], cream = [255, 227, 181];
  const colours = [gilt, cream, [186, 158, 122], cream, gilt, cream];
  const count = 20, tau = Math.PI * 2, centres = gasoliers(plan, r);
  for (const lamp of plan.lamps ?? []) {
    if (!centres.has(lamp.id)) continue;
    const [x, , z] = lamp.at, top = ceilingAt(regions, x, z);
    if (!strictlyInside([x, z], r.polygon, 0.55) ||
        stairs.some(s => s.from?.room === r.id && strictlyInside([x, z], s.polygon))) continue;
    const point = (radius, a) => [x + radius * Math.cos(a), z + radius * Math.sin(a)];
    const rim = Array.from({ length: count }, (_, j) => point(0.53, j * tau / count));
    if (rim.some(([u, v]) => Math.abs(ceilingAt(regions, u, v) - top) > 0.001 ||
        stairs.some(s => s.from?.room === r.id && strictlyInside([u, v], s.polygon)))) continue;
    for (let i = 1; i < profile.length; i++) {
      const [a, da] = profile[i - 1], [b, db] = profile[i];
      for (let j = 0; j < count; j++) {
        const lo = j * tau / count, hi = (j + 1) * tau / count, mid = (lo + hi) / 2;
        const uv = [point(a, lo), point(a, hi), point(b, hi), point(b, lo)];
        const pts = uv.map(([u, v], k) => [u, y0 + top - (k < 2 ? da : db), v]);
        const slope = (da - db) / ((b - a) * Math.cos((hi - lo) / 2)), n = Math.hypot(1, slope);
        // each corner takes the turned moulding's own normal at its angle, so the rose shades round
        const turned = (t) => { const s = (da - db) / (b - a), l = Math.hypot(1, s); return [s * Math.cos(t) / l, -1 / l, s * Math.sin(t) / l]; };
        B.poly(cls, r.level, pts, uv, [slope * Math.cos(mid) / n, -1 / n, slope * Math.sin(mid) / n],
          TAG.trim, i === 3 && j % 2 ? cream : colours[i - 1], 0, 0, [turned(lo), turned(hi), turned(hi), turned(lo)]);
      }
    }
  }
}

/** T-4075: a plaster cornice under a flat ceiling: its depth down the wall, the fascia's height
 *  (`bed_m`) and stand (`fascia_m`), how far the cove runs out along the ceiling (`proud_m`), and the
 *  shallowest it is made to clear a casing under it (`least_m`). */
export const CORNICE = { depth_m: 0.24, bed_m: 0.06, fascia_m: 0.035, proud_m: 0.18, least_m: 0.1 };
/** T-4075: a door's casing, its width on the wall and how far it stands out (prouder than SKIRTING). */
export const CASING = { w_m: 0.1, proud_m: 0.028 };
export const CASED = new Set(['doorway', 'archway', 'sliding_doors', 'street_door', 'hoist_door']);
const partyEdge = (fp, p, q) => {
  const hw = (fp?.width_m ?? 0) / 2;
  return hw > 0 && [hw, -hw].some((x) => Math.abs(p[0] - x) < 0.02 && Math.abs(q[0] - x) < 0.02);
};
/** T-4075: how far in from the outline edge i of room r its wall's face is drawn (a party wall's
 *  inset, else 0). What hangs on a wall measures from this face, not from the outline. */
const SHUT = new Set(['blind', 'stair_well', 'void']);   // no opening in the wall
export function wallFaceInset(plan, r, i) {
  const m = r.polygon.length, p = r.polygon[i], q = r.polygon[(i + 1) % m];
  return partyEdge(plan.footprint, p, q) && !(plan.portals ?? []).some((o) => !SHUT.has(o.kind) && o.rooms.includes(r.id)
    && onSegment(o.edge[0], p, q, 0.01) && onSegment(o.edge[1], p, q, 0.01)) ? PARTY_INSET_M : 0;
}
const EPS = 1e-9;

// --- plane polygons ------------------------------------------------------------------

const area2 = (poly) => Math.abs(signedArea(poly));

/** Keep the part of a convex polygon where a*x + b*z + c >= 0 (Sutherland-Hodgman). */
function clip(poly, [a, b, c]) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    const fp = a * p[0] + b * p[1] + c, fq = a * q[0] + b * q[1] + c;
    if (fp >= -EPS) out.push(p);
    if ((fp >= -EPS) !== (fq >= -EPS)) {
      const t = fp / (fp - fq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  const clean = [];
  for (const p of out) {
    const last = clean[clean.length - 1];
    if (!last || Math.abs(last[0] - p[0]) > 1e-12 || Math.abs(last[1] - p[1]) > 1e-12) clean.push(p);
  }
  while (clean.length > 1 && Math.abs(clean[0][0] - clean[clean.length - 1][0]) <= 1e-12
    && Math.abs(clean[0][1] - clean[clean.length - 1][1]) <= 1e-12) clean.pop();
  return clean.length >= 3 ? clean : [];
}

const clipAll = (poly, halves) => {
  let out = poly;
  for (const h of halves) { if (!out.length) break; out = clip(out, h); }
  return out;
};

/** The half-planes inside a convex polygon, counter-clockwise or not. */
function insideHalves(poly) {
  const s = signedArea(poly) > 0 ? 1 : -1;
  return poly.map((p, i) => {
    const q = poly[(i + 1) % poly.length];
    const dx = q[0] - p[0], dz = q[1] - p[1];
    return [-dz * s, dx * s, (dz * p[0] - dx * p[1]) * s];
  });
}

/** Convex pieces minus one convex hole: each piece is cut into the parts outside it. */
function subtractConvex(pieces, hole) {
  const halves = insideHalves(hole);
  const out = [];
  for (const piece of pieces) {
    let inside = piece;
    for (const h of halves) {
      const outer = clip(inside, [-h[0], -h[1], -h[2]]);
      if (outer.length && area2(outer) > AREA_EPS) out.push(outer);
      inside = clip(inside, h);
      if (!inside.length) break;
    }
  }
  return out;
}

/** Convex pieces minus a simple polygon (triangulated into convex holes). */
function subtract(pieces, poly) {
  let out = pieces;
  for (const tri of triangulate(poly)) out = subtractConvex(out, tri);
  return out;
}

// --- ceilings ---------------------------------------------------------------------------

/**
 * A room's ceiling as height above its floor: regions, each the least of a few planes
 * [A, B, C] (A*x + B*z + C) over the part of the plan its half-planes bound, exact for the
 * flat, gable, hip and mansard ceilings. Under a roof the planes are roofHeight's
 * (exterior.mjs) less ROOF_M, capped at the room's own ceiling height, one region a
 * quadrant; a mansard's dormers come first, each a region of its own (with `box`, which the
 * regions after it leave out) whose ceiling is the dormer's, flat.
 * tools/test_interiors_assemble.mjs holds these to roofHeight.
 */
export function ceilingPlanes(room, level, template, footprint) {
  const h = room.ceiling?.height_m ?? level.height_m;
  const flat = [{ halves: [], planes: [[0, 0, h]] }];
  // T-4080: a coved, mansard or sloped ceiling on a storey (shapes.mjs)
  if (level.roof === undefined) return shapedCeiling(room) ?? flat;
  if (!template || !['gable', 'hip', 'mansard'].includes(template.roof)) return flat;
  const t = template, tw = t.width_m, td = t.depth_m;
  const sx = (footprint.width_m ?? tw) / tw, sz = (footprint.depth_m ?? td) / td;
  const sy = (footprint.eave_m ?? t.eave_m) / t.eave_m;
  const hx = tw / 2 + OVER_M, hz = td / 2 + OVER_M, rise = t.rise_m;
  const out = [];
  for (const dm of dormers(t)) {
    const x0 = dm.x[0] * sx, x1 = dm.x[1] * sx, z1 = dm.z[1] * sz, zOut = -(footprint.depth_m ?? td) / 2 - 1;
    out.push({
      halves: [[1, 0, -x0], [-1, 0, x1], [0, -1, z1]],
      planes: [[0, 0, (dm.y[1] - t.eave_m) * sy - ROOF_M], [0, 0, h]],
      box: [[x0, zOut], [x1, zOut], [x1, z1], [x0, z1]],
      dormer: true,
    });
  }
  for (const qx of [1, -1]) for (const qz of [1, -1]) {
    // distances in from the eave lines (template metres) as planes: hx - qx*x/sx, hz - qz*z/sz
    const X = (k) => [-qx * k / sx, 0, hx * k], Z = (k) => [0, -qz * k / sz, hz * k];
    let roof;
    if (t.roof === 'gable') roof = [X(sy * rise / hx)];
    else if (t.roof === 'hip') roof = [X(sy * rise / hx), Z(sy * rise / Math.min(tw / 2, td / 2))];
    else {
      const inset = Math.min(1.3, tw * 0.2);
      roof = [[0, 0, sy * rise], X(sy * rise / inset), Z(sy * rise / inset)];
    }
    out.push({ halves: [[qx, 0, 0], [0, qz, 0]], planes: [...roof.map(([a, b, c]) => [a, b, c - ROOF_M]), [0, 0, h]] });
  }
  return out;
}

const planeAt = ([a, b, c], x, z) => a * x + b * z + c;
const inRegion = (g, x, z) => g.halves.every((hv) => hv[0] * x + hv[1] * z + hv[2] >= -1e-12);
const regionAt = (regions, x, z) => regions.find((g) => inRegion(g, x, z)) ?? regions[regions.length - 1];
function valueIn(g, x, z) {
  let v = Infinity;
  for (const p of g.planes) v = Math.min(v, planeAt(p, x, z));
  return v;
}

/** The ceiling's height over (x, z): the least plane of the first region the point is in. */
export function ceilingAt(regions, x, z) {
  return valueIn(regionAt(regions, x, z), x, z);
}

/**
 * A storey's plaster cove shades as the hollow curve it is, not as a flat slope: at its foot it
 * faces the room as the wall does, at its head it faces down as the ceiling does (2026-12-24).
 */
function coveNormals(ceiling, plane, poly) {
  const g = Math.hypot(plane[0], plane[1]), { form, height_m, cove_m } = ceiling ?? {};
  if (form !== 'coved' || g < 1e-6) return null;
  return poly.map(([x, z]) => {
    const t = Math.max(0, Math.min(1, (height_m - planeAt(plane, x, z)) / cove_m)) * (Math.PI / 2);
    return [plane[0] / g * Math.sin(t), -Math.cos(t), plane[1] / g * Math.sin(t)];
  });
}

/** Split convex pieces by the regions and planes of a ceiling: [{ poly, plane, region }]. */
function ceilingPieces(pieces, regions) {
  const out = [];
  let rest = pieces;
  for (const g of regions) {
    for (const piece of rest) {
      const q = clipAll(piece, g.halves);
      if (!q.length) continue;
      g.planes.forEach((pk, k) => {
        // two planes equal everywhere would draw their region twice: the first one keeps it
        if (g.planes.some((pj, j) => j < k && pj[0] === pk[0] && pj[1] === pk[1] && pj[2] === pk[2])) return;
        const halves = [];
        g.planes.forEach((pj, j) => { if (j !== k) halves.push([pj[0] - pk[0], pj[1] - pk[1], pj[2] - pk[2]]); });
        const poly = clipAll(q, halves);
        if (poly.length && area2(poly) > AREA_EPS) out.push({ poly, plane: pk, region: g });
      });
    }
    if (g.box) rest = subtractConvex(rest, g.box);
  }
  return out;
}

/**
 * Where the ceiling may bend or step along the segment p + d*u, 0 <= u <= len: the ends,
 * every region's bounding lines and every pair of a region's planes meeting.
 */
function breaksAlong(regions, p, d, len) {
  const us = [0, len];
  const cut = ([a, b, c]) => {
    const slope = a * d[0] + b * d[1];
    if (Math.abs(slope) < 1e-12) return;
    const u = -(a * p[0] + b * p[1] + c) / slope;
    if (u > 1e-9 && u < len - 1e-9) us.push(u);
  };
  if (regions.length > 1) for (const g of regions) for (const hv of g.halves) cut(hv);
  for (const g of regions) for (let a = 0; a < g.planes.length; a++) for (let b = a + 1; b < g.planes.length; b++) {
    cut([g.planes[a][0] - g.planes[b][0], g.planes[a][1] - g.planes[b][1], g.planes[a][2] - g.planes[b][2]]);
  }
  us.sort((a, b) => a - b);
  return us.filter((u, k) => k === 0 || u - us[k - 1] > 1e-9);
}

/** How far inside its room's outline a trim face looking out of the room is drawn. */
const BACK_SET_M = 0.003;
/** How far apart overlapping faces of a room's trim in one plane are set, and the surfaces it holds for. */
const TRIM_STEP_M = 0.001;
const STEPPED = new Set([TAG.trim, TAG.dressing, TAG.skirting, TAG.ceiling]);
/** A room's walls as lines: [{ p, n }], n the unit normal out of the room. */
function outwardWalls(poly) {
  const ccw = signedArea(poly) > 0;
  return poly.map((p, i) => {
    const q = poly[(i + 1) % poly.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const d = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
    return { p, n: ccw ? [d[1], -d[0]] : [-d[1], d[0]] };
  });
}

// --- the buffers being built ------------------------------------------------------------

class Builder {
  // T-4069: with `byCell`, a part is a level's ROOM (its index in plan.rooms, set in `cell` as
  // each room and flight is emitted), so portal culling (cells.mjs) can hide a room whole.
  constructor(debug, byCell = false) { this.parts = new Map(); this.debug = debug; this.byCell = byCell; this.cell = -1; this.walls = []; this.planes = new Planes(TRIM_STEP_M); }
  part(cls, level) {
    const cell = this.byCell ? this.cell : -1;
    const key = `${cls}|${level}|${cell}`;
    let p = this.parts.get(key);
    if (!p) this.parts.set(key, (p = { cls, level, cell, pos: [], nor: [], uv: [], idx: [], tag: [] }));
    return p;
  }
  /**
   * A convex polygon of 3D points facing `normal`, drawn as a fan. `normals` (one a point, unit)
   * shades a facet of a round thing as the curve it stands for (a column's shaft, an engine's
   * cylinder: the 1871 smooth sweep, 2026-12-24); the winding is still taken from `normal`.
   * `tint` is one colour, or a colour a point (a drape's folds, light on the ridge and dark in the fall).
   */
  poly(cls, level, pts, uvs, normal, tag, tint = null, pattern = 0, finish = 0, normals = null) {
    // drop a corner within 10 µm of the line of its neighbours: a float32 sliver's winding is noise
    pts = pts.slice(); uvs = uvs.slice();
    if (normals) normals = normals.slice();
    const tints = Array.isArray(tint?.[0]) ? tint.slice() : null;
    for (let i = 0; pts.length >= 3 && i < pts.length;) {
      const a = pts[(i + pts.length - 1) % pts.length], b = pts[i], c = pts[(i + 1) % pts.length];
      const ex = c[0] - a[0], ey = c[1] - a[1], ez = c[2] - a[2], el = Math.hypot(ex, ey, ez);
      const wx = b[0] - a[0], wy = b[1] - a[1], wz = b[2] - a[2];
      const off = el < 1e-9 ? Math.hypot(wx, wy, wz)
        : Math.hypot(wy * ez - wz * ey, wz * ex - wx * ez, wx * ey - wy * ex) / el;
      if (off < 1e-5) { pts.splice(i, 1); uvs.splice(i, 1); normals?.splice(i, 1); tints?.splice(i, 1); i = 0; } else i++;
    }
    if (pts.length < 3) return;
    // wind it so its face looks along `normal` (three draws counter-clockwise as the front)
    let gx = 0, gy = 0, gz = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      gx += (a[1] - b[1]) * (a[2] + b[2]); gy += (a[2] - b[2]) * (a[0] + b[0]); gz += (a[0] - b[0]) * (a[1] + b[1]);
    }
    if (Math.hypot(gx, gy, gz) / 2 < AREA_EPS) return;
    // The back of a pilaster, a gallery front or a door's casing lies on its room's outline facing out, and
    // a partition has no thickness: the back lay in the plane of the next room's wall and flickered through it.
    if (tag === TAG.trim || tag === TAG.dressing) {
      const w = this.walls.find((e) => e.n[0] * normal[0] + e.n[1] * normal[2] > 0.9999 &&
        pts.every((q) => Math.abs((q[0] - e.p[0]) * e.n[0] + (q[2] - e.p[1]) * e.n[1]) < BACK_SET_M));
      if (w) {
        const back = BACK_SET_M + (pts[0][0] - w.p[0]) * w.n[0] + (pts[0][2] - w.p[1]) * w.n[1];
        pts = pts.map((q) => [q[0] - w.n[0] * back, q[1], q[2] - w.n[1] * back]);
      }
    }
    // and trim drawn over trim in one plane (a cap on a plinth, a rail across a stile) steps out over it
    if (STEPPED.has(tag)) {
      const out = this.planes.step(pts, normal) * TRIM_STEP_M;
      if (out) pts = pts.map((q) => [q[0] + normal[0] * out, q[1] + normal[1] * out, q[2] + normal[2] * out]);
    }
    if (gx * normal[0] + gy * normal[1] + gz * normal[2] < 0) { pts.reverse(); uvs.reverse(); normals?.reverse(); tints?.reverse(); }
    const p = this.part(cls, level);
    const base = p.pos.length / 3;
    // T-4086: reserve colour bytes only for classes with tinted faces. A tint is
    // a multiplier in linear RGB, packed as three normalized bytes.
    // A4 (finish.mjs): a face's finish (glass, metal, painted iron) rides a byte a vertex, as a pattern does
    if (tints) tints.forEach((t, i) => (p.tints ??= []).push({ base: base + i, n: 1, tint: t, pattern, finish }));
    else if (tint || pattern || finish) (p.tints ??= []).push({ base, n: pts.length, tint, pattern, finish });
    for (let i = 0; i < pts.length; i++) {
      p.pos.push(pts[i][0], pts[i][1], pts[i][2]);
      const n = normals ? normals[i] : normal;
      p.nor.push(n[0], n[1], n[2]);
      p.uv.push(uvs[i][0], uvs[i][1]);
    }
    for (let i = 1; i < pts.length - 1; i++) {
      p.idx.push(base, base + i, base + i + 1);
      if (this.debug) p.tag.push(tag);
    }
  }
  /** Every part as typed arrays, classes in MATERIAL_CLASSES order, levels ascending. */
  finish() {
    const classes = [];
    for (const cls of MATERIAL_CLASSES) {
      const parts = [...this.parts.values()].filter((p) => p.cls === cls && p.idx.length).sort((a, b) => a.level - b.level || a.cell - b.cell);
      if (!parts.length) continue;
      const nv = parts.reduce((s, p) => s + p.pos.length / 3, 0);
      const ni = parts.reduce((s, p) => s + p.idx.length, 0);
      const wide = parts.some((p) => p.pos.length / 3 > 65535);
      const position = new Float32Array(nv * 3), normal = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
      const color = parts.some((p) => p.tints?.some((t) => t.tint || t.pattern)) ? new Uint8Array(nv * 3).fill(255) : null;   // (a finish alone reserves no colour)
      const pattern = parts.some(p => p.tints?.some(t => t.pattern)) ? new Uint8Array(nv) : null;
      const finish = parts.some(p => p.tints?.some(t => t.finish)) ? new Uint8Array(nv) : null;
      const index = wide ? new Uint32Array(ni) : new Uint16Array(ni);
      const table = new Uint32Array(parts.length * 5);
      const tags = this.debug ? new Uint8Array(ni / 3) : null;
      let v = 0, i = 0;
      parts.forEach((p, k) => {
        const n = p.pos.length / 3;
        position.set(p.pos, v * 3); normal.set(p.nor, v * 3); uv.set(p.uv, v * 2);
        if (p.tints) for (const t of p.tints) {
          if (t.pattern) pattern.fill(t.pattern, v + t.base, v + t.base + t.n);
          if (t.finish) finish.fill(t.finish, v + t.base, v + t.base + t.n);
          if (t.tint) for (let j = 0; j < t.n; j++) color.set(t.tint, (v + t.base + j) * 3);
        }
        index.set(p.idx, i);
        if (tags) tags.set(p.tag, i / 3);
        table.set([p.level, v, n, i, p.idx.length], k * 5);
        v += n; i += p.idx.length;
      });
      const c = { material: cls, position, normal, uv, index, parts: table };
      if (tags) c.tags = tags;
      if (color) c.color = color;
      if (pattern) c.pattern = pattern;
      if (finish) c.finish = finish;
      if (this.byCell) c.cells = Uint16Array.from(parts, (p) => p.cell);   // T-4069: the room of each part
      classes.push(c);
    }
    return classes;
  }
}

// --- the plan's parts -----------------------------------------------------------------

/** The material class of a room's floor, walls or ceiling, from its kind's finishes. */
function classOf(finishes, kind, surface) {
  const f = finishes?.[kind]?.[surface];
  return FINISH_CLASS[f] ?? (surface === 'floor' ? 'pine_boards' : 'lime_plaster');
}

/** How far from point p along unit direction d a ray stays inside the polygon. */
function reach(poly, p, d) {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const ex = b[0] - a[0], ez = b[1] - a[1];
    const den = d[0] * ez - d[1] * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((a[0] - p[0]) * ez - (a[1] - p[1]) * ex) / den;
    const s = ((a[0] - p[0]) * d[1] - (a[1] - p[1]) * d[0]) / den;
    if (t > 1e-6 && s >= -1e-9 && s <= 1 + 1e-9) best = Math.min(best, t);
  }
  return best === Infinity ? 0 : best;
}

/**
 * Which end of a flight is its foot. The contract gives a flight's outline and its two rooms
 * but not its direction, so it is taken here: the flight climbs toward the end with the more
 * floor beyond its head in the room above, so a visitor steps off forward (a flight's other
 * end may stand at a wall, its foot then reached from the passage beside it); on a tie, the
 * end with the more floor before its foot in the room below; then toward +x or +z.
 *
 * T-4067: given the plan's other flights (`others`), a direction is taken only if it can be
 * walked: floor to step onto the foot from (before it, or beside its first tread) and floor to
 * step off the head onto (beyond it, or beside its last tread), floor that no other flight or
 * well takes. Where one direction can be walked and the other cannot (a dog-leg in a short
 * hall, its foot beside the well of the flight below), that one is taken; else the rule above.
 */
export function flightDirection(stair, below, above, others = null) {
  const xs = stair.polygon.map((p) => p[0]), zs = stair.polygon.map((p) => p[1]);
  const box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
  const alongX = box[2] - box[0] > box[3] - box[1] + 1e-9;
  const mid = alongX ? (box[1] + box[3]) / 2 : (box[0] + box[2]) / 2;
  const at = (v) => (alongX ? [v, mid] : [mid, v]);
  const dirV = (s) => (alongX ? [s, 0] : [0, s]);
  const lo = alongX ? box[0] : box[1], hi = alongX ? box[2] : box[3];
  const landing = (s) => {
    const foot = s > 0 ? lo : hi, head = s > 0 ? hi : lo;
    return { head: reach(above.polygon, at(head), dirV(s)), foot: reach(below.polygon, at(foot), dirV(-s)) };
  };
  // a plan may say which way a flight climbs (`climbs`, a plan direction: a dog-leg's, T-4183)
  if (Array.isArray(stair.climbs)) return { alongX, box, dir: Math.sign(alongX ? stair.climbs[0] : stair.climbs[1]) || 1 };
  const up = landing(1), down = landing(-1);
  let dir = down.head > up.head + 1e-6 || (Math.abs(down.head - up.head) <= 1e-6 && down.foot > up.foot + 1e-6) ? -1 : 1;
  if (others) {
    const wells = others.filter((o) => o !== stair && o.id !== stair.id && Array.isArray(o.polygon)).map((o) => o.polygon);
    const free = (room, p) => strictlyInside(p, room.polygon) && !wells.some((w) => strictlyInside(p, w, 0));
    const run = Math.max(0, (stair.risers - 1) * stair.tread_m), w0 = alongX ? box[1] : box[0], w1 = alongX ? box[3] : box[2];
    const pt = (v, w) => (alongX ? [v, w] : [w, v]);
    const walkable = (s) => {
      const foot = s > 0 ? lo : hi, head = foot + s * run, t = stair.tread_m / 2;
      const off = (room, v) => free(room, pt(v, w0 - PROBE_M)) || free(room, pt(v, w1 + PROBE_M));
      return (free(below, at(foot - s * PROBE_M)) || off(below, foot + s * t))
        && (free(above, at((s > 0 ? hi : lo) + s * PROBE_M)) || off(above, head - s * t));
    };
    const ok = { 1: walkable(1), [-1]: walkable(-1) };
    if (ok[dir] !== ok[-dir] && !ok[dir]) dir = -dir;
  }
  return { alongX, box, dir };
}
const PROBE_M = 0.3;   // the floor a visitor steps from, onto a flight or off it

/** The faces where a dormer's flat ceiling (region g) steps to the roof's around it. */
/** Joists: 2 x 10s at 16 in. centres, spanning across the building (x), side wall to side wall. */
export const JOIST = { w_m: 0.05, d_m: 0.24, at_m: 0.406, clear_m: 0.15 };
/** Where the line z = const crosses a polygon: the x intervals inside it. */
function spansAt(poly, z) {
  const xs = [];
  for (let i = 0, m = poly.length; i < m; i++) {
    const a = poly[i], b = poly[(i + 1) % m];
    if ((a[1] <= z) !== (b[1] <= z)) xs.push(a[0] + (z - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
  }
  xs.sort((u, v) => u - v);
  const out = [];
  for (let i = 0; i + 1 < xs.length; i += 2) out.push([xs[i], xs[i + 1]]);
  return out;
}
function cutSpans(spans, holes) {
  let out = spans;
  for (const [h0, h1] of holes) out = out.flatMap(([a, b]) => (h1 <= a || h0 >= b ? [[a, b]] : [[a, h0], [h1, b]].filter(([u, v]) => v - u > 0.05)));
  return out;
}
function joists(B, room, level, y0, regions, wells, cls) {
  const zs = room.polygon.map((q) => q[1]), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const { w_m: w, d_m: D, at_m: at, clear_m: c } = JOIST;
  const n = Math.floor((z1 - z0 - 2 * c) / at);
  if (n < 0) return;
  const first = (z0 + z1) / 2 - (n * at) / 2;
  for (let k = 0; k <= n; k++) {
    const zc = first + k * at, za = zc - w / 2, zb = zc + w / 2;
    // inside the room along both faces, clear of every flight's well
    const holes = wells.flatMap((s) => spansAt(s.polygon, za).concat(spansAt(s.polygon, zb)));
    const both = spansAt(room.polygon, za).flatMap(([a, b]) => spansAt(room.polygon, zb).map(([u, v]) => [Math.max(a, u), Math.min(b, v)]));
    const spans = cutSpans(both.filter(([a, b]) => b > a), holes).filter(([a, b]) => b - a > 0.3);
    for (const [xa, xb] of spans) {
      const ya = ceilingAt(regions, xa + 0.01, zc), yb = ceilingAt(regions, xb - 0.01, zc);
      if (!(Math.abs(ya - yb) < 0.01) || ya - D < 2.1) continue;      // a flat ceiling with headroom under the joist
      const top = y0 + ya, bot = top - D, len = xb - xa;
      B.poly(cls, level, [[xa, bot, za], [xb, bot, za], [xb, bot, zb], [xa, bot, zb]], [[xa, za], [xb, za], [xb, zb], [xa, zb]], [0, -1, 0], TAG.ceiling);
      B.poly(cls, level, [[xa, bot, za], [xb, bot, za], [xb, top, za], [xa, top, za]], [[0, 0], [len, 0], [len, D], [0, D]], [0, 0, -1], TAG.ceiling);
      B.poly(cls, level, [[xa, bot, zb], [xb, bot, zb], [xb, top, zb], [xa, top, zb]], [[0, 0], [len, 0], [len, D], [0, D]], [0, 0, 1], TAG.ceiling);
    }
  }
}

/**
 * A door's casing on one side of its wall: legs either side of the opening (u0 to u1 along the
 * wall, head v1 over the floor) and a head over it, each CASING.w_m wide and standing
 * CASING.proud_m into the room, cut where the wall ends or the ceiling (top(u)) comes down.
 */
function casing(put, at, n, y0, u0, u1, v1, len, top, timber) {
  const { w_m: C, proud_m: P } = CASING;
  const pt = (u, v, o) => { const [x, z] = at(u); return [x + n[0] * o, y0 + v, z + n[1] * o]; };
  const d = (() => { const [ax, az] = at(0), [bx, bz] = at(1); return [bx - ax, bz - az]; })();
  const face = (ua, ub, va, vb) => {
    // T-4529: a leg's grain runs up it (the scan's runs along u), as the head's runs along the head
    const up = vb - va > ub - ua, uv = up ? (q) => q.map(([u, v]) => [v, u]) : (q) => q;
    // T-4895. A 100 mm casing fits on one board. Start each jamb and head
    // at its own place in the scan, with the first coordinate along the grain.
    const width = up ? ub - ua : vb - va;
    const [along, across] = timber ? timberStart(pt((ua + ub) / 2, (va + vb) / 2, P), width) : [0, 0];
    const stock = (pts, coords, normal) => {
      if (timber) {
        const v0 = Math.min(...coords.map(q => q[1]));
        coords = coords.map(([u, v]) => [u + along, v - v0 + across]);
      }
      put(pts, coords, normal);
    };
    stock([pt(ua, va, P), pt(ub, va, P), pt(ub, vb, P), pt(ua, vb, P)], uv([[ua, va], [ub, va], [ub, vb], [ua, vb]]), [n[0], 0, n[1]]);
    stock([pt(ua, va, 0), pt(ua, va, P), pt(ua, vb, P), pt(ua, vb, 0)], uv([[0, va], [P, va], [P, vb], [0, vb]]), [-d[0], 0, -d[1]]);
    stock([pt(ub, va, 0), pt(ub, va, P), pt(ub, vb, P), pt(ub, vb, 0)], uv([[0, va], [P, va], [P, vb], [0, vb]]), [d[0], 0, d[1]]);
    stock([pt(ua, vb, 0), pt(ub, vb, 0), pt(ub, vb, P), pt(ua, vb, P)], [[ua, 0], [ub, 0], [ub, P], [ua, P]], [0, 1, 0]);
    if (va > 1e-3) stock([pt(ua, va, 0), pt(ub, va, 0), pt(ub, va, P), pt(ua, va, P)], [[ua, 0], [ub, 0], [ub, P], [ua, P]], [0, -1, 0]);
  };
  const a = Math.max(0, u0 - C), b = Math.min(len, u1 + C);
  const roof = Math.min(top(a), top(b), top((u0 + u1) / 2)) - 0.01;
  const hv = Math.min(v1 + C, roof);
  if (hv - v1 > 0.03) face(a, b, v1, hv);
  const legTop = Math.min(v1, roof);
  if (legTop < 0.3) return;
  if (u0 - a > 0.03) face(a, u0, 0, legTop);
  if (b - u1 > 0.03) face(u1, b, 0, legTop);
}

function dormerSteps(B, room, level, y0, g, regions, cls) {
  const [b0, b1, b2, b3] = g.box;                        // outer front, outer front, inner, inner
  const sides = [[b3, b0, [-1, 0]], [b1, b2, [1, 0]], [b2, b3, [0, 1]]];   // x0, x1 and the inner end
  for (const [p, q, out] of sides) {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (len < 1e-6) continue;
    const d = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
    const at = (u) => [p[0] + d[0] * u, p[1] + d[1] * u];
    // the side's crossings of the room's outline, and where either ceiling bends along it
    const us = breaksAlong(regions, p, d, len);
    const poly = room.polygon;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const ex = b[0] - a[0], ez = b[1] - a[1], den = d[0] * ez - d[1] * ex;
      if (Math.abs(den) < 1e-12) continue;
      const u = ((a[0] - p[0]) * ez - (a[1] - p[1]) * ex) / den;
      const w = ((a[0] - p[0]) * d[1] - (a[1] - p[1]) * d[0]) / den;
      if (u > 1e-9 && u < len - 1e-9 && w >= -1e-9 && w <= 1 + 1e-9) us.push(u);
    }
    us.sort((a, b) => a - b);
    for (let k = 0; k + 1 < us.length; k++) {
      const u0 = us[k], u1 = us[k + 1];
      if (u1 - u0 < 1e-6) continue;
      const m = at((u0 + u1) / 2);
      if (!strictlyInside(m, poly, 1e-6)) continue;
      const beyond = regionAt(regions, m[0] + out[0] * 1e-6, m[1] + out[1] * 1e-6);
      if (beyond === g) continue;
      const t0 = valueIn(g, ...at(u0)), t1 = valueIn(g, ...at(u1));
      const r0 = valueIn(beyond, ...at(u0)), r1 = valueIn(beyond, ...at(u1));
      // split where the two ceilings cross; each part faces the side whose ceiling is lower
      const cuts = [u0];
      const c0 = t0 - r0, c1 = t1 - r1;
      if ((c0 > 0 && c1 < 0) || (c0 < 0 && c1 > 0)) cuts.push(u0 + (u1 - u0) * c0 / (c0 - c1));
      cuts.push(u1);
      for (let j = 0; j + 1 < cuts.length; j++) {
        const ua = cuts[j], ub = cuts[j + 1];
        const lerp = (v0, v1, u) => v0 + (v1 - v0) * (u - u0) / (u1 - u0);
        const ta = lerp(t0, t1, ua), tb = lerp(t0, t1, ub), ra = lerp(r0, r1, ua), rb = lerp(r0, r1, ub);
        const dormerHigher = ta + tb > ra + rb;
        const q2 = [[ua, Math.min(ta, ra)], [ub, Math.min(tb, rb)], [ub, Math.max(tb, rb)], [ua, Math.max(ta, ra)]];
        const n = dormerHigher ? out : [-out[0], -out[1]];
        B.poly(cls, level, q2.map(([u, v]) => { const [x, z] = at(u); return [x, y0 + v, z]; }), q2, [n[0], 0, n[1]], TAG.ceiling);
      }
    }
  }
}

/**
 * Whether the line w across a flight (its side), from a0 to a1 along it, lies on the edges of a room
 * polygon for at least nine tenths of its length: a side against the room's wall.
 */
export function alongWall(polygon, alongX, w, a0, a1, eps = 1e-3) {
  const lo = Math.min(a0, a1), hi = Math.max(a0, a1);
  if (!(hi - lo > 1e-6) || !Array.isArray(polygon)) return false;
  let covered = 0;
  for (let i = 0; i < polygon.length; i++) {
    const p = polygon[i], q = polygon[(i + 1) % polygon.length];
    const pw = alongX ? p[1] : p[0], qw = alongX ? q[1] : q[0];
    if (Math.abs(pw - w) > eps || Math.abs(qw - w) > eps) continue;
    const pa = alongX ? p[0] : p[1], qa = alongX ? q[0] : q[1];
    covered += Math.max(0, Math.min(hi, Math.max(pa, qa)) - Math.max(lo, Math.min(pa, qa)));
  }
  return covered >= 0.9 * (hi - lo);
}

/**
 * T-4075: a flight's nosings and, on each side not run along a wall, its balustrade: a newel on
 * the first tread, a handrail RAIL.height_m above the line of the nosings up to the head, and two
 * square balusters a tread. Sizes are the plain stair of a builder's manual of the day.
 */
export const RAIL = { nose_m: 0.025, nose_t_m: 0.025, inset_m: 0.05, height_m: 0.86, rail_w_m: 0.06, rail_h_m: 0.05,
  bal_m: 0.032, newel_m: 0.09, newel_h_m: 1.05 };

/** A box in a flight's frame: a from a0 to a1, w from wa to wb, its bottom and top straight lines in a. */
function stairBox(quad, P, N, a0, a1, wa, wb, yb0, yb1, yt0, yt1) {
  const up = (dy, da) => { const l = Math.hypot(dy, da); return [-dy / l, da / l]; };
  const [ta, ty] = up(yt1 - yt0, a1 - a0), [ba, by] = up(yb1 - yb0, a1 - a0);
  quad([P(a0, yt0, wa), P(a1, yt1, wa), P(a1, yt1, wb), P(a0, yt0, wb)], [[a0, wa], [a1, wa], [a1, wb], [a0, wb]], N(ta, ty, 0));
  quad([P(a0, yb0, wa), P(a1, yb1, wa), P(a1, yb1, wb), P(a0, yb0, wb)], [[a0, wa], [a1, wa], [a1, wb], [a0, wb]], N(-ba, -by, 0));
  quad([P(a0, yb0, wa), P(a0, yb0, wb), P(a0, yt0, wb), P(a0, yt0, wa)], [[wa, yb0], [wb, yb0], [wb, yt0], [wa, yt0]], N(-1, 0, 0));
  quad([P(a1, yb1, wa), P(a1, yb1, wb), P(a1, yt1, wb), P(a1, yt1, wa)], [[wa, yb1], [wb, yb1], [wb, yt1], [wa, yt1]], N(1, 0, 0));
  for (const [w, nw] of [[wa, -1], [wb, 1]]) {
    quad([P(a0, yb0, w), P(a1, yb1, w), P(a1, yt1, w), P(a0, yt0, w)], [[a0, yb0], [a1, yb1], [a1, yt1], [a0, yt0]], N(0, 0, nw));
  }
}

function balustrade(quad, P, N, n, r, t, run, wc, bars = quad) {
  const pitch = (a) => r + a * r / t, R = RAIL;
  const n0 = 0.01, n1 = n0 + R.newel_m, hn = R.newel_m / 2;
  stairBox(bars, P, N, n0, n1, wc - hn, wc + hn, r, r, r + R.newel_h_m, r + R.newel_h_m);
  const top = (a) => pitch(a) + R.height_m, hr = R.rail_w_m / 2;
  stairBox(quad, P, N, n1, run, wc - hr, wc + hr, top(n1) - R.rail_h_m, top(run) - R.rail_h_m, top(n1), top(run));
  const hb = R.bal_m / 2;
  for (let i = 0; i < n - 1; i++) {
    for (const f of [0.3, 0.75]) {
      const a = i * t + f * t;
      if (a - hb < n1 + 0.02) continue;
      const yb = (i + 1) * r, yt = top(a) - R.rail_h_m;
      stairBox(bars, P, N, a - hb, a + hb, wc - hb, wc + hb, yb, yb, yt, yt);
    }
  }
}

// T-4088. The walk grid already holds a visitor back from these drops. Return
// the handrail round the well on the landing, leaving the head of the flight
// clear. The landing owns these pieces so hiding the room below keeps them.
function landingRail(B, room, y, { alongX, box, dir }) {
  const R = RAIL, i = alongX ? 0 : 1;
  const foot = box[dir > 0 ? i : i + 2], head = box[dir > 0 ? i + 2 : i];
  const w0 = box[1 - i], w1 = box[3 - i];
  const P = (a, h, w) => alongX ? [a, y + h, w] : [w, y + h, a];
  const N = (a, h, w) => alongX ? [a, h, w] : [w, h, a];
  const quad = (pts, uv, n) => B.poly(STAIR_CLASS, room.level, pts, uv, n, TAG.stair);
  // One square newel per corner, slightly out on the floor so the balusters
  // stand on the landing. The two head posts meet the flight's sloping rails.
  const off = 0.02, post = R.newel_m / 2, top = R.height_m;
  const end = foot - dir * off, start = head + dir * off;
  const beam = (a0, a1, w0, w1, low, high) =>
    stairBox(quad, P, N, a0, a1, w0, w1, low, low, high, high);
  const span = (cross, lo, hi, centre) => {
    const part = (a, b, half, low, high) => cross
      ? beam(centre - half, centre + half, a, b, low, high)
      : beam(a, b, centre - half, centre + half, low, high);
    const under = top - R.rail_h_m;
    part(lo, hi, R.rail_w_m / 2, under, top);
    const count = Math.ceil((hi - lo) / 0.14), half = R.bal_m / 2;
    for (let k = 1; k < count; k++) {
      const at = lo + k * (hi - lo) / count;
      part(at - half, at + half, half, 0, under);
    }
  };
  const back = !alongWall(room.polygon, !alongX, foot, w0, w1);
  for (const [w, sign] of [[w0, -1], [w1, 1]]) {
    if (alongWall(room.polygon, alongX, w, foot, head)) continue;
    const centre = w + sign * off;
    for (const a of back ? [start, end] : [start]) {
      beam(a - post, a + post, centre - post, centre + post, 0, R.newel_h_m);
      const cap = post + 0.014;
      beam(a - cap, a + cap, centre - cap, centre + cap, R.newel_h_m, R.newel_h_m + 0.028);
    }
    const a = start - dir * post, b = back ? end + dir * post : foot;
    span(false, Math.min(a, b), Math.max(a, b), centre);
  }
  if (back) span(true, w0 - off + post, w1 + off - post, end);
}

function emitFlight(B, s, below, above, levels, stairs, finish, soffit = WELL_CLASS) {
  const lvA = levels[below.level], lvB = levels[above.level];
  const H = lvB.floor_m - lvA.floor_m, n = s.risers, r = H / n, t = s.tread_m, run = (n - 1) * t;
  const { alongX, box, dir } = flightDirection(s, below, above, stairs);
  const foot = dir > 0 ? (alongX ? box[0] : box[1]) : (alongX ? box[2] : box[3]);
  const w0 = alongX ? box[1] : box[0], w1 = alongX ? box[3] : box[2];
  const y0 = lvA.floor_m, L = below.level;
  // local (a along the flight from its foot, y up, w across) to the plan's frame
  const P = (a, y, w) => (alongX ? [foot + dir * a, y0 + y, w] : [w, y0 + y, foot + dir * a]);
  const N = (na, ny, nw) => (alongX ? [dir * na, ny, nw] : [nw, ny, dir * na]);
  // Leave the rails and strings in their dark joinery. A hotel's step faces
  // reuse the floor batches, with the boards running across the flight.
  const quad = (pts, uvs, nrm, tint) => B.poly(tint ? finish.cls : STAIR_CLASS, L, pts, uvs, nrm, TAG.stair, tint);
  for (let i = 0; i < n; i++) {                 // risers, the last one up to the floor above
    const a = i * t;
    quad([P(a, i * r, w0), P(a, i * r, w1), P(a, (i + 1) * r, w1), P(a, (i + 1) * r, w0)],
      [[w0, i * r], [w1, i * r], [w1, (i + 1) * r], [w0, (i + 1) * r]], N(-1, 0, 0), finish?.riser);
  }
  const nose = RAIL.nose_m, nt = Math.min(RAIL.nose_t_m, r / 2);
  for (let i = 0; i < n - 1; i++) {             // treads, each with a rounded-off nosing over its riser
    const y = (i + 1) * r, a0 = i * t - nose, a1 = (i + 1) * t;
    const uv = finish ? [[w0, a0], [w0, a1], [w1, a1], [w1, a0]] : [[a0, w0], [a1, w0], [a1, w1], [a0, w1]];
    quad([P(a0, y, w0), P(a1, y, w0), P(a1, y, w1), P(a0, y, w1)], uv, N(0, 1, 0), finish?.tread);
    quad([P(a0, y - nt, w0), P(a0, y - nt, w1), P(a0, y, w1), P(a0, y, w0)],
      [[w0, y - nt], [w1, y - nt], [w1, y], [w0, y]], N(-1, 0, 0), finish?.lip);
    quad([P(a0, y - nt, w0), P(a0 + nose, y - nt, w0), P(a0 + nose, y - nt, w1), P(a0, y - nt, w1)],
      [[a0, w0], [a0 + nose, w0], [a0 + nose, w1], [a0, w1]], N(0, -1, 0), finish?.riser);
  }
  // the strings: the steps above, the soffit below, parallel to the line of the steps
  const aSoffit = Math.min(SOFFIT_M * t / r, run / 2);
  const side = [[0, 0]];
  for (let i = 0; i < n - 1; i++) side.push([i * t, (i + 1) * r], [(i + 1) * t, (i + 1) * r]);
  side.push([run, (n - 1) * r - SOFFIT_M], [aSoffit, 0]);
  for (const [w, nw] of [[w0, -1], [w1, 1]]) {
    // T-4075: a string run along the room's wall is hidden by it, and its face would lie in the plane
    // of the wall the next room sees (the two flickered there); only an open side is drawn
    if (alongWall(below.polygon, alongX, w, foot, foot + dir * run)) continue;
    // T-4090: a finish may tint the strings, newel and balusters too (the Chamber's iron stairways)
    for (const tri of triangulate(side)) quad(tri.map(([a, y]) => P(a, y, w)), tri, N(0, 0, nw), finish?.string);
    balustrade(quad, P, N, n, r, t, run, w - nw * RAIL.inset_m,   // an open side gets a rail
      finish?.baluster ? (pts, uvs, nrm) => quad(pts, uvs, nrm, finish.baluster) : quad);
  }
  // T-4075 (critic round 1, "the stair reads as a slab"): the soffit and its head are lathed and
  // plastered, as a flight over a hall was, so it reads as the stair's underside, not a block of wood
  const plaster = (pts, uvs, nrm) => B.poly(soffit, L, pts, uvs, nrm, TAG.stair);
  const sa = run - aSoffit, sy = (n - 1) * r - SOFFIT_M, sl = Math.hypot(sa, sy);
  plaster([P(aSoffit, 0, w0), P(aSoffit, 0, w1), P(run, sy, w1), P(run, sy, w0)],
    [[0, w0], [0, w1], [sl, w1], [sl, w0]], N(sy / sl, -sa / sl, 0));
  plaster([P(run, sy, w0), P(run, sy, w1), P(run, (n - 1) * r, w1), P(run, (n - 1) * r, w0)],
    [[w0, sy], [w1, sy], [w1, (n - 1) * r], [w0, (n - 1) * r]], N(1, 0, 0));
}

/**
 * T-4090: the steps of a sunk room (T-4100), tread by tread as walk.mjs bakes them: a step's
 * height falls one riser for each tread_m away from the walked portals they meet, from one riser
 * below the level's floor at the portal to the room's own floor. Each tread is its outline's strip
 * that distance band covers (a rectangle of steps along one edge), with its riser.
 */
function drawSunkSteps(B, r, y0, sunk, portals, tag) {
  const st = r.steps, n = st.risers, t = st.tread_m, rise = sunk / n;
  const xs = st.polygon.map((p) => p[0]), zs = st.polygon.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const edges = portals.filter((p) => p.rooms.includes(r.id) && !p.rooms.includes('outside') && p.kind !== 'window'
    && p.edge.every(([x, z]) => x >= x0 - 0.02 && x <= x1 + 0.02 && z >= z0 - 0.02 && z <= z1 + 0.02));
  if (!edges.length) return;
  const [[ax, az], [bx, bz]] = edges[0].edge;
  const alongX = Math.abs(bx - ax) >= Math.abs(bz - az);
  // the distance from the portal's line runs across the outline, from the side the portal is on
  const top = alongX ? (Math.abs(az - z0) < Math.abs(az - z1) ? z0 : z1) : (Math.abs(ax - x0) < Math.abs(ax - x1) ? x0 : x1);
  const far = alongX ? (top === z0 ? z1 : z0) : (top === x0 ? x1 : x0), dir = Math.sign(far - top);
  const quad = (a, b, c, d) => [a, b, c, d];
  for (let k = 1; k <= n; k++) {
    const d0 = (k - 1) * t, d1 = k === n ? Math.abs(far - top) : k * t;
    if (d0 >= Math.abs(far - top) - 1e-6) break;
    const y = y0 + sunk - rise * k, yUp = y + rise;
    const w0 = top + dir * d0, w1 = top + dir * d1;
    const tread = alongX ? quad([x0, w0], [x1, w0], [x1, w1], [x0, w1]) : quad([w0, z0], [w1, z0], [w1, z1], [w0, z1]);
    if (k < n) B.poly('grained_wood', r.level, tread.map(([x, z]) => [x, y, z]), tread, [0, 1, 0], tag.stair);
    // the riser at the tread's near edge, facing down the steps
    const face = alongX ? [[x0, y], [x1, y], [x1, yUp], [x0, yUp]] : [[z0, y], [z1, y], [z1, yUp], [z0, yUp]];
    const nrm = alongX ? [0, 0, dir] : [dir, 0, 0];
    // the top riser stands against the wall under the doorway's sill, a hair in front of it
    const at = k === 1 ? w0 + dir * BACK_SET_M : w0;
    B.poly('grained_wood', r.level, face.map(([u, v]) => (alongX ? [u, v, at] : [at, v, u])), face, nrm, tag.stair);
  }
}

/**
 * Assemble one plan. payload: { plan, template, finishes, debug }.
 *   template  the building's kit template (data/context/<year>/kit.json), for the roof over
 *             a level under the roof; without it such a ceiling is drawn flat.
 *   finishes  { kind: { floor, walls, ceiling, windows } } from the room library (finishesOf).
 * Answers also `daylight` (T-4071): the panes of every outside window and the floors and walls
 * of the rooms they light, for daylight.mjs; null where no room has an outside window. And
 * `windows`: each outside window as drawn (its edge, sill, spring and crown, head, lights,
 * meeting rail, the panes its bars make and its dressing), which the critic reads.
 *   debug     also answer a surface tag per triangle (TAG), for the tests.
 *   cells     T-4069: one part per room rather than per level, each class answering `cells`
 *             (the room's index in plan.rooms, per part), so a room can be hidden whole (portal
 *             culling, cells.mjs). A flight and its well's slab are its foot room's.
 */
export function assembleInterior({ plan, template = null, finishes = {}, debug = false, cells = false }) {
  const B = new Builder(debug, cells);
  const landmarkTimber = plan.kit === 'landmark' && plan.year === 1871;
  const crosby = plan.building === 'crosbys_opera_house_1871';
  const hotel = hotelPatterns(plan.building, plan);
  let dwelling = false;   // T-4581: some room of a house took its carpet or paper (dwellingFinish)
  const roomIndex = new Map(plan.rooms.map((r, i) => [r.id, i]));
  const levels = plan.levels;
  const rooms = new Map(plan.rooms.map((r) => [r.id, r]));
  const stairs = plan.stairs ?? [];
  const portals = (plan.portals ?? []).filter((p) => p.kind !== 'blind' && p.kind !== 'stair_well' && (p.kind !== 'void' || voidWall(plan, p)));
  const notes = [];
  const regionsOf = new Map();
  // T-4071: each outside window's glazing as the town paints it, and what the sun can reach
  const glazings = windowsOf(plan, template);
  const daylight = { panes: [], receivers: [] };
  const windows = [];
  for (const r of plan.rooms) {
    const lv = levels[r.level];
    if (lv.roof !== undefined && !template) notes.push(`room ${r.id}: no template given, its ceiling under the roof is drawn flat`);
    regionsOf.set(r.id, ceilingPlanes(r, lv, template, plan.footprint));
  }

  for (const r of plan.rooms) {
    // T-4090: a sunk room (T-4100) stands sunk_m below its level, and its steps climb to the floor
    const sunk = r.sunk_m > 0 ? r.sunk_m : 0;
    const lv = levels[r.level], L = r.level, y0 = lv.floor_m - sunk;
    B.cell = roomIndex.get(r.id);
    B.walls = outwardWalls(r.polygon);
    B.planes = new Planes(TRIM_STEP_M);
    if (sunk && r.steps?.polygon) drawSunkSteps(B, r, y0, sunk, plan.portals ?? [], TAG);
    if (r.platform) drawStage(B, r, y0, TAG);
    const finish = hotel ? hotelFinish(r) : crosby ? houseFinish(r) : dwellingFinish(r, finishes);
    if (!hotel && !crosby && finish) dwelling = true;
    if (crosby) drawCrosbyDecor(B, plan, r, TAG);
    if (crosby) drawCrosbyRoomsDecor(B, plan, r, TAG);
    drawCivicDecor(B, plan, r, TAG);
    drawWorksDecor(B, plan, r, TAG);
    drawCommerceDecor(B, plan, r, TAG);
    drawChurchDecor(B, plan, r, TAG);
    if (hotel) drawGuestDecor(B, plan, r, TAG);
    if (hotel) drawHotelPublicDecor(B, plan, r, TAG);
    const tris = triangulate(r.polygon);
    // the floor, with the well of every flight that arrives in this room cut out
    let floor = tris;
    for (const s of stairs) if (s.to?.room === r.id) floor = subtract(floor, s.polygon);
    const fc = finish?.floorClass ?? (finish?.floor && finish.floor !== PATTERN.parquet
      ? 'textile' : classOf(finishes, r.kind, 'floor'));
    for (const poly of floor) B.poly(fc, L, poly.map(([x, z]) => [x, y0, z]), poly, [0, 1, 0], TAG.floor, null, finish?.floor);
    for (const poly of floor) daylight.receivers.push({ room: r.id, level: L, cls: fc, floor: true, y0, poly,
      ...(finish?.floor ? { pattern: finish.floor } : {}) });
    // the ceiling, open over every flight that leaves this room
    const regions = regionsOf.get(r.id);
    if (r.ceiling?.form !== 'void') {
      let ceil = tris;
      for (const s of stairs) if (s.from?.room === r.id) ceil = subtract(ceil, s.polygon);
      const cc = classOf(finishes, r.kind, 'ceiling');
      if (hotel && finish) ceilingRoses(B, plan, r, cc, y0, regions, stairs);
      for (const { poly, plane } of ceilingPieces(ceil, regions)) {
        const len = Math.hypot(plane[0], 1, plane[1]);
        B.poly(cc, L, poly.map(([x, z]) => [x, y0 + planeAt(plane, x, z), z]), poly,
          [plane[0] / len, -1 / len, plane[1] / len], TAG.ceiling, null, 0, 0, coveNormals(r.ceiling, plane, poly));
      }
    }
    // an open-joisted room shows the joists under the boards of the floor above (T-4075)
    if (r.ceiling?.form === 'open_joists') joists(B, r, L, y0, regions, stairs.filter((s) => s.from?.room === r.id), classOf(finishes, r.kind, 'ceiling'));
    // where a dormer's ceiling meets the roof's, the step between them
    if (r.ceiling?.form !== 'void') for (const g of regions) if (g.dormer) dormerSteps(B, r, L, y0, g, regions, classOf(finishes, r.kind, 'ceiling'));
    // the walls, each edge of the outline, with every opening along it cut through
    const wc = (!hotel && !crosby && finish?.wallClass) || classOf(finishes, r.kind, 'walls');   // T-4583: a 1904 finish names the scan it lies over
    const ccw = signedArea(r.polygon) > 0;
    const m = r.polygon.length;
    for (let i = 0; i < m; i++) {
      const p = r.polygon[i], q = r.polygon[(i + 1) % m];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (len < 1e-6) continue;
      const d = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
      const inward = ccw ? [-d[1], d[0]] : [d[1], -d[0]];
      // only a blank side wall is a party wall: one with a window or door in it faces open ground
      const inset = wallFaceInset(plan, r, i);
      const pw = [p[0] + inward[0] * inset, p[1] + inward[1] * inset];   // where the wall's face is drawn
      const at = (u) => [pw[0] + d[0] * u, pw[1] + d[1] * u];
      // the wall rises to the ceiling, in strips between where the ceiling bends or steps
      const cuts = breaksAlong(regions, p, d, len);
      let strips = [];
      for (let k = 0; k + 1 < cuts.length; k++) {
        const u0 = cuts[k], u1 = cuts[k + 1];
        const g = regionAt(regions, ...at((u0 + u1) / 2));
        strips.push([[u0, 0], [u1, 0], [u1, valueIn(g, ...at(u1))], [u0, valueIn(g, ...at(u0))]]);
      }
      // the openings along this edge, in the wall's own (u along it, v up) frame
      for (const o of portals) {
        if (!o.rooms.includes(r.id)) continue;
        if (!(onSegment(o.edge[0], p, q, 0.01) && onSegment(o.edge[1], p, q, 0.01))) continue;
        const ua = (o.edge[0][0] - p[0]) * d[0] + (o.edge[0][1] - p[1]) * d[1];
        const ub = (o.edge[1][0] - p[0]) * d[0] + (o.edge[1][1] - p[1]) * d[1];
        const u0 = Math.max(0, Math.min(ua, ub)), u1 = Math.min(len, Math.max(ua, ub));
        // T-4080: a void's sill and head are over the gallery's floor, the higher of the two
        // a sunk room's openings into its neighbours stand over their (the level's) floor; a door
        // out stands on its own
        const lift = o.kind === 'void' ? Math.max(...o.rooms.map((id) => levels[rooms.get(id).level].floor_m)) - y0
          : sunk && !o.rooms.includes('outside') ? sunk : 0;
        // A ground-level open bay below a gallery stops at the soffit. Cutting to
        // the multi-storey hall's own ceiling would take out the balcony fronts.
        const openHead = r.spans_levels ? o.head_m : 1e4;
        const v0 = o.kind === 'open' ? -1 : o.sill_m + lift, v1 = o.kind === 'open' ? openHead : o.head_m + lift;
        // T-4071: a window to the outside, drawn as the town paints it (window.mjs)
        if (o.kind === 'window' && o.rooms.includes('outside')) {
          const g = regionAt(regions, ...at((u0 + u1) / 2));
          const top = Math.min(valueIn(g, ...at(u0)), valueIn(g, ...at(u1)));
          const ex = o.exterior ? glazings.get(`${o.exterior.side}/${o.exterior.floor}/${o.exterior.bay}`) : null;
          const wf = finishes?.[r.kind]?.walls;
          const w = drawWindow({
            put: (cls, pts, uvs, nrm, tag, tint, normals, pattern) => B.poly(cls, L, pts, uvs, nrm, tag, tint, pattern ?? 0, 0, normals),
            curtain: finish?.curtain,
            p: pw, d, n: inward, y0, u0, u1, sill: v0, head: v1, top, span: [0, len], glazing: ex ?? PLAIN,
            wallClass: wc === 'wainscot' ? 'lime_plaster' : wc, fine: FINE_WALLS.has(wf),
            sashClass: FINE_WALLS.has(wf) ? 'grained_wood' : 'pine_boards',
            dressing: finish?.windows ?? finishes?.[r.kind]?.windows ?? null, seed: `${plan.building ?? ''}/${o.id}`,
            tags: { sash: TAG.sash, trim: TAG.trim, dressing: TAG.dressing, glass: TAG.glass, wall: TAG.wall },
            clear: clearOf(plan.slots, r.id, pw, d, inward, y0),
          });
          strips = subtractConvex(strips, w.cut);
          windows.push({ portal: o.id, room: r.id, level: L, exterior: o.exterior ?? null, kind: ex?.kind ?? 'plain',
            edge: [at(u0), at(u1)].map(([x, z]) => [round3(x), round3(z)]), sill_m: round3(w.form.sill), crown_m: round3(w.form.crown),
            spring_m: round3(w.form.spring), head: w.form.head, lights: w.form.lights, meeting: w.form.meeting, panes: w.lights,
            dressed: w.dressed });
          // T-4080: a room that is not convex shades its own floor and walls (daylight.mjs)
          const bent = convex(r.polygon) ? null : r.polygon;
          for (const pane of w.panes) daylight.panes.push({ room: r.id, level: L, window: o.id, n: inward,
            pts: pane.map(([u, v]) => { const [x, z] = at(u); return [x, y0 + v, z]; }), ...(bent ? { outline: bent } : {}) });
          continue;
        }
        strips = subtractConvex(strips, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
        // T-4075: a door's casing on this room's side: two legs and a head, a little prouder than the skirting
        if (CASED.has(o.kind)) {
          const wf = finishes?.[r.kind]?.walls;
          casing((pts, uvs, nrm) => B.poly(FINE_WALLS.has(wf) ? 'grained_wood' : 'pine_boards', L, pts, uvs, nrm, TAG.trim),
            at, inward, y0, u0, u1, v1, len, (u) => valueIn(regionAt(regions, ...at(u)), ...at(u)), landmarkTimber);
        }
        // glass in a window between two rooms, once, facing the first room it opens from
        if (o.kind === 'window' && o.rooms.find((x) => x !== 'outside') === r.id) {
          const g = regionAt(regions, ...at((u0 + u1) / 2));
          const top = Math.min(v1, valueIn(g, ...at(u0)), valueIn(g, ...at(u1)));
          if (top > v0 + 1e-6) {
            const g = [[u0, v0], [u1, v0], [u1, top], [u0, top]];
            B.poly('glass', L, g.map(([u, v]) => { const [x, z] = at(u); return [x, y0 + v, z]; }), g, [inward[0], 0, inward[1]], TAG.glass);
          }
        }
      }
      const put = (cls, poly, pattern) => B.poly(cls, L, poly.map(([u, v]) => { const [x, z] = at(u); return [x, y0 + v, z]; }),
        poly, [inward[0], 0, inward[1]], TAG.wall, null, pattern);
      const receiver = (cls, poly, pattern) => {
        if (poly.length >= 3 && area2(poly) > AREA_EPS) daylight.receivers.push({
          room: r.id, level: L, cls, floor: false, y0, p: pw, d, n: inward, poly, ...(pattern ? { pattern } : {}),
        });
      };
      for (const s of strips) {
        if (finish?.wall && finish.dado === false) {
          // T-4581: a papered wall, papered from the skirting up
          put(wc, s, finish.wall);
          receiver(wc, s, finish.wall);
          continue;
        }
        if (finish?.wall) {
          // Sunlight follows the same cut as the wall so each side of the rail keeps its print.
          const lo = clip(s, [0, -1, REPEAT_M]), hi = clip(s, [0, 1, -REPEAT_M]);
          const panel = finish.panel ?? PATTERN.walnut, pc = finish.panelClass ?? 'grained_wood';
          put(pc, lo, panel);
          receiver(pc, lo, panel);
          put(wc, hi, finish.wall);
          receiver(wc, hi, finish.wall);
          continue;
        }
        receiver(wc, s);
        if (wc === 'wainscot') {
          const lo = clip(s, [0, -1, WAINSCOT_M]), hi = clip(s, [0, 1, -WAINSCOT_M]);
          if (lo.length && area2(lo) > AREA_EPS) put('grained_wood', lo);
          if (hi.length && area2(hi) > AREA_EPS) put('lime_plaster', hi);
        } else put(wc, s);
      }
      // the skirting: the strips' foot, stood proud of the wall, with its top; cut where they are
      const skirtCls = 'pine_boards';   // the floors' class: no draw of its own
      // drawn a hair prouder than the 2 cm trim boards, so the two never share a face
      const sh = SKIRTING.height_m, so = SKIRTING.proud_m + 0.0014;
      const off = (u, v, o) => { const [x, z] = at(u); return [x + inward[0] * o, y0 + v, z + inward[1] * o]; };
      // The skirting is continuous across the strips a window cut out of
      // this wall. Use the same coordinates at the join with its top.
      const [su, sv] = landmarkTimber ? timberStart(off(len / 2, 0, so), sh) : [0, 0];
      for (const s of strips) {
        const sk = clip(s, [0, -1, sh]);
        if (sk.length < 3 || area2(sk) <= AREA_EPS) continue;
        B.poly(skirtCls, L, sk.map(([u, v]) => off(u, v, so)),
          landmarkTimber ? sk.map(([u, v]) => [u + su, v + sv]) : sk, [inward[0], 0, inward[1]], TAG.skirting);
        const top = sk.filter(([, v]) => Math.abs(v - sh) < 1e-6).map(([u]) => u);
        if (top.length < 2) continue;
        const u0 = Math.min(...top), u1 = Math.max(...top);
        if (u1 - u0 < 1e-3) continue;
        const rim = landmarkTimber ? sv + sh + so : 0, edge = landmarkTimber ? sv + sh : so;
        B.poly(skirtCls, L, [off(u0, sh, 0), off(u1, sh, 0), off(u1, sh, so), off(u0, sh, so)],
          [[u0 + su, rim], [u1 + su, rim], [u1 + su, edge], [u0 + su, edge]], [0, 1, 0], TAG.skirting);
      }
      // T-4075 (critic round 1, "no cornice"): in a finished room, a plaster cove where the wall meets a flat
      // plastered ceiling, in the ceiling's class, run the wall's length under the ceiling. Where a window's
      // casing or a door's head rises near the ceiling the wall's whole cornice is made shallower
      // to clear it, and a wall with less than CORNICE.least_m clear under its ceiling has none.
      if (FINE_WALLS.has(finishes?.[r.kind]?.walls) && r.ceiling?.form !== 'void' && r.ceiling?.form !== 'open_joists' && strips.length) {
        const cc = classOf(finishes, r.kind, 'ceiling');
        const g = regionAt(regions, ...at(len / 2));
        const top = valueIn(g, ...at(0));
        // nor along a wall something hangs up in its band against, on either side (a works floor's line
        // shafting on its hangers, a room's or its neighbour's)
        const hungHigh = (plan.slots ?? []).some((sl) => {
          if (sl.anchor !== 'hung' || levels[rooms.get(sl.room)?.level]?.floor_m !== y0) return false;
          if ((sl.mount_m ?? 0) + (sl.height_m ?? 0) < top - CORNICE.depth_m - 0.05) return false;
          const rx = sl.at[0] - p[0], rz = sl.at[1] - p[1], along = rx * d[0] + rz * d[1], away = Math.abs(rx * inward[0] + rz * inward[1]);
          const reach = Math.hypot(...(sl.footprint ?? [0, 0])) / 2 + CORNICE.proud_m + 0.05;
          return along > -reach && along < len + reach && away < reach;
        });
        const flat = !hungHigh && Math.abs(valueIn(g, ...at(len)) - top) < 1e-3 && regions.length === 1;
        let ua = Infinity, ub = -Infinity, clear = Infinity;
        for (const st of flat ? strips : []) {
          const xs = st.filter(([, v]) => Math.abs(v - top) < 1e-4).map(([u]) => u);
          if (xs.length < 2) continue;
          ua = Math.min(ua, ...xs); ub = Math.max(ub, ...xs);
          clear = Math.min(clear, top - Math.min(...st.map(([, v]) => v)));
        }
        // a span of the wall's head the strips leave out (an opening up to the ceiling) breaks it
        const heads = (flat ? strips : []).map((st) => st.filter(([, v]) => Math.abs(v - top) < 1e-4).map(([u]) => u))
          .filter((xs) => xs.length >= 2).map((xs) => [Math.min(...xs), Math.max(...xs)]).sort((p, q) => p[0] - q[0]);
        const runs = [];
        for (const [h0, h1] of heads) {
          const last = runs[runs.length - 1];
          if (last && h0 <= last[1] + 0.02) last[1] = Math.max(last[1], h1); else runs.push([h0, h1]);
        }
        const k = Math.min(1, (clear - 0.02) / CORNICE.depth_m);
        if (ub - ua > 0.05 && CORNICE.depth_m * k >= CORNICE.least_m) {
          const ch = CORNICE.depth_m * k, cb = CORNICE.bed_m * k, cf = CORNICE.fascia_m, cp = CORNICE.proud_m * k;
          const l = Math.hypot(cp - cf, ch - cb), nCove = [inward[0] * (ch - cb) / l, -(cp - cf) / l, inward[1] * (ch - cb) / l];
          const y = (dv) => top + dv;
          // T-4581: the parlour paper's narrow border, under the cornice's bed, a hair proud of the paper
          if (finish?.border && finish.dado === false) {
            const b1 = y(-ch), b0 = b1 - BORDER_M;
            for (const st of strips) {
              const bd = clip(clip(st, [0, 1, -b0]), [0, -1, b1]);
              if (bd.length < 3 || area2(bd) <= AREA_EPS) continue;
              B.poly(wc, L, bd.map(([u, v]) => off(u, v, 0.003)), bd.map(([u, v]) => [u, v - b0]), [inward[0], 0, inward[1]], TAG.wall, null, finish.border);
            }
          }
          for (const [u0, u1] of runs) {
            if (u1 - u0 < 0.05) continue;
            // Narrow ochre and umber lines below the plaster cove.
            // Keep them within the same clearance as the plain fascia.
            if (hotel && finish) {
              const bands = [[0, 0.28, [87, 46, 23]], [0.28, 0.72, [232, 163, 77]],
                [0.72, 1, [122, 77, 43]]];
              for (const [a, b, tint] of bands) {
                const lo = y(-ch + a * cb), hi = y(-ch + b * cb);
                B.poly(cc, L, [off(u0, lo, cf), off(u1, lo, cf), off(u1, hi, cf), off(u0, hi, cf)],
                  [[u0, lo], [u1, lo], [u1, hi], [u0, hi]], [inward[0], 0, inward[1]], TAG.trim, tint);
              }
            }
            // the bed under the moulding, its fascia, and the cove up to the ceiling
            B.poly(cc, L, [off(u0, y(-ch), 0), off(u1, y(-ch), 0), off(u1, y(-ch), cf), off(u0, y(-ch), cf)],
              [[u0, 0], [u1, 0], [u1, cf], [u0, cf]], [0, -1, 0], TAG.trim);
            if (!(hotel && finish)) B.poly(cc, L, [off(u0, y(-ch), cf), off(u1, y(-ch), cf), off(u1, y(-ch + cb), cf), off(u0, y(-ch + cb), cf)],
              [[u0, 0], [u1, 0], [u1, cb], [u0, cb]], [inward[0], 0, inward[1]], TAG.trim);
            B.poly(cc, L, [off(u0, y(-ch + cb), cf), off(u1, y(-ch + cb), cf), off(u1, y(-0.002), cp), off(u0, y(-0.002), cp)],
              [[u0, 0], [u1, 0], [u1, ch - cb], [u0, ch - cb]], nCove, TAG.trim, null, 0, 0,
              // hollow, as a run cove is: it leaves the fascia facing the room and meets the ceiling facing down
              [[inward[0], 0, inward[1]], [inward[0], 0, inward[1]], [0, -1, 0], [0, -1, 0]]);
          }
        }
      }
    }
  }

  // stairs, and the slab's edge round each well between the ceiling below and the floor above
  for (const s of stairs) {
    const below = rooms.get(s.from?.room), above = rooms.get(s.to?.room);
    if (!below || !above) { notes.push(`stair ${s.id}: names a room the plan does not have`); continue; }
    B.cell = roomIndex.get(below.id);
    // T-4090: a plan's flight may carry its own finish (the Chamber of Commerce's iron stairways)
    // T-4529: in a boarded building (the elevator, a cottage) the flight's underside and the well's edge
    // are boards like its walls, not a white plaster slab
    const lined = classOf(finishes, below.kind, 'walls') === 'pine_boards' ? 'pine_boards' : WELL_CLASS;
    emitFlight(B, s, below, above, levels, stairs, (hotel && hotelStairFinish(plan.building, below.level)) || s.finish, lined);
    const fd = flightDirection(s, below, above, stairs);
    // T-4088 railed the hotels' wells; Kevin, 2026-12-17 ("I doubt the lack of railings"): every
    // building's well is railed on the landing, as a builder's stair of the day was
    B.cell = roomIndex.get(above.id);
    landingRail(B, above, levels[above.level].floor_m, fd);
    B.cell = roomIndex.get(below.id);
    if (below.ceiling?.form === 'void') continue;
    const regions = regionsOf.get(below.id);
    const yF = levels[above.level].floor_m, yB = levels[below.level].floor_m;
    const poly = s.polygon, ccw = signedArea(poly) > 0;
    // T-4075 (Kevin, 2026-12-11, "Flashy surface on the top step"): the flight's top riser stands on
    // the well's edge at its head, from its last tread up to the floor above; the slab's edge there
    // is drawn only below that riser, so the two never share a plane.
    const ax = fd.alongX ? 0 : 1;
    const headAt = (fd.dir > 0 ? (fd.alongX ? fd.box[0] : fd.box[1]) : (fd.alongX ? fd.box[2] : fd.box[3])) + fd.dir * (s.risers - 1) * s.tread_m;
    const riserFoot = yB + (yF - yB) * (s.risers - 1) / s.risers;
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (len < 1e-6) continue;
      const d = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
      const inward = ccw ? [-d[1], d[0]] : [d[1], -d[0]];
      const ya = yB + ceilingAt(regions, ...p), yb = yB + ceilingAt(regions, ...q);
      const atHead = Math.abs(p[ax] - headAt) < 1e-3 && Math.abs(q[ax] - headAt) < 1e-3;
      const yTop = atHead ? Math.min(yF, riserFoot) : yF;
      if (yTop - Math.max(ya, yb) < 1e-6) continue;
      B.poly(lined, below.level, [[p[0], ya, p[1]], [q[0], yb, q[1]], [q[0], yTop, q[1]], [p[0], yTop, p[1]]],
        [[0, ya], [len, yb], [len, yTop], [0, yTop]], [inward[0], 0, inward[1]], TAG.well);
    }
  }

  const classes = B.finish();
  // the daylight's panes and receivers only where a window lets the sun in (daylight.mjs)
  const sun = daylight.panes.length ? { panes: daylight.panes, receivers: daylight.receivers.filter((x) => daylight.panes.some((q) => q.room === x.room)) } : null;
  const mesh = { schema: MESH_SCHEMA, building: plan.building, kit: plan.kit, year: plan.year, classes, stats: statsOf(classes), notes, daylight: sun, windows };
  if (hotel || crosby || dwelling) {
    mesh.patterns = hotel ?? (crosby ? housePatterns() : dwellingPatterns(plan.building ?? ''));
    // The entire mip chain of the square array, including the 1x1 layer.
    const { size, depth } = mesh.patterns;
    mesh.stats.patternBytes = depth * 4 * (4 * size * size - 1) / 3;
    mesh.stats.bytes += mesh.stats.patternBytes;
  }
  return mesh;
}

const round3 = (v) => Math.round(v * 1000) / 1000 + 0;

/** Whether an outline turns one way at every corner. */
function convex(poly) {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], c = poly[(i + 2) % poly.length];
    const k = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(k) < 1e-9) continue;
    if (sign && Math.sign(k) !== sign) return false;
    sign = Math.sign(k);
  }
  return true;
}

/** T-4080: a void cut through the wall a gallery shares with a double-height room (plan.mjs). */
function voidWall(plan, p) {
  const [a, b] = (p.rooms ?? []).map((id) => plan.rooms.find((r) => r.id === id));
  if (!a || !b) return false;
  // The proscenium and lowest boxes open into the tall room on their own level.
  if (a.level === b.level) return !!(a.spans_levels || b.spans_levels);
  const [lo, hi] = a.level < b.level ? [a, b] : [b, a];
  return Number.isInteger(lo.spans_levels) && hi.level <= lo.level + lo.spans_levels;
}

/**
 * T-4071: whether a box along a wall is clear of the furniture of a room (T-4073's slots), for
 * window.mjs. The wall runs from `p` along `d`, `n` into the room, its floor at y0; the box is u
 * from ua to ub along it, v from va to vb up it, and from the wall to w out from it. A standing
 * piece fills its footprint from its floor to its height; a hung one is taken to fill its
 * height either side of where it is mounted, since the kit does not say which point that is.
 * A flat piece (a mat) is never in the way.
 */
export function clearOf(slots, roomId, p, d, n, y0) {
  const boxes = [];
  for (const s of slots ?? []) {
    if (s.room !== roomId || !(s.height_m > 0.03) || !s.footprint) continue;
    const f = (s.facing_deg * Math.PI) / 180, fn = [Math.cos(f), Math.sin(f)], fu = [-fn[1], fn[0]];
    const [w, dd] = s.footprint, us = [], ws = [];
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const x = s.at[0] + fu[0] * a * w / 2 + fn[0] * b * dd / 2, z = s.at[1] + fu[1] * a * w / 2 + fn[1] * b * dd / 2;
      us.push((x - p[0]) * d[0] + (z - p[1]) * d[1]);
      ws.push((x - p[0]) * n[0] + (z - p[1]) * n[1]);
    }
    const base = (s.floor_m ?? y0) - y0;
    const v = s.anchor === 'hung' ? [base + (s.mount_m ?? 1.5) - s.height_m, base + (s.mount_m ?? 1.5) + s.height_m] : [base, base + s.height_m];
    boxes.push({ u: [Math.min(...us), Math.max(...us)], w: [Math.min(...ws), Math.max(...ws)], v });
  }
  const E = 1e-3;
  return (ua, ub, va, vb, w) => !boxes.some((b) => b.u[0] < ub - E && b.u[1] > ua + E && b.v[0] < vb - E && b.v[1] > va + E
    && b.w[0] < w - E && b.w[1] > E);
}

/** Draw calls, multi-draw entries, triangles, vertices and bytes of an assembled interior. */
export function statsOf(classes) {
  const s = { drawCalls: classes.length, entries: 0, triangles: 0, vertices: 0, bytes: 0, byClass: {} };
  for (const c of classes) {
    const bytes = c.position.byteLength + c.normal.byteLength + c.uv.byteLength + c.index.byteLength + c.parts.byteLength
      + (c.cells?.byteLength ?? 0) + (c.color?.byteLength ?? 0) + (c.pattern?.byteLength ?? 0) + (c.finish?.byteLength ?? 0);
    s.entries += c.parts.length / 5;
    s.triangles += c.index.length / 3;
    s.vertices += c.position.length / 3;
    s.bytes += bytes;
    s.byClass[c.material] = { triangles: c.index.length / 3, bytes, parts: c.parts.length / 5 };
  }
  return s;
}

/** { kind: { floor, walls, ceiling } } from a room library, all a job needs of it. */
export function finishesOf(library) {
  const out = {};
  for (const [kind, k] of Object.entries(library.kinds ?? {})) {
    out[kind] = { ...k.finishes };
    if (k.windows) out[kind].windows = k.windows;   // T-4071: the room's window dressing
  }
  return out;
}

/** The distinct ArrayBuffers under every typed array in a result, for a transfer. */
export function transferablesOf(value, out = new Set()) {
  if (ArrayBuffer.isView(value)) out.add(value.buffer);
  else if (Array.isArray(value)) for (const v of value) transferablesOf(v, out);
  else if (value && typeof value === 'object') for (const v of Object.values(value)) transferablesOf(v, out);
  return out;
}
