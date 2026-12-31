// SPDX-License-Identifier: GPL-3.0-or-later
// T-4544. Run through the actual skin bindings with a walking clip, a turn,
// a stop, a lap change, and a discontinuous jump in world coordinates.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';
import { garmentCut } from '../renderers/web/js/human-garment-cuts.js';

const root = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', root);
const hooks = registerHooks({ resolve(id, context, next) {
  if (id === 'three') return { url: new URL('three.module.js', vendor).href, shortCircuit: true };
  if (id.startsWith('three/addons/')) return { url: new URL(id.slice(6), vendor).href, shortCircuit: true };
  return next(id, context);
} });
const THREE = await import('three');
const { HumanActor } = await import('../renderers/web/js/humans.js');
const { createHumanGarments } = await import('../renderers/web/js/human-garments.js');
const { createHumanSkirt } = await import('../renderers/web/js/human-skirt.js');
const { kit } = await import('../renderers/web/js/human-drape.js');
const { frameOf } = await import('../renderers/web/js/human-frockcoat.js');
hooks.deregister();

// T-4545. Probe the actual skinned triangles with and without the solver at
// exactly the same pose. The sleeve can be on the far side of the waistcoat
// when the arm drops, so use just the shirt torso as the inside surface.
// The folded-back rims of aprons have reversed normals. Use an outward ray
// from the pelvis axis carried by each vertex's own bone transform instead.
function checkLayers(source) {
  const meshes = [...source.keys()];
  const over = meshes.find(m => garmentCut(m).zone === 'vest' || garmentCut(m).kind === 'apron');
  if (!over) return;
  const fitted = garmentCut(over).zone === 'vest';
  const under = meshes.find(m => fitted ? ['braces', 'shirt'].includes(garmentCut(m).zone) : garmentCut(m).kind === 'skirt');
  const { O, U, L, scale } = frameOf(under.skeleton);
  const p = new THREE.Vector3(), q = new THREE.Vector3(), dir = new THREE.Vector3();
  const skin = (mesh, i, v) => mesh.applyBoneTransform(i, v).applyMatrix4(mesh.matrixWorld);
  const pattern = m => source.get(m)[0].attributes.position;
  const live = m => m.geometry.attributes.position;
  const tris = under.geometry.index.array, subset = [];
  for (let i = 0; i < tris.length; i += 3) {
    if (fitted && tris.subarray(i, i + 3).some(j =>
      Math.abs(p.fromBufferAttribute(pattern(under), j).applyMatrix4(under.bindMatrix).sub(O).dot(L)) > .26 * scale)) continue;
    subset.push(tris[i], tris[i + 1], tris[i + 2]);
  }
  function surface(position) {
    const xyz = new Float64Array(position.count * 3);
    for (let i = 0; i < position.count; i++)
      skin(under, i, p.fromBufferAttribute(position, i)).toArray(xyz, i * 3);
    return kit.triangleGrid(xyz, subset, .03);
  }
  function gap(cast, point) {
    const { x, y, z } = point;
    const inside = cast(x, y, z, -dir.x, -dir.y, -dir.z, .05);
    const outside = cast(x, y, z, dir.x, dir.y, dir.z, .012);
    return inside < outside ? inside : -outside;
  }
  const before = surface(pattern(under)), after = surface(live(under));
  const inv = over.bindMatrix.clone().invert();
  let close = 0, worst = 0, loss = 0;
  for (let i = 0; i < pattern(over).count; i++) {
    q.fromBufferAttribute(pattern(over), i);
    p.copy(q).applyMatrix4(over.bindMatrix);
    dir.copy(p).sub(O).addScaledVector(U, -dir.dot(U)).normalize().add(p).applyMatrix4(inv);
    skin(over, i, dir).sub(skin(over, i, q)).normalize();
    const from = gap(before, q), to = gap(after, skin(over, i, p.fromBufferAttribute(live(over), i)));
    if (from > .0001 && from < .012 && Number.isFinite(to)) {
      close++;
      worst = Math.min(worst, to);
      loss = Math.max(loss, from - to);
    }
  }
  assert(close > 20, over.name + ' sampled close contacts');
  assert(worst > -.0005, over.name + ' layer reversed by ' + -worst);
  if (fitted) assert(loss < .002, over.name + ' shirt lost ' + loss + ' m of clearance');
}

