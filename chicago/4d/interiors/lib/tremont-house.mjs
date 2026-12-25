// T-4088. The proposals of January 1861 give sizes and connections. Sheahan
// confirms the remodelling, not the positions of rooms. Only the two public
// storeys are planned here. Leave the untraced service ranges unplanned.
import { segmentOnEdge } from './geometry.mjs';
import { guestFloor, guestLampTags, setOutGuestChambers } from './hotel-guest-floor.mjs';
import { authoring } from './hotel-public-decor.mjs';

const WORKS = 'chicago_tribune_1861_01_22_tremont_house';
const PHOTO = 'loc_stereo_1s47905_tremont_house';
const PRINT = 'jevne_almini_1866_tremont_house_plate';
const r3 = n => Math.round(n * 1000) / 1000;
const rect = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]].map(p => p.map(r3));
const rec = { grade: 'reconstructed', sources: [] };

export function tremontHouse({ sidecarOf, library, trades, WALL_M, SCHEMA }) {
  const id = 'tremont_house_1871';
  const { box, storeys, faces } = sidecarOf(id).phases[0].form.composition.value.blocks[0];
  // Looking in from Dearborn: +x towards Lake Street, +z east into the hotel.
  const across = (box[3] - box[1]) / 2, deep = (box[2] - box[0]) / 2;
  const X = r3(across - WALL_M), Z = r3(deep - WALL_M), F = -Z;
  // T-4089: the public floors and one guest floor above them
  const levels = storeys.slice(0, 3).map((height_m, index) => ({ index, floor_m: r3(storeys.slice(0, index).reduce((a, b) => a + b, 0)), height_m }));
  const rooms = [], portals = [], lamps = [];
  const { seats, fixtures, seat, raised, fix } = authoring(levels);
  function room(id, level, kind, label, polygon, sources = []) {
    const height_m = r3(levels[level].height_m - 0.3);
    const ceiling = kind.startsWith('hotel_') ? { form: 'coved', height_m, cove_m: 0.25 } : { form: 'flat', height_m };
    rooms.push({ id, level, kind, label, polygon, ceiling, ...rec, sources });
    // Keep the middle clear of pendants in the two rooms sharing the well.
    const [[a, b], , [c, d]] = polygon;
    const nx = Math.ceil((c - a) / 7), nz = Math.ceil((d - b) / 7);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = a + (i + 0.5) * (c - a) / nx, z = b + (j + 0.5) * (d - b) / nz;
      lamps.push({ id: 'gas_' + (lamps.length + 1), room: id, kind: 'gas_pendant', fixed: true,
        at: [x, levels[level].floor_m + height_m - 0.7, z].map(r3), tags: guestLampTags(id), ...rec });
    }
  }
  function join(a, b, edge, kind = 'doorway') {
    portals.push({ id: 'p' + (portals.length + 1), kind, rooms: [a, b], edge,
      sill_m: 0, head_m: kind === 'archway' ? 3 : 2.6, state: kind === 'archway' ? 'fixed' : 'open', ...rec });
  }

  // The shop divisions follow the narrow piers of the iron shop fronts. The
  // doors to their back stores and the lobby are conjectural. Beers and
  // Emerson stand under the boards the exterior draws on Lake Street.
  // Keep the corrected Dearborn door inside the lobby and divide the shop
  // on the next pier toward Lake. The stair still rises to the exchange.
  const lobbyEnd = 5.486;
  room('rotunda', 0, 'hotel_lobby', 'Rotunda', rect(-8.23, F, lobbyEnd, 2.5), [WORKS, PHOTO]);
  room('south_store', 0, 'sales_room', 'Dearborn Street shop', rect(-X, F, -16.458, -9.956), [PRINT]);
  room('south_office', 0, 'office', 'Dearborn Street office', rect(-16.458, F, -8.23, -9.956));
  room('south_passage', 0, 'back_store', 'South stores', rect(-X, -9.956, -8.23, -6.5));
  room('north_store', 0, 'sales_room', 'Dearborn Street shop', rect(lobbyEnd, F, 10.972, -9.956), [PRINT]);
  room('corner', 0, 'office', 'Corner office', rect(10.972, F, X, -9.956), [PRINT]);
  room('north_passage', 0, 'back_store', 'North stores', rect(lobbyEnd, -9.956, 16.458, -5.69));
  room('lake_passage', 0, 'back_store', 'Lake Street stores', rect(13.5, -5.69, 16.458, Z));
  join('rotunda', 'south_passage', [[-8.23, -9], [-8.23, -7.6]]);
  join('rotunda', 'north_passage', [[lobbyEnd, -9], [lobbyEnd, -7.6]]);
  join('south_passage', 'south_store', [[-22, -9.956], [-20.6, -9.956]]);
  join('south_passage', 'south_office', [[-13, -9.956], [-11.6, -9.956]]);
  join('north_passage', 'north_store', [[7, -9.956], [8.4, -9.956]]);
  join('north_passage', 'corner', [[12, -9.956], [13.4, -9.956]]);
  join('north_passage', 'lake_passage', [[13.8, -5.69], [16, -5.69]], 'archway');
  for (const [shop, label, start, end, door] of [
    ['west_shop', 'Lake Street shop', -9.956, -4.267, -7.7],
    ['beers', 'J. Beers, clothing', -4.267, 1.422, -2],
    ['emerson', 'Edward Emerson, hats and caps', 1.422, 9.956, 5],
    ['east_shop', 'Lake Street shop', 9.956, Z, 15],
  ]) {
    room(shop, 0, 'sales_room', label, rect(16.458, start, X, end), [PRINT, 'edwards_chicago_directory_1871']);
    join(shop, shop === 'west_shop' ? 'north_passage' : 'lake_passage', [[16.458, door], [16.458, door + 1.4]]);
  }

  // Only Beers and Emerson have named trades here. Use different samples
  // of the general shop stock in the other four windows, without assigning
  // the tenants a trade absent from the sources.
  const sales = trades.trades;
  const displays = {
    beers: { trade: 'clothing', ...sales.clothing.rooms.sales_room,
      display: [{ piece: 'coat_on_peg', n: 5 }, { piece: 'cloth_bolts', on: 'show_case' }, { piece: 'cloth_bolts', on: 'counter', n: 2 }] },
    // T-4529: Emerson sold hats and caps, which is a sales room and no milliner's workroom: a
    // counter, show cases and hat stands, with the family's cloth and sewing left out.
    emerson: { furnishing: ['counter_run', 'show_cases', 'hat_stands', 'chairs', 'stove'], dressing: 'milliner',
      without: ['cloth_bolts', 'sewing_basket', 'curtains'],
      display: [{ piece: 'ledger', on: 'counter' }, { piece: 'looking_glass' }] },
    west_shop: { display: [{ piece: 'crockery', on: 'show_case', n: 2 }] },
    // Weigh parcels in the east shop, leaving the storeroom route clear.
    east_shop: { furnishing: ['counter_run', 'wall_shelving', 'show_case', 'stool', 'crates_and_barrels', 'scales'],
      display: [{ piece: 'shelf_goods', on: 'show_case' }, { piece: 'ledger', on: 'counter' }] },
    south_store: { display: [{ piece: 'cloth_bolts', on: 'show_case' }, { piece: 'shelf_goods', on: 'counter' }] },
    north_store: { display: [{ piece: 'hardware', on: 'show_case', n: 2 }] },
  };
  for (const r of rooms) if (displays[r.id]) r.use = displays[r.id];
  // Emerson dealt in hats and caps (the 1871 directory, as the building's record gives it): his
  // south wall carries them on their stands, band-boxes under. Shelves and stock are reconstructed.
  fix('emerson', 'hat_shelves', [20.2, 1.422], 90, { w: 3.4 });
  fix('emerson', 'hat_shelves', [24.4, 1.422], 90, { w: 3.4, k: 1 });
  // and a third case on the north wall, where a visitor at the door looks first
  fix('emerson', 'hat_shelves', [23.7, 9.956], 270, { w: 3, k: 2 });
  // The Dearborn Street office has no known tenant: it is furnished as a general business office,
  // desks to the window light, the press, safe and cases along the walls. Reconstructed.
  rooms.find(r => r.id === 'south_office').use = {
    furnishing: ['office_desk', 'chairs', 'standing_desk', 'letter_files', 'safe', 'letter_press', 'library_table', 'bookcases', 'hall_settle', 'stove'],
    dressing: 'office', display: [{ piece: 'ledger', on: 'table', n: 2 }, { piece: 'books', on: 'bookcase', n: 4 }, { piece: 'ledger', on: 'desk' }],
  };

  // The reported 40 by 60 foot exchange, its long axis on the grand stair.
  // The stair rises away from the street. Both landings are clear of doors.
  room('exchange', 1, 'hotel_hall', 'Exchange', rect(-10.21, -8.788, 1.982, 9.5), [WORKS]);
  const stairs = [{ id: 'grand_stair', from: { level: 0, room: 'rotunda' }, to: { level: 1, room: 'exchange' },
    polygon: rect(-5.514, -7.1, -2.714, 0.46), width_m: 2.8, risers: 28, tread_m: 0.28, ...rec, sources: [WORKS] }];
  room('south_parlor', 1, 'hotel_parlor', 'South parlor', rect(-X, F, -10.21, -8.788), [WORKS]);
  room('reception', 1, 'hotel_parlor', 'Reception room', rect(-10.21, F, 1.982, -8.788), [WORKS]);
  room('drawing_room', 1, 'hotel_parlor', 'Dearborn Street parlor', rect(1.982, F, 19.795, -8.788), [WORKS]);
  room('reading', 1, 'hotel_parlor', 'Reading room', rect(19.795, F, X, -9.5), [WORKS]);
  rooms.at(-1).use = {
    furnishing: ['library_table', 'leather_chairs', 'bookcases', 'parlor_suite', 'writing_desk', 'easy_chairs'],
    dressing: 'library_room', display: [{ piece: 'books', on: 'bookcase', n: 6 }],
  };
  join('exchange', 'reception', [[-5.4, -8.788], [-2.8, -8.788]], 'archway');
  join('reception', 'south_parlor', [[-10.21, -15], [-10.21, -12.5]], 'sliding_doors');
  join('reception', 'drawing_room', [[1.982, -15], [1.982, -12.5]], 'sliding_doors');
  join('drawing_room', 'reading', [[19.795, -15], [19.795, -12.5]], 'sliding_doors');

  // Keep the dining hall's 110 feet of depth and the ordinary's 24. Adjust
  // the proposed 40 and 60 foot frontages to the window piers, and take
  // the storey's clear height over the proposed 16 feet. The folding doors
  // are represented by the plan's paired sliding doors.
  room('hall', 1, 'hotel_dining', 'Dining hall', rect(-6.418, 9.5, X, Z), [WORKS]);
  room('ordinary', 1, 'hotel_dining', 'Ladies’ ordinary', rect(19.795, -9.5, X, 9.5), [WORKS]);
  room('private', 1, 'hotel_dining', 'Private dining room', rect(13.394, 2.49, 19.795, 9.5), [WORKS]);
  room('oyster', 1, 'hotel_dining', 'Oyster saloon', rect(1.982, -8.788, 19.795, 2.49), [WORKS]);
  {
    // The oyster saloon: the opener's marble counter along the north wall with its tins of oysters
    // on ice, the back bar behind, barrels in the shell beside it, and tables laid with cloth,
    // castor and plates on the half shell. The proposals name the room; its fittings are reconstructed.
    const T = 0.75, wall = 2.49;
    seat('oyster_bar', 'oyster', 1, 'bar_counter', [11, r3(wall - 1.55)], 270, [7.2, 0.7], 1.05, ['bar']);
    fix('oyster', 'oyster_bar', [11, r3(wall - 1.55)], 270, { y: 1.05, w: 7.2 });
    for (const [k, x] of [9.4, 11.8].entries()) {
      seat('oyster_back_bar_' + k, 'oyster', 1, 'back_bar', [x, r3(wall - 0.26)], 270, [2.4, 0.5], 2.3, ['back_bar']);
      for (const [j, y] of [1.02, 1.5].entries()) for (const [i, dx] of [-0.75, 0, 0.75].entries()) {
        raised(`oyster_ware_${k}_${j}_${i}`, 'oyster', 1, (i + j) % 2 ? 'bottles' : 'crockery', [r3(x + dx), r3(wall - 0.28)], 270, y, [0.5, 0.22], (i + j) % 2 ? 0.3 : 0.2, ['goods']);
      }
    }
    for (const [k, x] of [6.6, 15.4].entries()) {
      seat('oyster_barrel_' + k, 'oyster', 1, 'barrel', [x, r3(wall - 0.45)], 270, [0.6, 0.6], 0.85, ['barrel']);
      fix('oyster', 'shell_heap', [x, r3(wall - 0.45)], 270, { y: 0.85 });
    }
    for (const [k, x] of [8.4, 10.1, 11.9, 13.6].entries()) seat('oyster_stool_' + k, 'oyster', 1, 'high_stool', [x, r3(wall - 2.35)], 90, [0.4, 0.4], 0.75, ['stool']);
    let n = 0;
    for (const z of [-6.6, -3]) for (const x of [6.4, 10.2, 14, 17.8]) {
      const id = 'oyster_table_' + n++;
      seat(id, 'oyster', 1, 'dining_table', [x, z], 90, [1.8, 1.1], T, ['table']);
      fix('oyster', 'table_setting', [x, z], 90, { y: T, oysters: true, k: n });
      raised(id + '_dishes', 'oyster', 1, 'crockery', [r3(x - 0.42), z], 90, T + 0.012, [0.4, 0.22], 0.16, ['goods']);
      for (const [j, dx] of [-0.6, 0, 0.6].entries()) for (const s of [-1, 1]) {
        seat(`${id}_chair_${j}${s > 0 ? 'b' : 'a'}`, 'oyster', 1, 'chair', [r3(x + dx), r3(z + s * 0.82)], s > 0 ? 270 : 90, [0.45, 0.45], 0.9, ['chair']);
      }
    }
    seat('oyster_sideboard', 'oyster', 1, 'sideboard', [17.2, r3(-8.788 + 0.3)], 90, [1.6, 0.55], 1, ['sideboard']);
    fix('oyster', 'service_ware', [17.2, r3(-8.788 + 0.3)], 90, { y: 1 });
  }
  room('writing', 1, 'hotel_parlor', 'Writing room', rect(1.982, 2.49, 13.394, 9.5), [WORKS]);
  rooms.at(-1).use = { furnishing: ['library_table', 'leather_chairs', 'writing_desk', 'letter_files', 'parlor_suite', 'easy_chairs'],
    dressing: 'office', display: [{ piece: 'ledger', on: 'table', n: 2 }] };
  join('exchange', 'hall', [[-5.8, 9.5], [-2.4, 9.5]], 'archway');
  join('hall', 'ordinary', [[21, 9.5], [25.8, 9.5]], 'sliding_doors');
  join('hall', 'private', [[15, 9.5], [18, 9.5]], 'sliding_doors');
  join('exchange', 'oyster', [[1.982, -4], [1.982, -1]], 'archway');
  join('exchange', 'writing', [[1.982, 5], [1.982, 7]]);
  join('reading', 'ordinary', [[22, -9.5], [24, -9.5]]);

  // T-4089. The guest floor over the parlors: chambers of two windows each along Dearborn and Lake
  // Streets, a corridor behind each range, and a stair up from the exchange's west side to a stair
  // hall off the Dearborn corridor. The proposals give the house's rooms, not this plan.
  const G = guestFloor({
    level: 2, F, X, x0: -X, z1: Z, corridor: 2, depth: 5.2, perFront: 2, perSide: 2,
    front: faces.W.bays.at.map(at => r3(across - at)), side: faces.N.bays.at.map(at => r3(deep - at)),
    room: (rid, kind, label, polygon, use) => {
      room(rid, 2, kind, label, polygon);
      rooms.at(-1).use = use;
    },
    door: (a, b, edge, kind) => join(a, b, edge, kind),
  });
  room('guest_stairs', 2, 'stair_hall', 'Guest stair hall', rect(-10.21, G.hallZ, -6, -1.4));
  join('guest_stairs', G.hall, [[-9.8, G.hallZ], [-6.4, G.hallZ]], 'archway');
  stairs.push({ id: 'guest_stair', from: { level: 1, room: 'exchange' }, to: { level: 2, room: 'guest_stairs' },
    polygon: rect(-9.9, -7.6, -7.9, -2), width_m: 2, risers: 21, tread_m: 0.267, ...rec });

  // Both facade runs count downwards in plan coordinates. The four end
  // panes of the shop fronts reach past the wall inset. Keep a 4 cm jamb.
  for (const [face, centre, limit, point] of [
    [faces.W, across, X, x => [x, F]], [faces.N, deep, Z, z => [X, z]],
  ]) for (const { index: level } of levels) for (const [bay, at] of face.bays.at.entries()) {
    const override = face.override?.find(o => o.storeys.includes(level) && o.bays.includes(bay));
    const { kind, w, sill, h } = { ...face.storeys[level], ...override };
    const edge = [-1, 1].map(s => point(r3(s * Math.min(limit - 0.04, s * (centre - at) + w / 2))));
    const owner = rooms.find(r => r.level === level && segmentOnEdge(edge, r.polygon));
    if (!owner) throw Error(`Tremont House: opening ${JSON.stringify(edge)} on level ${level} crosses a partition`);
    const door = kind.startsWith('door');
    portals.push({ id: 'p' + (portals.length + 1), kind: door ? 'street_door' : 'window', rooms: [owner.id, 'outside'],
      edge, sill_m: sill, head_m: r3(sill + h), state: door ? 'closed' : 'fixed', grade: 'inferred', sources: [PHOTO, PRINT] });
  }
  const plan = {
    schema: SCHEMA, building: id, year: 1871, kit: 'landmark', library: library.id, label: 'Tremont House',
    note: 'Dearborn entrance and Lake Street shops from Carbutt and Jevne & Almini. The Tribune reported proposals in January 1861. Sheahan confirms the remodelling in 1866, not this layout. Storeys, partitions, stairs and furnishings are reconstructed. The dining hall follows the ceiling height of the existing building model. One guest floor is drawn over the parlors, reached by a flight from the exchange; the other guest floors and most service rooms are omitted.',
    grade: 'reconstructed', sources: [WORKS, PHOTO, PRINT, 'andreas_1885_v2_buildings', 'chicagology_prefire021', 'edwards_chicago_directory_1871'],
    footprint: { width_m: 2 * X, depth_m: 2 * Z, eave_m: r3(storeys.reduce((sum, h) => sum + h, 0)) },
    walk_cell_m: 0.1, levels, rooms, portals, stairs, lamps, slots: [], fittings: [], seats, fixtures,
  };
  setOutGuestChambers(plan);   // T-4089: each guest chamber set out by its number
  return { id, front: 'W', wall_m: WALL_M, plan };
}
