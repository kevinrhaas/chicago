// SPDX-License-Identifier: GPL-3.0-or-later
// T-3902: exercise actual published faces, the shared near-face allowance and the mouth.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { registerHooks } from 'node:module';
const here = new URL('../', import.meta.url), vendor = new URL('renderers/web/vendor/three-0.185.1/', here);
const threeURL = new URL('three.module.js', vendor).href;
registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: threeURL, shortCircuit: true } : next(s, c) });
const THREE = await import(threeURL);
const { GLTFLoader } = await import(new URL('addons/loaders/GLTFLoader.js', vendor));
const { MeshoptDecoder } = await import(new URL('addons/libs/meshopt_decoder.module.js', vendor));
const { surfaceFor, restMatrix, headFrame, shapeBlink } = await import(new URL('renderers/web/js/human-skin.js', here));
const { createMouth, MOUTH, lipRim, drawnTeeth, drawnLook, teethGeometry } = await import(new URL('renderers/web/js/human-mouth.js', here));
const { createExpressionPool, createHumanExpression, expressionCost, EXPRESSION_NAMES, EXPRESSION_TARGETS } = await import(new URL('renderers/web/js/human-expression.js', here));
const { dressHair } = await import(new URL('renderers/web/js/human-hair.js', here));
await MeshoptDecoder.ready;
globalThis.self ??= globalThis;

function bare(bytes) {
  const n = bytes.readUInt32LE(12), doc = JSON.parse(bytes.subarray(20, 20 + n));
  for (const material of doc.materials ?? []) {
    delete material.normalTexture; delete material.occlusionTexture; delete material.emissiveTexture;
    if (material.pbrMetallicRoughness) { delete material.pbrMetallicRoughness.baseColorTexture; delete material.pbrMetallicRoughness.metallicRoughnessTexture; }
  }
  const a = Buffer.from(JSON.stringify(doc)), json = Buffer.concat([a, Buffer.alloc(-a.length & 3, 32)]), bin = bytes.subarray(28 + n), out = Buffer.alloc(28 + json.length + bin.length);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(json.length, 12); out.writeUInt32LE(0x4e4f534a, 16); json.copy(out, 20);
  out.writeUInt32LE(bin.length, 20 + json.length); out.writeUInt32LE(0x004e4942, 24 + json.length); bin.copy(out, 28 + json.length);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}
async function body(asset = 'settler_1812', lod = 0) {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bare(await fs.readFile(new URL(`assets/humans/web/${asset}.lod${lod}.glb`, here))), '');
  const root = gltf.scene; root.updateMatrixWorld(true);
  let skin = null;
  root.traverse(o => { if (!skin && o.isSkinnedMesh && surfaceFor(o.material) === 'skin') skin = o; });
  assert(skin);
  shapeBlink(skin, root);
  const mouth = createMouth({ id: asset, scene: root }); root.userData.chiMouth = mouth;
  return { root, skin, mouth };
}
function addTeeth({ root, skin }) {
  const matrix = restMatrix(skin, root), strips = drawnTeeth(skin.geometry, { metres: matrix, look: drawnLook({ id: 'expression-teeth', age: 40 }) });
  const g = teethGeometry(skin.geometry, { metres: matrix, apart: true, strips: strips.map(row => ({ strip: row.strip, bone: skin.skeleton.bones.findIndex(b => b.name === row.bone) })) });
  const mesh = new THREE.SkinnedMesh(g, skin.material); mesh.userData.chiTeeth = true;
  mesh.position.copy(skin.position); mesh.quaternion.copy(skin.quaternion); mesh.scale.copy(skin.scale);
  mesh.bind(skin.skeleton, skin.bindMatrix); skin.parent.add(mesh);
  return mesh;
}
const poolOf = (options = {}) => createExpressionPool({ detail: 'full', maxBytes: 64 * 1024 ** 2, ...options });
function ownMotion(skin, root) {
  const p = skin.geometry.attributes.position, R = restMatrix(skin, root), R3 = new THREE.Matrix3().setFromMatrix4(R), f = headFrame(skin, root), v = new THREE.Vector3(), d = new THREE.Vector3();
  const out = [];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(R).sub(f.o);
    const at = [v.dot(f.x), v.dot(f.y), v.dot(f.z)]; d.set(0, 0, 0);
    for (const name of EXPRESSION_TARGETS) {
      const k = skin.morphTargetDictionary[name], t = skin.geometry.morphAttributes.position[k], w = skin.morphTargetInfluences[k];
      d.x += t.getX(i) * w; d.y += t.getY(i) * w; d.z += t.getZ(i) * w;
    }
    d.applyMatrix3(R3); out.push({ at, move: [d.dot(f.x), d.dot(f.y), d.dot(f.z)] });
  }
  return out;
}
function regionMean(points, test, axis = 1) {
  const found = points.filter(p => test(p.at)); assert(found.length > 3, 'an anatomical region is represented');
  return found.reduce((sum, p) => sum + p.move[axis], 0) / found.length;
}
function snapshotOriginal(skin) {
  return { geometry: skin.geometry, material: skin.material, names: { ...skin.morphTargetDictionary }, weights: skin.morphTargetInfluences.slice(),
    positions: skin.geometry.attributes.position.array?.slice() ?? skin.geometry.attributes.position.data.array.slice(),
    targets: skin.geometry.morphAttributes.position.slice() };
}
function exactOriginal(skin, original) {
  assert.equal(skin.geometry, original.geometry); assert.equal(skin.material, original.material);
  assert.deepEqual(skin.morphTargetDictionary, original.names);
  assert.deepEqual(skin.geometry.attributes.position.array ?? skin.geometry.attributes.position.data.array, original.positions);
  assert.deepEqual(skin.geometry.morphAttributes.position, original.targets);
}

