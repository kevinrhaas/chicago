// T-4073: furnish every room kind by rule.
//
// A plan's rooms name their kind; the kind's recipe in the room library names its furnishing
// groups (interiors/library/rooms-<year>.json, `furnishing`); the period kit
// (interiors/furniture/period-kit.json, which extends the Places catalog) says which pieces
// each group is and the rule that places each. furnishPlan() lays them into `plan.slots`,
// room by room, and holds every placement to the walk grid (walk.mjs):
//
//   keep     floor no piece may take: inside every walked door and street door across its
//            width, inside a hoist door, beyond a flight's foot and head and beside it (the well
//            on the floor above is the flight's own cells), round a sunk room's steps.
//   fit      a piece stands only on its own room's floor (every cell its footprint covers),
//            on no other piece, never before a window it stands taller than the sill of, never
//            across a door; `outer` pieces (a stove, a hearth) against a wall of the outline.
//   walk     after each room, the plan is walked again with every piece held off as a wall is
//            (CLEAR_M): every room and flight reached from the street before is reached still,
//            and no floor that was walkable is cut off. A piece that breaks that is taken out
//            again, the last first.
//
// Every slot carries its piece's grade and the sources of its rule's basis. Pieces hung on a
// wall (pegs, a rail, a name board) or lying flat (a mat, a drain) take no floor and never
// block a walker. A room whose kind names nothing, or where nothing named fits, takes the
// kit's fallback, a peg rail, so no room is left unfurnished.
//
// The lamps: the generators hang every lamp of a room at one point (its interior point), six
// gas pendants of a sales room in one. furnishPlan() spreads them: hung lamps over a grid of the
// room (over its table where there is one lamp and a table), brackets and lanterns along its
// walls clear of the openings, a hearth's fire at its hearth, a standing lamp on a table, desk,
// counter or chest. Ids, kinds and tags are kept; only `at` moves.
//
// Pure: no three.js, no file access, no bare imports, so it runs in node, a worker or the page.

import { bakeWalk, cellOf, reach, CLEAR_M } from './walk.mjs';
import { PORTALS } from './plan.mjs';
import { wallFaceInset, SKIRTING, CASING, CASED } from './assemble.mjs';
import { area, signedArea, onSegment, strictlyInside, interiorPoint } from './geometry.mjs';
import { hashSeed, rng } from './generate.mjs';

export const FURNISH = 'furnish/1';
const WALK = 1, BLOCK = 2;
// Partitions have no thickness. A furniture back flush with one face
// flickers through the other when both rooms are visible through a door.
const WALL_GAP_M = 0.005;
const STEP = 0.2;            // candidate spacing along a wall or over a floor
const WINDOW_M = 0.3;        // no piece taller than a window's sill stands nearer it than this
const SURFACE = 'surface';   // a piece a lamp may stand on
const HEARTH_TAGS = new Set(['hearth', 'fireplace', 'stove', 'forge', 'copper']);
const STOVEPIPE_M = 2.2;     // where a stove's pipe enters the wall, over the floor (models.json `pipe`, `elbow`)
const PIPE_CLEAR_M = 0.25;   // and how far to the side of a window it is kept
const r3 = (v) => Math.round(v * 1000) / 1000 + 0;

/** The groups of a room kind, read through the kit's year and kind overrides. */
export function groupOf(kit, year, kind, name) {
  return kit.by_year?.[String(year)]?.[name] ?? kit.by_kind?.[kind]?.[name] ?? kit.groups[name] ?? null;
}

/** The cells whose centres lie in the rectangle centred c, its width w along u and depth d across. */
function rectCells(bake, c, u, w, d, out = []) {
  const { x0, z0, cell, columns, rows } = bake;
  const v = [-u[1], u[0]], hw = w / 2, hd = d / 2;
  const ex = Math.abs(u[0]) * hw + Math.abs(v[0]) * hd, ez = Math.abs(u[1]) * hw + Math.abs(v[1]) * hd;
  const i0 = Math.max(0, Math.floor((c[0] - ex - x0) / cell)), i1 = Math.min(columns - 1, Math.floor((c[0] + ex - x0) / cell));
  const j0 = Math.max(0, Math.floor((c[1] - ez - z0) / cell)), j1 = Math.min(rows - 1, Math.floor((c[1] + ez - z0) / cell));
  for (let j = j0; j <= j1; j++) {
    const z = z0 + (j + 0.5) * cell - c[1];
    for (let i = i0; i <= i1; i++) {
      const x = x0 + (i + 0.5) * cell - c[0];
      if (Math.abs(x * u[0] + z * u[1]) < hw - 1e-6 && Math.abs(x * v[0] + z * v[1]) < hd - 1e-6) out.push(j * columns + i);
    }
  }
  return out;
}

/** A rectangle's corners. */
function corners(c, u, w, d) {
  const v = [-u[1], u[0]], hw = w / 2, hd = d / 2;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [c[0] + u[0] * hw * a + v[0] * hd * b, c[1] + u[1] * hw * a + v[1] * hd * b]);
}

/**
 * T-4950: when the street and yard lead into one interior, keep them connected.
 * Flooding from both at once can hide a chair that cuts the hall in two.
 * Use the same starting door before and after placement. Independent entrances
 * into separate parts of a building still need all their starting points.
 */
export function furnishingWalk(plan, bake) {
  if (plan.year === 1871 && plan.generator && bake.doors.length > 1) {
    const doors = [bake.doors[0]];
    const base = reach({ ...bake, doors });
    if (bake.doors.every((d) => base.seen.get(d.key)?.[cellOf(bake, ...d.out)])) return { base, doors };
  }
  return { base: reach(bake), doors: bake.doors };
}

