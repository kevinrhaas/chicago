#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// street_faces.mjs — T-4304 (people audit H18): fewer repeated faces within a street.
//
//   node tools/street_faces.mjs             measure every era, print the report (JSON lines)
//   node tools/street_faces.mjs --write     ...and write assets/humans/web/photo_faces/streets.json
//   node tools/street_faces.mjs --check     exit 1 if streets.json is not what this tool writes now,
//                                           or if any AVOIDABLE identical combination remains
//   --json FILE                             also write the full report (evidence) to FILE
//   --baseline                              measure as if streets.json did not exist (the seeded draws)
//
// WHAT IS MEASURED. Every drawn person of each era (the persons tables humans.js fetches), placed at
// every spot their own records stand them: a household's home mark and workplace (1871), a house's
// front and yard (1835), a door step and every outdoor `at` of the day (1812, 1904, instances), an
// instance's placement and duty posts. Two people are NEIGHBOURS when any of their spots lie within
// RADIUS_M (15 m) of each other — conservative: people who are never there at the same hour still
// count, so the true number of simultaneous repeats is at most what is printed. A person drawn only
// in motion (a driver on a loop) has no spot and is counted as unplaced.
//
// Each person's appearance is what renderers/web/js/human-variation.js personVariation gives them,
// read through the REAL module and the published runtime libraries, as four parts:
//   face      the photo face id (or the kit-library face, or `own:` a fitted likeness)
//   wardrobe  the body asset (the garment cut) and the record's dress (colours to 0.02, hat)
//   build     the seeded height (2 % bins) and weight, muscle and belly axes (0.15 bins)
//   gait      human-gait.js gaitProfile's speed and cadence (0.05 bins) and the skirt flag
// A FULL repeat is two neighbours equal in all four. The bins are this tool's reading of "a visitor
// could not tell them apart"; they are stated here so a later reading can change them in one place.
//
// ROUTES. Ten seeded walks per era (seededRandom(`h18-route:<era>:<i>`)): from a seeded person's
// first spot, step to the nearest unvisited spot 8–80 m ahead within 60° of the heading, until
// ROUTE_M of walk; everyone with a spot within ROUTE_SEEN_M of the walk is "seen". Each route
// reports the neighbour pairs among the people it sees.
//
// WHAT IS CHANGED. Only a generic resident's photo face (no portrait, fitted likeness, skin sheet,
// visitor choice or visitor person), only to another face among THEIR OWN candidates
// (photoFaceCandidates: same sex or the face they chose to wear, adult or child library, their
// reference pool, so no community is re-guessed), and only one no further from them in age and
// tone than their seeded face or one bell width (streetCompatible). A person keeps their seeded
// face unless a neighbour wears it; the replacement is a seeded draw among the least-repeated
// compatible faces. The result is stored (streets.json, keyed by person id) so it is the same on
// every load, level of detail and outfit; human-variation.js re-checks every stored face against
// the person's candidates at runtime, so a stale or edited file can never put an adult face on a
// child or cross a pool.
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import { createHash } from 'node:crypto';

const ROOT = new URL('../', import.meta.url);
const three = new URL('renderers/web/vendor/three-0.185.1/three.module.js', ROOT).href;
registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: three, shortCircuit: true } : next(s, c)) });
export const V = await import(new URL('renderers/web/js/human-variation.js', ROOT));
const { gaitProfile } = await import(new URL('renderers/web/js/human-gait.js', ROOT));

export const RADIUS_M = 15;
export const ROUTES_PER_ERA = 10, ROUTE_M = 400, ROUTE_SEEN_M = 25;
export const ERAS = ['1812', '1835', '1871', '1904'];
export const STREETS = 'assets/humans/web/photo_faces/streets.json';
const WEB = 'assets/humans/web/';
const PASSES = 8;

const readJSON = (rel) => JSON.parse(fs.readFileSync(new URL(rel, ROOT), 'utf8'));
const sha = (rel) => createHash('sha256').update(fs.readFileSync(new URL(rel, ROOT))).digest('hex');