assert.deepEqual(EXPRESSION_NAMES, ['smile', 'laugh', 'surprise', 'mad', 'scared', 'sad', 'indifferent', 'concentration']);

// Public expression commands cannot inherit Object prototype properties as poses.
{
  const expression = createHumanExpression({ id: 'invalid-commands', pool: poolOf() });
  assert.equal(expression.composeBlink(1, -.001), 1, 'looking up still gives exact lid contact');
  expression.set('smile', { intensity: .5, transition_s: 0 });
  const before = expression.snapshot();
  for (const name of ['unknown', 'constructor', '__proto__', 'toString']) {
    assert.equal(expression.set(name), false, `${name} is not an expression`);
    assert.deepEqual(expression.snapshot(), before, 'a rejected command preserves the face state');
  }
  expression.apply(0, { near: true });
  assert.equal(expression.composeBlink(1), 1, 'invalid commands cannot corrupt full blink closure');
  expression.dispose();
}

// Binding/commands alone do not spend. Light, distance and a failed byte admission leave
// the actual source geometry/material/target order exactly as found.
for (const options of [{ detail: 'light' }, { detail: 'balanced', maxBytes: 1 }]) {
  const f = await body(), old = snapshotOriginal(f.skin), pool = createExpressionPool(options), x = createHumanExpression({ scene: f.root, pool });
  x.set('surprise'); x.apply(.1, { near: true, distance: 1, mouth: f.mouth });
  exactOriginal(f.skin, old); assert.equal(pool.snapshot().bytes, 0); assert.equal(x.admitted, false);
  assert(f.mouth.snapshot().jaw_deg > 0, 'the existing real jaw is the fallback');
  assert.equal(x.composeBlink(1, .2), 1, 'a fallback blink closes fully');
  x.dispose(); x.dispose(); exactOriginal(f.skin, old);
}
{
  const f = await body(), old = snapshotOriginal(f.skin), pool = poolOf(), x = createHumanExpression({ scene: f.root, pool });
  x.set('smile'); x.apply(.1, { near: false, distance: 20 }); exactOriginal(f.skin, old);
  assert.equal(pool.snapshot().heads, 0);
  x.dispose();
}

