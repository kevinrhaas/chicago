// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * camera1835-rooms.js — the Camera modes' arm inside a building's rooms.
 *
 * The owner, 2026-12-25 (in an 1871 shop, turning round in a Camera mode view): "and i can also
 * pivot outside a building". The arm behind the visitor was held by the town's footprints and
 * ground, and a building whose rooms are prepared (interior-entry.js) is walked by its rooms'
 * walls instead, which the arm never asked, so it swung out through them into the street.
 *
 * Indoors the arm now keeps to the rooms: held off every wall, over every floor and tread, under
 * the ceiling and out of the furniture and the people, and through the openings between rooms that
 * are really open. A window, a hoist door and a street door are walls to it whether the leaf is
 * open or shut, so the view stays in the building the visitor is in.
 *
 * Everything is read in the building's own frame (interiors/lib/walk.mjs contextFrame: x along the
 * front, z back, y over its base) from what the page already holds: the cells (cells.mjs
 * cellGraph), the walk (walk.mjs bakeWalk's floors) and the inspectable pieces (inspect.mjs).
 */

/** The openings the arm passes. The rest (windows, hoist doors, street doors) hold it. */
const OPEN = new Set(['doorway', 'archway', 'sliding_doors', 'open', 'void', 'stair_well']);
/** Under a sloped or vaulted ceiling the arm keeps to where a person stands, below their headroom (m; walk.mjs HEADROOM_M). */
const HEADROOM = 2;
/** A street front's own piers and shop windows stand up to 0.55 m inside its outline, over the room's edge (m). */
const FRONT_M = 0.62;
/** How far open joists hang below the boards they carry (m). */
const JOIST_M = 0.26;
/** The depth of a flight, treads to plaster, and of a floor (m). */
const FLIGHT_M = 0.32;
/** A room's span below its floor and above its ceiling that an eye may still be in it (m; cells.mjs SPAN_M). */
const SPAN = 0.3;
/** Pieces lower or slighter than this (m, half sizes) never hold the arm: a rug, a cup, a picture. */
const PIECE = { half: 0.12, high: 0.15, clear: 0.1 };
const PERSON = { r: 0.28, high: 1.85 };

function inPoly(x, z, poly) {
  let within = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xa, za] = poly[i], [xb, zb] = poly[j];
    if ((za > z) !== (zb > z) && x < ((xb - xa) * (z - za)) / (zb - za) + xa) within = !within;
  }
  return within;
}
function segDist(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz;
  const t = L2 < 1e-12 ? 0 : Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2));
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
}
const side = (a, b, x, z) => (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]);
const crosses = (x0, z0, x1, z1, a, b) => side(a, b, x0, z0) * side(a, b, x1, z1) < 0
  && side([x0, z0], [x1, z1], ...a) * side([x0, z0], [x1, z1], ...b) < 0;

