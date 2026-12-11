// The plan generator for a 1904 carriage house (T-4100): a coach house or stable behind a
// Prairie Avenue house, read from interiors/shells/1904.json (`outbuildings`, written by
// tools/interiors_shells_1904.py from the K12 kit, the district draft or the K16 frame kit),
// with every part, floor and opening the outside draws.
//
//   the ground   the carriage room behind the widest carriage door, and where the building is
//                long enough a stable beside it, cut off on a line clear of every opening:
//                a gangway before a row of stalls against the far wall, the stall next to the
//                carriage room a harness room and the next a feed room. A stall whose wall
//                holds a door is left open to the gangway as a bay of the stable.
//   the stair    a straight flight against a wall of the carriage room (else of the stable),
//                clear of the space inside every door, up to each storey above.
//   above        on the first storey over the carriage room, a coachman's room at the end
//                away from the stair, cut off between windows, and the hay loft; any storey
//                above it is loft. A storey whose walls stand under 2.5 m is floored as the
//                room under its roof where the roof gives 2.25 m under the ridge and a 1 m
//                knee wall; a lower one is left unfloored and its openings counted.
//   other parts  a range, lean-to or wing is a room on each storey of it level with the
//                main body's and high enough to stand in, entered through its own door or a
//                doorway in the wall it shares with the main body.
//
// Nothing too low to stand in is planned (owner, 2026-12-08): every room's ceiling is at
// least 2.1 m, every walked door's head at least 1.9 m over its floor, every flight under
// 2 m of clear. What the outside draws that no room answers is counted in `unanswered`.
// Seeded by the building's id and drawn again from id:1, id:2, … when a plan fails.

import { validatePlan, SCHEMA } from './plan.mjs';
import { area, interiorPoint, segmentOnEdge, rect, overlap, contains, strictlyInside } from './geometry.mjs';
import { hashSeed, rng, flightFor } from './generate.mjs';

export const GENERATOR = 'coach/1';
const SLAB_M = 0.3;
const ROOF_M = 0.15;
const KNEE_M = 1.0;
const STOREY_MIN_M = 2.2 + SLAB_M;
const CEIL_MIN_M = 2.1;
const DOOR_W = 0.9;
const FLIGHT_W = 0.85;
const STALL_D = 2.7;
const STALL_W = 1.65;
const CARRIAGE_W = 1.8;          // a walked door this wide is a carriage door
const EDGE = 0.15;
const round = (v) => Math.round(v * 1000) / 1000;

const bbox = (poly) => {
  const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
};
const len = (e) => Math.hypot(e[1][0] - e[0][0], e[1][1] - e[0][1]);

/** The main part, whose storeys are the plan's levels: `main` (the kits), else the part of
 *  most storeys, the one the draft calls main before the rest, then the largest. */
export function mainPart(shell) {
  return shell.parts.find((p) => p.id === 'main')
    ?? shell.parts.slice().sort((a, b) => b.floors_m.length - a.floors_m.length || (b.role === 'main') - (a.role === 'main')
      || area(b.outline) - area(a.outline))[0];
}

/** A roof's clear over a point of a rectangular part, from its eave and pitch. */
function clearAt(part, pt) {
  const r = part.roof ?? {};
  const B = bbox(part.outline);
  const wall = part.top_m;
  if (!['gable', 'hip', 'hip_steep'].includes(r.form) || !r.pitch_deg) return wall;
  const tan = Math.tan((r.pitch_deg * Math.PI) / 180);
  const dz = Math.min(pt[1] - B.z0, B.z1 - pt[1]), dx = Math.min(pt[0] - B.x0, B.x1 - pt[0]);
  const a = r.form === 'gable' ? (r.along === 'z' ? dx : dz) : Math.min(dx, dz);
  return Math.min(r.ridge_m ?? Infinity, wall + Math.max(0, a) * tan);
}

/** The levels the main part gives, ground first: whole storeys, and a last storey too low
 *  for one floored as the room under its roof where the roof holds it. */
export function coachLevels(shell) {
  const main = mainPart(shell);
  const F = main.floors_m, r = main.roof ?? {};
  const levels = [];
  let unfloored = null, inset = null;
  for (let i = 0; i < F.length; i++) {
    const top = i + 1 < F.length ? F[i + 1] : main.top_m;
    const h = round(top - F[i]);
    if (h >= STOREY_MIN_M) { levels.push({ index: levels.length, floor_m: F[i], height_m: h }); continue; }
    const last = i === F.length - 1;
    const roofed = ['gable', 'hip', 'hip_steep'].includes(r.form) && r.ridge_m && r.pitch_deg;
    const H = roofed ? round(r.ridge_m - F[i]) : 0;
    if (last && roofed && H - ROOF_M >= CEIL_MIN_M && h > 0) {
      // the knee wall: rooms stand where the roof clears 1 m over the floor
      const tan = Math.tan((r.pitch_deg * Math.PI) / 180);
      inset = h >= KNEE_M + ROOF_M ? 0 : round((KNEE_M + ROOF_M - h) / tan + 0.01);
      levels.push({ index: levels.length, floor_m: F[i], height_m: H, roof: r.form === 'gable' ? 'gable' : 'hip', wall_m: h });
    } else {
      unfloored = { from_m: F[i], why: last ? `the storey under its roof (${h} m to the eave, ${H || h} m to the ridge) is too low to stand in` : `a storey of ${h} m is too low to stand in` };
    }
    break;
  }
  return { levels, unfloored, inset, main };
}

