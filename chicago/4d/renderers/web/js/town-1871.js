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
  if (dropped.size && inside) {
    inside.people = (inside.people ?? []).filter((x) => !dropped.has(x.home));
    inside.care = (inside.care ?? []).filter((x) => !dropped.has(x.home));
  }
  return { doors: { format: 'chicago4d_doors_runtime_1871', structures }, census, dropped };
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
