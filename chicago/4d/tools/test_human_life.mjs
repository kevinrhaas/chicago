// SPDX-License-Identifier: GPL-3.0-or-later
// T-3402: the people on foot are alive (renderers/web/js/human-life.js), on the real
// Otis Bardwell export and its real clips, and on the CI fixture, on the CPU (no WebGL).
// It must: bind to the contract skeleton and refuse anything else; breathe, sway, look
// around and shift its weight; keep both feet planted while it does (the loaded leg
// supporting, the free knee softened, nothing sinking or sliding); look at a visitor close
// in front and never crane round at one behind; attend to a point when told; blink at an
// irregular natural interval; hold a held frame (no accumulation through three's
// skip-unchanged track writes); keep its state across a LOD swap; and be deterministic.
// On the gait layer's walk (a stand-in `gait` that turns, rolls and bobs the pelvis): leave the
// pelvis and legs to it, turn the thorax back against the pelvis, hold the head steady in the
// world, lean into the speed; and standing with no gait, exactly as before.
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';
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
const driverLife = data(await js('driver-life.js'));
const { createHumanLife, LIFE_MODES } = await import(data((await js('human-life.js')).replace("from './driver-life.js'", `from '${driverLife}'`)));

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

// A rig that is not the contract skeleton is left alone.
assert.equal(createHumanLife({ id: 'x', scene: new THREE.Group() }), null);
for (const s of ['standing', 'walking', 'talking', 'working', 'seated']) assert(LIFE_MODES[s], `a mode for ${s}`);

/** The figure as humans.js stands it: a root turned to its heading, the body inside. */
async function rig(asset, lod, clip, heading = 0.7) {
  const bytes = await fs.readFile(new URL(`assets/humans/web/${asset}.lod${lod}.glb`, here));
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(geometryOnly(bytes), '');
  const root = new THREE.Group(); root.position.set(4, 0.3, -7); root.rotation.y = heading; root.add(gltf.scene);
  const mixer = new THREE.AnimationMixer(gltf.scene);
  mixer.clipAction(gltf.animations.find(a => a.name === clip)).play();
  mixer.update(0); root.updateMatrixWorld(true);
  const bone = name => { let b = null; gltf.scene.traverse(o => { if (o.isBone && o.name === name) b = o; }); return b; };
  return { root, scene: gltf.scene, mixer, bone, clip: gltf.animations.find(a => a.name === clip) };
}
const world = (o) => o.getWorldPosition(new THREE.Vector3());
const facing = (head) => new THREE.Vector3(0, 0, 1).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion()));
const ang = (a, b) => Math.acos(Math.min(1, a.dot(b) / a.length() / b.length())) * 180 / Math.PI;

// T-4393: Keep a live breath through the first step and the stop. The mixer stays on
// the same clip so the measurement isolates the life layer's change of mode.
{
  const r = await rig('glessner_frances_m_1904', 0, 'idle');
  const life = createHumanLife({ id: 'breath-step', scene: r.scene });
  const tick = (state, dt) => {
    life.unwind(); r.mixer.update(dt); life.apply(dt, { state, root: r.root });
    return ['eye_l', 'upperarm_l', 'upperarm_r'].map(n => world(r.bone(n)));
  };
  let prev = tick('standing', 0), held = 0, jump = 0;
  for (const state of ['walking', 'standing', 'walking', 'working', 'standing']) {
    const at = tick(state, 0), next = tick(state, 1 / 120);
    for (let j = 0; j < at.length; j++) {
      held = Math.max(held, prev[j].distanceTo(at[j]));
      jump = Math.max(jump, prev[j].distanceTo(next[j]));
    }
    for (let i = 0; i < 75; i++) prev = tick(state, 1 / 120);
  }
  assert(held < 1e-6 && jump < .002, `mode switch moved the face or shoulder by ${held} m held, ${jump} m stepping`);
}

// Subtract the same idle motion without a greeting. The chin should start
// and settle gently, with the neck following it into the nod.
for (const hz of [30, 120]) {
  const make = async () => {
    const r = await rig('glessner_frances_m_1904', 1, 'idle');
    const life = createHumanLife({ id: 'nod-timing', scene: r.scene });
    return { life, tick() { life.unwind(); r.mixer.update(1 / hz); life.apply(1 / hz, { state: 'standing', root: r.root }); },
      neck: r.bone('neck_01'), head: r.bone('head') };
  };
  const a = await make(), b = await make();
  a.life.nod();
  const unit = bone => bone.quaternion.clone().normalize();
  const angles = bone => unit(a[bone]).angleTo(unit(b[bone])) * 180 / Math.PI;
  const neck = [], chin = [], total = [];
  for (let i = 0; i < hz; i++) {
    a.tick(); b.tick();
    chin.push(angles('head')); neck.push(angles('neck'));
    total.push(chin[i] + neck[i]);
  }
  const peak = x => x.indexOf(Math.max(...x));
  const lag = (peak(neck) - peak(chin)) / hz;
  assert(total[0] * hz < 6 && total[Math.round(hz * .9) - 2] * hz < 6 && total.at(-1) < .001, 'nod eases into and out of motion');
  assert(lag > .025 && lag < .1 && Math.max(...total) > 8 && Math.max(...total) <= 9.1, 'neck follows the head through a full greeting');
}

// T-3836: near attention is binocular, from the eyes' height. The two rays meet
// near the attended depth instead of staying parallel a full eye-width apart.
{
  for (const distance of [.6, 1.2, 8]) {
    const r = await rig('bardwell_otis_1835', 1, 'idle');
    r.root.updateMatrixWorld(true);
    const eyes = ['eye_l', 'eye_r'].map(r.bone);
    const localForward = eyes.map(b => new THREE.Vector3(0,0,1).applyQuaternion(r.root.getWorldQuaternion(new THREE.Quaternion()))
      .applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion()).invert()));
    const mid = world(eyes[0]).add(world(eyes[1])).multiplyScalar(.5);
    const ahead = new THREE.Vector3(0,0,1).applyQuaternion(r.root.getWorldQuaternion(new THREE.Quaternion()));
    const point = mid.clone().addScaledVector(ahead, distance);
    const life = createHumanLife({id:'binocular-attention',scene:r.scene}); life.attend(point, 20);
    for (let i=0;i<180;i++) { life.unwind(); r.mixer.update(1/60); life.apply(1/60,{state:'working',root:r.root,viewer:point}); }
    r.root.updateMatrixWorld(true);
    const intercepts = eyes.map((b,i) => {
      const origin = world(b), direction = localForward[i].clone().applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion()));
      assert(ang(direction,point.clone().sub(origin)) < 2.5, 'each eye looks toward the attended point');
      return origin.addScaledVector(direction,point.clone().sub(origin).dot(ahead)/direction.dot(ahead));
    });
    const gap = intercepts[0].distanceTo(intercepts[1]);
    assert(gap < .003, `binocular rays meet at ${distance} m (${(gap*1000).toFixed(2)} mm apart)`);
    console.log(`T-3836: binocular focus at ${distance} m, ${(gap*1000).toFixed(2)} mm separation: PASS`);
  }
}

