// SPDX-License-Identifier: GPL-3.0-or-later
// Exercise real input, walker and rig without loading any other scene.
import assert from 'node:assert/strict';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if (s.startsWith('three/addons/')) return {url:'${vendor}addons/' + s.slice(13),shortCircuit:true};
  return next(s,c);
}`), import.meta.url);
const THREE = await import('three');
const { createWalker } = await import('../renderers/web/js/walker.js');
const { createIntent } = await import('../renderers/web/js/controls/intent.js');
const { allowsWalkCamera } = await import('../renderers/web/js/scene-loader.js');
const { createCamera1835, createShots, createSeat, focusPoint } = await import('../renderers/web/js/camera1835.js');
const permitted = (url, id = '1835') => allowsWalkCamera({ id }, new URL(url));
const preview = 'https://dev.chicago.polecat.live/4d/dev/1835/';
assert.ok(permitted(preview));
assert.ok(permitted('http://localhost:3000/chicago/4d/renderers/web/?year=1835'));
// T-4528. These are synthetic locations and scene IDs. No other town
// is loaded and no routing, data or preference is changed.
const local = 'http://localhost:3000/chicago/4d/renderers/web/';
const walk = new URL('../walk/', preview).href;
assert.ok(permitted(walk + '?year=1835'));
for (const id of ['1812', '1871', '1880', '1893', '1893_downtown', '1904', '1933', 'unknown']) {
  for (const entry of [preview, local, walk]) {
    assert.equal(permitted(entry + '?year=1835&camera=1', id), false, 'wrong loaded scene ' + id);
    assert.equal(permitted(entry + '?year=' + id + '&camera=1'), false, 'wrong requested year ' + id);
  }
  assert.equal(permitted(new URL('../' + id + '/?year=1835', preview).href), false);
}
for (const id of ['1812', '1835', '1871', '1893', '1904', '1933']) {
  const door = new URL('../' + id + '/', preview);
  assert.ok(permitted(door, id));
  assert.ok(permitted(walk + '?year=' + id, id));
  assert.ok(permitted(local + '?year=' + id, id));
  assert.equal(permitted(door + '?assets=elsewhere', id), false);
  assert.equal(permitted('https://chicago.polecat.live/4d/' + id + '/', id), false);
}
for (const entry of [walk, local, new URL('../1893/', preview).href]) {
  assert.ok(permitted(entry + '?year=1893_downtown', '1893_downtown'));
}
for (const id of ['1880', 'unknown', '1893_invented']) {
  assert.equal(permitted(walk + '?year=' + id, id), false);
}
for (const entry of [preview, local, walk]) {
  for (const override of ['data=other', 'assets=other', 'data=', 'assets=']) {
    assert.equal(permitted(entry + '?year=1835&' + override), false);
  }
}
for (const url of ['https://chicago.polecat.live/4d/1835/?debug=1',
  'https://chicago.polecat.live/4d/dev/1835/', 'https://dev.chicago.polecat.live/4d/1835/',
  'https://other.example/4d/dev/1835/?camera=1']) assert.equal(permitted(url), false);
assert.equal(permitted(preview, null), false);

const camera = new THREE.PerspectiveCamera(70, 1.6, .05, 1000);
const terrain = { walkHeight: () => 1, surfaceHeight: () => 1, heightAt: () => 1 };
const walker = createWalker({ camera, terrain, spawn: {local_e:0, local_n:0} });
const intent = createIntent();
const keys = { mode: 'follow', zoom: 1, sensitivity: 1, yawDelta: 0, pitchDelta: 0, reduced: false, angle: null };
let visible = false, picked = 0, disposed = 0;
const runtime = createCamera1835({
  camera, walker, obstacles: {terrain}, motionReduced: () => false,
  pick() { picked++; return { hit: { distance: 15 } }; }, selected: () => null,
  controls: () => ({ read: () => keys, stopOrbit() {}, dispose() { disposed++; } }),
  avatarFactory: () => ({ update(opts) { visible = opts.visible; }, dispose() { disposed++; } }),
});
const idle = {phase:'idle'};
function tick(paused = false) {
  const dt = 1/60;
  runtime.before({ dt, intent, paused, travelling: idle });
  walker.update(dt, intent);
  runtime.after({ dt, carried: false, showPeople: true });
}
intent.forward = 1;
tick();
assert.ok(visible);
intent.yawDelta = Math.PI;
for (let i = 0; i < 60; i++) tick();
assert.ok(Math.abs(walker.state.e) < 1e-7 && walker.state.n > 1);
assert.ok(camera.position.z < -walker.state.n);
intent.forward = 0; tick();
const prevN = walker.state.n;
intent.forward = 1; tick();
assert.ok(walker.state.n < prevN, 'new stick press adopts facing');
keys.focus = true; tick(); tick();
assert.equal(picked, 1);
tick(true);
assert.equal(camera.fov, 70);
assert.equal(visible, false);
keys.focus = false;
intent.forward = 0;
keys.mode = 'first';
for (let frame = 0; frame < 60; frame++) tick();
assert.equal(visible, false);
const originalEye = camera.position.clone(), originalRotation = camera.quaternion.clone();
keys.mode = 'high';
for (let frame = 0; frame < 30; frame++) tick();
assert.ok(camera.position.distanceTo(originalEye) > .6);
runtime.dispose();
assert.equal(disposed, 2);
assert.equal(visible, false);
assert.equal(camera.fov, 70);
assert.ok(camera.position.distanceTo(originalEye) < .001, 'restores standing eye on exit');
assert.ok(camera.quaternion.angleTo(originalRotation) < .001, 'restores heading on exit');


// T-4526. Simulate a slow first entry and an outfit change. Before the
// visitor is available a real walk must still receive every look input.
{
  let status = 'loading', starts = 0, showing = false, notice;
  const input = { ...keys, mode: 'follow', reduced: false };
  const demo = createCamera1835({
    camera, walker, obstacles: { terrain }, motionReduced: () => false,
    controls: () => ({ wantsVisitor: true, read: () => input, visitorStatus(s) { notice = s; }, dispose() {} }),
    avatarFactory: () => ({
      prepare() { starts++; return status; },
      update({ visible }) { showing = visible; }, dispose() {},
    }),
  });
  assert.equal(starts, 1, 'begin before the settings panel closes');
  const advance = () => {
    const dt = 1 / 60;
    demo.before({ dt, intent, travelling: idle });
    walker.update(dt, intent);
    const eye = camera.position.clone();
    demo.after({ dt, carried: false, showPeople: true });
    return camera.position.distanceTo(eye);
  };
  intent.forward = 1;
  const yaw = walker.state.yaw;
  intent.yawDelta = .12;
  assert.equal(advance(), 0);
  assert.notEqual(walker.state.yaw, yaw);
  assert.equal(notice, 'loading');
  assert(!showing);
  status = 'failed';
  assert.equal(advance(), 0);
  assert.equal(notice, 'failed');
  status = 'ready';
  assert(advance() < 2, 'ease out from the eye');
  for (let i = 0; i < 40; i++) advance();
  assert(showing);
  status = 'loading';
  assert.equal(advance(), 0);
  assert(!showing);
  status = 'ready';
  input.reduced = true;
  assert(advance() > 4.9);
  assert(showing);
  input.mode = 'first';
  assert.equal(advance(), 0);
  assert(!showing);
  assert.equal(notice, null);
  intent.forward = 0;
  demo.dispose();
}

const person = { root: new THREE.Group() };
const follow = focusPoint(camera, null, {actor:person});
person.root.position.x = 11;
assert.equal(follow().x, 11);
person.root.visible = false;
assert.equal(follow(), null);
assert.equal(focusPoint(camera, null, null), null);
const seat = createSeat();
const rider = { visible: true };
const cam = {view:'chase', horse:{built:{rider:{actor:{root:rider}}}}, cycleView() {
  assert(!this.stepping, 'the native boarding animation owns the view');
  this.view = {chase:'helm', helm:'overhead', overhead:'chase'}[this.view]; return this.view;
}};
const ride = {seat:'saddle',cam};
cam.stepping = true;
assert.equal(seat.resolve(ride,'high').deferToRide, true);
assert.equal(cam.view,'chase');
cam.stepping = false;
assert.equal(seat.resolve(ride,'high').deferToRide, false);
assert.equal(cam.view,'helm');
rider.visible = false;
seat.suspend({...ride});
assert.equal(cam.view,'chase');
assert.equal(rider.visible,true);
seat.suspend({...ride});
assert.equal(seat.resolve({...ride},'high').deferToRide,false);
assert.equal(cam.view,'helm');
cam.cycleView();
assert.equal(seat.resolve(ride,'high').deferToRide, true);
seat.suspend(ride);
assert.equal(seat.resolve({...ride},'high').deferToRide,true);
assert.equal(cam.view,'overhead');
assert.equal(seat.resolve(ride,'first').deferToRide,false);
assert.equal(cam.view,'helm');
rider.visible = false;
seat.release();
assert.equal(cam.view,'overhead','restore the latest native choice');
assert.equal(rider.visible,true);
seat.resolve(ride,'follow');
seat.suspend(ride);
cam.cycleView();
assert.equal(seat.resolve(ride,'follow').deferToRide,true,'V during a menu takes over');
cam.cycleView();
assert.equal(cam.view,'helm');
assert.equal(seat.resolve(ride,'follow').deferToRide,true,'native seat remains native');
cam.horse = {};
cam.view = 'chase';
const replacement = seat.resolve(ride,'follow');
assert.equal(replacement.subject,cam.horse);
assert.equal(replacement.seat,'saddle');
assert.equal(replacement.deferToRide,false,'new horse does not inherit a V override');
cam.horse = null;
cam.view = 'chase';
cam.stepping = true;
seat.resolve(null);
for (const kind of ['helm','box','seat']) {
  const subject = kind === 'helm' ? 'craft' : 'actor';
  const transport = {seat:kind,cam:{...cam,stepping:false,view:'helm',[subject]:{length:14}}};
  assert.ok(seat.resolve(transport,'orbit').scale > 1);
  transport.cam.cycleView();
  assert.equal(seat.resolve(transport,'orbit').deferToRide,true);
  transport.cam[subject] = {length:18};
  transport.cam.view = 'helm';
  assert.equal(seat.resolve(transport,'orbit').deferToRide,false);
  assert.equal(seat.resolve(null),null);
}
// T-4527. Exercise the complete frame path, including suspension between
// two native views, handback during a glide and a focus held across boarding.
{
  const key = { ...keys, mode: 'follow', focus: true };
  let notice, visible, picks = 0;
  const mounted = createCamera1835({
    camera, walker, obstacles: { terrain }, motionReduced: () => false,
    controls: () => ({ read: () => key, visitorStatus(s) { notice = s; }, dispose() {} }),
    avatarFactory: () => ({ update(o) { visible = o.visible; }, dispose() {} }),
    selected: () => null, pick() { picks++; return { hit: { distance: 4 } }; },
  });
  const transport = { seat: 'saddle', cam: { ...cam, stepping: false, horse: {}, view: 'chase' } };
  function place(ride, paused = false, altitude = 0) {
    const dt = 1/60;
    mounted.before({ dt, intent, paused, ride, travelling: idle });
    walker.state.altitude = altitude;
    walker.apply();
    const eye = camera.position.clone();
    mounted.after({ dt, carried: !!ride, showPeople: true });
    return eye.distanceTo(camera.position);
  }
  place(null);
  assert.equal(picks, 1);
  assert.equal(place(transport, false, 3), 0, 'one arm during the native glide');
  assert(!visible);
  assert(place(transport) > 5);
  assert.equal(picks, 1);
  assert.equal(transport.cam.view, 'helm');
  transport.cam.cycleView();
  assert.equal(place(transport), 0);
  assert.equal(notice, 'ride');
  place(transport, true);
  assert.equal(place(transport), 0);
  assert.equal(transport.cam.view, 'overhead');
  assert.equal(camera.fov, 70);
  key.mode = 'high';
  assert(place(transport) > 8);
  assert.equal(notice, null);
  assert(!visible);
  key.focus = false;
  place(null);
  assert(visible);
  assert.equal(transport.cam.view, 'overhead');
  mounted.dispose();
  assert.equal(camera.fov, 70);
}
const shot = createShots();
const options = {mode:'follow',cinematic:true};
const going = {phase:'moving',dist_m:40};
assert.equal(shot(options,.1,going,false,false).mode,'high');
assert.equal(shot(options,3,going,false,false).mode,'follow');
assert.equal(shot(options,.1,idle,true,false).mode,'shoulder');
assert.equal(shot(options,.1,going,true,true),null);
assert.equal(shot(options,.1,going,true,false),null);
assert.equal(shot(options,.1,idle,false,false),null);
assert.equal(shot({...options,reduced:true},.1,going,false,false),null);
console.log('1835 integration passed: guard, course, focus, teardown, seat handoff and guided shots');
