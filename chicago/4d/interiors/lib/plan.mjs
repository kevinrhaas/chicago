// The interior plan contract (docs/INTERIORS.md), checked. validatePlan returns every
// fault it finds, each a sentence naming the element, so a generator's reseed log and a
// reviewer read the same words. Pure: no file access, no dependencies.

import {
  area, isSimple, overlap, segmentOnEdge, contains, length, onSegment, insideOrOn, strictlyInside,
} from './geometry.mjs';
import { validateParts } from './parts.mjs';
import { lowestCeiling, FALLS } from './shapes.mjs';

export const SCHEMA = 'interior-plan/1';
export const GRADES = ['attested', 'inferred', 'reconstructed'];
export const PORTALS = {
  // kind: { walk: a visitor passes through it, see: rooms see each other through it,
  //         outside: it may open to the street, min_w: narrowest clear width (m) }
  doorway: { walk: true, see: true, min_w: 0.7 },
  archway: { walk: true, see: true, min_w: 0.9 },
  sliding_doors: { walk: true, see: true, min_w: 1.2 },
  open: { walk: true, see: true, min_w: 0.9 },            // two cells of one room, no wall
  street_door: { walk: true, see: true, outside: true, min_w: 0.58 },  // drawn as narrow as 0.59 m on a narrow house front
  hoist_door: { walk: false, see: true, outside: true, min_w: 0.25 },  // not walked: answers what the outside draws
  window: { walk: false, see: true, outside: true, min_w: 0.25 },     // answers what the outside draws, down to 0.27 m on a narrow shed
  blind: { walk: false, see: false, outside: true, min_w: 0 },     // a party-wall bay
  stair_well: { walk: false, see: true, min_w: 0.7 },
  void: { walk: false, see: true, min_w: 0.5 },            // a double-height opening
};
export const CEILINGS = ['flat', 'coved', 'sloped', 'mansard', 'vaulted', 'open_joists', 'void'];
const MIN_ROOM_M2 = 1.2;
const SLAB_M = 0.3;           // floor-to-floor minus clear height
const RISER = [0.14, 0.22];   // m
const TREAD = [0.22, 0.34];   // m
const HEADROOM_M = 2.0;
const ROOF_M = 0.15;          // a roof level: the ridge's outer height minus its clear height
export const ROOFS = ['gable', 'hip', 'mansard'];

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isPt = (p) => Array.isArray(p) && p.length === 2 && isNum(p[0]) && isNum(p[1]);

function gradeFaults(el, label, errors, sourceIds) {
  if (!GRADES.includes(el.grade)) errors.push(`${label}: grade "${el.grade}" is not one of ${GRADES.join(', ')}`);
  if (!Array.isArray(el.sources)) { errors.push(`${label}: sources must be a list (empty for reconstructed)`); return; }
  if (el.grade && el.grade !== 'reconstructed' && el.sources.length === 0) {
    errors.push(`${label}: graded ${el.grade} but names no source`);
  }
  if (sourceIds) for (const s of el.sources) if (!sourceIds.has(s)) errors.push(`${label}: source "${s}" does not resolve in data/sources/`);
}

/**
 * opts.openings  the building's exterior openings (lib/exterior.mjs); when given, every one
 *                must be answered by a portal carrying its {side, floor, bay}.
 * opts.sourceIds a Set of source ids; when given, every cited source must resolve.
 */
