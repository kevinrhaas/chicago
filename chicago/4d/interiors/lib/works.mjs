// The plan generator for a stable, shed, warehouse or works (T-4084): stable,
// industrial_shed, warehouse and factory. (frame_shop, a store with rooms above, is
// planned as a shop block by lib/generate.mjs.)
//
// These are open floors. Each storey is one room the width and depth of the building, its
// loading and hoist doors where the outside draws them; on the ground a small room is
// partitioned off one flank between the end walls (a harness room in a stable, a counting
// room in a shed, warehouse or works); and an open stair climbs against the other flank,
// each storey's flight at the other end from the flight below. A frame stable is drawn
// as a stable or a workshop, as its kit's name has it ("Frame stable or workshop").
//
// The seed is the building's id; a plan that fails its check is drawn again from the next
// seed. Frame as in lib/generate.mjs.

import { exteriorOpenings, levels as storeyLevels, round, formOf, roofHeight } from './exterior.mjs';
import { validatePlan, SCHEMA } from './plan.mjs';
import { segmentOnEdge, rect, area, interiorPoint } from './geometry.mjs';
import { hashSeed, rng, flightFor } from './generate.mjs';
import { lampFor, placeFlights } from './house.mjs';
import { roofTooLow, roofZone, KNEE_M, STAIR_CLEAR_M, ROOF_M } from './roof.mjs';
import { sanbornLift } from './sanborn.mjs';

export const GENERATOR = 'works/1';
const SLAB_M = 0.3;
const END_CLEAR_M = 1.2;      // the stair keeps this far from the loading doors at either end

/** Which buildings this generator plans. */
export const plans = (t) => !!t.warehouse || !!t.factory;

const SCHEMES = {
  stable: { floor: 'stable_floor', sides: [{ id: 'g_side', kind: 'tack_room', chance: 0.8 }], loft: 'hay_loft' },
  // T-4079: a livery's carriage floor inside the street doors, its stable behind
  livery: { floor: 'stable_floor', front: 'carriage_floor', sides: [{ id: 'g_side', kind: 'tack_room', chance: 0.8 }], loft: 'hay_loft' },
  smithy: { floor: 'forge_floor', sides: [] },
  workshop: { floor: 'work_floor', sides: [{ id: 'g_side', kind: 'counting_room', chance: 0.5 }] },
  shed: { floor: 'work_floor', sides: [{ id: 'g_side', kind: 'counting_room', chance: 0.8 }] },
  // T-4079: a warehouse's top storey holds the hoist's crab over its hoist doors
  warehouse: { floor: 'warehouse_floor', top: 'hoist_floor', sides: [{ id: 'g_side', kind: 'counting_room', chance: 0.9 }] },
  // T-4079: a works' storeys are driven by line shafting from the engine in its boiler room
  works: { floor: 'factory_floor', sides: [{ id: 'g_plant', kind: 'boiler_room', chance: 1, long_m: 4.4 }, { id: 'g_side', kind: 'counting_room', chance: 0.9 }] },
};
// T-4079: what a one-storey frame stable is drawn as, by share
const STABLE_SHARES = [['stable', 0.45], ['livery', 0.15], ['smithy', 0.12], ['workshop', 0.28]];
const CARRIAGE_M = 4.0;       // the least depth of a carriage floor inside its street doors
const STALLS_M = 3.5;         // and of the stable behind it

function stableScheme(R) {
  const u = R.next();
  let acc = 0;
  for (const [s, p] of STABLE_SHARES) { acc += p; if (u < acc) return s; }
  return STABLE_SHARES[STABLE_SHARES.length - 1][0];
}

