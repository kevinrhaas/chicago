// SPDX-License-Identifier: GPL-3.0-or-later
// T-3472: people on foot walk like people (renderers/web/js/human-gait.js), on the real
// exports, on the CPU. Over the baked walk clip it must: walk each person at their own
// pace and stride (men faster and longer than women, the old slower and shorter, a skirt
// shorter); keep the stance foot planted (the heel, then the sole, then the ball do not
// slide) and every sole vertex out of the ground and on it in mid-stance; bend the knee
// on loading and fold it in swing as the measured curves do; bob, sway and turn the
// pelvis by centimetres and degrees; take a closing step and hand back to the clip; hold
// its walk across a LOD swap; plant through a turn; and be deterministic.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const here = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', here);
const three = new URL('three.core.js', vendor).href;
const THREE = await import(three);
const data = text => `data:text/javascript;base64,${Buffer.from(text).toString('base64')}`;
const utils = {};
for (const name of ['BufferGeometryUtils', 'SkeletonUtils']) {
  utils[name] = data((await fs.readFile(new URL(`addons/utils/${name}.js`, vendor), 'utf8')).replace("from 'three'", `from '${three}'`));
}
const gltfURL = new URL('addons/loaders/GLTFLoader.js', vendor);
const loaderSource = (await fs.readFile(gltfURL, 'utf8')).replace(/from '([^']+)'/g, (_, spec) => {
  const name = Object.keys(utils).find(k => spec.endsWith(`/${k}.js`));
  return `from '${spec === 'three' ? three : name ? utils[name] : new URL(spec, gltfURL).href}'`;
});
const { GLTFLoader } = await import(data(loaderSource));
const { MeshoptDecoder } = await import(new URL('addons/libs/meshopt_decoder.module.js', vendor));
await MeshoptDecoder.ready;
globalThis.self ??= globalThis;
const js = async (name) => (await fs.readFile(new URL(`renderers/web/js/${name}`, here), 'utf8')).replace("from 'three'", `from '${three}'`);
const { createHumanGait, gaitProfile, curveAt, GAIT_CURVES } = await import(data(await js('human-gait.js')));

function geometryOnly(bytes) {
  const n = bytes.readUInt32LE(12), doc = JSON.parse(bytes.subarray(20, 20 + n));
  for (const m of doc.materials ?? []) {
    delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture;
    if (m.pbrMetallicRoughness) { delete m.pbrMetallicRoughness.baseColorTexture; delete m.pbrMetallicRoughness.metallicRoughnessTexture; }
  }
  const json0 = Buffer.from(JSON.stringify(doc)), json = Buffer.concat([json0, Buffer.alloc(-json0.length & 3, 32)]);
  const bin = bytes.subarray(28 + n), out = Buffer.alloc(28 + json.length + bin.length);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(json.length, 12); out.writeUInt32LE(0x4e4f534a, 16); json.copy(out, 20);
  out.writeUInt32LE(bin.length, 20 + json.length); out.writeUInt32LE(0x004e4942, 24 + json.length); bin.copy(out, 28 + json.length);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}

// The tables are whole cycles.
for (const k of Object.keys(GAIT_CURVES)) assert.equal(GAIT_CURVES[k][0], GAIT_CURVES[k][20], `${k} closes its cycle`);
assert.ok(Math.abs(curveAt(GAIT_CURVES.knee, 0.725) - 62) < 2, 'knee peak in swing');
assert.equal(createHumanGait({ id: 'x', scene: new THREE.Group() }), null, 'a non-contract rig is left alone');

// Profiles: bounded by the adult means.
{
  const man = gaitProfile({ sex: 'male', age: 35, height: 1.75 }), woman = gaitProfile({ sex: 'female', age: 35, height: 1.62 });
  const old = gaitProfile({ sex: 'male', age: 70, height: 1.75 }), lady = gaitProfile({ sex: 'female', age: 35, height: 1.62, skirt: true });
  for (const p of [man, woman, old, lady]) {
    assert.ok(p.speed > 0.95 && p.speed < 1.5, `speed ${p.speed}`);
    assert.ok(p.cadence * 60 > 95 && p.cadence * 60 < 125, `cadence ${p.cadence * 60}`);
  }
  assert.ok(man.speed > woman.speed && man.stride > woman.stride && old.speed < man.speed && old.stride < man.stride && lady.stride < woman.stride);
  console.log(`profiles: man ${man.speed.toFixed(2)} m/s ${man.stride.toFixed(2)} m ${(man.cadence * 60).toFixed(0)}/min, woman ${woman.speed.toFixed(2)} ${woman.stride.toFixed(2)} ${(woman.cadence * 60).toFixed(0)}, in a skirt ${lady.speed.toFixed(2)} ${lady.stride.toFixed(2)} ${(lady.cadence * 60).toFixed(0)}, at 70 ${old.speed.toFixed(2)} ${old.stride.toFixed(2)}: PASS`);
}

async function load(asset, lod = 0) {
  const bytes = await fs.readFile(new URL(`assets/humans/web/${asset}.lod${lod}.glb`, here));
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(geometryOnly(bytes), '');
}

// Handoff from an animated shared body partway through a stride.
for (const phase of [0, 0.24, 0.51, 0.93]) {
  const { scene } = await load('bardwell_otis_1835', 2);
  scene.updateMatrixWorld(true);
  const gait = createHumanGait({ scene });
  gait.resumeAt(phase);
  gait.apply(1 / 60, { state: 'walking', moved: 0.02 });
  assert.ok(Math.abs(gait.phase - ((phase + 0.02 / gait.strideNow) % 1)) < 1e-6);
  assert.equal(gait.pace, 1, 'a person already walking does not start from rest');
  assert.equal(gait.weight, 1, 'draw the gait on the first handoff frame');
  assert.ok(Math.abs(gait.speedNow - 1.2) < 1e-6, 'keep the incoming speed without easing up from idle');
}

