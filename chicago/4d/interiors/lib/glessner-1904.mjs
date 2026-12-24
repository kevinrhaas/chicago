// T-4583: the Glessner House's principal floor, walkable in 1904.
//
// H. H. Richardson's house at 1800 Prairie Avenue (1887) is an authored landmark: its rooms are
// drawn here from the Historic American Buildings Survey's measured plan (HABS IL-1015, sheet 2,
// the first floor) and placed in the house the town draws from data/structures/glessner_house.json.
// The survey's frame is used throughout: W feet west of the Prairie Avenue (east) face, S feet
// south of the 18th Street (north) face. The plan fronts Prairie Avenue (register front 'E'): its
// x runs south (S), its z west (W), from the centre of the north range's rooms.
//
// What the rooms held comes from Glessner's own account (The Story of a House, 1923, as the HABS
// data pages transcribe it): the library's partners' desk and Scotch fireplace, the hall's
// fireplace and the parlour's back to back on one chimney, the Davenport dining furniture, the
// silver chest. Glessner House's own photographs are not used: the wing chair and the partners'
// desk are drawn after descriptions (models.json, reconstructed:ai-drawn reference). Room sizes
// stand 1.25 ft inside the outer faces so the exterior's window glass and backing are cut away
// round a visitor (buildings.js setShellCut); the true walls are about 2.9 ft thick. Liberty:
// L-1904-glessner-rooms-4583.

export const FT = 0.3048;
const r3 = (n) => Math.round(n * 1000) / 1000;

// the rooms' box: the north range from the inset Prairie face to the dining room's west wall
const T = 1.25;                         // ft inside the outer faces (the exterior's glass at 0.95 ft)
const W0 = T, W1 = 79.5, S0 = T, S1 = 26.83 - T;
const WC = (W0 + W1) / 2, SC = (S0 + S1) / 2;
/** A survey point (W, S) in feet as the plan's [x, z] in metres. */
export const at = (W, S) => [r3(FT * (S - SC)), r3(FT * (W - WC))];
const pts = (list) => list.map(([W, S]) => at(W, S));
const rectWS = (Wa, Sa, Wb, Sb) => pts([[Wa, Sa], [Wb, Sa], [Wb, Sb], [Wa, Sb]]);

/** The box the rooms' footprint fills, [u0, v0, u1, v1] in the structure's own metres (u east, v north: its sidecar footprint), as landmark.mjs planBox reads it. */
export const GLESSNER_BOX = [r3(49.149 - FT * W1), r3(22.555 - FT * S1), r3(49.149 - FT * W0), r3(22.555 - FT * S0)];

// heights (HABS sheet 2/5): Prairie sidewalk 0; the door's sill 0.74 ft; the north grade datum
// 0.2 ft; the first floor 6.0 ft and the second 17.4 ft over north grade
const NG = 0.2 * FT;
const FLOOR0 = r3(NG + 6.0 * FT), FLOOR1 = r3(NG + 17.4 * FT), DOOR_SILL = r3(0.74 * FT);
const ATTIC = r3(NG + 27.6 * FT);
const ng = (ft, floor) => r3(NG + ft * FT - floor);       // a height over north grade, over a floor

const HABS = 'habs_glessner_house_il_1015_drawings', DATA = 'habs_glessner_house_il_1015_data_pages', STORY = 'glessner_story_of_a_house_1923';
const REC = { grade: 'reconstructed', sources: [] };

/**
 * An outer face's outline (survey feet, W falling along it, the room on its left) moved T into
 * the room: each facet's line moved, neighbours met. It starts on the court face's inset line
 * (S1) and ends there, or on W = `endW` where its last facet runs along S.
 */
