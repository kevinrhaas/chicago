// T-4067: a planned interior's floors, stairs and landings as walker decks.
//
// The owner, 2026-12-08: every building can be walked into. A plan (plan.mjs) is baked
// here into the walk grid the Places bake writes for a scanned interior (docs/PLACES.md,
// tools/places/blender_import.py walk_grid, renderers/web/js/places.js walkGrid): square cells,
// each the height a visitor stands at or nothing, a cell walkable only where a person stands
// clear of the walls and under the ceiling. A scan has one floor; a building has several, so
// it is baked one grid a layer (a level of a part, every grid in one frame), and the flights
// are in two: the room at their foot and the room their well is cut in, at the same heights.
//
//   floors   every room's floor, a sunk room's at its depth and its steps tread by tread
//            (T-4100), every flight tread by tread up its own line (flightDirection, so the
//            treads walked are the treads drawn), and a threshold outside every street door
//            at its room's floor: the drawn landing or pavement a visitor comes in over.
//   walls    every edge of every room but where a doorway, archway, sliding doors, open bay
//            or street door is cut through it: a window, a hoist door or a party-wall bay is
//            wall to a visitor on foot. A visitor stands CLEAR_M off every wall, both faces.
//   guards   wherever two neighbouring cells of a layer differ by more than GUARD_M (a
//            flight's open side once it stands above a knee, a well's edge on the floor above,
//            the high end of a flight over the room below), a balustrade line, held off the
//            same as a wall. Nobody falls down a well or steps off a flight's side.
//   headroom nothing lower than a person stands is walkable (the owner, 2026-12-08): a cell
//            whose ceiling (the roof's slope, under the roof) is under HEADROOM_M over its
//            floor, the Places bake's own clear, is not stood on.
//
// interiorWalk(bake, frame) is the walker's provider for it (walker.js setSubsurface, the
// tunnels' pattern): floorAt(e, n, refY) answers the floor of the layer the visitor is on (the
// one nearest the floor they stand on now, so a floor overhead is never stepped onto), null
// outside the building (the street's); clamp() keeps them on walkable cells, never across a
// wall or a guard, however long the frame. Inside, the building's own footprint gives way to
// its rooms' walls (the door transition, T-4068, swaps them at the door).
//
// Pure: no three.js, no file access, no bare imports, so it runs in node, a worker or the page.

import { stageHeight } from './stage.mjs';
import { signedArea, onSegment, segmentOnEdge, properlyCross } from './geometry.mjs';
import { flightDirection, ceilingPlanes, ceilingAt } from './assemble.mjs';
import { PORTALS } from './plan.mjs';
import { frameOf, toLocal } from './parts.mjs';

export const WALK_SCHEMA = 'interior-walk/1';
export const CELL_M = 0.05;       // the grid's cell; a Places scan is baked at 0.2 m, rooms are narrower
export const CLEAR_M = 0.2;       // a visitor's centre off a wall: past the near plane's reach at 390x780 and 1280x800
export const HEADROOM_M = 1.82;   // tools/places/blender_import.py HEADROOM_M: clear over the floor to stand
export const STEP_M = 0.28;       // renderers/web/js/places.js STEP_LIMIT_MM: a step between two cells
export const GUARD_M = 0.45;      // a drop deeper than this has a balustrade along it
export const THRESHOLD_M = 0.6;   // the landing walked outside a street door
export const REACH_M = 0.16;      // the near plane's corners from the eye, at most (0.1 m near, 390x780's 94-degree field)
const NONE = 0, WALK = 1, BLOCK = 2;

const levelsOf = (plan, parts, r) => (r.part && parts.get(r.part)?.levels) || plan.levels;
const floorOf = (plan, parts, r) => levelsOf(plan, parts, r)[r.level].floor_m - (r.sunk_m > 0 ? r.sunk_m : 0);
const layerKey = (r) => `${r.part ?? ''}#${r.level}`;

