// T-4068: the door transition from street to room.
//
// The ticket: "Prefetch at about 40 m; Interact swings the door on its hinges (house-doors.js
// pattern); the visitor walks through while exposure and grade ease from street to room over
// about a second. No fade, no loading screen." The owner, 2026-12-08: every building can be
// walked into, and nothing lower than a person stands is walkable (docs/INTERIORS.md).
//
// This module is the transition's pure part, so node, a worker and the page run the same code:
//
//   prepareEntry  the one job a building's entry needs, run off the main thread when a visitor
//                 comes within PREFETCH_M of its door: the plan (the generator its kit names),
//                 its walk (walk.mjs bakeWalk), its mesh (assemble.mjs) and its stoop. The
//                 crossing itself then does nothing heavier than a walker step.
//   stoopOf       the steps the town draws up to a raised floor's doors, a port of entrance()
//                 in generators/city_context_emit.py: the landing at the principal floor and
//                 a riser a tread down to the ground, at the front and at the back, scaled as
//                 the town scales the building. A mansard's floor stands 1.2-1.3 m up; these
//                 are the treads that climb to it.
//   entryWalk     the walker's provider for one building (walker.js setSubsurface, beside the
//                 tunnels'): the stoop's treads, then walk.mjs interiorWalk. While a street door
//                 is shut its opening is a wall, from either side.
//   leafOf        a street door's leaf, hinged on one jamb, turning inward through OPEN_DEG.
//   createCrossing the ease from street to room: 0 outside, 1 in a room, moved over EASE_S as
//                 the visitor steps across the threshold, either way.
//
// Pure: no three.js, no file access, no bare imports.

import { generatePlan, plans as shopPlans } from './generate.mjs';
import { generateHousePlan, plans as housePlans } from './house.mjs';
import { generateWorksPlan, plans as worksPlans } from './works.mjs';
import { formOf, landing } from './exterior.mjs';
import { assembleInterior, finishesOf, transferablesOf } from './assemble.mjs';
import { bakeWalk, packWalk, interiorWalk, cellOf, layerAt, toPlan, toWorld, contextFrame } from './walk.mjs';
import { properlyCross } from './geometry.mjs';
// T-4116: the rooms furnished (T-4073), dressed (T-4074) and drawn from the model kit
import { furnishPlan } from './furnish.mjs';
import { dressPlan, holdDressing } from './dress.mjs';
import { instancesOf, modelFor, settleOn } from './models.mjs';
import { packInspect } from './inspect.mjs';
import { laidTables } from './hotel-public-decor.mjs';   // T-4529: a hotel's tables laid
import { placesOf } from './occupants.mjs';   // T-4094: the people indoors, and who answers a door (T-4095)
import { STAND_FLAME_M, lampsToWalls } from './lamp-draw.mjs';   // T-4586
import { placeBusiness } from './business.mjs';   // T-4083: a shop furnished for its trade
import { validatePlan } from './plan.mjs';          // T-4086: an authored landmark's plan, checked
import { housePlan } from './prairie-1904.mjs';     // T-4440: a 1904 Prairie Avenue house, planned here
import { earlyPlan } from './early-entry.mjs';      // T-4579: an 1835 (or 1812) building, planned here

/** The ticket's "about 40 m": a door this near is prepared before the visitor reaches it. */
export const PREFETCH_M = 40;
/** A prepared entry the visitor is not in is let go this far off (hysteresis over PREFETCH_M). */
export const RELEASE_M = 60;
/** house-doors.js DOOR_REACH_M, DOOR_OPEN_DEG and DOOR_SWING_S: the same door, worked the same way. */
export const REACH_M = 3.5;
export const OPEN_DEG = 90;
export const SWING_S = 1.6;
/** The ticket's "about a second": street to room, or room to street. */
export const EASE_S = 1.0;
/** How thick a drawn leaf is, and how far inside the wall's outer face it hangs. */
export const LEAF_M = 0.05;
export const LEAF_INSET_M = 0.06;