export function validatePlan(plan, opts = {}) {
  const errors = [];
  const E = (m) => errors.push(m);
  if (!plan || typeof plan !== 'object') return { ok: false, errors: ['plan is not an object'] };
  // a building of several parts (T-4108) is checked part by part, and across its parts
  if (Array.isArray(plan.parts)) return validateParts(plan, opts);
  if (plan.schema !== SCHEMA) E(`schema must be "${SCHEMA}"`);
  if (!Number.isInteger(plan.year)) E('year must be an integer scene year');
  for (const k of ['building', 'kit', 'library']) if (typeof plan[k] !== 'string' || !plan[k]) E(`${k} must be a non-empty string`);
  const fp = plan.footprint ?? {};
  const w = fp.width_m, d = fp.depth_m;
  if (!(isNum(w) && w > 0 && isNum(d) && d > 0)) E('footprint needs positive width_m and depth_m');
  gradeFaults(plan, 'plan', errors, opts.sourceIds);

  // Levels
  const levels = Array.isArray(plan.levels) ? plan.levels : [];
  if (!levels.length) E('levels must list at least one storey');
  levels.forEach((lv, i) => {
    if (lv.index !== i) E(`level ${i}: index must be ${i} (levels are listed ground first, contiguous)`);
    // A level under the roof (T-4082) is as high as the roof rises over it, and has no slab
    // above it, only the roof's own thickness; it is the top level.
    if (lv.roof !== undefined) {
      if (!ROOFS.includes(lv.roof)) E(`level ${i}: roof must be one of ${ROOFS.join(', ')}`);
      if (i !== levels.length - 1) E(`level ${i}: a level under the roof must be the top level`);
      if (!isNum(lv.floor_m) || !isNum(lv.height_m) || lv.height_m < 2.1 + ROOF_M) E(`level ${i}: floor_m and a height_m of at least ${2.1 + ROOF_M} m under the ridge are required`);
    } else if (!isNum(lv.floor_m) || !isNum(lv.height_m) || lv.height_m < 2.2 + SLAB_M) E(`level ${i}: floor_m and a height_m of at least ${2.2 + SLAB_M} m are required`);
    if (i > 0 && isNum(lv.floor_m) && Math.abs(lv.floor_m - (levels[i - 1].floor_m + levels[i - 1].height_m)) > 0.02) {
      E(`level ${i}: floor_m ${lv.floor_m} does not sit on level ${i - 1} (${(levels[i - 1].floor_m + levels[i - 1].height_m).toFixed(3)})`);
    }
  });

  // Rooms
  const rooms = new Map();
  const shell = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
  // T-4100: a building of several parts (a main body and its wings) gives footprint.parts,
  // a list of { id, polygon, levels? }; a room stands inside a part that stands on its level
  // (every level when `levels` is not given), and an outside opening on the wall of such a
  // part that no other part on that level stands against. Without parts, the footprint is W x D.
  const parts = Array.isArray(fp.parts) && fp.parts.length ? fp.parts.filter((q) => Array.isArray(q?.polygon) && q.polygon.every(isPt)) : null;
  if (parts && parts.length !== fp.parts.length) E('footprint.parts: every part needs a polygon of [x, z] points');
  const at = (level) => parts.filter((q) => !Array.isArray(q.levels) || q.levels.includes(level));
  const inFootprint = (poly, level) => (parts ? at(level).some((q) => poly.every((pt) => insideOrOn(pt, q.polygon, 0.01))) : poly.every((pt) => insideOrOn(pt, shell, 0.01)));
  const onOuterWall = (e, level) => {
    if (!parts) return segmentOnEdge(e, shell, 0.01);
    const ps = at(level);
    if (!ps.some((q) => segmentOnEdge(e, q.polygon, 0.01))) return false;
    const L = length(e) || 1, m = [(e[0][0] + e[1][0]) / 2, (e[0][1] + e[1][1]) / 2];
    const nx = -(e[1][1] - e[0][1]) / L * 0.02, nz = (e[1][0] - e[0][0]) / L * 0.02;
    const inside = (pt) => ps.some((q) => strictlyInside(pt, q.polygon, 1e-4));
    return inside([m[0] + nx, m[1] + nz]) !== inside([m[0] - nx, m[1] - nz]);
  };
  for (const r of plan.rooms ?? []) {
    const L = `room ${r.id ?? '(no id)'}`;
    if (typeof r.id !== 'string' || !r.id) { E('a room has no id'); continue; }
    if (rooms.has(r.id) || r.id === 'outside') { E(`${L}: id is not unique`); continue; }
    rooms.set(r.id, r);
    if (!levels[r.level]) E(`${L}: level ${r.level} does not exist`);
    if (typeof r.kind !== 'string' || !r.kind) E(`${L}: kind is required`);
    if (!Array.isArray(r.polygon) || !r.polygon.every(isPt)) { E(`${L}: polygon must be a list of [x, z] points`); r._bad = true; continue; }
    if (!isSimple(r.polygon)) { E(`${L}: polygon is not simple (it crosses itself or has a zero-length edge)`); r._bad = true; continue; }
    if (area(r.polygon) < MIN_ROOM_M2) E(`${L}: ${area(r.polygon).toFixed(2)} m² is under ${MIN_ROOM_M2} m²`);
    if (isNum(w) && isNum(d) && !inFootprint(r.polygon, r.level)) E(`${L}: polygon leaves the footprint`);
    const c = r.ceiling ?? {};
    if (!CEILINGS.includes(c.form)) E(`${L}: ceiling.form must be one of ${CEILINGS.join(', ')}`);
    const lv = levels[r.level];
    const over = c.form === 'void' ? 0 : lv?.roof !== undefined ? ROOF_M : SLAB_M;
    // T-4100: a room whose floor stands `sunk_m` below its level's (a vestibule at the head of
    // a stoop that stops short of the principal floor) is as much taller, and climbs to the
    // level's floor by its own `steps` (checked below with the portals they meet).
    const sunk = r.sunk_m ?? 0;
    if (r.sunk_m !== undefined && (!isNum(sunk) || sunk <= 0 || sunk > 2.0)) E(`${L}: sunk_m must be over 0 and at most 2 m`);
    // A stage platform runs front to back. Both flights must fit between
    // the centred boards and the side walls, leaving headroom on the deck.
    if (r.platform !== undefined) {
      const { half_width_m: half, height_m: h, tread_m: t, risers: n } = r.platform ?? {};
      const xs = new Set(r.polygon.map(p => p[0])), zs = new Set(r.polygon.map(p => p[1]));
      if (r.kind !== 'stage' || sunk || xs.size !== 2 || zs.size !== 2 || r.polygon.length !== 4 ||
          ![half, h, t].every(isNum) || half <= 0 || !Number.isInteger(n) || n < 2 ||
          t < TREAD[0] || t > TREAD[1] || h / n < RISER[0] || h / n > RISER[1] ||
          half + (n - 1) * t > Math.min(-Math.min(...xs), Math.max(...xs)) || c.height_m - h < 2.1) {
        E(`${L}: platform needs a rectangular stage, two flights that fit and standing height`);
      }
    }
    // T-4080: a double-height room rises through `spans_levels` storeys above its own
    const spans = r.spans_levels ?? 0;
    if (r.spans_levels !== undefined && (!Number.isInteger(spans) || spans < 1 || !levels[r.level + spans] || levels[r.level + spans].roof !== undefined)) {
      E(`${L}: spans_levels must be a whole number of storeys, at least 1, that stand over it below the roof`);
    }
    let through = 0;
    for (let k = 1; k <= spans; k++) through += levels[r.level + k]?.height_m ?? 0;
    if (lv && (!isNum(c.height_m) || c.height_m < 2.1 || c.height_m > lv.height_m - over + (isNum(sunk) ? sunk : 0) + through + 0.01)) {
      E(`${L}: ceiling.height_m ${c.height_m} must be at least 2.1 m and fit inside its storey`);
    }
    // T-4080: a coved or mansard ceiling comes down cove_m at the walls, a sloped one falls to
    // low_m; on a storey only (under the roof the roof is the ceiling), and never too low to stand
    if (c.cove_m !== undefined || c.cove_run_m !== undefined || c.low_m !== undefined || c.fall !== undefined) {
      if (lv?.roof !== undefined) E(`${L}: a ceiling under the roof takes the roof's own shape, not cove_m or low_m`);
      if (c.cove_m !== undefined && (!['coved', 'mansard'].includes(c.form) || !isNum(c.cove_m) || c.cove_m <= 0)) E(`${L}: ceiling.cove_m must be over 0, on a coved or mansard ceiling`);
      if (c.cove_run_m !== undefined && (c.cove_m === undefined || !isNum(c.cove_run_m) || c.cove_run_m <= 0)) E(`${L}: ceiling.cove_run_m must be over 0, with a cove_m`);
      if ((c.low_m !== undefined || c.fall !== undefined) && (c.form !== 'sloped' || !isNum(c.low_m) || !FALLS.includes(c.fall) || c.low_m > c.height_m)) {
        E(`${L}: a sloped ceiling needs low_m, no higher than height_m, and a fall of ${FALLS.join(', ')}`);
      }
      const low = lowestCeiling(r);
      if (isNum(low) && low < 2.1 - 1e-6) E(`${L}: its ceiling comes down to ${low.toFixed(2)} m, under 2.1 m`);
    }
    gradeFaults(r, L, errors, opts.sourceIds);
  }
  const byLevel = new Map();
  for (const r of rooms.values()) if (!r._bad) (byLevel.get(r.level) ?? byLevel.set(r.level, []).get(r.level)).push(r);
  for (const [lvl, rs] of byLevel) {
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      if (overlap(rs[i].polygon, rs[j].polygon)) E(`rooms ${rs[i].id} and ${rs[j].id} overlap on level ${lvl}`);
    }
  }
  // T-4080: no floor stands inside a double-height room's storeys
  for (const t of rooms.values()) {
    if (t._bad || !Number.isInteger(t.spans_levels) || t.spans_levels < 1) continue;
    for (let k = 1; k <= t.spans_levels; k++) for (const o of byLevel.get(t.level + k) ?? []) {
      if (overlap(t.polygon, o.polygon)) E(`room ${o.id} on level ${t.level + k} stands inside the double-height room ${t.id}`);
    }
  }
  const spansTo = (r, level) => r.level === level || (Number.isInteger(r.spans_levels) && level > r.level && level <= r.level + r.spans_levels);

  // Sunk rooms (T-4100): steps within the room climbing sunk_m to the level's floor, and no
  // room of the level below standing under its floor
  const floorOf = (r) => (levels[r.level]?.floor_m ?? 0) - (isNum(r.sunk_m) ? r.sunk_m : 0);
  for (const r of rooms.values()) {
    if (r._bad || !isNum(r.sunk_m) || r.sunk_m <= 0) continue;
    const L = `room ${r.id}`;
    const st = r.steps;
    if (st) {
      if (!Array.isArray(st.polygon) || !st.polygon.every(isPt) || !isSimple(st.polygon)) E(`${L}: steps.polygon must be a simple outline`);
      else {
        if (!contains(r.polygon, st.polygon)) E(`${L}: its steps leave the room`);
        if (!Number.isInteger(st.risers) || st.risers < 2) E(`${L}: steps.risers must be a whole number of at least 2`);
        else {
          const rr = r.sunk_m / st.risers;
          if (rr < RISER[0] || rr > RISER[1]) E(`${L}: a ${rr.toFixed(3)} m riser on its steps is outside ${RISER[0]}-${RISER[1]} m`);
          if (!isNum(st.tread_m) || st.tread_m < TREAD[0] || st.tread_m > TREAD[1]) E(`${L}: steps.tread_m must be ${TREAD[0]}-${TREAD[1]} m`);
          else {
            const xs = st.polygon.map((q) => q[0]), zs = st.polygon.map((q) => q[1]);
            const long = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
            if ((st.risers - 1) * st.tread_m > long + 0.05) E(`${L}: its steps' ${((st.risers - 1) * st.tread_m).toFixed(2)} m run does not fit their outline`);
          }
        }
        if (!isNum(st.width_m) || st.width_m < 0.75) E(`${L}: steps.width_m must be at least 0.75 m`);
      }
    }
    for (const b of byLevel.get(r.level - 1) ?? []) {
      if (!overlap(r.polygon, b.polygon)) continue;
      if (floorOf(b) + (b.ceiling?.height_m ?? 0) + SLAB_M > floorOf(r) + 0.01) E(`room ${b.id} stands under the sunk floor of room ${r.id}`);
    }
  }

  // Portals
  const portals = new Map();
  const adj = new Map([...rooms.keys(), 'outside'].map((k) => [k, new Set()]));
  for (const p of plan.portals ?? []) {
    const L = `portal ${p.id ?? '(no id)'}`;
    if (typeof p.id !== 'string' || portals.has(p.id)) { E(`${L}: id missing or not unique`); continue; }
    portals.set(p.id, p);
    const spec = PORTALS[p.kind];
    if (!spec) { E(`${L}: kind "${p.kind}" is not one of ${Object.keys(PORTALS).join(', ')}`); continue; }
    if (!Array.isArray(p.rooms) || p.rooms.length !== 2) { E(`${L}: rooms must name exactly two sides`); continue; }
    if (!Array.isArray(p.edge) || p.edge.length !== 2 || !p.edge.every(isPt)) { E(`${L}: edge must be two [x, z] points`); continue; }
    if (length(p.edge) + 1e-6 < spec.min_w) E(`${L}: ${length(p.edge).toFixed(2)} m is narrower than a ${p.kind}'s ${spec.min_w} m`);
    const sides = p.rooms.map((id) => (id === 'outside' ? 'outside' : rooms.get(id)));
    if (sides.some((s) => !s)) { E(`${L}: names a room that does not exist (${p.rooms.join(', ')})`); continue; }
    const outside = p.rooms.includes('outside');
    if (outside && !spec.outside) E(`${L}: a ${p.kind} may not open to the outside`);
    if (!outside && spec.outside && p.kind !== 'window') E(`${L}: a ${p.kind} must open to the outside`);
    const inner = sides.filter((s) => s !== 'outside');
    if (inner.length === 2 && inner[0].level !== inner[1].level && p.kind !== 'stair_well' && p.kind !== 'void') {
      E(`${L}: joins rooms on different levels; only a stair_well or a void may`);
    }
    for (const r of inner) if (!r._bad && !segmentOnEdge(p.edge, r.polygon, 0.01) && p.kind !== 'stair_well' && p.kind !== 'void') {
      E(`${L}: edge does not lie along a wall of room ${r.id}`);
    }
    // T-4080: a void into a double-height room from a room on a storey it rises through (a
    // gallery) is an opening in the wall they share
    const tall = p.kind === 'void' && inner.length === 2 && inner.every((r) => !r._bad) && inner[0].level !== inner[1].level
      && (spansTo(inner[0], inner[1].level) || spansTo(inner[1], inner[0].level));
    if (tall) for (const r of inner) if (!segmentOnEdge(p.edge, r.polygon, 0.01)) E(`${L}: edge does not lie along a wall of room ${r.id}`);
    if (outside && isNum(w) && !onOuterWall(p.edge, inner[0]?.level)) E(`${L}: an outside opening must lie on the outer wall`);
    if (p.kind !== 'blind') {
      // sill and head are over the higher floor of the rooms joined (a door out, its room's)
      if (!isNum(p.sill_m) || !isNum(p.head_m) || p.head_m <= p.sill_m) E(`${L}: sill_m and head_m are required, head above sill`);
      else if (spec.walk && (p.sill_m > 0.25 || p.head_m < 1.9)) E(`${L}: a ${p.kind} needs a sill no higher than 0.25 m and a head of at least 1.9 m`);
    }
    // a walked portal between floors at different heights is met by the lower room's steps
    if (spec.walk && inner.length === 2 && inner.every((r) => !r._bad) && Math.abs(floorOf(inner[0]) - floorOf(inner[1])) > 0.01) {
      const low = floorOf(inner[0]) < floorOf(inner[1]) ? inner[0] : inner[1];
      const hi = low === inner[0] ? inner[1] : inner[0];
      if (!low.steps || !Array.isArray(low.steps.polygon) || Math.abs(floorOf(low) + low.sunk_m - floorOf(hi)) > 0.01 || !segmentOnEdge(p.edge, low.steps.polygon, 0.02)) {
        E(`${L}: joins floors ${floorOf(low).toFixed(2)} and ${floorOf(hi).toFixed(2)} m with no steps in room ${low.id} arriving at it`);
      }
    }
    if (!['open', 'closed', 'ajar', 'fixed'].includes(p.state ?? 'fixed')) E(`${L}: state must be open, closed, ajar or fixed`);
    gradeFaults(p, L, errors, opts.sourceIds);
    if (spec.walk) { adj.get(p.rooms[0]).add(p.rooms[1]); adj.get(p.rooms[1]).add(p.rooms[0]); }
  }

  // Stairs
  const flights = [];
  for (const s of plan.stairs ?? []) {
    const L = `stair ${s.id ?? '(no id)'}`;
    const a = rooms.get(s.from?.room), b = rooms.get(s.to?.room);
    if (!a || !b) { E(`${L}: from.room and to.room must name rooms`); continue; }
    if (b.level !== a.level + 1) { E(`${L}: must climb exactly one level (${a.level} to ${b.level})`); continue; }
    if (!Array.isArray(s.polygon) || !s.polygon.every(isPt) || !isSimple(s.polygon)) { E(`${L}: polygon must be a simple outline of the flight`); continue; }
    const rise = levels[b.level].floor_m - levels[a.level].floor_m;
    if (!Number.isInteger(s.risers) || s.risers < 2) E(`${L}: risers must be a whole number of at least 2`);
    else {
      const r = rise / s.risers;
      if (r < RISER[0] || r > RISER[1]) E(`${L}: a ${r.toFixed(3)} m riser is outside ${RISER[0]}-${RISER[1]} m`);
      if (!isNum(s.tread_m) || s.tread_m < TREAD[0] || s.tread_m > TREAD[1]) E(`${L}: tread_m must be ${TREAD[0]}-${TREAD[1]} m`);
      else {
        const run = (s.risers - 1) * s.tread_m;
        const xs = s.polygon.map((p) => p[0]), zs = s.polygon.map((p) => p[1]);
        const long = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
        if (run > long + 0.05) E(`${L}: a ${run.toFixed(2)} m run does not fit its ${long.toFixed(2)} m outline`);
      }
    }
    if (!isNum(s.width_m) || s.width_m < 0.75) E(`${L}: width_m must be at least 0.75 m`);
    if (!a._bad && !contains(a.polygon, s.polygon)) E(`${L}: its foot is not inside room ${a.id}`);
    if (!b._bad && !contains(b.polygon, s.polygon)) E(`${L}: its head does not arrive inside room ${b.id} (the well is cut there)`);
    gradeFaults(s, L, errors, opts.sourceIds);
    flights.push({ s, level: a.level });
    adj.get(a.id).add(b.id); adj.get(b.id).add(a.id);
  }
  // Headroom: a flight directly over the flight below would leave it under a slab.
  for (const f of flights) for (const g of flights) {
    if (g.level === f.level + 1 && overlap(f.s.polygon, g.s.polygon)) E(`stairs ${f.s.id} and ${g.s.id}: the upper flight stands over the lower, leaving under ${HEADROOM_M} m of headroom`);
  }

  // Reachable from the street
  const seen = new Set(['outside']);
  const q = ['outside'];
  while (q.length) for (const n of adj.get(q.shift()) ?? []) if (!seen.has(n)) { seen.add(n); q.push(n); }
  for (const id of rooms.keys()) if (!seen.has(id)) E(`room ${id} cannot be reached from the street`);

  // Answering the outside
  if (opts.openings) {
    const key = (o) => `${o.side}/${o.floor}/${o.bay}`;
    const given = new Map();
    for (const p of portals.values()) if (p.exterior) given.set(key(p.exterior), p);
    for (const o of opts.openings) {
      if (o.portal === 'blind') continue;   // a party-wall bay answers nothing inside
      const p = given.get(key(o));
      if (!p) { E(`exterior ${o.kind} at side ${o.side}, storey ${o.floor}, bay ${o.bay} has no opening inside`); continue; }
      if (p.kind !== o.portal) E(`portal ${p.id}: answers an exterior ${o.kind} as a ${p.kind} (expected ${o.portal})`);
      const r = rooms.get(p.rooms.find((x) => x !== 'outside'));
      if (r && !spansTo(r, o.floor)) E(`portal ${p.id}: answers storey ${o.floor} from a room on level ${r.level}`);
      if (!(onSegment(p.edge[0], o.edge[0], o.edge[1], 0.02) && onSegment(p.edge[1], o.edge[0], o.edge[1], 0.02)
        && Math.abs(length(p.edge) - length(o.edge)) < 0.02)) E(`portal ${p.id}: does not stand where the exterior ${o.kind} is drawn`);
      given.delete(key(o));
    }
    for (const p of given.values()) E(`portal ${p.id}: claims an exterior bay the outside does not draw`);
  }
  return { ok: errors.length === 0, errors };
}
