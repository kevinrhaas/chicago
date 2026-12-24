// SPDX-License-Identifier: GPL-3.0-or-later
// T-4511, T-4516. Run the real visitor, people layer, clothes and gait on two
// 1835 exports. Geometry only, as in test_human_stalls.mjs.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { setImmediate } from 'node:timers/promises';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';
import { createAvatar } from '../renderers/web/js/camera1835-avatar.js';
import { normalChoice, personAsset } from '../renderers/web/js/visitor-person.js';

const root = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', root);
const hooks = registerHooks({ resolve(s, c, next) {
  if (s === 'three') return { url: new URL('three.module.js', vendor).href, shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: new URL(s.slice(6), vendor).href, shortCircuit: true };
  return next(s, c);
} });
const THREE = await import('three');
const { createHumanLayer, pendingBuilds } = await import('../renderers/web/js/humans.js');
hooks.deregister();

const loader = await gltfLoader();
const catalog = JSON.parse(await readFile(new URL('data/humans/visitor_person.json', root)));
const models = new Map();
for (const name of ['mahoney_patrick_1835', 'flynn_mary_1835_dress_study']) {
  const bytes = await readFile(new URL('assets/humans/web/' + name + '.lod1.glb', root));
  models.set(name, await loader.parseAsync(geometryOnly(bytes), ''));
}
const changes = new Set();
const male = normalChoice({ years: { 1835: { male: { outfit: 'labourer' } } } }, catalog);
const me = {
  catalog,
  choice: male,
  asset(year) { return personAsset(this.choice, year, catalog); },
  onChange(fn) { changes.add(fn); return () => changes.delete(fn); },
};
const frames = [];
globalThis.requestAnimationFrame = fn => frames.push(fn);
async function settle() {
  for (let i = 0; i < 2000; i++) {
    await setImmediate();
    if (!frames.length && !pendingBuilds()) return;
    for (const draw of frames.splice(0)) draw();
  }
  assert.fail('visitor did not settle');
}
const scene = new THREE.Scene();
let leases = 0, actor;
const assets = {
  async acquire(name, lod) {
    assert.equal(lod, 1);
    assert(models.has(name));
    leases++;
    return models.get(name);
  },
  release() { leases--; },
  async variation() { return { persons: {} }; },
  dispose() {},
};
const humans = createHumanLayer({ assets, tier: 'balanced', sceneId: '1835', heightAt: e => e >= 13 ? 0.2 : 0 });
const make = humans.createActor;
humans.createActor = (...args) => (actor = make(...args));
let selected;
const avatar = createAvatar({ humans: () => humans, person: () => selected, scene });
const state = { e: 10, n: 3, yaw: 0, groundY: 0 };
const viewer = new THREE.Vector3();
function step(visible = true) {
  viewer.set(state.e, 2, -state.n + 4);
  avatar.update({ state, dt: 1 / 60, visible, viewer });
}
step(false);
await settle();
assert.equal(leases, 0);
assert.equal(avatar.prepare(), 'loading', 'the person may still be loading at opt-in');
selected = me;
humans.setShown(false);
assert.equal(avatar.prepare(), 'hidden');
humans.setShown(true);
assert.equal(avatar.prepare(), 'loading');
assert.equal(avatar.prepare(), 'loading');
await settle();
assert.equal(avatar.prepare(), 'ready');
assert.equal(scene.children.length, 0, 'the prepared visitor waits for a visible placement');
step();
assert.equal(scene.children.length, 1);
assert.equal(leases, 1);
assert.equal(actor.instance.appearance.asset_id, 'mahoney_patrick_1835');
assert.equal(actor.instance.interaction.selectable, false);
assert.equal(humans.count, 0);
assert.deepEqual(humans.bodiesNear(10, 3), []);
assert.deepEqual(actor.root.position.toArray(), [10, 0, -3]);
assert(actor.root.visible && actor.gait.bound);
humans.setShown(false);
assert.equal(avatar.prepare(), 'hidden');
assert(!actor.root.visible);
humans.setShown(true);
step();
assert(actor.root.visible);
scene.updateMatrixWorld(true);
const ray = new THREE.Raycaster(new THREE.Vector3(10, 1, 1), new THREE.Vector3(0, 0, -1));
assert.equal(ray.intersectObject(scene, true).length, 0);
for (let i = 0; i < 60; i++) { state.n += 1.3 / 60; step(); }
assert.equal(actor.state, 'walking');
assert(Math.abs(actor.gait.speedNow - 1.3) < 0.05);
assert.equal(actor.heading, 0);
for (let i = 0; i < 60; i++) {
  state.e += 6 / 60;
  state.groundY = state.e >= 13 ? 0.2 : 0;
  step();
}
assert.equal(actor.heading, 90);
assert(actor.gait.run > 0.9);
assert.equal(actor.root.position.y, 0.2);
state.speed = 6; // Forward is held against a wall while only the view turns.
for (let i = 0; i < 90; i++) { state.yaw += 0.03; step(); }
assert.equal(actor.heading, 90);
assert.equal(actor.state, 'standing');
assert.equal(actor.gait.mode, 'idle');
step(false);
assert(!actor.root.visible);
state.n += 200;
step();
assert(actor.root.visible);
assert.equal(actor.state, 'standing');
assert.equal(actor.n, state.n);
assert.equal(leases, 1);
me.choice = normalChoice({ sex: 'female' }, catalog);
for (const fn of changes) fn();
step();
await settle();
step();
assert.equal(scene.children.length, 1);
assert.equal(actor.instance.appearance.asset_id, 'flynn_mary_1835_dress_study');
assert.equal(leases, 1);
for (const fn of changes) fn();
step();
await setImmediate();
avatar.dispose();
await settle();
assert.equal(leases, 0);
assert.equal(changes.size, 0);
assert.equal(scene.children.length, 0);
assert.equal(avatar.prepare(), 'hidden');
assert.equal(avatar.retry(), 'hidden');

