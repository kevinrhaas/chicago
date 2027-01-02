// The plan generator for a business block with a shop below (T-4064, T-4065).
//
// From a building's kit template, footprint and storeys it chooses a program (which rooms,
// how many), places the rooms on the structural-bay grid the outside is drawn on, stacks
// the stairs, connects the rooms with portals, answers every door and window drawn outside,
// and checks the result against the contract (lib/plan.mjs). A plan that fails is drawn
// again from the next seed. The seed is the building's id, so the same building always
// gets the same plan.
//
// Walls stand only on bay lines, so no partition ever cuts a window drawn outside.
// Frame: x across the width (+X), z from the front at -depth/2 to the back at +depth/2.

import { exteriorOpenings, levels as storeyLevels, round, formOf } from './exterior.mjs';
import { validatePlan, SCHEMA } from './plan.mjs';
import { segmentOnEdge, rect, area, interiorPoint } from './geometry.mjs';
import { sanbornLift } from './sanborn.mjs';
import { layoutRoof } from './roof.mjs';
import { flightGap, doglegGap } from './house.mjs';

export const GENERATOR = 'shop-block/1';
const SLAB_M = 0.3;
const RISER = [0.14, 0.22];
const TREAD = [0.22, 0.34];
const TURN_M = 0.25;       // 0.20 m clear of the end wall plus one walk cell
const EDGE_GAP_M = 0.15;   // a flight stands this far off the hall's end walls

/** A 32-bit hash of a string (FNV-1a), the seed of a building's plan. */
export function hashSeed(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

/** mulberry32: a small, fast, seedable generator; the same seed gives the same draws. */
export function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    pick: (xs) => xs[Math.floor(next() * xs.length)],
    chance: (p) => next() < p,
    between: (a0, a1) => a0 + (a1 - a0) * next(),
  };
}

/** Which buildings this generator plans. T-4113: a store of one storey too (a form drawn
 *  only where an 1868-9 Sanborn sheet reads one), with no stair hall and no flight. */
export const plans = (t) => !!t.shop && t.storeys >= 1 && t.side_bays >= 4;

/**
 * A flight for a rise of `rise` metres that fits `room` metres of run: risers of at most
 * 0.2 m where they fit, steepened toward 0.22 m and 0.22 m treads where they do not.
 */
export function flightFor(rise, room) {
  for (const [rmax, tread] of [[0.2, 0.26], [0.2, 0.24], [0.21, 0.23], [0.22, 0.22]]) {
    const risers = Math.ceil(rise / rmax - 1e-9);
    const r = rise / risers;
    if (r < RISER[0] || r > RISER[1] || tread < TREAD[0]) continue;
    const run = (risers - 1) * tread;
    if (run <= room) return { risers, tread_m: tread, run_m: run };
  }
  return null;
}

/**
 * Lay out one plan. Returns the plan, or null with a reason when this seed cannot be laid
 * out at all (the caller reseeds).
 */
