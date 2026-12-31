// T-4092. The Second Presbyterian Church's audience room and St. Michael's nave in October 1871,
// written as interior plans by tools/build_landmark_interiors_1871.mjs.
//
// Second Presbyterian, Wabash Avenue and Washington Street: Andreas (vol. 1, pp. 305-306) gives
// the building 73 by 130 feet, dedicated 24 January 1851, its main entrance on Wabash Avenue and
// another on Michigan Avenue at the east end; a session room on the first floor and a semicircular
// lecture room on the second; the interior "lofty, the walls being fifty feet high"; "galleries
// along the sides and a gallery for the choir and organ facing the pulpit"; a clock; the body of
// the church seating eighteen hundred; stained glass windows. No interior picture of it is known.
// The galleries' depth, the stairs, the vestibule, the pews' lines and the east rooms' places are
// reconstructed (L-1871-church-naves-interiors-4092). The pews' shaped ends, the communion table,
// the half-round lecture room with its lobbies and the organ gallery's five bays are
// L-1871-churches-interiors.
//
// St. Michael's, Hurlbut and Linden Streets: Andreas (vol. 2, p. 405) gives a very large brick
// church of 200 by 80 feet, finished just before the fire, whose walls stood through it. The
// National Register nomination for the Old Town Triangle (item 8, pp. 15-16) gives the entrance
// front of three doors, the church "restored to its original form, complete to the 190 foot long
// nave" one year after the fire, the ribs of its vaulting and its supporting columns, and the
// choir and organ loft over the entrance. Its 1871 altars, colours and furnishings are not known:
// those the nomination gives are of 1881 and 1902, and are not drawn. The arcade's bays, the
// sanctuary's depth, the sacristies and the pews are reconstructed.
import { planner, openings, drawOrder, rect, r3, REC } from './civic-1871.mjs';
import { inward, stoopAt } from './works-1871.mjs';

const ANDREAS_V1 = 'andreas_1884_v1';
const ANDREAS_V2 = 'andreas_1885_v2';
const CLARK_SP = 'newberry_clark_prefire_second_presbyterian';
const PLATE_SM = 'andreas_1885_v2_st_michaels_plates';
const NRHP_OT = 'nrhp_old_town_triangle';

/** Rows of pews facing +z (toward the pulpit or the altar), between x0 and x1, from z0 to z1. */
function pews(P, rid, level, x0, x1, z0, z1, { pitch = 0.95, facing = 90, prefix = rid, sources = [], piece = 'pew' } = {}) {
  const n = Math.floor((z1 - z0) / pitch), len = r3(x1 - x0);
  for (let i = 0; i < n; i++) {
    const z = z0 + pitch * (i + 0.5);
    P.seat(`${prefix}_pew_${i}`, rid, level, piece, [r3((x0 + x1) / 2), r3(z)], facing, [len, 0.62], 0.95, ['pew'], sources);
  }
  return n;
}

/**
 * T-4599. A fitting church-decor.mjs draws from blocks, as a piece of the period-furniture collection
 * stands in its place on a computer (door.mjs prepareEntry, `drawn`): the seat it is drawn at, the
 * decor it `replaces` and the seats it `drops` (candlesticks that stood on the blocks; the drawn
 * altar carries its own). It blocks only where no seat of the blocks' own already holds the visitor off.
 */
const fitting = (id, rid, piece, replaces, at, floor_m, facing_deg, footprint, height_m, drops = []) => ({
  id, room: rid, group: 'authored', piece, anchor: 'centre', at: at.map(r3), floor_m: r3(floor_m), facing_deg,
  footprint: footprint.map(r3), height_m, blocks: false, tags: ['fitting'], grade: 'reconstructed', sources: [], basis: 'reconstructed',
  replaces, drops });

/** An arcade: an arch to every `bay` metres of the edge from a to b, the piers between them walls. */
function arcade(P, a, b, from, to, kind, head, bay, pier) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / bay)), w = Math.max(1.0, len / n - pier);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, c = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], h = w / 2 / len;
    P.join(from, to, [[c[0] - (b[0] - a[0]) * h, c[1] - (b[1] - a[1]) * h], [c[0] + (b[0] - a[0]) * h, c[1] + (b[1] - a[1]) * h]].map((p) => p.map(r3)), kind, head);
  }
}

// --- the Second Presbyterian Church ------------------------------------------------------------

