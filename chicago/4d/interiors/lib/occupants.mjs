/**
 * occupants.mjs — people indoors (T-4094) and who comes to the door (T-4095).
 *
 * The tickets: "Extend people's days to interior places" (acceptance: nobody stands in a wall or
 * furniture; a census of people indoors), and "Knock or call at a closed door and someone from the
 * household or shop comes to it" (acceptance: a smoke assertion on the slice building).
 *
 * Pure: plain data in, plain data out, no three.js and no DOM, so it runs in the entry job
 * (door.mjs prepareEntry, on a worker) and in Node. Three steps:
 *
 *   castOf(plan)            WHO belongs to a building, from what its plan says its rooms are: a
 *                           household where it has a kitchen, chambers or a parlour (a man, a
 *                           woman, children by the chambers, a servant in a genteel house), and a
 *                           business by its rooms of work (a shopkeeper and clerks for a sales
 *                           room by its floor, a bookkeeper for a counting room, a clerk an
 *                           office, hands at the work tables and benches, a porter for the store
 *                           rooms and lofts). Each is given one of the 1871 town's own routines
 *                           (data/humans/inside_1871.json `routines`, T-3690: a tradesman_shop
 *                           serves within from eight, a woman cooks the Sunday dinner), so the
 *                           people inside keep the hours the people outside keep.
 *   placesOf(plan, bake, cast)   WHERE each can stand, once a building: in every room their day
 *                           can put them, a stand on free floor of the dressed plan's held walk
 *                           (dress.mjs holdDressing: every standing piece already held off as a
 *                           wall is), at their work (behind the counter, before the desk or the
 *                           bench, at the stove, round the table) where it is free, else on the
 *                           room's free floor away from its doors; a body (BODY_R_M) clear of
 *                           every wall, piece and flight by DISC_M more than the walk's own
 *                           0.2 m, out of every doorway and street-door aisle, and APART_M from
 *                           anyone else who could stand in that room at any hour. And for each
 *                           street door, where whoever answers it stands, inside, clear of the
 *                           leaf's swing.
 *   occupantsAt(people, routines, date, hour)   WHO is where NOW: each one's routine read at the
 *                           hour (the scene's own date: 8 October 1871 is the Sunday the routines
 *                           write; any other Sunday is read as it; another day is a working day),
 *                           in at home or at work in this building, abed, or out and away.
 *   answerAt(people, here, portal)   WHO comes to a street door knocked at, and after how long:
 *                           a servant first, then the woman of the house, the shop's or office's
 *                           people, the man; a child only with nobody else in; nobody when the
 *                           building is empty (a shut store on a Sunday). The wait is the walk
 *                           to the door from where they are (ANSWER), longer from bed.
 *
 * Reconstructed throughout (the liberty the routines carry, L-town-people-1871): which people a
 * room kind holds, how many, and where in it they stand are ours, bounded by the room library's
 * kinds and the period kit's pieces; seeded by the building's id, so a harness sees the same
 * people at the same hour on every load.
 */

import { CLEAR_M } from './walk.mjs';
import { slotCells, doorKeep } from './furnish.mjs';

export const OCCUPANTS = 'interior-people/1';
/** A standing body's radius (renderers/web/js/humans.js BODY_R_M). */
export const BODY_R_M = 0.3;
/** Every walkable cell of the held walk under a stand's disc of this radius: a body 0.35 m off any wall or standing piece. */
export const DISC_M = 0.15;
/** Two people who can stand in one room at once stand at least this far apart (m, centre to centre). */
export const APART_M = 0.8;
/** Nobody stands nearer than this to a walked opening of their room (the doorways kept clear). */
export const DOORWAY_M = 0.75;
/** Nor this near a flight's treads (its foot and head kept clear). */
export const FLIGHT_M = 0.5;
/** A stand at work is the free cell nearest its station within this (m), else the room's free floor. */
export const SNAP_M = 1.0;
/** Every this many cells is tried for a stand on a room's free floor. */
export const STRIDE = 2;
/** The answer at a door: a knock heard (base_s), the walk to it at pace_mps, a level's flight
 *  climbed in level_s, getting up out of bed abed_s more; never quicker than min_s nor longer than
 *  max_s. Reconstructed. */
export const ANSWER = Object.freeze({ base_s: 2.5, pace_mps: 1.1, level_s: 4, abed_s: 12, min_s: 3, max_s: 30 });
/** The one Sunday the routines write (T-3690: the scene's own day, 8 October 1871). */
export const SUNDAY = '1871-10-08';
/** Where whoever answers stands: this far inside the door's middle, off the open leaf by LEAF_CLEAR_M. */
export const DOOR_IN_M = 0.9;
export const LEAF_CLEAR_M = 0.4;

const WALK = 1;

/** The roles a building's rooms give it: its routine, a label for the door, who it is, and the
 *  order they answer a knock in (lower first). */