// Exit before even the appearance data arrives. The actor created later
// must retire its photo lease without asking for a body.
let releasePhoto;
const beforeActor = createAvatar({ humans: () => humans, person: () => me, scene });
let photos = 0;
me.acquirePhotoTemplate = () => new Promise(resolve => {
  releasePhoto = () => { photos++; resolve({ release: () => { photos--; } }); };
});
assert.equal(beforeActor.prepare(), 'loading');
beforeActor.dispose();
releasePhoto();
await settle();
delete me.acquirePhotoTemplate;
assert.equal(photos, 0);
assert.equal(leases, 0);
assert.equal(scene.children.length, 0);
humans.dispose();

// T-4526. Simulate a slow full-quality source behind an already dressed,
// coarser one. The two levels must share a single personalized actor.
const body = await readFile(new URL('assets/humans/web/mahoney_patrick_1835.lod2.glb', root));
const coarse = await loader.parseAsync(geometryOnly(body), '');
me.choice = male;
let finish, attempts = 0;
const delayed = createHumanLayer({ tier: 'balanced', sceneId: '1835', assets: {
  ...assets,
  ready: (name, lod) => name === 'mahoney_patrick_1835' && lod === 2,
  async acquire(name, lod) {
    if (lod === 2) { leases++; return coarse; }
    attempts++;
    if (name === 'mahoney_patrick_1835') await new Promise(resolve => { finish = resolve; });
    return assets.acquire(name, lod);
  },
} });
const makeDelayed = delayed.createActor;
delayed.createActor = (...args) => (actor = makeDelayed(...args));
const waiting = createAvatar({ humans: () => delayed, person: () => me, scene });
const show = () => waiting.update({ state, dt: 1 / 60, visible: true, viewer });
assert.equal(waiting.prepare(), 'loading');
await settle();
assert.equal(waiting.prepare(), 'ready');
show();
const firstRoot = scene.children[0];
assert.equal(actor.lod, 2);
assert(firstRoot.visible);
assert.equal(attempts, 1);
assert.equal(leases, 1);
finish();
await settle();
show();
assert.equal(scene.children.length, 1);
assert.equal(scene.children[0], firstRoot);
assert.equal(actor.lod, 1);
assert.equal(leases, 2, 'the earlier level is parked on that actor');

// The previous outfit may complete only after its replacement is visible.
for (const fn of changes) fn();
assert.equal(leases, 0);
assert.equal(waiting.prepare(), 'loading');
await settle();
me.choice = normalChoice({ sex: 'female' }, catalog);
for (const fn of changes) fn();
show();
await settle();
show();
const replacement = scene.children[0];
assert(replacement.visible);
assert.equal(actor.instance.appearance.asset_id, 'flynn_mary_1835_dress_study');
finish();
await settle();
assert.equal(scene.children.length, 1);
assert.equal(scene.children[0], replacement);
assert.equal(leases, 1);
waiting.dispose();
assert.equal(leases, 0);
delayed.dispose();

// A synchronous error must not leave a phantom pending request. A rejected
// request must respect both the retry clock and an explicit Retry.
let fail = true;
const unreliableLayer = createHumanLayer({ assets: {
  ...assets,
  async acquire(name, lod) {
    if (fail) throw new Error('simulated network failure');
    return assets.acquire(name, lod);
  },
}, tier: 'balanced', sceneId: '1835' });
const flaky = createAvatar({ humans: () => unreliableLayer, person: () => me, scene });
const asset = me.asset;
const warn = console.warn, failures = [];
try {
  console.warn = (label, error) => failures.push(error.message);
  me.asset = () => { throw new Error('simulated setup failure'); };
  assert.equal(flaky.prepare(), 'failed');
  me.asset = asset;
  assert.equal(flaky.retry(), 'loading');
  await settle();
  assert.equal(flaky.prepare(6), 'failed');
  flaky.update({ state, dt: 6, visible: true, viewer });
  assert.equal(flaky.prepare(3), 'failed');
  assert.equal(scene.children.length, 0);
  fail = false;
  assert.equal(flaky.prepare(1), 'loading');
  await settle();
  assert.equal(flaky.prepare(), 'ready');
  assert.deepEqual(failures, ['simulated setup failure', 'simulated network failure']);
} finally {
  console.warn = warn;
  me.asset = asset;
  flaky.dispose();
  unreliableLayer.dispose();
}
assert.equal(leases, 0);
assert.equal(changes.size, 0);
assert.equal(scene.children.length, 0);
console.log('1835 walking visitor: preparation, retry, appearance, gait, visibility, inspection and teardown passed.');
