// SPDX-License-Identifier: GPL-3.0-or-later
// T-4319 (People H34, round 6): seated far people sit on their seats.
// The 20 December progress note left "seated far people are still standing bodies sunk into their
// seats": the 1933 fair's sitters past their ring (fair-sitters-1933.js) and any figure in a held
// sitting posture past its drawing range were the crowd's standing body, set down to the hip, its legs
// through the bench. On Full the shared bodies now carry a seated frame and the cards a seated picture
// (crowd-body.js seatPose, the whole figure's own `bench`). Checks, on real LOD3 bodies and the real
// layer, on the CPU:
//  - the seated frame is the whole figure's pose: seatPose puts every leg joint, the pelvis and the
//    spine where human-life.js's held `bench` posture puts the whole figure's, and the baked frame's
//    silhouette (head, knees, feet, the seat under the thighs) is the whole figure's within a cluster;
//  - it sits on the seat: almost nothing of the body behind the knees is below the seat (before: the
//    standing body's legs, a third of its points, went through it);
//  - the layer: a seated row on Full is drawn on the seated frame at the seat's reference (its whole
//    figure's standY) as a middle body and as a card (the seated picture, baked from the seated frame);
//    a built figure in a held sitting posture too; since round 7 the same on Light and Balanced off the
//    memory diet; on the diet (every phone, every weak computer), a standing body set to the hip as
//    before, and its atlas bytes unchanged;
//  - a cost log: the seated height at 30, 50, 70 and 110 m, and what Full pays in atlas and VAT bytes.
// What this cannot show: pixels. How the seated picture and frame read on a real display at 4K, in a
// lateral pan and follow, needs a GPU and a person's eye; see the PR for what remains open.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';

const web = new URL('../renderers/web/', import.meta.url);
const three = new URL('vendor/three-0.185.1/', web);
const hooks = registerHooks({
  resolve(spec, ctx, next) {
    if (spec === 'three') return { url: new URL('three.module.js', three).href, shortCircuit: true };
    if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), three).href, shortCircuit: true };
    return next(spec, ctx);
  },
});
const THREE = await import(new URL('three.module.js', three));
const crowd = await import(new URL('js/crowd.js', web));
const { buildCrowdBody, seatPose, SEAT_HIP_M, CLUSTER_M, WALK_FRAMES } = await import(new URL('js/crowd-body.js', web));
const { createHumanLife, POSTURES } = await import(new URL('js/human-life.js', web));
const { createFairSitters } = await import(new URL('js/fair-sitters-1933.js', web));
const { clone } = await import(new URL('addons/utils/SkeletonUtils.js', three));
const { geometryOnly, gltfLoader } = await import('./horse_walk_v2.mjs');
hooks.deregister();
const { cardLayout, cardAtlasBytes, CARD_YAWS, CARD_CELL, SEAT_CARD_DROP_M, seatedAt } = crowd;

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const log = [];
const loader = await gltfLoader();
const folder = new URL('../assets/humans/web/', import.meta.url);
// A man in a coat, a woman in a long skirt, a boy: the dresses the fair's and the streets' sitters wear.
const ids = ['mahoney_patrick_1835', 'reynolds_mary_1904_maid', 'child_boy_1904'];
const gltfs = new Map();
for (const id of ids) gltfs.set(id, await loader.parseAsync(geometryOnly(await fs.readFile(new URL(id + '.lod3.glb', folder))), ''));
const idleOf = (g) => g.animations.find((c) => c.name === 'idle') ?? g.animations.find((c) => /^idle/.test(c.name));
const SEAT_UNDER_HIP_M = 0.09;   // fair-sitters-1933.js: the hip joint sits about this over the seat it rests on