/** The kit with the three runtime libraries the walk attaches, and (unless `streets` is false) the street table. */
export function loadKit({ streets = true, streetsJSON = null } = {}) {
  const header = readJSON(`${WEB}hm08_variation_kit.json`);
  const bytes = fs.readFileSync(new URL(`${WEB}${header.bin}`, ROOT));
  const kit = V.parseVariationKit(header, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  kit.base = 'https://example.org/data/humans/web/hm08_variation_kit.json';
  const at = (p) => new URL(p, kit.base);
  if (!V.attachPhotoLibrary(kit, readJSON(`${WEB}photo_faces/pilot/runtime.json`), at('photo_faces/pilot/runtime.json'))) throw new Error('pilot library refused');
  if (!V.attachChildPhotoLibrary(kit, readJSON(`${WEB}photo_faces/children/runtime.json`), at('photo_faces/children/runtime.json'))) throw new Error('children library refused');
  if (!V.attachPhotoPortraits(kit, readJSON(`${WEB}photo_faces/historical/runtime.json`), at('photo_faces/historical/runtime.json'))) throw new Error('portraits refused');
  const table = streetsJSON ?? (streets && fs.existsSync(new URL(STREETS, ROOT)) ? readJSON(STREETS) : null);
  if (streets && table) kit.streetsAttached = V.attachStreetFaces(kit, table);
  return kit;
}

/** Each era's persons, as that scene's humans.js variation() merges them ({...own, ...main}). */
export function loadPersons() {
  const main = readJSON(`${WEB}hm08_variation_persons.json`).persons;
  const out = {};
  for (const era of ERAS) {
    const ownPath = new URL(`${WEB}hm08_variation_persons_${era}.json`, ROOT);
    const own = fs.existsSync(ownPath) ? JSON.parse(fs.readFileSync(ownPath, 'utf8')).persons : null;
    const rows = own ? { ...own, ...main } : main;
    out[era] = Object.fromEntries(Object.entries(rows).filter(([, r]) => String(r.scene) === era));
  }
  return out;
}

const docs = new Map();
function doc(file) {
  if (!docs.has(file)) docs.set(file, readJSON(file));
  return docs.get(file);
}
const rowIndex = new Map();
function insideRow(file, id) {
  if (!rowIndex.has(file)) rowIndex.set(file, new Map((doc(file).people ?? []).map((p) => [p.person, p])));
  return rowIndex.get(file).get(id) ?? null;
}
const doorIndex = new Map();
function doorStep(era, id) {
  if (!doorIndex.has(era)) {
    const m = new Map(), file = `data/humans/doors_${era}.json`;
    if (fs.existsSync(new URL(file, ROOT))) for (const s of doc(file).structures ?? []) for (const d of s.doors ?? []) m.set(d.id, d.step ?? d.leaf);
    doorIndex.set(era, m);
  }
  const s = doorIndex.get(era).get(id);
  return s ? [s.local_e, s.local_n] : null;
}
/** Every {local_e, local_n} under a value (an instance's placement, duty posts and day spans). */
function localSpots(v, out = []) {
  if (Array.isArray(v)) for (const x of v) localSpots(x, out);
  else if (v && typeof v === 'object') {
    if (Number.isFinite(v.local_e) && Number.isFinite(v.local_n)) out.push([v.local_e, v.local_n]);
    for (const x of Object.values(v)) if (x && typeof x === 'object') localSpots(x, out);
  }
  return out;
}

/** Where a drawn_as entry stands its person, and the body it draws them on. */
export function placeOf(era, at) {
  const [file, row] = at.split('#');
  const spots = [];
  let assetId = null;
  if (/^data\/humans\/inside_\d{4}\.json$/.test(file)) {
    const p = insideRow(file, row), d = doc(file);
    if (p) {
      assetId = p.asset_id ?? null;
      if (Array.isArray(p.near)) spots.push(p.near.slice(0, 2));
      if (p.points?.front) spots.push(p.points.front.slice(0, 2));
      if (p.points?.yard) spots.push(p.points.yard.slice(0, 2));
      if (p.door) { const s = doorStep(era, p.door); if (s) spots.push(s); }
      if (p.work && Array.isArray(d.workplaces?.[p.work]?.near)) spots.push(d.workplaces[p.work].near.slice(0, 2));
      for (const v of p.day ?? []) for (const s of v.spans ?? []) if (s.at && !s.indoors) spots.push(...localSpots(s.at));
    }
  } else if (/^data\/humans\/instances\//.test(file)) {
    const d = doc(file);
    assetId = d.appearance?.asset_id ?? null;
    spots.push(...localSpots(d.placement), ...localSpots(d.behaviour));
  } else {
    const d = doc(file);
    assetId = row == null ? d.appearance?.asset_id : d.people?.find((p) => p.person === row)?.asset_id ?? d.rows?.find((r) => r.id === row)?.driver_asset ?? null;
  }
  return { spots: spots.filter((s) => s.every(Number.isFinite)), assetId };
}

const bin = (x, step) => (Number.isFinite(x) ? Math.round(x / step) : 'x');
// What a record's dress says that is not seen: its prose, its grade, where a soldier stands.
const UNSEEN = new Set(['worn', 'grade', 'liberty', 'basis', 'station', 'sources']);
function canon(v) {
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).filter((k) => !UNSEEN.has(k)).sort().map((k) => `${k}:${canon(v[k])}`).join(',')}}`;
  if (typeof v === 'number') return String(bin(v, 0.02));
  return JSON.stringify(v ?? null);
}
/** The outfits a person can be seen in: the dress as recorded, or each season's over it. */
function wardrobesOf(assetId, dress) {
  const { seasons, ...base } = dress ?? {};
  const each = seasons && typeof seasons === 'object' && Object.keys(seasons).length
    ? Object.keys(seasons).sort().map((k) => canon({ ...base, ...seasons[k] })) : [canon(base)];
  return [...new Set(each.map((w) => `${assetId}|${w}`))];
}
/** Two people dressed alike in some season. */
export const sameWardrobe = (a, b) => a.wardrobes.some((w) => b.wardrobes.includes(w));
/** Two people a visitor could not tell apart but for the face. */
export const sameRest = (a, b) => a.bodyGait === b.bodyGait && sameWardrobe(a, b);

/** human-gait.js seedOf, which it does not export (the same FNV of `gait:<id>`). */
function gaitSeed(id) {
  let h = 2166136261;
  for (const ch of `gait:${id}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h >>> 0) % 10007) / 10007;
}