// T-4379: watch a listener's eyes as the head turns, the body shifts and a
// greeting nods. Measure the actual fitted iris axes, not the head orientation.
{
  const hooks = registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: three, shortCircuit: true } : next(s, c) });
  const { fitEyePivots } = await import(new URL('renderers/web/js/human-skin.js', here));
  hooks.deregister();
  const { createHumanGait } = await import(data(await js('human-gait.js')));
  // T-4393: include a short walker looking up through a greeting mid-stride.
  for (const [asset, lod, hz, state] of [
    ['bardwell_otis_1835', 0, 120, 'talking'], ['child_girl_1812', 1, 30, 'seated'], ['child_toddler_1904', 0, 120, 'walking'],
  ]) {
    const r = await rig(asset, lod, state === 'walking' ? 'walk' : 'idle');
    fitEyePivots(r.scene);
    const heading = r.root.getWorldQuaternion(new THREE.Quaternion());
    const eyes = ['eye_l', 'eye_r'].map(r.bone);
    const axes = eyes.map(b => new THREE.Vector3(...r.scene.userData.chiEyeForward[b.name])
      .applyQuaternion(heading).applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion()).invert()));
    const life = createHumanLife({ id: asset, scene: r.scene });
    const gait = state === 'walking' ? createHumanGait({ id: asset, scene: r.scene }) : null;
    const options = { state, root: r.root, gait, posture: state === 'seated' ? { kind: 'sit', w: 1 } : null };
    const tick = dt => {
      life.unwind(); r.mixer.update(dt);
      gait?.apply(dt, { state, root: r.root, moved: dt * 1.25 });
      life.apply(dt, options);
    };
    const mid = world(eyes[0]).add(world(eyes[1])).multiplyScalar(.5);
    tick(0); mid.y -= life.sink;
    let worst = 0, gap = 0, lastBlink = 0, blinks = 0, shut = 0, maxLid = 0, minLid = 0;
    for (const yaw of [0, -32, 32]) for (const pitch of [-16, 0, 14]) {
      const ahead = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(-pitch * Math.PI / 180, yaw * Math.PI / 180, 0, 'YXZ')).applyQuaternion(heading);
      const point = mid.clone().addScaledVector(ahead, gait ? 1 : .8);
      life.attend(point, 5);
      for (let i = 0; i < hz * 3; i++) {
        if (i === hz * 1.5) life.nod();
        tick(1 / hz);
        if (life.blink && !lastBlink) blinks++;
        if (life.blink === 1 && lastBlink !== 1) shut++;
        lastBlink = life.blink;
        if (i < hz) continue;
        maxLid = Math.max(maxLid, life.lidFollow); minLid = Math.min(minLid, life.lidFollow);
        const hits = eyes.map((b, j) => {
          const origin = world(b), ray = axes[j].clone().applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion()));
          const delta = point.clone().sub(origin);
          worst = Math.max(worst, ang(ray, delta));
          return origin.addScaledVector(ray, delta.dot(ahead) / ray.dot(ahead));
        });
        gap = Math.max(gap, hits[0].distanceTo(hits[1]));
      }
    }
    assert(worst < (gait ? 1.25 : 2) && gap < .002, `${asset}: eye error ${worst} deg, rays ${gap} m apart`);
    assert(minLid < -.02 && maxLid > .02, 'lids follow both rising and falling eyes');
    assert(blinks > 2 && blinks === shut, `${asset}: ${shut} of ${blinks} blinks sampled shut`);
    console.log(`T-4379: ${asset} at ${hz} Hz, nine targets including nods, worst error ${worst.toFixed(2)} deg, ${shut} blinks shut: PASS`);
  }
}

