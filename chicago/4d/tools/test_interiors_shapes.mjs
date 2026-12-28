#!/usr/bin/env node
/**
 * T-4080: rooms that are not boxes. node --test tools/test_interiors_shapes.mjs   (from chicago/4d)
 *
 * The ticket: "L-shaped rooms, bays, alcoves, closets and chimney breasts; coved, sloped and
 * mansard ceilings; double-height voids; archways and sliding doors between rooms." Acceptance:
 * "One plan of each shape walks cleanly and draws through its portals."
 *
 *   1. One small plan of each shape (below) passes the contract, assembles, bakes a walk with a
 *      way in, every room and flight reached from the street and nothing walkable under the
 *      walk's headroom, and is drawn through its portals: from a metre and a half back on each
 *      side of every doorway, archway, sliding door and void, the room beyond is among the rooms
 *      portal culling draws (cells.mjs) and the first surface seen through the opening's middle is
 *      a room drawn; and from every 0.4 m of walkable floor, no ray all round or through any
 *      opening first meets a room that is not drawn.
 *   2. Each shape is what it says: the ceilings come down where they should, a breast and a
 *      closet take floor the room does not walk, a void is seen through from the gallery.
 *   3. The contract refuses a ceiling too low to stand under, a cove under the roof, a floor inside
 *      a double-height room and a void off the wall it opens in.
 *   4. The houses of 1871 use them (house.mjs, shapes.mjs layShapes): closets, chimney breasts with
 *      the room's stove before them, coves and wide openings between double parlours, each plan
 *      still checked, walked and the same every run.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { validatePlan, SCHEMA } from '../interiors/lib/plan.mjs';
import { assembleInterior, finishesOf, ceilingPlanes, ceilingAt, TAG } from '../interiors/lib/assemble.mjs';
import { bakeWalk, reach, cellOf, HEADROOM_M } from '../interiors/lib/walk.mjs';
import { cellGraph, visibleRooms } from '../interiors/lib/cells.mjs';
import { strictlyInside, rect } from '../interiors/lib/geometry.mjs';
import { shapedCeiling, lowestCeiling, notchEdge } from '../interiors/lib/shapes.mjs';
import { generateHousePlan, plans as housePlans } from '../interiors/lib/house.mjs';
import { furnishPlan } from '../interiors/lib/furnish.mjs';
import { formOf } from '../interiors/lib/exterior.mjs';

const read = (rel) => JSON.parse(fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8'));
const library = read('interiors/library/rooms-1871.json');
const finishes = finishesOf(library);
const EYE_M = 1.68;

// --- the plans ----------------------------------------------------------------------------------

const W = 7, D = 9, X = W / 2, Z = D / 2;
function plan(id, rooms, portals, { levels = [{ index: 0, floor_m: 0, height_m: 3.3 }], stairs = [], footprint = {} } = {}) {
  return {
    schema: SCHEMA, building: `t4080_${id}`, year: 1871, kit: 'test', library: library.id, grade: 'reconstructed', sources: [],
    footprint: { width_m: W, depth_m: D, eave_m: 7, ...footprint }, levels,
    rooms: rooms.map(([rid, kind, polygon, ceiling, extra]) => ({ id: rid, level: 0, kind, polygon, ceiling: { form: 'flat', height_m: 3.0, ...ceiling }, grade: 'reconstructed', sources: [], ...extra })),
    portals: portals.map(([pid, kind, a, b, edge, extra]) => ({ id: pid, kind, rooms: [a, b], edge, sill_m: kind === 'window' ? 0.8 : 0, head_m: kind === 'window' ? 2.4 : 2.2,
      state: kind === 'window' ? 'fixed' : 'open', grade: 'reconstructed', sources: [], ...extra })),
    stairs, slots: [], lamps: [], fittings: [],
  };
}
const front = (room, x0 = -0.45, x1 = 0.45) => ['street', 'street_door', room, 'outside', [[x0, -Z], [x1, -Z]]];
const back = (room, x0 = -0.5, x1 = 0.5) => ['back_window', 'window', room, 'outside', [[x0, Z], [x1, Z]]];
const L_ROOM = [[-X, -Z], [X, -Z], [X, 0], [0, 0], [0, Z], [-X, Z]];
const bay = [[-X, -3.5], [-1.4, -3.5], [-0.9, -Z], [0.9, -Z], [1.4, -3.5], [X, -3.5], [X, Z], [-X, Z]];
const alcove = [[-X, -Z], [X, -Z], [X, 1], [1, 1], [1, 2.6], [-1, 2.6], [-1, 1], [-X, 1]];
const closetAt = [[1.9, 3.5], [X, 3.5], [X, Z], [1.9, Z]];

const SHAPES = {
  l_shaped: plan('l', [['parlor', 'parlor', L_ROOM], ['back', 'dining_room', rect(0, 0, X, Z)]],
    [front('parlor'), ['door', 'doorway', 'parlor', 'back', [[0, 1.5], [0, 2.4]]], back('back', 1.5, 2.5)]),
  bay: plan('bay', [['front', 'parlor', [...bay.slice(0, 6), [X, 1], [-X, 1]]], ['back', 'chamber', rect(-X, 1, X, Z)]],
    [front('front'), ['door', 'doorway', 'front', 'back', [[1.5, 1], [2.35, 1]]],
      ['bay_l', 'window', 'front', 'outside', [[-1.35, -3.6], [-0.95, -4.4]]], ['bay_r', 'window', 'front', 'outside', [[0.95, -4.4], [1.35, -3.6]]]],
    { footprint: { parts: [{ id: 'house', polygon: bay }] } }),
  alcove: plan('alcove', [['chamber', 'chamber', [[-X, 1], [-1, 1], [-1, 2.6], [1, 2.6], [1, 1], [X, 1], [X, Z], [-X, Z]]], ['front', 'parlor', alcove]],
    [front('front'), ['door', 'doorway', 'front', 'chamber', [[2, 1], [2.9, 1]]]]),
  closet: plan('closet', [['chamber', 'chamber', [[-X, -Z], [X, -Z], [X, 3.5], [1.9, 3.5], [1.9, Z], [-X, Z]]], ['closet', 'clothes_closet', closetAt]],
    [front('chamber'), ['closet_door', 'doorway', 'chamber', 'closet', [[2.325, 3.5], [3.075, 3.5]]]]),
  chimney_breast: plan('breast', [['parlor', 'parlor', notchEdge(rect(-X, -Z, X, Z), 3, 3.8, 5.2, 0.4), {}, { chimney: { edge: [[-3.1, 0.7], [-3.1, -0.7]] } }]],
    [front('parlor'), back('parlor')]),
  coved: plan('coved', [['parlor', 'parlor', L_ROOM, { form: 'coved', cove_m: 0.3 }], ['back', 'dining_room', rect(0, 0, X, Z)]],
    [front('parlor'), ['door', 'doorway', 'parlor', 'back', [[0, 1.5], [0, 2.4]]]]),
  sloped: plan('sloped', [['room', 'kitchen', rect(-X, -Z, X, Z), { form: 'sloped', low_m: 2.2, fall: '+z' }]], [front('room'), back('room')]),
  mansard: plan('mansard', [['room', 'chamber', rect(-X, -Z, X, Z), { form: 'mansard', cove_m: 0.8 }]], [front('room')]),
  double_height: plan('void', [
    ['hall', 'house_hall', rect(-X, -Z, -1.5, Z)],
    ['tall', 'parlor', rect(-1.5, -Z, X, Z), { height_m: 6.0 }, { spans_levels: 1 }],
    ['gallery', 'house_hall', rect(-X, -Z, -1.5, Z), { height_m: 2.7 }, { level: 1 }],
  ], [
    front('hall', -2.4, -1.6), front('tall', 0.5, 1.5).map((v, i) => (i === 0 ? 'street2' : v)),
    ['door', 'doorway', 'hall', 'tall', [[-1.5, 2.6], [-1.5, 3.5]]],
    ['void', 'void', 'gallery', 'tall', [[-1.5, -3.5], [-1.5, 2.0]], { sill_m: 1.0, head_m: 2.5 }],
    ['high_window', 'window', 'tall', 'outside', [[X, -1], [X, 0.5]], { sill_m: 4.1, head_m: 5.7 }],
  ], {
    levels: [{ index: 0, floor_m: 0, height_m: 3.3 }, { index: 1, floor_m: 3.3, height_m: 3.0 }],
    stairs: [{ id: 's0', from: { level: 0, room: 'hall' }, to: { level: 1, room: 'gallery' }, polygon: rect(-X, -2.5, -2.6, 1.75),
      width_m: 0.9, risers: 18, tread_m: 0.25, grade: 'reconstructed', sources: [] }],
  }),
  archway_and_sliding_doors: plan('openings', [['front', 'parlor', rect(-X, -Z, X, -1.5)], ['middle', 'sitting_room', rect(-X, -1.5, X, 1.5)], ['back', 'dining_room', rect(-X, 1.5, X, Z)]],
    [front('front'), ['arch', 'archway', 'front', 'middle', [[-0.9, -1.5], [0.9, -1.5]], { head_m: 2.4 }],
      ['slide', 'sliding_doors', 'middle', 'back', [[-0.9, 1.5], [0.9, 1.5]], { head_m: 2.5 }]]),
};

// --- rays against the assembled rooms (as tools/test_interiors_cells.mjs) ------------------------

function surfaces(mesh) {
  const parts = [];
  for (const c of mesh.classes) {
    if (c.material === 'glass') continue;
    for (let k = 0; k < c.parts.length / 5; k++) {
      const [, vs, , is, ic] = c.parts.subarray(k * 5, k * 5 + 5);
      const tri = new Float64Array(ic * 3), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let q = 0; q < ic; q++) {
        const v = (vs + c.index[is + q]) * 3;
        for (let a = 0; a < 3; a++) { const x = c.position[v + a]; tri[q * 3 + a] = x; lo[a] = Math.min(lo[a], x); hi[a] = Math.max(hi[a], x); }
      }
      parts.push({ room: c.cells[k], tri, lo, hi });
    }
  }
  return parts;
}
function boxHit(o, d, lo, hi) {
  let t0 = 0, t1 = Infinity;
  for (let a = 0; a < 3; a++) {
    if (Math.abs(d[a]) < 1e-12) { if (o[a] < lo[a] - 1e-6 || o[a] > hi[a] + 1e-6) return Infinity; continue; }
    let ta = (lo[a] - 1e-6 - o[a]) / d[a], tb = (hi[a] + 1e-6 - o[a]) / d[a];
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    if (t0 > t1) return Infinity;
  }
  return t0;
}
/** The room of the first surface a ray meets facing it, or -1. */
function firstRoom(parts, o, d) {
  let best = Infinity, room = -1;
  for (const p of parts) {
    if (boxHit(o, d, p.lo, p.hi) >= best) continue;
    const t = p.tri;
    for (let q = 0; q < t.length; q += 9) {
      const e1 = [t[q + 3] - t[q], t[q + 4] - t[q + 1], t[q + 5] - t[q + 2]], e2 = [t[q + 6] - t[q], t[q + 7] - t[q + 1], t[q + 8] - t[q + 2]];
      const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
      const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
      if (det < 1e-12) continue;
      const f = 1 / det, s = [o[0] - t[q], o[1] - t[q + 1], o[2] - t[q + 2]];
      const u = f * (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]);
      if (u < 0 || u > 1) continue;
      const qq = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
      const v = f * (d[0] * qq[0] + d[1] * qq[1] + d[2] * qq[2]);
      if (v < 0 || u + v > 1) continue;
      const tt = f * (e2[0] * qq[0] + e2[1] * qq[1] + e2[2] * qq[2]);
      if (tt > 1e-4 && tt < best) { best = tt; room = p.room; }
    }
  }
  return room;
}
const ROUND = Array.from({ length: 64 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 64, r = Math.sqrt(1 - y * y), a = i * Math.PI * (3 - Math.sqrt(5));
  return [r * Math.cos(a), y, r * Math.sin(a)];
});