// T-4553. Seek the real walk without advancing solver time. This isolates
// knee compression from inertia. The legs alternate through deep flexion
// and near extension, with the avatar turned and far from the world origin.
function checkKnees(actor, source, mixer, walk) {
  const mesh = [...source.keys()].find(m => garmentCut(m).zone === 'leg');
  if (!mesh) return;
  const { O, L, U, F, scale, knee } = frameOf(mesh.skeleton);
  const base = source.get(mesh)[0].attributes, live = mesh.geometry.attributes;
  const leather = garmentCut(mesh).material === 'leather';
  const p = new THREE.Vector3(), q = new THREE.Vector3(), t = new THREE.Vector3();
  const deep = new Set(), straight = new Set();
  const skin = (v, i) => mesh.applyBoneTransform(i, v).applyMatrix4(mesh.matrixWorld);
  for (const phase of [.14, .30, .64, .80]) {
    mixer.setTime(walk.duration * phase);
    actor.garments.step(0, actor.root);
    for (const sign of [1, -1]) {
      const joint = name => new THREE.Vector3().setFromMatrixPosition(
        mesh.skeleton.getBoneByName(name + (sign > 0 ? '_l' : '_r')).matrixWorld);
      const hip = joint('thigh'), center = joint('calf'), ankle = joint('foot');
      const thigh = new THREE.Line3(hip, center), shin = new THREE.Line3(center, ankle);
      const bend = thigh.delta(p).angleTo(shin.delta(q));
      const radius = v => Math.min(thigh.closestPointToPoint(v, true, t).distanceTo(v),
        shin.closestPointToPoint(v, true, t).distanceTo(v));
      let above = 0, below = 0, turn = 0;
      for (let i = 0; i < base.position.count; i++) {
        p.fromBufferAttribute(base.position, i);
        q.fromBufferAttribute(live.position, i);
        if (q.distanceToSquared(p) < 1e-12) continue;
        t.copy(p).applyMatrix4(mesh.bindMatrix).sub(O);
        const side = sign * t.dot(L) / scale, h = (t.dot(U) - knee) / scale;
        if (side < 0) continue;
        assert(side > .085 && Math.abs(h) < .14 && t.dot(F) / scale < .05, mesh.name + ' anchors');
        skin(p, i); skin(q, i);
        const lift = q.distanceTo(p);
        assert(lift < (leather ? .0055 : .01), mesh.name + ' excessive knee fold');
        assert(radius(q) >= radius(p) - 1e-6, mesh.name + ' pushed through the leg');
        if (h > 0) above = Math.max(above, lift);
        else below = Math.max(below, lift);
        turn = Math.max(turn, p.fromBufferAttribute(base.normal, i).angleTo(q.fromBufferAttribute(live.normal, i)));
      }
      if (bend > .9) {
        deep.add(sign);
        assert(Math.min(above, below) > (leather ? .002 : .004), mesh.name + ' folds above and below the knee');
        assert(turn > .06 && turn < .3, mesh.name + ' light turns across the fold');
      } else if (bend < .35) {
        straight.add(sign);
        assert(Math.max(above, below) < .0005, mesh.name + ' fold released');
      }
    }
  }
  assert.equal(deep.size, 2);
  assert.equal(straight.size, 2);
  const held = live.position.array.slice();
  actor.garments.step(0, actor.root);
  assert.deepEqual(live.position.array, held, 'holding the same knee angle has no drift');
  actor.garments.step(0, actor.root, 0);
  for (let i = 0; i < live.position.count; i++)
    assert(p.fromBufferAttribute(base.position, i).distanceTo(q.fromBufferAttribute(live.position, i)) < 1e-6,
      'knee relief fades with the rest of the cloth');
}

