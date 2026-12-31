// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { gzipSync } from 'node:zlib';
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
const { packCrowdBody, restoreCrowdBody } = await import(new URL('js/crowd-body.js', web));
const { createHumanLayer, mountHumans, pendingBuilds, readPersonTable } = await import(new URL('js/humans.js', web));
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
      // T-4319: Full's layer bakes each body's seated frame too.
      const ref = buildCrowdBody(gltfs.get(id), { run, seat: true });
      assert.equal(body.reps, ref.reps, 'body ' + id + ' order ' + order);
      assert(Buffer.from(body.vat.image.data.buffer).equals(Buffer.from(ref.vat.image.data.buffer)), id + ' vat');
      assert.deepEqual(body.geometry.index.array, ref.geometry.index.array);
      for (const [key, a] of Object.entries(ref.geometry.attributes))
        assert.deepEqual(body.geometry.attributes[key].array, a.array);
      assert.deepEqual(body.slots, ref.slots);
      for (const k of ['walkStride', 'walkOrigin', 'runStride', 'runFrames', 'seatFrame', 'hipY']) assert.equal(body[k], ref[k]);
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

// Compare worker transfers with synchronous construction on real LOD3 meshes.
for (const id of ids) transferred(gltfs.get(id), id !== ids[2], id !== ids[1]);

function transferred(gltf, run, seat) {
  const { packet, transfer } = packCrowdBody(gltf, run, seat);
  const copy = structuredClone(packet, { transfer });
  assert(transfer.every((b) => !b.byteLength));
  assert.equal(restoreCrowdBody(gltf, new Map(), { ...copy, pieces: [] }), null);
  // The page has texture averages unavailable to the worker.
  const measured = new Map();
  gltf.scene.traverse((o) => {
    if (!o.material || Array.isArray(o.material)) return;
    const texture = new THREE.Texture();
    o.material.map = texture;
    measured.set(texture, [0.2 + 0.01 * measured.size, 0.6, 0.4]);
  });
  const a = restoreCrowdBody(gltf, measured, copy);
  const b = buildCrowdBody(gltf, { measured, run, seat });
  assert.equal(a.seatFrame >= 0, seat, 'the worker bakes the seated frame only when asked (T-4319)');
  assert.deepEqual(a.geometry.index.array, b.geometry.index.array);
  for (const [key, attr] of Object.entries(b.geometry.attributes))
    assert.deepEqual(a.geometry.attributes[key].array, attr.array);
  assert.deepEqual(a.vat.image.data, b.vat.image.data);
  for (const k of ['heels', 'shoulderFrames', 'height', 'slotOf', 'slots', 'skinBase', 'walkStride', 'walkOrigin', 'runStride', 'runFrames'])
    assert.deepEqual(a[k], b[k]);
  for (const body of [a, b]) {
    body.geometry.dispose();
    body.vat.dispose();
  }
  for (const texture of measured.keys()) texture.dispose();
}

// T-4359. Exercise the worker script with the same structured-clone boundary,
// and compare every row including the table shared by the earliest and latest towns.
const workerSource = await fs.readFile(new URL('js/human-table-worker.js', web), 'utf8');
for (const suffix of ['', '_1835', '_1871']) {
  const raw = await fs.readFile(new URL('hm08_variation_persons' + suffix + '.json', folder), 'utf8');
  const expected = JSON.parse(raw);
  let rows = 0, stopped = false;
  const result = await readPersonTable(new Response(suffix ? raw : JSON.stringify(expected)), () => ({
    postMessage(data) {
      const self = {
        postMessage: (message) => {
          if (message.rows) {
            assert(message.rows.length <= 32);
            rows += message.rows.length;
          }
          this.onmessage({ data: structuredClone(message) });
        },
      };
      new Function('self', workerSource)(self);
      self.onmessage({ data });
    },
    terminate() { stopped = true; },
  }));
  assert(stopped);
  assert.equal(rows, Object.keys(expected.persons).length);
  assert.deepEqual(result, expected);
}
const example = { persons: { walker: { age: 21 } } };
for (const spawn of [
  () => { throw Error('no module workers'); },
  () => ({ postMessage() { this.onerror({}); }, terminate() {} }),
  () => ({ postMessage() { this.onmessageerror({}); }, terminate() {} }),
]) {
  assert.deepEqual(await readPersonTable(new Response(JSON.stringify(example)), spawn), example);
}

// T-4807. Both paths must feed the existing identity and display checks,
// with the same ordered records and no partial use of a damaged group.
{
  const grouped = 'boot-0123456789abcdef.bin', scene = '1812';
  const rows = ['one', 'two'].map(id => ({ id: 'hi_' + id, person_id: id, scene, display: 'withheld' }));
  const instances = rows.map(r => r.id);
  for (const mode of ['grouped', 'source', 'missing', 'corrupt', 'short', 'reordered', 'wrong scene', 'missing person']) {
    const requests = [], problems = [];
    const layer = await mountHumans({
      dataBase: 'https://test.invalid/data/', sceneId: scene, assets: {}, problems,
      people: { people: rows.map(r => ({ id: r.person_id })) }, contract: { l1: { in_force: false } },
      fetchImpl: async (url) => {
        assert.ok(url.pathname.startsWith('/data/humans/instances/1812/'));
        const file = url.pathname.split('/').pop();
        requests.push(file);
        if (file === 'index.json') return Response.json({ scene, instances, grouped: mode === 'source' ? undefined : grouped });
        if (file === grouped) {
          if (mode === 'missing') return new Response(null, { status: 404 });
          if (mode === 'corrupt') return new Response('broken');
          const group = structuredClone(rows);
          if (mode === 'short') group.pop();
          if (mode === 'reordered') group.reverse();
          if (mode === 'wrong scene') group[0].scene = '1835';
          if (mode === 'missing person') group[1].id = 'hi_other';
          return new Response(gzipSync(JSON.stringify(group)));
        }
        if (mode === 'missing person' && file === 'hi_two.json') return new Response(null, { status: 404 });
        return Response.json(rows.find(r => r.id + '.json' === file));
      },
    });
    const expected = mode === 'missing person' ? rows.slice(0, 1) : rows;
    assert.deepEqual(layer.records, expected, mode);
    assert.deepEqual(layer.withheld, expected.map(r => r.id), mode);
    assert.deepEqual(requests, ['index.json', ...(mode === 'source' ? [] : [grouped]),
      ...(mode === 'grouped' ? [] : instances.map(id => id + '.json'))], mode);
    if (mode === 'missing person') assert.match(problems.join(), /hi_two did not load/);
    else assert.deepEqual(problems, [], mode);
    layer.dispose();
  }
}