// --- 1 ------------------------------------------------------------------------------------------

const built = new Map();
function build(name) {
  if (built.has(name)) return built.get(name);
  const p = SHAPES[name];
  const mesh = assembleInterior({ plan: p, finishes, cells: true, debug: true });
  const out = { plan: p, mesh, bake: bakeWalk(p), graph: cellGraph(p), parts: surfaces(mesh) };
  built.set(name, out);
  return out;
}
const SEE = new Set(['doorway', 'archway', 'sliding_doors', 'void']);

for (const name of Object.keys(SHAPES)) {
  test(`${name.replace(/_/g, ' ')}: checked, walked from the street and drawn through its portals`, () => {
    const { plan: p, mesh, bake, graph, parts } = build(name);
    assert.deepEqual(validatePlan(p).errors, []);
    assert.ok(mesh.stats.triangles > 0 && mesh.notes.length === 0, mesh.notes.join('; '));
    // walks cleanly: a way in, every room and flight reached, nothing walkable too low
    assert.deepEqual(bake.notes, []);
    const rc = reach(bake);
    assert.deepEqual(p.rooms.map((r) => r.id).filter((id) => !rc.rooms.has(id)), [], 'every room reached from the street');
    assert.deepEqual(p.stairs.map((s) => s.id).filter((id) => !rc.flights.has(id)), [], 'every flight climbed');
    for (const L of bake.layers) for (let c = 0; c < L.kind.length; c++) {
      if (L.kind[c] === 1) assert.ok(L.ceil[c] - L.h[c] >= HEADROOM_M - 1e-6, `${L.key}: a walkable cell under ${HEADROOM_M} m`);
    }
    // through each opening between two rooms, from a metre and a half back on either side
    let seen = 0;
    for (const o of p.portals) {
      if (!SEE.has(o.kind) || o.rooms.includes('outside')) continue;
      const [a, b] = o.edge, mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
      const ix = o.rooms.map((id) => p.rooms.findIndex((r) => r.id === id));
      const top = Math.max(...ix.map((i) => graph.rooms[i].y0));
      for (const [from, to] of [[ix[0], ix[1]], [ix[1], ix[0]]]) {
        const room = p.rooms[from];
        const s = strictlyInside([mid[0] + n[0] * 0.05, mid[1] + n[1] * 0.05], room.polygon, 1e-6) ? 1 : -1;
        const at = [mid[0] + s * n[0] * 1.5, mid[1] + s * n[1] * 1.5];
        if (!strictlyInside(at, room.polygon, 1e-6)) continue;
        const y = graph.rooms[from].y0 + EYE_M;
        const v = visibleRooms(graph, { x: at[0], y, z: at[1] });
        assert.ok(v.start.includes(from), `the eye is in ${room.id}`);
        assert.ok(v.rooms.has(to), `${p.rooms[to].id} drawn through the ${o.kind} ${o.id}`);
        const aim = top + (o.sill_m + Math.min(o.head_m, o.sill_m + 1.6)) / 2;
        const hit = firstRoom(parts, [at[0], y, at[1]], [mid[0] - at[0], aim - y, mid[1] - at[1]]);
        assert.ok(hit >= 0 && v.rooms.has(hit), `what is seen through ${o.id} from ${room.id} is drawn`);
        seen++;
      }
    }
    assert.ok(seen > 0 || p.portals.every((o) => !SEE.has(o.kind) || o.rooms.includes('outside')));
    // nothing in view is culled, from every 0.4 m of walkable floor
    const aims = p.portals.filter((o) => SEE.has(o.kind) && !o.rooms.includes('outside')).map((o) => [(o.edge[0][0] + o.edge[1][0]) / 2, o.edge[0][1] / 2 + o.edge[1][1] / 2]);
    let eyes = 0;
    for (const L of bake.layers) for (let j = 0; j < bake.rows; j += 8) for (let i = 0; i < bake.columns; i += 8) {
      const c = j * bake.columns + i;
      if (L.kind[c] !== 1) continue;
      const o = [bake.x0 + (i + 0.5) * bake.cell, L.h[c] + EYE_M, bake.z0 + (j + 0.5) * bake.cell];
      const drawn = visibleRooms(graph, { x: o[0], y: o[1], z: o[2] }).rooms;
      const dirs = [...ROUND, ...aims.flatMap(([x, z]) => [1.2, 2.0, 3.6, 4.6].map((h) => [x - o[0], h - o[1], z - o[2]]))];
      for (const d of dirs) {
        const room = firstRoom(parts, o, d);
        assert.ok(room < 0 || drawn.has(room), `${name}: from (${o.map((x) => x.toFixed(2))}) a ray meets ${p.rooms[room]?.id}, not drawn`);
      }
      eyes++;
    }
    assert.ok(eyes > 10, `${eyes} eyes`);
  });
}

