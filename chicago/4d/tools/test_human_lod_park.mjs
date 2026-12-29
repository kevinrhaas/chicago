// SPDX-License-Identifier: GPL-3.0-or-later
// T-3439: a figure's distance levels are kept, parked, for a swap back, so walking about her
// never reloads her GLB, re-uploads her pictures, regrows her hair or recompiles her
// programs. Runs the actual HumanActor (humans.js) with real THREE roots; only the asset
// store and the body build are stand-ins. Also checks Settings > Show > People on the
// actual layer: hidden, nobody is updated or picked and a seated driver is hidden too.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { HairBudget } from '../renderers/web/js/human-hair-dynamics.js';
import { createApproachPlanner } from '../renderers/web/js/human-approach.js';
// T-4323: the sun's shade on a figure (no imports of its own).
import { figureTakesShade, shadeFigure } from '../renderers/web/js/figure-shade.js';
import { createHumanExpression, createExpressionPool, expressionTestScope } from './human_expression_test_scope.mjs';
const THREE = await import(process.env.C4D_THREE_MODULE
  ? pathToFileURL(process.env.C4D_THREE_MODULE).href
  : new URL('../renderers/web/vendor/three-0.185.1/three.module.js', import.meta.url).href);
const source = fs.readFileSync(new URL('../renderers/web/js/humans.js', import.meta.url), 'utf8');
const { humanHoldsEye } = expressionTestScope(source, THREE);
const slice = (from, to) => {
  const start = source.indexOf(from), end = source.indexOf(to, start);
  assert.ok(start >= 0 && end > start, `humans.js: ${from}`);
  return source.slice(start, end).replace(/^export /gm, '');
};
const constants = slice('export const HUMAN_TIERS', '\n/**\n * The LOD to draw');
const actorSource = slice('export function chooseHumanLod(', '\nconst verbOf') + slice('const verbOf', '\n/**\n * Refcounted')
  + slice('const PROXY_GEOMETRY', '\n/**\n * THE ENGINE.');
const stubLife = () => ({ bound: true, bind() { return true; }, apply() {}, nod() {} });
const stubActions = () => ({ bound: true, bind() { return true; }, apply() {}, takeNod() { return false; } });
// T-3493: an older face's lids rest lower (human-skin.js restingLid); lift the real one.
const skin = fs.readFileSync(new URL('../renderers/web/js/human-skin.js', import.meta.url), 'utf8');
const lidSource = skin.match(/export const AGE = [^;]+;/)[0] + '\n' + skin.match(/export function restingLid\([\s\S]*?\n\}/)[0];
const restingLid = new Function(`${lidSource.replace(/^export /gm, '')}\nreturn restingLid;`)();
const stubGait = () => ({ bound: true, bind() { return true; }, apply() {}, speed: 1.3, pace: 1 });
const stubSkirt = () => null;
// T-3523: a soldier's musket hand (human-garrison.js); these figures carry nothing.
const stubGarrisonCarry = () => null;
// T-3553: the 18+ jaunts' fight motions (human-fight.js) handed to the hands; these figures fight nothing.
// T-4455: teardown lets go of moved eyes shared between figures; the stand-in bodies have none.
const stubReleaseSeatedEyes = () => {};
// T-4306: the wrist-share layer (human-joints.js); these stand-in bodies have no arms.
// T-4325: the kept world matrices (human-world-matrices.js); the stand-in bodies keep none.
const stubKeepWorld = () => 0;
const stubJoints = () => ({ bound: false, bind() { return false; }, apply() { return 0; }, unwind() {} });
const [HumanActor, buildTurnStats] = new Function('THREE', 'createHumanLife', 'createHumanActions', 'createHumanGait', 'createHumanSkirt', 'enuToWorld', 'restingLid', 'garrisonCarry', 'fightMotions', 'createHumanExpression', 'createExpressionPool', 'releaseSeatedEyes', 'figureTakesShade', 'shadeFigure', 'createHumanJoints',
  'rememberWorldMatrices', 'rememberWorldMatrix', 'keepJointVolume',
  `${constants}\n${actorSource}\nreturn [HumanActor, buildTurnStats];`)(THREE, stubLife, stubActions, stubGait, stubSkirt,
  (e, n, h, out) => out.set(e, h, -n), restingLid, stubGarrisonCarry, null, createHumanExpression, createExpressionPool, stubReleaseSeatedEyes,
  figureTakesShade, shadeFigure, stubJoints, stubKeepWorld, stubKeepWorld,
  // T-4306: what a bent joint keeps of its thickness (human-joint-volume.js); no skin here to keep it for.
  () => {});