// On actual adult and child exports each requested expression has different, bounded
// action. It moves no trunk/hand/back-of-head vertex, and its source is never edited.
const measurements = [];
for (const [asset, lod] of [['settler_1812', 0], ['lady_1812', 1], ['child_boy_1812', 0], ['child_toddler_1812', 1], ['potawatomi_girl_1812', 0]]) {
  const f = await body(asset, lod), old = snapshotOriginal(f.skin), pool = poolOf(), x = createHumanExpression({ id: asset, scene: f.root, pool });
  assert.equal(pool.snapshot().heads, 0); assert.equal(x.set('not-a-face'), false);
  const start = performance.now(); x.set('smile', { intensity: 1, transition_s: 0 }); x.apply(0, { near: true, distance: 1 });
  const buildMs = performance.now() - start; assert(x.admitted);
  const owned = f.skin.geometry;
  assert.equal(owned.attributes.position, old.geometry.attributes.position);
  assert.equal(f.skin.material, old.material);
  const signatures = new Set(); let maximum = 0;
  for (const name of EXPRESSION_NAMES) {
    x.set(name, { intensity: 1, transition_s: 0 }); x.apply(0, { near: true, distance: 1 });
    if (name === 'indifferent') { exactOriginal(f.skin, old); continue; }
    const points = ownMotion(f.skin, f.root);
    const signature = points.map(p => p.move.map(v => Math.round(v * 1e6)).join(',')).join('|'); signatures.add(signature);
    for (const p of points) {
      const distance = Math.hypot(...p.move); maximum = Math.max(maximum, distance);
      assert(distance < .009, `${asset} ${name}: no large facial warp (${distance})`);
      if (p.at[1] < -.15 || p.at[2] < -.045 || Math.abs(p.at[0]) > .09) assert.equal(distance, 0, `${asset} ${name}: only the front face moves`);
    }
    for (let i = 0; i < f.skin.geometry.attributes.normal.count; i++) {
      const base = new THREE.Vector3().fromBufferAttribute(f.skin.geometry.attributes.normal, i), normal = base.clone();
      for (const key of EXPRESSION_TARGETS) {
        const k = f.skin.morphTargetDictionary[key], a = f.skin.geometry.morphAttributes.normal[k], w = f.skin.morphTargetInfluences[k];
        normal.x += a.getX(i) * w; normal.y += a.getY(i) * w; normal.z += a.getZ(i) * w;
      }
      assert(Number.isFinite(normal.lengthSq()), `${asset} ${name}: finite normal`);
      if (base.lengthSq() > .5) assert(normal.dot(base) > .4, `${asset} ${name}: no flipped facial normal`);
    }
    assert.equal(x.composeBlink(1, .25), 1, `${name}: a natural blink shuts fully`);
    if (name === 'surprise' || name === 'scared') assert(x.composeBlink(0) < 0, `${name}: lids widen`);
    if (name === 'smile' || name === 'laugh') assert(x.composeBlink(0) > 0, `${name}: cheeks and lids rise together`);
  }
  assert.equal(signatures.size, 7, 'all seven non-neutral commands really differ (T-4300 adds concentration)');
  // Between commands the immutable fields are the same objects and retain their versions.
  x.set('smile', { transition_s: .4 }); x.apply(.1, { near: true, distance: 1 });
  const fields = EXPRESSION_TARGETS.map(name => f.skin.geometry.morphAttributes.position[f.skin.morphTargetDictionary[name]]), arrays = fields.map(a => a.array.slice());
  const stable = f.skin.geometry, versions = fields.map(a => a.version), held = x.snapshot();
  x.apply(0, { near: true, distance: 1 }); assert.deepEqual(x.snapshot(), held, 'a held frame is exact');
  for (let i = 0; i < 60; i++) x.apply(1 / 60, { near: true, distance: 1 });
  assert.equal(f.skin.geometry, stable); assert.deepEqual(fields.map(a => a.version), versions, 'no per-frame morph uploads');
  for (let i = 0; i < fields.length; i++) assert.deepEqual(fields[i].array, arrays[i], 'immutable target values between commands');
  measurements.push({ asset, lod, vertices: old.geometry.attributes.position.count, build_ms: +buildMs.toFixed(2), max_motion_mm: +(maximum * 1000).toFixed(2), ...expressionCost(f.root) });
  x.clear({ transition_s: 0 }); x.apply(0, { near: true, distance: 1 }); exactOriginal(f.skin, old);
  assert.equal(pool.snapshot().heads, 0); x.dispose();
}