// --- 2 ------------------------------------------------------------------------------------------

const regionsOf = (p, id) => { const r = p.rooms.find((x) => x.id === id); return ceilingPlanes(r, p.levels[r.level], null, p.footprint); };
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;

test('a coved ceiling comes down its cove at the walls the room stands inside of, and stays flat at an L\'s inner walls', () => {
  const p = SHAPES.coved, g = regionsOf(p, 'parlor');
  assert.ok(near(ceilingAt(g, -X + 1e-9, -2), 2.7) && near(ceilingAt(g, -X + 0.15, -2), 2.85) && near(ceilingAt(g, -1.5, -2.5), 3.0));
  // beside the re-entrant walls (x = 0 above z = 0, z = 0 right of x = 0) the ceiling is flat
  assert.ok(near(ceilingAt(g, -0.05, 1.5), 3.0) && near(ceilingAt(g, 1.5, -0.05), 3.0));
  assert.ok(near(lowestCeiling(p.rooms[0]), 2.7));
  // the walls rise to the cove: none of the parlour's wall reaches higher than 2.7 m at the outer walls
  const { mesh } = build('coved');
  let top = 0;
  for (const c of mesh.classes) for (let t = 0; t < c.tags.length; t++) {
    if (c.tags[t] !== TAG.wall) continue;
    // a part's index counts from its own vertexStart
    let k5 = 0;
    while (k5 + 5 < c.parts.length && t * 3 >= c.parts[k5 + 5 + 3]) k5 += 5;
    for (let k = 0; k < 3; k++) {
      const v = c.parts[k5 + 1] + c.index[t * 3 + k], x = c.position[v * 3], y = c.position[v * 3 + 1];
      if (near(x, -X, 1e-4)) top = Math.max(top, y);
    }
  }
  assert.ok(near(top, 2.7, 1e-4), `the west wall rises to ${top}`);
});

