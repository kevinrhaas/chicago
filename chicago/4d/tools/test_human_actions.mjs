// SPDX-License-Identifier: GPL-3.0-or-later
// T-3419 (from T-3415): what people on foot do with their arms (renderers/web/js/human-actions.js),
// over the life layer, on the real Otis Bardwell export and the CI fixture, on the CPU.
// It must: bind to the contract skeleton only; hang the arms in by the sides; put the
// hands on the hips and clasped behind the back where the poses say (two-bone IK, the
// hands outside the body); greet a visitor in front with a hand to the brow and a nod;
// swing the arms opposite the legs on the walk clip, as far as the stride; leave the
// legs and feet alone; hold a held frame; keep its state across a LOD swap; deterministic;
// hold a carrying hand where the dress says, its basket clear of the skirt (T-3481).
// On the gait layer's walk (a stand-in `gait`): swing from its phase, opposite the leg, as far
// as the speed, elbow bent more in front, less in a skirt and clear of it, blended by its
// weight; and standing with no gait, exactly as before.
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
const js = async (name) => (await fs.readFile(name === 'human-actions.js' && process.env.HUMAN_ACTIONS_MODULE
  ? process.env.HUMAN_ACTIONS_MODULE : new URL(`renderers/web/js/${name}`, here), 'utf8')).replace("from 'three'", `from '${three}'`);
const driverLife = data(await js('driver-life.js'));
const { createHumanLife } = await import(data((await js('human-life.js')).replace("from './driver-life.js'", `from '${driverLife}'`)));
const { createHumanActions } = await import(data((await js('human-actions.js')).replace("from './driver-life.js'", `from '${driverLife}'`)));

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


assert.equal(createHumanActions({ id: 'x', scene: new THREE.Group() }), null, 'a non-contract rig is left alone');

async function rig(asset, lod, clip, heading = 0.7) {
  const bytes = await fs.readFile(new URL(`assets/humans/web/${asset}.lod${lod}.glb`, here));
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(geometryOnly(bytes), '');
  const root = new THREE.Group(); root.position.set(4, 0.3, -7); root.rotation.y = heading; root.add(gltf.scene);
  const mixer = new THREE.AnimationMixer(gltf.scene);
  mixer.clipAction(gltf.animations.find(a => a.name === clip)).play();
  mixer.update(0); root.updateMatrixWorld(true);
  const bone = name => { let b = null; gltf.scene.traverse(o => { if (o.isBone && o.name === name) b = o; }); return b; };
  return { root, scene: gltf.scene, mixer, bone };
}
const world = (o) => o.getWorldPosition(new THREE.Vector3());
/** A world point in the figure's frame (+X its left, +Z its front), from its root. */
const figure = (r, p) => p.clone().sub(r.root.position).applyAxisAngle(new THREE.Vector3(0, 1, 0), -r.root.rotation.y);
const step = (r, life, acts, dt, opts) => { r.mixer.update(dt); life.apply(dt, opts); acts.apply(dt, opts); if (acts.takeNod()) life.nod(); r.root.updateMatrixWorld(true); };

for (const [asset, lod, clip] of [['bardwell_otis_1835', 0, 'idle_natural_v1'], ['bardwell_otis_1835', 3, 'idle'], ['c4d_fixture', 1, 'idle']]) {
  const r = await rig(asset, lod, clip), twin = await rig(asset, lod, clip);
  const life = createHumanLife({ id: `a:${asset}`, scene: r.scene }), acts = createHumanActions({ id: `a:${asset}`, scene: r.scene });
  assert(acts, `${asset} LOD${lod}: binds`);
  const opts = { state: 'standing', root: r.root };
  const hipHalf = world(r.bone('thigh_l')).distanceTo(world(r.bone('thigh_r'))) / 2;
  // Rest: the arms come in from the clip's splay, the hands still clear of the thighs.
  acts.setPose('rest');
  for (let i = 0; i < 60; i++) { step(r, life, acts, 1 / 30, opts); twin.mixer.update(1 / 30); }
  twin.root.updateMatrixWorld(true);
  const restX = Math.abs(figure(r, world(r.bone('hand_l'))).x), clipX = Math.abs(figure(twin, world(twin.bone('hand_l'))).x);
  assert(restX < clipX - 0.03 && restX > hipHalf + 0.05, `${asset} LOD${lod}: arms hang in (${clipX.toFixed(3)} → ${restX.toFixed(3)} m from the midline)`);
  // T-3456 (owner, 2026-11-07: "my thumbs point forward"): a hanging hand's thumb is ahead of
  // its little finger, and its palm (index knuckle side) faces the thigh, on both sides.
  for (const s of ['l', 'r']) {
    if (!r.bone(`thumb_02_${s}`) || !r.bone(`pinky_01_${s}`)) continue;
    const thumbZ = figure(r, world(r.bone(`thumb_02_${s}`))).z, pinkyZ = figure(r, world(r.bone(`pinky_01_${s}`))).z;
    assert(thumbZ > pinkyZ + 0.02, `${asset} LOD${lod}: the ${s} hand hangs thumb forward (thumb z ${thumbZ.toFixed(3)}, little finger z ${pinkyZ.toFixed(3)})`);
  }
  const feet0 = ['foot_l', 'foot_r'].map(n => world(r.bone(n)));
  // Hands on the hips.
  acts.setPose('hips');
  for (let i = 0; i < 75; i++) step(r, life, acts, 1 / 30, opts);
  for (const s of ['l', 'r']) {
    const sx = s === 'l' ? 1 : -1, w = figure(r, world(r.bone(`hand_${s}`))), e = figure(r, world(r.bone(`lowerarm_${s}`)));
    const pelvisY = figure(r, world(r.bone('pelvis'))).y;
    assert(sx * w.x > hipHalf + 0.05 && sx * w.x < hipHalf + 0.16 && Math.abs(w.y - pelvisY - 0.07) < 0.05 && Math.abs(w.z) < 0.06,
      `${asset} LOD${lod}: ${s} hand on the hip (${w.toArray().map(x => x.toFixed(3))})`);
    assert(sx * e.x > sx * w.x + 0.04 && e.z < w.z, `${asset} LOD${lod}: ${s} elbow out and back`);
  }
  // Hands behind the back.
  acts.setPose('behind');
  for (let i = 0; i < 75; i++) step(r, life, acts, 1 / 30, opts);
  const spineZ = figure(r, world(r.bone('pelvis'))).z;
  for (const s of ['l', 'r']) {
    const w = figure(r, world(r.bone(`hand_${s}`)));
    assert(w.z < spineZ - 0.12 && Math.abs(w.x) < 0.12, `${asset} LOD${lod}: ${s} hand behind the back (${w.toArray().map(x => x.toFixed(3))})`);
  }
  // A visitor 2.5 m in front is greeted: right hand to the brow, and a nod.
  const fwd = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), r.root.rotation.y);
  const viewer = world(r.bone('head')).addScaledVector(fwd, 2.5);
  let greeted = false, nearest = 9;
  for (let i = 0; i < 90; i++) {
    step(r, life, acts, 1 / 30, { ...opts, viewer });
    if (acts.snapshot().greeting) {
      greeted = true;
      const brow = figure(r, world(r.bone('eye_l')).add(world(r.bone('eye_r'))).multiplyScalar(0.5)).add(new THREE.Vector3(-0.072, 0.065, 0.03));
      nearest = Math.min(nearest, figure(r, world(r.bone('middle_03_r'))).distanceTo(brow));
    }
  }
  assert(greeted && nearest < 0.07, `${asset} LOD${lod}: greets with the fingertips to the brow (${nearest.toFixed(3)} m)`);
  // The feet were never touched by the arms.
  ['foot_l', 'foot_r'].forEach((n, k) => assert(world(r.bone(n)).distanceTo(feet0[k]) < 0.03, `${asset} LOD${lod}: ${n} stays put`));
  // A held frame holds.
  step(r, life, acts, 0, opts);
  const a = ['hand_l', 'hand_r', 'lowerarm_l', 'index_03_r'].map(n => world(r.bone(n)));
  for (let i = 0; i < 10; i++) step(r, life, acts, 0, opts);
  ['hand_l', 'hand_r', 'lowerarm_l', 'index_03_r'].forEach((n, k) => assert(world(r.bone(n)).distanceTo(a[k]) < 1e-9, `${asset} LOD${lod}: held frame holds (${n})`));
  console.log(`${asset} LOD${lod}: arms in ${clipX.toFixed(2)}→${restX.toFixed(2)} m, hips, behind, fingertips ${nearest.toFixed(3)} m from the brow: PASS`);
}

