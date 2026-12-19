#!/usr/bin/env node
// T-4416: the 1893 illumination after dark (renderers/web/js/fair-lighting-1893.js).
// The lamps stand where Barrett's list puts them (the Court's cornices, the Administration dome, the
// Basin's balustrade, the Midway's fronts), every arc post burns, the searchlights stand on the roofs
// he names, and the whole layer burns only on the evenings the fair was lit and is hidden by day.
//   node tools/test_fair_illumination_1893.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const L = await import('../renderers/web/js/fair-lighting-1893.js');

const data = new URL('../data/', import.meta.url);
const doc = JSON.parse(await readFile(new URL('context/1893.json', data)));
const scene = JSON.parse(await readFile(new URL('scenes/1893.json', data)));
const field = await loadHeightfield(scene.terrain_epoch);
const ground = (e, n) => (field.contains(e, n) ? field.sample(e, n) : 0);

// When: from June, after the sun is 3 degrees down, until 23:00.
assert.equal(L.illuminatedAt(-6, '21:30', '1893-07-08'), true);
assert.equal(L.illuminatedAt(-6, '21:30', '1893-07-01T00:00'), true);
assert.equal(L.illuminatedAt(-2, '20:30', '1893-07-08'), false, 'not before the sun is 3 degrees down');
assert.equal(L.illuminatedAt(-12, '23:10', '1893-07-08'), false, 'out at 23:00');
assert.equal(L.illuminatedAt(-12, '02:00', '1893-07-08'), false, 'not before dawn');
assert.equal(L.illuminatedAt(-6, '21:30', '1893-05-10'), false, 'early May: practically closed at nightfall');
assert.equal(L.illuminatedAt(-6, '21:30', '1893-06-01'), true);
assert.equal(L.illuminatedAt(20, '12:00', '1893-07-08'), false);
assert.equal(L.illuminatedAt(NaN, '21:30', '1893-07-08'), false);

const { lamps, tints, groups } = L.illuminationLamps(doc, ground);
assert.equal(lamps.length, tints.length);
assert.ok(lamps.every((p) => p.length === 3 && p.every(Number.isFinite)), 'every lamp finite');
// Barrett's cornice counts: Machinery Hall east 400 + north 545, Agriculture north 511 + west 275,
// Mines 196: the lit faces at one lamp to half a metre come within a factor of two of them.
const near = (got, want, what) => assert.ok(got > want * 0.5 && got < want * 2, `${what}: ${got} lamps against Barrett's ${want}`);
near(groups['cornice:machinery_hall'], 945, 'Machinery Hall east and north cornices');
near(groups['cornice:agriculture_hall'], 786, 'Agricultural Building north and west cornices');
near(groups['cornice:mines_mining'], 196 * 2, 'Mines cornice');
near(groups.administration, 1824, 'Administration exterior');
for (const id of ['electricity_building', 'manufactures_liberal_arts', 'exposition_music_hall', 'exposition_casino', 'peristyle']) {
  assert.ok(groups[`cornice:${id}`] > 100, `${id} outlined`);
}
assert.ok(groups.basin > 1500, `the Basin's lamp line (${groups.basin})`);
assert.ok(groups.midway > 200, `the Midway fronts (${groups.midway})`);

// The dome's lines rise to the corona: the highest lamp is near the dome's top, none above it.
const admin = doc.fair_landmark, base = Math.min(...admin.footprints[0].pts.map(([e, n]) => ground(e, n)));
const top = Math.max(...lamps.filter((p) => Math.hypot(p[0] - admin.e, -p[2] - admin.n) < 30).map((p) => p[1] - base));
assert.ok(top > admin.dimensions_m.total_height - 4 && top < admin.dimensions_m.total_height + 1, `dome lamps reach ${top.toFixed(1)} m`);