// Check the meaning of the facial action, not just the names, on an actual adult face.
{
  const f = await body(), x = createHumanExpression({ scene: f.root, pool: poolOf() });
  x.set('smile', { intensity: 1, transition_s: 0 }); x.apply(0, { near: true, distance: 1 });
  const rim = lipRim(f.skin.geometry.attributes.uv), R = restMatrix(f.skin, f.root), frame = headFrame(f.skin, f.root), v = new THREE.Vector3();
  const lips = Array.from(rim, i => { v.fromBufferAttribute(f.skin.geometry.attributes.position, i).applyMatrix4(R).sub(frame.o); return [v.dot(frame.x), v.dot(frame.y)]; });
  const half = Math.max(...lips.map(p => Math.abs(p[0]))), line = lips.reduce((s, p) => s + p[1], 0) / lips.length;
  const corner = ([a, y, z]) => Math.abs(a) > half * .8 && Math.abs(a) < half * 1.1 && Math.abs(y - line) < .004 && z > 0;
  assert(regionMean(ownMotion(f.skin, f.root), corner) > .002, 'a smile raises both lip corners by visible millimetres');
  x.set('sad', { intensity: 1, transition_s: 0 }); x.apply(0, { near: true, distance: 1 });
  let points = ownMotion(f.skin, f.root);
  assert(regionMean(points, corner) < -.0015, 'sadness lowers the lip corners');
  assert(regionMean(points, ([a, y, z]) => Math.abs(a) > .012 && Math.abs(a) < .025 && y > .008 && y < .025 && z > -.025) > .0008, 'sadness raises the inner brows');
  x.set('mad', { intensity: 1, transition_s: 0 }); x.apply(0, { near: true, distance: 1 }); points = ownMotion(f.skin, f.root);
  assert(regionMean(points, ([a, y, z]) => Math.abs(a) > .012 && Math.abs(a) < .025 && y > .008 && y < .025 && z > -.025) < -.0007, 'anger lowers the inner brows');
  x.dispose();
}

// Facial cards and teeth are counted; source attributes stay source-owned on cleanup.
{
  const f = await body('glessner_john_j_1904'), teeth = addTeeth(f);
  const hair = dressHair(f.root, { lod: 0, person: 'glessner_john_j', year: 1904 }); assert(hair?.face);
  const originals = [f.skin, teeth, hair.face].map(mesh => ({ mesh, geometry: mesh.geometry }));
  // T-4300: a Full pool with spare bytes admits the articulated set (eleven fields).
  const before = expressionCost(f.root, { articulated: true }), pool = poolOf(), x = createHumanExpression({ scene: f.root, pool });
  x.set('smile', { intensity: .6, transition_s: 0 }); x.apply(0, { near: true, distance: 1 });
  assert.equal(before.meshes, 3); assert.equal(pool.snapshot().bytes, before.bytes);
  assert.equal(f.skin.geometry.morphAttributes.position.length, teeth.geometry.morphAttributes.position.length, 'one material keeps one program for skin and teeth');
  for (const name of EXPRESSION_TARGETS) assert(hair.face.morphTargetDictionary[name] !== undefined, 'the brows and whiskers move with the face');
  for (const t of teeth.geometry.morphAttributes.position) for (const value of t.array) assert.equal(value, 0, 'expression targets leave teeth to their bones');
  let disposed = 0;
  for (const { mesh } of originals) mesh.geometry.addEventListener('dispose', ev => { disposed++; assert.deepEqual(ev.target.attributes, {}, 'shared ordinary GPU attributes are detached before wrapper disposal'); });
  const withHair = pool.snapshot(); x.release();
  assert.equal(disposed, 3); for (const { mesh, geometry } of originals) assert.equal(mesh.geometry, geometry);
  assert.equal(pool.snapshot().bytes, 0); x.dispose();
  measurements.push({ asset: 'john-with-facial-cards-and-teeth', ...before, pool: withHair });
}