function insidePoly(x, z, poly) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) hit = !hit;
  }
  return hit;
}

function segDist(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2)) : 0;
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}

/** A flight's height over (x, z): its foot's floor, a riser a tread (assemble.mjs emitFlight). */
export function flightProfile(stair, below, above, yBelow, yAbove, stairs = null) {
  const { alongX, box, dir } = flightDirection(stair, below, above, stairs);
  const foot = dir > 0 ? (alongX ? box[0] : box[1]) : (alongX ? box[2] : box[3]);
  const head = dir > 0 ? (alongX ? box[2] : box[3]) : (alongX ? box[0] : box[1]);
  const H = yAbove - yBelow, n = stair.risers, r = H / n, t = stair.tread_m;
  const at = (x, z) => {
    const a = dir * ((alongX ? x : z) - foot);
    return yBelow + r * Math.min(n, Math.max(0, Math.floor(a / t)) + 1);
  };
  return { at, alongX, dir, foot, head, rise: r, risers: n, tread: t };
}

/**
 * Bake a plan into its walk. opts.template is the building's kit template (for the roof over a
 * level under the roof; without it such a ceiling is taken flat), opts.templateOf(part) a wing's.
 * Answers { schema, building, cell, x0, z0, columns, rows, layers, doors, flights, rooms, notes }:
 * each layer { key, part, level, floor_m, h (Float32Array, metres over the base, NaN for no
 * floor), kind (Uint8Array: 0 none, 1 walkable, 2 held off), room (Int16Array, an Int8Array once packWalk has run: index into
 * rooms, -1), walls [[a, b], ...] }, each in the plan's frame.
 */