/**
 * Furnish a plan. opts: library (the plan's room library, required), kit (the period kit,
 * required), template / templateOf (as bakeWalk takes them), bake (a bake of this plan, to
 * save baking it again). Answers { plan (a copy with slots and lamps), bake, report }:
 * report { rooms, furnished, fallback: [room ids], unfurnished: [room ids], dropped: [slot ids],
 * missing: [group names the kit lacks] }.
 */
export function furnishPlan(plan, opts) {
  const { library, kit } = opts;
  if (!library?.kinds || !kit?.groups) throw new Error('furnishPlan needs the room library and the period kit');
  const pieces = new Map(kit.pieces.map((p) => [p.id, p]));
  const bases = kit.bases ?? {};
  const rules = kit.rules ?? {};
  const bake = opts.bake ?? bakeWalk(plan, { template: opts.template ?? null, templateOf: opts.templateOf });
  const { base, doors } = furnishingWalk(plan, bake);
  const N = bake.columns * bake.rows;
  const layers = bake.layers, layerIx = new Map(layers.map((L, i) => [L.key, i]));
  const baseKind = layers.map((L) => L.kind.slice());
  const work = layers.map((L) => L.kind.slice());
  const keep = layers.map(() => new Uint8Array(N));
  const occ = layers.map(() => new Uint8Array(N));
  const parts = new Map((plan.parts ?? []).map((p) => [p.id, p]));
  const rooms = plan.rooms ?? [];
  const roomIx = new Map(bake.rooms.map((id, i) => [id, i]));
  const byId = new Map(rooms.map((r) => [r.id, r]));
  const keyOf = (r) => `${r.part ?? ''}#${r.level}`;
  const floorOf = (r) => ((r.part && parts.get(r.part)?.levels) || plan.levels)[r.level].floor_m - (r.sunk_m > 0 ? r.sunk_m : 0);
  const portals = (plan.portals ?? []).filter((p) => Array.isArray(p.rooms) && Array.isArray(p.edge));
  const R = rng(hashSeed(`${plan.building}:furnish`));
  const missing = new Set();

  // the inward normal of a room's edge, and whether a point lies inside the room
  const inward = (r, a, b) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const ccw = signedArea(r.polygon) > 0;
    const n = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];   // left normal
    return ccw ? n : [-n[0], -n[1]];
  };
  const mark = (arr, cells) => { for (const c of cells) arr[c] = 1; };

  // --- what stays clear -------------------------------------------------------------------
  const doorClear = rules.door_clear_m ?? 1.0, hoistClear = rules.hoist_clear_m ?? 1.5;
  for (const p of portals) {
    const walked = PORTALS[p.kind]?.walk, hoist = p.kind === 'hoist_door';
    if (!walked && !hoist) continue;
    const [a, b] = p.edge, len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1e-6) continue;
    const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    for (const id of p.rooms) {
      const r = byId.get(id);
      if (!r) continue;
      const li = layerIx.get(keyOf(r)), n = inward(r, ...edgeOf(r, p.edge) ?? [a, b]);
      const { depth: D, width: W } = doorKeep(p, len, rules, hoist ? hoistClear : doorClear);
      mark(keep[li], rectCells(bake, [mid[0] + n[0] * D / 2, mid[1] + n[1] * D / 2], u, W, D));
    }
  }
  const fClear = rules.flight_clear_m ?? 1.0, fSide = rules.flight_side_m ?? 0.3;
  for (const f of bake.flights) {
    const s = (plan.stairs ?? []).find((x) => x.id === f.id);
    const xs = s.polygon.map((q) => q[0]), zs = s.polygon.map((q) => q[1]);
    const box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
    const { alongX, dir } = f.profile;
    for (const [key, end] of [[f.from, -dir], [f.to, dir]]) {
      // Allow circulation beside the balustrade on a hotel's upper landing.
      const gap = key === f.to && byId.get(s.to.room)?.kind.startsWith('hotel_') ? fClear : fSide;
      const b = [box[0] - gap, box[1] - gap, box[2] + gap, box[3] + gap];
      if (alongX) { if (end > 0) b[2] = box[2] + fClear; else b[0] = box[0] - fClear; }
      else if (end > 0) b[3] = box[3] + fClear; else b[1] = box[1] - fClear;
      const li = layerIx.get(key);
      mark(keep[li], rectCells(bake, [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], [1, 0], b[2] - b[0], b[3] - b[1]));
    }
  }
  const sClear = rules.steps_clear_m ?? 0.6;
  for (const r of rooms) {
    if (!(r.sunk_m > 0 && r.steps?.polygon)) continue;
    const xs = r.steps.polygon.map((q) => q[0]), zs = r.steps.polygon.map((q) => q[1]);
    const b = [Math.min(...xs) - sClear, Math.min(...zs) - sClear, Math.max(...xs) + sClear, Math.max(...zs) + sClear];
    mark(keep[layerIx.get(keyOf(r))], rectCells(bake, [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], [1, 0], b[2] - b[0], b[3] - b[1]));
  }

  // the edges two rooms of one layer share are partitions; the rest are the outline
  const shared = (r, a, b) => rooms.some((o) => o !== r && keyOf(o) === keyOf(r) && o.polygon.some((p, i) => {
    const q = o.polygon[(i + 1) % o.polygon.length];
    if (!(onSegment(p, a, b, 0.02) || onSegment(q, a, b, 0.02) || onSegment(a, p, q, 0.02) || onSegment(b, p, q, 0.02))) return false;
    const cr = Math.abs((b[0] - a[0]) * (q[1] - p[1]) - (b[1] - a[1]) * (q[0] - p[0]));
    if (cr > 1e-3 * Math.hypot(b[0] - a[0], b[1] - a[1]) * Math.hypot(q[0] - p[0], q[1] - p[1]) + 1e-9) return false;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    const s0 = (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1], s1 = (q[0] - a[0]) * u[0] + (q[1] - a[1]) * u[1];
    return Math.min(len, Math.max(s0, s1)) - Math.max(0, Math.min(s0, s1)) > 0.1;
  }));

  /** The room's walls as runs free of the openings a piece of this height may not stand in. */
  function wallRuns(r, piece, offset) {
    const runs = [];
    const m = r.polygon.length;
    for (let i = 0; i < m; i++) {
      const a = r.polygon[i], b = r.polygon[(i + 1) % m];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.3) continue;
      const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
      if (piece.outer && shared(r, a, b)) continue;
      let free = [[0, len]];
      for (const p of portals) {
        if (!p.rooms.includes(r.id)) continue;
        if (!(onSegment(p.edge[0], a, b, 0.02) && onSegment(p.edge[1], a, b, 0.02))) continue;
        // a window or blind bay is wall to a low piece, or to one standing well out from it
        const opening = p.kind === 'window' ? (!piece.window_ok && piece.height > (p.sill_m ?? 0) - 0.02 && offset < 0.6) : p.kind !== 'blind';
        if (!opening && piece.anchor !== 'hung') continue;
        const s0 = (p.edge[0][0] - a[0]) * u[0] + (p.edge[0][1] - a[1]) * u[1];
        const s1 = (p.edge[1][0] - a[0]) * u[0] + (p.edge[1][1] - a[1]) * u[1];
        const lo = Math.min(s0, s1) - 0.1, hi = Math.max(s0, s1) + 0.1;
        free = free.flatMap(([f0, f1]) => [[f0, Math.min(f1, lo)], [Math.max(f0, hi), f1]]).filter(([f0, f1]) => f1 - f0 > 0.05);
      }
      const n = inward(r, a, b);
      // T-4183: a door on a neighbouring wall wears a casing (assemble.mjs CASING) that stands
      // a hand's width past its opening and a little proud into this room; in a narrow hall it
      // reaches the corner, and a piece hung along this wall (a stair rail) must stop short of it
      const reach = offset + (piece.footprint?.[1] ?? 0.3);
      for (const p of piece.anchor === 'hung' ? portals : []) {
        if (!CASED.has(p.kind) || !p.rooms.includes(r.id)) continue;
        if (onSegment(p.edge[0], a, b, 0.02) && onSegment(p.edge[1], a, b, 0.02)) continue;
        const [pa, pb] = p.edge, pl = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]);
        if (pl < 1e-6) continue;
        const pu = [(pb[0] - pa[0]) / pl, (pb[1] - pa[1]) / pl], pn = inward(r, ...(edgeOf(r, p.edge) ?? [pa, pb]));
        const cs = [], cw = [];
        for (const [t, k] of [[-CASING.w_m, 0], [pl + CASING.w_m, 0], [-CASING.w_m, CASING.proud_m], [pl + CASING.w_m, CASING.proud_m]]) {
          const x = pa[0] + pu[0] * t + pn[0] * k, z = pa[1] + pu[1] * t + pn[1] * k;
          cs.push((x - a[0]) * u[0] + (z - a[1]) * u[1]);
          cw.push((x - a[0]) * n[0] + (z - a[1]) * n[1]);
        }
        if (Math.min(...cw) >= reach || Math.max(...cw) <= 0) continue;
        const lo = Math.min(...cs) - 0.02, hi = Math.max(...cs) + 0.02;
        if (hi <= 0 || lo >= len) continue;
        free = free.flatMap(([f0, f1]) => [[f0, Math.min(f1, lo)], [Math.max(f0, hi), f1]]).filter(([f0, f1]) => f1 - f0 > 0.05);
      }
      for (const [s0, s1] of free) runs.push({ edge: i, a, u, n, s0, s1, len, atStart: s0 < 1e-6, atEnd: s1 > len - 1e-6 });
    }
    return runs;
  }

  // --- placing ----------------------------------------------------------------------------
  const slots = [];
  const hungOn = new Map();   // room id -> [{ edge, s0, s1 }] taken on its walls

  /** Whether a footprint stands on the room's own clear floor; answers its cells or null. */
  function fits(r, li, c, u, w, d, clear = 0) {
    const L = layers[li], k = roomIx.get(r.id), y = floorOf(r);
    const cells = rectCells(bake, c, u, w, d);
    if (!cells.length) return null;
    for (const q of cells) {
      if (L.room[q] !== k || !(Math.abs(L.h[q] - y) < 1e-3) || keep[li][q] || occ[li][q]) return null;
    }
    if (clear > 0) {
      // room all round to sit at or walk past: the room's own floor, which a door's clear may be
      for (const q of rectCells(bake, c, u, w + 2 * clear, d + 2 * clear)) {
        if (L.room[q] !== k || !(Math.abs(L.h[q] - y) < 1e-3) || occ[li][q]) return null;
      }
    }
    // inside the outline (an L-shaped room's re-entrant corner), not only cell by cell
    for (const p of corners(c, u, Math.max(0, w - 0.02), Math.max(0, d - 0.02))) if (!strictlyInside(p, r.polygon, 1e-4)) return null;
    return cells;
  }

  function candidates(r, piece, entryW) {
    const anchor = piece.anchor, offset = piece.offset_m ?? 0;
    const [w0, d] = piece.footprint;
    const out = [];
    if (anchor === 'wall' || anchor === 'corner' || anchor === 'hung') {
      const gap = piece.end_gap_m ?? 0;
      for (const run of wallRuns(r, piece, offset)) {
        const room = run.s1 - run.s0 - 2 * gap;
        const range = piece.w_range ?? [w0, w0];
        if (room < range[0] - 1e-9) continue;
        const w = Math.min(range[1], Math.max(range[0], entryW ?? (piece.w_range ? room : w0)));
        if (w > room + 1e-9) continue;
        const ts = [];
        if (anchor === 'corner') {
          if (run.atStart) ts.push(run.s0 + gap + w / 2);
          if (run.atEnd) ts.push(run.s1 - gap - w / 2);
        } else {
          for (let t = run.s0 + gap + w / 2; t <= run.s1 - gap - w / 2 + 1e-9; t += STEP) ts.push(t);
        }
        // Measure to the back of the actual piece, including hung pieces.
        // Floor furniture also clears the baseboard and any inset party wall.
        const face = wallFaceInset(plan, r, run.edge);
        const back = Math.max(offset, face + (anchor === 'hung' ? 0 : SKIRTING.proud_m) + WALL_GAP_M);
        // If the foot of a bed would close the aisle across a narrow room,
        // put its long side along this wall. Keep its own width and facing axes
        // together so the model, dressing and walk grid agree on the rotation.
        if (piece.category === 'Beds' && r.polygon.every(([x, z]) =>
          (x - run.a[0]) * run.n[0] + (z - run.a[1]) * run.n[1] < back + d + 2 * CLEAR_M)) {
          for (let t = run.s0 + back + d / 2; t <= run.s1 - back - d / 2 + 1e-9; t += STEP) {
            const at = [run.a[0] + run.u[0] * t + run.n[0] * (back + w / 2), run.a[1] + run.u[1] * t + run.n[1] * (back + w / 2)];
            out.push({ at, u: run.n, n: run.u, w, d, edge: run.edge, s: [t - d / 2, t + d / 2], score: run.s1 - run.s0 });
          }
          continue;
        }
        for (const t of ts) {
          const at = [run.a[0] + run.u[0] * t + run.n[0] * (back + d / 2), run.a[1] + run.u[1] * t + run.n[1] * (back + d / 2)];
          // a piece stood off its wall (a stove) keeps the gap behind it clear; a counter's is its aisle
          const full = offset > 0 && !piece.end_gap_m
            ? { at: [run.a[0] + run.u[0] * t + run.n[0] * (back + d) / 2, run.a[1] + run.u[1] * t + run.n[1] * (back + d) / 2], d: back + d } : null;
          out.push({ at, u: run.u, n: run.n, w, d, full, edge: run.edge, s: [t - w / 2, t + w / 2], score: run.s1 - run.s0 });
        }
      }
    } else if (anchor === 'centre') {
      // over the room's floor, nearest its middle first, lying along its longest wall
      let best = 0, u = [1, 0];
      for (let i = 0; i < r.polygon.length; i++) {
        const a = r.polygon[i], b = r.polygon[(i + 1) % r.polygon.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (len > best) { best = len; u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]; }
      }
      const xs = r.polygon.map((p) => p[0]), zs = r.polygon.map((p) => p[1]);
      const mid = interiorPoint(r.polygon);
      const range = piece.w_range;
      const w = range ? Math.min(range[1], Math.max(range[0], best * 0.4)) : w0;
      for (let x = Math.min(...xs) + STEP / 2; x < Math.max(...xs); x += STEP) {
        for (let z = Math.min(...zs) + STEP / 2; z < Math.max(...zs); z += STEP) {
          out.push({ at: [x, z], u, n: [-u[1], u[0]], w, d, score: -Math.hypot(x - mid[0], z - mid[1]) });
        }
      }
    } else if (anchor === 'door') {
      for (const p of portals) {
        if (!p.rooms.includes(r.id) || !(p.kind === 'street_door' || PORTALS[p.kind]?.walk)) continue;
        const [a, b] = p.edge, len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], n = inward(r, ...(edgeOf(r, p.edge) ?? [a, b]));
        const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        out.push({ at: [mid[0] + n[0] * (d / 2 + 0.02), mid[1] + n[1] * (d / 2 + 0.02)], u, n, w: Math.min(w0, len), d, score: p.kind === 'street_door' ? 1 : 0 });
      }
    }
    return out;
  }

  /** Around the room's last table or desk, facing it. */
  function aroundCandidates(r, piece) {
    const host = [...slots].reverse().find((s) => s.room === r.id && /^(Tables|Desks|Counters)$/.test(pieces.get(s.piece).category));
    if (!host) return null;
    const [w, d] = piece.footprint, u = host._u, v = [-u[1], u[0]], hw = host.footprint[0] / 2, hd = host.footprint[1] / 2;
    const out = [];
    for (const [nx, half, along, span] of [[v, hd, u, hw], [[-v[0], -v[1]], hd, u, hw], [u, hw, v, hd], [[-u[0], -u[1]], hw, v, hd]]) {
      const k = Math.max(1, Math.floor((2 * span) / (w + 0.1)));
      for (let i = 0; i < k; i++) {
        const t = -span + (i + 0.5) * (2 * span / k), off = half + d / 2 + 0.02;
        const at = [host._c[0] + nx[0] * off + along[0] * t, host._c[1] + nx[1] * off + along[1] * t];
        // the chair faces the table: its front is -nx
        out.push({ at, u: [nx[1], -nx[0]], n: [-nx[0], -nx[1]], w, d, score: 0 });
      }
    }
    return out;
  }

  function place(r, li, group, entry, i, position = null) {
    const piece = pieces.get(entry.piece);
    let cands = position ? [position] : piece.anchor === 'around' ? aroundCandidates(r, piece) : candidates(r, piece);
    let anchor = piece.anchor;
    if (piece.anchor === 'around' && !cands?.length) { cands = candidates(r, { ...piece, anchor: 'wall' }); anchor = 'wall'; }
    if (piece.anchor === 'corner' && !cands.length) { cands = candidates(r, { ...piece, anchor: 'wall' }); anchor = 'wall'; }
    if (!cands?.length) return null;
    // a little variety, seeded by the building: the best few first, in a drawn order
    for (const c of cands) c.key = c.score + R.next() * 0.5;
    if (piece.prefer) {
      const pref = piece.prefer === 'hoist_door'
        ? new Set(portals.filter((p) => p.kind === 'hoist_door' && p.rooms.includes(r.id)).map((p) => edgeIndex(r, p.edge)))
        : new Set(slots.filter((s) => s.room === r.id && s.group === piece.prefer && s._edge !== undefined).map((s) => s._edge));
      const spans = slots.filter((s) => s.room === r.id && s.group === piece.prefer && s._s).map((s) => [s._edge, s._s]);
      for (const c of cands) {
        if (!pref.has(c.edge)) continue;
        c.key += 1000;
        // and behind it: as much of its length as lies along the preferred piece's
        for (const [e, sp] of spans) if (e === c.edge && c.s) c.key += 10 * Math.max(0, Math.min(c.s[1], sp[1]) - Math.max(c.s[0], sp[0]));
      }
    }
    // T-4080: a stove or a hearth stands before its room's chimney breast (shapes.mjs)
    if (r.chimney && piece.tags?.some((t) => HEARTH_TAGS.has(t))) {
      const e = edgeIndex(r, r.chimney.edge);
      for (const c of cands) if (c.edge === e) c.key += 1000;
    }
    cands.sort((a, b) => b.key - a.key);
    const flat = !(piece.height > 0.03);
    const hung = anchor === 'hung';
    for (const c of cands) {
      let cells = [];
      if (hung) {
        const taken = hungOn.get(r.id) ?? [];
        if (taken.some((t) => t.edge === c.edge && c.s[0] < t.s1 - 1e-6 && c.s[1] > t.s0 + 1e-6)) continue;
        if (!fitsWall(r, li, c)) continue;
        taken.push({ edge: c.edge, s0: c.s[0], s1: c.s[1] });
        hungOn.set(r.id, taken);
      } else if (flat) {
        cells = rectCells(bake, c.at, c.u, c.w, c.d);
        if (!cells.length || cells.some((q) => layers[li].room[q] !== roomIx.get(r.id))) continue;
      } else {
        if (blindsWindow(r, piece, c)) continue;
        cells = c.full ? fits(r, li, c.full.at, c.u, c.w, c.full.d) : fits(r, li, c.at, c.u, c.w, c.d, piece.clear_m ?? 0);
        if (!cells) continue;
        mark(occ[li], cells);
      }
      const b0 = bases[piece.basis] ?? { sources: [] };
      // a basis speaks only for the years it covers
      const inYears = !b0.years || (plan.year >= b0.years[0] && plan.year <= b0.years[1]);
      const basisId = inYears ? piece.basis : 'reconstructed', basis = inYears ? b0 : (bases.reconstructed ?? { sources: [] });
      const facing = Math.atan2(c.n[1], c.n[0]) * 180 / Math.PI;
      const slot = {
        id: `${r.id}_${piece.id}${i + 1}`, room: r.id, group, piece: piece.id, anchor,
        at: [r3(c.at[0]), r3(c.at[1])], floor_m: r3(floorOf(r)), facing_deg: r3((facing + 360) % 360),
        footprint: [r3(c.w), r3(c.d)], height_m: piece.height,
        ...(hung ? { mount_m: piece.mount_m ?? 1.5 } : {}),
        blocks: !hung && !flat,
        tags: [...piece.tags], grade: piece.grade ?? kit.grade ?? 'reconstructed', sources: [...(basis.sources ?? [])], basis: basisId,
        _u: c.u, _c: c.at, _edge: c.edge, _s: c.s, _cells: cells, _li: li,
      };
      while (slots.some((s) => s.id === slot.id)) slot.id += '_';
      slots.push(slot);
      return slot;
    }
    return null;
  }

  /** Whether a piece would stand within WINDOW_M of a window whose sill it stands taller than. */
  function blindsWindow(r, piece, c) {
    const v = [-c.u[1], c.u[0]];
    for (const p of portals) {
      // T-4529: a stove's pipe turns back into the wall behind it (models.json `elbow`), never into a window
      if (p.kind === 'window' && piece.offset_m > 0 && piece.tags?.includes('stove') && p.rooms.includes(r.id) && (p.sill_m ?? 0) < STOVEPIPE_M) {
        const [s0, s1] = p.edge.map((q) => (q[0] - c.at[0]) * c.u[0] + (q[1] - c.at[1]) * c.u[1]).sort((x, y) => x - y);
        const back = -((p.edge[0][0] - c.at[0]) * c.n[0] + (p.edge[0][1] - c.at[1]) * c.n[1]);
        if (s0 < PIPE_CLEAR_M && s1 > -PIPE_CLEAR_M && back > 0 && back < c.d / 2 + piece.offset_m + 0.1) return true;
      }
      if (p.kind !== 'window' || piece.window_ok || !p.rooms.includes(r.id) || !(piece.height > (p.sill_m ?? 0) - 0.02)) continue;
      for (let k = 0; k <= 4; k++) {
        const q = [p.edge[0][0] + (p.edge[1][0] - p.edge[0][0]) * k / 4, p.edge[0][1] + (p.edge[1][1] - p.edge[0][1]) * k / 4];
        const dx = q[0] - c.at[0], dz = q[1] - c.at[1];
        const a = Math.max(0, Math.abs(dx * c.u[0] + dz * c.u[1]) - c.w / 2), b = Math.max(0, Math.abs(dx * v[0] + dz * v[1]) - c.d / 2);
        if (Math.hypot(a, b) < WINDOW_M) return true;
      }
    }
    return false;
  }

  /** A hung piece needs floor in front of it in its own room, so it hangs on a wall one sees. */
  function fitsWall(r, li, c) {
    const L = layers[li], k = roomIx.get(r.id);
    const cells = rectCells(bake, [c.at[0] + c.n[0] * 0.25, c.at[1] + c.n[1] * 0.25], c.u, c.w, 0.3);
    return cells.length > 0 && cells.every((q) => L.room[q] === k);
  }

  // --- walking it -----------------------------------------------------------------------
  function hold(li, s) {
    const cells = rectCells(bake, s._c, s._u, s.footprint[0] + 2 * CLEAR_M, s.footprint[1] + 2 * CLEAR_M);
    for (const q of cells) if (work[li][q] === WALK) work[li][q] = BLOCK;
  }
  function walks() {
    const view = { ...bake, doors, layers: layers.map((L, i) => ({ ...L, kind: work[i] })) };
    const now = reach(view);
    for (const id of base.rooms) if (!now.rooms.has(id)) return false;
    for (const id of base.flights) if (!now.flights.has(id)) return false;
    for (let i = 0; i < layers.length; i++) {
      const was = base.seen.get(layers[i].key), is = now.seen.get(layers[i].key), k = work[i];
      for (let c = 0; c < N; c++) if (was[c] && k[c] === WALK && !is[c]) return false;
    }
    return true;
  }

  const report = { rooms: rooms.length, furnished: 0, fallback: [], unfurnished: [], dropped: [], missing: [] };
  const own = new Map(rooms.map((r) => [r.id, []]));
  // T-4088: lay out a hotel dining room in rows. Place the chairs with each
  // table so they face it. The normal clearance, door, flight and reach checks
  // apply to every piece. The room's long axis runs along the tables.
  function diningSets(r, li) {
    const [table] = groupOf(kit, plan.year, r.kind, 'dining_table');
    const [chair] = groupOf(kit, plan.year, r.kind, 'dining_chairs');
    const [w, d] = pieces.get(table.piece).footprint;
    const extent = [0, 1].map(i => {
      const coords = r.polygon.map(p => p[i]);
      return Math.max(...coords) - Math.min(...coords);
    });
    const across = extent[0] >= extent[1];
    const u = across ? [1, 0] : [0, 1], n = [-u[1], u[0]];
    // Allow a chair on either side of a 1.2 m aisle.
    const gap = 2 * pieces.get(chair.piece).footprint[1] + 1.2;
    const axes = extent.map((length, i) => {
      const pitch = (i === 0 ? across : !across) ? w + gap : d + gap;
      const count = Math.max(1, Math.floor(length / pitch));
      const lo = Math.min(...r.polygon.map(p => p[i]));
      return Array.from({ length: count }, (_, j) => lo + length * (j + 0.5) / count);
    });
    const mine = own.get(r.id);
    function put(group, entry, position) {
      const slot = place(r, li, group, entry, mine.filter(s => s.piece === entry.piece).length, position);
      if (!slot) return false;
      mine.push(slot);
      hold(li, slot);
      return true;
    }
    for (const x of axes[0]) for (const z of axes[1]) {
      if (!put('dining_table', table, { at: [x, z], u, n, w, d, score: 0 })) continue;
      // T-4529: three to a side, each at its cover (hotel-public-decor.mjs laidTables), where they
      // were drawn from all round the table and two could crowd one end
      for (const c of aroundCandidates(r, pieces.get(chair.piece)).slice(0, chair.n)) put('dining_chairs', chair, c);
    }
  }

  // T-4086: authored seats and platforms occupy their rooms already. A loose
  // chair from the library (or the fallback) could block an aisle or sit below a stage.
  const fixed = new Set(plan.seats?.map(s => s.room));
  for (const r of rooms) {
    if (r.platform) fixed.add(r.id);
    if (fixed.has(r.id)) continue;
    const li = layerIx.get(keyOf(r));
    if (li === undefined) continue;
    const kind = library.kinds[r.kind];
    const area_m2 = area(r.polygon);
    // T-4083: a room put to a business's use (business.mjs placeBusiness) takes its trade's groups
    for (const g of r.use?.furnishing ?? kind?.furnishing ?? []) {
      if (r.kind === 'hotel_dining' && !r.use) {
        if (g === 'dining_table') { diningSets(r, li); continue; }
        if (g === 'dining_chairs') continue;
      }
      const entries = groupOf(kit, plan.year, r.use ? null : r.kind, g);
      if (!entries) { missing.add(g); continue; }
      for (const e of entries) {
        // T-4449 (2026-12-20): a piece only some households had (`chance`, a share of the rooms of its
        // kind), drawn per building and room so a house keeps it from one visit to the next
        if (e.chance != null && rng(hashSeed(`${plan.building}:${r.id}:${e.piece}`)).next() >= e.chance) continue;
        const count = e.n ?? Math.max(e.min ?? 1, Math.min(e.max ?? 99, Math.round(area_m2 * e.per_m2)));
        for (let i = 0; i < count; i++) {
          const s = place(r, li, g, e, own.get(r.id).filter((x) => x.piece === e.piece).length);
          if (!s) break;
          own.get(r.id).push(s);
          if (s.blocks) hold(li, s);
        }
      }
    }
  }
  // walk it. Mostly every route stands as before; where it does not, the rooms are walked again
  // one by one, and a room's pieces are taken out, the last first, until its routes stand
  if (!walks()) {
    const walked = [];
    const upTo = () => {
      for (let i = 0; i < layers.length; i++) work[i].set(baseKind[i]);
      for (const id of walked) for (const s of own.get(id)) if (s.blocks) hold(s._li, s);
    };
    upTo();
    for (const r of rooms) {
      walked.push(r.id);
      const mine = own.get(r.id).filter((s) => s.blocks);
      for (const s of mine) hold(s._li, s);
      if (!mine.length || walks()) continue;
      while (mine.length) {
        const s = mine.pop();
        slots.splice(slots.indexOf(s), 1);
        own.get(r.id).splice(own.get(r.id).indexOf(s), 1);
        for (const q of s._cells) occ[s._li][q] = 0;
        report.dropped.push(s.id);
        upTo();
        if (walks()) break;
      }
    }
  }
  for (const r of rooms) {
    const li = layerIx.get(keyOf(r));
    if (fixed.has(r.id)) { report.furnished++; continue; }
    if (li !== undefined && !own.get(r.id).length) {
      const s = place(r, li, 'fallback', { piece: kit.fallback }, 0);
      if (s) { own.get(r.id).push(s); report.fallback.push(r.id); }
    }
    if (own.get(r.id).length) report.furnished++;
    else report.unfurnished.push(r.id);
  }
  report.missing = [...missing].sort();

  const lamps = spreadLamps(plan, slots, { wallRuns: (r) => wallRuns(r, { anchor: 'hung', height: 2 }, 0), byId, floorOf });
  for (const s of slots) { delete s._u; delete s._c; delete s._edge; delete s._s; delete s._cells; delete s._li; }
  return {
    plan: { ...plan, slots, lamps, furnished: { by: FURNISH, kit: kit.id } },
    bake, report,
  };

  function edgeIndex(r, e) {
    for (let i = 0; i < r.polygon.length; i++) {
      const a = r.polygon[i], b = r.polygon[(i + 1) % r.polygon.length];
      if (onSegment(e[0], a, b, 0.02) && onSegment(e[1], a, b, 0.02)) return i;
    }
    return -1;
  }
}

