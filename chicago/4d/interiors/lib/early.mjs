// The plan generator for the 1835 town and the 1812 settlement and fort (T-4099).
//
// The 1871 town is built from a kit of templates; the earlier towns are not. Each of their
// buildings is drawn from its own record by one of six archetype generators (frame_dwelling,
// frame_storefront, frame_tavern, log_dwelling, outbuilding, fort_structure), and
// tools/interiors_exteriors.py reads every opening, storey and roof those generators draw
// into interiors/exteriors/<year>.json. This plans an interior from that record, with the
// room library of the year (interiors/library/rooms-1835.json, rooms-1812.json).
//
//   prepare(ex)   the levels and openings a plan must answer, or why the building cannot be
//                 planned as it is drawn (not a building to walk; a wing drawn outside the
//                 record's footprint; every door drawn under 1.9 m or 0.58 m; a storey under
//                 2.5 m floor to floor; an opening in a gable too low to floor).
//   a one-storey building drawn under 2.5 m, or with a light or hay door in a gable too low
//                 to floor, is planned OPEN TO THE ROOF: its one level is the level under its
//                 gable, its rooms ceiled by the rafters, and the gable openings are seen from
//                 the room below. A single-pen cabin or a barn with no floored loft is that.
//   the program   which rooms a building holds comes from its archetype and the record's
//                 `function`: a single-pen cabin's one room, a hall and parlor, a front room
//                 and kitchen, a centre passage with rooms either side, a store with its goods
//                 room behind, a tavern's bar room and dining room below and chambers above,
//                 a barracks' row of squad rooms. Each is tried in order and the next simpler
//                 one taken when its walls cannot stand clear of the openings.
//   partitions    stand only where they meet an outer wall clear of every opening drawn
//                 there, so no wall cuts a window or a door.
//   stairs        a straight flight against an outer wall, clear of the street doors, each
//                 storey's flight where the flight below is not; the flight to the level under
//                 the roof runs along the ridge under 2 m of roof (lib/roof.mjs's rule).
//   rooms         under the roof stand where the roof clears 2.1 m, a visitor's standing height
//                 (owner, 2026-12-08: nothing too low to stand in), along the ridge,
//                 from one gable wall to the other, so the gable lights open from them. A
//                 gable that clears 2.25 m over the top storey is floored as a garret, as
//                 the 1871 houses' are (T-4082), where a flight fits; a one-storey log house
//                 or outbuilding whose loft holds no flight is planned open to the roof.
//
// Seeded by the building's id and drawn again from id:1, id:2, … when a draw fails its check,
// as the 1871 generators are. Frame as docs/INTERIORS.md.

import { validatePlan, SCHEMA, PORTALS } from './plan.mjs';
import { rect, area, interiorPoint, segmentOnEdge, contains } from './geometry.mjs';
import { hashSeed, rng, flightFor } from './generate.mjs';
import { generateCompoundPlan } from './compound.mjs';

export const GENERATOR = 'early-town/1';
export const ARCHETYPES = ['frame_dwelling', 'frame_storefront', 'frame_tavern', 'log_dwelling', 'outbuilding', 'fort_structure'];
const SLAB_M = 0.3;
const ROOF_M = 0.15;
const STAIR_CLEAR_M = 2.0;
const WALK_HEAD_M = 1.9;
const MIN_STOREY_M = 2.5;
const STAND_M = 2.1;         // the clear a visitor stands in, everywhere a room or landing is (owner, 2026-12-08)
const GAP_M = 0.15;          // a flight keeps this far from the corner it starts in
const CLEAR_M = 0.1;         // a partition keeps this far from an opening's edge
const LANDING_M = 0.9;       // the floor kept clear inside a door
const SNAP_M = 0.011;        // a storey read this far under 2.5 m is planned at 2.5 m
const OPEN_LOFT = ['log_dwelling', 'outbuilding'];
const round = (v) => Math.round(v * 1000) / 1000;
// every light a room kind lists (a hearth and a candle both), not only the first
const lampsFor = (kind, material) => (kind.lamps ?? []).filter((l) => !l.materials || l.materials.includes(material));
const seglen = (e) => Math.hypot(e[1][0] - e[0][0], e[1][1] - e[0][1]);

/** Fort kinds that are no building to walk into, and why. */
export const NOT_WALKED = {
  parade: 'the parade and drill ground, an open square, not a building',
  flagstaff: 'the garrison flagstaff, a pole, not a building',
  root_house: 'a root cellar dug into the ground, drawn with no door',
  tower: 'the lighthouse tower, drawn with no door or window',
};

// ------------------------------------------------------------------ what can be planned

/**
 * The levels and openings a plan of this building must answer, in the contract's terms
 * (sills and heads from the floor of the level an opening opens from), or { reason } when
 * the building cannot be planned as it is drawn.
 */
