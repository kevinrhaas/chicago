// T-4093. Three places of the Great Fire as interior plans, written by
// tools/build_landmark_interiors_1871.mjs: the Water Works' engine house on Pine Street, the
// Galena elevator on the river's North Branch, and the O'Leary cottages and barn on DeKoven Street.
//
// The engine house: Andreas (vol. 2, p. 69, from the city engineer's reports) gives the engine room
// (142 by 60 feet, 36 feet in the clear), the two-storey centre of the front (the main entrance,
// a large reception room and the engineers' offices below; drafting rooms and the engineers'
// sleeping rooms above), the gallery midway between floor and ceiling round the whole interior
// "from which could be viewed the operations of the engines", the pump space under the floor (not
// entered), the boiler rooms behind, and the engines: two of the old works', Quintard's of 1867
// (eighteen million gallons a day) and a fourth, built in Pittsburgh, "in place ... and nearly
// ready for use" in 1871. The engines' form and places, the gallery's arcade and the partitions
// are reconstructed (L-1871-fire-places-interiors-4093 in docs/LIBERTIES.md).
//
// The elevator: Trollope (North America, vol. 1, ch. XI), at Chicago's and Buffalo's elevators in
// October 1861: the railway vans emptied into the building, the grain carried up in buckets on a
// band inside a wooden trunk "divided within" (up one side, down the other), run into a measure
// of forty bushels and weighed with the figures marked before the porter's eye, who works the
// shoot's door with a finger while the teller writes the figure down, then spouted to the bins or
// the vessel. The building is the one the town draws (Carbutt's stereograph, Andreas's table);
// its floors, legs, scales and spouts are laid out on Trollope's account (reconstructed).
//
// The O'Leary cottage and barn: Andreas (vol. 2, pp. 707-708) gives the barn (wood, 16 by 20 feet,
// 14 feet high, the upper part "recently filled with hay", several cows, a calf and a horse, "the
// usual litter"), the McLaughlins in the front house and the O'Learys behind. Rooms and furniture
// are reconstructed.
import { planner, openings, drawOrder, faceAt, rect, bounds, r3, REC } from './civic-1871.mjs';
import { engineMeasures, binPosts, measureAt } from './works-decor.mjs';

const ANDREAS_WW = 'andreas_1885_v2_water_works';
const ANDREAS = 'andreas_1885_v2';
const WW_STEREO = 'loc_stereo_1s12374_water_works';
const TROLLOPE = 'trollope_1862_north_america_v1';
const CARBUTT = 'loc_stereo_1s47911_carbutt_cnw_elevator';
const MOUNTFORD = 'loc_cph_3b04891_oleary_cottage';
const CURREY = 'currey_1912_v2_oleary_house_plate';   // T-4628: the cottages' street front

/** The exterior face's line, moved in by the wall, as a plan edge between a and c. */
export function inward(toPlan, face, wall) {
  const n = { S: [0, 1], N: [0, -1], E: [-1, 0], W: [1, 0] }[face];
  const o = toPlan(0, 0), d = toPlan(n[0], n[1]);
  const v = [d[0] - o[0], d[1] - o[1]];
  return (f, a, c) => {
    const m = { S: [0, 1], N: [0, -1], E: [-1, 0], W: [1, 0] }[f];
    const dd = toPlan(m[0], m[1]), vv = [dd[0] - o[0], dd[1] - o[1]];
    return [a, c].map((p) => [r3(p[0] + vv[0] * wall), r3(p[1] + vv[1] * wall)]);
  };
}

/** The exterior's steps up to a door (landmark_1871.py steps) as the plan's stoop, on any face. */
export function stoopAt(step, box, toPlan, wall) {
  const n = step.n, rise = step.rise ?? 0.17, tread = step.tread ?? 0.32, out = [];
  const [nu, nv] = { S: [0, -1], N: [0, 1], E: [1, 0], W: [-1, 0] }[step.face];
  for (let i = 0; i < n; i++) {
    const near = i === 0 ? -wall : tread * i, far = tread * (i + 1);
    const pts = [[step.s0, near], [step.s1, near], [step.s1, far], [step.s0, far]].map(([s, d]) => {
      const [u, v] = faceAt(box, step.face, s);
      return toPlan(u + nu * d, v + nv * d).map(r3);
    });
    out.push({ kind: i === 0 ? 'landing' : 'step', side: 'front', y: r3(rise * (n - i)), pts });
  }
  return out;
}

/**
 * A frame cottage's stoop (landmark_1871.py stoop, T-4628) as the plan's: the landing before the
 * door, then the flight's treads running down along the wall from the landing's end.
 */
export function stoopAlong(st, box, toPlan, wall) {
  const n = st.n, rise = st.z / n, tread = st.tread ?? 0.26, deep = st.out ?? 1.0;
  const left = (st.run ?? 'left') === 'left', sgn = left ? -1 : 1, top = left ? st.s0 : st.s1;
  const [nu, nv] = { S: [0, -1], N: [0, 1], E: [1, 0], W: [-1, 0] }[st.face];
  const deck = (kind, sa, sb, d0, y) => ({ kind, side: 'front', y: r3(y),
    pts: [[sa, d0], [sb, d0], [sb, deep], [sa, deep]].map(([s, d]) => {
      const [u, v] = faceAt(box, st.face, s);
      return toPlan(u + nu * d, v + nv * d).map(r3);
    }) });
  const out = [deck('landing', st.s0, st.s1, -wall, st.z)];
  for (let i = 1; i < n; i++) {
    const a = top + sgn * tread * (i - 1), b = top + sgn * tread * i;
    out.push(deck('step', Math.min(a, b), Math.max(a, b), 0, st.z - rise * i));
  }
  return out;
}

// --- the Water Works engine house ---------------------------------------------------------------

