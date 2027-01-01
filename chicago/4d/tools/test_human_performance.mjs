#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Real portable people, CPU poses with no browser or audio device.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { createEncounterCamera } from '../renderers/web/js/encounter-camera.js';
import { MARKS } from '../renderers/web/js/encounter-repertoire.js';
import { OFFER_MARKS, offerProp } from '../renderers/web/js/human-offer.js';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';
import { beginPerformance, canPerform, performanceScore, GESTURES, DELIVERIES } from '../renderers/web/js/human-performance.js';

const root = new URL('../', import.meta.url);
const three = new URL('renderers/web/vendor/three-0.185.1/', root);
const hooks = registerHooks({ resolve(spec, ctx, next) {
  if (spec === 'three') return { url: new URL('three.module.js', three).href, shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), three).href, shortCircuit: true };
  return next(spec, ctx);
} });
const THREE = await import(new URL('three.module.js', three));
const { HumanActor, SKIRT_CLEAR_M } = await import('../renderers/web/js/humans.js');
const { createDowntownEncounters } = await import('../renderers/web/js/downtown-encounters.js');
const { createCrowd } = await import('../renderers/web/js/crowd.js');
const { warmBeforeDraw } = await import('../renderers/web/js/program-warm.js');
const { pointInPolygon } = await import('../renderers/web/js/back-yards.js');
hooks.deregister();
const loader = await gltfLoader();
const V = THREE.Vector3;
const text = 'Mind the step. There now, follow the road to the river.';
const model = performanceScore({ text });
assert.equal(model.track.reviewed, false);
assert(model.track.closures.length && model.beats.length > 1);
assert.equal(performanceScore({ text, voiced: true }).track, null);
assert.deepEqual(performanceScore({ text, delivery: 'constructor', gesture: '__proto__' }), model);
for (const who of [null, { disposed: true }, { indoors: true }, { jauntHost: true }, { posture: { kind: 'fallen' } }, { posture: { kind: 'lie' } }]) {
  assert(!canPerform(who));
  const idle = beginPerformance(who);
  idle.listen(); idle.attend(.4); idle.speak({ text }); idle.sync({ time: .35 }); idle.end();
  assert(!idle.active);
}

// Simulate native interim pulses as well as a continuous microphone
// meter. The nod follows a pause, never a hot microphone or a breath.
for (const rate of [15, 24, 60]) {
  const actor = { id: 'visitor-turn', state: 'standing' };
  const p = beginPerformance(actor);
  const phase = (seconds, value) => {
    let low = Infinity, high = -Infinity;
    for (let i = 0; i < Math.round(seconds * rate); i++) {
      if (value !== undefined) p.attend(value);
      const pose = p.advance(1 / rate);
      low = Math.min(low, pose.chin);
      high = Math.max(high, pose.chin);
      assert(!pose.hand && !pose.speaking && pose.look && !pose.offer);
      assert(Math.abs(pose.yaw) < .01, 'no idle glance while the visitor has the floor');
    }
    return { low, high };
  };
  assert(phase(1.5, .05).low >= 0, 'quiet room');
  p.attend(.8);
  assert(phase(1.2, 0).low >= 0, 'one short sound');
  assert(phase(4, .35).low >= 0, 'continuous input');
  assert(phase(.2, 0).low >= 0, 'within-phrase pause');
  phase(.5, .35);
  const gap = phase(1.1, 0);
  assert(gap.low < -2.6 && gap.high > .45, 'a dip and recovery');
  phase(.3, .5);
  assert(phase(1.5, 0).low > -.1, 'no bobbing with short successive breaks');
  p.attend(.25);
  phase(.25);
  p.attend(.25);
  assert(phase(1.2).low < -2.6, 'a gap between native word groups');
  phase(.4, .5);
  p.attend(null);
  assert(phase(1).low > -.1, 'no belated acknowledgement after cancellation');
  phase(.5, .25);
  p.end();
  p.attend(.8);
  assert(!p.active);
  const rest = p.advance(.1);
  assert(!rest.look && !rest.speaking);
  for (let i = 0; i < 9; i++) p.advance(.1);
  assert([rest.chin, rest.tilt, rest.lean, rest.brow].every(x => Math.abs(x) < .001));
}
console.log('Microphone listening, measured pause and cancellation at 15, 24 and 60 Hz: PASS');

