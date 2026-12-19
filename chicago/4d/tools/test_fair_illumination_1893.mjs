#!/usr/bin/env node
// T-4416: the 1893 illumination after dark (renderers/web/js/fair-lighting-1893.js).
// The lamps stand where Barrett's list puts them (the Court's cornices, the Administration dome, the
// Basin's balustrade, the Midway's fronts), every arc post burns, the searchlights stand on the roofs
// he names, and the whole layer burns only on the evenings the fair was lit and is hidden by day.
// T-4428: the Ferris Wheel's own 1,540 lamps and its pillars'.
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
// T-4428: the Ferris Wheel's own lamps, as Barrett counts them (pp. 19-21): two outer circles of 360,
// two of 200, twelve arms and the star and spiral of 210 between them, 1,540 on the wheel; the pillars
// lit from the ground up. They hang on the wheel itself, so they turn with it, and burn from 21 June.
const F = L.ferrisWheelLamps('full'), FR = (await import('../renderers/web/js/ferris-wheel-1893.js')).FERRIS_FRAME;
assert.deepEqual([F.counts.outer, F.counts.inner, F.counts.arms, F.counts.star + F.counts.spiral], [720, 400, 210, 210]);
assert.equal(F.wheel.length, 1540, 'Barrett: 1,540 lamps on the wheel');
const radius = (p) => Math.hypot(p[0], p[1]);
assert.ok(F.wheel.every((p) => radius(p) <= FR.rim && Math.abs(p[2]) <= FR.side + 0.6), 'on the wheel, within its rim and faces');
assert.ok(F.wheel.filter((p) => radius(p) > FR.rim - 0.6).length === 720, 'the outer circles just within the rim (250 ft)');
assert.ok(Math.abs(Math.max(...F.wheel.filter((p) => Math.abs(radius(p) - FR.inside) < .05).map(radius)) * 2 / FR.foot - 170) < 0.5, 'the inner circles 170 ft');
const pillarSpan = F.counts.pillars / 8 * L.FERRIS_LAMP_STEP;
assert.ok(pillarSpan > FR.axle * .95 && pillarSpan < FR.axle * 1.15, `each stanchion lit its height (${pillarSpan.toFixed(0)} m of lamps)`);
assert.ok(F.station.every((p) => p[1] >= 0 && p[1] <= FR.axle), 'the pillars from the ground to the axle');
assert.ok(F.counts.arches > 0 && F.counts.braces > 0);
assert.ok(Math.abs(L.ferrisWheelLamps('light').wheel.length - 770) < 10, 'Light keeps every other lamp');
{
  const THREE = await import('three');
  const wheel = new THREE.Object3D(), station = new THREE.Object3D();
  wheel.name = 'rim'; station.name = 'station';
  const layer = L.createFairIllumination1893({ doc, ground, ferris: { wheel, station } });
  assert.equal(wheel.children.length, 1, 'the wheel carries its lamps');
  assert.equal(station.children.length, 1, 'the pillars carry theirs');
  assert.equal(layer.state.ferris.lamps, F.wheel.length + F.station.length);
  const [wl] = wheel.children;
  for (let i = 0; i < 40; i++) layer.update(0.1, -8, '21:30', '1893-07-08');
  assert.ok(wl.visible && station.children[0].visible, 'lit on a July night');
  assert.equal(layer.state.ferris.lit, true);
  // Turning the wheel turns its lamps.
  wheel.rotation.z = -1; wheel.updateMatrixWorld(true);
  const p0 = new THREE.Vector3(...F.wheel[0]).applyMatrix4(wl.matrixWorld);
  assert.ok(Math.abs(Math.atan2(p0.x, p0.y) - Math.atan2(F.wheel[0][0], F.wheel[0][1]) + 1) < 1e-6 || Math.abs(p0.x - F.wheel[0][0]) > 1, 'lamps turn with the wheel');
  for (let i = 0; i < 40; i++) layer.update(0.1, -8, '21:30', '1893-06-15');
  assert.ok(!wl.visible && layer.meshes.every((m) => m.visible), 'the fair lit but not the wheel before it opened (21 June)');
  for (let i = 0; i < 40; i++) layer.update(0.1, 30, '15:00', '1893-07-08');
  assert.ok(!wl.visible, 'dark by day');
  assert.equal(wl.raycast(), undefined, 'not a thing to pick');
}
// T-4441: the Wooded Island's 101 lamp posts (Barrett p. 8) stand on the island beside its main paths,
// clear of every building, their coloured globes lit with the rest of the grounds.
{
  const I = await import('../renderers/web/js/island-lamps-1893.js');
  const { ISLAND_LAMP_POSTS_1893: posts } = await import('../renderers/web/js/island-lamps-1893-data.js');
  assert.equal(posts.length, 101, 'Barrett: 101 posts');
  const walks = JSON.parse(await readFile(new URL('traces/fairgrounds/1893/north-walks.json', data))).features.filter((f) => f.line);
  const segD = ([e, n], [a, b], [c, d]) => { const vx = c - a, vy = d - b, t = Math.max(0, Math.min(1, ((e - a) * vx + (n - b) * vy) / (vx * vx + vy * vy))); return Math.hypot(a + vx * t - e, b + vy * t - n); };
  const toWalk = (p) => Math.min(...walks.flatMap((w) => w.line.slice(1).map((q, i) => segD(p, w.line[i], q) - w.width_m / 2)));
  const insidePoly = (pts, e, n) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > n) !== (yj > n) && e < (xj - xi) * (n - yi) / (yj - yi) + xi) c = !c; } return c; };
  const parts = doc.fair_districts.flatMap((d) => d.buildings).flatMap((b) => b.parts.map((q) => q.pts).filter(Boolean));
  const water = doc.fair_basin?.water_m ?? 176.4;
  for (const [e, n] of posts) {
    const w = toWalk([e, n]);
    assert.ok(w > 0.05 && w < 0.8, `a post at ${e},${n} beside a walk, not on it (${w.toFixed(2)} m)`);
    assert.ok(ground(e, n) > water + 0.2, `a post at ${e},${n} on dry ground`);
    assert.ok(!parts.some((q) => insidePoly(q, e, n)), `a post at ${e},${n} outside every building`);
  }
  const gaps = posts.slice(1).map((p, i) => Math.hypot(p[0] - posts[i][0], p[1] - posts[i][1]));
  assert.ok(gaps.filter((g) => g < 30).length > 90, 'about thirty feet apart along the paths');
  assert.equal(I.ISLAND_POST.base, 18 * 0.0254); assert.ok(Math.abs(I.ISLAND_POST.lamp - 2.39) < 0.1, 'a lamp at about 7.8 ft');
  const island = I.createIslandLamps({ ground });
  assert.equal(island.meshes[0].count, 101); assert.equal(island.lamps.length, 101);
  for (const detail of ['full', 'light']) {
    const lit = L.createFairIllumination1893({ doc, ground, detail, extraLamps: { lamps: island.lamps, tints: island.tints, group: 'wooded_island' } });
    assert.equal(lit.state.groups.wooded_island, 101, `${detail}: every island lamp lit`);
  }
}
// T-4441: the battleship Illinois (Barrett pp. 453-456): her size, her two searchlights where Barrett puts
// them (pilot-house port, hammock berthing aft starboard) sweeping low, her ten Ardois lamps, and both joined
// to the night; and the halls' own lamps through their windows and glass roofs (pp. 36-39).
let shipLine = '';
{
  const B = await import('../renderers/web/js/battleship-illinois-1893.js');
  const ft = 0.3048, S = B.ILLINOIS;
  assert.ok(Math.abs(S.length - 348 * ft) < 0.01 && Math.abs(S.beam - 69.25 * ft) < 0.01, 'Oregon type: 348 ft by 69 1/4 ft');
  assert.ok(Math.abs(S.mastTop - 76 * ft) < 0.01, '76 ft to the top of the military mast');
  const out = B.illinoisOutline(), es = out.map((p) => p[0]), ns = out.map((p) => p[1]);
  assert.ok(Math.abs(Math.max(...es) - Math.min(...es) - S.length) < 0.6 && Math.abs(Math.max(...ns) - Math.min(...ns) - S.beam) < 0.6, 'her outline is her size');
  for (const [e, n] of out) assert.ok(ground(e, n) < 0.193, `her hull at ${e.toFixed(1)},${n.toFixed(1)} stands in the lake`);
  const ship = B.createBattleshipIllinois({ ground });
  assert.equal(ship.searchlights.length, 2);
  const [port, aft] = ship.searchlights;
  assert.ok(port.n > S.n && port.e > S.e, 'the pilot-house light: forward, port side');
  assert.ok(aft.n < S.n && aft.e < S.e, 'the hammock-berthing light: aft, starboard side');
  for (const s of ship.searchlights) assert.ok(s.pitch[0] < 3 && s.sweep >= 90, 'swept the horizon both ways');
  assert.equal(ship.lanterns.lamps.length, 10, 'five double Ardois lanterns');
  const pier = ship.decks[0];
  assert.ok(pier.pts.every(([e, n]) => n > S.n + S.beam / 2), 'her pier on her port (north) side');
  const lit = L.createFairIllumination1893({ doc, ground, extraLamps: [{ ...ship.lanterns, group: 'illinois_lanterns' }], extraSearchlights: ship.searchlights });
  assert.equal(lit.state.groups.searchlights, lights.length + 2, 'her two lights join the night');
  assert.equal(lit.state.groups.illinois_lanterns, 10);
  const zones = L.hallGlowZones(doc, ground);
  assert.ok(zones.halls.length >= 15, `the halls Barrett lights (${zones.halls.length})`);
  const glassParts = doc.fair_districts.flatMap((d) => d.buildings).filter((b) => L.HALL_LAMPS_1893[b.id] != null)
    .flatMap((b) => b.parts).filter((q) => q.style === 'glass').length;
  assert.ok(glassParts >= 5 && zones.roofs.length === glassParts, 'every glass roof of a lit hall (Manufactures, Machinery, Horticulture, ...)');
  const mat = new (await import('three')).MeshStandardMaterial();
  const halls = L.createFairIllumination1893({ doc, ground, hallMaterials: [mat, mat] });
  assert.equal(halls.state.groups.hallsLit, zones.halls.length, 'the halls\u2019 glass patched once');
  assert.ok(L.HALL_LAMPS_1893.horticulture > L.HALL_LAMPS_1893.mines_mining, 'Horticulture (951 sq ft a light) brighter than Mines (1,964)');
  shipLine = `; the Illinois: 2 searchlights, 10 lanterns; ${zones.halls.length} halls and ${zones.roofs.length} glass roofs lit within`;
}
console.log(`fair illumination 1893: ${lamps.length} lamps (${Object.entries(groups).map(([k, v]) => `${k} ${v}`).join(', ')}), ${lights.length} searchlights, ${bridgeLamps.length} bridge lamps${shipLine}`);
