/**
 * T-3690 (the owner, 2026-11-19: "1871 people, horses and wagons on every street"): the 1871
 * city's carded people put on its own streets.
 *
 * data/humans/inside_1871.json (tools/town_people_1871.py) gives each household a place in the
 * city (`near`, [local_e, local_n]) and nothing finer, because the city it stands in is the
 * anonymous context city (data/context/1871.json, L-1871-city-baseline), regenerated as the
 * street and building work on it goes on. So the door and the places outside it are found here,
 * once at load, on the context city as it is today: the plank walk nearest the household's place,
 * the building face behind that walk (or the walk's house side where no building is near), a door
 * on that face, and for each person a place before the door (`front`), a few steps along it
 * (`front_end`), and a stretch of the walk to stroll (`stroll`, `stroll_end`). Everyone stands on
 * a walk and walks along one; nobody is put in a carriageway or inside a building.
 *
 * placeTown1871(inside, city) fills each entry's `points` and `door` in place and returns the
 * doors file human-days.js reads ({ structures: [{ structure, name, doors: [...] }] }) and a
 * census ({ households, placed, dropped }). A household with no walk within FIND_M of its place
 * is dropped (and counted), never put at a guess.
 *
 * T-3553 (the owner, 2026-11-30, State Street on a July afternoon: "not many people"): those who
 * go down town on a working day have a place of business there (`work`, one of the file's
 * `workplaces`), whose door is found the same way on its business street's walk; before it
 * (`work`) and a stretch of that walk (`work_end`) are where their working day stands and walks
 * them. A place with no walk near it is let go and its people keep their day at home.
 */

const CELL_M = 64;
const FIND_M = 260;
const DOOR_SEARCH_M = 9;

function hashUnit(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 100000) / 100000;
}

const bearing = (de, dn) => ((Math.atan2(de, dn) * 180 / Math.PI) + 360) % 360;
const r2 = (v) => Math.round(v * 100) / 100;