export function bakeWalk(plan, opts = {}) {
  const cell = opts.cell ?? CELL_M, clear = opts.clear ?? CLEAR_M;
  const parts = new Map((plan.parts ?? []).map((p) => [p.id, p]));
  const rooms = plan.rooms ?? [];
  const index = new Map(rooms.map((r, i) => [r.id, i]));
  const byId = new Map(rooms.map((r) => [r.id, r]));
  const stairs = plan.stairs ?? [];
  const portals = (plan.portals ?? []).filter((p) => Array.isArray(p.rooms) && Array.isArray(p.edge));
  const notes = [];

  // street doors and their thresholds, outside the wall, at their room's floor
  const doors = [];
  for (const p of portals) {
    if (p.kind !== 'street_door') continue;
    const r = byId.get(p.rooms.find((x) => x !== 'outside'));
    if (!r) continue;
    const [a, b] = p.edge, len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1e-6) continue;
    let nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len;
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (insidePoly(mid[0] + nx * 0.05, mid[1] + nz * 0.05, r.polygon)) { nx = -nx; nz = -nz; }
    // An authored landing can be shorter than the default strip. Extending
    // the floor over the next tread would make two risers into a single step.
    const depth = p.threshold_m ?? THRESHOLD_M;
    if (!(Number.isFinite(depth) && depth > 0 && depth <= THRESHOLD_M))
      throw Error(`Invalid street door threshold at ${p.id}`);
    const strip = [a, b, [b[0] + nx * depth, b[1] + nz * depth], [a[0] + nx * depth, a[1] + nz * depth]];
    doors.push({ portal: p.id, room: r.id, key: layerKey(r), floor_m: floorOf(plan, parts, r), strip,
      out: [mid[0] + nx * depth / 2, mid[1] + nz * depth / 2], in: [mid[0] - nx * 0.4, mid[1] - nz * 0.4], normal: [nx, nz] });
  }
  if (!doors.length) notes.push('no street door: the building has no way in');

  // the grid: one frame for every layer, over the rooms and the thresholds
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const poly of [...rooms.map((r) => r.polygon), ...doors.map((d) => d.strip)]) {
    for (const [x, z] of poly) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
  }
  const pad = clear + 2 * cell;
  x0 = Math.floor((x0 - pad) / cell) * cell; z0 = Math.floor((z0 - pad) / cell) * cell;
  const columns = Math.ceil((x1 + pad - x0) / cell), rows = Math.ceil((z1 + pad - z0) / cell);
  const N = columns * rows;
  const cx = (i) => x0 + (i + 0.5) * cell, cz = (j) => z0 + (j + 0.5) * cell;
  const span = (lo, hi, o, m) => [Math.max(0, Math.floor((lo - o) / cell)), Math.min(m - 1, Math.floor((hi - o) / cell))];
  // every cell whose centre is inside the polygon (the ray rule insidePoly reads), a row at a time
  const fill = (poly, fn) => {
    let lo = Infinity, hi = -Infinity;
    for (const p of poly) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }
    const [j0, j1] = span(lo, hi, z0, rows);
    const xs = [];
    for (let j = j0; j <= j1; j++) {
      const z = cz(j);
      xs.length = 0;
      for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
        const [xa, za] = poly[a], [xb, zb] = poly[b];
        if ((za > z) !== (zb > z)) xs.push(((xb - xa) * (z - za)) / (zb - za) + xa);
      }
      xs.sort((u, v) => u - v);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        // x < crossing counts a crossing to the right: inside where an odd number lie right of x
        const i0 = Math.max(0, Math.ceil((xs[k] - x0) / cell - 0.5)), i1 = Math.min(columns - 1, Math.ceil((xs[k + 1] - x0) / cell - 0.5) - 1);
        for (let i = i0; i <= i1; i++) fn(j * columns + i, cx(i), z);
      }
    }
  };

  const layers = new Map();
  const layerOf = (r) => {
    const key = layerKey(r);
    if (!layers.has(key)) {
      const lv = levelsOf(plan, parts, r)[r.level];
      layers.set(key, { key, part: r.part ?? null, level: r.level, floor_m: lv.floor_m,
        h: new Float32Array(N).fill(NaN), kind: new Uint8Array(N), room: new Int16Array(N).fill(-1),
        ceil: new Float32Array(N).fill(Infinity), walls: [], guards: 0 });
    }
    return layers.get(key);
  };

  // ceilings: the roof's planes under the roof, a part's in its own frame
  const ceilingOf = (r) => {
    const lv = levelsOf(plan, parts, r)[r.level];
    if (r.ceiling?.form === 'void') return () => Infinity;
    const at = ceilingFn(r, lv);
    if (lv.roof === undefined) return at;
    // under a roof, the least clear within the near plane's reach of where the visitor stands
    const R = REACH_M;
    return (x, z) => Math.min(at(x, z), at(x + R, z), at(x - R, z), at(x, z + R), at(x, z - R));
  };
  const ceilingFn = (r, lv) => {
    const part = r.part ? parts.get(r.part) : null;
    if (!part) {
      const g = ceilingPlanes(r, lv, opts.template ?? null, plan.footprint ?? {});
      return (x, z) => ceilingAt(g, x, z);
    }
    const f = frameOf(part.polygon);
    const first = plan.parts[0] === part;
    const t = first ? opts.template ?? null : opts.templateOf?.(part) ?? null;
    const local = { ...r, polygon: r.polygon.map((p) => toLocal(f, p)) };
    const g = ceilingPlanes(local, lv, t, part.footprint ?? {});
    return (x, z) => { const [u, v] = toLocal(f, [x, z]); return ceilingAt(g, u, v); };
  };

  // floors
  for (const r of rooms) {
    const L = layerOf(r), y = floorOf(plan, parts, r), k = index.get(r.id), top = ceilingOf(r);
    fill(r.polygon, (c, x, z) => { L.h[c] = r.platform ? y + stageHeight(r.platform, x) : y; L.kind[c] = WALK; L.room[c] = k; L.ceil[c] = y + top(x, z); });
    // a sunk room's steps, climbing to each walked portal they meet (T-4100)
    if (r.sunk_m > 0 && r.steps?.polygon) {
      const st = r.steps, rise = r.sunk_m / st.risers, edges = portals.filter((p) => PORTALS[p.kind]?.walk
        && p.rooms.includes(r.id) && segmentOnEdge(p.edge, st.polygon, 0.02)).map((p) => p.edge);
      if (!edges.length) notes.push(`room ${r.id}: its steps meet no walked portal`);
      fill(st.polygon, (c, x, z) => {
        let d = Infinity;
        for (const [a, b] of edges) {
          const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          d = Math.min(d, Math.abs((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])) / len);
        }
        if (Number.isFinite(d)) L.h[c] = y + r.sunk_m - rise * Math.min(st.risers, Math.max(1, Math.ceil(d / st.tread_m - 1e-9)));
      });
    }
  }

  // flights, in the layer at their foot and the layer their well is cut in
  const flights = [];
  for (const s of stairs) {
    const below = byId.get(s.from?.room), above = byId.get(s.to?.room);
    if (!below || !above) { notes.push(`stair ${s.id}: names a room the plan does not have`); continue; }
    const yB = levelsOf(plan, parts, below)[below.level].floor_m, yA = levelsOf(plan, parts, above)[above.level].floor_m;
    const prof = flightProfile(s, below, above, yB, yA, stairs);
    const LB = layerOf(below), LA = layerOf(above), topA = ceilingOf(above);
    const cells = [];
    fill(s.polygon, (c, x, z) => {
      const y = prof.at(x, z), ceil = yA + topA(x, z);
      for (const [L, rm] of [[LB, below], [LA, above]]) { L.h[c] = y; L.kind[c] = WALK; L.room[c] = index.get(rm.id); L.ceil[c] = ceil; }
      cells.push(c);
    });
    flights.push({ id: s.id, below: below.id, above: above.id, from: LB.key, to: LA.key, cells, profile: prof, y0: yB, y1: yA });
  }

  // thresholds
  for (const d of doors) {
    const L = layers.get(d.key);
    fill(d.strip, (c) => { if (L.kind[c] === NONE) { L.h[c] = d.floor_m; L.kind[c] = WALK; L.ceil[c] = Infinity; } });
  }

  // headroom: nothing lower than a person stands
  let low = 0;
  for (const L of layers.values()) for (let c = 0; c < N; c++) {
    if (L.kind[c] === WALK && L.ceil[c] - L.h[c] < HEADROOM_M - 1e-6) { L.kind[c] = BLOCK; low++; }
  }

  // walls: every room's edges less its walked openings, held off at `clear`, both faces
  const hold = (L, a, b, cl) => {
    const [i0, i1] = span(Math.min(a[0], b[0]) - cl, Math.max(a[0], b[0]) + cl, x0, columns);
    const [j0, j1] = span(Math.min(a[1], b[1]) - cl, Math.max(a[1], b[1]) + cl, z0, rows);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (segDist(cx(i), cz(j), a, b) < cl - 1e-9) L.kind[j * columns + i] = BLOCK;
    }
  };
  for (const r of rooms) {
    const L = layers.get(layerKey(r));
    const walked = portals.filter((p) => PORTALS[p.kind]?.walk && p.rooms.includes(r.id));
    const m = r.polygon.length;
    for (let i = 0; i < m; i++) {
      const p = r.polygon[i], q = r.polygon[(i + 1) % m];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (len < 1e-6) continue;
      const d = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
      let pieces = [[0, len]];
      for (const o of walked) {
        if (!(onSegment(o.edge[0], p, q, 0.01) && onSegment(o.edge[1], p, q, 0.01))) continue;
        const ua = (o.edge[0][0] - p[0]) * d[0] + (o.edge[0][1] - p[1]) * d[1];
        const ub = (o.edge[1][0] - p[0]) * d[0] + (o.edge[1][1] - p[1]) * d[1];
        const u0 = Math.min(ua, ub), u1 = Math.max(ua, ub);
        if (u1 - u0 < 2 * clear + 2 * cell) notes.push(`portal ${o.id}: ${(u1 - u0).toFixed(2)} m is too narrow to walk through`);
        pieces = pieces.flatMap(([s0, s1]) => [[s0, Math.min(s1, u0)], [Math.max(s0, u1), s1]]).filter(([s0, s1]) => s1 - s0 > 1e-6);
      }
      for (const [s0, s1] of pieces) {
        const a = [p[0] + d[0] * s0, p[1] + d[1] * s0], b = [p[0] + d[0] * s1, p[1] + d[1] * s1];
        L.walls.push([a, b]);
        hold(L, a, b, clear);
      }
    }
  }

  // guards: a drop between two neighbouring cells deeper than GUARD_M, held off like a wall
  for (const L of layers.values()) {
    const marks = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
      const c = j * columns + i, y = L.h[c];
      if (Number.isNaN(y)) continue;
      if (i + 1 < columns && Math.abs(L.h[c + 1] - y) > GUARD_M) marks.push([x0 + (i + 1) * cell, cz(j), 0]);
      if (j + 1 < rows && Math.abs(L.h[c + columns] - y) > GUARD_M) marks.push([cx(i), z0 + (j + 1) * cell, 1]);
    }
    for (const [x, z, vertical] of marks) {
      const a = vertical ? [x - cell / 2, z] : [x, z - cell / 2], b = vertical ? [x + cell / 2, z] : [x, z + cell / 2];
      hold(L, a, b, clear);
    }
    L.guards = marks.length;
  }

  const out = { schema: WALK_SCHEMA, building: plan.building, cell, clear, x0, z0, columns, rows,
    layers: [...layers.values()].sort((a, b) => a.floor_m - b.floor_m || a.key.localeCompare(b.key)),
    doors, flights, rooms: rooms.map((r) => r.id), notes, low };
  return out;
}