/** A frame turning the main body so the carriage door's wall is the front (b = 0). */
function frameFor(B, side) {
  const A = side[0] === 'z' ? B.x1 - B.x0 : B.z1 - B.z0;
  const D = side[0] === 'z' ? B.z1 - B.z0 : B.x1 - B.x0;
  const P = {
    z0: ([a, b]) => [B.x0 + a, B.z0 + b], z1: ([a, b]) => [B.x1 - a, B.z1 - b],
    x0: ([a, b]) => [B.x0 + b, B.z1 - a], x1: ([a, b]) => [B.x1 - b, B.z0 + a],
  }[side];
  const L = {
    z0: ([x, z]) => [x - B.x0, z - B.z0], z1: ([x, z]) => [B.x1 - x, B.z1 - z],
    x0: ([x, z]) => [B.z1 - z, x - B.x0], x1: ([x, z]) => [z - B.z0, B.x1 - x],
  }[side];
  const poly = (a0, b0, a1, b1) => [[a0, b0], [a1, b0], [a1, b1], [a0, b1]].map((q) => P(q).map(round));
  return { A: round(A), D: round(D), P: (q) => P(q).map(round), L, poly };
}

/** The wall of a rectangle (local a, b) an edge lies on, and its span along it. */
function onWall(e, A, D, tol = 0.03) {
  const [[a0, b0], [a1, b1]] = e;
  if (Math.abs(b0) < tol && Math.abs(b1) < tol) return { wall: 'front', s: [Math.min(a0, a1), Math.max(a0, a1)] };
  if (Math.abs(b0 - D) < tol && Math.abs(b1 - D) < tol) return { wall: 'back', s: [Math.min(a0, a1), Math.max(a0, a1)] };
  if (Math.abs(a0) < tol && Math.abs(a1) < tol) return { wall: 'left', s: [Math.min(b0, b1), Math.max(b0, b1)] };
  if (Math.abs(a0 - A) < tol && Math.abs(a1 - A) < tol) return { wall: 'right', s: [Math.min(b0, b1), Math.max(b0, b1)] };
  return null;
}

/** A cut across the depth at a (axis 'a'), clear of every opening on the front and back
 *  walls, or across the width at b (axis 'b'), clear of those on the end walls. */
function cutAt(want, lo, hi, walls, axis = 'a') {
  const ws = walls.map((o) => o.w ?? o);
  const on = axis === 'a' ? ['front', 'back'] : ['left', 'right'];
  const clear = (a) => !ws.some((w) => on.includes(w.wall) && a > w.s[0] - 0.08 && a < w.s[1] + 0.08);
  for (let k = 0; k <= 80; k++) {
    for (const sgn of k ? [1, -1] : [1]) {
      const a = round(want + sgn * k * 0.05);
      if (a >= lo && a <= hi && clear(a)) return a;
    }
  }
  return null;
}