// T-4325. Compare the direct calculation on street clothes to the full
// transform in the same moving pose. A detached skin fixed at identity
// has the same map back to world as an identity-bound attached skin.
function checkPose(actor, source, mixer, walk) {
  const meshes = [...source.keys()], reference = [];
  const identity = new THREE.Matrix4();
  for (const m of meshes) assert(m.bindMode === THREE.AttachedBindMode && m.bindMatrix.equals(identity));
  for (const detached of [false, true]) {
    const cloth = createHumanGarments(actor.body.scene);
    let index = 0;
    for (let i = 0; i < 9; i++) {
      mixer.setTime(walk.duration * .043 * i);
      // Switch both ways on an existing surface, not just on first use.
      for (const m of meshes) {
        const full = detached && i >= 2 && i < 7;
        m.bindMode = full ? THREE.DetachedBindMode : THREE.AttachedBindMode;
        m.matrixWorldAutoUpdate = !full;
        if (full) m.matrixWorld.identity();
      }
      cloth.step(1 / 120, actor.root);
      for (const m of meshes) for (const key of ['position', 'normal']) {
        const live = m.geometry.attributes[key].array;
        if (detached) assert.deepEqual(live, reference[index++], m.name + ' world pose ' + key);
        else reference.push(live.slice());
      }
    }
    cloth.dispose();
  }
}