// --- T-4114: a bake as the page holds it ----------------------------------------------------

/**
 * The bake with what only the bake itself needed let go, for a page to hold (door.mjs
 * prepareEntry): each layer's `ceil` (the clear over each cell, read once by the headroom rule
 * above, which has already held every cell under HEADROOM_M off) is dropped, and `room` is an
 * Int8Array (-1 for none, as before) where the plan has 127 rooms or fewer. `h`, `kind` and the
 * walls are as baked, so every reader answers the same: 6 bytes a cell a layer, not 11.
 */
export function packWalk(bake) {
  const narrow = (bake.rooms?.length ?? 0) <= 127;
  for (const L of bake.layers) {
    delete L.ceil;
    if (narrow && !(L.room instanceof Int8Array)) L.room = Int8Array.from(L.room);
  }
  bake.packed = true;
  return bake;
}

// --- reading a bake -------------------------------------------------------------------------

/** The cell of a plan point, or -1 off the grid. */
export function cellOf(bake, x, z) {
  const i = Math.floor((x - bake.x0) / bake.cell), j = Math.floor((z - bake.z0) / bake.cell);
  return i < 0 || j < 0 || i >= bake.columns || j >= bake.rows ? -1 : j * bake.columns + i;
}

/**
 * The layer a visitor standing at `refY` is on at cell c: of the layers with anything there,
 * the one whose floor (or, held off, its level's floor) is nearest refY; a walkable floor wins
 * a tie. Null where no layer has anything (outside, the street's).
 */