// The asset store, counting what is parsed and let go.
const acquired = [], released = [];
const assets = {
  acquire(id, lod) { acquired.push(lod); return Promise.resolve({ lod }); },
  release(id, lod) { released.push(lod); },
};
let built = 0;
class TestActor extends HumanActor {
  build(gltf, lod) {
    built++;
    const scene = new THREE.Group();
    scene.name = `lod${lod}`;
    const mixer = new THREE.AnimationMixer(scene);
    const clip = new THREE.AnimationClip('idle', 2, []);
    return { lod, scene, meshes: [], faces: [], mixer, clips: new Map([['idle', clip]]), hair: null,
      action: null, oneShot: null, assetId: this.instance.appearance.asset_id };
  }
}
const instance = { id: 'hi_test', person_id: 'p_test', scene: '1904',
  placement: { local_e: 0, local_n: 0, heading_deg: 0 }, behaviour: { state: 'standing' },
  lod: { policy: 'auto' }, appearance: { asset_id: 'test_asset' } };
const actor = new TestActor({ instance, assets });

await actor.setLod(1);
const first1 = actor.body;
await actor.setLod(0);
const first0 = actor.body;
assert.equal(actor.parked.get(1), first1, 'the level left behind is parked, not let go');
assert.deepEqual(released, [], 'a swap lets go of nothing');
assert.equal(first1.scene.parent, null, 'a parked level is out of the scene');
// Back and forth across the 8 m band, as a visitor walking about her does.
for (let i = 0; i < 5; i++) { await actor.setLod(1); await actor.setLod(0); }
assert.deepEqual(acquired, [1, 0], 'each level is parsed once however often the band is crossed');
assert.equal(built, 2, 'each level is built (cloned, varied, haired) once');
assert.equal(actor.body, first0, 'the swap back draws the same body');
assert.equal(actor.counters.reused, 10);
assert.equal(actor.body.scene.parent, actor.root);
assert.equal(actor.root.children.filter((c) => /^lod/.test(c.name)).length, 1, 'one level drawn at a time');
assert.ok(actor.body.action?.isRunning(), 'the reused level plays its clip again');

// Every level is kept while in range: a courtyard walk spans three bands.
await actor.setLod(2);
assert.deepEqual([...actor.parked.keys()].sort(), [0, 1], 'levels 0 and 1 both stay parked under level 2');
await actor.setLod(0); await actor.setLod(2);
assert.deepEqual(acquired, [1, 0, 2], 'a walk across three bands parses each level once');
assert.deepEqual(released, []);

// A tier that no longer allows a level lets it go (Light draws 2 and 3 only).
actor.tier = 'light';
actor.update(.05, new THREE.Vector3(0, 0, 22));   // light's LOD2 band ends at 25 m (T-3463)
assert.equal(actor.parked.size, 0, 'Light lets go of parked levels 0 and 1');
assert.deepEqual(released.slice().sort(), [0, 1]);
actor.tier = 'full';

// Unused for PARK_S, a parked level is let go.
await actor.setLod(1);
actor.update(1, new THREE.Vector3(0, 0, 15));
assert.equal(actor.parked.size, 1);
const PARK_S = Number(constants.match(/PARK_S = (\d+)/)[1]);
actor.update(PARK_S + 1, new THREE.Vector3(0, 0, 15));
assert.equal(actor.parked.size, 0, 'a level unused for PARK_S is let go');
assert.deepEqual(released.slice().sort(), [0, 1, 2]);

