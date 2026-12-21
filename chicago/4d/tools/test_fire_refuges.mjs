#!/usr/bin/env node
// T-4149: the Great Fire roam's people flee and its burnt fronts break (the owner's 1871 walk,
// 2026-12-11). Pure checks, no browser:
//   - the refuges (fire-refuges.js, data/fire/1871.json `refuges`) are empty before three on
//     Monday, fill by the hour, lie off the water and out of the buildings, go to the water's
//     edge at the Sands in Tree's hours, are never handed over (`far`), and one near the visitor
//     is never taken away or put in between cuts;
//   - a stop's scene in free roam (fire-scenes.js roamStop): where the fire is on its people they
//     go off along the street away from it and in at a front, the watchers after a moment; a
//     scene where the fire passed long since or never comes is left as the jaunt stages it;
//   - a broken shell's fallen stone (fire-shell-rubble.js) lies along its walls, seeded, close in.
//   node tools/test_fire_refuges.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';

const fr = await import(new URL('../renderers/web/js/fire-refuges.js', import.meta.url).href);
const fsc = await import(new URL('../renderers/web/js/fire-scenes.js', import.meta.url).href);
const { castAt } = await import(new URL('../renderers/web/js/jaunt-stage.js', import.meta.url).href);
const { minutesOf, createFireMap } = await import(new URL('../renderers/web/js/fire-map.js', import.meta.url).href);
const read = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const doc = read('data/fire/1871.json');
const jaunt = read('data/sidecars/1871/jaunts/the-great-fire.json');
const people = read('data/humans/inside_1871.json').people;

// ---- the refuges ------------------------------------------------------------------------
const byId = Object.fromEntries(doc.refuges.map((r) => [r.id, r]));
for (const id of ['the_sands', 'lake_shore', 'lincoln_park']) assert.ok(byId[id], `refuge ${id} in the fire file`);
const M = (iso) => minutesOf(iso);
for (const r of doc.refuges) {
  assert.equal(fr.shareAt(r.hours, M('1871-10-09T01:00')), 0, `${r.id}: nobody before the North Side burns`);
  assert.ok(fr.shareAt(r.hours, M('1871-10-09T10:00')) > 0.3, `${r.id}: people there by mid-morning`);
  assert.ok(fr.shareAt(r.hours, M('1871-10-09T19:00')) >= fr.shareAt(r.hours, M('1871-10-09T10:00')), `${r.id}: more by nightfall`);
}
assert.ok(fr.shareAt(byId.the_sands.hours, M('1871-10-09T04:00')) > 0.5, 'the Sands: thousands there between three and four (Tree)');

// A stand-in shore: water east of e = 1500 - (n - 545) * 0.3; a building block at (1300..1320, 700..720).
const shoreE = (n) => 1500 - (n - 545) * 0.3;
const isWater = (e, n) => e >= shoreE(n);
const standable = (e, n) => !(e > 1300 && e < 1320 && n > 700 && n < 720);
// T-4487. A sill in the next collision cell still throws flames into this cell.
const across = (e) => e < 64 ? [{e: 60, n: 10, w: 6, d: 4, cos: 1, sin: 0}] : [];
assert.equal(fr.clearOfRefugeWalls(across, 64.5, 10), false);
assert.equal(fr.clearOfRefugeWalls(across, 67, 10), true);