// Switch speakers without first returning to the walk. Read the projected
// head marker and eyes, since camera.zoom alone can hide a stale matrix.
{
  const screen = { innerWidth: 1280, innerHeight: 800 };
  const camera = new THREE.PerspectiveCamera(55, 1.6, .05, 300);
  const lens = createEncounterCamera(camera, screen);
  const frame = (metres, reduced = false) => {
    camera.position.set(0, 1.63, metres);
    camera.lookAt(0, 1.42, 0);
    camera.updateMatrixWorld();
    for (let i = 0; i < (reduced ? 1 : 16); i++) lens.update(1 / 30, metres, reduced);
    const y = height => (1 - new V(0, height, 0).project(camera).y) * screen.innerHeight / 2;
    const marker = y(1.56 + .39), eyes = y(1.63);
    assert(marker > 30 && marker < eyes);
    assert(eyes < screen.innerHeight * .38, 'eyes stay clear of a bottom sheet');
    const expected = camera.zoom / Math.tan(camera.fov * Math.PI / 360);
    assert(Math.abs(camera.projectionMatrix.elements[5] - expected) < 1e-8);
  };
  frame(6);
  assert(camera.zoom > 3.9);
  frame(1.6);
  assert(camera.zoom < 1.1);
  frame(3);
  for (let i = 0; i < 16; i++) lens.update(1 / 30, null, false);
  assert(!lens.active && !camera.view.enabled && camera.zoom === 1);
  screen.innerWidth = 390; screen.innerHeight = 780;
  camera.fov = 94; camera.aspect = .5;
  camera.updateProjectionMatrix();
  const walk = camera.projectionMatrix.clone();
  frame(2.8, true);
  assert(camera.zoom === 1 && camera.view.offsetY > 0);
  frame(6, true);
  lens.update(0, null, true);
  assert(!lens.active && !camera.view.enabled && walk.equals(camera.projectionMatrix));
  frame(2.8);
  lens.update(0, 2.8, false, true);
  assert(!lens.active && !camera.view.enabled && walk.equals(camera.projectionMatrix));
}
console.log('Speaker changes, reduced motion and normal camera recovery: PASS');

async function rig(asset, scene, { tier = 'full', lod = 0 } = {}) {
  const instance = { id: 'testing', scene, appearance: { asset_id: asset }, lod: { policy: 'fixed', fixed: 0 },
    placement: { local_e: 0, local_n: 0, heading_deg: 0, anchor: 'terrain' }, animation: { clip: 'idle', loop: true, phase: 0 },
    behaviour: { state: 'standing' }, display: 'shown' };
  const actor = new HumanActor({ instance, tier, assets: { release() {} } });
  const world = new THREE.Group(), camera = new V(.3, 1.6, -2.4);
  world.add(actor.root);
  const show = async lod => {
    const bytes = await fs.readFile(new URL('assets/humans/web/' + asset + '.lod' + lod + '.glb', root));
    instance.lod.fixed = lod;
    actor.show(actor.build(await loader.parseAsync(geometryOnly(bytes), ''), lod));
  };
  const tick = (dt = 1/30) => { actor.update(dt, camera); world.updateMatrixWorld(true); };
  const bones = () => actor.body.meshes.find(m => m.skeleton?.bones?.length).skeleton.bones;
  const bone = name => bones().find(b => b.name === name);
  const at = name => bone(name).getWorldPosition(new V());
  await show(lod);
  return { actor, tick, at, bone, bones, show, camera };
}

// A 1933 visitor stood facing 176 degrees with the player due north. Use
// the animated rig so an instant snap or a turn discarded on update fails.
{
  const { actor, tick } = await rig('bardwell_otis_1835', '1835');
  actor.extraId = 'extra:m:fair1933-stand_1933_121';
  actor.heading = 176;
  actor.place();
  tick();
  const visitor = { e: 0, n: 2.45 };
  const meet = () => beginPerformance(actor, { visitor });
  const error = (from, to) => Math.abs(((to - from + 540) % 360) - 180);
  const step = frames => {
    for (let i = 0; i < frames; i++) {
      const from = actor.heading;
      tick();
      assert(error(from, actor.heading) < 8);
      assert.deepEqual([actor.e, actor.n], [0, 0]);
    }
  };
  const first = meet();
  assert.equal(actor.heading, 176);
  step(60);
  assert(error(actor.heading, 0) < .5);
  first.end();
  step(9);
  assert(error(actor.heading, 0) > 1 && error(actor.heading, 176) > 1);
  const again = meet();
  step(60);
  assert(error(actor.heading, 0) < .5);
  again.end();
  step(60);
  assert(error(actor.heading, 176) < .5 && !actor.path);
  const interrupted = meet();
  actor.turnTo(270);
  const order = actor.path;
  interrupted.end();
  meet().end();
  assert.equal(actor.path, order);
  actor.dispose();
}
console.log('Standing guest faces the visitor, returns and yields to a new order: PASS');