// Out of draw range, every parked level goes; dispose lets go of the rest.
await actor.setLod(2);
assert.equal(actor.parked.size, 1);
actor.recheck = 0;
actor.update(.05, new THREE.Vector3(0, 0, 500));
assert.equal(actor.inRange, false);
assert.equal(actor.parked.size, 0, 'out of range, parked levels are let go');
actor.dispose();
assert.deepEqual(released.slice().sort(), acquired.slice().sort(), 'every level parsed is let go once per parse');
assert.equal(acquired.length, released.length, 'every parse is let go');

// T-3572: levels are built in turn, nearest figure first, and a level no longer wanted by its
// turn is not built at all (its parse is let go). Several asked in one frame wait for the pump.
{
  const order = [];
  class QueuedActor extends TestActor { build(gltf, lod) { order.push(this.id); return super.build(gltf, lod); } }
  const make = (id, distance) => { const a = new QueuedActor({ instance: { ...instance, id, person_id: id }, assets }); a.distance = distance; return a; };
  const far = make('far', 30), close = make('close', 5), mid = make('mid', 15), dropped = make('dropped', 1);
  const builtBefore = built, releasedBefore = released.length;
  const jobs = [far.setLod(2), close.setLod(2), mid.setLod(2), dropped.setLod(2)];
  await Promise.resolve(); await Promise.resolve();
  assert.equal(built, builtBefore, 'nothing is built in the task that asked for it');
  dropped.wanted = 3;   // gone past the next band before its turn came
  await Promise.all(jobs);
  assert.deepEqual(order, ['close', 'mid', 'far'], 'the nearest figure is built first; one no longer wanted is not built');
  assert.equal(dropped.body, null);
  assert.equal(released.length - releasedBefore, 1, 'the dropped level\'s parse is let go');
  for (const a of [far, close, mid, dropped]) a.dispose();
}

// T-3639: a build is its steps (buildSteps); a frame takes steps until BUILD_SLICE_MS, and the
// figure under way keeps its turn when a nearer one is asked for meanwhile.
{
  const log = [];
  const busy = (ms) => { const t = performance.now(); while (performance.now() - t < ms); };
  class StepActor extends HumanActor {
    *buildSteps(gltf, lod) {
      for (let i = 0; i < 4; i++) { busy(4); log.push({ id: this.id, i, t: performance.now() }); if (i < 3) yield; }
      return TestActor.prototype.build.call(this, gltf, lod);
    }
  }
  const make = (id, distance) => { const a = new StepActor({ instance: { ...instance, id, person_id: id }, assets }); a.distance = distance; return a; };
  const far = make('far_steps', 60);
  const first = far.setLod(3);
  await new Promise((r) => setTimeout(r, 5));
  while (!log.length) await new Promise((r) => setTimeout(r, 1));
  const near = make('near_steps', 2);
  const second = near.setLod(3);
  await Promise.all([first, second]);
  assert.deepEqual(log.map((x) => x.id), [...Array(4).fill('far_steps'), ...Array(4).fill('near_steps')], 'the figure under way finishes before a nearer one starts');
  const gaps = log.slice(1).map((x, i) => x.t - log[i].t);
  assert.ok(gaps.filter((g) => g > 8).length >= 2, `one build is spread over frames (gaps ${gaps.map((g) => g.toFixed(0)).join(', ')} ms)`);
  assert.ok(far.body && near.body, 'both are built');
  assert.equal(HumanActor.prototype.build.length, 2, 'build() stays the whole build, for the harness and subclasses');
  for (const a of [far, near]) a.dispose();
}