export function prepare(ex, { open: forceOpen = false, garret = false, openTop = false } = {}) {
  // a root house or the lighthouse drawn with its door is walked into (T-4108)
  if (ex.fort_kind && NOT_WALKED[ex.fort_kind] && !ex.openings.some((o) => o.portal === 'street_door')) return { reason: NOT_WALKED[ex.fort_kind] };
  if (ex.function === 'hotel_under_construction') return { reason: 'a hotel frame still building, drawn with no walls or openings' };
  if (ex.footprint.polygon.length !== 4) return { reason: 'an L-shaped or compound footprint, which this generator does not divide' };
  const off = ex.openings.filter((o) => !o.side);
  if (off.length) return { reason: `${off.length} opening${off.length > 1 ? 's' : ''} drawn on a wing outside the record's footprint` };
  const doors = ex.openings.filter((o) => o.portal === 'street_door');
  if (!doors.length) return { reason: 'no door drawn at the ground' };
  // sill and head over the ground floor, which a raised entrance's threshold sets
  const g = ex.levels[0]?.floor_m ?? 0;
  const walkable = (o) => seglen(o.edge) >= PORTALS.street_door.min_w - 1e-9 && o.head_m - g >= WALK_HEAD_M - 1e-9 && o.sill_m - g <= 0.25;
  const small = doors.filter((o) => !walkable(o));
  if (small.length) {
    const o = small[0];
    return { reason: `a door drawn ${(o.head_m - g).toFixed(2)} m high and ${seglen(o.edge).toFixed(2)} m wide, under the ${WALK_HEAD_M} m by ${PORTALS.street_door.min_w} m a visitor walks through` };
  }
  const storeys = ex.levels.filter((l) => !l.roof);
  const under = ex.levels.find((l) => l.roof);
  const unfloored = ex.openings.filter((o) => o.floor === null);
  let levels, open = false;
  // a storey read a hair under 2.5 m (2.49, 2.4996) is the reader's rounding, inside the
  // contract's own 0.02 m between one level's top and the next level's floor
  const low = (l) => l.height_m < MIN_STOREY_M - SNAP_M;
  // a log house or an outbuilding whose one storey is drawn too low to floor a loft over is
  // open to the roof, loft or no loft read in its gable
  const opens = storeys.length === 1 && (forceOpen ? !!under
    : (!under || OPEN_LOFT.includes(ex.archetype)) && (low(storeys[0]) || unfloored.length > 0));
  let ceiling = null;
  if (openTop) {
    // T-4108: the top storey open to the gable over it, ceiled by the rafters, where the
    // gable holds a light no floor under it can reach (the Sauganash's) or a strip too
    // narrow to stand a garret room in (Peck's store): the light opens from the storey
    const t = storeys.length - 1;
    if (t < 1 || ex.roof.form !== 'gable' || !ex.roof.ridge_m) return { reason: 'no gable over an upper storey to open it to' };
    const short = storeys.find(low);
    if (short) return { reason: `storey ${short.index} drawn ${short.height_m.toFixed(2)} m floor to floor, under ${MIN_STOREY_M} m` };
    levels = storeys.map((l, i) => (i < t ? { index: i, floor_m: l.floor_m, height_m: round(Math.max(l.height_m, MIN_STOREY_M)) }
      : { index: i, floor_m: l.floor_m, height_m: round(ex.roof.ridge_m - l.floor_m), roof: 'gable' }));
    if (ex.roof.eave_m - levels[t].floor_m - ROOF_M < STAND_M - 1e-9) return { reason: 'a top storey under eaves too low to stand in, opened to its gable' };
  } else if (opens && ex.roof.form !== 'gable') {
    // a shed's single slope or a pyramid's cap rises from every wall head: the storey is
    // open to it, as high as its top, ceiled by the rafters at the least clear, the eave's
    const h = storeys[0].height_m.toFixed(2);
    if (!(ex.roof.top_m > 0)) return { reason: `one storey drawn ${h} m high under a ${ex.roof.form} roof: too low for a ceiling, with no slope to open it to` };
    ceiling = round(Math.min(ex.roof.eave_m - ROOF_M, ex.roof.top_m - SLAB_M));
    if (ceiling < STAND_M - 1e-9 || ex.roof.top_m < MIN_STOREY_M - SNAP_M) {
      return { reason: `one storey drawn ${h} m high under a ${ex.roof.form} roof ${ex.roof.top_m.toFixed(2)} m at its top: under ${STAND_M} m clear inside` };
    }
    levels = [{ index: 0, floor_m: 0, height_m: round(Math.max(ex.roof.top_m, MIN_STOREY_M)) }];
    open = true;
  } else if (opens) {
    const h = storeys[0].height_m.toFixed(2);
    if (!(ex.roof.ridge_m >= 2.1 + ROOF_M)) {
      return { reason: ex.roof.ridge_m ? `one storey drawn ${h} m high under a ridge ${ex.roof.ridge_m.toFixed(2)} m up: too low for a ceiling, open to the roof or not` : `one storey drawn ${h} m high under a gable the reader could not measure` };
    }
    levels = [{ index: 0, floor_m: 0, height_m: round(ex.roof.ridge_m), roof: 'gable' }];
    open = true;
  } else {
    const short = storeys.find(low);
    if (short) return { reason: `storey ${short.index} drawn ${short.height_m.toFixed(2)} m floor to floor, under ${MIN_STOREY_M} m` };
    if (unfloored.length) return { reason: `${unfloored.length} opening${unfloored.length > 1 ? 's' : ''} in a gable over a storey, under a roof too low to floor` };
    levels = ex.levels.map((l, i) => ({ index: i, floor_m: l.floor_m, height_m: l.roof ? l.height_m : round(Math.max(l.height_m, MIN_STOREY_M)), ...(l.roof ? { roof: l.roof } : {}) }));
    // a garret under a gable that clears a standing height over the top storey (T-4082's rule)
    if (garret) {
      if (under || ex.roof.form !== 'gable' || !ex.roof.ridge_m) return { reason: 'no gable to floor a garret under' };
      const top = levels[levels.length - 1];
      const floor = round(top.floor_m + top.height_m);
      if (ex.roof.ridge_m - floor < 2.1 + ROOF_M) return { reason: 'a roof too low to stand in' };
      levels.push({ index: levels.length, floor_m: floor, height_m: round(ex.roof.ridge_m - floor), roof: 'gable' });
    }
  }
  // a floor under the gable stands a room only where a visitor stands: a strip under the
  // ridge clearing 2.1 m, at least 1.2 m across (a room's least width)
  const top = levels[levels.length - 1];
  // (a one-storey log house or outbuilding is opened to its roof instead, by its caller)
  const opensInstead = !forceOpen && storeys.length === 1 && OPEN_LOFT.includes(ex.archetype);
  if (top.roof && !open && !opensInstead && !openTop) {
    const across = 2 * (ex.roof.ridge_m - top.floor_m - ROOF_M - STAND_M) / Math.tan((ex.roof.pitch_deg * Math.PI) / 180);
    if (across < 1.2) {
      const lit = ex.openings.filter((o) => o.floor === top.index).length;
      return { reason: lit
        ? `${lit} opening${lit > 1 ? 's' : ''} in a gable over a floor that clears ${STAND_M} m over a strip ${Math.max(0, across).toFixed(2)} m across: too narrow to stand a room in`
        : 'a roof too low to stand in' };
    }
  }
  const openings = ex.openings.map((o) => {
    const floor = open ? 0 : openTop ? Math.min(o.floor ?? levels.length - 1, levels.length - 1) : o.floor ?? 0;
    const f = levels[floor].floor_m;
    return { kind: o.kind, portal: o.portal, side: o.side, floor, edge: o.edge, sill_m: round(o.sill_m - f), head_m: round(o.head_m - f) };
  });
  // bays numbered along each side and level, as the outside reads them
  const groups = new Map();
  for (const o of openings) {
    const k = `${o.side}/${o.floor}`;
    (groups.get(k) ?? groups.set(k, []).get(k)).push(o);
  }
  for (const os of groups.values()) {
    os.sort((a, b) => (a.edge[0][0] + a.edge[1][0]) - (b.edge[0][0] + b.edge[1][0]) || (a.edge[0][1] + a.edge[1][1]) - (b.edge[0][1] + b.edge[1][1]));
    os.forEach((o, i) => { o.bay = i; });
  }
  return { levels, open, openings, ceiling, ...(openTop ? { openTop } : {}) };
}