// ── the seated frame is the whole figure's own pose ───────────────────────────────────────────
const bodies = new Map();
for (const id of ids) {
  const g = gltfs.get(id), idle = idleOf(g);
  const rig = () => { const r = clone(g.scene); const m = new THREE.AnimationMixer(r); m.clipAction(idle).play(); m.setTime(0); r.updateMatrixWorld(true); return { r, m }; };
  // The crowd's seat (crowd-body.js) and the whole figure's (human-life.js `bench`, as humans.js holds it).
  const A = rig(), B = rig();
  ok(seatPose(A.r), `${id}: the rig sits`);
  const life = createHumanLife({ id: `seat:${id}`, scene: B.r });
  const figure = new THREE.Group(); figure.add(B.r);
  for (let i = 0; i < 40; i++) { B.m.setTime(0); life.apply(1 / 30, { state: 'seated', root: figure, viewer: null, posture: { kind: 'bench', w: 1 } }); }
  figure.updateMatrixWorld(true);
  const w = (r, n) => r.getObjectByName(n).getWorldPosition(new THREE.Vector3());
  let worstLeg = 0;
  for (const n of ['pelvis', 'thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r', 'spine_03']) worstLeg = Math.max(worstLeg, w(A.r, n).distanceTo(w(B.r, n)));
  const headOff = w(A.r, 'head').distanceTo(w(B.r, 'head'));
  ok(worstLeg < 0.005, `${id}: pelvis, legs and spine where the whole figure's bench puts them (worst ${(worstLeg * 1000).toFixed(1)} mm)`);
  ok(headOff < 0.02, `${id}: and the head, but for the whole figure's breath and gaze (${(headOff * 1000).toFixed(1)} mm)`);
  ok(Math.abs(w(A.r, 'thigh_l').y - SEAT_HIP_M) < 0.005, `${id}: the hip joint SEAT_HIP_M over the seat's reference (${w(A.r, 'thigh_l').y.toFixed(3)} m)`);
  // The whole figure's surface in the bench pose: every point its meshes draw.
  const surface = [];
  const v = new THREE.Vector3();
  B.r.traverse((o) => {
    if (!o.isMesh || o.visible === false || !o.geometry?.attributes?.position) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m || m.visible === false || /eyes__|_eyes_/.test(`${m.name} ${o.name}`)) return;
    if (o.isSkinnedMesh) o.skeleton.update();
    for (let i = 0; i < o.geometry.attributes.position.count; i++) { o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld); surface.push([v.x, v.y, v.z]); }
  });
  // The shared bodies, with and without their seated frame, as Full and the phones' details make them.
  const body = buildCrowdBody(g, { cell: CLUSTER_M.full, seat: true });
  const plain = buildCrowdBody(g, { cell: CLUSTER_M.full, seat: false });
  ok(body.seatFrame === WALK_FRAMES + 1 + body.runFrames && plain.seatFrame === -1, `${id}: the seated frame comes after the rest, only when asked (frame ${body.seatFrame})`);
  ok(body.hipY > 0.5 && body.hipY < 1.05 && body.hipY === plain.hipY, `${id}: the standing hip height is the body's own (${body.hipY.toFixed(3)} m)`);
  const half = body.vat.image.data, n = body.reps;
  const frame = (f, b = body) => { const d = b.vat.image.data, out = []; for (let r = 0; r < b.reps; r++) { const o = (f * b.reps + r) * 4; out.push([THREE.DataUtils.fromHalfFloat(d[o]), THREE.DataUtils.fromHalfFloat(d[o + 1]), THREE.DataUtils.fromHalfFloat(d[o + 2])]); } return out; };
  const seat = frame(body.seatFrame), idle0 = frame(WALK_FRAMES);
  // Every other frame is the very one the plain body has: the seat adds, it changes nothing.
  ok(Buffer.from(half.buffer, 0, n * (WALK_FRAMES + 1 + body.runFrames) * 8).equals(Buffer.from(plain.vat.image.data.buffer, 0, n * (WALK_FRAMES + 1 + body.runFrames) * 8)), `${id}: the walk and idle frames are unchanged`);
  // The silhouette: head, knees forward, feet down, the seat under the thighs.
  const sil = (pts) => {
    let head = -Infinity, knee = -Infinity, feet = Infinity, under = Infinity;
    for (const [x, y, z] of pts) {
      head = Math.max(head, y);
      if (Math.abs(x) < 0.2 && y > -0.1) knee = Math.max(knee, z);
      if (z > 0.2) feet = Math.min(feet, y);
      if (Math.abs(x) < 0.15 && z > -0.05 && z < 0.2) under = Math.min(under, y);
    }
    return { head, knee, feet, under };
  };
  const near = sil(surface), far = sil(seat);
  const off = Math.max(...['head', 'knee', 'feet', 'under'].map((k) => Math.abs(near[k] - far[k])));
  ok(off < 0.045, `${id}: the baked seated frame's head, knees, feet and seat are the whole figure's within a cluster cell (worst ${(off * 100).toFixed(1)} cm)`);
  // Sitting on it: the seat's top is SEAT_UNDER_HIP_M under the hip. Behind the knees and between the
  // hips, what goes below it? Before: the standing body set down to the hip (FAR_HIP_M) put its legs there.
  const top = SEAT_HIP_M - SEAT_UNDER_HIP_M;
  const kneeZ = Math.min(...['l', 'r'].map((s) => w(A.r, `calf_${s}`).z));
  const through = (pts) => pts.filter(([x, y, z]) => Math.abs(x) < 0.22 && z < kneeZ - 0.1 && y < top - 0.05).length / pts.length;
  const sunk = idle0.map(([x, y, z]) => [x, y + SEAT_HIP_M - body.hipY, z]);
  const now = through(seat), was = through(sunk);
  ok(now < 0.02, `${id}: sitting on the seat: ${(now * 100).toFixed(1)}% of the body below it behind the knees`);
  ok(was > 0.1, `${id}: (before: the standing body set into the seat put ${(was * 100).toFixed(0)}% of its points through it)`);
  log.push({ check: 'seat', body: id, reps: n, worstJointMm: +(worstLeg * 1000).toFixed(2), silhouetteCm: +(off * 100).toFixed(2),
    seatedHeight: +(far.head - far.feet).toFixed(3), throughSeatShare: +now.toFixed(4), throughSeatShareBefore: +was.toFixed(4),
    vatBytes: body.vatBytes, vatBytesWithoutSeat: plain.vatBytes });
  bodies.set(id, body);
  plain.geometry.dispose(); plain.vat.dispose();
}

