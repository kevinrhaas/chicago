// T-4088. The first Palmer House at State and Quincy. See docs/RESEARCH/palmer_house_1871.md.
import { segmentOnEdge } from './geometry.mjs';
import { guestLampTags, setOutGuestChambers } from './hotel-guest-floor.mjs';
import { authoring } from './hotel-public-decor.mjs';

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
  const { seats, fixtures, seat, raised, fix } = authoring(levels);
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
  // The hotel's office is its desk: the counter across the room from the lobby door with the
  // register and bell on it, the key rack behind, the safe, and trunks waiting for the porter.
  // The account names the office; all of its fittings are reconstructed.
  room('office', 0, 'hotel_hall', 'Hotel office', -X, -Z, -4, split);
  {
    const cz = round(split - 2.6), wall = split;
    seat('office_counter', 'office', 0, 'shop_counter', [-8.5, cz], 270, [6, 0.75], 0.95, ['counter']);
    fix('office', 'counter_front', [-8.5, cz], 270, { w: 6, top: 'marble' });
    fix('office', 'register', [-7.7, cz - 0.02], 270, { y: 0.965 });
    seat('office_back_counter', 'office', 0, 'shop_counter', [-8.5, round(wall - 0.27)], 270, [3.8, 0.5], 0.9, ['counter']);
    fix('office', 'counter_front', [-8.5, round(wall - 0.27)], 270, { w: 3.8, d: 0.5, h: 0.9 });
    fix('office', 'key_rack', [-8.5, wall], 270, { w: 3.6 });
    raised('office_clock', 'office', 0, 'wall_clock', [-8.5, round(wall - 0.06)], 270, 2.55, [0.45, 0.12], 0.7);
    for (const [k, x] of [-9.9, -9.2, -7.2].entries()) raised('office_ledger_' + k, 'office', 0, 'ledger', [x, round(wall - 0.27)], 270, 0.915, [0.45, 0.35], 0.1);
    seat('office_safe', 'office', 0, 'safe', [-11.65, round(wall - 0.5)], 270, [0.8, 0.8], 1.3, ['safe']);
    seat('office_stool', 'office', 0, 'high_stool', [-9.4, round(cz + 0.95)], 270, [0.4, 0.4], 0.75, ['stool']);
    // a table where a guest writes his telegram or waits for his bill
    seat('office_table', 'office', 0, 'library_table', [-8.3, -19.6], 270, [1.6, 0.9], 0.76, ['table']);
    for (const [k, [x, z, f]] of [[-8.3, -20.5, 90], [-8.3, -18.7, 270]].entries()) seat('office_chair_' + k, 'office', 0, 'chair', [x, z], f, [0.45, 0.45], 0.9, ['chair']);
    raised('office_table_ledger', 'office', 0, 'ledger', [-8.6, -19.6], 270, 0.76, [0.45, 0.35], 0.1);
    seat('office_settle', 'office', 0, 'hall_settle', [round(-X + 0.36), -19.5], 0, [1.6, 0.6], 1.2, ['settle']);
    for (const [k, [x, z, f]] of [[-5.2, -23.2, 180], [-5.3, -22.1, 180], [-6.3, -23.3, 90]].entries()) seat('office_trunk_' + k, 'office', 0, 'trunk', [x, z], f, [0.9, 0.5], 0.6, ['trunk']);
  }
  room('reading', 0, 'hotel_parlor', 'Reading and sitting room', 4, -Z, X, split);
  rooms.at(-1).use = {
    furnishing: ['library_table', 'leather_chairs', 'bookcases', 'parlor_suite', 'writing_desk', 'easy_chairs'],
    dressing: 'library_room', display: [{ piece: 'books', on: 'bookcase', n: 6 }],
  };
  room('exchange', 0, 'hotel_hall', 'Grand exchange', -X, split, X, 1);
  room('news', 0, 'hotel_hall', 'News stand', -4, 1, 4, Z,
    'The news stand is placed in a passage serving the other street-floor businesses.');
  // The accounts identify the businesses. Their counters, fittings and stock are reconstructed:
  // the day's papers in piles on the counter and hung over their sticks, the weeklies in their
  // wrappers, bound books on the shelves behind. The barber's pole stands at his door.
  {
    seat('news_counter', 'news', 0, 'shop_counter', [2.6, 12], 180, [6, 0.75], 0.95, ['counter']);
    fix('news', 'counter_front', [2.6, 12], 180, { w: 6 });
    fix('news', 'news_counter', [2.6, 12], 180, { y: 0.965, w: 5.7 });
    seat('news_bookcase', 'news', 0, 'bookcase', [3.78, 12], 180, [3, 0.4], 2, ['bookcase']);
    for (const [j, y] of [0.5, 0.95, 1.4].entries()) for (let i = 0; i < 4; i++) raised(`news_books_${j}_${i}`, 'news', 0, 'books', [3.8, round(10.95 + i * 0.7)], 180, y, [0.6, 0.24], 0.26, ['goods']);
    fix('news', 'news_rack', [4, 9.3], 180, { w: 1.9 });
    fix('news', 'news_rack', [4, 14.7], 180, { w: 1.9 });
    seat('news_stool', 'news', 0, 'high_stool', [3.3, 15.4], 180, [0.4, 0.4], 0.75, ['stool']);
    raised('news_ledger', 'news', 0, 'ledger', [2.7, 14.75], 180, 0.965, [0.45, 0.35], 0.1);
    seat('news_settle', 'news', 0, 'hall_settle', [-3.68, 12], 0, [1.6, 0.6], 1.2, ['settle']);
    fix('news', 'news_rack', [-4, 9.6], 0, { w: 1.5, rows: 2, y0: 1.1 });
    fix('news', 'barber_pole', [4, 4.72], 180, {});
  }
  room('telegraph', 0, 'office', 'Telegraph office', -X, 1, -4, 13);
  rooms.at(-1).use = {
    furnishing: ['library_table', 'chairs', 'standing_desk', 'letter_files', 'office_desk', 'letter_press'],
    dressing: 'office', display: [{ piece: 'ledger', on: 'table' }, { piece: 'candlestick', on: 'table' }],
  };
  room('tickets', 0, 'office', 'Railroad ticket office', -X, 13, -4, Z);
  {
    const cz = round(Z - 2.3);
    seat('ticket_counter', 'tickets', 0, 'shop_counter', [-8.5, cz], 270, [6, 0.75], 0.95, ['counter']);
    fix('tickets', 'counter_front', [-8.5, cz], 270, { w: 6 });
    fix('tickets', 'wicket', [-8.5, cz], 270, { y: 0.965, w: 5.9, openings: [-1.5, 1.5] });
    for (const [k, x] of [-8.5, -6.2].entries()) raised('ticket_ledger_' + k, 'tickets', 0, 'ledger', [x, round(cz + 0.12)], 270, 0.965, [0.45, 0.35], 0.1);
    fix('tickets', 'ticket_case', [-9.5, Z], 270, { w: 2.8, cols: 14 });
    seat('ticket_letter_case', 'tickets', 0, 'letter_case', [-11.55, round(Z - 0.22)], 270, [1, 0.4], 1.8, ['case']);
    seat('ticket_safe', 'tickets', 0, 'safe', [-6.1, round(Z - 0.45)], 270, [0.8, 0.8], 1.3, ['safe']);
    seat('ticket_stool', 'tickets', 0, 'high_stool', [-8.5, round(cz + 0.95)], 270, [0.4, 0.4], 0.75, ['stool']);
    seat('ticket_settle', 'tickets', 0, 'hall_settle', [round(-X + 0.36), 17.6], 0, [1.6, 0.6], 1.2, ['settle']);
    // the roads' time-tables in their frames round the walls, and a map of the lines
    for (const [k, z] of [16.25, 21.72].entries()) fix('tickets', 'timetable', [-4, z], 180, { w: 0.72, k });
    raised('ticket_map', 'tickets', 0, 'wall_map', [-4.02, 20.3], 180, 1.25, [1.5, 0.03], 1.1);
    for (const [k, x] of [-10.9, -9.9, -8.9].entries()) fix('tickets', 'timetable', [x, 13], 90, { w: 0.72, k: k + 2 });
    for (const [k, z] of [14.4, 15.3, 19.6, 20.5].entries()) fix('tickets', 'timetable', [-X, z], 0, { w: 0.72, k: k + 1 });
    raised('ticket_clock', 'tickets', 0, 'wall_clock', [-9.5, round(Z - 0.06)], 270, 2.5, [0.45, 0.12], 0.7);
  }
  room('barber', 0, 'sales_room', 'Barber shop', 4, 1, X, 13);
  rooms.at(-1).use = { trade: 'barber', ...trades.trades.barber.rooms.sales_room };
  {
    // four chairs before their glasses on the south wall, each with its marble shelf of tonics and mugs
    for (const [k, x] of [5.5, 7.3, 9.1, 10.9].entries()) {
      seat('barber_chair_' + k, 'barber', 0, 'barber_chair', [x, 11.35], 90, [0.8, 0.9], 1.1, ['chair']);
      fix('barber', 'barber_glass', [x, 13], 270, {});
      fix('barber', 'barber_shelf', [x, 13], 270, { y: 0.98, w: 1.1, k });
      fix('barber', 'barber_rest', [x, 11.35], 90, {});
    }
    raised('barber_bottles', 'barber', 0, 'bottles', [6.4, 12.86], 270, 1.02, [0.4, 0.16], 0.26, ['goods']);
    seat('barber_washstand', 'barber', 0, 'washstand', [10.6, 1.25], 90, [0.9, 0.45], 0.8, ['washstand']);
    raised('barber_basin', 'barber', 0, 'pitcher_basin', [10.6, 1.25], 90, 0.8, [0.4, 0.35], 0.3, ['goods']);
    raised('barber_wash_glass', 'barber', 0, 'looking_glass', [10.6, 1.03], 90, 1.25, [0.5, 0.04], 0.7);
    seat('barber_stove', 'barber', 0, 'box_stove', [8.1, 1.5], 90, [0.65, 0.65], 0.9, ['stove']);
    seat('barber_bench', 'barber', 0, 'bench', [4.24, 9.6], 0, [2.4, 0.4], 0.45, ['bench']);
    seat('barber_hat_stand', 'barber', 0, 'hat_stand', [4.3, 8.0], 0, [0.5, 0.5], 1.9, ['stand']);
    fix('barber', 'barber_pole', [4, 4.5], 0, {});
    fix('barber', 'mug_rack', [6.2, 1], 90, {});
    // chairs under the window for those who wait their turn
    for (const [k, z] of [5.1, 5.8, 6.5].entries()) seat('barber_wait_' + k, 'barber', 0, 'chair', [round(X - 0.5), z], 180, [0.45, 0.45], 0.9, ['chair']);
  }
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
    walk_cell_m: 0.1, levels, rooms, portals, stairs, slots: [], lamps, fittings: [], seats, fixtures,
  };
  setOutGuestChambers(plan);   // T-4089: each guest chamber set out by its number
  return { id, front: 'E', wall_m: WALL_M, plan };
}