/** Walk `asset` for `seconds` along a path (a straight line, or an arc of `turn` deg/s), then stop. */
async function walk(asset, { id = asset, profile, seconds = 6, turn = 0, lod = 0, swapAt = null, scale = 1, speed = null, accel = 0, contactGeometry = false, hz = 60 } = {}) {
  let gltf = await load(asset, lod);
  const root = new THREE.Group(); root.position.set(3, 0.2, -2); root.rotation.y = 0.4; root.add(gltf.scene);
  gltf.scene.scale.setScalar(scale);
  let mixer = new THREE.AnimationMixer(gltf.scene);
  mixer.clipAction(gltf.animations.find(a => a.name === 'walk')).play(); mixer.update(0); root.updateMatrixWorld(true);
  const gait = createHumanGait({ id, scene: gltf.scene, profile });
  assert.ok(gait?.bound, `${asset} binds`);
  const bones = () => { const B = {}; gltf.scene.traverse(o => { if (o.isBone) B[o.name] = o; }); return B; };
  let B = bones();
  // Sole vertices: the body's skin weighted to the feet.
  let soles = [], skinPlants = { l: null, r: null }, skinSlide = 0, skinContacts = 0;
  const pickSoles = () => {
    soles = [];
    skinPlants = { l: null, r: null };
    gltf.scene.traverse(o => {
      if (!o.isSkinnedMesh) return;
      const sk = o.skeleton, si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight, pos = o.geometry.attributes.position;
      const ids = { l: ['foot_l', 'ball_l'], r: ['foot_r', 'ball_r'] };
      for (let i = 0; i < pos.count; i += 3) for (const s of ['l', 'r']) {
        let w = 0;
        for (let k = 0; k < 4; k++) if (ids[s].includes(sk.bones[si.getComponent(i, k)]?.name)) w += sw.getComponent(i, k);
        if (w > 0.9) soles.push({ mesh: o, i, s });
      }
    });
  };
  pickSoles();
  const v = new THREE.Vector3();
  const dt = 1 / hz;
  const log = [];
  let state = 'standing', walked = 0, vRun = 0;
  for (let f = 0; f < hz * (seconds + 3); f++) {
    const t = f * dt;
    state = t > 0.4 && t < 0.4 + seconds ? 'walking' : 'standing';
    let moved = 0;
    if (state === 'walking') {
      // T-3553: a set pace (a run), gathered as humans.js gathers it (`accel`, s), or the walker's own.
      if (speed !== null) vRun = accel > 0 ? vRun + (speed - vRun) * (1 - Math.exp(-dt / accel)) : speed;
      moved = (speed !== null ? vRun : gait.speed * gait.pace) * dt;
      root.rotation.y += turn * Math.PI / 180 * dt;
      root.position.add(new THREE.Vector3(Math.sin(root.rotation.y), 0, Math.cos(root.rotation.y)).multiplyScalar(moved));
      walked += moved;
    }
    if (swapAt !== null && Math.abs(t - swapAt) < dt / 2) {
      // A LOD swap: a new body, the same walk.
      root.remove(gltf.scene);
      gltf = await load(asset, 1); gltf.scene.scale.setScalar(scale); root.add(gltf.scene);
      mixer = new THREE.AnimationMixer(gltf.scene);
      mixer.clipAction(gltf.animations.find(a => a.name === 'walk')).play(); mixer.update(0);
      root.updateMatrixWorld(true);
      assert.ok(gait.bind(gltf.scene), 'rebinds on a LOD swap');
      B = bones(); pickSoles();
    }
    root.updateMatrixWorld(true);
    mixer.update(dt);
    gait.apply(dt, { state, root, moved });
    gltf.scene.updateMatrixWorld(true);
    const W = n => B[n].getWorldPosition(new THREE.Vector3());
    const knee = s => 180 - W('thigh_' + s).sub(W('calf_' + s)).angleTo(W('foot_' + s).sub(W('calf_' + s))) * 180 / Math.PI;
    let low = { l: Infinity, r: Infinity };
    if (f % 2 === 0) for (const p of soles) { p.mesh.getVertexPosition(p.i, v); p.mesh.localToWorld(v); low[p.s] = Math.min(low[p.s], v.y - root.position.y); }
    // T-3904: judge actual skinned sole points as well as the ankle. A planted ankle can
    // stay put while the shoe turns around it, scraping its sole across the ground.
    if (contactGeometry && f % 2 === 0) for (const s of ['l', 'r']) {
      const c = ((gait.phase - (s === 'l' ? 0 : 0.5)) % 1 + 1) % 1;
      if (gait.mode === 'walk' && t > 1.6 && gait.weight === 1 && c > 0.14 && c < 0.30) {
        if (!skinPlants[s]) {
          skinPlants[s] = soles.filter(p => p.s === s).flatMap(p => {
            p.mesh.getVertexPosition(p.i, v); p.mesh.localToWorld(v);
            return v.y - root.position.y < low[s] + 0.008 ? [{ ...p, at: v.clone() }] : [];
          });
          skinContacts += skinPlants[s].length;
        }
        for (const p of skinPlants[s]) {
          p.mesh.getVertexPosition(p.i, v); p.mesh.localToWorld(v);
          skinSlide = Math.max(skinSlide, Math.hypot(v.x - p.at.x, v.z - p.at.z));
        }
      } else skinPlants[s] = null;
    }
    log.push({ t, state, snap: gait.snapshot(), phase: gait.phase, weight: gait.weight, mode: gait.mode,
      foot: { l: W('foot_l'), r: W('foot_r') }, ball: { l: W('ball_l'), r: W('ball_r') }, pelvis: W('pelvis').y - root.position.y,
      knee: { l: knee('l'), r: knee('r') }, low, root: root.position.clone(), rootYaw: root.rotation.y,
      thigh: { l: W('calf_l').sub(W('thigh_l')), r: W('calf_r').sub(W('thigh_r')) } });
  }
  return { gait, log, walked, skinSlide, skinContacts };
}