async function gestures(asset, scene, hz, behind = false) {
  const { actor, tick, at, bones } = await rig(asset, scene);
  const performance = beginPerformance(actor);
  if (behind) actor.actions.setPose('behind');
  for (let i = 0; i < hz; i++) tick(1 / hz);
  const joints = bones().filter(b => /^(hand|upperarm|lowerarm)_[lr]$/.test(b.name));
  const prev = joints.map(b => b.quaternion.clone());
  let max = 0, where = '', jaw = 0;
  const offers = {};
  for (const [i, gesture] of Object.keys(GESTURES).entries()) {
    const delivery = Object.keys(DELIVERIES)[i % 4];
    performance.speak({ text, gesture, delivery, emotion: 'sad', duration: 2.5, target: { e: -8, n: 3 } });
    assert.equal(actor.emotion.snapshot().expression, 'sad');
    let ahead = 0;
    for (let frame = 1; frame <= 3 * hz; frame++) {
      tick(1 / hz);
      const p = performance.pose;
      const hand = at('hand_' + p.side), sh = at('upperarm_' + p.side);
      ahead = Math.max(ahead, sh.z - hand.z);
      jaw = Math.max(jaw, actor.actions.mouth.snapshot().jaw_deg);
      joints.forEach((b, j) => {
        const d = prev[j].angleTo(b.quaternion) * 180 / Math.PI;
        if (d > max) { max = d; where = gesture + ' ' + b.name + ' f' + frame; }
        prev[j].copy(b.quaternion);
      });
      assert(bones().every(b => b.quaternion.toArray().every(Number.isFinite)));
      if (frame === hz) {
        const held = JSON.stringify(p);
        tick(0);
        assert.equal(JSON.stringify(p), held, 'a held frame freezes pose');
      }
    }
    offers[gesture] = Math.round(ahead * 100);
    assert(!performance.pose.speaking && !actor.actions.mouth.state().said, 'caption releases mouth');
  }
  console.log(asset, hz, 'Hz, largest arm step', max.toFixed(1), where, 'reach (cm)', JSON.stringify(offers), 'jaw', jaw);
  assert(jaw > 5 && jaw <= 12);
  assert(!(actor.actions.mended + (actor.counters.mended ?? 0)));
  assert(max < 20, 'no abrupt arm changes at 30 Hz: ' + where);
  assert(offers.offer > offers.explain + 3);
  assert(offers.point > offers.nod + 8);
  performance.end();
  for (let i = 0; i < 1.4 * hz; i++) tick(1 / hz);
  assert.equal(actor.conversation, null);
  actor.dispose();
}
await gestures('bardwell_otis_1835', '1835', 30);
await gestures('glessner_frances_m_1904', '1904', 30, true);
await gestures('child_boy_1812', '1812', 30);

// A gift stays in the free palm through a level change. A new reply or
// dismissal must not leave it on the old body or keep its draw alive.
{
  assert.equal(offerProp('constructor'), null);
  const { actor, tick, bone, show } = await rig('bardwell_otis_1835', '1835');
  const advance = (n = 30) => { for (let i = 0; i < n; i++) tick(); };
  const gift = { text, gesture: 'offer', intent: 'collect', state: { mark: 'guide' }, duration: 3 };
  const p = beginPerformance(actor);
  for (const mark of OFFER_MARKS) {
    p.speak({ ...gift, state: { mark } });
    advance();
    const prop = actor.root.getObjectByName('offered-' + mark);
    assert(prop?.visible, mark);
    assert.equal(prop.parent, bone('hand_' + p.pose.side));
    assert(prop.geometry.attributes.position.count > 0 && prop.material.opacity > .99);
    let freed = 0;
    for (const x of [prop.geometry, prop.material]) x.addEventListener('dispose', () => freed++);
    if (mark === 'guide') {
      const old = prop.parent;
      await show(1); tick();
      assert.notEqual(old, prop.parent);
      assert.equal(prop.parent, bone('hand_' + p.pose.side));
      assert(prop.visible);
      await show(0); tick();
    }
    advance(39);
    assert(!prop.visible);
    p.listen();
    assert(!prop.parent && freed === 2);
  }
  p.speak({ ...gift, intent: 'help' });
  advance();
  assert(!p.pose.offer);
  p.speak({ text, voiced: true, delivery: 'whisper', duration: 4 });
  actor.actions.mouth.say(.5, { exact: true });
  p.sync({ time: .7, duration: 4.1, level: .86 });
  tick();
  assert.equal(actor.actions.mouth.state().said, .5, 'the recording owns its mouth');
  assert(p.pose.chin < 0, 'softly, chin down');
  actor.actions.mouth.hush();
  p.speak(gift); advance();
  const m = actor.root.getObjectByName('offered-guide');
  const next = beginPerformance(actor);
  assert(!m.parent && !p.active && next.active);
  p.speak(gift); p.sync({ time: 1 }); p.listen(); p.end();
  advance();
  assert(!next.pose.speaking && !next.pose.offer);
  next.speak(gift); advance();
  actor.setIndoors(true);
  assert(!next.active && !actor.conversation && !actor.root.getObjectByName('offered-guide'));
  actor.setIndoors(false);
  const last = beginPerformance(actor);
  last.speak(gift); advance();
  const held = actor.root.getObjectByName('offered-guide');
  actor.dispose();
  assert(!held.parent && !last.active);
}