// T-3515 (owner, 2026-11-08: "when the coachman or glessner greet you their hand goes through
// their hat ... their hand should not penetrate"): a man in a hat greets with his fingertips
// at its brim, and no part of his hand goes through the hat at any moment of the greeting: a
// derby, a silk hat over a glove, and a cocked hat with a plume, each on a figure drawn a
// little taller than it was made (a person's own height, which the arm's reach must follow).
{
  const RH = /^(hand_r|(thumb|index|middle|ring|pinky)_0[123]_r)$/;
  // World triangles of a skinned mesh whose three corners belong mostly to bones that `pick` takes.
  const tris = (m, pick) => {
    const g = m.geometry, p = g.attributes.position, sw = g.attributes.skinWeight, si = g.attributes.skinIndex, ix = g.index;
    const at = new Array(p.count);
    for (let i = 0; i < p.count; i++) {
      let best = 0, bi = 0;
      for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > best) { best = w; bi = si.getComponent(i, k); } }
      if (pick(m.skeleton.bones[bi].name)) at[i] = m.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(m.matrixWorld);
    }
    const out = [];
    for (let t = 0, n = ix ? ix.count : p.count; t + 2 < n; t += 3) {
      const c = [0, 1, 2].map(k => at[ix ? ix.getX(t + k) : t + k]);
      if (c.every(Boolean)) out.push(c);
    }
    return out;
  };
  const ray = new THREE.Ray(), hit = new THREE.Vector3();
  const box = (T) => new THREE.Box3().setFromPoints(T);
  // How many edges of A's triangles pass through B's.
  const through = (A, B) => {
    const boxes = B.map(box);
    let n = 0;
    for (const T of A) {
      const b = box(T);
      for (let j = 0; j < B.length; j++) {
        if (!b.intersectsBox(boxes[j])) continue;
        for (const [p, q] of [[T[0], T[1]], [T[1], T[2]], [T[2], T[0]]]) {
          const len = p.distanceTo(q);
          ray.set(p, q.clone().sub(p).normalize());
          if (ray.intersectTriangle(B[j][0], B[j][1], B[j][2], false, hit) && hit.distanceTo(p) < len) { n++; break; }
        }
      }
    }
    return n;
  };
  for (const asset of ['glessner_john_j_1904', 'nelson_charles_1904_coachman', 'surgeons_mate_first_infantry_1812']) {
    const r = await rig(asset, 0, 'idle');
    r.root.scale.setScalar(1.06); r.root.updateMatrixWorld(true);
    const life = createHumanLife({ id: `hat:${asset}`, scene: r.scene }), acts = createHumanActions({ id: `hat:${asset}`, scene: r.scene });
    const opts = { state: 'standing', root: r.root };
    for (let i = 0; i < 45; i++) step(r, life, acts, 1 / 30, opts);
    const meshes = [];
    r.scene.traverse(o => { if (o.isSkinnedMesh && o.visible) meshes.push(o); });
    const hats = meshes.filter(m => /^headwear__/.test(m.material.name));
    assert(hats.length, `${asset}: wears a hat`);
    acts.greet();
    let crossings = 0, frames = 0, touch = 9;
    for (let i = 0; i < 54; i++) {
      step(r, life, acts, 1 / 30, opts);
      if (i % 3) continue;
      const H = hats.flatMap(m => tris(m, () => true)), hand = meshes.filter(m => !hats.includes(m)).flatMap(m => tris(m, n => RH.test(n)));
      crossings += through(hand, H) + through(H, hand); frames++;
      // Held at the brim (from half a second to a second in): how near the hand's skin comes to the hat.
      if (i >= 18 && i <= 27) {
        const hv = [...new Set(hand.flat())], Hv = [...new Set(H.flat())];
        for (const a of hv) for (const b of Hv) touch = Math.min(touch, a.distanceToSquared(b));
      }
    }
    assert(!acts.snapshot().greeting, `${asset}: the greeting ends`);
    assert(crossings === 0, `${asset}: no part of the right hand goes through the hat in the greeting (${crossings} crossings over ${frames} frames)`);
    touch = Math.sqrt(touch);
    assert(touch < 0.015, `${asset}: the fingertips come to the brim (nearest ${(touch * 100).toFixed(1)} cm)`);
    console.log(`${asset}: hat greeting, the hand ${(touch * 100).toFixed(1)} cm from the hat at nearest, never through it: PASS`);
  }
}

// A figure in the dress assembly (T-3423) greets with the nod alone: no hand to the brow.
{
  const r = await rig('flynn_mary_1835_dress_study', 0, 'idle');
  const life = createHumanLife({ id: 'n', scene: r.scene }), acts = createHumanActions({ id: 'n', scene: r.scene, greeting: 'nod' });
  const opts = { state: 'standing', root: r.root };
  acts.setPose('rest');
  for (let i = 0; i < 60; i++) step(r, life, acts, 1 / 30, opts);
  const hand0 = world(r.bone('hand_r'));
  const fwd = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), r.root.rotation.y);
  const viewer = world(r.bone('head')).addScaledVector(fwd, 2.5);
  let greeted = false, nodded = false, rise = 0;
  for (let i = 0; i < 90; i++) {
    r.mixer.update(1 / 30); life.apply(1 / 30, { ...opts, viewer }); acts.apply(1 / 30, { ...opts, viewer });
    if (acts.takeNod()) { nodded = true; life.nod(); }
    r.root.updateMatrixWorld(true);
    greeted ||= acts.snapshot().greeting;
    rise = Math.max(rise, world(r.bone('hand_r')).y - hand0.y);
  }
  assert(nodded && !greeted && rise < 0.12, `a dressed figure nods without raising the hand (nod ${nodded}, arm greeting ${greeted}, hand rose ${rise.toFixed(3)} m)`);
  console.log(`flynn_mary_1835_dress_study LOD0: nods, hand rose ${rise.toFixed(3)} m: PASS`);
  // T-3553: the figure's mouth (human-skin.js leaves it on the body's root) is told every frame
  // of the greeting, the talk and where the visitor stands from the figure's own root: its
  // drawn teeth are shown by that distance, so a frame that lost the visitor would show nobody's.
  // A next level's mouth is told to carry on from the last one's.
  const told = [], stub = name => ({ name, apply: (dt, o) => told.push({ name, dt, ...o }), follow: prev => told.push({ name, follow: prev?.name ?? null }) });
  r.scene.userData.chiMouth = stub('first');
  acts.setTalk(true);
  for (let i = 0; i < 45; i++) { r.mixer.update(1 / 30); life.apply(1 / 30, { ...opts, viewer }); acts.apply(1 / 30, { ...opts, viewer }); }
  const frames = told.filter(t => t.name === 'first' && 'dt' in t);
  assert.deepEqual(told[0], { name: 'first', follow: null }, 'a mouth with none before it is told so');
  assert(frames.length === 45 && frames.every(t => t.dt === 1 / 30 && t.viewer === viewer && t.root === r.root && typeof t.greeting === 'boolean' && t.talk >= 0 && t.talk <= 1), 'the mouth is told each frame where the visitor stands, and from which root');
  assert(frames.at(-1).talk > .5, `and how much the person is talking (${frames.at(-1).talk})`);
  r.scene.userData.chiMouth = stub('next');
  acts.apply(1 / 30, { ...opts, viewer });
  assert.deepEqual(told.slice(-2).map(t => [t.name, t.follow ?? (t.viewer === viewer && t.root === r.root)]), [['next', 'first'], ['next', true]], "the next level's mouth follows the last, and is told the same");
  delete r.scene.userData.chiMouth; acts.setTalk(false);
  console.log('flynn_mary_1835_dress_study LOD0: the mouth is told of the visitor, the talk and the level before: PASS');
}

// A woman in a full skirt (T-3434): her hands never hang into the skirt's bell. Kevin saw a
// hand sink into Mattie's skirt; every skirt pose keeps the hand and fingertips outside the
// skirt and apron (posed, skinned), and 'rest' is refused.
{
  const { SKIRT_POSES } = await import(data((await js('human-actions.js')).replace("from './driver-life.js'", `from '${driverLife}'`)));
  const r = await rig('williamson_mattie_1904_cook_study', 0, 'idle');
  const life = createHumanLife({ id: 'skirt', scene: r.scene }), acts = createHumanActions({ id: 'skirt', scene: r.scene, greeting: 'nod', skirt: true });
  assert(acts, 'the 1904 woman binds');
  assert.equal(acts.pose, 'clasp', 'a woman in a skirt starts with her hands clasped, not hanging');
  acts.setPose('rest'); acts.setPose('hips');
  assert.equal(acts.pose, 'clasp', 'a woman in a skirt never lets her hands hang or sets them on her hips');
  const cloth = [];
  r.scene.traverse(o => { if (o.isSkinnedMesh && /^garment_(lower|outer)/.test(o.material?.name ?? '')) cloth.push(o); });
  assert(cloth.length >= 2, 'the skirt and apron are found');
  const pelvis = () => world(r.bone('pelvis'));
  const probes = ['hand', 'index_03', 'middle_03', 'ring_03', 'pinky_03', 'thumb_03'];
  for (const name of SKIRT_POSES) {
    acts.setPose(name);
    for (let i = 0; i < 75; i++) step(r, life, acts, 1 / 30, { state: 'standing', root: r.root });
    const axis = pelvis(), pts = [];
    for (const m of cloth) {
      const pos = m.geometry.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i += 1) { m.getVertexPosition(i, v); pts.push(v.clone().applyMatrix4(m.matrixWorld)); }
    }
    let worst = Infinity, at = '';
    for (const s of ['l', 'r']) for (const pr of probes) {
      const b = r.bone(`${pr}_${s}`);
      if (!b) continue;
      const p = world(b);
      let best = null, bd = Infinity;
      for (const q of pts) { const d = q.distanceToSquared(p); if (d < bd) { bd = d; best = q; } }
      if (!best || Math.sqrt(bd) > 0.08) continue;
      const out = best.clone().sub(axis).setY(0).normalize();
      const depth = p.clone().sub(best).dot(out);
      if (depth < worst) { worst = depth; at = `${pr}_${s}`; }
    }
    assert(worst > -0.012, `${name}: ${at} is ${(-worst * 100).toFixed(1)} cm inside the skirt`);
    console.log(`skirt pose ${name}: hands outside the skirt (closest ${Number.isFinite(worst) ? (worst * 100).toFixed(1) + ' cm' : 'clear'}): PASS`);
  }
}