const OFF = { l: 0, r: 0.5 };
function judge(name, run, { lodSwap = false, swingMax = 72, size = 1 } = {}) {
  const { gait, log } = run;
  const P = gait.profile;
  const steady = log.filter(r => r.mode === 'walk' && r.t > 1.6 && r.t < log.at(-1).t - 3.2 && r.weight === 1);
  assert.ok(steady.length > 120, `${name}: enough steady walking`);
  // Contact points: the ankle while the foot is flat, the ball while the heel rises.
  let flatSlide = 0, ballSlide = 0, sink = 0, float = 0;
  const plants = { l: [], r: [] };
  for (const s of ['l', 'r']) {
    let flat0 = null, ball0 = null;
    for (const r of steady) {
      const c = ((r.phase - OFF[s]) % 1 + 1) % 1;
      if (c > 0.12 && c < 0.31) { flat0 ??= r.foot[s]; flatSlide = Math.max(flatSlide, Math.hypot(r.foot[s].x - flat0.x, r.foot[s].z - flat0.z)); }
      else if (flat0) { plants[s].push(flat0); flat0 = null; }
      if (c > 0.36 && c < 0.58) { ball0 ??= r.ball[s]; ballSlide = Math.max(ballSlide, Math.hypot(r.ball[s].x - ball0.x, r.ball[s].z - ball0.z)); }
      else ball0 = null;
      if (Number.isFinite(r.low[s])) {
        sink = Math.min(sink, r.low[s]);
        if (c > 0.14 && c < 0.3) float = Math.max(float, r.low[s]);
      }
    }
  }
  assert.ok(flatSlide < 0.004, `${name}: the flat foot slides ${(flatSlide * 1000).toFixed(1)} mm`);
  assert.ok(ballSlide < 0.012, `${name}: the ball slides ${(ballSlide * 1000).toFixed(1)} mm as the heel rises`);
  assert.ok(sink > -0.012, `${name}: a sole vertex sinks ${(sink * 1000).toFixed(1)} mm`);
  assert.ok(float < 0.02, `${name}: the flat foot floats ${(float * 1000).toFixed(1)} mm`);
  // Steps: successive plants of opposite feet.
  const all = [...plants.l, ...plants.r];
  const steps = [];
  for (const s of ['l', 'r']) for (let i = 1; i < plants[s].length; i++) steps.push(plants[s][i].distanceTo(plants[s][i - 1]));
  const stride = steps.reduce((a, b) => a + b, 0) / Math.max(1, steps.length);
  assert.ok(all.length >= 4 && Math.abs(stride - P.stride) / P.stride < 0.06, `${name}: stride ${stride.toFixed(3)} vs ${P.stride.toFixed(3)}`);
  // Knees: loading flexion and the swing's fold; the pelvis's bob.
  const kneeAt = (lo, hi) => Math.max(...steady.filter(r => { const c = ((r.phase) % 1 + 1) % 1; return c > lo && c < hi; }).map(r => r.knee.l));
  const loading = kneeAt(0.05, 0.25), swing = kneeAt(0.62, 0.85);
  assert.ok(loading > 8 && loading < 32, `${name}: loading knee ${loading.toFixed(1)}`);
  assert.ok(swing > 50 && swing < swingMax, `${name}: swing knee ${swing.toFixed(1)}`);
  const pel = steady.map(r => r.pelvis), bob = Math.max(...pel) - Math.min(...pel);
  assert.ok(bob > 0.02 * size && bob < 0.06 * size, `${name}: pelvis bob ${(bob * 100).toFixed(1)} cm`);
  // Stopping: a closing step, both feet back under the hips, the clip's pose again.
  const end = log.at(-1);
  assert.equal(end.mode, 'idle', `${name}: back to the clip after the closing step`);
  const lastWalk = log.findLastIndex(r => r.state === 'walking'), idleAt = log.findIndex((r, i) => i > lastWalk && r.mode === 'idle');
  assert.ok(idleAt > 0 && (idleAt - lastWalk) / 60 < 2.2, `${name}: the closing step takes ${((idleAt - lastWalk) / 60).toFixed(2)} s`);
  console.log(`${name}: ${P.speed.toFixed(2)} m/s, stride ${stride.toFixed(2)} m (${(P.cadence * 60).toFixed(0)} steps/min), foot slide ${(flatSlide * 1000).toFixed(1)} mm flat / ${(ballSlide * 1000).toFixed(1)} on the ball, soles ${(sink * 1000).toFixed(1)}..${(float * 1000).toFixed(1)} mm, knee ${loading.toFixed(0)} deg loading / ${swing.toFixed(0)} in swing, bob ${(bob * 100).toFixed(1)} cm, stop ${((idleAt - lastWalk) / 60).toFixed(2)} s${lodSwap ? ', through a LOD swap' : ''}: PASS`);
}

// T-4314: a model swap can fall inside the 150 ms blend out of a closing step.
{
  const asset = 'bardwell_otis_1835', dt = 1 / 60;
  const root = new THREE.Group();
  let { scene } = await load(asset, 0);
  root.add(scene);
  const gait = createHumanGait({ id: asset, scene, profile: { sex: 'male', age: 30 } });
  const advance = (state) => {
    const moved = state === 'walking' ? gait.speed * dt : 0;
    root.position.z += moved;
    root.updateMatrixWorld(true);
    gait.apply(dt, { state, moved });
  };
  for (let i = 0; i < 60; i++) advance('walking');
  advance('standing');
  assert.equal(gait.mode, 'close');
  advance('walking');
  const phase = gait.phase;
  root.remove(scene);
  ({ scene } = await load(asset, 1));
  root.add(scene);
  root.updateMatrixWorld(true);
  assert.ok(gait.bind(scene));
  assert.equal(gait.phase, phase);
  for (let i = 0; i < 12; i++) {
    advance('walking');
    scene.traverse(b => {
      if (b.isBone) assert.ok([...b.position, ...b.quaternion].every(Number.isFinite), b.name);
    });
  }
  assert.equal(gait.mode, 'walk');
  console.log('Walk restart through a LOD swap: PASS');
}

