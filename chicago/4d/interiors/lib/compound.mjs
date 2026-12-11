// The plan of a building of several parts (T-4108): a main body with wings (a rear ell, a
// cross wing, a frame addition, a lean-to, the Green Tree's annex) or an L of rooms (the
// Cobweb Castle, the Wolf Point's elbow), as tools/interiors_exteriors.py reads them into
// `parts` (docs/INTERIORS.md, "Buildings of several parts").
//
// Each part is planned as a building of one rectangle in its own frame, by the same planner
// (lib/early.mjs), with its own storeys, roof and openings. The parts are joined first: a
// door in each wall two parts share, at the ground where their floors are level, clear of
// the windows drawn in it, and under a head the roof over it clears. To each part the join
// is a door at the ground (its partitions and flights keep clear of it, as of a street
// door); in the plan it is one doorway between a room of each part. A window drawn in a
// shared wall looks into the room on the other side where one stands at its floor.
//
// A wing keeps its own use: a rear ell's kitchen, a lean-to's shed, a boarding range's
// chamber; a cross wing's dining room. A part named nowhere below is planned as the main
// body is. Joins are tried nearest the middle of their wall first; when a part cannot be
// planned around them, the next positions are tried.

import { generateEarlyPlan, roofAt, GENERATOR } from './early.mjs';
import { SCHEMA, PORTALS, validatePlan } from './plan.mjs';
import { frameOf, toLocal, toGlobal, partViews } from './parts.mjs';
import { segmentOnEdge } from './geometry.mjs';

const ROOF_M = 0.15;
const JOIN_W = 0.85, JOIN_HEAD = 2.0, WALK_HEAD = 1.9, END_M = 0.1, STEP = 0.05;
const r3 = (v) => Math.round(v * 1000) / 1000;
const JOIN_OF = new WeakMap();   // a join's door, as a part is given it, to the join

// what each kind of wing holds, a storey at a time: kinds tried in order from the library
const ROOMS = {
  rear_ell_service: { ground: ['kitchen', 'shed_floor'], upper: ['chamber'] },
  rear_ell_carriage: { ground: ['shed_floor'] },
  log_wing: { ground: ['kitchen', 'cabin_room'] },
  cross_wing: { ground: ['dining_room', 'parlor', 'hall'], upper: ['chamber'] },
  annex_shoulder: { ground: ['kitchen', 'shed_floor'] },
  annex_connector: { ground: ['entry', 'shed_floor'] },
  annex_boarding_range: { ground: ['chamber', 'cabin_room'] },
  lean_to: { ground: ['shed_floor'] },
  ell: { ground: ['kitchen', 'hall'], upper: ['chamber'] },
  elbow_arm: { ground: ['kitchen', 'cabin_room'] },
};
const roomsOf = (part, ex) => (part.kind === 'frame_addition' ? { ground: /tavern|inn|boarding/.test(ex.function ?? '') ? ['dining_room', 'hall'] : ['hall', 'kitchen'], upper: ['chamber'] } : ROOMS[part.kind])
  ?? (part.kind === 'compound_room' ? { ground: Math.min(part.width_m, part.depth_m) < 1.2 ? ['store_closet', 'entry'] : ['chamber', 'cabin_room'] } : null);

/** The stretches of wall two parts share, at least wide enough for a door and its ends. */
function sharedWalls(parts) {
  const out = [];
  const edges = (p) => p.polygon.map((a, k) => [a, p.polygon[(k + 1) % 4], k]);
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
    for (const [a0, a1, ka] of edges(parts[i])) for (const [b0, b1] of edges(parts[j])) {
      const len = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]);
      const d = [(a1[0] - a0[0]) / len, (a1[1] - a0[1]) / len];
      const off = (p) => Math.abs((p[0] - a0[0]) * d[1] - (p[1] - a0[1]) * d[0]);
      if (off(b0) > 1e-3 || off(b1) > 1e-3) continue;
      const t = (p) => (p[0] - a0[0]) * d[0] + (p[1] - a0[1]) * d[1];
      const t0 = Math.max(0, Math.min(t(b0), t(b1))), t1 = Math.min(len, Math.max(t(b0), t(b1)));
      if (t1 - t0 < PORTALS.doorway.min_w + 2 * END_M - 1e-9) continue;
      out.push({ a: i, b: j, side: ka, o: a0, d, t0, t1 });
    }
  }
  return out;
}