// T-4367. Frances's fingers used to pass through the opposite hand and out the
// far cuff. Check the posed skin, including the thumb web and the two closest
// fingers, so simply pulling both hands apart cannot fix this test.
function checkFingers(skin, s, label) {
  const part = finger => handTriangles(skin, n => n.startsWith(finger + '_') && n.endsWith('_' + s));
  const thumb = part('thumb'), index = part('index'), middle = part('middle'), ring = part('ring'), little = part('pinky');
  assert(thumb.length && index.length && middle.length && ring.length && little.length, `${label}: ${s} hand skin found`);
  assert.equal(handCrossings(thumb, index), 0, `${label}: ${s} thumb outside index`);
  assert.equal(handCrossings(index, middle), 0, `${label}: ${s} index outside middle finger`);
  assert.equal(handCrossings(middle, ring), 0, `${label}: ${s} middle finger outside ring finger`);
  assert.equal(handCrossings(ring, little), 0, `${label}: ${s} little finger outside ring finger`);
  return thumb;
}
// T-4560. Measure the hand in its own frame. A moving torso or camera
// must not make a rigid elbow, wrist or set of fingers pass this check.
{
  const r = await rig('bardwell_otis_1835', 1, 'idle'), id = 'relaxed';
  const life = createHumanLife({ id, scene: r.scene }), acts = createHumanActions({ id, scene: r.scene });
  const opts = { state: 'standing', root: r.root };
  acts.hold('rest');
  const hand = r.bone('hand_l'), wrist0 = new THREE.Quaternion();
  const point = name => world(r.bone(name + '_l'));
  const elbows = [], wrists = [], thumbs = [], indices = [], little = [];
  for (let i = 0; i < 90; i++) {
    step(r, life, acts, 0.1, opts);
    if (!i) wrist0.copy(hand.quaternion);
    const palm = point('middle_01').sub(world(hand));
    const angle = f => palm.angleTo(point(f + '_03').sub(point(f + '_02'))) * 180 / Math.PI;
    elbows.push(arm(r, 'l').elbow);
    wrists.push(wrist0.angleTo(hand.quaternion) * 180 / Math.PI);
    thumbs.push(point('thumb_03').distanceTo(point('index_02')));
    indices.push(angle('index')); little.push(angle('pinky'));
  }
  const range = a => Math.max(...a) - Math.min(...a);
  assert(Math.min(...elbows) > 9 && Math.max(...elbows) < 22 && range(elbows) > 1, 'elbow rests softly and settles');
  assert(range(wrists) > 2 && range(wrists) < 15, 'wrist rolls independently of the forearm');
  assert(range(thumbs) > .0005 && range(indices) > 4 && range(little) > 3, 'each digit yields with the wrist');
  assert(indices.every((v, i) => v > 25 && little[i] > v + 3 && little[i] < 55), 'index leads the loose curl');
  const before = point('pinky_03');
  step(r, life, acts, 0, opts);
  assert(before.distanceTo(point('pinky_03')) < 1e-8, 'pausing freezes the relaxed hand');
  console.log('idle: elbow, wrist, thumb and staggered finger curl settle on the action clock: PASS');
}

// T-4379. A rear clasp used to push John's little knuckle 6 mm
// out of the hand. Check the posed skin beside its middle joint, away
// from the web where the two fingers naturally meet.
for (const lod of [0, 1, 2]) {
  const r = await rig('glessner_john_j_1904', lod, 'idle'), id = 'hands';
  const life = createHumanLife({ id, scene: r.scene }), acts = createHumanActions({ id, scene: r.scene });
  let skin;
  r.scene.traverse(o => { if (o.isSkinnedMesh && o.material?.name === 'skin') skin = o; });
  const roots = ['l', 'r'].map(s => r.bone(`pinky_01_${s}`).position.clone());
  const along = r.bone('middle_01_r').position.clone();
  const across = roots[1].clone().sub(r.bone('index_01_r').position);
  const palm = along.cross(across).normalize();
  for (const pose of ['rest', 'behind']) {
    acts.hold(pose);
    for (let i = 0; i < 10; i++) step(r, life, acts, 0.1, { state: 'standing', root: r.root });
    for (const [i, s] of ['l', 'r'].entries()) {
      const label = `John ${pose} LOD${lod} ${s}`;
      checkFingers(skin, s, label);
      const points = f => new Set(handTriangles(skin, n => n.startsWith(f + '_') && n.endsWith('_' + s)).flat());
      const joint = world(r.bone(`pinky_02_${s}`)), ring = points('ring');
      let gap = Infinity;
      for (const p of points('pinky')) if (p.distanceTo(joint) < 0.012) {
        for (const q of ring) gap = Math.min(gap, p.distanceTo(q));
      }
      assert(gap < 0.003, `${label}: little finger beside ring finger (${(gap * 1000).toFixed(1)} mm)`);
      assert(r.bone(`pinky_01_${s}`).position.distanceTo(roots[i]) < 0.003, `${label}: little knuckle stays on hand`);
    }
  }
  // At a rear three-quarter view (161 degrees) the right little
  // finger hooked outward as the wrist rounded the hip. In the hand's
  // frame, the skin over its first segment should already be turning
  // into the palm, clear of the plane through the extended knuckles.
  if (lod === 0) {
    const gait = standInGait(), hand = r.bone('hand_r');
    acts.hold(null);
    for (let i = 1; i <= 36; i++) {
      gait.step(1 / 120);
      step(r, life, acts, 1 / 120, { state: 'walking', root: r.root, gait: gait.g });
      if (i !== 16 && i !== 36) continue;
      const label = `John releasing rear clasp at frame ${i}`;
      checkFingers(skin, 'r', label);
      const outer = handTriangles(skin, n => n === 'pinky_01_r');
      const edge = Math.min(...[...new Set(outer.flat())].map(p => hand.worldToLocal(p).dot(palm)));
      assert(outer.length && edge > 0, `${label}: little finger turns into palm (${(edge * 1000).toFixed(1)} mm)`);
    }
  }
}
// The smallest hands have thicker fingers relative to their length,
// and the coarsest skin can fold across a gap that clears up close.
for (const asset of ['bardwell_otis_1835', 'child_toddler_1812']) for (const lod of [0, 1, 2, 3]) {
  const r = await rig(asset, lod, 'walk'), id = 'hands', label = `${asset} swinging hand LOD${lod}`;
  const life = createHumanLife({ id, scene: r.scene }), acts = createHumanActions({ id, scene: r.scene, greeting: 'nod' });
  const gait = { weight: 1, phase: 0.6, speed: 1.25, cadence: 1.8, stride: 1.38, pelvisYaw: 0, pelvisRoll: 0, bob: 0 };
  for (let i = 0; i < 9; i++) step(r, life, acts, 1 / 30, { state: 'walking', root: r.root, gait });
  let skin;
  r.scene.traverse(o => { if (o.isSkinnedMesh && o.material?.name === 'skin') skin = o; });
  assert(skin, label);
  for (const s of ['l', 'r']) {
    const thumb = checkFingers(skin, s, label), palm = handTriangles(skin, n => n === `hand_${s}`);
    assert(palm.length && !handCrossings(thumb, palm), label);
  }
}
for (const asset of ['glessner_frances_m_1904', 'child_toddler_1812']) for (const lod of [0, 1, 2, 3]) {
  const r = await rig(asset, lod, 'idle'), id = 'hands';
  const life = createHumanLife({ id, scene: r.scene }), acts = createHumanActions({ id, scene: r.scene, skirt: true, greeting: 'nod' });
  const label = `${asset} clasp LOD${lod}`;
  let skin;
  r.scene.traverse(o => { if (o.isSkinnedMesh && o.material?.name === 'skin') skin = o; });
  assert(skin, `${label}: skin mesh found`);
  for (let i = 0; i < 120; i++) step(r, life, acts, 1 / 120, { state: 'standing', root: r.root });
  checkClasp(r, skin, label);
}
// Check both extremes at the simplified knuckles. Extra curl can put
// a short hand through the other palm or open a gap on a long hand.
for (const [asset, skirt] of [['woman_country_1812', true], ['bardwell_otis_1835', false]]) {
  const r = await rig(asset, 2, 'idle'), id = 'hands', label = `${asset} rear clasp LOD2`;
  const life = createHumanLife({ id, scene: r.scene }), acts = createHumanActions({ id, scene: r.scene, skirt });
  let skin;
  r.scene.traverse(o => { if (o.isSkinnedMesh && o.material?.name === 'skin') skin = o; });
  assert(skin, label);
  acts.hold('behind');
  for (let i = 0; i < 120; i++) step(r, life, acts, 1 / 120, { state: 'standing', root: r.root });
  checkHandContact(skin, label);
  for (const side of ['l', 'r']) checkFingers(skin, side, label);
}
function checkHandContact(skin, label) {
  const hand = s => handTriangles(skin, n => /^(hand|index|middle|ring|pinky|thumb)_/.test(n) && n.endsWith('_' + s));
  const lHand = hand('l'), rHand = hand('r');
  assert.equal(handCrossings(lHand, rHand), 0, `${label}: the two hands stay outside each other`);
  const left = new Set(lHand.flat()), right = new Set(rHand.flat());
  let gap = Infinity;
  for (const a of left) for (const b of right) gap = Math.min(gap, a.distanceTo(b));
  assert(gap < 0.012, `${label}: hands still meet (${(gap * 1000).toFixed(1)} mm)`);
  return gap;
}
function checkClasp(r, skin, label) {
  const gap = checkHandContact(skin, label);
  for (const s of ['l', 'r']) {
    const thumb = checkFingers(skin, s, label), palmSkin = handTriangles(skin, n => n === `hand_${s}`);
    assert(palmSkin.length, `${label}: ${s} palm skin found`);
    assert.equal(handCrossings(thumb, palmSkin), 0, `${label}: ${s} thumb outside palm`);
    const P = n => world(r.bone(`${n}_${s}`));
    const palm = P('middle_01').sub(P('hand'));
    const bend = palm.angleTo(P('hand').sub(P('lowerarm'))) * 180 / Math.PI;
    const curl = palm.angleTo(P('middle_03').sub(P('middle_02'))) * 180 / Math.PI;
    assert(bend < 35, `${label}: ${s} wrist follows forearm (${bend.toFixed(1)} deg)`);
    assert(curl > 40 && curl < 70, `${label}: ${s} fingers rest in a loose curl (${curl.toFixed(1)} deg)`);
  }
  console.log(`${label}: hands ${(gap * 1000).toFixed(1)} mm apart, fingers curled and clear: PASS`);
}

