// SPDX-License-Identifier: GPL-3.0-or-later
// T-1790: the seated driver's motion layer (renderers/web/js/driver-life.js) on the
// real named 1904 driver export and its real seated clip, on the CPU (no WebGL).
// It must: bind to the contract skeleton; move (breathing, looks, weight); stay
// bounded (no accumulation through three's skip-unchanged track writes, a held
// frame holds); keep the hands near the reins' clip position; be deterministic.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { handTriangles, handCrossings } from './human_hand_geometry.mjs';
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
const lifeModule = process.env.DRIVER_LIFE_MODULE ?? new URL('renderers/web/js/driver-life.js', here);
const lifeSource = (await fs.readFile(lifeModule, 'utf8')).replace("from 'three'", `from '${three}'`);
const { createDriverLife, seededRandom } = await import(data(lifeSource));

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

// The PRNG is a pure function of the id.
{ const a = seededRandom('x'), b = seededRandom('x'), c = seededRandom('y');
  const sa = [a(), a(), a()], sb = [b(), b(), b()];
  assert.deepEqual(sa, sb); assert.notDeepEqual(sa, [c(), c(), c()]); assert(sa.every(x => x >= 0 && x < 1)); }

// A rig that is not the contract skeleton is left alone.
assert.equal(createDriverLife({ root: new THREE.Group(), scene: new THREE.Group() }), null);

async function rig(lod, asset = 'anonymous_working_driver_1904', libraryClip = null) {
  const bytes = await fs.readFile(new URL(`assets/humans/web/${asset}.lod${lod}.glb`, here));
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(geometryOnly(bytes), '');
  const root = new THREE.Group(); root.rotation.y = Math.PI; root.add(gltf.scene);
  const mixer = new THREE.AnimationMixer(gltf.scene);
  const clip = gltf.animations.find(a => a.name === 'sit_drive_look_v2') ?? libraryClip;
  mixer.clipAction(clip).play();
  mixer.update(0); root.updateMatrixWorld(true);
  const bone = name => { let b = null; gltf.scene.traverse(o => { if (o.isBone && o.name === name) b = o; }); return b; };
  return { root, scene: gltf.scene, mixer, bone, clip };
}
const world = (o) => o.getWorldPosition(new THREE.Vector3());
const facing = (head) => new THREE.Vector3(0, 0, 1).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion()));

// T-4864: changing speed must not replay elapsed breaths at the new rate.
// The clavicle's local roll isolates breathing from the sway of the box.
{
  const r = await rig(0);
  const life = createDriverLife({ root: r.root, scene: r.scene, id: 'pa1904_otis_f_r_c1900_hans_johnson' });
  const shoulder = r.bone('clavicle_l'), previous = new THREE.Quaternion();
  const dt = 1 / 30;
  let dist = 0, peak = 0, travel = 0;
  for (let i = 0; i <= 240; i++) {
    const moving = i > 30 && i <= 150;
    if (moving) dist += 1.8 * dt;
    r.mixer.update(dt);
    life.apply(dt, { distance_m: dist, moving });
    const pose = shoulder.quaternion.clone().normalize();
    if (i) {
      const delta = previous.angleTo(pose) * 180 / Math.PI;
      peak = Math.max(peak, delta);
      travel += delta;
    }
    previous.copy(pose);
  }
  // 0.7 degrees amplitude, shortest period 3.76 s: at most 0.039 degrees per frame.
  assert(peak < 0.04, `start and stop without a shoulder jerk (${peak.toFixed(4)} deg/frame)`);
  assert(travel > 4, 'the shoulder still rises and falls through the drive');
  console.log(`Driver breathing through a start and stop: peak ${peak.toFixed(4)} deg/frame, ${travel.toFixed(2)} deg travel: PASS`);
}