/** The context city's walks (kind 'walk') indexed by cell, for the nearest-walk search. */
export function walkIndex(surfaces = []) {
  const cells = new Map();
  const rows = [];
  for (const s of surfaces) {
    if (s?.kind !== 'walk' || !Array.isArray(s.a) || !Array.isArray(s.b) || !(s.width_m > 0)) continue;
    const de = s.b[0] - s.a[0], dn = s.b[1] - s.a[1], length = Math.hypot(de, dn);
    if (!(length > 2)) continue;
    const row = { id: s.id, a: s.a, ue: de / length, un: dn / length, length, half: s.width_m / 2, y: s.y };
    rows.push(row);
    const seen = new Set();
    for (let t = 0; t <= length + CELL_M / 2; t += CELL_M / 2) {
      const q = Math.min(t, length);
      const key = `${Math.floor((s.a[0] + row.ue * q) / CELL_M)},${Math.floor((s.a[1] + row.un * q) / CELL_M)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(row);
    }
  }
  return {
    rows,
    /** The nearest walk's foot point to (e, n) within `within` m: { row, along, d } or null. */
    nearest(e, n, within = FIND_M) {
      let best = null;
      const reach = Math.ceil(within / CELL_M);
      const ci = Math.floor(e / CELL_M), cj = Math.floor(n / CELL_M);
      for (let i = ci - reach; i <= ci + reach; i += 1) {
        for (let j = cj - reach; j <= cj + reach; j += 1) {
          for (const r of cells.get(`${i},${j}`) ?? []) {
            const de = e - r.a[0], dn = n - r.a[1];
            const along = Math.min(r.length, Math.max(0, de * r.ue + dn * r.un));
            const d = Math.hypot(e - (r.a[0] + r.ue * along), n - (r.a[1] + r.un * along));
            if (d <= within && (!best || d < best.d)) best = { row: r, along, d };
          }
        }
      }
      return best;
    },
  };
}

/**
 * Which side of a walk its houses stand on (+1 its left, -1 its right), and how far from its
 * middle the nearest building face is there: { side, face } (face null where no building is
 * within DOOR_SEARCH_M of the walk's edge). The house side is the side a building is found on,
 * else the side that is not a carriageway (the city's floor there is lower than the walk's).
 */
function houseSide(city, row, e, n) {
  const ne = -row.un, nn = row.ue;   // the walk's left
  let pick = null;
  for (const side of [1, -1]) {
    for (let t = row.half + .3; t <= row.half + DOOR_SEARCH_M; t += .5) {
      if (city.containsBuilding?.(e + side * ne * t, n + side * nn * t, 0)) {
        if (!pick || t < pick.face) pick = { side, face: t };
        break;
      }
    }
  }
  if (pick) return pick;
  for (const side of [1, -1]) {
    const y = city.floorHeight?.(e + side * ne * (row.half + 1.2), n + side * nn * (row.half + 1.2));
    if (Number.isFinite(y) && Number.isFinite(row.y) && y < row.y - .04) return { side: -side, face: null };
  }
  return { side: 1, face: null };
}

/** A door for a building of the context city near (e, n): on the face behind the nearest walk,
 *  kept off the walk's ends. { row, along, side, ne, nn, outward, door, face } or null. */
function doorNear(city, index, near, id) {
  const hit = Array.isArray(near) ? index.nearest(near[0], near[1]) : null;
  if (!hit) return null;
  const { row } = hit;
  // Keep the door off a walk's very ends (a corner), where the walk meets the cross street.
  const along = Math.min(row.length - 6, Math.max(6, hit.along));
  const e = row.a[0] + row.ue * along, n = row.a[1] + row.un * along;
  const { side, face } = houseSide(city, row, e, n);
  const ne = -row.un * side, nn = row.ue * side;   // toward the houses
  const leafT = face != null ? Math.max(row.half - .2, face - .35) : row.half - .15;
  const leaf = { local_e: r2(e + ne * leafT), local_n: r2(n + nn * leafT) };
  const step = { local_e: r2(e + ne * (leafT - .7)), local_n: r2(n + nn * (leafT - .7)) };
  const outward = r2(bearing(-ne, -nn));
  return { row, along, side, ne, nn, outward, face, id, door: { id, leaf, step, outward_deg: outward, width_m: 1 } };
}

/** Places on a door's walk for one person: before the door, a few steps along, and a stretch to walk. */
function pointsAt(h, key) {
  const { row, along, ne, nn, outward } = h;
  const u = (k) => hashUnit(`${key}:${k}`);
  const at = (t, across) => {
    const q = Math.min(row.length - .5, Math.max(.5, t));
    return [r2(row.a[0] + row.ue * q + ne * across), r2(row.a[1] + row.un * q + nn * across)];
  };
  const width = row.half * 2;
  // Before the door: within a few steps of it, on the house half of the walk.
  const f = along + (u('f') - .5) * 5;
  const front = [...at(f, row.half * (.15 + .5 * u('fx'))), outward];
  const dir = u('fd') < .5 ? -1 : 1;
  const frontEnd = at(f + dir * (6 + 12 * u('fe')), row.half * (.1 + .5 * u('fy')));
  // A stretch of the walk to stroll, on either half of it, either way.
  const sAt = along + (u('s') - .5) * 40;
  const sDir = (sAt + 60 > row.length) ? -1 : (sAt - 60 < 0) ? 1 : (u('sd') < .5 ? -1 : 1);
  const sx = (u('sx') - .5) * Math.max(.2, width - .9);
  const stroll = [...at(sAt, sx), r2(bearing(row.ue * sDir, row.un * sDir))];
  const strollEnd = at(sAt + sDir * (35 + 70 * u('se')), sx + (u('sy') - .5) * .4);
  return { front, front_end: frontEnd, stroll, stroll_end: strollEnd };
}

/**
 * T-4023 (the owner, 2026-12-06: "people acting and doing tasks and actions as they existed in 1871"):
 * the places of a trade on its workplace's walk, besides `work` before the door. `work_in` before the
 * door turned to the building (a mason at the wall going up, its courses between him and the face);
 * `work_pile` a few steps along at the curb side (the dray's tail, the pile of goods or bricks), shared
 * by everyone at that door so a haul goes between the same two piles; `work_corner` near the walk's end
 * at the cross street (a newsboy's corner, a policeman's stand); `beat_end` the walk's far end (a beat).
 * All on the walk: nobody is put in a carriageway or inside a building.
 */
function workPoints(h, key) {
  const { row, along, ne, nn, outward } = h;
  const u = (k) => hashUnit(`${key}:${k}`);
  const shared = (k) => hashUnit(`${h.id}:${k}`);
  const at = (t, across) => {
    const q = Math.min(row.length - .5, Math.max(.5, t));
    return [r2(row.a[0] + row.ue * q + ne * across), r2(row.a[1] + row.un * q + nn * across)];
  };
  const dir = shared('pd') < .5 ? -1 : 1;
  const side = (along + dir * 7 > row.length - 1 || along + dir * 7 < 1) ? -dir : dir;
  const along2 = (t) => bearing(row.ue * t, row.un * t);
  const inward = r2((outward + 180) % 360);
  const pile = at(along + side * (4.5 + 2.5 * shared('pl')), -row.half * .45);
  const inAt = at(along + (u('i') - .5) * 3, -row.half * .2);
  const endNear = along < row.length / 2 ? 3 : row.length - 3;
  const corner = at(endNear + (endNear < 4 ? 1 : -1) * 2 * u('c'), row.half * (u('cx') - .5) * .8);
  const far = along < row.length / 2 ? row.length - 2 : 2;
  return {
    work_in: [...inAt, inward],
    work_pile: [...pile, r2(along2(-side))],
    work_corner: [...corner, r2(along2(endNear < 4 ? 1 : -1))],
    beat_end: at(far, row.half * (u('bx') - .5) * .5),
  };
}

/**
 * T-3553 (Kevin, 2026-12-01, on the river front: "almost no people along the riverfront, not on
 * boats or tending boats"): a bridge tender's places on one of the city's swing bridges
 * (data/context/1871.json `bridges`, the deck's line from its `walk_decks` row): on the footway
 * beside the pivot's tower (`post`, looking along the river), a stretch of the footway toward a
 * bank (`post_end`), and the door of his house in the tower. Or null.
 */
export function bridgePlaces(city, id) {
  const row = (city?.doc?.bridges ?? []).find((b) => b.id === id);
  const deck = (city?.doc?.walk_decks ?? []).find((d) => d.id === id && Array.isArray(d.axis_endpoints));
  if (!row || !deck || !Array.isArray(row.center)) return null;
  const [a, b] = deck.axis_endpoints;
  const de = b[0] - a[0], dn = b[1] - a[1], len = Math.hypot(de, dn);
  if (!(len > 4)) return null;
  const ue = de / len, un = dn / len, pe = -un, pn = ue;   // along the deck, and across it (its left)
  const road = Number(row.roadway_m) || 12, width = Number(row.width_m) || road + 4;
  const foot = road / 2 + Math.max(.8, (width - road) / 4);
  const side = hashUnit(`${id}:side`) < .5 ? 1 : -1;
  const [ce, cn] = row.center;
  const at = (along, across) => [r2(ce + ue * along + pe * across * side), r2(cn + un * along + pn * across * side)];
  const look = r2(bearing(pe * side, pn * side));
  const dir = hashUnit(`${id}:dir`) < .5 ? 1 : -1;
  const leaf = at(0, road / 2 + .15), step = at(0, road / 2 + .85);
  return {
    post: [...at(1.6 * dir, foot), look], post_end: [...at(16 * dir, foot), r2(bearing(ue * dir, un * dir))],
    post_far: [...at(-14 * dir, foot), look],
    door: { id: `${id}:tender`, leaf: { local_e: leaf[0], local_n: leaf[1] }, step: { local_e: step[0], local_n: step[1] },
      outward_deg: look, width_m: .9 },
  };
}

/** A small seeded shift of a place (along its own heading's left), so a crew does not stand in one spot. */
function jitter(q, key, spread) {
  if (!q) return q;
  const u = hashUnit(key) - .5, b = (q[2] ?? 0) * Math.PI / 180;
  return [r2(q[0] + Math.cos(b) * u * spread), r2(q[1] - Math.sin(b) * u * spread), q[2]];
}

// ── children at marbles (T-3553; the owner, 2026-12-09: "There were 4 kids crouched together ... I
// think there is supposed to be some marble playing, but its kind of not natural looking") ─────────
/** The marbles ring's own numbers (human-tasks.js PLAY_RING: this module imports nothing). */
const RING = Object.freeze({ seat_m: 0.62, most: 5, apart_m: 0.66, edge_m: 0.35, gap_m: 2.4 });
/**
 * Each household's children at play (the `child` routine) kneel round one ring on the walk before
 * their door, a seat's distance from its middle and turned to it, rather than each before the door
 * alone and all turned one way down the walk; five at most to a ring, the next ring a little along.
 * Their play stays at the ring (`front_end` is dropped, so their span plays at `front`). `ringed(home)`:
 * whether that household's children kneel at their game (main.js passes human-tasks.js householdGame).
 */
function ringChildren(entries, homes, ringed = () => true) {
  const kids = new Map();
  for (const entry of entries) {
    if (entry?.routine !== 'child' || !entry.points || !homes.has(entry.home) || !ringed(entry.home)) continue;
    if (!kids.has(entry.home)) kids.set(entry.home, []);
    kids.get(entry.home).push(entry);
  }
  let rings = 0;
  for (const [home, list] of kids) {
    const h = homes.get(home);
    const { row, along, ne, nn } = h;
    list.sort((a, b) => String(a.person).localeCompare(String(b.person)));
    const groups = Math.ceil(list.length / RING.most);
    for (let g = 0; g < groups; g += 1) {
      const members = list.slice(g * RING.most, (g + 1) * RING.most);
      const n = members.length;
      const r = n < 2 ? RING.seat_m : Math.max(RING.seat_m, RING.apart_m / (2 * Math.sin(Math.PI / n)));
      const dir = hashUnit(`${home}:ringside`) < .5 ? -1 : 1;
      const t = Math.min(row.length - r - .5, Math.max(r + .5, along + dir * (1.6 + g * RING.gap_m) + (hashUnit(`${home}:ring${g}`) - .5) * 1.2));
      // On the house half of the walk, as far in as the ring keeps its players on the planks.
      const room = Math.max(0, row.half - RING.edge_m - r);
      const across = Math.min(room, row.half * .35);
      const ce = row.a[0] + row.ue * t + ne * across, cn = row.a[1] + row.un * t + nn * across;
      const turn = hashUnit(`${home}:ringturn${g}`) * 360;
      members.forEach((entry, i) => {
        const deg = turn + (360 / n) * i, a = deg * Math.PI / 180;
        entry.points.front = [r2(ce + Math.sin(a) * r), r2(cn + Math.cos(a) * r), r2((deg + 180) % 360)];
        delete entry.points.front_end;
        entry.play_ring = [r2(ce), r2(cn)];
      });
      rings += 1;
    }
  }
  return rings;
}

// ── what stands on the ground and nobody stands in (T-3553; the owner, 2026-12-09: "In 1871 scene I
// saw a person standing in a cart, they broke the whole cart and walked through it") ───────────────
/** The parked vehicles' bodies (vehicle-local metres: x across, z along its bearing, forward +):
 *  the farm-box wagon's bed and wheels (data/transport/driven/loops.json envelope_basis, the team and
 *  teamster taken off: it stands unhitched), a hack and its standing team (horse_offset_m 3.08). */
const BODY = Object.freeze({ farm_box_w01: [-0.95, -1.85, 0.95, 1.75], studebaker_brougham_1893: [-1.0, -1.95, 1.0, 4.45] });
const DEFAULT_BODY = Object.freeze([-1.0, -2.0, 1.0, 2.0]);
/** The 1871 river front's goods are drawn with this generator (river-front-1871.js `rnd`), so their
 *  sizes are read here as they are drawn there. */
function goodsRnd(seed) {
  let h = (Number(seed) >>> 0) || 1;
  return () => { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return h / 4294967296; };
}
/** A rectangle about (e, n): `fw` metres along `bearing` (degrees from north) and `sw` across it;
 *  or a polygon of [across, along] points in that frame. */
function footprint(e, n, bearing, local) {
  const b = bearing * Math.PI / 180, fe = Math.sin(b), fn = Math.cos(b), se = Math.cos(b), sn = -Math.sin(b);
  return local.map(([x, z]) => [r2(e + se * x + fe * z), r2(n + sn * x + fn * z)]);
}
const box = (w, l, pad = .1) => [[-w / 2 - pad, -l / 2 - pad], [w / 2 + pad, -l / 2 - pad], [w / 2 + pad, l / 2 + pad], [-w / 2 - pad, l / 2 + pad]];
/**
 * Everything standing on the 1871 ground that a person must not stand in or walk through: the parked
 * vehicles (data/transport/parked/placements.json rows: the dray stands, the depot wagons, the hacks)
 * and the river front's goods (data/context/1871/river_front_1871.json `props`: the drays standing in
 * the dock yards with their shafts down, the yards' freight, lumber and barrels, the freight on the
 * quays and the goods on South Water Street's walks), each as river-front-1871.js draws it.
 * -> [{ id, pts: [[e, n], ...] }].
 */
export function standingThings1871({ parked = [], props = null } = {}) {
  const out = [];
  for (const row of parked ?? []) {
    const at = row?.at_local_enu_m;
    if (!Array.isArray(at) || !Number.isFinite(at[0]) || !Number.isFinite(row.bearing_deg)) continue;
    const [x0, z0, x1, z1] = BODY[row.model] ?? DEFAULT_BODY;
    out.push({ id: `parked:${row.id}`, pts: footprint(at[0], at[1], row.bearing_deg, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) });
  }
  const seedOf = (d) => d.seed ?? Math.floor(d.e * 131 + d.n * 17);
  for (const [i, d] of (props?.yard ?? []).entries()) {
    if (!Number.isFinite(d?.e) || !Number.isFinite(d?.n)) continue;
    const h = d.heading_deg ?? 0;
    if (d.kind === 'wagon') {
      // The dray lies along the yard piece's side (river-front-1871.js `dray(…, side, …)`): its bed and
      // wheels 1.8 m back and 1.75 m forward, its shafts down to 4.2 m.
      out.push({ id: `yard:${i}`, pts: footprint(d.e, d.n, h + 90, [[-0.95, -1.85], [0.95, -1.85], [0.95, 1.8], [0.55, 4.3], [-0.55, 4.3], [-0.95, 1.8]]) });
      continue;
    }
    // Lumber, barrels and freight are laid `w` along the piece's heading and `d` across it (a lumber
    // pile's cap overhangs it by an eighth of a metre).
    const cap = d.kind === 'lumber' ? .25 : 0;
    out.push({ id: `yard:${i}`, pts: footprint(d.e, d.n, h, box((d.d ?? 2) + cap, (d.w ?? 3) + cap)) });
  }
  // The freight on the quays and the goods on the walks: their sizes are the first two draws of their
  // seed, laid along the piece's side (`u`) and across it (`s`, its heading).
  for (const [list, key, W, D] of [[props?.freight, 'freight', [2.4, 2.2], [1.6, 1.4]], [props?.walk_goods, 'walk', [1.8, 1.2], [0.9, 0.5]]]) {
    for (const [i, d] of (list ?? []).entries()) {
      if (!Number.isFinite(d?.e) || !Number.isFinite(d?.n)) continue;
      const r = goodsRnd(seedOf(d));
      const along = W[0] + r() * W[1], across = D[0] + r() * D[1];
      out.push({ id: `${key}:${i}`, pts: footprint(d.e, d.n, (d.heading_deg ?? 0) + 90, box(across, along)) });
    }
  }
  return out;
}
/** Whether (e, n) is in polygon `pts`, or within `pad` of its edge. */
function inOrNear(pts, e, n, pad) {
  let inside = false, best = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [x1, y1] = pts[j], [x2, y2] = pts[i];
    if ((y1 > n) !== (y2 > n) && e < (x2 - x1) * (n - y1) / (y2 - y1) + x1) inside = !inside;
    const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy || 1e-12;
    const t = Math.max(0, Math.min(1, ((e - x1) * dx + (n - y1) * dy) / L2));
    best = Math.min(best, Math.hypot(e - (x1 + t * dx), n - (y1 + t * dy)));
  }
  return inside || best < pad;
}
/**
 * Look-ups over `things` (standingThings1871): `blocked(e, n)` (a body there would be in one), and
 * `outOf(q)`: for a place [e, n, heading?] in one, the nearest place a body's width clear of all of
 * them (out to 6 m, then left as it was), else null.
 */
export function thingIndex(things = [], { pad = .35, cellM = 16 } = {}) {
  const cells = new Map();
  for (const t of things) {
    let e0 = Infinity, n0 = Infinity, e1 = -Infinity, n1 = -Infinity;
    for (const [e, n] of t.pts) { e0 = Math.min(e0, e); n0 = Math.min(n0, n); e1 = Math.max(e1, e); n1 = Math.max(n1, n); }
    t.box = [e0 - pad, n0 - pad, e1 + pad, n1 + pad];
    for (let i = Math.floor(t.box[0] / cellM); i <= Math.floor(t.box[2] / cellM); i += 1) {
      for (let j = Math.floor(t.box[1] / cellM); j <= Math.floor(t.box[3] / cellM); j += 1) {
        const k = `${i},${j}`;
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(t);
      }
    }
  }
  const blocked = (e, n) => (cells.get(`${Math.floor(e / cellM)},${Math.floor(n / cellM)}`) ?? [])
    .some((t) => e >= t.box[0] && e <= t.box[2] && n >= t.box[1] && n <= t.box[3] && inOrNear(t.pts, e, n, pad));
  const outOf = (q) => {
    if (!Array.isArray(q) || !blocked(q[0], q[1])) return null;
    for (let r = .2; r <= 6 + 1e-9; r += .2) {
      for (let k = 0; k < 24; k += 1) {
        const a = k * Math.PI / 12, e = q[0] + Math.sin(a) * r, n = q[1] + Math.cos(a) * r;
        if (!blocked(e, n)) return [r2(e), r2(n), ...q.slice(2)];
      }
    }
    return null;
  };
  return { blocked, outOf };
}
/** The places a person stands at on the ground (not aboard a hull, not on a gangway), which are moved
 *  out of anything standing there. */
/** How near a place someone stands a standing thing must be to be kept out of (m). */
const NEAR_THING_M = 40;
const GROUND_PLACES = ['front', 'front_end', 'stroll', 'stroll_end', 'work', 'work_end', 'work_pile', 'work_in', 'work_corner', 'beat_end',
  'quay', 'pile', 'yard', 'post', 'post_end', 'post_far'];

export function placeTown1871(inside, city, river = null) {
  const census = { households: 0, placed: 0, dropped: 0, faces: 0, workplaces: 0, unplaced_work: 0, river: 0, river_unplaced: 0, yards: 0, yard_hands: 0, walks_to_work: 0 };
  const index = walkIndex(city?.doc?.walk_surfaces ?? []);
  const structures = [];
  const homes = new Map();
  if (!index.rows.length) return { doors: { structures }, census, dropped: new Set() };
  const dropped = new Set();
  const entries = [...(inside?.people ?? []), ...(inside?.care ?? [])];
  for (const entry of entries) {
    if (!entry?.home || homes.has(entry.home) || dropped.has(entry.home)) continue;
    census.households += 1;
    const h = doorNear(city, index, entry.near, `${entry.home}:front`);
    if (!h) { dropped.add(entry.home); census.dropped += 1; continue; }
    if (h.face != null) census.faces += 1;
    structures.push({ structure: entry.home, name: inside?.homes?.[entry.home] ?? null, doors: [h.door] });
    homes.set(entry.home, h);
    census.placed += 1;
  }
  // T-3553: the places of business down town that people go to on a working day, each with its
  // door on the business street's walk as a home's is found. One that finds no walk is let go:
  // its people keep their day at home (`where: 'work'` falls back to the home).
  const works = new Map();
  for (const entry of entries) {
    const wid = entry?.work;
    if (!wid || works.has(wid) || dropped.has(entry.home)) continue;
    const row = inside?.workplaces?.[wid];
    // T-3553: a hull at her quay or a swing bridge: her places aboard and on the quay, or the
    // bridge's, found on the fleet and the city as they stand (fleet-decks.js, bridgePlaces).
    if (row?.vessel || row?.bridge) {
      const places = row.vessel ? river?.vesselPlaces?.(row.vessel) ?? null : bridgePlaces(city, row.bridge);
      works.set(wid, places ? { river: places, id: places.door.id } : null);
      if (!places) { census.river_unplaced += 1; continue; }
      structures.push({ structure: wid, name: row.name ?? null, doors: [places.door] });
      census.workplaces += 1;
      continue;
    }
    // T-4023: a yard, a freight house, an elevator or a mill: its working ground's places and its
    // house's door, found from the landmark it is (tools/town_work_1871.py `yards`).
    if (row?.yard?.door && row.yard.spots?.length) {
      const y = row.yard, id = `${wid}:gate`;
      const door = { id, leaf: { local_e: y.door.leaf[0], local_n: y.door.leaf[1] },
        step: { local_e: y.door.step[0], local_n: y.door.step[1] }, outward_deg: y.door.outward_deg, width_m: 1.2 };
      works.set(wid, { yard: y, id });
      structures.push({ structure: wid, name: row.name ?? null, doors: [door] });
      census.workplaces += 1; census.yards += 1;
      continue;
    }
    const h = row ? doorNear(city, index, row.near, `${wid}:front`) : null;
    works.set(wid, h);
    if (!h) continue;
    structures.push({ structure: wid, name: row.name ?? null, doors: [h.door] });
    census.workplaces += 1;
  }
  for (const entry of entries) {
    const h = homes.get(entry.home);
    if (!h) continue;
    entry.points = pointsAt(h, entry.person);
    entry.door = h.id;
    if (!entry.work) continue;
    const w = works.get(entry.work);
    if (!w) {
      // T-3553: a river hand whose hull or bridge is not here keeps the plain working week at home.
      if (entry.river_routine) entry.routine = entry.river_routine;
      delete entry.work; census.unplaced_work += 1; continue;
    }
    if (w.river) {
      // Aboard, at the gangway, on the quay: every place the river's routines name, each a
      // little apart for each hand; a place the hull lacks (no gangway) is one aboard.
      const pl = w.river, key = entry.person;
      const name = (k) => pl[k] ?? pl.deck ?? pl.post;
      const spread = { deck: 2.4, deck_end: 2.4, bow: .8, rail: 2.2, roof: 2, roof_end: 2, gang: .5, quay: 2.2, pile: 2.6, yard: 3,
        post: .8, post_end: 2, post_far: 2 };
      for (const k of Object.keys(spread)) {
        const q = name(k);
        if (q) entry.points[k] = jitter(q, `${key}:${k}`, spread[k]);
      }
      entry.points.work = entry.points.deck ?? entry.points.post;
      entry.points.work_end = entry.points.deck_end ?? entry.points.post_end;
      entry.work_door = w.id;
      census.river += 1;
      continue;
    }
    if (w.yard) {
      // T-4023: one of the yard's places to work at, a little apart for each hand, and the pile
      // beside it that everyone working there shares (a haul goes between the two).
      const y = w.yard, n = y.spots.length, i = Math.floor(hashUnit(`${entry.person}:yard`) * n) % n;
      const pile = y.piles[i] ?? y.spots[(i + 1) % n];
      entry.points.work = jitter(y.spots[i], `${entry.person}:yw`, 0.9);
      entry.points.work_end = [pile[0], pile[1]];
      entry.points.work_pile = [...pile];
      entry.points.work_in = jitter(y.spots[(i + 1) % n], `${entry.person}:yi`, 0.9);
      entry.points.work_corner = [...y.spots[(i + 2) % n]];
      entry.points.beat_end = [pile[0], pile[1]];
      entry.work_door = w.id;
      census.yard_hands += 1;
      continue;
    }
    // Before the place of business, and the stretch of its street walked on errands.
    const p = pointsAt(w, `${entry.person}:work`);
    entry.points.work = p.front;
    entry.points.work_end = p.stroll_end;
    // T-4023: and the places of a trade on that walk (workPoints).
    Object.assign(entry.points, workPoints(w, `${entry.person}:work`));
    // T-4023: a dray at the kerb: the goods go between the door and the pile at its tail.
    const wrow = inside?.workplaces?.[entry.work];
    if (Array.isArray(wrow?.pile)) entry.points.work_pile = [...wrow.pile];
    // T-4023: and the way along the walks from home to here, where it is a short walk (`commute`,
    // tools/town_work_1871.py); human-days.js `dayOfTemplate` walks it at the hours the day says.
    if (Array.isArray(entry.commute)) { entry.walkTo = entry.commute; census.walks_to_work += 1; }
    entry.work_door = w.id;
  }
  // T-3553 (owner, 2026-12-09): a household's children kneel round one marbles ring before the door.
  // T-3553 (Kevin 2026-12-11): only the households whose children kneel at their game (`river.ringed`,
  // human-tasks.js householdGame); the others' children skip and spin tops at their own places.
  const rings = ringChildren(entries, homes, river?.ringed ?? undefined);
  // T-3553 (owner, 2026-12-09: a person "standing in a cart ... walked through it"): nobody's place is
  // in a standing vehicle or a pile of goods (the dock yards' drays stood where the river's hands
  // stack and truck the goods, and their places were found without them): each is moved out to the
  // nearest place clear of all of them. And the things themselves go with the doors as walls
  // (`walls`, main.js lodgeWalls), so the people layer keeps every body out of them, walking or
  // standing (human-spacing.js keepOut), and a day's way and place are asked clear of them.
  const things = standingThings1871({ parked: river?.parked ?? [], props: river?.goods ?? city?.riverProps ?? null });
  let moved = 0, walls = 0;
  if (things.length) {
    const index = thingIndex(things);
    for (const entry of entries) {
      for (const k of GROUND_PLACES) {
        const q = index.outOf(entry.points?.[k]);
        if (q) { entry.points[k] = q; moved += 1; }
      }
    }
    // Only those within NEAR_THING_M of somewhere someone stands or walks to go to the people layer,
    // which asks each of its figures about every one of them each frame (human-spacing.js keepOutOf).
    const near = new Set();
    for (const entry of entries) {
      for (const q of Object.values(entry.points ?? {})) {
        if (Array.isArray(q) && Number.isFinite(q[0])) near.add(`${Math.floor(q[0] / NEAR_THING_M)},${Math.floor(q[1] / NEAR_THING_M)}`);
      }
    }
    const kept = things.filter((t) => {
      const i = Math.floor(t.pts[0][0] / NEAR_THING_M), j = Math.floor(t.pts[0][1] / NEAR_THING_M);
      for (let a = -1; a <= 1; a += 1) for (let b = -1; b <= 1; b += 1) if (near.has(`${i + a},${j + b}`)) return true;
      return false;
    });
    if (kept.length) structures.push({ structure: 'standing_things_1871', name: null, doors: [], walls: kept.map((t) => t.pts) });
    walls = kept.length;
  }
  if (dropped.size && inside) {
    inside.people = (inside.people ?? []).filter((x) => !dropped.has(x.home));
    inside.care = (inside.care ?? []).filter((x) => !dropped.has(x.home));
  }
  return { doors: { format: 'chicago4d_doors_runtime_1871', structures }, census, dropped,
    standing: { things: things.length, walls, moved, rings } };
}

/**
 * The height of the context city's roadway ribbons (kind 'road') at (e, n), or null off them:
 * what the 1871 teams' wheels and hooves stand on. The walks are left out: where a walk's
 * ribbon crosses a carriageway at a corner it lies a few centimetres above the roadway, and a
 * team reads the roadway it is drawn on, not the crossing walk over it.
 */
export function roadHeightOf(surfaces = [], cellM = 64) {
  const cells = new Map();
  for (const s of surfaces) {
    if (s?.kind !== 'road' || !Array.isArray(s.a) || !Array.isArray(s.b) || !(s.width_m > 0) || !Number.isFinite(s.y)) continue;
    const de = s.b[0] - s.a[0], dn = s.b[1] - s.a[1], length = Math.hypot(de, dn);
    if (!(length > 0)) continue;
    const row = { a: s.a, ue: de / length, un: dn / length, length, half: s.width_m / 2, y: s.y };
    const pad = row.half;
    for (let i = Math.floor((Math.min(s.a[0], s.b[0]) - pad) / cellM); i <= Math.floor((Math.max(s.a[0], s.b[0]) + pad) / cellM); i += 1) {
      for (let j = Math.floor((Math.min(s.a[1], s.b[1]) - pad) / cellM); j <= Math.floor((Math.max(s.a[1], s.b[1]) + pad) / cellM); j += 1) {
        // Only the cells the ribbon passes near (a long diagonal ribbon's box is not filled).
        const ce = (i + .5) * cellM, cn = (j + .5) * cellM;
        const along = Math.min(length, Math.max(0, (ce - s.a[0]) * row.ue + (cn - s.a[1]) * row.un));
        if (Math.hypot(ce - (s.a[0] + row.ue * along), cn - (s.a[1] + row.un * along)) > cellM + pad) continue;
        const key = `${i},${j}`;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(row);
      }
    }
  }
  return (e, n) => {
    let y = null;
    for (const r of cells.get(`${Math.floor(e / cellM)},${Math.floor(n / cellM)}`) ?? []) {
      const de = e - r.a[0], dn = n - r.a[1];
      const along = de * r.ue + dn * r.un, across = -de * r.un + dn * r.ue;
      if (along < 0 || along > r.length || Math.abs(across) > r.half) continue;
      if (y === null || r.y > y) y = r.y;
    }
    return y;
  };
}