/** A part of the ground floor [za, zb] with side rooms notched out of one flank (none touching za or zb). */
function notched(W0, W1, za, zb, left, notches) {
  if (!notches.length) return rect(W0, za, W1, zb);
  if (left) {
    const out = [[W0, za], [W1, za], [W1, zb], [W0, zb]];
    for (const nt of [...notches].sort((a, b) => b.z0 - a.z0)) out.push([W0, nt.z1], [nt.xo, nt.z1], [nt.xo, nt.z0], [W0, nt.z0]);
    return out;
  }
  const out = [[W0, za], [W1, za]];
  for (const nt of [...notches].sort((a, b) => a.z0 - b.z0)) out.push([W1, nt.z0], [nt.xo, nt.z0], [nt.xo, nt.z1], [W1, nt.z1]);
  out.push([W1, zb], [W0, zb]);
  return out;
}

/**
 * T-4079: the hay loft of a one-storey stable, or null where its roof is too low to stand in
 * or no flight fits. The flight runs along the ridge, wholly under STAIR_CLEAR_M of roof, on
 * the side of the ridge nearer the side rooms so the far aisle stays wide; each end keeps
 * DOOR_KEEP_M from an end wall where it stands in line with a street door (the doors' aisle),
 * else END_KEEP_M, and END_KEEP_M from the cross wall and from every side room's bays.
 */
const DOOR_KEEP_M = 2.6, END_KEEP_M = 1.2, AISLE_M = 0.9, LOFT_FLIGHT_W = [0.8, 0.75];
function stableLoft({ t, w, d, h, levels, parts, notches, left, openings, kind }) {
  const dims = { width_m: w, depth_m: d, eave_m: h };
  if (roofTooLow(t, dims, levels[0].height_m)) return null;
  const f = roofHeight(t, dims);
  const room = roofZone(f, w, d, KNEE_M), clear = roofZone(f, w, d, STAIR_CLEAR_M);
  if (!room || !clear || room.x[1] - room.x[0] < kind.min_width_m) return null;
  const rise = levels[0].height_m;
  const doors = openings.filter((o) => o.portal === 'street_door' && o.floor === 0);
  for (const fw of LOFT_FLIGHT_W) {
    if (clear.x[1] - clear.x[0] < fw) continue;
    const x0 = round(left ? clear.x[0] : clear.x[1] - fw), x1 = round(x0 + fw);
    if ((left ? w / 2 - x1 : x0 + w / 2) < AISLE_M) continue;
    // how far a flight's end keeps from the end wall at z: a door's aisle where one is in line
    const keepAt = (z) => (doors.some((o) => Math.abs(o.edge[0][1] - z) < 0.05
      && Math.min(o.edge[0][0], o.edge[1][0]) < x1 + 0.5 && Math.max(o.edge[0][0], o.edge[1][0]) > x0 - 0.5) ? DOOR_KEEP_M : END_KEEP_M);
    // the stable's own part first, then a livery's carriage floor
    for (const pt of [...parts].reverse()) {
      let lo = Math.max(clear.z[0] + 0.15, pt.za + (Math.abs(pt.za + d / 2) < 0.01 ? keepAt(pt.za) : END_KEEP_M));
      const hi = Math.min(clear.z[1] - 0.15, pt.zb - (Math.abs(pt.zb - d / 2) < 0.01 ? keepAt(pt.zb) : END_KEEP_M));
      // the stretches between the side rooms' bays, longest first
      const cuts = notches.map((nt) => [nt.z0 - END_KEEP_M, nt.z1 + END_KEEP_M]).sort((a, b) => a[0] - b[0]);
      const free = [];
      for (const [c0, c1] of cuts) { if (c0 > lo) free.push([lo, Math.min(c0, hi)]); lo = Math.max(lo, c1); }
      if (hi > lo) free.push([lo, hi]);
      free.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]));
      for (const [a, b] of free) {
        const fl = flightFor(rise, b - a);
        if (!fl) continue;
        const z0 = round((a + b - fl.run_m) / 2), z1 = round(z0 + fl.run_m);
        const top = round(f(0, 0));
        return {
          host: pt.id,
          level: { index: levels.length, floor_m: round(h), height_m: top, roof: t.roof },
          polygon: rect(room.x[0], room.z[0], room.x[1], room.z[1]),
          ceiling: { form: kind.ceiling.form, height_m: round(top - ROOF_M) },
          flight: { polygon: rect(x0, z0, x1, z1), width_m: fw, risers: fl.risers, tread_m: fl.tread_m },
        };
      }
    }
  }
  return null;
}

