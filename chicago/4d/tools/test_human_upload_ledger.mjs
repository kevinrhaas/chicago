// SPDX-License-Identifier: GPL-3.0-or-later
// T-4326 (People H41): the people's GPU uploads along a ten-lap walk. The ledger keys
// uploads as three.js does and frees them on dispose; the real asset store, LOD choice,
// park time, loader, shared-picture cache and disposal run on committed GLBs; and memory
// levels off within 5% after the warm-up lap, with no picture held twice.
import assert from 'node:assert/strict';
import { runtime, UploadLedger, plateau, routePlan, walk, OFFSETS_M } from './human_upload_ledger.mjs';

const { THREE } = await runtime();

// The ledger: clones share an upload; a second parse of the same bytes is a duplicate held
// at once; dispose frees; the same bytes uploaded after being freed are a re-upload.
{
  const ledger = new UploadLedger();
  const geometry = () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
    g.setIndex([0, 1, 2]);
    g.morphAttributes.position = [new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)];
    return g;
  };
  const picture = { width: 4, height: 4, sha256: 'a-picture' };
  const material = () => { const m = new THREE.MeshBasicMaterial(); m.map = new THREE.Texture(picture); return m; };
  const first = new THREE.Mesh(geometry(), material());
  const clone = first.clone();
  ledger.draw(first); ledger.draw(clone); ledger.draw(first);
  let c = ledger.take();
  assert.equal(c.uploads, 4, 'index, position, morph targets and one picture; the clone shares them');
  assert.equal(c.geometry_uploads, 2); assert.equal(c.morph_uploads, 1); assert.equal(c.texture_uploads, 1);
  assert.equal(c.duplicate_resident, 0); assert.equal(c.reuploads, 0);
  const again = new THREE.Mesh(geometry(), material());
  again.material.map.source = first.material.map.source;   // the shared-picture cache's clone
  ledger.draw(again);
  c = ledger.take();
  assert.equal(c.geometry_uploads, 2, 'a second parse is new buffers');
  assert.equal(c.duplicate_resident, 3, 'identical index, position and morph bytes held twice');
  assert.equal(c.texture_uploads, 0, 'a picture sharing its source and sampler is one upload');
  assert.deepEqual(ledger.duplicatesNow().geometry[0], 2);
  const before = ledger.residentBytes;
  again.geometry.dispose();
  assert.equal(ledger.duplicatesNow().geometry[0], 0, 'dispose frees the duplicate');
  assert(ledger.residentBytes < before);
  first.geometry.dispose();
  for (const m of [first.material, again.material]) m.map.dispose();
  assert.equal(ledger.residentBytes, 0, 'every upload is freed once its geometry and pictures are let go');
  ledger.draw(new THREE.Mesh(geometry(), material()));
  c = ledger.take();
  assert.equal(c.reuploads, 4, 'the same bytes uploaded again after being freed are re-uploads');
  const sampler = material(); sampler.map.flipY = !sampler.map.flipY;
  ledger.draw(new THREE.Mesh(geometry(), sampler));
  assert.equal(ledger.take().texture_uploads, 1, 'another sampler setup on the same picture is a GPU texture of its own, as in three.js');
}
console.log('OK: the upload ledger keys geometry streams, morph targets and pictures as three.js does, and counts duplicates held at once and re-uploads');

// The plateau test fails a walk whose memory keeps climbing.
{
  const lap = (resident_bytes, peak_bytes = resident_bytes) => ({ resident_bytes, peak_bytes });
  assert.equal(plateau([lap(10), lap(100), lap(103), lap(97)]).within_5_percent, true, 'the warm-up lap is not held to it');
  assert.equal(plateau([lap(10), lap(100), lap(103), lap(106)]).within_5_percent, false, 'a 6% climb is not a plateau');
  assert.equal(plateau([lap(10), lap(100, 100), lap(100, 120)]).within_5_percent, false, 'a peak that climbs is not a plateau');
  assert.equal(plateau([lap(10)]).within_5_percent, false, 'one lap shows nothing');
}
// The route crosses every band of the full tier both ways.
{
  const plan = routePlan({ assets: Array.from({ length: 6 }, (_, k) => `a${k}`) });
  const nearest = plan.figures.map((f) => Math.abs(Math.hypot(f.x, f.z) - 60));
  assert.deepEqual(nearest.map((d) => Math.round(d)), OFFSETS_M.map(Math.abs));
  assert(Math.min(...nearest) < 12 && Math.max(...nearest) > 60 + 0 && OFFSETS_M.some((o) => 60 + o + 60 > 140), 'near, far and past the draw edge');
}
console.log('OK: memory that climbs more than 5% after the warm-up lap fails, and the route crosses every level band');

// The real thing, a ten-lap walk past six figures (the seated drivers with their retained
// garments among them). tools/human_upload_ledger.mjs walks all 35 for the evidence.
const report = await walk({ loops: 10, assets: ['anonymous_working_driver_1904', 'bardwell_otis_1835', 'woman_working_1812',
  'child_boy_1904', 'child_girl_1812', 'billings_august_1904_stable_helper'] });
assert.equal(report.laps.length, 10);
assert(report.laps[0].uploads > 0 && report.parses >= 6 * 4, 'every figure is drawn at every level');
assert.equal(report.plateau.within_5_percent, true, `memory levels off within 5% after the warm-up lap: ${JSON.stringify(report.plateau)}`);
for (const l of report.laps) assert.equal(l.duplicate_resident_now.texture[0], 0, `lap ${l.lap}: a picture is never held twice (shared-images.js)`);
const steady = report.laps.slice(1).map(({ uploads, reuploads, duplicate_resident, resident_bytes }) => ({ uploads, reuploads, duplicate_resident, resident_bytes }));
for (const s of steady) assert.deepEqual(s, steady[0], 'every lap after the first uploads the same, the store and its park time are deterministic');
const last = report.laps.at(-1);
console.log(`OK: ten laps past ${report.route.figures} figures plateau (resident ${(last.resident_bytes / 1048576).toFixed(2)} MiB, spread ${(report.plateau.resident_spread * 100).toFixed(2)}%); `
  + `each lap after the first re-uploads ${last.reuploads} buffers and holds ${last.duplicate_resident_now.geometry[0]} identical geometry buffers twice; no picture twice`);