/** One person: their spots, and the four parts of how they look and move. */
export function personOf(kit, era, key, record) {
  const spots = [];
  let assetId = null;
  // A scene's townspeople (T-3556) carry no drawn_as: their row in inside_<era>.json is theirs by id.
  const town = `data/humans/inside_${era}.json`;
  const drawn = record.drawn_as?.length ? record.drawn_as
    : fs.existsSync(new URL(town, ROOT)) && insideRow(town, key) ? [`${town}#${key}`] : [];
  for (const at of drawn) {
    const p = placeOf(era, at);
    spots.push(...p.spots);
    assetId ??= p.assetId;
  }
  const v = V.personVariation({ kit, key, record, assetId, sceneYear: Number(era) });
  const portrait = !!v.photoFace?.historical;
  const own = !!record.face?.values || !!record.skin;
  const chosen = !!record.looks?.face_pick || !!record.visitor;
  const face = v.photoFace ? v.photoFace.id : own ? `own:${key}` : v.lib ? `lib:${v.lib.id}` : `body:${assetId}`;
  const asset = kit.header.assets?.[assetId] ?? {};
  const skirt = (record.sex ?? asset.sex) === 'female';
  const g = gaitProfile({ sex: v.sex, age: v.age, skirt, seed: gaitSeed(key) });
  const wardrobes = wardrobesOf(assetId, record.dress);
  const build = [bin(v.height, 0.02), bin(v.values.weight, 0.15), bin(v.values.muscle, 0.15), bin(v.values.belly, 0.15)].join(',');
  const gait = [skirt ? 's' : 'p', bin(g.speed, 0.05), bin(g.cadence, 0.05)].join(',');
  const generic = !!v.photoFace && !portrait && !own && !chosen;
  return { key, era, spots, assetId, v, face, wardrobes, build, gait, bodyGait: `${build}#${gait}`,
    protected: portrait || own || chosen, generic, child: v.age < 18 };
}