judge('Frances Glessner (skirt, 56)', await walk('glessner_frances_m_1904', { profile: { sex: 'female', age: 56, skirt: true } }));
judge('John J. Glessner (61)', await walk('glessner_john_j_1904', { profile: { sex: 'male', age: 61 } }));
judge('Otis Bardwell', await walk('bardwell_otis_1835', { profile: { sex: 'male', age: 30 } }));
judge('Mary Reynolds (maid)', await walk('reynolds_mary_1904_maid', { profile: { sex: 'female', age: 25, skirt: true } }));
judge('Otis, 1.08 tall, across a LOD swap', await walk('bardwell_otis_1835', { profile: { sex: 'male', age: 30 }, swapAt: 3.0, scale: 1.08 }), { lodSwap: true });
// T-3520: the children walk as children. The toddler's body is under 0.8 m; read as an adult
// it was given a man's stride and walked on its knees. Its stride is a child's for its height,
// its knees bend as anyone's do, its pelvis stays at the height of its own legs.
{
  const toddler = gaitProfile({ sex: 'female', age: 3, height: 0.9 }), girl = gaitProfile({ sex: 'female', age: 8, height: 1.2 });
  assert.ok(toddler.speed > 0.6 && toddler.speed < 1.0 && toddler.stride > 0.45 && toddler.stride < 0.7 && toddler.cadence * 60 > 150, `toddler ${JSON.stringify(toddler)}`);
  assert.ok(girl.speed > 0.95 && girl.speed < 1.3 && girl.stride > 0.8 && girl.stride < 1.05, `girl ${JSON.stringify(girl)}`);
  for (const [asset, age] of [['child_toddler_1812', 3], ['child_girl_1812', 8], ['child_boy_1812', 8]]) {
    const run = await walk(asset, { profile: { sex: asset.includes('girl') ? 'female' : 'male', age } });
    // A small child's foot is long for its leg: it clears the ground by lifting its toes, and
    // the knee folds no further than anyone's (it folded to 85 degrees and read as kneeling).
    judge(`${asset} (${age})`, run, { swingMax: 72, size: run.log[0].pelvis / 0.95 });  // the bob in proportion to the legs
    const legs = run.log[0].pelvis, low = Math.min(...run.log.filter(r => r.mode === 'walk' && r.weight === 1).map(r => r.pelvis));
    assert.ok(low > 0.85 * legs, `${asset}: the pelvis drops to ${(low / legs * 100).toFixed(0)} % of its standing height (walking on its knees)`);
    const allKnee = Math.max(...run.log.filter(r => r.state === 'walking' || r.mode === 'close').map(r => Math.max(r.knee.l, r.knee.r)));
    assert.ok(allKnee < 72, `${asset}: a knee folds to ${allKnee.toFixed(0)} deg in a step (kneeling)`);
    assert.ok(run.gait.stride < 1.0 * (legs / 0.45), `${asset}: stride ${run.gait.stride.toFixed(2)} on hips ${legs.toFixed(2)} m high`);
  }
  // T-4316 (H31): where a first step from standing falls in the cycle differs from person to person
  // (their own pace and step). The first swing lifts a foot that is under the hip; it folded a
  // child's knee to 71-76 deg by where it fell (69-74 for a boy of eight; these eight ids on dev).
  // Eight people on each child's body: no first step folds the knee past the cycle's own swing.
  const worst = {};
  for (const [asset, age] of [['child_toddler_1812', 3], ['child_girl_1812', 8], ['child_boy_1812', 8]]) {
    for (let i = 0; i < 8; i++) {
      const run = await walk(asset, { id: `${asset}#${i}`, seconds: 1.5, profile: { sex: asset.includes('girl') ? 'female' : 'male', age } });
      const knee = Math.max(...run.log.filter(r => r.state === 'walking' || r.mode === 'close').map(r => Math.max(r.knee.l, r.knee.r)));
      worst[asset] = Math.max(worst[asset] ?? 0, knee);
      assert.ok(knee < 70, `${asset} as ${asset}#${i} (stride ${run.gait.stride.toFixed(3)} m): a knee folds to ${knee.toFixed(0)} deg in its first steps`);
    }
  }
  console.log(`children's first steps, 8 people each: knee at most ${Object.entries(worst).map(([a, k]) => `${a} ${k.toFixed(1)}`).join(', ')} deg: PASS`);
}

