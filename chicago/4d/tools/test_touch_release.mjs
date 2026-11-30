#!/usr/bin/env node
// T-3899: the phone's stick never latches. Kevin (2026-11-30, iPhone): the walk locked at
// full speed, turning still worked, nothing would stop it. The canvas waited for one
// pointerup that the browser never delivered, and the left half then refused every new
// thumb. Drives the real touch backend over a fake canvas, window and document and checks
// each way a lift is now heard without that pointerup, and that a fresh thumb clears a
// latch. No browser; tools/touch_latch_shots.mjs is the phone-width check with pictures.
import assert from 'node:assert/strict';
import { createIntent } from '../renderers/web/js/controls/intent.js';
import { createTouchBackend } from '../renderers/web/js/controls/touch.js';

function target() {
  const fns = {};
  return {
    fns,
    addEventListener(type, fn) { (fns[type] ??= []).push(fn); },
    removeEventListener(type, fn) { fns[type] = (fns[type] ?? []).filter((f) => f !== fn); },
    fire(type, e = {}) { for (const fn of [...(fns[type] ?? [])]) fn({ pointerType: 'touch', preventDefault() {}, ...e }); },
  };
}
const canvas = Object.assign(target(), {
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 780 }),
});
const win = Object.assign(target(), { innerWidth: 390, innerHeight: 780, visualViewport: null });
const doc = Object.assign(target(), {
  visibilityState: 'visible',
  body: { classList: { add() {}, remove() {} } },
  documentElement: { style: { setProperty() {} } },
});
globalThis.window = win;
globalThis.document = doc;
const tick = () => new Promise((r) => setTimeout(r, 5));

const knob = { style: { transform: '' } };
const stickOn = new Set();
const stick = { style: {}, classList: { add: (c) => stickOn.add(c), remove: (c) => stickOn.delete(c) } };
const intent = createIntent();
const touch = createTouchBackend({ intent, domElement: canvas, ui: { stick, knob } });
touch.enable();

let id = 10;
/** A thumb down on the left half and pushed all the way up: full speed ahead. */
function pushStick() {
  const pid = ++id;
  canvas.fire('pointerdown', { pointerId: pid, clientX: 100, clientY: 600 });
  canvas.fire('pointermove', { pointerId: pid, clientX: 100, clientY: 500 });
  assert(intent.forward > 0.99 && intent.sprint, 'the stick pushed up walks at full speed');
  assert(stickOn.has('on'), 'the stick shows');
  return pid;
}
function stopped(why) {
  assert.equal(intent.forward, 0, `${why}: forward is zero`);
  assert.equal(intent.strafe, 0, `${why}: strafe is zero`);
  assert.equal(intent.sprint, false, `${why}: not running`);
  assert(!stickOn.has('on'), `${why}: the stick is hidden`);
}

// 1. The ordinary lift still works.
let pid = pushStick();
canvas.fire('pointerup', { pointerId: pid });
stopped('a lift on the canvas');

// 2. Kevin's latch: the pointerup never reaches the canvas. Before T-3899 nothing else
//    could end it, and a new thumb on the left half was ignored. Now the new thumb takes
//    the stick over, and lifting it stops the walk.
pid = pushStick();
const fresh = ++id;
canvas.fire('pointerdown', { pointerId: fresh, clientX: 120, clientY: 620 });
assert.equal(intent.forward, 0, 'a new thumb on the held left half takes the stick, centred');
assert(stickOn.has('on'), '…and the stick shows under it');
canvas.fire('pointermove', { pointerId: pid, clientX: 100, clientY: 400 });
assert.equal(intent.forward, 0, 'the lost thumb no longer drives');
canvas.fire('pointerup', { pointerId: fresh });
stopped('a fresh thumb lifted after a latch');
canvas.fire('pointerup', { pointerId: pid });
stopped('the lost thumb\'s late lift');

// 3. The pointerup lands somewhere else on the page (capture never took): the page hears it.
pid = pushStick();
win.fire('pointerup', { pointerId: pid });
stopped('a pointerup anywhere on the page');

