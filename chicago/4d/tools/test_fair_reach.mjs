#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4232. Run node tools/test_fair_reach.mjs from a clean checkout, without a browser.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { createWalker } = await import('../renderers/web/js/walker.js');
const { createTerrain, WATER_STEP_M } = await import('../renderers/web/js/terrain.js');
const { bindFairArrival } = await import('../renderers/web/js/fair-arrival.js');

// Load the actual scene, heightfield, water and ground GLBs from disk. Only
// texture painting and the recipients of the other arrival signals are stubs.
const dataBase = new URL('../data/', import.meta.url);
const assetBase = new URL('../assets/', import.meta.url);
const files = new Set();
globalThis.fetch = async input => {
  const file = new URL(input.url ?? input);
  assert.equal(file.protocol, 'file:');
  const bytes = await readFile(file);
  files.add(file.href);
  return new Response(bytes);
};
globalThis.document = { createElement: () => ({ getContext: () => ({
  putImageData() {},
  createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
}) }) };
globalThis.ImageData = class { constructor(data) { this.data = data; } };

function selection(terrain) {
  const bits = [];
  for (const mesh of terrain.group.children) {
    bits.push(+mesh.visible);
    const n = mesh.userData.spatialBatch?.pieces ?? 0;
    for (let i = 0; i < n; i++) bits.push(+mesh.getVisibleAt(i));
  }
  return bits.join('');
}

for (const sceneId of ['1933', '1893', '1893_downtown']) {
  const scene = JSON.parse(await readFile(new URL('scenes/' + sceneId + '.json', dataBase), 'utf8'));
  const epochId = scene.terrain_epoch;
  const meta = JSON.parse(await readFile(new URL('terrain/epochs/' + epochId + '/heightfield.json', dataBase), 'utf8'));
  const problems = [];
  const terrain = await createTerrain({ dataBase, assetBase, substrateBase: null, sceneId, epochId, problems });
  assert.deepEqual(problems, []);
  for (const file of [meta.glb.ground, meta.glb.water]) {
    assert.ok(files.has(new URL(file, assetBase).href), 'Missing actual GLB ' + file);
  }
  assert.ok(terrain.waterFollow, 'Missing water grid');
  terrain.setGroundReach(2645);
  const camera = new THREE.PerspectiveCamera(62, 1, .05, 3000);
  const walker = createWalker({ camera, terrain, spawn: scene.spawn });
  walker.apply();
  terrain.updateGroundReach(camera.position);
  const sites = [scene.spawn, ...scene.anchors];
  const route = [...sites, ...sites.slice().reverse()];
  const renderer = { shadowMap: {} };
  let follows = 0, contexts = 0, trees = 0;
  function tour(check) {
    let moved = 0, stale = 0, staleWater = 0;
    for (const stop of route) {
      const eye = camera.position.clone();
      renderer.shadowMap.needsUpdate = false;
      walker.teleport(stop);
      const changed = !eye.equals(camera.position);
      if (changed) moved++;
      walker.teleport({ ...stop, yaw_deg: 44 });
      if (check) {
        assert.equal(renderer.shadowMap.needsUpdate, changed);
        assert.deepEqual([follows, contexts, trees], [moved, moved, moved]);
      }
      const before = selection(terrain);
      const { waterFollow: grid, water } = terrain;
      if (Math.abs(camera.position.x - water.position.x - grid.cx) > WATER_STEP_M / 2 ||
          Math.abs(camera.position.z - water.position.z - grid.cz) > WATER_STEP_M / 2) staleWater++;
      terrain.updateGroundReach(camera.position);
      if (before !== selection(terrain)) stale++;
    }
    return { stale, staleWater };
  }
  // Negative control: the same jumps without binding the camera-dependent layers.
  const before = tour(false);
  assert.ok(before.stale && before.staleWater, 'Route cannot expose late selection');
  bindFairArrival(sceneId, {
    walker, terrain, renderer,
    world: { follow(eye) { assert.equal(eye, camera.position); follows++; } },
    updateContext(c) { assert.equal(c, camera); contexts++; },
    streetTrees: { update(dt, c) { assert.equal(dt, 0); assert.equal(c, camera); trees++; } },
  });
  const after = tour(true);
  assert.deepEqual(after, { stale: 0, staleWater: 0 });
  console.log(sceneId, sites.length, 'sites in both directions', { before, after });
  terrain.dispose();
}