export const ROLES = Object.freeze({
  shopkeeper: { routine: 'tradesman_shop', label: 'the shopkeeper', sex: 'm', answers: 3 },
  shop_clerk: { routine: 'tradesman_shop', label: 'a clerk', sex: 'm', answers: 2 },
  shop_girl: { routine: 'woman_trade_shop', label: 'a shop girl', sex: 'f', answers: 2 },
  bookkeeper: { routine: 'tradesman_office', label: 'the bookkeeper', sex: 'm', answers: 4 },
  office_clerk: { routine: 'tradesman_office', label: 'a clerk', sex: 'm', answers: 4 },
  principal: { routine: 'gentleman_office', label: 'a gentleman of the office', sex: 'm', answers: 5 },
  hand: { routine: 'workman_works', label: 'a hand', sex: 'm', answers: 5 },
  seamstress: { routine: 'woman_trade_works', label: 'a seamstress', sex: 'f', answers: 4 },
  foreman: { routine: 'tradesman_works', label: 'the foreman', sex: 'm', answers: 4 },
  porter: { routine: 'workman_town', label: 'the porter', sex: 'm', answers: 3 },
  head: { routine: 'tradesman', label: 'the man of the house', sex: 'm', answers: 3 },
  gentleman: { routine: 'gentleman', label: 'the master of the house', sex: 'm', answers: 4 },
  wife: { routine: 'woman', label: 'the woman of the house', sex: 'f', answers: 1 },
  lady: { routine: 'lady', label: 'the lady of the house', sex: 'f', answers: 2 },
  servant: { routine: 'servant', label: 'the servant', sex: 'f', answers: 0 },
  son: { routine: 'lad', label: 'a son of the house', sex: 'm', answers: 6 },
  daughter: { routine: 'girl', label: 'a daughter of the house', sex: 'f', answers: 6 },
  child: { routine: 'child', label: 'a child', sex: 'c', answers: 9 },
});

/** The rooms a household lives in, and the rooms of work by what is done there. */
const HOME_KINDS = new Set(['kitchen', 'chamber', 'parlor', 'sitting_room', 'dining_room']);
const STORE_KINDS = ['back_store', 'loft', 'warehouse_floor', 'basement_store', 'stable_floor', 'tack_room',
  'hoist_floor', 'hay_loft', 'carriage_floor'];   // T-4079's rooms of work too
/** T-4079's floors where hands work: the factory floor, the forge and the boiler room. */
const WORK_FLOORS = ['work_floor', 'factory_floor', 'forge_floor', 'boiler_room'];
/** Where each kind of room puts a person to work, by the pieces of its furnishing groups:
 *  `side` front (where the piece faces), back (behind it: a counter), or both (round a table). */
const STATIONS = Object.freeze({
  sales_room: { groups: ['counter_run'], side: 'back', off: 0.5 },
  counting_room: { groups: ['standing_desk', 'letter_press', 'safe'], side: 'front', off: 0.45 },
  office: { groups: ['office_desk'], side: 'front', off: 0.5 },
  upper_room: { groups: ['work_tables'], side: 'both', off: 0.5 },
  work_floor: { groups: ['workbench'], side: 'front', off: 0.5 },
  kitchen: { groups: ['cook_stove', 'kitchen_table', 'sink_bench'], side: 'front', off: 0.5 },
  dining_room: { groups: ['dining_table'], side: 'both', off: 0.55 },
  parlor: { groups: ['center_table', 'parlor_suite'], side: 'front', off: 0.6 },
  sitting_room: { groups: ['work_table', 'rocking_chair', 'settee'], side: 'front', off: 0.6 },
  back_store: { groups: ['rack_shelving', 'crates_and_barrels'], side: 'front', off: 0.6 },
  loft: { groups: ['rack_shelving', 'crates_and_barrels', 'hoist_tackle'], side: 'front', off: 0.6 },
  warehouse_floor: { groups: ['platform_scale', 'rack_shelving', 'crates_and_barrels'], side: 'front', off: 0.6 },
  basement_store: { groups: ['crates_and_barrels', 'furnace'], side: 'front', off: 0.6 },
  stable_floor: { groups: ['manger', 'feed_bin', 'horse_stalls'], side: 'front', off: 0.6 },
  tack_room: { groups: ['bench', 'saddle_rack'], side: 'front', off: 0.5 },
  // T-4079's rooms of work
  factory_floor: { groups: ['machines', 'workbench'], side: 'front', off: 0.5 },
  forge_floor: { groups: ['anvil', 'forge_or_stove', 'workbench'], side: 'front', off: 0.6 },
  boiler_room: { groups: ['boiler_and_engine', 'coal_bin'], side: 'front', off: 0.7 },
  hoist_floor: { groups: ['hoist_gear', 'crates_and_barrels', 'rack_shelving'], side: 'front', off: 0.6 },
  hay_loft: { groups: ['hay', 'hay_chute'], side: 'front', off: 0.6 },
  carriage_floor: { groups: ['carriages', 'water_trough'], side: 'front', off: 0.6 },
});

// --- small pieces -------------------------------------------------------------------------------

function hashOf(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}
/** A seeded unit number for `key` (FNV-1a into mulberry32's last step), as human-days.js seeds. */
export function unit(key) {
  let t = (hashOf(key) + 0x6d2b79f5) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const area = (poly) => {
  let a = 0;
  for (let i = 0; i < poly.length; i++) { const [x0, z0] = poly[i], [x1, z1] = poly[(i + 1) % poly.length]; a += x0 * z1 - x1 * z0; }
  return Math.abs(a) / 2;
};
const centroid = (poly) => {
  let x = 0, z = 0;
  for (const p of poly) { x += p[0]; z += p[1]; }
  return [x / poly.length, z / poly.length];
};
function segDist(px, pz, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / L2)) : 0;
  return Math.hypot(px - (a[0] + dx * t), pz - (a[1] + dz * t));
}
const layerKeyOf = (r) => `${r.part ?? ''}#${r.level}`;
const r3 = (v) => Math.round(v * 1000) / 1000;
/** Degrees counterclockwise from +X in the plan (furnish.mjs facing_deg) of a plan direction. */
const facingOf = (dx, dz) => ((Math.atan2(dz, dx) * 180 / Math.PI) + 360) % 360;

// --- who --------------------------------------------------------------------------------------

/**
 * The people of a building, from its plan's rooms: [{ id, role, routine, label, sex, answers,
 * home (lives here), work (works here), rooms: { work, meal, chores, evening, rest } (room ids,
 * first choice first) }]. Seeded by the plan's building id.
 */