for (const [asset, lod, clip] of [['bardwell_otis_1835', 0, 'idle_natural_v1'], ['bardwell_otis_1835', 3, 'idle'], ['c4d_fixture', 1, 'idle']]) {
  const r = await rig(asset, lod, clip);
  const head = r.bone('head'), feet = ['ball_l', 'ball_r', 'foot_l', 'foot_r'].map(r.bone);
  const life = createHumanLife({ id: `t3402:${asset}`, scene: r.scene });
  assert(life, `${asset} LOD${lod}: the contract skeleton binds`);
  for (const n of ['pelvis', 'spine_02', 'neck_01', 'head', 'thigh_l', 'calf_r', 'foot_l', 'eye_l']) assert(life.bones.includes(n), n);
  // A twin with no life, on the same clip, to measure against frame by frame.
  const twin = await rig(asset, lod, clip);
  const twinHead = twin.bone('head'), twinFeet = ['ball_l', 'ball_r', 'foot_l', 'foot_r'].map(twin.bone);

  let maxSlide = 0, maxSink = 0, maxLift = 0, maxTurn = 0, maxHips = 0, blinks = 0, prevBlink = 0;
  const kinds = new Set(), sides = new Set(), blinkAt = [];
  const dt = 1 / 30;
  for (let i = 0; i < 1800; i++) {
    r.mixer.update(dt); twin.mixer.update(dt);
    life.apply(dt, { state: 'standing', root: r.root, viewer: null });
    r.root.updateMatrixWorld(true); twin.root.updateMatrixWorld(true);
    feet.forEach((f, k) => {
      const a = world(f), b = world(twinFeet[k]);
      maxSlide = Math.max(maxSlide, Math.hypot(a.x - b.x, a.z - b.z));
      maxSink = Math.max(maxSink, b.y - a.y); maxLift = Math.max(maxLift, a.y - b.y);
    });
    maxTurn = Math.max(maxTurn, ang(facing(head), facing(twinHead)));
    maxHips = Math.max(maxHips, world(r.bone('pelvis')).distanceTo(world(twin.bone('pelvis'))));
    const s = life.snapshot();
    kinds.add(s.gaze); if (Math.abs(s.weight) > 0.4) sides.add(Math.sign(s.weight));
    if (s.blink > 0 && prevBlink === 0) { blinks++; blinkAt.push(i * dt); }
    prevBlink = s.blink;
    assert(Number.isFinite(head.quaternion.x + head.quaternion.w));
  }
  assert(maxTurn > 15 && maxTurn < 95, `${asset} LOD${lod}: looks around, not craning (head ${maxTurn.toFixed(1)} deg off the clip)`);
  assert(kinds.size >= 3, `${asset} LOD${lod}: several kinds of look: ${[...kinds]}`);
  assert(sides.size === 2, `${asset} LOD${lod}: the weight goes onto each leg in a minute`);
  assert(maxHips > 0.02 && maxHips < 0.05, `${asset} LOD${lod}: the hips carry over the loaded foot (${(maxHips * 100).toFixed(1)} cm)`);
  // Keep both feet on the ground as the free knee softens.
  assert(maxSlide < 0.02, `${asset} LOD${lod}: feet do not slide (${(maxSlide * 100).toFixed(2)} cm)`);
  assert(maxSink < 0.006, `${asset} LOD${lod}: no foot sinks into the ground (${(maxSink * 1000).toFixed(1)} mm)`);
  assert(maxLift < 0.012, `${asset} LOD${lod}: no foot floats (${(maxLift * 1000).toFixed(1)} mm)`);
  // Blinks: natural count in a minute, irregular gaps.
  const gaps = blinkAt.slice(1).map((t, k) => t - blinkAt[k]);
  assert(blinks >= 8 && blinks <= 36, `${asset} LOD${lod}: ${blinks} blinks a minute`);
  assert(Math.max(...gaps) - Math.min(...gaps) > 1.5, `${asset} LOD${lod}: blinks are irregular`);

  // A visitor 2.5 m in front, a little to one side, at eye height: he is looked at.
  r.root.updateMatrixWorld(true);
  const fwd = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), r.root.rotation.y);
  const left = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), r.root.rotation.y);
  const eye = world(head);
  const visitor = eye.clone().addScaledVector(fwd, 2.3).addScaledVector(left, 1.0).add(new THREE.Vector3(0, 0.05, 0));
  let looking = 0;
  for (let i = 0; i < 900; i++) {
    r.mixer.update(dt); life.apply(dt, { state: 'standing', root: r.root, viewer: visitor }); r.root.updateMatrixWorld(true);
    if (ang(facing(head), visitor.clone().sub(world(head))) < 18) looking++;
  }
  assert(looking / 900 > 0.3, `${asset} LOD${lod}: looks at a visitor close in front (${(looking / 9).toFixed(0)}% of 30 s)`);
  // One behind him is not craned round at.
  const behind = eye.clone().addScaledVector(fwd, -2.5);
  let craned = 0;
  for (let i = 0; i < 600; i++) {
    r.mixer.update(dt); life.apply(dt, { state: 'standing', root: r.root, viewer: behind }); r.root.updateMatrixWorld(true);
    if (ang(facing(head), behind.clone().sub(world(head))) < 60) craned++;
  }
  assert.equal(craned, 0, `${asset} LOD${lod}: never cranes round at a visitor behind`);
  // attend(): told to look at a point off to his right, he does within a second and a half.
  const point = eye.clone().addScaledVector(fwd, 3).addScaledVector(left, -2.2).add(new THREE.Vector3(0, -0.4, 0));
  life.attend(point, 4);
  for (let i = 0; i < 45; i++) { r.mixer.update(dt); life.apply(dt, { state: 'standing', root: r.root }); }
  r.root.updateMatrixWorld(true);
  const off = ang(facing(head), point.clone().sub(world(head)));
  assert(off < 16, `${asset} LOD${lod}: attends to a point (${off.toFixed(1)} deg off)`);
  assert(life.snapshot().attending);
  life.attend(null);
  assert(!life.snapshot().attending);

  // A held frame holds.
  r.mixer.update(0); life.apply(0, { state: 'standing', root: r.root }); r.root.updateMatrixWorld(true);
  const a = [...feet.map(world), facing(head)];
  for (let i = 0; i < 20; i++) { r.mixer.update(0); life.apply(0, { state: 'standing', root: r.root }); }
  r.root.updateMatrixWorld(true);
  const b = [...feet.map(world), facing(head)];
  a.forEach((v, i) => assert(v.distanceTo(b[i]) < 1e-9, `${asset} LOD${lod}: a held frame holds (${i})`));
  console.log(`${asset} LOD${lod} ${clip}: head up to ${maxTurn.toFixed(1)} deg, ${kinds.size} kinds of look, hips ${(maxHips * 100).toFixed(1)} cm, feet within ${(maxSlide * 100).toFixed(2)} cm / sink ${(maxSink * 1000).toFixed(1)} mm / lift ${(maxLift * 1000).toFixed(1)} mm, ${blinks} blinks, visitor ${(looking / 9).toFixed(0)}%: PASS`);
}

// Walking: the gait's legs and pelvis are the clip's own; the head looks about.
{
  const r = await rig('bardwell_otis_1835', 1, 'walk'), twin = await rig('bardwell_otis_1835', 1, 'walk');
  const life = createHumanLife({ id: 'walker', scene: r.scene });
  const legs = ['pelvis', 'thigh_l', 'calf_r', 'foot_l', 'ball_r'];
  let maxLeg = 0, maxTurn = 0;
  for (let i = 0; i < 900; i++) {
    r.mixer.update(1 / 30); twin.mixer.update(1 / 30);
    life.apply(1 / 30, { state: 'walking', root: r.root });
    r.root.updateMatrixWorld(true); twin.root.updateMatrixWorld(true);
    for (const n of legs.slice(1)) maxLeg = Math.max(maxLeg, world(r.bone(n)).distanceTo(world(twin.bone(n))));
    maxTurn = Math.max(maxTurn, ang(facing(r.bone('head')), facing(twin.bone('head'))));
  }
  assert(maxLeg < 0.003, `walking: legs are the gait's (${(maxLeg * 1000).toFixed(2)} mm)`);
  assert(maxTurn > 10 && maxTurn < 70, `walking: glances about (${maxTurn.toFixed(1)} deg)`);
  console.log(`walking: legs within ${(maxLeg * 1000).toFixed(2)} mm of the gait, head up to ${maxTurn.toFixed(1)} deg: PASS`);
}