export function pumpingStation({ sidecarOf, library, WALL_M, SCHEMA }) {
  const id = 'chicago_pumping_station_1871';
  const sc = sidecarOf(id).phases[0].form.composition.value;
  const blocks = sc.blocks;
  const [main, , pav, boilN, boilS] = blocks;
  const BOX = [main.box[0], pav.box[1], main.box[2], boilN.box[3]];
  const cu = (BOX[0] + BOX[2]) / 2, cv = (BOX[1] + BOX[3]) / 2;
  // Fronting Pine Street (S of the footprint): x across the front, z back toward the lake.
  const toPlan = (u, v) => [r3(cu - u), r3(v - cv)];
  const W = WALL_M;
  const X = r3((main.box[2] - main.box[0]) / 2 - W);
  const F = r3(pav.box[1] - cv + W), FM = r3(main.box[1] - cv + W), MB = r3(main.box[3] - cv - W), Z = r3(boilN.box[3] - cv - W);
  const PX = r3((pav.box[2] - pav.box[0]) / 2 - W);
  // the engine room's floor and the gallery "midway between the floor and ceiling"; its ceiling 36 feet clear
  const CLEAR = r3(36 * 0.3048), MID = r3(CLEAR / 2);
  const levels = [
    { index: 0, floor_m: 0, height_m: MID },
    { index: 1, floor_m: MID, height_m: r3(main.storeys.reduce((a, h) => a + h, 0) - MID) },
  ];
  const P = planner(levels);
  const { room, join, seat } = P;
  const G = 1.6, GW = 2.4;              // the gallery's width along the front and back, and at the ends (its stairs climb there)
  const FW = 9, FB = r3(FM + 4.5);      // the front's two-storey centre: 18 m across, 4.5 m deep
  const PASS = 1.5;                     // the passage from the entrance to the engine room
  const ring = (y) => ({
    s: [[-X, FM], [-FW, FM], [-FW, FB], [FW, FB], [FW, FM], [X, FM], [X, FM + G], [FW + G, FM + G], [FW + G, FB + G], [-FW - G, FB + G], [-FW - G, FM + G], [-X, FM + G]].map((p) => p.map(r3)),
    w: rect(X - GW, FM + G, X, MB - G),
    e: rect(-X, FM + G, -X + GW, MB - G),
    n: rect(-X, MB - G, X, MB),
  });
  const R = ring();
  const centre = [[-X + GW, FM + G], [-FW - G, FM + G], [-FW - G, FB + G], [FW + G, FB + G], [FW + G, FM + G], [X - GW, FM + G], [X - GW, MB - G], [-X + GW, MB - G]].map((p) => p.map(r3));
  const tee = [[-PX, F], [PX, F], [PX, FM], [PASS, FM], [PASS, FB], [-PASS, FB], [-PASS, FM], [-PX, FM]].map((p) => p.map(r3));

  // the main floor: the entrance between the reception room and the engineers' offices, the
  // engine room and the aisles under the gallery round it
  room('entrance', 0, 'public_corridor', 'Main entrance', tee, { sources: [ANDREAS_WW], ceiling: { form: 'flat', height_m: r3(MID - 0.3) } });
  room('reception', 0, 'hotel_parlor', 'Reception room', rect(PASS, FM, FW, FB), { sources: [ANDREAS_WW], ceiling: { form: 'flat', height_m: r3(MID - 0.3) } });
  room('engineers', 0, 'office', "Engineers' offices", rect(-FW, FM, -PASS, FB), { sources: [ANDREAS_WW], ceiling: { form: 'flat', height_m: r3(MID - 0.3) } });
  room('engine_room', 0, 'engine_room', 'Engine room', centre,
    { sources: [ANDREAS_WW], grade: 'inferred', spans_levels: 1, lampsEvery: 0, ceiling: { form: 'flat', height_m: CLEAR },
      note: "Andreas gives 142 by 60 feet and 36 feet in the clear; the room inside the aisles and the front's centre is drawn to that height, the engines' pumps in the space below the floor not entered." });
  for (const [k, label] of [['s', 'Front aisle'], ['w', 'West aisle'], ['e', 'East aisle'], ['n', 'Back aisle']]) {
    room(`aisle_${k}`, 0, 'engine_room', label, R[k], { sources: [], lampsEvery: 9, lamp: ['gas_bracket', 'gas'] });
  }
  // the gallery round the whole interior, over the aisles, the front's upper floor in its middle
  for (const [k, label] of [['s', 'Gallery (front)'], ['w', 'Gallery (west)'], ['e', 'Gallery (east)'], ['n', 'Gallery (back)']]) {
    room(`gallery_${k}`, 1, 'engine_gallery', label, R[k], { sources: [ANDREAS_WW], grade: 'inferred', lampsEvery: 9, lamp: ['gas_bracket', 'gas'],
      ceiling: { form: 'flat', height_m: r3(CLEAR - MID) } });
  }
  room('upper_hall', 1, 'public_corridor', 'Upper hall', tee, { sources: [], ceiling: { form: 'flat', height_m: 4.6 } });
  room('drafting', 1, 'office', 'Drafting room', rect(-FW, FM, -PASS, FB), { sources: [ANDREAS_WW], ceiling: { form: 'flat', height_m: 4.6 } });
  room('sleeping', 1, 'chamber', "Engineers' sleeping room", rect(PASS, FM, FW, FB), { sources: [ANDREAS_WW], ceiling: { form: 'flat', height_m: 4.6 } });
  // the boiler rooms behind, nineteen feet apart, the stack between them
  const bN = boilN.box.map((v, i) => (i % 2 ? v - cv : cu - v)), bS = boilS.box.map((v, i) => (i % 2 ? v - cv : cu - v));
  room('boilers_north', 0, 'boiler_room', 'Boiler room', rect(Math.min(bN[0], bN[2]) + W, MB, Math.max(bN[0], bN[2]) - W, Z),
    { sources: [ANDREAS_WW], spans_levels: 1, ceiling: { form: 'open_joists', height_m: r3(boilN.storeys[0] - 0.3) }, lampsEvery: 8, lamp: ['gas_bracket', 'gas'] });
  room('boilers_south', 0, 'boiler_room', 'Boiler room', rect(Math.min(bS[0], bS[2]) + W, MB, Math.max(bS[0], bS[2]) - W, Z),
    { sources: [ANDREAS_WW], spans_levels: 1, ceiling: { form: 'open_joists', height_m: r3(boilS.storeys[0] - 0.3) }, lampsEvery: 8, lamp: ['gas_bracket', 'gas'] });

  join('entrance', 'reception', [[PASS, -12.8], [PASS, -11.6]]);
  join('entrance', 'engineers', [[-PASS, -12.8], [-PASS, -11.6]]);
  join('entrance', 'aisle_s', [[-PASS, FB], [PASS, FB]], 'archway', 4.2);
  join('reception', 'aisle_s', [[FW, -11.6], [FW, -10.4]]);
  join('engineers', 'aisle_s', [[-FW, -11.6], [-FW, -10.4]]);
  // the arcade under the gallery: an arch to every four metres of the engine room's side
  const arcade = (a, b, level, kind, head) => {
    const [p, q] = [a, b], len = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(len / 4)), w = Math.min(2.8, len / n - 0.8);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, c = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], h = w / 2 / len;
      const e = [[c[0] - (q[0] - p[0]) * h, c[1] - (q[1] - p[1]) * h], [c[0] + (q[0] - p[0]) * h, c[1] + (q[1] - p[1]) * h]];
      join(level, 'engine_room', e, kind, head);
    }
  };
  const inner = {
    s: [[[-X + GW, FM + G], [-FW - G, FM + G]], [[-FW - G, FM + G], [-FW - G, FB + G]], [[-FW - G, FB + G], [FW + G, FB + G]], [[FW + G, FB + G], [FW + G, FM + G]], [[FW + G, FM + G], [X - GW, FM + G]]],
    w: [[[X - GW, FM + G], [X - GW, MB - G]]],
    e: [[[-X + GW, FM + G], [-X + GW, MB - G]]],
    n: [[[-X + GW, MB - G], [X - GW, MB - G]]],
  };
  for (const [k, edges] of Object.entries(inner)) for (const [a, b] of edges) {
    arcade(a.map(r3), b.map(r3), `aisle_${k}`, 'archway', 4.4);
    P.portals.push({ id: 'p' + (P.portals.length + 1), kind: 'void', rooms: [`gallery_${k}`, 'engine_room'], edge: [a, b].map((p) => p.map(r3)),
      sill_m: 0, head_m: r3(CLEAR - MID - 0.35), state: 'fixed', grade: 'inferred', sources: [ANDREAS_WW] });   // open to its iron railing (works-decor.mjs)
  }
  // the aisles and the galleries run on round the corners
  for (const [lvl, pre] of [[0, 'aisle_'], [1, 'gallery_']]) {
    join(`${pre}s`, `${pre}w`, [[X - GW, FM + G], [X, FM + G]], 'archway', lvl ? 4.0 : 4.4);
    join(`${pre}s`, `${pre}e`, [[-X, FM + G], [-X + GW, FM + G]], 'archway', lvl ? 4.0 : 4.4);
    join(`${pre}n`, `${pre}w`, [[X - GW, MB - G], [X, MB - G]], 'archway', lvl ? 4.0 : 4.4);
    join(`${pre}n`, `${pre}e`, [[-X, MB - G], [-X + GW, MB - G]], 'archway', lvl ? 4.0 : 4.4);
  }
  join('upper_hall', 'gallery_s', [[-0.7, FB], [0.7, FB]]);
  join('upper_hall', 'drafting', [[-PASS, -12.8], [-PASS, -11.6]]);
  join('upper_hall', 'sleeping', [[PASS, -12.8], [PASS, -11.6]]);
  join('drafting', 'gallery_s', [[-FW, -11.6], [-FW, -10.4]]);
  const dN = (bN[0] + bN[2]) / 2, dS = (bS[0] + bS[2]) / 2;
  join('aisle_n', 'boilers_north', [[dN - 0.8, MB], [dN + 0.8, MB]], 'doorway', 2.9);
  join('aisle_n', 'boilers_south', [[dS - 0.8, MB], [dS + 0.8, MB]], 'doorway', 2.9);

  // iron stairs up to the gallery at both ends of the room
  const rise = levels[1].floor_m, risers = Math.ceil(rise / 0.21), tread_m = 0.26, run = r3((risers - 1) * tread_m + 0.2);
  for (const [sid, k, x0, x1] of [['stair_west', 'w', X - 1.3, X - 0.2], ['stair_east', 'e', -X + 0.2, -X + 1.3]]) {
    P.stairs.push({ id: sid, from: { level: 0, room: `aisle_${k}` }, to: { level: 1, room: `gallery_${k}` },
      polygon: rect(x0, -6.0, x1, -6.0 + run), width_m: r3(x1 - x0), risers, tread_m, ...REC, sources: [] });
  }

  // the engines: Quintard's of 1867 and the Pittsburgh engine of 1871 either side of the way in,
  // the old works' two beyond them (their places are reconstructed; civic-decor draws them)
  const ez = r3((FB + G + MB - G) / 2);
  const engines = [
    { id: 'old_west', x: 15.2, scale: 0.72, label: 'Engine of the old works' },
    { id: 'quintard', x: 6.4, scale: 1.0, label: "Quintard's engine (1867)" },
    { id: 'pittsburgh', x: -6.4, scale: 1.12, label: 'The Pittsburgh engine (1871), nearly ready' },
    { id: 'old_east', x: -15.2, scale: 0.72, label: 'Engine of the old works' },
  ].map((e) => ({ ...e, z: ez }));
  // T-4093 follow-up: each engine's floor, bed, rail, flywheel and pedestals, held off the walk (a
  // visitor walked through the engines): the engineer's boarded floor round the bed, black with oil
  // (reconstructed; the room's paving is brick)
  for (const e of engines) {
    const m = engineMeasures(e, centre);
    seat(`${e.id}_bed`, 'engine_room', 0, 'grease_stain', [r3((m.x0 + m.x1) / 2), r3((m.z0 + m.z1) / 2)], 0, [r3(m.z1 - m.z0), r3(m.x1 - m.x0)], 0.01, ['wear', 'engine']);
  }
  // a workbench, the engineers' tool rack and oil cans on the aisles; the boilers and their coal.
  // (`facing_deg` turns from +x toward +z, and a footprint is [across the front, front to back]: what
  // stands against a room's far wall faces 270, what looks up the room 90. Written as 0 and 180 the
  // three boilers of a room stood sideways through each other and the walls.)
  seat('bench_w', 'aisle_n', 0, 'workbench', [16.4, MB - 0.45], 270, [2.4, 0.75], 0.9, ['bench']);
  seat('tools_w', 'aisle_n', 0, 'tool_rack', [8.6, MB - 0.2], 270, [1.6, 0.25], 1.6, ['rack']);
  seat('bench_e', 'aisle_n', 0, 'workbench', [-16.8, MB - 0.45], 270, [2.4, 0.75], 0.9, ['bench']);
  seat('oil', 'aisle_n', 0, 'barrel', [-13.6, MB - 0.45], 0, [0.6, 0.6], 0.9, ['barrel']);
  for (const [rid, b] of [['boilers_north', bN], ['boilers_south', bS]]) {
    const x0 = Math.min(b[0], b[2]) + W, x1 = Math.max(b[0], b[2]) - W, n = 3, step = (x1 - x0) / n;
    for (let i = 0; i < n; i++) seat(`${rid}_boiler_${i}`, rid, 0, 'brick_boiler', [r3(x0 + step * (i + 0.5)), r3((MB + Z) / 2 - 0.6)], 90, [r3(step - 0.7), 6.4], 8.3, ['boiler'], [ANDREAS_WW]);
    seat(`${rid}_coal`, rid, 0, 'coal_bin', [r3((x0 + x1) / 2), Z - 0.7], 270, [r3(x1 - x0 - 1.0), 1.2], 1.0, ['coal']);
    seat(`${rid}_barrow`, rid, 0, 'hand_truck', [x0 + 1.0, MB + 1.4], 90, [0.6, 1.2], 1.0, ['truck']);
  }
  // the drafting room's tables under its windows and the engineers' sleeping room
  for (const [k, x] of [[0, -7.2], [1, -4.4]]) {
    seat(`drafting_table_${k}`, 'drafting', 1, 'work_table', [x, FM + 1.1], 90, [1.8, 1.0], 0.92, ['table']);
    seat(`drafting_stool_${k}`, 'drafting', 1, 'high_stool', [x, FM + 2.0], 270, [0.4, 0.4], 0.72, ['stool']);
  }
  seat('plan_press', 'drafting', 1, 'cabinet', [-5.8, FB - 0.33], 270, [1.6, 0.55], 1.0, ['cabinet']);
  seat('plan_case', 'drafting', 1, 'bookcase', [-8.74, FB - 2.6], 0, [1.4, 0.45], 2.0, ['bookcase']);

  // windows and the door: the engine house's long faces at both heights; the centre's front at
  // its ground and top storeys (its middle storey's windows stand against the upper floor's slab)
  const boilerAt = (s, face) => {
    const [u] = faceAt(main.box, face, s);
    return [boilN, boilS].some((b) => u + 0.9 > b.box[0] && u - 0.9 < b.box[2]);
  };
  const ats = (b, face) => b.faces[face]?.bays?.at ?? [];
  openings(P, {
    blocks, toPlan, levels, name: 'Water Works', sources: [WW_STEREO, ANDREAS_WW],
    faces: [[0, 'S'], [0, 'N'], [0, 'E'], [0, 'W'], [2, 'S']],
    map: (storey, bi) => (bi === 2 ? (storey === 0 ? { level: 0 } : storey === 2 ? { level: 1 } : null) : storey <= 1 ? { level: storey } : null),
    skip: (bi, face, storey, bay) => bi === 0 && face === 'N' && boilerAt(ats(main, 'N')[bay], 'N'),
    edgeAt: inward(toPlan, 'S', W),
  });
  for (const p of P.portals) if (p.kind === 'street_door') p.sill_m = 0;

  const plan = {
    schema: SCHEMA, building: id, year: 1871, kit: 'landmark', library: library.id, label: 'Water Works engine house',
    note: "Entered by the main door in the centre of the Pine Street front. Andreas (vol. 2, p. 69) gives the engine room, the gallery round it, the front's two storeys of offices and the boiler rooms behind; the engines' form and places, the arcade under the gallery and the partitions are reconstructed. The pump space under the floor is not entered. See L-1871-fire-places-interiors-4093.",
    grade: 'reconstructed', sources: [ANDREAS_WW, WW_STEREO],
    footprint: { width_m: r3(2 * X), depth_m: r3(Z - F), eave_m: r3(main.storeys.reduce((a, h) => a + h, 0)),
      parts: [
        { id: 'engine_house', polygon: rect(-X, FM, X, MB) },
        { id: 'centre', polygon: rect(-PX, F, PX, FB) },
        { id: 'boilers_north', polygon: rect(Math.min(bN[0], bN[2]) + W, MB - 1, Math.max(bN[0], bN[2]) - W, Z), levels: [0] },
        { id: 'boilers_south', polygon: rect(Math.min(bS[0], bS[2]) + W, MB - 1, Math.max(bS[0], bS[2]) - W, Z), levels: [0] },
      ] },
    walk_cell_m: 0.1, levels, rooms: drawOrder(P, ['engine_room', 'engine_gallery', 'public_corridor']), portals: P.portals, stairs: P.stairs, lamps: P.lamps,
    slots: [], fittings: [], seats: P.seats, engines,
  };
  return { id, front: 'S', wall_m: WALL_M, box: BOX, plan };
}

