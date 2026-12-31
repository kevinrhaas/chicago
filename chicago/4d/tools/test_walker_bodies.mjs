#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-3553 — the visitor on foot never walks into a person (owner, 2026-11-14, walking into a man
 * at Prairie and 18th and seeing the inside of his head: "you should not see inside people's
 * heads and bodies").
 *
 * walker.js holds its capsule off every drawn figure's disc (`setBodies`, `clearOfBodies`), and
 * human-spacing.js steps a walking figure round the visitor (`body`). With a flat ground and
 * stand-in figures:
 *   - walked straight at, a standing person stops the visitor at the touch, eye never nearer
 *     than WALK.radius + BODY_R_M; walked at a slant, the visitor slides round and goes on;
 *   - a sprint on a slow device (10 fps, a metre a frame) never tunnels through anyone;
 *   - someone walking into a standing visitor moves the visitor, never through them;
 *   - a wall wins over a person: pressed between, the visitor is never put in the building;
 *   - nobody is solid in the air (free-fly), and none at all before the layer is set;
 *   - a passer-by on a path through the visitor steps round them; a stander holds their ground.
 *
 *   node tools/test_walker_bodies.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { createWalker, clearOfBodies, WALK } = await import('../renderers/web/js/walker.js');
const { createIntent } = await import('../renderers/web/js/controls/intent.js');
const here = new URL('../', import.meta.url);
const data = (text) => `data:text/javascript;base64,${Buffer.from(text).toString('base64')}`;
const spacingSrc = await fs.readFile(new URL('renderers/web/js/human-spacing.js', here), 'utf8');
const { createHumanSpacing, VISITOR_M, VISITOR_RATE_M_S, VISITOR_ROOM_M, LAND_ROOM_M } = await import(data(spacingSrc));
const humansSrc = await fs.readFile(new URL('renderers/web/js/humans.js', here), 'utf8');
const BODY_R_M = Number(/export const BODY_R_M = ([\d.]+);/.exec(humansSrc)?.[1]);
assert(BODY_R_M > 0.2 && BODY_R_M < 0.5, `humans.js BODY_R_M read (${BODY_R_M})`);

const flat = { walkHeight: () => 0, surfaceHeight: () => 0, isWater: () => false };
const TOUCH = WALK.radius + BODY_R_M;
const near = (w, b) => Math.hypot(w.state.e - b.e, w.state.n - b.n);