// Settings > Show > People, on the actual layer.
const layerSource = slice('export function createHumanLayer(', '\n/**\n * THE SCENE PATH.');
let updates = 0;
class LayerActor {
  constructor({ instance: inst, identity, person, hairBudget = null, expressionPool = null }) {
    Object.assign(this, { instance: inst, identity, person, id: inst.id, personId: inst.person_id,
      root: new THREE.Group(), proxy: new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1)), body: {}, inRange: true, e: 0, n: 0 });
    this.proxy.userData.actor = this;
    this.root.add(this.proxy);
    this.hairBudget = hairBudget;
    this.emotion = createHumanExpression({ id: inst.id, scene: this.root, pool: expressionPool ?? createExpressionPool() });
    hairBudget?.register(this);
  }
  update() { updates++; }
  dispose() { this.emotion.dispose(); this.hairBudget?.unregister(this); this.root.removeFromParent(); }
}
// T-4293: the layer reads the camera's track (human-approach.js) and may prepare levels ahead.
const createLayer = new Function('THREE', 'HumanActor', 'createHumanAssets', 'humanRoleCard', 'HUMAN_TIERS', 'DRAW_M', 'HairBudget', 'createExpressionPool', 'humanHoldsEye',
  'createApproachPlanner', 'PREFETCH_TIERS', 'PREFETCH_MAX', 'chooseHumanLod', /* T-3553 */ 'releaseSkinLight', /* T-4323 */ 'layFigure', /* T-4325 */ 'createUnseen',
  `${layerSource}\nreturn createHumanLayer;`)(THREE, LayerActor, () => ({}), () => null, { full: [0] }, 140, HairBudget, createExpressionPool, humanHoldsEye,
  // T-4323: no contact layer here (figure-contact.js); laying a figure on the ground does nothing.
  createApproachPlanner, ['full', 'balanced'], 3, () => -1, () => {}, () => false, () => ({ aim() {}, unseen: () => false }));
