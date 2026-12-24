// SPDX-License-Identifier: GPL-3.0-or-later
// T-4326 (People H41): the people's GPU uploads along a ten-lap walk. The ledger keys
// uploads as three.js does and frees them on dispose; the real asset store, LOD choice,
// park time, loader, shared-picture cache and disposal run on committed GLBs; and memory
// levels off within 5% after the warm-up lap, with no picture held twice.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { runtime, UploadLedger, plateau, routePlan, walk, OFFSETS_M } from './human_upload_ledger.mjs';

const { THREE, geometryShare } = await runtime();
const { createGeometryShare, rendererHolds, SHARED_STREAMS, sameBytes, sourcesOf, noteVariedCopies, variedCopiesOf, forgetVariedCopies } = geometryShare;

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

// three.js's seam the shared streams lean on: a drawn geometry is registered by a 'dispose'
// listener named onGeometryDispose, which frees every stream the geometry holds when it goes.
{
  const three = fs.readFileSync(new URL('../renderers/web/vendor/three-0.185.1/three.module.js', import.meta.url), 'utf8');
  const body = three.slice(three.indexOf('function WebGLGeometries('), three.indexOf('function WebGLIndexedBufferRenderer('));
  assert.match(body, /geometry\.addEventListener\( 'dispose', onGeometryDispose \);/, 'three registers a drawn geometry with onGeometryDispose');
  assert.match(body, /function onGeometryDispose\( event \) \{[\s\S]*?attributes\.remove\( geometry\.index \);[\s\S]*?for \( const name in geometry\.attributes \) \{[\s\S]*?attributes\.remove\( geometry\.attributes\[ name \] \);/,
    'and frees the index and every attribute the geometry holds when it is disposed');
  const g = new THREE.BufferGeometry();
  assert.equal(rendererHolds(g), false);
  g.addEventListener('dispose', function onGeometryDispose() {});
  assert.equal(rendererHolds(g), true, 'rendererHolds reads that listener');
}
console.log('OK: three r185 registers a drawn geometry with onGeometryDispose and frees what it holds on dispose; rendererHolds reads it');

// The shared streams (human-shared-geometry.js), with the ledger as the GPU.
{
  // A parsed "source": a skin whose triangle list, map and skin rows are the hm08 body's, and
  // whose positions and normals are its own; and a garment of its own.
  const skin = (shift) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, shift, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0, 1, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 2, 1, 0, 0], 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute([0.5, 0.5, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0.7, 0.3, 0, 0], 4));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    return g;
  };
  const garment = (k) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, k, 0, 0, 1, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, k, 0, 0, 1], 2));
    g.setIndex([0, 1, 2]);
    return g;
  };
  const material = new THREE.MeshBasicMaterial();
  const source = (shift, k) => {
    const scene = new THREE.Group();
    scene.add(new THREE.Mesh(skin(shift), material), new THREE.Mesh(garment(k), material));
    return { scene, skin: scene.children[0].geometry, cloth: scene.children[1].geometry };
  };
  const geometriesOf = (s) => new Set([s.skin, s.cloth]);
  const bytesOf = (s) => [s.skin, s.cloth].map((g) => [['index', g.index], ...Object.entries(g.attributes)]
    .map(([n, a]) => `${n}:${Buffer.from(a.array.buffer, a.array.byteOffset, a.array.byteLength).toString('hex')}`).join());
  const run = (steps) => { for (const _ of steps) { /* a slice each */ } };

  // Joined: the skin's four streams once for both; positions, normals and an unlike garment their own.
  const ledger = new UploadLedger();
  const share = createGeometryShare({ borrowersOf: variedCopiesOf });
  const a = source(0, 1), b = source(0.25, 2);
  const before = [bytesOf(a), bytesOf(b)];
  run(share.shareSteps(a.scene, 'a')); run(share.shareSteps(b.scene, 'b'));
  assert.deepEqual([bytesOf(a), bytesOf(b)], before, 'every geometry reads exactly the bytes it read before: the same pictures');
  for (const name of SHARED_STREAMS) assert.equal(name === 'index' ? b.skin.index : b.skin.attributes[name], name === 'index' ? a.skin.index : a.skin.attributes[name], `${name} is one attribute for both skins`);
  for (const name of ['position', 'normal']) assert.notEqual(b.skin.attributes[name], a.skin.attributes[name], `${name} stays each source's own`);
  assert.notEqual(b.cloth.attributes.uv, a.cloth.attributes.uv, 'unlike bytes are never joined');
  assert.equal(b.cloth.index, a.cloth.index, 'a like garment triangle list is');
  assert.equal(share.stats.joined, 5);
  assert(sameBytes(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 3])) && !sameBytes(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 4])));
  ledger.draw(a.scene); ledger.draw(b.scene);
  assert.deepEqual(Object.keys(ledger.duplicateStreams()), ['normal'], 'of the identical streams only the normals, each source\'s own, are held twice');

  // A variant of a's skin borrows its streams (human-variation.js variantGeometry) and is drawn;
  // humans.js notes it against its source as the figure's variation is fitted (Person.vary).
  const v = new THREE.BufferGeometry();
  v.setIndex(a.skin.index); for (const [n, x] of Object.entries(a.skin.attributes)) v.setAttribute(n, x);
  v.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3));
  {
    const figure = new THREE.Group(), worn = new THREE.SkinnedMesh(a.skin, material), cloth = new THREE.SkinnedMesh(a.cloth, material);
    figure.add(worn, cloth);
    const sources = sourcesOf(figure);
    worn.geometry = v;   // the body moved; the garment moved nothing and keeps its source
    noteVariedCopies(figure, sources);
    // a private photo head is its actor's own (disposePrivateVariations), never noted
    const own = new THREE.BufferGeometry(), head = new THREE.SkinnedMesh(b.skin, material), photo = new THREE.Group();
    photo.add(head); photo.userData.chiPrivatePhotoGeometries = new Set([own]);
    const before = sourcesOf(photo); head.geometry = own; noteVariedCopies(photo, before);
  }
  assert.deepEqual(variedCopiesOf(a.skin), [v], 'the varied copy is noted against its source');
  assert.deepEqual(variedCopiesOf(a.cloth), [], 'a garment that moved nothing has none');
  assert.deepEqual(variedCopiesOf(b.skin), [], 'a private photo head is not a shared copy');
  ledger.draw(new THREE.Mesh(v, material));
  ledger.take();

  // a goes first: its skin and variant let go of what b still draws, and only then are disposed.
  share.release('a', geometriesOf(a));
  for (const g of [v, ...geometriesOf(a)]) g.dispose();
  forgetVariedCopies(geometriesOf(a));
  assert.deepEqual(variedCopiesOf(a.skin), []);
  ledger.draw(b.scene);
  let c = ledger.take();
  assert.equal(c.stale_bindings, 0, 'b never draws a stream freed under it');
  assert.equal(c.uploads, 0, 'nor uploads it again');
  // b is last: its disposal frees the shared streams; the GPU holds nothing.
  share.release('b', geometriesOf(b));
  for (const g of geometriesOf(b)) g.dispose();
  assert.equal(ledger.residentBytes, 0, 'the last holder frees every shared stream');
  assert.deepEqual(share.pooled, { streams: 0, shared: 0, orphans: 0 });

  // Without the share's release (as before T-4326, had the streams been shared), the first to go frees them under the other.
  {
    const l2 = new UploadLedger(), s2 = createGeometryShare();
    const p = source(0, 1), q = source(0.5, 1);
    run(s2.shareSteps(p.scene, 'p')); run(s2.shareSteps(q.scene, 'q'));
    l2.draw(p.scene); l2.draw(q.scene);
    for (const g of geometriesOf(p)) g.dispose();
    l2.draw(q.scene);
    assert(l2.take().stale_bindings > 0, 'the ledger sees a stream freed under a drawn geometry');
  }

  // The figure that drew a stream goes first; the last holder was never drawn: the stream is
  // carried out on a drawn geometry, of this source or the next drawn source to go.
  {
    const l3 = new UploadLedger(), s3 = createGeometryShare();
    const p = source(0, 1), q = source(0.5, 1), r = source(0, 3);
    for (const [s, k] of [[p, 'p'], [q, 'q'], [r, 'r']]) run(s3.shareSteps(s.scene, k));
    l3.draw(p.scene);
    s3.release('p', geometriesOf(p)); for (const g of geometriesOf(p)) g.dispose();
    s3.release('q', geometriesOf(q)); for (const g of geometriesOf(q)) g.dispose();
    // r still holds the skin's streams, so q's going leaves them to r; but the garment map p drew
    // and only q shared has no drawn holder left: it waits for the next drawn source to go.
    assert.equal(s3.stats.orphaned, 1);
    l3.draw(new THREE.Mesh(r.cloth, material));   // r's own garment drawn, its skin never
    s3.release('r', geometriesOf(r)); for (const g of geometriesOf(r)) g.dispose();
    assert.equal(s3.stats.freed_on_carrier, 5, 'r carries out the four skin streams and the garment map p uploaded, on its drawn garment');
    assert.equal(l3.residentBytes, 0, 'and the GPU holds nothing');
  }
  {
    const l4 = new UploadLedger(), s4 = createGeometryShare();
    const p = source(0, 1), q = source(0.5, 1), z = source(9, 7);
    z.scene.remove(z.scene.children[0]); z.skin = new THREE.BufferGeometry();   // a source of a garment alone
    for (const [s, k] of [[p, 'p'], [q, 'q'], [z, 'z']]) run(s4.shareSteps(s.scene, k));
    l4.draw(p.scene);
    s4.release('p', geometriesOf(p)); for (const g of geometriesOf(p)) g.dispose();
    s4.release('q', geometriesOf(q)); for (const g of geometriesOf(q)) g.dispose();   // never drawn at all
    assert.equal(s4.pooled.orphans, s4.stats.orphaned);
    assert.equal(s4.stats.orphaned, 5, 'nothing of q was drawn: the four skin streams and the garment map p uploaded wait');
    assert(l4.residentBytes > 0);
    l4.draw(z.scene);
    s4.release('z', geometriesOf(z)); for (const g of geometriesOf(z)) g.dispose();
    assert.equal(s4.pooled.orphans, 0);
    assert.equal(l4.residentBytes, 0, 'the next drawn source to go carries them out');
  }
}
console.log('OK: identical skin streams are one attribute for every source, read the same bytes, stay resident for the source still drawing them, and leave a clean GPU whichever goes first or was never drawn');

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
for (const l of report.laps) assert.equal(l.stale_bindings, 0, `lap ${l.lap}: no stream is freed under a geometry still drawing it`);
for (const name of SHARED_STREAMS) assert.equal(last.duplicate_streams_now[name], undefined, `${name}: no identical stream is held twice (human-shared-geometry.js)`);
assert(report.shared_geometry.joined > 0 && report.shared_geometry.kept > 0, 'streams are joined across sources and kept for the source still drawing them');
assert.equal(report.after_release.resident_bytes, 0, 'after everyone is let go the GPU holds nothing');
assert.equal(report.after_release.stale_bindings, 0);
console.log(`OK: ten laps past ${report.route.figures} figures plateau (resident ${(last.resident_bytes / 1048576).toFixed(2)} MiB, spread ${(report.plateau.resident_spread * 100).toFixed(2)}%); `
  + `each lap after the first re-uploads ${last.reuploads} buffers and holds ${last.duplicate_resident_now.geometry[0]} identical geometry buffers twice, none of them index, uv or skin rows; no picture twice; nothing left after everyone goes`);
