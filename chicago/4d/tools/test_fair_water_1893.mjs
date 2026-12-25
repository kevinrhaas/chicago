#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4612. The 1893 fair's water and the Grand Basin's embankment, checked on the scene's own
// records and terrain: which halls the water may mirror, where a wooded shore hides one, where
// the shallows lie, and that the Basin's balustrades stand on a wall at the water with a paved
// terrace behind them and landing stairs in the openings.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const { partBox, mirroredBoxes, shoreBetween, shoalBed, fairWater1893, SKY_FROM_ABOVE } = await import('../renderers/web/js/fair-water-1893.js');
const { basinRuns, quayChains, basinQuay1893, QUAY_TOP_M } = await import('../renderers/web/js/basin-quay-1893.js');
const { insideDeck, deckHeightAt } = await import('../renderers/web/js/deck-surface.js');

const data = (rel) => new URL('../data/' + rel, import.meta.url);
const doc = JSON.parse(await readFile(data('context/1893.json')));
const field = JSON.parse(await readFile(data('terrain/epochs/e1893_jackson_park/heightfield.json')));
const raw = await readFile(data('terrain/epochs/e1893_jackson_park/' + field.bin));
const cells = new Int16Array(raw.buffer, raw.byteOffset, field.cols * field.rows);
/** The terrain's height at (e, n), bilinear, as the page samples it. */
function ground(e, n) {
  const x = Math.min(field.cols - 1.001, Math.max(0, (e - field.origin_e) / field.cell_m));
  const y = Math.min(field.rows - 1.001, Math.max(0, (n - field.origin_n) / field.cell_m));
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
  const at = (a, b) => cells[b * field.cols + a] * field.scale + field.offset;
  return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
}
const level = doc.fair_basin.water_m;
assert.equal(level, field.water_surface_m, 'the Basin and the terrain agree on the water level');

// ---- the halls the water may mirror ------------------------------------------------------
{
  const box = partBox({ pts: [[0, 0], [100, 0], [100, 40], [0, 40]], height_m: 20 });
  assert.deepEqual([box.x, box.z, box.hx, box.hz].map((v) => +v.toFixed(3)), [50, -20, 50, 20], 'a box on its footprint');
  assert.equal(box.base, 0, 'a hall is mirrored from the water up, so no sky lies between the shore and its image');
  assert.ok(Math.abs(box.top - (1.718 + 20)) < 1e-9, 'its top is its recorded height over the paving');
  const raised = partBox({ pts: [[0, 0], [10, 0], [10, 10], [0, 10]], height_m: 30, base_m: 12 });
  assert.ok(Math.abs(raised.base - 13.718) < 1e-9, 'a part that stands on another keeps its own foot');
  assert.equal(partBox({ pts: [[0, 0], [1, 1]], height_m: 5 }), null, 'two points are not a footprint');

  const boxes = mirroredBoxes(doc);
  assert.ok(boxes.length > 60, `the fair's halls are offered to the water (got ${boxes.length})`);
  assert.ok(boxes.every((b) => b.top > b.base && b.hx > 0 && b.hz > 0 && Math.abs(Math.hypot(b.ax, b.az) - 1) < 1e-9), 'every box is well formed');
  const republic = doc.fair_basin.sites.find((s) => s.model === 'republic');
  const gilt = boxes.filter((b) => b.x === republic.e && b.z === -republic.n);
  assert.equal(gilt.length, 2, 'the Republic is mirrored as her pier and her figure');
  assert.ok(Math.abs(Math.max(...gilt.map((b) => b.top)) - (level + 36)) < 1e-9, 'to her recorded height over the water');
  assert.ok(boxes.some((b) => b.arcade === 1 && b.hx > 200), 'the Manufactures hall wears its arcade in the water');
}

