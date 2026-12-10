// The plan generator for a 1904 Prairie Avenue house (T-4100): a K01 frontage house as the
// exterior draws it, read from interiors/shells/1904.json (tools/interiors_shells_1904.py),
// with its main body, its wings and every window and door the outside draws.
//
//   levels      a basement under a raised principal floor (laundry, furnace room, cellar),
//               the principal floor and the storeys above it as the main body draws them,
//               and rooms under a mansard where its lower faces rise high enough to stand.
//   the hall    a strip from the front door to the back of the main body, the width of a
//               reception hall: at one side when the door stands near a flank, otherwise
//               round the door. The main stair climbs in it from the principal floor to
//               the top storey; over the vestibule upstairs is a bathroom.
//   back stair  the strip's rear end is a back stair in two flights a storey, from the
//               basement to the roof, where the house is deep enough; otherwise the hall's
//               flights run from the basement to the roof themselves.
//   rooms       beside the hall the main body is cut into rooms between the windows:
//               parlor, library and dining room on the principal floor, bedrooms above,
//               servants' rooms on the top floor or under the mansard. A wing whose floor
//               lies level with a storey of the main body is entered from it through the
//               opening the joint leaves; its principal storey is the kitchen and pantry.
//   household   every person the census places in the house (data/humans/inside_1904.json)
//               is given a room to sleep in: the family in bedrooms and the nursery, the
//               household's servants in servants' rooms first.
//
// An opening the outside draws where no room stands (a wing whose floors do not line up, a
// window off its wall, a dormer or a bay against a solid wall) is counted, never hidden: the
// plan's `unanswered` says which and why. The seed is the house's id, drawn again from
// id:1, id:2, … when a plan fails its check. Frame as lib/exterior.mjs: x across the width,
// z from the front at -depth/2 to the back.

import { validatePlan, SCHEMA } from './plan.mjs';
import { area, interiorPoint, segmentOnEdge, signedArea, rect, strictlyInside } from './geometry.mjs';
import { hashSeed, rng, flightFor } from './generate.mjs';
import { placeFlights, lampFor } from './house.mjs';

export const GENERATOR = 'mansion/1';
const SLAB_M = 0.3;
const ROOF_M = 0.15;
const KNEE_M = 1.0;
const BASEMENT_M = 2.5;        // the least storey a basement is given
const EDGE_GAP_M = 0.15;
const VESTIBULE_M = 2.2;       // the hall's flights stand this far back from the front wall
const STEP_DOWN_M = 1.3;       // a door may stand this far below its floor (steps up inside)
const SUNK_MAX_M = 2.0;        // a vestibule's floor may stand this far below the principal floor
const STEP_RISER_M = 0.19, STEP_TREAD_M = 0.28;   // a vestibule's inner flight
const DOOR_W = 0.9;
const round = (v) => Math.round(v * 1000) / 1000;

/** Port of k01_frontage_params.mansard_face_height: a mansard's lower face's height over
 *  the eave `setback` metres in from the fascia's face. */
export function mansardFaceHeight(setback, rise, lowerPitchDeg, bulge, profile) {
  const run = rise / Math.tan((lowerPitchDeg * Math.PI) / 180);
  const sgn = profile === 'convex' ? 1 : -1;
  const P1 = [run / 2 - sgn * bulge * rise, rise / 2 + sgn * bulge * run];
  const end = [run, rise];
  const bez = (u, i) => 2 * (1 - u) * u * P1[i] + u * u * end[i];
  let lo = 0, hi = 1;
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2;
    if (bez(mid, 0) < setback) lo = mid; else hi = mid;
  }
  return bez(lo, 1);
}

/** Clip a polygon to a convex outline, each of its walls moved `inset` metres inward. */
export function clipToOutline(poly, outline, inset = 0) {
  const ccw = signedArea(outline) > 0;
  let out = poly;
  for (let i = 0; i < outline.length && out.length; i++) {
    const a = outline[i], b = outline[(i + 1) % outline.length];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1e-9) continue;
    // inward normal
    let nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
    if (!ccw) { nx = -nx; nz = -nz; }
    const side = (p) => (p[0] - a[0]) * nx + (p[1] - a[1]) * nz - inset;
    const next = [];
    for (let j = 0; j < out.length; j++) {
      const p = out[j], q = out[(j + 1) % out.length];
      const sp = side(p), sq = side(q);
      if (sp >= -1e-9) next.push(p);
      if ((sp >= -1e-9) !== (sq >= -1e-9)) {
        const t = sp / (sp - sq);
        next.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
      }
    }
    out = next;
  }
  const r = [];
  for (const p of out.map(([x, z]) => [round(x), round(z)])) {
    const last = r[r.length - 1];
    if (!last || Math.hypot(last[0] - p[0], last[1] - p[1]) > 1e-3) r.push(p);
  }
  while (r.length > 1 && Math.hypot(r[0][0] - r[r.length - 1][0], r[0][1] - r[r.length - 1][1]) < 1e-3) r.pop();
  // drop collinear points
  const s = r.filter((p, i) => {
    const a = r[(i + r.length - 1) % r.length], b = r[(i + 1) % r.length];
    return Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) > 1e-6;
  });
  return s.length >= 3 ? s : null;
}

const bbox = (poly) => {
  const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
};

/** The levels a house's main body gives: basement, storeys and the mansard's attic. */
export function houseLevels(house) {
  const main = house.parts.find((p) => p.id === 'main');
  const F = main.floors_m;
  const levels = [];
  let basement = false;
  if (F[0] >= 1.0) {
    const b = round(Math.min(F[0] - BASEMENT_M, 0));
    levels.push({ floor_m: b, height_m: round(F[0] - b), kind: 'basement' });
    basement = true;
  }
  let lowTop = null;
  for (let i = 0; i < F.length; i++) {
    const top = i + 1 < F.length ? F[i + 1] : main.top_m;
    if (i > 0 && i === F.length - 1 && top - F[i] < 2.2 + SLAB_M) { lowTop = { floor_m: F[i], height_m: round(top - F[i]) }; break; }
    levels.push({ floor_m: F[i], height_m: round(top - F[i]), kind: i === 0 ? 'principal' : 'upper' });
  }
  const r = house.roof;
  let attic = null, noAttic = null;
  if (lowTop) noAttic = `the top storey (${lowTop.height_m} m) is too low to stand in, and the roof stands on it`;
  else if (r.form !== 'mansard') noAttic = `a ${r.form} roof`;
  else if (Math.abs(r.eave_m - main.top_m) > 0.02) noAttic = 'the mansard does not stand on the main walls';
  else {
    const m = r.mansard;
    const height = round(r.ridge_m - r.eave_m);
    const ceil = round(Math.min(m.lower_rise_m, height) - ROOF_M);
    if (ceil < 2.1 || height < 2.1 + ROOF_M) noAttic = `${ceil.toFixed(2)} m under the curb`;
    else {
      // the inset from the walls where the lower face clears a knee wall
      const need = KNEE_M + ROOF_M;
      const run = m.lower_rise_m / Math.tan((m.lower_pitch_deg * Math.PI) / 180);
      const h = (a) => (a + r.overhang_m >= run ? m.lower_rise_m : mansardFaceHeight(a + r.overhang_m, m.lower_rise_m, m.lower_pitch_deg, m.bulge, m.profile));
      let lo = 0, hi = Math.max(run, 0.01);
      if (h(0) >= need) hi = 0;
      else for (let k = 0; k < 50; k++) { const mid = (lo + hi) / 2; if (h(mid) >= need) hi = mid; else lo = mid; }
      attic = { inset_m: round(hi + 0.01), front_extra_m: m.street_leaned ? 1.0 : 0, ceiling_m: ceil };
      levels.push({ floor_m: r.eave_m, height_m: height, kind: 'attic', roof: 'mansard' });
    }
  }
  return { levels: levels.map((l, i) => ({ index: i, ...l })), basement, attic, noAttic, lowTop };
}

