/**
 * T-4009. Compare the Light map's canvas commands with the polygon map's.
 *   node tools/test_1871_context_memory.mjs
 * Add --expose-gc before the filename to report retained Node memory on the
 * source city, before scene-specific drops. Heap sizes vary with V8 and CPU.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CityPlacement, compactHousePaths, mapFootprints } from '../renderers/web/js/city-footprints-1871.js';
import { surfaceIndex } from '../renderers/web/js/surface-index-1871.js';
import { roadHeightOf } from '../renderers/web/js/town-1871.js';

const road = { kind: 'road', a: [-132, -3], b: [132, -3], width_m: 4, y: 3.231 };
const ramp = { kind: 'walk', a: [-8, -3], b: [8, -3], width_m: 2, y: 4, y1: 12, clear_below_m: 2 };
const crossing = { ...road, a: [-70, -73], b: [70, 67], y: 3.55 };
const ribbons = [road, ramp, crossing];
const feet = surfaceIndex(ribbons, 64);
const wheels = roadHeightOf([...ribbons, { ...road, b: road.a }]);
assert.equal(feet.heightAt(0, -3), 8);
assert.equal(feet.heightAt(0, -3, 6.799), crossing.y);
assert.equal(feet.heightAt(0, -3, 6.801), 8);
assert.equal(feet.heightAt(8, -3), 12);
assert.equal(wheels(0, -3), crossing.y);
assert.equal(wheels(-64, -67), crossing.y);
assert.equal(wheels(130, -1), road.y);
assert.equal(wheels(130, -1 + 1e-9), null);
assert.equal(feet.heightAt(130, -1 + 1e-9), road.y);
assert.equal(feet.heightAt(130, -1 + 2e-8), null);
assert.equal(feet.heightAt(-132, -3), road.y);
assert.ok(feet.cells > 0);
feet.clear();
assert.equal(feet.cells, 0);
assert.equal(feet.heightAt(0, -3), null);
assert.throws(() => surfaceIndex([{ ...road, b: road.a }], 64), /no length/);
assert.throws(() => surfaceIndex([road], 0), /cell size/);

const kit = {};
const rows = Array.from({ length: 211 }, (_, i) =>
  new CityPlacement({ wall: i }, kit, i * 15, -2, 6, 9, 14, 3.23, i % 7 * 15.1, i, 'city'));
const tiles = [{ sets: [rows.slice(0, 43), [{ isTree: true }]] }, { sets: [rows.slice(43)] }];
const first = rows[0], build = first.pts;
first.releaseBuildOutline();
const data = mapFootprints(tiles, true, rows.length);
assert.equal(data.byteLength, rows.length * 12 * 4);
assert.notEqual(first.corners(), first.corners(), 'the compact map left no cached arrays');
const hit = first.pts;
assert.notEqual(hit, build);
assert.deepEqual(hit, [[-3, 2.5], [3, 2.5], [3, -6.5], [-3, -6.5]]);
assert.strictEqual(first.t, kit);
assert.strictEqual(rows[1].wall, rows[1].row.wall);
const polys = mapFootprints(tiles, false, rows.length);
assert.equal(polys.length, rows.length);
assert.strictEqual(polys[0], hit);
assert.deepEqual(mapFootprints(tiles, true, rows.length), data);
assert.strictEqual(first.pts, hit, 'the live outline belongs to the row');

const toPx = (e, n) => [e * 2 + 42, 300 - n * 2];
for (const view of [null, { eMin: 3, eMax: 1700, nMin: -4, nMax: 4 },
  { eMin: -40, eMax: -20, nMin: 1, nMax: 10 }]) {
  const actual = [], expected = [];
  const canvas = {
    beginPath: () => actual.push('begin'), closePath: () => actual.push('close'),
    moveTo: (x, y) => actual.push('move', x, y), lineTo: (x, y) => actual.push('line', x, y),
  };
  const draw = compactHousePaths(data, view, canvas, toPx, 100);
  const visible = polys.filter(p => !view || (p.some(([e]) => e >= view.eMin) && p.some(([e]) => e <= view.eMax)
    && p.some(([, n]) => n >= view.nMin) && p.some(([, n]) => n <= view.nMax)));
  for (const paint of ['fill', 'stroke']) {
    draw(() => actual.push(paint));
    for (let i = 0; i < visible.length; i++) {
      if (i % 100 === 0) expected.push('begin');
      visible[i].forEach(([e, n], j) => expected.push(j ? 'line' : 'move', ...toPx(Math.fround(e), Math.fround(n))));
      expected.push('close');
      if (i % 100 === 99 || i === visible.length - 1) expected.push(paint);
    }
  }
  assert.deepEqual(actual, expected);
}
console.log('PASS 1871 floors, wheels, lazy outlines and compact map paths');

if (globalThis.gc) {
  function load() { return JSON.parse(readFileSync(new URL('../data/context/1871.json', import.meta.url), 'utf8')); }
  const city = load();
  function retained() {
    globalThis.gc(); globalThis.gc();
    const { heapUsed, arrayBuffers } = process.memoryUsage();
    return heapUsed + arrayBuffers;
  }
  let last = retained();
  function report(label) {
    const next = retained();
    console.log(label, ((next - last) / 1048576).toFixed(2), 'MiB');
    last = next;
  }
  const floors = surfaceIndex(city.walk_surfaces, 64);
  report('Walk grid');
  const roads = roadHeightOf(city.walk_surfaces);
  report('Road grid');
  const lots = city.buildings.map(r => new CityPlacement(r, kit, r.e, r.n, r.width_m, r.depth_m, r.eave_m,
    r.base_m, r.bearing_deg, r.id, r.district));
  report('Buildings');
  const map = mapFootprints([{ sets: [lots] }], true, lots.length);
  report('Compact map');
  // Keep every source and index live through the last measurement.
  console.log(city.walk_surfaces.length, 'ribbons,', floors.cells, 'cells,', city.buildings.length, 'buildings');
  assert.equal(map.length, lots.length * 12);
  assert.equal(roads(Number.MAX_VALUE, 0), null);
}
