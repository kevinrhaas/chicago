import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writePlaces } from './write_places.mjs';
import { checkMatterPak } from '../renderers/web/portal/places-preflight.js';
import { placeRecord, walkGrid } from '../renderers/web/js/places.js';
import { furniturePlacements, readFurnitureCatalog } from '../renderers/web/js/places-furniture-data.js';
import './test_places_cleanup_replay.mjs';

const slug = 'scan-test';
const record = {
  version: 1, slug, title: 'Scan & room', model: 'place.glb', mobileModel: 'place-mobile.glb',
  source: { type: 'matterpak', credit: 'Test' },
  spawn: { local_e: -0.9, local_n: 0.1, yaw_deg: 0 },
  walk: { east: -1, north: 0, cell: 0.2, columns: 4, rows: 1, floor_mm: [0, null, 0, 0] },
};
const terrain = walkGrid(record.walk);
assert.equal(terrain.walkHeight(-0.9, 0.1), 0);
assert.equal(terrain.walkHeight(-0.7, 0.1), Infinity);
assert.equal(terrain.walkSegment(-0.9, 0.1, -0.5, 0.1, 0.28), false, 'a sprint cannot cross a gap');
assert.equal(terrain.walkSegment(-0.51, 0.1, -0.21, 0.1, 0.28), true, 'clear floor connects');
assert.throws(() => placeRecord({ ...record, spawn: { ...record.spawn, local_e: -0.7 } }, slug), /entry/);
assert.throws(() => placeRecord({ ...record, model: '../file.glb' }, slug), /model/);

const table = { id: 'table', name: 'Table', description: 'A table standing in the passage.',
  bounds: { min: [1.15, 0.05, 0.1], max: [1.35, 0.45, 0.8] } };
const chair = { ...table, id: 'chair', name: 'Chair' };
const sign = { ...table, id: 'sign', name: 'Sign',
  bounds: { min: [0.2, 0.4, 1], max: [0.8, 0.4, 1.8] } };
assert.deepEqual(placeRecord({ ...record, objects: [sign] }, slug).objects, [sign]);
assert.throws(() => placeRecord({ ...record, objects: [{ ...sign,
  bounds: { min: [0.2, 0.4, 1], max: [0.2, 0.4, 1.8] } }] }, slug), /bounds/);
const rooms = {
  ...record,
  spawn: { local_e: 0.25, local_n: 0.25, yaw_deg: 90 },
  objects: [table, chair],
  walk: {
    east: 0, north: 0, cell: 0.5, columns: 8, rows: 1,
    floor_mm: [0, 0, null, null, null, null, null, null],
    shell_mm: [0, 0, 0, 0, 0, 400, null, 0],
    object_blocks: [{ id: 'table', spans: [2, 1] }, { id: 'chair', spans: [2, 1] }],
  },
};
const roomWalk = walkGrid(placeRecord(rooms, slug).walk, { spawn: rooms.spawn });
const front = { e: 0.25, n: 0.25 };
const rear = { e: 2.25, n: 0.25 };
assert.equal(roomWalk.walkSegment(front.e, front.n, rear.e, rear.n, 0.28), false);
assert.ok(roomWalk.approachObject(table, front), 'Go To finds an approach on the entry side');
const assetPastDoor = { ...table, bounds: { min: [1.9, 0.05, 0.1], max: [2.1, 0.45, 0.8] } };
roomWalk.applyObjectVisibility(['table'], front);
assert.equal(roomWalk.walkHeight(1.25, 0.25), Infinity, 'a visible overlapping chair still blocks');
roomWalk.applyObjectVisibility(['table', 'chair'], front);
assert.ok(roomWalk.walkSegment(front.e, front.n, rear.e, rear.n, 0.28), 'cleared passage reaches the rear');
assert.ok(roomWalk.approachObject(assetPastDoor, rear), 'Go To finds an approach after the passage opens');
assert.equal(roomWalk.walkHeight(2.75, 0.25), Infinity, 'a high step still cuts off the next cell');
assert.equal(roomWalk.walkHeight(3.25, 0.25), Infinity, 'the structural wall remains blocked');
assert.equal(roomWalk.walkSegment(rear.e, rear.n, 3.75, 0.25, 0.28), false, 'a sprint cannot cross a wall to a floor island');
const assetBeyondWall = { ...table, bounds: { min: [3.6, 0.1, 0.1], max: [3.9, 0.4, 0.8] } };
assert.equal(roomWalk.approachObject(assetBeyondWall, rear), null, 'Go To cannot select an approach through the wall');
const gapApproach = roomWalk.approachObject(assetBeyondWall, rear, 1.68,
  (from, to) => from[2] === 1.68 && to[0] > 3.6);