// --- the Galena elevator --------------------------------------------------------------------------

export function galenaElevator({ sidecarOf, library, WALL_M, SCHEMA }) {
  const id = 'galena_elevator_1871';
  const sc = sidecarOf(id).phases[0].form.composition.value;
  const blocks = sc.blocks;
  const [bins, cupola, engine] = blocks;
  const BOX = [bins.box[0], engine.box[1], bins.box[2], bins.box[3]];
  const cu = (BOX[0] + BOX[2]) / 2, cv = (BOX[1] + BOX[3]) / 2;
  // Fronting the track (E of the footprint): x along the building, z from the track toward the river.
  const toPlan = (u, v) => [r3(cv - v), r3(cu - u)];
  const W = WALL_M;
  const box = (b) => { const [x0, z0] = toPlan(b.box[2], b.box[3]), [x1, z1] = toPlan(b.box[0], b.box[1]); return [x0 + W, z0 + W, x1 - W, z1 - W].map(r3); };
  const [X0, F, X1, B] = box(bins), [CX0, CZ0, CX1, CZ1] = box(cupola), [EX0, EZ0, EX1, EZ1] = box(engine);
  const st = bins.storeys, cs = cupola.storeys;
  const levels = [
    { index: 0, floor_m: 0, height_m: st[0] },
    { index: 1, floor_m: st[0], height_m: st[1] },
    { index: 2, floor_m: r3(st[0] + st[1]), height_m: st[2] },
    { index: 3, floor_m: cupola.z0, height_m: r3(cs[0] + cs[1]) },
    { index: 4, floor_m: r3(cupola.z0 + cs[0] + cs[1]), height_m: cs[2] },
  ];
  const P = planner(levels);
  const { room, join, seat } = P;
  // the working floor under the bins, the cars' doors on the track, the vessels' on the river
  room('working_floor', 0, 'elevator_floor', 'Working floor', rect(X0, F, X1, B),
    { sources: [TROLLOPE, CARBUTT], lampsEvery: 11, lamp: ['lantern', 'kerosene'], ceiling: { form: 'open_joists', height_m: r3(st[0] - 0.3) } });
  room('engine_house', 0, 'boiler_room', 'Engine house', rect(X1, EZ0, EX1, EZ1),
    { sources: [], spans_levels: 1, lampsEvery: 0, ceiling: { form: 'open_joists', height_m: r3(engine.storeys[0] - 0.3) } });
  join('working_floor', 'engine_house', [[X1, r3(EZ0 + 2.2)], [X1, r3(EZ0 + 3.6)]]);
  // the stair climbs between the bins to the cupola in a shaft of two lanes along the river
  // wall, each flight beside the one below it and a landing at every turn. (A flight climbs
  // toward the end of its upper room with more floor: assemble.mjs flightDirection.)
  const SZ0 = r3(CZ1 - 3.0), lane1 = [r3(SZ0 + 0.2), r3(SZ0 + 1.4)], lane2 = [r3(SZ0 + 1.6), r3(SZ0 + 2.8)];
  const RUN = 8.6, LAND = 1.2;
  const A1 = r3(X1 - 1.0), A0 = r3(A1 - 5.2), B1 = r3(A0 - LAND), B0 = r3(B1 - RUN), C1 = r3(B0 - LAND), C0 = r3(C1 - RUN);
  room('stair_1', 1, 'elevator_stair', 'Stair between the bins', rect(B0 - 1.4, SZ0, X1 - 0.3, CZ1), { sources: [], lampsEvery: 5, lamp: ['lantern', 'kerosene'] });
  room('stair_2', 2, 'elevator_stair', 'Stair between the bins', rect(C0 - 1.4, SZ0, B1 + 0.6, CZ1), { sources: [], lampsEvery: 5, lamp: ['lantern', 'kerosene'] });
  room('stair_head', 3, 'elevator_stair', 'Stair head', rect(C0 - 1.6, SZ0, C1 + 0.3, CZ1), { sources: [], lampsEvery: 5, lamp: ['lantern', 'kerosene'] });
  const scale = [[CX0, CZ0], [CX1, CZ0], [CX1, CZ1], [C1 + 0.3, CZ1], [C1 + 0.3, SZ0], [C0 - 1.6, SZ0], [C0 - 1.6, CZ1], [CX0, CZ1]].map((q) => q.map(r3));
  room('scale_floor', 3, 'scale_floor', 'Scale floor', scale, { sources: [TROLLOPE], lampsEvery: 10, lamp: ['lantern', 'kerosene'], ceiling: { form: 'open_joists', height_m: r3(cs[0] + cs[1] - 0.3) } });
  room('garner_floor', 4, 'garner_floor', 'Garner floor', rect(CX0, CZ0, CX1, CZ1), { sources: [TROLLOPE], lampsEvery: 10, lamp: ['lantern', 'kerosene'], ceiling: { form: 'open_joists', height_m: r3(cs[2] - 0.3) } });
  join('stair_head', 'scale_floor', [[r3(C0 - 1.5), SZ0], [r3(C0 - 0.1), SZ0]], 'doorway', 2.4);
  for (const [rid, x] of [['stair_1', A0 - 0.6], ['stair_2', B0 - 0.7], ['stair_head', C0 - 0.8]]) {
    P.lamps.push({ id: 'lamp_' + (P.lamps.length + 1), room: rid, kind: 'lantern', fixed: true, at: [r3(x), r3(levels[P.rooms.find((r) => r.id === rid).level].floor_m + 2.2), r3(SZ0 + 1.5)], tags: ['kerosene'], ...REC });
  }
  const flight = (sid, from, to, x0, x1, lane, tread_m) => {
    const lf = P.rooms.find((r) => r.id === from).level, lt = P.rooms.find((r) => r.id === to).level;
    const risers = Math.ceil((levels[lt].floor_m - levels[lf].floor_m) / 0.216);
    P.stairs.push({ id: sid, from: { level: lf, room: from }, to: { level: lt, room: to },
      polygon: rect(x0, lane[0], x1, lane[1]), width_m: 1.2, risers, tread_m, ...REC, sources: [] });
  };
  flight('stair_a', 'working_floor', 'stair_1', A0, A1, lane1, 0.24);
  flight('stair_b', 'stair_1', 'stair_2', B0, B1, lane2, 0.22);
  flight('stair_c', 'stair_2', 'stair_head', C0, C1, lane1, 0.22);
  flight('stair_d', 'scale_floor', 'garner_floor', 3.0, 8.2, [r3(SZ0 - 3.0), r3(SZ0 - 1.8)], 0.26);

  // the legs: one at each car door, its boot at the floor and its head in the cupola (decor)
  const ats = (b, face) => (b.faces[face]?.bays?.at ?? []);
  const doors = (b, face, len) => {
    const s = b.faces[face].bays, n = s.n, m = s.margin, step = (len - 2 * m) / (n - 1);
    return Array.from({ length: n }, (_, i) => toPlan(...faceAt(b.box, face, m + step * i)));
  };
  const carDoors = doors(bins, 'E', bins.box[3] - bins.box[1]).map(([x]) => x);
  const riverDoors = doors(bins, 'W', bins.box[3] - bins.box[1]).map(([x]) => x);
  const legs = carDoors.map((x, i) => ({ id: `leg_${i + 1}`, x: r3(x), z: r3(F + 2.6), head: x > CX0 + 1 && x < CX1 - 1 }));
  // tally desks at the doors, a platform scale for bagged grain, hand trucks and brooms
  for (const [i, x] of carDoors.entries()) seat(`car_scale_${i}`, 'working_floor', 0, 'platform_scale', [r3(x + 2.2), r3(F + 1.0)], 0, [0.9, 1.2], 0.6, ['scale']);
  seat('tally_desk', 'working_floor', 0, 'standing_desk', [r3(carDoors[1] - 2.4), r3(F + 0.6)], 90, [1.2, 0.6], 1.1, ['desk']);
  seat('tally_stool', 'working_floor', 0, 'high_stool', [r3(carDoors[1] - 2.4), r3(F + 1.2)], 270, [0.4, 0.4], 0.75, ['stool']);
  for (const [i, x] of riverDoors.entries()) if (i % 2 === 0) seat(`truck_${i}`, 'working_floor', 0, 'hand_truck', [r3(x + 1.6), r3(B - 1.2)], 0, [0.6, 1.2], 1.1, ['truck']);
  // Trollope's measures: under each garner a hopper scale, its beam before the porter's eye and
  // the teller's desk beside it
  for (const [i, L] of legs.filter((l) => l.head).entries()) {
    seat(`teller_desk_${i}`, 'scale_floor', 3, 'standing_desk', [r3(L.x - 2.6), r3(L.z + 3.2)], 180, [1.2, 0.6], 1.1, ['desk'], [TROLLOPE]);
    seat(`teller_stool_${i}`, 'scale_floor', 3, 'high_stool', [r3(L.x - 3.2), r3(L.z + 3.2)], 0, [0.4, 0.4], 0.75, ['stool']);
  }
  // T-4093 follow-up: the machinery's floor held off the walk (a visitor walked through the legs,
  // the posts, the measures and the garners): the boards round each worn and grimed with grain dust
  const wf = P.rooms.find((r) => r.id === 'working_floor');
  for (const [k, [x, z]] of binPosts(wf, P.stairs).posts.entries()) seat(`post_wear_${k}`, 'working_floor', 0, 'stand_wear', [r3(x), r3(z)], 0, [0.5, 0.5], 0.01, ['wear']);
  for (const L of legs) seat(`${L.id}_boot_wear`, 'working_floor', 0, 'floor_wear', [L.x, r3(L.z - 0.05)], 0, [1.3, 1.7], 0.01, ['wear']);
  for (const L of legs.filter((l) => l.head)) {
    const m = measureAt(L), gz = L.z + 2.3;
    seat(`${L.id}_scale_wear`, 'scale_floor', 3, 'floor_wear', [r3((m.x0 + m.x1) / 2), r3((m.z0 + m.z1) / 2)], 0, [r3(m.z1 - m.z0), r3(m.x1 - m.x0)], 0.01, ['wear']);
    seat(`${L.id}_garner_wear`, 'garner_floor', 4, 'floor_wear', [r3(L.x + 0.05), r3((L.z - 0.5 + gz + 1.05) / 2)], 0, [r3(gz + 1.05 - L.z + 0.5), 2.2], 0.01, ['wear']);
  }
  // the drive shaft along the front wall over the windows, in lengths, at the height the legs' belts climb to
  const lengths = 7, run = (CX1 - CX0 - 1.0) / lengths;
  for (let k = 0; k < lengths; k++) {
    seat(`drive_shaft_${k + 1}`, 'garner_floor', 4, 'line_shafting', [r3(CX0 + 0.5 + run * (k + 0.5)), r3(CZ0 + 0.52)], 90, [r3(run), 1.0], 0.5, ['shafting']);
    Object.assign(P.seats.at(-1), { base_m: 2.18, blocks: false });
  }
  seat('engine', 'engine_house', 0, 'steam_engine', [r3((X1 + EX1) / 2 - 0.5), r3(EZ1 - 3.2)], 90, [3.4, 1.6], 1.8, ['engine']);
  seat('boiler', 'engine_house', 0, 'boiler', [r3((X1 + EX1) / 2 + 0.3), r3(EZ0 + 1.25)], 0, [1.9, 4.6], 2.3, ['boiler']);
  seat('coal', 'engine_house', 0, 'coal_bin', [r3(EX1 - 0.7), r3(EZ0 + 1.3)], 180, [2.2, 1.1], 1.0, ['coal']);

  openings(P, {
    blocks, toPlan, levels, name: 'Galena elevator', sources: [CARBUTT],
    faces: [[0, 'E'], [0, 'W'], [1, 'E'], [1, 'W'], [1, 'S'], [1, 'N'], [2, 'S'], [2, 'W']],
    map: (storey, bi) => (bi === 0 ? (storey === 0 ? { level: 0 } : null) : bi === 1 ? (storey === 1 ? { level: 3 } : storey === 2 ? { level: 4 } : null) : { level: 0 }),
    edgeAt: inward(toPlan, 'E', W),
  });
  // the car doors open at the floor; the river doors stand over it, for the shipping spouts
  for (const p of P.portals) if (p.kind === 'street_door') { if (p.sill_m > 0.25) p.kind = 'hoist_door'; else p.sill_m = 0; }

  const plan = {
    schema: SCHEMA, building: id, year: 1871, kit: 'landmark', library: library.id, label: 'Galena elevator',
    note: "Entered by the car doors on the track. Trollope (1862) gives the elevator's working: the grain carried up in buckets on a band in a divided wooden trunk, run into forty-bushel measures and weighed before the porter's eye, the teller writing each figure, and spouted down to the bins or the vessel. The floors, legs, scales, spouts and the stair between the bins are laid out on that account; their places are reconstructed. The bins themselves are not entered. See L-1871-fire-places-interiors-4093.",
    grade: 'reconstructed', sources: [TROLLOPE, CARBUTT],
    footprint: { width_m: r3(EX1 - X0), depth_m: r3(B - F), eave_m: r3(st.reduce((a, h) => a + h, 0)),
      parts: [
        { id: 'bin_house', polygon: rect(X0, F, X1, B), levels: [0, 1, 2] },
        { id: 'cupola', polygon: rect(CX0, CZ0, CX1, CZ1), levels: [3, 4] },
        { id: 'engine_house', polygon: rect(X1 - 0.5, EZ0, EX1, EZ1), levels: [0, 1] },
      ] },
    walk_cell_m: 0.1, levels, rooms: drawOrder(P, ['elevator_floor']), portals: P.portals, stairs: P.stairs, lamps: P.lamps,
    slots: [], fittings: [], seats: P.seats, legs, river_doors: riverDoors.map(r3),
  };
  return { id, front: 'E', wall_m: WALL_M, box: BOX, plan };
}