// T-3904: a turn plants the whole shoe, including its heading, until toe-off. The ankle
// alone missed the shoe turning with the body and scraping 13-18 mm across the ground.
for (const [asset, age, turn, swapAt] of [['glessner_john_j_1904', 61, 30, 3], ['bardwell_otis_1835', 30, -30, null]]) {
  const { log, skinSlide, skinContacts } = await walk(asset, { profile: { sex: 'male', age }, turn, swapAt, contactGeometry: true });
  let slide = 0, ballSlide = 0, pushSlide = 0, heading = 0, newHeading = Infinity;
  for (const s of ['l', 'r']) {
    let f0 = null, b0 = null, yaw0 = null, push0 = null, lastPlant = null, nextTurn = 0;
    for (const r of log.filter(r => r.mode === 'walk' && r.t > 1.6 && r.weight === 1)) {
      const c = ((r.phase - OFF[s]) % 1 + 1) % 1;
      const yaw = Math.atan2(r.ball[s].x - r.foot[s].x, r.ball[s].z - r.foot[s].z);
      const delta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
      if (c > 0.14 && c < 0.30) {
        if (yaw0 === null) {
          if (lastPlant !== null) nextTurn = Math.max(nextTurn, delta(yaw, lastPlant) * Math.sign(turn));
          lastPlant = yaw;
        }
        f0 ??= r.foot[s]; b0 ??= r.ball[s]; yaw0 ??= yaw;
        slide = Math.max(slide, Math.hypot(r.foot[s].x - f0.x, r.foot[s].z - f0.z));
        ballSlide = Math.max(ballSlide, Math.hypot(r.ball[s].x - b0.x, r.ball[s].z - b0.z));
        heading = Math.max(heading, Math.abs(delta(yaw, yaw0)));
      } else { f0 = b0 = yaw0 = null; }
      if (c > 0.40 && c < 0.58) {
        push0 ??= r.ball[s];
        pushSlide = Math.max(pushSlide, Math.hypot(r.ball[s].x - push0.x, r.ball[s].z - push0.z));
      } else push0 = null;
    }
    newHeading = Math.min(newHeading, nextTurn);
  }
  assert.ok(slide < 0.006, `${asset} turning: flat ankle slides ${(slide * 1000).toFixed(1)} mm`);
  assert.ok(ballSlide < 0.004, `${asset} turning: flat ball slides ${(ballSlide * 1000).toFixed(1)} mm`);
  assert.ok(heading < 0.2 * Math.PI / 180, `${asset} turning: planted shoe turns ${(heading * 180 / Math.PI).toFixed(1)} deg`);
  assert.ok(pushSlide < 0.012, `${asset} turning: push-off ball slides ${(pushSlide * 1000).toFixed(1)} mm`);
  assert.ok(skinContacts > 20 && skinSlide < 0.004, `${asset} turning: ${skinContacts} actual sole contacts slide ${(skinSlide * 1000).toFixed(1)} mm`);
  assert.ok(newHeading > 15 * Math.PI / 180, `${asset} turning: lifted shoe takes the next heading (${(newHeading * 180 / Math.PI).toFixed(1)} deg)`);
  assert.equal(log.at(-1).mode, 'idle', `${asset} turning: takes the closing steps and hands back to the clip`);
  console.log(`${asset} turning ${turn} deg/s${swapAt ? ', through a LOD swap' : ''}: flat ankle / ball ${(slide * 1000).toFixed(1)} / ${(ballSlide * 1000).toFixed(1)} mm, planted heading ${(heading * 180 / Math.PI).toFixed(2)} deg, push-off ${(pushSlide * 1000).toFixed(1)} mm, skinned sole ${(skinSlide * 1000).toFixed(1)} mm, next heading ${(newHeading * 180 / Math.PI).toFixed(0)} deg: PASS`);
}

// T-3520: a nudge. People kept apart and out of the lodge walls are moved aside by the
// spacing layer, not by the walk; a planted foot left behind pulled a toddler's hips down to
// 13 % of their height, knees folded flat (the owner's "kneeling" child). The feet go with it.
for (const [asset, age, sex] of [['child_toddler_1812', 3, 'female'], ['bardwell_otis_1835', 30, 'male']]) {
  for (const kind of ['walking', 'stopping']) {
    const gltf = await load(asset, 2);
    const root = new THREE.Group(); root.add(gltf.scene);
    const mixer = new THREE.AnimationMixer(gltf.scene);
    mixer.clipAction(gltf.animations.find(a => a.name === 'walk')).play(); mixer.update(0); root.updateMatrixWorld(true);
    const gait = createHumanGait({ id: asset, scene: gltf.scene, profile: { sex, age } });
    const B = {}; gltf.scene.traverse(o => { if (o.isBone) B[o.name] = o; });
    const W = n => B[n].getWorldPosition(new THREE.Vector3());
    const knee = s => 180 - W('thigh_' + s).sub(W('calf_' + s)).angleTo(W('foot_' + s).sub(W('calf_' + s))) * 180 / Math.PI;
    let legs = null, low = Infinity, most = 0;
    const dt = 1 / 60, until = kind === 'walking' ? 4.5 : 1.5, at = kind === 'walking' ? 2 : 1.55;
    for (let f = 0; f < 60 * 6; f++) {
      const t = f * dt, state = t > 0.3 && t < until ? 'walking' : 'standing';
      let moved = 0;
      if (state === 'walking') { moved = gait.speed * gait.pace * dt; root.position.z += moved; }
      if (t > at && t < at + 0.3) root.position.x += 0.6 * dt / 0.3;   // shoved 0.6 m aside in 0.3 s
      root.updateMatrixWorld(true); mixer.update(dt); gait.apply(dt, { state, root, moved }); gltf.scene.updateMatrixWorld(true);
      const p = W('pelvis').y - root.position.y; legs ??= p;
      if (t > 0.5) { low = Math.min(low, p / legs); most = Math.max(most, knee('l'), knee('r')); }
    }
    assert.ok(low > 0.85, `${asset} nudged ${kind}: the pelvis drops to ${(low * 100).toFixed(0)} % (kneeling)`);
    assert.ok(most < 72, `${asset} nudged ${kind}: a knee folds to ${most.toFixed(0)} deg`);
    console.log(`${asset} nudged 0.6 m aside ${kind}: pelvis at least ${(low * 100).toFixed(0)} %, knee at most ${most.toFixed(0)} deg: PASS`);
  }
}