// T-4393. A greeting used to drop the active pose for one frame on
// each end, jumping from the small of the back or a conversational beat.
for (const [asset, pose] of [['glessner_john_j_1904', 'behind'], ['bardwell_otis_1835', 'talk'], ['glessner_john_j_1904', 'hips']]) {
  const r = await rig(asset, 0, 'idle'), id = 'hands';
  const life = createHumanLife({ id, scene: r.scene }), acts = createHumanActions({ id, scene: r.scene });
  const opts = { state: 'standing', root: r.root }, label = `${asset} greeting from ${pose}`;
  const wrist = r.bone('hand_r'), finger = r.bone('middle_03_r');
  let skin;
  r.scene.traverse(o => { if (o.isSkinnedMesh && o.material?.name === 'skin') skin = o; });
  acts.hold(pose === 'talk' ? 'rest' : pose);
  acts.setTalk(pose === 'talk');
  for (let i = 0; i < 20; i++) step(r, life, acts, 0.1, opts);
  const rightSkin = () => handTriangles(skin, n => /^(hand|index|middle|ring|pinky|thumb)_.*r$/.test(n));
  if (pose === 'hips') {
    const waist = handTriangles(skin, n => /^(pelvis|spine|thigh)/.test(n));
    assert(waist.length && !handCrossings(rightSkin(), waist), `${label}: fingers stay outside waist`);
  }
  const start = world(wrist), leftWrist = r.bone('hand_l');
  let left = world(leftWrist), hand = start, tip = world(finger), turn = wrist.getWorldQuaternion(new THREE.Quaternion());
  acts.greet();
  for (let i = 1; i <= 216; i++) {
    step(r, life, acts, 1 / 120, opts);
    const next = world(wrist), end = world(finger), q = wrist.getWorldQuaternion(new THREE.Quaternion());
    assert(next.distanceTo(hand) < 0.045 && end.distanceTo(tip) < 0.065, `${label}: continuous reach at frame ${i}`);
    assert(q.angleTo(turn) < Math.PI / 18, `${label}: palm turns smoothly at frame ${i}`);
    const other = world(leftWrist);
    assert(other.distanceTo(left) < 0.025, `${label}: left hand releases smoothly at frame ${i}`);
    hand = next; tip = end; turn = q; left = other;
    if (i === 96) {
      assert(hand.y > start.y + 0.25, `${label}: hand lifted`);
      const thumb = checkFingers(skin, 'r', label), palm = handTriangles(skin, n => n === 'hand_r');
      assert(palm.length && !handCrossings(thumb, palm), `${label}: thumb clear of palm`);
      const head = handTriangles(skin, n => n === 'head');
      assert(head.length && !handCrossings(rightSkin(), head), `${label}: hand clear of face`);
    }
  }
  if (pose === 'behind') checkClasp(r, skin, label);
  else assert(hand.distanceTo(start) < (pose === 'talk' ? 0.12 : 0.03), `${label}: hand returns`);
}

// T-4379. A loose hanging hand used to fold the thumb web. Reaching
// behind brought the wrists to the same depth and crossed both palms.
for (const [asset, skirt] of [['bardwell_otis_1835', false], ['glessner_frances_m_1904', true], ['child_toddler_1812', false]]) {
  for (const lod of [0, 3]) {
    const r = await rig(asset, lod, 'idle'), id = 'hands';
    const life = createHumanLife({ id, scene: r.scene }), acts = createHumanActions({ id, scene: r.scene, skirt });
    const label = `${asset} reaching behind LOD${lod}`, opts = { state: 'standing', root: r.root };
    let skin;
    r.scene.traverse(o => { if (o.isSkinnedMesh && o.material?.name === 'skin') skin = o; });
    assert(skin, label);
    for (let i = 0; i < 120; i++) step(r, life, acts, 1 / 120, opts);
    for (const s of ['l', 'r']) {
      const thumb = checkFingers(skin, s, label), palm = handTriangles(skin, n => n === `hand_${s}`);
      assert(palm.length && !handCrossings(thumb, palm), `${label}: ${s} resting thumb clear of palm`);
    }
    acts.setPose('behind');
    for (let i = 1; i <= 120; i++) {
      step(r, life, acts, 1 / 120, opts);
      if (i === 54) for (const s of ['l', 'r']) {
        const x = Math.abs(figure(r, world(r.bone(`hand_${s}`))).x);
        const hip = Math.abs(figure(r, world(r.bone(`thigh_${s}`))).x);
        assert(x > 2 * hip, `${label}: ${s} wrist arcs outside the hip`);
      }
    }
    checkClasp(r, skin, label);
    // Leaving the clasp once jumped a hand from behind the body to
    // the walking swing on the very first frame. Check the whole release.
    const gait = standInGait();
    const wrists = () => ['l', 'r'].map(s => world(r.bone(`hand_${s}`)));
    let previous = wrists();
    for (let i = 0; i < 90; i++) {
      gait.step(1 / 120);
      step(r, life, acts, 1 / 120, { state: 'walking', root: r.root, gait: gait.g });
      const next = wrists();
      assert(next.every((w, j) => w.distanceTo(previous[j]) < 0.035), `${label}: no skipped reach on frame ${i}`);
      previous = next;
    }
    assert.equal(acts.pose, 'rest', `${label}: both arms handed back to the swing`);
  }
}

