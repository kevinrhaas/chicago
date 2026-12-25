// T-4069: portal culling between rooms.
//
// A building is one walkable space; its rooms are cells for drawing and lighting
// (docs/INTERIORS.md). The visitor is drawn the room the eye is in and the rooms seen from the
// eye through open portals, one after another: doorways, archways, sliding doors and open bays
// on a level, the windows between two rooms, and the well of a flight between two levels. From
// the street, a building's rooms are seen only through a street door whose leaf is open (the
// town paints its windows; docs/INTERIORS.md "The door transition").
//
// The test is made from the eye's point, in plan and in height. Each portal is the arc of plan
// directions from the eye that pass through it (a wall opening's edge, a well's outline), the
// range of plan distances at which they pass it, and the range of slopes (rise over plan
// distance) that meet it between its sill and head, or in its well between the ceiling below
// and the floor above. A room beyond is reached along the directions and slopes that pass every
// portal on the way, each portal no nearer than the one before it. A straight sightline through
// a wall opening crosses its edge in plan, and one through a well crosses its outline, in the
// order it meets them, at a height inside the opening, so the rooms found are never fewer than
// the eye can see; they may be more, since each range is taken whole across the portal. A
// portal within NEAR_M of the eye (the visitor standing in a doorway, on a flight) opens every
// direction and slope: both its rooms are the eye's.
//
// Whatever a room holds is culled with it: the assembler's parts are rooms (assemble.mjs
// `cells`), and `heldIn` keeps the slots, lamps and fittings (furnish.mjs, T-4073) of the rooms
// in view. An eye inside the building but in no room (a wall, the roof space, a flight seen
// from above) is drawn every room, and so is a plan of several parts (parts.mjs) until its parts
// are placed in one frame here.
//
// Pure: no three.js, no file access, no bare imports; it runs in a worker, the page or node.

import { PORTALS } from './plan.mjs';
import { strictlyInside, onBoundary } from './geometry.mjs';

export const CELLS = 'cells/1';
/** A portal this near the eye (m) opens every direction: the near plane's reach, 0.16 m, and the bob. */
export const NEAR_M = 0.35;
/** Each wall opening is widened by this much (m) at either end, and every arc by ARC_EPS (rad). */
export const GROW_M = 0.02;
export const ARC_EPS = 0.002;
/** A room's span runs this far (m) below its floor and above its ceiling, so the eye is never between two. */
export const SPAN_M = 0.3;
/** At most this many steps of the walk through the portals; past it, every room is drawn. */
export const MAX_STEPS = 4000;
/** The most a slab under a floor is taken to be (m), for the heights a well opens at. */
export const SLAB_M = 0.4;

const TAU = 2 * Math.PI;
const FULL = Object.freeze({ s: 0, w: TAU });
const mod = (a) => ((a % TAU) + TAU) % TAU;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Distance from p to the segment ab. */
function segDist(p, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz;
  const t = L2 < 1e-12 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L2));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz);
}
function polyDist(p, poly) {
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) d = Math.min(d, segDist(p, poly[i], poly[(i + 1) % poly.length]));
  return d;
}
const inside = (p, poly) => strictlyInside(p, poly, 1e-6) || onBoundary(p, poly, 1e-6);

/** The arc of directions from `eye` through the segment ab, widened GROW_M at each end. */
export function arcOfEdge(eye, a, b) {
  if (segDist(eye, a, b) < NEAR_M) return FULL;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
  const A = [a[0] - ux * GROW_M, a[1] - uz * GROW_M], B = [b[0] + ux * GROW_M, b[1] + uz * GROW_M];
  const ta = Math.atan2(A[1] - eye[1], A[0] - eye[0]), tb = Math.atan2(B[1] - eye[1], B[0] - eye[0]);
  const d = wrap(tb - ta);
  const s = d >= 0 ? ta : tb, w = Math.abs(d);
  return { s: mod(s - ARC_EPS), w: Math.min(TAU, w + 2 * ARC_EPS) };
}