// Show a clue, receive it from the visitor, study it and pass it back.
// Measure the mark on the real wrist, including its face toward the viewer.
for (const [asset, scene, tier, lod, hz, mark] of [
  ['bardwell_otis_1835', '1835', 'full', 0, 30, 'paper'],
  ['glessner_frances_m_1904', '1904', 'balanced', 1, 24, 'card'],
  ['child_boy_1812', '1812', 'light', 3, 15, 'stone'],
]) {
  const { actor, tick, bone, at } = await rig(asset, scene, { tier, lod });
  if (asset.includes('frances')) actor.actions.setPose('behind');
  const p = beginPerformance(actor);
  const step = seconds => { for (let i = 0; i < Math.round(seconds * hz); i++) tick(1 / hz); };
  const prop = () => actor.root.getObjectByName('offered-' + mark);
  const item = MARKS[mark], state = Object.freeze({ mark, clue: true, collected: false });
  const clue = { text: item.hint, delivery: 'whisper', intent: 'help', gesture: 'beckon', state, duration: 5 };
  const witness = { text: item.reply, intent: 'witness', gesture: 'receive', emotion: 'concentration',
    state: Object.freeze({ ...state, collected: true }), duration: 4.6 };
  step(.9);
  for (const intent of ['help', 'inspect']) {
    p.speak({ ...clue, intent });
    step(1.2);
    const shown = prop();
    assert(shown?.visible && shown.material.opacity === 1);
    const start = shown.getWorldPosition(new V()), offset = shown.position.clone();
    const normal = new V(0, 1, 0).transformDirection(shown.matrixWorld);
    assert(normal.dot(new V(0, 1.63, -2.45).sub(start).normalize()) > .18, 'show the marked face');
    step(1.25);
    assert(shown.visible && shown.position.equals(offset), 'the clue stays on the palm');
    assert(shown.getWorldPosition(new V()).z > start.z + .045, 'draw the clue back in');
    p.listen(); step(.8);
    assert(!shown.parent);
  }
  p.speak({ ...witness, voiced: true });
  let received, first, read, last, prior;
  for (let i = 1; i <= hz * 4.5; i++) {
    p.sync({ time: i / hz, duration: witness.duration });
    tick(1 / hz);
    const m = prop();
    if (!m?.visible) continue;
    received ??= m;
    assert(m === received && m.parent === bone('hand_' + p.pose.side));
    if (prior) assert.equal(i, prior + 1, 'one continuous examination');
    prior = i;
    last = { wrist: at(m.parent.name), distance: m.position.length(), pitch: p.pose.pitch };
    first ??= last;
    if (Math.abs(p.pose.phase - .5) < .03) read = last;
  }
  for (const end of [first, last]) {
    assert(end.distance > read.distance * 1.7, 'clear the fingers both ways');
    assert(end.wrist.z < read.wrist.z - .055 && end.wrist.y < read.wrist.y - .04);
  }
  assert(read.pitch < -22 && last.pitch > -4 && !received.visible);
  p.speak({ text: item.thanks, gesture: 'nod', intent: 'returned', emotion: 'smile', duration: 4.5, state: witness.state });
  step(3.95);
  assert(!received.parent && !prop() && p.pose.chin < -2 && p.pose.lean > 1.5, 'thanks for bringing word back');
  for (const turn of [{ ...clue, young: true }, { ...clue, state: witness.state }, { ...clue, state: { mark } },
    { ...witness, state }, { ...witness, young: true }, { ...witness, intent: 'reading' }, { ...witness, state: null }]) {
    p.speak(turn);
    assert(!p.pose.offer, 'no prop outside the exchange');
  }
  p.speak(witness); step(1.35);
  const interrupted = prop();
  assert(interrupted?.visible);
  actor.actions.hold('rest'); tick(1 / hz);
  assert(!interrupted.parent);
  actor.actions.hold(null); step(.8);
  assert(!prop() && p.pose.speaking, 'no second appearance after the hand is released');
  actor.dispose();
}
console.log('Clue presentation, receipt, examination, hand back and acknowledgement: PASS');

// Answer without abandoning a grip or moving seated or busy hands.
for (const mode of ['reduced', 'fixed', 'work', 'seat', 'grip', 'walk']) {
  const { actor, tick } = await rig('bardwell_otis_1835', '1835');
  if (mode === 'fixed') actor.actions.hold('rest');
  if (mode === 'work') { actor.setState('working'); actor.setTask('inspect'); }
  if (mode === 'seat') actor.setState('seated');
  if (mode === 'walk') actor.setState('walking');
  if (mode === 'grip') actor.handsOn = { r: [-.23, 1.1, .32], l: [.23, 1.1, .32], axis: [1, 0, 0] };
  const p = beginPerformance(actor, { reducedMotion: mode === 'reduced' });
  for (let i = 0; i < 45; i++) {
    p.attend(i < 20 ? .5 : 0);
    tick();
    assert(!p.pose.hand && !p.pose.lean && !p.pose.open, mode + ' keeps the hands and torso free');
    if (mode === 'reduced') assert(!p.pose.chin && !p.pose.turn && !p.pose.tilt && !p.pose.brow);
  }
  p.attend(null);
  for (const [intent, gesture] of [['help', 'beckon'], ['collect', 'offer'], ['witness', 'receive']]) {
    p.speak({ text, intent, gesture, state: { mark: 'wood', clue: true, collected: intent !== 'help' }, duration: 4 });
    for (let i = 0; i < 36; i++) tick();
    assert(p.pose.speaking && !p.pose.hand && !actor.root.getObjectByName('offered-wood'), mode);
    if (mode === 'reduced') assert(!p.pose.lean && !p.pose.turn && !p.pose.tilt && !p.pose.brow && !p.pose.expressive);
  }
  actor.dispose();
}