/** The edge of a room a portal's opening lies along, as two points, or null. */
function edgeOf(r, e) {
  for (let i = 0; i < r.polygon.length; i++) {
    const a = r.polygon[i], b = r.polygon[(i + 1) % r.polygon.length];
    if (onSegment(e[0], a, b, 0.02) && onSegment(e[1], a, b, 0.02)) return [a, b];
  }
  return null;
}

/**
 * The plan's lamps, spread over their rooms (the generators hang a room's lamps at one point).
 * Hung lamps on a grid over the room (one lamp over the room's table), brackets and lanterns
 * along its walls, a hearth fire at its hearth, a standing lamp on a table, desk, counter or
 * chest. Each lamp keeps its id, kind, tags and height.
 */
export const LAMP_SPAN_M = 0.6;
export function spreadLamps(plan, slots, ctx) {
  const out = [];
  const byRoom = new Map();
  for (const l of plan.lamps ?? []) (byRoom.get(l.room) ?? byRoom.set(l.room, []).get(l.room)).push(l);
  for (const [rid, ls] of byRoom) {
    const r = ctx.byId.get(rid);
    if (!r || ls.every((l) => l.fixed)) { out.push(...ls.map((l) => ({ ...l }))); continue; }
    const mine = slots.filter((s) => s.room === rid);
    const placed = new Map();
    const kindOf = (l) => (l.kind === 'hearth_fire' ? 'hearth' : /pendant|chandelier|drop/.test(l.kind) ? 'hung'
      : /bracket|lantern/.test(l.kind) ? 'wall' : 'stand');
    const groups = { hung: [], wall: [], hearth: [], stand: [] };
    for (const l of ls) groups[kindOf(l)].push(l);
    // hung: a grid over the room's bounding box, each point moved inside the room
    if (groups.hung.length) {
      const n = groups.hung.length;
      const table = mine.find((s) => s.anchor === 'centre' && s.tags.includes('surface'));
      if (n === 1 && table) placed.set(groups.hung[0], table.at);
      else gridPoints(r.polygon, n).forEach((p, i) => placed.set(groups.hung[i], p));
    }
    // along the walls, clear of every opening
    const wallLamps = [...groups.wall];
    // T-4578: a washstand takes the lamp last, after the room's other tops (the bureau, a table),
    // so its own top is left for the pitcher and basin
    const wash = (s) => (s.tags.includes('washstand') ? 1 : 0);
    const surfaces = mine.filter((s) => s.tags.includes(SURFACE) && s.blocks).sort((x, y) => wash(x) - wash(y));
    // standing lamps share the room's surfaces, spread along each
    const on = new Map();
    // T-4586: a surface holds a lamp to every LAMP_SPAN_M of its length (one at least); the rest go to the walls,
    // as a room with no surface sends them all (four lamps stood in a row on one attic chest)
    const room = (s) => Math.max(1, Math.floor(s.footprint[0] / LAMP_SPAN_M));
    groups.stand.forEach((l, i) => {
      const s = surfaces.length ? surfaces.slice(i % surfaces.length).concat(surfaces.slice(0, i % surfaces.length)).find((q) => (on.get(q)?.length ?? 0) < room(q)) : null;
      if (s) (on.get(s) ?? on.set(s, []).get(s)).push(l); else wallLamps.push(l);
    });
    for (const [s, ls2] of on) {
      const a = s.facing_deg * Math.PI / 180, u = [Math.sin(a), -Math.cos(a)], m = ls2.length;
      ls2.forEach((l, k) => {
        const t = ((k + 0.5) / m - 0.5) * s.footprint[0] * 0.8;
        placed.set(l, [s.at[0] + u[0] * t, s.at[1] + u[1] * t]);
        l._y = s.floor_m + s.height_m;
        l._on = s.id;   // T-4586: the surface it stands on
      });
    }
    const hearths = mine.filter((s) => s.tags.some((t) => HEARTH_TAGS.has(t)));
    groups.hearth.forEach((l, i) => {
      if (hearths.length) placed.set(l, hearths[i % hearths.length].at);
      else wallLamps.push(l);
    });
    if (wallLamps.length) {
      const runs = ctx.wallRuns(r).filter((q) => q.s1 - q.s0 > 0.2);
      const total = runs.reduce((a, q) => a + q.s1 - q.s0, 0);
      wallLamps.forEach((l, i) => {
        if (!runs.length) { placed.set(l, interiorPoint(r.polygon)); return; }
        let t = (i + 0.5) * total / wallLamps.length;
        for (const q of runs) {
          const len = q.s1 - q.s0;
          if (t <= len + 1e-9) {
            const s = q.s0 + t;
            placed.set(l, [q.a[0] + q.u[0] * s + q.n[0] * 0.12, q.a[1] + q.u[1] * s + q.n[1] * 0.12]);
            return;
          }
          t -= len;
        }
        const q = runs[runs.length - 1];
        placed.set(l, [q.a[0] + q.u[0] * q.s1 + q.n[0] * 0.12, q.a[1] + q.u[1] * q.s1 + q.n[1] * 0.12]);
      });
    }
    for (const l of ls) {
      const p = placed.get(l);
      const y = l._y !== undefined ? l._y : l.at[1], on = l._on;
      delete l._y; delete l._on;
      out.push(p ? { ...l, at: [r3(p[0]), r3(y), r3(p[1])], ...(on ? { on } : {}) } : { ...l });
    }
  }
  return out;
}