// T-3481: a woman carrying a market basket by the hand. The dress names the hold in the GLB's
// extras; that arm is held there walking and standing (no swing, no pose), the fingers round the
// handle, the basket clear of her skirt and off the ground, and the other arm still swings.
{
  const asset = 'nelson_christine_1904_errand';
  const bytes = await fs.readFile(new URL(`assets/humans/web/${asset}.lod0.glb`, here));
  const n = bytes.readUInt32LE(12), extras = JSON.parse(bytes.subarray(20, 20 + n)).scenes[0].extras.chicago4d_human;
  const carry = JSON.parse(extras.wardrobe_assembly_json).carry;
  assert(carry && carry.side === 'l', `${asset}: the dress names the carrying hand`);
  for (const state of ['walking', 'standing']) {
    const r = await rig(asset, 0, state === 'walking' ? 'walk' : 'idle');
    const life = createHumanLife({ id: 'carry', scene: r.scene }), acts = createHumanActions({ id: 'carry', scene: r.scene, greeting: 'nod', skirt: true, carry });
    assert(acts && acts.snapshot().carrying === 'l', `${asset}: carries in the left hand`);
    const basket = [], skirt = [];
    r.scene.traverse(o => { if (o.isSkinnedMesh && /^accessory__/.test(o.material?.name ?? '')) basket.push(o); if (o.isSkinnedMesh && /^garment_lower/.test(o.material?.name ?? '')) skirt.push(o); });
    assert(basket.length >= 1 && skirt.length === 1, `${asset}: the basket and the skirt are found`);
    const verts = (ms) => { const out = []; for (const m of ms) { const pos = m.geometry.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < pos.count; i++) { m.getVertexPosition(i, v); out.push(figure(r, v.clone().applyMatrix4(m.matrixWorld))); } } return out; };
    let worstHold = 0, worstGap = Infinity, lowest = Infinity, grip = 0, rMin = 9, rMax = -9;
    for (let i = 0; i < 150; i++) {
      step(r, life, acts, 1 / 30, { state, root: r.root, basket: acts.basket });
      if (i < 45 || i % 15) continue;
      if (state === 'standing') assert(acts.basket && figure(r, world(r.bone('hand_r'))).x < -.24, 'free hand beside the skirt');
      const want = figure(r, world(r.bone('upperarm_l'))).add(new THREE.Vector3(...carry.wrist_from_shoulder));
      worstHold = Math.max(worstHold, figure(r, world(r.bone('hand_l'))).distanceTo(want));
      const b = verts(basket), sk = verts(skirt);
      lowest = Math.min(lowest, ...b.map(p => p.y));
      // Each basket point at the skirt's height is outside (further left than) the skirt there.
      for (const p of b) {
        let edge = -Infinity;
        for (const q of sk) if (Math.abs(q.y - p.y) < 0.03 && Math.abs(q.z - p.z) < 0.05 && q.x > 0) edge = Math.max(edge, q.x);
        if (edge > -Infinity) worstGap = Math.min(worstGap, p.x - edge);
      }
      // The fingers are round the handle: the middle finger's middle joint is at the basket's mesh.
      const knuckle = figure(r, world(r.bone('middle_02_l')));
      grip = Math.max(grip, Math.min(...b.map(p => p.distanceTo(knuckle))));
      const hz = figure(r, world(r.bone('hand_r'))).z; rMin = Math.min(rMin, hz); rMax = Math.max(rMax, hz);
    }
    assert(worstHold < 0.03, `${state}: the left wrist is held at the carry (${(worstHold * 100).toFixed(1)} cm off)`);
    assert(worstGap > 0.005, `${state}: the basket is clear of the skirt (${Number.isFinite(worstGap) ? (worstGap * 100).toFixed(1) + ' cm' : 'never level with it'})`);
    assert(lowest > 0.25, `${state}: the basket is off the ground (lowest ${lowest.toFixed(3)} m)`);
    assert(grip < 0.035, `${state}: the fingers are round the handle (${(grip * 100).toFixed(1)} cm)`);
    if (state === 'walking') assert(rMax - rMin > 0.1, `walking: the free right arm still swings (${(rMax - rMin).toFixed(3)} m)`);
    console.log(`${asset} ${state}: wrist ${(worstHold * 100).toFixed(1)} cm from the hold, basket ${(worstGap * 100).toFixed(1)} cm clear of the skirt, lowest ${lowest.toFixed(2)} m, grip ${(grip * 100).toFixed(1)} cm: PASS`);
  }
}

// T-3814: a fire-night figure handed something to carry after it is made (setCarry): the bundle's
// arm is held up at the shoulder where the hold says, and put down, it goes back to the dress's
// own (here none: both arms swing again).
{
  const r = await rig('private_first_infantry_1812', 0, 'walk');
  const life = createHumanLife({ id: 'shoulder', scene: r.scene }), acts = createHumanActions({ id: 'shoulder', scene: r.scene });
  assert(acts.carrying === null, 'carries nothing of its own');
  const spec = { side: 'r', wrist_from_shoulder: [0.06, 0.1, 0.16], elbow_pole: [-0.55, -0.75, 0.35], fingers: [0.15, 0.45, -0.88], palm: [0.25, -0.2, -0.95], curl: 0.85 };
  for (let i = 0; i < 20; i++) step(r, life, acts, 1 / 30, { state: 'walking', root: r.root });
  acts.setCarry(spec);
  assert(acts.carrying === 'r', 'set to carry on the right');
  let worst = 0;
  for (let i = 0; i < 90; i++) {
    step(r, life, acts, 1 / 30, { state: 'walking', root: r.root });
    if (i < 45 || i % 15) continue;
    const want = figure(r, world(r.bone('upperarm_r'))).add(new THREE.Vector3(...spec.wrist_from_shoulder));
    worst = Math.max(worst, figure(r, world(r.bone('hand_r'))).distanceTo(want));
  }
  assert(worst < 0.05, `the right wrist is held up at the shoulder (${(worst * 100).toFixed(1)} cm off)`);
  acts.setCarry(null);
  assert(acts.carrying === null, 'put down, nothing carried');
  console.log(`setCarry: wrist ${(worst * 100).toFixed(1)} cm from the shoulder hold, let go after: PASS`);
}

// T-3490: a duty's hold and talking hand, on the 1812 private. Held at rest, his hands never
// move to the hips or behind however long he stands (a man in a rank); talking, one forearm
// comes up before him, the hand ahead of the body above the waist, and moves; quiet, it goes
// back down to his side.
{
  const r = await rig('private_first_infantry_1812', 0, 'idle');
  const life = createHumanLife({ id: 'talk', scene: r.scene }), acts = createHumanActions({ id: 'talk', scene: r.scene });
  const opts = { state: 'standing', root: r.root };
  acts.hold('rest');
  for (let i = 0; i < 30 * 70; i++) { step(r, life, acts, 1 / 30, opts); assert.equal(acts.pose, 'rest', 'a held pose holds'); }
  const pelvisY = figure(r, world(r.bone('pelvis'))).y;
  const quiet = { l: figure(r, world(r.bone('hand_l'))), r: figure(r, world(r.bone('hand_r'))) };
  acts.setTalk(true);
  const seen = [];
  for (let i = 0; i < 90; i++) { step(r, life, acts, 1 / 30, opts); if (i >= 45) seen.push({ l: figure(r, world(r.bone('hand_l'))), r: figure(r, world(r.bone('hand_r'))) }); }
  const up = ['l', 'r'].find(s => seen.every(p => p[s].z > quiet[s].z + 0.12));
  assert(up, `a talking hand comes up before him (front z ${seen.at(-1).l.z.toFixed(3)} / ${seen.at(-1).r.z.toFixed(3)})`);
  const h = seen.at(-1)[up];
  assert(h.y > pelvisY + 0.05 && h.z > 0.15, `the talking ${up} hand is ahead of the body above the waist (${h.toArray().map(x => x.toFixed(3))})`);
  const travel = Math.max(...seen.map(p => p[up].distanceTo(seen[0][up])));
  assert(travel > 0.015, `the talking hand moves with the talk (${travel.toFixed(3)} m)`);
  acts.setTalk(false);
  for (let i = 0; i < 75; i++) step(r, life, acts, 1 / 30, opts);
  assert(figure(r, world(r.bone(`hand_${up}`))).distanceTo(quiet[up]) < 0.05, 'quiet, the hand goes back to his side');
  acts.hold(null);
  assert.equal(acts.held, null, 'a hold is let go');
  console.log(`private_first_infantry_1812 LOD0: rank hold for 70 s; talking ${up} hand up ${(h.z - quiet[up].z).toFixed(2)} m before him, moving ${travel.toFixed(3)} m: PASS`);
}

