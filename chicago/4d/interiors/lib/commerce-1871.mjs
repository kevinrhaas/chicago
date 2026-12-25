// T-4091. The First National Bank's banking room and Field, Leiter & Co.'s sales floors in
// October 1871, written as interior plans by tools/build_landmark_interiors_1871.mjs.
//
// The bank: the Chicago Tribune's description of the new building (18 August 1868) gives the
// banking room on the whole first story, entered from the sidewalk at the cut-off corner up "a
// flight of broad and easy steps"; its marble floor; the counter "of elegant design, made of iron
// and marble"; the vaults "very superior in quality and size" (the cash vault six by nine feet,
// holding a safe of twelve tons). It gives no plan: the counter's line, the officers' rooms and
// the vault's place in the room are reconstructed (L-1871-bank-field-leiter-interiors-4091).
//
// Field, Leiter & Co.: the Tribune of 13 October 1868 gives the first floor "purely retail" (silks,
// cloaks, shawls, curtain goods, suits, poplins, linens, ribbons and laces, gloves and hosiery,
// gentlemen's furnishings), walnut counters and low shelving, the cloak room in the north-east
// corner, carpeted, with large mirrors, "divided from the rest by a railing", the two engines
// working the goods elevators at the rear of the first floor, "hundreds of gas sets", and the
// second floor's staple goods, dress goods, silks and muslins with the wholesale, private and
// department heads' offices. The Evening Post (17 August 1868) gives the storeys' heights. The
// counters' lines, the iron columns, the stairway and the offices' places are reconstructed.
import { planner, openings, stoopOf, drawOrder, rect, r3, REC } from './civic-1871.mjs';
import { inward } from './works-1871.mjs';

const TRIB_BANK = 'chicago_tribune_1868_08_18_first_national_bank';
const ANDREAS_BANK = 'andreas_1885_v2_davis_landmark_plates';
const TRIB_FL = 'chicago_tribune_1868_10_13_field_leiter';
const POST_FL = 'chicago_evening_post_1868_08_17_field_leiter';
const CLARK_FL = 'newberry_clark_prefire_field_leiter';

/** A tower's face as landmark_1871.py tower_face_frame lays it: its first corner, along, out. */
export function towerFace(t, i) {
  const [cx, cy] = t.at, sides = { square: 4, octagon: 8, round: 12 }[t.plan ?? 'square'];
  const R = (t.stages[0].w / 2) / Math.cos(Math.PI / sides);
  const rot = (t.plan ?? 'square') !== 'square' ? Math.PI / sides : Math.PI / 4;
  const at = (k) => [cx + R * Math.cos(rot + 2 * Math.PI * k / sides), cy + R * Math.sin(rot + 2 * Math.PI * k / sides)];
  const a = at(i), b = at(i + 1), L = 2 * R * Math.sin(Math.PI / sides);
  const along = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  return { a, along, out: [along[1], -along[0]], length: L };
}

/** The steps up a tower's face (landmark_1871.py steps with `tower`) as the plan's stoop. */
function towerStoop(step, tower, toPlan, wall) {
  const f = towerFace(tower, step.face), n = step.n, rise = step.rise ?? 0.17, tread = step.tread ?? 0.32, out = [];
  const pt = (s, d) => toPlan(f.a[0] + f.along[0] * s + f.out[0] * d, f.a[1] + f.along[1] * s + f.out[1] * d).map(r3);
  for (let i = 0; i < n; i++) {
    const near = i === 0 ? -wall : tread * i, far = tread * (i + 1);
    out.push({ kind: i === 0 ? 'landing' : 'step', side: 'front', y: r3(rise * (n - i)),
      pts: [pt(step.s0, near), pt(step.s1, near), pt(step.s1, far), pt(step.s0, far)] });
  }
  return out;
}

// --- the First National Bank ---------------------------------------------------------------------