assert.ok(gapApproach && gapApproach.local_e < 2.5, 'a visible object beyond a floor gap uses a real reachable stance');
assert.equal(roomWalk.approachObject(assetBeyondWall, rear, 1.68, (from, to) => !(from[0] < 3 && to[0] > 3)), null,
  'a solid wall blocks every eye-level sight line');
assert.equal(roomWalk.applyObjectVisibility([], { e: 1.25, n: 0.25 }), false, 'restore cannot occupy the visitor cell');
assert.equal(roomWalk.applyObjectVisibility([], rear), false, 'restore cannot strand a visitor in the rear');
assert.equal(roomWalk.walkHeight(rear.e, rear.n), 0, 'rejected restores preserve the walkable floor');
assert.equal(roomWalk.applyObjectVisibility([], front), true, 'restore works from the entrance side');
assert.equal(roomWalk.walkHeight(1.25, 0.25), Infinity, 'a successful restore blocks the passage again');
assert.throws(() => placeRecord({ ...rooms, walk: { ...rooms.walk,
  object_blocks: [{ id: 'table', spans: [6, 1] }] } }, slug), /span/);
assert.throws(() => placeRecord({ ...rooms, walk: { ...rooms.walk,
  object_blocks: [{ id: 'unknown', spans: [2, 1] }] } }, slug), /collision/);

const corridor = {
  east: 0, north: 0, cell: 1, columns: 7, rows: 3,
  floor_mm: [0, 0, null, null, null, 0, 0, ...Array(14).fill(0)],
  shell_mm: Array(21).fill(0),
  object_blocks: [{ id: 'bench', spans: [2, 3] }],
};
const arrangementWalk = walkGrid(corridor, { spawn: { local_e: 0.5, local_n: 0.5 } });
const stops = [{ name: 'rear room', at: [6.5, 0.5] }];
assert.deepEqual(arrangementWalk.previewLayout({ stops }).blocked, []);
const turned = arrangementWalk.previewLayout({
  stops, transforms: new Map([['bench', { pivot: [2.5, 0.5], rotation: 90 }]]),
});
assert.deepEqual(turned.blocked, ['rear room'], 'turning the bench can block the whole aisle');
assert.ok(turned.entryOpen);
assert.equal(arrangementWalk.walkHeight(2.5, 1.5), 0, 'checking a draft preserves the visitor grid');
arrangementWalk.setDraftFloor(turned);
assert.equal(arrangementWalk.walkHeight(2.5, 1.5), Infinity, 'walking the draft collides with the turned bench');
assert.equal(arrangementWalk.walkSegment(1.5, 1.5, 3.5, 1.5, 0.28), false);
arrangementWalk.setDraftFloor(null);
assert.equal(arrangementWalk.walkSegment(1.5, 1.5, 3.5, 1.5, 0.28), true, 'leaving a draft restores visitor walking');
const movedBench = arrangementWalk.previewLayout({
  stops, transforms: new Map([['bench', { pivot: [2.5, 0.5], move: [0, 1] }]]),
});
assert.equal(movedBench.floor[3], 0, 'translation reopens the previous footprint');
assert.equal(movedBench.floor[10], null, 'the new footprint blocks movement');
assert.equal(arrangementWalk.previewLayout({ hiddenIds: ['bench'], stops }).floor[3], 0);
assert.equal(terrain.previewLayout({ stops }).available, false, 'legacy packages cannot simulate a draft layout');

execFileSync('python3', ['-B', fileURLToPath(new URL('./test_matterpak_scan.py', import.meta.url))], { stdio: 'inherit' });