// T-3553 (the owner, 2026-12-04: people moving "oddly"): a person standing who is eased aside
// (the spacing layer parts a knot at 0.9 m/s) shuffles: the feet stay planted, then step to the
// new place, never skating over the ground with the body. A shove of a few centimetres is
// carried (the clip's own sway), and a jump (a teleport) is not walked.
const { SHUFFLE } = await import(data(await js('human-gait.js')));
for (const [asset, age, sex] of [['bardwell_otis_1835', 30, 'male'], ['child_toddler_1812', 3, 'female']]) {
  const gltf = await load(asset, 2);
  const root = new THREE.Group(); root.add(gltf.scene);
  const mixer = new THREE.AnimationMixer(gltf.scene);
  mixer.clipAction(gltf.animations.find(a => a.name === 'idle')).play(); mixer.update(0); root.updateMatrixWorld(true);
  const gait = createHumanGait({ id: asset, scene: gltf.scene, profile: { sex, age } });
  const B = {}; gltf.scene.traverse(o => { if (o.isBone) B[o.name] = o; });
  const W = n => B[n].getWorldPosition(new THREE.Vector3());
  const dt = 1 / 60, at = 1, push = 0.6;   // 0.6 m aside in 0.67 s
  let closed = false, prev = null, base = null;
  const skate = { l: 0, r: 0 };
  for (let f = 0; f < 60 * 4; f++) {
    const t = f * dt;
    if (t > at && t <= at + push / 0.9) root.position.x += 0.9 * dt;
    root.updateMatrixWorld(true); mixer.update(dt); gait.apply(dt, { state: 'standing', root, moved: 0 }); gltf.scene.updateMatrixWorld(true);
    if (gait.mode === 'close') closed = true;
    const feet = { l: W('foot_l'), r: W('foot_r') };
    base ??= { l: feet.l.y, r: feet.r.y };
    // A foot on the ground (not lifted in a step) that moves over it is skating.
    if (prev && t > at) for (const s of ['l', 'r']) if (feet[s].y < base[s] + 0.012 && prev[s].y < base[s] + 0.012) skate[s] += Math.hypot(feet[s].x - prev[s].x, feet[s].z - prev[s].z);
    prev = feet;
  }
  const end = { l: W('foot_l'), r: W('foot_r') }, mid = (end.l.x + end.r.x) / 2 - root.position.x;
  assert.ok(closed, `${asset} eased ${push} m aside standing: takes steps`);
  assert.ok(Math.max(skate.l, skate.r) < 0.4 * push, `${asset} eased ${push} m aside standing: feet skate ${skate.l.toFixed(2)} / ${skate.r.toFixed(2)} m over the ground`);
  assert.ok(Math.abs(mid) < SHUFFLE.again_m + 0.05, `${asset} eased aside standing: the feet end ${mid.toFixed(2)} m from the body`);
  assert.equal(gait.mode, 'idle', `${asset} eased aside standing: settles`);
  console.log(`${asset} eased ${push} m aside standing: shuffles over (feet skate ${(skate.l * 100).toFixed(0)} / ${(skate.r * 100).toFixed(0)} cm, end ${(Math.abs(mid) * 100).toFixed(0)} cm off): PASS`);
}

// Kevin, 2026-12-09, aboard a schooner under way (1871): "these guys all still jump up and down
// when the boat is moving". A hand standing on a deck that carries him at 3 m/s, turning, heaving
// and heeled, is not pushed: given the deck's move (`carried`, fleet-helm.js through humans.js
// carry), his feet stay under him on the deck and his hips at their height. Without it the gait
// read 5 cm a frame as a shove and shuffled after the body for ever, the pelvis down to 8 %.
for (const [asset, age, sex] of [['bardwell_otis_1835', 30, 'male'], ['child_toddler_1812', 3, 'female']]) {
  const gltf = await load(asset, 2);
  const root = new THREE.Group(); root.add(gltf.scene);
  const mixer = new THREE.AnimationMixer(gltf.scene);
  mixer.clipAction(gltf.animations.find(a => a.name === 'idle')).play(); mixer.update(0); root.updateMatrixWorld(true);
  const gait = createHumanGait({ id: asset, scene: gltf.scene, profile: { sex, age } });
  const B = {}; gltf.scene.traverse(o => { if (o.isBone) B[o.name] = o; });
  const W = n => B[n].getWorldPosition(new THREE.Vector3());
  const dt = 1 / 60, deck = new THREE.Matrix4(), was = new THREE.Matrix4(), spot = new THREE.Vector3(2, 1.4, 0.8);
  let s = 0, bearing = 0, legs = null, lo = Infinity, hi = 0, steps = 0, drift = 0, foot0 = null;
  for (let f = 0; f < 60 * 8; f++) {
    const t = f * dt;
    if (t > 1) { s += 3 * dt; bearing += 2 * Math.PI / 180 * dt; }   // under way at 3 m/s after 1 s, turning 2 deg/s
    was.copy(deck);
    deck.compose(new THREE.Vector3(s * Math.cos(bearing), 0.05 * Math.sin(t * 1.5), -s * Math.sin(bearing)),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.05, bearing, 0)), new THREE.Vector3(1, 1, 1));
    root.position.copy(spot).applyMatrix4(deck); root.rotation.y = bearing;
    root.updateMatrixWorld(true); mixer.update(dt);
    const carried = f > 0 ? deck.clone().multiply(was.clone().invert()) : null;
    gait.apply(dt, { state: 'standing', root, moved: 0, carried }); gltf.scene.updateMatrixWorld(true);
    const p = W('pelvis').y - root.position.y; legs ??= p;
    if (t > 1.2) {
      lo = Math.min(lo, p / legs); hi = Math.max(hi, p / legs);
      if (gait.mode === 'close') steps++;
      const fl = W('foot_l').sub(root.position).applyAxisAngle(new THREE.Vector3(0, 1, 0), -bearing);
      foot0 ??= fl.clone(); drift = Math.max(drift, fl.distanceTo(foot0));
    }
  }
  assert.equal(steps, 0, `${asset} carried on a deck under way: steps after the body ${steps} frames (jumps up and down)`);
  assert.ok(lo > 0.99 && hi < 1.01, `${asset} carried on a deck under way: pelvis ${(lo * 100).toFixed(1)}..${(hi * 100).toFixed(1)} % of its standing height`);
  assert.ok(drift < 0.01, `${asset} carried on a deck under way: a foot drifts ${(drift * 100).toFixed(1)} cm over the deck`);
  console.log(`${asset} carried on a deck under way at 3 m/s: feet ${(drift * 1000).toFixed(1)} mm off, pelvis ${(lo * 100).toFixed(1)}..${(hi * 100).toFixed(1)} %, no steps: PASS`);
}

