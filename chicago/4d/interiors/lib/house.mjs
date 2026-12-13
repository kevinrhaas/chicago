// The plan generator for a house or cottage (T-4081): timber_cottage, timber_house,
// timber_hip, brick_cottage, brick_rowhouse, brick_mansard and villa_hip.
//
// The outside draws a house's front door in its middle front bay and its back door in the
// middle back bay, with windows in every other bay (lib/exterior.mjs). Two plans fit that:
//
//   centre_hall    a hall the width of the middle bay runs from the front door to the
//                  kitchen, with the stair in it and rooms on both sides. It needs a house
//                  wide enough for rooms of 2.4 m on either side of the hall.
//   front_parlour  the front door opens into a parlor the width of the house, as in the
//                  city's narrow cottages. Behind it a side hall along one flank holds the
//                  stair (or, in a one-storey cottage, there is no hall and the rooms run
//                  one behind another), and the kitchen spans the back.
//
// A side hall entered from the street needs the front door drawn in a flank bay of the
// front, which the outside does not draw; that plan waits for the outside to offer it.
// The level under the roof is lib/roof.mjs (T-4082).
//
// The seed is the building's id, so the same house always gets the same plan; a plan that
// fails its check is drawn again from the next seed. Frame as in lib/generate.mjs: x across
// the width (+X), z from the front at -depth/2 to the back at +depth/2.

import { exteriorOpenings, levels as storeyLevels, round, formOf, dormers } from './exterior.mjs';
import { layoutRoof } from './roof.mjs';
import { validatePlan, SCHEMA } from './plan.mjs';
import { segmentOnEdge, rect, area, interiorPoint } from './geometry.mjs';
import { hashSeed, rng, flightFor } from './generate.mjs';
import { sanbornLift } from './sanborn.mjs';
import { layShapes } from './shapes.mjs';

export const GENERATOR = 'house/1';
const SLAB_M = 0.3;
const EDGE_GAP_M = 0.15;      // a flight stands this far off its hall's end walls
// T-4075 (Kevin, 2026-12-11: "staircase entries can't be walked because you block the staircase
// with a door or partition"): where the hall is long enough, a flight's foot stands a landing off
// the end wall, so one walks onto it straight, not edging in from the side past the door.
export const LANDING_M = 0.9;

/**
 * How far a flight stands off its hall's end wall: a full landing where the hall allows,
 * else half of what is left (so both ends of a flight share it), never under EDGE_GAP_M.
 * `used` is the length the hall's flights take: one run, or two and the 0.9 m between;
 * `spare` is what a flight shorter than the longest leaves at its own end.
 */
export function flightGap(len, used, spare = 0) {
  return round(Math.min(LANDING_M, Math.max(EDGE_GAP_M, (len - used) / 2) + spare));
}
/**
 * A dog-leg's flights stand level at the end they turn at, close to its wall unless a full
 * landing fits at both ends: the turn's way across from one strip to the other is the
 * open floor at the far end, and a part landing there would leave which way each flight
 * climbs to chance (assemble.mjs flightDirection), stranding the floors above.
 */
export function doglegGap(len, longest) {
  return longest + 2 * LANDING_M <= len ? LANDING_M : EDGE_GAP_M;
}
const DOOR_CLEAR_M = 1.4;     // and this far back from the front door in a centre hall
const PASSAGE_M = 0.9;        // clear width beside a flight

/** Which buildings this generator plans: every kit that is not a shop, warehouse or works. */
export const plans = (t) => !t.shop && !t.warehouse && !t.factory;

/** The lamp a kind lights a room with in a house of this material (gas in brick and stone). */
export function lampFor(kind, material) {
  const ls = kind.lamps ?? [];
  return ls.find((l) => l.materials?.includes(material)) ?? ls.find((l) => !l.materials) ?? null;
}

