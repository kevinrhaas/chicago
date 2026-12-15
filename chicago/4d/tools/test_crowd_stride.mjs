// SPDX-License-Identifier: GPL-3.0-or-later
// T-4289. The loaded shoe must move back by the ground covered, including
// across the texture seam. Measure the actual clustered LOD3 points on the
// CPU and check phase against the matrices sent to the instanced draw.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';

const web = new URL('../renderers/web/', import.meta.url);
const three = new URL('vendor/three-0.185.1/', web);
const hooks = registerHooks({ resolve(spec, ctx, next) {
  if (spec === 'three') return { url: new URL('three.module.js', three).href, shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), three).href, shortCircuit: true };
  return next(spec, ctx);
} });
const THREE = await import(new URL('three.module.js', three));
const { buildCrowdBody, createCrowd, hash01, WALK_FRAMES, RUN_FRAMES, PACE_M_S } = await import(new URL('js/crowd.js', web));
hooks.deregister();
const loader = await gltfLoader();
const folder = new URL('../assets/humans/web/', import.meta.url);
const scales = [0.92, 1, 1.08], speeds = [0.8, PACE_M_S, 1.6];
const median = a => {
  a.sort((x, y) => x - y);
  return (a[Math.floor((a.length - 1) / 2)] + a[Math.floor(a.length / 2)]) / 2;
};

function soleTravel(b, file) {
  const shoes = [];
  for (let i = 0; i < b.reps; i++) {
    if (b.slots[b.slotOf[i]]?.material.startsWith('footwear')) shoes.push(i);
  }
  assert(shoes.length, file + ' has no surviving shoe points');
  const point = (k, i, d) => THREE.DataUtils.fromHalfFloat(b.vat.image.data[4 * (k * b.reps + i) + d]);
  const floor = Array.from({ length: WALK_FRAMES }, (_, k) => Math.min(...shoes.map(i => point(k, i, 1))));
  const drifts = [];
  for (let k = 0; k < WALK_FRAMES; k++) {
    const next = (k + 1) % WALK_FRAMES;
    // As in the original audit, retain points in the bottom 12 mm at both
    // ends. Restrict this to footwear so a skirt hem cannot count as a sole.
    const contact = shoes.filter(i => point(k, i, 1) < floor[k] + 0.012 && point(next, i, 1) < floor[next] + 0.012);
    assert(contact.length, file + ' missing contact at ' + k);
    const drift = contact.map(i => Math.hypot(point(next, i, 0) - point(k, i, 0),
      point(next, i, 2) - point(k, i, 2) + b.walkStride / WALK_FRAMES));
    drifts.push(median(drift));
  }
  return drifts;
}

// Feed nine walkers to a real crowd layer. Keep each on a straight stretch
// outside the near handover. Read phase from the instance attribute used for
// interpolation. Check displacement against phase, not the requested speed alone.
async function playback(gltf, stride) {
  const persons = {}, list = [], problems = [];
  const asset = gltf.scene.userData.chicago4d_human.asset_id;
  for (const scale of scales) for (const pace of speeds) {
    const lane = 32 + list.length * 2;
    let person = 'walker-' + lane;
    // Seed away from the two fades at the route ends.
    for (let i = 0; i < 30 && Math.abs(hash01('p:' + person) - 0.5) > 0.3; i++) person += 'x';
    assert(Math.abs(hash01('p:' + person) - 0.5) <= 0.3, 'no start away from the route ends');
    persons[person] = { looks: { height_scale: scale } };
    const start = -50 * hash01('p:' + person);
    list.push({ person, asset_id: asset, path: [[start, -lane], [start + 50, -lane]], pace, minute: 1, d: lane, scale });
  }
  const assets = { async acquire() { return gltf; }, release() {}, async variation() { return { persons }; } };
  const layer = createCrowd({ tier: 'full', humans: { assets, actors: [], shown: true }, problems });
  layer.addSource({ outdoors: () => list });
  const camera = new THREE.PerspectiveCamera();
  camera.position.y = 1.6;
  camera.rotation.y = Math.PI;
  camera.updateMatrixWorld();
  const step = () => layer.update(1 / 60, camera, { e: 0, n: 0 });
  step();
  await new Promise(resolve => setImmediate(resolve));
  for (let i = 0; i < 20; i++) step();
  assert.deepEqual(problems, []);
  const mesh = layer.group.getObjectByName('crowd_mid');
  const sample = () => {
    assert.equal(mesh?.count, list.length);
    const a = mesh.geometry.attributes.iA;
    return Array.from({ length: mesh.count }, (_, i) => {
      const m = new THREE.Matrix4();
      mesh.getMatrixAt(i, m);
      const lane = Math.round(m.elements[14]);
      return { e: m.elements[12], lane, scale: new THREE.Vector3().setFromMatrixScale(m).y,
        phase: (a.getX(i) + a.getZ(i)) / WALK_FRAMES };
    });
  };
  let prev = sample();
  for (let frame = 0; frame < 120; frame++) {
    step();
    const now = sample();
    for (const p of now) {
      const old = prev.find(a => a.lane === p.lane);
      const { pace, scale } = list.find(t => t.d === p.lane);
      const moved = p.e - old.e;
      assert(Math.abs(p.scale - scale) < 1e-6 && Math.abs(moved - pace / 60) < 1e-5);
      assert(Math.abs(((p.phase - old.phase + 1) % 1) * stride * scale - moved) < 1e-5,
        asset + ' walk phase disagrees with ground distance at ' + pace + ' m/s, scale ' + scale);
    }
    prev = now;
  }
  layer.dispose();
}

const files = (await fs.readdir(folder)).filter(f => f.endsWith('.lod3.glb') && !f.includes('fixture')).sort();
assert(files.length);
for (const file of files) {
  const gltf = await loader.parseAsync(geometryOnly(await fs.readFile(new URL(file, folder))), '');
  const b = buildCrowdBody(gltf, { run: true });
  assert.equal(b.runFrames, RUN_FRAMES);
  assert(b.runStride > b.walkStride);
  const drifts = soleTravel(b, file);
  const worstMedian = median(drifts) * Math.max(...scales);
  assert(worstMedian < 0.01, file + ' median drift ' + worstMedian + ' m');
  const cadence = 120 * PACE_M_S / b.walkStride;
  assert(cadence > 85 && cadence < (/toddler/.test(file) ? 220 : 165), file + ' cadence ' + cadence);
  await playback(gltf, b.walkStride);
  console.log(file, 'stride', b.walkStride.toFixed(3), 'm, steps/min', Math.round(cadence),
    'worst median drift', (1000 * worstMedian).toFixed(2), 'mm');
  b.geometry.dispose(); b.vat.dispose();
}
console.log('T-4289: PASS', files.length, 'bodies ×', scales.length, 'scales ×', speeds.length, 'speeds');