/** The planners, in the order the walk test tries them (tools/test_interiors_walk.mjs planFor). */
export function planFor(building, template, library) {
  if (shopPlans(template)) return generatePlan(building, template, library);
  if (housePlans(template)) return generateHousePlan(building, template, library);
  if (worksPlans(template)) return generateWorksPlan(building, template, library);
  return { ok: false, errors: [`no planner for kit ${template?.id}`] };
}
/** T-4086: an authored plan, as its file holds it, checked as a generated one is (plan.mjs). */
export function authoredPlan(plan, building) {
  const v = validatePlan(plan);
  if (!v.ok) return { ok: false, errors: v.errors.map((e) => `authored plan ${plan?.building}: ${e}`) };
  // A stale register and a new plan must never open the wrong building or cut through a neighbour.
  if (building && (plan.building !== building.id || ['width_m', 'depth_m'].some((k) =>
    building[k] != null && Math.abs(plan.footprint[k] - building[k]) > 0.001))) {
    return { ok: false, errors: [`authored plan ${plan.building} does not fit ${building.id}`] };
  }
  return { ok: true, plan };
}
/** Whether a kit template has a planner at all. */
export const enterable = (template) => !!template && !!(shopPlans(template) || housePlans(template) || worksPlans(template));

// --- the stoop (generators/city_context_emit.py entrance) ------------------------------------

const RAISED = new Set(['brick_rowhouse', 'brick_mansard', 'villa_hip']);
const PORCHED = new Set(['timber_house', 'timber_hip', 'timber_cottage']);

/**
 * The treads the town draws up to a building's doors, in its plan's frame: [{ pts (four plan
 * points), y (top, over the base), kind: 'landing' | 'step', side: 'front' | 'back' }], the
 * landing first. `form` is the kit form it is drawn with (exterior.mjs formOf), `b` the building
 * ({ width_m, depth_m, eave_m }). A shop, warehouse or works stands at grade: none.
 */
export function stoopOf(form, b) {
  const floor = landing(form);
  if (!(floor > 0)) return [];
  const W = form.width_m, D = form.depth_m;
  const sx = (b.width_m ?? W) / W, sz = (b.depth_m ?? D) / D, sy = (b.eave_m ?? form.eave_m) / form.eave_m;
  const risers = Math.max(2, Math.round(floor / 0.17)), rise = floor / risers;
  const stairW = RAISED.has(form.id) ? 1.5 : 1.3;
  const porch = PORCHED.has(form.id);
  const land = porch ? 1.9 : 1.1;
  const box = (x0, x1, z0, z1, y, kind, side) => ({ kind, side, y: y * sy,
    pts: [[x0 * sx, z0 * sz], [x1 * sx, z0 * sz], [x1 * sx, z1 * sz], [x0 * sx, z1 * sz]] });
  const out = [];
  const half = porch ? Math.min(W * 0.62, 5.2) / 2 : stairW / 2 + 0.3;
  out.push(box(-half, half, -D / 2 - land, -D / 2, floor, 'landing', 'front'));
  for (let i = 1; i < risers; i++) {
    out.push(box(-stairW / 2, stairW / 2, -D / 2 - land - 0.3 * i, -D / 2 - land - 0.3 * (i - 1), floor - i * rise, 'step', 'front'));
  }
  // the back door's landing and steps, on the back wall's middle bay (mirrored: the back face's
  // bays run the other way)
  const bw = W / form.front_bays;
  const x = -(-W / 2 + (Math.floor(form.front_bays / 2) + 0.5) * bw);
  out.push(box(x - 0.55, x + 0.55, D / 2, D / 2 + 0.9, floor, 'landing', 'back'));
  for (let i = 1; i < risers; i++) {
    out.push(box(x - 0.55, x + 0.55, D / 2 + 0.9 + 0.3 * (i - 1), D / 2 + 0.9 + 0.3 * i, floor - i * rise, 'step', 'back'));
  }
  return out;
}

function segDist([x, z], a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2)) : 0;
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}

/** Whether a plan point lies within a ring (even-odd). */
export function inRing(x, z, ring) {
  let k = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) k = !k;
  }
  return k;
}
const inBox = (x, z, pts) => {
  const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
  return x >= Math.min(...xs) && x <= Math.max(...xs) && z >= Math.min(...zs) && z <= Math.max(...zs);
};