/** Pairs of people (indices) with any spots within `radius` of each other. */
export function neighbourPairs(people, radius = RADIUS_M) {
  const grid = new Map(), r2 = radius * radius, pairs = new Set();
  const cell = (e, n) => `${Math.floor(e / radius)},${Math.floor(n / radius)}`;
  people.forEach((p, i) => p.spots.forEach(([e, n]) => {
    const k = cell(e, n);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push([i, e, n]);
  }));
  for (const [k, list] of grid) {
    const [cx, cy] = k.split(',').map(Number);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const other = grid.get(`${cx + dx},${cy + dy}`);
      if (!other) continue;
      for (const [i, e, n] of list) for (const [j, f, m] of other) {
        if (j <= i) continue;
        if ((e - f) ** 2 + (n - m) ** 2 <= r2) pairs.add(i * 1e6 + j);
      }
    }
  }
  return [...pairs].sort((a, b) => a - b).map((x) => [Math.floor(x / 1e6), x % 1e6]);
}

/** The person's compatible street faces (their candidates no worse than their seeded face), seeded face first. */
export function compatibleFaces(kit, p) {
  if (!p.generic || !p.v.photoQuery) return null;
  const C = V.photoFaceCandidates(kit, p.v.photoQuery);
  if (!C) return null;
  const seeded = seededFace(kit, p);
  const s = C.weighted.find((c) => c.f.id === seeded);
  if (!s) return null;
  return [s, ...C.weighted.filter((c) => c !== s && V.streetCompatible(c, s, C))];
}
/** The face the person's own seeded draw gives (the kit without its street table). */
function seededFace(kit, p) {
  const P = p.child ? kit.photoChildren : kit.photoFaces, held = P.streets;
  P.streets = null;
  try { return V.photoFaceFor(kit, p.v.photoQuery)?.id ?? null; } finally { P.streets = held; }
}

// A neighbour identical but for the face weighs most, one dressed alike next, any other least.
const weightOf = (q, p) => (sameRest(q, p) ? 100 : sameWardrobe(q, p) ? 10 : 1);

/** Load and place every era's people. */
export function eras(kit, persons = loadPersons(), only = ERAS) {
  const out = {};
  for (const era of only) {
    const people = Object.entries(persons[era]).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, r]) => personOf(kit, era, k, r));
    const placed = people.filter((p) => p.spots.length);
    const pairs = neighbourPairs(placed);
    const adj = placed.map(() => []);
    for (const [i, j] of pairs) { adj[i].push(j); adj[j].push(i); }
    out[era] = { people, placed, pairs, adj };
  }
  return out;
}

/** Deterministic street assignment for one era: { key: faceId } for everyone it moves off their seeded face. */
export function assignEra(kit, E) {
  const face = E.placed.map((p) => p.face), options = E.placed.map((p) => compatibleFaces(kit, p));
  for (let pass = 0; pass < PASSES; pass++) {
    let changed = 0;
    E.placed.forEach((p, i) => {
      const opts = options[i];
      if (!opts || opts.length < 2) return;
      const cost = new Map(opts.map((c) => [c.f.id, 0]));
      for (const j of E.adj[i]) if (cost.has(face[j])) cost.set(face[j], cost.get(face[j]) + weightOf(E.placed[j], p));
      const best = Math.min(...cost.values());
      if (cost.get(face[i]) === best) return;
      const pool = opts.filter((c) => cost.get(c.f.id) === best);
      // Seeded among the least-repeated, weighted as the person's own draw weights them.
      let at = V.seededRandom(`photo-face-street:${p.key}:${pass}`)() * pool.reduce((s, c) => s + c.w, 0), pick = pool.at(-1);
      for (const c of pool) if ((at -= c.w) <= 0) { pick = c; break; }
      face[i] = pick.f.id;
      changed++;
    });
    if (!changed) break;
  }
  const assign = {};
  E.placed.forEach((p, i) => { if (options[i] && face[i] !== options[i][0].f.id) assign[p.key] = face[i]; });
  return assign;
}