export function secondPresbyterian({ sidecarOf, library, WALL_M, SCHEMA }) {
  const id = 'second_presbyterian_church_1871';
  const sc = sidecarOf(id).phases[0].form.composition.value;
  const blocks = sc.blocks, tower = sc.towers[0];
  const BOX = [0, 0, blocks[0].box[2], blocks[2].box[3]];
  const cu = (BOX[0] + BOX[2]) / 2, cv = (BOX[1] + BOX[3]) / 2;
  // Fronting Wabash Avenue (W of the footprint): x across the front (south is -x), z east toward Michigan Avenue.
  const toPlan = (u, v) => [r3(v - cv), r3(u - cu)];
  const W = WALL_M;
  const X = r3(cv - W), Z = r3(cu - W), F = -Z;
  // the tower in the Wabash and Washington corner: its base is a room of its own
  const half = tower.stages[0].w / 2;
  const [TX, TZ] = toPlan(tower.at[0] + half, tower.at[1] + half);
  // "The interior was lofty, the walls being fifty feet high": the galleries' floor a third of the way up
  const HIGH = r3(50 * 0.3048), G0 = 4.6;
  const levels = [
    { index: 0, floor_m: 0, height_m: G0 },
    { index: 1, floor_m: G0, height_m: r3(HIGH - G0) },
  ];
  const P = planner(levels);
  const { room, join, seat } = P;
  const VZ = -18.4;                 // the vestibule's back wall
  const WG = -14.0;                 // the choir and organ gallery's front
  const GW = 4.0;                   // the side galleries' depth
  const EZ = 14.2;                  // the east end: the session room below, the lecture room over it
  const AISLE_CEIL = r3(blocks[0].storeys.reduce((a, h) => a + h, 0) - G0 - 0.3);   // under the aisles' roofs
  const under = [[TX, VZ], [X, VZ], [X, WG], [-X, WG], [-X, TZ], [TX, TZ]].map((p) => p.map(r3));
  const westGallery = [[TX, F], [X, F], [X, WG], [-X, WG], [-X, TZ], [TX, TZ]].map((p) => p.map(r3));

  room('vestibule', 0, 'church_vestibule', 'Vestibule', rect(TX, F, X, VZ), { sources: [ANDREAS_V1], lampsEvery: 5, ceiling: { form: 'flat', height_m: r3(G0 - 0.3) },
    note: 'Inside the three Wabash Avenue doors, under the choir and organ gallery; its depth is reconstructed.' });
  room('tower_base', 0, 'church_vestibule', 'Tower', rect(-X, F, TX, TZ), { sources: [CLARK_SP], spans_levels: 1, lampsEvery: 0,
    ceiling: { form: 'flat', height_m: 9.0 }, note: "The tower's base, its bell ropes hanging from the belfry; reconstructed." });
  room('under_west', 0, 'church_nave', 'Under the organ gallery', under, { sources: [ANDREAS_V1], lampsEvery: 5, ceiling: { form: 'flat', height_m: r3(G0 - 0.3) } });
  room('under_south', 0, 'church_nave', 'Under the south gallery', rect(-X, WG, -X + GW, EZ), { sources: [ANDREAS_V1], lampsEvery: 5, ceiling: { form: 'flat', height_m: r3(G0 - 0.3) } });
  room('under_north', 0, 'church_nave', 'Under the north gallery', rect(X - GW, WG, X, EZ), { sources: [ANDREAS_V1], lampsEvery: 5, ceiling: { form: 'flat', height_m: r3(G0 - 0.3) } });
  room('church', 0, 'church_nave', 'The church', rect(-X + GW, WG, X - GW, EZ),
    { sources: [ANDREAS_V1], grade: 'inferred', spans_levels: 1, lampsEvery: 0, ceiling: { form: 'flat', height_m: r3(HIGH - 0.3) },
      note: 'Andreas (vol. 1) gives the interior lofty, its walls fifty feet high, galleries along the sides and the choir and organ gallery facing the pulpit, seats for eighteen hundred and stained glass windows; the room inside the galleries is drawn to that height.' });
  room('session_room', 0, 'office', 'Session room', rect(-X, EZ, X, Z), { sources: [ANDREAS_V1], grade: 'inferred', lampsEvery: 5,
    ceiling: { form: 'flat', height_m: r3(G0 - 0.3) }, note: 'The session room of the first floor (Andreas, vol. 1); its place behind the pulpit is reconstructed.' });
  // the galleries
  room('gallery_west', 1, 'church_gallery', 'Choir and organ gallery', westGallery, { sources: [ANDREAS_V1], grade: 'inferred', lampsEvery: 6, lamp: ['gas_bracket', 'gas'],
    ceiling: { form: 'flat', height_m: AISLE_CEIL } });
  room('gallery_south', 1, 'church_gallery', 'South gallery', rect(-X, WG, -X + GW, EZ), { sources: [ANDREAS_V1], grade: 'inferred', lampsEvery: 6, lamp: ['gas_bracket', 'gas'],
    ceiling: { form: 'flat', height_m: AISLE_CEIL } });
  room('gallery_north', 1, 'church_gallery', 'North gallery', rect(X - GW, WG, X, EZ), { sources: [ANDREAS_V1], grade: 'inferred', lampsEvery: 6, lamp: ['gas_bracket', 'gas'],
    ceiling: { form: 'flat', height_m: AISLE_CEIL } });
  // "a semicircular lecture room on the second" story: a half-round of twelve sides against the
  // church's east wall, its curve reaching the building's east end; the corners it leaves either
  // side are its lobbies off the galleries (the south one has the storey's window)
  const LR = r3(Z - EZ), RR = LR / Math.cos(Math.PI / 24);
  const arc = Array.from({ length: 12 }, (_, k) => {
    const t = (7.5 + 15 * k) * Math.PI / 180, z = r3(EZ + RR * Math.sin(t));
    return [r3(RR * Math.cos(t)), Math.abs(z - Z) < 0.002 ? Z : z];
  });
  room('lecture_room', 1, 'lecture_room', 'Lecture room', [[LR, EZ], ...arc, [-LR, EZ]], { sources: [ANDREAS_V1], grade: 'inferred', lampsEvery: 5,
    ceiling: { form: 'flat', height_m: 6.0 }, note: 'The semicircular lecture room of the second story (Andreas, vol. 1), drawn as a half-round of twelve sides: its radius, its place over the session room, its benches in arcs and the lobbies in its corners are reconstructed.' });
  room('lecture_lobby_south', 1, 'church_vestibule', 'Lecture room lobby', [[-X, EZ], [-LR, EZ], ...arc.slice(6).reverse(), [-X, Z]], { sources: [], lampsEvery: 0,
    ceiling: { form: 'flat', height_m: 6.0 }, note: 'The corner the half-round lecture room leaves, entered from the south gallery; reconstructed.' });
  room('lecture_lobby_north', 1, 'church_vestibule', 'Lecture room lobby', [[LR, EZ], [X, EZ], [X, Z], ...arc.slice(0, 6).reverse()], { sources: [], lampsEvery: 0,
    ceiling: { form: 'flat', height_m: 6.0 }, note: 'The corner the half-round lecture room leaves, entered from the north gallery; reconstructed.' });
  for (const [k, x] of [[0, -X + 1.9], [1, X - 1.9]]) P.lamps.push({ id: `gas_lobby_${k}`, room: k ? 'lecture_lobby_north' : 'lecture_lobby_south', kind: 'gas_pendant', fixed: true,
    at: [r3(x), r3(G0 + 4.2), r3(EZ + 2.6)], tags: ['gas'], ...REC });

  // the vestibule's three pairs of inner doors, on the street doors' lines, and the tower's door
  for (const x of [-3.95, 1.75, 8.9]) join('vestibule', 'under_west', [[x - 0.9, VZ], [x + 0.9, VZ]], 'doorway', 3.2);
  join('vestibule', 'tower_base', [[TX, -21.2], [TX, -20.2]]);
  // the church under the galleries: open between the gallery's columns
  // (the organ gallery's front in five bays, so that no column stands in the middle aisle)
  const WEST_BAY = r3((2 * (X - GW)) / 5);
  arcade(P, [-X + GW, WG], [X - GW, WG], 'under_west', 'church', 'open', r3(G0 - 0.35), WEST_BAY, 0.3);
  arcade(P, [-X + GW, WG], [-X + GW, EZ], 'under_south', 'church', 'open', r3(G0 - 0.35), 4.2, 0.3);
  arcade(P, [X - GW, WG], [X - GW, EZ], 'under_north', 'church', 'open', r3(G0 - 0.35), 4.2, 0.3);
  join('under_west', 'under_south', [[-X, WG], [-X + GW, WG]], 'open', r3(G0 - 0.35));
  join('under_west', 'under_north', [[X - GW, WG], [X, WG]], 'open', r3(G0 - 0.35));
  // the galleries' fronts over the church, and round their corners
  for (const [gid, a, b] of [['gallery_west', [-X + GW, WG], [X - GW, WG]], ['gallery_south', [-X + GW, WG], [-X + GW, EZ]], ['gallery_north', [X - GW, WG], [X - GW, EZ]]]) {
    P.portals.push({ id: 'p' + (P.portals.length + 1), kind: 'void', rooms: [gid, 'church'], edge: [a, b].map((p) => p.map(r3)),
      sill_m: 0, head_m: r3(AISLE_CEIL - 0.05), state: 'fixed', grade: 'inferred', sources: [ANDREAS_V1] });   // its panelled front (church-decor.mjs)
  }
  join('gallery_west', 'gallery_south', [[-X, WG], [-X + GW, WG]], 'open', 3.6);
  join('gallery_west', 'gallery_north', [[X - GW, WG], [X, WG]], 'open', 3.6);
  // the east end: doors either side of the pulpit to the session room, the lecture room off the galleries
  join('church', 'session_room', [[-3.4, EZ], [-2.4, EZ]]);
  join('church', 'session_room', [[2.4, EZ], [3.4, EZ]]);
  join('under_south', 'session_room', [[-X + 1.2, EZ], [-X + 2.2, EZ]]);
  join('under_north', 'session_room', [[X - 2.2, EZ], [X - 1.2, EZ]]);
  join('gallery_south', 'lecture_lobby_south', [[-X + 1.2, EZ], [-X + 2.2, EZ]]);
  join('gallery_north', 'lecture_lobby_north', [[X - 2.2, EZ], [X - 1.2, EZ]]);
  // a door from each lobby through the half-round's first side but one
  const along = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  join('lecture_lobby_north', 'lecture_room', [along(arc[0], arc[1], 0.2), along(arc[0], arc[1], 0.8)]);
  join('lecture_lobby_south', 'lecture_room', [along(arc[11], arc[10], 0.2), along(arc[11], arc[10], 0.8)]);

  // the gallery stairs, one along the outer wall under each side gallery, climbing toward the
  // pulpit end from the corner under the organ gallery
  const risers = Math.ceil(G0 / 0.2), tread_m = 0.27, run = r3((risers - 1) * tread_m + 0.2), SZ0 = r3(WG + 0.6);
  for (const [sid, side, x0] of [['stair_south', 'south', -X + 0.2], ['stair_north', 'north', X - 1.4]]) {
    P.stairs.push({ id: sid, from: { level: 0, room: `under_${side}` }, to: { level: 1, room: `gallery_${side}` },
      polygon: rect(r3(x0), SZ0, r3(x0 + 1.2), r3(SZ0 + run)), width_m: 1.2, risers, tread_m, ...REC, sources: [] });
  }
  const PEW0 = r3(SZ0 + run + 0.9);   // the pews under and in the side galleries start past the stairs

  // the pulpit on its platform at the east end, the communion table before it; pews for the body
  // of the church, under the galleries and in them (Andreas: the body seated eighteen hundred)
  const platform = { x0: -2.2, x1: 2.2, z0: r3(EZ - 2.6), z1: EZ, h: 0.75 };
  seat('pulpit', 'church', 0, 'pulpit', [0, r3(EZ - 1.2)], 270, [1.4, 0.9], 1.1, ['pulpit'], [ANDREAS_V1]);
  P.seats.at(-1).floor_m = platform.h;
  seat('pulpit_platform', 'church', 0, 'stair_rail', [0, r3(EZ - 1.3)], 90, [4.4, 2.6], 0.02, ['platform']);
  const table = { x: 0, z: r3(EZ - 3.6), w: 1.8, d: 0.8, h: 0.8 };   // the communion table (church-decor.mjs draws it)
  seat('communion_table', 'church', 0, 'stair_rail', [table.x, table.z], 90, [table.w, table.d], 0.02, ['table']);
  for (const [k, x] of [[0, -1.4], [1, 1.4]]) seat(`elder_chair_${k}`, 'church', 0, 'hall_chair', [x, r3(EZ - 3.0)], 270, [0.55, 0.55], 1.2, ['chair']);
  let n = 0;
  const z0 = r3(WG + 0.6), z1 = r3(EZ - 4.8);
  n += pews(P, 'church', 0, -X + GW + 0.9, -0.8, z0, z1, { piece: 'walnut_pew', prefix: 'body_s', sources: [ANDREAS_V1] });
  n += pews(P, 'church', 0, 0.8, X - GW - 0.9, z0, z1, { piece: 'walnut_pew', prefix: 'body_n', sources: [ANDREAS_V1] });
  n += pews(P, 'under_south', 0, -X + 0.9, -X + GW - 0.3, PEW0, r3(EZ - 1.2), { piece: 'walnut_pew', prefix: 'under_s' });
  n += pews(P, 'under_north', 0, X - GW + 0.3, X - 0.9, PEW0, r3(EZ - 1.2), { piece: 'walnut_pew', prefix: 'under_n' });
  // the side galleries' pews face across to the pulpit, three rows raked toward the wall
  for (const [gid, xs, facing] of [['gallery_south', [-X + GW - 0.7, -X + GW - 1.7, -X + GW - 2.7], 0], ['gallery_north', [X - GW + 0.7, X - GW + 1.7, X - GW + 2.7], 180]]) {
    xs.forEach((x, r) => {
      const g0 = PEW0 + 0.6, gs = (EZ - 0.9 - g0) / 5;
      for (let i = 0; i < 5; i++) {
        const z = g0 + (i + 0.5) * gs;
        seat(`${gid}_pew_${r}_${i}`, gid, 1, 'walnut_pew', [r3(x), r3(z)], facing, [3.2, 0.62], 0.95, ['pew']);
        P.seats.at(-1).floor_m = r3(G0 + 0.22 * r);
        n++;
      }
    });
  }
  // the choir's seats before the organ in the west gallery
  for (let r = 0; r < 3; r++) for (const [k, [x0, x1]] of [[0, [-5.2, -0.6]], [1, [0.6, 5.2]]]) {
    seat(`choir_${r}_${k}`, 'gallery_west', 1, 'walnut_pew', [r3((x0 + x1) / 2), r3(WG - 0.8 - r * 1.0)], 90, [r3(x1 - x0), 0.62], 0.95, ['pew']);
    P.seats.at(-1).floor_m = r3(G0 + 0.22 * (2 - r));
  }
  // the session room's table and the lecture room's benches
  seat('session_table', 'session_room', 0, 'long_table', [0, r3((EZ + Z) / 2)], 90, [4.0, 1.2], 0.76, ['table']);
  for (let i = 0; i < 6; i++) seat(`session_chair_${i}`, 'session_room', 0, 'hall_chair', [r3(-1.5 + (i % 3) * 1.5), r3((EZ + Z) / 2 + (i < 3 ? -1.0 : 1.0))], i < 3 ? 90 : 270, [0.5, 0.5], 1.0, ['chair']);
  seat('session_bookcase', 'session_room', 0, 'bookcase', [-6.0, r3(Z - 0.25)], 270, [1.4, 0.45], 2.2, ['bookcase']);
  // the lecture room's benches stand in arcs round the desk at the middle of its straight wall,
  // an aisle up the middle and one inside each door
  for (let r = 0; r < 4; r++) for (const [k, deg] of [[0, 45], [1, 71], [2, 109], [3, 135]]) {
    const rad = 3.4 + r * 1.1, t = deg * Math.PI / 180;
    seat(`lecture_bench_${r}_${k}`, 'lecture_room', 1, 'school_bench', [rad * Math.cos(t), EZ + rad * Math.sin(t)], deg + 180, [r3(2 * rad * Math.sin(13 * Math.PI / 180) - 0.15), 0.45], 0.45, ['bench']);
  }
  seat('lecture_desk', 'lecture_room', 1, 'writing_desk', [0, r3(EZ + 1.3)], 270, [1.2, 0.6], 1.1, ['desk']);   // its writing side to the wall: the speaker faces the benches
  seat('bell_rope_mat', 'tower_base', 0, 'coir_mat', [r3((-X + TX) / 2), r3((F + TZ) / 2)], 0, [1.2, 0.9], 0.01, ['mat']);
  P.seats.at(-1).blocks = false;
  // "A clock was erected in the church": on the organ gallery's front, facing the pulpit
  P.seats.push({ id: 'church_clock', room: 'church', group: 'authored', piece: 'wall_clock', anchor: 'centre', at: [0, r3(WG + 0.1)],
    floor_m: r3(G0 - 1.15), facing_deg: 90, footprint: [0.7, 0.14], height_m: 0.9, blocks: false, tags: ['hung'],
    grade: 'inferred', sources: [ANDREAS_V1], basis: 'reconstructed' });

  // windows and doors: the Wabash front's three doors and windows; the long sides' tall pointed
  // windows light the galleries (their heads stand over the gallery floor)
  openings(P, {
    blocks, toPlan, levels, name: 'Second Presbyterian', sources: [CLARK_SP],
    faces: [[0, 'S'], [0, 'W'], [1, 'W'], [2, 'W'], [2, 'N']],
    map: (storey) => (storey === 0 ? { level: 0 } : storey === 1 ? { level: 1 } : null),
    edgeAt: inward(toPlan, 'W', W),
  });
  for (const p of P.portals) if (p.kind === 'street_door') p.sill_m = 0;

  // T-4599: the organ's two towers either side of the great window (church-decor.mjs organCase), each a drawn piece
  const organ = { x: 1.75, z: r3(F + 0.9), w: 2.4, gap: 2.6, level: 1 };
  // a drawn tower stands 2.13 m out from the wall (a case of that depth; the blocks were 1.3 m), and holds the visitor off
  const organBack = -22.2 + 0.18, organDeep = 2.13;
  const organTowers = [-1, 1].map((sgn, k) => ({ ...fitting(`organ_tower_${k}`, 'gallery_west', 'organ_case', 'organ_towers',
    [organ.x + sgn * (organ.gap + organ.w) / 2, organBack + organDeep / 2], levels[1].floor_m, 90, [organ.w + 0.16, organDeep], 6.48), blocks: true }));
  const plan = {
    schema: SCHEMA, building: id, year: 1871, kit: 'landmark', library: library.id, label: 'Second Presbyterian Church',
    note: "Entered by any of the three doors on Wabash Avenue (the Michigan Avenue door at the east end is not drawn on the exterior). Andreas (vol. 1, pp. 305-306) gives the lofty interior with walls fifty feet high, galleries along the sides and the choir and organ gallery facing the pulpit, a clock, seats for eighteen hundred, stained glass, the session room and the semicircular lecture room. No picture of the interior is known: the galleries' depth, the stairs, the vestibule, the pews, the pulpit's platform and the colours are reconstructed. See L-1871-church-naves-interiors-4092 and L-1871-churches-interiors.",
    grade: 'reconstructed', sources: [ANDREAS_V1, CLARK_SP],
    footprint: { width_m: r3(2 * X), depth_m: r3(2 * Z), eave_m: r3(blocks[1].storeys.reduce((a, h) => a + h, 0)),
      parts: [{ id: 'church', polygon: rect(-X, F, X, Z) }] },
    walk_cell_m: 0.1, levels, rooms: drawOrder(P, ['church_nave', 'church_gallery']), portals: P.portals, stairs: P.stairs, lamps: P.lamps,
    slots: [], fittings: [], seats: P.seats,
    church: { kind: 'presbyterian', platform, table, organ, pews: n, drawn: organTowers,
      galleries: { level: 1, bay_m: [WEST_BAY, 4.2, 4.2], front: [[[-X + GW, WG], [X - GW, WG]], [[-X + GW, WG], [-X + GW, EZ]], [[X - GW, WG], [X - GW, EZ]]].map((s) => s.map((p) => p.map(r3))) },
      chandeliers: [-6, 0, 6].flatMap((z) => [[0, z]]).map((p) => p.map(r3)), bells: [r3((-X + TX) / 2), r3((F + TZ) / 2)] },
  };
  // the chandeliers over the body of the church: gas, hung from the ceiling's height
  for (const [k, [x, z]] of plan.church.chandeliers.entries()) {
    P.lamps.push({ id: `chandelier_${k}`, room: 'church', kind: 'gas_pendant', fixed: true, at: [x, r3(HIGH - 3.5), z], tags: ['gas'], ...REC });
  }
  return { id, front: 'W', wall_m: WALL_M, box: BOX, plan };
}

