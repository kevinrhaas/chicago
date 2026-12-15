// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';

const web = new URL('../renderers/web/', import.meta.url);
const three = new URL('vendor/three-0.185.1/', web);
const hooks = registerHooks({
  resolve(spec, ctx, next) {
    if (spec === 'three') return { url: new URL('three.module.js', three).href, shortCircuit: true };
    if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), three).href, shortCircuit: true };
    return next(spec, ctx);
  },
});
const THREE = await import(new URL('three.module.js', three));
const { buildCrowdBody, createCrowd, hash01 } = await import(new URL('js/crowd.js', web));
const { createHumanLayer, pendingBuilds } = await import(new URL('js/humans.js', web));
hooks.deregister();
const loader = await gltfLoader();
const folder = new URL('../assets/humans/web/', import.meta.url);
const ids = ['mahoney_patrick_1835', 'reynolds_mary_1904_maid', 'child_boy_1904'];
const gltfs = new Map();
for (const id of ids)
  gltfs.set(id, await loader.parseAsync(geometryOnly(await fs.readFile(new URL(id + '.lod3.glb', folder))), ''));

// T-4325. Exercise the real human queue under controlled frame delivery.
// The duration report is diagnostic. No GPU or hardware frame rate is inferred.
const frameQueue = [];
const frame = globalThis.requestAnimationFrame;
globalThis.requestAnimationFrame = (fn) => frameQueue.push(fn);
const drain = () => new Promise((resolve) => setImmediate(resolve));

async function trial(run, cancel = false, turns = frameQueue) {
  let refs = 0;
  const problems = [];
  const assets = {
    async acquire(id, lod) {
      assert.equal(lod, 3);
      refs++;
      return gltfs.get(id);
    },
    release() {
      refs--;
    },
    async variation() {
      return { persons: {} };
    },
    dispose() {},
  };
  const humans = createHumanLayer({ assets });
  const order = [];
  const original = humans.scheduleCrowdBody.bind(humans);
  const output = [];
  humans.scheduleCrowdBody = (distance, build) =>
    original(distance, build).then((body) => {
      if (body) {
        order.push(distance());
        output.push(body);
      }
      return body;
    });
  const layer = createCrowd({ humans, tier: 'full', run, problems });
  const list = ids.map((asset_id, i) => {
    const person = 'walker-' + i;
    const start = -100 * hash01('p:' + person);
    const d = 45 + 5 * (ids.length - i);
    return {
      person,
      asset_id,
      path: [
        [start, -d],
        [start + 100, -d],
      ],
      pace: 1.25,
      minute: 1,
      d,
    };
  });
  layer.addSource({ outdoors: () => list });
  const camera = { position: new THREE.Vector3(0, 1.6, 0) };
  const draw = () => layer.update(1 / 60, camera);
  draw();
  await drain();
  const expected = layer.sample(3).map((p) => list.find((row) => row.person === p.key).asset_id);
  assert.equal(pendingBuilds(), ids.length);
  assert.equal(layer.census().bodiesReady, 0);
  const times = [];
  while (turns.length) {
    assert.equal(turns.length, 1, 'one pending turn for the whole shared queue');
    const cb = turns.shift(),
      t = performance.now();
    cb();
    times.push(performance.now() - t);
    if (cancel && times.length === 1) layer.dispose();
    await drain();
    assert(times.length < 3000);
  }
  assert.deepEqual(problems, []);
  assert.equal(pendingBuilds(), 0);
  assert(times.length > 1, 'streaming does not block on the whole batch');
  if (!cancel) {
    draw();
    assert.equal(layer.census().bodiesReady, ids.length);
    assert.equal(layer.census().mid, ids.length);
    assert.equal(output.length, ids.length);
    assert.deepEqual(
      order,
      [...order].sort((a, b) => a - b),
    );
    for (const [i, body] of output.entries()) {
      const id = expected[i];
      const ref = buildCrowdBody(gltfs.get(id), { run });
      assert.equal(body.reps, ref.reps, 'body ' + id + ' order ' + order);
      assert(Buffer.from(body.vat.image.data.buffer).equals(Buffer.from(ref.vat.image.data.buffer)), id + ' vat');
      assert.deepEqual(body.geometry.index.array, ref.geometry.index.array);
      for (const [key, a] of Object.entries(ref.geometry.attributes))
        assert.deepEqual(body.geometry.attributes[key].array, a.array);
      assert.deepEqual(body.slots, ref.slots);
      for (const k of ['walkStride', 'walkOrigin', 'runStride', 'runFrames']) assert.equal(body[k], ref[k]);
      ref.geometry.dispose();
      ref.vat.dispose();
    }
    layer.dispose();
  } else assert.equal(output.length, 0, 'abandoned builds do not mount');
  humans.dispose();
  assert.equal(refs, 0, 'release every source exactly once');
  times.sort((a, b) => a - b);
  const q = (p) => times[Math.ceil(p * times.length) - 1];
  console.log(
    JSON.stringify({
      run,
      cancel,
      callbacks: times.length,
      medianMs: q(0.5),
      p95Ms: q(0.95),
      maxMs: q(1),
      over50: times.filter((t) => t > 50).length,
    }),
  );
}
try {
  await trial(false, true);
  await trial(false);
  await trial(true);

  // A street full of nearby actors can exhaust the entire frame allowance.
  // Even with no animation frames delivered, finish in short nearest-first
  // tasks, and let a tier switch abandon a batch between two of them.
  const scheduler = Object.getOwnPropertyDescriptor(globalThis, 'scheduler');
  const tasks = [];
  try {
    Object.defineProperty(globalThis, 'scheduler', {
      configurable: true,
      value: { postTask(cb, options) {
        assert.equal(options.priority, 'user-blocking');
        tasks.push(cb);
      } },
    });
    await trial(false, true, tasks);
    await trial(true, false, tasks);
    assert.equal(frameQueue.length, 0, 'no dependence on frames for shared work');
  } finally {
    if (scheduler) Object.defineProperty(globalThis, 'scheduler', scheduler);
    else delete globalThis.scheduler;
  }
} finally {
  if (frame) globalThis.requestAnimationFrame = frame;
  else delete globalThis.requestAnimationFrame;
}