test('a sloped ceiling falls to its low side and a mansard one cants down at every wall; neither under 2.1 m', () => {
  const s = regionsOf(SHAPES.sloped, 'room');
  assert.ok(near(ceilingAt(s, 0, -Z), 3.0) && near(ceilingAt(s, 0, Z), 2.2) && near(ceilingAt(s, 0, 0), 2.6));
  const m = regionsOf(SHAPES.mansard, 'room');
  assert.ok(near(ceilingAt(m, X, 0), 2.2) && near(ceilingAt(m, X - 0.2, 0), 2.6) && near(ceilingAt(m, 0, 0), 3.0));
  assert.equal(shapedCeiling({ polygon: rect(0, 0, 1, 1), ceiling: { form: 'coved', height_m: 3 } }), null, 'a cove with no cove_m is drawn flat, as before');
  const { bake } = build('sloped');
  const L = bake.layers[0], c = cellOf(bake, 0, Z - 0.3);
  assert.ok(L.ceil[c] - L.h[c] > HEADROOM_M && L.ceil[c] < 2.35, `the low side: ${L.ceil[c]}`);
});

test('a chimney breast, an alcove\'s neighbour and a closet take floor the room around them does not walk', () => {
  const { bake } = build('chimney_breast');
  const L = bake.layers[0];
  assert.notEqual(L.kind[cellOf(bake, -3.3, 0)], 1, 'inside the breast');
  assert.equal(L.kind[cellOf(bake, -3.2, 2)], 1, 'beside it');
  const cl = build('closet').bake, room = cl.layers[0].room[cellOf(cl, 2.7, 4.0)];
  assert.equal(cl.rooms[room], 'closet');
  const al = build('alcove').bake;
  assert.equal(al.rooms[al.layers[0].room[cellOf(al, 0, 2.2)]], 'front', 'the alcove is the front room\'s');
});