export function castOf(plan, { seed = plan?.building ?? '' } = {}) {
  const rooms = plan?.rooms ?? [];
  const of = (kind) => rooms.filter((r) => r.kind === kind);
  const ids = (list) => list.map((r) => r.id);
  const cast = [];
  const add = (role, extra) => {
    const R = ROLES[role];
    cast.push({ id: `${role}_${cast.length + 1}`, role, routine: R.routine, label: R.label, sex: R.sex, answers: R.answers,
      home: false, work: false, rooms: {}, ...extra });
  };
  const pick = (key, a, b) => (unit(`${seed}:${key}`) < 0.5 ? a : b);

  // the household
  const homeRooms = rooms.filter((r) => HOME_KINDS.has(r.kind));
  const sales = of('sales_room');
  if (homeRooms.length) {
    const kitchen = ids(of('kitchen')), dining = ids(of('dining_room')), parlor = ids(of('parlor')), sitting = ids(of('sitting_room'));
    const beds = of('chamber').length + of('attic_chamber').length + of('garret').length;
    const genteel = parlor.length > 0 && dining.length > 0 && beds >= 3;
    const anyHome = ids(homeRooms);
    const sit = [...sitting, ...parlor, ...kitchen, ...dining, ...anyHome];
    const evening = [...(genteel ? parlor : []), ...sitting, ...parlor, ...kitchen, ...dining, ...anyHome];
    const familyMeal = [...(genteel ? dining : []), ...kitchen, ...dining, ...sitting, ...anyHome];
    const cookMeal = [...kitchen, ...dining, ...sitting, ...anyHome];
    const uniq = (list) => [...new Set(list)];
    const home = (cook) => ({ meal: uniq(cook ? cookMeal : familyMeal), chores: uniq(cook ? [...kitchen, ...sit] : sit),
      evening: uniq(evening), rest: uniq(cook ? [...kitchen, ...sit] : sit) });
    // a shop with the family over or behind it: the man keeps the shop
    if (sales.length) add('shopkeeper', { home: true, work: true, rooms: { ...home(false), work: ids(sales) } });
    else add(genteel ? 'gentleman' : 'head', { home: true, rooms: home(false) });
    add(genteel ? 'lady' : 'wife', { home: true, rooms: home(!genteel) });
    const children = Math.max(0, Math.min(3, beds - 1 - (genteel ? 1 : 0)));
    for (let i = 0; i < children; i++) {
      const u = unit(`${seed}:child${i}`);
      add(u < 0.4 ? 'child' : u < 0.7 ? 'daughter' : 'son', { home: true, rooms: home(false) });
    }
    if (genteel) add('servant', { home: true, rooms: home(true) });
  }

  // the business
  const work = (role, room, also = []) => add(role, { work: true, rooms: { work: [room.id, ...also] } });
  sales.forEach((r, i) => {
    const sameKind = ids(sales).filter((x) => x !== r.id);
    if (i > 0 || !homeRooms.length) work('shopkeeper', r, sameKind);
    const clerks = Math.max(i === 0 && !homeRooms.length ? 1 : 0, Math.min(3, Math.floor(area(r.polygon) / 30)));
    for (let k = 0; k < clerks; k++) work(pick(`${r.id}:clerk${k}`, 'shop_clerk', 'shop_girl'), r, sameKind);
  });
  for (const r of of('counting_room')) work('bookkeeper', r);
  of('office').forEach((r) => work(pick(`${r.id}:office`, 'office_clerk', 'principal'), r));
  for (const r of of('upper_room')) {
    const n = Math.max(1, Math.min(3, Math.floor(area(r.polygon) / 15)));
    for (let k = 0; k < n; k++) work(pick(`${r.id}:hand${k}`, 'seamstress', 'hand'), r);
  }
  const floors = rooms.filter((r) => WORK_FLOORS.includes(r.kind));
  if (floors.length) work('foreman', floors[0], ids(floors).slice(1));
  for (const r of floors) {
    const n = Math.max(1, Math.min(4, Math.floor(area(r.polygon) / 20)));
    for (let k = 0; k < n; k++) work('hand', r);
  }
  // the store rooms, lofts, warehouse floors and stables: a porter a floor, three at most
  const stores = rooms.filter((r) => STORE_KINDS.includes(r.kind));
  const byLevel = new Map();
  for (const r of stores) { const k = layerKeyOf(r); if (!byLevel.has(k)) byLevel.set(k, r); }
  [...byLevel.values()].slice(0, 3).forEach((r) => work('porter', r, ids(stores).filter((x) => x !== r.id)));
  return cast;
}

// --- where ------------------------------------------------------------------------------------

/** What of a dressed plan stands on the floor where a body would be: slots and fittings that
 *  are more than a rug and reach a standing body's height. */
function standing(plan) {
  const out = [];
  for (const s of [...(plan.slots ?? []), ...(plan.fittings ?? [])]) {
    if (!Array.isArray(s.at) || !Array.isArray(s.footprint) || !(s.height_m > 0.05)) continue;
    const lift = s.mount_m ?? s.base_m ?? 0;
    if (lift > 1.75 || lift + s.height_m < 0.02) continue;
    out.push(s);
  }
  return out;
}

/**
 * Where everyone of `cast` can stand in each room their day can put them, and where whoever
 * answers each street door stands: { schema, cast, stands: { personId: { roomId: stand } },
 * doors: { portalId: stand }, failures: [{ person, why }], misses: [...] }. A stand is { room,
 * level, key, at: [x, z], floor_m (over the base), facing_deg (furnish.mjs's sense), by }:
 * `by` is the piece they work at, or 'floor'. `bake` is the dressed plan's held walk (door.mjs
 * prepareEntry's, dress.mjs holdDressing), the plan the dressed plan.
 */