// T-3553: kneeling, the body is lower than the landmarks the hands are placed from. Before,
// a soldier kneeling with his hands on his hips held them up where his hips had been, above
// his head, like a man surrendering; the hands now come down with the body, leave their
// standing poses, and a talking hand comes up before him from where he kneels.
{
  const { POSTURES } = await import(data((await js('human-life.js')).replace("from './driver-life.js'", `from '${driverLife}'`)));
  const r = await rig('private_first_infantry_1812', 0, 'idle');
  const life = createHumanLife({ id: 'kneel', scene: r.scene }), acts = createHumanActions({ id: 'kneel', scene: r.scene });
  const posture = { kind: 'kneel', w: 1 }, stand = { state: 'standing', root: r.root };
  acts.hold('hips');
  for (let i = 0; i < 60; i++) step(r, life, acts, 1 / 30, stand);
  const kneelStep = () => { r.mixer.update(1 / 30); life.apply(1 / 30, { ...stand, posture }); acts.apply(1 / 30, { ...stand, sink: life.sink, posed: 1 }); r.root.updateMatrixWorld(true); };
  for (let i = 0; i < 60; i++) kneelStep();
  assert(POSTURES.kneel && life.sink > 0.3, `kneeling brings the pelvis down (${life.sink.toFixed(2)} m)`);
  const shoulder = (s) => figure(r, world(r.bone(`upperarm_${s}`))).y, hand = (s) => figure(r, world(r.bone(`hand_${s}`))).y;
  for (const s of ['l', 'r']) assert(hand(s) < shoulder(s) - 0.15, `kneeling, the ${s} hand hangs below the shoulder (hand ${hand(s).toFixed(2)}, shoulder ${shoulder(s).toFixed(2)})`);
  acts.setTalk(true);
  for (let i = 0; i < 60; i++) kneelStep();
  const talking = Math.max(hand('l'), hand('r')), pelvis = figure(r, world(r.bone('pelvis'))).y;
  assert(talking < Math.min(shoulder('l'), shoulder('r')) && talking > pelvis - 0.05, `kneeling, the talking hand is before him between waist and shoulder (${talking.toFixed(2)})`);
  acts.setTalk(false); acts.hold(null);
  console.log(`private_first_infantry_1812 LOD0: kneeling ${life.sink.toFixed(2)} m down, the hands hang below the shoulders and talk from there: PASS`);
}

// Walking: the arms swing opposite the legs, as far as the stride.
{
  const r = await rig('bardwell_otis_1835', 1, 'walk');
  const life = createHumanLife({ id: 'w', scene: r.scene }), acts = createHumanActions({ id: 'w', scene: r.scene });
  const opts = { state: 'walking', root: r.root };
  let corr = 0, n = 0, minZ = 9, maxZ = -9;
  for (let i = 0; i < 240; i++) {
    step(r, life, acts, 1 / 30, opts);
    if (i < 60) continue;
    const hz = figure(r, world(r.bone('hand_l'))).z, fz = figure(r, world(r.bone('foot_l'))).z - figure(r, world(r.bone('foot_r'))).z;
    corr += hz * fz; n++; minZ = Math.min(minZ, hz); maxZ = Math.max(maxZ, hz);
  }
  assert(corr / n < 0, 'walking: the left hand comes forward as the left foot goes back');
  assert(maxZ - minZ > 0.12 && maxZ - minZ < 0.45, `walking: the hand swings ${(maxZ - minZ).toFixed(3)} m`);
  console.log(`walking: left hand swings ${((maxZ - minZ) * 100).toFixed(1)} cm, opposite the left foot: PASS`);
}

