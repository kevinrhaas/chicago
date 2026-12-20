// SPDX-License-Identifier: GPL-3.0-or-later
// T-4304 (people audit H18): neighbours within 15 m never share a whole appearance where another
// compatible face exists, and nothing a person is (their likeness, age, sex, build) moves for it.
//
// Through the real human-variation.js, the published runtime libraries, every persons table and
// every placement tools/street_faces.mjs reads. It must:
//   - find streets.json exactly as street_faces.mjs writes it now (not stale);
//   - leave no AVOIDABLE identical face + wardrobe + build + gait pair within 15 m in any era,
//     globally or on any of the ten seeded routes, and name every unavoidable one with its reason;
//   - see a planted duplicate (so a zero means none, not a blind measure);
//   - give each person the same face, age, sex and height on every load, at every distance and in
//     every outfit, and the same age, sex and height with or without streets.json;
//   - never touch a portrait, fitted likeness, skin sheet, chosen face or visitor person;
//   - move nobody outside their own candidates (sex, adult or child library, reference pool) or
//     further in age or tone than their seeded face or one bell width, and refuse a stale or
//     tampered table at runtime.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import * as S from './street_faces.mjs';
const { V } = S;
const root = new URL('../', import.meta.url);

const base = S.loadKit({ streets: false }), kit = S.loadKit(), persons = S.loadPersons();
const table = JSON.parse(fs.readFileSync(new URL(S.STREETS, root), 'utf8'));
assert(kit.streetsAttached > 0, 'streets.json attaches to the libraries it was made against');

// 1. Not stale.
const E0 = S.eras(base, persons);
const text = S.streetsText(base, S.assignAll(base, E0));
assert.equal(fs.readFileSync(new URL(S.STREETS, root), 'utf8'), text, `${S.STREETS} is stale: run node tools/street_faces.mjs --write`);

// 2. No avoidable identical combination, globally and on every seeded route.
const E = S.eras(kit, persons), report = {};
for (const era of S.ERAS) {
  const before = S.measure(base, E0[era], era), after = S.measure(kit, E[era], era);
  assert.equal(after.routes.length, S.ROUTES_PER_ERA, `${era}: ten seeded routes`);
  assert(after.routes.every((r) => r.seen > 1), `${era}: every route meets people`);
  assert.equal(after.avoidableFull, 0, `${era}: an avoidable identical combination within ${S.RADIUS_M} m`);
  for (const r of after.routes) assert.equal(r.avoidableFull, 0, `${era} route ${r.route}: an avoidable identical combination`);
  for (const u of after.unavoidable) assert(u.reasons.length && u.reasons.every(Boolean), `${era}: ${u.a}/${u.b} unavoidable without a reason`);
  assert(after.sameFace <= before.sameFace, `${era}: streets never add a repeated face`);
  report[era] = { pairs: after.pairs, sameFace: [before.sameFace, after.sameFace], sameFaceAsset: [before.sameFaceAsset, after.sameFaceAsset],
    sameFull: [before.sameFull, after.sameFull], avoidable: [before.avoidableFull, after.avoidableFull], unavoidable: after.unavoidable.length };
}

// 3. The measure sees a planted duplicate: a copy of a generic person beside them.
{
  const era = '1904', src = E[era];
  const i = src.placed.findIndex((p) => p.generic), p = src.placed[i];
  const twin = { ...p, key: `${p.key}__twin`, spots: [[p.spots[0][0] + 3, p.spots[0][1]]] };
  const placed = [...src.placed, twin], pairs = S.neighbourPairs(placed), adj = placed.map(() => []);
  for (const [a, b] of pairs) { adj[a].push(b); adj[b].push(a); }
  const m = S.measure(kit, { people: placed, placed, pairs, adj }, era);
  assert(m.sameFull >= 1, 'a planted identical neighbour is counted');
  assert(m.avoidableFull >= 1, '...and, with other compatible faces free, counted as avoidable');
}