/** The arc of directions from `eye` through a polygon (a well's outline); every direction from inside or near it. */
export function arcOfPolygon(eye, poly) {
  if (inside(eye, poly) || polyDist(eye, poly) < NEAR_M) return FULL;
  let cx = 0, cz = 0;
  for (const p of poly) { cx += p[0]; cz += p[1]; }
  const tc = Math.atan2(cz / poly.length - eye[1], cx / poly.length - eye[0]);
  let lo = Infinity, hi = -Infinity;
  for (const p of poly) {
    const r = wrap(Math.atan2(p[1] - eye[1], p[0] - eye[0]) - tc);
    lo = Math.min(lo, r); hi = Math.max(hi, r);
  }
  const w = hi - lo + 2 * ARC_EPS;
  return w >= TAU ? FULL : { s: mod(tc + lo - ARC_EPS), w };
}

/** The least and greatest plan distance from `eye` to a segment or a polygon (0 inside it). */
function distances(eye, l) {
  const pts = l.edge ?? l.polygon;
  let far = 0;
  for (const p of pts) far = Math.max(far, Math.hypot(p[0] - eye[0], p[1] - eye[1]));
  const near = l.edge ? segDist(eye, l.edge[0], l.edge[1]) : inside(eye, l.polygon) ? 0 : polyDist(eye, l.polygon);
  return [near, far + GROW_M];
}

/** The slopes (rise over plan distance) from height y that meet heights [h0, h1] at plan distances [d0, d1]. */
function slopes(y, h0, h1, d0, d1) {
  const at = (h, d) => (d > 1e-9 ? (h - y) / d : h > y ? Infinity : h < y ? -Infinity : 0);
  const v = [at(h0, d0), at(h0, d1), at(h1, d0), at(h1, d1)];
  // between d0 and d1 the slope to a height moves monotonically, so the corners bound it
  return [Math.min(...v), Math.max(...v)];
}

/** The pieces of a ∩ b (each an arc { s, w }). */
function meet(a, b) {
  if (a.w >= TAU) return [b];
  if (b.w >= TAU) return [a];
  const out = [], d = mod(b.s - a.s);
  for (const off of [d, d - TAU]) {
    const lo = Math.max(0, off), hi = Math.min(a.w, off + b.w);
    if (hi > lo + 1e-9) out.push({ s: mod(a.s + lo), w: hi - lo });
  }
  return out;
}
const meetAll = (arcs, b) => arcs.flatMap((a) => meet(a, b));
/** Whether arc a lies within arc b. */
function within(a, b) {
  if (b.w >= TAU) return true;
  if (a.w >= TAU) return false;
  const d = mod(a.s - b.s);
  return d + a.w <= b.w + 1e-9;
}

/**
 * The plan's cells and the portals between them.
 * Answers { rooms: [{ id, index, level, polygon, y0, y1 }], adj: [[link]], doors: [link], whole, footprint }
 * where a link is { portal (its id, or the flight's), kind, to (a room index), edge | polygon }.
 */