function layout(shell, library, year, seed, { backStalls = 'all' } = {}) {
  const R = rng(seed);
  const kinds = library.kinds;
  const { levels: LVfull, unfloored, inset, main } = coachLevels(shell);
  if (!LVfull.length) return { reason: unfloored?.why ?? 'no storey to stand in', fatal: true };
  const LV = LVfull;
  const levels = LV.map(({ index, floor_m, height_m, roof }) => (roof ? { index, floor_m, height_m, roof } : { index, floor_m, height_m }));
  const B = bbox(main.outline);
  if (main.outline.length !== 4 || Math.abs(area(main.outline) - (B.x1 - B.x0) * (B.z1 - B.z0)) > 0.01) return { reason: 'the main body is not a rectangle', fatal: true };
  const levelOf = (y, walked) => LV.find((l) => (walked ? y >= l.floor_m - 0.01 && y <= l.floor_m + 0.25 : y >= l.floor_m - 0.01 && y < l.floor_m + l.height_m - 0.01));

  // which part stands on which level, for the footprint's outer walls and its rooms
  const partLv = new Map(), why = [];
  for (const p of shell.parts) {
    if (p === main) { partLv.set(p.id, LV.map((l) => l.index)); continue; }
    const ls = [];
    p.floors_m.forEach((f, i) => {
      const l = LV.find((x) => Math.abs(x.floor_m - f) <= 0.06);
      const top = i + 1 < p.floors_m.length ? p.floors_m[i + 1] : p.top_m;
      const ceil = round(Math.min(top - f - (i + 1 < p.floors_m.length ? SLAB_M : ROOF_M), (l?.height_m ?? 0) - SLAB_M));
      if (!l) why.push({ part_storey: `${p.id}/${i}`, why: `its floor at ${f} m lies level with no storey of the main body` });
      else if (ceil < CEIL_MIN_M) why.push({ part_storey: `${p.id}/${i}`, why: `its storey (${round(top - f)} m) is too low to stand in` });
      else ls.push({ L: l.index, ceil });
    });
    partLv.set(p.id, ls.map((x) => x.L));
    p._ceil = new Map(ls.map((x) => [x.L, x.ceil]));
  }
  const stands = (L) => shell.parts.filter((p) => (p === main ? true : (p.floors_m[0] <= LV[L].floor_m + 1.0 && p.top_m >= LV[L].floor_m + 1.0)));
  const outerAt = (e, L) => {
    const ps = stands(L);
    const l = len(e) || 1, m = [(e[0][0] + e[1][0]) / 2, (e[0][1] + e[1][1]) / 2];
    const nx = -(e[1][1] - e[0][1]) / l * 0.02, nz = (e[1][0] - e[0][0]) / l * 0.02;
    const inside = (pt) => ps.some((p) => strictlyInside(pt, p.outline, 1e-4));
    return inside([m[0] + nx, m[1] + nz]) !== inside([m[0] - nx, m[1] - nz]);
  };

  // the openings, each on its level
  const unanswered = [...why];
  const ops = [];
  shell.openings.forEach((o, i) => {
    const part = shell.parts.find((p) => p.id === o.part);
    if (!part || !segmentOnEdge(o.edge, part.outline, 0.03)) { unanswered.push({ opening: i, why: 'drawn off its part\'s wall' }); return; }
    const walked = o.portal === 'street_door';
    const l = levelOf(o.sill_m, walked);
    if (!l || !partLv.get(o.part).includes(l.index)) {
      unanswered.push({ opening: i, why: unfloored && o.sill_m >= unfloored.from_m - 0.01 ? 'on a storey too low to stand in'
        : o.sill_m >= part.top_m - 0.01 ? `in the roof of ${o.part}, over every storey the outside draws`
          : walked ? 'a door no floor inside walks out of' : `on a storey of ${o.part} no room stands in` });
      return;
    }
    if (walked && o.head_m - l.floor_m < 1.9) { unanswered.push({ opening: i, why: 'a door too low to walk through' }); return; }
    if (!outerAt(o.edge, l.index)) { unanswered.push({ opening: i, why: 'it faces another part of the building' }); return; }
    ops.push({ ...o, i, L: l.index });
  });

  // the main body, turned so the widest carriage door's wall is the front
  const mainGround = ops.filter((o) => o.part === main.id && o.L === 0);
  const doors = mainGround.filter((o) => o.portal === 'street_door').sort((a, b) => len(b.edge) - len(a.edge));
  const sides = ['z0', 'z1', 'x0', 'x1'];
  const sideOf = (o) => sides.find((s) => (s[0] === 'z' ? Math.abs(o.edge[0][1] - B[s]) < 0.03 && Math.abs(o.edge[1][1] - B[s]) < 0.03
    : Math.abs(o.edge[0][0] - B[s]) < 0.03 && Math.abs(o.edge[1][0] - B[s]) < 0.03));
  const side = doors.length ? sideOf(doors[0]) ?? 'z0' : 'z0';
  const T = frameFor(B, side);
  const { A, D } = T;
  const localOps = (L) => ops.filter((o) => o.part === main.id && o.L === L).map((o) => ({ ...o, w: onWall(o.edge.map(T.L), A, D) })).filter((o) => o.w);
  const g = localOps(0);
  const carriage = g.filter((o) => o.portal === 'street_door' && o.w.wall === 'front' && len(o.edge) >= CARRIAGE_W);

  const rooms = [];
  const room = (id, level, kind, polygon, part = main.id, ceil = null) => {
    const lv = levels[level];
    const h = ceil ?? (lv.roof ? lv.height_m - ROOF_M : lv.height_m - SLAB_M);
    const r = { id, level, kind, part, polygon, ceiling: { form: lv.roof ? 'sloped' : kinds[kind].ceiling.form, height_m: round(h) }, grade: 'reconstructed', sources: [] };
    rooms.push(r);
    return r;
  };
  const portals = [];
  let pn = 0;
  const portal = (kind, a, b, edge, extra = {}) => {
    const p = { id: `p${pn++}`, kind, rooms: [a, b], edge: edge.map(([x, z]) => [round(x), round(z)]), sill_m: 0, head_m: 2.1,
      state: kind === 'window' ? 'fixed' : R.pick(['open', 'closed', 'ajar']), grade: 'reconstructed', sources: [], ...extra };
    portals.push(p);
    return p;
  };
  const along = (a0, a1, b) => [T.P([a0, b]), T.P([a1, b])];
  const across = (a, b0, b1) => [T.P([a, b0]), T.P([a, b1])];

  // Ground: the carriage room, and the stable beside it
  let coach = { a0: 0, a1: A }, stable = null;
  if (carriage.length) {
    const ca0 = Math.min(...carriage.map((o) => o.w.s[0])), ca1 = Math.max(...carriage.map((o) => o.w.s[1]));
    const right = A - ca1 >= ca0;
    const room0 = right ? A - ca1 : ca0;
    if (room0 >= 3.4) {
      const want = right ? Math.max(ca1 + 0.6, ca0 + 4.5) : Math.min(ca0 - 0.6, ca1 - 4.5);
      const c = right ? cutAt(want, ca1 + 0.3, A - 3.3, g) : cutAt(want, 3.3, ca0 - 0.3, g);
      if (c !== null) { coach = right ? { a0: 0, a1: c } : { a0: c, a1: A }; stable = right ? { a0: c, a1: A } : { a0: 0, a1: c }; }
    }
  } else if (A >= 3.4 + 3.3) {
    // no carriage door: a stable the length of the floor, its harness room at one end
    stable = { a0: 0, a1: A }; coach = null;
  } else { stable = { a0: 0, a1: A }; coach = null; }
  const ground = [];
  let coachRoom = null, passage = null;
  // the stall row's depth, its front on a line clear of the openings in the end walls it meets
  const rowDepth = (span) => {
    const ends = g.filter((o) => (o.w.wall === 'left' && span.a0 < 0.03) || (o.w.wall === 'right' && span.a1 > A - 0.03));
    for (const d of [0, 0.1, -0.1, 0.2, -0.2, 0.3, -0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]) {   // stalls 2.4 to 3.6 m deep
      const b = round(D - STALL_D - d);
      if (!ends.some((o) => b > o.w.s[0] - 0.08 && b < o.w.s[1] + 0.08)) return round(D - b);
    }
    return null;
  };
  // a row of stalls against the back wall across span, each open to the host room before it;
  // the stall nearest `near` (an a) a harness room and the next a feed room
  const stallRow = (span, sd, host, near) => {
    const sw = span.a1 - span.a0;
    const back = g.filter((o) => o.w.wall === 'back');
    const n = Math.max(1, Math.floor(sw / STALL_W));
    const cuts = [];
    let at = span.a0;
    for (let k = 1; k < n; k++) {
      const want = span.a0 + (sw * k) / n;
      const c = cutAt(want, at + 1.2, span.a1 - 1.2, back);
      if (c !== null && c - at >= 1.2) { cuts.push(c); at = c; }
    }
    const edges = [span.a0, ...cuts, span.a1];
    const nearJ = Math.abs(near - span.a0) <= Math.abs(near - span.a1) ? 0 : edges.length - 2;
    const order = Array.from({ length: edges.length - 1 }, (_, j) => j).sort((p, q) => Math.abs(p - nearJ) - Math.abs(q - nearJ));
    const kindOf = new Map();
    for (const j of order) {
      const a0 = edges[j], a1 = edges[j + 1];
      const walkedHere = back.some((o) => o.portal === 'street_door' && o.w.s[0] < a1 - 0.05 && o.w.s[1] > a0 + 0.05);
      if (walkedHere) { kindOf.set(j, 'stable'); continue; }
      const used = [...kindOf.values()];
      kindOf.set(j, !used.includes('harness_room') && edges.length - 1 >= 2 ? 'harness_room' : !used.includes('feed_room') && edges.length - 1 >= 4 ? 'feed_room' : 'stall');
    }
    for (let j = 0; j + 1 < edges.length; j++) {
      const a0 = edges[j], a1 = edges[j + 1];
      const kind = kindOf.get(j);
      const r = room(`g_${kind === 'stall' ? 'stall' : kind}${j}`, 0, kind, T.poly(a0, round(D - sd), a1, D));
      ground.push(r);
      const w = a1 - a0;
      const open = kind === 'stall' || kind === 'stable';
      const pw = open ? Math.max(0.9, Math.min(w - 0.3, 2.4)) : Math.min(0.8, w - 0.3);
      const c = (a0 + a1) / 2;
      portal(open && pw >= 0.9 ? 'open' : 'doorway', host.id, r.id, along(round(c - pw / 2), round(c + pw / 2), round(D - sd)), open ? { state: 'open' } : {});
    }
  };
  if (coach) {
    // with no stable beside it, the stalls stand across the back of the carriage room, where
    // the carriage room stays deep enough to draw a carriage in and no carriage door is behind
    let sd = null, span = coach;
    if (backStalls !== 'none' && !stable && !g.some((o) => o.w.wall === 'back' && o.portal === 'street_door' && len(o.edge) >= CARRIAGE_W)) {
      // across the whole back, or (leaving the rest for the stair) across one half of it
      if (backStalls !== 'all') {
        const mid = cutAt((coach.a0 + coach.a1) / 2, coach.a0 + 2 * STALL_W, coach.a1 - 2 * STALL_W, g.filter((o) => o.w.wall === 'back'));
        span = mid === null ? null : backStalls === 'lo' ? { a0: coach.a0, a1: mid } : { a0: mid, a1: coach.a1 };
      }
      sd = span && rowDepth(span);
      if (sd && (D - sd < 3.6 || span.a1 - span.a0 < 2 * STALL_W)) sd = null;
    }
    const cut = sd ? round(D - sd) : D;
    const poly = !sd || span === coach ? T.poly(coach.a0, 0, coach.a1, cut)
      : span.a0 === coach.a0 ? [[span.a0, 0], [coach.a1, 0], [coach.a1, D], [span.a1, D], [span.a1, cut], [span.a0, cut]].map(T.P)
        : [[coach.a0, 0], [coach.a1, 0], [coach.a1, cut], [span.a0, cut], [span.a0, D], [coach.a0, D]].map(T.P);
    coachRoom = room('g_coach', 0, 'coach_room', poly);
    ground.push(coachRoom);
    if (sd) stallRow(span, sd, coachRoom, span.a0);
  }
  if (stable) {
    const sw = stable.a1 - stable.a0;
    const sd = rowDepth(stable);
    if (sd !== null && D >= sd + 1.5 && sw >= 2 * STALL_W) {
      passage = room('g_stable', 0, 'stable', T.poly(stable.a0, 0, stable.a1, round(D - sd)));
      ground.push(passage);
      stallRow(stable, sd, passage, coach ? (coach.a1 <= stable.a0 + 1e-6 ? stable.a0 : stable.a1) : stable.a0);
    } else {
      passage = room('g_stable', 0, 'stable', T.poly(stable.a0, 0, stable.a1, D));
      ground.push(passage);
    }
    if (coachRoom) {
      const a = coach.a1 <= stable.a0 + 1e-6 ? stable.a0 : stable.a1;
      const pd = bbox(passage.polygon.map(T.L));
      const c = round(Math.min(pd.z1 - 0.75, 1.0));
      portal('doorway', coachRoom.id, passage.id, across(a, round(c - 0.5), round(c + 0.5)));
    }
  }

  // door zones: the space inside every walked door, and the carriage's way in, kept clear
  const zones = (L) => {
    const zs = [];
    for (const o of localOps(L).filter((x) => x.portal === 'street_door')) {
      const deep = len(o.edge) >= CARRIAGE_W ? 3.0 : 1.0;
      const [s0, s1] = o.w.s;
      zs.push(o.w.wall === 'front' ? [s0 - 0.2, 0, s1 + 0.2, deep] : o.w.wall === 'back' ? [s0 - 0.2, D - deep, s1 + 0.2, D]
        : o.w.wall === 'left' ? [0, s0 - 0.2, deep, s1 + 0.2] : [A - deep, s0 - 0.2, A, s1 + 0.2]);
    }
    for (const p of portals) {
      if (!PORTAL_WALK.has(p.kind) || p.rooms.includes('outside')) continue;
      const rs = p.rooms.map((id) => rooms.find((r) => r.id === id));
      if (rs.some((r) => r.level !== L)) continue;
      const [q0, q1] = p.edge.map(T.L);
      zs.push([Math.min(q0[0], q1[0]) - 1.0, Math.min(q0[1], q1[1]) - 1.0, Math.max(q0[0], q1[0]) + 1.0, Math.max(q0[1], q1[1]) + 1.0]);
    }
    return zs;
  };
  const hitsZone = (f, zs) => zs.some(([a0, b0, a1, b1]) => f.a0 < a1 - 1e-6 && f.a1 > a0 + 1e-6 && f.b0 < b1 - 1e-6 && f.b1 > b0 + 1e-6);

  // the zone of the upper floors (the knee wall under a roof)
  const upperBox = (L) => {
    if (!LV[L].roof || !inset) return { a0: 0, b0: 0, a1: A, b1: D };
    const r = main.roof;
    const inX = r.form === 'gable' ? (r.along === 'z' ? inset : 0) : inset;
    const inZ = r.form === 'gable' ? (r.along === 'z' ? 0 : inset) : inset;
    const q = [T.L([B.x0 + inX, B.z0 + inZ]), T.L([B.x1 - inX, B.z1 - inZ])];
    return { a0: round(Math.min(q[0][0], q[1][0])), b0: round(Math.min(q[0][1], q[1][1])), a1: round(Math.max(q[0][0], q[1][0])), b1: round(Math.max(q[0][1], q[1][1])) };
  };

  // Stairs: a straight flight to each storey above, against a wall of the carriage room (or
  // the stable), clear of every door's space, under 2 m of clear where it arrives
  const flights = [];
  for (let L = 0; L + 1 < LV.length; L++) {
    const rise = LV[L + 1].floor_m - LV[L].floor_m;
    const host = L === 0 ? [coachRoom, passage].filter(Boolean) : [{ id: `u${L}` }];
    const ub = upperBox(L + 1);
    const lb = L === 0 ? null : upperBox(L);
    let placed = null;
    for (const h of host) {
      const hb = L === 0 ? bbox(h.polygon.map(T.L)) : { x0: lb.a0, z0: lb.b0, x1: lb.a1, z1: lb.b1 };
      const box = { a0: Math.max(hb.x0, ub.a0), b0: Math.max(hb.z0, ub.b0), a1: Math.min(hb.x1, ub.a1), b1: Math.min(hb.z1, ub.b1) };
      const zs = zones(L);
      const cands = [];
      for (const dir of ['a', 'b']) {
        const span = dir === 'a' ? box.a1 - box.a0 : box.b1 - box.b0;
        const f = flightFor(rise, span - 2 * EDGE);
        if (!f) continue;
        const walls = dir === 'a' ? [[box.b0, box.b0 + FLIGHT_W], [box.b1 - FLIGHT_W, box.b1]] : [[box.a0, box.a0 + FLIGHT_W], [box.a1 - FLIGHT_W, box.a1]];
        for (const [w0, w1] of walls) {
          const lo = (dir === 'a' ? box.a0 : box.b0) + EDGE, hi = (dir === 'a' ? box.a1 : box.b1) - EDGE - f.run_m;
          for (let s = lo; s <= hi + 1e-6; s += 0.25) {
            const fl = dir === 'a' ? { a0: s, a1: s + f.run_m, b0: w0, b1: w1 } : { a0: w0, a1: w1, b0: s, b1: s + f.run_m };
            cands.push({ ...fl, f });
          }
        }
      }
      const inHost = (c) => L > 0 || contains(h.polygon, rect(c.a0, c.b0, c.a1, c.b1).map(T.P));
      const ok = cands.filter((c) => inHost(c) && !hitsZone(c, zs) && !flights.some((q) => q.L === L - 1 && overlap(rect(c.a0, c.b0, c.a1, c.b1), rect(q.a0, q.b0, q.a1, q.b1))));
      // under a roof, 2 m of clear over the flight's walking line, foot to head
      const clearOver = (c) => !LV[L + 1].roof || (c.a1 - c.a0 > c.b1 - c.b0
        ? [[c.a0, (c.b0 + c.b1) / 2], [c.a1, (c.b0 + c.b1) / 2]] : [[(c.a0 + c.a1) / 2, c.b0], [(c.a0 + c.a1) / 2, c.b1]]).every((q) => clearAt(main, T.P(q)) - LV[L + 1].floor_m - ROOF_M >= 2.0);
      const good = ok.filter(clearOver);
      if (good.length) { placed = { ...good[Math.floor(R.next() * good.length)], host: h.id, L }; break; }
    }
    if (!placed) return { reason: `no flight to storey ${L + 1} fits clear of the doors` };
    flights.push(placed);
  }

  // Above: a coachman's room at the end away from the stair, and the hay loft
  for (let L = 1; L < LV.length; L++) {
    const ub = upperBox(L);
    if (ub.a1 - ub.a0 < 2 || ub.b1 - ub.b0 < 1.5) return { reason: `the floor under the roof on storey ${L} is too narrow` };
    const lo = localOps(L);
    const mine = flights.filter((f) => f.L === L || f.L + 1 === L);
    let quarters = null;
    if (L === 1) {
      // at an end clear of the stair and of the hatch, cut off between windows
      const hatch = lo.filter((o) => o.portal === 'hoist_door' || o.portal === 'street_door');
      const fa0 = Math.min(...mine.map((f) => f.a0), ub.a1), fa1 = Math.max(...mine.map((f) => f.a1), ub.a0);
      const ends = ub.a1 - fa1 >= fa0 - ub.a0 ? ['a1', 'a0', 'b1', 'b0'] : ['a0', 'a1', 'b1', 'b0'];
      for (const end of ends) {
        for (const deep of [4.2, 3.6, 3.0, 2.5]) {
          const ax = end[0];
          const want = { a1: ub.a1 - deep, a0: ub.a0 + deep, b1: ub.b1 - deep, b0: ub.b0 + deep }[end];
          const c = ax === 'a' ? cutAt(want, ub.a0 + 2.4, ub.a1 - 2.4, lo, 'a') : cutAt(want, ub.b0 + 2.4, ub.b1 - 2.4, lo, 'b');
          if (c === null) continue;
          const q = { ...ub, [end === 'a1' ? 'a0' : end === 'a0' ? 'a1' : end === 'b1' ? 'b0' : 'b1']: c };
          if (Math.min(q.a1 - q.a0, q.b1 - q.b0) < 2.4 || (q.a1 - q.a0) * (q.b1 - q.b0) < 8) continue;
          if (mine.some((f) => overlap(rect(f.a0, f.b0, f.a1, f.b1), rect(q.a0, q.b0, q.a1, q.b1)))) continue;
          const onQ = (o) => (o.w.wall === 'front' || o.w.wall === 'back' ? o.w.s[0] < q.a1 && o.w.s[1] > q.a0 && (o.w.wall === 'front' ? q.b0 <= 0.03 : q.b1 >= D - 0.03)
            : o.w.s[0] < q.b1 && o.w.s[1] > q.b0 && (o.w.wall === 'left' ? q.a0 <= 0.03 : q.a1 >= A - 0.03));
          if (hatch.some(onQ)) continue;
          quarters = { q, ax, c, end };
          break;
        }
        if (quarters) break;
      }
    }
    const lr = !quarters ? ub : { ...ub, [{ a1: 'a1', a0: 'a0', b1: 'b1', b0: 'b0' }[quarters.end]]: quarters.c };
    const loft = room(`l${L}_loft`, L, 'hay_loft', T.poly(lr.a0, lr.b0, lr.a1, lr.b1));
    if (quarters) {
      const { q, ax, c } = quarters;
      const qr = room(`l${L}_quarters`, L, 'coachmans_quarters', T.poly(q.a0, q.b0, q.a1, q.b1));
      const m = ax === 'a' ? round((q.b0 + q.b1) / 2) : round((q.a0 + q.a1) / 2);
      portal('doorway', loft.id, qr.id, ax === 'a' ? across(c, round(m - 0.4), round(m + 0.4)) : along(round(m - 0.4), round(m + 0.4), c));
    }
  }

  // Other parts: a room on each storey of it that is level with the main body's
  const partRooms = [];
  for (const p of shell.parts) {
    if (p === main) continue;
    for (const L of partLv.get(p.id)) {
      const poly = p.outline.map(([x, z]) => [round(x), round(z)]);
      const a = area(poly);
      const hasCarriage = ops.some((o) => o.part === p.id && o.L === L && o.portal === 'street_door' && len(o.edge) >= CARRIAGE_W);
      const kind = L > 0 ? (a >= 8 && !rooms.some((r) => r.kind === 'coachmans_quarters') ? 'coachmans_quarters' : 'hay_loft')
        : hasCarriage ? 'coach_room' : a < 6 ? 'feed_room' : a < 14 ? 'harness_room' : 'stable';
      const r = room(`${p.id}_${L}`, L, kind, poly, p.id, p._ceil.get(L));
      partRooms.push(r);
    }
  }
  // each part room through its shared wall with a room already reached
  const reached = new Set(rooms.filter((r) => !partRooms.includes(r)).map((r) => r.id));
  let progress = true;
  while (progress) {
    progress = false;
    for (const pr of partRooms) {
      if (reached.has(pr.id)) continue;
      let done = false;
      for (const host of rooms.filter((r) => r.level === pr.level && reached.has(r.id))) {
        const e = sharedDoor(pr.polygon, host.polygon, ops.filter((o) => o.L === pr.level));
        if (!e) continue;
        portal('doorway', host.id, pr.id, e);
        done = true;
        break;
      }
      if (done) { reached.add(pr.id); progress = true; }
    }
  }
  const dropped = new Set(partRooms.filter((r) => !reached.has(r.id) && !ops.some((o) => o.part === r.part && o.L === r.level && o.portal === 'street_door')).map((r) => r.id));
  const kept = rooms.filter((r) => !dropped.has(r.id));

  // The outside, answered
  const answered = [];
  for (const o of ops) {
    const r = kept.find((q) => q.level === o.L && q.part === o.part && segmentOnEdge(o.edge, q.polygon, 0.02));
    if (!r) {
      if (o.part !== main.id) { unanswered.push({ opening: o.i, why: `on a storey of ${o.part} no room stands in` }); continue; }
      if (LV[o.L].roof) { unanswered.push({ opening: o.i, why: 'under the knee wall of the room under the roof' }); continue; }
      return { reason: `no room on level ${o.L} stands behind opening ${o.i} (${o.component})` };
    }
    const f = LV[o.L].floor_m;
    const extra = { sill_m: round(o.sill_m - f), head_m: round(o.head_m - f), state: o.portal === 'window' ? 'fixed' : 'closed', exterior: { side: `${o.part}|${o.wall}`, floor: o.L, bay: String(o.i) } };
    if (o.portal === 'street_door' && extra.sill_m < 0) extra.sill_m = 0;
    portal(o.portal, r.id, 'outside', o.edge, extra);
    answered.push({ side: `${o.part}|${o.wall}`, floor: o.L, bay: String(o.i), kind: o.component, portal: o.portal, edge: o.edge });
  }
  if (!portals.some((p) => p.kind === 'street_door')) return { reason: 'no door the outside draws can be walked through', fatal: true };

  const roomAt = (L, f) => {
    const poly = rect(f.a0, f.b0, f.a1, f.b1).map(T.P);
    return kept.find((r) => r.level === L && r.part === main.id && contains(r.polygon, poly));
  };
  const stairs = [];
  for (const [i, f] of flights.entries()) {
    const a = roomAt(f.L, f), b = roomAt(f.L + 1, f);
    if (!a || !b) return { reason: `flight ${i} does not stand inside a room at its foot and its head` };
    stairs.push({ id: `s${i}`, from: { level: f.L, room: a.id }, to: { level: f.L + 1, room: b.id },
      polygon: rect(f.a0, f.b0, f.a1, f.b1).map(T.P).map(([x, z]) => [round(x), round(z)]),
      width_m: round(Math.min(f.a1 - f.a0, f.b1 - f.b0)), risers: f.f.risers, tread_m: f.f.tread_m, grade: 'reconstructed', sources: [] });
  }

  const lamps = [];
  for (const r of kept) {
    const recipe = (kinds[r.kind].lamps ?? [])[0];
    if (!recipe) continue;
    const count = Math.max(1, Math.round(area(r.polygon) * recipe.per_m2));
    const [cx, cz] = interiorPoint(r.polygon);
    const y = /drop|pendant/.test(recipe.kind) ? r.ceiling.height_m - 0.6 : 1.8;
    for (let i = 0; i < count; i++) lamps.push({ id: `${r.id}_${recipe.kind}${i + 1}`, room: r.id, kind: recipe.kind, at: [round(cx), round(LV[r.level].floor_m + y), round(cz)], tags: recipe.tags });
  }
  for (const p of shell.parts) delete p._ceil;
  if (dropped.size) unanswered.push(...[...dropped].map((id) => ({ room: id, why: 'no door reaches it' })));
  const roofLights = shell.not_answered?.roof_lights ?? 0;
  return {
    plan: {
      schema: SCHEMA, building: shell.id, year, kit: shell.archetype, library: library.id, generator: GENERATOR,
      kind: 'carriage_house', seed, under_roof: LV.some((l) => l.roof) ? 'loft under the roof' : null,
      footprint: { width_m: shell.width_m, depth_m: shell.depth_m, eave_m: main.top_m, parts: shell.parts.map((p) => ({ id: p.id, polygon: p.outline, levels: partLv.get(p.id) })) },
      grade: 'reconstructed', liberty: 'L-interiors-generated-4055', sources: [],
      levels, rooms: kept, portals, stairs, slots: [], lamps, fittings: [],
      unfloored, unanswered: { count: unanswered.length + roofLights + (shell.basement ? 1 : 0), roof_lights: roofLights,
        basement: shell.basement ? `${shell.basement.why}: ${shell.basement.depth_m} m under it, too low to stand in, not floored` : null, openings: unanswered },
    },
    openings: answered,
  };
}