// The gait layer's walk (human-gait.js passes `gait`): a stand-in gait stepped over cycles,
// phase 0 the LEFT heel strike and 0.5 the RIGHT. The left leg is forward at 0 and back at
// 0.5; the left arm must come forward as it goes back (at about 0.55, just after the right
// heel strike), swing some 20-30 deg at the shoulder, bend its elbow more at the front than
// at the back, and swing less in a skirt, clear of the skirt's bell.
const { ARM_SWING } = await import(data((await js('human-actions.js')).replace("from './driver-life.js'", `from '${driverLife}'`)));
function standInGait({ speed = 1.25, cadence = 1.8, weight = 1 } = {}) {
  let t = 0;
  const g = { phase: 0, weight, speed, stride: 2 * speed / cadence, cadence, pelvisYaw: 0, pelvisRoll: 0, bob: 0 };
  return { g, step(dt) { t += dt; g.phase = (t * cadence / 2) % 1; } };
}
/** One arm in the figure's frame: the shoulder's flexion (+ forward) and the elbow's bend, degrees; the wrist. */
function arm(r, s) {
  const S = figure(r, world(r.bone(`upperarm_${s}`))), E = figure(r, world(r.bone(`lowerarm_${s}`))), W = figure(r, world(r.bone(`hand_${s}`)));
  const u = E.clone().sub(S), f = W.clone().sub(E);
  return { flex: Math.atan2(u.z, -u.y) * 180 / Math.PI, elbow: u.angleTo(f) * 180 / Math.PI, wrist: W };
}
async function gaitWalk(asset, { skirt = false, speed = 1.25, clip = 'walk', weight = 1 } = {}) {
  const r = await rig(asset, 1, clip);
  const life = createHumanLife({ id: 'g', scene: r.scene }), acts = createHumanActions({ id: 'g', scene: r.scene, skirt, greeting: skirt ? 'nod' : 'brow' });
  const gait = standInGait({ speed, weight });
  const opts = { state: 'walking', root: r.root, gait: gait.g };
  const rows = [];
  for (let i = 0; i < 240; i++) {
    gait.step(1 / 60); step(r, life, acts, 1 / 60, opts);
    if (i >= 120) rows.push({ phase: gait.g.phase, l: arm(r, 'l'), r: arm(r, 'r') });
  }
  return { r, life, acts, gait, opts, rows };
}
const corr = (a, b) => { const n = a.length, ma = a.reduce((x, y) => x + y) / n, mb = b.reduce((x, y) => x + y) / n; let sab = 0, sa = 0, sb = 0; a.forEach((x, k) => { sab += (x - ma) * (b[k] - mb); sa += (x - ma) ** 2; sb += (b[k] - mb) ** 2; }); return sab / Math.sqrt(sa * sb); };
const excursion = (rows, s) => { const v = rows.map(x => x[s].flex); return Math.max(...v) - Math.min(...v); };
{
  const { rows } = await gaitWalk('bardwell_otis_1835');
  const legL = rows.map(x => Math.cos(2 * Math.PI * x.phase)); // +1 with the left leg forward
  for (const s of ['l', 'r']) {
    const flex = rows.map(x => x[s].flex), sign = s === 'l' ? 1 : -1;
    const c = corr(flex, legL);
    assert(sign * c < -0.9, `gait: the ${s} arm swings opposite its own leg (r = ${c.toFixed(2)} with the left leg)`);
    const peak = rows[flex.indexOf(Math.max(...flex))].phase, want = s === 'l' ? 0.5 : 0;
    const after = ((peak - want + 1.5) % 1) - 0.5;
    assert(after > 0.01 && after < 0.1, `gait: the ${s} shoulder's flexion peaks just after the other heel strike (${after.toFixed(3)} of the cycle)`);
    const ex = excursion(rows, s), mean = (Math.max(...flex) + Math.min(...flex)) / 2;
    assert(ex > 20 && ex < 30, `gait: the ${s} shoulder swings ${ex.toFixed(1)} deg`);
    assert(Math.max(...flex) - mean > 8 && Math.max(...flex) - mean < 12.5, `gait: ±${(ex / 2).toFixed(1)} deg about ${mean.toFixed(1)}`);
    // Mostly behind the body, as measured (Horst 2019: about 19 deg back to 6 forward of the vertical).
    assert(Math.min(...flex) < -14 && Math.max(...flex) < 9 && mean < -3, `gait: the ${s} arm swings mostly behind the body (${Math.min(...flex).toFixed(1)}..${Math.max(...flex).toFixed(1)} deg)`);
    const front = rows[flex.indexOf(Math.max(...flex))][s], back = rows[flex.indexOf(Math.min(...flex))][s];
    assert(front.elbow > back.elbow + 10 && front.elbow > 26 && front.elbow < 48 && back.elbow > 8 && back.elbow < 22,
      `gait: the ${s} elbow bends more at the front (${back.elbow.toFixed(1)} → ${front.elbow.toFixed(1)} deg)`);
    // The hand goes further forward than back of where it hangs, and a little inward in front.
    const hz = rows.map(x => x[s].wrist.z), hx = rows.map(x => Math.abs(x[s].wrist.x));
    const zMid = (Math.max(...hz) + Math.min(...hz)) / 2;
    assert(front.wrist.z - zMid > 0.12 && front.wrist.z > 0.12, `gait: the ${s} hand comes forward (${front.wrist.z.toFixed(3)} m)`);
    assert(Math.abs(front.wrist.x) < Math.abs(back.wrist.x), `gait: the ${s} hand comes in in front (${Math.abs(back.wrist.x).toFixed(3)} → ${Math.abs(front.wrist.x).toFixed(3)} m)`);
    console.log(`gait: ${s} shoulder ${Math.min(...flex).toFixed(1)}..${Math.max(...flex).toFixed(1)} deg (${ex.toFixed(1)}), peak ${after.toFixed(3)} after the other heel strike, elbow ${back.elbow.toFixed(1)}→${front.elbow.toFixed(1)} deg, hand ${Math.min(...hz).toFixed(2)}..${Math.max(...hz).toFixed(2)} m: PASS`);
  }
  // Faster, further; slower, less.
  const slow = excursion((await gaitWalk('bardwell_otis_1835', { speed: 0.9 })).rows, 'l'), fast = excursion((await gaitWalk('bardwell_otis_1835', { speed: 1.6 })).rows, 'l');
  assert(slow < excursion(rows, 'l') && fast > excursion(rows, 'l') + 3, `gait: the swing grows with speed (${slow.toFixed(1)} / ${excursion(rows, 'l').toFixed(1)} / ${fast.toFixed(1)} deg)`);
  console.log(`gait: swing ${slow.toFixed(1)} / ${excursion(rows, 'l').toFixed(1)} / ${fast.toFixed(1)} deg at 0.9 / 1.25 / 1.6 m/s: PASS`);
  // Blended by the gait's weight: at half, about half the swing (on a clip whose feet are
  // still, so the feet's own reading adds nothing).
  const full = excursion((await gaitWalk('bardwell_otis_1835', { clip: 'idle' })).rows, 'l');
  const half = excursion((await gaitWalk('bardwell_otis_1835', { clip: 'idle', weight: 0.5 })).rows, 'l');
  assert(half > full * 0.35 && half < full * 0.65, `gait: blended by its weight (${half.toFixed(1)} of ${full.toFixed(1)} deg at 0.5)`);
  console.log(`gait: at weight 0.5 the swing is ${half.toFixed(1)} of ${full.toFixed(1)} deg: PASS`);
}
{
  // T-3496: a walking hand is curled once, loosely (the hanging hand's curl and the walk's
  // used to add up to 0.74 of a fist, a claw), its fingers side by side, its knuckles up,
  // and the thumb laid beside the index rather than stuck out from the hand.
  const { r } = await gaitWalk('bardwell_otis_1835');
  let skin;
  r.scene.traverse(o => { if (o.isSkinnedMesh && o.material?.name === 'skin') skin = o; });
  assert(skin, 'gait: actual hand skin found');
  for (const s of ['l', 'r']) {
    const thumbSkin = checkFingers(skin, s, 'gait'), palmSkin = handTriangles(skin, n => n === `hand_${s}`);
    assert(palmSkin.length && !handCrossings(thumbSkin, palmSkin), 'walking thumb stays out of the palm');
    const P = n => world(r.bone(`${n}_${s}`));
    const along = P('middle_01').sub(P('hand')).normalize();
    const bend = f => along.angleTo(P(`${f}_03`).sub(P(`${f}_02`))) * 180 / Math.PI;
    const ix = bend('index'), px = bend('pinky');
    assert(ix > 25 && ix < 55 && px > ix && px < 65, `gait: the ${s} fingers loosely curled, the little one more (index ${ix.toFixed(0)}, little ${px.toFixed(0)} deg)`);
    // Side by side, not fanned or kinked in at the root (that pinched the skin at the knuckle).
    const base = P('index_01').distanceTo(P('pinky_01')), tips = P('index_03').distanceTo(P('pinky_03'));
    assert(Math.abs(tips - base) < 0.008, `gait: the ${s} fingers bend side by side (${(base * 100).toFixed(1)} cm at the knuckles, ${(tips * 100).toFixed(1)} at the last joints)`);
    const thumb = P('thumb_03').distanceTo(P('index_02'));
    assert(thumb < 0.05, `gait: the ${s} thumb lies beside the index (${(thumb * 100).toFixed(1)} cm from its middle joint)`);
    console.log(`gait: ${s} hand curled ${ix.toFixed(0)}..${px.toFixed(0)} deg, fingers ${(base * 100).toFixed(1)} → ${(tips * 100).toFixed(1)} cm, thumb ${(thumb * 100).toFixed(1)} cm from the index: PASS`);
  }
}
{
  // T-4379. A free hand gathers on the forward swing and loosens coming
  // back. The index leads the little finger around the two reversals.
  const { r, life, acts, opts } = await gaitWalk('bardwell_otis_1835');
  for (const s of ['l', 'r']) {
    const P = n => world(r.bone(`${n}_${s}`));
    const angles = phase => {
      opts.gait.phase = (phase + (s === 'l' ? 0 : 0.5)) % 1;
      step(r, life, acts, 0, opts);
      const palm = P('middle_01').sub(P('hand'));
      return ['index', 'pinky'].map(f => palm.angleTo(P(f + '_03').sub(P(f + '_02'))) * 180 / Math.PI);
    };
    const back = angles(0), forward = angles(0.25), front = angles(0.5), returning = angles(0.75);
    assert(forward.every((angle, i) => angle > returning[i] + 4 && angle < 60 && returning[i] > 25),
      `gait: ${s} fingers flex with the forearm swing`);
    assert(front[1] - front[0] > back[1] - back[0] + 2, `gait: ${s} index leads the little finger`);
  }
  // The closing step crosses 0.3 m/s. It used to snap the arms back to full swing.
  opts.gait.phase = 0;
  const slowing = speed => {
    opts.gait.speedNow = speed;
    step(r, life, acts, 0, opts);
    return arm(r, 'l').wrist;
  };
  assert(slowing(0.301).distanceTo(slowing(0.299)) < 0.002, 'gait: continuous arm swing as the pedestrian slows');
}
{
  // A woman in a full skirt swings about half as far, and her hands stay out of the bell.
  const man = excursion((await gaitWalk('bardwell_otis_1835')).rows, 'l');
  const w = await gaitWalk('williamson_mattie_1904_cook_study', { skirt: true });
  const her = excursion(w.rows, 'l');
  assert(Math.abs(her / man - ARM_SWING.skirt.scale) < 0.12, `gait: a skirt swings less (${her.toFixed(1)} vs ${man.toFixed(1)} deg)`);
  const cloth = [];
  w.r.scene.traverse(o => { if (o.isSkinnedMesh && /^garment_(lower|outer)/.test(o.material?.name ?? '')) cloth.push(o); });
  let worst = Infinity, at = '';
  for (let k = 0; k < 8; k++) {
    for (let i = 0; i < 8; i++) { w.gait.step(1 / 60); step(w.r, w.life, w.acts, 1 / 60, w.opts); }
    const axis = world(w.r.bone('pelvis')), pts = [];
    for (const m of cloth) {
      const pos = m.geometry.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i += 1) { m.getVertexPosition(i, v); pts.push(v.clone().applyMatrix4(m.matrixWorld)); }
    }
    for (const s of ['l', 'r']) for (const pr of ['hand', 'index_03', 'middle_03', 'ring_03', 'pinky_03', 'thumb_03']) {
      const b = w.r.bone(`${pr}_${s}`);
      if (!b) continue;
      const p = world(b);
      let best = null, bd = Infinity;
      for (const q of pts) { const d = q.distanceToSquared(p); if (d < bd) { bd = d; best = q; } }
      if (!best || Math.sqrt(bd) > 0.08) continue;
      const depth = p.clone().sub(best).dot(best.clone().sub(axis).setY(0).normalize());
      if (depth < worst) { worst = depth; at = `${pr}_${s} at phase ${w.gait.g.phase.toFixed(2)}`; }
    }
  }
  assert(worst > -0.012, `gait: ${at} is ${(-worst * 100).toFixed(1)} cm inside the skirt`);
  console.log(`gait: a skirt swings ${her.toFixed(1)} deg (${(her / man * 100).toFixed(0)} % of ${man.toFixed(1)}), hands outside the skirt (closest ${Number.isFinite(worst) ? (worst * 100).toFixed(1) + ' cm' : 'clear'}): PASS`);
}
{
  // Standing with no gait, a null gait or one at weight 0, the arms are the same to the bit.
  const out = [];
  for (const gait of [undefined, null, { phase: 0.37, weight: 0, speed: 1.3, stride: 1.4, cadence: 1.85, pelvisYaw: 0.05, pelvisRoll: 0.03, bob: 0.01 }]) {
    const r = await rig('bardwell_otis_1835', 3, 'idle');
    const life = createHumanLife({ id: 'n', scene: r.scene }), acts = createHumanActions({ id: 'n', scene: r.scene });
    const fwd = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), r.root.rotation.y);
    for (let i = 0; i < 600; i++) {
      const viewer = i > 300 ? world(r.bone('head')).addScaledVector(fwd, 2.5) : null;
      step(r, life, acts, 1 / 30, gait === undefined ? { state: 'standing', root: r.root, viewer } : { state: 'standing', root: r.root, viewer, gait });
    }
    const q = []; r.scene.traverse(o => { if (o.isBone) q.push(...o.quaternion.toArray(), ...o.position.toArray()); });
    out.push(q);
  }
  assert.deepEqual(out[1], out[0], 'standing: a null gait changes nothing');
  assert.deepEqual(out[2], out[0], 'standing: a gait at weight 0 changes nothing');
  console.log('gait: standing with a null gait or one at weight 0 is the same to the bit: PASS');
}