const sands = fr.layRefuge(byId.the_sands, { isWater, standable });
assert.ok(sands.length > 300, `the Sands laid with its crowd (${sands.length})`);
assert.deepEqual(fr.layRefuge(byId.the_sands, { isWater, standable }).slice(0, 20), sands.slice(0, 20), 'laid the same every time (seeded)');
for (const p of sands) {
  assert.ok(!isWater(p.e, p.n), 'nobody laid in the lake');
  assert.ok(standable(p.e, p.n), 'nobody laid inside a building');
  assert.ok(fr.insidePoly(p.e, p.n, byId.the_sands.local), 'on the refuge\'s own ground');
  for (const to of [p.edge, p.mill]) {
    if (!to) continue;
    for (let i = 0; i <= 100; i++) {
      const e = p.e + (to.e - p.e) * i / 100, n = p.n + (to.n - p.n) * i / 100;
      assert.ok(standable(e, n) && !isWater(e, n), 'the walk to safety clears the block and water');
    }
  }
  if (p.edge) {
    assert.ok(!isWater(p.edge.e, p.edge.n) && shoreE(p.edge.n) - p.edge.e <= byId.the_sands.shore.within_m + 0.01, 'at the water\'s edge, a few steps short of it');
  }
}
let close = Infinity;
for (let i = 0; i < 200; i++) for (let j = i + 1; j < 200; j++) close = Math.min(close, Math.hypot(sands[i].e - sands[j].e, sands[i].n - sands[j].n));
assert.ok(close >= fr.APART_M - 1e-9, 'nobody laid inside another');

let minute = M('1871-10-09T02:00');
const src = fr.createFireRefuges({ refuges: [byId.the_sands], minute: () => minute, people, isWater, standable });
const at = { e: 1400, n: 800 };
assert.equal(src.outdoors(at, 600, 5000).length, 0, 'the Sands empty at two');
minute = M('1871-10-09T05:00');
let out = src.outdoors({ e: 4000, n: 4000 }, 600, 5000);
out = src.outdoors(at, 600, 5000);   // a cut (the visitor came from far off): everyone where the hour has them
assert.ok(out.length > 300, `the Sands full at five (${out.length})`);
for (const o of out) {
  assert.equal(o.far, true, 'a refugee is never handed over as a whole figure');
  assert.ok(o.asset_id && o.dress_of && o.at && Number.isFinite(o.d), 'in the day\'s shape, in a townsperson\'s dress');
  if (/^child_/.test(o.asset_id)) assert.equal(o.load, null, 'a child holds nothing');
  assert.notEqual(o.load, 'trunk', 'nobody stands holding a trunk');
}
assert.ok(out.some((o) => o.load) && out.some((o) => o.activity === 'walk' && o.to), 'some hold what they carried, a few mill about');
minute = M('1871-10-09T09:00');
const shore = src.outdoors(at, 600, 5000);
const ids = new Set(out.map((o) => o.person));
const edgeOf = new Map(sands.map((p) => [`refuge:the_sands:${p.k}`, p.edge]));
const moved = shore.filter((o) => ids.has(o.person) && edgeOf.get(o.person));
assert.ok(moved.length > 100 && moved.every((o) => Math.abs(o.at.e - edgeOf.get(o.person).e) < 1e-6), 'at nine they are at the water\'s edge (Tree)');

// Between cuts, one near the visitor stays as drawn whatever the hour says; far off, the hour shows.
const ramp = { ...byId.the_sands, hours: [['1871-10-09T03:00', 0], ['1871-10-09T06:00', 1]] };
let m2 = M('1871-10-09T04:00');
const src2 = fr.createFireRefuges({ refuges: [ramp], minute: () => m2, people, isWater, standable });
const near = src2.outdoors(at, 600, 5000);
m2 += 2;   // the clock running on, not a jump
const later = src2.outdoors(at, 600, 5000);
const was = new Set(near.map((o) => o.person)), now = new Set(later.map((o) => o.person));
for (const o of later) if (o.d < fr.HOLD_M) assert.ok(was.has(o.person), 'nobody put in beside the visitor between cuts');
for (const o of near) if (o.d < fr.HOLD_M - 5) assert.ok(now.has(o.person), 'nobody taken away beside the visitor between cuts');
assert.ok(later.length > near.length, 'the refuge fills past the visitor as the clock runs');

// The fire file's refuges carry their account (fire_1871.py checks the rest).
for (const r of doc.refuges) {
  assert.ok(r.sources?.length && r.locator && r.note && r.grade, `${r.id}: cited, with what is reconstructed said`);
  assert.match(r.note, /L-1871-fire-refuges-4149/, `${r.id}: its liberty named`);
}
const lib = fs.readFileSync(new URL('../docs/LIBERTIES.md', import.meta.url), 'utf8');
assert.match(lib, /L-1871-fire-refuges-4149/, 'the refuges\' liberty is recorded');

