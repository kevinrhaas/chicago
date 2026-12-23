// SPDX-License-Identifier: GPL-3.0-or-later
// T-4560. Measure the collarbones relative to the moving chest, with the
// actual idle and walk clips playing. Keep the eyes steady and the hands
// available to the task layer as the rest pose changes.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { gltfLoader, geometryOnly } from './horse_walk_v2.mjs';

const here = new URL('../', import.meta.url);
const three = new URL('renderers/web/vendor/three-0.185.1/three.module.js', here).href;
registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: three, shortCircuit: true } : next(s, c) });
const T = await import('three');
const { createHumanLife, clearGestures } = await import('../renderers/web/js/human-life.js');
const loader = await gltfLoader();
const read = path => readFile(new URL(path, here));
const { outfits } = JSON.parse(await read('data/humans/visitor_person.json'));
const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
const range = a => Math.max(...a) - Math.min(...a);
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
function correlation(x, y) {
  const mx = mean(x), my = mean(y);
  const a = x.map(v => v - mx), b = y.map(v => v - my);
  return dot(a, b) / Math.sqrt(dot(a, a) * dot(b, b));
}

async function rig(asset, clip = 'idle', id = 'waiting', start = 0) {
  clearGestures();
  const bytes = await read('assets/humans/web/' + asset + '.lod1.glb');
  const { scene, animations } = await loader.parseAsync(geometryOnly(bytes), '');
  const root = new T.Group(), mixer = new T.AnimationMixer(scene);
  root.add(scene);
  const B = {};
  scene.traverse(o => { if (o.isBone) B[o.name] = o; });
  const action = mixer.clipAction(animations.find(a => a.name === clip));
  action.time = start;
  action.play();
  mixer.update(0);
  const life = createHumanLife({ id, age: 35, scene });
  const point = b => b.getWorldPosition(new T.Vector3());
  const q = b => b.getWorldQuaternion(new T.Quaternion());
  // For the small angles here, 2x the quaternion vector gives radians.
  // Figure right is -X; positive extension opens the chest.
  const extension = delta => -2 * delta.x * 180 / Math.PI;
  const chestRest = q(B.spine_03);
  const shoulder = side => point(B['upperarm_' + side]).sub(point(B['clavicle_' + side]))
    .applyQuaternion(q(B.spine_03).invert()).applyQuaternion(chestRest);
  const forward = point(B.eye_l).lerp(point(B.eye_r), .5);
  forward.z += 20;
  life.attend(forward, 60);
  const tick = (opts = {}, dt = 1 / 30) => {
    life.unwind();
    mixer.update(dt);
    const left = shoulder('l'), right = shoulder('r');
    const authored = B.spine_02.quaternion.clone();
    const pitch = q(B.spine_03);
    life.apply(dt, { root, naturalStanding: clip === 'idle_natural_v1', ...opts });
    const l = shoulder('l').sub(left), r = shoulder('r').sub(right);
    return {
      rise: 500 * (l.y + r.y), draw: 500 * (l.z + r.z), difference: 1000 * (l.y - r.y),
      worldRise: 500 * (point(B.upperarm_l).y + point(B.upperarm_r).y - 2 * point(B.pelvis).y),
      height: 1000 * (point(B.head).y - point(B.pelvis).y),
      pitch: extension(pitch.invert().premultiply(q(B.spine_03))),
      written: extension(authored.invert().premultiply(B.spine_02.quaternion)),
      clip: -Math.sin(action.time * Math.PI / 2), head: point(B.head), left: point(B.upperarm_l),
    };
  };
  return { tick, life };
}
function sample(rig, opts = {}, seconds = 14) {
  for (let i = 0; i < 90; i++) rig.tick(opts);
  const rows = Array.from({ length: 30 * seconds }, () => rig.tick(opts));
  return key => rows.map(row => row[key]);
}

for (const [year, sex, outfit] of [
  [1812, 'female', 'working'], [1835, 'male', 'teamster'], [1871, 'female', 'day_dress_1871'],
  [1893, 'female', 'blouse'], [1904, 'male', 'long_coat'], [1933, 'male', 'fair_shirt'],
]) {
  const { asset } = outfits[year][sex].find(o => o.id === outfit);
  const rows = sample(await rig(asset, 'idle', String(year)));
  const rise = rows('rise'), draw = rows('draw');
  assert(range(rise) > 1.5 && range(rise) < 8, year + ' subtle shoulder travel in mm');
  assert(mean(rise) < -.4 && mean(draw) > .4, year + ' shoulders hang down and forward');
  assert(range(rows('difference')) > .5, year + ' weight shifts break the symmetry');
  assert(range(rows('height')) < 8, year + ' head stays level relative to the hips');
  assert(correlation(rise, rows('pitch')) > .85, year + ' collarbones follow the opening chest');
  assert(correlation(rows('worldRise'), rows('pitch')) > .85, year + ' shoulders lift on intake in world Y');
}

// play() samples the incoming clip before life.bind during a LOD change.
// A peak or trough at that moment must not become the new neutral.
const asset = 'bardwell_otis_1835';
const offsets = [];
for (const start of [0, 1, 3]) {
  const natural = sample(await rig(asset, 'idle_natural_v1', 'waiting', start), {}, 8);
  assert(range(natural('written')) < .7, 'do not double the authored chest movement');
  assert(correlation(natural('clip'), natural('worldRise')) > .9, 'shoulders follow the authored breath');
  offsets.push(mean(natural('rise')));
}
assert(range(offsets) < .1, 'same shoulder height over two full cycles regardless of entry phase');

for (const opts of [{ busy: true }, { state: 'seated' }, { state: 'working' }, { posture: { kind: 'bench', w: 1 } }]) {
  const task = sample(await rig(asset), opts, 5);
  assert(range(task('rise')) < .001 && range(task('draw')) < .001, 'keep the task shoulder anchors');
  assert(range(task('written')) > .15, 'breathing continues while occupied');
}
const still = sample(await rig(asset), { posture: { kind: 'lie', w: 1 } }, 4);
assert.equal(range(still('written')), 0, 'a lifeless pose stays still');
const walk = sample(await rig(asset, 'walk'), { state: 'walking', gait: { weight: 1, speed: 1.3, pelvisYaw: .07 } }, 6);
assert(Math.abs(mean(walk('rise'))) < 1 && range(walk('rise')) > 1, 'walking sheds the resting slope and keeps breathing');

const actor = await rig(asset);
const free = sample(actor, {}, 6);
const prev = actor.tick();
actor.life.carry({ kind: 'bucket', mode: 'hand', kg: 8, hold: { side: 'l' } });
const held = actor.tick({ busy: true, naturalStanding: true }, 0);
assert(prev.left.distanceTo(held.left) < 1e-6 && prev.head.distanceTo(held.head) < 1e-6, 'hold a paused frame');
const loaded = sample(actor, {}, 6);
assert(range(loaded('rise')) < .6 * range(free('rise')), 'shoulders brace under load');
console.log('T-4560 human breathing, shoulder motion and interactions across six eras: PASS');
