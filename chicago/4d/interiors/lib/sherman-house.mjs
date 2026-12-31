// T-4088. Public approaches and reception floor of the second Sherman House.
// Clark is east (the front), so plan +x is south toward Randolph and +z west.
// The opening report counts the approaches and sizes the dining rooms. Sheahan
// places the hall and the office. Partition lines and the entrance bays are ours.
import { segmentOnEdge } from './geometry.mjs';
import { guestFloor, guestLampTags, setOutGuestChambers } from './hotel-guest-floor.mjs';
import { authoring } from './hotel-public-decor.mjs';

const TRIBUNE = 'chicago_tribune_1861_07_08_sherman_house';
const SHEAHAN = 'sheahan_1866_06_sherman_house';
const CARBUTT = 'loc_stereo_1s12371_sherman_house';
const ANDREAS = 'andreas_1885_v2_buildings';
const rec = { grade: 'reconstructed', sources: [] };
const r3 = (n) => Math.round(n * 1000) / 1000;
const ft = (n) => r3(n * 0.3048);
const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(p => p.map(r3));

export function shermanHouse({ sidecarOf, library, WALL_M, SCHEMA }) {
  const id = 'sherman_house_1871';
  const { box, storeys, faces } = sidecarOf(id).phases[0].form.composition.value.blocks[0];
  const W = r3(box[3] - box[1] - 2 * WALL_M), D = r3(box[2] - box[0] - 2 * WALL_M);
  const X = W / 2, F = -D / 2;
  // T-4089: the two public floors and one guest floor above them
  const levels = storeys.slice(0, 3).map((height_m, index) => ({ index, floor_m: r3(storeys.slice(0, index).reduce((a, b) => a + b, 0)), height_m }));
  const rooms = [], portals = [], stairs = [], lamps = [];
  const { seats, fixtures, seat, raised, fix } = authoring(levels);
  const room = (rid, level, kind, x0, z0, x1, z1) => {
    const height_m = r3(storeys[level] - 0.3);
    rooms.push({ id: rid, level, kind, polygon: rect(x0, z0, x1, z1), ceiling: { form: library.kinds[kind].ceiling.form, height_m }, ...rec });
    // Keep the lower pendants off the rising flights. On the reception floor
    // space them along the long axis, including over the three stair wells.
    const points = n => Math.ceil(n / 6.5);
    const lamp = (x, z) => lamps.push({ id: 'gas_' + (lamps.length + 1), room: rid, kind: 'gas_pendant', fixed: true,
      at: [x, levels[level].floor_m + height_m - 1, z].map(r3), tags: guestLampTags(rid), ...rec });
    if (!level) {
      if (rid === 'randolph_lobby') {
        for (const x of [14, 19, 24]) lamp(x, -2);
      } else {
        for (const z of [-19, -14, -9]) {
          if (rid === 'clark_lobby') { lamp(-3.5, z); lamp(3.5, z); }
          else lamp(-21.5, z);
        }
      }
      return;
    }
    const nx = points(x1 - x0), nz = points(z1 - z0);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      lamp(x0 + (i + 0.5) * (x1 - x0) / nx, z0 + (j + 0.5) * (z1 - z0) / nz);
    }
  };
  const portal = (kind, a, b, edge, extra = {}) => portals.push({
    id: 'p' + (portals.length + 1), kind, rooms: [a, b], edge: edge.map(p => p.map(r3)),
    sill_m: 0, head_m: 3.2, state: kind === 'sliding_doors' ? 'open' : 'fixed', ...rec, ...extra,
  });

  // Main hall over the stores. The last stretch narrows to the two arches
  // of the Randolph entrance. Its long flight ascends west of the corner shops.
  const H = -ft(25), B = H + ft(30);
  room('clark_lobby', 0, 'hotel_lobby', -5.43, F, 5.43, H);
  room('ladies_lobby', 0, 'hotel_lobby', -23.49, F, -16.35, H);
  room('randolph_lobby', 0, 'hotel_lobby', 11, H, X, 0);
  room('clark_landing', 1, 'hotel_lobby', -5.43, F, 5.43, H);
  room('ladies_reception', 1, 'hotel_parlor', -X, F, -16.35, H);
  room('randolph_landing', 1, 'hotel_lobby', 11, H, X, 0);
  room('grand_hall', 1, 'hotel_hall', -X, H, 11, B);
  const flight = (name, top, polygon, width_m) => stairs.push({
    id: name + '_stair', from: { level: 0, room: name + '_lobby' }, to: { level: 1, room: top },
    polygon, width_m, risers: 34, tread_m: 0.29, ...rec,
  });
  flight('clark', 'clark_landing', rect(-1.8, -20.36, 1.8, -10.79), 3.6);
  flight('ladies', 'ladies_reception', rect(-19.49, -20.36, -17.09, -10.79), 2.4);
  flight('randolph', 'randolph_landing', rect(14.9, -6.92, 24.47, -4.52), 2.4);

  // The Clark parlors, roughly 25 by 40 feet, sized to whole bays. The
  // observation balcony's projection cannot be taken outside this footprint.
  const P = F + ft(25);
  room('ladies_parlor', 1, 'hotel_parlor', -16.35, F, -5.43, P);
  room('ladies_reading', 1, 'hotel_parlor', -16.35, P, -5.43, H);
  room('conversation_parlor', 1, 'hotel_parlor', 5.43, F, 16.35, P);
  room('writing_room', 1, 'office', 5.43, P, 16.35, H);
  rooms.at(-1).use = { furnishing: ['library_table', 'chairs', 'writing_desk', 'letter_files', 'office_desk'],
    dressing: 'office', display: [{ piece: 'ledger', on: 'table', n: 2 }] };
  room('reading_room', 1, 'hotel_parlor', 16.35, F, X, H);
  for (const r of rooms.filter(r => ['reading_room', 'ladies_reading'].includes(r.id))) {
    r.use = { furnishing: ['library_table', 'leather_chairs', 'bookcases', 'parlor_suite', 'writing_desk', 'easy_chairs'],
      dressing: 'library_room', display: [{ piece: 'books', on: 'bookcase', n: 6 }] };
  }
  room('business_parlor', 1, 'hotel_parlor', 11, 0, X, ft(25));

  // An office alcove directly opposite the stairs, flanked by the two
  // passages to dinner. Dining dimensions from July 1861, not the proposal.
  const A = ft(54), T = B + ft(26), R = T + ft(40);
  room('business_office', 1, 'office', -5, B, 5, T);
  rooms.at(-1).use = { furnishing: ['counter_run', 'standing_desk', 'letter_files', 'safe', 'office_desk', 'chairs'],
    dressing: 'office', display: [{ piece: 'ledger', on: 'counter' }, { piece: 'shelf_goods', on: 'pigeonholes', n: 3 }] };
  room('north_corridor', 1, 'hotel_lobby', -8, B, -5, T);
  room('south_corridor', 1, 'hotel_lobby', 5, B, 8, T);
  room('dining_room', 1, 'hotel_dining', -A, T, A, R);
  {
    // The great dining room laid for dinner: three rows of tables, each under its cloth with a
    // castor, plates, napkins and goblets, and the service along the wall between the two
    // passages: sideboards with the plate in piles, the urn and the covered dishes. The Tribune
    // gives the room's size; its tables and service are reconstructed.
    const H = 0.75;
    let n = 0;
    for (const z of [T + 3.1, T + 6.4, T + 9.7]) for (let i = 0; i < 8; i++) {
      const x = r3(-A + 2.3 + i * (2 * A - 4.6) / 7), id = 'dining_table_' + n++;
      seat(id, 'dining_room', 1, 'dining_table', [x, z], 90, [1.8, 1.1], H, ['table']);
      fix('dining_room', 'table_setting', [x, r3(z)], 90, { y: H, k: n });
      raised(id + '_dishes', 'dining_room', 1, 'crockery', [r3(x - 0.42), z], 90, H + 0.012, [0.4, 0.22], 0.16, ['goods']);
      for (const [j, dx] of [-0.6, 0, 0.6].entries()) for (const s of [-1, 1]) {
        seat(`${id}_chair_${j}${s > 0 ? 'b' : 'a'}`, 'dining_room', 1, 'chair', [r3(x + dx), r3(z + s * 0.82)], s > 0 ? 270 : 90, [0.45, 0.45], 0.9, ['chair']);
      }
    }
    for (const [k, x] of [-3.3, 0, 3.3].entries()) {
      seat('dining_sideboard_' + k, 'dining_room', 1, 'sideboard', [x, r3(T + 0.3)], 90, [1.6, 0.55], 1, ['sideboard']);
      fix('dining_room', 'service_ware', [x, r3(T + 0.3)], 90, { y: 1, k });
    }
    for (const [k, x] of [-A + 1.2, A - 1.2].entries()) {
      seat('dining_end_sideboard_' + k, 'dining_room', 1, 'sideboard', [r3(x), r3(R - 0.3)], 270, [1.6, 0.55], 1, ['sideboard']);
      fix('dining_room', 'service_ware', [r3(x), r3(R - 0.3)], 270, { y: 1, k: k + 1 });
    }
  }
  room('ladies_ordinary', 1, 'hotel_dining', -A - ft(25), B, -A, B + ft(60));
  room('breakfast_room', 1, 'hotel_dining', A, T, A + ft(26), R);

  // T-4089. The guest floor over the reception floor: a chamber to each window along Clark and
  // Randolph Streets, a corridor behind each range, and a flight from the grand hall's west end to a
  // stair hall off the Clark corridor. The reports count the house's rooms, not this plan.
  const G = guestFloor({
    level: 2, F, X, x0: -X, z1: -F, corridor: 2, depth: 7, perFront: 1, perSide: 1,
    front: faces.E.bays.at.map(s => r3(W / 2 + WALL_M - s)), side: faces.S.bays.at.map(s => r3(s - D / 2 - WALL_M)),
    room: (rid, kind, label, [[x0, z0], , [x1, z1]], use) => {
      room(rid, 2, kind, x0, z0, x1, z1);
      Object.assign(rooms.at(-1), { label, use });
    },
    door: (a, b, edge, kind) => portal(kind, a, b, edge, kind === 'doorway' ? { head_m: 2.6, state: 'open' } : {}),
  });
  room('guest_stairs', 2, 'stair_hall', -X, G.hallZ, -23.5, B);
  rooms.at(-1).label = 'Guest stair hall';
  portal('archway', 'guest_stairs', G.hall, [[-26.7, G.hallZ], [-24, G.hallZ]]);
  stairs.push({ id: 'guest_stair', from: { level: 1, room: 'grand_hall' }, to: { level: 2, room: 'guest_stairs' },
    polygon: rect(-26.9, -7.2, -24.7, 0.05), width_m: 2.2, risers: 29, tread_m: 0.25, ...rec });

  // Street door positions are inferred from the portico and shop bays. The
  // exterior groups them with all the round-headed, glazed ground-floor bays.
  const bayEdge = (side, bay, width) => {
    const s = faces[side].bays.at[bay];
    return [-1, 1].map(k => side === 'E'
      ? [r3(W / 2 + WALL_M - s + k * width / 2), F]
      : [X, r3(s - D / 2 - WALL_M + k * width / 2)]);
  };
  const entries = [['E', 7, 'clark_lobby'], ['E', 12, 'ladies_lobby'], ['S', 4, 'randolph_lobby']];
  for (const [side, bay, name] of entries) {
    portal('street_door', name, 'outside', bayEdge(side, bay, faces[side].storeys[0].w), {
      state: 'closed', head_m: 3.6, grade: 'inferred', sources: [TRIBUNE, CARBUTT],
    });
  }
  const across = (a, b, z, x0, x1, kind = 'archway') => portal(kind, a, b, [[x0, z], [x1, z]]);
  const along = (a, b, x, z0, z1, kind = 'archway') => portal(kind, a, b, [[x, z0], [x, z1]]);
  across('clark_landing', 'grand_hall', H, -3.6, 3.6);
  across('ladies_reception', 'grand_hall', H, -20, -17);
  along('randolph_landing', 'grand_hall', 11, -6.8, -1);
  along('ladies_reception', 'ladies_parlor', -16.35, -19.8, -17.4);
  along('ladies_reception', 'ladies_reading', -16.35, -11, -9.2);
  across('ladies_parlor', 'ladies_reading', P, -12, -9.8, 'sliding_doors');
  along('ladies_parlor', 'clark_landing', -5.43, -20.8, -18.6);
  along('clark_landing', 'conversation_parlor', 5.43, -20.8, -18.6);
  across('conversation_parlor', 'writing_room', P, 9, 11.4, 'sliding_doors');
  along('conversation_parlor', 'reading_room', 16.35, -20, -17.6);
  across('writing_room', 'grand_hall', H, 7, 9);
  across('reading_room', 'randolph_landing', H, 20, 22);
  across('randolph_landing', 'business_parlor', 0, 13, 15.4);
  across('grand_hall', 'business_office', B, -3.8, 3.8);
  across('grand_hall', 'ladies_ordinary', B, -21, -18.6);
  for (const [name, x] of [['north_corridor', -6.5], ['south_corridor', 6.5]]) {
    across('grand_hall', name, B, x - 1.2, x + 1.2);
    across(name, 'dining_room', T, x - 1.2, x + 1.2);
  }
  along('ladies_ordinary', 'dining_room', -A, 12, 15.5, 'sliding_doors');
  along('dining_room', 'breakfast_room', A, 13.5, 17, 'sliding_doors');

  // Only the hotel approaches at street level. Skip the independent stores,
  // and the service ranges behind the public rooms on the floor above.
  for (const side of ['E', 'S']) {
    const face = faces[side];
    face.bays.at.forEach((_, bay) => levels.forEach(({ index: L }) => {
      if (L === 0 && entries.some(([wall, b]) => wall === side && b === bay)) return;
      const ov = face.override.find(o => o.bays.includes(bay) && o.storeys.includes(L));
      const o = { ...face.storeys[L], ...ov };
      const edge = bayEdge(side, bay, o.w);
      const owner = rooms.find(r => r.level === L && segmentOnEdge(edge, r.polygon, 0.01));
      if (owner) portal('window', owner.id, 'outside', edge, {
        sill_m: o.sill, head_m: r3(o.sill + o.h), grade: 'inferred', sources: [CARBUTT],
      });
    }));
  }
  const plan = {
    schema: SCHEMA, building: id, year: 1871, kit: 'landmark', library: library.id, label: 'Sherman House',
    note: 'Three flights rise from Clark and Randolph to the reception floor. The July 1861 Tribune describes the dining rooms and parlors. Sheahan in 1866 places the long hall and the office. Entrance bays, partitions, finishes and fittings are estimates. One guest floor is drawn over the reception floor, reached by a flight from the grand hall; the shop and service ranges, the other guest floors and the projecting observation balcony are omitted.',
    grade: 'reconstructed', sources: [TRIBUNE, SHEAHAN, CARBUTT, ANDREAS],
    footprint: { width_m: W, depth_m: D, eave_m: r3(storeys.reduce((sum, h) => sum + h, 0)) },
    walk_cell_m: 0.1, levels, rooms, portals, stairs, lamps, slots: [], fittings: [], seats, fixtures,
  };
  setOutGuestChambers(plan);   // T-4089: each guest chamber set out by its number
  return { id, front: 'E', wall_m: WALL_M, plan };
}
