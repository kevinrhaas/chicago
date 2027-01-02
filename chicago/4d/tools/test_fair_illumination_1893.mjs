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

// T-4756: the old plan-height rectangle floated above the two lower wings
// in both fireworks views. Measure every bulb against the drawn masonry,
// independently of the lamp generator's local coordinate system.
{
  const THREE = await import('three');
  const { createCustom } = await import('../renderers/web/js/peristyle-1893.js');
  const gate = doc.fair_districts.flatMap(d => d.buildings).find(b => b.id === 'peristyle');
  const points = L.illuminationLamps({ fair_districts: [{ buildings: [gate] }] }, ground).lamps;
  assert.equal(points.length, groups['cornice:peristyle']);
  const levels = [...new Set(points.map(p => p[1]))].sort((a, b) => a - b);
  assert.equal(levels.length, 2, 'a level colonnade on both banks and a higher central gate');
  assert.ok(levels[1] - levels[0] > 8, 'the long wings sit below the attic cornice');
  for (const detail of ['full', 'light']) {
    const [mesh] = createCustom(gate, ground, null, detail);
    const { index, attributes: { position } } = mesh.geometry;
    const faces = [], probe = new THREE.Triangle();
    for (let i = 0; i < index.count; i += 3) {
      probe.setFromAttributeAndIndices(position, index.getX(i), index.getX(i + 1), index.getX(i + 2));
      // Only continuous trim spans over twenty metres. A nearby statue
      // or a column cannot support a row of lights.
      if (probe.a.distanceToSquared(probe.b) > 400 || probe.b.distanceToSquared(probe.c) > 400
          || probe.c.distanceToSquared(probe.a) > 400) faces.push(probe.clone());
    }
    const nearest = new THREE.Vector3();
    for (const p of points) {
      const bulb = new THREE.Vector3(...p);
      assert.ok(faces.some(f => f.closestPointToPoint(bulb, nearest).distanceTo(bulb) < .075),
        `${detail} Peristyle lamp at ${p} must touch the cornice within 7.5 cm`);
    }
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
}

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

// T-4622: the Basin's line runs ALONG each balustrade. A furnishing's length lies across its bearing
// (fair-furnishings.js turns the piece by -bearing), so the lamps of one length, and the next
// length's first lamp, follow the row of balustrades and never cross it.
{
  const rail = (doc.fair_furnishings ?? []).filter((r) => r[0] === 'balustrade');
  // 95 since the banks follow the plates: nine lengths stood where the photographs show water.
  assert.ok(rail.length > 90, `balustrade lengths (${rail.length})`);
  let along = 0, across = 0;
  for (const [, e, n, , bearing, , width] of rail) {
    const [te, tn] = L.balustradeRun(bearing);
    assert.ok(Math.abs(Math.hypot(te, tn) - 1) < 1e-9);
    // the nearest other length lies off this one's end, not off its face
    let best = null, bd = Infinity;
    for (const o of rail) {
      const d = Math.hypot(o[1] - e, o[2] - n);
      if (d > 0.5 && d < bd) { bd = d; best = o; }
    }
    if (!best || bd > width * 1.4) continue;
    const k = Math.abs(((best[1] - e) * te + (best[2] - n) * tn) / bd);
    if (k > 0.8) along++; else if (k < 0.3) across++;
  }
  assert.ok(along > 20 * Math.max(1, across), `lamp runs follow the balustrades (${along} along, ${across} across)`);
  // and the lamps themselves: each lamp's nearest neighbour is a lamp step away, in a line, with no
  // lamp of the line further than half a length from a balustrade's own centre line
  const step = L.LAMP_STEP.basin;
  let near = 0;
  const sample = basinLamps.filter((_, i) => i % 7 === 0);
  for (const [x, , z] of sample) {
    let d = Infinity;
    for (const [, e, n, , bearing, , width] of rail) {
      const [te, tn] = L.balustradeRun(bearing);
      const de = x - e, dn = -z - n, t = de * te + dn * tn, off = Math.abs(de * tn - dn * te);
      if (Math.abs(t) <= width / 2 + step) d = Math.min(d, off);
    }
    if (d < 1.2) near++;
  }
  assert.ok(near > sample.length * 0.95, `basin lamps lie on their balustrades (${near} of ${sample.length})`);
}

// The Basin's lamp line and the arc posts stand on the Basin's masonry quay where the scene builds it
// (basin-quay-1893.js, T-4612): the balustrades are carried to the wall's line and lifted to its
// terrace, and a lamp line left on the old bank lay hidden under the terrace's paving.
{
  const { basinQuay1893, QUAY_TOP_M } = await import('../renderers/web/js/basin-quay-1893.js');
  const quay = basinQuay1893(doc.fair_furnishings, ground, doc.fair_basin, null, 'full');
  assert.ok(quay.mesh, 'the Basin has its quay');
  const standing = { rows: quay.rows, ground: quay.ground, lampLine: quay.lampLine };
  const on = L.illuminationLamps(doc, ground, standing);
  // one line along the whole of both walls, at the old line's spacing
  const metres = quay.lampLine.reduce((sum, [a, b]) => sum + Math.hypot(a[0] - b[0], a[2] - b[2]), 0);
  assert.ok(metres > 700 && metres < 900, `the line goes round the Basin (${metres.toFixed(0)} m)`);
  assert.ok(Math.abs(on.groups.basin - metres / L.LAMP_STEP.basin - quay.lampLine.length) < quay.lampLine.length / 2, `a lamp every ${L.LAMP_STEP.basin} m (${on.groups.basin} over ${metres.toFixed(0)} m in ${quay.lampLine.length} lengths)`);
  assert.ok(on.groups.basin > groups.basin, 'no fewer lamps than on the surveyed bank');
  const from = on.lamps.length - on.groups.midway - on.groups.basin;
  const line = on.lamps.slice(from, from + on.groups.basin);
  const lifted = line.filter((p) => Math.abs(p[1] - (QUAY_TOP_M + 0.12)) < 1e-6).length;
  assert.ok(lifted > line.length * 0.8, `basin lamps on the quay's coping (${lifted} of ${line.length})`);
  for (const p of line) assert.ok(p[1] >= quay.ground(p[0], -p[2]) - 1e-6, 'no basin lamp under the terrace');
  // an arc post on the terrace burns at its own height over the terrace, not over the bank beneath
  const lit = L.createFairIllumination1893({ doc, ground, standing });
  const posts = lit.meshes.find((x) => x.name === 'context:fair:arc-posts');
  const rows = quay.rows.filter((r) => r[0] === 'lantern' || r[0] === 'globe');
  const raised = rows.map((r, i) => [r, i]).filter(([r]) => quay.ground(r[1], r[2]) > ground(r[1], r[2]) + 0.3);
  for (const [r, i] of raised) assert.ok(Math.abs(posts.instanceMatrix.array[i * 16 + 13] - QUAY_TOP_M) < 1e-6, `post ${i} stands on the terrace`);
  console.log(`  on the quay: ${lifted} of ${line.length} basin lamps on the coping, ${raised.length} arc posts on the terrace`);
}

// T-4622: a glass roof shows its lamps and its bars, not an even sheet; the arc lamps' pools lie on
// the walks (drawn over the walks' own polygon offset) and reach about twice a post's height.
{
  assert.ok(L.HALL_GLOW.between < 0.02 && L.HALL_GLOW.under > 4 * L.HALL_GLOW.between, 'a roof is dark glass between its lamps');
  const mean = L.HALL_GLOW.between + L.HALL_GLOW.under * Math.PI / L.HALL_GLOW.spot;
  assert.ok(mean < 0.03, `mean roof glow ${mean.toFixed(3)} (it was an even 0.1)`);
  // Barrett: 1,048 to 1,964 sq ft a light in the great halls is a lamp every 9.9 to 13.5 m
  const ft2 = (L.HALL_GLOW.lamp_m / 0.3048) ** 2;
  assert.ok(ft2 > 1000 && ft2 < 2000, `one roof lamp to ${ft2.toFixed(0)} sq ft`);
  assert.ok(L.HALL_GLOW.window < 0.3 && L.HALL_GLOW.rise > 0 && L.HALL_GLOW.bays > 0);
  const src = await readFile(new URL('../renderers/web/js/fair-lighting-1893.js', import.meta.url), 'utf8');
  const walks = await readFile(new URL('../renderers/web/js/fair-walks.js', import.meta.url), 'utf8');
  // T-4719: the walks take their offset from WALK_DEPTH_OFFSET, so read its factor too.
  const walkOffset = Math.min(...[...walks.matchAll(/(?:polygonOffsetFactor|\bfactor):\s*(-?[\d.]+)/g)].map((m) => +m[1]));
  assert.ok(Number.isFinite(walkOffset) && L.ARC_POOL.offset < walkOffset, `the pool (${L.ARC_POOL.offset}) is drawn over the walk (${walkOffset})`);
  assert.match(src, /polygonOffsetFactor: ARC_POOL\.offset/);
  assert.match(src, /roofUp/);
  assert.ok(L.ARC_POOL.reach >= 1.8 && L.ARC_POOL.reach <= 2.5 && L.ARC_POOL.most_m <= 14);
  const m = new (await import('three')).MeshStandardMaterial();
  const lit = L.createFairIllumination1893({ doc, ground, hallMaterials: [m] });
  const pools = lit.meshes.find((x) => x.name === 'context:fair:arc-posts');
  assert.ok(pools.material.polygonOffset && pools.material.polygonOffsetFactor === L.ARC_POOL.offset);
  const im = pools.instanceMatrix.array;
  let widest = 0; for (let i = 0; i < pools.count; i++) widest = Math.max(widest, im[i * 16]);
  assert.ok(widest > 10 && widest <= L.ARC_POOL.most_m + 1e-6, `widest pool ${widest.toFixed(1)} m`);
  assert.match(m.customProgramCacheKey(), /1893-hall-glow-4-/);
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
// T-4441: the Wooded Island's 130 lamps (Barrett p. 8), 101 posts along its main paths and the other 29
// along its lesser ones, stand beside the walks, clear of every building, their coloured globes lit with the
// rest of the grounds.
{
  const I = await import('../renderers/web/js/island-lamps-1893.js');
  const { ISLAND_LAMP_POSTS_1893: posts } = await import('../renderers/web/js/island-lamps-1893-data.js');
  assert.equal(posts.length, 130, 'Barrett: 130 lamps, 101 of them on posts in the main paths');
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
  const gaps = posts.slice(1, 101).map((p, i) => Math.hypot(p[0] - posts[i][0], p[1] - posts[i][1]));
  assert.ok(gaps.filter((g) => g < 30).length > 90, 'about thirty feet apart along the paths');
  assert.equal(I.ISLAND_POST.base, 18 * 0.0254); assert.ok(Math.abs(I.ISLAND_POST.lamp - 2.39) < 0.1, 'a lamp at about 7.8 ft');
  const island = I.createIslandLamps({ ground });
  assert.equal(island.meshes[0].count, 130); assert.equal(island.lamps.length, 130);
  for (const detail of ['full', 'light']) {
    const lit = L.createFairIllumination1893({ doc, ground, detail, extraLamps: { lamps: island.lamps, tints: island.tints, group: 'wooded_island' } });
    assert.equal(lit.state.groups.wooded_island, 130, `${detail}: every island lamp lit`);
  }
}
// T-4441: the battleship Illinois's lights (Barrett pp. 453-456) hung on the ship naval-1893.js draws
// (T-4439): her two searchlights where Barrett puts them (pilot-house port, hammock berthing aft
// starboard) sweeping low, her ten Ardois lamps on the mast's port side, and both joined to the night;
// and the halls' own lamps through their windows and glass roofs (pp. 36-39).
let shipLine = '';
{
  const I = await import('../renderers/web/js/illinois-lights-1893.js');
  // her frame as naval-1893.js draws her: centre, bow heading (e, n), main deck over the water
  const { ILLINOIS: ship } = await import('../renderers/web/js/naval-1893.js');
  const lightsOn = I.illinoisSearchlights(ship), lanterns = I.illinoisLanterns(ship);
  assert.equal(lightsOn.length, 2);
  const [port, aft] = lightsOn, [he, hn] = ship.heading;
  const along = (s) => (s.e - ship.e) * he + (s.n - ship.n) * hn, side = (s) => -(s.e - ship.e) * hn + (s.n - ship.n) * he;
  assert.ok(along(port) > 0 && side(port) > 0, 'the pilot-house light: forward, port side');
  assert.ok(along(aft) < 0 && side(aft) < 0, 'the hammock-berthing light: aft, starboard side');
  for (const s of lightsOn) assert.ok(s.pitch[0] < 3 && s.sweep >= 90 && s.y > ship.deck, 'swept the horizon both ways, from above her deck');
  assert.equal(lanterns.lamps.length, 10, 'five double Ardois lanterns');
  const ys = lanterns.lamps.map((p) => p[1]);
  assert.ok(Math.max(...ys) - Math.min(...ys) > 4 * 10 * 0.3048, 'hung at ten-foot intervals');
  // The Ardois lanterns spell in the Army and Navy code, top downward, red "1" and white "2".
  const ardois = I.illinoisArdois(ship), shown = (c) => c[0] + c[1] + c[2] > 0;
  const { shows } = I.ardoisTimeline();
  assert.equal(shows.map((s) => s.letter).join(''), 'ILLINOISUNITEDSTATESNAVYWELCOME', 'her name, the Navy, a welcome');
  for (const s of shows.slice(0, 8)) {
    const lit = ardois.signal(s.start + .1);
    for (let k = 0; k < 5; k++) {
      const f = s.figures[k];
      assert.equal(shown(lit[2 * k]), f === '1', `${s.letter}: lantern ${k + 1} red for "1"`);
      assert.equal(shown(lit[2 * k + 1]), f === '2', `${s.letter}: lantern ${k + 1} white for "2"`);
    }
    assert.ok(!ardois.signal(s.end + .1).some(shown), `${s.letter}: dark before the next letter`);
  }
  assert.equal(I.ARMY_NAVY_CODE.A, '22'); assert.equal(I.ARMY_NAVY_CODE.B, '2112');
  // Her 350 lamps inside show at the side lights naval-1893.js draws along both sides.
  const { illinoisHalf } = await import('../renderers/web/js/naval-1893.js');
  const sides = I.illinoisSideLights(ship, illinoisHalf);
  assert.ok(sides.lamps.length >= 40 && sides.lamps.length <= 60, `a lamp at each side light (${sides.lamps.length})`);
  assert.equal(sides.lamps.filter((p) => -(p[0] - ship.e) * hn + (-p[2] - ship.n) * he > 0).length, sides.lamps.length / 2, 'as many to port as to starboard');
  const lit = L.createFairIllumination1893({ doc, ground, extraLamps: [{ ...ardois, group: 'illinois_lanterns' }, { ...sides, group: 'illinois_side_lights' }], extraSearchlights: lightsOn });
  assert.equal(lit.state.groups.searchlights, lights.length + 2, 'her two lights join the night');
  assert.equal(lit.state.groups.illinois_lanterns, 10);
  assert.equal(lit.state.groups.illinois_side_lights, sides.lamps.length);
  // ...and the drawn lamps follow the signal on a lit evening
  const pts = lit.meshes.find((m) => m.name === 'context:fair:illumination-lamps'), tint = pts.geometry.getAttribute('aTint');
  const first = pts.geometry.getAttribute('position').count - sides.lamps.length - 10;
  const read = () => Array.from({ length: 10 }, (_, i) => tint.getX(first + i) + tint.getY(first + i) > 0 ? 1 : 0).join('');
  const seen = new Set();
  for (let k = 0; k < 120; k++) { lit.update(.1, -10, '21:30', '1893-07-04'); seen.add(read()); }
  assert.ok(seen.size >= 4, `the lanterns change as they spell (${[...seen].join(' ')})`);
  const zones = L.hallGlowZones(doc, ground);
  assert.ok(zones.halls.length >= 15, `the halls Barrett lights (${zones.halls.length})`);
  const glassParts = doc.fair_districts.flatMap((d) => d.buildings).filter((b) => L.HALL_LAMPS_1893[b.id] != null)
    .flatMap((b) => b.parts).filter((q) => q.style === 'glass').length;
  assert.ok(glassParts >= 5 && zones.roofs.length === glassParts, 'every glass roof of a lit hall (Manufactures, Machinery, Horticulture, ...)');
  const mat = new (await import('three')).MeshStandardMaterial();
  const halls = L.createFairIllumination1893({ doc, ground, hallMaterials: [mat, mat] });
  assert.equal(halls.state.groups.hallsLit, zones.halls.length, 'the halls\u2019 glass patched once');
  assert.ok(L.HALL_LAMPS_1893.horticulture > L.HALL_LAMPS_1893.mines_mining, 'Horticulture (951 sq ft a light) brighter than Mines (1,964)');
  shipLine = `; the Illinois: 2 searchlights, 10 Ardois lanterns spelling, ${sides.lamps.length} side lights; ${zones.halls.length} halls and ${zones.roofs.length} glass roofs lit within`;
}
console.log(`fair illumination 1893: ${lamps.length} lamps (${Object.entries(groups).map(([k, v]) => `${k} ${v}`).join(', ')}), ${lights.length} searchlights, ${bridgeLamps.length} bridge lamps${shipLine}`);
