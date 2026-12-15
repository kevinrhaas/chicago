// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';

// T-4318. Test the last pose that would be drawn, not just the gait clock.
// Repeat the camera reversal at both offsets of the two-frame pose cadence.
// The layer and actor run on CPU. No inference about GPU timing or pixels.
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
const { buildCrowdBody, createCrowd, hash01, WALK_FRAMES } = await import(new URL('js/crowd.js', web));
const { HumanActor } = await import(new URL('js/humans.js', web));
const { parseVariationKit } = await import(new URL('js/human-variation.js', web));
hooks.deregister();
const loader = await gltfLoader();
const folder = new URL('../assets/humans/web/', import.meta.url);
const load = (name) => fs.readFile(new URL(name, folder));
const { buffer, byteOffset, byteLength } = await load('hm08_variation_kit.bin');
const kit = parseVariationKit(
  JSON.parse(await load('hm08_variation_kit.json')),
  buffer.slice(byteOffset, byteOffset + byteLength),
);
// Compare the fore-aft span of actual footwear in world metres. This is a
// silhouette diagnostic, not a contact error. Feet can be in mid-swing.
function shoeSpan(whole, actor, body, matrix, a) {
  const v = new THREE.Vector3();
  let lo = Infinity,
    hi = -Infinity;
  function take() {
    lo = Math.min(lo, v.x);
    hi = Math.max(hi, v.x);
  }
  if (whole) {
    actor.root.updateMatrixWorld(true);
    actor.body.scene.traverse((o) => {
      if (!o.isMesh || !o.material?.name?.startsWith('footwear')) return;
      o.skeleton?.update();
      for (let i = 0; i < o.geometry.attributes.position.count; i++) {
        o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld);
        take();
      }
    });
  } else {
    const f = a.getX(0),
      t = a.getZ(0);
    for (let i = 0; i < body.reps; i++) {
      if (!body.slots[body.slotOf[i]]?.material.startsWith('footwear')) continue;
      for (let d = 0; d < 3; d++) {
        const read = (k) => THREE.DataUtils.fromHalfFloat(body.vat.image.data[4 * (k * body.reps + i) + d]);
        v.setComponent(d, read(f) * (1 - t) + read((f + 1) % WALK_FRAMES) * t);
      }
      v.applyMatrix4(matrix);
      take();
    }
  }
  assert(hi > lo);
  return hi - lo;
}
const mod = (x) => ((x % 1) + 1) % 1;
const error = (x) => Math.abs(mod(x + 0.5) - 0.5);
async function check(asset, speed, scale, repeats) {
  const parse = async (n) => loader.parseAsync(geometryOnly(await load(asset + '.lod' + n + '.glb')), '');
  const middle = await parse(3),
    near = await parse(1);
  const body = buildCrowdBody(middle);
  const person = 'crossings';
  const variation = { kit, persons: { [person]: { looks: { height_scale: scale } } } };
  const assets = {
    async acquire() {
      return middle;
    },
    release() {},
    async variation() {
      return variation;
    },
  };
  const problems = [];
  const start = -300 * hash01('p:' + person);
  const list = [
    {
      person,
      asset_id: asset,
      path: [
        [start, -45],
        [start + 300, -45],
      ],
      minute: 1,
      pace: speed,
      d: 45,
    },
  ];
  let actor,
    ready = 0;
  const humans = {
    assets,
    shown: true,
    actors: [],
    createActor(instance, options) {
      actor = new HumanActor({ instance, assets, ...options });
      // Control the stream arrival. Keep the project's walk, gait, pose and visibility code.
      actor.setLod = async () => {};
      actor.interimFor = () => {};
      ready = 2;
      return actor;
    },
  };
  const layer = createCrowd({ humans, problems, tier: 'full', scene: '1904' });
  layer.addSource({ outdoors: () => list });
  const camera = { position: new THREE.Vector3(0, 1.6, 0) };
  let prev,
    count = 0,
    entries = 0,
    exits = 0,
    maxRoot = 0,
    maxPhase = 0,
    maxDrawn = 0,
    maxSpanChange = 0,
    minWeight = 1,
    back = 0,
    missing = 0,
    double = 0;
  function step(dist, dt, measure = true) {
    camera.position.set(prev?.e || 0, 1.6, 45 - dist);
    if (actor && !actor.disposed && !actor.body && --ready <= 0) {
      actor.show(actor.build(near, 1, variation));
    }
    layer.update(dt, camera);
    if (!measure) return;
    assert.deepEqual(problems, []);
    const mesh = layer.group.getObjectByName('crowd_mid');
    const whole = !!(actor && !actor.disposed && actor.body && actor.root.visible);
    const drawn = mesh?.count || 0;
    if (drawn + Number(whole) === 0) {
      missing++;
      return;
    }
    if (drawn + Number(whole) > 1) double++;
    const matrix = new THREE.Matrix4();
    if (drawn) mesh.getMatrixAt(0, matrix);
    const e = whole ? actor.root.position.x : matrix.elements[12];
    const stride = whole ? actor.gait.strideNow : body.walkStride * scale;
    const a = mesh?.geometry.attributes.iA;
    const phase = whole
      ? mod(actor.gait.phase + (actor.animMoved || 0) / stride)
      : mod((a.getX(0) + a.getZ(0)) / WALK_FRAMES + (body.walkOrigin || 0));
    const drawnPhase = whole ? actor.gait.phase : phase;
    const weight = whole ? actor.gait.weight : 1;
    const span = shoeSpan(whole, actor, body, matrix, a);
    if (prev) {
      const delta = e - prev.e;
      if (delta <= 0) back++;
      maxRoot = Math.max(maxRoot, Math.abs(delta - speed * dt));
      if (prev.whole !== whole) {
        if (whole) entries++;
        else exits++;
        const err = error(phase - prev.phase - delta / stride);
        maxPhase = Math.max(maxPhase, err);
        maxDrawn = Math.max(maxDrawn, error(drawnPhase - prev.drawnPhase - delta / stride));

        minWeight = Math.min(minWeight, weight);
        maxSpanChange = Math.max(maxSpanChange, Math.abs(span - prev.span));
      }
    }
    prev = { e, whole, phase, drawnPhase, span };
    count++;
  }
  step(45, 1 / 60, false);
  await new Promise((r) => setImmediate(r));
  for (let k = 0; k < 24; k++) step(45, 1 / 60, false);
  step(45, 1 / 60);
  for (let i = 0; i < repeats; i++) {
    const dt = [1 / 30, 1 / 60, 1 / 120, 0.05][i % 4];
    for (let k = 0; k < 6; k++) step(25, dt);
    for (let k = 0; k < 3 + (Math.floor(i / 4) % 2); k++) step(38, dt);
    for (let k = 0; k < 4; k++) step(45, dt);
  }
  const result = {
    asset,
    speed,
    scale,
    count,
    entries,
    exits,
    maxRoot,
    maxPhase,
    maxDrawn,
    maxSpanChange,
    minWeight,
    back,
    missing,
    double,
  };
  console.log(JSON.stringify(result));
  layer.dispose();
  body.geometry.dispose();
  body.vat.dispose();
  assert.equal(count, 269);
  assert.equal(minWeight, 1);
  assert.equal(entries, repeats);
  assert.equal(exits, repeats);
  assert.equal(missing + back + double, 0);
  assert(maxRoot < 0.05 && maxPhase < 0.05 && maxDrawn < 0.05);
}
for (const [id, pace, scale] of [
  ['mahoney_patrick_1835', 1.25, 1],
  ['reynolds_mary_1904_maid', 1.25, 0.92],
  ['child_boy_1904', 0.8, 1.08],
  ['child_boy_1904', 1.6, 1],
]) {
  await check(id, pace, scale, 20);
}