function walker({ from = [0, 0], yaw = 0, footprints = [], bodies = null } = {}) {
  const camera = new THREE.PerspectiveCamera();
  const w = createWalker({ camera, terrain: flat, footprints, spawn: { local_e: from[0], local_n: from[1], yaw_deg: yaw } });
  if (bodies) w.setBodies(() => bodies.map((b) => ({ ...b, r: BODY_R_M })));
  return w;
}
const speedWas = WALK.speed, sprintWas = WALK.sprintSpeed;
try {
  WALK.speed = 1.5;

  // At the Tremont House entry a passer-by pushed a visitor onto the
  // handrail. A person can nudge the visitor up a tread, never up a wall.
  for (const rise of [0.15, 1.6]) {
    const deck = { id: 'tread', pts: [[0.1, -1], [1, -1], [1, 1], [0.1, 1]], y: rise };
    const camera = new THREE.PerspectiveCamera();
    const w = createWalker({ camera, terrain: flat, decks: [deck], spawn: { local_e: 0, local_n: 0 } });
    w.setBodies(() => [{ e: 0.2 - TOUCH, n: 0, r: BODY_R_M }]);
    w.update(1 / 60, createIntent());
    assert(w.state.bumped, 'fixture presses the visitor against the tread');
    assert.equal(w.state.groundY, rise <= WALK.stepUp ? rise : 0, 'a shove obeys the step-up limit');
  }

  // ── walked straight at: stopped at the touch ──
  {
    const man = { e: 0, n: 5 };
    const w = walker({ bodies: [man] });
    let closest = Infinity;
    const intent = createIntent();
    for (let i = 0; i < 6 * 60; i++) { intent.forward = 1; w.update(1 / 60, intent); closest = Math.min(closest, near(w, man)); }
    assert(closest >= TOUCH - 1e-6, `straight at him: never nearer than ${TOUCH} (${closest.toFixed(3)})`);
    assert(w.state.n < man.n, 'and still on the near side');
    assert(w.state.bumped, 'the walker says it was held off someone');
  }
  // ── walked at a slant: slides round and goes on ──
  {
    const man = { e: 0.15, n: 5 };
    const w = walker({ bodies: [man] });
    let closest = Infinity;
    const intent = createIntent();
    for (let i = 0; i < 10 * 60; i++) { intent.forward = 1; w.update(1 / 60, intent); closest = Math.min(closest, near(w, man)); }
    assert(closest >= TOUCH - 1e-6, `at a slant: never inside (${closest.toFixed(3)})`);
    assert(w.state.n > man.n + 1, `slid round him and walked on (n ${w.state.n.toFixed(2)})`);
  }
  // ── a sprint at 10 fps (over a metre a frame) never goes through anyone ──
  {
    WALK.sprintSpeed = 12;
    for (const off of [0, 0.1, 0.3]) {
      const man = { e: off, n: 3 };
      const w = walker({ bodies: [man] });
      const intent = createIntent();
      let closest = Infinity;
      for (let i = 0; i < 30; i++) { intent.forward = 1; intent.sprint = true; w.update(0.1, intent); closest = Math.min(closest, near(w, man)); }
      assert(closest >= TOUCH - 1e-6, `sprint ${off}: never inside (${closest.toFixed(3)})`);
      if (off === 0) assert(w.state.n < man.n, 'sprinting straight at him: still on the near side');
    }
    // and clearOfBodies itself, one long step straight through a middle
    const out = clearOfBodies(0, 4, 0, 0, [{ e: 0, n: 2, r: BODY_R_M }], WALK.radius);
    assert(out.hit && out.n < 2 - TOUCH + 1e-6, `a step through the middle is put back (${out.n.toFixed(3)})`);
    // a slide along the rim is left alone
    const rim = clearOfBodies(TOUCH + 0.001, 2.05, TOUCH + 0.001, 2, [{ e: 0, n: 2, r: BODY_R_M }], WALK.radius);
    assert(!rim.hit, 'a step along the rim is not stopped');
  }
  // ── someone walking into a standing visitor moves the visitor ──
  {
    const man = { e: 0, n: 3 };
    const w = walker({ bodies: [man] });
    const intent = createIntent();
    let closest = Infinity;
    for (let i = 0; i < 4 * 60; i++) {
      man.n = 3 - i * (1.4 / 60);
      intent.forward = 0; w.update(1 / 60, intent);
      if (man.n > w.state.n) closest = Math.min(closest, near(w, man));
    }
    assert(closest >= TOUCH - 0.03, `walked into: held at the touch (${closest.toFixed(3)})`);
    assert(w.state.n < man.n, 'and never through: he is still in front');
  }
  // ── a wall wins: pressed between a house and a man, never in the house ──
  {
    const house = { id: 'h', pts: [[-5, 1], [5, 1], [5, 6], [-5, 6]] };
    const man = { e: 0, n: 0 };
    const w = walker({ from: [0, -2], footprints: [house], bodies: [man] });
    const intent = createIntent();
    for (let i = 0; i < 3 * 60; i++) { man.n = Math.min(0.5, -1 + i / 60); intent.forward = 0; w.update(1 / 60, intent); }
    assert(w.state.n <= 1 - WALK.radius + 1e-6, `never in the house (n ${w.state.n.toFixed(3)})`);
  }
  // ── in the air nobody is solid; with no layer nobody is ──
  {
    const man = { e: 0, n: 3 };
    const w = walker({ bodies: [man] });
    const intent = createIntent();
    intent.flying = true;
    for (let i = 0; i < 4 * 60; i++) { intent.forward = 1; w.update(1 / 60, intent); }
    assert(w.state.n > 3, 'free-fly passes over and through');
    const w2 = walker();
    const i2 = createIntent();
    for (let i = 0; i < 4 * 60; i++) { i2.forward = 1; w2.update(1 / 60, i2); }
    assert(w2.state.n > 3, 'no bodies set: the walk is as before');
  }

  // ── a passer-by steps round the visitor; a stander holds their ground ──
  {
    const stand = (id, e, n, extra = {}) => {
      const a = { id, e, n, state: 'standing', inRange: true, path: null, standY: null, indoors: false,
        root: { visible: true }, place() {}, ...extra };
      return a;
    };
    // The visitor has walked up (T-4614: about one who has just ARRIVED everyone makes room, below).
    const visitor = { e: 0, n: -2 };
    const walking = stand('hi_walk', 0, 3, { state: 'walking', heading: 180 });
    const still = stand('hi_still', 0.5, 0);
    const sp = createHumanSpacing({ humans: { actors: [walking, still] }, visitor: () => visitor, body: () => visitor });
    for (let i = 0; i < 100; i++) { sp.update(1 / 60); visitor.n = Math.min(0, visitor.n + 1.4 / 60); }
    assert(visitor.n === 0, 'the visitor walked up beside the stander');
    let closest = Infinity;
    for (let i = 0; i < 6 * 60; i++) {
      walking.n = 3 - i * (1.2 / 60);          // her own path goes straight through the visitor
      sp.update(1 / 60);
      const p = sp.where(walking);
      if (walking.n > -3) closest = Math.min(closest, Math.hypot(p.e - visitor.e, p.n - visitor.n));
    }
    assert(closest >= TOUCH, `a passer-by goes round, never nearer than the touch (${closest.toFixed(3)})`);
    assert(!still.spaceE && !still.spaceN, 'a stander is not shoved by the visitor');
    assert(VISITOR_M > TOUCH && VISITOR_RATE_M_S > 1, 'the passer-by keeps off before the walker would push');
    // Pressed on, the stander steps across the visitor's way (here the visitor faces east).
    const pressed = { e: -2, n: 0, pressing: false, bearing: 90 };
    const sp2 = createHumanSpacing({ humans: { actors: [still] }, visitor: () => pressed, body: () => pressed });
    for (let i = 0; i < 100; i++) { sp2.update(1 / 60); pressed.e = Math.min(0, pressed.e + 1.4 / 60); }
    pressed.pressing = true;
    for (let i = 0; i < 60; i++) sp2.update(1 / 60);
    const q = sp2.where(still);
    assert(Math.hypot(q.e - pressed.e, q.n - pressed.n) >= VISITOR_M - 1e-3, `pressed on, a stander steps aside (${Math.hypot(q.e, q.n).toFixed(3)})`);
    assert(Math.abs(q.n) > Math.abs(still.spaceE), 'across the visitor\'s way, not shoved along it');

    // T-4614 (the owner's walkthrough audit, 2026-12-24: "the Grand Basin starting point puts
    // heads against the lens"): about a visitor who has just arrived (a start point, Go to, a
    // jaunt's stop) everyone within LAND_ROOM_M stands clear at once, standing or walking, drawn
    // or not: nobody has seen them there. A stage's own figure is left where its scene has it.
    {
      const here = { e: 10, n: 10 };
      const beside = stand('hi_beside', 10.4, 10.1), behind = stand('hi_behind', 9.5, 9.4, { state: 'walking', heading: 40 });
      const staged = stand('hi_staged', 10, 10.9), off = stand('hi_off', 12.5, 10);
      const all = [beside, behind, staged, off];
      const sp3 = createHumanSpacing({ humans: { actors: all }, visitor: () => here, body: () => here, more: () => [staged] });
      sp3.update(0);
      const dist = (a) => { const p = sp3.where(a); return Math.hypot(p.e - here.e, p.n - here.n); };
      assert(dist(beside) >= LAND_ROOM_M - 1e-3 && dist(behind) >= LAND_ROOM_M - 1e-3, `on arriving, those at the visitor's elbow stand clear at once (${dist(beside).toFixed(2)}, ${dist(behind).toFixed(2)} m)`);
      assert(!staged.spaceE && !staged.spaceN, 'a stage\'s figure is left where its scene stands it');
      assert(!off.spaceE && !off.spaceN, 'nobody further off is moved');
      // Someone who first shows there while the visitor stands where they landed: clear at once too.
      const late = stand('hi_late', 10.2, 9.7);
      all.push(late);
      sp3.update(1 / 60);
      assert(dist(late) >= LAND_ROOM_M - 1e-3, `one who first shows beside a visitor still standing there stands clear (${dist(late).toFixed(2)} m)`);
      // Once the visitor has walked on, a stander they come up to holds their ground again.
      const met = stand('hi_met', here.e + 3.4, here.n);
      all.push(met);
      for (let i = 0; i < 120; i++) { here.e += 1.4 / 60; sp3.update(1 / 60); }
      for (let i = 0; i < 30; i++) sp3.update(1 / 60);
      assert(Math.abs(met.e - here.e - 0.6) < 1e-6 && !met.spaceE && !met.spaceN, 'walked up to, a stander is not moved for the visitor');
      // But one who first shows at the visitor's elbow (a walker of the crowd made a whole figure
      // there) stands clear at once, wherever the visitor is.
      const made = stand('hi_made', here.e - 0.5, here.n + 0.3, { state: 'walking', heading: 90, crowdShown: true, cameUnseen: true });
      const seenBefore = stand('hi_seen', here.e - 0.1, here.n - 0.75, { crowdShown: true });
      all.push(seenBefore);
      all.push(made);
      sp3.update(1 / 60);
      assert(dist(made) >= LAND_ROOM_M - 1e-3, `one made a whole figure at the visitor's elbow stands clear (${dist(made).toFixed(2)} m)`);
      assert(!seenBefore.spaceE && !seenBefore.spaceN, 'one the crowd was already drawing there is not moved for it');
      // A jump of the visitor's (Go to, a jaunt's stop) is an arrival again.
      here.e += 40; const there = stand('hi_there', here.e + 0.3, here.n + 0.2); all.push(there);
      sp3.update(1 / 60);
      assert(dist(there) >= LAND_ROOM_M - 1e-3, `and after a jump, clear again (${dist(there).toFixed(2)} m)`);
    }
    // A walker coming straight at a standing visitor, with room to either hand, passes wide:
    // VISITOR_ROOM_M, not a shoulder in the lens.
    {
      const here = { e: 0, n: 0 };
      const comer = stand('hi_comer', 0.1, 9, { state: 'walking', heading: 180, yields: true, paceK: 1 });
      const sp5 = createHumanSpacing({ humans: { actors: [comer] }, visitor: () => here, body: () => here });
      let nearest = Infinity;
      for (let i = 0; i < 14 * 60; i++) {
        comer.n -= 1.3 / 60 * (comer.paceK ?? 1);
        sp5.update(1 / 60);
        const p = sp5.where(comer);
        nearest = Math.min(nearest, Math.hypot(p.e - here.e, p.n - here.n));
      }
      assert(nearest >= VISITOR_ROOM_M - 0.15, `with room, a passer-by leaves the visitor about ${VISITOR_ROOM_M} m (${nearest.toFixed(2)} m)`);
    }
    // Flying, nobody steps aside.
    const w2 = stand('hi_walk2', 0, 0.3, { state: 'walking' });
    createHumanSpacing({ humans: { actors: [w2] }, visitor: () => visitor, body: () => null }).update(1 / 60);
    assert(!w2.spaceE && !w2.spaceN, 'with no visitor on foot, nobody steps aside');
  }
} finally {
  WALK.speed = speedWas;
  WALK.sprintSpeed = sprintWas;
}
// ── Kevin 2026-12-09: a Nearby choice turns the view to face it, eased, never moving the visitor ──
{
  const w = walker({ from: [0, 0], yaw: 0 });
  w.teleport({ local_e: 0, local_n: 0, yaw_deg: 0, pitch_deg: 0 });
  const intent = createIntent();
  const eye = w.state.eyeY;
  // A person due east, 4 m off, faced at the chest (lower than the eye): about 90° to turn.
  const turned = w.faceToward(new THREE.Vector3(4, eye - 0.2, -0), { seconds: 0.4 });
  assert(Math.abs(turned - 90) < 1, `a quarter turn (${turned})`);
  assert(w.turning, 'the turn is under way');
  w.update(0.2, intent);
  assert(w.bearingDeg > 20 && w.bearingDeg < 70, `half way through, part way round (${w.bearingDeg})`);
  w.update(0.25, intent);
  assert(!w.turning && Math.abs(w.bearingDeg - 90) < 0.5, `and then facing east (${w.bearingDeg})`);
  assert(w.state.pitch < 0 && w.state.pitch > -20 * Math.PI / 180, 'pitched gently down to the chest');
  assert(Math.hypot(w.state.e, w.state.n) < 1e-9, 'the visitor has not moved');
  // The short way round: from east to north-west is a left turn, not three quarters right.
  w.faceToward(new THREE.Vector3(-3, eye, -3), { seconds: 0.4 }); w.update(0.1, intent);
  assert(w.bearingDeg < 90, `turned left, the short way (${w.bearingDeg})`);
  // The visitor's own look ends the turn where it is.
  intent.yawDelta = 0.01; w.update(0.05, intent);
  assert(!w.turning, 'a look of their own takes the view back');
  let active = true;
  w.faceToward({ x: -4, z: 0 }, { seconds: 0.6, active: () => active });
  w.update(0.1, intent);
  assert(w.turning, 'the tour is guiding the view');
  const beforeSkip = w.bearingDeg;
  active = false;
  w.update(0.1, intent);
  assert(!w.turning && w.bearingDeg === beforeSkip, 'skipping a step releases the view immediately');
  // At once (reduced motion), and the pitch never past its limit (a roof right overhead).
  w.faceToward(new THREE.Vector3(0, eye + 50, -2), { seconds: 0 });
  assert(Math.abs(w.bearingDeg) < 0.5 || Math.abs(w.bearingDeg - 360) < 0.5, `north at once (${w.bearingDeg})`);
  assert(Math.abs(w.state.pitch - 20 * Math.PI / 180) < 1e-6, 'pitch held to 20°');
  assert.equal(w.faceToward(new THREE.Vector3(0.1, eye, -0.1), { seconds: 0.4 }), 0, 'nothing to turn to underfoot');
}
console.log('walker bodies: OK — the visitor slides round people, never into them; passers-by step round the visitor; a Nearby choice turns the view to it');