// The gait layer's walk (human-gait.js passes `gait`). A stand-in for it turns, rolls and
// bobs the pelvis over the cycle as the gait layer does (phase 0 the LEFT heel strike: the
// left hip forward, the pelvis turned to the right), and the life layer must: leave the
// pelvis and legs as the gait set them; turn the thorax back against the pelvis so it
// turns much less in the world; hold the head steady in the world (its facing within a
// degree or so of a twin whose pelvis does not move at all, and the same gaze); pitch the
// head down as the body rises; lean the trunk forward a little more the faster the walk;
// and do exactly what it did before when standing with no gait.
const DEG = Math.PI / 180;
function standInGait(r, { speed = 1.25, cadence = 1.8, weight = 1, yaw = 5, roll = 4, bob = 0.02, move = true } = {}) {
  const pelvis = r.bone('pelvis');
  const held = { q: pelvis.quaternion.clone(), qo: new THREE.Quaternion(NaN, NaN, NaN, NaN), p: pelvis.position.clone(), po: new THREE.Vector3(NaN, NaN, NaN) };
  const g = { phase: 0, weight, speed, stride: 2 * speed / cadence, cadence, pelvisYaw: 0, pelvisRoll: 0, bob: 0 };
  let t = 0;
  return {
    g,
    step(dt) {
      t += dt; g.phase = (t * cadence / 2) % 1;
      const ph = 2 * Math.PI * g.phase;
      if (!move) return; // a gait that leaves the pelvis where it is (and says so)
      g.pelvisYaw = -yaw * DEG * Math.cos(ph); g.pelvisRoll = roll * DEG * Math.sin(ph); g.bob = -bob * Math.cos(2 * ph);
      // Its own rebase, as every layer over three's skip-unchanged track writes needs.
      if (pelvis.quaternion.equals(held.qo)) pelvis.quaternion.copy(held.q); else held.q.copy(pelvis.quaternion);
      if (pelvis.position.equals(held.po)) pelvis.position.copy(held.p); else held.p.copy(pelvis.position);
      r.root.updateMatrixWorld(true);
      const inv = pelvis.getWorldQuaternion(new THREE.Quaternion()).invert();
      const fwd = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), r.root.rotation.y);
      pelvis.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0).applyQuaternion(inv), g.pelvisYaw))
        .multiply(new THREE.Quaternion().setFromAxisAngle(fwd.applyQuaternion(inv).applyAxisAngle(new THREE.Vector3(0, 1, 0).applyQuaternion(inv), -g.pelvisYaw), g.pelvisRoll));
      const parentInv = pelvis.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
      pelvis.position.addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(parentInv), g.bob / pelvis.parent.getWorldScale(new THREE.Vector3()).y);
      held.qo.copy(pelvis.quaternion); held.po.copy(pelvis.position);
    },
  };
}
/** A bone's own vector for the figure's forward, read now, to follow it through the walk. */
const forwardOf = (r, b) => { r.root.updateMatrixWorld(true); return new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), r.root.rotation.y).applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion()).invert()); };
const facingOf = (r, b, local) => local.clone().applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion())).applyAxisAngle(new THREE.Vector3(0, 1, 0), -r.root.rotation.y);
const yawOf = (f) => Math.atan2(f.x, f.z) / DEG, pitchOf = (f) => Math.asin(Math.max(-1, Math.min(1, f.y))) / DEG;
// T-3520: a toddler shifting its weight softens its free knee as anyone does, never folds it:
// a grown-up's tip and shift on a three-year-old's short legs bent it past 30 degrees, and
// under a frock that read as kneeling.
{
  const r = await rig('child_toddler_1812', 2, 'idle');
  const life = createHumanLife({ id: 't3520:toddler', scene: r.scene });
  const B = n => world(r.bone(n));
  let most = 0, sides = new Set();
  for (let i = 0; i < 1800; i++) {
    r.mixer.update(1 / 30); life.apply(1 / 30, { state: 'standing', root: r.root, viewer: null }); r.root.updateMatrixWorld(true);
    for (const s of ['l', 'r']) most = Math.max(most, 180 - ang(B('thigh_' + s).sub(B('calf_' + s)), B('foot_' + s).sub(B('calf_' + s))));
    if (Math.abs(life.snapshot().weight) > 0.4) sides.add(Math.sign(life.snapshot().weight));
  }
  assert(sides.size === 2, 'toddler: the weight goes onto each leg');
  assert(most < 20, `toddler: the free knee bends ${most.toFixed(1)} deg standing (kneeling)`);
  console.log(`toddler standing: the free knee at most ${most.toFixed(1)} deg: PASS`);
}

