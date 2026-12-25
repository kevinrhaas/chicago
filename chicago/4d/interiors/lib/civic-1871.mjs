// T-4090. The Court House's Circuit Court room and the Chamber of Commerce's exchange hall in
// October 1871, written as interior plans by tools/build_landmark_interiors_1871.mjs.
//
// Court House: the Chicago Tribune's description of the new building (25 January 1853) gives the
// court room (56 by 70 feet on the second story, a dome 40 feet across on eight iron columns, 78
// stucco panels and a 10-foot light), the jury rooms and the halls; the Tribune of 24 February
// 1870 gives which offices stood in each half of the old building after the wings were added
// ("the Circuit Court, which remains as now"). Only the 1853 house between the wings is planned;
// the city and county wings are not entered. Room positions, partitions, stairs, furniture and
// colours are reconstructed (L-1871-court-chamber-interiors-4090 in docs/LIBERTIES.md).
//
// Chamber of Commerce: Andreas (vol. 2, p. 358) gives the ground floor's 16-foot corridor between
// offices, the iron stairways (two of five feet at the north end, one of seven at the south), the
// Board of Trade's hall on the second story (143 by 87 feet, 45 feet high), the president's dais at
// the north end, the gallery across the south end, the offices 35 feet deep across the south end,
// the frescoes of industry and the ten reflectors. Positions and sizes not given are reconstructed.
import { segmentOnEdge } from './geometry.mjs';
import { COURT_DOME, courtFittings, exchangeDais } from './civic-decor.mjs';

const TRIB_1853 = 'chicago_tribune_1853_01_25_court_house';
const TRIB_1870 = 'chicago_tribune_1870_02_24_court_house_wings';
const CH_STEREO = 'loc_stereo_1s12325_court_house';
const CH_PLATE = 'andreas_1885_v2_court_house_plate';
const ANDREAS = 'andreas_1885_v2_buildings';
const CARBUTT = 'nypl_carbutt_140_chamber_of_commerce';
export const r3 = (n) => Math.round(n * 1000) / 1000;
export const bounds = (pts) => [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
export const rect = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]].map((p) => p.map(r3));
export const REC = { grade: 'reconstructed', sources: [] };

/** The face's frame (generators/archetypes/landmark_1871.py face_frame): where s along it falls. */
export function faceAt(box, face, s) {
  const [x0, y0, x1, y1] = box;
  return { S: [x0 + s, y0], N: [x1 - s, y1], E: [x1, y0 + s], W: [x0, y1 - s] }[face];
}

/**
 * The rooms, portals, lamps and seats of one plan, and the helpers that add them.
 * `toPlan(u, v)` maps the footprint's metres to the plan's.
 */
export function planner(levels) {
  const rooms = [], portals = [], lamps = [], seats = [], stairs = [];
  const room = (id, level, kind, label, polygon, { sources = [], ceiling = null, grade = 'reconstructed', lampsEvery = 7, lamp = ['gas_pendant', 'gas'], ...more } = {}) => {
    const height_m = ceiling?.height_m ?? r3(levels[level].height_m - 0.3);
    rooms.push({ id, level, kind, label, polygon, ceiling: ceiling ?? { form: 'flat', height_m }, grade, sources, ...more });
    if (!lampsEvery) return;
    const xs = polygon.map((p) => p[0]), zs = polygon.map((p) => p[1]);
    const [a, b, c, d] = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
    const nx = Math.max(1, Math.round((c - a) / lampsEvery)), nz = Math.max(1, Math.round((d - b) / lampsEvery));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = a + (i + 0.5) * (c - a) / nx, z = b + (j + 0.5) * (d - b) / nz;
      if (!inside([x, z], polygon)) continue;
      lamps.push({ id: 'gas_' + (lamps.length + 1), room: id, kind: lamp[0], fixed: true,
        at: [x, levels[level].floor_m + Math.min(height_m - 0.8, 4.2), z].map(r3), tags: [lamp[1]], ...REC });
    }
  };
  const join = (a, b, edge, kind = 'doorway', head = 2.7) => {
    portals.push({ id: 'p' + (portals.length + 1), kind, rooms: [a, b], edge: edge.map((p) => p.map(r3)),
      sill_m: 0, head_m: kind === 'archway' ? Math.max(head, 3.2) : head, state: kind === 'archway' ? 'fixed' : 'open', ...REC });
  };
  const seat = (id, rid, level, piece, at, facing_deg, footprint, height_m, tags, sources = []) => {
    seats.push({ id, room: rid, group: 'authored', piece, anchor: 'centre', at: at.map(r3), floor_m: r3(levels[level].floor_m),
      facing_deg, footprint: footprint.map(r3), height_m, blocks: true, tags, grade: 'reconstructed', sources, basis: 'reconstructed' });
  };
  return { rooms, portals, lamps, seats, stairs, room, join, seat };
}