export function placesOf(plan, bake, cast = castOf(plan), { seed = plan?.building ?? '' } = {}) {
  const rooms = plan.rooms ?? [];
  const index = new Map(rooms.map((r, i) => [r.id, i]));
  const byId = new Map(rooms.map((r) => [r.id, r]));
  const layers = new Map(bake.layers.map((L) => [L.key, L]));
  const { cell, columns, rows, x0, z0 } = bake;
  const N = columns * rows;
  const cx = (i) => x0 + (i + 0.5) * cell, cz = (j) => z0 + (j + 0.5) * cell;
  const discR = Math.ceil(DISC_M / cell - 1e-9);

  // what nobody stands on: flights (FLIGHT_M round their treads), standing pieces (a body round
  // them, rugs and mats aside), each street door's aisle; a mask a layer
  const masks = new Map();
  const maskOf = (key) => { if (!masks.has(key)) masks.set(key, new Uint8Array(N)); return masks.get(key); };
  const fr = Math.ceil(FLIGHT_M / cell);
  for (const f of bake.flights ?? []) {
    for (const key of [f.from, f.to]) {
      const m = maskOf(key);
      for (const c of f.cells) {
        const i = c % columns, j = (c - i) / columns;
        for (let dj = -fr; dj <= fr; dj++) for (let di = -fr; di <= fr; di++) {
          const ii = i + di, jj = j + dj;
          if (ii >= 0 && jj >= 0 && ii < columns && jj < rows) m[jj * columns + ii] = 1;
        }
      }
    }
  }
  const pieces = standing(plan);
  for (const s of pieces) {
    const r = byId.get(s.room);
    if (!r) continue;
    const m = maskOf(layerKeyOf(r));
    for (const c of slotCells(bake, { at: s.at, facing_deg: s.facing_deg ?? 0, footprint: [s.footprint[0] + 2 * BODY_R_M, s.footprint[1] + 2 * BODY_R_M] })) m[c] = 1;
  }
  const aisle = new Map();   // key -> Uint8Array, the street doors' aisles (furnish.mjs doorKeep)
  for (const d of bake.doors ?? []) {
    const p = (plan.portals ?? []).find((q) => q.id === d.portal);
    if (!p) continue;
    const len = Math.hypot(p.edge[1][0] - p.edge[0][0], p.edge[1][1] - p.edge[0][1]);
    const keep = doorKeep(p, len);
    const mid = [(p.edge[0][0] + p.edge[1][0]) / 2, (p.edge[0][1] + p.edge[1][1]) / 2];
    const inward = [-d.normal[0], -d.normal[1]];
    const at = [mid[0] + inward[0] * keep.depth / 2, mid[1] + inward[1] * keep.depth / 2];
    // slotCells' frame: footprint[0] across `facing`'s normal, [1] along it
    if (!aisle.has(d.key)) aisle.set(d.key, new Uint8Array(N));
    const m = aisle.get(d.key);
    for (const c of slotCells(bake, { at, facing_deg: facingOf(inward[0], inward[1]), footprint: [keep.width, keep.depth] })) m[c] = 1;
  }
  const walked = new Map(rooms.map((r) => [r.id, []]));
  const WALKED = new Set(['doorway', 'archway', 'sliding_doors', 'open', 'street_door']);
  for (const p of plan.portals ?? []) {
    if (!WALKED.has(p.kind)) continue;
    for (const id of p.rooms ?? []) walked.get(id)?.push(p.edge);
  }

  /** A body can stand at cell c of room `k` on layer L (the aisles too unless `door`). */
  function free(L, k, c, { door = false, room = null } = {}) {
    if (c < 0 || L.kind[c] !== WALK || L.room[c] !== k) return false;
    if (masks.get(L.key)?.[c]) return false;
    if (!door && aisle.get(L.key)?.[c]) return false;
    const i = c % columns, j = (c - i) / columns;
    for (let dj = -discR; dj <= discR; dj++) for (let di = -discR; di <= discR; di++) {
      if (di * di + dj * dj > discR * discR) continue;
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= columns || jj >= rows) return false;
      if (L.kind[jj * columns + ii] !== WALK) return false;
    }
    if (!door) {
      const x = cx(i), z = cz(j);
      for (const e of walked.get(room) ?? []) if (segDist(x, z, e[0], e[1]) < DOORWAY_M) return false;
    }
    return true;
  }
  const cellAt = (x, z) => {
    const i = Math.floor((x - x0) / cell), j = Math.floor((z - z0) / cell);
    return i < 0 || j < 0 || i >= columns || j >= rows ? -1 : j * columns + i;
  };
  const clearOf = (others, x, z) => others.every((o) => Math.hypot(o.at[0] - x, o.at[1] - z) >= APART_M - 1e-9);
  /** The free cell nearest (tx, tz) within `within`, apart from `others`: [x, z, c] or null. */
  function snap(L, k, room, tx, tz, within, others, opts = {}) {
    const n = Math.ceil(within / cell), c0 = cellAt(tx, tz);
    const i0 = c0 >= 0 ? c0 % columns : Math.floor((tx - x0) / cell), j0 = c0 >= 0 ? (c0 - i0) / columns : Math.floor((tz - z0) / cell);
    let best = null, bd = Infinity;
    for (let dj = -n; dj <= n; dj++) for (let di = -n; di <= n; di++) {
      const i = i0 + di, j = j0 + dj;
      if (i < 0 || j < 0 || i >= columns || j >= rows) continue;
      const x = cx(i), z = cz(j), d = Math.hypot(x - tx, z - tz);
      if (d > within || d >= bd) continue;
      const c = j * columns + i;
      if (!free(L, k, c, { ...opts, room }) || !clearOf(others, x, z) || (opts.ok && !opts.ok(x, z))) continue;
      best = [x, z, c]; bd = d;
    }
    return best;
  }
  /** The room's free floor farthest from its doorways (a seeded tie): [x, z, c] or null. */
  function anywhere(L, k, room, others, key) {
    let best = null, bs = -Infinity;
    const r = byId.get(room);
    let a = Infinity, b = Infinity, A = -Infinity, B = -Infinity;
    for (const [x, z] of r.polygon) { a = Math.min(a, x); b = Math.min(b, z); A = Math.max(A, x); B = Math.max(B, z); }
    const i0 = Math.max(0, Math.floor((a - x0) / cell)), i1 = Math.min(columns - 1, Math.ceil((A - x0) / cell));
    const j0 = Math.max(0, Math.floor((b - z0) / cell)), j1 = Math.min(rows - 1, Math.ceil((B - z0) / cell));
    const edges = walked.get(room) ?? [];
    const jitter = unit(key) * 0.3;
    for (let j = j0; j <= j1; j += STRIDE) for (let i = i0; i <= i1; i += STRIDE) {
      const c = j * columns + i, x = cx(i), z = cz(j);
      if (!free(L, k, c, { room }) || !clearOf(others, x, z)) continue;
      let d = Infinity;
      for (const e of edges) d = Math.min(d, segDist(x, z, e[0], e[1]));
      // away from the doors, a little way from the walls, and not all in one corner
      const s = Math.min(d, 4) + 0.3 * Math.sin(x * 1.7 + z * 2.3 + jitter * 20);
      if (s > bs) { bs = s; best = [x, z, c]; }
    }
    return best;
  }
  /** The points a room's work is done at, in order: { at: [x, z], face: [dx, dz], by }. */
  function stationsOf(room) {
    const st = STATIONS[room.kind];
    if (!st) return [];
    const out = [];
    const slots = (plan.slots ?? []).filter((s) => s.room === room.id && st.groups.includes(s.group));
    slots.sort((p, q) => st.groups.indexOf(p.group) - st.groups.indexOf(q.group));
    for (const s of slots) {
      const a = (s.facing_deg ?? 0) * Math.PI / 180, nrm = [Math.cos(a), Math.sin(a)], u = [nrm[1], -nrm[0]];
      const [w, d] = s.footprint;
      const sides = st.side === 'back' ? [-1] : st.side === 'both' ? [1, -1] : [1];
      const along = [];
      const m = Math.max(1, Math.floor(w / APART_M));
      for (let q = 0; q < m; q++) along.push((q - (m - 1) / 2) * Math.min(APART_M + 0.1, w / m));
      // the middle first, then out along it
      along.sort((p, q) => Math.abs(p) - Math.abs(q));
      for (const t of along) for (const sd of sides) {
        const off = d / 2 + st.off;
        out.push({ at: [s.at[0] + nrm[0] * off * sd + u[0] * t, s.at[1] + nrm[1] * off * sd + u[1] * t],
          face: [-nrm[0] * sd, -nrm[1] * sd], by: s.piece ?? s.group, piece: s.at });
      }
    }
    return out;
  }

  // who can be in each room at some hour, the room's work people first (they stand at the work)
  const wants = new Map();
  for (const p of cast) {
    const order = ['work', 'meal', 'chores', 'evening', 'rest'];
    for (const ctx of order) for (const id of p.rooms?.[ctx] ?? []) {
      if (!byId.has(id)) continue;
      if (!wants.has(id)) wants.set(id, []);
      const list = wants.get(id);
      if (!list.some((w) => w.p === p)) list.push({ p, ctx, first: (p.rooms[ctx] ?? [])[0] === id });
    }
  }
  const stands = Object.fromEntries(cast.map((p) => [p.id, {}]));
  const misses = [];
  for (const [roomId, list] of wants) {
    const room = byId.get(roomId), k = index.get(roomId), L = layers.get(layerKeyOf(room));
    if (!L) continue;
    // the room's own work people first, then those whose first choice it is, then the rest
    list.sort((a, b) => (a.ctx === 'work' ? 0 : 1) - (b.ctx === 'work' ? 0 : 1) || (a.first ? 0 : 1) - (b.first ? 0 : 1)
      || a.p.answers - b.p.answers || a.p.id.localeCompare(b.p.id));
    const placed = [];
    const stations = stationsOf(room);
    let next = 0;
    const [mx, mz] = centroid(room.polygon);
    for (const { p, ctx } of list) {
      let got = null, by = 'floor', face = null;
      // a worker (or the cook) at the room's stations, in turn
      if (ctx === 'work' || ctx === 'meal' || ctx === 'chores' || ctx === 'evening' || ctx === 'rest') {
        for (let t = 0; t < stations.length && !got; t++) {
          const s = stations[(next + t) % stations.length];
          const hit = snap(L, k, roomId, s.at[0], s.at[1], SNAP_M, placed);
          if (hit) { got = hit; by = s.by; face = [s.piece[0] - hit[0], s.piece[1] - hit[1]]; next = (next + t + 1) % stations.length; }
        }
      }
      if (!got) got = anywhere(L, k, roomId, placed, `${seed}:${p.id}:${roomId}`);
      if (!got) { misses.push({ person: p.id, room: roomId }); continue; }
      const [x, z, c] = got;
      if (!face || Math.hypot(face[0], face[1]) < 1e-6) face = [mx - x, mz - z];
      if (Math.hypot(face[0], face[1]) < 1e-6) face = [1, 0];
      const stand = { room: roomId, level: room.level, key: L.key, at: [r3(x), r3(z)], floor_m: r3(L.h[c]),
        facing_deg: r3(facingOf(face[0], face[1])), by };
      placed.push(stand);
      stands[p.id][roomId] = stand;
    }
  }
  const failures = cast.filter((p) => !Object.keys(stands[p.id]).length).map((p) => ({ person: p.id, why: 'no free floor in any of their rooms' }));

  // where whoever answers a street door stands: inside it, off the open leaf (door.mjs leafOf)
  const doors = {};
  for (const d of bake.doors ?? []) {
    const p = (plan.portals ?? []).find((q) => q.id === d.portal), room = byId.get(d.room), L = layers.get(d.key);
    if (!p || !room || !L) continue;
    const [a, b] = p.edge, width = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const inward = [-d.normal[0], -d.normal[1]];
    const leaf = [a, [a[0] + inward[0] * width, a[1] + inward[1] * width]];
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const hit = snap(L, index.get(room.id), room.id, mid[0] + inward[0] * DOOR_IN_M, mid[1] + inward[1] * DOOR_IN_M, 1.0, [],
      { door: true, ok: (x, z) => segDist(x, z, leaf[0], leaf[1]) >= LEAF_CLEAR_M });
    if (!hit) { misses.push({ person: null, door: d.portal }); continue; }
    doors[d.portal] = { room: room.id, level: room.level, key: L.key, at: [r3(hit[0]), r3(hit[1])], floor_m: r3(L.h[hit[2]]),
      facing_deg: r3(facingOf(d.normal[0], d.normal[1])), by: 'door' };
  }
  return { schema: OCCUPANTS, building: plan.building ?? null, cast, stands, doors, failures, misses };
}