// --- the O'Leary cottages and barn --------------------------------------------------------------

export function olearyCottage({ sidecarOf, library, WALL_M, SCHEMA }) {
  const id = 'oleary_cottage_1871';
  const sc = sidecarOf(id).phases[0].form.composition.value;
  const blocks = sc.blocks;
  const [front, rear] = blocks;
  // T-4628: the two houses to their own widths (the rear one stands out past the front one's east side)
  const BOX = [Math.min(front.box[0], rear.box[0]), front.box[1], Math.max(front.box[2], rear.box[2]), rear.box[3]];
  const cu = (BOX[0] + BOX[2]) / 2, cv = (BOX[1] + BOX[3]) / 2;
  const toPlan = (u, v) => [r3(cu - u), r3(v - cv)];
  const W = WALL_M;
  const fb = [cu - front.box[2] + W, front.box[1] - cv + W, cu - front.box[0] - W, front.box[3] - cv - W].map(r3);
  const rb = [cu - rear.box[2] + W, rear.box[1] - cv + W, cu - rear.box[0] - W, rear.box[3] - cv - W].map(r3);
  // the floors stand some four feet over the yard, on posts boarded in: seven risers up each stoop
  const levels = [{ index: 0, floor_m: front.storeys[0], height_m: front.storeys[1] }];
  const P = planner(levels);
  const { room, join } = P;
  // T-4093 review: a lamp on a bracket on the wall, not a stand on the floor
  const oil = { lampsEvery: 3.5, lamp: ['oil_lamp_bracket', 'kerosene'] };
  // the front house, the McLaughlins' (Andreas): Catherine O'Leary's "two front rooms". The room on
  // DeKoven Street takes the door and the front window (the photograph in Currey), the bedroom is
  // behind it, the chimney's stack between them
  const FZ = r3(fb[1] + 3.3);
  room('front_room', 0, 'kitchen', "The McLaughlins' front room", rect(fb[0], fb[1], fb[2], FZ), { sources: [ANDREAS, CURREY], ...oil });
  room('front_bedroom', 0, 'chamber', "The McLaughlins' bedroom", rect(fb[0], FZ, fb[2], fb[3]), { sources: [ANDREAS], ...oil });
  join('front_room', 'front_bedroom', [[r3(fb[2] - 1.5), FZ], [r3(fb[2] - 0.7), FZ]], 'doorway', 2.0);
  // the rear house, the O'Learys' and their five children; its door on the yard side, toward the
  // barn; the kitchen next the front house, under the chimney, the bedroom at the back
  const RZ = r3(rb[1] + 2.7);
  room('rear_kitchen', 0, 'kitchen', "The O'Learys' kitchen", rect(rb[0], rb[1], rb[2], RZ), { sources: [ANDREAS, MOUNTFORD], ...oil, ceiling: { form: 'flat', height_m: r3(rear.storeys[1] - 0.3) } });
  room('rear_bedroom', 0, 'chamber', "The O'Learys' bedroom", rect(rb[0], RZ, rb[2], rb[3]), { sources: [ANDREAS], ...oil, ceiling: { form: 'flat', height_m: r3(rear.storeys[1] - 0.3) } });
  join('rear_kitchen', 'rear_bedroom', [[0.4, RZ], [1.2, RZ]], 'doorway', 2.0);
  // the McLaughlins' bed against the bedroom's back wall, clear of its door (T-4093 review); its head
  // to that wall and its foot to the street (T-4093 follow-up: facing west it stood 0.23 m into the
  // side wall, its headboard across the room). A three-quarter bed, 4 ft 4 in by 6 ft 3 in.
  P.seat('mclaughlin_bed', 'front_bedroom', 0, 'bedstead', [r3(fb[0] + 0.72), r3(fb[3] - 0.99)], 270, [1.32, 1.9], 1.0, ['bed']);
  openings(P, {
    blocks, toPlan, levels, name: "O'Leary cottages", sources: [CURREY, MOUNTFORD],
    faces: [[0, 'S'], [0, 'E'], [0, 'W'], [1, 'E'], [1, 'N'], [1, 'W']],
    map: (storey) => (storey === 1 ? { level: 0 } : null),
    edgeAt: inward(toPlan, 'S', W),
  });
  for (const p of P.portals) if (p.kind === 'street_door') p.sill_m = 0;
  const stoop = [
    ...(sc.steps ?? []).flatMap((s) => stoopAt(s, blocks[s.block].box, toPlan, W)),
    ...(sc.stoops ?? []).flatMap((s) => stoopAlong(s, blocks[s.block].box, toPlan, W)),
  ];

  const plan = {
    schema: SCHEMA, building: id, year: 1871, kit: 'landmark', library: library.id, label: "The O'Leary cottages",
    note: "The two frame cottages at 137 DeKoven Street, 'one behind the other and practically attached': the McLaughlins' in front, entered from the street by the stoop along its front, the O'Learys' behind, entered from the yard. Andreas (vol. 2, pp. 707-708) gives who lived where; the rooms, their partitions and furniture are reconstructed. See L-1871-fire-places-interiors-4093.",
    grade: 'reconstructed', sources: [ANDREAS, CURREY, MOUNTFORD],
    footprint: { width_m: r3(BOX[2] - BOX[0] - 2 * W), depth_m: r3(rb[3] - fb[1]), eave_m: r3(front.storeys[0] + front.storeys[1]),
      parts: [{ id: 'front', polygon: rect(...fb) }, { id: 'rear', polygon: rect(...rb) }] },
    walk_cell_m: 0.1, levels, rooms: P.rooms, portals: P.portals, stairs: P.stairs, lamps: P.lamps,
    slots: [], fittings: [], seats: P.seats, stoop,
  };
  return { id, front: 'S', wall_m: WALL_M, box: BOX, plan };
}

