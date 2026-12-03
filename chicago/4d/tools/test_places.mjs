import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { writePlaces } from './write_places.mjs';
import { placeRecord, walkGrid } from '../renderers/web/js/places.js';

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
execFileSync('python3', ['-B', new URL('./test_matterpak_scan.py', import.meta.url).pathname], { stdio: 'inherit' });

const wine = new URL('../places/packages/wine-store/', import.meta.url);
const readWine = (name) => JSON.parse(readFileSync(new URL(name, wine), 'utf8'));
const cleaned = placeRecord(readWine('place.json'), 'wine-store');
const recipe = readWine('cleanup-recipe.json');
assert.equal(cleaned.source.sha256, recipe.sourceSha256);
assert.equal(cleaned.cleanup.sha256, createHash('sha256').update(readFileSync(new URL('cleanup-recipe.json', wine))).digest('hex'));
assert.deepEqual(cleaned.objects.map(({ id }) => id), recipe.objects.filter((item) => item.catalog).map(({ id }) => id));
assert.throws(() => placeRecord({ ...cleaned, objects: [cleaned.objects[0], cleaned.objects[0]] }, 'wine-store'), /object/);
const floor = walkGrid(cleaned.walk);
for (const stop of recipe.route) assert.ok(Number.isFinite(floor.walkHeight(...stop.at)), stop.name);
assert.equal(floor.walkSegment(-16.575, -1.625, -18.975, -1.625, 0.28), false,
  'the wall between rear rooms must block a straight crossing');

const root = mkdtempSync(path.join(os.tmpdir(), 'chicago-places-'));
try {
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
  const catalog = read('places', 'index.html');
  assert.match(catalog, /href="\.\.\/places\/scan-test\/" data-place-entry/);
  assert.match(catalog, /src="\.\.\/4d\/places\/scan-test\/thumbnail.webp"/);
  assert.match(catalog, /Scan &amp; room/);
  for (const markup of [catalog, read('4d', 'places', 'index.html')]) {
    assert.doesNotMatch(markup, /id="(?:preview|early-cloud|preview-mac|preview-pc)"/);
  }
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
  const permitted = { ...record, source: { ...record.source, license: 'Test permission' } };
  const desktopParts = { count: 2, bytes: 7, sha256: createHash('sha256').update('desktop').digest('hex') };
  write('place.json', JSON.stringify({ ...permitted, desktopParts }));
  rmSync(path.join(scan, 'place.glb'));
  write('place.glb.part-00', 'desk');
  write('place.glb.part-01', 'top');
  assert.deepEqual(writePlaces(site, { imports }), [slug]);
  assert.equal(read('4d', 'places', slug, 'place.glb'), 'desktop');
  write('place.glb.part-01', 'tampered');
  assert.throws(() => writePlaces(site, { imports }), /fail verification/);
  assert.equal(read('4d', 'places', slug, 'place.glb'), 'desktop', 'failed publication keeps the working site');
} finally {
  rmSync(root, { recursive: true, force: true });
}
console.log('Places: asset gate, both launch routes and collision grid passed');

if (process.argv.includes('--browser')) await import('./places/check_published_browser.mjs');