// ── where a seated person is: their row's seat, or their whole figure's posture ─────────────────
ok(seatedAt({ seatY: 0.42 }, 0) === 0.42, "a source's seated row sits at its seat's reference");
ok(seatedAt({ actor: { posture: { kind: 'bench', w: 1 }, standY: 0.5 } }, 0.5) === 0.5, 'a figure held on a bench sits at its standY');
ok(seatedAt({ actor: { posture: { kind: 'sit', w: 1 } } }, 0.1) === 0.1, 'one sat on the ground, on the ground');
const feet = seatedAt({ actor: { posture: { kind: 'bench_feet', w: 1 }, life: { dims: { hipY: 0.93 }, sink: 0.45 } } }, 0);
ok(Math.abs(feet - (0.93 - 0.45 - SEAT_HIP_M)) < 1e-9, `one sat with the feet planted, the hip where the posture holds it (${feet.toFixed(2)} m)`);
for (const q of [null, { kind: 'stand', w: 1 }, { kind: 'kneel', w: 1 }, { kind: 'lie', w: 1 }, { kind: 'bench', w: 0.2 }, { kind: 'bench', w: 1, motion: {} }])
  ok(seatedAt({ actor: { posture: q } }, 0) === null, `not seated: ${JSON.stringify(q)}`);
ok(POSTURES.bench.planted === 'seat', 'the whole figure on a bench stands on its seat (human-life.js)');

// ── the 1933 fair's sitters: a crowd row's seat is where its whole figure stands ─────────────────
{
  const rows = [];
  for (let i = 0; i < 12; i++) rows.push(['bench', 40 + i * 3, 10, 0.86, 90], ['chair', 40 + i * 3, 16, 0.82, 0], ['table', 40 + i * 4, 24, 0.76, 0]);
  const humans = { createActor: (inst) => ({ inst, root: { removeFromParent() {} }, update() {}, dispose() {}, place() {} }) };
  const ground = () => 176.2;
  const sit = createFairSitters({ humans, tier: 'full', rows, ground, group: { add() {} } });
  const listed = new Map(sit.outdoors({ e: 55, n: 15 }, 400, 1e4).map((o) => [o.person.replace(/^sit1933:/, ''), o]));
  ok(listed.size > 10 && [...listed.values()].every((o) => Number.isFinite(o.seat) && o.seat > o.y), `every crowd row gives its seat's reference, over its sunk height (${listed.size} rows)`);
  sit.update(0.1, { position: { x: 55, y: 1.6, z: -15 } });
  ok(sit.figures.length > 0, `whole figures made near (${sit.figures.length})`);
  for (const a of sit.figures) {
    const o = listed.get(a.inst.id.replace(/^sitter:/, ''));
    ok(o && o.seat === a.standY, `${a.inst.id}: the crowd row's seat is its whole figure's standY (${o?.seat?.toFixed(3)} / ${a.standY.toFixed(3)})`);
  }
  sit.dispose();
}