const wine = new URL('../places/packages/wine-store/', import.meta.url);
const readWine = (name) => JSON.parse(readFileSync(new URL(name, wine), 'utf8'));
const cleaned = placeRecord(readWine('place.json'), 'wine-store');
const recipe = readWine('cleanup-recipe.json');
assert.equal(cleaned.source.sha256, recipe.sourceSha256);
assert.equal(cleaned.cleanup.sha256, createHash('sha256').update(readFileSync(new URL('cleanup-recipe.json', wine))).digest('hex'));
assert.deepEqual(cleaned.objects.map(({ id }) => id), recipe.objects.filter((item) => item.catalog).map(({ id }) => id));
assert.throws(() => placeRecord({ ...cleaned, objects: [cleaned.objects[0], cleaned.objects[0]] }, 'wine-store'), /object/);
const floor = walkGrid(cleaned.walk, { spawn: cleaned.spawn });
const visibilityCases = [{ label: 'Furnished store', hidden: [] }];
if (cleaned.walk.shell_mm) {
  assert.ok(cleaned.walk.shell_mm.some((mm, i) => mm !== null && cleaned.walk.floor_mm[i] === null),
    'clearing the store opens floor that is blocked by movable objects');
  visibilityCases.push({ label: 'Empty store', hidden: cleaned.objects.map(({ id }) => id) });
}
for (const { label, hidden } of visibilityCases) {
  assert.equal(floor.applyObjectVisibility(hidden), true, label);
  for (const stop of recipe.route) assert.ok(Number.isFinite(floor.walkHeight(...stop.at)), `${label}: ${stop.name}`);
  assert.equal(floor.walkSegment(-16.575, -1.625, -18.975, -1.625, 0.28), false,
    `${label}: the wall between rear rooms must block a straight crossing`);
}