export function cellGraph(plan) {
  const whole = Array.isArray(plan.parts) && plan.parts.length > 0;
  const index = new Map(plan.rooms.map((r, i) => [r.id, i]));
  const levels = plan.levels ?? [];
  const rooms = plan.rooms.map((r, i) => {
    const lv = levels[r.level] ?? { floor_m: 0, height_m: 3 };
    let top = lv.floor_m + lv.height_m;
    for (let k = 1; k < (r.spans_levels ?? 1); k++) top += levels[r.level + k]?.height_m ?? 0;
    return { id: r.id, index: i, level: r.level, polygon: r.polygon, y0: lv.floor_m - (r.sunk_m ?? 0), y1: top };
  });
  const adj = rooms.map(() => []);
  const doors = [];
  // T-4070: every opening from a room to the street, seen out of from inside (outlook.mjs): its
  // windows, hoist doors and street doors
  const outside = [];
  // the heights a sightline passes a wall opening at: over the higher floor (plan.mjs), or the
  // whole of both rooms for an open bay
  const opening = (p, ia, ib) => {
    const ra = rooms[ia], rb = ib === undefined ? null : rooms[ib];
    const floor = Math.max(ra.y0, rb?.y0 ?? ra.y0);
    if (p.kind === 'open') return [Math.min(ra.y0, rb?.y0 ?? ra.y0), Math.max(ra.y1, rb?.y1 ?? ra.y1)];
    return [floor + (p.sill_m ?? 0), floor + (p.head_m ?? (ra.y1 - ra.y0))];
  };
  for (const p of plan.portals ?? []) {
    const spec = PORTALS[p.kind];
    if (!spec?.see || !p.rooms || !p.edge) continue;
    const [a, b] = p.rooms;
    const ia = index.get(a), ib = index.get(b);
    // stair wells and voids join levels: their edge says little of the opening, so they open every way
    const open = p.kind === 'stair_well' || p.kind === 'void';
    if (ia !== undefined && ib !== undefined) {
      const heights = opening(p, ia, ib);
      adj[ia].push({ portal: p.id, kind: p.kind, to: ib, edge: p.edge, heights, open });
      adj[ib].push({ portal: p.id, kind: p.kind, to: ia, edge: p.edge, heights, open });
    } else if (spec.outside && (ia ?? ib) !== undefined) {
      const i = ia ?? ib;
      outside.push({ portal: p.id, kind: p.kind, to: i, edge: p.edge, heights: opening(p, i), open: false });
    }
    if ((ia === undefined) !== (ib === undefined) && p.kind === 'street_door') {
      // a street door is seen through from the street (its leaf open); a window or hoist door is
      // not, since the town paints it, and a sightline leaving a one-rectangle building through
      // one cannot come back into it
      const i = ia ?? ib;
      if (i !== undefined) doors.push({ portal: p.id, kind: p.kind, to: i, edge: p.edge, heights: opening(p, i), open: false });
    }
  }
  for (const s of plan.stairs ?? []) {
    const ia = index.get(s.from?.room), ib = index.get(s.to?.room);
    if (ia === undefined || ib === undefined || !s.polygon) continue;
    // the well: from the ceiling of the room at its foot (a slab under the floor above) to that floor
    const top = rooms[ib].y0 + (plan.rooms[ib].sunk_m ?? 0), heights = [Math.min(rooms[ia].y1, top) - SLAB_M, top];
    adj[ia].push({ portal: s.id, kind: 'flight', to: ib, polygon: s.polygon, heights, open: false });
    adj[ib].push({ portal: s.id, kind: 'flight', to: ia, polygon: s.polygon, heights, open: false });
  }
  const w = plan.footprint?.width_m ?? 0, d = plan.footprint?.depth_m ?? 0;
  const footprint = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
  return { schema: CELLS, building: plan.building, rooms, adj, doors, outside, whole, footprint };
}

/** The rooms whose outline holds the eye (x, z) and whose span its height y. */
export function roomsAt(graph, x, y, z) {
  const out = [];
  for (const r of graph.rooms) {
    if (y < r.y0 - SPAN_M || y > r.y1 + SPAN_M) continue;
    if (inside([x, z], r.polygon)) out.push(r.index);
  }
  return out;
}

const linkArc = (eye, l) => (l.open ? FULL : l.edge ? arcOfEdge(eye, l.edge[0], l.edge[1]) : arcOfPolygon(eye, l.polygon));

/**
 * The sightlines from the eye that pass a link after `from` (a bundle: { arcs, lo, hi, near },
 * the plan directions, the slopes and the least plan distance travelled), or null.
 */
function pass(eye, y, from, l) {
  // a portal at the eye, in plan and in height (or one that opens every way), passes everything
  // that reaches it; a well over or under the eye opens every direction but not every slope
  if (l.open) return from;
  const [d0, d1] = distances(eye, l);
  if (d0 < NEAR_M && y >= l.heights[0] - NEAR_M && y <= l.heights[1] + NEAR_M) return from;
  const arcs = meetAll(from.arcs, linkArc(eye, l));
  if (!arcs.length) return null;
  if (d1 < from.near - 1e-6) return null;            // nearer than the portal before it
  let lo = from.lo, hi = from.hi;
  const [a, b] = slopes(y, l.heights[0], l.heights[1], d0, d1);
  lo = Math.max(lo, a); hi = Math.min(hi, b);
  if (lo > hi + 1e-9) return null;
  return { arcs, lo, hi, near: Math.max(from.near, d0) };
}
/** Whether bundle a is within bundle b (b reaches every sightline a does). */
const covered = (a, b) => b.lo <= a.lo + 1e-9 && b.hi >= a.hi - 1e-9 && b.near <= a.near + 1e-9
  && a.arcs.every((x) => b.arcs.some((w) => within(x, w)));

