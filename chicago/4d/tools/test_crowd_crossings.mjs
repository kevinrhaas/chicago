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
const { createGoods } = await import(new URL('js/stage-props.js', web));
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
// The 1871 smooth sweep (2026-12-20): a load carried within LOAD_NEAR_M at Full is drawn by its
// kind's finer piece (crowd_load_<kind>_near); the coarse one past it. Whichever is drawing it.
const loadProxy = (layer) => {
  const near = layer.group.getObjectByName('crowd_load_bundle_near');
  return near?.count ? near : layer.group.getObjectByName('crowd_load_bundle');
};
const mod = (x) => ((x % 1) + 1) % 1;
const error = (x) => Math.abs(mod(x + 0.5) - 0.5);
async function check(asset, speed, scale, repeats, bundle = false) {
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
      load: bundle ? 'bundle' : null,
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
  let maxBundle = 0;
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
    let offset;
    if (bundle) {
      const close = layer.group.getObjectByName('jaunt-stage-goods:bundle');
      const proxy = loadProxy(layer);
      assert.equal(!!close?.visible, whole);
      assert.equal(proxy?.count, drawn);
      if (whole) {
        offset = close.position.clone().sub(actor.root.position);
      } else {
        const load = new THREE.Matrix4();
        proxy.getMatrixAt(0, load);
        offset = new THREE.Vector3().setFromMatrixPosition(load).sub(new THREE.Vector3().setFromMatrixPosition(matrix));
      }
    }
    if (prev) {
      const delta = e - prev.e;
      if (delta <= 0) back++;
      maxRoot = Math.max(maxRoot, Math.abs(delta - speed * dt));
      if (prev.whole !== whole) {
        if (bundle) maxBundle = Math.max(maxBundle, offset.distanceTo(prev.offset));
        if (whole) entries++;
        else exits++;
        const err = error(phase - prev.phase - delta / stride);
        maxPhase = Math.max(maxPhase, err);
        maxDrawn = Math.max(maxDrawn, error(drawnPhase - prev.drawnPhase - delta / stride));

        minWeight = Math.min(minWeight, weight);
        maxSpanChange = Math.max(maxSpanChange, Math.abs(span - prev.span));
      }
    }
    prev = { e, whole, phase, drawnPhase, span, offset };
    count++;
  }
  step(45, 1 / 60, false);
  await new Promise((r) => setImmediate(r));
  for (let k = 0; k < 24; k++) step(45, 1 / 60, false);
  step(45, 1 / 60);
  for (let i = 0; i < repeats; i++) {
    const dt = [1 / 30, 1 / 60, 1 / 120, 0.05][i % 4];
    for (let k = 0; k < 6; k++) {
      step(25, dt);
      // Resolve the lazy goods import before the first rig arrives.
      if (bundle && !i && !k) await new Promise((r) => setImmediate(r));
    }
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
    maxBundle,
    minWeight,
    back,
    missing,
    double,
  };
  console.log(JSON.stringify(result));
  layer.dispose();
  body.geometry.dispose();
  body.vat.dispose();
  if (bundle) assert(maxBundle < 0.05, 'bundle changes place by ' + maxBundle + ' m relative to the walker');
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

// T-4361. Keep unloaded cases above unchanged. Check the tied cloth over
// both directions of the handoff and a scaled carrier.
await check('mahoney_patrick_1835', 1.25, 1, 20, true);
await check('reynolds_mary_1904_maid', 1.25, 0.92, 20, true);

// The still and running poses also carry loads. A body without the joint
// must retain the height-based placement instead of dropping its bundle.
{
  const asset = 'mahoney_patrick_1835';
  const gltf = await loader.parseAsync(geometryOnly(await load(asset + '.lod3.glb')), '');
  const body = buildCrowdBody(gltf, { run: true });
  const { shoulderFrames: joint, runFrames } = body;
  assert(runFrames && joint.length === 3 * (WALK_FRAMES + 1 + runFrames));
  const ball = createGoods('bundle').children[0];
  const nearBox = new THREE.Box3().setFromObject(ball);
  const plain = new THREE.Group();
  plain.add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.7, 0.3).translate(0, 0.85, 0)));
  for (const kind of ['run', 'idle', 'fallback']) {
    const assets = {
      async acquire() { return kind === 'fallback' ? { scene: plain } : gltf; },
      release() {},
      async variation() { return { persons: {} }; },
    };
    const problems = [];
    const layer = createCrowd({ humans: { assets, shown: true, actors: [] }, problems, run: true });
    const start = -300 * hash01('p:carrier');
    const spot = kind === 'run'
      ? { path: [[start, -45], [start + 300, -45]], pace: 3, minute: 1 }
      : { at: { e: 0, n: -45, heading_deg: 0 }, far: true };
    const row = { ...spot, person: 'carrier', asset_id: asset, load: 'bundle', d: 45 };
    layer.addSource({ outdoors: () => [row] });
    const step = () => layer.update(1 / 30, { position: new THREE.Vector3(0, 1.6, 0) });
    step();
    await new Promise((r) => setImmediate(r));
    for (let i = 0; i < 30; i++) step();
    const mesh = layer.group.getObjectByName('crowd_mid');
    const proxy = loadProxy(layer);
    proxy.geometry.computeBoundingBox();
    const box = proxy.geometry.boundingBox;
    assert(box.min.distanceTo(nearBox.min) < 1e-6 && box.max.distanceTo(nearBox.max) < 1e-6);
    const frames = new Set();
    for (let i = 0; i < 60; i++) {
      step();
      assert.deepEqual(problems, []);
      assert.equal(proxy.count, 1);
      assert.equal(mesh.count, 1);
      const matrix = new THREE.Matrix4(), load = new THREE.Matrix4();
      mesh.getMatrixAt(0, matrix);
      proxy.getMatrixAt(0, load);
      const at = new THREE.Vector3().setFromMatrixPosition(load);
      const a = mesh.geometry.attributes.iA, f = a.getX(0), t = a.getZ(0);
      frames.add(f);
      if (kind === 'fallback') {
        assert(Math.abs(at.x - 0.2) < 1e-5 && at.y > 1.3 && at.y < 1.7);
        continue;
      }
      const next = kind === 'run' ? WALK_FRAMES + 1 + ((f - WALK_FRAMES) % runFrames) : WALK_FRAMES;
      const wanted = new THREE.Vector3().fromArray(joint, 3 * f)
        .lerp(new THREE.Vector3().fromArray(joint, 3 * next), t).applyMatrix4(matrix);
      wanted.y += 0.05;
      assert(wanted.distanceTo(at) < 1e-5, kind + ' shoulder moves independently of the body');
    }
    if (kind === 'run') assert.equal(frames.size, runFrames);
    else assert.deepEqual([...frames], [WALK_FRAMES]);
    layer.dispose();
  }
  body.geometry.dispose();
  body.vat.dispose();
  plain.children[0].geometry.dispose();
  plain.children[0].material.dispose();
}