// --- when -------------------------------------------------------------------------------------

/** 0 Sunday .. 6 Saturday of an ISO date, or null. */
export function weekdayOf(date) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(date ?? ''));
  return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay() : null;
}
/**
 * The variant of a routine a date plays (data/humans/inside_1871.json `routines`): the first whose
 * `dates` hold it; else, on a Sunday, the variant written for the scene's one Sunday; else the one
 * with no dates (a working day).
 */
export function variantOf(variants, date = SUNDAY) {
  const day = String(date ?? SUNDAY).slice(0, 10);
  for (const v of variants ?? []) if (v.dates && (!v.dates.from || day >= v.dates.from) && (!v.dates.to || day <= v.dates.to)) return v;
  if (weekdayOf(day) === 0) {
    const sunday = (variants ?? []).find((v) => v.dates?.from && v.dates.from === v.dates.to && weekdayOf(v.dates.from) === 0);
    if (sunday) return sunday;
  }
  return (variants ?? []).find((v) => !v.dates) ?? null;
}
/** The span of a routine at `hour` (0-24) on `date`. */
export function spanOf(variants, date, hour) {
  const v = variantOf(variants, date);
  if (!v) return null;
  const h = ((hour % 24) + 24) % 24;
  return v.spans.find((s) => h >= s.from && h < s.to) ?? v.spans.at(-1) ?? null;
}
/** Which of a person's rooms a span at home puts them in, by what they are doing. */
export function contextOf(span, hour) {
  const doing = String(span?.doing ?? '');
  if (/asleep|abed/.test(doing)) return 'abed';
  const meal = /breakfast|dinner|supper|\btea\b/.test(doing);
  const evening = /evening|sewing|reading|papers/.test(doing);
  if (meal && evening) return hour - (span.from ?? 0) < 1.25 ? 'meal' : 'evening';
  if (meal) return 'meal';
  if (evening) return 'evening';
  if (/fire|cook|house|wash|iron|scrub|children|kitchen|mend|bak/.test(doing)) return 'chores';
  return 'rest';
}