// ── layouts and bytes: Full carries a seated picture; the phones' details keep their bytes ──────
const full = cardLayout('full'), fullBefore = { ...full, poses: full.poses - 1, cols: (full.poses - 1) * CARD_YAWS };
ok(full.seat === full.frames.length && full.poses === full.frames.length + 1, `Full has a seated picture after its walk (pose ${full.seat} of ${full.poses})`);
ok(full.frames.slice(1).join() === '0,1,2,3,4,5,6,7', "and the walk's eight are where they were");
for (const [tier, opts] of [['balanced', { compact: true }], ['light', { compact: true }], ['full', { compact: true }], ['full', { maxTexture: 2048 }]]) {
  const lay = cardLayout(tier, { run: true, ...opts });
  ok(lay.seat === 0 && lay.poses === 3, `${tier}${opts.compact ? ' on the memory diet' : opts.maxTexture ? ' on a narrow GPU' : ''}: no seated picture, the three poses`);
  const [cw, ch] = CARD_CELL[tier];
  for (const rows of [1, 13, 20]) ok(cardAtlasBytes(lay, rows) === Math.round((24 * cw * rows * ch * 4 + 24 * (cw >> 1) * rows * (ch >> 1) * 4) * 4 / 3), `${tier}: ${rows} dresses' atlas the bytes it was`);
}
const atlasGrowth13 = cardAtlasBytes(full, 13) - cardAtlasBytes(fullBefore, 13);
ok(atlasGrowth13 > 0 && atlasGrowth13 < 1.5 * 1048576, `Full pays ${(atlasGrowth13 / 1048576).toFixed(2)} MiB of atlas for 13 dresses' seated pictures`);
const vatPer = [...bodies.values()].map((b) => b.vatBytes);

