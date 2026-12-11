// A building of several parts (T-4108), checked. Most buildings are one rectangle and their
// plan is checked by validatePlan as it stands. A building drawn as a main body with wings
// (a rear ell, a cross wing, a frame addition, a lean-to, an annex) or as an L of rooms
// carries `parts`: each part a rectangle with its own storeys and roof, its rooms, flights
// and openings tagged with it, and the parts joined by doorways in the walls they share.
//
//   plan.parts[i]   { id, kind, polygon, levels, footprint, scheme, ... }: the polygon in
//                   the building's frame, corners front-left, front-right, back-right,
//                   back-left, so its own frame (x along its front, z from its front to its
//                   back, about its centre) is the frame its rooms are laid out and read in.
//                   parts[0] is the main body; plan.levels are its levels.
//   room.part       the part a room stands in; room.level indexes that part's levels.
//   portal.exterior { part, side, floor, bay }: the opening of that part it answers.
//   a join          a doorway (or a window) between rooms of two parts, in their shared wall,
//                   the two floors level within 0.02 m.
//
// Each part is checked as a plan of one rectangle in its own frame (validatePlan), where a
// join is its way out, and the whole is checked across the parts: no two overlap, every join
// stands in both rooms' walls at one floor, and every room is reached from the street.

import { validatePlan, PORTALS } from './plan.mjs';
import { overlap, segmentOnEdge } from './geometry.mjs';

const r3 = (v) => Math.round(v * 1000) / 1000;
const r4 = (v) => Math.round(v * 10000) / 10000;
const isPt = (p) => Array.isArray(p) && p.length === 2 && p.every((v) => typeof v === 'number' && Number.isFinite(v));

/** A part's own frame: centre c, unit axes u (along its front) and v (front to back), size. */
export function frameOf(poly) {
  const [p0, p1, p2, p3] = poly;
  const W = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), D = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]);
  return {
    c: [(p0[0] + p1[0] + p2[0] + p3[0]) / 4, (p0[1] + p1[1] + p2[1] + p3[1]) / 4],
    u: [(p1[0] - p0[0]) / W, (p1[1] - p0[1]) / W], v: [(p3[0] - p0[0]) / D, (p3[1] - p0[1]) / D], W, D,
  };
}
/** A building point in a part's frame, to the millimetre the plans are laid out to. */
export const toLocal = (f, [x, z]) => {
  const dx = x - f.c[0], dz = z - f.c[1];
  return [r3(dx * f.u[0] + dz * f.u[1]) + 0, r3(dx * f.v[0] + dz * f.v[1]) + 0];
};
/** A part's point in the building's frame, to a tenth of a millimetre. */
export const toGlobal = (f, [x, z]) => [r4(f.c[0] + x * f.u[0] + z * f.v[0]) + 0, r4(f.c[1] + x * f.u[1] + z * f.v[1]) + 0];

/**
 * Each part's plan as a plan of one rectangle in its own frame, as validatePlan reads one:
 * its rooms, flights and lamps, every portal that touches them (a room of another part read
 * as the outside, a join as the street door it is to this part), and its own openings.
 */
export function partViews(plan, openings) {
  const out = [];
  for (const part of plan.parts) {
    const f = frameOf(part.polygon);
    const loc = (pts) => pts.map((p) => toLocal(f, p));
    const mine = new Set(plan.rooms.filter((r) => r.part === part.id).map((r) => r.id));
    const rooms = plan.rooms.filter((r) => mine.has(r.id)).map((r) => ({ ...r, polygon: loc(r.polygon) }));
    const portals = (plan.portals ?? []).filter((p) => Array.isArray(p.rooms) && p.rooms.some((x) => mine.has(x))).map((p) => {
      const rooms2 = p.rooms.map((x) => (mine.has(x) || x === 'outside' ? x : 'outside'));
      const joined = !p.rooms.includes('outside') && rooms2.includes('outside');
      const q = { ...p, rooms: rooms2, edge: Array.isArray(p.edge) && p.edge.every(isPt) ? loc(p.edge) : p.edge };
      if (joined && PORTALS[p.kind]?.walk) q.kind = 'street_door';
      if (p.exterior) {
        if (p.exterior.part === part.id) q.exterior = { side: p.exterior.side, floor: p.exterior.floor, bay: p.exterior.bay };
        else delete q.exterior;
      }
      return q;
    });
    const stairs = (plan.stairs ?? []).filter((s) => mine.has(s.from?.room)).map((s) => ({ ...s, polygon: Array.isArray(s.polygon) && s.polygon.every(isPt) ? loc(s.polygon) : s.polygon }));
    const lamps = (plan.lamps ?? []).filter((l) => mine.has(l.room)).map((l) => {
      const [x, z] = toLocal(f, [l.at[0], l.at[2]]);
      return { ...l, at: [x, l.at[1], z] };
    });
    const { parts: _p, ...rest } = plan;
    out.push({
      part,
      plan: {
        ...rest, scheme: part.scheme, layouts: part.layouts, open_to_roof: part.open_to_roof,
        ...(part.top_open_to_roof ? { top_open_to_roof: true } : {}), seed: part.seed,
        footprint: part.footprint, levels: part.levels, rooms, portals, stairs, lamps,
      },
      openings: openings?.filter((o) => o.part === part.id).map((o) => ({ ...o, edge: loc(o.edge) })),
    });
  }
  return out;
}

