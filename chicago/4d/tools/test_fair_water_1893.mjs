#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4612. The 1893 fair's water and the Grand Basin's embankment, checked on the scene's own
// records and terrain: which halls the water may mirror, where a wooded shore hides one, where
// the shallows lie, and that the Basin's wall, landings, promenades and furniture follow the plan
// measured on the Official Views (data/traces/fairgrounds/1893/landmark-views/court-of-honor.json).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const { partBox, mirroredBoxes, shoreBetween, shoalBed, fairWater1893, SKY_FROM_ABOVE } = await import('../renderers/web/js/fair-water-1893.js');
const { QUAY, courtFrame, quayOutline, basinQuay1893, QUAY_TOP_M } = await import('../renderers/web/js/basin-quay-1893.js');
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
  const frame = courtFrame(doc.fair_basin);
  const [fa, fr] = frame.of(...['e', 'n'].map((k) => doc.fair_basin.sites.find((s) => s.model === 'columbia')[k]));
  assert.ok(Math.abs(fa - 112) < 0.01 && Math.abs(fr) < 0.01, 'the fountain stands on the axis, 112 m from Administration');
  for (const detail of ['full', 'light']) {
    const quay = basinQuay1893(rows, ground, doc.fair_basin, null, detail);
    assert.equal(quay.mesh.name, 'context:fair:basin:quay');
    // One on each side of the Basin between its two beasts (plates 15, 17 and 115), and four along the canals and
    // the lagoon: by Electricity, by Manufactures, before Machinery and at the north-west terrace (plates 2, 3 and 21).
    assert.equal(quay.flights, 6, 'the landings of the Basin and the canals');
    const box = quay.mesh.geometry.attributes.position;
    let top = -Infinity, bottom = Infinity;
    let beyond = -Infinity;
    for (let i = 0; i < box.count; i++) {
      // The Basin's own banks end short of the canals, where the beds, booths and the tiled kiosk stand (plate 3).
      // One booth stands on the Basin's bank, by the balustrade at its east end (plate 15).
      const [a, r] = frame.of(box.getX(i), -box.getZ(i)), booth = Math.hypot(a - 547.9, r - 9.8) < 2.2;
      if (Math.abs(r) < 84 && !booth) top = Math.max(top, box.getY(i)); else beyond = Math.max(beyond, box.getY(i));
      bottom = Math.min(bottom, box.getY(i));
    }
    assert.ok(beyond < QUAY_TOP_M + 4.8, 'and nothing along the canals above the kiosk');
    assert.ok(top > QUAY_TOP_M + 1 && top < QUAY_TOP_M + 1.3, 'nothing rises above the pedestals\' caps');
    assert.ok(bottom < level - 0.5, 'the wall goes down into the water');
    const count = quay.meshes.reduce((sum, m) => sum + m.geometry.index.count / 3, 0);
    // The same meshes now hold the canals' banks and beds, two more prow columns and the modelled prows, teams and lawns.
    assert.ok(count < (detail === 'full' ? 370000 : 32000), `${detail}: ${count} triangles in the court's floor and monuments`);
    // No empty face, and every vertex where it should be.
    for (const mesh of quay.meshes) {
      const p = mesh.geometry.attributes.position, q = mesh.geometry.index.array;
      let empty = 0;
      for (let i = 0; i < q.length; i += 3) {
        const v = [0, 1, 2].map((k) => [p.getX(q[i + k]), p.getY(q[i + k]), p.getZ(q[i + k])]);
        const a = v[1].map((x, k) => x - v[0][k]), b = v[2].map((x, k) => x - v[0][k]);
        if (Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]) < 1e-9) empty++;
      }
      assert.equal(empty, 0, `${detail} ${mesh.name}: empty faces`);
      assert.ok(p.array.every(Number.isFinite), mesh.name);
    }

    // The long walls: 94.6 m apart, straight from the canals to the east end's round.
    const walls = quayOutline().filter((o) => !o.canal && o.rows[0].edge[0] > 180);
    assert.equal(walls.length, 2);
    for (const { side, rows: line } of walls) {
      const long = line.filter(({ edge: [a] }) => a > 200 && a < 485);
      assert.ok(long.length >= 4 && long.every(({ edge: [, r] }) => Math.abs(r - side * QUAY.half) < 1e-9), 'a straight wall');
      const round = line.filter(({ edge: [a] }) => a >= QUAY.centre && a < 545);
      assert.ok(round.every(({ edge: [a, r] }) => Math.abs(Math.hypot(a - QUAY.centre, r) - QUAY.radius) < 1e-6), 'and a round end about one centre');
    }
    // The launches' water stays open between the walls.
    for (const { edge: [a, r] } of walls.flatMap((o) => o.rows)) if (a > 204 && a < 500) assert.ok(Math.abs(r) > 43, 'nothing stands in the launches\' way');

    // Whatever stands by the water is set on the promenade, not on the bank beneath it.
    const terraces = quay.decks.filter((d) => d.kind === 'terrace');
    const flights = quay.decks.filter((d) => d.heightAt && d.kind !== 'apron');
    assert.equal(flights.length, 6);
    assert.ok(terraces.length >= 30 && terraces.every((d) => d.y === QUAY_TOP_M), 'the promenades are level with the court\'s paving');
    for (const side of [-1, 1]) for (const a of [230, 300, 400, 470]) for (const d of [0.4, 3, 9]) {
      assert.equal(quay.ground(...frame.at(a, side * (QUAY.half + d))), QUAY_TOP_M, `paved ${d} m from the water at ${a}`);
    }
    assert.equal(quay.ground(4850, -11700), ground(4850, -11700), 'away from the Basin the ground is the terrain\'s');
    // Furniture counted on the plates: lamps about every 18.7 m, benches in two ranks back to back,
    // a chain round each of the four lawns, and no older row left standing in the water or the pool.
    const inCourt = quay.rows.map((row) => [row[0], ...frame.of(row[1], row[2])]).filter(([, a, r]) => a > 186 && a < 500 && Math.abs(r) < 91);
    const n = (kind) => inCourt.filter(([k]) => k === kind).length;
    assert.ok(n('lantern') >= 22 && n('lantern') <= 30, `lamps along the water (${n('lantern')})`);
    assert.ok(n('bench') >= 90, `benches (${n('bench')})`);
    assert.equal(n('us_flag'), 4, 'four flagstaffs by the lawns');
    for (const [kind, a, r] of quay.rows.map((row) => [row[0], ...frame.of(row[1], row[2])])) {
      if (['lantern', 'bench', 'urn', 'palm', 'planter', 'balustrade', 'us_flag'].includes(kind)) {
        assert.ok(((a - 112) / 20.6) ** 2 + (r / 22.8) ** 2 > 1, `${kind} in the fountain's pool at ${a.toFixed(0)}, ${r.toFixed(0)}`);
        if (a > 206 && a < 490) assert.ok(Math.abs(r) > QUAY.half, `${kind} in the Basin at ${a.toFixed(0)}, ${r.toFixed(0)}`);
      }
    }
    // A landing: from the terrace's level down to just over the water, never under it.
    for (const flight of flights) {
      const [a, b, c, d] = flight.pts;
      const at = (t) => [(a[0] + b[0]) / 2 * (1 - t) + (c[0] + d[0]) / 2 * t, (a[1] + b[1]) / 2 * (1 - t) + (c[1] + d[1]) / 2 * t];
      const lip = 0.12 / Math.hypot(d[0] - a[0], d[1] - a[1]);   // just past the coping's edge
      const heights = [lip, 0.2, 0.4, 0.6, 0.8, 0.98].map((t) => deckHeightAt(flight, ...at(t)));
      assert.ok(heights.every((h, k) => k === 0 || h <= heights[k - 1]), `a flight only goes down (${heights.map((h) => h.toFixed(2))})`);
      assert.ok(heights[0] < QUAY_TOP_M && heights[0] > QUAY_TOP_M - 0.2, 'its first step is one riser under the terrace');
      assert.ok(heights.at(-1) > level + 0.1 && heights.at(-1) < level + 0.4, 'its landing stands a hand over the water');
      assert.ok(insideDeck(...at(0.5), flight.pts));
      assert.ok(ground(...at(0.9)) < level, 'and stands out over the water');
    }
    assert.ok(quay.footprints.length > 30 && quay.footprints.every((f) => f.top >= QUAY_TOP_M + 1), 'rails, posts and pedestals stop a visitor');
  }
  const none = basinQuay1893(rows, ground, { ...doc.fair_basin, sites: [] }, null, 'full');
  assert.equal(none.mesh, null, 'no monuments to measure from, no quay');
  assert.equal(none.ground, ground);
  assert.equal(none.rows, rows);
}

console.log('1893 water and Grand Basin embankment: ok');