export function layerAt(bake, c, refY) {
  const k = pick(bake.layers, c, refY);
  return k < 0 ? null : bake.layers[k];
}
function pick(layers, c, refY) {
  if (c < 0) return -1;
  let best = -1, bd = Infinity;
  for (let i = 0; i < layers.length; i++) {
    const L = layers[i], k = L.kind[c];
    if (k === NONE) continue;
    const h = L.h[c];
    const d = Math.abs((h === h ? h : L.floor_m) - refY) - (k === WALK ? 1e-6 : 0);
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

/** Where a visitor at refY stands at cell c: { layer, y, walk } or null (the street's). */
export function standAt(bake, c, refY) {
  const L = layerAt(bake, c, refY);
  if (!L) return null;
  return { layer: L, y: Number.isNaN(L.h[c]) ? L.floor_m : L.h[c], walk: L.kind[c] === WALK };
}

/**
 * Every walkable cell reached from the street doors' thresholds, one step at a time as the
 * walker steps (at most STEP_M between two cells, the layer chosen as floorAt chooses it).
 * Answers { seen: Map(layer key -> Uint8Array), rooms: Set of room ids reached,
 * flights: Set of flight ids climbed foot to head }.
 */
export function reach(bake, opts = {}) {
  const { columns, rows } = bake;
  const layers = bake.layers, N = columns * rows;
  const marks = layers.map(() => new Uint8Array(N));
  const seen = new Map(layers.map((L, i) => [L.key, marks[i]]));
  const byKey = new Map(layers.map((L) => [L.key, L]));
  const q = new Int32Array(N * layers.length);   // a node is layer * N + cell
  let tail = 0;
  for (const d of bake.doors) {
    const c = cellOf(bake, ...d.out), li = layers.findIndex((L) => L.key === d.key);
    if (c >= 0 && layers[li].kind[c] === WALK && !marks[li][c]) { marks[li][c] = 1; q[tail++] = li * N + c; }
  }
  const from = opts.parents ? new Int32Array(N * layers.length).fill(-1) : null;
  for (let k = 0; k < tail; k++) {
    const node = q[k], li = (node / N) | 0, c = node - li * N, y = layers[li].h[c], i = c % columns, j = (c - i) / columns;
    for (let s = 0; s < 4; s++) {
      const ii = i + (s === 0 ? 1 : s === 1 ? -1 : 0), jj = j + (s === 2 ? 1 : s === 3 ? -1 : 0);
      if (ii < 0 || jj < 0 || ii >= columns || jj >= rows) continue;
      const n = jj * columns + ii, ni = pick(layers, n, y);
      if (ni < 0 || layers[ni].kind[n] !== WALK || Math.abs(layers[ni].h[n] - y) > STEP_M) continue;
      if (!marks[ni][n]) { marks[ni][n] = 1; q[tail++] = ni * N + n; if (from) from[ni * N + n] = node; }
    }
  }
  const rooms = new Set();
  for (const L of bake.layers) {
    const m = seen.get(L.key);
    for (let c = 0; c < m.length; c++) if (m[c] && L.room[c] >= 0) rooms.add(bake.rooms[L.room[c]]);
  }
  const flights = new Set();
  for (const f of bake.flights) {
    const from = seen.get(f.from), to = seen.get(f.to), lo = f.y0 + f.profile.rise * 1.5, hi = f.y1 - f.profile.rise * 1.5;
    const LB = byKey.get(f.from);
    // reached on its lowest tread and on its highest, from the street
    const foot = f.cells.some((c) => (from[c] || to[c]) && LB.h[c] < lo), head = f.cells.some((c) => (from[c] || to[c]) && LB.h[c] > hi);
    if (foot && head) flights.add(f.id);
  }
  return { seen, rooms, flights, parents: from, nodes: q.subarray(0, tail) };
}

/** One layer as a Places walk record (places.js walkGrid reads it), in the plan's frame. */
export function placesRecord(bake, L) {
  const floor = Array.from(L.kind, (k, c) => (k === WALK ? Math.round(L.h[c] * 1000) : null));
  return { east: bake.x0, north: bake.z0, cell: bake.cell, columns: bake.columns, rows: bake.rows, floor_mm: floor };
}

// --- the walker's provider ----------------------------------------------------------------

/**
 * The 1871 context town's frame for a building record ({ e, n, bearing_deg, base_m }), as
 * city-context.js places it: plan (x, z) to local E/N, and the base's height.
 */
export function contextFrame(b) {
  const rad = -(b.bearing_deg ?? 0) * Math.PI / 180;
  return { e: b.e, n: b.n, y: b.base_m ?? 0, cos: Math.cos(rad), sin: Math.sin(rad) };
}
export const toWorld = (f, x, z) => [f.e + f.cos * x + f.sin * z, f.n + f.sin * x - f.cos * z];
export const toPlan = (f, e, n) => { const de = e - f.e, dn = n - f.n; return [f.cos * de + f.sin * dn, f.sin * de - f.cos * dn]; };

/**
 * The walker's provider (walker.js setSubsurface) for a baked interior standing in `frame`.
 * floorAt(e, n, refY) the floor of the layer the visitor is on, null off the building (the
 * street's); clamp() undoes any part of a move that leaves the walkable cells or crosses a wall
 * or a guard, sliding along it; arriveAt(y) names the floor the next teleport lands on.
 */
export function interiorWalk(bake, frame) {
  let arriveY = null;
  const sample = Math.max(0.01, bake.cell / 2);
  const stand = (e, n, refY) => {
    const [x, z] = toPlan(frame, e, n);
    return standAt(bake, cellOf(bake, x, z), refY - frame.y);
  };
  function floorAt(e, n, refY) {
    if (arriveY !== null) return arriveY;
    const s = stand(e, n, refY);
    return s ? frame.y + s.y : null;
  }
  /** Whether a straight move stays walkable, a step at a time (Places walkSegment's rule). */
  function passable(e0, n0, e1, n1, refY) {
    const steps = Math.max(1, Math.ceil(Math.hypot(e1 - e0, n1 - n0) / sample));
    let y = refY;
    for (let k = 1; k <= steps; k++) {
      const f = k / steps, s = stand(e0 + (e1 - e0) * f, n0 + (n1 - n0) * f, y);
      if (!s) { y = refY; continue; }                    // the street: the town's walk answers
      if (!s.walk) return false;
      const ny = frame.y + s.y;
      if (ny - y > STEP_M + 0.07 || y - ny > GUARD_M) return false;
      y = ny;
    }
    // and never across a wall of the layer it starts or ends on
    const [a, b] = [toPlan(frame, e0, n0), toPlan(frame, e1, n1)];
    for (const L of new Set([stand(e0, n0, refY)?.layer, stand(e1, n1, y)?.layer])) {
      if (L) for (const [p, q] of L.walls) if (properlyCross(a, b, p, q)) return false;
    }
    return true;
  }
  function clamp(e, n, refY, radius = 0, e0 = e, n0 = n) {
    if (passable(e0, n0, e, n, refY)) return null;
    if (passable(e0, n0, e, n0, refY)) return { e, n: n0 };
    if (passable(e0, n0, e0, n, refY)) return { e: e0, n };
    return { e: e0, n: n0 };
  }
  function arrive() { const y = arriveY; arriveY = null; return y; }
  return {
    bake, frame, floorAt, clamp, arrive, passable,
    arriveAt(y) { arriveY = Number.isFinite(y) ? y : null; },
    /** Where a visitor at refY stands at (e, n): { layer, y (world), walk } or null. */
    standAt(e, n, refY) { const s = stand(e, n, refY); return s && { ...s, y: frame.y + s.y }; },
    /** A plan point of a layer to the walker's spawn (local E/N and its floor). */
    spawnAt(x, z, key) {
      const L = bake.layers.find((l) => l.key === key), c = cellOf(bake, x, z), [e, n] = toWorld(frame, x, z);
      return { local_e: e, local_n: n, y: frame.y + (L && c >= 0 && !Number.isNaN(L.h[c]) ? L.h[c] : 0) };
    },
  };
}