function insetOutline(o, endW = null) {
  const lines = [];
  for (let i = 0; i + 1 < o.length; i++) {
    const [a, b] = [o[i], o[i + 1]], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    lines.push([[a[0] - (dy / L) * T, a[1] + (dx / L) * T], [dx / L, dy / L]]);
  }
  const meet = ([p, d], [q, e]) => { const den = d[0] * e[1] - d[1] * e[0]; const t = ((q[0] - p[0]) * e[1] - (q[1] - p[1]) * e[0]) / den; return [p[0] + d[0] * t, p[1] + d[1] * t]; };
  const last = lines[lines.length - 1];
  const out = [[lines[0][0][0], S1]];
  for (let i = 0; i + 1 < lines.length; i++) out.push(meet(lines[i], lines[i + 1]));
  out.push(endW == null ? [last[0][0], S1] : [endW, last[0][1]]);
  return out;
}
// the outer faces of the hall's bow and the dining room's bay (the sidecar footprint, from HABS sheet 2)
const BOW = [[38.06, 26.84], [37.98, 29.28], [37.3, 31.64], [36.08, 33.76], [34.39, 35.52], [32.32, 36.83], [30.0, 37.6], [26.5, 37.6]];
const BAY = [[80.3, 26.83], [80.3, 29.19], [77.85, 33.95], [73.28, 36.73], [67.92, 36.73], [63.35, 33.95], [60.9, 29.19], [60.9, 26.83]];

