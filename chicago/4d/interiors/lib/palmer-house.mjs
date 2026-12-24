// T-4088. The first Palmer House at State and Quincy. See docs/RESEARCH/palmer_house_1871.md.
import { segmentOnEdge } from './geometry.mjs';
import { guestLampTags, setOutGuestChambers } from './hotel-guest-floor.mjs';

const PRESS = 'new_orleans_republican_1870_10_19_palmer_house';
const PHOTO = 'greene_1871_palmer_house_no142';
const PLATE = 'andreas_1885_v2_downtown_plates';
const REC = { grade: 'reconstructed', sources: [] };
const round = n => Math.round(n * 1000) / 1000;
const rect = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]];

export function palmerHouse({ sidecarOf, library, trades, WALL_M, SCHEMA }) {
  const id = 'palmer_house_1871';
  const [hotel, , pavilion, corner] = sidecarOf(id).phases[0].form.composition.value.blocks;
  const [u0, v0, u1, v1] = hotel.box;
  // Enter from the east. Plan x increases south to Quincy, z west along it.
  const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
  const X = round(cv - v0 - WALL_M), Z = round(cu - u0 - WALL_M);
  // Kevin, 2026-12-17: "I thought there were hotel rooms in palmer house and I can't ... figure out
  // how to get there". A third level carries one guest floor up a second flight from the reception.
  const levels = hotel.storeys.slice(0, 3).map((height_m, index) =>
    ({ index, height_m, floor_m: round(hotel.storeys.slice(0, index).reduce((a, b) => a + b, 0)) }));
  const rooms = [], portals = [], lamps = [];
  const split = round(cu - corner.box[0]); // behind the tall corner's last pier on Quincy
  function room(rid, level, kind, label, x0, z0, x1, z1, note = '') {
    // Both wings share the first landing. Beyond the corner the shorter Quincy
    // storeys lower the dining room ceiling and its windows.
    const height_m = round((z0 >= split ? hotel.faces.S.levels : hotel.storeys)[level] - 0.3);
    const ceiling = kind.startsWith('hotel_') ? { form: 'coved', height_m, cove_m: level ? 0.3 : 0.2 }
      : { form: 'flat', height_m };
    rooms.push({ id: rid, level, kind, label, polygon: rect(x0, z0, x1, z1), ceiling,
      grade: 'inferred', sources: rid === 'lobby' ? [PRESS, PHOTO, PLATE] : [PRESS],
      note: note || 'Room and floor from the opening account. Position and size reconstructed.' });
    // Pairs of pendants flank the open stair. Keep the whole flight clear.
    const nx = Math.ceil((x1 - x0) / 9), nz = Math.ceil((z1 - z0) / 8);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = x0 + (i + 0.5) * (x1 - x0) / nx, z = z0 + (j + 0.5) * (z1 - z0) / nz;
      if (z0 === split && Math.abs(x) < 2) continue;
      lamps.push({ id: 'gas_' + (lamps.length + 1), kind: 'gas_pendant', fixed: true, room: rid,
        at: [x, levels[level].floor_m + height_m - 0.78, z].map(round), tags: guestLampTags(rid), ...REC });
    }
  }

  // The Republican places these services on the street floor, with the parlors,
  // reception, dining and tea rooms one flight above the office.
  room('lobby', 0, 'hotel_lobby', 'State Street entrance', -4, -Z, 4, split,
    'The State Street front and the balcony over the entrance place the lobby here. The southern of the two glazed pavilion bays is taken as the door.');
  room('office', 0, 'office', 'Hotel office', -X, -Z, -4, split);
  room('reading', 0, 'hotel_parlor', 'Reading and sitting room', 4, -Z, X, split);
  rooms.at(-1).use = {
    furnishing: ['library_table', 'leather_chairs', 'bookcases', 'parlor_suite', 'writing_desk', 'easy_chairs'],
    dressing: 'library_room', display: [{ piece: 'books', on: 'bookcase', n: 6 }],
  };
  room('exchange', 0, 'hotel_hall', 'Grand exchange', -X, split, X, 1);
  room('news', 0, 'hotel_hall', 'News stand', -4, 1, 4, Z,
    'The news stand is placed in a passage serving the other street-floor businesses.');
  // The accounts identify the businesses. Desks, counters and the choice
  // of stock are reconstructions. Bound print stands in for the news sheets.
  rooms.at(-1).use = {
    furnishing: ['counter_run', 'bookcases', 'library_table', 'stool', 'name_board'],
    dressing: 'books', display: [{ piece: 'books', on: 'counter', n: 3 }, { piece: 'ledger', on: 'table' }],
  };
  room('telegraph', 0, 'office', 'Telegraph office', -X, 1, -4, 13);
  rooms.at(-1).use = {
    furnishing: ['library_table', 'chairs', 'standing_desk', 'letter_files', 'office_desk', 'letter_press'],
    dressing: 'office', display: [{ piece: 'ledger', on: 'table' }, { piece: 'candlestick', on: 'table' }],
  };
  room('tickets', 0, 'office', 'Railroad ticket office', -X, 13, -4, Z);
  rooms.at(-1).use = {
    furnishing: ['counter_run', 'stool', 'letter_files', 'standing_desk', 'safe', 'hall_settle', 'name_board'],
    dressing: 'office', display: [{ piece: 'ledger', on: 'counter', n: 2 }, { piece: 'shelf_goods', on: 'pigeonholes', n: 3 }],
  };
  room('barber', 0, 'sales_room', 'Barber shop', 4, 1, X, 13);
  const barber = trades.trades.barber.rooms.sales_room;
  rooms.at(-1).use = { trade: 'barber', ...barber, furnishing: [...barber.furnishing, 'hall_table'],
    display: [{ piece: 'pitcher_basin' }, { piece: 'bottles', on: 'table', n: 2 }] };
  room('coats', 0, 'hotel_lobby', 'Coat room', 4, 13, X, Z);
  rooms.at(-1).use = {
    furnishing: ['counter_run', 'hat_stands', 'pegs', 'hall_settle', 'umbrella_stand', 'trunks'],
    dressing: 'office_hall', display: [{ piece: 'coat_on_peg', n: 6 }, { piece: 'ledger', on: 'counter' }],
  };
  room('north_parlor', 1, 'hotel_parlor', 'North parlor', -X, -Z, 0, split);
  room('south_parlor', 1, 'hotel_parlor', 'South parlor', 0, -Z, X, split);
  // The Tribune on 27 September 1870 reported two Knabe pianos. Use
  // the kit's period piano as a stand-in for both the grand and the square.
  for (const r of rooms.slice(-2)) {
    r.use = { furnishing: ['piano', ...library.kinds[r.kind].furnishing], dressing: 'best_room' };
  }
  room('reception', 1, 'hotel_parlor', 'Reception room', -X, split, X, 1);
  room('dining', 1, 'hotel_dining', 'Dining room', -X, 1, X, 16);
  room('tea', 1, 'hotel_dining', 'Tea room', -X, 16, X, Z);

  // The guest floor over the State Street parlors, where the hotel's own storeys hold on both
  // fronts (beyond the corner the Quincy storeys are lower, so it stops at `split`): four front
  // rooms of two windows each, a corridor, three back rooms and the stair hall over the reception's
  // north end, where the alley wall has no windows. The opening account gives the hotel's rooms,
  // not their plan; the partitions follow the window bays.
  const GUEST = 'A guest chamber. The hotel\u2019s rooms are reported; this partition and furnishing are reconstructed.';
  const front = [[6.7, X], [0, 6.7], [-7.15, 0], [-X, -7.15]], back = [[6.7, X], [0.5, 6.7], [-3.3, 0.5], [-7.18, -3.3]];
  // the corridor runs between the corner's two Quincy windows nearest State Street
  const zc0 = -19.12, zc1 = -17.78;
  front.forEach(([a, b], i) => room('guest_' + (201 + i), 2, 'chamber', `Room ${201 + i}`, a, -Z, b, zc0, GUEST));
  room('guest_hall', 2, 'hotel_hall', 'Guest corridor', -X, zc0, X, zc1,
    'A corridor along the State Street rooms, reconstructed.');
  back.forEach(([a, b], i) => room('guest_' + (205 + i), 2, 'chamber', `Room ${205 + i}`, a, zc1, b, split, GUEST));
  room('guest_stairs', 2, 'stair_hall', 'Guest stair hall', -X, zc1, -7.18, -0.6,
    'The landing of the flight up from the reception floor, reconstructed.');

  function portal(kind, a, b, edge, head_m, extra = {}) {
    portals.push({ id: 'p' + (portals.length + 1), kind, rooms: [a, b], edge: edge.map(p => p.map(round)),
      head_m, sill_m: 0, state: kind === 'doorway' || kind === 'sliding_doors' ? 'open' : 'fixed', ...REC, ...extra });
  }
  const arch = (a, b, x, z) => portal('archway', a, b, [[x - 1.6, z], [x + 1.6, z]], 3.2);
  const door = (a, b, x, z) => portal('doorway', a, b, [[x, z - 0.85], [x, z + 0.85]], 2.6);
  arch('lobby', 'exchange', 0, split);
  door('lobby', 'office', -4, -19);
  door('lobby', 'reading', 4, -19);
  arch('exchange', 'news', 0, 1);
  door('news', 'telegraph', -4, 6);
  door('news', 'tickets', -4, 18);
  door('news', 'barber', 4, 6);
  door('news', 'coats', 4, 18);
  arch('north_parlor', 'reception', -5, split);
  arch('south_parlor', 'reception', 5, split);
  portal('sliding_doors', 'north_parlor', 'south_parlor', [[0, -20], [0, -16]], 3.5);
  arch('reception', 'dining', 0, 1);
  for (const x of [-6, 6]) arch('dining', 'tea', x, 16);
  const doorOn = (a, b, x, z) => portal('doorway', a, b, [[x - 0.45, z], [x + 0.45, z]], 2.4);
  front.forEach(([a, b], i) => doorOn('guest_' + (201 + i), 'guest_hall', round((a + b) / 2), zc0));
  back.forEach(([a, b], i) => doorOn('guest_' + (205 + i), 'guest_hall', round((a + b) / 2), zc1));
  portal('archway', 'guest_stairs', 'guest_hall', [[round(-X + 1), zc1], [-8.2, zc1]], 3.2);
  const stairs = [{ id: 'main_stair', from: { level: 0, room: 'exchange' }, to: { level: 1, room: 'reception' },
    polygon: rect(-1.6, -9.8, 1.6, -1.1), width_m: 3.2, risers: 30, tread_m: 0.3, ...REC },
  { id: 'guest_stair', from: { level: 1, room: 'reception' }, to: { level: 2, room: 'guest_stairs' },
    polygon: rect(-X, -10.3, round(-X + 2), -1.3), width_m: 2, risers: 30, tread_m: 0.3, ...REC }];

  // The two smaller blocks supply the missing bays in the main block. Keep the
  // outermost shop windows centered, trimming the jambs where the walls return.
  for (const [block, side] of [[hotel, 'E'], [pavilion, 'E'], [hotel, 'S'], [corner, 'S']]) {
    const face = block.faces[side], east = side === 'E';
    for (const { index } of levels) face.bays.at.forEach((s, bay) => {
      const ov = face.override?.find(o => o.bays.includes(bay) && o.storeys.includes(index));
      const spec = { ...face.storeys[index], ...ov };
      const pos = east ? cv - block.box[1] - s : cu - block.box[0] - s;
      const half = Math.min(spec.w / 2, (east ? X : Z) - Math.abs(pos));
      const edge = [pos + half, pos - half].map(v => east ? [v, -Z] : [X, v]);
      const owner = rooms.find(r => r.level === index && segmentOnEdge(edge, r.polygon, 0.01));
      // the guest floor stops at the corner: the Quincy windows beyond it open on no room
      if (!owner && index === 2 && !east && pos >= split) return;
      if (!owner) throw Error(`Palmer House: ${block.name} ${side} bay ${bay}, floor ${index} has no room`);
      const entry = block === pavilion && !index && !bay;
      portal(entry ? 'street_door' : 'window', owner.id, 'outside', edge, round(spec.sill + spec.h), {
        grade: 'inferred', sources: [PHOTO, PLATE], sill_m: entry ? 0 : spec.sill, state: entry ? 'closed' : 'fixed',
      });
    });
  }
  const plan = {
    schema: SCHEMA, building: id, year: 1871, kit: 'landmark', library: library.id, label: 'Palmer House',
    note: 'The first Palmer House at State and Quincy opened on 26 September 1870. The New Orleans Republican places the grand exchange on the street floor and the parlors one flight above. Partitions, the stair, furnishings and lighting are reconstructed. One guest floor is drawn over the State Street parlors, reached by a second flight from the reception floor; the basement, elevator and the other guest floors are omitted.',
    grade: 'reconstructed', sources: [PRESS, PHOTO, PLATE, 'andreas_1885_v2_buildings'],
    footprint: { width_m: 2 * X, depth_m: 2 * Z, eave_m: round(hotel.storeys.reduce((a, b) => a + b)) },
    walk_cell_m: 0.1, levels, rooms, portals, stairs, slots: [], lamps, fittings: [], seats: [],
  };
  setOutGuestChambers(plan);   // T-4089: each guest chamber set out by its number
  return { id, front: 'E', wall_m: WALL_M, plan };
}