/**
 * Who is where at `hour` on `date`: [{ person, role, label, state: 'in' | 'abed', room, stand,
 * doing }] for everyone in this building now (abed: in bed, not drawn), and `out` for the rest
 * (away, out of doors, or at home or work elsewhere). `people` is placesOf()'s answer; each
 * person's hour is moved by a seeded few minutes so a household does not move as one.
 */
export function occupantsAt(people, routines, date = SUNDAY, hour = 12) {
  const here = [], out = [];
  for (const p of people?.cast ?? []) {
    const shift = (unit(`${people.building}:${p.id}:shift`) - 0.5) * 0.4;
    const h = hour - shift;
    const span = spanOf(routines?.[p.routine], date, h);
    const where = span?.indoors && !span.away ? span.where : null;
    const mine = where === 'home' ? p.home : where === 'work' ? p.work : false;
    if (!span || !mine) { out.push({ person: p.id, role: p.role, doing: span?.doing ?? null }); continue; }
    const ctx = where === 'work' ? 'work' : contextOf(span, ((h % 24) + 24) % 24);
    if (ctx === 'abed') { here.push({ person: p.id, role: p.role, label: p.label, state: 'abed', room: null, stand: null, doing: span.doing }); continue; }
    const rooms = p.rooms?.[ctx]?.length ? p.rooms[ctx] : (p.rooms?.rest ?? p.rooms?.work ?? []);
    const room = rooms.find((id) => people.stands?.[p.id]?.[id]) ?? Object.keys(people.stands?.[p.id] ?? {})[0] ?? null;
    if (!room) { out.push({ person: p.id, role: p.role, doing: span.doing, unplaced: true }); continue; }
    here.push({ person: p.id, role: p.role, label: p.label, state: 'in', room, stand: people.stands[p.id][room], doing: span.doing });
  }
  return { here, out };
}