/** n points spread over a polygon: the centres of an n-cell grid over its box, moved inside. */
export function gridPoints(poly, n) {
  const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const W = x1 - x0, D = z1 - z0;
  let cols = Math.max(1, Math.min(n, Math.round(Math.sqrt(n * W / Math.max(D, 1e-6)))));
  let rows = Math.ceil(n / cols);
  const pts = [];
  for (let j = 0; j < rows && pts.length < n; j++) {
    const left = n - pts.length, k = j === rows - 1 ? left : Math.min(cols, left);
    for (let i = 0; i < k; i++) pts.push([x0 + (i + 0.5) * W / k, z0 + (j + 0.5) * D / rows]);
  }
  // a point outside an L-shaped room moves to the nearest point inside it
  const inside = interiorPoint(poly);
  return pts.map((p) => {
    if (strictlyInside(p, poly)) return p;
    for (let f = 0.9; f >= 0; f -= 0.1) {
      const q = [inside[0] + (p[0] - inside[0]) * f, inside[1] + (p[1] - inside[1]) * f];
      if (strictlyInside(q, poly)) return q;
    }
    return inside;
  });
}

/**
 * A bake with a furnished plan's standing pieces held off as walls are (CLEAR_M round each
 * footprint), for the walker in a furnished room: a copy, the bake itself unchanged.
 */