for (const [asset, lod] of [['anonymous_working_driver_1904', 0], ['anonymous_working_driver_1904', 3], ['bardwell_otis_1835', 0]]) {
  const r = await rig(lod, asset);
  const head = r.bone('head'), hands = ['hand_l', 'hand_r'].map(r.bone);
  // Where the clip alone puts the hands and the head, at a few clip times.
  const clipHands = [], clipFacing = [];
  for (let k = 0; k < 8; k++) {
    r.mixer.setTime(k); r.root.updateMatrixWorld(true);
    clipHands.push(hands.map(world)); clipFacing.push(facing(head));
  }
  r.mixer.setTime(0); r.root.updateMatrixWorld(true);
  const life = createDriverLife({ root: r.root, scene: r.scene, id: 'pa1904_otis_f_r_c1900_hans_johnson', gaitCycle_m: 1.6 });
  assert(life, `LOD${lod}: the contract skeleton binds`);
  for (const n of ['pelvis', 'spine_02', 'neck_01', 'head', 'upperarm_l', 'lowerarm_r', 'hand_l']) assert(life.bones.includes(n), n);

  // Sixty seconds on the move at 1/30 s: track the head's facing and the hands.
  let dist = 0, minDot = 1, maxHandShift = 0;
  const yaws = new Set(), kinds = new Set();
  const viewer = new THREE.Vector3(3, 2.2, 4);
  for (let i = 0; i < 1800; i++) {
    const dt = 1 / 30; dist += 1.8 * dt;
    r.mixer.update(dt);
    life.apply(dt, { distance_m: dist, curvature: i > 900 && i < 1200 ? 1 / 18 : 0, moving: true }, i > 1500 ? viewer : null);
    r.root.updateMatrixWorld(true);
    const f = facing(head);
    for (const c of clipFacing) minDot = Math.min(minDot, f.dot(c));
    const now = hands.map(world);
    const nearest = Math.min(...clipHands.map(h => Math.max(h[0].distanceTo(now[0]), h[1].distanceTo(now[1]))));
    maxHandShift = Math.max(maxHandShift, nearest);
    const snap = life.snapshot();
    yaws.add(Math.round(snap.yaw_deg / 10)); kinds.add(snap.gaze);
    for (const q of r.scene.children.length ? [head.quaternion] : []) assert(Number.isFinite(q.x + q.y + q.z + q.w));
  }
  const spread = Math.acos(Math.min(1, minDot)) * 180 / Math.PI;
  assert(spread > 15, `LOD${lod}: he looks around (head turns ${spread.toFixed(1)} deg from the clip's facings)`);
  assert(spread < 100, `LOD${lod}: he does not crane round (${spread.toFixed(1)} deg)`);
  assert(yaws.size >= 4 && kinds.size >= 3, `LOD${lod}: several looks: ${[...kinds]}`);
  // The hands move to the lap and play the reins, but stay within reach of the clip's.
  assert(maxHandShift > 0.02 && maxHandShift < 0.22, `LOD${lod}: hands stay on the reins (${maxHandShift.toFixed(3)} m)`);

  // A held frame holds (dt 0 twice reproduces the pose: nothing accumulates through
  // channels the mixer does not rewrite).
  r.mixer.update(0); life.apply(0, { distance_m: dist, moving: false }); r.root.updateMatrixWorld(true);
  const a = hands.map(world).concat([facing(head)]);
  for (let i = 0; i < 20; i++) { r.mixer.update(0); life.apply(0, { distance_m: dist, moving: false }); }
  r.root.updateMatrixWorld(true);
  const b = hands.map(world).concat([facing(head)]);
  a.forEach((v, i) => assert(v.distanceTo(b[i]) < 1e-9, `LOD${lod}: a held frame holds (${i})`));
  console.log(`${asset} LOD${lod}: head turns up to ${spread.toFixed(1)} deg, ${kinds.size} kinds of look, hands within ${(maxHandShift * 100).toFixed(1)} cm of the clip: PASS`);
}

// Deterministic: two binds of the same person run the same motion.
{
  const runs = [];
  for (let k = 0; k < 2; k++) {
    const r = await rig(3);
    const life = createDriverLife({ root: r.root, scene: r.scene, id: 'same' });
    for (let i = 0; i < 300; i++) { r.mixer.update(1 / 30); life.apply(1 / 30, { distance_m: i * 0.06, moving: true }); }
    r.root.updateMatrixWorld(true);
    runs.push(r.bone('head').quaternion.toArray());
  }
  runs[0].forEach((x, i) => assert(Math.abs(x - runs[1][i]) < 1e-12, 'same person, same motion'));
}