test('a double-height room is seen from its gallery through the void, over a parapet nobody walks past', () => {
  const { plan: p, bake, graph, parts } = build('double_height');
  const tall = p.rooms.findIndex((r) => r.id === 'tall');
  // from the gallery, 1.2 m back from the void, a ray out through it meets the tall room's far wall
  const y = 3.3 + EYE_M, v = visibleRooms(graph, { x: -2.7, y, z: 3.0 });
  assert.ok(v.rooms.has(tall));
  assert.equal(firstRoom(parts, [-2.7, y, -3.0], [1, -0.05, 0]), tall);
  // the parapet: below its sill the gallery's wall stands, and the gallery's floor stops short of it
  assert.equal(firstRoom(parts, [-2.7, 3.3 + 0.5, -3.0], [1, 0, 0]), p.rooms.findIndex((r) => r.id === 'gallery'));
  const G = bake.layers.find((L) => L.level === 1), c = cellOf(bake, -1.55, -1.0);
  assert.notEqual(G.kind[c], 1, 'nobody stands at the void\'s edge');
});

// --- 3 ------------------------------------------------------------------------------------------

test('the contract refuses a ceiling too low, a cove under the roof, a floor inside a tall room and a void off its wall', () => {
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const errs = (p) => validatePlan(p).errors.join('\n');
  const low = clone(SHAPES.mansard); low.rooms[0].ceiling.cove_m = 1.0;
  assert.match(errs(low), /comes down to 2\.00 m, under 2\.1 m/);
  const fall = clone(SHAPES.sloped); fall.rooms[0].ceiling.fall = 'down';
  assert.match(errs(fall), /a sloped ceiling needs low_m/);
  const roofed = clone(SHAPES.mansard); roofed.levels[0].roof = 'mansard';
  assert.match(errs(roofed), /takes the roof's own shape/);
  const floor = clone(SHAPES.double_height);
  floor.rooms.push({ ...floor.rooms[2], id: 'inside', polygon: rect(0, 0, 2, 2) });
  assert.match(errs(floor), /room inside on level 1 stands inside the double-height room tall/);
  const off = clone(SHAPES.double_height); off.portals.find((o) => o.id === 'void').edge = [[-1.0, -3.5], [-1.0, 2.0]];
  assert.match(errs(off), /portal void: edge does not lie along a wall of room gallery/);
  const span = clone(SHAPES.double_height); span.rooms[1].spans_levels = 2;
  assert.match(errs(span), /spans_levels must be a whole number/);
});

// --- 4 ------------------------------------------------------------------------------------------

test('the houses of 1871 have closets, chimney breasts with their stoves, coves and double parlours, every plan checked', () => {
  const kit = read('data/context/1871/kit.json'), ctx = read('data/context/1871.json');
  const T = new Map(kit.templates.map((t) => [t.id, t]));
  const houses = (ctx.buildings ?? ctx).filter((b) => T.get(b.kit) && housePlans(T.get(b.kit)));
  const n = { plans: 0, walked: 0, stranded: 0, closet: 0, breast: 0, stove: 0, cove: 0, archway: 0, sliding_doors: 0 };
  for (let i = 0; i < houses.length; i += 40) {
    const b = houses[i], t = T.get(b.kit), r = generateHousePlan(b, t, library);
    assert.ok(r.ok, `${b.id}: ${r.errors.join('; ')}`);
    n.plans++;
    for (const x of r.plan.rooms) {
      if (x.kind === 'clothes_closet') n.closet++;
      if (x.ceiling.form === 'coved') n.cove++;
      if (x.chimney) n.breast++;
    }
    for (const o of r.plan.portals) if (o.kind in n) n[o.kind]++;
    if (i % 80 === 0) {
      n.walked++;
      // walked, furnished, and the stove stands before the breast. Every 80th, two of the loop's
      // steps (each time the town is re-laid, 2026-12-20, -25 and -26, so few samples may hold no
      // stove before a breast)
      const form = formOf(t, b), bake = bakeWalk(r.plan, { template: form });
      const rc = reach(bake);
      // every room shaped here (a few garrets of the town are stranded before it: test_interiors_walk.mjs)
      const shaped = new Set(r.plan.rooms.filter((x) => x.chimney || x.kind === 'clothes_closet' || x.ceiling.form === 'coved').map((x) => x.id));
      for (const o of r.plan.portals) if (o.kind === 'archway' || o.kind === 'sliding_doors' || o.id.endsWith('_closet_door')) o.rooms.forEach((id) => shaped.add(id));
      // A plan a narrow upper hall strands (its garret stair closes the way past to plain rooms as well) is not
      // the shapes' doing: test_interiors_walk.mjs counts those and holds their number. It is not walked here.
      if (r.plan.rooms.some((x) => !shaped.has(x.id) && !rc.rooms.has(x.id))) { n.stranded++; continue; }
      assert.deepEqual([...shaped].filter((id) => !rc.rooms.has(id)), [], `${b.id}: every room shaped is reached`);
      const f = furnishPlan(r.plan, { library, kit: read('interiors/furniture/period-kit.json'), template: form, bake });
      for (const x of r.plan.rooms.filter((q) => q.chimney)) {
        const stove = f.plan.slots.find((s) => s.room === x.id && s.tags.includes('stove'));
        if (!stove) continue;
        const [a, c] = x.chimney.edge, along = Math.hypot(c[0] - a[0], c[1] - a[1]);
        const t0 = ((stove.at[0] - a[0]) * (c[0] - a[0]) + (stove.at[1] - a[1]) * (c[1] - a[1])) / along;
        if (t0 > 0 && t0 < along) n.stove++;
      }
    }
  }
  console.log(`T-4080 in ${n.plans} houses: ${n.closet} closets, ${n.breast} chimney breasts (${n.stove} stoves before one, of those furnished), ${n.cove} coves, ${n.archway} archways and ${n.sliding_doors} sliding doors`);
  assert.ok(n.stranded <= n.walked * 0.1, `${n.stranded} of ${n.walked} houses walked are stranded by their upper halls`);
  for (const k of ['closet', 'breast', 'stove', 'archway', 'sliding_doors']) assert.ok(n[k] > 0, `some house has a ${k}`);
  // the same house, the same shapes
  const b = houses[0], again = [generateHousePlan(b, T.get(b.kit), library), generateHousePlan(b, T.get(b.kit), library)];
  assert.deepEqual(again[0].plan, again[1].plan);
});