// 4. Identity and age: every load, every distance, every outfit; streets move only the face.
const listed = new Map([...Object.entries(table.libraries.pilot.assign), ...Object.entries(table.libraries.children.assign)]);
const kit2 = S.loadKit();
let moved = 0, outfits = 0, protectedSeen = 0;
for (const era of S.ERAS) for (const p of E[era].people) {
  const record = persons[era][p.key], v = p.v;
  const again = V.personVariation({ kit: kit2, key: p.key, record, assetId: p.assetId, sceneYear: Number(era) });
  assert.deepEqual(again, v, `${p.key}: the same person on a second load`);
  const without = V.personVariation({ kit: base, key: p.key, record, assetId: p.assetId, sceneYear: Number(era) });
  for (const k of ['age', 'sex', 'height']) assert.deepEqual(v[k], without[k], `${p.key}: ${k} is the person's, not the street's`);
  // Distance: the crowd sheet and the near page name one face (human-skin.js reads both from lib).
  if (v.photoFace) {
    const P = v.photoFace.population === 'child' ? kit.photoChildren : v.photoFace.historical ? kit.photoPortraits : kit.photoFaces;
    const f = P.faces.find((x) => x.id === v.photoFace.id);
    assert.equal(v.lib.index, f.index, `${p.key}: the far sheet's tile is their face`);
    if (v.lib.detail) assert.equal(v.lib.detail.index, f.page_index, `${p.key}: the near page's tile is their face`);
  }
  // Outfit: on any other body the record draws them on, the same face and age.
  const assets = new Set();
  for (const at of record.drawn_as ?? []) { const a = S.placeOf(era, at).assetId; if (a) assets.add(a); }
  for (const a of assets) {
    if (a === p.assetId) continue;
    const o = V.personVariation({ kit, key: p.key, record, assetId: a, sceneYear: Number(era) });
    assert.equal(o.photoFace?.id ?? null, v.photoFace?.id ?? null, `${p.key}: one face in every outfit`);
    assert.equal(o.age, v.age, `${p.key}: one age in every outfit`);
    outfits++;
  }
  // Protected likenesses and choices are never listed and never change.
  if (p.protected || record.visitor) {
    protectedSeen++;
    assert(!listed.has(p.key), `${p.key}: a protected likeness is never in streets.json`);
    assert.equal(v.photoFace?.id ?? null, without.photoFace?.id ?? null, `${p.key}: protected face unchanged`);
    assert.deepEqual(v.lib, without.lib, `${p.key}: protected skin unchanged`);
  }
  // A moved person wears exactly what the table says, from their own compatible faces.
  if (listed.has(p.key)) {
    moved++;
    assert.equal(v.photoFace.id, listed.get(p.key), `${p.key}: wears its street face`);
    assert.notEqual(v.photoFace.id, without.photoFace.id, `${p.key}: listed only when moved`);
    const C = V.photoFaceCandidates(base, v.photoQuery), c = C.weighted.find((x) => x.f.id === v.photoFace.id);
    const s = C.weighted.find((x) => x.f.id === without.photoFace.id);
    assert(c && V.streetCompatible(c, s, C), `${p.key}: a compatible face`);
    assert.equal(c.f.sex, without.photoFace.sex, `${p.key}: same sex of face`);
    assert.equal(c.f.population === 'child', v.age < 18, `${p.key}: child library for a child only`);
    assert.equal(c.f.reference_pool ?? null, without.photoFace.reference_pool ?? null, `${p.key}: same reference pool`);
  }
}
assert.equal(moved, listed.size, 'every listed person is drawn and moved');
assert(protectedSeen > 0 && outfits > 0, 'protected people and second outfits were exercised');