export function olearyBarn({ sidecarOf, library, WALL_M, SCHEMA }) {
  const id = 'oleary_barn_1871';
  const sc = sidecarOf(id).phases[0].form.composition.value;
  const blocks = sc.blocks;
  const [barn] = blocks;
  const BOX = barn.box;
  const cu = (BOX[0] + BOX[2]) / 2, cv = (BOX[1] + BOX[3]) / 2;
  const toPlan = (u, v) => [r3(cu - u), r3(v - cv)];
  const W = WALL_M;
  const X = r3(cu - BOX[0] - W), Z = r3(cv - BOX[1] - W);
  // the stable under the loft's floor joists; the loft, "recently filled with hay", is not entered
  const levels = [{ index: 0, floor_m: 0, height_m: 2.5 }];
  const P = planner(levels);
  const { room, seat } = P;
  room('stable', 0, 'stable_floor', 'Stable', rect(-X, -Z, X, Z),
    { sources: [ANDREAS], grade: 'inferred', lampsEvery: 0, ceiling: { form: 'open_joists', height_m: r3(barn.storeys[0] - 0.25) } });
  P.lamps.push({ id: 'lantern_1', room: 'stable', kind: 'lantern', fixed: true, at: [0.3, 1.85, -0.6], tags: ['kerosene'], ...REC });
  // several cows in stalls along the west wall, the horse's stall on the east, the calf loose.
  // T-4093 follow-up: a stall's open end faces the aisle (facing_deg is the way its front looks, its
  // depth along it): the cows' stalls faced north and overlapped each other by half a metre, the
  // horse's faced the north door. A cow's stall 3 ft 7 in wide and 5 ft deep, a horse's 4 ft 7 in by
  // 6 ft 3 in (the barn is 14 by 18 feet inside); the aisle between them about 2 ft 9 in.
  for (let i = 0; i < 4; i++) {
    seat(`cow_stall_${i}`, 'stable', 0, 'horse_stall', [r3(-X + 0.76), r3(-Z + 0.62 + i * 1.14)], 0, [1.1, 1.52], 1.35, ['stall', 'cow'], [ANDREAS]);
  }
  seat('horse_stall', 'stable', 0, 'horse_stall', [r3(X - 0.95), 0.55], 180, [1.4, 1.9], 1.5, ['stall', 'horse'], [ANDREAS]);
  seat('feed', 'stable', 0, 'feed_bin', [-0.25, r3(-Z + 0.3)], 90, [0.7, 0.55], 0.8, ['feed']);
  // the hay forked down from the loft lies in the corner by the north door, clear of its way
  seat('hay', 'stable', 0, 'hay', [r3(-X + 0.45), r3(Z - 0.4)], 0, [0.7, 0.8], 0.8, ['hay'], [ANDREAS]);
  seat('pail_1', 'stable', 0, 'pail', [r3(X - 0.3), -1.2], 0, [0.3, 0.3], 0.3, ['pail']);
  seat('pail_2', 'stable', 0, 'stable_bucket', [r3(X - 0.35), -2.15], 0, [0.35, 0.35], 0.35, ['pail']);
  // the fork and the harness hang on the east wall (they stood stretched along the floor)
  seat('fork', 'stable', 0, 'pitchfork', [r3(X - 0.06), -0.75], 180, [0.3, 0.1], 1.6, ['fork']);
  Object.assign(P.seats.at(-1), { anchor: 'hung', mount_m: 0.1, blocks: false });
  seat('pegs', 'stable', 0, 'harness_pegs', [r3(X - 0.06), 1.75], 180, [1.0, 0.1], 0.6, ['harness']);
  Object.assign(P.seats.at(-1), { anchor: 'hung', mount_m: 1.25, blocks: false });
  // "the usual litter": straw trodden flat on the floor, under foot, not a heap across the aisle
  seat('litter', 'stable', 0, 'straw_litter', [-0.25, 0.1], 90, [0.9, 3.6], 0.01, ['litter'], [ANDREAS]);
  P.seats.at(-1).blocks = false;
  // the hay dropped through the hatch at the ladder's foot, which keeps a visitor off the ladder
  seat('hay_fall', 'stable', 0, 'straw_litter', [r3(X - 0.5), r3(Z - 0.72)], 180, [0.7, 0.6], 0.01, ['litter']);
  openings(P, {
    blocks, toPlan, levels, name: "O'Leary barn", sources: [],
    faces: [[0, 'S'], [0, 'N']],
    map: (storey) => (storey === 0 ? { level: 0 } : null),
    edgeAt: inward(toPlan, 'S', W),
  });
  for (const p of P.portals) if (p.kind === 'street_door') { p.sill_m = 0; p.grade = 'reconstructed'; }

  const plan = {
    schema: SCHEMA, building: id, year: 1871, kit: 'landmark', library: library.id, label: "The O'Leary barn",
    note: "The barn where the fire began, a frame building sixteen by twenty feet and fourteen feet high on the alley: Andreas (vol. 2, pp. 707-708) gives the cows, the calf and the horse, the hay recently put up in the loft and the litter on the floor. The stalls, their places and the loft's ladder are reconstructed; no picture of the barn is known. See L-1871-fire-places-interiors-4093.",
    grade: 'reconstructed', sources: [ANDREAS],
    footprint: { width_m: r3(2 * X), depth_m: r3(2 * Z), eave_m: r3(barn.storeys[0] + barn.storeys[1]) },
    walk_cell_m: 0.1, levels, rooms: P.rooms, portals: P.portals, stairs: P.stairs, lamps: P.lamps,
    slots: [], fittings: [], seats: P.seats,
    // the ladder to the loft in the north-east corner beside the horse's stall (it stood in the north
    // doorway), the hatch over it
    loft: { ladder: [r3(X - 0.62), 0, r3(Z - 0.72)], hatch: rect(r3(X - 1.2), r3(Z - 1.2), r3(X - 0.3), r3(Z - 0.25)) },
  };
  return { id, front: 'S', wall_m: WALL_M, box: BOX, plan };
}