/** Which level an opening of a part belongs to, or why none. */
function levelFor(o, lv) {
  if (o.portal === 'street_door') {
    let best = null;
    for (const l of lv) {
      const s = o.sill_m - l.floor_m, h = o.head_m - l.floor_m;
      if (s <= 0.25 && s >= -STEP_DOWN_M && h >= 1.9 && (!best || Math.abs(s) < Math.abs(o.sill_m - best.floor_m))) best = l;
    }
    return best ? { level: best } : { why: 'a door no floor inside walks out of (its sill or head stands too far from every floor)' };
  }
  const l = lv.find((x) => o.sill_m >= x.floor_m - 0.01 && o.sill_m < x.floor_m + x.height_m - 0.01);
  return l ? { level: l } : { why: 'a window on no storey inside' };
}

/** A cut along `axis` at c (x = c across [a0, a1] of z, or z = c across x) crosses no opening. */
function cutClear(axis, c, a0, a1, openings) {
  for (const o of openings) {
    const [p, q] = o.edge;
    const [u0, u1] = axis === 'x' ? [Math.min(p[0], q[0]), Math.max(p[0], q[0])] : [Math.min(p[1], q[1]), Math.max(p[1], q[1])];
    const [v0, v1] = axis === 'x' ? [Math.min(p[1], q[1]), Math.max(p[1], q[1])] : [Math.min(p[0], q[0]), Math.max(p[0], q[0])];
    if (u1 - u0 < 0.01) { if (Math.abs(c - u0) < 0.06 && v1 > a0 - 0.01 && v0 < a1 + 0.01) return false; continue; }
    if (v1 < a0 - 0.01 || v0 > a1 + 0.01) continue;
    if (c > u0 - 0.06 && c < u1 + 0.06) return false;
  }
  return true;
}

/** The clear cut nearest `want` in [lo, hi], or null. */
function bestCut(axis, want, lo, hi, a0, a1, openings) {
  for (let k = 0; k <= 60; k++) {
    for (const s of k ? [1, -1] : [1]) {
      const c = round(want + s * k * 0.05);
      if (c < lo || c > hi) continue;
      if (cutClear(axis, c, a0, a1, openings)) return c;
    }
  }
  return null;
}

/** Cut a block into pieces of about `target` metres along its longer side, between windows. */
function splitBlock(b, target, minW, openings) {
  const axis = b.x1 - b.x0 > b.z1 - b.z0 ? 'x' : 'z';
  const [s0, s1] = axis === 'x' ? [b.x0, b.x1] : [b.z0, b.z1];
  const [a0, a1] = axis === 'x' ? [b.z0, b.z1] : [b.x0, b.x1];
  const n = Math.max(1, Math.round((s1 - s0) / target));
  const cuts = [];
  let at = s0;
  for (let i = 1; i < n; i++) {
    const want = s0 + ((s1 - s0) * i) / n;
    const c = bestCut(axis, want, at + minW, s1 - minW, a0, a1, openings);
    if (c === null) continue;
    cuts.push(c); at = c;
  }
  const edges = [s0, ...cuts, s1];
  const pieces = [];
  for (let i = 0; i + 1 < edges.length; i++) {
    pieces.push(axis === 'x' ? { x0: edges[i], x1: edges[i + 1], z0: b.z0, z1: b.z1 } : { x0: b.x0, x1: b.x1, z0: edges[i], z1: edges[i + 1] });
  }
  return { axis, pieces };
}

const ROLE_STAFF = new Set(['maid', 'cook', 'coachman', 'stable_helper', 'steward', 'laundress', 'nurse', 'butler', 'housekeeper', 'servant', 'waitress', 'governess', 'footman', 'gardener', 'houseman', 'chauffeur']);
const SLEEP = { bedroom: 2, nursery: 3, servants_room: 3, attic_room: 3 };

/**
 * Give every person a room to sleep in. people: [{ person, role, age_1904, care_only }].
 * Returns { household: [{ person, room }], unhoused: [person ids] }.
 */
export function assignHousehold(rooms, people) {
  const cap = new Map();
  for (const r of rooms) {
    const base = SLEEP[r.kind];
    if (!base) continue;
    const a = area(r.polygon);
    const c = r.kind === 'bedroom' ? (a >= 9 ? 2 : 1) : Math.max(1, Math.min(base + 1, Math.floor(a / 4)));
    cap.set(r.id, { r, left: c });
  }
  const take = (pred) => { for (const v of cap.values()) if (v.left > 0 && pred(v.r)) { v.left--; return v.r.id; } return null; };
  const household = [], unhoused = [];
  const staff = people.filter((p) => ROLE_STAFF.has(p.role));
  const infants = people.filter((p) => !ROLE_STAFF.has(p.role) && (p.care_only || (p.age_1904 ?? 99) <= 4));
  const family = people.filter((p) => !staff.includes(p) && !infants.includes(p));
  for (const p of staff) {
    const id = take((r) => r.kind === 'servants_room' || r.kind === 'attic_room') ?? take((r) => r.kind === 'bedroom');
    (id ? household.push({ person: p.person, role: p.role ?? null, room: id }) : unhoused.push(p.person));
  }
  for (const p of infants) {
    const id = take((r) => r.kind === 'nursery') ?? take((r) => r.kind === 'bedroom') ?? take(() => true);
    (id ? household.push({ person: p.person, role: p.role ?? 'infant', room: id }) : unhoused.push(p.person));
  }
  for (const p of family) {
    const id = take((r) => r.kind === 'bedroom') ?? take((r) => r.kind === 'nursery') ?? take(() => true);
    (id ? household.push({ person: p.person, role: p.role ?? null, room: id }) : unhoused.push(p.person));
  }
  return { household, unhoused };
}