async function gaitRun({ speed = 1.25, move = true, pass = true, weight = 1, frames = 360, lifeOn = true, id = 'gait' } = {}) {
  const r = await rig('bardwell_otis_1835', 1, 'walk');
  const life = lifeOn ? createHumanLife({ id, scene: r.scene }) : null;
  const gait = standInGait(r, { speed, move, weight });
  const local = Object.fromEntries(['pelvis', 'spine_03', 'head'].map(n => [n, forwardOf(r, r.bone(n))]));
  const headUp = new THREE.Vector3(0, 1, 0).applyQuaternion(r.bone('head').getWorldQuaternion(new THREE.Quaternion()).invert());
  const rows = [];
  for (let i = 0; i < frames; i++) {
    r.mixer.update(1 / 60); gait.step(1 / 60);
    life?.apply(1 / 60, { state: 'walking', root: r.root, gait: pass ? gait.g : null });
    r.root.updateMatrixWorld(true);
    if (i < 120) continue;
    const row = { phase: gait.g.phase, yaw: gait.g.pelvisYaw / DEG, bob: gait.g.bob };
    for (const n of ['pelvis', 'spine_03', 'head']) row[n] = facingOf(r, r.bone(n), local[n]);
    row.headUp = facingOf(r, r.bone('head'), headUp);
    row.legs = ['pelvis', 'thigh_l', 'calf_r', 'foot_l', 'ball_r'].map(n => world(r.bone(n)));
    row.lean = -pitchOf(row.spine_03); // + the chest leaning forward
    rows.push(row);
  }
  return rows;
}
{
  const walk = await gaitRun(), still = await gaitRun({ move: false }), bare = await gaitRun({ lifeOn: false }), blind = await gaitRun({ pass: false });
  const span = (v) => (Math.max(...v) - Math.min(...v)) / 2;
  // The pelvis and the legs are the gait's: as the stand-in left them, life or none.
  let maxLeg = 0;
  walk.forEach((x, k) => x.legs.forEach((v, j) => { maxLeg = Math.max(maxLeg, v.distanceTo(bare[k].legs[j])); }));
  assert(maxLeg < 1e-4, `gait: the pelvis and legs are the gait layer's (${(maxLeg * 1000).toFixed(3)} mm)`);
  // The thorax turns back against the pelvis.
  const pelvisYaw = span(walk.map(x => yawOf(x.pelvis))), thoraxYaw = span(walk.map((x, k) => yawOf(x.spine_03) - yawOf(still[k].spine_03)));
  assert(pelvisYaw > 4 && thoraxYaw < pelvisYaw * 0.4, `gait: the thorax turns ±${thoraxYaw.toFixed(2)} deg in the world against the pelvis's ±${pelvisYaw.toFixed(2)}`);
  // The head is steady in the world: as a twin's whose pelvis never moved (same gaze), and
  // not as one's whose life was not told of the gait.
  const off = walk.map((x, k) => ang(x.head, still[k].head)), blindOff = blind.map((x, k) => ang(x.head, still[k].head));
  const steady = Math.max(...off), wobble = Math.max(...blindOff);
  assert(steady < 1.5 && wobble > 3, `gait: the head is held steady in the world (${steady.toFixed(2)} deg off a still pelvis; ${wobble.toFixed(2)} deg untold)`);
  const tilt = Math.max(...walk.map((x, k) => ang(x.headUp, still[k].headUp))), blindTilt = Math.max(...blind.map((x, k) => ang(x.headUp, still[k].headUp)));
  assert(tilt < 1.5 && blindTilt > 2.5, `gait: the head is held level (${tilt.toFixed(2)} deg off a still pelvis; ${blindTilt.toFixed(2)} deg untold)`);
  // It pitches down as the body rises, so the eyes keep their point on the way ahead.
  const dp = walk.map((x, k) => pitchOf(x.head) - pitchOf(still[k].head));
  const r = (() => { const b = walk.map(x => x.bob), n = b.length, mb = b.reduce((s, y) => s + y) / n, md = dp.reduce((s, y) => s + y) / n; let sab = 0, sa = 0, sb = 0; b.forEach((y, k) => { sab += (y - mb) * (dp[k] - md); sa += (y - mb) ** 2; sb += (dp[k] - md) ** 2; }); return sab / Math.sqrt(sa * sb); })();
  assert(r < -0.5, `gait: the head pitches against the bob (r = ${r.toFixed(2)})`);
  console.log(`gait: legs within ${(maxLeg * 1000).toFixed(3)} mm of the gait, thorax ±${thoraxYaw.toFixed(2)} deg vs pelvis ±${pelvisYaw.toFixed(2)} in the world, head within ${steady.toFixed(2)} deg (untold ${wobble.toFixed(2)}) and level within ${tilt.toFixed(2)} (untold ${blindTilt.toFixed(2)}), pitch vs bob r ${r.toFixed(2)}: PASS`);
  // The trunk leans into the speed, a few degrees.
  const mean = (rows) => rows.reduce((s, x) => s + x.lean, 0) / rows.length; // the upper chest's forward pitch
  const none = mean(await gaitRun({ move: false, weight: 0 }));
  const slow = mean(await gaitRun({ move: false, speed: 1.0 })) - none, fast = mean(await gaitRun({ move: false, speed: 1.5 })) - none;
  assert(slow > 1.5 && slow < 2.6 && fast > slow + 1 && fast < 4.5, `gait: the trunk leans ${slow.toFixed(2)} deg at 1.0 m/s, ${fast.toFixed(2)} at 1.5`);
  console.log(`gait: trunk lean ${slow.toFixed(2)} deg at 1.0 m/s, ${fast.toFixed(2)} at 1.5: PASS`);
}
{
  // Standing with no gait, a null gait or one at weight 0: the same to the bit.
  const out = [];
  for (const gait of [undefined, null, { phase: 0.37, weight: 0, speed: 1.3, stride: 1.4, cadence: 1.85, pelvisYaw: 0.05, pelvisRoll: 0.03, bob: 0.01 }]) {
    const r = await rig('bardwell_otis_1835', 3, 'idle');
    const life = createHumanLife({ id: 'n', scene: r.scene });
    for (let i = 0; i < 900; i++) { r.mixer.update(1 / 30); life.apply(1 / 30, gait === undefined ? { state: 'standing', root: r.root } : { state: 'standing', root: r.root, gait }); }
    const q = []; r.scene.traverse(o => { if (o.isBone) q.push(...o.quaternion.toArray(), ...o.position.toArray()); });
    out.push(q);
  }
  assert.deepEqual(out[1], out[0], 'standing: a null gait changes nothing');
  assert.deepEqual(out[2], out[0], 'standing: a gait at weight 0 changes nothing');
  console.log('gait: standing with a null gait or one at weight 0 is the same to the bit: PASS');
}

// A LOD swap keeps the life (where he looks, which leg he stands on).
{
  const r0 = await rig('bardwell_otis_1835', 0, 'idle'), r1 = await rig('bardwell_otis_1835', 2, 'idle');
  const life = createHumanLife({ id: 'swap', scene: r0.scene });
  for (let i = 0; i < 400; i++) { r0.mixer.update(1 / 30); life.apply(1 / 30, { root: r0.root }); }
  const before = life.snapshot();
  r1.root.remove(r1.scene); r0.root.add(r1.scene); r0.root.remove(r0.scene);
  assert(life.bind(r1.scene), 'rebinds to the next LOD');
  assert.deepEqual(life.snapshot(), before, 'the state carries across the swap');
  r1.mixer.update(1 / 30); life.apply(1 / 30, { root: r0.root });
  assert(Math.abs(life.snapshot().yaw_deg - before.yaw_deg) < 3, 'no snap after the swap');
}