const loader = await gltfLoader();
const { outfits } = JSON.parse(await readFile(new URL('data/humans/visitor_person.json', root)));
const pool = new Set();
let pieces = 0;
for (const [year, sex, id] of [
  [1812, 'male', 'settler'], [1812, 'male', 'engage'],
  [1812, 'female', 'working'], [1835, 'male', 'labourer'], [1835, 'male', 'teamster'],
  [1871, 'female', 'day_dress_1871'], [1893, 'male', 'working'], [1893, 'female', 'blouse'],
  [1904, 'female', 'maid'], [1904, 'female', 'work_dress'], [1933, 'male', 'fair_shirt'],
]) {
  const { asset } = outfits[year][sex].find(o => o.id === id);
  const file = new URL('assets/humans/web/' + asset + '.lod1.glb', root);
  const { scene, animations } = await loader.parseAsync(geometryOnly(await readFile(file)), '');
  const actor = Object.assign(Object.create(HumanActor.prototype), {
    personId: 'visitor:you', body: { scene }, root: new THREE.Group(), tier: 'balanced', garmentPool: pool,
  });
  actor.root.add(scene);
  actor.root.position.set(2000, 3, -1500);
  actor.root.updateMatrixWorld(true);
  const skirt = createHumanSkirt({ scene });
  const source = new Map();
  scene.traverse(o => {
    if (o.isSkinnedMesh && garmentCut(o)) {
      const g = o.geometry;
      source.set(o, [g, g.attributes.position.array.slice()]);
    }
  });
  assert(source.size >= 2, asset);
  const mixer = new THREE.AnimationMixer(scene);
  const walk = animations.find(c => /walk/i.test(c.name));
  assert(walk, asset);
  mixer.clipAction(walk).play();
  const frame = (dt, state = 'walking') => {
    skirt?.apply(dt, { root: actor.root, state });
    actor.moveGarments(dt, 14); // even in orbit, the visitor has a reserved slot
    for (const s of actor.garments.snapshot()) assert(s.peak <= s.travel + 1e-5, asset + ' ' + s.zone);
  };
  frame(0);
  for (let i = 0; i < 500 && !actor.garments.ready; i++) {
    for (const [mesh, [g]] of source) assert(mesh.geometry === g, 'no half-dressed frame');
    frame(0);
  }
  assert(actor.garments.ready);
  // T-4325: many cloth particles use the same bones. Each surface may
  // multiply a given inverse at most once per pose, even during a hold.
  const inverses = new Set([...source.keys()].flatMap(m => m.skeleton.boneInverses));
  const counts = new Map(), multiply = THREE.Matrix4.prototype.multiplyMatrices;
  THREE.Matrix4.prototype.multiplyMatrices = function (a, b) {
    if (inverses.has(b)) counts.set(b, (counts.get(b) ?? 0) + 1);
    return multiply.call(this, a, b);
  };
  try { actor.garments.step(0, actor.root); }
  finally { THREE.Matrix4.prototype.multiplyMatrices = multiply; }
  assert(counts.size && Math.max(...counts.values()) <= source.size, asset + ' reuses the pose within each surface');
  for (let i = 1; i <= 36; i++) {
    actor.root.position.x += .027;
    actor.root.rotation.y = Math.sin(i * .082) * 1.4;
    mixer.update(1 / 60);
    frame(1 / 60);
    if ([3, 8, 16, 24, 36].includes(i)) checkLayers(source);
  }
  assert(actor.garments.snapshot().some(s => s.peak > .002), asset);
  assert.equal(pool.size, 0);
  let moved = 0, pinned = 0;
  for (const [mesh, [g, original]] of source) {
    const dynamic = mesh.geometry;
    assert.notEqual(dynamic, g);
    assert.equal(dynamic.index, g.index);
    assert.equal(dynamic.attributes.uv, g.attributes.uv);
    assert.deepEqual(g.attributes.position.array, original, 'shared asset unchanged');
    const { position, normal } = dynamic.attributes;
    assert(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite));
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      const d = a.fromBufferAttribute(position, i).distanceTo(b.fromBufferAttribute(g.attributes.position, i));
      if (d < 1e-6) pinned++;
      if (d > .0005) moved++;
      assert(d < .1, mesh.name);
    }
    pieces++;
  }
  assert(moved > 100 && pinned > 100, asset);
  const before = actor.garments.snapshot();
  frame(1 / 60, 'standing');
  assert.notDeepEqual(actor.garments.snapshot(), before, 'motion continues after a stop');
  const paused = actor.garments.snapshot();
  frame(0, 'standing');
  assert.deepEqual(actor.garments.snapshot(), paused, 'pause holds motion');
  if (skirt) {
    const attached = Array.from(source.keys(), mesh => mesh.geometry);
    for (let i = 0; i < 8; i++) frame(.05, 'seated');
    assert.equal(skirt.snapshot().blend, 1);
    for (let i = 0; i < 8; i++) frame(.05, 'standing');
    assert.equal(skirt.snapshot().blend, 0);
    assert(Array.from(source.keys()).every((mesh, i) => mesh.geometry === attached[i]), 'seating reuses the surface');
  }
  actor.root.position.x += 500;
  frame(1 / 60);
  assert(actor.garments.snapshot().every(s => s.peak === 0), 'no kick across a teleport');
  checkKnees(actor, source, mixer, walk);
  actor.releaseGarments();
  for (const [mesh, [g]] of source) assert.equal(mesh.geometry === g, true, mesh.name);
  actor.personId = 'resident';
  pool.add({});
  actor.moveGarments(1 / 60, 1);
  assert(!actor.garments, 'a crowded scene remains bounded');
  pool.clear();
  actor.moveGarments(1 / 60, 1);
  assert(pool.has(actor));
  actor.moveGarments(1 / 60, 9);
  assert(!actor.garments && !pool.size, 'leaving range releases the slot and the private surfaces');
  skirt?.dispose();
  checkPose(actor, source, mixer, walk);
}
console.log('PASS six years of animated garment meshes, ' + pieces + ' pieces, knee flexion, shared assets, seating, teleport and distance budget');