/** The clear under a part's roof over a point of its ground floor, in its own frame. */
function clearAt(part, [x, z]) {
  const r = part.roof, f = part.levels[0]?.floor_m ?? 0;
  if (r?.form === 'gable' && r.ridge_m) return roofAt(r, x, z) - f - ROOF_M;
  if (r?.form === 'shed' || r?.form === 'pyramid') return r.eave_m - f - ROOF_M;
  return Infinity;
}

/** Door positions along a shared wall, nearest its middle first, clear of its openings. */
function joinsOn(w, parts, frames, openings) {
  const A = parts[w.a], B = parts[w.b];
  if (Math.abs((A.levels[0]?.floor_m ?? 0) - (B.levels[0]?.floor_m ?? 0)) > 0.02) return [];
  const along = (p) => (p[0] - w.o[0]) * w.d[0] + (p[1] - w.o[1]) * w.d[1];
  const off = (p) => Math.abs((p[0] - w.o[0]) * w.d[1] - (p[1] - w.o[1]) * w.d[0]);
  // openings drawn in this wall at the ground, of either part
  const busy = openings.filter((o) => (o.part === A.id || o.part === B.id) && o.floor === 0 && o.edge.every((p) => off(p) < 0.01))
    .map((o) => [Math.min(...o.edge.map(along)), Math.max(...o.edge.map(along))]);
  const dw = Math.min(JOIN_W, w.t1 - w.t0 - 2 * END_M);
  if (dw < PORTALS.doorway.min_w - 1e-9) return [];
  const mid = (w.t0 + w.t1 - dw) / 2;
  const at = [];
  for (let v = w.t0 + END_M; v + dw <= w.t1 - END_M + 1e-9; v += STEP) at.push(r3(v));
  at.sort((p, q) => Math.abs(p - mid) - Math.abs(q - mid) || p - q);
  const out = [];
  for (const v of at) {
    if (busy.some(([a0, a1]) => a1 > v - END_M && a0 < v + dw + END_M)) continue;
    const edge = [v, v + dw].map((t) => [r3(w.o[0] + t * w.d[0]), r3(w.o[1] + t * w.d[1])]);
    const clear = Math.min(...[w.a, w.b].flatMap((i) => edge.map((p) => clearAt(parts[i], toLocal(frames[i], p)))));
    if (clear < WALK_HEAD) continue;
    out.push({ ...w, edge, head: r3(Math.min(JOIN_HEAD, clear)) });
  }
  return out;
}

/** A part as a building of one rectangle, in its own frame, with its joins as doors. */
function partEx(ex, part, f, openings, joins) {
  const own = openings.filter((o) => o.part === part.id).map((o) => ({ ...o, edge: o.edge.map((p) => toLocal(f, p)) }));
  const g = part.levels[0]?.floor_m ?? 0;
  const doors = joins.map((j) => {
    const edge = j.edge.map((p) => toLocal(f, p));
    JOIN_OF.set(edge, j);
    return { kind: 'join', portal: 'street_door', side: ['front', 'right', 'back', 'left'][j.sideOf(part)], floor: 0, edge, sill_m: g, head_m: r3(g + j.head) };
  });
  const program = roomsOf(part, ex);
  return {
    id: `${ex.id}/${part.id}`, archetype: ex.archetype, function: ex.function, construction: ex.construction,
    ...(ex.fort_kind ? { fort_kind: ex.fort_kind } : {}),
    footprint: { width_m: part.width_m, depth_m: part.depth_m, polygon: [[-part.width_m / 2, -part.depth_m / 2], [part.width_m / 2, -part.depth_m / 2], [part.width_m / 2, part.depth_m / 2], [-part.width_m / 2, part.depth_m / 2]] },
    wall_height_m: part.wall_height_m, stories: part.levels.filter((l) => !l.roof).length,
    levels: part.levels, roof: part.roof, openings: [...own, ...doors],
    ...(program ? { program } : {}),
  };
}

/**
 * The plan of a building whose record carries `parts`, with the same result as
 * generateEarlyPlan: { ok, plan, attempts, errors, drawn, openings }.
 */