// Switching arms can consume a whole short gift line. The visitor should
// see one continuous offer, even just after a point with the other hand.
// Check the direction and the *real* wrist in a fixed carry on all tiers.
for (const [tier, lod, hz] of [['full', 0, 60], ['balanced', 1, 24], ['light', 2, 15], ['light', 3, 15]]) {
  const { actor, tick, at, bone } = await rig('bardwell_otis_1835', '1835', { tier, lod });
  const p = beginPerformance(actor);
  const step = seconds => { for (let i = 0; i < Math.round(seconds * hz); i++) tick(1 / hz); };
  const point = e => p.speak({ text, gesture: 'point', duration: 2, target: { e, n: 1.5 } });
  const gift = { text, gesture: 'offer', intent: 'collect', state: { mark: 'card' }, duration: 1.4 };
  step(.5);
  p.speak(gift); step(.85);
  const preferred = p.pose.side;
  p.listen(); step(1);
  point(preferred === 'r' ? -6 : 6); step(1);
  const raised = p.pose.side;
  assert.notEqual(raised, preferred);
  p.speak(gift);
  let frames = 0, last = -1;
  for (let i = 0; i < 1.6 * hz; i++) {
    tick(1 / hz);
    const prop = actor.root.getObjectByName('offered-card');
    if (!prop?.visible) continue;
    assert(!frames || i === last + 1, 'one unbroken handoff');
    assert.equal(prop.parent, bone('hand_' + raised));
    last = i; frames++;
  }
  assert(frames > .4 * hz, tier + ' short offer');
  if (tier === 'light') assert(!actor.emotion.admitted);
  for (const side of ['l', 'r']) {
    const x = side === 'l' ? 1 : -1;
    actor.actions.setCarry({ side, wrist_from_shoulder: [.045*x, -.45, .17], elbow_pole: [.7*x, -.1, -.7],
      fingers: [0, -.1, 1], palm: [-x, 0, 0], curl: .72 });
    p.listen(); step(.8);
    const held = at('hand_' + side);
    p.attend(.5); step(.24); p.attend(.5); step(.59);
    assert(held.distanceTo(at('hand_' + side)) < .001, 'the grip is fixed through a listening nod');
    p.attend(null);
    point(-x*6); step(1);
    assert(p.pose.hand < .01 && p.pose.yaw * x > 35, 'look without indicating the wrong way');
    assert(held.distanceTo(at('hand_' + side)) < .001);
    point(x*6); step(1);
    const arm = p.pose.side;
    assert(arm !== side && (at('hand_' + arm).x - at('upperarm_' + arm).x) * x > .15);
    p.speak(gift); step(.8);
    assert.equal(actor.root.getObjectByName('offered-card')?.parent, bone('hand_' + arm));
    assert(held.distanceTo(at('hand_' + side)) < .001);
    p.speak({ text: MARKS.card.reply, intent: 'witness', gesture: 'receive', state: { mark: 'card', collected: true }, duration: 4.6 });
    step(2);
    assert.equal(actor.root.getObjectByName('offered-card')?.parent, bone('hand_' + arm));
    assert(held.distanceTo(at('hand_' + side)) < .001, 'only the free hand receives the card');
    actor.actions.setCarry(null);
  }
  actor.dispose();
}
console.log('Human performance, interrupts, lips, keepsakes and protected poses: PASS');