// --- one job: everything an entry needs ------------------------------------------------------

/**
 * T-4599. The fittings of an authored plan that a piece of the period-furniture collection stands in
 * for on this visit (`plan.church.drawn`, church-1871.mjs): those whose kind's model for the plan's
 * year is a generated piece. The plan comes back with their decor named in `church.drawing`, so
 * church-decor.mjs leaves those blocks out, and with the seats to draw in their place, less the seats
 * that stood on the blocks. A plan with none, a kit with no such piece, a phone: the plan as it was.
 */
export function drawnFittings(plan, models) {
  const pieces = (plan.church?.drawn ?? []).filter((f) => !!models?.models?.[modelFor(models, f.piece, plan.year)?.id]?.glb);
  if (!pieces.length) return { plan, seats: plan.seats ?? [] };
  const drops = new Set(pieces.flatMap((f) => f.drops ?? []));
  const seats = [...(plan.seats ?? []).filter((s) => !drops.has(s.id)), ...pieces.map(({ replaces, drops: _d, ...seat }) => seat)];
  return { plan: { ...plan, church: { ...plan.church, drawing: [...new Set(pieces.map((f) => f.replaces))] } }, seats };
}

/**
 * Plan, walk, mesh and stoop of one building, for the worker (entry-worker.mjs) or the main
 * thread. payload { building ({ id, kit, e, n, width_m, depth_m, eave_m, bearing_deg, base_m,
 * row }), template (its kit.json template, variants and all), library (rooms-YYYY.json),
 * kits (T-4116, optional: { period, dressing, models, trades? }, the period, dressing and model kits,
 * and the trades table), business (T-4083, optional: business.mjs businessOf's answer), authored (T-4086, optional plan in place of a template),
 * mansion (T-4440, optional: { shell, people }, a 1904 house's shell and census, planned by mansion.mjs
 * on the worker and then entered as an authored plan is), early (T-4579, optional: { ex }, an 1835 or 1812
 * building's record in interiors/exteriors/<year>.json, planned by early.mjs here and entered the same way) }.
 * Answers { ok, building, plan, form, bake, mesh, stoop, furniture, ms } or { ok: false, errors }.
 * With kits the rooms are furnished and dressed, `furniture` is what they draw (models.mjs
 * instancesOf) and the walk holds the visitor off what stands on the floor; without, as before.
 */