// Deterministic, and a LOD swap keeps the pose.
{
  const runs = [];
  for (const k of [0, 1]) {
    const r = await rig('bardwell_otis_1835', 3, 'idle');
    const life = createHumanLife({ id: 'same', scene: r.scene }), acts = createHumanActions({ id: 'same', scene: r.scene });
    for (let i = 0; i < 900; i++) step(r, life, acts, 1 / 30, { root: r.root });
    runs.push([...world(r.bone('hand_l')).toArray(), acts.snapshot().pose]);
    if (k === 1) {
      const next = await rig('bardwell_otis_1835', 2, 'idle');
      const before = acts.snapshot();
      next.root.remove(next.scene); r.root.add(next.scene); r.root.remove(r.scene);
      assert(acts.bind(next.scene), 'rebinds');
      assert.deepEqual(acts.snapshot(), before, 'the pose carries across a LOD swap');
    }
  }
  assert.deepEqual(runs[0], runs[1], 'same person, same actions');
}
// T-3903: a carrying arm bypasses the hanging hand, so its thumb must be shaped
// with its fingers. The hanging thumb's arc cannot simply be reused: it cuts
// through the basket handle and the curled index. Check the posed skin against
// both surfaces, plus the same grip supplied later by setCarry on either hand.
{
  const asset = 'nelson_christine_1904_errand';
  const bytes = await fs.readFile(new URL(`assets/humans/web/${asset}.lod0.glb`, here));
  const extras = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12))).scenes[0].extras.chicago4d_human;
  const carry = JSON.parse(extras.wardrobe_assembly_json).carry;
  function inspect(r, s, props = []) {
    let skin;
    r.scene.traverse(o => { if (o.isSkinnedMesh && o.material?.name === 'skin') skin = o; });
    assert(skin, 'actual carrying hand skin found');
    const thumb = handTriangles(skin, n => /^thumb_0[123]_[lr]$/.test(n) && n.endsWith(`_${s}`));
    const index = handTriangles(skin, n => /^index_0[123]_[lr]$/.test(n) && n.endsWith(`_${s}`));
    const palm = handTriangles(skin, n => n === `hand_${s}`);
    assert(thumb.length && index.length && palm.length, `${s}: thumb, index and palm skin triangles found`);
    assert.equal(handCrossings(thumb, index), 0, `${s}: the carrying thumb stays outside the index skin`);
    assert.equal(handCrossings(thumb, palm), 0, `${s}: the carrying thumb stays outside the palm skin`);
    if (props.length) {
      checkFingers(skin, s, 'basket');
      const handle = props.flatMap(m => handTriangles(m, () => true));
      assert(handle.length, 'actual carried handle triangles found');
      assert.equal(handCrossings(thumb, handle), 0, `${s}: the carrying thumb stays outside the handle`);
    }
    const palmLength = world(r.bone(`index_01_${s}`)).distanceTo(world(r.bone(`hand_${s}`)));
    const gap = world(r.bone(`thumb_03_${s}`)).distanceTo(world(r.bone(`index_02_${s}`)));
    assert(gap < palmLength * 0.55, `${s}: thumb folds beside the grip (${(gap * 1000).toFixed(1)} mm from index, palm ${(palmLength * 1000).toFixed(1)} mm)`);
  }
  for (const lod of [0, 1, 2, 3]) for (const state of ['standing', 'walking']) {
    const r = await rig(asset, lod, state === 'walking' ? 'walk' : 'idle');
    const life = createHumanLife({ id: 'carry-skin', scene: r.scene });
    const acts = createHumanActions({ id: 'carry-skin', scene: r.scene, greeting: 'nod', skirt: true, carry });
    const props = [];
    let skin, skirt;
    r.scene.traverse(o => {
      if (!o.isSkinnedMesh) return;
      if (/basket/.test(o.name)) props.push(o);
      if (o.material?.name === 'skin') skin = o;
      if (/^garment_lower/.test(o.material?.name)) skirt = o;
    });
    assert(props.length, `${asset} LOD${lod}: actual basket found`);
    for (let frame = 0; frame < 90; frame++) {
      step(r, life, acts, 1 / 30, { state, root: r.root, basket: acts.basket });
      if (frame % 30) continue;
      inspect(r, 'l', props);
      // T-4560. The load follows the live shoulder and the free hand
      // hangs outside the skirt, even where the mesh is coarse.
      const wrist = figure(r, world(r.bone('hand_l')));
      const shoulder = figure(r, world(r.bone('upperarm_l')));
      assert(wrist.sub(shoulder).distanceTo(new THREE.Vector3(...carry.wrist_from_shoulder)) < .001, 'basket follows shoulder');
      if (state === 'standing') {
        const hand = handTriangles(skin, n => /^(hand|(?:thumb|index|middle|ring|pinky)_0[1-3])_r$/.test(n));
        const box = new THREE.Box3().setFromPoints(hand.flat());
        const cloth = handTriangles(skirt, () => true);
        assert(hand.length && cloth.length, 'free hand and skirt surfaces present');
        assert.equal(handCrossings(hand, cloth.filter(t => box.intersectsBox(new THREE.Box3().setFromPoints(t)))), 0,
          'resting fingers outside the skirt');
      }
    }
  }
  for (const lod of [0, 3]) for (const s of ['l', 'r']) {
    const r = await rig('private_first_infantry_1812', lod, 'walk'), sx = s === 'l' ? 1 : -1;
    const life = createHumanLife({ id: 'late-carry-skin', scene: r.scene }), acts = createHumanActions({ id: 'late-carry-skin', scene: r.scene });
    acts.setCarry({ side: s, wrist_from_shoulder: [sx * 0.06, 0.1, 0.16], elbow_pole: [sx * 0.55, -0.75, 0.35],
      fingers: [sx * 0.15, 0.45, -0.88], palm: [sx * 0.25, -0.2, -0.95], curl: 0.85 });
    for (let frame = 0; frame < 90; frame++) {
      step(r, life, acts, 1 / 30, { state: 'walking', root: r.root });
      if (frame % 30 === 0) inspect(r, s);
    }
    acts.setCarry(null);
    assert.equal(acts.carrying, null, 'late carry can still be released');
  }
  console.log('carrying thumbs: basket at four LODs walking/standing, late carry on both sides, no thumb/index/palm/handle crossings: PASS');
}
// The owner, 2026-12-24: runners "hold their fingers out straight ... when people run they put their
// hands in a gentle fist". A runner's fingers close on the palm, the thumb over them; a walker's
// hand stays loosely open as before, and the hand closes as the run comes in.
{
  const hand = async (run, speed) => {
    const r = await rig('bardwell_otis_1835', 1, 'walk');
    const life = createHumanLife({ id: 'fist', scene: r.scene }), acts = createHumanActions({ id: 'fist', scene: r.scene });
    const gait = standInGait({ speed, cadence: run ? 2.8 : 1.8 });
    Object.assign(gait.g, { run, speedNow: speed });
    const rows = [];
    for (let i = 0; i < 240; i++) {
      gait.step(1 / 60); step(r, life, acts, 1 / 60, { state: 'walking', root: r.root, gait: gait.g });
      if (i < 120) continue;
      for (const s of ['l', 'r']) {
        const at = name => world(r.bone(`${name}_${s}`));
        const palm = at('middle_01').sub(world(r.bone(`hand_${s}`)));
        const bend = f => palm.angleTo(at(`${f}_03`).sub(at(`${f}_02`))) * 180 / Math.PI;
        rows.push({ bends: ['index', 'middle', 'ring', 'pinky'].map(bend), reach: at('middle_03').distanceTo(world(r.bone(`hand_${s}`))) / palm.length(),
          thumb: at('thumb_03').distanceTo(at('index_02')) / palm.length() });
      }
    }
    const all = rows.flatMap(x => x.bends);
    return { least: Math.min(...all), most: Math.max(...all), reach: Math.max(...rows.map(x => x.reach)), thumb: Math.max(...rows.map(x => x.thumb)) };
  };
  const walk = await hand(0, 1.25), jog = await hand(0.5, 2.0), run = await hand(1, 3.5);
  assert(run.least > 95, `run: every finger's last joint is turned back toward the palm through the whole stride (least ${run.least.toFixed(0)} deg)`);
  assert(run.reach < 1.25, `run: the fingertips stay in by the palm (${run.reach.toFixed(2)} palm lengths from the wrist)`);
  assert(run.thumb < 0.75, `run: the thumb lies on the fingers (${run.thumb.toFixed(2)} palm lengths from the index)`);
  assert(walk.most < 90 && walk.reach > run.reach + 0.2, `walk: the hand stays loosely open (${walk.most.toFixed(0)} deg, reach ${walk.reach.toFixed(2)})`);
  assert(jog.least > walk.least + 10 && jog.least < run.least - 10, `the hand closes as the run comes in (${walk.least.toFixed(0)} < ${jog.least.toFixed(0)} < ${run.least.toFixed(0)} deg)`);
  console.log(`running hands: fingers ${run.least.toFixed(0)}-${run.most.toFixed(0)} deg closed in a run (walk ${walk.least.toFixed(0)}-${walk.most.toFixed(0)}), tips ${run.reach.toFixed(2)} palm lengths out (walk ${walk.reach.toFixed(2)}), thumb on the fingers: PASS`);
}
console.log('human actions: PASS');