// A nearer face evicts a farther one; a failing request never evicts a head it cannot replace.
{
  const a = await body(), b = await body(), oldA = snapshotOriginal(a.skin), oldB = snapshotOriginal(b.skin), cost = expressionCost(a.root);
  const pool = poolOf({ maxHeads: 1, maxBytes: cost.bytes }), x = createHumanExpression({ scene: a.root, pool }), y = createHumanExpression({ scene: b.root, pool });
  x.set('smile', { transition_s: 0 }); y.set('sad', { transition_s: 0 });
  x.apply(0, { near: true, distance: 3 }); assert(x.admitted);
  y.apply(0, { near: true, distance: 4 }); assert(!y.admitted); exactOriginal(b.skin, oldB);
  y.apply(0, { near: true, distance: 1 }); assert(y.admitted); assert(!x.admitted); exactOriginal(a.skin, oldA);
  pool.configure({ detail: 'light' }); assert(!y.admitted); exactOriginal(b.skin, oldB); assert.equal(pool.snapshot().bytes, 0);
  x.dispose(); y.dispose();
}

// T-4393: The mouth leads a smile and the eyes lead surprise. Measure
// fractions of each channel's own excursion, across both frame rates.
for (const hz of [30, 120]) for (const name of ['smile', 'surprise']) {
  const x = createHumanExpression();
  x.set(name, { transition_s: .4, intensity: 1 });
  const half = () => { for (let i = 0; i < hz / 5; i++) x.apply(1 / hz, { near: true }); return x.snapshot(); };
  const mid = half(), end = half();
  assert(Math.abs(end.blend - 1) < 1e-12);
  if (name === 'smile') assert(mid.weights[3] / end.weights[3] > .55 && mid.weights[2] / end.weights[2] < .45);
  else assert(mid.lid / end.lid > .55 && mid.weights[0] / end.weights[0] > .55 && mid.jaw_deg / end.jaw_deg < .45);
  x.dispose();
}

// Pictured chiSmile remains last, follows on LOD changes, and is suppressed by a commanded
// sad face. A voice and the direct still API retain their authority over the jaw.
{
  const f = await body(), g = f.skin.geometry.clone(), n = g.attributes.position.count;
  for (const kind of Object.keys(g.morphAttributes)) g.morphAttributes[kind] = [...g.morphAttributes[kind], Object.assign(new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3), { name: 'chiSmile' })];
  g.userData.chiSmile = g.morphAttributes.position.length - 1;
  const originalNames = { ...f.skin.morphTargetDictionary };
  f.skin.geometry = g; f.skin.updateMorphTargets(); f.skin.morphTargetDictionary = { ...originalNames, chiSmile: g.userData.chiSmile }; f.mouth.bind(f.root);
  const x = createHumanExpression({ scene: f.root, pool: poolOf() });
  for (let i = 0; i < 60; i++) f.mouth.apply(1 / 60, { facing: true }); assert(f.mouth.snapshot().smile > MOUTH.attention_smile * .9);
  // T-4393: Fade the wide mouth continuously into and out of a portrait smile.
  const width = () => f.skin.morphTargetInfluences[f.skin.morphTargetDictionary.chiExprWidth];
  x.set('scared', { transition_s: 0, intensity: 1 }); x.apply(0, { near: true, distance: 1 });
  assert(width() > .8);
  for (const name of ['smile', 'scared']) {
    x.set(name, { transition_s: .4, intensity: 1 });
    for (let i = 0; i < 49; i++) {
      const before = width(); x.apply(1 / 120, { near: true, distance: 1 });
      assert(Math.abs(width() - before) < .04, `portrait mouth snaps entering ${name} at frame ${i}`);
    }
    assert.equal(width(), name === 'smile' ? 0 : .85);
  }
  x.set('sad', { transition_s: 0 }); x.apply(0, { near: true, distance: 1 });
  assert.equal(f.skin.morphTargetDictionary.chiSmile, f.skin.geometry.morphAttributes.position.length - 1);
  assert.equal(f.mouth.snapshot().smile, 0, 'the automatic greeting cannot grin through sadness');
  x.set('laugh', { transition_s: 0 }); x.apply(0, { near: true, distance: 1 }); assert(f.mouth.snapshot().jaw_deg > 3);
  f.mouth.say(0); for (let i = 0; i < 30; i++) { f.mouth.apply(1 / 60); x.apply(1 / 60, { near: true, distance: 1 }); }
  assert.equal(f.mouth.snapshot().jaw_deg, 0, 'a closed voice phoneme closes an expressive jaw');
  f.mouth.say(null).pose({ jaw: 3, smile: .4 }); assert.equal(f.mouth.snapshot().jaw_deg, 3);
  const next = createMouth({ scene: f.root }); next.follow(f.mouth); assert.deepEqual(next.state(), f.mouth.state());
  x.dispose(); assert.equal(f.skin.geometry, g);
}