/**
 * Flights for every storey, placed in a hall strip [xs] between zLo and zHi. Storey k's
 * flight stands at one end and storey k+1's at the other, so none stands over the one
 * below; a hall too short for that takes a dog-leg in two half-width strips.
 * xFlight: the strip a straight flight takes; dog: [stripA, stripB] for a dog-leg.
 */
export function placeFlights(levels, zLo, zHi, xFlight, dog, R) {
  const n = levels.length;
  const len = zHi - zLo;
  const flights = [];
  for (let k = 0; k < n - 1; k++) {
    const rise = levels[k + 1].floor_m - levels[k].floor_m;
    const f = flightFor(rise, len - 2 * EDGE_GAP_M);
    if (!f) return { reason: `no flight of legal risers fits a ${len.toFixed(2)} m hall` };
    flights.push({ k, ...f });
  }
  const longest = Math.max(0, ...flights.map((f) => f.run_m));
  const dogleg = n > 2 && 2 * longest + 2 * EDGE_GAP_M + 0.9 > len;
  if (dogleg && !dog) return { reason: 'the hall is too narrow for a dog-leg' };
  const startBack = R.chance(0.6);
  for (const f of flights) {
    // a dog-leg's flights stand level at the end they turn at; straight flights share the hall
    const gap = dogleg ? doglegGap(len, longest) : flightGap(len, n <= 2 ? longest : 2 * longest + 0.9, n <= 2 ? 0 : longest - f.run_m);
    const back = dogleg ? startBack : (f.k % 2 === 0) === startBack;
    const z0 = back ? round(zHi - gap - f.run_m) : round(zLo + gap);
    const xs = dogleg ? dog[f.k % 2] : xFlight;
    f.poly = rect(xs[0], z0, xs[1], round(z0 + f.run_m));
    f.z = [z0, round(z0 + f.run_m)];
    f.strip = xs;
  }
  return { flights, dogleg };
}

/**
 * The part of a wall [z0, z1] at x a door may take, clear of the flights that stand
 * against that wall; null when less than `need` metres is left.
 */
function clearOf(flights, x, z0, z1, need = 0.8) {
  const against = flights.filter((f) => Math.abs(f.strip[0] - x) < 1e-6 || Math.abs(f.strip[1] - x) < 1e-6);
  // the longest run of the wall that no flight touches
  const cuts = against.map((f) => f.z).sort((a, b) => a[0] - b[0]);
  let best = null, at = z0;
  for (const [b0, b1] of [...cuts, [z1, z1]]) {
    const e = Math.min(b0 - 0.1, z1);
    if (e - at >= need && (!best || e - at > best[1] - best[0])) best = [at, e];
    at = Math.max(at, b1 + 0.1);
  }
  return best;
}

