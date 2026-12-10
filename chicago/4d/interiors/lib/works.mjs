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

import { exteriorOpenings, levels as storeyLevels, round, formOf } from './exterior.mjs';
import { validatePlan, SCHEMA } from './plan.mjs';
import { segmentOnEdge, rect, area, interiorPoint } from './geometry.mjs';
import { hashSeed, rng } from './generate.mjs';
import { lampFor, placeFlights } from './house.mjs';
import { sanbornLift } from './sanborn.mjs';

export const GENERATOR = 'works/1';
const SLAB_M = 0.3;
const END_CLEAR_M = 1.2;      // the stair keeps this far from the loading doors at either end

/** Which buildings this generator plans. */
export const plans = (t) => !!t.warehouse || !!t.factory;

const SCHEMES = {
  stable: { floor: 'stable_floor', side: 'tack_room', sideChance: 0.8 },
  workshop: { floor: 'work_floor', side: 'counting_room', sideChance: 0.5 },
  shed: { floor: 'work_floor', side: 'counting_room', sideChance: 0.8 },
  warehouse: { floor: 'warehouse_floor', side: 'counting_room', sideChance: 0.9 },
  works: { floor: 'work_floor', side: 'counting_room', sideChance: 0.9 },
};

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

  const scheme = t.factory ? 'works' : t.storeys > 1 ? 'warehouse' : t.id === 'stable' ? (R.chance(0.6) ? 'stable' : 'workshop') : 'shed';
  const S = SCHEMES[scheme];
  for (const k of [S.floor, S.side]) if (!kinds[k]) return { reason: `the library has no ${k}` };

  const rooms = [];
  const ceiling = (level, kind) => ({
    form: kinds[kind].ceiling.form,
    height_m: round(levels[level].height_m - SLAB_M - (kinds[kind].ceiling.drop_m ?? 0)),
  });
  const room = (id, level, kind, polygon) => { rooms.push({ id, level, kind, polygon, ceiling: ceiling(level, kind), grade: 'reconstructed', sources: [] }); return id; };
  const portals = [];
  let pn = 0;
  const portal = (kind, a, b, edge, extra = {}) => portals.push({
    id: `p${pn++}`, kind, rooms: [a, b], edge: edge.map(([x, z]) => [round(x), round(z)]),
    sill_m: 0, head_m: 2.1, state: kind === 'window' ? 'fixed' : R.pick(['open', 'closed', 'ajar']),
    grade: 'reconstructed', sources: [], ...extra,
  });

  // The stair climbs against one flank; the side room stands against the other.
  const stairLeft = R.chance(0.5);
  const W0 = round(-w / 2), W1 = round(w / 2), D0 = round(-d / 2), D1 = round(d / 2);
  let flights = [];
  if (n > 1) {
    const sw = round(Math.min(1.2, Math.max(0.9, w * 0.06)));
    const xFlight = stairLeft ? [W0, round(W0 + sw)] : [round(W1 - sw), W1];
    const out = placeFlights(levels, round(D0 + END_CLEAR_M), round(D1 - END_CLEAR_M), xFlight, null, R);
    if (!out.flights) return out;
    flights = out.flights;
  }

  // The side room: one front bay wide, one side bay deep, between the end walls, so it
  // takes no loading door; left out where the building is too small to spare one.
  let side = null;
  const sideKind = kinds[S.side];
  if (sb >= 3 && R.chance(S.sideChance)) {
    const left = n > 1 ? !stairLeft : R.chance(0.5);
    const j = R.pick(Array.from({ length: sb - 2 }, (_, i) => i + 1));
    const wide = round(bw * (bw < sideKind.min_width_m ? Math.ceil(sideKind.min_width_m / bw) : 1));
    const z0 = zl(j), z1 = zl(j + 1);
    const xo = round(left ? W0 + wide : W1 - wide);
    const rest = w - wide - (n > 1 ? flights[0].strip[1] - flights[0].strip[0] : 0);
    if (wide * (z1 - z0) >= sideKind.area_m2[0] && wide >= sideKind.min_width_m && wide <= w / 2 && rest >= kinds[S.floor].min_width_m && z1 - z0 >= 1.3) {
      side = { left, z0, z1, xo, xs: [left ? W0 : xo, left ? xo : W1] };
    }
  }

  for (let L = 0; L < n; L++) {
    const id = L === 0 ? 'g_floor' : `f${L}_floor`;
    if (L === 0 && side) {
      const { left, z0, z1, xo } = side;
      // the floor, with the side room notched out of one flank
      const poly = left
        ? [[W0, D0], [W1, D0], [W1, D1], [W0, D1], [W0, z1], [xo, z1], [xo, z0], [W0, z0]]
        : [[W0, D0], [W1, D0], [W1, z0], [xo, z0], [xo, z1], [W1, z1], [W1, D1], [W0, D1]];
      room(id, 0, S.floor, poly);
      room('g_side', 0, S.side, rect(side.xs[0], z0, side.xs[1], z1));
      const c = (z0 + z1) / 2, dw = Math.min(0.85, z1 - z0 - 0.4);
      portal('doorway', id, 'g_side', [[xo, c - dw / 2], [xo, c + dw / 2]]);
    } else {
      room(id, L, S.floor, rect(W0, D0, W1, D1));
    }
  }

  // Answer every opening drawn outside from the room whose wall it stands in.
  const ex = exteriorOpenings(t, { width_m: w, depth_m: d, eave_m: h, attached });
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