// ── the layer ──────────────────────────────────────────────────────────────────────────────────
async function layerTrial(tier, compact = false) {
  const asset = ids[0];
  const assets = { acquire: () => Promise.resolve(gltfs.get(asset)), release() {} };
  const renders = [];
  const renderer = {
    getRenderTarget: () => null, getClearColor: (c) => c, getClearAlpha: () => 0, setRenderTarget() {}, setClearColor() {},
    render(scene, cam) { const m = scene.children[0]?.material; renders.push({ y: cam.position.y, frame: m?.userData?.uFrame?.value, mask: m?.userData?.uMaskPass?.value }); },
  };
  const days = { outdoors: () => [], get when() { return { date: '1904-07-11', hour: 14 }; }, get handedBack() { return 0; } };
  // A seated source row (as fair-sitters-1933.js lists one), one in the middle tier and one a card;
  // and a built figure held on a bench past its range, and one sat on the ground.
  const seatRef = 0.42, hipStand = bodies.get(asset).hipY;
  const row = (person, n) => ({ person, asset_id: asset, far: true, at: { e: 0, n, heading_deg: 90 }, y: seatRef + SEAT_HIP_M - 0.93, seat: seatRef });
  const rows = [row('sit-mid', 60), row('sit-far', 200)];
  const actor = (id, e, n, posture, standY) => ({ id, personId: id, e, n, heading: 180, standY, posture, state: 'seated', inRange: false, instance: { scene: '1904', appearance: { asset_id: asset } } });
  const bench = actor('bench-mid', 6, 70, { kind: 'bench', w: 1, to: 1 }, 0.5), ground = actor('ground-far', -8, 240, { kind: 'sit', w: 1, to: 1 }, null);
  const humans = { actors: [bench, ground], assets, shown: true };
  const layer = crowd.createCrowd({ renderer, humans, days, tier, compact, scene: '1904', heightAt: () => 0 });
  layer.addSource({ outdoors: () => rows.map((r) => ({ ...r, d: r.at.n })) });
  const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 3000);
  camera.position.set(0, 1.6, 0); camera.lookAt(0, 1.6, -100); camera.updateMatrixWorld();
  for (let i = 0; i < 240; i++) { layer.update(1 / 60, camera, { e: 0, n: 0 }); if (i % 20 === 0) await new Promise((r) => setImmediate(r)); }
  const sample = layer.sample(10);
  const by = (k) => sample.find((s) => s.key === k);
  const census = layer.census();
  // The middle bodies: frame and height of each instance by where it is.
  const mids = [];
  layer.group.traverse((o) => {
    if (!o.isInstancedMesh || !o.geometry.attributes.iA) return;
    const m4 = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); m4.decompose(p, q, sc); mids.push({ e: p.x, n: -p.z, y: p.y, scale: sc.y, frame: o.geometry.attributes.iA.getX(i), blend: o.geometry.attributes.iA.getZ(i) }); }
  });
  const cardsMesh = layer.group.getObjectByName('crowd_cards');
  const cards = [];
  for (let i = 0; i < (cardsMesh?.geometry.instanceCount ?? 0); i++) {
    const g = cardsMesh.geometry.attributes;
    cards.push({ e: g.iPos.getX(i), n: -g.iPos.getZ(i), y: g.iPos.getY(i), scale: g.iCell.getX(i), pose: [...g.iPose.array.slice(i * 4, i * 4 + 4)] });
  }
  const at = (list, e, n) => list.find((c) => Math.hypot(c.e - e, c.n - n) < 0.5);
  const out = { tier, layer, census, by, mids, cards, at, renders, seatRef, hipStand, bench, ground };
  return out;
}