// T-3903: the seated clip rolls the fingers away from the figure's right. Bending
// around that axis sent them sideways, then the excessive closure drove their tips
// through their own palms. Check the actual skin and the coachman's thicker gloves,
// on every LOD, while the reins move. The named coachman uses the shared seated clip
// just as driven-assembly-loader.js supplies its clip library.
{
  const library = await rig(0);
  for (const asset of ['anonymous_working_driver_1904', 'bardwell_otis_1835', 'nelson_charles_1904_coachman']) {
    for (const lod of [0, 1, 2, 3]) {
      const r = await rig(lod, asset, library.clip), life = createDriverLife({ root: r.root, scene: r.scene, id: 'hand-clearance' });
      const surfaces = [];
      r.scene.traverse(o => { if (o.isSkinnedMesh && (o.material?.name === 'skin' || /glove/.test(o.material?.name ?? ''))) surfaces.push(o); });
      assert(surfaces.length, `${asset} LOD${lod}: actual hand surfaces found`);
      for (let frame = 0; frame < 90; frame++) {
        r.mixer.update(1 / 30);
        life.apply(1 / 30, { distance_m: frame * 0.06, curvature: 1 / 18, moving: true });
        r.root.updateMatrixWorld(true);
        if (![0, 29, 59, 89].includes(frame)) continue;
        for (const s of ['l', 'r']) {
          const hq = r.bone(`hand_${s}`).getWorldQuaternion(new THREE.Quaternion());
          const lateral = new THREE.Vector3(1, 0, 0).applyQuaternion(hq), along = new THREE.Vector3(0, 1, 0).applyQuaternion(hq);
          for (const f of ['index', 'middle', 'ring', 'pinky']) {
            const drift = world(r.bone(`${f}_03_${s}`)).sub(world(r.bone(`${f}_01_${s}`))).dot(lateral);
            assert(Math.abs(drift) < 1e-5, `${asset} LOD${lod}: ${s} ${f} stays in its flexion plane (${(drift * 1000).toFixed(2)} mm sideways)`);
            const tip = new THREE.Vector3(0, 1, 0).applyQuaternion(r.bone(`${f}_03_${s}`).getWorldQuaternion(new THREE.Quaternion()));
            assert(tip.dot(along) < -0.2, `${asset} LOD${lod}: ${s} ${f} remains curled`);
          }
          for (const mesh of surfaces) {
            const palm = handTriangles(mesh, n => n === `hand_${s}`);
            const tips = handTriangles(mesh, n => /^(index|middle|ring|pinky)_03_[lr]$/.test(n) && n.endsWith(`_${s}`));
            assert(palm.length && tips.length, `${mesh.name}: palm and distal finger triangles found`);
            const crossings = handCrossings(palm, tips);
            assert.equal(crossings, 0, `${asset} LOD${lod} ${mesh.name}: ${s} fingertips stay outside their palm (${crossings} edge/triangle crossings)`);
          }
        }
      }
    }
    console.log(`${asset}: four LODs, four moving poses, fingers in plane and no fingertip/palm crossings: PASS`);
  }
}