/** The streets.json text for these assignments. */
export function streetsText(kit, assign) {
  const lib = (P, A) => ({ review_sha256: P.review_sha256, faces: P.faces.length,
    assign: Object.fromEntries(Object.entries(A).sort(([a], [b]) => (a < b ? -1 : 1))) });
  const pilot = {}, children = {};
  for (const [key, { id, child }] of Object.entries(assign)) (child ? children : pilot)[key] = id;
  const body = {
    format: 'chicago4d_photo_face_streets_v1', ticket: 'T-4304', generated_by: 'tools/street_faces.mjs',
    _doc: 'Generic residents moved off a photo face a neighbour within 15 m already wears, onto another of their own compatible faces (same sex, adult or child library, reference pool; no further in age or tone than their seeded face or one bell width). Everyone not listed keeps their seeded draw. Portraits, fitted likenesses, skin sheets and visitor choices are never listed. renderers/web/js/human-variation.js re-checks each entry at runtime. Regenerate; never edit by hand.',
    radius_m: RADIUS_M,
    inputs_sha256: Object.fromEntries(['hm08_variation_persons.json', 'hm08_variation_persons_1835.json', 'hm08_variation_persons_1871.json']
      .map((f) => [f, sha(`${WEB}${f}`)])),
    libraries: { pilot: lib(kit.photoFaces, pilot), children: lib(kit.photoChildren, children) },
  };
  // One person a line, so a diff reads person by person.
  return `${JSON.stringify(body, null, 1)}\n`;
}

/** Repeats among neighbour pairs, globally and on the seeded routes. */
export function measure(kit, E, era) {
  const { placed, pairs, adj } = E;
  const options = placed.map((p) => compatibleFaces(kit, p));
  // A pair is AVOIDABLE when either person has a compatible face that no neighbour of theirs with
  // the same rest (wardrobe, build, gait) wears; otherwise UNAVOIDABLE, with its reason.
  const free = (i) => {
    const opts = options[i];
    if (!opts || opts.length < 2) return false;
    const taken = new Set(adj[i].filter((j) => sameRest(placed[j], placed[i])).map((j) => placed[j].face));
    return opts.some((c) => c.f.id !== placed[i].face && !taken.has(c.f.id));
  };
  const why = (i) => (placed[i].protected ? 'protected likeness' : !placed[i].generic ? 'no photo face (kit face or body skin)'
    : (options[i]?.length ?? 0) < 2 ? 'one compatible face' : 'every compatible face already worn by an identical neighbour');
  const count = (list) => {
    const c = { pairs: list.length, sameFace: 0, sameFaceAsset: 0, sameFaceWardrobe: 0, sameFull: 0, avoidableFull: 0, unavoidableFull: 0 };
    for (const [i, j] of list) {
      const a = placed[i], b = placed[j];
      if (a.face !== b.face) continue;
      c.sameFace++;
      if (a.assetId === b.assetId) c.sameFaceAsset++;
      if (sameWardrobe(a, b)) c.sameFaceWardrobe++;
      if (sameRest(a, b)) { c.sameFull++; if (free(i) || free(j)) c.avoidableFull++; else c.unavoidableFull++; }
    }
    return c;
  };
  const unavoidable = [];
  for (const [i, j] of pairs) {
    const a = placed[i], b = placed[j];
    if (a.face === b.face && sameRest(a, b) && !free(i) && !free(j))
      unavoidable.push({ a: a.key, b: b.key, face: a.face, reasons: [...new Set([why(i), why(j)])] });
  }
  // Seeded routes.
  const spots = [];
  placed.forEach((p, i) => p.spots.forEach(([e, n]) => spots.push([e, n, i])));
  const routes = [];
  for (let r = 0; r < ROUTES_PER_ERA; r++) {
    const rand = V.seededRandom(`h18-route:${era}:${r}`);
    const start = placed[Math.floor(rand() * placed.length)];
    let [e, n] = start.spots[0], heading = rand() * 2 * Math.PI, walked = 0;
    const path = [[e, n]], used = new Set();
    while (walked < ROUTE_M) {
      let best = null, bd = Infinity;
      for (const [f, m] of spots) {
        const k = `${f},${m}`;
        if (used.has(k)) continue;
        const dx = f - e, dy = m - n, d = Math.hypot(dx, dy);
        if (d < 8 || d > 80) continue;
        let turn = Math.atan2(dx, dy) - heading;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        if (Math.abs(turn) > Math.PI / 3 || d >= bd) continue;
        best = [f, m, turn]; bd = d;
      }
      if (!best) break;
      used.add(`${best[0]},${best[1]}`);
      heading += best[2] * 0.5;
      walked += bd; [e, n] = best; path.push([e, n]);
    }
    const seen = new Set();
    const segDist2 = (px, py, [ax, ay], [bx, by]) => {
      const vx = bx - ax, vy = by - ay, L = vx * vx + vy * vy, t = L ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / L)) : 0;
      return (px - ax - t * vx) ** 2 + (py - ay - t * vy) ** 2;
    };
    for (const [f, m, i] of spots) {
      for (let s = 0; s < path.length; s++) {
        const a = path[s], b = path[Math.min(s + 1, path.length - 1)];
        if (segDist2(f, m, a, b) <= ROUTE_SEEN_M ** 2) { seen.add(i); break; }
      }
    }
    routes.push({ route: r, from: start.key, walk_m: Math.round(walked), seen: seen.size,
      ...count(pairs.filter(([i, j]) => seen.has(i) && seen.has(j))) });
  }
  const assignable = placed.filter((p, i) => options[i] && options[i].length > 1).length;
  return { era, people: E.people.length, placed: placed.length, unplaced: E.people.length - placed.length,
    generic: placed.filter((p) => p.generic).length, assignable, distinctFaces: new Set(placed.filter((p) => p.generic).map((p) => p.face)).size,
    ...count(pairs), unavoidable, routes };
}