// ---- a wooded shore between the eye and a hall --------------------------------------------
{
  // Water from x = 0 to 100, an island from 100 to 160, water again to 220, then the far shore.
  const island = (e) => (e < 0 || (e >= 100 && e < 160) || e >= 220 ? 1.5 : -1);
  const far = { x: 400, z: 0, hx: 30, hz: 30 };
  assert.equal(shoreBetween(island, 0.193, 20, 0, far), true, 'an island between two waters hides the hall beyond');
  const walk = (e) => (e < 0 || (e >= 100 && e < 120) || e >= 220 ? 1.5 : -1);
  assert.equal(shoreBetween(walk, 0.193, 20, 0, far), false, 'a walk or bridge between two waters hides nothing');
  const open = (e) => (e < 0 || e >= 220 ? 1.5 : -1);
  assert.equal(shoreBetween(open, 0.193, 20, 0, far), false, 'open water hides nothing');
  assert.equal(shoreBetween(open, 0.193, -50, 0, far), false, 'nor does the bank the visitor stands on');
  assert.equal(shoreBetween(null, 0.193, 20, 0, far), false, 'without a ground nothing is hidden');
  // On the scene: from the Lagoon's east bank the Transportation Building lies behind Wooded Island.
  const boxes = mirroredBoxes(doc);
  const hidden = boxes.filter((b) => shoreBetween(ground, level, 4696, 11482, b));
  assert.ok(hidden.length > 0 && hidden.length < boxes.length, `some halls, not all, lie behind the island (got ${hidden.length} of ${boxes.length})`);
  const nearest = boxes.map((b) => [Math.hypot(b.x - 4696, b.z - 11482) - Math.hypot(b.hx, b.hz), b]).sort((p, q) => p[0] - q[0])[0][1];
  assert.equal(shoreBetween(ground, level, 4696, 11482, nearest), false, 'the hall on the visitor\'s own bank is not hidden');
}

// ---- the shallows -------------------------------------------------------------------------
{
  const bed = shoalBed(ground, level, doc);
  assert.ok(bed && bed.w > 200 && bed.h > 200 && bed.w <= 1024 && bed.h <= 1024, 'one small texture over the fair');
  const depthAt = (e, n) => bed.data[Math.floor((-n - bed.z0) / bed.sz * bed.h) * bed.w + Math.floor((e - bed.x0) / bed.sx * bed.w)] / 255 * 1.275;
  assert.equal(depthAt(4720, -11482), 0, 'no depth on the lawn');
  const shelf = [0, 1, 2, 3, 4, 5, 6].map((k) => depthAt(4696 - 2.5 * k, -11482));
  assert.ok(shelf.every((d, k) => k === 0 || d >= shelf[k - 1] - 1e-9), `the Lagoon's bed shelves from its east bank (${shelf.map((d) => d.toFixed(2))})`);
  assert.ok(shelf[0] > 0.5 && shelf.at(-1) > 1.2, 'and is deep a few metres out');
  // Within a pace of the Basin's wall the terrain's bed is still shallow; the record says deep.
  assert.ok(level - ground(4950, -11876) < 0.9 && level - ground(4950, -11876) > 0, 'the terrain shelves at the Basin too');
  assert.ok(depthAt(4950, -11876) > 1.2, 'but the Basin is walled: no shallows are drawn along it');
  assert.equal(shoalBed(null, level, doc), null, 'without a ground there is no bed');
  const coarse = shoalBed(ground, level, doc, 5);
  assert.ok(coarse.w * coarse.h < bed.w * bed.h / 3, 'a phone reads a quarter of the cells');
}

// ---- the water's patch --------------------------------------------------------------------
{
  const hook = 'outgoingLight = mix(outgoingLight, chiSky, clamp(chiF, 0.0, 0.70));';
  const water = { onBeforeCompile() {}, customProgramCacheKey: () => 'water', addEventListener() {} };
  const group = { visible: true };
  const update = fairWater1893(water, doc, [], group, 'full', ground);
  assert.equal(water.customProgramCacheKey(), 'water|fair-water-1893', 'the patched program has its own key');
  const shader = { uniforms: {}, fragmentShader: `void main() {\n${hook}\n}` };
  water.onBeforeCompile(shader, null);
  assert.equal(shader.fragmentShader.split(hook).length, 2, 'the sky mix is kept, once');
  for (const name of ['uPalA', 'uPalCount', 'uPalFloor', 'uWakeA', 'uWakeCount', 'uShoalBed', 'uShoalBox']) {
    assert.ok(shader.uniforms[name], `uniform ${name}`);
    assert.ok(shader.fragmentShader.includes(name), `the shader reads ${name}`);
  }
  assert.ok(shader.uniforms.uShoalBed.value, 'the bed texture is made');
  update(0.016, { position: { x: 4832, y: 3.4, z: 11949 } });
  assert.equal(shader.uniforms.uPalCount.value, 12, 'a dozen halls are mirrored round the Basin');
  assert.equal(shader.uniforms.uPalFloor.value, SKY_FROM_ABOVE, 'and sky is kept in the water from above');
  group.visible = false;
  update(0.016, { position: { x: 4832, y: 3.4, z: 11949 } });
  assert.equal(shader.uniforms.uPalCount.value, 0, 'another year\'s water mirrors none of them');
  assert.equal(shader.uniforms.uPalFloor.value, 0, 'and keeps its own look from above');
  group.visible = true;
  const light = { onBeforeCompile() {}, customProgramCacheKey: () => 'water', addEventListener() {} };
  const phone = fairWater1893(light, doc, [], group, 'light', ground), lightShader = { uniforms: {}, fragmentShader: hook };
  light.onBeforeCompile(lightShader, null);
  phone(0.016, { position: { x: 4832, y: 3.4, z: 11949 } });
  assert.equal(lightShader.uniforms.uPalCount.value, 5, 'a phone mirrors five');
}