/**
 * Who comes to street door `portal` knocked at, with `here` (occupantsAt's) the building's
 * people now: { person, label, delay_s, stand (the door's), from } or null when nobody is in (or
 * the door has no place inside it to stand). A child answers only with nobody older in.
 */
export function answerAt(people, here, portal) {
  const door = people?.doors?.[portal];
  if (!door) return null;
  const byId = new Map((people.cast ?? []).map((p) => [p.id, p]));
  const levelOf = (s) => s?.level ?? 0;
  const list = (here?.here ?? here ?? []).filter((o) => byId.has(o.person));
  const grown = list.filter((o) => byId.get(o.person).role !== 'child');
  const pool = grown.length ? grown : list;
  if (!pool.length) return null;
  const cost = (o) => {
    if (o.state === 'abed' || !o.stand) return ANSWER.base_s + ANSWER.abed_s + ANSWER.level_s;
    const d = Math.hypot(o.stand.at[0] - door.at[0], o.stand.at[1] - door.at[1]);
    return ANSWER.base_s + d / ANSWER.pace_mps + ANSWER.level_s * Math.abs(levelOf(o.stand) - levelOf(door));
  };
  pool.sort((a, b) => byId.get(a.person).answers - byId.get(b.person).answers || cost(a) - cost(b) || a.person.localeCompare(b.person));
  const o = pool[0];
  const delay = Math.max(ANSWER.min_s, Math.min(ANSWER.max_s, cost(o)));
  return { person: o.person, label: byId.get(o.person).label, delay_s: Math.round(delay * 10) / 10, stand: door, from: o.stand ?? null, abed: o.state === 'abed' };
}

// --- a way across a floor ---------------------------------------------------------------------

/**
 * A way over one layer of a held walk from `from` to `to` ([x, z] each) on its walkable cells,
 * searched only within `margin` of the box the two span: the corners of a grid search (8-way,
 * A*) pulled straight where the line between two of them crosses walkable cells only. Answers
 * [[x, z], ...] (from and to included) or null. For a person walking to the door or back to
 * their work in view of the visitor; out of view they are simply put there.
 */
export function pathOn(bake, key, from, to, { margin = 4, maxCells = 250000 } = {}) {
  const L = bake.layers.find((q) => q.key === key);
  if (!L) return null;
  const { cell, columns, rows, x0, z0 } = bake;
  const ci = (x) => Math.floor((x - x0) / cell), cj = (z) => Math.floor((z - z0) / cell);
  const i0 = Math.max(0, ci(Math.min(from[0], to[0]) - margin)), i1 = Math.min(columns - 1, ci(Math.max(from[0], to[0]) + margin));
  const j0 = Math.max(0, cj(Math.min(from[1], to[1]) - margin)), j1 = Math.min(rows - 1, cj(Math.max(from[1], to[1]) + margin));
  const W = i1 - i0 + 1, H = j1 - j0 + 1;
  if (W <= 0 || H <= 0 || W * H > maxCells) return null;
  const ok = (i, j) => i >= i0 && i <= i1 && j >= j0 && j <= j1 && L.kind[j * columns + i] === WALK;
  const nearestOk = (x, z) => {
    const a = ci(x), b = cj(z);
    for (let r = 0; r <= 8; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      if (ok(a + di, b + dj)) return [a + di, b + dj];
    }
    return null;
  };
  const s = nearestOk(from[0], from[1]), t = nearestOk(to[0], to[1]);
  if (!s || !t) return null;
  const idx = (i, j) => (j - j0) * W + (i - i0);
  const g = new Float32Array(W * H).fill(Infinity), came = new Int32Array(W * H).fill(-1), shut = new Uint8Array(W * H);
  const open = [];   // a binary heap of [f, k]
  const push = (f, k) => { open.push([f, k]); let n = open.length - 1; while (n > 0) { const p = (n - 1) >> 1; if (open[p][0] <= open[n][0]) break; [open[p], open[n]] = [open[n], open[p]]; n = p; } };
  const pop = () => { const top = open[0], last = open.pop(); if (open.length) { open[0] = last; let n = 0; for (;;) { const a = 2 * n + 1, b = a + 1; let m = n; if (a < open.length && open[a][0] < open[m][0]) m = a; if (b < open.length && open[b][0] < open[m][0]) m = b; if (m === n) break; [open[m], open[n]] = [open[n], open[m]]; n = m; } } return top; };
  const hOf = (i, j) => Math.hypot(i - t[0], j - t[1]);
  const k0 = idx(s[0], s[1]), kt = idx(t[0], t[1]);
  g[k0] = 0; push(hOf(s[0], s[1]), k0);
  let found = false;
  while (open.length) {
    const [, k] = pop();
    if (shut[k]) continue;
    shut[k] = 1;
    if (k === kt) { found = true; break; }
    const i = (k % W) + i0, j = Math.floor(k / W) + j0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ii = i + di, jj = j + dj;
      if (!ok(ii, jj) || (di && dj && (!ok(i + di, j) || !ok(i, j + dj)))) continue;
      const q = idx(ii, jj);
      if (shut[q]) continue;
      const ng = g[k] + (di && dj ? Math.SQRT2 : 1);
      if (ng < g[q]) { g[q] = ng; came[q] = k; push(ng + hOf(ii, jj), q); }
    }
  }
  if (!found) return null;
  const cells = [];
  for (let k = kt; k >= 0; k = came[k]) { cells.push([(k % W) + i0, Math.floor(k / W) + j0]); if (k === k0) break; }
  cells.reverse();
  const at = ([i, j]) => [x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell];
  const sees = (a, b) => {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2) + 1;
    for (let q = 0; q <= n; q++) {
      const i = Math.round(a[0] + (b[0] - a[0]) * q / n), j = Math.round(a[1] + (b[1] - a[1]) * q / n);
      if (!ok(i, j)) return false;
    }
    return true;
  };
  const out = [from];
  let anchor = cells[0];
  for (let q = 1; q < cells.length; q++) {
    if (!sees(anchor, cells[q])) { anchor = cells[q - 1]; out.push(at(anchor)); }
  }
  out.push(to);
  return out.map(([x, z]) => [r3(x), r3(z)]);
}