const layer = createLayer({ assets: {} });
const standing = layer.add({ id: 'hi_a', person_id: 'p_a', interaction: { selectable: true } }, { person: { id: 'p_a' } });
standing.root.position.set(0, 0, -5);
const driver = new LayerActor({ instance: { id: 'hi_b', person_id: 'p_b' }, identity: { kind: 'person' } });
const otherDriver = new LayerActor({ instance: { id: 'hi_c', person_id: 'p_c' }, identity: { kind: 'person' } });
layer.withhold('p_b', { externalActor: driver });
const camera = new THREE.PerspectiveCamera();
layer.group.updateMatrixWorld(true);
assert.ok(layer.pickAt(null, camera), 'shown, a figure is picked');
layer.update(.05, camera); assert.equal(updates, 1);
assert.equal(layer.setShown(false), false);
assert.equal(layer.group.visible, false);
assert.equal(driver.root.visible, false, 'a seated driver is hidden with the people');
layer.withhold('p_c', { externalActor: otherDriver });
assert.equal(otherDriver.root.visible, false, 'a driver seated while people are hidden is hidden too');
layer.update(.05, camera); assert.equal(updates, 1, 'hidden, nobody is updated (and so nobody loads)');
assert.equal(layer.pickAt(null, camera), null, 'hidden, nobody is picked');
layer.setShown(true);
assert.equal(driver.root.visible && otherDriver.root.visible && layer.group.visible, true);
layer.update(.05, camera); assert.equal(updates, 2);
// T-3639: a figure's pieces skinned to the same bones share one skeleton (human-skeletons.js),
// and every piece skins exactly as it did on its own.
{
  const { shareSkeletons, sameSkeleton } = await import(new URL('../renderers/web/js/human-skeletons.js', import.meta.url).href);
  const root = new THREE.Group();
  const hip = new THREE.Bone(), knee = new THREE.Bone(), extra = new THREE.Bone();
  hip.add(knee); knee.add(extra); root.add(hip);
  hip.position.set(0, 1, 0); knee.position.set(0, -0.5, 0.1); extra.position.set(0.1, -0.4, 0);
  root.updateMatrixWorld(true);
  const inv = (bones) => bones.map((b) => b.matrixWorld.clone().invert());
  const piece = (bones, inverses, bind = new THREE.Matrix4()) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 0, 0, 0.5, 0], 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0, 0, 0, 0, 1, 0, 0, 0], 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0], 4));
    const m = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial());
    m.bind(new THREE.Skeleton(bones, inverses.map((x) => x.clone())), bind);
    root.add(m);
    return m;
  };
  const two = [hip, knee];
  const body = piece(two, inv(two));
  const shirt = piece(two, inv(two), new THREE.Matrix4().makeTranslation(0, 0.01, 0));
  const coat = piece(two, inv(two));
  const tails = piece([hip, knee, extra], inv([hip, knee, extra]));
  const odd = inv(two); odd[1].elements[13] += 1e-3;
  const shifted = piece(two, odd);
  const cards = new THREE.SkinnedMesh(body.geometry, body.material); cards.bind(shirt.skeleton, shirt.bindMatrix); root.add(cards);
  const pieces = [body, shirt, coat, tails, shifted, cards];
  const skin = (m) => { m.skeleton.update(); return [...m.skeleton.boneMatrices]; };
  hip.rotation.z = 0.4; knee.rotation.x = -0.7; root.updateMatrixWorld(true);
  const before = pieces.map(skin), invBefore = pieces.map((m) => m.bindMatrixInverse.clone());
  const shirtOwn = shirt.skeleton;
  const r = shareSkeletons(root);
  assert.deepEqual(r, { meshes: 6, before: 5, after: 3 }, 'five skeletons become three: same bones and binds, extra bones, other binds');
  assert.equal(shirt.skeleton, body.skeleton); assert.equal(coat.skeleton, body.skeleton); assert.equal(cards.skeleton, body.skeleton, 'strand cards bound to a piece follow it');
  assert.notEqual(tails.skeleton, body.skeleton, 'a skeleton with more bones keeps its own');
  assert.notEqual(shifted.skeleton, body.skeleton, 'inverse binds that differ in one number keep their own');
  assert.ok(sameSkeleton(body.skeleton, shirtOwn), 'what was shared equals what it replaced');
  assert.equal(shirtOwn.boneTexture, null);
  pieces.forEach((m, i) => {
    assert.deepEqual(skin(m), before[i], `${i}: the bone matrices are the same numbers`);
    assert.ok(m.bindMatrixInverse.equals(invBefore[i]), `${i}: each piece keeps its own bind`);
  });
  assert.match(source, /shareSkeletons\(scene\);\n    const mixer = new THREE\.AnimationMixer\(scene\);/, 'build() shares skeletons last, after the hair, hat and garrison are bound');
}
// T-3553 (owner, 2026-11-28, cloud play: a man "looked like a box of triangles here for about
// 20 secs"): a figure whose wanted level is not worked yet is drawn at a coarser allowed level
// that is ready meanwhile, and the level wanted takes its place when it comes (the interim parked).
{
  let finish;
  const lod0 = new Promise((r) => { finish = r; });
  const got = [], gone = [];
  const store = {
    ready: (id, lod) => lod === 3,
    acquire(id, lod) { got.push(lod); return lod === 0 ? lod0 : Promise.resolve({ lod }); },
    release(id, lod) { gone.push(lod); },
  };
  const a = new TestActor({ instance: { ...instance, id: 'hi_interim', person_id: 'p_interim' }, assets: store });
  a.update(.05, new THREE.Vector3(0, 0, 4));            // 4 m off: wants level 0
  assert.equal(a.wanted, 0); assert.equal(a.interim, 3, 'the ready coarser level is asked for meanwhile');
  for (let i = 0; i < 20 && !a.body; i++) await new Promise((r) => setTimeout(r, 20));
  assert.equal(a.body?.lod, 3, 'drawn at once at the ready level, not left to the crowd');
  a.update(.05, new THREE.Vector3(0, 0, 4));
  a.update(.05, new THREE.Vector3(0, 0, 11.9));
  assert.equal(a.wanted, 0, 'an interim inside the close band cannot demote an active full request');
  a.update(.05, new THREE.Vector3(0, 0, 9));
  assert.deepEqual(got, [0, 3], 'asked once each, however many frames pass');
  finish({ lod: 0 });
  for (let i = 0; i < 20 && a.body.lod !== 0; i++) await new Promise((r) => setTimeout(r, 20));
  assert.equal(a.body.lod, 0, 'the level wanted takes its place');
  assert.equal(a.parked.get(3)?.lod, 3, 'the interim is parked for a swap back, as any level drawn');
  // One whose wanted level is ready already is built at it, with no interim.
  const b = new TestActor({ instance: { ...instance, id: 'hi_ready', person_id: 'p_ready' }, assets: { ...store, ready: () => true, acquire: (id, lod) => Promise.resolve({ lod }) } });
  b.update(.05, new THREE.Vector3(0, 0, 4));
  assert.equal(b.interim, undefined, 'no interim when the wanted level is ready');
  a.dispose(); b.dispose();
  assert.deepEqual(gone.slice().sort(), [0, 3], 'both levels are let go on dispose');
}
// T-4325. The close source becomes ready before the queue gets to
// the temporary body. Only build the requested body, release both inputs.
{
  const released = [], fitted = [];
  let ready = false;
  const store = {
    ready: (id, lod) => ready || lod === 3,
    acquire: (id, lod) => Promise.resolve({ lod }),
    release: (id, lod) => released.push(lod),
  };
  const a = new TestActor({ instance, assets: store });
  a.build = (gltf, lod) => { fitted.push(lod); return TestActor.prototype.build.call(a, gltf, lod); };
  a.update(.05, new THREE.Vector3(0, 0, 4));
  assert.equal(a.interim, 3);
  ready = true;
  await a.pending;
  assert.equal(a.body?.lod, 0);
  assert.deepEqual(fitted, [0]);
  a.dispose();
  assert.deepEqual(released.slice().sort(), [0, 3]);
}
// T-4293 (H07): the order is the figure's rank (nearest VISIBLE first, sooner for one the camera is
// about to meet), a build nobody wants is let go before its first step, a stale build under way
// gives up its turn, and a level prepared ahead is parked for the camera's arrival or taken over.
{
  const order = [];
  const tick = () => new Promise((r) => setTimeout(r, 5));
  class RankActor extends TestActor { build(gltf, lod) { order.push(this.id); return super.build(gltf, lod); } }
  const make = (id, distance, rank) => {
    const a = new RankActor({ instance: { ...instance, id, person_id: id }, assets }); a.distance = distance;
    if (rank != null) a.approach = { rank }; return a;
  };
  // Behind the camera at 5 m (rank 45), in view at 15 m (15), about to be met at 25 m (9).
  const behind = make('behind', 5, 45), ahead = make('ahead', 15, 15), meeting = make('meeting', 25, 9), plain = make('plain', 20);
  buildTurnStats(true);
  const jobs = [behind.setLod(2), ahead.setLod(2), meeting.setLod(2), plain.setLod(2)];
  const gone = make('gone', 1, 1), goneJob = gone.setLod(2);
  await Promise.resolve(); await Promise.resolve();
  gone.wanted = 3;
  await Promise.all([...jobs, goneJob]);
  assert.deepEqual(order, ['meeting', 'ahead', 'plain', 'behind'], 'built by rank: the one about to be met, then the visible, then the one behind; no rank is its distance');
  assert.equal(gone.body, null);
  assert.ok(buildTurnStats().cancelled >= 1, 'a build no longer wanted is let go before its first step, and counted');

  // A level prepared ahead is built, parked, and drawn by the band's crossing with no new build.
  const builtBefore = built;
  const p = make('prepared', 14, 14);
  await p.setLod(1);
  p.inRange = true; p.prefetchKeep = true;
  const pre = p.prefetch(0);
  assert.ok(pre, 'a nearer level is prepared ahead');
  assert.equal(p.prefetch(0), pre, 'asked twice, it is prepared once');
  await pre;
  assert.equal(p.parked.get(0)?.prefetched, true, 'parked, marked as prepared ahead');
  assert.equal(p.body.lod, 1, 'the level drawn is unchanged until the camera arrives');
  await p.setLod(0);
  assert.equal(p.body.lod, 0); assert.equal(p.counters.prefetchUsed, 1, 'the crossing draws the prepared level');
  assert.equal(built - builtBefore, 2, 'levels 1 and 0, each built once');

  // One still under way when the band is crossed is taken over, not built again.
  const q = make('taken', 14, 14);
  await q.setLod(1);
  q.inRange = true; q.prefetchKeep = true;
  const builtQ = built;
  q.prefetch(0);
  const swap = q.setLod(0);
  await swap;
  assert.equal(q.body.lod, 0); assert.equal(q.counters.prefetchTaken, 1, 'the crossing takes over the level under way');
  assert.equal(built - builtQ, 1, 'built once');

  // Turned away from before its turn: let go, never built, its parse released.
  const r = make('turned', 14, 14);
  await r.setLod(1);
  r.inRange = true; r.prefetchKeep = true;
  const builtR = built, releasedR = released.length;
  const job = r.prefetch(0);
  r.prefetchKeep = false;
  assert.equal(await job, null, 'a level prepared for a camera that turned away is let go');
  assert.equal(built - builtR, 0, 'and never built');
  assert.equal(released.length - releasedR, 1, 'its parse is released');
  assert.equal(r.parked.has(0), false);

  // Light prepares nothing beyond its own levels.
  const l = make('light', 14, 14);
  l.tier = 'light';
  assert.equal(l.prefetch(0), null, 'a level the tier does not draw is never prepared');
  for (const a of [behind, ahead, meeting, plain, gone, p, q, r, l]) a.dispose();
  await tick();
}