export function firstNationalBank({ sidecarOf, library, WALL_M, SCHEMA }) {
  const id = 'first_national_bank_1871';
  const sc = sidecarOf(id).phases[0].form.composition.value;
  const blocks = sc.blocks, tower = sc.towers[0];
  const [state, wash] = blocks;
  const BOX = [0, 0, state.box[2], wash.box[3]];
  const cu = (BOX[0] + BOX[2]) / 2, cv = (BOX[1] + BOX[3]) / 2;
  // Fronting State Street (E of the footprint): x across it (north is -x), z west into the lot.
  const toPlan = (u, v) => [r3(cv - v), r3(cu - u)];
  const W = WALL_M;
  const X = r3(cv - W), Z = r3(cu - W), F = -Z;
  // the cut-off corner, its line moved in by the wall: x + z = K in the plan
  const cut = towerFace(tower, 0), c0 = toPlan(...cut.a);
  const K = r3(c0[0] + c0[1] + W * Math.SQRT2);
  const CX = r3(K + Z), CZ = r3(K + X);          // where the cut meets the front (z = F) and the north wall (x = -X)
  // The banking room is the whole first story, its floor at the door's sill, the head of the
  // flight (the exterior's stage 1 starts 2.2 m up; the door stands 0.4 m over it).
  const step = sc.steps[0], FLOOR = r3(step.n * step.rise);
  const top = state.storeys.slice(0, 2).reduce((a, h) => a + h, 0);
  const levels = [{ index: 0, floor_m: FLOOR, height_m: r3(top - FLOOR) }];
  const P = planner(levels);
  const { room, join, seat } = P;
  // Keep the rear partition in the pier between the last two Washington Street windows.
  const RZ = 7.85;
  const CZL = -4.5;                               // the counter's line
  room('banking_room', 0, 'banking_room', 'Banking room', [[CX, F], [X, F], [X, RZ], [-X, RZ], [-X, CZ]].map((p) => p.map(r3)),
    { sources: [TRIB_BANK], grade: 'inferred', lampsEvery: 4.2,
      note: "The Tribune (1868) gives the room the whole first story, its marble floor and its iron and marble counter; the counter's line and the officers' rooms across the back are reconstructed." });
  room('president', 0, 'bank_office', "President's room", rect(-X, RZ, -1.6, Z), { sources: [], lampsEvery: 4 });
  room('vault', 0, 'bank_vault', 'Vault', rect(-1.6, RZ, 1.4, Z), { sources: [TRIB_BANK], grade: 'inferred', lampsEvery: 3,
    lamp: ['gas_bracket', 'gas'], note: "The cash vault of six by nine feet with its twelve-ton safe (Tribune, 1868), in a vault drawn about ten by fourteen feet; its place is reconstructed." });
  room('cashier', 0, 'bank_office', "Cashier's room", rect(1.4, RZ, X, Z), { sources: [], lampsEvery: 4 });
  join('banking_room', 'president', [[-4.6, RZ], [-3.5, RZ]]);
  join('banking_room', 'vault', [[-0.5, RZ], [0.5, RZ]], 'doorway', 2.2);
  join('banking_room', 'cashier', [[3.6, RZ], [4.7, RZ]]);

  // the door in the cut-off corner, at the head of the steps: the face's middle, 2.2 m wide
  const mid = toPlan(cut.a[0] + cut.along[0] * cut.length / 2, cut.a[1] + cut.along[1] * cut.length / 2);
  const m = [mid[0] + W / Math.SQRT2, mid[1] + W / Math.SQRT2];
  const t = [-Math.SQRT1_2, Math.SQRT1_2], dw = 1.1;
  P.portals.push({ id: 'p' + (P.portals.length + 1), kind: 'street_door', rooms: ['banking_room', 'outside'],
    edge: [[m[0] + t[0] * dw, m[1] + t[1] * dw], [m[0] - t[0] * dw, m[1] - t[1] * dw]].map((p) => p.map(r3)),
    sill_m: 0, head_m: 4.6, state: 'closed', grade: 'inferred', sources: [TRIB_BANK, ANDREAS_BANK] });
  // the windows: State Street's and Washington Street's round-headed bays, and the corner's own
  openings(P, {
    blocks, toPlan, levels, name: 'First National Bank', sources: [ANDREAS_BANK],
    faces: [[0, 'E'], [1, 'N']],
    map: (storey) => (storey === 1 ? { level: 0 } : null),
    edgeAt: inward(toPlan, 'E', W),
  });
  // The revised street wings carry the full rows up to the diagonal door.
  // The tower no longer has independent windows on its two flanking faces.

  // the counter of iron and marble across the room (commerce-decor.mjs draws its marble top and
  // its screen), the tellers' and bookkeepers' desks behind it, the public's side before it
  const counter = { x0: -6.1, x1: 7.4, z: CZL, depth: 0.7, h: 0.95, wickets: [] };
  const n = 5, len = (counter.x1 - counter.x0) / n;
  for (let i = 0; i < n; i++) {
    const x = counter.x0 + len * (i + 0.5);
    counter.wickets.push(r3(x));
    seat(`counter_${i}`, 'banking_room', 0, 'trade_counter', [x, CZL], 270, [len - 0.02, counter.depth], counter.h, ['counter'], [TRIB_BANK]);
    seat(`teller_desk_${i}`, 'banking_room', 0, 'standing_desk', [x, CZL + 1.7], 270, [1.2, 0.7], 1.2, ['desk']);
    seat(`teller_stool_${i}`, 'banking_room', 0, 'high_stool', [x + 0.5, CZL + 0.95], 270, [0.4, 0.4], 0.75, ['stool']);
  }
  for (const [k, x] of [[0, -3.4], [1, -0.4], [2, 2.6]]) {
    seat(`bookkeeper_desk_${k}`, 'banking_room', 0, 'office_desk', [x, 2.6], 90, [1.4, 0.8], 0.76, ['desk']);
    seat(`bookkeeper_chair_${k}`, 'banking_room', 0, 'office_chair', [x, 1.85], 90, [0.55, 0.55], 1.0, ['chair']);
  }
  for (let i = 0; i < 4; i++) seat(`letter_case_${i}`, 'banking_room', 0, 'letter_case', [r3(X - 0.22), r3(-1.6 + i * 1.6)], 180, [1.0, 0.4], 1.8, ['case']);
  seat('ledger_shelves', 'banking_room', 0, 'stock_shelves', [-6.0, r3(RZ - 0.25)], 270, [2.0, 0.45], 2.1, ['shelves']);
  // the public's side: a settle against the blank south wall, a desk to write cheques at
  seat('settle', 'banking_room', 0, 'hall_settle', [r3(X - 0.35), -9.4], 180, [1.8, 0.6], 1.2, ['bench']);
  seat('cheque_desk', 'banking_room', 0, 'writing_desk', [2.4, -8.6], 90, [1.0, 0.6], 1.0, ['desk']);
  seat('umbrella_stand', 'banking_room', 0, 'umbrella_stand', [-3.2, -11.7], 270, [0.4, 0.4], 0.7, ['stand']);
  seat('spittoon', 'banking_room', 0, 'spittoon', [1.2, -5.4], 0, [0.3, 0.3], 0.2, ['spittoon']);
  // the vault: the twelve-ton safe, the strong boxes, the shelves of securities. T-4091 review
  // (2026-12-24): the safe is drawn by commerce-decor.mjs (body, doors, hinges, dial) at the size
  // a twelve-ton safe asks; its seat only keeps the walker off it (a column's base does the same)
  const safe = { x: -0.1, w: 1.5, h: 2.1, zb: r3(Z - 0.1), zf: r3(Z - 1.25) };
  seat('great_safe', 'vault', 0, 'stair_rail', [safe.x, r3((safe.zf + safe.zb) / 2)], 0, [r3(safe.zb - safe.zf + 0.1), r3(safe.w + 0.1)], 0.02, ['safe'], [TRIB_BANK]);
  // the vault's own iron door, stood open square to the banking room's wall beside its doorway
  const vaultDoor = { x: 0.52, z: RZ, w: 1.0, h: 2.15 };
  seat('vault_door', 'banking_room', 0, 'stair_rail', [0.62, r3(RZ - 0.55)], 0, [1.1, 0.26], 0.02, ['door']);
  for (const [k, z] of [[0, RZ + 1.6], [1, RZ + 3.4]]) {
    seat(`vault_shelves_w${k}`, 'vault', 0, 'stock_shelves', [-1.35, r3(z)], 0, [1.6, 0.45], 2.1, ['shelves']);
    seat(`vault_shelves_e${k}`, 'vault', 0, 'stock_shelves', [1.15, r3(z)], 180, [1.6, 0.45], 2.1, ['shelves']);
  }
  seat('strongbox', 'vault', 0, 'strongbox', [0.65, r3(RZ + 1.2)], 180, [0.6, 0.45], 0.4, ['box']);
  // the officers' rooms
  seat('president_carpet', 'president', 0, 'carpet_square', [-4.6, 9.7], 0, [4.2, 3.4], 0.01, ['carpet']);
  seat('president_desk', 'president', 0, 'office_desk', [-4.6, 10.6], 270, [1.6, 0.85], 0.76, ['desk']);
  seat('president_chair', 'president', 0, 'office_chair', [-4.6, 11.45], 270, [0.6, 0.6], 1.0, ['chair']);
  for (const [k, x] of [[0, -5.6], [1, -3.6]]) seat(`visitor_chair_${k}`, 'president', 0, 'leather_chair', [x, 9.0], 90, [0.7, 0.7], 1.0, ['chair']);
  seat('president_bookcase', 'president', 0, 'bookcase', [-2.0, 10.4], 180, [1.2, 0.45], 2.2, ['bookcase']);
  seat('cashier_desk', 'cashier', 0, 'office_desk', [4.6, 10.5], 270, [1.5, 0.8], 0.76, ['desk']);
  seat('cashier_chair', 'cashier', 0, 'office_chair', [4.6, 11.3], 270, [0.6, 0.6], 1.0, ['chair']);
  seat('cashier_safe', 'cashier', 0, 'safe', [r3(X - 0.5), 8.4], 180, [0.8, 0.8], 1.3, ['safe']);
  seat('cashier_letter_case', 'cashier', 0, 'letter_case', [r3(X - 0.22), 10.6], 180, [1.0, 0.4], 1.8, ['case']);
  // T-4091 review: a clerk's standing desk and stool by the cashier's door, his ledger open on it
  seat('cashier_clerk_desk', 'cashier', 0, 'standing_desk', [2.2, 11.75], 270, [1.2, 0.7], 1.2, ['desk']);
  seat('cashier_clerk_stool', 'cashier', 0, 'high_stool', [2.2, 11.0], 270, [0.4, 0.4], 0.75, ['stool']);

  // things hung on the walls or standing on shelves: raised over the floor, walked under
  const hung = (sid, rid, piece, at, facing, y, fp, h) => P.seats.push({ id: sid, room: rid, group: 'authored', piece, anchor: 'centre',
    at: at.map(r3), floor_m: r3(FLOOR + y), facing_deg: facing, footprint: fp, height_m: h, blocks: false, tags: ['hung'],
    grade: 'reconstructed', sources: [], basis: 'reconstructed' });
  hung('clock', 'banking_room', 'wall_clock', [r3(X - 0.05), -4.5], 180, 2.9, [0.5, 0.12], 0.9);
  hung('president_portrait', 'president', 'framed_print', [-4.6, r3(Z - 0.03)], 270, 1.5, [0.9, 0.04], 1.1);
  hung('president_map', 'president', 'wall_map', [-1.65, 9.2], 180, 1.2, [1.2, 0.03], 0.9);
  hung('cashier_print', 'cashier', 'framed_print', [4.6, r3(Z - 0.03)], 270, 1.5, [0.8, 0.04], 0.6);
  for (const [k, z] of [[0, RZ + 1.6], [1, RZ + 3.4]]) for (const [j, y] of [0.45, 0.9, 1.35].entries()) {
    hung(`vault_ledgers_w${k}_${j}`, 'vault', 'ledger', [-1.4, r3(z)], 0, y + 0.02, [1.2, 0.3], 0.35);
    hung(`vault_ledgers_e${k}_${j}`, 'vault', 'ledger', [1.2, r3(z)], 180, y + 0.02, [1.2, 0.3], 0.35);
  }
  hung('cashier_clerk_ledger', 'cashier', 'ledger', [2.2, 11.75], 270, 1.2, [0.45, 0.35], 0.08);
  for (const [k, x] of [[0, -4.75], [1, 0.65], [2, 6.05]].map(([k, x]) => [k, x])) hung(`teller_ledger_${k}`, 'banking_room', 'ledger', [x, CZL + 1.7], 270, 1.2, [0.45, 0.35], 0.08);
  for (const s of P.seats) if (s.piece === 'carpet_square') s.blocks = false;
  // the account books open on the officers' desks (commerce-decor.mjs), toward the doorways
  const desks = [
    { room: 'president', at: [-4.6, 10.65], top: 0.76, facing: 270 },
    { room: 'cashier', at: [4.6, 10.55], top: 0.76, facing: 270 },
    ...[0, 1, 2].map((k) => ({ room: 'banking_room', at: [[-3.4, -0.4, 2.6][k], 2.55], top: 0.76, facing: 90, bare: k === 1 })),
  ];
  const stoop = towerStoop(step, tower, toPlan, W);
  const side = sc.steps.find((s) => s.block === 0 && s.face === 'E');
  // The State Street flight rises to the top of the basement at 2.2 m.
  // Two inferred risers within the reveal reach the 2.6 m banking floor.
  const sideFlight = stoopOf(side, state.box, toPlan);
  const x0 = toPlan(state.box[2], side.s1)[0], x1 = toPlan(state.box[2], side.s0)[0];
  const risers = Math.round((FLOOR - sideFlight[0].y) / side.rise);
  for (let i = 0; i < risers; i++) {
    const z = r3(F - i * W / risers);
    stoop.push({ kind: i ? 'step' : 'landing', side: 'front', y: r3(FLOOR - i * side.rise),
      pts: rect(x0, r3(z - W / risers), x1, z) });
  }
  const sideDoor = P.portals.find((p) => p.kind === 'street_door' && p.edge.every(([, z]) => z === F));
  sideDoor.threshold_m = r3(W / risers);
  stoop.push(...sideFlight);
  const plan = {
    schema: SCHEMA, building: id, year: 1871, kit: 'landmark', library: library.id, label: 'First National Bank',
    note: "Entered up the flight of steps to the door in the cut-off corner of State and Washington Streets. The Tribune's description of 18 August 1868 gives the banking room on the whole first story, its marble floor, its iron and marble counter and the cash vault with its twelve-ton safe. The two rises inside the State Street reveal, the counter's line, the officers' rooms, the vault's place, the furniture and the colours are reconstructed; the basement offices and the upper floors are not entered. See L-1871-bank-field-leiter-interiors-4091.",
    grade: 'reconstructed', sources: [TRIB_BANK, ANDREAS_BANK],
    footprint: { width_m: r3(2 * X), depth_m: r3(2 * Z), eave_m: r3(state.storeys.reduce((a, h) => a + h, 0)),
      parts: [{ id: 'bank', polygon: [[CX, F], [X, F], [X, Z], [-X, Z], [-X, CZ]].map((p) => p.map(r3)) }] },
    walk_cell_m: 0.1, levels, rooms: drawOrder(P, ['banking_room']), portals: P.portals, stairs: P.stairs, lamps: P.lamps,
    slots: [], fittings: [], seats: P.seats, stoop, counter, safe, vault_door: vaultDoor, desks,
  };
  return { id, front: 'E', wall_m: WALL_M, box: BOX, plan };
}

