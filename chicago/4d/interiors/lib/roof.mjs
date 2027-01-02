// Rooms under the roof (T-4082): a garret under a gable or hip, chambers under a mansard.
//
// The roof is the one the outside draws (roofHeight in lib/exterior.mjs, held to the mesh by
// tools/test_interiors_plan.mjs). Its clear height inside is the outer height less ROOF_M of
// rafters and boards. The floor under the roof is the top storey's ceiling, at the eave.
//
//   a room        stands where the roof clears a KNEE_M knee wall: a rectangle along the
//                 ridge, since every drawn roof is the lower of its slopes. Under a mansard
//                 its front room reaches out under each dormer to the dormer's window.
//   the stair     a flight from the top storey, along the ridge, wholly under STAIR_CLEAR_M
//                 of roof; it stands in a top-storey chamber or (a cottage) a ground room,
//                 never in a hall, whose passage it would block, and leaves its room
//                 walkable between its doors.
//
// A roof drawn too low for that (under 2.25 m at the ridge, under 2.1 m over a floor 0.5 m
// wide and 1.2 m² in all (T-4102), or under 2.0 m over a strip 0.75 m wide and a flight long) has no floored
// room: the house plans without one, and roofTooLow says why. A wall across the roof stands
// only where both its rooms keep that floor. Frame as in lib/exterior.mjs.

import { roofHeight } from './exterior.mjs';
import { flightFor } from './generate.mjs';
import { rect, contains, overlap, insideOrOn, isSimple, segmentOnEdge } from './geometry.mjs';

export const ROOF_M = 0.15;
export const KNEE_M = 1.0;
export const STAIR_CLEAR_M = 2.0;
export const DOOR_HEAD_M = 1.9;
/** T-4102: a room under the roof is stood in: a floor at least STAND_W_M wide (a person's
 *  shoulders) and STAND_FLOOR_M2 in all (the contract's least room) has STAND_M of clear over
 *  it (the contract's least ceiling, lib/plan.mjs). */
export const STAND_M = 2.1;
export const STAND_W_M = 0.5;
export const STAND_FLOOR_M2 = 1.2;
/** Why a roof that could hold a room has none: no top-storey room below holds its flight. */
export const NO_FLIGHT = 'no room below holds a flight up to the roof';
const FLIGHT_W = 0.75;          // the narrowest flight the contract takes
const FLIGHT_WIDTHS = [0.8, 0.75];
const EDGE_GAP_M = 0.15;
const FOOT_LANDING_M = 0.75;   // the floor kept straight on from a garret flight's foot where it can be (T-4075)
const round = (v) => Math.round(v * 1000) / 1000;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/**
 * The rectangle under the roof with at least `clear` metres of clear height, inside the
 * walls: { x: [x0, x1], z: [z0, z1] }, or null. Every drawn roof falls away from its
 * ridge along x and z alike, so the region is a rectangle found along the two axes.
 */
export function roofZone(f, w, d, clear) {
  const need = clear + ROOF_M;
  if (!f || f(0, 0) < need) return null;
  const reach = (g, lim) => {
    if (g(lim) >= need) return lim;
    let a = 0, b = lim;
    for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (g(m) >= need) a = m; else b = m; }
    return a;
  };
  const xk = reach((x) => f(x, 0), w / 2), zk = reach((z) => f(0, z), d / 2);
  return { x: [round(-xk), round(xk)], z: [round(-zk), round(zk)] };
}

/** The highest clear height over a rectangle: at its point nearest the ridge's middle. */
const peakClear = (f, r) => f(clamp(0, r.x[0], r.x[1]), clamp(0, r.z[0], r.z[1])) - ROOF_M;

/**
 * Why a building's drawn roof holds no room, or null when it can: the test that tells a
 * roof drawn too low from a plan that failed. topStorey_m: the storey a flight climbs from.
 */