// ---- the stops' scenes in free roam ------------------------------------------------------
const anchors = Object.fromEntries((read('data/scenes/1871.json').anchors ?? []).map((a) => [a.id, a]));
const stops = fsc.stopScenes(jaunt, (id) => anchors[id] ?? null);
const map = createFireMap(doc);
const catchAt = (e, n) => map.catchAt(e, n, null);
// A straight street through each stand, east-west, for the finder.
const finderAt = (e, n) => fsc.createStreetFinder([{ street_id: 'stand_street', name: 'stand street', a: [e - 400, n], b: [e + 400, n], width_m: 20, walk_m: 3.6 }]);
const crosbys = stops.find((s) => s.id === 'crosbys');
assert.ok(crosbys, 'the Crosby\'s stop is played in free roam');
const m3 = M('1871-10-09T03:00');
const rs = fsc.roamStop(crosbys, { minute: m3, catchAt, finder: finderAt(crosbys.anchor.e, crosbys.anchor.n) });
assert.equal(rs.leaves, true, 'at three the fire is on Crosby\'s scene: its people go');
for (const c of rs.stage.cast) {
  const end = castAt(c, 600);
  assert.ok(end.hidden, `${c.name}: gone in at a front, not idling beside the burning house`);
}
const watchers = rs.stage.cast.filter((c) => /watching/.test(c.name));
assert.ok(watchers.length && watchers.every((c) => castAt(c, 1).speed === 0 && castAt(c, 3).hidden === false), 'the watchers watch a moment first');
const flees = rs.stage.cast.filter((c) => /getting away/.test(c.name));
assert.ok(flees.every((c) => c.beats.some((b) => Array.isArray(b.walk) && (b.pace === 'hurry' || b.pace === 'brisk'))), 'they hurry');
for (const id of ['old-cemetery', 'the-sands', 'ogden-house']) {
  const st = stops.find((s) => s.id === id);
  if (!st) continue;
  const m = st.m + 10;
  const kept = fsc.roamStop(st, { minute: m, catchAt, finder: finderAt(st.anchor.e, st.anchor.n) });
  assert.equal(kept, st, `${id}: the fire passed long since or never comes, the scene as staged`);
}

// ---- a broken shell's fallen stone -------------------------------------------------------
// The module draws with three.js: read with the page's own vendored copy in its place.
const web = new URL('../renderers/web/', import.meta.url);
const vendor = new URL('vendor/three-0.185.1/three.module.js', web).href;
const rubbleSrc = fs.readFileSync(new URL('js/fire-shell-rubble.js', web), 'utf8')
  .replaceAll("from 'three'", `from ${JSON.stringify(vendor)}`)
  .replaceAll("'./fire-map.js'", JSON.stringify(new URL('js/fire-map.js', web).href));
const { stonesOf } = await import(`data:text/javascript;base64,${Buffer.from(rubbleSrc).toString('base64')}`);
{
  const box = { x0: 0, x1: 40, z0: 0, z1: 20 };
  const st = stonesOf('crosbys_opera_house_1871', box, 3.2);
  assert.ok(st.length >= 60, 'stones along all four walls');
  assert.deepEqual(stonesOf('crosbys_opera_house_1871', box, 3.2), st, 'seeded');
  for (const s of st) {
    const out1 = Math.max(box.x0 - s.x, s.x - box.x1, box.z0 - s.z, s.z - box.z1);
    assert.ok(out1 > 0 && out1 <= 2.6, 'lying just outside a wall, close in');
    assert.equal(s.y, 3.2);
  }
}

console.log('FIRE REFUGES PASS — the Sands, the beach and Lincoln Park fill from three on Monday off the water and out of the buildings, '
  + 'to the water\'s edge in Tree\'s hours, never handed over and never put in or taken away beside the visitor; a stop\'s people go from the '
  + 'fire on them after a moment, in at a front; a scene the fire passed long since is left as staged; a broken shell\'s stone lies at its walls');