function layout(building, t, library, year, seed) {
  const R = rng(seed);
  const w = building.width_m, d = building.depth_m, h = building.eave_m;
  const attached = building.row === 'attached';
  const fb = t.front_bays, sb = t.side_bays, n = t.storeys;
  const bw = w / fb, sd = d / sb;
  const zl = (j) => round(-d / 2 + j * sd);            // side bay line j (0 front .. sb back)
  const lv = storeyLevels(t, h);
  const levels = Array.from({ length: n }, (_, i) => ({ index: i, floor_m: round(lv[i]), height_m: round(lv[i + 1] - lv[i]) }));
  const kinds = library.kinds;

  // --- the program ---------------------------------------------------------------
  const left = R.chance(0.5);                          // the stair stands along this flank
  const flank = left ? -w / 2 : w / 2, inward = left ? 1 : -1;
  const sw = round(Math.min(1.05, Math.max(0.8, w * 0.12)));   // flight width
  const hw = round(Math.min(Math.max(sw + 0.9, 1.6), w * 0.42)); // stair hall width
  if (n > 1 && w - hw < 2.2) return { reason: `a ${w} m front leaves no room beside a ${hw} m stair hall` };
  const xHall = [flank, round(flank + inward * hw)].sort((a, b) => a - b);
  const hallInner = round(flank + inward * hw);
  const xFlight = [flank, round(flank + inward * sw)].sort((a, b) => a - b);
  const xPassage = [round(flank + inward * sw), hallInner].sort((a, b) => a - b);
  const frontBays = sb >= 6 ? R.pick([1, 1, 2]) : 1;  // the front room's depth, in side bays
  const backBays = 1;
  const jA = frontBays, jB = sb - backBays;            // the hall runs from line jA to line jB
  if (n > 1 && jB - jA < 2) return { reason: 'too few side bays for a stair hall' };
  const zA = zl(jA), zB = zl(jB);
  const hallLen = zB - zA;

  // Flights: storey k's flight stands at one end of the hall and storey k+1's at the other,
  // so no flight stands over the one below. A hall too short for two runs
  // and a landing takes a dog-leg instead: the flights alternate between the flank strip
  // and the passage strip at one end.
  const flights = [];
  let dogleg = false;
  for (let k = 0; k < n - 1; k++) {
    const rise = levels[k + 1].floor_m - levels[k].floor_m;
    // T-4950: three or more dog-leg flights must turn at both ends.
    // Prefer a legal shorter run over a flight that crowds the end wall.
    const f = (n >= 4 && flightFor(rise, hallLen - 2 * TURN_M))
      || flightFor(rise, hallLen - 2 * EDGE_GAP_M);
    if (!f) return { reason: `no flight of legal risers fits a ${hallLen.toFixed(2)} m hall` };
    flights.push({ k, ...f });
  }
  const longest = Math.max(0, ...flights.map((f) => f.run_m));
  if (n > 2 && 2 * longest + 2 * EDGE_GAP_M + 0.9 > hallLen) dogleg = true;
  const startBack = R.chance(0.7);                    // the first flight at the hall's back end
  // A dog-leg splits the hall into two strips of half its width each.
  const half = round(hw / 2);
  const xDogA = [flank, round(flank + inward * half)].sort((a, b) => a - b);
  const xDogB = [round(flank + inward * half), hallInner].sort((a, b) => a - b);
  if (dogleg && half < 0.75) return { reason: 'the hall is too narrow for a dog-leg' };
  for (const f of flights) {
    // T-4075: a landing off the end walls, as far as the hall allows (house.mjs flightGap); a
    // dog-leg's flights stand level at the end they turn at
    const gap = dogleg ? doglegGap(hallLen, longest, flights.length) : flightGap(hallLen, n <= 2 ? longest : 2 * longest + 0.9, n <= 2 ? 0 : longest - f.run_m);
    const back = dogleg ? startBack : (f.k % 2 === 0) === startBack;
    const z0 = back ? round(zB - gap - f.run_m) : round(zA + gap);
    const xs = dogleg ? (f.k % 2 === 1 ? xDogB : xDogA) : xFlight;
    f.poly = rect(xs[0], z0, xs[1], round(z0 + f.run_m));
    f.z = [z0, round(z0 + f.run_m)];
    f.strip = xs;
    // T-4183: a dog-leg's flights turn at the end they stand level at: the first climbs to it,
    // the next back from it, and so on. Said, not left to the landings (assemble.mjs
    // flightDirection takes the larger one, which sends both flights the same way and strands
    // the floor above wherever the open end's landing is the larger)
    if (dogleg) f.climbs = [0, (f.k % 2 === 0) === startBack ? -1 : 1];
  }

  // Ground: the sales room in front, the back store behind, a counting room partitioned
  // off the back store on the side away from the stair. The sales-room line falls on a
  // side bay line clear of the first flight, which stands wholly in one of the two.
  const f0 = flights[0];
  const kbChoices = [];
  for (let j = 2; j <= sb - 1; j++) {
    const z = zl(j);
    if (!f0 || z <= f0.z[0] + 1e-6 || z >= f0.z[1] - 1e-6) kbChoices.push(j);
  }
  if (!kbChoices.length) return { reason: 'no sales-room depth clears the first flight' };
  const preferred = kbChoices.filter((j) => j >= Math.round(sb * 0.5) && j <= Math.round(sb * 0.75));
  const kb = R.pick(preferred.length ? preferred : kbChoices);
  const zb = zl(kb);
  const groundStairRoom = !f0 ? null : f0.z[0] >= zb - 1e-6 ? 'g_back_store' : 'g_sales';

  const rooms = [];
  const ceiling = (level, kind) => ({
    form: kinds[kind].ceiling.form,
    height_m: round(levels[level].height_m - SLAB_M - (kinds[kind].ceiling.drop_m ?? 0)),
  });
  const room = (id, level, kind, polygon, ceil) => { rooms.push({ id, level, kind, polygon, ceiling: ceil ?? ceiling(level, kind), grade: 'reconstructed', sources: [] }); return id; };

  room('g_sales', 0, 'sales_room', rect(-w / 2, -d / 2, w / 2, zb));
  // The counting room: one front bay wide on the side away from the stair, from the sales
  // room back by one or two side bays, never reaching the back wall and its loading doors.
  let counting = null;
  const rearBays = sb - kb;
  if (rearBays >= 2 && fb >= 2 && R.chance(0.85)) {
    const deep = Math.min(rearBays - 1, R.pick([1, 1, 2]));
    const ze = zl(kb + deep);
    const xc = round(left ? w / 2 - bw : -w / 2 + bw);
    const xs = [xc, left ? w / 2 : -w / 2].sort((a, b) => a - b);
    const overlapsFlight = !!f0 && f0.z[0] < ze && f0.z[1] > zb && xs[0] < xFlight[1] && xs[1] > xFlight[0];
    if (!overlapsFlight && area(rect(xs[0], zb, xs[1], ze)) >= kinds.counting_room.area_m2[0]) counting = { xs, xc, ze };
  }
  if (counting) {
    const { xc, ze } = counting;
    const far = left ? w / 2 : -w / 2, near = left ? -w / 2 : w / 2;
    // The back store wraps the counting room: an L of the rear part.
    const L = [[near, zb], [xc, zb], [xc, ze], [far, ze], [far, d / 2], [near, d / 2]].map(([x, z]) => [round(x), round(z)]);
    room('g_back_store', 0, 'back_store', L);
    room('g_counting', 0, 'counting_room', rect(counting.xs[0], zb, counting.xs[1], ze));
  } else {
    room('g_back_store', 0, 'back_store', rect(-w / 2, zb, w / 2, d / 2));
  }

  // Upper storeys: a front room, the stair hall along the flank, rooms beside it grouped
  // from the side bays, and a back room (the loft, where the hoist door opens).
  const mids = {};
  for (let L = 1; L < n; L++) {
    const p = `f${L}`;
    const work = L === 1 ? 'office' : 'upper_room';
    room(`${p}_front`, L, work, rect(-w / 2, -d / 2, w / 2, zA));
    room(`${p}_hall`, L, 'stair_hall', rect(xHall[0], zA, xHall[1], zB));
    const xs = [hallInner, -flank].sort((a, b) => a - b);
    const groups = [];
    let j = jA;
    while (j < jB) {
      const take = Math.min(jB - j, R.pick([1, 2, 2, 3]));
      groups.push([j, j + take]);
      j += take;
    }
    mids[L] = groups.map(([j0, j1], i) => {
      const id = `${p}_room${i + 1}`;
      room(id, L, work, rect(xs[0], zl(j0), xs[1], zl(j1)));
      return { id, z: [zl(j0), zl(j1)] };
    });
    room(`${p}_back`, L, 'loft', rect(-w / 2, zB, w / 2, d / 2));
  }

  // --- portals -------------------------------------------------------------------
  const portals = [];
  let pn = 0;
  const portal = (kind, a, b, edge, extra = {}) => portals.push({
    id: `p${pn++}`, kind, rooms: [a, b], edge: edge.map(([x, z]) => [round(x), round(z)]),
    sill_m: 0, head_m: 2.2, state: kind === 'window' ? 'fixed' : R.pick(['open', 'closed', 'ajar']),
    grade: 'reconstructed', sources: [], ...extra,
  });
  const along = (z, x0, x1, width) => { const c = (x0 + x1) / 2; return [[c - width / 2, z], [c + width / 2, z]]; };
  const across = (x, z0, z1, width) => { const c = (z0 + z1) / 2; return [[x, c - width / 2], [x, c + width / 2]]; };

  // Ground: sales room to back store, through the part of the line clear of the counting
  // room and the stair.
  {
    let span = [-w / 2, w / 2];
    if (counting) span = left ? [span[0], counting.xc] : [counting.xc, span[1]];
    if (groundStairRoom === 'g_back_store' && f0.z[0] - zb < 0.9) span = left ? [xFlight[1], span[1]] : [span[0], xFlight[0]];
    const wide = R.chance(0.4) && span[1] - span[0] > 2.2;
    portal(wide ? 'archway' : 'doorway', 'g_sales', 'g_back_store', along(zb, span[0] + 0.3, span[1] - 0.3, wide ? 1.6 : 1.0), { head_m: wide ? 2.6 : 2.2 });
  }
  if (counting) {
    portal('doorway', 'g_sales', 'g_counting', along(zb, counting.xs[0], counting.xs[1], 0.85));
    portal('doorway', 'g_back_store', 'g_counting', across(counting.xc, zb + 0.5, counting.ze - 0.2, 0.8));
  }
  for (let L = 1; L < n; L++) {
    const p = `f${L}`;
    // Front and back rooms open off the passage beside the flights.
    portal('doorway', `${p}_hall`, `${p}_front`, along(zA, xPassage[0], xPassage[1], Math.min(0.9, xPassage[1] - xPassage[0] - 0.2)));
    portal('doorway', `${p}_hall`, `${p}_back`, along(zB, xPassage[0], xPassage[1], Math.min(0.9, xPassage[1] - xPassage[0] - 0.2)));
    // Rooms beside the hall: a door from the hall, clear of any flight in the passage.
    const blocked = flights.filter((f) => (f.k === L || f.k === L - 1) && (f.strip[0] === hallInner || f.strip[1] === hallInner)).map((f) => f.z);
    mids[L].forEach((m, i) => {
      let [z0, z1] = [m.z[0] + 0.3, m.z[1] - 0.3];
      for (const [b0, b1] of blocked) {
        if (b0 <= z0 && b1 >= z1) { z0 = z1; break; }
        if (b0 <= z0 && b1 > z0) z0 = b1 + 0.1;
        if (b1 >= z1 && b0 < z1) z1 = b0 - 0.1;
      }
      if (z1 - z0 >= 0.8) portal('doorway', `${p}_hall`, m.id, across(hallInner, z0, z1, 0.85));
      // and from one to the next, a door or a pair of sliding doors
      if (i > 0) {
        const xs = [hallInner, -flank].sort((a, b) => a - b);
        const sliding = R.chance(0.35) && xs[1] - xs[0] > 2.4;
        portal(sliding ? 'sliding_doors' : 'doorway', mids[L][i - 1].id, m.id, along(m.z[0], xs[0] + 0.3, xs[1] - 0.3, sliding ? 1.6 : 0.85), { head_m: sliding ? 2.5 : 2.2 });
      }
    });
    // the last of them opens to the back room as well, so the floor is a loop
    const last = mids[L][mids[L].length - 1];
    const xs = [hallInner, -flank].sort((a, b) => a - b);
    portal('doorway', last.id, `${p}_back`, along(zB, xs[0] + 0.3, xs[1] - 0.3, 0.85));
    // T-4183: a dog-leg's flights fill the hall's width between its landings, so the floor
    // they turn on is reached from one end of the hall only: the front room opens to the first
    // of them too, and the floor is a loop from either end
    if (dogleg) portal('doorway', `${p}_front`, mids[L][0].id, along(zA, xs[0] + 0.3, xs[1] - 0.3, 0.85));
  }

  // Answer every opening drawn outside from the room whose wall it stands in.
  const ex = exteriorOpenings(t, { width_m: w, depth_m: d, eave_m: h, attached });

  // T-4113: a store drawn with a half storey under a gable (kit `half_storey`, where an 1868-9
  // Sanborn sheet reads one) floors its roof as a house does (lib/roof.mjs), its flight rising
  // from a room of the top storey. A flat roof holds no room, and is not asked.
  let under = null;
  if (t.roof !== 'flat') {
    under = layoutRoof({
      t, w, d, h, levels, rooms, portals, flights, kinds, R, room, portal, zl, garret: true,
      openings: ex.openings,
      links: flights.map((f) => [f.k === 0 ? groundStairRoom : `f${f.k}_hall`, `f${f.k + 1}_hall`]),
      roofOpenings: ex.openings.filter((o) => o.floor === n),
      dormerBoxes: [],
    });
    if (under.reason) return under;
    if (under.level) levels.push(under.level);
  }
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

  // Stairs
  const stairs = flights.map((f) => ({
    id: `s${f.k}`,
    from: { level: f.k, room: f.k === 0 ? groundStairRoom : `f${f.k}_hall` },
    to: { level: f.k + 1, room: `f${f.k + 1}_hall` },
    polygon: f.poly, width_m: round(f.strip[1] - f.strip[0]), risers: f.risers, tread_m: f.tread_m,
    ...(f.climbs ? { climbs: f.climbs } : {}),
    grade: 'reconstructed', sources: [],
  }));
  if (under?.stair) stairs.push(under.stair);

  // Lamps, from each kind's recipe: one per so many square metres, at least one a room.
  const lamps = [];
  for (const r of rooms) {
    const recipe = kinds[r.kind].lamps?.[0];
    if (!recipe) continue;
    const count = Math.max(1, Math.round(area(r.polygon) * recipe.per_m2));
    const [cx, cz] = interiorPoint(r.polygon);
    for (let i = 0; i < count; i++) {
      const hung = /pendant/.test(recipe.kind);
      lamps.push({
        id: `${r.id}_lamp${i + 1}`, room: r.id, kind: recipe.kind,
        at: [round(cx), round(levels[r.level].floor_m + (hung ? r.ceiling.height_m - 0.6 : 1.8)), round(cz)],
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
      ...(under ? { under_roof: under.none ?? null } : {}),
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
 * The plan of one building, checked against the contract. Draws again from the next seed
 * (id:1, id:2, …) when a plan cannot be laid out or fails its check.
 * Returns { ok, plan, attempts, errors }: errors are the last attempt's when none passed.
 */
export function generatePlan(building, t, library, { year = library.year, tries = 8, sourceIds, sanborn } = {}) {
  if (!plans(t)) return { ok: false, plan: null, attempts: 0, errors: [`${t.id} is not a shop block with an upper storey`] };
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