// T-4319 round 7: every detail off the memory diet sits (Light and Balanced on a desktop turned down).
for (const tier of ['full', 'balanced', 'light']) {
  const t = await layerTrial(tier);
  const body = bodies.get(ids[0]);
  const lay = cardLayout(tier);
  const T = tier[0].toUpperCase() + tier.slice(1);
  ok(t.census.cardPoses?.seat === lay.seat && lay.seat > 0, `${T}'s layer bakes a seated picture (${JSON.stringify(t.census.cardPoses)})`);
  ok(t.census.seated === 4, `all four seated people are seated (${t.census.seated})`);
  for (const k of ['sit-mid', 'sit-far', 'bench-mid', 'ground-far']) ok(t.by(k)?.seat === 'seat', `${k}: on the seated frame (${JSON.stringify(t.by(k))})`);
  const mid = t.at(t.mids, 0, 60);
  ok(mid && mid.frame === body.seatFrame && mid.blend === 0, `the seated row in the middle tier is on the seated frame (${mid?.frame}), held`);
  ok(mid && Math.abs(mid.y - t.seatRef) < 1e-6, `at its seat's reference, where its whole figure stands (${mid?.y.toFixed(3)} m): the hip there, as the whole figure's, at the hand-over`);
  const bm = t.at(t.mids, 6, 70);
  ok(bm && bm.frame === body.seatFrame && Math.abs(bm.y - 0.5) < 1e-6, `a figure held on a bench, past its range, sits on its bench (frame ${bm?.frame}, ${bm?.y.toFixed(3)} m)`);
  const far = t.at(t.cards, 0, 200), gf = t.at(t.cards, -8, 240);
  for (const [name, c, ref] of [['the far seated row', far, t.seatRef], ['one sat on the ground, far', gf, 0]]) {
    ok(c && c.pose[1] === lay.seat && c.pose[2] === 1 && c.pose[3] === 0, `${name} is the seated picture (${c && c.pose.join()})`);
    ok(c && Math.abs(c.y - (ref - SEAT_CARD_DROP_M * c.scale)) < 1e-5, `stood SEAT_CARD_DROP_M under its seat, as the picture was baked (${c?.y.toFixed(3)} m)`);
  }
  const lowered = t.renders.filter((r) => Math.abs(r.y - (1 - SEAT_CARD_DROP_M)) < 1e-6);
  ok(lowered.length === 2 * CARD_YAWS && lowered.every((r) => r.frame === body.seatFrame), `the seated pictures are baked from the body's seated frame, lower in the cell (${lowered.length} cells, frame ${lowered[0]?.frame})`);
  ok(t.renders.filter((r) => r.frame === body.seatFrame).length === 2 * CARD_YAWS, 'and only they');
  // Projected height of a seated adult (head over the feet, the hanging shins included) at 4K and 1080p.
  const sh = log.find((r) => r.body === ids[0]).seatedHeight, px = (d, rows) => (sh / (2 * d * Math.tan((62 * Math.PI) / 360))) * rows;
  for (const d of [30, 50, 70, 110]) log.push({ check: 'seated-cost', tier, metres: d, seatedPx4k: +px(d, 2160).toFixed(1), seatedPx1080: +px(d, 1080).toFixed(1),
    drawn: d < crowd.MID[tier][0] ? 'whole figure' : d < crowd.MID[tier][1] ? 'middle body on its seated frame' : 'seated card' });
  t.layer.dispose();
}
// On the memory diet (every phone, every weak computer) at any detail: a standing body set to the hip.
for (const tier of ['balanced', 'light', 'full']) {
  const t = await layerTrial(tier, true);
  ok(t.census.cardPoses?.seat === 0 && t.census.cardPoses?.poses === 3, `${tier} on the memory diet: no seated picture, three poses`);
  ok(t.census.seated === 4, `${tier}: the same four seated (${t.census.seated})`);
  for (const k of ['sit-mid', 'sit-far', 'bench-mid', 'ground-far']) ok(t.by(k)?.seat === 'sunk', `${tier} ${k}: a standing body set into the seat (${t.by(k)?.seat})`);
  const mid = t.at(t.mids, 0, 60);
  ok(mid && mid.frame === WALK_FRAMES && Math.abs(mid.y - (t.seatRef + SEAT_HIP_M - 0.93)) < 1e-6, `${tier}: the seated row stands set down as fair-sitters-1933.js gives it (${mid.y.toFixed(3)} m)`);
  const bench = t.by('bench-mid'), hip = t.hipStand;
  ok(bench && bench.yd != null && Math.abs(bench.yd - (0.5 + SEAT_HIP_M - hip * 1)) < 0.06, `${tier}: a figure held on a bench is set into it to the hip, not stood on it at full height (${bench?.yd} m)`);
  const sat = t.by('ground-far');
  ok(sat && sat.yd != null && Math.abs(sat.yd - (SEAT_HIP_M - hip * 1)) < 0.06 && sat.y === 0, `${tier}: one sat on the ground likewise, held there frame after frame (${sat?.yd} m over ground ${sat?.y})`);
  ok(t.renders.every((r) => Math.abs(r.y - 1) < 1e-6), `${tier}: no picture baked lower: the atlas is the one it was`);
  t.layer.dispose();
}
const addedOffDiet = (tier) => { const l = cardLayout(tier), d = cardLayout(tier, { compact: true }); return +((cardAtlasBytes(l, 13) - cardAtlasBytes(d, 13)) / 1048576).toFixed(3); };
log.push({ check: 'memory', fullAtlasMiBAdded13: +(atlasGrowth13 / 1048576).toFixed(3), balancedAtlasMiBAdded13OffDiet: addedOffDiet('balanced'), lightAtlasMiBAdded13OffDiet: addedOffDiet('light'), memoryDietAtlasMiBAdded: 0,
  fullVatBytesAddedPerBody: [...bodies.entries()].map(([id, b]) => ({ id, bytes: b.vatBytes - log.find((r) => r.body === id).vatBytesWithoutSeat })),
  vatAddedOnMemoryDiet: 0, vatBytesWithSeat: vatPer });
for (const b of bodies.values()) { b.geometry.dispose(); b.vat.dispose(); }
for (const row of log) console.log(JSON.stringify(row));
console.log(`test_crowd_seated: PASS (${checks} checks)`);