// --- the census and its check ----------------------------------------------------------------

/**
 * Whether a stand puts a body in a wall, a piece or another person: a list of what it meets
 * (empty when clear). `bake` is the unheld or held bake (its walls), `plan` the dressed plan.
 * Independent of how the stand was found: the walls' segments and the pieces' rectangles.
 */
export function standProblems(plan, bake, stand, others = [], r = BODY_R_M - 0.05) {
  const out = [];
  const L = bake.layers.find((q) => q.key === stand.key);
  if (!L) return ['no layer'];
  const [x, z] = stand.at;
  for (const [a, b] of L.walls ?? []) if (segDist(x, z, a, b) < r) { out.push(`wall ${a.map(r3)}-${b.map(r3)}`); break; }
  const rooms = new Map((plan.rooms ?? []).map((q) => [q.id, q]));
  for (const s of standing(plan)) {
    const room = rooms.get(s.room);
    if (!room || layerKeyOf(room) !== stand.key) continue;
    const a = (s.facing_deg ?? 0) * Math.PI / 180, n = [Math.cos(a), Math.sin(a)], u = [n[1], -n[0]];
    const dx = x - s.at[0], dz = z - s.at[1];
    const pu = dx * u[0] + dz * u[1], pn = dx * n[0] + dz * n[1];
    const qu = Math.max(0, Math.abs(pu) - s.footprint[0] / 2), qn = Math.max(0, Math.abs(pn) - s.footprint[1] / 2);
    if (Math.hypot(qu, qn) < r) out.push(`piece ${s.id ?? s.piece}`);
  }
  for (const f of bake.flights ?? []) {
    if (f.from !== stand.key && f.to !== stand.key) continue;
    const c = Math.floor((x - bake.x0) / bake.cell) + Math.floor((z - bake.z0) / bake.cell) * bake.columns;
    if (f.cells.includes(c)) out.push(`flight ${f.id}`);
  }
  for (const o of others) if (o !== stand && o.key === stand.key && Math.hypot(o.at[0] - x, o.at[1] - z) < 2 * r) out.push(`person at ${o.at}`);
  return out;
}

/**
 * The census of one building's people: { building, cast, roles, stands, doors, failures, misses,
 * problems: [{ person, room, what }], hours: { label: { in, abed, out, rooms } } } at the hours
 * named ({ label: [date, hour] }).
 */
export function censusOf(plan, bake, people, routines, hours = {}) {
  const roles = {};
  for (const p of people.cast) roles[p.role] = (roles[p.role] ?? 0) + 1;
  const problems = [];
  const all = [];
  for (const [person, byRoom] of Object.entries(people.stands)) for (const s of Object.values(byRoom)) all.push({ person, s });
  for (const d of Object.values(people.doors)) all.push({ person: 'door', s: d });
  for (const { person, s } of all) {
    const same = all.filter((o) => o.s.room === s.room && o.person !== person && o.person !== 'door' && person !== 'door').map((o) => o.s);
    for (const what of standProblems(plan, bake, s, same)) problems.push({ person, room: s.room, what });
  }
  const at = {};
  for (const [label, [date, hour]] of Object.entries(hours)) {
    const now = occupantsAt(people, routines, date, hour);
    const rooms = {};
    for (const o of now.here) if (o.room) rooms[o.room] = (rooms[o.room] ?? 0) + 1;
    at[label] = { in: now.here.filter((o) => o.state === 'in').length, abed: now.here.filter((o) => o.state === 'abed').length,
      out: now.out.length, rooms };
  }
  return { building: people.building, cast: people.cast.length, roles,
    stands: Object.values(people.stands).reduce((n, m) => n + Object.keys(m).length, 0),
    doors: Object.keys(people.doors).length, failures: people.failures, misses: people.misses, problems, hours: at };
}

/** The 1871 town's carded people's dress to draw each role in: { role: [{ asset_id, dress_of }] },
 *  from data/humans/inside_1871.json's people by their routine (a role's own routine first, then
 *  anyone of the same sort). */
export function dressPool(inside) {
  const byRoutine = new Map();
  for (const p of inside?.people ?? []) {
    if (!p.asset_id || !p.routine) continue;
    if (!byRoutine.has(p.routine)) byRoutine.set(p.routine, []);
    byRoutine.get(p.routine).push({ asset_id: p.asset_id, dress_of: p.person });
  }
  const sort = { m: /^(gentleman|tradesman|workman)/, f: /^(woman|lady|servant)/, c: /^child$/ };
  const pool = {};
  for (const [role, R] of Object.entries(ROLES)) {
    let list = byRoutine.get(R.routine) ?? [];
    if (!list.length) list = [...byRoutine.entries()].filter(([k]) => sort[R.sex]?.test(k)).flatMap(([, v]) => v);
    if (role === 'son') list = byRoutine.get('lad') ?? list;
    if (role === 'daughter') list = byRoutine.get('girl') ?? list;
    pool[role] = list;
  }
  return pool;
}
/** The dress `person` of building `building` is drawn in, from dressPool's answer (seeded), or null. */
export function dressOf(pool, building, person) {
  const list = pool?.[person.role] ?? [];
  if (!list.length) return null;
  return list[Math.floor(unit(`${building}:${person.id}:dress`) * list.length) % list.length];
}

export { CLEAR_M };