export function holdFurniture(bake, plan) {
  const byId = new Map((plan.rooms ?? []).map((r) => [r.id, r]));
  const layers = bake.layers.map((L) => ({ ...L, kind: L.kind.slice() }));
  const ix = new Map(layers.map((L, i) => [L.key, i]));
  for (const s of plan.slots ?? []) {
    if (!s.blocks) continue;
    const r = byId.get(s.room);
    const li = ix.get(`${r.part ?? ''}#${r.level}`);
    const a = s.facing_deg * Math.PI / 180, n = [Math.cos(a), Math.sin(a)], u = [n[1], -n[0]];
    for (const q of rectCells(bake, s.at, u, s.footprint[0] + 2 * CLEAR_M, s.footprint[1] + 2 * CLEAR_M)) {
      if (layers[li].kind[q] === WALK) layers[li].kind[q] = BLOCK;
    }
  }
  return { ...bake, layers };
}

/**
 * T-4075: the floor kept clear inside a door, { depth, width }. A street door keeps an aisle
 * (Kevin, 2026-12-11: a bench stood across the shop door): STREET_DOOR_KEEP deep and wider than
 * the door by its `extra_m`; any other walked door `clear` deep and 0.3 m wider.
 */
export const STREET_DOOR_KEEP = { depth_m: 2.4, extra_m: 0.8 };
export function doorKeep(p, len, rules = {}, clear = rules.door_clear_m ?? 1.0) {
  if (p.kind === 'street_door') {
    return { depth: rules.street_door_clear_m ?? STREET_DOOR_KEEP.depth_m, width: len + (rules.street_door_extra_m ?? STREET_DOOR_KEEP.extra_m) };
  }
  return { depth: clear, width: len + 0.3 };
}

/** The cells a slot's footprint covers in a bake (for tests and the door transition). */
export function slotCells(bake, s) {
  const a = s.facing_deg * Math.PI / 180, n = [Math.cos(a), Math.sin(a)], u = [n[1], -n[0]];
  return rectCells(bake, s.at, u, s.footprint[0], s.footprint[1]);
}