/**
 * The rooms seen from an eye at plan point (x, z), height y over the plan's base.
 * opts:
 *   shut(portalId)  true where a drawn leaf closes a portal (a street door's, while it is shut);
 *                   nothing else is drawn with a leaf, so every other portal is open
 * Answers { rooms: Set of room indices, start: [room indices] | 'outside', all (every room, for
 * want of a room the eye is in), steps }.
 */
export function visibleRooms(graph, { x, y, z }, opts = {}) {
  const all = () => ({ rooms: new Set(graph.rooms.map((r) => r.index)), start: [], all: true, steps: 0 });
  // a plan of several parts (compound.mjs) draws every room, but the eye's room is still named:
  // the exposure, the lamps and the room's own space are read from it (T-4579)
  if (graph.whole) return { ...all(), start: roomsAt(graph, x, y, z) };
  const shut = opts.shut ?? (() => false);
  const eye = [x, z];
  const seen = new Set();
  const stack = [];
  const first = { arcs: [FULL], lo: -Infinity, hi: Infinity, near: 0 };
  let start = roomsAt(graph, x, y, z);
  if (start.length) {
    // a portal the eye stands in: the room on its far side is the eye's too
    for (const i of [...start]) {
      for (const l of graph.adj[i]) {
        if (shut(l.portal) || start.includes(l.to)) continue;
        const r = graph.rooms[l.to];
        if (y < r.y0 - SPAN_M || y > r.y1 + SPAN_M) continue;
        const near = l.edge ? segDist(eye, l.edge[0], l.edge[1]) < NEAR_M : polyDist(eye, l.polygon) < NEAR_M || inside(eye, l.polygon);
        if (near) start.push(l.to);
      }
    }
    for (const i of start) { seen.add(i); stack.push([i, first]); }
  } else if (inside(eye, graph.footprint) && graph.rooms.length) {
    return all();
  } else {
    start = 'outside';
    for (const l of graph.doors) {
      if (shut(l.portal)) continue;
      const next = pass(eye, y, first, l);
      if (!next) continue;
      seen.add(l.to);
      stack.push([l.to, next]);
    }
  }
  const explored = graph.rooms.map(() => []);
  for (const [i, b] of stack) explored[i].push(b);
  let steps = 0;
  while (stack.length) {
    if (++steps > MAX_STEPS) return { ...all(), steps };
    const [i, b] = stack.pop();
    for (const l of graph.adj[i]) {
      if (shut(l.portal)) continue;
      const next = pass(eye, y, b, l);
      if (!next) continue;
      seen.add(l.to);
      if (explored[l.to].some((e) => covered(next, e))) continue;
      explored[l.to].push(next);
      stack.push([l.to, next]);
    }
  }
  // T-4070: `explored` is each room's bundles of sightlines from the eye (outlook.mjs carries them
  // out through the room's windows and street doors)
  return { rooms: seen, start, all: false, steps, explored };
}

/** T-4070: the sightlines of `bundle` from the eye (x, z) at height y that pass `link` too, or null. */
export const passLink = (x, y, z, bundle, link) => pass([x, z], y, bundle, link);

/** The ids of the rooms in a set of room indices. */
export const roomIds = (graph, indices) => new Set([...indices].map((i) => graph.rooms[i].id));

/**
 * What the rooms in view hold: the plan's slots, lamps and fittings (furnish.mjs) whose room is
 * one of `ids` (a Set of room ids). A thing a room holds is drawn and lit with its room.
 */
export function heldIn(plan, ids) {
  const keep = (list) => (list ?? []).filter((s) => ids.has(s.room));
  return { slots: keep(plan.slots), lamps: keep(plan.lamps), fittings: keep(plan.fittings) };
}

/** Draw calls of a by-room mesh (assemble.mjs `cells`) with only `rooms` drawn: classes with multi-draw, entries without. */
export function drawnOf(mesh, rooms) {
  let calls = 0, entries = 0, triangles = 0, runs = 0;
  for (const c of mesh.classes) {
    let any = false, prev = false;
    for (let k = 0; k < c.parts.length / 5; k++) {
      const room = c.cells ? c.cells[k] : -1;
      const on = room < 0 || rooms.has(room);
      if (on && !prev) runs++;
      prev = on;
      if (!on) continue;
      any = true; entries++; triangles += c.parts[k * 5 + 4] / 3;
    }
    if (any) calls++;
  }
  return { calls, entries, triangles, runs };
}