// A full-length turn has room to recover the hand between phrases.
// Watch the real skin, including the light tier's existing lids. Recorded
// speech drives its own mouth, even as the speaker asks a question.
for (const [asset, scene, tier, lod, hz] of [
  ['bardwell_otis_1835', '1835', 'full', 0, 30],
  ['glessner_frances_m_1904', '1904', 'balanced', 1, 24],
  ['child_boy_1812', '1812', 'light', 1, 15],
]) {
  const { actor, tick, at, bone, camera } = await rig(asset, scene, { tier, lod });
  // Carry both fitted iris axes with the real bones while the head moves.
  const model = actor.body.scene;
  model.updateWorldMatrix(true, true);
  const eyes = ['eye_l', 'eye_r'].map(bone).map(b => ({
    b, axis: new V(...model.userData.chiEyeForward[b.name]).transformDirection(model.matrixWorld)
      .applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion()).invert()),
  }));
  const gazeError = () => Math.max(...eyes.map(({ b, axis }) => axis.clone().applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion()))
    .angleTo(camera.clone().sub(at(b.name))) * 180 / Math.PI));
  const p = beginPerformance(actor);
  const step = seconds => { for (let i = 0; i < Math.round(seconds * hz); i++) tick(1 / hz); };
  tick();
  if (tier !== 'light') {
    for (let i = 0; i < 400 && !actor.emotion.admitted; i++) await new Promise(resolve => setTimeout(resolve, 5));
    assert(actor.emotion.admitted, tier);
  }
  const skin = actor.body.faces.find(m => m.material.name === 'skin');
  const geometry = skin.geometry;
  const weight = key => skin.morphTargetInfluences[skin.morphTargetDictionary[key]];
  const story = 'Look down the street, there. There are two shops, just beyond that fence. Do you see the sign by the next one?';
  p.speak({ text: story, gesture: 'explain', duration: 9.4, voiced: true });
  actor.actions.mouth.say(.4, { exact: true });
  let raised = 0, down = 1, again = 0, aside = 0, brow = 0, gaze = 0;
  for (let i = 1; i < 9.3 * hz; i++) {
    const time = i / hz;
    p.sync({ time, duration: 9.4, level: .55 });
    tick(1 / hz);
    assert.equal(skin.geometry, geometry, 'one face through pauses');
    assert.equal(actor.emotion.composeBlink(1), 1);
    const hand = at('hand_' + p.pose.side), shoulder = at('upperarm_' + p.pose.side);
    const reach = shoulder.z - hand.z;
    if (time < 2) raised = Math.max(raised, reach);
    if (time > 2.6 && time < 3.3) down = Math.min(down, reach);
    if (time > 3.5 && time < 7.4) again = Math.max(again, reach);
    aside = Math.max(aside, Math.abs(p.pose.yaw));
    if (time > 8.7) {
      brow = Math.max(brow, tier === 'light' ? -actor.emotion.composeBlink(0) : weight('chiExprInnerBrow'));
      gaze = Math.max(gaze, gazeError());
    }
  }
  assert.equal(actor.actions.mouth.snapshot().said, .4, 'the recording still owns the jaw');
  assert(raised - down > .06 && again - down > .05, tier + ' rests and returns the wrist');
  assert(aside > 6, 'breaks eye contact during the speech');
  assert(brow > (tier === 'light' ? .035 : .32));
  assert.equal(actor.emotion.admitted, tier !== 'light');
  actor.actions.mouth.hush();
  p.listen(); step(.5);
  assert(Math.max(gaze, gazeError()) < 1.5, tier + ' returns both eyes to the visitor');
  assert(!p.pose.speaking && p.pose.brow > .25 && p.pose.chin > 1);
  p.listen(); step(1.75);
  assert(p.pose.brow < .12, 'duplicate stop does not restart the response');
  p.attend(0); step(.4);
  for (let i = 0; i < hz; i++) {
    p.attend(.5);
    tick(1 / hz);
    assert(p.pose.hand < .01 && !p.pose.speaking && skin.geometry === geometry);
  }
  assert(p.pose.lean > 2 && Math.abs(p.pose.tilt) > 2.5 && p.pose.brow > .1);
  const head = () => bone('head').getWorldQuaternion(new THREE.Quaternion());
  const up = head();
  step(.6);
  assert(p.pose.chin < -2 && up.angleTo(head()) > 2 * Math.PI / 180);
  assert(gazeError() < 1.5, tier + ' keeps eye contact through the nod');
  assert.equal(actor.actions.mouth.snapshot().said, null);
  p.attend(null);
  p.speak({ text, gesture: 'offer', intent: 'collect', state: { mark: 'wood' }, emotion: 'smile', duration: 5 });
  p.attend(.8); // a late microphone event cannot interrupt the speaker
  step(1);
  assert(actor.root.getObjectByName('offered-wood')?.visible);
  step(2.6);
  assert(!actor.root.getObjectByName('offered-wood')?.visible && p.pose.hand < .05 && p.pose.speaking);
  p.listen(); step(.65);
  assert.equal(actor.emotion.snapshot().expression, 'smile');
  assert(p.pose.chin < -2, 'a small nod after the statement');
  p.speak({ text: story, duration: 9.4 });
  step(.5); p.listen(); step(.65);
  assert(p.pose.chin < -2, 'an interrupted question gets no expectant hold');
  p.end(); step(1.5);
  assert(!actor.emotion.admitted && !actor.conversation);
  actor.dispose();
}
console.log('Phrasing, question, listening and hand recovery across all tiers: PASS');