// The existing actor queue can take small steps. No expression clock runs ahead while CPU
// work/program warm-up is pending, and release cancels a queued generation safely.
{
  const f = await body(), old = snapshotOriginal(f.skin), jobs = [], pool = poolOf();
  let finishWarm;
  const x = createHumanExpression({ scene: f.root, pool,
    schedule: steps => new Promise(resolve => jobs.push({ steps, resolve })),
    prepare: () => new Promise(resolve => { finishWarm = resolve; }) });
  x.set('smile'); x.apply(.1, { near: true, distance: 1 });
  assert(x.snapshot().preparing); exactOriginal(f.skin, old);
  const before = x.snapshot().weights; let count = 0, maximumStep = 0;
  for (;;) {
    const start = performance.now(), step = jobs[0].steps.next(); maximumStep = Math.max(maximumStep, performance.now() - start); count++;
    if (step.done) { jobs[0].resolve(); break; }
  }
  assert(count > 100, 'normal and field work yields within a body, not just between bodies');
  await Promise.resolve(); assert(x.snapshot().preparing, 'program warm-up is still pending');
  x.apply(.1, { near: true, distance: 1 }); assert.deepEqual(x.snapshot().weights, before, 'pending work holds expression time');
  finishWarm(); await Promise.resolve(); x.apply(.1, { near: true, distance: 1 }); assert(x.admitted);
  assert(x.snapshot().weights.some(v => v > 0), 'the prepared face starts its eased transition');
  x.release(); exactOriginal(f.skin, old); assert.equal(pool.snapshot().bytes, 0);
  x.apply(0, { near: true, distance: 1 }); assert(x.snapshot().preparing);
  for (let i = 0; i < 8; i++) jobs[1].steps.next();
  x.dispose(); assert.equal(jobs[1].steps.next().done, true, 'an obsolete generation stops at its next small step');
  jobs[1].resolve(); await Promise.resolve(); exactOriginal(f.skin, old); assert.equal(pool.snapshot().bytes, 0);
  measurements.push({ scheduled_body_steps: count, maximum_step_ms: +maximumStep.toFixed(3) });
}
for (const at of ['queue', 'program']) {
  const f = await body(), old = snapshotOriginal(f.skin), pool = poolOf(); let attempts = 0;
  const x = createHumanExpression({ scene: f.root, pool,
    schedule: at === 'queue' ? () => { attempts++; return Promise.reject(new Error('queue refused')); } : null,
    prepare: at === 'program' ? () => { attempts++; return Promise.reject(new Error('program refused')); } : null });
  x.set('sad'); x.apply(.1, { near: true, distance: 1 }); await Promise.resolve();
  assert.match(x.snapshot().error, /refused/); exactOriginal(f.skin, old); assert.equal(pool.snapshot().bytes, 0);
  for (let i = 0; i < 20; i++) x.apply(.1, { near: true, distance: 1 });
  assert.equal(attempts, 1, 'an asynchronous failure is observable and never retried every frame'); x.dispose();
}
{
  const far = await body('settler_1812', 2), x = createHumanExpression({ scene: far.root, pool: poolOf() }), g = far.skin.geometry;
  assert.equal(x.bound, false); x.set('smile'); x.apply(.1, { near: true }); assert.equal(far.skin.geometry, g); x.dispose();
}
console.log(JSON.stringify({ measurements }, null, 2));
console.log('PASS human expressions: real faces coordinate brows/cheeks/lips; immutable near-only bases, exact neutral/held frames, full blinks, budget eviction, teeth/hair, pictured smiles and voice precedence');