/** The roof's outer height above the base of the walls over a plan point. */
export function roofAt(roof, x, z) {
  const t = Math.tan((roof.pitch_deg * Math.PI) / 180);
  const off = Math.abs((roof.ridge === 'x' ? z : x) - roof.centre);
  return roof.eave_m + (roof.half_span_m - off) * t;
}

// ------------------------------------------------------------------ programs

const has = (lib, ...ks) => ks.find((k) => lib.kinds[k]);
const fn = (ex) => ex.function ?? '';

/**
 * The rooms each level of this building holds: per level, templates in the order tried.
 * A template is { t: single|rowX|rowZ|passage|frontBack, ... kinds }.
 */
function program(ex, P, lib) {
  const K = (...ks) => has(lib, ...ks);
  const f = fn(ex);
  const a = ex.archetype;
  const W = ex.footprint.width_m, D = ex.footprint.depth_m;
  const nStoreys = P.levels.filter((l) => !l.roof).length || 1;
  const many = (kind, span, each) => Array.from({ length: Math.max(1, Math.round(span / each)) }, () => kind);
  let ground, upper, roofKind, scheme;
  const chamberRows = [
    { t: 'passage', hall: K('entry'), left: many(K('chamber'), D, 3.6), right: many(K('chamber'), D, 3.6) },
    { t: 'rowX', kinds: many(K('chamber'), W, 3.6) },
    { t: 'rowZ', kinds: many(K('chamber'), D, 3.6) },
  ];
  if (ex.program) {
    // a wing or ell of a building of several parts (T-4108): its own one room a storey
    const g = K(...ex.program.ground), u = K(...(ex.program.upper ?? ex.program.ground));
    scheme = `part:${g}`;
    ground = [{ t: 'single', kind: g }];
    upper = [{ t: 'single', kind: u }];
    roofKind = K('garret', 'loft_chamber');
  } else if (a === 'outbuilding' || (a === 'log_dwelling' && /stable|blacksmith|tannery|bakery/.test(f))) {
    const kind = /stable|barn/.test(f) ? K('stable_floor')
      : /warehouse|freight|lumber/.test(f) ? K('warehouse_floor', 'store_floor', 'shed_floor')
        : /dwelling|shanty/.test(f) ? K('shanty_room', 'cabin_room')
          : /trading/.test(f) ? K('trade_room')
            : /wash/.test(f) ? K('wash_house', 'shed_floor')
              : /jail/.test(f) ? K('cell', 'shed_floor')
                : /shop|smith|cooper|wright|workshop|carpenter|manufactory|slaughter|packing|bakery|dairy|mill|tannery/.test(f) ? K('work_floor')
                  : K('shed_floor');
    scheme = `outbuilding:${kind}`;
    ground = [{ t: 'single', kind }];
    upper = [{ t: 'single', kind }];
    roofKind = /stable|barn/.test(f) ? K('hay_loft') : K('loft_chamber', 'garret');
  } else if (a === 'fort_structure') {
    const k = ex.fort_kind;
    if (k === 'barracks') {
      scheme = 'fort:barracks';
      ground = [{ t: 'rowX', kinds: many(K('barrack_room'), W, 6.5) }, { t: 'rowX', kinds: many(K('barrack_room'), W, 9) }];
      upper = ground;
    } else if (k === 'quarters') {
      scheme = 'fort:quarters';
      ground = [{ t: 'rowX', kinds: many(K('quarters_room'), W, 4.5) }, { t: 'rowX', kinds: many(K('quarters_room'), W, 6) }];
      upper = ground;
    } else if (k === 'guard') {
      scheme = 'fort:guard';
      ground = [{ t: 'rowX', kinds: [K('guard_room'), K('cell', 'guard_room')] }];
      upper = ground;
    } else if (k === 'sutler') {
      scheme = 'fort:sutler';
      ground = [{ t: 'rowX', kinds: [K('store_room', 'store_floor'), K('goods_room', 'store_floor')] }];
      upper = [{ t: 'single', kind: K('goods_room', 'store_floor') }];
    } else {
      const kind = k === 'blockhouse' ? K('blockhouse_floor') : k === 'artillery' ? K('gun_shed')
        : k === 'tower' ? K('tower_foot', 'store_floor') : k === 'root_house' ? K('root_cellar', 'store_floor') : K('store_floor');
      scheme = `fort:${k}`;
      ground = [{ t: 'single', kind }];
      upper = ground;
    }
    roofKind = K('store_floor', 'garret');
  } else if (a === 'frame_storefront') {
    const warehouse = /warehouse|packing|forwarding/.test(f);
    const residence = /residence|dwelling|lodging|mixed/.test(f);
    if (warehouse) {
      scheme = 'store:warehouse';
      ground = [{ t: 'frontBack', front: K('warehouse_floor'), back: [K('counting_room')], backDeep: 3 }, { t: 'single', kind: K('warehouse_floor') }];
      upper = [{ t: 'single', kind: K('warehouse_floor') }];
    } else {
      scheme = residence ? 'store:residence' : 'store';
      const trade = /tailor|barber|shoemaker|saddlery|butcher|bakery|printing|physician|auction/.test(f);
      ground = [
        { t: 'rowZ', kinds: [K('store_room'), trade ? K('work_floor') : K('goods_room')] },
        { t: 'frontBack', front: K('store_room'), back: [K('goods_room'), K('counting_room')] },
        { t: 'single', kind: K('store_room') },
      ];
      upper = residence
        ? [{ t: 'rowZ', kinds: [K('upper_room'), K('chamber'), K('chamber')] }, { t: 'rowZ', kinds: [K('upper_room'), K('chamber')] }, { t: 'single', kind: K('upper_room') }]
        : [{ t: 'rowZ', kinds: [K('upper_room'), K('goods_room')] }, { t: 'single', kind: K('goods_room') }];
    }
    roofKind = K('garret');
  } else if (a === 'frame_tavern' && !/merchant|professional/.test(f)) {
    scheme = 'tavern';
    ground = [
      { t: 'passage', hall: K('entry'), left: [K('bar_room'), K('kitchen')], right: [K('dining_room'), K('parlor')] },
      { t: 'passage', hall: K('entry'), left: [K('bar_room')], right: [K('dining_room')] },
      { t: 'rowX', kinds: [K('bar_room'), K('dining_room')] },
      { t: 'rowZ', kinds: [K('bar_room'), K('kitchen')] },
      { t: 'single', kind: K('bar_room') },
    ];
    upper = [...chamberRows, { t: 'single', kind: K('chamber') }];
    roofKind = K('garret');
  } else if (a === 'log_dwelling') {
    const big = W * D >= 35 && Math.max(W, D) >= 6.5;
    if (/school/.test(f)) { scheme = 'log:school'; ground = [{ t: 'single', kind: K('school_room', 'cabin_room') }]; }
    else if (/council|meeting/.test(f)) { scheme = 'log:meeting'; ground = [{ t: 'single', kind: K('meeting_room', 'cabin_room') }]; }
    else if (/trading/.test(f)) { scheme = 'log:trading'; ground = [{ t: 'rowX', kinds: [K('trade_room'), K('cabin_room')] }, { t: 'single', kind: K('trade_room') }]; }
    else if (/store/.test(f)) { scheme = 'log:store'; ground = [{ t: 'rowX', kinds: [K('store_room', 'trade_room'), K('cabin_room')] }, { t: 'single', kind: K('store_room', 'trade_room') }]; }
    else if (/tavern|boarding|lodging/.test(f)) { scheme = 'log:tavern'; ground = [{ t: 'rowX', kinds: [K('bar_room', 'hall'), K('hall', 'cabin_room')] }, { t: 'single', kind: K('bar_room', 'cabin_room') }]; }
    else if (big) { scheme = 'log:hall_and_parlor'; ground = [{ t: 'rowX', kinds: [K('hall'), K('parlor')] }, { t: 'single', kind: K('cabin_room') }]; }
    else { scheme = 'log:single_pen'; ground = [{ t: 'single', kind: K('cabin_room') }]; }
    upper = [{ t: 'rowX', kinds: [K('chamber'), K('chamber')] }, { t: 'single', kind: K('chamber') }];
    roofKind = K('loft_chamber');
  } else {
    // a frame house, or a tavern built and used as a house
    if (/church|meeting/.test(f)) { scheme = 'house:meeting'; ground = [{ t: 'single', kind: K('meeting_room', 'hall') }]; }
    else if (/school/.test(f)) { scheme = 'house:school'; ground = [{ t: 'single', kind: K('school_room', 'hall') }]; }
    else if (/one_room/.test(f)) { scheme = 'house:one_room'; ground = [{ t: 'single', kind: K('hall') }]; }
    else if (/deep_plan/.test(f)) {
      scheme = 'house:deep_plan';
      ground = [{ t: 'rowZ', kinds: [K('parlor'), K('kitchen')] }, { t: 'frontBack', front: K('hall'), back: [K('kitchen'), K('chamber')] }, { t: 'single', kind: K('hall') }];
    } else if (/boarding/.test(f)) {
      scheme = 'house:boarding';
      ground = [{ t: 'passage', hall: K('entry'), left: [K('dining_room')], right: [K('parlor'), K('kitchen')] }, { t: 'rowZ', kinds: [K('dining_room'), K('kitchen')] }, { t: 'single', kind: K('dining_room') }];
    } else if (nStoreys >= 2 || /merchant|professional|two_story/.test(f)) {
      scheme = 'house:centre_passage';
      ground = [
        { t: 'passage', hall: K('entry'), left: [K('parlor'), K('kitchen')], right: [K('sitting_room'), K('chamber')] },
        { t: 'passage', hall: K('entry'), left: [K('parlor')], right: [K('sitting_room')] },
        { t: 'rowX', kinds: [K('parlor'), K('hall')] },
        { t: 'rowZ', kinds: [K('parlor'), K('kitchen')] },
        { t: 'single', kind: K('hall') },
      ];
    } else if (W * D < 24) { scheme = 'house:one_room'; ground = [{ t: 'single', kind: K('hall') }]; }
    else {
      scheme = 'house:hall_and_parlor';
      ground = [{ t: 'rowX', kinds: [K('hall'), K('parlor')] }, { t: 'rowZ', kinds: [K('hall'), K('kitchen')] }, { t: 'single', kind: K('hall') }];
    }
    upper = [...chamberRows, { t: 'single', kind: K('chamber') }];
    roofKind = K('garret');
  }
  const last = (ts) => ts[ts.length - 1];
  const withSingle = (ts) => (last(ts).t === 'single' ? ts : [...ts, { t: 'single', kind: (ts[0].kinds ?? [ts[0].front ?? ts[0].hall])[0] }]);
  return {
    scheme,
    perLevel: P.levels.map((lv, i) => {
      if (lv.roof && !P.open && !P.openTop) return [{ t: 'garret', kind: roofKind }];
      return withSingle(i === 0 ? ground : upper);
    }),
  };
}