// Deterministic: two binds of the same person run the same motion; two people differ.
{
  const runs = [];
  for (const id of ['same', 'same', 'other']) {
    const r = await rig('bardwell_otis_1835', 3, 'idle');
    const life = createHumanLife({ id, scene: r.scene });
    for (let i = 0; i < 300; i++) { r.mixer.update(1 / 30); life.apply(1 / 30, { root: r.root }); }
    r.root.updateMatrixWorld(true);
    runs.push(r.bone('head').quaternion.toArray());
  }
  runs[0].forEach((x, i) => assert(Math.abs(x - runs[1][i]) < 1e-12, 'same person, same motion'));
  assert(runs[0].some((x, i) => Math.abs(x - runs[2][i]) > 1e-4), 'two people move differently');
}
// T-3553 (owner, 2026-11-14: "laying down or kneeling in preparation for the attack"): a held
// posture folds the legs and brings the pelvis down to where the planted leg holds it, on real
// 1812 bodies: kneeling, the down knee and the planted foot on the ground; crouched and sitting,
// the feet (and the seat) there; nothing below the ground; standing again, as before.
{
  const { POSTURES } = await import(data((await js('human-life.js')).replace("from './driver-life.js'", `from '${driverLife}'`)));
  for (const [asset, lod] of [['potawatomi_man_1812', 1], ['potawatomi_woman_1812', 2], ['c4d_fixture', 1]]) {
    const r = await rig(asset, lod, 'idle');
    const life = createHumanLife({ id: `t3553:${asset}`, scene: r.scene });
    const y = n => world(r.bone(n)).y - 0.3;
    const at = (posture) => {
      for (let i = 0; i < 30; i++) { r.mixer.update(1 / 30); life.apply(1 / 30, { state: 'standing', root: r.root, viewer: null, posture }); }
      r.root.updateMatrixWorld(true);
      return { pelvis: y('pelvis'), knee: { l: y('calf_l'), r: y('calf_r') }, ankle: { l: y('foot_l'), r: y('foot_r') } };
    };
    const stand = at(null);
    const kneel = at({ kind: 'kneel', w: 1 });
    assert(kneel.pelvis < stand.pelvis - 0.3, `${asset}: kneeling brings the pelvis down (${stand.pelvis.toFixed(2)} -> ${kneel.pelvis.toFixed(2)} m)`);
    assert(kneel.knee.r > -0.02 && kneel.knee.r < 0.12, `${asset}: the down knee is on the ground (${kneel.knee.r.toFixed(3)} m)`);
    assert(Math.abs(kneel.ankle.l - stand.ankle.l) < 0.05, `${asset}: the planted foot stays on the ground (${kneel.ankle.l.toFixed(3)} vs ${stand.ankle.l.toFixed(3)} m)`);
    const two = at({ kind: 'kneel2', w: 1 });
    assert(two.knee.l > -0.02 && two.knee.l < 0.12 && two.knee.r > -0.02 && two.knee.r < 0.12, `${asset}: on both knees, both on the ground`);
    const crouch = at({ kind: 'crouch', w: 1 });
    assert(crouch.pelvis < stand.pelvis - 0.35 && Math.min(crouch.ankle.l, crouch.ankle.r) > -0.03 && Math.max(crouch.ankle.l, crouch.ankle.r) < 0.15, `${asset}: crouched low, the feet on the ground (pelvis ${crouch.pelvis.toFixed(2)} m)`);
    const sit = at({ kind: 'sit', w: 1 });
    assert(sit.pelvis < 0.3 && sit.pelvis > 0.02, `${asset}: sitting on the ground (pelvis ${sit.pelvis.toFixed(2)} m)`);
    const back = at(null);
    assert(Math.abs(back.pelvis - stand.pelvis) < 0.03, `${asset}: up on the feet again`);
    console.log(`posture ${asset} LOD${lod}: pelvis stand ${stand.pelvis.toFixed(2)} kneel ${kneel.pelvis.toFixed(2)} (knee ${kneel.knee.r.toFixed(2)}) crouch ${crouch.pelvis.toFixed(2)} sit ${sit.pelvis.toFixed(2)}: PASS`);
  }
  assert(POSTURES.prone.root === 90 && POSTURES.lie.root === -90 && POSTURES.lie.still, 'lying is a tip of the whole figure; lying still stills it');
  // The owner, 2026-11-16: the lying figures were stiff, arms at the sides and legs straight.
  // Prone, the forearms are laid by planting the hands (human-actions.js reaches them; 2026-11-27).
  for (const k of ['prone', 'lie', 'fallen']) assert(POSTURES[k].limbs && (POSTURES[k].hands || Object.keys(POSTURES[k].limbs).some((n) => n.startsWith('upperarm'))) && Object.keys(POSTURES[k].limbs).some((n) => n.startsWith('thigh')), `${k}: the arms and legs are laid, not left straight`);
}
// T-3553 (owner, 2026-11-27, of the warriors getting up out of the grass at the sand bank: "they
// just rise like a plank, that is not how someone would jump up to attack from a prone
// position"): getting up off the ground passes through its poses (human-motions.js), on a real
// 1812 body, placed as humans.js places it: it starts where the held posture is, the knees bend
// deep on the way (a knee on the ground under the body, the hips up off it), nothing goes into
// the ground, and it ends on its feet. Each man has his own way up.
{
  const M = await import(data(await js('human-motions.js')));
  const r = await rig('potawatomi_man_1812', 1, 'idle', 0);
  r.root.rotation.order = 'YXZ';
  const base = r.root.position.clone();
  const life = createHumanLife({ id: 't3553:motions', scene: r.scene });
  const { hipY } = life.dims;
  assert(hipY > 0.85 && hipY < 1.05, `the body's hip height is read at bind (${hipY.toFixed(3)} m)`);
  const y = (n) => world(r.bone(n)).y - base.y;
  const kneeBend = (s) => {
    const h = world(r.bone(`thigh_${s}`)), k = world(r.bone(`calf_${s}`)), a = world(r.bone(`foot_${s}`));
    return 180 - ang(h.clone().sub(k), a.clone().sub(k));
  };
  const place = (f) => {   // humans.js place(), the figure facing +z
    const tip = f.tip * Math.PI / 180;
    r.root.rotation.set(tip * f.w, 0, 0);
    r.root.position.set(base.x, base.y + (f.hip[1] - hipY * Math.cos(tip)) * f.w, base.z + (f.hip[0] - hipY * Math.sin(tip)) * f.w);
  };
  const run = (m) => {
    const seen = { low: Infinity, lowAt: '', bend: 0, kneeDownHipsUp: false, first: null, last: null };
    for (m.t = 0; m.t <= m.end + m.out + 1e-9; m.t += 1 / 30) {
      const f = M.motionFrame(m);
      place(f);
      r.mixer.update(1 / 30);
      life.apply(1 / 30, { state: 'standing', root: r.root, posture: { kind: m.def.from, w: 1, frame: f } });
      r.root.updateMatrixWorld(true);
      const at = Object.fromEntries(['foot_l', 'foot_r', 'calf_l', 'calf_r', 'pelvis', 'head'].map((n) => [n, y(n)]));
      for (const n of ['foot_l', 'foot_r', 'calf_l', 'calf_r']) if (at[n] < seen.low) { seen.low = at[n]; seen.lowAt = `${n} at ${m.t.toFixed(2)} s`; }
      seen.bend = Math.max(seen.bend, kneeBend('l'), kneeBend('r'));
      if (Math.min(at.calf_l, at.calf_r) < 0.15 && at.pelvis > 0.4) seen.kneeDownHipsUp = true;
      seen.last = at; seen.first ??= at;
    }
    return seen;
  };
  // The prone posture held, as humans.js lays it: tipped 90 deg about the feet, lifted 0.12 m.
  r.root.rotation.set(Math.PI / 2, 0, 0); r.root.position.set(base.x, base.y + 0.12, base.z);
  for (let i = 0; i < 20; i++) { r.mixer.update(1 / 30); life.apply(1 / 30, { state: 'standing', root: r.root, posture: { kind: 'prone', w: 1 } }); }
  r.root.updateMatrixWorld(true);
  const held = { pelvis: world(r.bone('pelvis')), foot: world(r.bone('foot_l')), head: world(r.bone('head')) };
  for (const [name, spring] of [['rise_prone_knee', true], ['rise_prone_fours', true], ['rise_prone_calm', false], ['down_prone', false], ['rise_kneel', true], ['rise_crouch', true], ['rise_kneel2', true]]) {
    const def = M.MOTIONS[name];
    let m = null;
    for (let i = 0; i < 400 && m?.name !== name; i++) m = M.chooseMotion(def.from, def.ends, { id: `t3553:${i}`, spring, seconds: 1.1 });
    assert(m?.name === name, `${name}: chosen for some figure`);
    if (name.startsWith('rise_prone')) {
      // Its first frame is the held posture, on the spot it rises from (PRONE_BACK behind the one it stands on).
      m.t = 0; place(M.motionFrame(m));
      r.root.position.z += M.PRONE_BACK;
      r.mixer.update(1 / 30); life.apply(1 / 30, { state: 'standing', root: r.root, posture: { kind: 'prone', w: 1, frame: M.motionFrame(m) } });
      r.root.updateMatrixWorld(true);
      const d = Math.max(world(r.bone('pelvis')).distanceTo(held.pelvis), world(r.bone('foot_l')).distanceTo(held.foot));
      assert(d < 0.05, `${name}: starts where the held prone posture lies (${(d * 100).toFixed(1)} cm off)`);
    }
    const seen = run(m);
    assert(seen.low > -0.05, `${name}: nothing into the ground (lowest ${seen.low.toFixed(3)} m, ${seen.lowAt})`);
    assert(seen.bend > 80, `${name}: the knees bend on the way, no plank (most ${seen.bend.toFixed(0)} deg)`);
    if (name.startsWith('rise_prone')) assert(seen.kneeDownHipsUp, `${name}: a knee down under the body, the hips up off the ground`);
    if (def.ends === 'stand') assert(seen.last.pelvis > 0.85 && seen.last.head > 1.5, `${name}: up on the feet at the end (pelvis ${seen.last.pelvis.toFixed(2)} m)`);
    else assert(seen.last.pelvis < 0.3, `${name}: down on the ground at the end (pelvis ${seen.last.pelvis.toFixed(2)} m)`);
    console.log(`motion ${name}: ${m.end.toFixed(2)} s, lowest ${seen.low.toFixed(3)} m, knees to ${seen.bend.toFixed(0)} deg: PASS`);
  }
  // Not alike (the owner: the Native people must not look identical): ways, sides and speeds.
  const ways = Array.from({ length: 24 }, (_, i) => M.chooseMotion('prone', 'stand', { id: `gathering_1812_middle_${i}`, spring: true, seconds: 1.1 }));
  const names = new Set(ways.map((m) => m.name)), sides = new Set(ways.map((m) => m.side)), ends = ways.map((m) => m.end);
  assert(names.size >= 2 && sides.size === 2 && Math.max(...ends) - Math.min(...ends) > 0.3, `24 men get up ${names.size} ways, on ${sides.size} sides, in ${Math.min(...ends).toFixed(2)}..${Math.max(...ends).toFixed(2)} s`);
  assert(!M.chooseMotion('sit', 'stand', { id: 'x', spring: true }) && !M.chooseMotion('kneel', 'stand', { id: 'x', spring: false }), 'a calm rise off a kneel, and a rise off a seat, stay the plain blend');
  console.log(`motions vary: ${names.size} ways, both sides, ${Math.min(...ends).toFixed(2)}..${Math.max(...ends).toFixed(2)} s: PASS`);
}
// The Bank, 1812. Run the whole actor, including the held recoil and hand targets.
// Check the visible bones relative to the bank before, during and after the fall.
{
  const hooks = registerHooks({ resolve(s, ctx, next) {
    if (s === 'three') return { url: new URL('three.module.js', vendor).href, shortCircuit: true };
    if (s.startsWith('three/addons/')) return { url: new URL(s.slice(6), vendor).href, shortCircuit: true };
    return next(s, ctx);
  } });
  const { HumanActor } = await import('../renderers/web/js/humans.js');
  hooks.deregister();
  for (const [asset, id, from, grade, seconds] of [
    ['potawatomi_man_1812', 'naunongee', 'stand', 0.04, 0.9],
    ['private_first_infantry_1812', 'hays_otho', 'kneel2', -0.04, 0.7],
    ['private_first_infantry_1812', 'kneeling', 'kneel', 0, 0.7],
  ]) {
    const instance = { id, person_id: id, scene: '1812', appearance: { asset_id: asset },
      placement: { local_e: 0, local_n: 0, heading_deg: 180 }, lod: { policy: 'fixed', fixed: 1 },
      behaviour: { state: 'standing' }, animation: { clip: 'idle', loop: true, phase: 0 } };
    const heightAt = (e, n) => -grade * n;
    const actor = new HumanActor({ instance, heightAt, assets: { release() {} } });
    new THREE.Group().add(actor.root);
    const bytes = await fs.readFile(new URL(`assets/humans/web/${asset}.lod1.glb`, here));
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(geometryOnly(bytes), '');
    actor.show(actor.build(gltf, 1));
    const eye = new THREE.Vector3(4, 2, 0), tick = () => actor.update(1 / 60, eye);
    const point = (name) => world(actor.body.scene.getObjectByName(name));
    const y = (name) => { const p = point(name); return p.y - heightAt(p.x, -p.z); };
    actor.setPosture(from, { seconds: 0 });
    for (let i = 0; i < 30; i++) tick();
    actor.actions.act('struck');
    for (let i = 0; i < 21; i++) tick();
    const start = point('pelvis');
    actor.setPosture('fallen', { seconds });
    let bent = false, braced = false, rest = null;
    for (let i = 0; i < 80; i++) {
      tick();
      const hip = point('pelvis'), head = point('head');
      if (!i) assert(hip.distanceTo(start) < 0.045, `${from} starts at its own hip height`);
      const knees = Math.min(y('calf_l'), y('calf_r'));
      assert(Math.min(knees, y('foot_l'), y('foot_r'), y('head'), y('hand_l'), y('hand_r')) > -0.01, `${from} above ground at ${i}`);
      bent ||= knees < 0.16 && y('pelvis') > 0.31 && y('head') > 0.6;
      braced ||= Math.max(y('hand_l'), y('hand_r')) < 0.11 && y('head') > 0.21;
      if (!actor.posture.motion) {
        rest ??= head;
        assert(head.distanceTo(rest) < 0.02, `${from} settles without a rebound`);
      }
    }
    assert(bent && braced, `${from} buckles and catches the fall with the hands`);
    assert(rest && actor.posture.kind === 'fallen' && y('head') < 0.15 && y('pelvis') < 0.18, `${from} ends down`);
    assert(Math.abs(rest.x) > 0.4 && rest.z < 0.6, `${from} lands clear of the opponent a metre ahead`);
    actor.dispose();
    console.log(`1812 fall from ${from} on ${grade * 100}% grade: PASS`);
  }
}
// T-3754 (owner, 2026-11-26: "people appear to be missing from boats"): a castmate walks down
// to a boat and sits in it. The gait layer writes the pelvis too; humans.js takes back life's
// last frame first (`unwind`), or the gait took the seated pelvis for the clip's and the seat's
// drop was laid on again each frame once the walk ended (the pelvis 2.5 m under the root).
{
  const gaitSrc = await js('human-gait.js');
  const { createHumanGait } = await import(data(gaitSrc));
  const sit = { kind: 'sit', w: 1 };
  for (const [first, clip] of [['standing', 'idle'], ['walking', 'walk']]) {
    const r = await rig('c4d_fixture', 1, clip);
    const life = createHumanLife({ id: 't3754', scene: r.scene }), gait = createHumanGait({ id: 't3754', scene: r.scene });
    const pelvis = r.bone('pelvis'), seated = [];
    for (let i = 0; i < 240; i++) {
      const state = i < 60 ? first : 'standing';
      life.unwind();
      r.mixer.update(1 / 30);
      gait.apply(1 / 30, { state, root: r.root, moved: state === 'walking' ? 0.04 : 0 });
      life.apply(1 / 30, { state, root: r.root, gait, posture: i >= 30 ? sit : null });
      r.root.updateMatrixWorld(true);
      if (i >= 100) seated.push(world(pelvis).y - r.root.position.y);
    }
    const lo = Math.min(...seated), hi = Math.max(...seated);
    assert(lo > 0.05 && hi < 0.2, `T-3754 ${first}: seated after the walk, the pelvis stays on the seat (${lo.toFixed(3)}..${hi.toFixed(3)} m)`);
    console.log(`T-3754 ${first} then seated: pelvis ${lo.toFixed(3)}..${hi.toFixed(3)} m over the root: PASS`);
  }
}
// T-4560. Watch the change of support through centre, including a person
// already standing on their first visible frame. Compare the soles with
// the clip each frame, before adding the idle pose, on scaled bodies too.
for (const [asset, clip, age, hz, scale] of [
  ['bardwell_otis_1835', 'idle_natural_v1', 35, 60, 1],
  ['glessner_frances_m_1904', 'idle', 72, 30, .92],
  ['child_toddler_1812', 'idle', 3, 30, 1.06],
]) {
  const r = await rig(asset, 1, clip);
  r.scene.scale.multiplyScalar(scale);
  const life = createHumanLife({ id: 't3402:' + asset, scene: r.scene, age });
  const pelvis = r.bone('pelvis');
  const feet = ['foot_l', 'ball_l', 'foot_r', 'ball_r'].map(r.bone);
  const legs = ['l', 'r'].map(s => ['thigh_', 'calf_', 'foot_'].map(n => r.bone(n + s)));
  const options = { root: r.root, state: 'standing', naturalStanding: clip === 'idle_natural_v1' };
  let slip = 0, speed = 0, least = 180, most = 0, left = false, right = false;
  const last = [];
  for (let i = 0; i <= 30 * hz; i++) {
    const dt = i ? 1 / hz : 0;
    life.unwind(); r.mixer.update(dt);
    const soles = feet.map(world), origin = world(pelvis);
    life.apply(dt, options);
    const weight = life.snapshot().weight;
    if (!i) {
      assert(Math.abs(weight) > .3, asset + ' starts resting on one leg');
      assert(world(pelvis).distanceTo(origin) > .004, asset + ' already shifted on entry');
    }
    left ||= weight < -.4;
    right ||= weight > .4;
    feet.forEach((f, j) => { slip = Math.max(slip, world(f).distanceTo(soles[j])); });
    legs.forEach(([hip, knee, ankle], j) => {
      const k = world(knee), bend = ang(k.clone().sub(world(hip)), world(ankle).sub(k));
      least = Math.min(least, bend);
      most = Math.max(most, bend);
      if (i) speed = Math.max(speed, Math.abs(last[j] - bend) * hz);
      last[j] = bend;
    });
    if (Math.abs(weight) > .55)
      assert((last[0] - last[1]) * Math.sign(weight) > 4, asset + ' free knee bends more');
  }
  assert(left && right && least > 1 && most < 20, asset + ' changes legs without either knee locking');
  assert(slip < .0005, asset + ' soles moved ' + slip + ' m');
  assert(speed < 32, asset + ' knee snapped at ' + speed + ' deg/s');
  console.log(`T-4560 ${asset} at ${hz} Hz: knees ${least.toFixed(1)}..${most.toFixed(1)} deg, max ${speed.toFixed(1)} deg/s, sole drift ${(slip * 1000).toFixed(3)} mm: PASS`);
}