export function roofTooLow(t, dims, topStorey_m) {
  const f = roofHeight(t, dims);
  if (!f) return 'a flat roof';
  const w = dims.width_m, d = dims.depth_m;
  if (f(0, 0) - ROOF_M < 2.1) return `${(f(0, 0) - ROOF_M).toFixed(2)} m under the ridge`;
  // T-4102: a ridge just over 2.1 m leaves no floor to stand on: nothing too low to stand in
  const zs = roofZone(f, w, d, STAND_M);
  if (!zs || zs.x[1] - zs.x[0] < STAND_W_M || zs.z[1] - zs.z[0] < STAND_W_M || (zs.x[1] - zs.x[0]) * (zs.z[1] - zs.z[0]) < STAND_FLOOR_M2) {
    return `under ${STAND_M} m of roof over a floor ${STAND_W_M} m wide and ${STAND_FLOOR_M2} m² in all`;
  }
  const z2 = roofZone(f, w, d, STAIR_CLEAR_M);
  if (!z2 || z2.x[1] - z2.x[0] < FLIGHT_W) return `under ${STAIR_CLEAR_M} m of roof over a strip ${FLIGHT_W} m wide`;
  if (!flightFor(topStorey_m, z2.z[1] - z2.z[0] - 2 * EDGE_GAP_M)) return `a ${(z2.z[1] - z2.z[0]).toFixed(2)} m run under ${STAIR_CLEAR_M} m of roof, too short for a flight`;
  return null;
}

/**
 * Which of a room's doors a visitor at the foot of a flight standing in it can still walk
 * to: a 0.1 m grid of the room, less the flight, keeping `passage` metres clear of the walls
 * and the flight, flooded from the foot. Returns one boolean a door, or null when the foot
 * itself has no room to stand.
 */
const GRID_M = 0.1;
const WELL_PASSAGE_M = 0.6;    // T-4183: the passage kept beside the stair well of the flight below
// a polygon's box [x0, z0, x1, z1] when it is an axis-aligned rectangle, else null
function boxOf(poly) {
  if (poly.length !== 4) return null;
  const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]);
  const b = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
  return poly.every((p) => (Math.abs(p[0] - b[0]) < 1e-9 || Math.abs(p[0] - b[2]) < 1e-9) && (Math.abs(p[1] - b[1]) < 1e-9 || Math.abs(p[1] - b[3]) < 1e-9))
    && new Set(poly.map((p) => `${p[0] === b[0]},${p[1] === b[1]}`)).size === 4 ? b : null;
}
const grids = new WeakMap();   // a room's free cells for a passage, before any flight
function roomGrid(poly, passage) {
  const byPassage = grids.get(poly) ?? grids.set(poly, new Map()).get(poly);
  if (byPassage.has(passage)) return byPassage.get(passage);
  const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]);
  const x0 = Math.min(...xs), z0 = Math.min(...zs), x1 = Math.max(...xs), z1 = Math.max(...zs);
  const g = GRID_M, nx = Math.ceil((x1 - x0) / g), nz = Math.ceil((z1 - z0) / g);
  const m = (passage - g) / 2;   // a cell's centre this far from the walls and the flight
  const base = new Uint8Array(nx * nz);
  const box = boxOf(poly);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = x0 + (i + 0.5) * g, z = z0 + (j + 0.5) * g;
    // a rectangular room (most are) by its sides; any other shape point by point
    if (box ? x - m >= x0 - 1e-6 && x + m <= x1 + 1e-6 && z - m >= z0 - 1e-6 && z + m <= z1 + 1e-6
      : [[x - m, z], [x + m, z], [x, z - m], [x, z + m]].every((p) => insideOrOn(p, poly, 1e-6))) base[i * nz + j] = 1;
  }
  const out = { x0, z0, nx, nz, m, base };
  byPassage.set(passage, out);
  return out;
}