export function inside([x, z], poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

/**
 * The windows and street doors of the exterior's faces, as portals on the plan's outer walls.
 * `map(storey)` answers the plan level an exterior storey opens into and the height of that
 * storey's base over the level's floor, or null; `clamp(level, room)` the highest head the room
 * takes. An opening whose room cannot be found is an error: every one must open into a room.
 */
/** Where a face's bays stand along it (landmark_1871.py bay_centres): listed, or n spread between margins. */
export function bayCentres(spec, length) {
  if (!spec) return [];
  if (spec.at) return spec.at;
  const n = spec.n, [ml, mr] = Array.isArray(spec.margin) ? [spec.margin[0], spec.margin[1] ?? spec.margin[0]] : [spec.margin ?? 1.5, spec.margin ?? 1.5];
  if (n === 1) return [length / 2];
  const step = (length - ml - mr) / (n - 1);
  return Array.from({ length: n }, (_, i) => ml + step * i);
}

export function openings(P, { blocks, faces, toPlan, levels, map, base = () => 0, edgeAt, skip = () => false, sources, name }) {
  for (const [bi, face] of faces) {
    const b = blocks[bi], f = b.faces[face];
    if (!f?.bays?.at && !f?.bays?.n) continue;
    const z0 = b.z0 ?? 0;
    const bases = f.levels ? f.levels.reduce((a, h) => [...a, a.at(-1) + h], [z0]) : b.storeys.reduce((a, h) => [...a, a.at(-1) + h], [z0]);
    f.storeys.forEach((spec, storey) => {
      if (!spec || spec === 'blank') return;
      const where = map(storey, bi);
      if (!where) return;
      const ats = bayCentres(spec.bays ?? f.bays, face === 'S' || face === 'N' ? b.box[2] - b.box[0] : b.box[3] - b.box[1]);
      for (const [bay, s] of ats.entries()) {
        const over = (f.override ?? []).find((o) => o.storeys.includes(storey) && o.bays.includes(bay));
        const o = { ...spec, ...over };
        if (o.kind === 'blank' || skip(bi, face, storey, bay)) continue;
        const door = o.kind.startsWith('door');
        const abs0 = bases[storey] + o.sill, abs1 = abs0 + o.h;
        let spanned = false;
        for (const { level, cut } of [].concat(where)) {
          const floor = levels[level].floor_m + base(level, o);
          const [a, c] = [faceAt(b.box, face, s - o.w / 2), faceAt(b.box, face, s + o.w / 2)].map(([u, v]) => toPlan(u, v));
          const edge = edgeAt(face, a, c);
          const owner = P.rooms.find((r) => r.level === level && segmentOnEdge(edge, r.polygon, 0.01));
          // a tall room rising through the next level already answers the opening there
          if (!owner && spanned) continue;
          if (!owner) throw Error(`${name}: ${face} bay ${bay} storey ${storey} at ${JSON.stringify(edge)} on level ${level} opens into no room`);
          spanned = (owner.spans_levels ?? 0) > 0;
          const top = owner.ceiling.height_m - 0.05;
          const sill = Math.max(door ? 0 : 0.05, abs0 - floor), head = Math.min(abs1 - floor, top, spanned ? Infinity : cut ?? Infinity);
          if (head <= sill + 0.3) continue;
          P.portals.push({ id: 'p' + (P.portals.length + 1), kind: door ? 'street_door' : 'window', rooms: [owner.id, 'outside'],
            edge, sill_m: r3(sill), head_m: r3(head), state: door ? 'closed' : 'fixed', grade: 'inferred', sources });
        }
      }
    });
  }
}

/**
 * The rooms in an order that keeps what one eye sees together: the batches draw a run of
 * neighbouring rooms in one call (batched.mjs showRooms), so a hall and the rooms opening off it
 * sit side by side, and each level's hall next to the level above's (the stairs look between them).
 */
export function drawOrder(P, halls_ = ['public_corridor']) {
  const halls = new Set(), byLevel = new Map();
  for (const r of P.rooms) if (halls_.includes(r.kind)) halls.add(r.id);
  const nextTo = (id) => P.portals.some((p) => p.rooms.includes(id) && p.rooms.some((o) => halls.has(o) && o !== id));
  const rank = (r) => (halls.has(r.id) ? 0 : nextTo(r.id) ? 1 : 2);
  for (const r of P.rooms) byLevel.set(r.level, [...(byLevel.get(r.level) ?? []), r]);
  const out = [];
  for (const L of [...byLevel.keys()].sort((a, b) => a - b)) {
    const list = byLevel.get(L).map((r, i) => [r, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([r]) => r);
    out.push(...(L === 0 ? list.reverse() : list));
  }
  return out;
}

/** The steps the exterior draws up to a door (landmark_1871.py steps), as the plan's stoop. */
export function stoopOf(step, box, toPlan, wallZ) {
  const n = step.n, rise = step.rise ?? 0.17, tread = step.tread ?? 0.32, out = [];
  for (let i = 0; i < n; i++) {
    const near = i === 0 ? 0 : tread * i, far = tread * (i + 1);
    const pts = [[step.s0, near], [step.s1, near], [step.s1, far], [step.s0, far]].map(([s, d]) => {
      const [u, v] = faceAt(box, step.face, s);
      const [nu, nv] = { S: [0, -1], N: [0, 1], E: [1, 0], W: [-1, 0] }[step.face];
      return toPlan(u + nu * d, v + nv * d);
    });
    // the landing runs on into the door's reveal, to the plan's front wall
    const nearZ = pts[0][1];
    if (i === 0 && wallZ !== undefined) for (const p of pts) if (Math.abs(p[1] - nearZ) < 1e-6) p[1] = wallZ;
    out.push({ kind: i === 0 ? 'landing' : 'step', side: 'front', y: r3(rise * (n - i)), pts: pts.map((p) => p.map(r3)) });
  }
  return out;
}

// --- the Court House ---------------------------------------------------------------------------

export function courtHouse({ sidecarOf, library, WALL_M, SCHEMA }) {
  const id = 'cook_county_court_house_1871';
  const sc = sidecarOf(id).phases[0].form.composition.value;
  const blocks = sc.blocks;
  const house = blocks[4], south = blocks[6], north = blocks[5];
  // the 1853 house with its two porticos: the plan's box, fronting Washington Street (S)
  const BOX = [house.box[0], south.box[1], house.box[2], north.box[3]];
  const cu = (BOX[0] + BOX[2]) / 2, cv = (BOX[1] + BOX[3]) / 2;
  const toPlan = (u, v) => [r3(cu - u), r3(v - cv)];
  const X = r3((BOX[2] - BOX[0]) / 2 - WALL_M), Z = r3((BOX[3] - BOX[1]) / 2 - WALL_M), F = -Z;
  const B = r3(cv - house.box[1] - WALL_M);                 // the house's own front and back walls, z = -B and B
  const PX = r3((south.box[2] - south.box[0]) / 2 - WALL_M);  // the porticos' side walls, x = -PX and PX
  // The main floor stands over the basement, up the portico's flight; the basement (the jail,
  // the sheriff and the watch house) is not entered.
  const storeys = house.storeys;
  const levels = [1, 2, 3].map((k, index) => ({ index, floor_m: r3(storeys.slice(0, k).reduce((a, h) => a + h, 0)), height_m: storeys[k] }));
  const P = planner(levels);
  const { room, join, seat } = P;
  const H = 2.13;                       // the principal hall, fourteen feet wide (1870)
  const W = 6;                          // where the hall widens for the stairs (1853)
  const C = { x0: -X, x1: -H, z0: -10.67, z1: 10.67 };   // the Circuit Court room, east of the hall
  const cross = (east) => [[-H, -B], [H, -B], [H, -W], [W, -W], [W, W], [H, W], [H, B], [-H, B], ...(east ? [[-H, W], [-W, W], [-W, -W], [-H, -W]] : [])].map((p) => p.map(r3));

  // the main floor: the entrance halls in the porticos, the principal hall widened for the
  // stairs, the Mayor and the city's offices west (LaSalle Street), the county's east (Clark)
  room('south_hall', 0, 'public_corridor', 'South entrance hall', rect(-PX, F, PX, -B), { sources: [TRIB_1853] });
  room('north_hall', 0, 'public_corridor', 'North entrance hall', rect(-PX, B, PX, Z), { sources: [TRIB_1853] });
  room('main_hall', 0, 'public_corridor', 'Principal hall', cross(false), { sources: [TRIB_1853, TRIB_1870] });
  room('mayor', 0, 'public_office', "Mayor's office", rect(H, -B, X, -W), { sources: [TRIB_1870] });
  room('mayor_private', 0, 'office', "Mayor's private room", rect(W, -W, X, 0), { sources: [TRIB_1870] });
  room('city_clerk', 0, 'public_office', "City Clerk's office", rect(W, 0, X, W), { sources: [TRIB_1870] });
  room('tax_commissioner', 0, 'public_office', "Tax Commissioner's rooms", rect(H, W, X, B), { sources: [TRIB_1870] });
  room('treasurer', 0, 'public_office', "County Treasurer's office", rect(-X, -B, -H, -1), { sources: [TRIB_1870] });
  room('county_room', 0, 'public_office', 'County office', rect(-X, -1, -H, B), { sources: [TRIB_1870] });
  join('south_hall', 'main_hall', [[-H, -B], [H, -B]], 'archway', 4.6);
  join('north_hall', 'main_hall', [[-H, B], [H, B]], 'archway', 4.6);
  join('south_hall', 'mayor', [[4, -B], [5.2, -B]]);
  join('north_hall', 'tax_commissioner', [[4, B], [5.2, B]]);
  join('south_hall', 'treasurer', [[-5.2, -B], [-4, -B]]);
  join('north_hall', 'county_room', [[-5.2, B], [-4, B]]);
  join('main_hall', 'mayor', [[H, -9.6], [H, -8.2]]);
  join('mayor', 'mayor_private', [[9.6, -W], [10.8, -W]]);
  join('mayor_private', 'city_clerk', [[11, 0], [12.2, 0]]);
  join('main_hall', 'city_clerk', [[W, 4.2], [W, 5.4]]);
  join('main_hall', 'tax_commissioner', [[H, 9.6], [H, 10.8]]);
  join('main_hall', 'treasurer', [[-H, -8.4], [-H, -7]]);
  join('main_hall', 'county_room', [[-H, 7], [-H, 8.4]]);

  // the second story: the Circuit Court room and its jury rooms and judge's chamber east; the
  // Board of Public Works south and the Board of Education north in the city's half (1870)
  room('upper_hall', 1, 'public_corridor', 'Second-story hall', cross(false), { sources: [TRIB_1853, TRIB_1870] });
  const courtH = COURT_DOME.crown_m;   // the walls rise into the dome's drum; civic-decor.mjs draws ceiling and dome
  room('circuit_court', 1, 'court_room', 'Circuit Court room', rect(C.x0, C.z0, C.x1, C.z1),
    { sources: [TRIB_1853, TRIB_1870], grade: 'inferred', spans_levels: 1, lampsEvery: 0,
      ceiling: { form: 'void', height_m: courtH },
      note: 'The 1853 court room of 56 by 70 feet is fitted to the old building between the hall and the county wing (42 by 70 feet); its 40-foot dome on eight iron columns, 78 stucco panels and 10-foot light are drawn as described.' });
  // the judges' chamber behind the bench at the north end, so the judge comes onto it by his own door
  room('judges_chamber', 1, 'judges_room', "Judges' chamber", rect(-8.5, C.z1, -H, B), { sources: [TRIB_1853] });
  room('jury_south', 1, 'jury_room', 'Petit jury room', rect(-X, -B, -8.5, C.z0), { sources: [TRIB_1853] });
  room('jury_north', 1, 'jury_room', 'Petit jury room', rect(-X, C.z1, -8.5, B), { sources: [TRIB_1853] });
  room('superintendent', 1, 'office', 'County Superintendent', rect(-8.5, -B, -H, C.z0), { sources: [TRIB_1870] });
  room('grand_jury', 1, 'jury_room', 'Grand jury room', rect(-PX, F, 1.42, -B), { sources: [TRIB_1853] });
  room('works_front', 1, 'office', 'Board of Public Works', rect(1.42, F, PX, -B), { sources: [TRIB_1870] });
  room('public_works', 1, 'public_office', 'Board of Public Works', rect(H, -B, X, -W), { sources: [TRIB_1870] });
  room('engineer', 1, 'office', "City Engineer's room", rect(W, -W, X, 0), { sources: [TRIB_1870] });
  room('schools', 1, 'office', 'Superintendent of Schools', rect(W, 0, X, W), { sources: [TRIB_1870] });
  room('education', 1, 'public_office', 'Board of Education', rect(H, W, X, B), { sources: [TRIB_1870] });
  room('north_stair', 1, 'public_corridor', 'North stair hall', rect(-PX, B, PX, Z));
  join('upper_hall', 'circuit_court', [[-H, -8.6], [-H, -6.8]], 'doorway', 3.0);
  join('upper_hall', 'judges_chamber', [[-H, 12.4], [-H, 13.6]]);
  join('judges_chamber', 'circuit_court', [[-4.6, C.z1], [-3.4, C.z1]]);   // beside the bench's dais
  join('jury_south', 'circuit_court', [[-12.6, C.z0], [-11.4, C.z0]]);
  join('jury_north', 'circuit_court', [[-12.6, C.z1], [-11.4, C.z1]]);    // beside the jury box
  join('superintendent', 'upper_hall', [[-H, -13.6], [-H, -12.4]]);
  join('superintendent', 'jury_south', [[-8.5, -13.6], [-8.5, -12.4]]);
  join('upper_hall', 'grand_jury', [[-1.8, -B], [-0.6, -B]]);
  join('public_works', 'works_front', [[4, -B], [5.2, -B]]);
  join('upper_hall', 'public_works', [[H, -9.6], [H, -8.2]]);
  join('public_works', 'engineer', [[9.6, -W], [10.8, -W]]);
  join('upper_hall', 'schools', [[W, 4.2], [W, 5.4]]);   // clear of the stair's well
  join('upper_hall', 'education', [[H, 9.6], [H, 10.8]]);
  join('upper_hall', 'north_stair', [[-H, B], [H, B]], 'archway', 4.6);

  // the third story (1858): the Law Institute and a Superior Court chamber in the county's
  // half, the Corporation Counsel and the Board of Health in the city's (1870)
  const hall3 = [[-H, -B], [H, -B], [H, -H], [X, -H], [X, H], [H, H], [H, B], [-H, B]].map((p) => p.map(r3));
  room('third_hall', 2, 'public_corridor', 'Third-story hall', hall3, { sources: [TRIB_1870] });
  room('law_institute', 2, 'office', 'Law Institute', rect(-X, -B, -H, C.z0), { sources: [TRIB_1870] });
  room('chancery', 2, 'public_office', 'Superior Court chancery chamber', rect(-X, C.z1, -H, B), { sources: [TRIB_1870] });
  room('counsel', 2, 'public_office', 'Corporation Counsel', rect(H, -B, X, -H), { sources: [TRIB_1870] });
  room('health', 2, 'public_office', 'Board of Health', rect(H, H, X, B), { sources: [TRIB_1870] });
  room('recorders_jury', 2, 'jury_room', "Recorder's Court jury room", rect(1.42, F, PX, -B), { sources: [TRIB_1870] });
  room('court_clerk', 2, 'office', "Superior Court clerk's room", rect(-PX, F, 1.42, -B), { sources: [TRIB_1870] });
  room('north_landing', 2, 'public_corridor', 'North landing', rect(-PX, B, PX, Z));
  join('third_hall', 'law_institute', [[-H, -13.6], [-H, -12.4]]);
  join('third_hall', 'chancery', [[-H, 12.4], [-H, 13.6]]);
  join('third_hall', 'counsel', [[H, -9.6], [H, -8.2]]);
  join('third_hall', 'health', [[H, 8.2], [H, 9.6]]);
  join('counsel', 'recorders_jury', [[4, -B], [5.2, -B]]);
  join('third_hall', 'court_clerk', [[-1.8, -B], [-0.6, -B]]);
  join('third_hall', 'north_landing', [[-H, B], [H, B]], 'archway', 4.6);

  // "two easy flights of stairs" from the main hall to the second story (1853) are drawn as one
  // broad flight on the city's side; the flight to the third story climbs in the north portico
  const st = (sid, from, to, polygon, width_m, rise, sources = [TRIB_1853]) => {
    // easy risers where the outline allows; a steeper flight where the run would overshoot it
    const tread_m = 0.28, [x0, z0, x1, z1] = bounds(polygon), long = Math.max(x1 - x0, z1 - z0);
    const risers = Math.max(Math.ceil(rise / 0.22), Math.min(Math.round(rise / 0.17), Math.floor(long / tread_m) + 1));
    P.stairs.push({ id: sid, from: { level: P.rooms.find((r) => r.id === from).level, room: from },
      to: { level: P.rooms.find((r) => r.id === to).level, room: to }, polygon, width_m, risers, tread_m, ...REC, sources });
  };
  st('main_stair', 'main_hall', 'upper_hall', rect(2.6, -5.6, 5.6, 3.4), 3.0, levels[1].floor_m - levels[0].floor_m);
  st('north_stair', 'north_stair', 'north_landing', rect(-5.1, B + 1.6, 5.1, B + 3.6), 2.0, levels[2].floor_m - levels[1].floor_m, []);

  // The court's own fittings. None is described for this room; the Tribune of 1870 gives the
  // Recorder's Court fitted in the same building "besides the raised platform for the Judge,
  // enclosure for the Clerk, jurors, attorneys, witnesses, etc., seats for eighty-four
  // spectators", and the Circuit Court is given those here: the judge's bench on its dais at the
  // north end before his chamber's door, the clerk's enclosure below it, the witness stand, the
  // jury box on the east wall by its jury room's door, counsel's tables inside the bar and the
  // spectators' benches behind it. civic-decor.mjs draws the dais, bench, enclosures and the bar
  // rail; the plan holds their floor with low blockers (as St. Michael's pulpit) and raises the
  // chairs that stand on them. Positions, sizes and the walnut are reconstructed.
  const cx = (C.x0 + C.x1) / 2, K = courtFittings([C.x0, C.z0, C.x1, C.z1]), F8 = levels[1].floor_m;
  // (a footprint's width runs across its facing: facing 90, along x)
  const block = (sid, b, tags) => seat(sid, 'circuit_court', 1, 'stair_rail', [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2], 90,
    [b.x1 - b.x0, b.z1 - b.z0], 0.02, tags, [TRIB_1870]);
  const raised = (sid, piece, at, facing, fp, h, y, tags) => {
    seat(sid, 'circuit_court', 1, piece, at, facing, fp, h, tags, [TRIB_1870]);
    Object.assign(P.seats.at(-1), { floor_m: r3(F8 + y), blocks: false });
  };
  block('bench_dais', { x0: K.dais.x0, x1: K.step.x1, z0: K.dais.z0, z1: K.dais.z1 }, ['bench', 'dais']);
  raised('judge_chair', 'office_chair', [cx, r3(K.dais.z1 - 0.95)], 270, [0.6, 0.6], 1.2, K.dais.h, ['chair']);
  block('clerk_enclosure', K.clerk, ['enclosure', 'clerk']);
  raised('clerk_desk', 'desk', [cx, r3((K.clerk.z0 + K.clerk.z1) / 2 + 0.15)], 270, [2.2, 0.7], 0.95, 0, ['desk']);
  block('witness_stand', K.witness, ['enclosure', 'witness']);
  raised('witness', 'office_chair', [r3((K.witness.x0 + K.witness.x1) / 2), r3((K.witness.z0 + K.witness.z1) / 2 + 0.15)], 180, [0.6, 0.6], 1.0, K.witness.h, ['chair']);
  block('jury_box', K.jury, ['enclosure', 'jury']);
  for (let row = 0; row < 2; row++) for (let k = 0; k < 6; k++) {
    raised(`juror_${row}_${k}`, 'office_chair', [r3(row ? (K.jury.x0 + K.jury.rear) / 2 : K.jury.rear + 0.5), r3(K.jury.z0 + 0.5 + k * 0.85)], 0,
      [0.6, 0.6], 1.0, row ? K.jury.step : 0, ['chair', 'jury']);
  }
  for (const [k, [a, b]] of [[0, [C.x0, K.bar.gate[0]]], [1, [K.bar.gate[1], C.x1]]]) {
    block(`bar_rail_${k}`, { x0: a, x1: b, z0: K.bar.z - 0.14, z1: K.bar.z + 0.14 }, ['bar', 'rail']);
  }
  for (const [i, x] of [[0, cx - 2.0], [1, cx + 2.0]]) {
    seat(`counsel_table_${i}`, 'circuit_court', 1, 'long_table', [x, 3.6], 90, [2.4, 0.9], 0.76, ['table']);
    for (const dx of [-0.7, 0.7]) seat(`counsel_chair_${i}_${dx > 0 ? 1 : 0}`, 'circuit_court', 1, 'office_chair', [x + dx, 2.7], 90, [0.55, 0.55], 1.0, ['chair']);
  }
  for (let row = 0; row < 6; row++) for (const [side, x] of [[0, C.x0 + 3.05], [1, C.x1 - 3.3]]) {
    seat(`spectators_${row}_${side}`, 'circuit_court', 1, 'walnut_pew', [x, -9.9 + row * 1.0], 90, [4.4, 0.5], 0.88, ['bench', 'seating'], [TRIB_1870]);
  }
  // each jury room's table with its chairs down both sides and one at each end (12 a petit jury,
  // 23 the grand jury); the tables' size and the chairs are reconstructed
  for (const [rid, level, n] of [['jury_south', 1, 12], ['jury_north', 1, 12], ['grand_jury', 1, 23], ['recorders_jury', 2, 12]]) {
    const [x0, z0, x1, z1] = bounds(P.rooms.find((r) => r.id === rid).polygon);
    const cxr = (x0 + x1) / 2, czr = (z0 + z1) / 2, alongX = x1 - x0 >= z1 - z0;
    const side = Math.ceil((n - 2) / 2), len = Math.min(side * 0.62 + 0.4, (alongX ? x1 - x0 : z1 - z0) - 2.4);
    const step = len / side;
    seat(`${rid}_table`, rid, level, 'long_table', [cxr, czr], alongX ? 0 : 90, [len, 1.0], 0.76, ['table', 'jury']);
    let k = 0;
    for (const sgn of [-1, 1]) for (let i = 0; i < side && k < n - 2; i++, k++) {
      const u = -len / 2 + step * (i + 0.5), w = sgn * 0.82;
      seat(`${rid}_chair_${k}`, rid, level, 'office_chair', alongX ? [cxr + u, czr + w] : [cxr + w, czr + u],
        alongX ? (sgn < 0 ? 0 : 180) : (sgn < 0 ? 90 : 270), [0.5, 0.5], 1.0, ['chair', 'jury']);
    }
    for (const sgn of [-1, 1]) seat(`${rid}_chair_end_${sgn > 0 ? 1 : 0}`, rid, level, 'office_chair',
      alongX ? [cxr + sgn * (len / 2 + 0.5), czr] : [cxr, czr + sgn * (len / 2 + 0.5)],
      alongX ? (sgn < 0 ? 90 : 270) : (sgn < 0 ? 0 : 180), [0.5, 0.5], 1.0, ['chair', 'jury']);
  }
  // a gas pendant to each quarter of the room and one under the dome's light
  for (const [x, z] of [[cx, 0], [cx - 3.5, -7.5], [cx + 3.5, -7.5], [cx - 3.5, 7.5], [cx + 3.5, 7.5]]) {
    P.lamps.push({ id: 'gas_' + (P.lamps.length + 1), room: 'circuit_court', kind: 'gas_pendant', fixed: true,
      at: [x, levels[1].floor_m + (x === cx && z === 0 ? 7.4 : 4.6), z].map(r3), tags: ['gas'], ...REC });
  }

  // the windows and doors of the house's and the porticos' faces (exterior storey 1 is the main floor)
  const map = (storey) => (storey >= 1 && storey <= 3 ? { level: storey - 1 } : null);
  openings(P, {
    blocks, toPlan, levels, map, name: 'Court House', sources: [CH_STEREO, CH_PLATE],
    faces: [[4, 'S'], [4, 'N'], [6, 'S'], [5, 'N']],
    base: () => 0,
    edgeAt: (face, a, c) => {
      const z = face === 'S' ? (Math.abs(a[1] - (-cv)) < 1e-3 ? F : -B) : (Math.abs(a[1] - cv) < 1e-3 ? Z : B);
      return [[a[0], z], [c[0], z]].map((p) => p.map(r3));
    },
  });
  // both porticos' flights; the door's sill sits on the flight's landing, a step under the floor
  const stoop = [...stoopOf(sc.steps.find((s) => s.block === 6), south.box, toPlan, F),
    ...(sc.steps.some((s) => s.block === 5) ? stoopOf(sc.steps.find((s) => s.block === 5), north.box, toPlan, Z) : [])];
  for (const p of P.portals) if (p.kind === 'street_door') p.sill_m = 0;

  const plan = {
    schema: SCHEMA, building: id, year: 1871, kit: 'landmark', library: library.id, label: 'Court House',
    note: "The 1853 house between the county (Clark Street) and city (LaSalle Street) wings, entered up the south portico's flight from Washington Street. The Tribune's 1853 description gives the Circuit Court room, its dome and jury rooms, and the halls; its 1870 account of the enlarged building gives which offices stood where. The basement, the wings and the cupola stair are not planned. Partitions, the stair's position, furniture and colours are reconstructed. See L-1871-court-chamber-interiors-4090.",
    grade: 'reconstructed', sources: [TRIB_1853, TRIB_1870, CH_STEREO, CH_PLATE, ANDREAS],
    footprint: { width_m: r3(2 * X), depth_m: r3(2 * Z), eave_m: r3(storeys.reduce((a, h) => a + h, 0)),
      parts: [
        { id: 'house', polygon: rect(-X, -B, X, B) },
        { id: 'south_portico', polygon: rect(-PX, F, PX, -B + 4) },
        { id: 'north_portico', polygon: rect(-PX, B - 4, PX, Z) },
      ] },
    walk_cell_m: 0.1, levels, rooms: drawOrder(P), portals: P.portals, stairs: P.stairs, lamps: P.lamps,
    slots: [], fittings: [], seats: P.seats, stoop,
  };
  return { id, front: 'S', wall_m: WALL_M, box: BOX, plan };
}

// --- the Chamber of Commerce -----------------------------------------------------------------

export function chamberOfCommerce({ sidecarOf, library, WALL_M, SCHEMA }) {
  const id = 'chamber_of_commerce_1871';
  const sc = sidecarOf(id).phases[0].form.composition.value;
  const blocks = sc.blocks;
  const [main, bay] = blocks;
  const BOX = [main.box[0], main.box[1], main.box[2], bay.box[3]];
  const cu = (BOX[0] + BOX[2]) / 2, cv = (BOX[1] + BOX[3]) / 2;
  // Fronting Washington Street (N): x east toward Exchange Place, z south into the building.
  const toPlan = (u, v) => [r3(u - cu), r3(cv - v)];
  const X = r3((BOX[2] - BOX[0]) / 2 - WALL_M), Z = r3((BOX[3] - BOX[1]) / 2 - WALL_M), F = -Z;
  const FB = r3(cv - main.box[3] + WALL_M);                       // the main front's wall
  const BX = r3((bay.box[2] - bay.box[0]) / 2 - WALL_M);           // the centre bay's side walls
  const st = main.storeys;                                         // 2.6 basement, 6.5, 15.0
  // the hall's storey is two levels: the offices across the south end and the gallery over them
  const levels = [
    { index: 0, floor_m: st[0], height_m: st[1] },
    { index: 1, floor_m: r3(st[0] + st[1]), height_m: 6.0 },
    { index: 2, floor_m: r3(st[0] + st[1] + 6.0), height_m: r3(st[2] - 6.0) },
  ];
  const P = planner(levels);
  const { room, join, seat } = P;
  const C = 2.44;                                      // the corridor, sixteen feet wide
  const NORTH = r3(F + 12), SOUTH = r3(Z - 35 * 0.3048); // the north stairs' end; the south offices, 35 feet
  const SH = 8;                                        // the south stair hall's half width

  // The street doors stand at the foot of the frontispiece, on the head of the exterior's flight:
  // the vestibule is sunk to that landing and climbs its own steps to the lobby on the ground floor.
  const landing = sc.steps[0].n * (sc.steps[0].rise ?? 0.17);
  const SUNK = r3(st[0] - landing), RISERS = Math.ceil(SUNK / 0.18);
  room('vestibule', 0, 'public_corridor', 'Vestibule', rect(-BX, F, BX, F + 6),
    { sources: [ANDREAS, CARBUTT], sunk_m: SUNK, ceiling: { form: 'flat', height_m: 7.6 },
      steps: { polygon: rect(-1.8, F + 3.2, 1.8, F + 6), risers: RISERS, tread_m: r3(2.8 / RISERS), width_m: 3.6 } });
  room('lobby', 0, 'public_corridor', 'Entrance hall', rect(-BX, F + 6, BX, NORTH), { sources: [ANDREAS] });
  room('stair_w', 0, 'public_corridor', 'North stairway (LaSalle side)', rect(-X, FB, -BX, NORTH), { sources: [ANDREAS] });
  room('stair_e', 0, 'public_corridor', 'North stairway (Exchange Place side)', rect(BX, FB, X, NORTH), { sources: [ANDREAS] });
  room('corridor', 0, 'public_corridor', 'Main corridor', rect(-C, NORTH, C, SOUTH), { sources: [ANDREAS] });
  room('south_hall', 0, 'public_corridor', 'South stair hall', rect(-SH, SOUTH, SH, Z), { sources: [ANDREAS] });
  join('vestibule', 'lobby', [[-1.8, F + 6], [1.8, F + 6]], 'archway', 3.4);
  join('lobby', 'stair_w', [[-BX, F + 8], [-BX, F + 10]], 'archway', 3.4);
  join('lobby', 'stair_e', [[BX, F + 8], [BX, F + 10]], 'archway', 3.4);
  join('lobby', 'corridor', [[-C, NORTH], [C, NORTH]], 'archway', 3.6);
  join('corridor', 'south_hall', [[-C, SOUTH], [C, SOUTH]], 'archway', 3.6);
  // the business offices either side, partitioned between the windows; the names are the
  // tenants' kinds of business in Edwards (1871), not given rooms
  const cuts = [NORTH, -10, 0.3, 10.6, SOUTH];
  const labels = ['Bank', "Commission merchant's office", 'Insurance office', "Broker's office"];
  for (const side of [-1, 1]) {
    for (let k = 0; k + 1 < cuts.length; k++) {
      const rid = `office_${side < 0 ? 'w' : 'e'}${k + 1}`;
      const [x0, x1] = side < 0 ? [-X, -C] : [C, X];
      room(rid, 0, 'public_office', labels[(k + (side > 0 ? 2 : 0)) % labels.length], rect(x0, cuts[k], x1, cuts[k + 1]), { sources: [ANDREAS] });
      const z = r3((cuts[k] + cuts[k + 1]) / 2);
      join('corridor', rid, [[side * C, z - 0.7], [side * C, z + 0.7]]);
    }
    const rid = `office_${side < 0 ? 'w' : 'e'}5`;
    room(rid, 0, 'office', 'Office', side < 0 ? rect(-X, SOUTH, -SH, Z) : rect(SH, SOUTH, X, Z), { sources: [ANDREAS] });
    join('south_hall', rid, [[side * SH, SOUTH + 2], [side * SH, SOUTH + 3.4]]);
  }

  // the Board of Trade's hall, 143 feet from Washington Street to the offices across the south
  // end, through both levels of the second story; the offices, and the gallery over them
  const hallTop = r3(levels[1].height_m + levels[2].height_m - 0.3);
  room('exchange', 1, 'exchange_hall', 'Exchange hall of the Board of Trade', rect(-X, FB, X, SOUTH),
    { sources: [ANDREAS, CARBUTT], grade: 'inferred', spans_levels: 1, lampsEvery: 0, ceiling: { form: 'flat', height_m: hallTop },
      note: "Andreas gives 143 by 87 feet and 45 feet to the ceiling; the building's 93-foot front leaves 86 feet inside the walls, and the exterior's storey 45 feet over its floor." });
  room('south_landing', 1, 'public_corridor', 'South landing', rect(-SH, SOUTH, SH, Z), { sources: [ANDREAS] });
  room('secretary', 1, 'public_office', "Secretary's office", rect(-X, SOUTH, -SH, Z), { sources: [ANDREAS] });
  room('inspector', 1, 'public_office', "Grain inspector's office", rect(SH, SOUTH, X, Z), { sources: [ANDREAS] });
  room('gallery', 2, 'exchange_gallery', 'Gallery', rect(-X, SOUTH, X, Z), { sources: [ANDREAS], grade: 'inferred' });
  join('exchange', 'south_landing', [[-3, SOUTH], [3, SOUTH]], 'archway', 4.2);
  join('south_landing', 'secretary', [[-SH, SOUTH + 5], [-SH, SOUTH + 6.4]]);
  join('south_landing', 'inspector', [[SH, SOUTH + 5], [SH, SOUTH + 6.4]]);
  join('exchange', 'secretary', [[-11, SOUTH], [-9.8, SOUTH]]);
  P.portals.push({ id: 'p' + (P.portals.length + 1), kind: 'void', rooms: ['gallery', 'exchange'], edge: [[-X + 0.4, SOUTH], [X - 0.4, SOUTH]].map((p) => p.map(r3)),
    sill_m: 1.0, head_m: r3(levels[2].height_m - 0.6), state: 'fixed', grade: 'inferred', sources: [ANDREAS] });

  // Andreas gives the stairways as iron: their cast risers, strings, newels and balusters are
  // drawn dark, the treads worn paler where they are walked (tints reconstructed), under the kit's
  // wooden handrail
  const IRON_STAIR = { cls: 'lime_plaster', riser: [62, 60, 58], tread: [96, 92, 86], lip: [128, 122, 112], string: [54, 52, 50], baluster: [44, 42, 40] };
  const flight = (sid, from, to, polygon, width_m, rise) => {
    const risers = Math.round(rise / 0.171), tread_m = 0.28;
    P.stairs.push({ id: sid, from: { level: P.rooms.find((r) => r.id === from).level, room: from },
      to: { level: P.rooms.find((r) => r.id === to).level, room: to }, polygon, width_m, risers, tread_m, ...REC, sources: [ANDREAS],
      finish: IRON_STAIR });
  };
  // two iron stairways, five feet wide, at the north end; one seven feet wide at the south
  const run = (rise) => r3((Math.round(rise / 0.171) - 1) * 0.28 + 0.2);
  const up0 = run(levels[1].floor_m - levels[0].floor_m), up1 = run(levels[2].floor_m - levels[1].floor_m);
  flight('north_stair_w', 'stair_w', 'exchange', rect(-X + 0.3, FB + 0.4, -X + 1.82, FB + 0.4 + up0), 1.52, levels[1].floor_m - levels[0].floor_m);
  flight('north_stair_e', 'stair_e', 'exchange', rect(X - 1.82, FB + 0.4, X - 0.3, FB + 0.4 + up0), 1.52, levels[1].floor_m - levels[0].floor_m);
  flight('south_stair', 'south_hall', 'south_landing', rect(-up0 / 2, Z - 2.43, up0 / 2, Z - 0.3), 2.13, levels[1].floor_m - levels[0].floor_m);
  flight('gallery_stair', 'south_landing', 'gallery', rect(-up1 / 2, SOUTH + 0.4, up1 / 2, SOUTH + 2.4), 2.0, levels[2].floor_m - levels[1].floor_m);

  // the president's desk at the middle of the north end on its dais (Andreas; civic-decor.mjs
  // draws the dais, the plan holds its floor), the sample tables down the floor, settees along the
  // walls (reconstructed), and the ten reflectors
  const dais = exchangeDais([-X, FB, X]), FL = levels[1].floor_m;
  seat('president_dais', 'exchange', 1, 'stair_rail', [0, r3((dais.z0 + dais.step.z1) / 2)], 90, [r3(dais.x1 - dais.x0), r3(dais.step.z1 - dais.z0)], 0.02, ['dais'], [ANDREAS]);
  seat('president', 'exchange', 1, 'master_desk', [0, r3(FB + 2.6)], 90, [3.2, 1.0], 1.1, ['desk'], [ANDREAS]);
  Object.assign(P.seats.at(-1), { floor_m: r3(FL + dais.h), blocks: false });
  for (const [k, dx] of [-1.1, 0, 1.1].entries()) {
    seat(`officer_${k}`, 'exchange', 1, 'office_chair', [dx, r3(FB + 1.6)], 90, [0.6, 0.6], 1.1, ['chair']);
    Object.assign(P.seats.at(-1), { floor_m: r3(FL + dais.h), blocks: false });
  }
  let t = 0;
  for (let z = FB + 9; z < SOUTH - 4; z += 4.6) for (const x of [-9.4, -5, 5, 9.4]) {
    seat(`sample_table_${++t}`, 'exchange', 1, 'long_table', [x, z], 0, [2.6, 1.0], 0.86, ['table', 'samples']);
  }
  for (const side of [-1, 1]) for (let z = FB + 8; z < SOUTH - 3; z += 6.8) {
    seat(`settee_${side > 0 ? 'e' : 'w'}${r3(z)}`, 'exchange', 1, 'settee', [side * (X - 0.45), z + 1.2], side > 0 ? 180 : 0, [2.0, 0.6], 0.95, ['settee']);
  }
  for (let i = 0; i < 10; i++) {
    const x = (i % 2 ? 1 : -1) * 6.5, z = FB + 6 + Math.floor(i / 2) * ((SOUTH - FB - 12) / 4);
    P.lamps.push({ id: 'gas_' + (P.lamps.length + 1), room: 'exchange', kind: 'gas_pendant', fixed: true,
      at: [x, levels[1].floor_m + 9.5, z].map(r3), tags: ['gas', 'reflector'], grade: 'inferred', sources: [ANDREAS] });
  }

  // the windows: the ground floor's arched pairs and rounds, the hall's tall rounds; where the
  // hall's storey crosses the offices and gallery, its windows open to both
  const H1 = levels[1].height_m;
  const map = (storey, bi) => (bi === 1 ? (storey === 0 ? { level: 0 } : null)
    : storey === 1 ? { level: 0 } : storey === 2 ? [{ level: 1, cut: H1 - 0.35 }, { level: 2 }] : null);
  openings(P, {
    blocks, toPlan, levels, map, name: 'Chamber of Commerce', sources: [CARBUTT, ANDREAS],
    faces: [[0, 'N'], [0, 'W'], [0, 'E'], [1, 'N']],
    base: (level, o) => (o.kind.startsWith('door') ? -SUNK : 0),
    skip: (bi, face, storey) => bi === 1 && storey !== 0,
    edgeAt: (face, a, c) => {
      if (face === 'N') {
        const z = Math.abs(a[1] - (cv - bay.box[3])) < Math.abs(a[1] - (cv - main.box[3])) ? F : FB;
        return [[a[0], z], [c[0], z]].map((p) => p.map(r3));
      }
      const x = face === 'W' ? -X : X;
      return [[x, a[1]], [x, c[1]]].map((p) => p.map(r3));
    },
  });
  // openings() measures from the level's floor; the doors stand on the vestibule's sunk floor
  for (const p of P.portals) if (p.kind === 'street_door') { p.sill_m = 0; }
  const stoop = stoopOf(sc.steps[0], bay.box, toPlan, F);

  const plan = {
    schema: SCHEMA, building: id, year: 1871, kit: 'landmark', library: library.id, label: 'Chamber of Commerce',
    note: "Entered by the Washington Street doors. Andreas (vol. 2, p. 358) gives the corridor, the stairways, the Board of Trade's hall with its dais, gallery and frescoes, and the offices across the south end. Partitions of the ground-floor offices, the vestibule's steps, the sample tables, settees and colours are reconstructed. See L-1871-court-chamber-interiors-4090.",
    grade: 'reconstructed', sources: [ANDREAS, CARBUTT],
    footprint: { width_m: r3(2 * X), depth_m: r3(2 * Z), eave_m: r3(st.reduce((a, h) => a + h, 0)),
      parts: [
        { id: 'main', polygon: rect(-X, FB, X, Z) },
        { id: 'centre_bay', polygon: rect(-BX, F, BX, F + 6), levels: [0] },
      ] },
    walk_cell_m: 0.1, levels, rooms: drawOrder(P), portals: P.portals, stairs: P.stairs, lamps: P.lamps,
    slots: [], fittings: [], seats: P.seats, stoop,
  };
  return { id, front: 'N', wall_m: WALL_M, box: BOX, plan };
}