// T-4293: a build under way that goes stale gives up its turn to the next in the order.
{
  const log = [];
  const busy = (ms) => { const t = performance.now(); while (performance.now() - t < ms); };
  class StepActor extends HumanActor {
    *buildSteps(gltf, lod) {
      for (let i = 0; i < 4; i++) { busy(4); log.push({ id: this.id, i }); if (i < 3) yield; }
      return TestActor.prototype.build.call(this, gltf, lod);
    }
  }
  const make = (id, distance) => { const a = new StepActor({ instance: { ...instance, id, person_id: id }, assets }); a.distance = distance; return a; };
  buildTurnStats(true);
  const far = make('stale_steps', 1);   // nearer than the fresh one: only being stale sends it back
  const first = far.setLod(3);
  while (!log.length) await new Promise((r) => setTimeout(r, 1));
  far.wanted = 2;               // gone stale under way (its figure is now wanted at another level)
  const near = make('fresh_steps', 2);
  const second = near.setLod(3);
  await Promise.all([first, second]);
  const firstFresh = log.findIndex((x) => x.id === 'fresh_steps');
  const staleAfter = log.slice(firstFresh).filter((x) => x.id === 'stale_steps').length;
  assert.ok(firstFresh > 0 && firstFresh < 4 && staleAfter > 0, `the stale build gave up its turn (${log.map((x) => x.id[0] + x.i).join(' ')})`);
  assert.ok(buildTurnStats().preempted >= 1, 'counted');
  assert.equal(far.body, null, 'the stale level is not drawn');
  assert.equal(near.body?.lod, 3);
  for (const a of [far, near]) a.dispose();
}