// --- St. Michael's Church -----------------------------------------------------------------------

export function stMichaels({ sidecarOf, library, WALL_M, SCHEMA }) {
  const id = 'st_michaels_church_1871';
  const sc = sidecarOf(id).phases[0].form.composition.value;
  const blocks = sc.blocks, tower = sc.towers[0];
  const [nave, westAisle] = blocks;
  const BOX = [westAisle.box[0], nave.box[1], blocks[4].box[2], nave.box[3]];
  const cu = (BOX[0] + BOX[2]) / 2, cv = (BOX[1] + BOX[3]) / 2;
  // Fronting Linden Street (N of the footprint): x across the front (west is -x), z south toward the altar.
  const toPlan = (u, v) => [r3(u - cu), r3(cv - v)];
  const W = WALL_M;
  const X = r3(cu - W), Z = r3(cv - W), F = -Z;
  const step = sc.steps[0], FLOOR = r3(step.n * (step.rise ?? 0.17));
  const NX = r3(nave.box[2] - cu);                    // the arcade's line: the nave's side walls over the aisles
  const half = tower.stages[0].w / 2;
  const [TX] = toPlan(tower.at[0] - half, 0), [, TZ] = toPlan(0, tower.at[1] - half);
  const VZ = TZ;                                      // the vestibule under the choir loft, as deep as the tower
  const SZ = r3(Z - 6.3);                             // the sanctuary and the sacristies across the south end
  const NAVE_CEIL = r3(nave.storeys.reduce((a, h) => a + h, 0) - FLOOR - 2.4);
  const AISLE_CEIL = r3(westAisle.storeys.reduce((a, h) => a + h, 0) - FLOOR - 0.9);
  const LOFT = 4.6;                                   // the choir loft's floor over the vestibule
  const levels = [{ index: 0, floor_m: FLOOR, height_m: r3(NAVE_CEIL + 0.3) }];
  const P = planner(levels);
  const { room, join, seat } = P;

  room('vestibule', 0, 'church_vestibule', 'Vestibule', rect(-X, F, TX, VZ), { sources: [NRHP_OT], grade: 'inferred', lampsEvery: 5,
    ceiling: { form: 'flat', height_m: r3(LOFT - 0.3) }, note: 'Inside the three doors of the entrance front, under the choir and organ loft (National Register nomination, item 8); its depth is reconstructed.' });
  room('tower_base', 0, 'church_vestibule', 'Tower', rect(TX, F, X, VZ), { sources: [ANDREAS_V2], lampsEvery: 0, ceiling: { form: 'flat', height_m: 8.0 },
    note: "The tower's base under the belfry and its chime of bells (Andreas, vol. 2, p. 405); reconstructed." });
  room('nave', 0, 'church_nave', 'Nave', rect(-NX, VZ, NX, SZ),
    { sources: [ANDREAS_V2, NRHP_OT], grade: 'inferred', lampsEvery: 0, ceiling: { form: 'flat', height_m: NAVE_CEIL },
      note: 'The nave between its columns, as the church was restored "to its original form, complete to the 190 foot long nave" in 1872 (National Register nomination, item 8); the vaulting is drawn as a flat ceiling and its 1881 painting is not drawn.' });
  room('west_aisle', 0, 'church_nave', 'West aisle', rect(-X, VZ, -NX, SZ), { sources: [ANDREAS_V2], grade: 'inferred', lampsEvery: 6.6, ceiling: { form: 'flat', height_m: AISLE_CEIL } });
  room('east_aisle', 0, 'church_nave', 'East aisle', rect(NX, VZ, X, SZ), { sources: [ANDREAS_V2], grade: 'inferred', lampsEvery: 6.6, ceiling: { form: 'flat', height_m: AISLE_CEIL } });
  room('sanctuary', 0, 'sanctuary', 'Sanctuary', rect(-NX, SZ, NX, Z), { sources: [], lampsEvery: 0, ceiling: { form: 'flat', height_m: NAVE_CEIL },
    note: 'The high altar, its rail and the sanctuary at the south end; their form in 1871 is not known and is reconstructed (the altars the nomination describes are of 1902).' });
  room('sacristy_west', 0, 'sacristy', 'Sacristy', rect(-X, SZ, -NX, Z), { sources: [], lampsEvery: 4, ceiling: { form: 'flat', height_m: 5.0 } });
  room('sacristy_east', 0, 'sacristy', 'Sacristy', rect(NX, SZ, X, Z), { sources: [], lampsEvery: 4, ceiling: { form: 'flat', height_m: 5.0 } });

  // the vestibule opens to the nave and the west aisle under the loft; the tower to the east aisle
  arcade(P, [-NX, VZ], [NX, VZ], 'vestibule', 'nave', 'archway', 3.9, 3.8, 0.8);
  join('vestibule', 'west_aisle', [[-X + 0.9, VZ], [-NX - 0.9, VZ]], 'archway', 3.9);
  join('vestibule', 'tower_base', [[TX, -27.4], [TX, -26.4]]);
  join('tower_base', 'east_aisle', [[NX + 1.6, VZ], [X - 1.6, VZ]], 'archway', 3.6);
  // the arcades between the nave and the aisles, a bay to each of the aisles' windows
  const bays = 8, bay = (SZ - VZ) / bays;
  arcade(P, [-NX, VZ], [-NX, SZ], 'west_aisle', 'nave', 'archway', r3(AISLE_CEIL - 1.0), bay, 1.0);
  arcade(P, [NX, VZ], [NX, SZ], 'east_aisle', 'nave', 'archway', r3(AISLE_CEIL - 1.0), bay, 1.0);
  join('nave', 'sanctuary', [[-NX + 0.8, SZ], [NX - 0.8, SZ]], 'archway', r3(NAVE_CEIL - 1.5));
  // (the sacristies' doors from the aisles stand at the wall aisles' ends, clear of the side altars)
  join('west_aisle', 'sacristy_west', [[-X + 0.4, SZ], [-X + 1.4, SZ]]);
  join('east_aisle', 'sacristy_east', [[X - 1.4, SZ], [X - 0.4, SZ]]);
  join('sanctuary', 'sacristy_west', [[-NX, Z - 2.2], [-NX, Z - 1.2]]);
  join('sanctuary', 'sacristy_east', [[NX, Z - 2.2], [NX, Z - 1.2]]);

  // pews in the nave and the aisles, all facing the altar
  let n = 0;
  const z0 = r3(VZ + 1.4), z1 = r3(SZ - 2.4);
  n += pews(P, 'nave', 0, -NX + 0.5, -0.8, z0, z1, { piece: 'oak_pew', prefix: 'nave_w' });
  n += pews(P, 'nave', 0, 0.8, NX - 0.5, z0, z1, { piece: 'oak_pew', prefix: 'nave_e' });
  n += pews(P, 'west_aisle', 0, -X + 1.1, -NX - 0.6, z0, z1, { piece: 'oak_pew', prefix: 'aisle_w' });
  n += pews(P, 'east_aisle', 0, NX + 0.6, X - 1.1, z0, z1, { piece: 'oak_pew', prefix: 'aisle_e' });
  // the altar rail, the high altar on its steps, the side altars at the aisles' ends, the pulpit
  const rail = { z: r3(SZ + 0.9), x0: r3(-NX + 0.4), x1: r3(NX - 0.4), gate: [-0.8, 0.8] };
  seat('altar_rail_w', 'sanctuary', 0, 'stair_rail', [r3((rail.x0 + rail.gate[0]) / 2), rail.z], 90, [r3(rail.gate[0] - rail.x0), 0.3], 0.02, ['rail']);
  seat('altar_rail_e', 'sanctuary', 0, 'stair_rail', [r3((rail.gate[1] + rail.x1) / 2), rail.z], 90, [r3(rail.x1 - rail.gate[1]), 0.3], 0.02, ['rail']);
  const altar = { x: 0, z: r3(Z - 1.6), w: 3.6, steps: 3 };
  seat('high_altar', 'sanctuary', 0, 'stair_rail', [0, r3(Z - 1.6)], 90, [6.0, 3.0], 0.02, ['altar']);
  const sideAltars = [[r3(-(X + NX) / 2), r3(SZ - 0.7)], [r3((X + NX) / 2), r3(SZ - 0.7)]];
  for (const [k, [x, z]] of sideAltars.entries()) seat(`side_altar_${k}`, k ? 'east_aisle' : 'west_aisle', 0, 'stair_rail', [x, z], 90, [2.6, 1.2], 0.02, ['altar']);
  // the pulpit at the nave's head, on the west side of the sanctuary's arch, clear of the pews; its stair comes
  // up from the west aisle through the last arch of the arcade
  const pulpit = [r3(-NX + 1.0), r3(SZ - 1.3)];
  seat('pulpit', 'nave', 0, 'stair_rail', pulpit, 0, [1.4, 1.4], 0.02, ['pulpit']);
  seat('pulpit_stair', 'west_aisle', 0, 'stair_rail', [r3(-NX - 0.6), pulpit[1]], 90, [1.2, 0.8], 0.02, ['stair']);
  const font = [r3(-X + 1.6), r3(VZ - 2.0)];
  seat('font', 'vestibule', 0, 'stair_rail', font, 0, [1.0, 1.0], 0.02, ['font']);
  // the sacristies: vestment presses, a table, a chair, a basin stand
  for (const [rid, s] of [['sacristy_west', -1], ['sacristy_east', 1]]) {
    const xm = r3(s * (X + NX) / 2);
    seat(`${rid}_press`, rid, 0, 'cabinet', [xm, r3(Z - 0.35)], 270, [2.4, 0.6], 1.0, ['press']);
    seat(`${rid}_wardrobe`, rid, 0, 'wardrobe', [r3(s * (X - 0.35)), r3(SZ + 2.0)], s > 0 ? 180 : 0, [1.4, 0.6], 2.1, ['wardrobe']);
    seat(`${rid}_table`, rid, 0, 'kitchen_table', [xm, r3(SZ + 3.0)], 90, [1.4, 0.8], 0.76, ['table']);
    seat(`${rid}_chair`, rid, 0, 'chair', [r3(xm + 0.2), r3(SZ + 2.2)], 90, [0.45, 0.45], 0.9, ['chair']);
  }
  seat('bell_rope_mat', 'tower_base', 0, 'coir_mat', [r3((TX + X) / 2), r3((F + VZ) / 2)], 0, [1.2, 0.9], 0.01, ['mat']);
  P.seats.at(-1).blocks = false;
  // candlesticks on the altars (raised onto their mensas)
  const hung = (sid, rid, piece, at, facing, y, fp, h) => P.seats.push({ id: sid, room: rid, group: 'authored', piece, anchor: 'centre',
    at: at.map(r3), floor_m: r3(FLOOR + y), facing_deg: facing, footprint: fp, height_m: h, blocks: false, tags: ['hung'],
    grade: 'reconstructed', sources: [], basis: 'reconstructed' });
  for (let i = 0; i < 6; i++) hung(`altar_candle_${i}`, 'sanctuary', 'candlestick', [-1.5 + i * 0.6, Z - 1.35], 90, 1.62, [0.16, 0.16], 0.55);
  for (const [k, [x, z]] of sideAltars.entries()) for (const d of [-0.6, 0.6]) hung(`side_candle_${k}_${d > 0 ? 1 : 0}`, k ? 'east_aisle' : 'west_aisle', 'candlestick', [x + d, z + 0.3], 90, 1.05, [0.14, 0.14], 0.45);

  // windows and the main door: the front's lower windows, the aisles' tall round-arched windows
  // (the side doors of the front stand a metre over the street with no steps drawn: not entered)
  const ats = (b, face) => b.faces[face]?.bays;
  openings(P, {
    blocks, toPlan, levels, name: "St. Michael's", sources: [PLATE_SM],
    faces: [[0, 'N'], [1, 'W'], [4, 'E']],
    map: (storey) => (storey === 1 ? { level: 0 } : null),
    base: () => -FLOOR,
    skip: (bi, face, storey, bay) => (bi === 4 && face === 'E' && bay === 8) || (bi === 1 && face === 'W' && bay === 0 && false),
    edgeAt: inward(toPlan, 'N', W),
  });
  for (const p of P.portals) if (p.kind === 'street_door') p.sill_m = 0;
  const stoop = stoopAt(step, nave.box, toPlan, W);
  // the choir loft over the vestibule, the organ on it, the arcade's columns
  const columns = [];
  for (let i = 1; i < bays; i++) for (const x of [-NX, NX]) columns.push([x, r3(VZ + bay * i)]);
  // T-4599: the fittings church-decor.mjs draws from blocks, each as a drawn piece in the blocks' place
  // and at their size: the high altar and its reredos on the altar steps, the side altars on theirs,
  // the pulpit, the font, and the rail in sections either side of its gate
  const drawn = [];
  {
    const wall = Z - 0.18, front = altar.z - 0.68;
    drawn.push(fitting('high_altar_drawn', 'sanctuary', 'high_altar', 'high_altar', [0, (front + wall) / 2], FLOOR + altar.steps * 0.18, 270,
      [altar.w + 0.8, wall - front], 8.4, [0, 1, 2, 3, 4, 5].map((i) => `altar_candle_${i}`)));
    for (const [k, [x, z]] of sideAltars.entries()) {
      const sw = SZ - 0.18, sf = z - 0.47;
      drawn.push(fitting(`side_altar_${k}_drawn`, k ? 'east_aisle' : 'west_aisle', 'side_altar', 'side_altars', [x, (sf + sw) / 2], FLOOR + 0.14, 270,
        [2.1, sw - sf], 4.26, [0, 1].map((i) => `side_candle_${k}_${i}`)));
    }
    // the drawn tub on its stem stands in the blocks' tub, facing the pews; the blocks' stair, back board and sounding board stay
    drawn.push(fitting('pulpit_drawn', 'nave', 'gothic_pulpit', 'pulpit', pulpit, FLOOR, 270, [1.5, 1.5], 2.7));
    drawn.push(fitting('font_drawn', 'vestibule', 'font', 'font', font, FLOOR, 90, [0.9, 0.9], 1.5));
    for (const [side, a, b] of [['w', rail.x0, rail.gate[0]], ['e', rail.gate[1], rail.x1]]) {
      const m = Math.max(1, Math.round((b - a) / 1.5)), len = (b - a) / m;
      for (let i = 0; i < m; i++) drawn.push(fitting(`altar_rail_${side}_${i}_drawn`, 'sanctuary', 'altar_rail', 'altar_rail', [a + len * (i + 0.5), rail.z], FLOOR, 270, [len, 0.5], 0.84));
    }
  }
  const plan = {
    schema: SCHEMA, building: id, year: 1871, kit: 'landmark', library: library.id, label: "St. Michael's Church",
    note: "Entered up the steps to the middle door of the Linden Street front. Andreas (vol. 2, p. 405) gives the brick church of 200 by 80 feet, finished just before the fire; the National Register nomination for the Old Town Triangle (item 8) gives the three doors of its front, the 190-foot nave restored to its original form after the fire, the columns and ribbed vaulting, and the choir and organ loft over the entrance. Its 1871 altars, pulpit, pews and colours are not known and are reconstructed (the decoration and altars the nomination describes are of 1881 and 1902). See L-1871-church-naves-interiors-4092 and L-1871-churches-interiors.",
    grade: 'reconstructed', sources: [ANDREAS_V2, NRHP_OT, PLATE_SM],
    footprint: { width_m: r3(2 * X), depth_m: r3(2 * Z), eave_m: r3(nave.storeys.reduce((a, h) => a + h, 0)),
      parts: [{ id: 'church', polygon: rect(-X, F, X, Z) }] },
    walk_cell_m: 0.1, levels, rooms: drawOrder(P, ['church_nave']), portals: P.portals, stairs: P.stairs, lamps: P.lamps,
    slots: [], fittings: [], seats: P.seats, stoop,
    church: { kind: 'catholic', columns, rail, altar, sideAltars, pulpit, font, pews: n, drawn,
      loft: { x0: -X, x1: TX, z0: F, z1: VZ, y: LOFT, organ: { x: -NX / 2, w: 5.0 } },
      chandeliers: [-14, -4, 6, 16].map((z) => [0, z]), bells: [r3((TX + X) / 2), r3((F + VZ) / 2)] },
  };
  for (const [k, [x, z]] of plan.church.chandeliers.entries()) {
    P.lamps.push({ id: `chandelier_${k}`, room: 'nave', kind: 'gas_pendant', fixed: true, at: [x, r3(FLOOR + NAVE_CEIL - 4.0), z], tags: ['gas'], ...REC });
  }
  return { id, front: 'N', wall_m: WALL_M, box: BOX, plan };
}