// A pedlar answering a question keeps the basket on its actual bail.
// Check the geometry in the fist and the rim against the animated cloth
// during a full work cycle, including at a phone's frame rate.
for (const [asset, tier, lod, hz] of [
  ['reynolds_mary_1904_maid', 'full', 0, 60],
  ['glessner_john_j_1904', 'light', 2, 15],
  ['glessner_frances_m_1904', 'light', 3, 15],
  ['child_girl_1904', 'light', 3, 15],
]) {
  const { actor, tick, at } = await rig(asset, '1904', { tier, lod });
  actor.setState('working');
  actor.setTask('basket');
  const p = beginPerformance(actor);
  p.speak({ text, gesture: 'point', target: { e: 6, n: 1 }, duration: 6 });
  let basket, high = -Infinity, low = Infinity;
  for (let i = 0; i < 5 * hz; i++) {
    tick(1 / hz);
    if (i < hz) continue;
    const f = actor.actions.gripFrame('r');
    basket = actor.taskState.tools.r;
    assert(basket?.visible && !p.pose.hand);
    if (i === Math.round(1.25 * hz)) {
      assert(actor.life.snapshot().yaw_deg < -28, 'show the way with a glance while carrying');
    }
    const bar = basket.children.find(o => o.geometry?.type === 'CylinderGeometry' && o.position.lengthSq() < 1e-9);
    const wall = basket.children.find(o => o.geometry?.parameters?.openEnded);
    assert(bar && wall);
    const grip = bar.getWorldPosition(new V()), centre = wall.getWorldPosition(new V());
    assert(grip.distanceTo(f.pos) < .001, 'the bail stays inside the fist');
    assert(Math.abs(new V().setFromMatrixColumn(bar.matrixWorld, 1).normalize().dot(f.a)) > .99);
    assert(new V().setFromMatrixColumn(wall.matrixWorld, 1).normalize().y > .999);
    const drop = grip.y - centre.y;
    assert(asset === 'child_girl_1904' ? drop > .14 && drop < .18 : drop > .18, 'size the basket to the carrier');
    const leg = at('thigh_r');
    assert(Math.hypot(leg.x - centre.x, leg.z - centre.z) > .24);
    actor.clothDepths(basket, 'basket', (_, d) => assert(d < SKIRT_CLEAR_M, 'basket clears the cloth'));
    high = Math.max(high, grip.y);
    low = Math.min(low, grip.y);
  }
  assert(high - low > .02, 'the hand still lifts the basket');
  actor.setTask(null);
  actor.dispose();
  assert(!basket.parent && !actor.taskState.basketPush);
}
// Bench guests are ordinary standing-state actors in a seated posture.
// Both they and workers holding a load can look either way without
// gesturing with their hands or turning the shoulders under the load.
for (const mode of ['bench', 'wood']) {
  const { actor, tick, bone } = await rig('glessner_john_j_1904', '1904');
  if (mode === 'bench') actor.setPosture('bench', { seconds: 0 });
  else { actor.setState('working'); actor.setTask('wood'); }
  for (let i = 0; i < 60; i++) tick();
  actor.extraId = 'extra:m:guest';
  const p = beginPerformance(actor, { visitor: { e: -2, n: 0 } });
  assert(!actor.path);
  const spine = bone('spine_03');
  const q = spine.quaternion.clone();
  for (let i = 0; i < 42; i++) {
    p.attend(i < 19 ? .35 : 0);
    tick();
    assert(!p.pose.open && !p.pose.hand && !p.pose.lean && !actor.path, mode);
    assert(q.angleTo(spine.quaternion) < 3 * Math.PI / 180, mode + ' listening posture');
  }
  p.attend(null);
  for (const sign of [1, -1]) {
    p.speak({ text, gesture: 'point', target: { e: 6 * sign, n: 1 }, duration: 4 });
    for (let i = 0; i < 39; i++) {
      tick();
      assert(!p.pose.hand);
    }
    assert(actor.life.snapshot().yaw_deg * sign < -28, mode);
    if (mode === 'wood') assert(q.angleTo(spine.quaternion) < 3 * Math.PI / 180);
  }
  p.listen();
  for (let i = 0; i < 42; i++) tick();
  assert(Math.abs(actor.life.snapshot().yaw_deg) < 12, 'look back at the visitor');
  actor.dispose();
}
console.log('Seated and carrying directions, pedlar grip and cloth clearance: PASS');

// An active stroke still has both hands on the haft while answering.
// The old lift took the axe through the face in one 60 Hz frame.
for (const [asset, tier, lod, hz] of [
  ['reynolds_mary_1904_maid', 'full', 0, 60],
  ['glessner_john_j_1904', 'light', 2, 15],
]) {
  const { actor, tick, at } = await rig(asset, '1904', { tier, lod });
  actor.setState('working');
  actor.setTask('split');
  const task = actor.taskState;
  Object.assign(task.own, { tip: 0, tempo: 1, off: .6 });
  const p = beginPerformance(actor);
  p.speak({ text, gesture: 'point', target: { e: 6, n: 1 }, duration: 5 });
  let last, impact = Infinity, raised = false;
  for (let i = 0; i < 4 * hz; i++) {
    tick(1 / hz);
    if (i < hz) continue;
    assert(!p.pose.hand);
    const axe = task.tools.r, haft = axe.children.find(m => m.material.name === 'task_handle');
    const line = new THREE.Line3(haft.localToWorld(new V(0, -.5, 0)), haft.localToWorld(new V(0, .5, 0)));
    const gap = v => v.distanceTo(line.closestPointToPoint(v, true, new V()));
    const axis = line.delta(new V()).normalize();
    if (last) assert(axis.angleTo(last) * hz < 8, 'the axe travels an arc');
    last = axis;
    assert(gap(at('head').lerp(at('eye_r'), .65)) > .2, 'the shaft clears the face');
    for (const side of ['r', 'l']) assert(gap(actor.actions.gripFrame(side).pos) < .01);
    const blade = axe.children.find(m => m.material.name === 'task_edge');
    const edge = new THREE.Box3().setFromObject(blade);
    const top = new THREE.Box3().setFromObject(task.props[0]).max.y;
    raised ||= edge.min.y > 2;
    impact = Math.min(impact, edge.min.y - top);
  }
  assert(raised && Math.abs(impact) < .02, 'the blade rises and comes down to the block');
  actor.dispose();
}
console.log('Two-handed axe arc and block contact during a reply: PASS');

