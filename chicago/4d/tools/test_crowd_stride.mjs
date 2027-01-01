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
  const { normal, aLift, aRegion } = b.geometry.attributes;
  const shoes = [], skin = [];
  for (let i = 0; i < b.reps; i++) {
    if (b.slots[b.slotOf[i]]?.material.startsWith('footwear')) shoes.push(i);
    if (aRegion.getX(i) === 1) skin.push(i);
  }
  assert(shoes.length, file + ' has no surviving shoe points');
  const point = (k, i, d) => THREE.DataUtils.fromHalfFloat(b.vat.image.data[4 * (k * b.reps + i) + d]);
  const floor = Array.from({ length: WALK_FRAMES }, (_, k) => Math.min(...shoes.map(i => point(k, i, 1))));
  // T-4393. Include the actual outward layer lift. The downward-facing
  // outsole can be below ground even with a perfectly planted ankle.
  // In flight neither foot has to support the body. Skin must still
  // stay above the soles, including a toddler's hands during a run.
  for (let k = 0; k < WALK_FRAMES + 1 + b.runFrames; k++) {
    const height = i => point(k, i, 1) + normal.getY(i) * aLift.getX(i);
    const ground = Math.min(...shoes.map(height));
    if (k <= WALK_FRAMES) assert(ground > -0.002 && ground < 0.01, `${file} frame ${k} supporting sole ${(ground * 1000).toFixed(1)} mm`);
    assert(skin.every(i => height(i) > ground), `${file} frame ${k} exposed skin below sole`);
  }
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

// Feed nine solo walkers and a pair to a real crowd layer. Keep each on a straight stretch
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
  // T-4863. Two abreast, one yielding for a second. The other must
  // shorten their advance too, without slowing the one yielding twice.
  for (const order of [0, 1]) {
    const d = 30 + order, person = 'pair-' + order, path = [[-25, -d], [25, -d]];
    persons[person] = { looks: { height_scale: 1 } };
    list.push({ person, asset_id: asset, path, returnPath: path, phase: 0.5, minute: 1, d,
      pace: PACE_M_S, scale: 1, party: { id: 'pair', order, behind: 0 } });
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
    const yielding = layer.spacingActors().find(a => a.id === 'walker:pair-0');
    const k = frame < 60 ? 0.4 : 1;
    yielding.paceK = yielding.strideK = k;
    step();
    const now = sample();
    for (const p of now) {
      const old = prev.find(a => a.lane === p.lane);
      const { pace, scale, party } = list.find(t => t.d === p.lane);
      const moved = p.e - old.e;
      assert(Math.abs(p.scale - scale) < 1e-6 && Math.abs(moved - pace * (party ? k : 1) / 60) < 1e-5);
      assert(Math.abs(((p.phase - old.phase + 1) % 1) * stride * scale - moved) < 1e-5,
        asset + ' lane ' + p.lane + ' walk phase disagrees with ground distance at ' + pace + ' m/s, scale ' + scale);
    }
    prev = now;
  }
  layer.dispose();
}

// T-4367. A dropped tread used to take both shoes down with the root,
// even with one heel still planted on the upper step.
async function descent(gltf, body) {
  const person = 'crossings', asset_id = gltf.scene.userData.chicago4d_human.asset_id;
  const start = -300 * hash01('p:' + person), d = 40;
  const walker = { person, asset_id, path: [[start, -d], [start + 300, -d]], pace: 1.25, minute: 1, d };
  const heightAt = e => e < 1.2 ? 0.32 : e < 1.8 ? 0.16 : 0;
  const assets = { async acquire() { return gltf; }, release() {} }, problems = [];
  const layer = createCrowd({ tier: 'full', humans: { assets, actors: [], shown: true }, heightAt, problems });
  layer.addSource({ outdoors: () => [walker] });
  const camera = new THREE.PerspectiveCamera();
  camera.position.y = 1.6;
  camera.rotation.y = Math.PI;
  camera.updateMatrixWorld();
  const step = () => layer.update(1 / 120, camera, { e: 0, n: 0 });
  step();
  await new Promise(resolve => setImmediate(resolve));
  const matrix = new THREE.Matrix4();
  let supported = 0, level = 0, previous = null;
  for (let i = 0; i < 360; i++) {
    step();
    const mesh = layer.group.getObjectByName('crowd_mid');
    if (i < 60) continue;
    assert.equal(mesh.count, 1);
    mesh.getMatrixAt(0, matrix);
    const { iA, iStep } = mesh.geometry.attributes;
    const x = matrix.elements[12], y = matrix.elements[13], scale = new THREE.Vector3().setFromMatrixScale(matrix).y;
    const lift = [iStep.getX(0), iStep.getY(0)];
    // T-4325: a change includes putting the heel back on level ground.
    if (previous && lift.some((x, j) => x !== previous.lift[j])) {
      assert(iStep.version > previous.version, 'each changed heel lift reaches the instance buffer');
    }
    previous = { lift, version: iStep.version };
    if (x < 1.2 || x > 2.6) { assert.deepEqual(lift, [0, 0]); level++; }
    for (let side = 0; side < 2; side++) {
      const f = iA.getX(0), ft = iA.getZ(0);
      const heel = body.heels[2 * f + side] * (1 - ft) + body.heels[2 * ((f + 1) % WALK_FRAMES) + side] * ft;
      assert(Number.isFinite(heel));
      if (heightAt(x + heel * scale) > y + 0.12) {
        assert(y + lift[side] * scale > heightAt(x + heel * scale) - 0.025, 'trailing heel sank into a tread');
        assert.equal(lift[1 - side], 0, 'the front shoe must still come down');
        supported++;
      }
    }
  }
  assert.deepEqual(problems, []);
  assert(level > 100 && supported > 5, 'exercise level ground and both feet straddling the edge');
  console.log('T-4367: level and supported heel samples', level, supported);
  layer.dispose();
}

const files = (await fs.readdir(folder)).filter(f => f.endsWith('.lod3.glb') && !f.includes('fixture')).sort();
const treadAsset = 'mahoney_patrick_1835.lod3.glb';
assert(files.length);
assert(files.includes(treadAsset));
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
  if (file === treadAsset) await descent(gltf, b);
  console.log(file, 'stride', b.walkStride.toFixed(3), 'm, steps/min', Math.round(cadence),
    'worst median drift', (1000 * worstMedian).toFixed(2), 'mm');
  b.geometry.dispose(); b.vat.dispose();
}
console.log('T-4289: PASS', files.length, 'bodies ×', scales.length, 'scales ×', speeds.length, 'speeds');