// T-4183: `wells` are the flights from the storey below that open into the room; their stair
// wells are no floor either, so a garret flight laid beside one must leave the passage past both
// (a 7.9 m house had its back chambers cut off by 0.4 m between the two).
function reachedFrom(poly, flight, foot, doors, passage = 0.6, wells = []) {
  const { x0, z0, nx, nz, m, base } = roomGrid(poly, passage);
  const g = GRID_M;
  const ok = base.slice();
  // a well needs only a walker's passage beside it (WELL_PASSAGE_M), not the room's
  const mw = Math.min(m, (WELL_PASSAGE_M - g) / 2);
  for (const [fl, mm] of [[flight, m], ...wells.map((w) => [w, mw])]) {
    const fx = [Math.min(...fl.map((p) => p[0])) - mm, Math.max(...fl.map((p) => p[0])) + mm];
    const fz = [Math.min(...fl.map((p) => p[1])) - mm, Math.max(...fl.map((p) => p[1])) + mm];
    for (let i = Math.max(0, Math.floor((fx[0] - x0) / g)); i < nx && x0 + (i + 0.5) * g < fx[1]; i++) {
      const x = x0 + (i + 0.5) * g;
      if (x <= fx[0]) continue;
      for (let j = Math.max(0, Math.floor((fz[0] - z0) / g)); j < nz && z0 + (j + 0.5) * g < fz[1]; j++) {
        if (z0 + (j + 0.5) * g > fz[0]) ok[i * nz + j] = 0;
      }
    }
  }
  // the free cells within 0.6 m of a point
  const near = (pt) => {
    const out = [];
    const i0 = Math.max(0, Math.floor((pt[0] - 0.6 - x0) / g)), i1 = Math.min(nx - 1, Math.ceil((pt[0] + 0.6 - x0) / g));
    const j0 = Math.max(0, Math.floor((pt[1] - 0.6 - z0) / g)), j1 = Math.min(nz - 1, Math.ceil((pt[1] + 0.6 - z0) / g));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      if (ok[i * nz + j] && Math.hypot(x0 + (i + 0.5) * g - pt[0], z0 + (j + 0.5) * g - pt[1]) <= 0.6) out.push(i * nz + j);
    }
    return out;
  };
  const start = near(foot);
  if (!start.length) return null;
  const seen = new Uint8Array(nx * nz);
  const q = [start[0]];
  seen[start[0]] = 1;
  while (q.length) {
    const c = q.pop(), i = Math.floor(c / nz), j = c % nz;
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
      if (a < 0 || b < 0 || a >= nx || b >= nz) continue;
      const k = a * nz + b;
      if (ok[k] && !seen[k]) { seen[k] = 1; q.push(k); }
    }
  }
  return doors.map((d) => near(d.at).some((k) => seen[k]));
}

/** Every room reached from the street over walked portals and links, less some portals. */
function allReached(roomIds, portals, links, without) {
  const walked = new Set(['doorway', 'archway', 'sliding_doors', 'open', 'street_door']);
  const adj = new Map([...roomIds, 'outside'].map((k) => [k, []]));
  const add = (a, b) => { adj.get(a)?.push(b); adj.get(b)?.push(a); };
  for (const p of portals) if (walked.has(p.kind) && !without.has(p.id)) add(p.rooms[0], p.rooms[1]);
  for (const [a, b] of links) add(a, b);
  const seen = new Set(['outside']);
  const q = ['outside'];
  while (q.length) for (const n of adj.get(q.shift()) ?? []) if (!seen.has(n)) { seen.add(n); q.push(n); }
  return roomIds.every((id) => seen.has(id));
}

/**
 * Lay out the level under the roof into a house plan being built.
 * ctx: { t, w, d, h, levels, rooms, portals, flights, kinds, R, room, portal, zl }
 *   room(id, level, kind, polygon, ceiling) and portal(kind, a, b, edge, extra) add to the plan.
 * Returns { level, stair } when it laid one out, { none } when the drawn roof holds no room,
 * or { reason } when this seed could not place it (the caller reseeds).
 */
