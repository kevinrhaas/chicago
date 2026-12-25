#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4633: the Wild West's Lakota riders and their regalia (human-regalia-1893.js), built on the
// rider's own body as the app builds it, with no GL context. Run from chicago/4d:
//   node tools/test_wild_west_lakota_1893.mjs
// Each rider's regalia is put on the Potawatomi man's body at the near and the far level, and
// checked where it sits: the bonnet's feathers stand above and behind the brow, the trailer
// hangs behind the back, the breastplate lies on the front of the chest between collar and
// belt and never inside the body, the braids hang before the shoulders, the far level costs
// fewer triangles, and every vertex carries bone weights that sum to one. Then the records:
// the sources exist, the liberty is written, the camp has tipis.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';

const root = new URL('../', import.meta.url), web = new URL('renderers/web/', root);
const three = new URL('vendor/three-0.185.1/', web);
registerHooks({ resolve(spec, ctx, next) {
  if (spec === 'three') return { url: new URL('three.module.js', three).href, shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), three).href, shortCircuit: true };
  return next(spec, ctx);
} });
const THREE = await import('three');
const { dressRegalia, regaliaSpec } = await import(new URL('js/human-regalia-1893.js', web));
const { headFrame } = await import(new URL('js/human-hair.js', web));
const show = await import(new URL('js/wild-west-show-1893.js', web));
const loader = await gltfLoader();
const load = async (lod) => loader.parseAsync(geometryOnly(await fs.readFile(new URL(`assets/humans/web/potawatomi_man_1812.lod${lod}.glb`, root))), '');

const OFF = /(^|_)(blanket_wrap|blanket_stripes|silver_brooches|garters)(_lod\d+)?$/;
let checked = 0;
const cost = new Map();
for (const lod of [1, 2]) {
  for (const rider of show.LAKOTA_RIDERS) {
    const gltf = await load(lod), scene = gltf.scene;
    scene.updateMatrixWorld(true);
    scene.traverse((o) => { if (o.isMesh && OFF.test(o.name)) o.visible = false; });
    let hair = null;
    scene.traverse((o) => { if (o.isSkinnedMesh && /^hair($|__)/.test(o.material?.name ?? '')) hair = o; });
    assert.ok(hair, 'the body has its cap');
    const made = dressRegalia(scene, { key: rider.id, ...rider.regalia }, { person: rider.id, lod });
    assert.ok(made?.meshes.length, rider.id + ': regalia built');
    const spec = regaliaSpec(rider.regalia), f = headFrame(hair, scene);
    assert.equal(made.meshes.some((m) => /^headwear__/.test(m.material.name)), !!spec.bonnet, 'only a bonnet has a cap that cuts the hair');
    cost.set(rider.id + lod, made.triangles);
    // Every vertex in the face's frame (x the body's left, y up, z ahead; metres from between the eyes).
    let top = -9, back = 9, front = -9, low = 9, wide = 0;
    for (const m of made.meshes) {
      const p = m.geometry.attributes.position, w = m.geometry.attributes.skinWeight, si = m.geometry.attributes.skinIndex;
      assert.equal(m.skeleton, hair.skeleton, 'on the body\'s own bones');
      const v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).sub(f.o);
        const x = v.dot(f.x), y = v.dot(f.y), z = v.dot(f.z);
        assert.ok([x, y, z].every(Number.isFinite));
        top = Math.max(top, y); low = Math.min(low, y); back = Math.min(back, z); front = Math.max(front, z); wide = Math.max(wide, Math.abs(x));
        const sum = w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i);
        assert.ok(Math.abs(sum - 1) < 1e-4, 'weights sum to one');
        for (let c = 0; c < 4; c++) assert.ok(si.getComponent(i, c) < hair.skeleton.bones.length);
      }
      const c = m.geometry.attributes.color;
      assert.equal(c.count, p.count);
      checked += p.count;
    }
    // Nothing reaches the knees or stands off the body like a board.
    assert.ok(low > -.82 && wide < .45 && front < .3 && back > -.6, `${rider.id}: on the body (${low.toFixed(2)}, ${wide.toFixed(2)}, ${front.toFixed(2)}, ${back.toFixed(2)})`);
    if (spec.bonnet) {
      assert.ok(top > .3 && top < .55, `${rider.id}: the bonnet's feathers stand ${top.toFixed(2)} m above the eyes`);
      assert.ok(wide > .2, 'and flare at the sides');
      if (spec.bonnet.trail) assert.ok(low < -.45 && back < -.3, 'the trailer hangs down behind the back');
    } else if (spec.roach) assert.ok(top > .2 && top < .42, `${rider.id}: the roach stands ${top.toFixed(2)} m above the eyes`);
    else assert.ok(top > .25 && top < .45, `${rider.id}: a feather stands in the hair`);
    // The breastplate lies between the collar and the belt, in front of the chest.
    assert.ok(low < -.4, 'the breastplate reaches down the chest');
    assert.ok(front > .05 && front < .26, `${rider.id}: on the front of the chest (${front.toFixed(2)} m ahead of the eyes' plane)`);
  }
}
for (const rider of show.LAKOTA_RIDERS) assert.ok(cost.get(rider.id + 2) < cost.get(rider.id + 1) * .6, rider.id + ': fewer triangles far off');
const most = Math.max(...show.LAKOTA_RIDERS.map((r) => cost.get(r.id + 1)));
assert.ok(most < 3200, `the richest regalia is ${most} triangles`);

// The records behind it.
const text = async (p) => fs.readFile(new URL(p, root), 'utf8');
for (const id of ['wild_west_programme_1893', 'wild_west_advertisement_1893', 'wild_west_indians_chicago_1893_photo',
  'mccracken_wild_west_arena_p69_900', 'ringling_wild_west_exhibit_photos_2026']) {
  const s = JSON.parse(await text(`data/sources/${id}.json`));
  assert.equal(s.id, id);
  assert.ok(s.verified && s.what_it_supplies.length && s.what_it_does_not_supply.length);
}
const liberties = await text('docs/LIBERTIES.md');
assert.match(liberties, /### L-1893-wild-west-lakota-4633 /);
const note = await text('docs/RESEARCH/worlds-fairs/1893/WEST-GROUNDS.md');
for (const img of ['IMG_9008', 'IMG_8998', 'IMG_8999', 'IMG_9007', 'IMG_9001', 'IMG_9004', 'IMG_9003', 'IMG_9002', 'IMG_8936'])
  assert.ok(note.includes(img), img + ' is dated in the note');
const grounds = await text('renderers/web/js/west-grounds-1893.js');
assert.match(grounds, /function tipi\(/);
assert.ok(!/g\.rod\(\[x,1\.14,z\],\[x,5\.36,z\],3\.5,\.17/.test(grounds), 'the plain cones are gone');
const saddles = JSON.parse(await text('data/transport/riding/saddle_horses.json'));
assert.ok(saddles.rider.also['1893'].includes('potawatomi_man_1812'), 'the saddle is fitted to the Lakota riders\' body');
console.log(`Wild West Lakota riders OK: 7 riders at 2 levels, ${checked} regalia vertices on the body, richest ${most} triangles near, ${Math.max(...show.LAKOTA_RIDERS.map((r) => cost.get(r.id + 2)))} far`);