const root = mkdtempSync(path.join(os.tmpdir(), 'chicago-places-'));
try {
  execFileSync('python3', ['-B', 'tools/places/private/test_fixture.py', root]);
  const upload = name => new Blob([readFileSync(path.join(root, name))]);
  assert.deepEqual(await checkMatterPak(upload('cedar.zip')), {
    mesh: 'fixture.obj', vertices: 32, triangles: 17, textures: 5,
  });
  await assert.rejects(checkMatterPak(upload('incomplete.zip')), /missing file.*floor.jpg/);
  const site = path.join(root, '4d');
  const dest = path.join(root, 'places');
  const imports = path.join(root, 'imports');
  const scan = path.join(imports, slug);
  const write = (file, value) => writeFileSync(path.join(scan, file), value);
  const read = (...parts) => readFileSync(path.join(root, ...parts), 'utf8');
  mkdirSync(path.join(site, 'walk'), { recursive: true });
  mkdirSync(scan, { recursive: true });
  copyFileSync(new URL('../renderers/web/index.html', import.meta.url), path.join(site, 'walk/index.html'));
  write('place.json', JSON.stringify(record));
  write('place.glb', 'desktop');
  write('place-mobile.glb', 'phone');
  write('place.blend', 'source');
  write('thumbnail.webp', 'image');
  assert.deepEqual(writePlaces(site, { imports }), []);
  assert.match(read('places', 'index.html'), /No scans are available/);
  assert.ok(!existsSync(path.join(dest, slug)));

  assert.deepEqual(writePlaces(site, { imports, privatePreview: true }), [slug]);
  const preview = readFurnitureCatalog(JSON.parse(read('4d', 'places', '_furniture', 'catalog.json')));
  const bench = preview.find(piece => piece.id === 'period-bench');
  assert.equal(bench.mediaUrl, undefined);
  assert.equal(bench.turn, 90);
  assert.equal(createHash('sha256').update(readFileSync(path.join(site, 'places/_furniture', bench.model))).digest('hex'), bench.sha256);
  const catalog = read('places', 'index.html');
  assert.match(catalog, /href="\.\.\/places\/scan-test\/" data-place-entry/);
  assert.match(catalog, /src="\.\.\/4d\/places\/scan-test\/thumbnail.webp"/);
  assert.match(catalog, /Scan &amp; room/);
  for (const markup of [catalog, read('4d', 'places', 'index.html')]) {
    assert.doesNotMatch(markup, /id="(?:preview|early-cloud|preview-mac|preview-pc)"/);
    // Owner, 2026-12-07: the launcher hides its Places link; the Places page still shows Years.
    assert.match(markup, /<a class="tool" href="\.\/"><span>Years<\/span><\/a>/);
    assert.doesNotMatch(markup, /href="places\/"/);
  }
  assert.match(readFileSync(new URL('../renderers/web/portal/index.html', import.meta.url), 'utf8'),
    /<a class="tool" href="places\/" hidden><span>Places<\/span><\/a>/,
    'the launcher keeps its Places link, hidden (owner, 2026-12-07)');
  const page = read('places', slug, 'index.html');
  assert.match(page, /<base href="\.\.\/\.\.\/4d\/walk\/">/);
  assert.match(page, /\.\/js\/places-viewer\.js/);
  assert.doesNotMatch(page, /src="\.\/js\/main\.js"/);
  assert.match(page, /id="place-all" href="\.\.\/\.\.\/places\/"><strong>All places/);
  const placesCss = readFileSync(new URL('../renderers/web/css/places.css', import.meta.url), 'utf8');
  assert.match(placesCss, /\.nav-choices \{ grid-template-columns: repeat\(2,/,
    'Places Home gives its two actions the full row');
  const viewer = readFileSync(new URL('../renderers/web/js/places-viewer.js', import.meta.url), 'utf8');
  assert.match(viewer, /id: 'home'[^\n]*panel: 'nav-home'/,
    'Places registers the real Home panel instead of creating an empty second screen');
  assert.match(read('4d', 'places', slug, 'index.html'), /<base href="\.\.\/\.\.\/walk\/">/);
  assert.equal(read('4d', 'places', slug, 'place-mobile.glb'), 'phone');
  assert.ok(!existsSync(path.join(site, 'places', slug, 'place.blend')));
  assert.ok(!existsSync(path.join(dest, slug, 'place.glb')));

  // A later public build cannot carry over a private preview.
  assert.deepEqual(writePlaces(site, { imports }), []);
  assert.ok(!existsSync(path.join(site, 'places', slug)));
  write('place.json', JSON.stringify({ ...record, source: { ...record.source, license: 'Test permission' } }));
  assert.deepEqual(writePlaces(site, { imports }), [slug]);
  assert.equal(read('4d', 'places', slug, 'place.glb'), 'desktop');
  const gallery = readFurnitureCatalog(JSON.parse(read('4d', 'places', '_furniture', 'catalog.json')));
  const period = gallery.filter(piece => piece.mediaUrl);
  assert.equal(period.length, 12);
  for (const piece of period) {
    assert.ok(existsSync(path.join(site, 'places/_furniture', piece.thumbnail)));
    assert.ok(!existsSync(path.join(site, 'places/_furniture', piece.model)), 'use existing hosted models');
    assert.ok(piece.provenance.credit && piece.provenance.source);
    assert.throws(() => readFurnitureCatalog({ version: 1, pieces: [{ ...piece, mediaUrl: 'https://invalid/model.glb' }] }));
  }
  const permitted = { ...record, source: { ...record.source, license: 'Test permission' } };
  const desktopParts = { count: 2, bytes: 7, sha256: createHash('sha256').update('desktop').digest('hex') };
  write('place.json', JSON.stringify({ ...permitted, desktopParts }));
  rmSync(path.join(scan, 'place.glb'));
  write('place.glb.part-00', 'desk');
  write('place.glb.part-01', 'top');
  assert.deepEqual(writePlaces(site, { imports }), [slug]);
  assert.equal(read('4d', 'places', slug, 'place.glb'), 'desktop');
  const reviewed = { ...permitted, desktopParts, objects: [table],
    source: { ...permitted.source, sha256: 'a'.repeat(64) },
    cleanupReview: { model: 'place-review.glb', objects: [table.id],
      stops: [{ name: 'Entry', at: [-0.9, 0.1] }],
      surfaces: [{ id: 'entry-floor', name: 'Entry floor', plane: 'xy', center: [-0.9, 0.1, 0] }] } };
  assert.throws(() => placeRecord({ ...reviewed,
    cleanupReview: { ...reviewed.cleanupReview, objects: ['missing'] } }, slug), /cleanup review/);
  const groupedReview = { ...reviewed.cleanupReview,
    surfaceGroups: [{ id: 'floor', name: 'Floor', patches: ['entry-floor'] }] };
  assert.equal(placeRecord({ ...reviewed, cleanupReview: groupedReview }, slug).cleanupReview.surfaceGroups.length, 1);
  assert.throws(() => placeRecord({ ...reviewed, cleanupReview: { ...groupedReview,
    surfaceGroups: [{ id: 'floor', name: 'Floor', patches: ['missing'] }] } }, slug), /surface group/);
  assert.throws(() => placeRecord({ ...reviewed,
    cleanupReview: { ...reviewed.cleanupReview, surfaces: [{ ...reviewed.cleanupReview.surfaces[0], id: table.id }] } }, slug), /cleanup surface/);
  write('place.json', JSON.stringify(reviewed));
  assert.throws(() => writePlaces(site, { imports }), /Missing place-review.glb/);
  assert.equal(read('4d', 'places', slug, 'place.glb'), 'desktop', 'a missing review asset keeps the working site');
  write('place-review.glb', 'original review meshes');
  assert.deepEqual(writePlaces(site, { imports }), [slug]);
  assert.equal(read('4d', 'places', slug, 'place-review.glb'), 'original review meshes');
  const reviewModel = 'original review meshes';
  const parts = { count: 2, bytes: reviewModel.length, sha256: createHash('sha256').update(reviewModel).digest('hex') };
  write('place.json', JSON.stringify({ ...reviewed, cleanupReview: { ...reviewed.cleanupReview, parts } }));
  rmSync(path.join(scan, 'place-review.glb'));
  write('place-review.glb.part-00', 'original ');
  write('place-review.glb.part-01', 'review meshes');
  assert.deepEqual(writePlaces(site, { imports }), [slug]);
  assert.equal(read('4d', 'places', slug, 'place-review.glb'), reviewModel);
  write('place-review.glb.part-00', 'tampered ');
  assert.throws(() => writePlaces(site, { imports }), /fail verification/);
  assert.equal(read('4d', 'places', slug, 'place-review.glb'), reviewModel);
  write('place-review.glb.part-00', 'original ');
  write('place.glb.part-01', 'tampered');
  assert.throws(() => writePlaces(site, { imports }), /fail verification/);
  assert.equal(read('4d', 'places', slug, 'place.glb'), 'desktop', 'failed publication keeps the working site');

  write('place.glb.part-01', 'top');
  const furniture = path.join(root, 'furniture');
  mkdirSync(furniture);
  const json = Buffer.from('{"asset":{"version":"2.0"}}'.padEnd(28));
  const glb = Buffer.alloc(20 + json.length);
  glb.write('glTF');
  glb.writeUInt32LE(2, 4);
  glb.writeUInt32LE(glb.length, 8);
  glb.writeUInt32LE(json.length, 12);
  glb.write('JSON', 16);
  json.copy(glb, 20);
  const piece = { id: 'test-chair', name: 'Test chair', category: 'Seating', description: 'A fixture for publication.',
    model: 'test-chair.glb', footprint: [0.7, 0.6], height: 0.8, bytes: glb.length,
    sha256: createHash('sha256').update(glb).digest('hex'), provenance: { credit: 'Test fixture' } };
  const catalogRecord = { version: 1, pieces: [piece] };
  writeFileSync(path.join(furniture, 'catalog.json'), JSON.stringify(catalogRecord));
  writeFileSync(path.join(furniture, piece.model), glb);
  const recipeSha256 = 'b'.repeat(64);
  write('place.json', JSON.stringify({ ...reviewed, cleanup: { sha256: recipeSha256 },
    cleanupReview: { ...reviewed.cleanupReview, parts } }));
  const instance = { id: 'furniture-instance', catalogId: piece.id, at: [-0.3, 0.1], rotation: 15 };
  const arrangement = { version: 1, sourceSha256: reviewed.source.sha256, recipeSha256,
    decisions: { table: 'remove' }, placements: [instance] };
  write('furnished-plan.json', JSON.stringify(arrangement));
  assert.deepEqual(furniturePlacements(undefined, [piece]), [], 'older plans have no shared furniture');
  assert.throws(() => furniturePlacements([instance, instance], [piece]), /placement/);
  assert.throws(() => furniturePlacements([{ ...instance, id: 'furniture-test--chair' }], [piece]), /placement/);
  assert.throws(() => furniturePlacements([{ ...instance, catalogId: 'unknown' }], [piece]), /placement/);

  assert.deepEqual(writePlaces(site, { imports, furniture }), [slug]);
  for (const placePage of [read('places', slug, 'index.html'), read('4d', 'places', slug, 'index.html')]) {
    assert.match(placePage, /data-furniture-catalog="\.\.\/places\/_furniture\/catalog\.json"/);
    assert.match(placePage, /data-furnished-plan="furnished-plan\.json"/);
  }
  assert.deepEqual(JSON.parse(read('4d', 'places', slug, 'furnished-plan.json')), arrangement);
  assert.deepEqual(JSON.parse(read('4d', 'places', '_furniture', 'catalog.json')), catalogRecord);
  assert.deepEqual(readFileSync(path.join(site, 'places', '_furniture', piece.model)), glb);
  assert.ok(!existsSync(path.join(dest, '_furniture')), 'both entry routes share one furniture library');
  write('furnished-plan.json', JSON.stringify({ ...arrangement, recipeSha256: 'c'.repeat(64) }));
  assert.throws(() => writePlaces(site, { imports, furniture }), /furnished plan/);
  write('furnished-plan.json', JSON.stringify(arrangement));
  writeFileSync(path.join(furniture, piece.model), Buffer.alloc(glb.length));
  assert.throws(() => writePlaces(site, { imports, furniture }), /furniture model fails verification/);
  assert.deepEqual(JSON.parse(read('4d', 'places', slug, 'furnished-plan.json')), arrangement);
  if (cleaned.cleanupReview?.delivery === 'repository') {
    assert.ok(writePlaces(site).includes('wine-store'));
    assert.match(read('4d', 'places', 'wine-store', 'index.html'),
      /data-review-base="https:\/\/raw\.githubusercontent\.com\/kevinrhaas\/chicago\/[a-f0-9]{40}\/chicago\/4d\/places\/packages\/wine-store\/"/);
    assert.ok(!existsSync(path.join(site, 'places', 'wine-store', 'place-review.glb')));
    assert.ok(!existsSync(path.join(site, 'places', 'wine-store', 'place-review.glb.part-00')));
  }
  const aonSource = readFileSync(new URL('../places/packages/aon-lobby/place.json', import.meta.url), 'utf8');
  const aon = JSON.parse(aonSource);
  assert.equal(placeRecord(aon, 'aon-lobby').assetDelivery, 'repository');
  assert.throws(() => placeRecord({ ...aon, modelIntegrity: {} }, 'aon-lobby'), /model integrity/);
  assert.throws(() => placeRecord({ ...aon, desktopParts: { ...aon.desktopParts, count: 1 } }, 'aon-lobby'),
    /asset delivery/);
  const aonPage = read('4d', 'places', 'aon-lobby', 'index.html');
  const modelBase = /data-model-base="(https:\/\/raw\.githubusercontent\.com\/kevinrhaas\/chicago\/[a-f0-9]{40}\/chicago\/4d\/places\/packages\/aon-lobby\/)"/.exec(aonPage)?.[1];
  assert.ok(modelBase, 'Aon records its exact repository model revision');
  assert.ok(aonPage.includes('data-review-base="' + modelBase + '"'));
  assert.equal(read('4d', 'places', 'aon-lobby', 'place.json'), aonSource);
  for (const file of [aon.model, aon.mobileModel, aon.cleanupReview.model, aon.model + '.part-00']) {
    assert.ok(!existsSync(path.join(site, 'places', 'aon-lobby', file)), file + ' stays out of the site payload');
  }
} finally {
  rmSync(root, { recursive: true, force: true });
}
console.log('Places: asset gate, both launch routes and collision grid passed');

if (process.argv.includes('--browser')) await import('./places/check_published_browser.mjs');