// The opaque gloves really are closed: two connected hands, each with only a
// wrist boundary, and every distal tip beyond the underlying skin. Keep the cuff
// skin and the source's vertex/weight/morph attributes; replace only its index.
{
  const source = (await fs.readFile(new URL('renderers/web/js/human-hands.js', here), 'utf8')).replace("from 'three'", `from '${three}'`);
  const { coverGlovedHandsSteps } = await import(data(source));
  const cover = scene => { const steps = coverGlovedHandsSteps(scene); for (;;) { const n = steps.next(); if (n.done) return n.value; } };
  const parts = scene => {
    let skin, glove;
    scene.traverse(o => { if (o.isSkinnedMesh && o.material?.name === 'skin') skin = o; if (o.isSkinnedMesh && /glove/.test(o.material?.name ?? '')) glove = o; });
    return { skin, glove };
  };
  const library = await rig(0);
  for (const lod of [0, 1, 2, 3]) {
    const r = await rig(lod, 'nelson_charles_1904_coachman', library.clip), { skin, glove } = parts(r.scene);
    const g = skin.geometry, old = g.index, attributes = { ...g.attributes }, morphs = g.morphAttributes;
    const gloveGeometry = glove.geometry, gloveIndex = gloveGeometry.index, materials = [skin.material, glove.material];
    let disposed = 0; g.addEventListener('dispose', () => disposed++);
    const report = cover(r.scene);
    assert.equal(report.closed.length, 2, `LOD${lod}: both gloves prove closed fingers and wrist-only boundaries`);
    assert(report.culled.length === 1 && g.index.count < old.count, `LOD${lod}: covered hand skin is removed`);
    assert.equal(skin.geometry, g, 'source geometry keeps its existing asset owner');
    for (const [name, attribute] of Object.entries(attributes)) assert.equal(g.attributes[name], attribute, `${name}: shared vertex attribute retained`);
    assert.equal(g.morphAttributes, morphs, 'all source face/body morph attributes retained');
    assert.equal(glove.geometry, gloveGeometry, 'glove geometry retained'); assert.equal(gloveGeometry.index, gloveIndex, 'glove triangles retained');
    assert.equal(skin.material, materials[0]); assert.equal(glove.material, materials[1]);
    assert.equal(disposed, 0, 'no shared attributes or source geometry disposed during fitting');
    const kept = new Set();
    for (let t = 0; t < g.index.count; t += 3) kept.add([g.index.getX(t), g.index.getX(t + 1), g.index.getX(t + 2)].join(','));
    for (const proof of report.closed) {
      assert(proof.rimMax < -0.02 && proof.rimMin > -0.04, 'the actual opening is up the wrist, not on a finger');
      assert(proof.fingertipMargin > 0, 'glove reaches beyond all five skin tips');
      assert(proof.cuffKeep > 0.008, 'a band of skin stays inside the cuff');
      const j = skin.skeleton.bones.findIndex(b => b.name === `hand_${proof.side}`), inverse = skin.skeleton.boneInverses[j];
      const local = i => new THREE.Vector3().fromBufferAttribute(g.attributes.position, i).applyMatrix4(skin.bindMatrix).applyMatrix4(inverse);
      let wristFaces = 0;
      for (let t = 0; t < old.count; t += 3) {
        const ids = [old.getX(t), old.getX(t + 1), old.getX(t + 2)], p = ids.map(local);
        if (!p.every(v => Math.abs(v.x) < 0.06 && Math.abs(v.z) < 0.06 && v.y > proof.rimMin - 0.03 && v.y < 0.01)) continue;
        if (!p.some(v => v.y < proof.rimMax + 0.005)) continue;
        wristFaces++;
        assert(kept.has(ids.join(',')), `LOD${lod}: cuff opening and exposed wrist skin retained`);
      }
      assert(wristFaces > 0, `LOD${lod}: actual cuff skin tested`);
    }
    // Over the full moving hand, there are no remaining skin triangles to protrude
    // between the glove's fingers or over their joints.
    const life = createDriverLife({ root: r.root, scene: r.scene, id: 'covered-driver' });
    for (let frame = 0; frame < 60; frame++) {
      r.mixer.update(1 / 30); life.apply(1 / 30, { distance_m: frame * 0.06, moving: true }); r.root.updateMatrixWorld(true);
      if (frame % 20) continue;
      for (const s of ['l', 'r']) assert.equal(handTriangles(skin, n => /^(hand|(?:thumb|index|middle|ring|pinky)_0[123])_[lr]$/.test(n) && n.endsWith(`_${s}`)).length, 0,
        `LOD${lod}: no covered hand skin can emerge through the glove`);
    }
    const newIndex = g.index; assert.equal(cover(r.scene), report, 'once per source'); assert.equal(g.index, newIndex, 'no second index allocation');
    g.dispose(); assert.equal(disposed, 1, 'ordinary loaded-asset geometry disposal owns the replacement index');
  }
  // Genuine negative controls: ungloved, transparent, and a finger opening made in
  // an otherwise complete glove. An open right index never hides the right hand.
  {
    const r = await rig(0), { skin } = parts(r.scene), index = skin.geometry.index;
    assert.equal(cover(r.scene).closed.length, 0); assert.equal(skin.geometry.index, index, 'ungloved hand kept verbatim');
  }
  {
    const r = await rig(0, 'nelson_charles_1904_coachman', library.clip), { skin, glove } = parts(r.scene), index = skin.geometry.index;
    glove.material.transparent = true;
    assert.equal(cover(r.scene).closed.length, 0); assert.equal(skin.geometry.index, index, 'transparent glove keeps skin');
  }
  {
    const r = await rig(0, 'nelson_charles_1904_coachman', library.clip), { skin, glove } = parts(r.scene);
    const g = glove.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, names = glove.skeleton.bones.map(b => b.name);
    const open = i => { for (let k = 0; k < 4; k++) if (names[si.getComponent(i, k)] === 'index_03_r' && sw.getComponent(i, k) > 0.5) return true; return false; };
    const index = g.index, out = [];
    for (let t = 0; t < index.count; t += 3) { const ids = [index.getX(t), index.getX(t + 1), index.getX(t + 2)]; if (!ids.some(open)) out.push(...ids); }
    g.setIndex(new THREE.BufferAttribute(new index.array.constructor(out), 1));
    const right = () => handTriangles(skin, n => /^(hand|(?:thumb|index|middle|ring|pinky)_0[123])_r$/.test(n)).length, before = right();
    assert.deepEqual(cover(r.scene).closed.map(p => p.side), ['l'], 'only the intact glove may cover a hand');
    assert.equal(right(), before, 'the open glove keeps every right-hand skin triangle');
  }
  console.log('closed gloves: four LODs, skin hidden under closed hands, cuff/ungloved/open/transparent skin and asset ownership kept: PASS');
}
console.log('driver life: PASS');