// ---- the Grand Basin's embankment ---------------------------------------------------------
{
  const rows = doc.fair_furnishings;
  const runs = basinRuns(rows, ground, doc.fair_basin, level);
  assert.ok(runs.length >= 80, `the Basin's balustrades are found (got ${runs.length})`);
  for (const r of runs) {
    assert.ok(Math.abs(ground(r.e, r.n) - level) < 0.25, `a balustrade stands at the waterline (ground ${ground(r.e, r.n).toFixed(2)} m)`);
    assert.ok(ground(r.e + 2 * r.fe, r.n + 2 * r.fn) < ground(r.e - 2 * r.fe, r.n - 2 * r.fn), 'and faces the water');
  }
  const chains = quayChains(runs);
  assert.equal(chains.reduce((sum, c) => sum + c.pts.length / 2, 0), runs.length, 'every balustrade belongs to one length of quay');

  const quay = basinQuay1893(rows, ground, doc.fair_basin, null, 'full');
  assert.equal(quay.mesh.name, 'context:fair:basin:quay');
  assert.equal(quay.flights, 3, 'a flight of landing steps in each opening of the balustrade');
  const position = quay.mesh.geometry.attributes.position;
  let top = -Infinity, bottom = Infinity;
  for (let i = 0; i < position.count; i++) { top = Math.max(top, position.getY(i)); bottom = Math.min(bottom, position.getY(i)); }
  assert.ok(top > QUAY_TOP_M + 1 && top < QUAY_TOP_M + 1.3, 'nothing rises above the pedestals\' caps');
  assert.ok(bottom < level - 0.5, 'the wall goes down into the water');
  assert.ok(quay.mesh.geometry.index.count / 3 < 6000, 'in a few thousand triangles');

  // The balustrades and whatever stands behind them are set on the terrace, not on the bank.
  assert.equal(quay.rows.length, rows.length);
  assert.equal(quay.rows.filter((row, i) => row !== rows[i]).length, runs.length, 'only the Basin\'s balustrades are moved');
  const terraces = quay.decks.filter((d) => d.kind === 'terrace');
  const flights = quay.decks.filter((d) => d.heightAt);
  assert.equal(flights.length, 3);
  for (const r of runs) {
    assert.equal(quay.ground(r.e - 0.4 * r.fe, r.n - 0.4 * r.fn), QUAY_TOP_M, 'a balustrade stands on the terrace');
    assert.equal(quay.ground(r.e - 3 * r.fe, r.n - 3 * r.fn), QUAY_TOP_M, 'and so does a bench three metres behind it');
  }
  assert.ok(terraces.every((d) => d.y === QUAY_TOP_M), 'the terrace is level with the court\'s paving');
  assert.equal(quay.ground(4850, -11700), ground(4850, -11700), 'away from the Basin the ground is the terrain\'s');
  // A landing: from the terrace's level down to just over the water, never under it.
  for (const flight of flights) {
    const [a, b, c, d] = flight.pts;
    const at = (t) => [(a[0] + b[0]) / 2 * (1 - t) + (c[0] + d[0]) / 2 * t, (a[1] + b[1]) / 2 * (1 - t) + (c[1] + d[1]) / 2 * t];
    const heights = [0.02, 0.2, 0.4, 0.6, 0.8, 0.98].map((t) => deckHeightAt(flight, ...at(t)));
    assert.ok(heights.every((h, k) => k === 0 || h <= heights[k - 1]), `a flight only goes down (${heights.map((h) => h.toFixed(2))})`);
    assert.ok(heights[0] < QUAY_TOP_M && heights[0] > QUAY_TOP_M - 0.2, 'its first step is one riser under the terrace');
    assert.ok(heights.at(-1) > level + 0.1 && heights.at(-1) < level + 0.4, 'its landing stands a hand over the water');
    assert.ok(insideDeck(...at(0.5), flight.pts));
    assert.ok(ground(...at(0.9)) < level, 'and stands out over the water');
  }
  assert.ok(quay.footprints.length > 20 && quay.footprints.every((f) => f.top > QUAY_TOP_M + 1), 'the pedestals between balustrades stop a visitor');

  const none = basinQuay1893(rows.filter((row) => row[0] !== 'balustrade'), ground, doc.fair_basin, null, 'full');
  assert.equal(none.mesh, null, 'no balustrades, no quay');
  assert.equal(none.ground, ground);
}

console.log('1893 water and Grand Basin embankment: ok');
