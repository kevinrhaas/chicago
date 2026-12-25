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
    // Nothing reaches the knees or stands off the body like a board (a shield is out on the
    // forearm, which the body holds level at rest).
    assert.ok(low > -.82 && wide < (spec.shield ? 1 : .45) && front < .3 && back > (spec.shield ? -.66 : -.6), `${rider.id}: on the body (${low.toFixed(2)}, ${wide.toFixed(2)}, ${front.toFixed(2)}, ${back.toFixed(2)})`);
    if (spec.shield) assert.ok(wide > .7 && wide < 1, `${rider.id}: the shield is on the forearm (${wide.toFixed(2)} m out)`);
    if (spec.bustle) assert.ok(back < -.3 && back > -.6, `${rider.id}: the bustle stands behind the waist (${back.toFixed(2)} m)`);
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

// T-4633, second round: the rest of the company (Cody, the Cossacks, Annie Oakley, the women
// and children, the buffalo), their props, where they stand and the records behind them.
const props = await import(new URL('js/wild-west-props-1893.js', web));
const bison = await import(new URL('js/bison-1893.js', web));
const company = await import(new URL('js/wild-west-company-1893.js', web));
const { shapeGeometry } = await import(new URL('js/town-animals-1871.js', web));
const { STAND } = await import(new URL('js/west-grounds-1893.js', web));
const { FACE_PAINT, paintCode } = await import(new URL('js/human-skin.js', web));
const { FACIAL_HAIR } = await import(new URL('js/human-hair-styles.js', web));
const { horseIdentity } = await import(new URL('js/horse-appearance.js', web));
const boxOf = (g) => { g.computeBoundingBox(); return g.boundingBox; };
{
  // A lance stands in the hand: the hand at the origin, the shaft up and down from it.
  for (const rider of show.LAKOTA_RIDERS.filter((r) => r.lance)) {
    const b = boxOf(props.lanceGeometry(rider.lance));
    assert.ok(Math.abs(b.min.y + props.LANCE_GRIP_M) < .02 && Math.abs(b.max.y - (rider.lance.length_m - props.LANCE_GRIP_M)) < .12, rider.id + ': a lance of its length, held below its middle');
    assert.ok(b.max.x - b.min.x < .3 && b.max.z - b.min.z < .5, 'a thin shaft');
  }
  const rifle = boxOf(props.rifleGeometry()), table = boxOf(props.gunTableGeometry());
  assert.ok(rifle.max.z > 1 && rifle.max.z < 1.15 && props.RIFLE_HOLD_M.l < rifle.max.z, 'a rifle a metre long, both hands on it');
  assert.ok(table.max.y > .7 && table.max.y < .85, 'a table to the hand');
  // The buffalo: Hornaday's old bull, six feet to the top of the hump's hair and ten feet two
  // inches from nose to tail's root.
  const bull = boxOf(shapeGeometry(bison.BISON, 'near', 'bison'));
  assert.ok(Math.abs(bull.max.y - 1.83) < .08, `the bull stands ${bull.max.y.toFixed(2)} m`);
  assert.ok(Math.abs(bull.max.z - bull.min.z - 3.1) < .12, `and is ${(bull.max.z - bull.min.z).toFixed(2)} m long`);
  assert.equal(bison.HERD.length, 12);
  const P = bison.PEN;
  for (const h of bison.HERD) assert.ok(h.x > P.x0 + 1.5 && h.x < P.x1 - 1.5 && h.z > P.z0 + 1.5 && h.z < P.z1 - 1.5, 'each inside the pen');
  for (const [i, h] of bison.HERD.entries()) for (const o of bison.HERD.slice(i + 1)) assert.ok(Math.hypot(h.x - o.x, h.z - o.z) > 2.2, 'no two in one place');
  assert.ok(bison.HERD.some((h) => h.size < .6) && bison.HERD.some((h) => h.size === 1), 'calves and old bulls, "of all ages"');
  // The pen stands outside the grandstand and clear of every tipi and tent.
  const outer = STAND.radius + STAND.depth, tents = [];
  for (const side of [-1, 1]) for (let j = 0; j < 12; j++) tents.push({ x: side * (111 + (j % 2) * 6), z: -74 + j * 14, r: j % 3 ? 3.45 : 5 });
  const outside = (x, z, by) => (z > 0 ? Math.hypot(x, z) : Math.abs(x)) > outer + by;
  for (const [x, z] of [[P.x0, P.z0], [P.x1, P.z0], [P.x0, P.z1], [P.x1, P.z1]]) assert.ok(outside(x, z, 3), 'the pen is outside the stand');
  for (const t of tents) assert.ok(Math.hypot(Math.max(P.x0 - t.x, 0, t.x - P.x1), Math.max(P.z0 - t.z, 0, t.z - P.z1)) > t.r + 3, 'and clear of the camp');
  const herd = bison.createBisonHerd({ detail: 'full' }), far = bison.createBisonHerd({ detail: 'light' });
  assert.ok(herd.triangles < 45000 && far.triangles < 18000 && far.triangles < herd.triangles, 'eighteen head');
  herd.update(3); herd.update(4, 76); herd.update(5, null); herd.dispose(); far.dispose();
  // The camp's women and children: each her or his own, standing in the open.
  assert.equal(company.CAMP.length, 8);
  assert.equal(new Set(company.CAMP.map((c) => c.id)).size, 8);
  assert.equal(new Set(company.CAMP.map((c) => JSON.stringify(c.dress.colours))).size, 8, 'no two dressed alike');
  assert.equal(new Set(company.CAMP.map((c) => c.age)).size, 8);
  for (const [i, c] of company.CAMP.entries()) {
    assert.ok(outside(c.x, c.z, 2), c.id + ' stands outside the stand');
    for (const t of tents) assert.ok(Math.hypot(c.x - t.x, c.z - t.z) > t.r + 1, c.id + ' is not inside a lodge');
    for (const o of company.CAMP.slice(i + 1)) assert.ok(Math.hypot(c.x - o.x, c.z - o.z) > .9);
  }
  // The shooting act: the ball leaves the thrower's hand, rises, and is broken near the top
  // of its flight; she, her table and the thrower stand clear of every rider all through.
  const A = company.ACT, first = company.ballAt(0), last = company.ballAt(A.shot - .001);
  assert.ok(Math.abs(first.y - A.hand_m) < .01 && last.y > 6 && last.y < 9 && company.ballAt(A.shot + .01) === null);
  assert.deepEqual(company.tossAt(A.from), { k: 0, u: 0 });
  assert.equal(company.tossAt(A.from - .1), null);
  assert.equal(company.tossAt(A.until), null);
  assert.ok(A.shot + .5 < A.every, 'time to lower the rifle between balls');
  for (let t = 0; t < show.PERIOD; t += .25) for (let i = 0; i < show.CAST; i++) {
    const r = show.rideAt(i, t);
    for (const p of [A.shooter, A.table, A.thrower]) assert.ok(Math.hypot(r.x - p.x, r.z - p.z) > 8, 'no horse within eight metres of the act');
  }
  // The Cossacks and Cody.
  assert.equal(show.COSSACKS.length, 12, 'the Tribune\'s dozen');
  assert.equal(show.COSSACKS.filter((k) => k.coat[0] > 3 * k.coat[1]).length, 9, 'nine red-gowned, three in the poster\'s dark coat');
  assert.ok(show.COSSACKS.every((k) => k.beard.every((b) => FACIAL_HAIR[b])), 'bearded');
  assert.ok(FACIAL_HAIR.imperial_1893.region_cm.x[1] < 2.5, 'a narrow chin beard');
  assert.ok(regaliaSpec({ locks: { rgb: [.1, .07, .05], length_m: .3 } }).locks, 'long hair to the shoulders');
  // Their ponies are dun by name, and no other horse draws that coat by chance.
  const coats = JSON.parse(await text('data/transport/horse-coats.json'));
  for (let k = 0; k < 12; k++) assert.equal(horseIdentity(coats, { scene: '1893', row: 'wild-west-cossack-' + k, individual: 'left' }).palette, 'dun');
  // The troopers ride greys (the 1895 poster).
  for (let k = 0; k < 4; k++) assert.equal(horseIdentity(coats, { scene: '1893', row: 'wild-west-cavalry-' + k, individual: 'left' }).palette, 'iron_grey');
  for (let k = 0; k < 400; k++) assert.notEqual(horseIdentity(coats, { scene: '1893', row: 'any-horse-' + k, individual: 'left' }).palette, 'dun');
  // The paint: four red patterns after the five black ones, each its own code.
  const reds = FACE_PAINT.kinds.filter((k) => /^red_/.test(k));
  assert.equal(reds.length, 4);
  assert.deepEqual(reds.map(paintCode), [6, 7, 8, 9]);
  assert.equal(paintCode('black'), 1);
  for (const id of ['hornaday_1889_extermination_bison', 'morning_leader_cossacks_1892', 'tribune_wild_west_1893']) {
    const src = JSON.parse(await text(`data/sources/${id}.json`));
    assert.ok(src.id === id && src.verified && src.what_it_does_not_supply.length);
  }
  assert.match(liberties, /### L-1893-wild-west-company-4633 /);
  assert.equal(company.LIBERTY, 'L-1893-wild-west-company-4633');
  assert.ok(note.includes('The rest of the company'));
  assert.match(grounds, /penRails\(\)/);
  assert.ok(saddles.rider.also['1893'].includes('glessner_john_j_1904'), 'the saddle is fitted to the Cossacks\' and Cody\'s body');
}
// T-4633, third round: the vaqueros, the twelve Cossacks and the cavalry, what they wear and
// carry, the six buffalo of the hunt and their yard, and the records behind them.
let thirdRound = 0;
{
  const gent = async (lod) => loader.parseAsync(geometryOnly(await fs.readFile(new URL(`assets/humans/web/glessner_john_j_1904.lod${lod}.glb`, root))), '');
  const wear = async (i, lod) => {
    const scene = (await gent(lod)).scene, rec = show.riderRecord(i);
    scene.updateMatrixWorld(true);
    const off = new RegExp(`(^|_)(${rec.dress.hide.join('|')})(_lod\\d+)?$`);
    scene.traverse((o) => { if (o.isMesh && off.test(o.name)) o.visible = false; });
    let hair = null;
    scene.traverse((o) => { if (o.isSkinnedMesh && /^hair($|__)/.test(o.material?.name ?? '')) hair = o; });
    const made = dressRegalia(scene, rec.dress.regalia, { person: rec.dress.regalia.key, lod }), f = headFrame(hair, scene);
    assert.ok(made?.meshes.length === 1 && made.meshes[0].skeleton === hair.skeleton, 'one mesh on the body\'s own bones');
    const p = made.meshes[0].geometry.attributes.position, w = made.meshes[0].geometry.attributes.skinWeight, v = new THREE.Vector3(), pts = [];
    for (let k = 0; k < p.count; k++) {
      v.fromBufferAttribute(p, k).sub(f.o);
      pts.push([v.dot(f.x), v.dot(f.y), v.dot(f.z)]);
      assert.ok(pts[k].every(Number.isFinite) && Math.abs(w.getX(k) + w.getY(k) + w.getZ(k) + w.getW(k) - 1) < 1e-4);
    }
    thirdRound += p.count;
    return { made, pts, spec: regaliaSpec(rec.dress.regalia) };
  };
  const span = (pts, c) => [Math.min(...pts.map((q) => q[c])), Math.max(...pts.map((q) => q[c]))];
  for (const [i, what] of [[show.VAQUEROS_FROM, 'vaquero'], [show.COSSACKS_FROM, 'Cossack'], [show.CAVALRY_FROM, 'trooper']]) {
    const near = await wear(i, 1), far = await wear(i, 2), [x0, x1] = span(near.pts, 0), [y0, y1] = span(near.pts, 1), [z0, z1] = span(near.pts, 2);
    assert.ok(far.made.triangles < near.made.triangles * .75, what + ': fewer triangles far off');
    assert.ok(near.made.triangles < 900, `${what}: ${near.made.triangles} triangles`);
    assert.ok(x0 > -.3 && x1 < .6 && z1 < .22 && z0 > -1.05, `${what}: on the body (${x0.toFixed(2)}..${x1.toFixed(2)}, ${z0.toFixed(2)}..${z1.toFixed(2)})`);
    if (near.spec.sabre) {
      // The sabre hangs from the left hip, down and back, and stops short of the ground.
      assert.ok(y0 < -1.05 && y0 > -1.4 && x1 > .3 && z0 < -.6, `${what}: the sabre hangs at the left side (${y0.toFixed(2)} m down, ${z0.toFixed(2)} m back)`);
    } else assert.ok(y0 > -.95, what + ': a sash, no sabre');
    assert.equal(y1 > .18, !!near.spec.plume, what + ': only the helmet has a plume');
    assert.ok(near.spec.sash, what + ': belted or sashed at the waist');
  }
  assert.ok(regaliaSpec(show.riderRecord(show.COSSACKS_FROM).dress.regalia).gazyrs, 'cartridge rows on the Cossack\'s breast');
  assert.ok(!regaliaSpec(show.riderRecord(show.VAQUEROS_FROM).dress.regalia).sabre && regaliaSpec(show.riderRecord(show.VAQUEROS_FROM).dress.regalia).sash.ends, 'a vaquero\'s sash hangs at the hip');
  // The Lakota riders' shields and bustles: three shields, each painted its own way; two bustles, on the riders in roaches.
  const shields = show.LAKOTA_RIDERS.filter((r) => r.regalia.shield), bustles = show.LAKOTA_RIDERS.filter((r) => r.regalia.bustle);
  assert.equal(shields.length, 3);
  assert.equal(new Set(shields.map((r) => JSON.stringify(r.regalia.shield))).size, 3, 'no two shields painted alike');
  assert.ok(bustles.length === 2 && bustles.every((r) => r.regalia.roach), 'bustles with the roach');
  // The hats: a sombrero's brim is wider than any round hat's.
  const { hatSpec } = await import(new URL('js/human-hats.js', web));
  const brims = show.VAQUEROS.map((_, k) => hatSpec(show.riderRecord(show.VAQUEROS_FROM + k).dress.hat));
  assert.ok(brims.every((h) => h.kind === 'sombrero' && h.brim >= .19) && hatSpec({ kind: 'round', rgb: [0, 0, 0], brim_m: .3 }).brim <= .13);
  assert.equal(new Set(show.VAQUEROS.map((q) => q.jacket.join() + q.hat.join())).size, 4, 'no two vaqueros dressed alike');
  // What they carry: the loop of a lasso stands over the hand; the flag flies from a staff held like a lance.
  const lasso = boxOf(props.lassoGeometry()), flag = boxOf(props.flagGeometry());
  assert.ok(lasso.max.x - lasso.min.x > 1.5 && lasso.max.x - lasso.min.x < 1.8 && lasso.min.y > -.4 && lasso.max.y > .6 && lasso.max.y < .9, 'a loop five feet across over the hand');
  assert.ok(Math.abs(flag.min.y + props.LANCE_GRIP_M) < .02 && flag.max.y > 1.9 && flag.min.z < -1.1 && flag.min.z > -1.3, 'the flag streams behind its staff');
  // The six of the hunt wait in a yard behind the scenery's east wing, clear of the camp.
  const Y = bison.YARD;
  assert.ok(Y.z1 < -93 && Y.x0 > 10 && Y.x1 < 80, 'behind the east wing of the scenery');
  for (let k = 0; k < 6; k++) {
    const r = bison.runnerAt(k, 0);
    assert.ok(r.mps === 0 && r.x > Y.x0 + 1 && r.x < Y.x1 - 1 && r.z > Y.z0 + 1 && r.z < Y.z1 - 1, 'each waits inside the yard');
  }
  assert.ok(props.penRails(Y, true).every(([a, e]) => !(a[0] === Y.x0 && e[0] === Y.x0 && a[2] !== e[2])), 'the yard is open at its west end');
  assert.ok(props.penRails(Y, true).length < props.penRails(Y).length);
  for (const id of ['wild_west_vaqueros_poster_1893', 'wild_west_cossacks_poster_1893', 'wild_west_close_call_poster_1893', 'wild_west_rough_riders_poster_1895']) {
    const src = JSON.parse(await text(`data/sources/${id}.json`));
    assert.ok(src.id === id && src.verified && src.what_it_supplies.length && src.what_it_does_not_supply.length);
  }
  assert.match(liberties, /### L-1893-wild-west-hunt-4633 /);
  assert.ok(note.includes('third round'));
  assert.match(grounds, /penRails\(YARD,true\)/);
}
// The bare-chested racers keep their chest and arms: the skin that only the shirt covered is
// kept beside the body when hidden cloth is culled, and drawn on those who leave the shirt off.
let bareTriangles = 0;
{
  const D = await import(new URL('js/human-drape.js', web));
  const bareRider = show.LAKOTA_RIDERS.find((r) => r.bare), shirted = show.LAKOTA_RIDERS.find((r) => !r.bare);
  const hideOf = (r) => show.riderRecord(show.LAKOTA_RIDERS.indexOf(r)).dress.hide;
  assert.ok(D.BARE.pieces.every((p) => hideOf(bareRider).includes(p)) && !D.BARE.pieces.every((p) => hideOf(shirted).includes(p)));
  for (const lod of [1, 2]) {
    const scene = (await load(lod)).scene;
    scene.updateMatrixWorld(true);
    for (const step of D.cullHiddenSteps(scene)) void step;
    let body = null; scene.traverse((o) => { if (o.isSkinnedMesh && o.material?.name === 'skin') body = o; });
    const kept = body.geometry.index.count, bare = body.geometry.userData.chicagoBare;
    assert.ok(bare && Array.isArray(bare.index) && bare.index.length % 3 === 0, 'the skin under the shirt is kept, as plain numbers');
    assert.deepEqual(JSON.parse(JSON.stringify(bare)), bare, 'the cloth worker can carry it');
    assert.ok(bare.index.length / 3 > (lod === 1 ? 2500 : 1000), `level ${lod}: ${bare.index.length / 3} triangles of chest and arms`);
    assert.equal(D.bareSkin(scene, null, hideOf(shirted)), 0, 'a rider in his shirt keeps the culled body');
    assert.equal(body.geometry.index.count, kept);
    const whole = body.geometry;
    assert.equal(D.bareSkin(scene, null, hideOf(bareRider)), 1, 'a bare-chested rider gets his skin back');
    assert.equal(body.geometry.index.count, kept + bare.index.length);
    assert.equal(body.geometry.attributes.position, whole.attributes.position, 'on the same points');
    assert.equal(whole.index.count, kept, 'and everyone else\'s body is left as it was');
    if (lod === 1) bareTriangles = bare.index.length / 3;
  }
  assert.match(await text('renderers/web/js/humans.js'), /dressCloth\(scene, dress\)\); wearCut\(scene, dress\);\s*if \(dress\?\.hide\?\.length\) bareSkin\(scene, drawn, dress\.hide\);/);
}
console.log(`Wild West company OK: ${show.CAST} riders, ${company.CAMP.length} in the camp, ${bison.HERD.length} buffalo in the pen and 6 in the hunt, 4 red paints, 3 lances, 3 shields, 2 bustles, ${thirdRound} vertices of sabres, sashes, plumes and cartridge rows, ${bareTriangles} triangles of skin back on a bare chest`);
console.log(`Wild West Lakota riders OK: 7 riders at 2 levels, ${checked} regalia vertices on the body, richest ${most} triangles near, ${Math.max(...show.LAKOTA_RIDERS.map((r) => cost.get(r.id + 2)))} far`);