/** validatePlan for a plan with `parts` (plan.mjs hands such a plan here). */
export function validateParts(plan, opts = {}) {
  const errors = [];
  const E = (m) => errors.push(m);
  const parts = plan.parts;
  if (!parts.length) return { ok: false, errors: ['parts must list at least one part'] };
  const ids = new Set();
  for (const p of parts) {
    if (typeof p.id !== 'string' || !p.id || ids.has(p.id)) { E(`part ${p.id}: id missing or not unique`); continue; }
    ids.add(p.id);
    if (!Array.isArray(p.polygon) || p.polygon.length !== 4 || !p.polygon.every(isPt)) { E(`part ${p.id}: polygon must be its four corners`); continue; }
    const f = frameOf(p.polygon);
    const fp = p.footprint ?? {};
    const corner = (i) => { const q = toGlobal(f, [[-1, -1], [1, -1], [1, 1], [-1, 1]][i].map((s, k) => s * (k ? f.D : f.W) / 2)); return Math.hypot(q[0] - p.polygon[i][0], q[1] - p.polygon[i][1]); };
    if (Math.abs(f.u[0] * f.v[0] + f.u[1] * f.v[1]) > 1e-3 || f.u[0] * f.v[1] - f.u[1] * f.v[0] < 0 || [0, 1, 2, 3].some((i) => corner(i) > 0.002)) {
      E(`part ${p.id}: polygon is not a rectangle listed front-left, front-right, back-right, back-left`);
    }
    if (Math.abs(fp.width_m - f.W) > 0.01 || Math.abs(fp.depth_m - f.D) > 0.01) E(`part ${p.id}: footprint ${fp.width_m} by ${fp.depth_m} m is not its polygon's ${f.W.toFixed(3)} by ${f.D.toFixed(3)} m`);
  }
  if (errors.length) return { ok: false, errors };
  if (JSON.stringify(plan.levels) !== JSON.stringify(parts[0].levels)) E(`levels must be the main part's (${parts[0].id})`);
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
    if (overlap(parts[i].polygon, parts[j].polygon)) E(`parts ${parts[i].id} and ${parts[j].id} overlap`);
  }
  const rooms = new Map();
  for (const r of plan.rooms ?? []) {
    if (!ids.has(r.part)) E(`room ${r.id}: part "${r.part}" is not one of the plan's parts`);
    else rooms.set(r.id, r);
  }
  if (rooms.size !== (plan.rooms ?? []).length) return { ok: false, errors };
  // each part, as a plan of one rectangle
  for (const v of partViews(plan, opts.openings)) {
    const got = validatePlan(v.plan, { openings: v.openings, sourceIds: opts.sourceIds });
    for (const m of got.errors) E(`part ${v.part.id}: ${m}`);
  }
  // the joins
  const byId = new Map(parts.map((p) => [p.id, p]));
  const floorOf = (r) => byId.get(r.part).levels[r.level]?.floor_m;
  const adj = new Map([...rooms.keys(), 'outside'].map((k) => [k, new Set()]));
  for (const p of plan.portals ?? []) {
    const spec = PORTALS[p.kind];
    if (!spec || !Array.isArray(p.rooms) || p.rooms.length !== 2) continue;
    const [a, b] = p.rooms.map((x) => rooms.get(x));
    if (a && b && a.part !== b.part) {
      if (!['doorway', 'archway', 'open', 'window'].includes(p.kind)) E(`portal ${p.id}: a ${p.kind} may not join two parts`);
      if (spec.walk && Math.abs(floorOf(a) - floorOf(b)) > 0.02) E(`portal ${p.id}: joins floors ${floorOf(a)} and ${floorOf(b)} m, not level`);
      for (const r of [a, b]) if (!segmentOnEdge(p.edge, r.polygon, 0.01)) E(`portal ${p.id}: edge does not lie along a wall of room ${r.id}`);
      if (spec.walk && !(p.sill_m <= 0.25 && p.head_m >= 1.9 && Math.hypot(p.edge[1][0] - p.edge[0][0], p.edge[1][1] - p.edge[0][1]) + 1e-6 >= spec.min_w)) {
        E(`portal ${p.id}: a ${p.kind} between parts needs ${spec.min_w} m clear, a sill no higher than 0.25 m and a head of at least 1.9 m`);
      }
    }
    if (spec.walk && p.rooms.every((x) => adj.has(x))) { adj.get(p.rooms[0]).add(p.rooms[1]); adj.get(p.rooms[1]).add(p.rooms[0]); }
  }
  for (const s of plan.stairs ?? []) if (adj.has(s.from?.room) && adj.has(s.to?.room)) { adj.get(s.from.room).add(s.to.room); adj.get(s.to.room).add(s.from.room); }
  const seen = new Set(['outside']);
  const q = ['outside'];
  while (q.length) for (const n of adj.get(q.shift()) ?? []) if (!seen.has(n)) { seen.add(n); q.push(n); }
  for (const id of rooms.keys()) if (!seen.has(id)) E(`room ${id} cannot be reached from the street through the building's parts`);
  return { ok: errors.length === 0, errors };
}