// --- Field, Leiter & Co. -----------------------------------------------------------------------

export function fieldLeiter({ sidecarOf, library, WALL_M, SCHEMA }) {
  const id = 'field_leiter_1871';
  const sc = sidecarOf(id).phases[0].form.composition.value;
  const blocks = sc.blocks;
  const [main, corner, north, east] = blocks;
  const BOX = main.box;
  const cu = (BOX[0] + BOX[2]) / 2, cv = (BOX[1] + BOX[3]) / 2;
  // Fronting State Street (W of the footprint): x along it (north is +x), z east into the store.
  const toPlan = (u, v) => [r3(v - cv), r3(u - cu)];
  const W = WALL_M;
  const X = r3(cv - W), Z = r3(cu - W), F = -Z;
  const st = main.storeys;
  const levels = [
    { index: 0, floor_m: 0, height_m: st[0] },
    { index: 1, floor_m: st[0], height_m: st[1] },
  ];
  const P = planner(levels);
  const { room, join, seat } = P;
  const RZ = 16.45;                 // the rear: the elevators' engines and the stairway (between the pavilion's windows)
  const CL = 4.43, CB = 8.43;       // the cloak room's railing lines, x = CL and z = CB
  const SX = -4;                    // the stair hall's west side
  const gas = { lampsEvery: 5, lamp: ['gas_pendant', 'gas'] };
  // T-4091 review (2026-12-24): the goods are drawn as cloth by commerce-decor.mjs into the rooms'
  // own textile batch (the bolt pieces read as hollow chevrons and stood off the tables): flat
  // bolts stacked with their folded edges to the aisle, folded piles, muslins on rolls, and a
  // length unrolled over a counter. Departments from the Tribune (1868); colours reconstructed.
  const SILKS = [[118, 64, 120], [150, 36, 80], [40, 56, 116], [36, 84, 58], [108, 68, 40], [34, 32, 36], [146, 142, 136], [190, 164, 112], [116, 32, 44], [78, 50, 108], [88, 98, 110]];
  const LINENS = [[242, 238, 228], [232, 224, 204], [220, 212, 192], [246, 242, 234], [208, 198, 176]];
  const PRINTS = [[204, 160, 172], [168, 180, 204], [204, 192, 150], [180, 160, 204], [224, 204, 172], [164, 118, 88]];
  const SHAWLS = [[148, 40, 40], [58, 80, 58], [122, 90, 60], [204, 182, 140], [72, 60, 92], [40, 40, 60]];
  const goods = [];
  const good = (room, level, x, z, y, along, len, depth, kind, pal, extra = {}) => goods.push({ room, level, x: r3(x), z: r3(z), y: r3(y), along,
    len: r3(len), depth: r3(depth), kind, pal, seed: goods.length * 7, ...extra });
  // a shelving unit's shelf tops, as models.mjs `shelving` draws them scaled to the seat's height
  const shelfTops = (model, shelves, h, foot = 0.08) => Array.from({ length: shelves }, (_, k) => (foot + k * (model - foot - 0.03) / (shelves - 1) + 0.022) * h / model);
  const TALL = shelfTops(2.4, 6, 2.6), LOW = shelfTops(2.1, 5, 1.1);
  /** One run of shelving's compartments filled: two to each 2 m unit, every shelf from `from`. */
  const fillShelves = (room, level, x, out, zs, tops, from, kinds) => zs.forEach((z, u) => [-0.5, 0.5].forEach((dz, c) =>
    tops.slice(from, -1).forEach((t, k) => {
      const [kind, pal] = kinds[(u * 2 + c + k) % kinds.length];
      good(room, level, x, z + dz, t, 'z', 0.9, kind === 'rolls' ? 0.36 : 0.34, kind, pal, { out, room_h: r3(tops[from + k + 1] - t - 0.06) });
    })));

  // the first floor, "purely retail"
  room('sales_floor', 0, 'sales_floor', 'First floor salesroom', [[-X, F], [X, F], [X, CB], [CL, CB], [CL, RZ], [-X, RZ]].map((p) => p.map(r3)),
    { sources: [TRIB_FL, POST_FL], grade: 'inferred', ...gas,
      note: "The Tribune (1868) gives the first floor purely retail, its departments, walnut counters and low shelving and hundreds of gas sets; the counters' lines and the columns are reconstructed." });
  room('cloak_room', 0, 'cloak_room', 'Cloak room', rect(CL, CB, X, Z), { sources: [TRIB_FL], grade: 'inferred', lampsEvery: 4,
    note: "In the north-east corner, carpeted, with large mirrors, divided from the rest by a railing (Tribune, 1868)." });
  room('elevator_engines', 0, 'engine_room', 'Elevator engines', rect(-X, RZ, SX, Z), { sources: [TRIB_FL], grade: 'inferred', lampsEvery: 4, lamp: ['gas_bracket', 'gas'],
    note: 'The two engines working the goods elevators at the rear of the first floor (Tribune, 1868); their form is reconstructed.' });
  room('stair_hall', 0, 'stair_hall', 'Stairway', rect(SX, RZ, CL, Z), { sources: [], lampsEvery: 4 });
  // the railing: open between its posts, a gate at the middle of the long side
  const railH = levels[0].height_m - 0.3;
  join('sales_floor', 'cloak_room', [[CL, CB], [X, CB]], 'open', railH);
  join('sales_floor', 'cloak_room', [[CL, CB], [CL, RZ]], 'open', railH);
  join('sales_floor', 'elevator_engines', [[-9.4, RZ], [-7.8, RZ]], 'doorway', 3.0);
  join('sales_floor', 'stair_hall', [[-3.4, RZ], [3.8, RZ]], 'archway', 3.8);

  // the second floor: the staple and dress goods, the wholesale office, the private office and
  // the heads of departments' office across the back
  room('second_floor', 1, 'sales_floor', 'Second floor salesroom', rect(-X, F, X, RZ), { sources: [TRIB_FL], grade: 'inferred', ...gas });
  room('upper_hall', 1, 'public_corridor', 'Stair landing', rect(SX, RZ, CL, Z), { sources: [], lampsEvery: 4 });
  room('wholesale_office', 1, 'office', 'Wholesale office', rect(-X, RZ, SX, Z), { sources: [TRIB_FL], lampsEvery: 4 });
  room('heads_office', 1, 'office', "Heads of departments' office", rect(CL, RZ, 8.43, Z), { sources: [TRIB_FL], lampsEvery: 4 });
  room('private_office', 1, 'bank_office', 'Private office', rect(8.43, RZ, X, Z), { sources: [TRIB_FL], lampsEvery: 4 });
  join('second_floor', 'upper_hall', [[-3.4, RZ], [1.8, RZ]], 'archway', 3.2);
  join('upper_hall', 'wholesale_office', [[SX, 16.9], [SX, 17.9]]);
  join('second_floor', 'wholesale_office', [[-10.2, RZ], [-9.0, RZ]]);
  join('upper_hall', 'heads_office', [[CL, 16.9], [CL, 17.9]]);
  join('heads_office', 'private_office', [[8.43, 17.2], [8.43, 18.2]]);
  join('second_floor', 'private_office', [[10.2, RZ], [11.4, RZ]]);

  // the stairway: one broad flight up the back of the stair hall (none is described)
  const rise = levels[1].floor_m - levels[0].floor_m, risers = Math.round(rise / 0.19), tread_m = 0.28;
  P.stairs.push({ id: 'stair', from: { level: 0, room: 'stair_hall' }, to: { level: 1, room: 'upper_hall' },
    polygon: rect(-3.6, r3(Z - 2.1), r3(-3.6 + (risers - 1) * tread_m + 0.2), r3(Z - 0.3)), width_m: 1.8, risers, tread_m, ...REC, sources: [] });

  // the windows and the two street doors (the structure's door bays), storey by storey; a front
  // block's bays behind a pavilion are the pavilion's own
  const hidden = (bi, face, s) => {
    if (bi !== 0) return false;
    if (face === 'W') { const v = main.box[3] - s; return (v > corner.box[1] && v < corner.box[3]) || (v > north.box[1] && v < north.box[3]); }
    const u = main.box[0] + s; return (u > corner.box[0] && u < corner.box[2]) || (u > east.box[0] && u < east.box[2]);
  };
  const along = (bi, face) => (face === 'W' ? blocks[bi].faces.W.bays.at : blocks[bi].faces.S.bays.at);
  openings(P, {
    blocks, toPlan, levels, name: 'Field, Leiter & Co.', sources: [CLARK_FL],
    faces: [[0, 'W'], [0, 'S'], [1, 'W'], [1, 'S'], [2, 'W'], [3, 'S']],
    map: (storey) => (storey <= 1 ? { level: storey } : null),
    skip: (bi, face, storey, bay) => hidden(bi, face, along(bi, face)[bay]),
    // the pavilions stand 0.3 m proud of the fronts: every opening sits in the rooms' one wall line
    edgeAt: (face, a, c) => (face === 'W' ? [[a[0], F], [c[0], F]] : [[-X, a[1]], [-X, c[1]]]).map((p) => p.map(r3)),
  });
  for (const p of P.portals) if (p.kind === 'street_door') p.sill_m = 0;

  // the iron columns carrying the floors (commerce-decor.mjs), on three lines, each standing on
  // a base the walker keeps clear of
  const columns = [];
  for (const x of [-7.2, 0, 7.2]) for (const z of [-13.5, -6.6, 0.3, 7.2, 14.1]) columns.push([x, z]);
  for (const [i, [x, z]] of columns.entries()) for (const [rid, level] of [[x > CL && z > CB ? 'cloak_room' : 'sales_floor', 0], ['second_floor', 1]]) {
    seat(`column_${level}_${i}`, rid, level, 'stair_rail', [x, z], 0, [0.36, 0.36], 0.02, ['column']);
  }
  // the walnut counters: along the north wall in front of its shelving, along Washington Street
  // under its windows with low shelving behind (the light kept), and an island down the middle
  const run = (prefix, rid, level, x, facing, zs, piece = 'walnut_counter', fp = [3.0, 0.75], h = 0.95) => zs.forEach((z, k) =>
    seat(`${prefix}_${k}`, rid, level, piece, [x, z], facing, fp, h, [piece], [TRIB_FL]));
  run('north_shelves', 'sales_floor', 0, r3(X - 0.22), 180, [-17, -15, -13, -11, -9, -7, -5, -3, -1, 1, 3, 5, 7], 'walnut_shelves', [2.0, 0.42], 2.6);
  // the silks and dress goods on the north wall's shelves in bolts, a shawl shelf among them
  fillShelves('sales_floor', 0, r3(X - 0.23), -1, [-17, -15, -13, -11, -9, -7, -5, -3, -1, 1, 3, 5, 7], TALL, 1,
    [['bolts', SILKS], ['bolts', SILKS], ['bolts', SILKS], ['folded', SHAWLS], ['bolts', SILKS]]);
  run('north_counter', 'sales_floor', 0, r3(X - 1.75), 180, [-15.4, -12.3, -7.6, -4.5, 0.2, 3.3]);
  run('south_shelves', 'sales_floor', 0, r3(-X + 0.25), 0, [-16, -14, -12, -10, -8, -6, -4, -2, 4, 6, 8, 10, 12, 14], 'walnut_low_shelves', [2.0, 0.45], 1.1);
  run('south_counter', 'sales_floor', 0, r3(-X + 1.75), 0, [-15.4, -12.3, -7.6, -4.5, 5.8, 8.9, 13.0]);
  // the linens, gloves and hosiery folded in the low shelving under the Washington Street windows,
  // a bolt or two on its top (kept low, the light kept)
  const southZ = [-16, -14, -12, -10, -8, -6, -4, -2, 4, 6, 8, 10, 12, 14];
  fillShelves('sales_floor', 0, r3(-X + 0.25), 1, southZ, LOW, 0, [['folded', LINENS], ['folded', PRINTS], ['folded', LINENS], ['folded', SHAWLS]]);
  for (const [k, z] of southZ.entries()) if (k % 2 === 0) good('sales_floor', 0, -X + 0.25, z, LOW.at(-1), 'z', 0.9, 0.34, k % 4 ? 'folded' : 'bolts', k % 4 ? LINENS : SILKS, { out: 1, n: 3 });
  // goods out on the counters: a length unrolled over the edge to the customer, piles beside it
  for (const [k, z] of [-15.4, -7.6, 0.2].entries()) good('sales_floor', 0, X - 1.75, z - 0.6, 0.95, 'z', 1.4, 0.84, 'draped', SILKS, { out: -1, seed: k * 3 + 1 });
  for (const [k, z] of [-12.3, -4.5, 3.3].entries()) good('sales_floor', 0, X - 1.75, z + 0.7, 0.95, 'z', 0.9, 0.5, 'bolts', SILKS, { out: -1, n: 2, room_h: 0.2, seed: k * 5 });
  for (const [k, z] of [-12.3, 5.8, 13.0].entries()) good('sales_floor', 0, -X + 1.75, z - 0.5, 0.95, 'z', 1.4, 0.84, 'draped', PRINTS, { out: 1, seed: k * 2 });
  for (const [k, z] of [-15.4, -4.5, 8.9].entries()) good('sales_floor', 0, -X + 1.75, z + 0.6, 0.95, 'z', 0.85, 0.5, 'folded', LINENS, { out: 1, n: 4, seed: k });
  run('island_s', 'sales_floor', 0, -1.55, 180, [-11.9, -8.8, 2.0, 5.1, 8.2]);
  run('island_n', 'sales_floor', 0, 1.55, 0, [-11.9, -8.8, 2.0, 5.1, 8.2]);
  for (const [k, [x, z]] of [[-1.55, -14.3], [1.55, -14.3], [-1.55, -6.4], [1.55, -6.4], [-1.55, -0.4], [1.55, -0.4]].entries()) {
    seat(`show_case_${k}`, 'sales_floor', 0, 'show_case', [x, z], x < 0 ? 180 : 0, [1.8, 0.7], 1.0, ['show_case']);
  }
  for (const [k, [x, z]] of [[r3(X - 1.2), -10], [r3(X - 1.2), -2.1], [r3(-X + 1.2), -10], [r3(-X + 1.2), 11]].entries()) {
    seat(`counter_stool_${k}`, 'sales_floor', 0, 'high_stool', [x > 0 ? x - 1.5 : x + 1.5, z], 0, [0.4, 0.4], 0.75, ['stool']);
  }
  // the cloak room: a carpet (its finish), long glasses on the walls, sofas and chairs, cases
  for (const [k, z] of [[0, 11], [1, 14], [2, 17]]) seat(`glass_${k}`, 'cloak_room', 0, 'looking_glass', [r3(X - 0.08), z], 180, [1.2, 0.06], 2.6, ['mirror'], [TRIB_FL]);
  seat('cloak_glass_back', 'cloak_room', 0, 'looking_glass', [8.4, r3(Z - 0.08)], 270, [1.2, 0.06], 2.6, ['mirror'], [TRIB_FL]);
  seat('cloak_carpet', 'cloak_room', 0, 'carpet_square', [r3((CL + X) / 2), r3((CB + Z) / 2)], 0, [r3(X - CL - 0.5), r3(Z - CB - 0.5)], 0.01, ['carpet'], [TRIB_FL]);
  seat('cloak_sofa', 'cloak_room', 0, 'sofa', [6.0, r3(Z - 0.6)], 270, [1.9, 0.8], 0.95, ['sofa']);
  for (const [k, [x, z]] of [[7.2, 12.2], [9.6, 12.2]].entries()) seat(`cloak_chair_${k}`, 'cloak_room', 0, 'easy_chair', [x, z], 90, [0.75, 0.75], 0.95, ['chair']);
  seat('cloak_case_1', 'cloak_room', 0, 'show_case', [r3(X - 0.9), 9.6], 180, [1.8, 0.7], 1.0, ['show_case']);
  seat('cloak_case_2', 'cloak_room', 0, 'wall_shelves', [r3(CL + 0.6), r3(Z - 0.22)], 270, [2.0, 0.42], 2.4, ['shelves']);
  // the railing's own sill under its rails (the walker keeps off it; the gate is left open)
  const gate = [7.6, 8.8];
  for (const [k, [a, b]] of [[0, [CL + 0.1, gate[0]]], [1, [gate[1], X - 0.1]]].entries()) {
    seat(`railing_x${k}`, 'cloak_room', 0, 'stair_rail', [r3((a + b) / 2), CB + 0.05], 90, [r3(b - a), 0.08], 0.02, ['railing']);
  }
  seat('railing_z', 'cloak_room', 0, 'stair_rail', [CL + 0.05, r3((CB + 0.1 + RZ) / 2)], 0, [r3(RZ - CB - 0.2), 0.08], 0.02, ['railing']);
  // the rear: the two engines and the goods elevator's cage
  seat('engine_1', 'elevator_engines', 0, 'steam_engine', [-8.0, 19.6], 270, [2.4, 1.0], 1.5, ['engine'], [TRIB_FL]);
  seat('engine_2', 'elevator_engines', 0, 'steam_engine', [-5.4, 19.6], 270, [2.4, 1.0], 1.5, ['engine'], [TRIB_FL]);
  seat('lift_crab', 'elevator_engines', 0, 'hoist_crab', [-9.0, 17.3], 90, [1.2, 0.8], 1.3, ['hoist']);
  seat('lift_cage', 'elevator_engines', 0, 'stair_rail', [-11.2, 19.2], 0, [2.0, 2.0], 0.02, ['lift']);
  seat('goods_truck', 'elevator_engines', 0, 'hand_truck', [-6.0, 17.1], 0, [0.6, 0.5], 1.2, ['truck']);
  // the second floor: shelving round the walls, the long tables the goods are shown on, the offices
  run('upper_shelves', 'second_floor', 1, r3(X - 0.22), 180, [-17, -15, -13, -11, -9, -7, -5, -3, -1, 1, 3, 5, 7, 9, 11, 13], 'walnut_shelves', [2.0, 0.42], 2.6);
  for (const [k, z] of [-16, -10, -4, 2, 8].entries()) for (const x of [-9.6, -4.2, 3.6]) {
    seat(`goods_table_${k}_${x < 0 ? (x < -5 ? 'w' : 'm') : 'e'}`, 'second_floor', 1, 'walnut_table', [x, z], 90, [3.2, 1.1], 0.86, ['table'], [TRIB_FL]);
  }
  // the staple cottons, dress goods, silks and muslins: rolls and bolts on the north shelves,
  // piles and bolts laid along each table and a length unrolled over its edge
  fillShelves('second_floor', 1, r3(X - 0.23), -1, [-17, -15, -13, -11, -9, -7, -5, -3, -1, 1, 3, 5, 7, 9, 11, 13], TALL, 1,
    [['bolts', PRINTS], ['rolls', LINENS], ['bolts', SILKS], ['bolts', LINENS], ['folded', PRINTS]]);
  for (const [k, z] of [-16, -10, -4, 2, 8].entries()) for (const [j, x] of [-9.6, -4.2, 3.6].entries()) {
    const i = k * 3 + j;
    good('second_floor', 1, x - 0.85, z, 0.86, 'x', 1.2, 1.12, 'draped', [SILKS, PRINTS, LINENS][i % 3], { out: -1, hang: 0.28, seed: i });
    good('second_floor', 1, x + 0.8, z, 0.86, 'x', 1.3, 0.5, i % 2 ? 'folded' : 'bolts', [PRINTS, SILKS, LINENS][i % 3], { out: -1, n: 3, room_h: 0.18, seed: i * 2 });
  }
  for (const [k, z] of [-14, -8, -2, 4, 10].entries()) seat(`bolts_${k}`, 'second_floor', 1, 'stock_shelves', [r3(-X + 0.25), z], 0, [2.0, 0.45], 1.1, ['shelves']);
  fillShelves('second_floor', 1, r3(-X + 0.25), 1, [-14, -8, -2, 4, 10], shelfTops(2.1, 5, 1.1), 0, [['folded', LINENS], ['bolts', PRINTS], ['folded', PRINTS]]);
  seat('wholesale_desk_1', 'wholesale_office', 1, 'standing_desk', [-10.4, 19.6], 270, [1.2, 0.7], 1.2, ['desk']);
  seat('wholesale_desk_2', 'wholesale_office', 1, 'standing_desk', [-8.6, 19.6], 270, [1.2, 0.7], 1.2, ['desk']);
  seat('wholesale_stool_1', 'wholesale_office', 1, 'high_stool', [-10.4, 18.8], 270, [0.4, 0.4], 0.75, ['stool']);
  seat('wholesale_stool_2', 'wholesale_office', 1, 'high_stool', [-8.6, 18.8], 270, [0.4, 0.4], 0.75, ['stool']);
  seat('wholesale_letters', 'wholesale_office', 1, 'letter_case', [-5.3, r3(Z - 0.22)], 270, [1.0, 0.4], 1.8, ['case']);
  seat('wholesale_safe', 'wholesale_office', 1, 'safe', [r3(-X + 0.5), 17.2], 0, [0.8, 0.8], 1.3, ['safe']);
  seat('heads_desk', 'heads_office', 1, 'office_desk', [6.4, 19.2], 270, [1.4, 0.8], 0.76, ['desk']);
  seat('heads_chair', 'heads_office', 1, 'office_chair', [6.4, 19.95], 270, [0.55, 0.55], 1.0, ['chair']);
  seat('private_carpet', 'private_office', 1, 'carpet_square', [10.4, 18.4], 0, [3.2, 3.0], 0.01, ['carpet']);
  seat('private_desk', 'private_office', 1, 'office_desk', [10.4, 19.2], 270, [1.5, 0.8], 0.76, ['desk']);
  seat('private_chair', 'private_office', 1, 'office_chair', [10.4, 19.95], 270, [0.6, 0.6], 1.0, ['chair']);
  seat('private_visitor', 'private_office', 1, 'leather_chair', [10.4, 17.4], 90, [0.7, 0.7], 1.0, ['chair']);

  for (const s of P.seats) if (s.piece === 'carpet_square') s.blocks = false;
  const plan = {
    schema: SCHEMA, building: id, year: 1871, kit: 'landmark', library: library.id, label: 'Field, Leiter & Co.',
    note: "Entered by the State Street door. The Tribune of 13 October 1868 gives the first floor purely retail, with walnut counters and low shelving, the cloak room in the north-east corner behind its railing, the goods elevators' engines at the rear and the second floor's goods and offices; the Evening Post of 17 August 1868 gives the storeys' heights. The two doors' bays, the counters' lines, the iron columns, the stairway, the offices' places, the furniture and the colours are reconstructed; the basement and the floors above the second are not entered. See L-1871-bank-field-leiter-interiors-4091.",
    grade: 'reconstructed', sources: [TRIB_FL, POST_FL, CLARK_FL],
    footprint: { width_m: r3(2 * X), depth_m: r3(2 * Z), eave_m: r3(st.reduce((a, h) => a + h, 0)) },
    walk_cell_m: 0.1, levels, rooms: drawOrder(P, ['sales_floor']), portals: P.portals, stairs: P.stairs, lamps: P.lamps,
    slots: [], fittings: [], seats: P.seats, columns, goods,
    railing: { gate, lines: [[[CL, CB], [X, CB]], [[CL, CB], [CL, RZ]]] }, lift: [-12.2, 18.2, -10.2, 20.2],
  };
  return { id, front: 'W', wall_m: WALL_M, box: BOX, plan };
}