// 4. The canvas loses its capture with no pointerup at all.
pid = pushStick();
canvas.fire('lostpointercapture', { pointerId: pid });
stopped('a lost pointer capture');

// 5. The touch stream says no finger is left, and no pointer end ever comes.
pid = pushStick();
win.fire('touchend', { touches: [] });
await tick();
stopped('a touch end with no finger left');

// 5b. A touch end while another finger is still down leaves the stick alone.
pid = pushStick();
win.fire('touchend', { touches: [{}] });
await tick();
assert(intent.forward > 0.99, 'a touch end with a finger still down keeps the walk');
canvas.fire('pointerup', { pointerId: pid });
stopped('then its own lift');

// 5c. A pointerup queued just behind the touch end still counts as a tap on the right half.
intent.takeInteract();
const tapId = ++id;
canvas.fire('pointerdown', { pointerId: tapId, clientX: 300, clientY: 400 });
win.fire('touchend', { touches: [] });
canvas.fire('pointerup', { pointerId: tapId });
await tick();
assert(intent.takeInteract(), 'a quick tap on the right half still inspects');

// 5d. A thumb landing between the touch end and the sweep is not swept away.
pid = pushStick();
win.fire('touchend', { touches: [] });
const late = ++id;
canvas.fire('pointerdown', { pointerId: late, clientX: 100, clientY: 600 });
canvas.fire('pointermove', { pointerId: late, clientX: 100, clientY: 500 });
await tick();
assert(intent.forward > 0.99, 'a thumb that landed after the touch end keeps walking');
canvas.fire('pointerup', { pointerId: late });
stopped('its own lift');

// 6. A touchcancel (a system gesture) with nothing left down.
pid = pushStick();
win.fire('touchcancel', { touches: [] });
await tick();
stopped('a touch cancel');

// 7. The page loses focus, or goes hidden (app switcher, lock button).
pid = pushStick();
win.fire('blur');
stopped('the page losing focus');
pid = pushStick();
doc.visibilityState = 'hidden';
doc.fire('visibilitychange');
doc.visibilityState = 'visible';
stopped('the page going hidden');
pid = pushStick();
win.fire('pagehide');
stopped('the page being left');

// 8. The look half: a lost look thumb is replaced, and a cancel is never a tap.
intent.takeInteract();
const look = ++id;
canvas.fire('pointerdown', { pointerId: look, clientX: 300, clientY: 400 });
const look2 = ++id;
canvas.fire('pointerdown', { pointerId: look2, clientX: 320, clientY: 400 });
canvas.fire('pointermove', { pointerId: look2, clientX: 340, clientY: 400 });
assert(intent.yawDelta < 0, 'a new thumb on the held right half looks');
canvas.fire('pointercancel', { pointerId: look2 });
assert.equal(intent.takeInteract(), false, 'a cancelled touch never inspects');
intent.clearLook();

// 9. Walking and looking together still work, either thumb lifted first.
pid = pushStick();
const eye = ++id;
canvas.fire('pointerdown', { pointerId: eye, clientX: 300, clientY: 400 });
canvas.fire('pointermove', { pointerId: eye, clientX: 330, clientY: 400 });
assert(intent.forward > 0.99 && intent.yawDelta < 0, 'two thumbs walk and look at once');
canvas.fire('pointerup', { pointerId: eye });
assert(intent.forward > 0.99, 'lifting the look thumb keeps the walk');
canvas.fire('pointerup', { pointerId: pid });
stopped('then the walk thumb');

// 10. Turning the backend off zeroes the walk it wrote, and takes every listener with it.
pid = pushStick();
touch.disable();
stopped('the backend turned off mid-walk');
for (const t of [canvas, win, doc]) {
  for (const [type, fns] of Object.entries(t.fns)) assert.equal(fns.length, 0, `${type} listener removed on disable`);
}

console.log('test_touch_release: a lifted thumb always stops the walk — page-wide ends, lost capture, no finger left, blur/hidden, and a new thumb takes a latched stick (T-3899)');
