// SPDX-License-Identifier: GPL-3.0-or-later
// T-4544. Exercise both near levels in their actual bind frames. No renderer or images.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { parse, encode } from './human_garment_retention_web_helpers.mjs';
import { garmentCut, freedom } from '../renderers/web/js/human-garment-cuts.js';

const here = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', here);
const url = new URL('three.module.js', vendor).href;
registerHooks({ resolve: (id, context, next) => id === 'three' ? { url, shortCircuit: true } : next(id, context) });
const THREE = await import(url);
const { GLTFLoader } = await import(new URL('addons/loaders/GLTFLoader.js', vendor));
const { MeshoptDecoder } = await import(new URL('addons/libs/meshopt_decoder.module.js', vendor));
const { frameOf } = await import('../renderers/web/js/human-frockcoat.js');
await MeshoptDecoder.ready;
globalThis.self ??= globalThis;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const bodies = new URL('assets/humans/web/', here);

async function model(file) {
  const { json, bin } = parse(await fs.readFile(new URL(file, bodies)));
  json.materials = json.materials.map(({ name }) => ({ name }));
  const buf = encode(json, bin);
  return (await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), '')).scene;
}

function checkPoints(mesh, cut) {
  const { O, U, F, L, scale } = frameOf(mesh.skeleton);
  const { position, skinWeight, skinIndex } = mesh.geometry.attributes;
  const arm = mesh.skeleton.bones.map(b => /^(clavicle|upperarm|lowerarm|hand)/.test(b.name));
  const v = new THREE.Vector3();
  let pinned = 0, peak = 0;
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix).sub(O).divideScalar(scale);
    let weight = 0;
    for (let j = 0; j < skinWeight.itemSize; j++) {
      if (arm[skinIndex.getComponent(i, j)]) weight += skinWeight.getComponent(i, j);
    }
    const move = freedom(cut, v.dot(L), v.dot(U), v.dot(F), weight);
    assert(move >= 0 && move <= 1, mesh.name);
    if (move === 0) pinned++;
    peak = Math.max(peak, move);
  }
  assert(peak > .1, mesh.name + ' has no usable movement');
  return pinned;
}

const assets = new Map();
let pieces = 0;
for (const file of await fs.readdir(bodies)) {
  if (!/\.lod[01]\.glb$/.test(file) || file.startsWith('c4d_fixture.')) continue;
  const scene = await model(file);
  const pins = new Map(), kinds = new Set();
  scene.traverse(mesh => {
    if (!mesh.isSkinnedMesh) return;
    const cut = garmentCut(mesh);
    if (!cut) return;
    assert.match(mesh.material.name, /^(garment_|accessory__sash_worsted_)/, mesh.name);
    assert.doesNotMatch(mesh.name, /buttons|cuffs|lapels|collar|stockings|waistband|straps|braces|_belt_|_bib_/);
    assert(['cotton', 'wool', 'linen', 'leather', 'silk'].includes(cut.material), mesh.name);
    assert(cut.spacing >= .09 && cut.spacing <= .12 && cut.travel >= .01 && cut.travel <= .06, mesh.name);
    const group = [cut.kind, cut.layer, cut.zone, cut.material].join('/');
    // A hem border can be entirely free. The panel it is sewn to must be anchored.
    pins.set(group, (pins.get(group) || 0) + checkPoints(mesh, cut));
    kinds.add(cut.kind);
    pieces++;
  });
  for (const [group, count] of pins) assert(count > 0, file + ' detached ' + group);
  assert(kinds.has('top') || kinds.has('coat'), file + ' upper garment');
  assert(kinds.has('skirt') || kinds.has('trousers'), file + ' lower garment');
  const asset = file.split('.')[0];
  if (assets.has(asset)) assert.deepEqual(kinds, assets.get(asset), asset);
  assets.set(asset, kinds);
}
const visitor = JSON.parse(await fs.readFile(new URL('data/humans/visitor_person.json', here)));
for (const year of visitor.years) {
  for (const { asset } of Object.values(visitor.outfits[year]).flat()) {
    assert(assets.has(asset), year + ' missing visitor ' + asset);
  }
}

const profile = name => garmentCut({ name });
assert.deepEqual(profile('wrapped_skirt_selvage'), profile('wrapped_skirt'));
assert.deepEqual(profile('blanket_stripes'), profile('blanket_wrap'));
assert.deepEqual(profile('officer_first_infantry_1812_lieutenant_coat_turnbacks_white_lo'), profile('coat_skirts'));
assert.equal(profile('deerskin_trousers').material, 'leather');
assert.equal(profile('loose_trousers').material, 'linen');
assert.equal(profile('unrecognised_garment'), null);
const shirt = profile('work_shirt');
for (const sign of [-1, 1]) {
  assert.equal(freedom(shirt, .08 * sign, .36, .12, 0), 0, 'brace');
  assert.equal(freedom(shirt, .65 * sign, .48, 0, 1), 0, 'cuff');
  for (const cut of [shirt, profile('shirt_0')]) {
    const underside = freedom(cut, .42 * sign, .42, 0, 1);
    assert(underside > 0 && underside < .5, 'inside sleeve can slide against the vest');
    assert.equal(freedom(cut, .42 * sign, .48, 0, 1), 1, 'outside sleeve moves freely');
  }
}
assert.equal(freedom(profile('waistcoat_0'), .02, .32, .16, 0), 0, 'buttons');
assert.equal(freedom(profile('frock_coat_body'), .105, .40, .16, 0), 0, 'lapel');
assert.equal(freedom(profile('frock_coat_skirts'), 0, .15, -.2, 0), 0, 'waist seam');
assert.equal(freedom(profile('frock_coat_skirts'), 0, -.40, -.2, 0), 1, 'coat hem');
assert.equal(freedom(profile('walking_skirt'), .16, .12, .18, 0), 0, 'waistband');
assert(freedom(profile('walking_skirt'), .16, -.48, .18, 0) > .85, 'shortened skirt still moves');
console.log('Garment cuts passed for', pieces, 'pieces across', assets.size, 'bodies and', visitor.years.length, 'years.');