function layout(building, t, library, year, seed) {
  const R = rng(seed);
  const w = building.width_m, d = building.depth_m, h = building.eave_m;
  const attached = building.row === 'attached';
  const fb = t.front_bays, sb = t.side_bays, n = t.storeys;
  const bw = w / fb, sd = d / sb;
  const zl = (j) => round(-d / 2 + j * sd);
  const lv = storeyLevels(t, h);
  const levels = Array.from({ length: n }, (_, i) => ({ index: i, floor_m: round(lv[i]), height_m: round(lv[i + 1] - lv[i]) }));
  const kinds = library.kinds;

  let scheme = t.factory ? 'works' : t.storeys > 1 ? 'warehouse' : t.id === 'stable' ? stableScheme(R) : 'shed';
  const W0 = round(-w / 2), W1 = round(w / 2), D0 = round(-d / 2), D1 = round(d / 2);
  // a livery's cross wall on a side bay line, the carriage floor inside the front's street doors
  let zc = null;
  if (scheme === 'livery') {
    for (let j = 1; j < sb && zc === null; j++) if (zl(j) - D0 >= CARRIAGE_M && D1 - zl(j) >= STALLS_M) zc = zl(j);
    if (zc === null) scheme = 'stable';   // too short for both: a stable
  }
  const S = SCHEMES[scheme];
  for (const k of [S.floor, S.front, S.top, S.loft, ...S.sides.map((x) => x.kind)]) if (k && !kinds[k]) return { reason: `the library has no ${k}` };

  const rooms = [];
  const ceiling = (level, kind) => ({
    form: kinds[kind].ceiling.form,
    height_m: round(levels[level].height_m - SLAB_M - (kinds[kind].ceiling.drop_m ?? 0)),
  });
  const room = (id, level, kind, polygon, ceil) => { rooms.push({ id, level, kind, polygon, ceiling: ceil ?? ceiling(level, kind), grade: 'reconstructed', sources: [] }); return id; };
  const portals = [];
  let pn = 0;
  const portal = (kind, a, b, edge, extra = {}) => portals.push({
    id: `p${pn++}`, kind, rooms: [a, b], edge: edge.map(([x, z]) => [round(x), round(z)]),
    sill_m: 0, head_m: 2.1, state: kind === 'window' ? 'fixed' : R.pick(['open', 'closed', 'ajar']),
    grade: 'reconstructed', sources: [], ...extra,
  });

  // The stair climbs against one flank; the side rooms stand against the other.
  const stairLeft = R.chance(0.5);
  let flights = [];
  if (n > 1) {
    const sw = round(Math.min(1.2, Math.max(0.9, w * 0.06)));
    const xFlight = stairLeft ? [W0, round(W0 + sw)] : [round(W1 - sw), W1];
    const out = placeFlights(levels, round(D0 + END_CLEAR_M), round(D1 - END_CLEAR_M), xFlight, null, R);
    if (!out.flights) return out;
    flights = out.flights;
  }

  // The ground floor's parts along the depth: one room, or a livery's carriage floor and stable.
  const parts = zc === null
    ? [{ id: 'g_floor', kind: S.floor, za: D0, zb: D1 }]
    : [{ id: 'g_carriage', kind: S.front, za: D0, zb: zc }, { id: 'g_floor', kind: S.floor, za: zc, zb: D1 }];

  // The side rooms: one front bay wide (more where a bay is too narrow), one side bay deep or
  // as many as a long room takes, between the end walls so they take no loading door, inside
  // one part, a bay apart; each left out where the building is too small to spare it.
  const notches = [];
  const left = n > 1 ? !stairLeft : R.chance(0.5);
  for (const spec of S.sides) {
    if (sb < 3 || !R.chance(spec.chance)) continue;
    const sk = kinds[spec.kind];
    const span = Math.max(1, Math.ceil((spec.long_m ?? 0) / sd - 1e-9));
    const free = [];
    for (let j = 1; j + span <= sb - 1; j++) {
      if (notches.some((nt) => j <= nt.j1 + 1 && j + span - 1 >= nt.j0 - 1)) continue;
      if (!parts.some((pt) => zl(j) > pt.za + 0.01 && zl(j + span) < pt.zb - 0.01)) continue;
      free.push(j);
    }
    if (!free.length) continue;
    const j = R.pick(free);
    const wide = round(bw * (bw < sk.min_width_m ? Math.ceil(sk.min_width_m / bw) : 1));
    const z0 = zl(j), z1 = zl(j + span);
    const xo = round(left ? W0 + wide : W1 - wide);
    const widest = Math.max(wide, ...notches.map((nt) => Math.abs(nt.xo - (left ? W0 : W1))));
    const rest = w - widest - (n > 1 ? flights[0].strip[1] - flights[0].strip[0] : 0);
    if (wide * (z1 - z0) >= sk.area_m2[0] && wide >= sk.min_width_m && wide <= w / 2 && rest >= kinds[S.floor].min_width_m && z1 - z0 >= 1.3) {
      notches.push({ ...spec, j0: j, j1: j + span - 1, z0, z1, xo, xs: [left ? W0 : xo, left ? xo : W1] });
    }
  }

  const floorKind = (L) => (S.top && n > 1 && L === n - 1 ? S.top : S.floor);
  for (let L = 0; L < n; L++) {
    if (L > 0) { room(`f${L}_floor`, L, floorKind(L), rect(W0, D0, W1, D1)); continue; }
    for (const pt of parts) {
      const mine = notches.filter((nt) => nt.z0 > pt.za && nt.z1 < pt.zb);
      room(pt.id, 0, pt.kind === S.floor ? floorKind(0) : pt.kind, notched(W0, W1, pt.za, pt.zb, left, mine));
      for (const nt of mine) {
        room(nt.id, 0, nt.kind, rect(nt.xs[0], nt.z0, nt.xs[1], nt.z1));
        const c = (nt.z0 + nt.z1) / 2, dw = Math.min(0.85, nt.z1 - nt.z0 - 0.4);
        portal('doorway', pt.id, nt.id, [[nt.xo, c - dw / 2], [nt.xo, c + dw / 2]]);
      }
    }
    if (zc !== null) {
      // the way through the cross wall, wide enough to lead a horse or run a carriage back
      const aw = round(Math.min(2.4, w - 1.2)), ax = round(R.chance(0.5) ? 0 : (left ? 1 : -1) * Math.max(0, (w - aw) / 2 - 0.6));
      portal('archway', 'g_carriage', 'g_floor', [[ax - aw / 2, zc], [ax + aw / 2, zc]], { head_m: Math.min(2.6, round(levels[0].height_m - SLAB_M - 0.1)) });
    }
  }

  const ex = exteriorOpenings(t, { width_m: w, depth_m: d, eave_m: h, attached });

  // T-4079: a stable's hay loft under its roof, where the roof drawn stands a person up
  // (lib/roof.mjs): one room along the ridge, up a straight flight under the ridge from the
  // stable or carriage floor, clear of the street doors, the cross wall and the side rooms.
  let roofStair = null;
  if (S.loft) {
    const loft = stableLoft({ t, w, d, h, levels, parts, notches, left, openings: ex.openings, kind: kinds[S.loft] });
    if (loft) {
      levels.push(loft.level);
      room('r1', loft.level.index, S.loft, loft.polygon, loft.ceiling);
      roofStair = { id: 's0', from: { level: 0, room: loft.host }, to: { level: loft.level.index, room: 'r1' }, ...loft.flight, grade: 'reconstructed', sources: [] };
    }
  }

  // Answer every opening drawn outside from the room whose wall it stands in.
  for (const o of ex.openings) {
    if (o.portal === 'blind') continue;
    const r = rooms.find((rm) => rm.level === o.floor && segmentOnEdge(o.edge, rm.polygon, 0.01));
    if (!r) return { reason: `no room's wall holds the exterior ${o.kind} at side ${o.side}, storey ${o.floor}, bay ${o.bay}` };
    portal(o.portal, r.id, 'outside', o.edge, {
      sill_m: o.sill_m, head_m: o.head_m,
      state: o.portal === 'window' ? 'fixed' : 'closed',
      exterior: { side: o.side, floor: o.floor, bay: o.bay },
    });
  }

  const floorId = (L) => (L === 0 ? 'g_floor' : `f${L}_floor`);
  const stairs = flights.map((f) => ({
    id: `s${f.k}`,
    from: { level: f.k, room: floorId(f.k) },
    to: { level: f.k + 1, room: floorId(f.k + 1) },
    polygon: f.poly, width_m: round(f.strip[1] - f.strip[0]), risers: f.risers, tread_m: f.tread_m,
    grade: 'reconstructed', sources: [],
  }));
  if (roofStair) stairs.push(roofStair);

  const lamps = [];
  for (const r of rooms) {
    const recipe = lampFor(kinds[r.kind], t.material);
    if (!recipe) continue;
    const count = Math.max(1, Math.round(area(r.polygon) * recipe.per_m2));
    const [cx, cz] = interiorPoint(r.polygon);
    const y = /pendant/.test(recipe.kind) ? r.ceiling.height_m - 0.6 : 1.8;
    for (let i = 0; i < count; i++) {
      lamps.push({
        id: `${r.id}_lamp${i + 1}`, room: r.id, kind: recipe.kind,
        at: [round(cx), round(levels[r.level].floor_m + y), round(cz)],
        tags: recipe.tags,
      });
    }
  }

  return {
    plan: {
      schema: SCHEMA,
      building: building.id,
      year,
      kit: t.id,
      library: library.id,
      generator: GENERATOR,
      scheme,
      seed,
      attached,
      footprint: { width_m: w, depth_m: d, eave_m: h },
      grade: 'reconstructed',
      liberty: 'L-interiors-generated-4055',
      sources: [],
      levels, rooms, portals, stairs, slots: [], lamps, fittings: [],
    },
    openings: ex.openings,
  };
}