export function generateCompoundPlan(ex, library, { year = library.year, tries = 12, sourceIds } = {}) {
  const parts = ex.parts;
  const frames = parts.map((p) => frameOf(p.polygon));
  const walls = sharedWalls(parts);
  // which side of a part a shared wall is: the wall's own edge index of part a, or the
  // edge of part b it lies along
  const sideOf = (w) => (part) => {
    if (part === parts[w.a]) return w.side;
    const f = frames[parts.indexOf(part)];
    const [x, z] = toLocal(f, [w.o[0] + (w.t0 + w.t1) / 2 * w.d[0], w.o[1] + (w.t0 + w.t1) / 2 * w.d[1]]);
    const dist = [Math.abs(z + f.D / 2), Math.abs(x - f.W / 2), Math.abs(z - f.D / 2), Math.abs(x + f.W / 2)];
    return dist.indexOf(Math.min(...dist));
  };
  const options = walls.map((w) => joinsOn(w, parts, frames, ex.openings).map((j) => ({ ...j, sideOf: sideOf(w) })));
  const joinable = options.filter((o) => o.length);
  let attempts = 0, last = { errors: ['no plan tried'] };
  for (let k = 0; k < 6; k++) {
    // the k-th position of each join, or its last where it has fewer
    const joins = joinable.map((o) => o[Math.min(k, o.length - 1)]);
    const got = [];
    let failed = null;
    for (let i = 0; i < parts.length && !failed; i++) {
      const mine = joins.filter((j) => j.a === i || j.b === i);
      const r = generateEarlyPlan(partEx(ex, parts[i], frames[i], ex.openings, mine), library, { year, tries, sourceIds });
      attempts += r.attempts;
      if (!r.ok) failed = { part: parts[i], r };
      else got.push(r);
    }
    if (failed) {
      if (failed.r.drawn) return { ok: false, plan: null, attempts, errors: [], drawn: `its ${failed.part.kind.replace(/_/g, ' ')}: ${failed.r.drawn}` };
      last = { errors: failed.r.errors.map((m) => `part ${failed.part.id}: ${m}`) };
      if (joinable.every((o) => o.length <= k + 1)) break;
      continue;
    }
    const out = stitch(ex, library, year, parts, frames, joins, got);
    const v = validatePlanOf(out, sourceIds);
    if (v.ok) return { ok: true, plan: out.plan, attempts, errors: [], openings: out.openings };
    last = v;
    if (joinable.every((o) => o.length <= k + 1)) break;
  }
  return { ok: false, plan: null, attempts, errors: last.errors };
}

// validatePlan reads `parts` and checks each part and the whole (lib/parts.mjs)
const validatePlanOf = (out, sourceIds) => validatePlan(out.plan, { openings: out.openings, sourceIds });