// Turn back while the distant model is still being acquired. Its completion
// must not replace the close-up that the camera needs again.
{
  let finish;
  const releases = [];
  const delayed = new TestActor({ instance, assets: {
    acquire(id, lod) {
      if (lod === 0) return Promise.resolve({ lod });
      return new Promise(resolve => { finish = () => resolve({ lod }); });
    },
    release(id, lod) { releases.push(lod); },
  } });
  await delayed.setLod(0);
  const close = delayed.body;
  delayed.update(.05, new THREE.Vector3(0, 0, 20));
  const pending = delayed.pending;
  assert.equal(delayed.wanted, 1);
  delayed.update(.05, new THREE.Vector3(0, 0, 3));
  finish();
  await pending;
  assert.equal(delayed.lod, 0, 'a late distant model never interrupts the close-up');
  assert.equal(delayed.body, close);
  assert.deepEqual(releases, [1]);
  delayed.dispose();
}
console.log('PASS: distance levels are parked and reused, let go outside the tier, after PARK_S, out of range and on dispose; built in turn, nearest first; People hidden hides, stops and unpicks every figure and driver; the pieces of a figure share their skeletons, and a build is taken in steps across frames (T-3639); built by rank, stale builds let go or preempted, levels prepared ahead parked, taken over or let go (T-4293)');