// 5. The runtime refuses what the tool would never write.
{
  const adult = E['1871'].people.find((p) => p.generic && !p.child), child = E['1871'].people.find((p) => p.generic && p.child);
  const pool = E['1812'].people.find((p) => p.generic && !p.child && p.v.photoQuery.pool === 'native_metis');
  const tamper = (assign, lib = 'pilot') => {
    const k = S.loadKit({ streets: false });
    const t = JSON.parse(JSON.stringify(table));
    t.libraries[lib].assign = assign;
    return [k, V.attachStreetFaces(k, t)];
  };
  const elsewhere = base.photoFaces.faces.find((f) => f.reference_pool === 'european' && f.sex === pool.v.sex);
  let [k] = tamper({ [pool.key]: elsewhere.id });
  assert.equal(V.photoFaceFor(k, pool.v.photoQuery).id, V.photoFaceFor(base, pool.v.photoQuery).id, 'no face from another reference pool');
  // One of their own candidates, but further in age or tone than their seeded face and a bell width.
  let far = null;
  for (const q of E['1871'].people.filter((x) => x.generic && !x.child)) {
    const C = V.photoFaceCandidates(base, q.v.photoQuery), sd = C.weighted.find((c) => c.f.id === V.photoFaceFor(base, q.v.photoQuery).id);
    const c = C.weighted.find((c) => c.f.sex === sd.f.sex && !V.streetCompatible(c, sd, C));
    if (c) { far = [q, c.f.id]; break; }
  }
  assert(far, 'some candidate lies outside a resident\'s street window');
  [k] = tamper({ [far[0].key]: far[1] });
  assert.equal(V.photoFaceFor(k, far[0].v.photoQuery).id, V.photoFaceFor(base, far[0].v.photoQuery).id, 'no face further from their age or tone');
  for (const lib of ['pilot', 'children']) {
    [k] = tamper({ [child.key]: base.photoFaces.faces[0].id }, lib);
    assert.equal(V.photoFaceFor(k, child.v.photoQuery).id, V.photoFaceFor(base, child.v.photoQuery).id, 'never an adult face on a child');
  }
  const visitor = { ...adult.v.photoQuery, visitor: true };
  const other = V.photoFaceCandidates(base, adult.v.photoQuery).weighted.find((c) => c.f.id !== adult.face).f.id;
  [k] = tamper({ [adult.key]: other });
  assert.equal(V.photoFaceFor(k, visitor).id, V.photoFaceFor(base, visitor).id, "a visitor's own person keeps their draw");
  let n;
  [, n] = tamper({ [adult.key]: 'no_such_face' });
  assert.equal(n, Object.keys(table.libraries.children.assign).length, 'an unknown id refuses its library whole');
  const stale = S.loadKit({ streets: false });
  assert.equal(V.attachStreetFaces(stale, { ...table, libraries: { ...table.libraries, pilot: { ...table.libraries.pilot, review_sha256: '0'.repeat(64) } } }),
    Object.keys(table.libraries.children.assign).length, 'a table made against another library is refused');
  assert.equal(V.attachStreetFaces(S.loadKit({ streets: false }), { format: 'x' }), 0);
}

// 6. The walk's own loader fetches and attaches it.
{
  const files = async (url) => {
    const name = String(url).split('/humans/web/')[1];
    try {
      const b = fs.readFileSync(new URL(`assets/humans/web/${name}`, root));
      return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) };
    } catch { return { ok: false }; }
  };
  const walk = await V.loadVariationKit('https://example.org/humans/web/', files);
  assert.equal(walk.photoFaces.streets.size, Object.keys(table.libraries.pilot.assign).length, 'the walk attaches the adult streets');
  assert.equal(walk.photoChildren.streets.size, Object.keys(table.libraries.children.assign).length, 'the walk attaches the child streets');
  const gone = await V.loadVariationKit('https://example.org/humans/web/', async (url) => (String(url).endsWith(V.STREET_FACES_JSON) ? { ok: false } : files(url)));
  assert(gone && !gone.photoFaces.streets, 'without the file every resident keeps the seeded draw');
}

console.log(JSON.stringify({ moved, outfitsChecked: outfits, protectedChecked: protectedSeen, eras: report }));
console.log(`PASS: no avoidable identical face, wardrobe, build and gait within ${S.RADIUS_M} m in any era or on any of ${S.ROUTES_PER_ERA} seeded routes per era; identity, age and protected likenesses hold across loads, distances and outfits`);