/** The parts' plans, as one plan in the building's frame. */
function stitch(ex, library, year, parts, frames, joins, got) {
  const rooms = [], portals = [], stairs = [], lamps = [], openings = [], partsOut = [];
  const joined = new Map();   // join -> [part index, room id] per side
  got.forEach((r, i) => {
    const part = parts[i], f = frames[i], p = r.plan;
    const pre = i === 0 ? '' : `${part.id}.`;
    const G = (pts) => pts.map((q) => toGlobal(f, q));
    partsOut.push({
      id: part.id, kind: part.kind, polygon: part.polygon,
      scheme: p.scheme, layouts: p.layouts, open_to_roof: p.open_to_roof, ...(p.top_open_to_roof ? { top_open_to_roof: true } : {}),
      seed: p.seed, footprint: p.footprint, levels: p.levels,
    });
    for (const x of p.rooms) rooms.push({ id: pre + x.id, part: part.id, level: x.level, kind: x.kind, polygon: G(x.polygon), ceiling: x.ceiling, grade: x.grade, sources: x.sources });
    // the openings this part answers, numbered along each side and level as the outside
    // reads them (its joins are no openings of the outside)
    const byKey = new Map(r.openings.map((o) => [`${o.side}/${o.floor}/${o.bay}`, o]));
    const own = r.openings.filter((o) => o.kind !== 'join');
    const groups = new Map();
    for (const o of own) (groups.get(`${o.side}/${o.floor}`) ?? groups.set(`${o.side}/${o.floor}`, []).get(`${o.side}/${o.floor}`)).push(o);
    const bay = new Map();
    for (const os of groups.values()) os.sort((a, b) => a.bay - b.bay).forEach((o, n) => bay.set(o, n));
    for (const o of own) openings.push({ part: part.id, kind: o.kind, portal: o.portal, side: o.side, floor: o.floor, bay: bay.get(o), edge: G(o.edge), sill_m: o.sill_m, head_m: o.head_m });
    for (const q of p.portals) {
      const o = q.exterior && byKey.get(`${q.exterior.side}/${q.exterior.floor}/${q.exterior.bay}`);
      if (o?.kind === 'join') {
        const j = JOIN_OF.get(o.edge);
        (joined.get(j) ?? joined.set(j, []).get(j)).push(pre + q.rooms[0]);
        continue;
      }
      const { exterior, ...rest } = q;
      portals.push({
        ...rest, id: pre + q.id, rooms: q.rooms.map((x) => (x === 'outside' ? x : pre + x)), edge: G(q.edge),
        ...(exterior ? { exterior: { part: part.id, side: exterior.side, floor: exterior.floor, bay: bay.get(o) } } : {}),
      });
    }
    for (const s of p.stairs) stairs.push({ ...s, id: pre + s.id, part: part.id, from: { ...s.from, room: pre + s.from.room }, to: { ...s.to, room: pre + s.to.room }, polygon: G(s.polygon) });
    for (const l of p.lamps) {
      const [x, z] = toGlobal(f, [l.at[0], l.at[2]]);
      lamps.push({ ...l, id: pre + l.id, room: pre + l.room, at: [x, l.at[1], z] });
    }
  });
  // each join, one doorway between its two rooms
  joins.forEach((j, n) => {
    const ends = joined.get(j) ?? [];
    if (ends.length !== 2) return;
    portals.push({
      id: `j${n}`, kind: 'doorway', rooms: [ends[0], ends[1]], edge: j.edge.map((q) => [q[0], q[1]]),
      sill_m: 0, head_m: j.head, state: 'open', grade: 'reconstructed', sources: [],
    });
  });
  // a window in a shared wall looks into the room on the other side, at its floor
  const floorOf = (x) => partsOut.find((q) => q.id === x.part).levels[x.level].floor_m;
  for (const q of portals) {
    if (q.kind !== 'window' || q.rooms[1] !== 'outside') continue;
    const from = rooms.find((x) => x.id === q.rooms[0]);
    const into = rooms.find((x) => x.part !== from.part && Math.abs(floorOf(x) - floorOf(from)) <= 0.02 && segmentOnEdge(q.edge, x.polygon, 0.01));
    if (into) q.rooms = [q.rooms[0], into.id];
  }
  const main = got[0].plan;
  return {
    plan: {
      schema: SCHEMA, building: ex.id, year, kit: ex.archetype, library: library.id, generator: GENERATOR,
      scheme: main.scheme, layouts: main.layouts, open_to_roof: main.open_to_roof,
      ...(main.top_open_to_roof ? { top_open_to_roof: true } : {}),
      seed: main.seed, attached: false, footprint: main.footprint,
      grade: 'reconstructed', liberty: 'L-interiors-generated-4055', sources: [],
      parts: partsOut, levels: main.levels, rooms, portals, stairs, slots: [], lamps, fittings: [],
    },
    openings,
  };
}

/**
 * Each part of a planned building of several parts as a building and plan of one rectangle
 * in its own frame ({ b, r } as generateEarlyPlan returns for one), so what is checked of a
 * building's rooms under its roof is checked of each part under its own.
 */
export function compoundViews(ex, result) {
  return partViews(result.plan, result.openings).map((v) => {
    const part = ex.parts.find((p) => p.id === v.part.id);
    const f = frameOf(part.polygon);
    return {
      b: {
        ...ex, id: `${ex.id}/${part.id}`, parts: undefined, footprint: { width_m: part.width_m, depth_m: part.depth_m },
        wall_height_m: part.wall_height_m, levels: part.levels, roof: part.roof,
        openings: ex.openings.filter((o) => o.part === part.id).map((o) => ({ ...o, edge: o.edge.map((p) => toLocal(f, p)) })),
      },
      r: { ok: true, plan: v.plan, openings: v.openings },
    };
  });
}