// ------------------------------------------------------------------ layout

function boxPoly(b) { return rect(round(b.x0), round(b.z0), round(b.x1), round(b.z1)); }
const boxOf = (poly) => {
  const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]);
  return { x0: Math.min(...xs), z0: Math.min(...zs), x1: Math.max(...xs), z1: Math.max(...zs) };
};
const inter = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);

function layout(ex, P, lib, year, seed) {
  const R = rng(seed);
  const W = ex.footprint.width_m, D = ex.footprint.depth_m;
  const X0 = -W / 2, X1 = W / 2, Z0 = -D / 2, Z1 = D / 2;
  const kinds = lib.kinds;
  const levels = P.levels;
  const n = levels.length;
  const roof = ex.roof;
  const prog = program(ex, P, lib);
  const ops = (L) => P.openings.filter((o) => o.floor === L);
  const walls = (L) => {
    const w = { front: [], back: [], left: [], right: [] };
    for (const o of ops(L)) {
      const b = boxOf(o.edge);
      if (o.side === 'front' || o.side === 'back') w[o.side].push([b.x0, b.x1, o]);
      else w[o.side].push([b.z0, b.z1, o]);
    }
    return w;
  };
  const W_ = levels.map((_, L) => walls(L));
  const clear = (L, x, z) => roofAt(roof, x, z) - levels[L].floor_m - ROOF_M;

  // ---- stairs: one flight a pair of storeys, bottom up
  const flights = [];
  for (let L = 0; L + 1 < n; L++) {
    const rise = levels[L + 1].floor_m - levels[L].floor_m;
    const toRoof = !!levels[L + 1].roof && !P.openTop;
    const cands = [];
    if (toRoof) {
      // along the ridge, under STAIR_CLEAR_M of roof over the whole flight
      const along = roof.ridge === 'x';
      const len = along ? W : D;
      const f = flightFor(rise, len - 2 * GAP_M);
      if (!f) return { reason: `no flight of legal risers fits along the ${len.toFixed(2)} m ridge` };
      for (const fw of [0.8, 0.75]) for (const shift of [0, -0.2, 0.2, -0.4, 0.4]) for (const end of [0, 1]) {
        const c0 = roof.centre + shift - fw / 2, c1 = c0 + fw;
        const a0 = end ? (along ? X1 : Z1) - GAP_M - f.run_m : (along ? X0 : Z0) + GAP_M;
        const b = along ? { x0: a0, x1: a0 + f.run_m, z0: c0, z1: c1 } : { x0: c0, x1: c1, z0: a0, z1: a0 + f.run_m };
        if (b.x0 < X0 - 1e-9 || b.x1 > X1 + 1e-9 || b.z0 < Z0 - 1e-9 || b.z1 > Z1 + 1e-9) continue;
        const corners = [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1]];
        if (corners.some(([x, z]) => clear(L + 1, x, z) < STAIR_CLEAR_M)) continue;
        cands.push({ b, f, fw, pen: Math.abs(shift) + R.next() * 0.1 });
      }
    } else {
      for (const fw of [0.9, 0.8]) for (const side of ['left', 'right', 'back', 'front']) for (const end of [0, 1]) {
        const along = side === 'front' || side === 'back';
        const len = along ? W : D;
        const f = flightFor(rise, len - 2 * GAP_M);
        if (!f) continue;
        const a0 = end ? (along ? X1 : Z1) - GAP_M - f.run_m : (along ? X0 : Z0) + GAP_M;
        let b;
        if (side === 'left') b = { x0: X0, x1: X0 + fw, z0: a0, z1: a0 + f.run_m };
        else if (side === 'right') b = { x0: X1 - fw, x1: X1, z0: a0, z1: a0 + f.run_m };
        else if (side === 'front') b = { x0: a0, x1: a0 + f.run_m, z0: Z0, z1: Z0 + fw };
        else b = { x0: a0, x1: a0 + f.run_m, z0: Z1 - fw, z1: Z1 };
        cands.push({ b, f, fw, side, pen: (side === 'front' ? 1 : 0) + R.next() * 0.5 });
      }
    }
    // clear of every walked door's landing on both levels, and of the flight below
    const ok = cands.filter((c) => {
      if (L > 0 && flights[L - 1] && inter(c.b.x0, c.b.x1, flights[L - 1].b.x0, flights[L - 1].b.x1) > 1e-6
        && inter(c.b.z0, c.b.z1, flights[L - 1].b.z0, flights[L - 1].b.z1) > 1e-6) return false;
      for (const LL of [L, L + 1]) for (const o of ops(LL)) {
        if (!PORTALS[o.portal].walk) {
          // a window behind the flight: a cost, not a bar
          continue;
        }
        const e = boxOf(o.edge);
        const land = o.side === 'front' ? { x0: e.x0 - 0.2, x1: e.x1 + 0.2, z0: Z0, z1: Z0 + LANDING_M }
          : o.side === 'back' ? { x0: e.x0 - 0.2, x1: e.x1 + 0.2, z0: Z1 - LANDING_M, z1: Z1 }
            : o.side === 'left' ? { x0: X0, x1: X0 + LANDING_M, z0: e.z0 - 0.2, z1: e.z1 + 0.2 }
              : { x0: X1 - LANDING_M, x1: X1, z0: e.z0 - 0.2, z1: e.z1 + 0.2 };
        if (inter(c.b.x0, c.b.x1, land.x0, land.x1) > 1e-6 && inter(c.b.z0, c.b.z1, land.z0, land.z1) > 1e-6) return false;
      }
      // a window the flight stands across, on its own wall
      if (c.side) for (const LL of [L, L + 1]) for (const [a0, a1] of W_[LL][c.side]) {
        const [b0, b1] = c.side === 'front' || c.side === 'back' ? [c.b.x0, c.b.x1] : [c.b.z0, c.b.z1];
        if (inter(a0, a1, b0, b1) > 0) c.pen += 0.6;
      }
      return true;
    });
    if (!ok.length) return { reason: `no flight from level ${L} to ${L + 1} stands clear of the doors and the flight below` };
    ok.sort((p, q) => p.pen - q.pen);
    const pick = ok[Math.min(ok.length - 1, Math.floor(R.next() * Math.min(3, ok.length)))];
    flights.push({ L, ...pick, b: { x0: round(pick.b.x0), x1: round(pick.b.x1), z0: round(pick.b.z0), z1: round(pick.b.z1) } });
  }
  const flightsAt = (L) => flights.filter((f) => f.L === L || f.L + 1 === L);

  // ---- partitions
  const cutX = (L, c, za, zb) => {   // a wall x = c from za to zb
    if (Math.abs(za - Z0) < 1e-6 && W_[L].front.some(([a, b]) => c > a - CLEAR_M && c < b + CLEAR_M)) return false;
    if (Math.abs(zb - Z1) < 1e-6 && W_[L].back.some(([a, b]) => c > a - CLEAR_M && c < b + CLEAR_M)) return false;
    return !flightsAt(L).some((f) => c > f.b.x0 + 1e-6 && c < f.b.x1 - 1e-6 && inter(za, zb, f.b.z0, f.b.z1) > 1e-6);
  };
  const cutZ = (L, c, xa, xb) => {   // a wall z = c from xa to xb
    if (Math.abs(xa - X0) < 1e-6 && W_[L].left.some(([a, b]) => c > a - CLEAR_M && c < b + CLEAR_M)) return false;
    if (Math.abs(xb - X1) < 1e-6 && W_[L].right.some(([a, b]) => c > a - CLEAR_M && c < b + CLEAR_M)) return false;
    return !flightsAt(L).some((f) => c > f.b.z0 + 1e-6 && c < f.b.z1 - 1e-6 && inter(xa, xb, f.b.x0, f.b.x1) > 1e-6);
  };
  // the feasible position nearest a jittered target in [lo, hi]
  const place = (lo, hi, target, ok) => {
    if (hi < lo) return null;
    let best = null;
    for (let v = lo; v <= hi + 1e-9; v += 0.05) {
      const c = round(v);
      if (ok(c) && (best === null || Math.abs(c - target) < Math.abs(best - target))) best = c;
    }
    return best;
  };
  const minw = (k) => Math.max(kinds[k].min_width_m, 1.2);
  const jit = () => 0.85 + R.next() * 0.3;
  const row = (L, ks, a0, a1, cut, other0, other1) => {
    // split [a0, a1] into ks.length spans with walls that `cut` allows; returns the cuts
    const cuts = [];
    let prev = a0;
    for (let i = 0; i < ks.length - 1; i++) {
      const rest = ks.slice(i + 1).reduce((s, k) => s + minw(k), 0);
      const target = prev + ((a1 - prev) / (ks.length - i)) * jit();
      const c = place(prev + minw(ks[i]), a1 - rest, target, (v) => cut(L, v, other0, other1));
      if (c === null) return null;
      cuts.push(c);
      prev = c;
    }
    return [a0, ...cuts, a1];
  };
  const build = (L, T) => {
    if (T.t === 'single') return [{ kind: T.kind, b: { x0: X0, z0: Z0, x1: X1, z1: Z1 } }];
    if (T.t === 'rowX') {
      const xs = row(L, T.kinds, X0, X1, cutX, Z0, Z1);
      return xs && T.kinds.map((kind, i) => ({ kind, b: { x0: xs[i], x1: xs[i + 1], z0: Z0, z1: Z1 } }));
    }
    if (T.t === 'rowZ') {
      const zs = row(L, T.kinds, Z0, Z1, cutZ, X0, X1);
      return zs && T.kinds.map((kind, i) => ({ kind, b: { x0: X0, x1: X1, z0: zs[i], z1: zs[i + 1] } }));
    }
    if (T.t === 'frontBack') {
      const deep = T.backDeep ?? D * (0.4 + 0.1 * R.next());
      const k = place(Z0 + Math.max(minw(T.front), 2.4), Z1 - Math.max(...T.back.map(minw)), Z1 - deep, (v) => cutZ(L, v, X0, X1));
      if (k === null) return null;
      const xs = row(L, T.back, X0, X1, cutX, k, Z1);
      if (!xs) return null;
      return [{ kind: T.front, b: { x0: X0, x1: X1, z0: Z0, z1: k } },
        ...T.back.map((kind, i) => ({ kind, b: { x0: xs[i], x1: xs[i + 1], z0: k, z1: Z1 } }))];
    }
    if (T.t === 'passage') {
      // the passage holds the front door where this level has one; else it stands mid-width
      const door = ops(L).find((o) => o.side === 'front' && o.portal === 'street_door');
      const pw = 1.1 + R.next() * 0.5;
      const lo = door ? Math.max(...door.edge.map((p) => p[0])) + CLEAR_M - pw : -pw / 2 - 0.3;
      const hi = door ? Math.min(...door.edge.map((p) => p[0])) - CLEAR_M : -pw / 2 + 0.3;
      const lw = Math.max(...T.left.map(minw), 2.4), rw = Math.max(...T.right.map(minw), 2.4);
      const c1 = place(Math.max(lo, X0 + lw), Math.min(hi, X1 - rw - pw), -pw / 2 + (R.next() - 0.5) * 0.4,
        (v) => cutX(L, v, Z0, Z1) && cutX(L, round(v + pw), Z0, Z1));
      if (c1 === null) return null;
      const c2 = round(c1 + pw);
      if (c2 > X1 - rw) return null;
      const zl = row(L, T.left, Z0, Z1, cutZ, X0, c1);
      const zr = row(L, T.right, Z0, Z1, (LL, v, a, b) => cutZ(LL, v, a, b), c2, X1);
      if (!zl || !zr) return null;
      return [{ kind: T.hall, b: { x0: c1, x1: c2, z0: Z0, z1: Z1 } },
        ...T.left.map((kind, i) => ({ kind, b: { x0: X0, x1: c1, z0: zl[i], z1: zl[i + 1] } })),
        ...T.right.map((kind, i) => ({ kind, b: { x0: c2, x1: X1, z0: zr[i], z1: zr[i + 1] } }))];
    }
    if (T.t === 'garret') {
      // along the ridge where the roof clears the knee wall, gable wall to gable wall
      const t = Math.tan((roof.pitch_deg * Math.PI) / 180);
      // a room stands only where a visitor stands: the knee wall is at standing height
      // (a millimetre inside it, so the rounded outline stays where a visitor stands)
      const reach = roof.half_span_m - (levels[L].floor_m + STAND_M + ROOF_M - roof.eave_m) / t - 0.002;
      if (reach <= 0) return null;
      const along = roof.ridge === 'x';
      const lo = Math.max(along ? Z0 : X0, roof.centre - reach), hi = Math.min(along ? Z1 : X1, roof.centre + reach);
      if (hi - lo < 1.2) return null;
      const b = along ? { x0: X0, x1: X1, z0: lo, z1: hi } : { x0: lo, x1: hi, z0: Z0, z1: Z1 };
      const long = along ? W : D;
      if (long >= 6.5 && R.chance(0.7)) {
        // two rooms, a wall across the ridge clear of the flight
        // and far enough from the flight's ends that a door in it keeps clear of the flight
        const far = (v) => flightsAt(L).every((f) => (along ? [f.b.x0, f.b.x1] : [f.b.z0, f.b.z1]).every((e) => Math.abs(v - e) >= 0.7));
        const cut = along ? (v) => far(v) && cutX(L, v, b.z0, b.z1) : (v) => far(v) && cutZ(L, v, b.x0, b.x1);
        const a0 = along ? X0 : Z0, a1 = along ? X1 : Z1;
        const c = place(a0 + 2.4, a1 - 2.4, (a0 + a1) / 2 + (R.next() - 0.5), cut);
        if (c !== null) {
          return along
            ? [{ kind: T.kind, b: { ...b, x1: c } }, { kind: T.kind, b: { ...b, x0: c } }]
            : [{ kind: T.kind, b: { ...b, z1: c } }, { kind: T.kind, b: { ...b, z0: c } }];
        }
      }
      return [{ kind: T.kind, b }];
    }
    return null;
  };

  const rooms = [];
  const portals = [];
  let pn = 0;
  const portal = (kind, a, b, edge, extra = {}) => portals.push({
    id: `p${pn++}`, kind, rooms: [a, b], edge: edge.map(([x, z]) => [round(x), round(z)]),
    sill_m: 0, head_m: 2.0, state: R.pick(['open', 'closed', 'ajar']),
    grade: 'reconstructed', sources: [], ...extra,
  });
  const ceilingOf = (L, kind, b) => {
    if (P.ceiling) return { form: 'sloped', height_m: P.ceiling };
    if (levels[L].roof) {
      // the highest clear over the room: at its point nearest the ridge
      const cx = roof.ridge === 'z' ? Math.max(b.x0, Math.min(b.x1, roof.centre)) : (b.x0 + b.x1) / 2;
      const cz = roof.ridge === 'x' ? Math.max(b.z0, Math.min(b.z1, roof.centre)) : (b.z0 + b.z1) / 2;
      return { form: 'sloped', height_m: round(Math.min(clear(L, cx, cz), levels[L].height_m - ROOF_M)) };
    }
    return { form: kinds[kind].ceiling.form, height_m: round(levels[L].height_m - SLAB_M - (kinds[kind].ceiling.drop_m ?? 0)) };
  };
  const used = [];
  for (let L = 0; L < n; L++) {
    let got = null, which = null;
    for (const T of prog.perLevel[L]) {
      const rs = build(L, T);
      if (!rs) continue;
      const fine = rs.every((r) => {
        const k = kinds[r.kind];
        const w = Math.min(r.b.x1 - r.b.x0, r.b.z1 - r.b.z0);
        return w >= Math.min(k.min_width_m, 1.2) - 1e-6 && (r.b.x1 - r.b.x0) * (r.b.z1 - r.b.z0) >= Math.max(1.2, Math.min(k.area_m2[0], 3));
      });
      if (fine) { got = rs; which = T.t; break; }
    }
    if (!got) return { reason: `no room layout of level ${L} stands clear of its openings and flights` };
    used.push(which);
    const pre = L === 0 ? 'g' : levels[L].roof && !P.open && !P.openTop ? 'r' : `f${L}`;
    got.forEach((r, i) => {
      const poly = boxPoly(r.b);
      rooms.push({ id: `${pre}${i + 1}`, level: L, kind: r.kind, polygon: poly, ceiling: ceilingOf(L, r.kind, r.b), grade: 'reconstructed', sources: [], _b: r.b });
    });
  }
  const at = (L) => rooms.filter((r) => r.level === L);

  // every flight in one room at its foot and one at its head
  const fpoly = (f) => rect(f.b.x0, f.b.z0, f.b.x1, f.b.z1);
  const roomHolding = (L, poly) => at(L).find((r) => contains(r.polygon, poly));
  const stairs = [];
  for (const f of flights) {
    const a = roomHolding(f.L, fpoly(f)), b = roomHolding(f.L + 1, fpoly(f));
    if (!a || !b) return { reason: `the flight from level ${f.L} stands across a wall` };
    stairs.push({
      id: `s${f.L}`, from: { level: f.L, room: a.id }, to: { level: f.L + 1, room: b.id },
      polygon: fpoly(f), width_m: f.fw, risers: f.f.risers, tread_m: f.f.tread_m,
      grade: 'reconstructed', sources: [],
    });
  }

  // the outside answered, from the room whose wall each opening stands in
  const entries = [];
  for (const o of P.openings) {
    const r = at(o.floor).find((rm) => segmentOnEdge(o.edge, rm.polygon, 0.01));
    if (!r) return { reason: `no room's wall holds the ${o.kind} on the ${o.side}, level ${o.floor}` };
    portal(o.portal, r.id, 'outside', o.edge, {
      sill_m: o.sill_m, head_m: o.head_m, state: o.portal === 'window' ? 'fixed' : 'closed',
      exterior: { side: o.side, floor: o.floor, bay: o.bay },
    });
    if (o.portal === 'street_door') entries.push({ room: r.id, join: o.kind === 'join' });
  }
  // a part of a building of several (T-4108) is entered by its own doors, or else by its
  // first door from the next part, so its rooms are one tree reached from the street
  const own = entries.filter((e) => !e.join);
  const seeds = entries.some((e) => e.join) ? (own.length ? own : entries.slice(0, 1)) : entries;

  // doors between rooms: a tree from the street doors (ground) or the stair head (above)
  for (let L = 0; L < n; L++) {
    const rs = at(L);
    const reached = new Set(L === 0
      ? seeds.map((e) => e.room)
      : stairs.filter((s) => s.to.level === L).map((s) => s.to.room));
    if (!reached.size) return { reason: `nothing on level ${L} is reached from the street or a stair` };
    const keepOut = flightsAt(L).map((f) => f.b);
    const doorOn = (A, B) => {
      const a = A._b, b = B._b;
      let seg = null;
      if (Math.abs(a.x1 - b.x0) < 1e-6 || Math.abs(b.x1 - a.x0) < 1e-6) {
        const x = Math.abs(a.x1 - b.x0) < 1e-6 ? a.x1 : a.x0;
        const lo = Math.max(a.z0, b.z0), hi = Math.min(a.z1, b.z1);
        if (hi - lo >= 0.9) seg = { axis: 'x', at: x, lo, hi };
      } else if (Math.abs(a.z1 - b.z0) < 1e-6 || Math.abs(b.z1 - a.z0) < 1e-6) {
        const z = Math.abs(a.z1 - b.z0) < 1e-6 ? a.z1 : a.z0;
        const lo = Math.max(a.x0, b.x0), hi = Math.min(a.x1, b.x1);
        if (hi - lo >= 0.9) seg = { axis: 'z', at: z, lo, hi };
      }
      if (!seg) return null;
      const dw = Math.min(0.85, seg.hi - seg.lo - 0.2);
      if (dw < PORTALS.doorway.min_w) return null;
      // under a roof a door stands where it clears a door's head
      const opts = [];
      for (let v = seg.lo + 0.1; v + dw <= seg.hi - 0.1 + 1e-9; v += 0.05) opts.push(v);
      const target = seg.lo + (seg.hi - seg.lo - dw) * R.next();
      opts.sort((p, q) => Math.abs(p - target) - Math.abs(q - target));
      for (const v of opts) {
        const e = seg.axis === 'x' ? [[seg.at, v], [seg.at, v + dw]] : [[v, seg.at], [v + dw, seg.at]];
        const land = seg.axis === 'x' ? { x0: seg.at - 0.6, x1: seg.at + 0.6, z0: v, z1: v + dw } : { x0: v, x1: v + dw, z0: seg.at - 0.6, z1: seg.at + 0.6 };
        if (keepOut.some((k) => inter(k.x0, k.x1, land.x0, land.x1) > 1e-6 && inter(k.z0, k.z1, land.z0, land.z1) > 1e-6)) continue;
        if (levels[L].roof) {
          const mids = e.map(([x, z]) => roofAt(roof, x, z) - levels[L].floor_m - ROOF_M);
          if (Math.min(...mids) < WALK_HEAD_M) continue;
        }
        return e;
      }
      return null;
    };
    let grew = true;
    while (grew && reached.size < rs.length) {
      grew = false;
      for (const B of R.next() < 0.5 ? rs : [...rs].reverse()) {
        if (reached.has(B.id)) continue;
        for (const A of rs) {
          if (!reached.has(A.id)) continue;
          const e = doorOn(A, B);
          if (!e) continue;
          const wide = seglen(e) >= PORTALS.sliding_doors.min_w;
          portal(wide && kinds[A.kind] === kinds[B.kind] ? 'sliding_doors' : 'doorway', A.id, B.id, e, { head_m: 2.0 });
          reached.add(B.id);
          grew = true;
          break;
        }
      }
    }
    if (reached.size < rs.length) return { reason: `a room on level ${L} has no door it can be reached by` };
  }

  // lamps from the year's library
  const lamps = [];
  for (const r of rooms) {
    for (const recipe of lampsFor(kinds[r.kind], ex.construction)) {
    const count = Math.max(1, Math.round(area(r.polygon) * recipe.per_m2));
    const [cx, cz] = interiorPoint(r.polygon);
    const y = recipe.kind === 'hearth_fire' ? 0.4 : 1.0;
    for (let i = 0; i < count; i++) {
      lamps.push({ id: `${r.id}_lamp${lamps.filter((l) => l.room === r.id).length + 1}`, room: r.id, kind: recipe.kind, at: [round(cx), round(levels[r.level].floor_m + y), round(cz)], tags: recipe.tags });
    }
    }
  }
  for (const r of rooms) delete r._b;

  return {
    plan: {
      schema: SCHEMA,
      building: ex.id,
      year,
      kit: ex.archetype,
      library: lib.id,
      generator: GENERATOR,
      scheme: prog.scheme,
      layouts: used,
      open_to_roof: P.open,
      ...(P.openTop ? { top_open_to_roof: true } : {}),
      seed,
      attached: false,
      footprint: { width_m: W, depth_m: D, eave_m: ex.wall_height_m },
      grade: 'reconstructed',
      liberty: 'L-interiors-generated-4055',
      sources: [],
      levels, rooms, portals, stairs, slots: [], lamps, fittings: [],
    },
    openings: P.openings,
  };
}