export function assignAll(kit, E) {
  const all = {};
  for (const era of Object.keys(E)) {
    const A = assignEra(kit, E[era]);
    for (const [k, id] of Object.entries(A)) all[k] = { id, child: E[era].placed.find((p) => p.key === k).child };
  }
  return all;
}

async function main() {
  const args = process.argv.slice(2);
  const jsonAt = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;
  const base = loadKit({ streets: false });
  const persons = loadPersons();
  const write = args.includes('--write'), check = args.includes('--check');
  let text = null;
  if (write || check) {
    const E0 = eras(base, persons);
    text = streetsText(base, assignAll(base, E0));
    if (write) fs.writeFileSync(new URL(STREETS, ROOT), text);
  }
  const kit = args.includes('--baseline') ? base : loadKit({ streetsJSON: text ? JSON.parse(text) : null });
  const E = eras(kit, persons);
  const report = { ticket: 'T-4304', radius_m: RADIUS_M, streets: args.includes('--baseline') ? 'none (seeded draws)' : STREETS,
    moved: kit.streetsAttached ?? 0, eras: ERAS.map((era) => measure(kit, E[era], era)) };
  for (const r of report.eras) {
    const { routes, unavoidable, ...head } = r;
    const rr = {};
    for (const x of routes) for (const k of ['seen', 'pairs', 'sameFace', 'sameFaceAsset', 'sameFaceWardrobe', 'sameFull', 'avoidableFull']) rr[k] = (rr[k] ?? 0) + x[k];
    console.log(JSON.stringify({ ...head, unavoidableFull: unavoidable.length, routes: rr }));
  }
  if (jsonAt) fs.writeFileSync(jsonAt, `${JSON.stringify(report, null, 1)}\n`);
  if (check) {
    let bad = 0;
    const held = fs.existsSync(new URL(STREETS, ROOT)) ? fs.readFileSync(new URL(STREETS, ROOT), 'utf8') : null;
    if (held !== text) { console.error(`STALE: ${STREETS} is not what tools/street_faces.mjs writes now; run node tools/street_faces.mjs --write`); bad++; }
    for (const r of report.eras) if (r.avoidableFull) { console.error(`FAIL ${r.era}: ${r.avoidableFull} avoidable identical combinations within ${RADIUS_M} m`); bad++; }
    if (bad) process.exit(1);
    console.log(`PASS: ${STREETS} is current and no era has an avoidable identical combination within ${RADIUS_M} m`);
  }
}

if (import.meta.url === new URL(process.argv[1], 'file://').href) await main();