export function prepareEntry({ building, template, library, kits = null, business = null, authored = null, mansion = null, early = null, drawn = false }) {
  const t0 = Date.now();
  // T-4440: a 1904 house's rooms are planned from its shell here, off the main thread, then taken as authored
  if (!authored && mansion?.shell) {
    let m;
    try { m = housePlan(mansion.shell, library, mansion.people ?? []); } catch (err) { m = { ok: false, errors: [`plan: ${err?.message ?? err}`] }; }
    if (!m.ok) return { ok: false, building: building?.id, errors: m.errors?.length ? m.errors : ['no plan'] };
    authored = m.plan;
  }
  // T-4579: an 1835 or 1812 building's rooms planned from what its archetype draws, then taken as authored.
  // A building of several parts is framed on its whole box while its plan's footprint is its main
  // body's (compound.mjs), so only its id is held to the record (the plan was made from it just now).
  let held = building;
  if (!authored && early?.ex) {
    const m = earlyPlan(early.ex, library);
    if (!m.ok) return { ok: false, building: building?.id, errors: m.errors };
    authored = m.plan;
    if (Array.isArray(m.plan.parts) && m.plan.parts.length > 1) held = { id: building?.id };
  }
  // T-4086: a landmark's rooms are authored (interiors/landmarks/<year>.json), checked, never generated
  const g = authored ? authoredPlan(authored, held) : planFor(building, template, library);
  if (!g?.ok) return { ok: false, building: building?.id, errors: g?.errors ?? ['no plan'] };
  // T-4083: a shop block's rooms put to its business's use (its trade's furnishing and dressing)
  if (!authored && business && kits?.trades && shopPlans(template)) g.plan = placeBusiness(g.plan, business, kits.trades, { kit: building.kit });
  const form = authored ? null : formOf(template, building);
  // T-4086: authored landmarks may use a coarser grid. At a 5 cm pitch Crosby's has a million cells per level.
  let bake = bakeWalk(g.plan, { template: form, ...(authored && g.plan.walk_cell_m > 0 ? { cell: g.plan.walk_cell_m } : {}) });
  if (!bake.doors.length) return { ok: false, building: building.id, errors: bake.notes };
  let furniture = null, inspect = null, people = null;
  if (kits?.period && kits?.dressing && kits?.models) {
    const f = furnishPlan(g.plan, { library, kit: kits.period, template: form, bake });
    const d = dressPlan(f.plan, { kit: kits.dressing, library, template: form, bake });
    // T-4086: an authored plan's own seats (an opera house's rows), set after the rooms are furnished
    // T-4599: on a visit that draws the collection, an authored fitting's drawn piece takes its blocks' place
    const fitted = authored && drawn ? drawnFittings(g.plan, kits.models) : { plan: g.plan, seats: g.plan.seats };
    g.plan = fitted.plan;
    if (authored && Array.isArray(fitted.seats) && fitted.seats.length) d.plan = { ...d.plan, slots: [...(d.plan.slots ?? []), ...fitted.seats] };
    // T-4586: the lamps and the small things stand on the tops as drawn, not at each piece's overall height
    d.plan = settleOn(d.plan, kits.models, { drawn });
    if (authored) d.plan = { ...d.plan, lamps: lampsToWalls(d.plan) };   // T-4529: a bracket hangs on a wall
    // T-4586: the page lights and draws the lamps where the furniture puts them (a table lamp on its table,
    // one pendant over the room's table), not spread again without it (light.mjs lampsOf), which hung every
    // table lamp beside a wall. A lamp on a surface (`on`) burns its flame's height over it.
    g.plan = { ...g.plan, furnished: d.plan.furnished,
      lamps: (d.plan.lamps ?? []).map((l) => (l.on ? { ...l, at: [l.at[0], Math.round((l.at[1] + STAND_FLAME_M) * 1000) / 1000, l.at[2]] } : l)) };
    const laid = authored ? laidTables({ ...d.plan, fixtures: g.plan.fixtures }) : [];
    if (laid.length) g.plan = { ...g.plan, fixtures: [...(g.plan.fixtures ?? []), ...laid] };
    furniture = instancesOf(d.plan, kits.models, bake.flights);
    inspect = packInspect(d.plan);   // T-4096: what a look picks inside, and its card
    bake = holdDressing(bake, d.plan);
    // T-4094: who belongs to it and where each can stand in every room their day takes them, on
    // the free floor of the held walk; and where whoever answers each street door stands (T-4095)
    people = placesOf(d.plan, bake);
  }
  // a flight's profile carries its height function; what goes home from a worker is data only
  for (const f of bake.flights) { const { at, ...profile } = f.profile; f.profile = profile; }
  // T-4114: the page holds the walk without what only the bake needed (walk.mjs packWalk)
  packWalk(bake);
  // T-4069: one part per room, so the page draws only the rooms in view (cells.mjs)
  const mesh = assembleInterior({ plan: g.plan, template: form, finishes: finishesOf(library), cells: true });
  return { ok: true, building: building.id, plan: g.plan, form, bake, mesh, stoop: form ? stoopOf(form, building) : (g.plan.stoop ?? []),
    furniture, inspect, people, ms: Date.now() - t0 };
}
export { transferablesOf, contextFrame, toPlan, toWorld };

// --- the leaf -----------------------------------------------------------------------------------

/**
 * T-4529: a leaf as a joiner made it, not a slab: stiles, rails and a muntin LEAF_M thick, and
 * between them thinner panels, each with its raised field: four panels, six in a leaf over 2.6 m.
 * Boxes { x0, x1, y0, y1, t (thick), up (the grain runs up it) } from the hinge edge and the foot.
 * The kind of door is the period's common one; nothing records these doors' own (reconstructed).
 */