function layout(building, t, library, year, seed, { garret = true, roomy = false } = {}) {
  const R = rng(seed);
  const w = building.width_m, d = building.depth_m, h = building.eave_m;
  const attached = building.row === 'attached';
  const fb = t.front_bays, sb = t.side_bays, n = t.storeys;
  const bw = w / fb, sd = d / sb;
  const zl = (j) => round(-d / 2 + j * sd);
  const lv = storeyLevels(t, h);
  const levels = Array.from({ length: n }, (_, i) => ({ index: i, floor_m: round(lv[i]), height_m: round(lv[i + 1] - lv[i]) }));
  const kinds = library.kinds;
  for (const k of ['house_hall', 'parlor', 'sitting_room', 'dining_room', 'kitchen', 'chamber']) {
    if (!kinds[k]) return { reason: `the library has no ${k}` };
  }
  if (sb < 3) return { reason: `${sb} side bays leave no room between the front room and the kitchen` };

  const mid = Math.floor(fb / 2);
  const xa = round(-w / 2 + mid * bw), xb = round(-w / 2 + (mid + 1) * bw);
  const zK = zl(sb - 1);                             // the kitchen's front wall
  const canCentre = xa + w / 2 >= kinds.parlor.min_width_m && w / 2 - xb >= kinds.parlor.min_width_m
    && bw >= (n > 1 ? 0.8 + PASSAGE_M : kinds.house_hall.min_width_m + 0.2);
  const scheme = canCentre && R.chance(fb > 3 ? 0.85 : 0.6) ? 'centre_hall' : 'front_parlour';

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
  const along = (z, x0, x1, width) => { const c = (x0 + x1) / 2; return [[c - width / 2, z], [c + width / 2, z]]; };
  const across = (x, z0, z1, width) => { const c = (z0 + z1) / 2; return [[x, c - width / 2], [x, c + width / 2]]; };
  const door = (a, b, edge) => portal('doorway', a, b, edge);
  let flights = [];
  let stairRoom = null;                             // the ground room a flight stands in

  if (scheme === 'centre_hall') {
    // --- centre hall ---------------------------------------------------------------
    const sw = round(Math.min(1.0, Math.max(0.8, bw * 0.42)));
    const onLeft = R.chance(0.5);                    // the flight stands against this wall of the hall
    const xFlight = onLeft ? [xa, round(xa + sw)] : [round(xb - sw), xb];
    const xPass = onLeft ? [round(xa + sw), xb] : [xa, round(xb - sw)];
    const halfX = round((xa + xb) / 2);
    const dog = bw / 2 >= 0.75 ? [[xa, halfX], [halfX, xb]] : null;
    // A chamber over the front end of the hall upstairs, where the hall is long enough to
    // keep the stair behind it.
    const hallChamber = n > 1 && sb >= 4 && bw >= kinds.chamber.min_width_m && R.chance(0.4);
    const zUp = hallChamber ? zl(1) : round(-d / 2);  // the upper hall's front wall
    if (n > 1) {
      const zLo = hallChamber ? zUp : round(-d / 2 + DOOR_CLEAR_M);
      const out = placeFlights(levels, zLo, zK, xFlight, dog, R);
      if (!out.flights) return out;
      flights = out.flights;
      stairRoom = 'g_hall';
    }
    // Each side splits into a front and a back room on a side bay line.
    const split = () => zl(R.pick(Array.from({ length: sb - 2 }, (_, i) => i + 1)));
    const zL = split(), zR = split();
    const sides = [
      { s: 'l', xs: [round(-w / 2), xa], wall: xa, z: zL },
      { s: 'r', xs: [xb, round(w / 2)], wall: xb, z: zR },
    ];
    // Ground kinds: a parlor in front on one side, a sitting room or chamber on the other;
    // behind, a dining room (next the kitchen) and a chamber or sitting room.
    const parlorLeft = R.chance(0.5), diningLeft = R.chance(0.5);
    const ground = {
      lf: parlorLeft ? 'parlor' : (n > 1 ? 'sitting_room' : 'chamber'),
      rf: parlorLeft ? (n > 1 ? 'sitting_room' : 'chamber') : 'parlor',
      lb: diningLeft ? 'dining_room' : (n > 1 && R.chance(0.5) ? 'sitting_room' : 'chamber'),
      rb: diningLeft ? (n > 1 && R.chance(0.5) ? 'sitting_room' : 'chamber') : 'dining_room',
    };
    for (let L = 0; L < n; L++) {
      const p = L === 0 ? 'g' : `f${L}`;
      const hallZ0 = L === 0 ? round(-d / 2) : zUp;
      room(`${p}_hall`, L, 'house_hall', rect(xa, hallZ0, xb, zK));
      if (L > 0 && hallChamber) {
        room(`${p}_hall_chamber`, L, 'chamber', rect(xa, round(-d / 2), xb, zUp));
        door(`${p}_hall`, `${p}_hall_chamber`, along(zUp, xPass[0], xPass[1], Math.min(0.85, xPass[1] - xPass[0] - 0.1)));
      }
      room(`${p}_back`, L, L === 0 ? 'kitchen' : 'chamber', rect(round(-w / 2), zK, round(w / 2), round(d / 2)));
      // the hall opens to the back room through the passage beside the flight
      const px = n > 1 ? xPass : [xa, xb];
      door(`${p}_hall`, `${p}_back`, along(zK, px[0], px[1], Math.min(0.9, px[1] - px[0] - 0.1)));
      const here = flights.filter((f) => f.k === L || f.k === L - 1);
      for (const { s, xs, wall, z } of sides) {
        const front = room(`${p}_${s}f`, L, L === 0 ? ground[`${s}f`] : 'chamber', rect(xs[0], round(-d / 2), xs[1], z));
        const back = room(`${p}_${s}b`, L, L === 0 ? ground[`${s}b`] : 'chamber', rect(xs[0], z, xs[1], zK));
        let reached = 0;
        for (const [id, z0, z1] of [[front, -d / 2, z], [back, z, zK]]) {
          const c = clearOf(here, wall, z0 + 0.3, z1 - 0.3, 0.85);
          if (c) { door(`${p}_hall`, id, across(wall, c[0], c[1], 0.85)); reached++; }
        }
        // front room to back room: double parlors open wide; a door otherwise, and always
        // where one of the two has no door to the hall
        const kf = rooms.find((r) => r.id === front).kind, kb = rooms.find((r) => r.id === back).kind;
        const wide = L === 0 && ['parlor', 'sitting_room'].includes(kf) && ['parlor', 'sitting_room', 'dining_room'].includes(kb) && xs[1] - xs[0] >= 2.6;
        if (wide && R.chance(0.6)) portal('sliding_doors', front, back, along(z, xs[0] + 0.3, xs[1] - 0.3, Math.min(1.8, xs[1] - xs[0] - 0.8)), { head_m: 2.5 });
        else if (reached < 2 || R.chance(0.4)) door(front, back, along(z, xs[0] + 0.3, xs[1] - 0.3, 0.85));
        // the dining room serves from the kitchen
        if (L === 0 && kb === 'dining_room') door(back, `${p}_back`, along(zK, xs[0] + 0.3, xs[1] - 0.3, 0.85));
      }
    }
  } else {
    // --- front parlour ---------------------------------------------------------------
    const left = R.chance(0.5);                      // the side hall stands along this flank
    const flank = round(left ? -w / 2 : w / 2), inward = left ? 1 : -1;
    const sw = round(Math.min(1.0, Math.max(0.8, w * 0.13)));
    const needHall = n > 1 || (w >= 1.1 + kinds.chamber.min_width_m + 1.0 && R.chance(0.45));
    const hw = round(n > 1 ? Math.max(sw + PASSAGE_M, 1.7) : R.between(1.0, 1.25));
    const hallInner = round(flank + inward * hw);
    const xHall = [flank, hallInner].sort((a, b) => a - b);
    const xRooms = [hallInner, -flank].sort((a, b) => a - b);
    const xFlight = [flank, round(flank + inward * sw)].sort((a, b) => a - b);
    const xPass = [round(flank + inward * sw), hallInner].sort((a, b) => a - b);
    const half = round(hw / 2);
    const dog = half >= 0.75 ? [[flank, round(flank + inward * half)].sort((a, b) => a - b), [round(flank + inward * half), hallInner].sort((a, b) => a - b)] : null;
    if (needHall && xRooms[1] - xRooms[0] < kinds.chamber.min_width_m) return { reason: `a ${w} m front leaves no room beside a ${hw} m hall` };
    const jA = sb >= 5 && R.chance(0.3) ? 2 : 1;
    const zA = zl(jA);
    if (sb - 1 - jA < 1) return { reason: 'too few side bays between the parlor and the kitchen' };
    if (n > 1) {
      const out = placeFlights(levels, zA, zK, xFlight, dog, R);
      if (!out.flights) return out;
      flights = out.flights;
      stairRoom = 'g_hall';
    }
    const hallPass = n > 1 ? xPass : xHall;
    const groups = () => {
      const gs = [];
      let j = jA;
      while (j < sb - 1) { const take = Math.min(sb - 1 - j, R.pick(roomy ? [2, 2, 2] : [1, 1, 2])); gs.push([zl(j), zl(j + take)]); j += take; }
      return gs;
    };
    const gGroups = groups();
    for (let L = 0; L < n; L++) {
      const p = L === 0 ? 'g' : `f${L}`;
      const front = room(`${p}_front`, L, L === 0 ? 'parlor' : 'chamber', rect(round(-w / 2), round(-d / 2), round(w / 2), zA));
      const back = room(`${p}_back`, L, L === 0 ? 'kitchen' : 'chamber', rect(round(-w / 2), zK, round(w / 2), round(d / 2)));
      const gs = L === 0 ? gGroups : groups();
      // the middle rooms: ground, a sitting room in front and a dining room next the
      // kitchen (chambers in a cottage, its last room a dining room); upstairs, chambers
      const kindAt = (i) => {
        if (L > 0) return 'chamber';
        if (i === gs.length - 1) return R.chance(n > 1 ? 0.8 : 0.5) ? 'dining_room' : (n > 1 ? 'sitting_room' : 'chamber');
        return n > 1 && i === 0 ? 'sitting_room' : 'chamber';
      };
      if (needHall) {
        room(`${p}_hall`, L, 'house_hall', rect(xHall[0], zA, xHall[1], zK));
        door(`${p}_hall`, front, along(zA, hallPass[0], hallPass[1], Math.min(0.9, hallPass[1] - hallPass[0] - 0.1)));
        door(`${p}_hall`, back, along(zK, hallPass[0], hallPass[1], Math.min(0.9, hallPass[1] - hallPass[0] - 0.1)));
        const here = flights.filter((f) => f.k === L || f.k === L - 1);
        const ids = gs.map(([z0, z1], i) => {
          const id = room(`${p}_room${i + 1}`, L, kindAt(i), rect(xRooms[0], z0, xRooms[1], z1));
          const c = clearOf(here, hallInner, z0 + 0.3, z1 - 0.3, 0.85);
          if (c) door(`${p}_hall`, id, across(hallInner, c[0], c[1], 0.85));
          return { id, z0, z1, hallDoor: !!c };
        });
        // the rooms open one to the next, and the last to the back room, so none is
        // left behind a flight
        ids.forEach((m, i) => {
          if (i > 0 && (!m.hallDoor || !ids[i - 1].hallDoor || R.chance(0.5))) door(ids[i - 1].id, m.id, along(m.z0, xRooms[0] + 0.3, xRooms[1] - 0.3, 0.85));
        });
        const last = ids[ids.length - 1];
        if (!last.hallDoor || (L === 0 && rooms.find((r) => r.id === last.id).kind === 'dining_room') || R.chance(0.3)) {
          door(last.id, back, along(zK, xRooms[0] + 0.3, xRooms[1] - 0.3, 0.85));
        }
        if (!ids[0].hallDoor) door(front, ids[0].id, along(zA, xRooms[0] + 0.3, xRooms[1] - 0.3, 0.85));
      } else {
        // a cottage without a hall: the rooms run one behind another, each door off the
        // same flank, as in a railroad flat
        const side = R.chance(0.5) ? -1 : 1;
        const dx = round(side * (w / 2 - 0.3 - 0.45));
        let prev = front;
        gs.forEach(([z0, z1], i) => {
          const id = room(`${p}_room${i + 1}`, L, kindAt(i), rect(round(-w / 2), z0, round(w / 2), z1));
          door(prev, id, [[dx - 0.425, z0], [dx + 0.425, z0]]);
          prev = id;
        });
        door(prev, back, [[dx - 0.425, zK], [dx + 0.425, zK]]);
      }
    }
  }

  const ex = exteriorOpenings(t, { width_m: w, depth_m: d, eave_m: h, attached });

  // The level under the roof, where the drawn roof holds one (lib/roof.mjs).
  const sx = w / t.width_m, sz = d / t.depth_m;
  const under = layoutRoof({
    t, w, d, h, levels, rooms, portals, flights, kinds, R, room, portal, zl, garret,
    openings: ex.openings,
    links: flights.map((f) => [f.k === 0 ? stairRoom : `f${f.k}_hall`, `f${f.k + 1}_hall`]),
    roofOpenings: ex.openings.filter((o) => o.floor === n),
    dormerBoxes: dormers(t).map((b) => ({ x: [b.x[0] * sx, b.x[1] * sx], z: [b.z[0] * sz, b.z[1] * sz] })),
  });
  if (under.reason) return under;
  let roofStair = null;
  if (under.level) { levels.push(under.level); roofStair = under.stair; }

  // T-4080: rooms that are not boxes (lib/shapes.mjs): wide openings between double parlours,
  // coves, closets and chimney breasts, drawn from their own seed so the rest plans as before
  layShapes({ rooms, portals, openings: ex.openings, levels, storeys: n, kinds, material: t.material, w,
    stairs: [...flights.map((f) => f.poly), ...(roofStair ? [roofStair.polygon] : [])], R: rng(hashSeed(`${seed}:shapes`)) });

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

  const stairs = flights.map((f) => ({
    id: `s${f.k}`,
    from: { level: f.k, room: f.k === 0 ? stairRoom : `f${f.k}_hall` },
    to: { level: f.k + 1, room: `f${f.k + 1}_hall` },
    polygon: f.poly, width_m: round(f.strip[1] - f.strip[0]), risers: f.risers, tread_m: f.tread_m,
    grade: 'reconstructed', sources: [],
  }));
  if (roofStair) stairs.push(roofStair);

  // Lamps: gas where a brick or stone house would have had it laid on, an oil lamp
  // otherwise; one per so many square metres, at least one a room.
  const lamps = [];
  for (const r of rooms) {
    const recipe = lampFor(kinds[r.kind], t.material);
    if (!recipe) continue;
    const count = Math.max(1, Math.round(area(r.polygon) * recipe.per_m2));
    const [cx, cz] = interiorPoint(r.polygon);
    const y = /pendant/.test(recipe.kind) ? r.ceiling.height_m - 0.6 : /bracket/.test(recipe.kind) ? 1.8 : 0.8;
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
      under_roof: under.none ?? null,   // why no room stands under the roof, when none does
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
 * The plan of one house, checked against the contract. Draws again from the next seed
 * (id:1, id:2, …) when a plan cannot be laid out or fails its check.
 * Returns { ok, plan, attempts, errors }: errors are the last attempt's when none passed.
 */
export function generateHousePlan(building, t, library, { year = library.year, tries = 16, sourceIds, sanborn } = {}) {
  if (!plans(t)) return { ok: false, plan: null, attempts: 0, errors: [`${t.id} is not a house`] };
  t = formOf(t, building);   // T-4102: the size variant the town draws it with
  let errors = [];
  for (let k = 0; k < tries; k++) {
    const seed = hashSeed(k === 0 ? building.id : `${building.id}:${k}`);
    // the last draw leaves the roof unfloored when no draw before it found its flight a room
    // T-4102: a cottage whose half storey is lit by a gable window must floor it, so after
    // half its draws it lays its middle rooms two bays long, where a flight up fits
    const out = layout(building, t, library, year, seed, { garret: k < tries - 1 || tries === 1, roomy: !!t.gable_window && k >= tries / 2 });
    if (!out.plan) { errors = [out.reason]; continue; }
    // T-4085: with the 1868-9 Sanborn readings' index, a sheet that agrees lifts the plan
    const plan = sanborn ? sanbornLift(out.plan, building, t, sanborn) : out.plan;
    const v = validatePlan(plan, { openings: out.openings, sourceIds });
    if (v.ok) return { ok: true, plan, attempts: k + 1, errors: [] };
    errors = v.errors;
  }
  return { ok: false, plan: null, attempts: tries, errors };
}