// T-3553: running. Past about 2 m/s the walk becomes a run: each foot is down for about a third
// of the cycle and both are off the ground between the steps; the stance knee bends to about 40
// degrees and the swing knee folds past 90; the stride is the measured one for the runner's
// height and pace (data/humans/gait/normative_running.json); the planted foot still does not
// slide; the pelvis rises and falls by several centimetres; and the run gives way to a walk and a
// closing step when the figure stops.
const RUNS = JSON.parse(await fs.readFile(new URL('data/humans/gait/normative_running.json', here), 'utf8'));
function judgeRun(name, run, { speed, height, swingLo = 80, swingHi = 135, cadenceHi = 215 } = {}) {
  const { gait, log } = run;
  const steady = log.filter(r => r.mode === 'walk' && r.t > 2.4 && r.t < log.at(-1).t - 3.2 && r.weight === 1);
  assert.ok(steady.length > 90, `${name}: enough steady running`);
  const snap = steady.at(-1).snap;
  assert.ok(snap.run > 0.99, `${name}: running at ${speed} m/s (run share ${snap.run})`);
  // Stance and flight from the soles: a foot is down while its lowest sole vertex is within 5 mm of the ground.
  const sampled = steady.filter(r => Number.isFinite(r.low.l));
  const down = s => sampled.filter(r => r.low[s] < 0.005).length / sampled.length;
  const stance = (down('l') + down('r')) / 2, airborne = sampled.filter(r => r.low.l > 0.005 && r.low.r > 0.005).length / sampled.length;
  // Foot slide while the foot is flat on the ground (the ankle), as the walk is judged.
  let slide = 0;
  for (const s of ['l', 'r']) {
    let f0 = null;
    for (const r of steady) {
      const c = ((r.phase - OFF[s]) % 1 + 1) % 1;
      if (c > 0.06 && c < 0.13) { f0 ??= r.foot[s]; slide = Math.max(slide, Math.hypot(r.foot[s].x - f0.x, r.foot[s].z - f0.z)); } else f0 = null;
    }
  }
  const swing = Math.max(...steady.map(r => r.knee.l)), load = Math.max(...steady.filter(r => { const c = ((r.phase % 1) + 1) % 1; return c > 0.05 && c < 0.25; }).map(r => r.knee.l));
  const pel = steady.map(r => r.pelvis), bob = Math.max(...pel) - Math.min(...pel);
  const cadence = 2 * speed / snap.stride_now * 60;
  const thighFwd = Math.max(...steady.map(r => Math.atan2(r.thigh.l.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -r.rootYaw).z, -r.thigh.l.y) * 180 / Math.PI));
  const rows = RUNS.spatiotemporal, sp = speed <= 3 ? '25' : speed <= 4 ? '35' : '45';
  console.log(`${name}: ${speed} m/s, stride ${snap.stride_now.toFixed(2)} m = ${(snap.stride_now / height).toFixed(2)} of height (measured ${rows[sp].stride_over_height} at ${rows[sp].speed_m_s}), ${cadence.toFixed(0)} steps/min, `
    + `each foot down ${(stance * 100).toFixed(0)} %, both in the air ${(airborne * 100).toFixed(0)} %, slide ${(slide * 1000).toFixed(1)} mm, knee ${load.toFixed(0)} deg in stance / ${swing.toFixed(0)} in swing, `
    + `thigh ${thighFwd.toFixed(0)} deg forward, pelvis ${(bob * 100).toFixed(1)} cm`);
  assert.ok(stance > 0.2 && stance < 0.5, `${name}: each foot down ${(stance * 100).toFixed(0)} % of the time`);
  assert.ok(airborne > 0.06, `${name}: both feet in the air ${(airborne * 100).toFixed(0)} % of the time (a run has a flight)`);
  assert.ok(slide < 0.01, `${name}: the planted foot slides ${(slide * 1000).toFixed(1)} mm`);
  assert.ok(load > 22 && load < 55, `${name}: stance knee ${load.toFixed(0)}`);
  assert.ok(swing > swingLo && swing < swingHi, `${name}: swing knee ${swing.toFixed(0)}`);
  assert.ok(bob > 0.02 * height && bob < 0.08 * height, `${name}: pelvis ${(bob * 100).toFixed(1)} cm`);
  assert.ok(cadence > 140 && cadence < cadenceHi, `${name}: cadence ${cadence.toFixed(0)}`);
  const end = log.at(-1);
  assert.equal(end.mode, 'idle', `${name}: stops and hands back to the clip`);
  console.log(`${name}: PASS`);
}
for (const [label, speed, lo, hi] of [['jog', 2.6, 75, 115], ['run', 3.6, 85, 125], ['flee', 4.5, 95, 135], ['sprint', 5.6, 100, 145]]) {
  judgeRun(`Otis Bardwell, ${label}`, await walk('bardwell_otis_1835', { profile: { sex: 'male', age: 30, height: 1.75 }, speed, accel: 0.35 }), { speed, height: 1.75, swingLo: lo, swingHi: hi });
}
judgeRun('child_boy_1812 (8), run', await walk('child_boy_1812', { profile: { sex: 'male', age: 8 }, speed: 3.0, accel: 0.35 }), { speed: 3.0, height: 1.25, swingLo: 70, swingHi: 130, cadenceHi: 250 });  // a child's quick short steps