export function leafBoxes(w, h) {
  const st = Math.min(0.12, w / 5), t = LEAF_M, out = [];
  // `sides`: the edges to draw, x and y; the rest stand against the next member and are never seen
  const box = (x0, x1, y0, y1, thick, up, sides = 'xy') => out.push({ x0, x1, y0, y1, t: thick, up, sides });
  box(0, st, 0, h, t, true, 'x'); box(w - st, w, 0, h, t, true, 'x');
  const lock = Math.min(0.95, h * 0.42), rails = [[0, 0.22], [lock - 0.1, lock + 0.1], [h - st, h]];
  if (h > 2.6) { const y = lock + 0.1 + (h - st - lock - 0.1) * 0.62; rails.splice(2, 0, [y - st / 2, y + st / 2]); }
  for (const [y0, y1] of rails) box(st, w - st, y0, y1, t - 0.002, false, 'y');
  const cols = w > 0.62 ? [[st, (w - st) / 2], [(w + st) / 2, w - st]] : [[st, w - st]];
  for (let i = 0; i + 1 < rails.length; i++) {
    const y0 = rails[i][1], y1 = rails[i + 1][0];
    if (cols.length > 1) box(cols[0][1], cols[1][0], y0, y1, t - 0.002, true, 'x');
    for (const [x0, x1] of cols) {
      box(x0, x1, y0, y1, t * 0.36, true, '');
      if (x1 - x0 > 0.16 && y1 - y0 > 0.16) box(x0 + 0.05, x1 - 0.05, y0 + 0.05, y1 - 0.05, t * 0.66, true, 'x');
    }
  }
  return out;
}
/** The boxes as one mesh's arrays, UVs in metres with the grain along each member, tints white. */
export function leafMesh(w, h) {
  const position = [], normal = [], uv = [], index = [];
  const quad = (pts, n, uvs) => {
    const k = position.length / 3;
    for (let i = 0; i < 4; i++) { position.push(...pts[i]); normal.push(...n); uv.push(...uvs[i]); }
    index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  for (const { x0, x1, y0, y1, t, up, sides } of leafBoxes(w, h)) {
    const z = t / 2, g = up ? (a, b) => [b, a] : (a, b) => [a, b];
    quad([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [0, 0, 1], [g(x0, y0), g(x1, y0), g(x1, y1), g(x0, y1)]);
    quad([[x1, y0, -z], [x0, y0, -z], [x0, y1, -z], [x1, y1, -z]], [0, 0, -1], [g(x1, y0), g(x0, y0), g(x0, y1), g(x1, y1)]);
    if (sides.includes('x')) {
      quad([[x1, y0, z], [x1, y0, -z], [x1, y1, -z], [x1, y1, z]], [1, 0, 0], [g(z, y0), g(-z, y0), g(-z, y1), g(z, y1)]);
      quad([[x0, y0, -z], [x0, y0, z], [x0, y1, z], [x0, y1, -z]], [-1, 0, 0], [g(-z, y0), g(z, y0), g(z, y1), g(-z, y1)]);
    }
    if (sides.includes('y')) {
      quad([[x0, y1, z], [x1, y1, z], [x1, y1, -z], [x0, y1, -z]], [0, 1, 0], [[x0, z], [x1, z], [x1, -z], [x0, -z]]);
      quad([[x0, y0, -z], [x1, y0, -z], [x1, y0, z], [x0, y0, z]], [0, -1, 0], [[x0, -z], [x1, -z], [x1, z], [x0, z]]);
    }
  }
  // the tints: the leaf shares its material with the rooms' woodwork, which turns its vertex tints
  // on where a building paints some of it; a leaf with none then drew solid black (St. Michael's)
  return { position: new Float32Array(position), normal: new Float32Array(normal), uv: new Float32Array(uv),
    color: new Float32Array(position.length).fill(1), index: new Uint16Array(index) };
}

/**
 * A street door's leaf in the plan's frame: hung on the jamb at the portal edge's first end
 * (`hinge`, LEAF_INSET_M inside the wall's outer face; which jamb is ours, nothing records it),
 * `along` the unit vector from the hinge to the free edge, `inward` into the room, `width`, and
 * the leaf's foot and head over the base. pose(t) (t 0 shut .. 1 open) is the direction from the
 * hinge to the free edge, turned inward through OPEN_DEG.
 */
export function leafOf(plan, door) {
  const p = plan.portals.find((q) => q.id === door.portal);
  const [a, b] = p.edge;
  const width = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const along = [(b[0] - a[0]) / width, (b[1] - a[1]) / width];
  const inward = [-door.normal[0], -door.normal[1]];
  const foot = door.floor_m + (p.sill_m ?? 0), head = door.floor_m + (p.head_m ?? 2.1);
  const hinge = [a[0] + inward[0] * LEAF_INSET_M, a[1] + inward[1] * LEAF_INSET_M];
  function pose(t) {
    const th = (OPEN_DEG * Math.PI / 180) * Math.max(0, Math.min(1, t));
    return [along[0] * Math.cos(th) + inward[0] * Math.sin(th), along[1] * Math.cos(th) + inward[1] * Math.sin(th)];
  }
  return { portal: p.id, hinge, along, inward, width, foot, head, pose, edge: [a, b] };
}

/** The smoothstep a swing or an ease is drawn through. */
export const eased = (t) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };

// --- the walk ---------------------------------------------------------------------------------

/**
 * The walker's provider for one prepared building (walker.js setSubsurface): the stoop's treads,
 * then the interior's floors (walk.mjs interiorWalk). opts.isOpen(portalId) says whether a street
 * door stands open (shut, its opening is a wall either way); opts.ground(e, n, refY), the town's
 * own floor there, so a tread under a raised plank walk never pulls the visitor down to it.
 */
export function entryWalk(entry, frame, opts = {}) {
  const { bake, stoop = [] } = entry;
  const base = interiorWalk(bake, frame);
  const isOpen = opts.isOpen ?? (() => false);
  const ground = opts.ground ?? null;
  const doorEdges = bake.doors.map((d) => ({ portal: d.portal, edge: entry.plan.portals.find((p) => p.id === d.portal).edge }));
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const t of stoop) for (const [x, z] of t.pts) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }

  /** The top tread under a plan point (over the base), or null. */
  function treadAt(x, z) {
    if (!(x >= x0 && x <= x1 && z >= z0 && z <= z1)) return null;
    let y = null;
    for (const t of stoop) if (inBox(x, z, t.pts) && (y === null || t.y > y)) y = t.y;
    return y;
  }
  function floorAt(e, n, refY) {
    const y = base.floorAt(e, n, refY);
    if (Number.isFinite(y)) return y;
    const [x, z] = toPlan(frame, e, n), t = treadAt(x, z);
    if (t === null) return null;
    const g = ground?.(e, n, refY);
    return Number.isFinite(g) && g > frame.y + t ? null : frame.y + t;
  }
  // A shut door is a wall from either side, held off as the walls are (bake.clear, past the
  // near plane's reach), though a step away from it is always let go.
  function shutCrossed(e0, n0, e1, n1) {
    const a = toPlan(frame, e0, n0), b = toPlan(frame, e1, n1);
    for (const d of doorEdges) {
      if (isOpen(d.portal)) continue;
      if (properlyCross(a, b, d.edge[0], d.edge[1])) return true;
      const to = segDist(b, d.edge[0], d.edge[1]);
      if (to < bake.clear - 1e-9 && to < segDist(a, d.edge[0], d.edge[1]) - 1e-9) return true;
    }
    return false;
  }
  const passable = (e0, n0, e1, n1, refY) => base.passable(e0, n0, e1, n1, refY) && !shutCrossed(e0, n0, e1, n1);
  function clamp(e, n, refY, radius = 0, e0 = e, n0 = n) {
    if (passable(e0, n0, e, n, refY)) return null;
    if (passable(e0, n0, e, n0, refY)) return { e, n: n0 };
    if (passable(e0, n0, e0, n, refY)) return { e: e0, n };
    return { e: e0, n: n0 };
  }
  /** Where a visitor at refY stands: { layer, y, walk, room (id or null) } or null off the building. */
  function standAt(e, n, refY) {
    const s = base.standAt(e, n, refY);
    if (!s) return null;
    const [x, z] = toPlan(frame, e, n), c = cellOf(bake, x, z), k = s.layer.room[c];
    return { ...s, room: k >= 0 ? bake.rooms[k] : null };
  }
  /** Whether (e, n) is over the building's grid or its stoop at all (cheap). */
  function near(e, n, pad = 0) {
    const [x, z] = toPlan(frame, e, n);
    const gx = bake.x0, gz = bake.z0, gX = gx + bake.columns * bake.cell, gZ = gz + bake.rows * bake.cell;
    return (x >= Math.min(gx, x0) - pad && x <= Math.max(gX, x1) + pad && z >= Math.min(gz, z0) - pad && z <= Math.max(gZ, z1) + pad);
  }
  // The rooms sit just behind a landmark's reveals. Keep the outer façade solid except at a
  // street door, where the walk (including the shut leaf) takes over before capsule push-out.
  function withinShell(e, n) {
    const [x, z] = toPlan(frame, e, n), fp = entry.plan.footprint;
    // T-4579: an early building of several parts (compound.mjs) stands in its parts' own outlines;
    // its footprint is its main body's, which need not stand on the frame's centre
    const parts = Array.isArray(entry.plan.parts) && entry.plan.parts.length > 1 ? entry.plan.parts : null;
    if (parts) { if (parts.some((q) => Array.isArray(q.polygon) && inRing(x, z, q.polygon))) return true; }
    else if (Math.abs(x) <= fp.width_m / 2 && Math.abs(z) <= fp.depth_m / 2) return true;
    // T-4440: and a part standing out of the main body (a 1904 house's rear wings)
    if (Array.isArray(fp.parts) && fp.parts.some((q) => Array.isArray(q.polygon) && inRing(x, z, q.polygon))) return true;
    return doorEdges.some(({ edge: [a, b] }, i) => {
      const dx = x - a[0], dz = z - a[1], [nx, nz] = bake.doors[i].normal;
      const out = dx * nx + dz * nz;
      if (out < 0 || out > 1) return false;
      const sx = b[0] - a[0], sz = b[1] - a[1], t = (dx * sx + dz * sz) / (sx * sx + sz * sz);
      return t >= 0 && t <= 1;
    });
  }
  return { bake, frame, floorAt, clamp, passable, standAt, near, treadAt, withinShell, arrive: base.arrive, arriveAt: base.arriveAt };
}