// The Basin's lamps lie along its banks, at the water's edge, not out on the lagoons.
const sites = doc.fair_basin.sites, west = sites.find((s) => s.model === 'columbia'), east = sites.find((s) => s.model === 'republic');
const basinLamps = lamps.slice(lamps.length - groups.midway - groups.basin, lamps.length - groups.midway);
for (const [x, , z] of basinLamps) {
  const e = x, n = -z;
  assert.ok(e > Math.min(west.e, east.e) - 60 && e < Math.max(west.e, east.e) + 80, `basin lamp at ${e.toFixed(0)},${n.toFixed(0)}`);
}

// The searchlights: the great one on the Manufactures middle roof at 230 ft, GE's on the Colonnade,
// three tinted lights on the Casino, the Music Hall and Agriculture's north-west corner.
const lights = L.searchlightSites(doc, ground);
const great = lights.find((s) => s.id === 'manufactures-great');
assert.ok(great && Math.abs(great.y - ground(great.e, great.n) - 70.1) < 3, 'the great light 230 ft up');
assert.equal(lights.filter((s) => /^manufactures/.test(s.id)).length, 4, 'four Schuckert lights on the Manufactures roof');
assert.ok(lights.some((s) => s.id === 'colonnade-ge-60in'));
assert.deepEqual(lights.filter((s) => s.tint).map((s) => s.id).sort(), ['court-agri', 'court-casino', 'court-music']);

// The canal bridges' lamps (fair-crossings-1893.js) glow with the posts: one glare each, above the deck.
const { fairCrossings } = await import('../renderers/web/js/fair-crossings-1893.js');
const bridgeLamps = fairCrossings(ground, null, 'full').lamps;
assert.ok(bridgeLamps.length >= 12, `bridge lamps ${bridgeLamps.length}`);
for (const [e, n, y] of bridgeLamps) assert.ok(y > ground(e, n) + 2.5 && y < ground(e, n) + 12, `bridge lamp at ${e.toFixed(0)},${n.toFixed(0)} y ${y.toFixed(1)}`);
const withBridges = L.createFairIllumination1893({ doc, ground, bridgeLamps });
assert.equal(withBridges.state.groups.bridgeLamps, bridgeLamps.length);
assert.equal(withBridges.state.groups.posts, doc.fair_furnishings.filter((r) => ['lantern', 'globe'].includes(r[0])).length);
for (const m of withBridges.meshes) { m.geometry.dispose(); m.material.dispose(); }

// The layer: hidden by day, shown at night, out again after 23:00; finite geometry at both details.
for (const detail of ['full', 'light']) {
  const layer = L.createFairIllumination1893({ doc, ground, detail });
  assert.ok(layer.meshes.length >= 3);
  for (const m of layer.meshes) {
    assert.ok(m.geometry.getAttribute('position').array.every(Number.isFinite), m.name);
    assert.equal(m.visible, false, `${m.name} hidden before the first update`);
  }
  layer.update(0.1, 40, '12:00', '1893-07-08');
  assert.ok(layer.meshes.every((m) => !m.visible), 'hidden by day');
  for (let i = 0; i < 40; i++) layer.update(0.1, -8, '21:30', '1893-07-08');
  assert.ok(layer.meshes.every((m) => m.visible), 'lit after dark');
  assert.equal(layer.state.on, 1);
  for (let i = 0; i < 40; i++) layer.update(0.1, -14, '23:30', '1893-07-08');
  assert.ok(layer.meshes.every((m) => !m.visible), 'out after 23:00');
  for (let i = 0; i < 40; i++) layer.update(0.1, -8, '21:30', '1893-05-05');
  assert.ok(layer.meshes.every((m) => !m.visible), 'dark in early May');
  if (detail === 'light') assert.ok(layer.state.lamps < lamps.length * 0.6, 'Light halves the lamps');
  for (const m of layer.meshes) { m.geometry.dispose(); m.material.dispose(); }
}
console.log(`fair illumination 1893: ${lamps.length} lamps (${Object.entries(groups).map(([k, v]) => `${k} ${v}`).join(', ')}), ${lights.length} searchlights, ${bridgeLamps.length} bridge lamps`);