// T-4379. A planted foot could pass every slip test while the knee snapped
// straight before heel strike. Measure the actual bones, including both sides
// of every plant and push-off, on a 120 Hz clock.
for (const [asset, profile, speed] of [
  ['glessner_john_j_1904', { age: 61 }, null],
  ['reynolds_mary_1904_maid', { age: 25, skirt: true }, null],
  ['child_girl_1812', { age: 8, sex: 'female' }, null],
  ['child_toddler_1812', { age: 3 }, null],
  ['private_first_infantry_1812', { age: 35 }, null],
  ['bardwell_otis_1835', { age: 30 }, 3.6],
]) {
  const { log } = await walk(asset, { profile, speed, seconds: 4, hz: 120 });
  const steady = log.filter(r => r.state === 'walking' && r.weight === 1 && r.t > 2);
  let knee = 0, hip = 0, landing = 0, strikes = 0;
  for (let i = 1; i < steady.length; i++) {
    const a = steady[i - 1], b = steady[i];
    hip = Math.max(hip, Math.abs(b.pelvis - a.pelvis));
    for (const s of ['l', 'r']) {
      knee = Math.max(knee, Math.abs(b.knee[s] - a.knee[s]));
      if (a.snap.stance[s] || !b.snap.stance[s]) continue;
      strikes++;
      landing = Math.max(landing, Math.abs(b.foot[s].y - a.foot[s].y));
    }
  }
  assert.ok(strikes >= 4, `${asset}: exercise repeated heel strikes`);
  assert.ok(knee < (speed ? 14 : 7), `${asset}: knee snapped ${knee.toFixed(1)} degrees`);
  assert.ok(hip < (speed ? 0.010 : 0.005), `${asset}: pelvis jumped ${(1000 * hip).toFixed(1)} mm`);
  assert.ok(landing < (speed ? 0.012 : 0.004), `${asset}: ankle dropped ${(1000 * landing).toFixed(1)} mm on landing`);
  // Mary is in early swing here and the private is about to land.
  // Both the airborne ankle and the supporting hip must carry into the stop.
  const last = log.findLastIndex(r => r.state === 'walking');
  const close = log[last + 1], prev = log[last];
  assert.ok(Math.abs(close.pelvis - prev.pelvis) < 0.005, `${asset}: pelvis jumped on the closing step`);
  for (const s of ['l', 'r']) {
    assert.ok(Math.abs(close.foot[s].y - prev.foot[s].y) < 0.012, `${asset}: ankle jumped on stopping`);
  }
  console.log(`${asset} at 120 Hz, worst step between frames: knee ${knee.toFixed(1)} deg, pelvis ${(1000 * hip).toFixed(1)} mm, ankle at contact ${(1000 * landing).toFixed(1)} mm: PASS`);
}

// T-4393. At 30 Hz the shoe could whip down and back between two samples.
// Measure the ankle-to-ball line in world space and the skinned sole through push-off.
for (const [asset, age] of [['child_toddler_1904', 3], ['child_boy_1812', 8], ['mahoney_patrick_1835', 35]]) {
  const { log } = await walk(asset, { profile: { age }, seconds: 4, hz: 30 });
  const steady = log.filter(r => r.state === 'walking' && r.weight === 1 && r.t > 1.5);
  let rotation = 0, lowest = Infinity;
  for (const s of ['l', 'r']) {
    let previous = null, contacts = 0;
    for (const r of steady) {
      const d = r.ball[s].clone().sub(r.foot[s]);
      const pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)) * 180 / Math.PI;
      if (previous !== null) rotation = Math.max(rotation, Math.abs(pitch - previous));
      previous = pitch;
      const c = (r.phase + (s === 'l' ? 0 : 0.5)) % 1;
      if (c < 0.1 && Number.isFinite(r.low[s])) contacts++;
      lowest = Math.min(lowest, r.low[s]);
    }
    assert.ok(contacts >= 2, `${asset}: sample both heel strikes`);
  }
  console.log(`${asset} at 30 Hz, max pitch change ${rotation.toFixed(1)} deg, lowest sole ${(lowest * 1000).toFixed(1)} mm`);
  assert.ok(rotation < 17, `${asset}: shoe rotated ${rotation.toFixed(1)} degrees in one walking frame`);
  assert.ok(lowest > -0.001, `${asset}: sole sank ${(-1000 * lowest).toFixed(1)} mm`);
}

// Deterministic.
{
  const a = await walk('glessner_john_j_1904', { profile: { sex: 'male', age: 61 }, seconds: 2 });
  const b = await walk('glessner_john_j_1904', { profile: { sex: 'male', age: 61 }, seconds: 2 });
  assert.deepEqual(a.log.map(r => r.foot.l.toArray()), b.log.map(r => r.foot.l.toArray()), 'deterministic');
  console.log('deterministic: PASS');
}

// T-4858. Interrupt the closing step while the gait still owns both arms.
// Measure each wrist from its shoulder, so walking forward is not a jump.
{
  const driver = data(await js('driver-life.js'));
  const { createHumanActions } = await import(data((await js('human-actions.js')).replace('./driver-life.js', driver)));
  const id = 'bardwell_otis_1835';
  for (const hz of [30, 60, 120]) {
    const { scene, animations } = await load(id, 1);
    const root = new THREE.Group(), mixer = new THREE.AnimationMixer(scene);
    root.add(scene);
    mixer.clipAction(animations.find(a => a.name === 'walk')).play();
    mixer.update(0); root.updateMatrixWorld(true);
    const gait = createHumanGait({ id, scene }), actions = createHumanActions({ id, scene, greeting: null });
    assert.ok(gait.bound && actions.bound);
    const dt = 1 / hz, pause = Math.round(1.95 * hz);
    const wrist = s => scene.getObjectByName('hand_' + s).getWorldPosition(new THREE.Vector3())
      .sub(scene.getObjectByName('upperarm_' + s).getWorldPosition(new THREE.Vector3()));
    let prev, peak = 0, travel = 0;
    for (let i = 0; i <= pause + Math.ceil(0.3 * hz); i++) {
      const state = i === pause ? 'standing' : 'walking';
      const moved = state === 'walking' ? gait.speed * gait.pace * dt : 0;
      root.position.z += moved; root.updateMatrixWorld(true); mixer.update(dt);
      gait.apply(dt, { state, moved });
      actions.apply(dt, { state, root, gait });
      if (i < pause) continue;
      assert.equal(gait.mode, i === pause ? 'close' : 'walk');
      root.updateMatrixWorld(true);
      const arms = [wrist('l'), wrist('r')];
      if (prev) for (const [j, arm] of arms.entries()) {
        const d = arm.distanceTo(prev[j]);
        peak = Math.max(peak, d / dt);
        travel += d;
      }
      prev = arms;
    }
    assert.ok(peak < 2.2, `restart at ${hz} Hz: wrist speed ${peak} m/s`);
    assert.ok(travel > 0.2, 'arms resume their swing');
    console.log(`T-4858: ${hz} Hz restart, wrist speed ${peak.toFixed(2)} m/s, combined travel ${travel.toFixed(3)} m: PASS`);
  }
}
console.log('human gait: PASS');