/**
 * The plan of one 1835 or 1812 building, from its record in interiors/exteriors/<year>.json,
 * checked against the contract and its own outside. Returns { ok, plan, attempts, errors,
 * drawn }: `drawn` is set (and no plan is tried) when the building cannot be planned as it is
 * drawn; `errors` are the last attempt's when no draw passed.
 */
export function generateEarlyPlan(ex, library, { year = library.year, tries = 12, sourceIds } = {}) {
  if (!ARCHETYPES.includes(ex.archetype)) return { ok: false, plan: null, attempts: 0, errors: [], drawn: `${ex.archetype} is not an archetype this generator plans` };
  // a building of several rectangles, each planned as its own part and joined (T-4108)
  if (Array.isArray(ex.parts)) return generateCompoundPlan(ex, library, { year, tries, sourceIds });
  const P = prepare(ex);
  if (P.reason) return openTopOr(ex, library, year, tries, sourceIds, { ok: false, plan: null, attempts: 0, errors: [], drawn: P.reason });
  // a garret where the roof is high enough to stand in, as the 1871 houses have (T-4082);
  // where no flight up fits under 2 m of it, the roof stays unfloored
  const G = !P.open && !P.levels.some((l) => l.roof) ? prepare(ex, { garret: true }) : { reason: 'a level under the roof already' };
  if (!G.reason) {
    const g = tryPlans(ex, G, library, year, tries, sourceIds);
    if (g.ok) return g;
  }
  let got = tryPlans(ex, P, library, year, tries, sourceIds);
  // a one-storey building whose loft has no room for a flight under 2 m of roof is planned
  // open to the roof instead, its loft unfloored and its gable lights seen from below
  const open = !got.ok && !P.open && P.levels.length === 2 && P.levels[1].roof ? prepare(ex, { open: true }) : null;
  if (open && !open.reason) {
    const again = tryPlans(ex, open, library, year, tries, sourceIds);
    if (again.ok) return { ...again, attempts: got.attempts + again.attempts };
  }
  return got.ok ? got : openTopOr(ex, library, year, tries, sourceIds, got);
}

// The last resort of a building of two storeys or more that no plan above answers: its top
// storey open to the gable (T-4108). Tried only where every other plan failed, so a building
// planned before is planned as it was.
function openTopOr(ex, library, year, tries, sourceIds, failed) {
  const T = prepare(ex, { openTop: true });
  if (T.reason) return failed;
  const got = tryPlans(ex, T, library, year, tries, sourceIds);
  return got.ok ? { ...got, attempts: (failed.attempts ?? 0) + got.attempts } : failed;
}

function tryPlans(ex, P, library, year, tries, sourceIds) {
  let errors = [];
  for (let k = 0; k < tries; k++) {
    const seed = hashSeed(k === 0 ? ex.id : `${ex.id}:${k}`);
    const out = layout(ex, P, library, year, seed);
    if (!out.plan) { errors = [out.reason]; continue; }
    const v = validatePlan(out.plan, { openings: out.openings, sourceIds });
    if (v.ok) return { ok: true, plan: out.plan, attempts: k + 1, errors: [], openings: out.openings };
    errors = v.errors;
  }
  return { ok: false, plan: null, attempts: tries, errors };
}
