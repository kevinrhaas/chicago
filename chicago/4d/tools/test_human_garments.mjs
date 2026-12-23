// SPDX-License-Identifier: GPL-3.0-or-later
// T-4544. Run through the actual skin bindings with a walking clip, a turn,
// a stop, a lap change, and a discontinuous jump in world coordinates.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';
import { garmentCut } from '../renderers/web/js/human-garment-cuts.js';

const root = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', root);
const hooks = registerHooks({ resolve(id, context, next) {
  if (id === 'three') return { url: new URL('three.module.js', vendor).href, shortCircuit: true };
  if (id.startsWith('three/addons/')) return { url: new URL(id.slice(6), vendor).href, shortCircuit: true };
  return next(id, context);
} });
const THREE = await import('three');
const { HumanActor } = await import('../renderers/web/js/humans.js');
const { createHumanSkirt } = await import('../renderers/web/js/human-skirt.js');
hooks.deregister();

const loader = await gltfLoader();
const { outfits } = JSON.parse(await readFile(new URL('data/humans/visitor_person.json', root)));
const pool = new Set();
let pieces = 0;
for (const [year, sex, id] of [
  [1812, 'female', 'working'], [1835, 'male', 'labourer'], [1871, 'female', 'day_dress_1871'],
  [1893, 'female', 'blouse'], [1904, 'female', 'work_dress'], [1933, 'male', 'fair_shirt'],
]) {
  const { asset } = outfits[year][sex].find(o => o.id === id);
  const file = new URL('assets/humans/web/' + asset + '.lod1.glb', root);
  const { scene, animations } = await loader.parseAsync(geometryOnly(await readFile(file)), '');
  const actor = Object.assign(Object.create(HumanActor.prototype), {
    personId: 'visitor:you', body: { scene }, root: new THREE.Group(), tier: 'balanced', garmentPool: pool,
  });
  actor.root.add(scene);
  actor.root.position.set(2000, 3, -1500);
  actor.root.updateMatrixWorld(true);
  const skirt = createHumanSkirt({ scene });
  const source = new Map();
  scene.traverse(o => {
    if (o.isSkinnedMesh && garmentCut(o)) {
      const g = o.geometry;
      source.set(o, [g, g.attributes.position.array.slice()]);
    }
  });
  assert(source.size >= 2, asset);
  const mixer = new THREE.AnimationMixer(scene);
  const walk = animations.find(c => /walk/i.test(c.name));
  assert(walk, asset);
  mixer.clipAction(walk).play();
  const frame = (dt, state = 'walking') => {
    skirt?.apply(dt, { root: actor.root, state });
    actor.moveGarments(dt, 14); // even in orbit, the visitor has a reserved slot
    for (const s of actor.garments.snapshot()) assert(s.peak <= s.travel + 1e-5, asset + ' ' + s.zone);
  };
  frame(0);
  for (let i = 0; i < 500 && !actor.garments.ready; i++) {
    for (const [mesh, [g]] of source) assert(mesh.geometry === g, 'no half-dressed frame');
    frame(0);
  }
  assert(actor.garments.ready);
  for (let i = 1; i <= 36; i++) {
    actor.root.position.x += .027;
    actor.root.rotation.y = Math.sin(i * .082) * 1.4;
    mixer.update(1 / 60);
    frame(1 / 60);
  }
  assert(actor.garments.snapshot().some(s => s.peak > .002), asset);
  assert.equal(pool.size, 0);
  let moved = 0, pinned = 0;
  for (const [mesh, [g, original]] of source) {
    const dynamic = mesh.geometry;
    assert.notEqual(dynamic, g);
    assert.equal(dynamic.index, g.index);
    assert.equal(dynamic.attributes.uv, g.attributes.uv);
    assert.deepEqual(g.attributes.position.array, original, 'shared asset unchanged');
    const { position, normal } = dynamic.attributes;
    assert(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite));
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      const d = a.fromBufferAttribute(position, i).distanceTo(b.fromBufferAttribute(g.attributes.position, i));
      if (d < 1e-6) pinned++;
      if (d > .0005) moved++;
      assert(d < .1, mesh.name);
    }
    pieces++;
  }
  assert(moved > 100 && pinned > 100, asset);
  const before = actor.garments.snapshot();
  frame(1 / 60, 'standing');
  assert.notDeepEqual(actor.garments.snapshot(), before, 'motion continues after a stop');
  const paused = actor.garments.snapshot();
  frame(0, 'standing');
  assert.deepEqual(actor.garments.snapshot(), paused, 'pause holds motion');
  if (skirt) {
    const attached = Array.from(source.keys(), mesh => mesh.geometry);
    for (let i = 0; i < 8; i++) frame(.05, 'seated');
    assert.equal(skirt.snapshot().blend, 1);
    for (let i = 0; i < 8; i++) frame(.05, 'standing');
    assert.equal(skirt.snapshot().blend, 0);
    assert(Array.from(source.keys()).every((mesh, i) => mesh.geometry === attached[i]), 'seating reuses the surface');
  }
  actor.root.position.x += 500;
  frame(1 / 60);
  assert(actor.garments.snapshot().every(s => s.peak === 0), 'no kick across a teleport');
  actor.releaseGarments();
  for (const [mesh, [g]] of source) assert.equal(mesh.geometry === g, true, mesh.name);
  actor.personId = 'resident';
  pool.add({});
  actor.moveGarments(1 / 60, 1);
  assert(!actor.garments, 'a crowded scene remains bounded');
  pool.clear();
  actor.moveGarments(1 / 60, 1);
  assert(pool.has(actor));
  actor.moveGarments(1 / 60, 9);
  assert(!actor.garments && !pool.size, 'leaving range releases the slot and the private surfaces');
  skirt?.dispose();
}
console.log('PASS six years of animated garment meshes, ' + pieces + ' pieces, shared assets, seating, teleport and distance budget');