/** The walls of a building's rooms, each { a, b, lo, hi, front }: every room's edges less its open portals, with what stands over and under each opening. `front` marks a wall a street door is in. */
export function wallsOf(graph) {
  const walls = [];
  for (const r of graph.rooms) {
    const links = (graph.adj[r.index] ?? []).filter((l) => l.edge && OPEN.has(l.kind));
    r.polygon.forEach((p, i) => {
      const q = r.polygon[(i + 1) % r.polygon.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (len < 1e-6) return;
      const d = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
      const on = (l) => l.edge.every((v) => segDist(v[0], v[1], p, q) < 0.02);
      const front = (graph.doors ?? []).some((l) => l.to === r.index && on(l));
      const piece = (s0, s1, lo, hi) => {
        if (s1 - s0 > 1e-4 && hi - lo > 1e-4) walls.push({ a: [p[0] + d[0] * s0, p[1] + d[1] * s0], b: [p[0] + d[0] * s1, p[1] + d[1] * s1], lo, hi, front });
      };
      let solid = [[0, len]];
      for (const l of links) {
        if (!on(l)) continue;
        const u = l.edge.map((v) => (v[0] - p[0]) * d[0] + (v[1] - p[1]) * d[1]).sort((m, n) => m - n);
        solid = solid.flatMap(([s0, s1]) => [[s0, Math.min(s1, u[0])], [Math.max(s0, u[1]), s1]]).filter(([s0, s1]) => s1 > s0);
        if (l.open) continue;               // a void or a well: its edge says little of its height
        piece(u[0], u[1], r.y0, l.heights[0]);
        piece(u[0], u[1], l.heights[1], r.y1);
      }
      for (const [s0, s1] of solid) piece(s0, s1, r.y0, r.y1);
    });
  }
  return walls;
}

/** How high over the plan's base the arm may go in a room: its ceiling, or a person's headroom under a shaped one. */
function topOf(cell, room, plan) {
  const c = room?.ceiling ?? {}, level = (plan.parts?.find((q) => q.id === room?.part)?.levels ?? plan.levels)?.[room?.level];
  if (level?.roof !== undefined || (c.form && !['flat', 'open_joists', 'void'].includes(c.form) && !(c.form === 'coved' && c.cove_m > 0))) {
    return { top: cell.y0 + HEADROOM, shaped: true };
  }
  const h = Number.isFinite(c.height_m) && (room.spans_levels ?? 1) === 1 ? Math.min(cell.y1, cell.y0 + (room.sunk_m ?? 0) + c.height_m) : cell.y1;
  return { top: h - (c.form === 'coved' ? c.cove_m : c.form === 'open_joists' ? JOIST_M : 0), shaped: false };
}

/** The cells, each storey at its own floor: an early building's parts (compound.mjs) have their own levels, which cells.mjs reads off the main body's. */
function cellsOf(graph, plan) {
  const parts = new Map((plan.parts ?? []).map((q) => [q.id, q]));
  const up = graph.rooms.map((r) => {
    const room = plan.rooms?.[r.index], own = parts.get(room?.part)?.levels?.[r.level];
    return own ? { by: own.floor_m - (room.sunk_m ?? 0) - r.y0, high: own.height_m } : null;
  });
  if (!up.some(Boolean)) return graph;
  return { doors: graph.doors, rooms: graph.rooms.map((r, i) => (up[i] ? { ...r, y0: r.y0 + up[i].by, y1: r.y0 + up[i].by + up[i].high } : r)),
    adj: graph.adj.map((links, i) => (up[i] ? links.map((l) => ({ ...l, heights: l.heights.map((h) => h + up[i].by) })) : links)) };
}

function solidsOf(x) {
  const plan = x.res?.plan ?? {}, graph = cellsOf(x.graph, plan);
  const tops = graph.rooms.map((r) => topOf(r, plan.rooms?.[r.index], plan));
  // a flight's well: open from the floor at its foot to the ceiling over its head
  const wells = graph.adj.flatMap((links, i) => links.filter((l) => l.kind === 'flight' && l.polygon && graph.rooms[l.to].y0 > graph.rooms[i].y0)
    .map((l) => ({ polygon: l.polygon, lo: graph.rooms[i].y0, hi: tops[l.to].top })));
  return { rooms: graph.rooms, walls: wallsOf(graph), tops, wells };
}

/**
 * @param {() => Iterable<object>} buildings  the prepared buildings (interior-entry.js `entries`)
 * @param {(id) => Iterable<object>} [people] the figures drawn in one of them (interior-people.js)
 */
export function createRoomArm(buildings, people = null) {
  const cache = new WeakMap();
  const plan = (f, e, n) => { const de = e - f.e, dn = n - f.n; return [f.cos * de + f.sin * dn, f.sin * de - f.cos * dn]; };
  const solids = (x) => { let S = cache.get(x); if (!S) cache.set(x, S = solidsOf(x)); return S; };
  const roomsAt = (S, px, y, pz) => S.rooms.filter((r) => y > r.y0 - SPAN && y < r.y1 + SPAN && inPoly(px, pz, r.polygon));

  return {
    /** Whether a point (three's axes) is in a room of a prepared building. */
    holds(point) {
      for (const x of buildings() ?? []) {
        if (!x.graph || x.walk?.near?.(point.x, -point.z) === false) continue;
        const [px, pz] = plan(x.frame, point.x, -point.z);
        if (roomsAt(solids(x), px, point.y - x.frame.y, pz).length) return true;
      }
      return false;
    },
    /**
     * The arm from an eye in a room: a function (dx, dy, dz, length, step, radius) that answers how
     * far along it is clear, or null where the eye is in no room (the street's own test holds it).
     */
    from(eye) {
      for (const x of buildings() ?? []) {
        if (!x.graph) continue;
        const f = x.frame, S = solids(x), [ex, ez] = plan(f, eye.x, -eye.z), ey = eye.y - f.y;
        if (!roomsAt(S, ex, ey, ez).length) continue;
        return (dx, dy, dz, length, step, radius) => clear(x, S, ex, ey, ez, dx, dy, dz, length, step, radius);
      }
      return null;
    },
  };

  function clear(x, S, ex, ey, ez, dx, dy, dz, length, step, radius) {
    const f = x.frame, vx = f.cos * dx - f.sin * dz, vz = f.sin * dx + f.cos * dz;
    const reach = length + FRONT_M;
    // The visitor stands as near a wall as the walk lets them: an arm along that wall is held
    // no farther off it than they are.
    const walls = [];
    for (const w of S.walls) {
      const d = segDist(ex, ez, w.a, w.b);
      if (d > reach) continue;
      const beside = ey + radius > w.lo && ey - radius < w.hi, clearance = w.front ? FRONT_M : radius;
      walls.push({ ...w, off: beside ? Math.min(clearance, Math.max(0, d - 0.002)) : clearance });
    }
    const boxes = [], pack = x.res?.inspect;
    for (let i = 0; i < (pack?.n ?? 0); i++) {
      const k = i * 9, B = pack.box, hw = B[k + 5], hh = B[k + 6], hd = B[k + 7];
      if (hh < PIECE.high || Math.max(hw, hd) < PIECE.half) continue;
      if (Math.hypot(B[k] - ex, B[k + 2] - ez) > reach + hw + hd) continue;
      if (!inBox(B, k, ex, ey, ez)) boxes.push(k);
    }
    const figures = [];
    for (const fig of people?.(x.id) ?? []) {
      const a = fig.actor ?? fig;
      if (a.root?.visible === false || !Number.isFinite(a.e)) continue;
      const [px, pz] = plan(f, a.e, a.n), y = (a.standY ?? f.y) - f.y;
      if (Math.hypot(px - ex, pz - ez) > PERSON.r + radius) figures.push([px, pz, y]);
    }
    const bake = x.res?.bake;
    const floors = (px, pz) => {
      if (!bake) return [];
      const i = Math.floor((px - bake.x0) / bake.cell), j = Math.floor((pz - bake.z0) / bake.cell);
      return i < 0 || j < 0 || i >= bake.columns || j >= bake.rows ? [] : bake.layers.map((L) => ({ h: L.h[j * bake.columns + i], kind: L.kind[j * bake.columns + i] }));
    };
    const steps = Math.ceil(length / step);
    let lx = ex, ly = ey, lz = ez;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, px = ex + vx * t, py = ey + dy * t, pz = ez + vz * t, before = length * (i - 1) / steps;
      for (const w of walls) {
        if (py + radius <= w.lo || py - radius >= w.hi) continue;
        if (segDist(px, pz, w.a, w.b) < w.off || crosses(lx, lz, px, pz, w.a, w.b)) return before;
      }
      const under = floors(px, pz);
      // over every floor and tread, and below a flight's own depth
      for (const { h } of under) if (Number.isFinite(h) && (Math.abs(py - h) < Math.min(radius, Math.abs(ey - h)) || (h > py && h - py < FLIGHT_M) || (ly - h) * (py - h) < 0)) return before;
      if (!S.wells.some((w) => py > w.lo && py < w.hi - Math.min(radius, Math.max(0, w.hi - ey)) && inPoly(px, pz, w.polygon))) {
        const free = roomsAt(S, px, py, pz).some((r) => {
          const { top, shaped } = S.tops[r.index];
          if (py < r.y0 || py > top - Math.min(radius, Math.max(0, top - ey))) return false;
          return !shaped || !under.length || under.some((u) => u.kind === 1 && Math.abs(u.h - r.y0) < 1);
        });
        if (!free) return before;
      }
      for (const k of boxes) if (inBox(pack.box, k, px, py, pz)) return before;
      for (const [qx, qz, y] of figures) if (py < y + PERSON.high + radius && py > y && Math.hypot(px - qx, pz - qz) < PERSON.r + radius) return before;
      lx = px; ly = py; lz = pz;
    }
    return length;
  }
}

/** A point in, or within PIECE.clear of, a packed piece (inspect.mjs packInspect: centre, front's direction, half width, height and depth). */
function inBox(B, k, x, y, z) {
  const dx = x - B[k], dz = z - B[k + 2], ux = B[k + 3], uz = B[k + 4], c = PIECE.clear;
  return Math.abs(y - B[k + 1]) < B[k + 6] + c && Math.abs(dx * ux + dz * uz) < B[k + 5] + c && Math.abs(-dx * uz + dz * ux) < B[k + 7] + c;
}