/**
 * The plan of one stable, shed, warehouse or works, checked against the contract. Draws
 * again from the next seed (id:1, id:2, …) when a plan cannot be laid out or fails.
 * Returns { ok, plan, attempts, errors }: errors are the last attempt's when none passed.
 */
export function generateWorksPlan(building, t, library, { year = library.year, tries = 8, sourceIds, sanborn } = {}) {
  if (!plans(t)) return { ok: false, plan: null, attempts: 0, errors: [`${t.id} is not a stable, shed, warehouse or works`] };
  t = formOf(t, building);   // T-4102: the size variant the town draws it with
  let errors = [];
  for (let k = 0; k < tries; k++) {
    const seed = hashSeed(k === 0 ? building.id : `${building.id}:${k}`);
    const out = layout(building, t, library, year, seed);
    if (!out.plan) { errors = [out.reason]; continue; }
    // T-4085: with the 1868-9 Sanborn readings' index, a sheet that agrees lifts the plan
    const plan = sanborn ? sanbornLift(out.plan, building, t, sanborn) : out.plan;
    const v = validatePlan(plan, { openings: out.openings, sourceIds });
    if (v.ok) return { ok: true, plan, attempts: k + 1, errors: [] };
    errors = v.errors;
  }
  return { ok: false, plan: null, attempts: tries, errors };
}