export function layout(house, library, people, year, seed) {
  const R = rng(seed);
  const kinds = library.kinds;
  const main = house.parts.find((p) => p.id === 'main');
  const B = bbox(main.outline);
  const { levels: LV, attic, noAttic, lowTop } = houseLevels(house);
  const levels = LV.map(({ index, floor_m, height_m, roof }) => (roof ? { index, floor_m, height_m, roof } : { index, floor_m, height_m }));
  for (const l of LV) if (l.kind !== 'attic' && l.height_m < 2.2 + SLAB_M) return { reason: `a storey of ${l.height_m} m at ${l.floor_m} m is too low to stand in` };
  const P = LV.findIndex((l) => l.kind === 'principal');
  const A = LV.findIndex((l) => l.kind === 'attic');
  const topStorey = (A >= 0 ? A : LV.length) - 1;

  // Which part stands on which level
  const partLevels = new Map([['main', LV.map((l) => l.index)]]);
  const why = new Map();
  for (const p of house.parts) {
    if (p.id === 'main' || p.entrance) continue;   // an entrance block is the vestibule's (below)
    const ls = [];
    p.floors_m.forEach((f, i) => {
      const top = i + 1 < p.floors_m.length ? p.floors_m[i + 1] : p.top_m;
      const l = LV.find((x) => x.kind !== 'attic' && x.kind !== 'basement' && Math.abs(x.floor_m - f) <= 0.06);
      if (!l) { why.set(`${p.id}/${i}`, `its floor at ${f} m lies level with no storey of the main body`); return; }
      if (top - f < 2.2 + SLAB_M) { why.set(`${p.id}/${i}`, `its storey of ${round(top - f)} m is too low`); return; }
      ls.push(l.index);
    });
    partLevels.set(p.id, ls);
  }

  // The levels each part stands on, for the footprint's outer walls
  const stands = new Map(house.parts.map((p) => [p.id, p.id === 'main' ? LV.map((l) => l.index) : p.entrance ? [P]
    : LV.filter((l) => p.floors_m[0] <= l.floor_m + 1.0 && p.top_m >= l.floor_m + 1.0).map((l) => l.index)]));
  const outerAt = (e, L) => {
    const ps = house.parts.filter((p) => stands.get(p.id).includes(L));
    const len = Math.hypot(e[1][0] - e[0][0], e[1][1] - e[0][1]) || 1, m = [(e[0][0] + e[1][0]) / 2, (e[0][1] + e[1][1]) / 2];
    const nx = -(e[1][1] - e[0][1]) / len * 0.02, nz = (e[1][0] - e[0][0]) / len * 0.02;
    const inside = (pt) => ps.some((p) => strictlyInside(pt, p.outline, 1e-4));
    return inside([m[0] + nx, m[1] + nz]) !== inside([m[0] - nx, m[1] - nz]);
  };

  // Openings, each given its level, or counted unanswered with a reason
  const unanswered = [];
  const ops = [];
  // T-4100: a front door whose stoop stops short of the principal floor (its sill more than
  // a step below it, and its head too low over it to walk in on that floor) opens on a
  // vestibule at the door's own floor, sunk below the principal floor, whose inner flight
  // climbs the rest: in the main body's front wall (1612's), or in the face of an entrance
  // block beside it (1815's), the block's floor being the door's.
  const sunkDrop = (o) => {
    if (o.portal !== 'street_door' || P < 0) return null;
    const part = house.parts.find((q) => q.id === o.part);
    const onFront = o.part === 'main' && Math.abs(o.edge[0][1] - B.z0) < 0.02 && Math.abs(o.edge[1][1] - B.z0) < 0.02;
    if (!part?.entrance && !onFront) return null;
    if (onFront && levelFor(o, LV).level) return null;
    const drop = round(LV[P].floor_m - o.sill_m);
    return drop > 0.25 && drop <= SUNK_MAX_M && o.head_m - o.sill_m >= 1.9 ? drop : null;
  };
  let sunkTaken = false;
  house.openings.forEach((o, i) => {
    const part = house.parts.find((p) => p.id === o.part);
    if (!part || !segmentOnEdge(o.edge, part.outline, 0.02)) { unanswered.push({ opening: i, why: 'drawn off its part\'s wall' }); return; }
    const drop = sunkTaken ? null : sunkDrop(o);
    if (drop !== null && outerAt(o.edge, P)) { sunkTaken = true; ops.push({ ...o, i, L: P, sunk: drop }); return; }
    if (part.entrance) { unanswered.push({ opening: i, why: 'in an entrance block whose floor no vestibule meets' }); return; }
    const lvl = levelFor(o, LV.filter((l) => partLevels.get(o.part)?.includes(l.index)));
    if (!lvl.level) {
      const any = levelFor(o, LV);
      unanswered.push({ opening: i, why: lowTop && o.sill_m >= lowTop.floor_m - 0.01 ? 'on a top storey too low to stand in' : any.level ? `on a storey of ${o.part} no room stands in` : lvl.why });
      return;
    }
    if (o.part === 'main' && LV[lvl.level.index].kind === 'attic') { unanswered.push({ opening: i, why: 'in the mansard\'s face, outside the rooms under it' }); return; }
    if (!outerAt(o.edge, lvl.level.index)) { unanswered.push({ opening: i, why: 'it faces another part of the house' }); return; }
    ops.push({ ...o, i, L: lvl.level.index });
  });
  if (house.back_door) {
    const o = { ...house.back_door, portal: 'street_door', component: 'back_door' };
    const part = house.parts.find((p) => p.id === o.part);
    if (!part || !segmentOnEdge(o.edge, part.outline, 0.02)) unanswered.push({ opening: 'back_door', why: 'drawn off its part\'s wall' });
    else {
      const lvl = levelFor(o, LV.filter((l) => partLevels.get(o.part)?.includes(l.index)));
      if (lvl.level && !outerAt(o.edge, lvl.level.index)) unanswered.push({ opening: 'back_door', why: 'it faces another part of the house' });
      else if (lvl.level) ops.push({ ...o, i: 'back_door', L: lvl.level.index });
      else unanswered.push({ opening: 'back_door', why: lvl.why });
    }
  }
  const mainOps = ops.filter((o) => o.part === 'main');
  const front = [...mainOps.filter((o) => o.portal === 'street_door' && o.i !== 'back_door' && o.sunk === undefined
    && Math.abs(o.edge[0][1] - B.z0) < 0.02 && Math.abs(o.edge[1][1] - B.z0) < 0.02), ...ops.filter((o) => o.sunk !== undefined)];
  if (!front.length) return { reason: 'no front door on the main body\'s front wall that a floor inside walks out of', fatal: true };
  const door = front[0];
  const dx0 = Math.min(door.edge[0][0], door.edge[1][0]), dx1 = Math.max(door.edge[0][0], door.edge[1][0]);

  // The hall strip
  const W = B.x1 - B.x0;
  const hw = round((W >= 10 ? 2.4 : 1.9) + R.between(0, 0.4));
  const minRoom = 2.4;
  const dc = (dx0 + dx1) / 2;
  let hx0, hx1;
  const nearSouth = dc - B.x0 < 3.2, nearNorth = B.x1 - dc < 3.2;
  if (nearSouth || nearNorth) {
    if (nearSouth) { hx0 = B.x0; hx1 = bestCut('x', Math.max(dx1 + 0.1, B.x0 + hw), dx1 + 0.06, B.x1 - minRoom, B.z0, B.z1, mainOps); }
    else { hx1 = B.x1; hx0 = bestCut('x', Math.min(dx0 - 0.1, B.x1 - hw), B.x0 + minRoom, dx0 - 0.06, B.z0, B.z1, mainOps); }
  } else {
    hx0 = bestCut('x', Math.min(dx0 - 0.1, dc - hw / 2), B.x0 + minRoom, dx0 - 0.06, B.z0, B.z1, mainOps);
    hx1 = bestCut('x', Math.max(dx1 + 0.1, dc + hw / 2), dx1 + 0.06, B.x1 - minRoom, B.z0, B.z1, mainOps);
    if (hx0 === null) hx0 = B.x0;
    if (hx1 === null) hx1 = B.x1;
  }
  if (hx0 === null || hx1 === null) return { reason: 'no hall fits between the windows beside the front door' };
  if (hx0 - B.x0 < minRoom) hx0 = B.x0;
  if (B.x1 - hx1 < minRoom) hx1 = B.x1;
  if (hx0 === B.x0 && hx1 === B.x1) return { reason: 'the main body is too narrow for a hall beside its rooms' };
  const sw = round(hx1 - hx0);

  // The vestibule of a sunk front door: across the hall strip from the front wall, a landing
  // inside the door (or past the entrance block's joint) and the flight up to the hall
  let vest = null;
  if (door.sunk !== undefined) {
    const drop = door.sunk;
    const risers = Math.max(2, Math.ceil(drop / STEP_RISER_M - 1e-9));
    const run = round((risers - 1) * STEP_TREAD_M);
    let land = 1.0, joint = null;
    if (door.part !== 'main') {
      joint = house.joins.find((j) => j.part === door.part && j.host === 'main');
      if (!joint || Math.abs(joint.edge[0][0] - joint.edge[1][0]) > 0.01) return { reason: 'an entrance block with no joint along the main body\'s flank', fatal: true };
      land = Math.max(joint.edge[0][1], joint.edge[1][1]) - B.z0 + 0.2;
    }
    const zEnd = round(B.z0 + land + run);
    if (zEnd > B.z0 + 0.4 * (B.z1 - B.z0)) return { reason: 'the vestibule and its flight do not fit the main body', fatal: true };
    const x0 = round(hx0 + 0.05), x1 = round(hx1 - 0.05);
    vest = { drop, risers, run, zEnd, joint, steps: { polygon: rect(x0, round(zEnd - run), x1, zEnd), risers, tread_m: STEP_TREAD_M, width_m: round(x1 - x0) } };
  }
  const vestZ = round(Math.max(B.z0 + VESTIBULE_M, vest ? vest.zEnd + 0.9 : -Infinity));

  // Attic zone
  const zone = attic ? { x0: B.x0 + attic.inset_m, x1: B.x1 - attic.inset_m, z0: B.z0 + attic.inset_m + attic.front_extra_m, z1: B.z1 - attic.inset_m } : null;
  const levelBox = (L) => (L === A ? zone : B);
  const levelInset = (L) => (L === A ? attic.inset_m : 0);

  // Flights: back stair at the strip's rear when it fits, the main stair in the hall
  const fx0 = zone ? Math.max(hx0, zone.x0) : hx0, fx1 = zone ? Math.min(hx1, zone.x1) : hx1;
  const fsw = round(fx1 - fx0);
  const fwBack = round(Math.min(0.9, (fsw - 0.15) / 2));
  const maxRise = Math.max(...LV.slice(1).map((l, i) => l.floor_m - LV[i].floor_m));
  const allFlights = [];
  let zb = B.z1, back = null;
  const backLevels = LV.map((l) => l.index);
  const steep = (rise) => (Math.ceil(rise / 0.22 - 1e-9) - 1) * 0.22;
  const mainRise = Math.max(0, ...LV.slice(1).filter((l, i) => LV[i].index >= P && l.index <= topStorey).map((l) => l.floor_m - LV[l.index - 1].floor_m));
  const hallNeed = steep(mainRise) + 2 * EDGE_GAP_M + 0.1;
  if (fwBack >= 0.75 && LV.length > 2) {
    for (const len of [5.6, 5.2, 4.8, 4.4]) {
      const f = flightFor(maxRise, len - 2 * EDGE_GAP_M - 0.8);
      if (!f) continue;
      const z = bestCut('z', round(B.z1 - len), vestZ + Math.max(3.2, hallNeed), B.z1 - (f.run_m + 2 * EDGE_GAP_M + 0.8), hx0, hx1, mainOps);
      if (z === null || (zone && zone.z1 - z < f.run_m + 2 * EDGE_GAP_M + 0.8)) continue;
      zb = z; back = { z0: z }; break;
    }
  }
  const mainSet = back ? LV.filter((l) => l.index >= P && l.index <= topStorey) : LV.slice();
  const hallZ1 = round(zb);
  let hallFlights = [];
  if (mainSet.length > 1) {
    const zLo = round(Math.max(vestZ, mainSet.some((l) => l.index === A) ? zone.z0 + 0.05 : -Infinity));
    const zHi = round(Math.min(hallZ1 - 0.05, mainSet.some((l) => l.index === A) ? zone.z1 - 0.05 : Infinity));
    const fw = round(Math.min(1.1, fsw - 0.95));
    if (fw < 0.75 && fwBack < 0.75) return { reason: `a ${sw} m hall holds no flight beside its passage` };
    const xF = fw >= 0.75 ? [round(fx0 + 0.05), round(fx0 + 0.05 + fw)] : [round(fx0 + 0.05), round(fx0 + 0.05 + fwBack)];
    const dog = fwBack >= 0.75 ? [[round(fx0 + 0.05), round(fx0 + 0.05 + fwBack)], [round(fx1 - 0.05 - fwBack), round(fx1 - 0.05)]] : null;
    const pf = placeFlights(mainSet, zLo, zHi, xF, dog, R);
    if (!pf.flights) return { reason: pf.reason };
    hallFlights = pf.flights.map((f) => ({ ...f, from: mainSet[f.k].index, to: mainSet[f.k + 1].index, room: 'hall' }));
  }
  if (back) {
    const strips = [[round(fx0 + 0.05), round(fx0 + 0.05 + fwBack)], [round(fx1 - 0.05 - fwBack), round(fx1 - 0.05)]];
    for (let k = 0; k + 1 < backLevels.length; k++) {
      const a = backLevels[k], b = backLevels[k + 1];
      const rise = LV[b].floor_m - LV[a].floor_m;
      const zEnd = Math.min(B.z1, b === A ? zone.z1 : B.z1) - EDGE_GAP_M;
      const f = flightFor(rise, zEnd - zb - EDGE_GAP_M - 0.8);
      if (!f) return { reason: 'no flight fits the back stair' };
      const xs = strips[k % 2];
      const z0 = round(zEnd - f.run_m);
      allFlights.push({ ...f, from: a, to: b, room: 'back', strip: xs, z: [z0, round(zEnd)], poly: rect(xs[0], z0, xs[1], round(zEnd)) });
    }
  }
  allFlights.push(...hallFlights);

  // Rooms
  const rooms = [];
  const room = (id, level, kind, polygon, part = 'main', ceilOver = null) => {
    const k = kinds[kind];
    const lvl = levels[level];
    const height = lvl.roof ? Math.min(attic.ceiling_m, lvl.height_m - ROOF_M) : (ceilOver ?? lvl.height_m) - SLAB_M - (k.ceiling.drop_m ?? 0);
    rooms.push({ id, level, kind, part, polygon, ceiling: { form: k.ceiling.form, height_m: round(Math.min(height, lvl.roof ? lvl.height_m - ROOF_M : lvl.height_m - SLAB_M)) }, grade: 'reconstructed', sources: [] });
    return rooms[rooms.length - 1];
  };
  const portals = [];
  let pn = 0;
  const portal = (kind, a, b, edge, extra = {}) => portals.push({
    id: `p${pn++}`, kind, rooms: [a, b], edge: edge.map(([x, z]) => [round(x), round(z)]),
    sill_m: 0, head_m: 2.1, state: kind === 'window' ? 'fixed' : R.pick(['open', 'closed', 'ajar']),
    grade: 'reconstructed', sources: [], ...extra,
  });
  const clipMain = (b, L) => clipToOutline(rect(b.x0, b.z0, b.x1, b.z1), main.outline, levelInset(L));

  const hallIds = new Map(), backIds = new Map(), blocks = new Map();
  for (const l of LV) {
    const L = l.index, box = levelBox(L);
    if (!box || box.x1 - box.x0 < 1 || box.z1 - box.z0 < 1) continue;
    const lvOps = mainOps.filter((o) => o.L === L);
    const sx0 = Math.max(hx0, box.x0), sx1 = Math.min(hx1, box.x1);
    let hz0 = box.z0;
    // over the vestibule on an upper storey, a bathroom
    if (l.kind === 'upper' && sw >= 1.5) {
      const zbath = bestCut('z', round(B.z0 + 2.0), B.z0 + 1.6, B.z0 + VESTIBULE_M, sx0, sx1, lvOps);
      if (zbath !== null) {
        const poly = clipMain({ x0: sx0, z0: B.z0, x1: sx1, z1: zbath }, L);
        const fz = allFlights.filter((f) => f.room === 'hall' && (f.from === L || f.to === L)).map((f) => f.z);
        const hzEnd = back ? Math.min(zb, box.z1) : box.z1;
        const lo = Math.min(...fz.map((z) => z[0]), hzEnd), hi = Math.max(...fz.map((z) => z[1]), zbath);
        const roomy = !fz.length || lo - zbath - 0.2 >= DOOR_W || hzEnd - hi - 0.2 >= DOOR_W;
        if (poly && area(poly) >= 2.5 && roomy) {
          const r = room(`l${L}_bath`, L, 'bathroom', poly);
          r._door = [[round((sx0 + sx1) / 2 - 0.35), zbath], [round((sx0 + sx1) / 2 + 0.35), zbath]];
          hz0 = zbath;
        }
      }
    }
    const hz1 = back ? Math.min(zb, box.z1) : box.z1;
    // the vestibule takes the strip's front on the principal floor, and nothing stands under it
    if (vest && L <= P) hz0 = Math.max(hz0, vest.zEnd);
    const hallKind = l.kind === 'basement' ? 'cellar_passage' : l.kind === 'principal' ? 'reception_hall' : l.kind === 'attic' ? 'attic_hall' : 'stair_hall';
    const hp = clipMain({ x0: sx0, z0: hz0, x1: sx1, z1: hz1 }, L);
    if (!hp) return { reason: `no hall on level ${L}` };
    hallIds.set(L, room(`l${L}_hall`, L, hallKind, hp).id);
    if (vest && L === P) {
      const sunk = (r, ceil) => { r.sunk_m = vest.drop; r.ceiling.height_m = round(ceil); return r; };
      const vp = clipMain({ x0: sx0, z0: box.z0, x1: sx1, z1: vest.zEnd }, L);
      if (!vp) return { reason: 'no vestibule in the hall strip' };
      const v = sunk(room(`l${L}_vestibule`, L, 'vestibule', vp), l.height_m - SLAB_M + vest.drop);
      v.steps = { ...vest.steps, grade: 'reconstructed', sources: [] };
      const c = round((sx0 + sx1) / 2);
      portal('doorway', v.id, hallIds.get(L), [[c - DOOR_W / 2, vest.zEnd], [c + DOOR_W / 2, vest.zEnd]]);
      if (vest.joint) {
        // the entrance block: one room at the door's floor, under the block's own roof, opening
        // through the main body's flank on the vestibule's landing
        const ep = house.parts.find((q) => q.id === door.part);
        const e = sunk(room(`l${L}_entry`, L, 'vestibule', ep.outline.map(([x, z]) => [round(x), round(z)]), ep.id), ep.top_m - ep.floors_m[0] - ROOF_M);
        const [ja, jb] = vest.joint.edge;
        const jz0 = Math.min(ja[1], jb[1]), jz1 = Math.max(ja[1], jb[1]);
        const w = round(Math.min(DOOR_W, jz1 - jz0 - 0.06)), zc = round((jz0 + jz1) / 2);
        portal('doorway', e.id, v.id, [[ja[0], round(zc - w / 2)], [ja[0], round(zc + w / 2)]], { head_m: round(Math.min(2.1, e.ceiling.height_m)) });
      }
    }
    const bath = rooms.find((r) => r.id === `l${L}_bath`);
    if (bath) portal('doorway', bath.id, hallIds.get(L), bath._door);
    if (back) {
      const bp = clipMain({ x0: sx0, z0: zb, x1: sx1, z1: box.z1 }, L);
      if (!bp) return { reason: `no back stair on level ${L}` };
      backIds.set(L, room(`l${L}_back`, L, 'back_stair', bp).id);
      portal('doorway', hallIds.get(L), backIds.get(L), [[round((sx0 + sx1) / 2 - 0.4), zb], [round((sx0 + sx1) / 2 + 0.4), zb]]);
    }
    // blocks beside the hall
    const target = l.kind === 'basement' ? 6 : l.kind === 'principal' ? 4.8 : l.kind === 'attic' ? 3.4 : 4.2;
    const minW = l.kind === 'attic' ? 1.8 : 2.2;
    const list = [];
    for (const [side, b] of [['s', { x0: box.x0, x1: hx0, z0: box.z0, z1: box.z1 }], ['n', { x0: hx1, x1: box.x1, z0: box.z0, z1: box.z1 }]]) {
      if (b.x1 - b.x0 < minW - 0.01) continue;
      const { axis, pieces } = splitBlock(b, target, minW, lvOps);
      const made = [];
      pieces.forEach((pc, j) => {
        const poly = clipMain(pc, L);
        if (!poly || area(poly) < 2.0) return;
        const r = room(`l${L}${side}${j}`, L, 'cellar', poly);
        r._box = pc; r._side = side; r._hallX = side === 's' ? hx0 : hx1;
        made.push(r);
      });
      list.push({ side, axis, rooms: made });
    }
    blocks.set(L, list);
  }

  // Wings
  const wingRooms = [];
  for (const p of house.parts) {
    if (p.id === 'main' || p.entrance) continue;
    for (const L of partLevels.get(p.id)) {
      const poly = p.outline.map(([x, z]) => [round(x), round(z)]);
      if (area(poly) < 2.5) { why.set(`${p.id}@${L}`, 'too small to stand in'); continue; }
      const fi = p.floors_m.findIndex((f) => Math.abs(f - LV[L].floor_m) <= 0.06);
      const top = fi + 1 < p.floors_m.length ? p.floors_m[fi + 1] : p.top_m;
      const ceil = Math.min(top - p.floors_m[fi], LV[L].height_m);
      // a service wing's principal storey: a butler's pantry by the joint, the kitchen beyond
      const j = house.joins.find((q) => q.part === p.id && q.host === 'main');
      const wb = bbox(poly);
      if (L === P && j && poly.length === 4 && area(poly) >= 16 && !wingRooms.some((r) => r.kind === 'kitchen')) {
        const horiz = Math.abs(j.edge[0][1] - j.edge[1][1]) < 0.01;
        const at = horiz ? j.edge[0][1] : j.edge[0][0];
        const [w0, w1] = horiz ? [wb.z0, wb.z1] : [wb.x0, wb.x1];
        const dir = Math.abs(at - w0) < Math.abs(at - w1) ? 1 : -1;
        if (w1 - w0 >= 6.0) {
          const want = at + dir * 2.2;
          const c = bestCut(horiz ? 'z' : 'x', round(want), Math.min(at + dir * 1.8, at + dir * 3.0), Math.max(at + dir * 1.8, at + dir * 3.0),
            horiz ? wb.x0 : wb.z0, horiz ? wb.x1 : wb.z1, ops.filter((o) => o.part === p.id && o.L === L));
          if (c !== null) {
            const near = horiz ? (dir > 0 ? { x0: wb.x0, x1: wb.x1, z0: w0, z1: c } : { x0: wb.x0, x1: wb.x1, z0: c, z1: w1 })
              : (dir > 0 ? { x0: w0, x1: c, z0: wb.z0, z1: wb.z1 } : { x0: c, x1: w1, z0: wb.z0, z1: wb.z1 });
            const far = horiz ? (dir > 0 ? { x0: wb.x0, x1: wb.x1, z0: c, z1: w1 } : { x0: wb.x0, x1: wb.x1, z0: w0, z1: c })
              : (dir > 0 ? { x0: c, x1: w1, z0: wb.z0, z1: wb.z1 } : { x0: w0, x1: c, z0: wb.z0, z1: wb.z1 });
            const pa = room(`w_${p.id}_${L}`, L, 'butlers_pantry', rect(near.x0, near.z0, near.x1, near.z1), p.id, ceil);
            const ki = room(`w_${p.id}_${L}k`, L, 'kitchen', rect(far.x0, far.z0, far.x1, far.z1), p.id, ceil);
            ki._via = pa.id;
            const m = horiz ? (wb.x0 + wb.x1) / 2 : (wb.z0 + wb.z1) / 2;
            ki._viaDoor = horiz ? [[round(m - DOOR_W / 2), c], [round(m + DOOR_W / 2), c]] : [[c, round(m - DOOR_W / 2)], [c, round(m + DOOR_W / 2)]];
            pa._fixed = ki._fixed = true;
            wingRooms.push(pa, ki);
            continue;
          }
        }
      }
      wingRooms.push(room(`w_${p.id}_${L}`, L, 'servants_room', poly, p.id, ceil));
    }
  }

  // Wing doors through each joint
  const placed = new Set();
  let progress = true;
  while (progress) {
    progress = false;
    for (const wr of wingRooms) {
      if (placed.has(wr.id) || wr._via) continue;
      const L = wr.level;
      for (const j of house.joins.filter((q) => q.part === wr.part)) {
        if (j.to_m < LV[L].floor_m + 2.0) continue;
        const hosts = rooms.filter((r) => r.level === L && r.part === j.host && (j.host !== 'main' || true) && r.id !== wr.id && (r.part !== 'main' || true));
        const [a, b] = j.edge;
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        let done = false;
        for (let t = 0.5; t <= len - 0.5 && !done; t += 0.1) {
          for (const s of [t]) {
            const ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len;
            const c = [a[0] + ux * s, a[1] + uz * s];
            const e = [[c[0] - ux * DOOR_W / 2, c[1] - uz * DOOR_W / 2], [c[0] + ux * DOOR_W / 2, c[1] + uz * DOOR_W / 2]].map(([x, z]) => [round(x), round(z)]);
            if (!segmentOnEdge(e, wr.polygon, 0.01)) continue;
            const h = hosts.find((r) => segmentOnEdge(e, r.polygon, 0.01) && (r.part !== 'main' || placed.has(r.id) || true) && (r.part === 'main' || placed.has(r.id)));
            if (!h) continue;
            portal('doorway', h.id, wr.id, e, { head_m: round(Math.min(2.1, j.to_m - LV[L].floor_m)) });
            done = true;
          }
        }
        if (done) { placed.add(wr.id); progress = true; break; }
      }
    }
  }
  for (const wr of wingRooms) if (wr._via && placed.has(wr._via)) { portal('doorway', wr._via, wr.id, wr._viaDoor); placed.add(wr.id); }
  for (const wr of wingRooms) if (!placed.has(wr.id)) why.set(wr.id, 'no opening through its joint');
  // a wing room no joint reaches is dropped, and its openings counted
  const dropped = new Set(wingRooms.filter((r) => !placed.has(r.id)).map((r) => r.id));
  const kept = rooms.filter((r) => !dropped.has(r.id));
  // Kinds
  const ofLevel = (L) => (blocks.get(L) ?? []).flatMap((b) => b.rooms);
  const byFront = (rs) => rs.slice().sort((a, b) => (interiorPoint(a.polygon)[1] - interiorPoint(b.polygon)[1]) || (interiorPoint(a.polygon)[0] - interiorPoint(b.polygon)[0]));
  let kitchen = wingRooms.find((r) => r.kind === 'kitchen' && !dropped.has(r.id)) ?? null;
  const wingsP = wingRooms.filter((r) => r.level === P && !dropped.has(r.id) && !r._fixed).sort((a, b) => area(b.polygon) - area(a.polygon));
  if (!kitchen && wingsP.length && area(wingsP[0].polygon) >= 8) { wingsP[0].kind = 'kitchen'; kitchen = wingsP[0]; }
  wingsP.slice(kitchen ? 1 : 0).forEach((r, i) => { r.kind = i === 0 ? 'butlers_pantry' : 'servants_hall'; });
  const pr = byFront(ofLevel(P));
  const pk = ['parlor', 'library', 'sitting_room', 'sitting_room', 'sitting_room'];
  pr.forEach((r, i) => { r.kind = pk[Math.min(i, pk.length - 1)]; });
  if (pr.length >= 2) pr[pr.length - 1].kind = 'dining_room';
  if (!kitchen && pr.length >= 3) {
    pr[pr.length - 1].kind = 'kitchen'; kitchen = pr[pr.length - 1]; pr[pr.length - 2].kind = 'dining_room';
    if (pr.length >= 4 && area(pr[pr.length - 2].polygon) <= 16) { pr[pr.length - 2].kind = 'butlers_pantry'; pr[pr.length - 3].kind = 'dining_room'; }
  }
  if (!kitchen && P > 0) {
    const bs = ofLevel(0).sort((a, b) => area(b.polygon) - area(a.polygon));
    if (bs.length) { bs[0].kind = 'kitchen'; kitchen = bs[0]; }
  }
  if (P > 0) {
    const bs = ofLevel(0).filter((r) => r !== kitchen).sort((a, b) => area(b.polygon) - area(a.polygon));
    bs.forEach((r, i) => { r.kind = i === 0 ? 'furnace_room' : i === 1 ? 'laundry' : 'cellar'; });
  }
  const young = people.some((p) => p.care_only || ((p.age_1904 ?? 99) <= 4 && !ROLE_STAFF.has(p.role)));
  for (const l of LV) {
    if (l.kind === 'upper') {
      const rs = byFront(ofLevel(l.index));
      rs.forEach((r) => { r.kind = 'bedroom'; });
      if (l.index === topStorey && A < 0 && rs.length >= 2) {
        const nStaff = people.filter((p) => ROLE_STAFF.has(p.role)).length;
        rs.slice().reverse().slice(0, Math.min(rs.length - 1, Math.ceil(nStaff / 3))).forEach((r) => { r.kind = 'servants_room'; });
      }
      if (young && l.index === P + 1) { const n = rs.find((r) => r.kind === 'bedroom' && area(r.polygon) >= 8); if (n) n.kind = 'nursery'; }
    }
    if (l.kind === 'attic') ofLevel(l.index).forEach((r) => { r.kind = 'attic_room'; });
  }
  for (const r of wingRooms) if (r.level !== P && !r._fixed) r.kind = area(r.polygon) < 6 ? 'bathroom' : 'servants_room';
  if (!kitchen) return { reason: 'no room large enough for the kitchen', fatal: true };
  for (const r of rooms) {
    const k = kinds[r.kind];
    if (k.area_m2 && area(r.polygon) < 1.2) return { reason: `${r.id} too small` };
  }

  // Doors in the main body: along each block, and from the hall
  const flightsAgainst = (L, x) => allFlights.filter((f) => (f.from === L || f.to === L) && (Math.abs(f.strip[0] - x) < 0.12 || Math.abs(f.strip[1] - x) < 0.12));
  for (const l of LV) {
    const L = l.index;
    for (const blk of blocks.get(L) ?? []) {
      const rs = blk.rooms;
      for (let j = 0; j + 1 < rs.length; j++) {
        const a = rs[j], b = rs[j + 1];
        if (blk.axis === 'z') {
          const z = a._box.z1, x0 = Math.max(a._box.x0, levelBox(L).x0), x1 = Math.min(a._box.x1, levelBox(L).x1);
          const wide = L === P && x1 - x0 >= 2.4 && /parlor|library|sitting/.test(a.kind) && /library|sitting|dining/.test(b.kind);
          const w = wide ? 1.4 : DOOR_W;
          const c = blk.side === 's' ? x0 + 0.3 + w / 2 + (x1 - x0 - 0.6 - w) * 0.5 : x0 + (x1 - x0) / 2;
          portal(wide ? 'sliding_doors' : 'doorway', a.id, b.id, [[c - w / 2, z], [c + w / 2, z]]);
        } else {
          const x = a._box.x1, z0 = Math.max(a._box.z0, levelBox(L).z0), z1 = Math.min(a._box.z1, levelBox(L).z1);
          const c = (z0 + z1) / 2;
          portal('doorway', a.id, b.id, [[x, c - DOOR_W / 2], [x, c + DOOR_W / 2]]);
        }
      }
      // hall and back stair doors
      let linked = false;
      for (const r of rs) {
        const x = r._hallX;
        if (blk.axis === 'x' && Math.abs((blk.side === 's' ? r._box.x1 : r._box.x0) - x) > 1e-6) continue;
        const bx = levelBox(L);
        const rz0 = Math.max(r._box.z0, bx.z0), rz1 = Math.min(r._box.z1, bx.z1);
        for (const [rid, z0, z1] of [[hallIds.get(L), Math.max(rz0, rooms.find((q) => q.id === hallIds.get(L)) ? bbox(rooms.find((q) => q.id === hallIds.get(L)).polygon).z0 : rz0), Math.min(rz1, zb)], [backIds.get(L), Math.max(rz0, zb), rz1]]) {
          if (!rid || z1 - z0 < DOOR_W + 0.2) continue;
          // clear of the flights against this wall
          const cuts = flightsAgainst(L, x).map((f) => f.z).sort((p, q) => p[0] - q[0]);
          let best = null, at = z0 + 0.1;
          for (const [c0, c1] of [...cuts, [z1, z1]]) {
            const e = Math.min(c0 - 0.1, z1 - 0.1);
            if (e - at >= DOOR_W && (!best || e - at > best[1] - best[0])) best = [at, e];
            at = Math.max(at, c1 + 0.1);
          }
          if (!best) continue;
          const c = (best[0] + best[1]) / 2;
          portal('doorway', rid, r.id, [[x, round(c - DOOR_W / 2)], [x, round(c + DOOR_W / 2)]]);
          linked = true;
        }
      }
      if (rs.length && !linked) return { reason: `no door from the hall into the rooms on side ${blk.side} of level ${L}` };
    }
  }


  // Outside openings
  const answeredOps = [];
  for (const o of ops) {
    const r = kept.find((q) => q.level === o.L && q.part === o.part && segmentOnEdge(o.edge, q.polygon, 0.01));
    if (!r) {
      if (dropped.size && o.part !== 'main') { unanswered.push({ opening: o.i, why: `on a storey of ${o.part} no room stands in` }); continue; }
      return { reason: `no room on level ${o.L} stands behind opening ${o.i} (${o.component})` };
    }
    const f = LV[o.L].floor_m - (r.sunk_m ?? 0);
    const extra = { sill_m: round(o.sill_m - f), head_m: round(o.head_m - f), state: o.portal === 'window' ? 'fixed' : 'closed', exterior: { side: `${o.part}|${o.wall}`, floor: o.L, bay: String(o.i) } };
    if (o.portal === 'street_door' && o.sill_m < f - 0.01) extra.steps_up_m = round(f - o.sill_m);
    portal(o.portal, r.id, 'outside', o.edge, extra);
    answeredOps.push({ side: `${o.part}|${o.wall}`, floor: o.L, bay: String(o.i), kind: o.component, portal: o.portal, edge: o.edge });
  }

  const stairs = allFlights.map((f, i) => ({
    id: `s${i}`,
    from: { level: f.from, room: f.room === 'back' ? backIds.get(f.from) : hallIds.get(f.from) },
    to: { level: f.to, room: f.room === 'back' ? backIds.get(f.to) : hallIds.get(f.to) },
    polygon: f.poly, width_m: round(f.strip[1] - f.strip[0]), risers: f.risers, tread_m: f.tread_m,
    kind: f.room === 'back' ? 'back_stair' : 'main_stair',
    grade: 'reconstructed', sources: [],
  }));

  let { household, unhoused } = assignHousehold(kept, people);
  // a house with no bathroom yet gives its smallest upper room to one, while all still sleep
  if (!kept.some((r) => r.kind === 'bathroom')) {
    const cand = kept.filter((r) => r.level > P && r.level !== A && /bedroom|servants_room/.test(r.kind) && area(r.polygon) <= 14).sort((a, b) => area(a.polygon) - area(b.polygon));
    for (const r of cand) {
      const was = r.kind; r.kind = 'bathroom';
      const h = assignHousehold(kept, people);
      if (!h.unhoused.length) { ({ household, unhoused } = h); break; }
      r.kind = was;
    }
  }
  const lamps = [];
  for (const r of kept) {
    for (const recipe of kinds[r.kind].lamps ?? []) {
      const count = Math.max(1, Math.round(area(r.polygon) * recipe.per_m2));
      const [cx, cz] = interiorPoint(r.polygon);
      const y = /chandelier|pendant|drop/.test(recipe.kind) ? r.ceiling.height_m - 0.6 : /bracket/.test(recipe.kind) ? 1.8 : 0.8;
      for (let i = 0; i < count; i++) lamps.push({ id: `${r.id}_${recipe.kind}${i + 1}`, room: r.id, kind: recipe.kind, at: [round(cx), round(LV[r.level].floor_m - (r.sunk_m ?? 0) + y), round(cz)], tags: recipe.tags });
    }
  }
  for (const r of kept) { delete r._via; delete r._viaDoor; delete r._fixed; delete r._box; delete r._side; delete r._hallX; delete r._door; }
  for (const [k, v] of why) if (!k.includes('@') && !k.startsWith('w_')) unanswered.push({ part_storey: k, why: v });

  return {
    plan: {
      schema: SCHEMA, building: house.id, year, kit: house.archetype, library: library.id, generator: GENERATOR,
      scheme: hx0 === B.x0 || hx1 === B.x1 ? 'side_hall' : 'centre_hall',
      back_stair: !!back, under_roof: noAttic, seed,
      footprint: { width_m: house.width_m, depth_m: house.depth_m, eave_m: main.top_m, parts: house.parts.map((p) => ({ id: p.id, polygon: p.outline, levels: stands.get(p.id) })) },
      grade: 'reconstructed', liberty: 'L-interiors-generated-4055', sources: [],
      levels, rooms: kept, portals, stairs, slots: [], lamps, fittings: [],
      household, unhoused,
      unanswered: { count: unanswered.length + (house.not_answered?.bays ?? 0) + (house.not_answered?.roof_lights ?? 0), bays: house.not_answered?.bays ?? 0, roof_lights: house.not_answered?.roof_lights ?? 0, openings: unanswered },
    },
    openings: answeredOps,
  };
}

/**
 * The plan of one 1904 house, checked against the contract and its census. Draws again
 * from the next seed (id:1, id:2, …) when a plan fails. Returns { ok, plan, attempts, errors }.
 * people: the census's persons with role and age (assignHousehold).
 */
export function generateMansionPlan(house, library, people, { year = library.year, tries = 12, sourceIds } = {}) {
  let errors = [];
  for (let k = 0; k < tries; k++) {
    const seed = hashSeed(k === 0 ? house.id : `${house.id}:${k}`);
    const out = layout(house, library, people, year, seed);
    if (!out.plan) { errors = [out.reason]; if (out.fatal) return { ok: false, plan: null, attempts: k + 1, errors }; continue; }
    const v = validatePlan(out.plan, { openings: out.openings, sourceIds });
    const errs = [...v.errors];
    if (out.plan.unhoused.length) errs.push(`${out.plan.unhoused.length} of the census have no room to sleep in`);
    if (!errs.length) return { ok: true, plan: out.plan, attempts: k + 1, errors: [] };
    errors = errs;
  }
  return { ok: false, plan: null, attempts: tries, errors };
}