const PORTAL_WALK = new Set(['doorway', 'archway', 'sliding_doors', 'open', 'street_door']);

/** A doorway in the wall two rooms share, clear of the openings on it, or null. */
function sharedDoor(a, b, ops) {
  for (let i = 0; i < a.length; i++) {
    const p = a[i], q = a[(i + 1) % a.length];
    for (let j = 0; j < b.length; j++) {
      const r = b[j], s = b[(j + 1) % b.length];
      const vert = Math.abs(p[0] - q[0]) < 1e-6 && Math.abs(r[0] - s[0]) < 1e-6 && Math.abs(p[0] - r[0]) < 1e-3;
      const horiz = Math.abs(p[1] - q[1]) < 1e-6 && Math.abs(r[1] - s[1]) < 1e-6 && Math.abs(p[1] - r[1]) < 1e-3;
      if (!vert && !horiz) continue;
      const k = vert ? 1 : 0;
      const lo = Math.max(Math.min(p[k], q[k]), Math.min(r[k], s[k])), hi = Math.min(Math.max(p[k], q[k]), Math.max(r[k], s[k]));
      if (hi - lo < 0.8) continue;
      const w = Math.min(DOOR_W, hi - lo - 0.1);
      for (let t = 0; t <= 40; t++) {
        for (const sg of t ? [1, -1] : [1]) {
          const c = (lo + hi) / 2 + sg * t * 0.1;
          if (c - w / 2 < lo + 0.05 || c + w / 2 > hi - 0.05) continue;
          const e = vert ? [[p[0], round(c - w / 2)], [p[0], round(c + w / 2)]] : [[round(c - w / 2), p[1]], [round(c + w / 2), p[1]]];
          const busy = ops.some((o) => segmentOnEdge(o.edge, [e[0], e[1], e[0]], 0.01) || (vert ? Math.abs(o.edge[0][0] - p[0]) < 0.02 && Math.abs(o.edge[1][0] - p[0]) < 0.02
            && Math.min(o.edge[0][1], o.edge[1][1]) < e[1][1] && Math.max(o.edge[0][1], o.edge[1][1]) > e[0][1]
            : Math.abs(o.edge[0][1] - p[1]) < 0.02 && Math.abs(o.edge[1][1] - p[1]) < 0.02 && Math.min(o.edge[0][0], o.edge[1][0]) < e[1][0] && Math.max(o.edge[0][0], o.edge[1][0]) > e[0][0]));
          if (!busy) return e;
        }
      }
    }
  }
  return null;
}

/**
 * The plan of one 1904 carriage house, checked against the contract. Draws again from the
 * next seed (id:1, id:2, …) when a plan fails. Returns { ok, plan, attempts, errors }.
 */
export function generateCoachPlan(shell, library, { year = library.year, tries = 10, sourceIds } = {}) {
  let errors = [];
  for (let k = 0; k < tries; k++) {
    const seed = hashSeed(k === 0 ? shell.id : `${shell.id}:${k}`);
    // later draws stand stalls across one half of the carriage room's back, then neither, to
    // leave a wall for the stair
    const backStalls = k < 4 ? 'all' : k < 6 ? 'lo' : k < 8 ? 'hi' : 'none';
    const out = layout(JSON.parse(JSON.stringify(shell)), library, year, seed, { backStalls });
    if (!out.plan) { errors = [out.reason]; if (out.fatal) return { ok: false, plan: null, attempts: k + 1, errors }; continue; }
    const v = validatePlan(out.plan, { openings: out.openings, sourceIds });
    if (v.ok) return { ok: true, plan: out.plan, attempts: k + 1, errors: [] };
    errors = v.errors;
  }
  return { ok: false, plan: null, attempts: tries, errors };
}