/**
 * Whether a point stands in a room of a prepared building (not its threshold, not the street).
 * Used for the ease, so the step over the sill is the moment it turns.
 */
export function inRoom(entry, frame, e, n, refY) {
  const [x, z] = toPlan(frame, e, n), c = cellOf(entry.bake, x, z);
  const L = layerAt(entry.bake, c, refY - frame.y);
  return !!L && L.room[c] >= 0;
}

// --- the ease ---------------------------------------------------------------------------------

/**
 * Street to room over EASE_S: update(dt, inside) moves the linear clock toward 1 inside, 0
 * outside, and answers the eased mix (smoothstep), which world.js setIndoor takes. A step back
 * out mid-ease turns it round from where it is, never jumps.
 */
export function createCrossing(seconds = EASE_S) {
  let u = 0;
  return {
    get u() { return u; },
    get mix() { return eased(u); },
    update(dt, inside) {
      const target = inside ? 1 : 0, step = Math.max(0, dt) / seconds;
      u = u < target ? Math.min(target, u + step) : Math.max(target, u - step);
      return eased(u);
    },
    reset(inside = false) { u = inside ? 1 : 0; return eased(u); },
  };
}

/** Whether plan segment a-b crosses any of the building's street doors (for the tests). */
export function crossesDoor(entry, a, b) {
  return entry.bake.doors.some((d) => {
    const e = entry.plan.portals.find((p) => p.id === d.portal).edge;
    return properlyCross(a, b, e[0], e[1]);
  });
}