// A standing task, a work clip and a seated clip own their lower body on
// entry, even when the first update does not advance the clock.
for (const state of ['standing', 'working', 'seated']) {
  const r = await rig('bardwell_otis_1835', 1, 'idle');
  const life = createHumanLife({ id: 'occupied', scene: r.scene });
  const legs = ['pelvis', 'calf_l', 'calf_r', 'foot_l', 'foot_r'].map(r.bone);
  const start = legs.map(world);
  for (let i = 0; i <= 210; i++)
    life.apply(i ? 1 / 30 : 0, { root: r.root, state, busy: state === 'standing' });
  assert.equal(life.beat.shifts, 0);
  legs.forEach((bone, j) => assert(world(bone).distanceTo(start[j]) < 1e-8, state + ' holds the task pose'));
}
// T-4859: one displayed frame must reach lid contact, even at a low or
// uneven frame rate. Count only finished blinks, then check a held pose.
for (const steps of [[1 / 20], [1 / 15], [1 / 60, 1 / 30, 1 / 60, 1 / 15, 1 / 30]]) {
  const r = await rig('bardwell_otis_1835', 1, 'idle');
  const life = createHumanLife({ id: 'blink-contact', scene: r.scene });
  const tick = dt => { life.unwind(); r.mixer.update(dt); life.apply(dt, { root: r.root }); };
  let peak = 0, count = 0;
  for (let i = 0; i < 600; i++) {
    tick(steps[i % steps.length]);
    const b = life.blink;
    if (b > 0) {
      peak = Math.max(peak, b);
      tick(0);
      assert.equal(life.blink, b, 'the lid holds its sampled position at zero dt');
    } else if (peak > 0) {
      assert.equal(peak, 1, 'a blink reached contact between open poses');
      peak = 0; count++;
    }
  }
  assert(count >= 2, 'at least two complete blinks observed');
}

console.log('human life: PASS');