export function layoutRoof(ctx) {
  const { t, w, d, h, levels, rooms, portals, flights, kinds, R } = ctx;
  const n = levels.length;
  const T = n - 1;
  const dims = { width_m: w, depth_m: d, eave_m: h };
  const low = roofTooLow(t, dims, levels[T].height_m);
  if (low) return { none: low };
  // the last draw of a house whose rooms below hold no flight up: the roof stays unfloored
  if (ctx.garret === false) return { none: NO_FLIGHT };
  const kind = t.roof === 'mansard' ? 'attic_chamber' : 'garret';
  if (!kinds[kind]) return { reason: `the library has no ${kind}` };
  const f = roofHeight(t, dims);
  const z1 = roofZone(f, w, d, KNEE_M), z2 = roofZone(f, w, d, STAIR_CLEAR_M);

  // --- the flight up from the top storey -------------------------------------------------
  // along the ridge (z), or across it (x) where the roof stands high enough that far
  // every legal flight that fits, gentlest first: a steeper one leaves room for its landing
  const variants = (len) => {
    const out = [];
    for (let f = flightFor(levels[T].height_m, len); f; f = flightFor(levels[T].height_m, f.run_m - 0.01)) out.push(f);
    return out;
  };
  const alongs = variants(z2.z[1] - z2.z[0] - 2 * EDGE_GAP_M);
  const acrosses = variants(z2.x[1] - z2.x[0] - 2 * EDGE_GAP_M);
  const below = flights.filter((g) => g.k === T - 1).map((g) => g.poly);
  const belowBoxes = below.map(boxOf);
  const walk = (kd) => kd === 'doorway' || kd === 'archway' || kd === 'sliding_doors' || kd === 'open' || kd === 'street_door';
  const steps = (a, b, size, by) => { const out = []; for (let v = a; v + size <= b + 1e-9; v += by) out.push(round(v)); return out; };
  const dx = z2.x[1] - z2.x[0] < 1.5 ? 0.05 : 0.15;
  // the flights to try, in turn: the widest and gentlest first, along the ridge or across it
  const combos = [];
  for (const [steep, fl] of alongs.entries()) for (const fw of FLIGHT_WIDTHS) combos.push({ fl, fw, steep, across: false });
  for (const [steep, fl] of acrosses.entries()) for (const fw of FLIGHT_WIDTHS) combos.push({ fl, fw, steep, across: true });
  combos.sort((p, q) => (p.steep + (p.fw < 0.8 ? 0.5 : 0)) - (q.steep + (q.fw < 0.8 ? 0.5 : 0)));
  const shapesOf = ({ fl, fw, across }) => {
    const out = [];
    if (!across) for (const x of steps(z2.x[0], z2.x[1], fw, dx)) for (const z of steps(z2.z[0] + EDGE_GAP_M, z2.z[1] - EDGE_GAP_M, fl.run_m, 0.25)) {
      out.push({ poly: rect(x, z, round(x + fw), round(z + fl.run_m)), c: [x + fw / 2, z + fl.run_m / 2], ends: [[x + fw / 2, z - 0.2], [x + fw / 2, z + fl.run_m + 0.2]],
        lands: [rect(x, round(z - FOOT_LANDING_M), round(x + fw), z), rect(x, round(z + fl.run_m), round(x + fw), round(z + fl.run_m + FOOT_LANDING_M))] });
    }
    else for (const z of steps(z2.z[0], z2.z[1], fw, 0.25)) for (const x of steps(z2.x[0] + EDGE_GAP_M, z2.x[1] - EDGE_GAP_M, fl.run_m, dx)) {
      out.push({ poly: rect(x, z, round(x + fl.run_m), round(z + fw)), c: [x + fl.run_m / 2, z + fw / 2], ends: [[x - 0.2, z + fw / 2], [x + fl.run_m + 0.2, z + fw / 2]],
        lands: [rect(round(x - FOOT_LANDING_M), z, x, round(z + fw)), rect(round(x + fl.run_m), z, round(x + fl.run_m + FOOT_LANDING_M), round(z + fw))] });
    }
    return out;
  };
  if (!combos.length) return { reason: 'no flight fits under the roof' };
  // a garret stair rises from a chamber, a kitchen or a back room, or from the hall where
  // it leaves the hall's passage 0.9 m wide; never from the parlor (nor, T-4078, the water closet)
  const hosts = rooms.filter((r) => r.level === T && r.kind !== 'parlor' && r.kind !== 'water_closet');
  // the street and yard doors, and how the plan's rooms reach each other besides portals
  const streetDoors = (ctx.openings ?? []).filter((o) => o.portal === 'street_door').map((o) => ({
    ...o, room: rooms.find((r) => r.level === o.floor && segmentOnEdge(o.edge, r.polygon, 0.01))?.id,
  }));
  const links = [...(ctx.links ?? []), ...streetDoors.filter((o) => o.room).map((o) => ['outside', o.room])];
  const ids = rooms.map((r) => r.id);
  const mid = (e) => [(e[0][0] + e[1][0]) / 2, (e[0][1] + e[1][1]) / 2];
  const hostInfo = hosts.map((host) => {
    const xs = host.polygon.map((q) => q[0]), zs = host.polygon.map((q) => q[1]);
    return {
      host,
      box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)],
      doors: [
        ...portals.filter((p) => p.rooms.includes(host.id) && walk(p.kind)).map((p) => ({ at: mid(p.edge), id: p.id })),
        // the street and yard doors, answered later from the room whose wall holds them
        ...streetDoors.filter((o) => o.room === host.id).map((o) => ({ at: mid(o.edge), id: null })),
      ],
      margin: host.kind === 'house_hall' ? 0.9 : 0.6,   // the passage left beside it
    };
  }).filter((hi) => hi.doors.length);

  // A door the flight leaves no way to moves along its wall to where it can be reached,
  // when the room on its far side has no flight of its own; failing that it is walled up,
  // where it is not a street door and every room is still reached without it.
  const stairRooms = new Set(rooms.filter((r) => flights.some((g) => (g.k === T || g.k === T - 1) && overlap(g.poly, r.polygon))).map((r) => r.id));
  const byId = new Map(portals.map((p) => [p.id, p]));
  const roomOf = new Map(rooms.map((r) => [r.id, r]));
  const slides = (p) => {
    const [a, b] = p.edge, ra = roomOf.get(p.rooms[0]), rb = roomOf.get(p.rooms[1]);
    if (!ra || !rb || p.kind !== 'doorway' || stairRooms.has(p.rooms[0]) || stairRooms.has(p.rooms[1])) return [];
    const ax = Math.abs(a[1] - b[1]) < 1e-6 ? 0 : 1;          // the axis the door runs along
    const span = (r) => [Math.min(...r.polygon.map((q) => q[ax])), Math.max(...r.polygon.map((q) => q[ax]))];
    const [sa, sb] = [span(ra), span(rb)];
    const lo = Math.max(sa[0], sb[0]) + 0.3, hi = Math.min(sa[1], sb[1]) - 0.3;
    const wd = Math.hypot(b[0] - a[0], b[1] - a[1]);
    // the other doors on the same wall line, which a moved door must not run into
    const others = portals.filter((o) => o !== p && o.edge.every((q) => Math.abs(q[1 - ax] - a[1 - ax]) < 1e-6))
      .map((o) => [Math.min(o.edge[0][ax], o.edge[1][ax]) - 0.2, Math.max(o.edge[0][ax], o.edge[1][ax]) + 0.2]);
    const out = [];
    for (let v = lo; v + wd <= hi + 1e-9; v += 0.1) {
      if (others.some(([u0, u1]) => v < u1 && v + wd > u0)) continue;
      const e = ax === 0 ? [[round(v), a[1]], [round(v + wd), a[1]]] : [[a[0], round(v)], [a[0], round(v + wd)]];
      if (segmentOnEdge(e, ra.polygon, 0.01) && segmentOnEdge(e, rb.polygon, 0.01)) out.push(e);
    }
    return out;
  };
  const tryAt = (c, landing) => {
    // either end may be the flight's foot (assemble.mjs flightDirection turns it toward the
    // garret's floor), so the first pass keeps a landing straight on at both (T-4075)
    if (landing && c.lands.some((l) => !contains(c.host.polygon, l) || below.some((g) => overlap(l, g)))) return null;
    for (const foot of c.ends) {
      if (!insideOrOn(foot, c.host.polygon, 1e-6)) continue;
      const wells = keepWells ? below.filter((g) => overlap(g, c.host.polygon)) : [];
      const got = reachedFrom(c.host.polygon, c.poly, foot, c.doors, c.margin, wells);
      if (!got || !got.some(Boolean)) continue;
      const moved = new Map();
      for (let i = 0; i < c.doors.length; i++) {
        if (got[i] || !c.doors[i].id) continue;
        for (const e of slides(byId.get(c.doors[i].id))) {
          if (reachedFrom(c.host.polygon, c.poly, foot, [{ at: mid(e) }], c.margin, wells)?.[0]) { moved.set(c.doors[i].id, e); got[i] = true; break; }
        }
      }
      const shut = c.doors.filter((dr, i) => !got[i]);
      if (shut.some((dr) => !dr.id)) continue;
      const without = new Set(shut.map((dr) => dr.id));
      if (shut.length && !allReached(ids, portals, links, without)) continue;
      return { ...c, foot, shut: without, moved };
    }
    return null;
  };

  // T-4183: first only where the passage stays open past the stair well of the flight below
  // too; a roof with no such place takes the first that clears its own flight, as before
  let chosen = null;
  let keepWells = true;
  for (const wellsFirst of [true, false]) for (const landing of [true, false]) for (const combo of combos) {
    keepWells = wellsFirst;
    if (chosen) break;
    const cands = [];
    for (const sh of shapesOf(combo)) {
      const xs = sh.poly.map((q) => q[0]), zs = sh.poly.map((q) => q[1]);
      const bb = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
      const grown = rect(bb[0] - 0.2, bb[1] - 0.2, bb[2] + 0.2, bb[3] + 0.2);
      if (belowBoxes.some((g, i) => (g ? bb[0] - 0.2 < g[2] - 1e-6 && bb[2] + 0.2 > g[0] + 1e-6 && bb[1] - 0.2 < g[3] - 1e-6 && bb[3] + 0.2 > g[1] + 1e-6 : overlap(grown, below[i])))) continue;
      for (const hi of hostInfo) {
        if (bb[0] < hi.box[0] - 1e-6 || bb[1] < hi.box[1] - 1e-6 || bb[2] > hi.box[2] + 1e-6 || bb[3] > hi.box[3] + 1e-6) continue;
        if (!contains(hi.host.polygon, sh.poly)) continue;
        cands.push({ ...hi, ...sh, ...combo, score: Math.hypot(sh.c[0], sh.c[1] * 0.3) + (hi.host.kind === 'house_hall' ? 1 : 0) + R.next() * 0.5 });
      }
    }
    // the best few places in each room, the rooms taken in turn, so one crowded room does
    // not use up the search
    cands.sort((p, q) => p.score - q.score);
    const byHost = new Map();
    for (const c of cands) {
      const l = byHost.get(c.host.id) ?? byHost.set(c.host.id, []).get(c.host.id);
      if (l.length < 8 && l.every((o) => Math.hypot(o.c[0] - c.c[0], o.c[1] - c.c[1]) > 0.35)) l.push(c);
    }
    for (let i = 0; i < 8 && !chosen; i++) for (const l of byHost.values()) if (l[i] && (chosen = tryAt(l[i], landing))) break;
  }
  if (chosen) {
    const zs = chosen.poly.map((p) => p[1]);
    chosen.zr = [Math.min(...zs), Math.max(...zs)];
    for (let i = portals.length - 1; i >= 0; i--) if (chosen.shut.has(portals[i].id)) portals.splice(i, 1);
    for (const p of portals) if (chosen.moved.has(p.id)) p.edge = chosen.moved.get(p.id);
  }
  if (!chosen) return { reason: `no top-storey room holds a flight under ${STAIR_CLEAR_M} m of roof and stays walkable` };

  // --- the rooms -----------------------------------------------------------------------
  const L = n;
  const level = { index: L, floor_m: round(h), height_m: round(f(0, 0)), roof: t.roof };
  const zf = round(-d / 2);
  const box = { x: z1.x, z: z1.z };
  // a wall across on a side bay line, clear of the flight, where both rooms are long enough
  // and a door through it stands under DOOR_HEAD_M of roof
  const zd = roofZone(f, w, d, DOOR_HEAD_M + 0.05);
  // T-4102: and where each room keeps a floor to stand on
  const zStand = roofZone(f, w, d, STAND_M);
  const standOn = (a, b) => (zStand.x[1] - zStand.x[0]) * Math.max(0, Math.min(b, zStand.z[1]) - Math.max(a, zStand.z[0]));
  const lines = [];
  for (let j = 1; j < t.side_bays; j++) {
    const z = ctx.zl(j);
    if (z - box.z[0] < 2.4 || box.z[1] - z < 2.4) continue;
    if (z > chosen.zr[0] - 0.3 && z < chosen.zr[1] + 0.3) continue;
    if (!zd || zd.x[1] - zd.x[0] < 0.8 || z < zd.z[0] || z > zd.z[1]) continue;
    if ([[box.z[0], z], [z, box.z[1]]].some(([a, b]) => standOn(a, b) < STAND_FLOOR_M2 || Math.min(b, zStand.z[1]) - Math.max(a, zStand.z[0]) < STAND_W_M)) continue;
    lines.push(z);
  }
  const zs = lines.length && box.z[1] - box.z[0] >= 6 && R.chance(0.7) ? [R.pick(lines)] : [];
  const bounds = [box.z[0], ...zs, box.z[1]];
  const pieces = bounds.slice(1).map((zb, i) => ({ x: box.x, z: [bounds[i], zb] }));
  const made = [];
  const dorm = ctx.roofOpenings ?? [];
  pieces.forEach((pc, i) => {
    let poly = rect(pc.x[0], pc.z[0], pc.x[1], pc.z[1]);
    if (i === 0 && dorm.length && pc.z[0] > zf + 0.01) {
      // under each dormer the room reaches out to the window, as far as the dormer covers
      const tabs = ctx.dormerBoxes.map((b) => [round(b.x[0]), round(b.x[1])]).sort((a, b) => a[0] - b[0]);
      if (tabs.every(([a, b]) => a > pc.x[0] + 0.05 && b < pc.x[1] - 0.05) && ctx.dormerBoxes.every((b) => b.z[1] >= pc.z[0])) {
        poly = [[pc.x[0], pc.z[0]]];
        for (const [a, b] of tabs) poly.push([a, pc.z[0]], [a, zf], [b, zf], [b, pc.z[0]]);
        poly.push([pc.x[1], pc.z[0]], [pc.x[1], pc.z[1]], [pc.x[0], pc.z[1]]);
      }
    }
    if (!isSimple(poly)) return;
    const peak = round(peakClear(f, pc));
    made.push(ctx.room(`r${i + 1}`, L, kind, poly, { form: kinds[kind].ceiling.form, height_m: Math.min(peak, round(level.height_m - ROOF_M)) }));
  });
  if (made.length !== pieces.length) return { reason: 'a room under the roof is not a simple outline' };
  const [west, , east] = boxOf(chosen.poly);
  zs.forEach((z, i) => {
    const lo = zd.x[0] + 0.4, hi = zd.x[1] - 0.4;
    let c = clamp(0, lo, hi);
    // T-4950: a partition close to a transverse stair can leave the door
    // opening straight onto the well. Keep the whole opening under the
    // gable and move it to the nearer clear end of the flight.
    const gap = Math.max(chosen.zr[0] - z, z - chosen.zr[1]);
    if (t.shop && t.half_storey && chosen.across && gap < WELL_PASSAGE_M) {
      if (c > west - 0.4 && c < east + 0.4) {
        const ends = [west - 0.4, east + 0.4].filter((x) => x >= lo && x <= hi);
        if (ends.length) c = round(ends.sort((a, b) => Math.abs(a) - Math.abs(b))[0]);
      }
    }
    ctx.portal('doorway', made[i], made[i + 1], [[round(c - 0.375), z], [round(c + 0.375), z]], { head_m: DOOR_HEAD_M });
  });
  const head = made[pieces.findIndex((pc) => chosen.zr[0] >= pc.z[0] - 1e-6 && chosen.zr[1] <= pc.z[1] + 1e-6)];
  if (!head) return { reason: 'the flight crosses a wall under the roof' };
  const stair = {
    id: `s${T}`,
    from: { level: T, room: chosen.host.id },
    to: { level: L, room: head },
    polygon: chosen.poly, width_m: chosen.fw, risers: chosen.fl.risers, tread_m: chosen.fl.tread_m,
    grade: 'reconstructed', sources: [],
  };
  // T-4950: along a narrow ridge the well can divide the only strip
  // with standing height. Arrive on the side with the partition door.
  // Check the new foot still connects to the passage tested downstairs.
  if (zs.length && !chosen.across && (t.roof === 'gable' || t.roof === 'hip')
      && Math.max(west - z2.x[0], z2.x[1] - east) < WELL_PASSAGE_M) {
    const dir = Math.sign(zs[0] - chosen.c[1]), foot = dir > 0 ? 0 : 1;
    const landing = chosen.lands[foot], room = chosen.host.polygon;
    const gap = Math.max(chosen.zr[0] - zs[0], zs[0] - chosen.zr[1]);
    // The fallback search can use a short landing at its tested foot.
    // A change of foot needs the full landing and a path to the tested one.
    const start = chosen.ends[foot];
    const usable = start === chosen.foot || (contains(room, landing)
      && reachedFrom(room, chosen.poly, start, [{ at: chosen.foot }], chosen.margin, below)?.[0]);
    if (gap >= WELL_PASSAGE_M && usable && !below.some((well) => overlap(well, landing))) {
      stair.climbs = [0, dir];
    }
  }
  return { level, stair };
}