export function glessnerPlan({ library = 'rooms-1904' } = {}) {
  const levels = [
    { index: 0, floor_m: FLOOR0, height_m: r3(FLOOR1 - FLOOR0) },
    { index: 1, floor_m: FLOOR1, height_m: r3(ATTIC - FLOOR1) },
  ];
  const CEIL0 = r3(levels[0].height_m - 0.32), CEIL1 = r3(levels[1].height_m - 0.32);
  const rooms = [], portals = [], stairs = [], seats = [], lamps = [];
  const room = (id, level, kind, label, polygon, ceiling, src, extra = {}) =>
    rooms.push({ id, level, kind, label, polygon, ceiling: { form: 'flat', height_m: ceiling, ...(extra.ceilingForm ? { form: extra.ceilingForm } : {}) },
      ...src, ...Object.fromEntries(Object.entries(extra).filter(([k]) => k !== 'ceilingForm')) });
  const portal = (kind, a, b, edge, sill, head, src = REC) => portals.push({
    id: `p${portals.length + 1}`, kind, rooms: [a, b], edge: edge.map((p) => p.map(r3)), sill_m: r3(sill), head_m: r3(head),
    state: kind === 'doorway' || kind === 'sliding_doors' ? 'open' : kind === 'street_door' ? 'closed' : 'fixed', ...src });
  const win = (rid, edge, sill, head) => portal('window', rid, 'outside', edge, sill, head, { grade: 'inferred', sources: [HABS] });
  const seat = (id, rid, level, piece, [W, S], facing_deg, footprint, height_m, tags, src = REC) => seats.push({
    id, room: rid, group: 'authored', piece, anchor: 'centre', at: at(W, S), floor_m: levels[level].floor_m, facing_deg,
    footprint: footprint.map(r3), height_m, blocks: true, tags, ...src, basis: src.grade });
  const lamp = (id, rid, level, kind, [W, S], drop, tags = ['gas', 'electric']) => {
    const [x, z] = at(W, S), c = rooms.find((r) => r.id === rid).ceiling.height_m;
    lamps.push({ id, room: rid, kind, fixed: true, at: [x, r3(levels[level].floor_m - (rooms.find((r) => r.id === rid).sunk_m ?? 0) + c - drop), z], tags, ...REC });
  };
  const H = { grade: 'inferred', sources: [HABS] }, HS = { grade: 'inferred', sources: [HABS, DATA, STORY] };
  const winHabs = (sillNg, headNg) => [ng(sillNg, FLOOR0), ng(headNg, FLOOR0)];

  // --- level 0, the principal floor -----------------------------------------------------------
  // the library in the north-east corner, with the alcove under the main stair
  room('library', 0, 'library', 'Library', pts([[W0, S0], [26.0, S0], [26.0, 8.6], [20.0, 8.6], [20.0, 27.95], [W0, 27.95]]), CEIL0, HS,
    { ceilingForm: 'flat' });
  // the entrance: down from the hall to the Prairie Avenue door, the floor at the door's sill
  const SUNK = r3(FLOOR0 - DOOR_SILL);
  room('entrance', 0, 'vestibule', 'Entrance', rectWS(W0, 27.95, 20.0, 38.3), r3(Math.min(4.6, levels[0].height_m - 0.3 + SUNK)), H,
    { sunk_m: SUNK, steps: { polygon: rectWS(9.5, 28.3, 20.0, 37.95), risers: 10, tread_m: 0.32, width_m: r3(FT * (37.95 - 28.3)) } });
  room('stair_hall', 0, 'stair_hall', 'Main stair', rectWS(20.0, 8.6, 25.25, 38.3), CEIL0, H);
  room('hall', 0, 'reception_hall', 'Hall', pts([[25.25, 8.6], [26.0, 8.6], [26.0, S0], [39.15, S0], [39.15, S1], [25.25, S1]]), CEIL0, HS);
  const bow = insetOutline(BOW, 25.25);
  room('hall_bow', 0, 'reception_hall', 'The hall bow', pts([[25.25, S1], ...bow].filter((p, i, a) => i === 0 || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 1e-6)), CEIL0, H);
  room('corridor', 0, 'corridor', 'Corridor', rectWS(39.15, S0, W1, 7.33), CEIL0, H);
  room('parlor', 0, 'parlor', 'Parlour', rectWS(39.15, 7.33, 61.4, S1), CEIL0, HS);
  const bay = insetOutline(BAY);
  room('dining_room', 0, 'dining_room', 'Dining room', pts([[61.4, 7.33], [W1, 7.33], [W1, S1], ...bay, [61.4, S1]]
    .filter((p, i, a) => i === 0 || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 1e-6)), CEIL0, HS);
  // --- level 1: the upper hall the main stair climbs to (the bedrooms stay shut)
  room('upper_hall', 1, 'stair_hall', 'Upper hall', rectWS(20.0, S0, 31.0, 22.0), CEIL1, H);

  // inner openings
  portal('doorway', 'library', 'stair_hall', [at(20.0, 23.6), at(20.0, 27.6)], 0, 2.45, H);
  portal('open', 'entrance', 'stair_hall', [at(20.0, 28.3), at(20.0, 37.95)], 0, 3.0, H);
  portal('open', 'stair_hall', 'hall', [at(25.25, 8.6), at(25.25, S1)], 0, 3.0, H);
  portal('open', 'hall', 'hall_bow', [at(25.8, S1), at(36.0, S1)], 0, 3.0, H);
  portal('open', 'stair_hall', 'hall_bow', [at(25.25, 26.2), at(25.25, 35.9)], 0, 3.0, H);
  portal('doorway', 'hall', 'corridor', [at(39.15, 2.4), at(39.15, 5.4)], 0, 2.45, H);
  portal('doorway', 'hall', 'parlor', [at(39.15, 9.6), at(39.15, 13.9)], 0, 2.6, H);
  portal('doorway', 'hall', 'parlor', [at(39.15, 20.6), at(39.15, 25.0)], 0, 2.6, H);
  portal('sliding_doors', 'parlor', 'dining_room', [at(61.4, 16.8), at(61.4, 20.9)], 0, 2.6, H);
  portal('doorway', 'parlor', 'dining_room', [at(61.4, 9.8), at(61.4, 12.8)], 0, 2.45, H);

  // the outer openings, from the survey's own window and door positions (data/structures/glessner_house.json form)
  portal('street_door', 'entrance', 'outside', [at(W0, 30.4), at(W0, 35.4)], 0, 7.5 * FT, { grade: 'inferred', sources: [HABS] });
  const [eSill, eHead] = [r3(8.76 * FT + DOOR_SILL - FLOOR0), r3(14.3 * FT + DOOR_SILL - FLOOR0)];
  for (const [a, b] of [[7.19, 11.65], [16.28, 20.67]]) win('library', [at(W0, a), at(W0, b)], eSill, eHead);
  const [nSill, nHead] = winHabs(9.3044, 14.7471);
  win('library', [at(4.0, S0), at(5.6, S0)], nSill, nHead);
  win('hall', [at(28.7, S0), at(30.3, S0)], nSill, nHead);
  for (const [a, b] of [[50.2, 51.5], [59.5, 60.8], [71.7, 73.0]]) win('corridor', [at(a, S0), at(b, S0)], nSill, nHead);
  const [cSill, cHead] = winHabs(9.3, 14.5);
  for (const [a, b] of [[40, 44.5], [46, 50], [52, 56]]) win('parlor', [at(a, S1), at(b, S1)], cSill, cHead);
  // the bow's lights between its piers, and the glazed door to the court (seen, not walked: the
  // court stands below the floor), one to a facet
  const [bSill, bHead] = winHabs(9.05, 14.2);
  for (let i = 1; i <= 5; i++) {   // facet 0 is the court face's, facet 6 meets the east wing
    const [a, b] = [bow[i], bow[i + 1]], k = 0.16;
    const p = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], q = [a[0] + (b[0] - a[0]) * (1 - k), a[1] + (b[1] - a[1]) * (1 - k)];
    const door = i === 5;
    win('hall_bow', [at(...p), at(...q)], door ? 0 : bSill, door ? r3(bHead + 0.1) : bHead);
  }
  const [dSill, dHead] = winHabs(9.3, 14.5);
  for (let i = 1; i + 2 < bay.length; i++) {
    const [a, b] = [bay[i], bay[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = 0.6 / L;
    win('dining_room', [at(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k), at(b[0] - (b[0] - a[0]) * k, b[1] - (b[1] - a[1]) * k)], dSill, dHead);
  }
  const [uSill, uHead] = [ng(19.83, FLOOR1), ng(24.52, FLOOR1)];
  win('upper_hall', [at(25.8, S0), at(28.45, S0)], uSill, uHead);

  // the main stair, up the hall's east side to the upper hall (balusters after the Longfellow house)
  stairs.push({ id: 'main_stair', from: { level: 0, room: 'stair_hall' }, to: { level: 1, room: 'upper_hall' },
    polygon: rectWS(20.0, 8.6, 24.6, 22.0), width_m: r3(FT * 4.6), risers: 18, tread_m: 0.24, ...HS });

  // --- furniture (Glessner 1923: what each room held; positions reconstructed) ---------------
  // the library: the Scotch fireplace, the "huge" partners' desk, a wing chair by the fire
  seat('library_fireplace', 'library', 0, 'mantel_fireplace', [10.6, S0 + 0.82], 0, [1.8, 0.5], 1.45, ['fireplace'], { grade: 'inferred', sources: [HABS, STORY] });
  seat('partners_desk', 'library', 0, 'partners_desk', [10.6, 14.6], 90, [1.55, 1.0], 0.78, ['desk'], { grade: 'inferred', sources: [STORY] });
  seat('desk_chair_e', 'library', 0, 'leather_chair', [7.3, 14.6], 90, [0.6, 0.56], 1.08, ['chair']);
  seat('desk_chair_w', 'library', 0, 'leather_chair', [13.9, 14.6], 270, [0.6, 0.56], 1.08, ['chair']);
  seat('wing_chair', 'library', 0, 'wing_chair', [15.4, 5.6], 239, [0.72, 0.8], 1.1, ['chair']);
  seat('library_easy_chair', 'library', 0, 'easy_chair', [5.6, 6.3], 131, [0.76, 0.62], 0.86, ['chair']);
  const BK = 1.087 / FT;
  for (let i = 0; i < 4; i++) seat(`bookcase_s${i + 1}`, 'library', 0, 'bookcase', [3.6 + i * (BK + 0.3), 27.95 - 0.62], 180, [1.087, 0.373], 2.0, ['bookcase']);
  for (let i = 0; i < 3; i++) seat(`bookcase_w${i + 1}`, 'library', 0, 'bookcase', [20.0 - 0.62, 11.0 + i * (BK + 0.4)], 270, [1.087, 0.373], 2.0, ['bookcase']);
  seat('bookcase_e1', 'library', 0, 'bookcase', [W0 + 0.62, 13.97], 90, [1.087, 0.373], 2.0, ['bookcase']);
  seat('bookcase_e2', 'library', 0, 'bookcase', [W0 + 0.62, 23.6], 90, [1.087, 0.373], 2.0, ['bookcase']);
  seat('alcove_sofa', 'library', 0, 'sofa', [26.0 - 1.15, 4.9], 270, [1.6, 0.66], 1.04, ['sofa']);
  // the hall and parlour fireplaces back to back on the pier between them
  seat('hall_fireplace', 'hall', 0, 'mantel_fireplace', [38.38, 17.25], 270, [1.9, 0.47], 1.45, ['fireplace'], { grade: 'inferred', sources: [HABS, STORY] });
  seat('hall_settle', 'hall', 0, 'hall_settle', [34.0, S0 + 0.95], 0, [1.02, 0.55], 1.2, ['settle']);
  seat('hall_table', 'hall', 0, 'hall_table', [31.0, 16.5], 0, [1.0, 0.75], 0.7, ['table']);
  seat('hall_chair_1', 'hall', 0, 'hall_chair', [31.0, 13.6], 0, [0.47, 0.42], 1.0, ['chair']);
  seat('hall_chair_2', 'hall', 0, 'hall_chair', [38.5, 8.2], 270, [0.47, 0.42], 1.0, ['chair']);
  seat('bow_settee', 'hall_bow', 0, 'sofa', [31.6, 31.4], 225, [1.5, 0.62], 1.04, ['sofa']);
  seat('parlor_fireplace', 'parlor', 0, 'mantel_fireplace', [39.88, 17.25], 90, [1.9, 0.44], 1.45, ['fireplace'], { grade: 'inferred', sources: [HABS, STORY] });
  seat('parlor_piano', 'parlor', 0, 'piano', [48.5, 7.33 + 1.1], 0, [1.372, 0.668], 1.3, ['piano'], { grade: 'inferred', sources: [STORY] });
  seat('parlor_cabinet', 'parlor', 0, 'cabinet', [57.4, 7.33 + 1.08], 0, [1.721, 0.653], 1.35, ['cabinet']);
  seat('parlor_sofa', 'parlor', 0, 'sofa', [48.0, 17.25], 270, [1.6, 0.66], 1.04, ['sofa']);
  seat('parlor_table', 'parlor', 0, 'center_table', [44.4, 17.25], 0, [0.9, 0.9], 0.75, ['table']);
  seat('parlor_easy_chair', 'parlor', 0, 'easy_chair', [44.2, 12.6], 300, [0.76, 0.62], 0.86, ['chair']);
  seat('parlor_chair', 'parlor', 0, 'parlor_chair', [44.2, 22.0], 240, [0.46, 0.44], 0.88, ['chair']);
  // the dining room: the Davenport table and chairs, sideboard, fireplace and the silver chest
  seat('dining_fireplace', 'dining_room', 0, 'mantel_fireplace', [68.8, 7.33 + 0.9], 0, [2.0, 0.55], 1.45, ['fireplace'], { grade: 'inferred', sources: [HABS, STORY] });
  seat('dining_table', 'dining_room', 0, 'dining_table', [70.5, 17.5], 0, [1.4, 1.2], 0.75, ['table'], { grade: 'inferred', sources: [STORY] });
  for (const [i, [W, S, f]] of [[67.1, 16.2, 90], [67.1, 18.8, 90], [73.9, 16.2, 270], [73.9, 18.8, 270], [70.5, 14.2, 0], [70.5, 20.8, 180]].entries()) {
    seat(`dining_chair_${i + 1}`, 'dining_room', 0, 'dining_chair', [W, S], f, [0.55, 0.53], 1.0, ['chair'], { grade: 'inferred', sources: [STORY] });
  }
  seat('sideboard', 'dining_room', 0, 'sideboard', [W1 - 0.95, 16.0], 270, [1.4, 0.578], 2.265, ['sideboard'], { grade: 'inferred', sources: [STORY] });
  seat('silver_chest', 'dining_room', 0, 'chest', [61.4 + 0.82, 23.0], 90, [1.0, 0.5], 0.6, ['chest'], { grade: 'inferred', sources: [STORY] });

  // "Richardsonian tubular brass fixtures" (HABS data) in the hall, library, parlour and dining room
  lamp('lamp_library', 'library', 0, 'gas_electric_chandelier', [10.6, 14.6], 0.9);
  lamp('lamp_hall', 'hall', 0, 'gas_electric_chandelier', [31.0, 16.5], 0.9);
  lamp('lamp_parlor', 'parlor', 0, 'gas_electric_chandelier', [50.3, 16.5], 0.9);
  lamp('lamp_dining', 'dining_room', 0, 'gas_electric_chandelier', [70.5, 17.5], 0.9);
  lamp('lamp_entrance', 'entrance', 0, 'gas_electric_chandelier', [10.6, 33.1], 1.2);
  lamp('lamp_stair', 'stair_hall', 0, 'gas_electric_pendant', [22.6, 30.0], 0.7);
  lamp('lamp_bow', 'hall_bow', 0, 'gas_electric_pendant', [29.5, 30.5], 0.7);
  lamp('lamp_corridor_1', 'corridor', 0, 'gas_electric_pendant', [50.0, 4.3], 0.6);
  lamp('lamp_corridor_2', 'corridor', 0, 'gas_electric_pendant', [68.0, 4.3], 0.6);
  lamp('lamp_upper_hall', 'upper_hall', 1, 'gas_electric_chandelier', [27.5, 12.0], 0.8);

  // the Prairie Avenue door's landing, from the walk into the door's reveal
  const [lx0, lz0] = at(0, 30.4), [lx1, lz1] = at(W0, 35.4);
  const stoop = [{ kind: 'landing', side: 'front', y: DOOR_SILL, pts: [[lx0, lz0 - 0.3], [lx1, lz0 - 0.3], [lx1, lz1], [lx0, lz1]].map((p) => p.map(r3)) }];

  const parts = [
    { id: 'north', polygon: rectWS(W0, S0, W1, S1) },
    { id: 'east', polygon: pts([[W0, S0], [26.0, S0], [26.0, 8.6], [25.25, 8.6], [25.25, 38.3], [W0, 38.3]]) },
    { id: 'bow', polygon: rooms.find((r) => r.id === 'hall_bow').polygon },
    { id: 'dining', polygon: rooms.find((r) => r.id === 'dining_room').polygon },
  ];
  return {
    schema: 'interior-plan/1', building: 'glessner_house', year: 1904, kit: 'landmark', library,
    label: 'The Glessner House',
    note: "The principal floor of H. H. Richardson's house for John and Frances Glessner, from the Historic American Buildings Survey's measured first-floor plan: the library with its alcove under the main stair, the entrance up from Prairie Avenue, the hall and its bow, the parlour, the dining room and its bay, the corridor along 18th Street, and the upper hall the main stair climbs to. What the rooms held follows Glessner's The Story of a House (1923); positions are reconstructed. The wing chair and partners' desk are drawn after descriptions, not the house's photographs. See L-1904-glessner-rooms-4583.",
    grade: 'inferred', sources: [HABS, DATA, STORY],
    footprint: { width_m: r3(FT * (S1 - S0)), depth_m: r3(FT * (W1 - W0)), eave_m: r3(ATTIC), parts },
    walk_cell_m: 0.1,
    levels, rooms, portals, stairs, slots: [], lamps, fittings: [], seats, stoop,
  };
}

/** The register's row. `cut_m`: the rooms stand T inside the outer faces, so the shell cut reaches that far past them. */
export const GLESSNER_ROW = { id: 'glessner_house', front: 'E', wall_m: 0, cut_m: Math.round(T * FT * 1000) / 1000, box: GLESSNER_BOX, plan: 'glessner_house.plan.json' };