// A greeting changes the number of morph targets. While the graphics
// driver links that program, the ordinary head, neck and hands must still
// be drawn with the same skeleton, blinking, without disrupting the link.
{
  const { actor, tick } = await rig('bardwell_otis_1835', '1835');
  actor.actions.setCompany(true);
  tick();
  const mesh = actor.body.faces.find(o => o.material.name === 'skin');
  const material = mesh.material, plain = mesh.geometry;
  const oldNames = mesh.morphTargetDictionary;
  const plainProgram = { isReady: () => true }, nextProgram = { isReady: () => true };
  const cache = new WeakMap(), drawn = [];
  const props = m => {
    if (!cache.has(m)) cache.set(m, {});
    return cache.get(m);
  };
  Object.assign(props(material), { currentProgram: plainProgram, programs: new Map(), __version: material.version });
  const renderer = {
    properties: { get: props }, extensions: { has: () => true }, compileAsync: async () => {},
    renderBufferDirect(cam, scene, geometry, material, mesh) {
      drawn.push({ mesh, geometry, program: props(material).currentProgram });
    },
  };
  const camera = {}, scene = {};
  const warm = warmBeforeDraw(renderer, { scene, camera });
  const draw = () => renderer.renderBufferDirect(camera, scene, mesh.geometry, material, mesh);
  draw();
  actor.setEmotion('sad'); tick();
  for (let i = 0; i < 400 && !actor.emotion.admitted; i++) await new Promise(resolve => setTimeout(resolve, 5));
  assert(mesh.geometry.userData.chiExpressionOwned);
  props(material).currentProgram = nextProgram;
  mesh.morphTargetInfluences[mesh.morphTargetDictionary.eyeBlinkLeft] = .62;
  draw();
  assert.equal(warm.counters.continuedFaces, 1);
  assert.equal(drawn.length, 2);
  const held = drawn[1];
  assert(held.geometry === plain && held.mesh.geometry === plain && held.mesh.skeleton === mesh.skeleton);
  assert.equal(held.mesh.morphTargetInfluences.length, plain.morphAttributes.position.length);
  assert.equal(held.mesh.morphTargetInfluences[oldNames.eyeBlinkLeft], .62);
  assert(held.program === plainProgram && props(material).currentProgram === nextProgram);
  await new Promise(resolve => setImmediate(resolve));
  draw();
  assert(drawn.length === 3 && drawn[2].geometry === mesh.geometry && drawn[2].program === nextProgram);
  warm.dispose(); actor.dispose();
}
console.log('The skin stays visible as the expression program changes: PASS');

// The 1893 approach anchor is IN Congress Street. Keep people on the
// walks. Check the source against the local scene, then run actual crowd
// promotion, guest registration and retirement without streaming the town.
{
  const read = async file => JSON.parse(await fs.readFile(new URL(file, root)));
  const { spawn } = await read('data/scenes/1893_downtown.json');
  const doc = await read('data/context/1893_downtown.json');
  const v = { e: spawn.local_e, n: spawn.local_n };
  let h = 10.5;
  const source = createDowntownEncounters(() => h);
  const rows = source.outdoors(v, 50, 20);
  assert.equal(rows.length, 4);
  assert.equal(source.outdoors(v, 15, 1)[0].person, 'downtown1893-congress-approach');
  assert.equal(new Set(rows.map(r => r.person)).size, rows.length);
  for (const row of rows) {
    const { e, n } = row.at;
    assert(source.assetIds.includes(row.asset_id));
    for (const { rows: ways, width_m } of doc.batches) for (const [x, y, a, b] of ways) {
      const segment = new THREE.Line3(new V(x, y), new V(a, b));
      const point = new V(e, n);
      assert(segment.closestPointToPoint(point, true, new V()).distanceTo(point) > width_m / 2 + 1);
    }
    assert(![...doc.downtown_fronts, ...doc.south_fronts].some(b => pointInPolygon(e, n, b.pts)));
    assert(rows.every(r => r === row || Math.hypot(e - r.at.e, n - r.at.n) > 1.2));
  }
  h = 23;
  assert.equal(source.outdoors(v, 50, 20).length, 0);
  h = 10.5;
  const guests = new Set();
  const humans = {
    shown: true, actors: [], assets: { acquire: () => new Promise(() => {}), release() {} },
    createActor: (instance, { identity }) => ({
      instance, id: instance.id, identity, root: new THREE.Group(), body: {}, update() {},
      dispose() { this.disposed = true; this.root.removeFromParent(); },
    }),
    guest: a => guests.add(a), unguest: a => guests.delete(a),
  };
  const crowd = createCrowd({ humans, scene: '1893_downtown', assetIds: source.assetIds, heightAt: () => .8 });
  crowd.addSource(source);
  const camera = { position: new V() };
  for (const row of rows) {
    camera.position.set(row.at.e - 1, 2.4, -row.at.n);
    for (let i = 0; i < 40; i++) crowd.update(.1, camera);
    const guest = [...guests].find(a => a.id === 'stander:' + row.person);
    assert(guest?.root.parent.parent === crowd.group && guest.standY === .8);
    assert(guest.identity.kind === 'extra' && /^extra:[fm]:downtown1893-congress-/.test(guest.extraId));
    assert.equal(new Set([...guests].map(a => a.extraId)).size, guests.size);
  }
  crowd.dispose();
  assert.equal(guests.size, 0);
}
console.log('Congress Street passengers, approach clearances and crowd interaction: PASS');
