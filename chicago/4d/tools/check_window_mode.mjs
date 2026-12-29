#!/usr/bin/env node
/**
 * T-3577 — Window mode (renderers/web/js/controls/window.js) and its wiring.
 *
 * Holds the projection to the datum (latitude and longitude land in the scene's own
 * East-North metres, checked against the datum's own origin and against a UTM point
 * computed independently), the compass corrections, the device-frame look (upright
 * and facing north looks north; turned left looks west; tipped back looks up), the
 * GPS hysteresis, the out-of-town refusal, the line-up drag and the hand-back, against
 * stand-ins; and reads main.js and index.html for the wiring. A real device's sensors
 * are not claimed here.
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = path.join(root, 'renderers/web');
const w = await import(pathToFileURL(path.join(web, 'js/controls/window.js')).href);
const THREE = await import(pathToFileURL(path.join(web, 'vendor/three-0.185.1/three.module.js')).href);
const { createIntent, createBackendSwitch } = await import(pathToFileURL(path.join(web, 'js/controls/intent.js')).href);
const datum = JSON.parse(await readFile(path.join(root, 'data/datum.json'), 'utf8'));
const main = await readFile(path.join(web, 'js/main.js'), 'utf8');
const html = await readFile(path.join(web, 'index.html'), 'utf8');

const checks = [];
function check(name, run) { run(); checks.push(name); }
const near = (a, b, eps) => Math.abs(a - b) <= eps;
const DEG = Math.PI / 180;

check('the datum\'s own origin projects to its own UTM origin, to within a metre', () => {
  const at = w.toLocal(datum.origin_lat, datum.origin_lon, datum);
  assert.ok(Math.hypot(at.e, at.n) < 1.5, `origin lands at ${at.e.toFixed(2)}, ${at.n.toFixed(2)}`);
});

check('UTM 16N matches a known point (the Krüger series, not a flat-earth guess)', () => {
  // 42 N, 87 W sits on zone 16's central meridian: easting 500000, northing 4649776.22 (GRS80).
  const u = w.latLonToUtm(42, -87);
  assert.ok(near(u.e, 500000, 0.01));
  assert.ok(near(u.n, 4649776.22, 0.05), `northing ${u.n}`);
  // A degree west of the meridian the easting falls by about 82.9 km.
  assert.ok(near(500000 - w.latLonToUtm(42, -88).e, 82_950, 300));
});

check('north is up and east is right: a fix 0.01 degrees north and east lands at about +1.1 km N, +0.83 km E', () => {
  const o = w.toLocal(datum.origin_lat, datum.origin_lon, datum);
  const p = w.toLocal(datum.origin_lat + 0.01, datum.origin_lon + 0.01, datum);
  assert.ok(near(p.n - o.n, 1110, 15) && near(p.e - o.e, 829, 15), `${p.e - o.e}, ${p.n - o.n}`);
});

check('the grid convergence west of the central meridian is small and negative here', () => {
  const g = w.gridConvergenceDeg(41.857, -87.623);
  assert.ok(g < 0 && g > -0.6, `${g}`);
});

check('?window-at= is read and checked', () => {
  assert.deepEqual(w.windowAt('?year=1904&window-at=41.8573,-87.6237'), { lat: 41.8573, lon: -87.6237 });
  assert.equal(w.windowAt('?window-at=95,0'), null);
  assert.equal(w.windowAt('?window-at=nope'), null);
  assert.equal(w.windowAt(''), null);
});

check('the compass: iOS\'s heading as given, an absolute alpha turned to clockwise, a relative one refused', () => {
  assert.equal(w.magneticHeading({ webkitCompassHeading: 90, alpha: 12 }), 90);
  assert.equal(w.magneticHeading({ webkitCompassHeading: null }), null);
  assert.equal(w.magneticHeading({ webkitCompassHeading: 30, webkitCompassAccuracy: -1 }), null);
  assert.equal(w.magneticHeading({ webkitCompassHeading: 30, webkitCompassAccuracy: 80 }), null);
  assert.equal(w.magneticHeading({ webkitCompassHeading: 0, webkitCompassAccuracy: 3 }), 0);
  assert.equal(w.magneticHeading({ absolute: true, alpha: 90 }), 270);
  assert.equal(w.magneticHeading({ absolute: false, alpha: 90 }), null);
});

check('the device frame: upright facing north looks north and level; turned left looks west; tipped back looks up', () => {
  let l = w.deviceLook(THREE, 0, 90, 0);
  assert.ok(near(l.yaw, 0, 1e-6) && near(l.pitch, 0, 1e-6), JSON.stringify(l));
  l = w.deviceLook(THREE, 90, 90, 0);
  assert.ok(near(l.yaw, 90 * DEG, 1e-6), JSON.stringify(l));
  l = w.deviceLook(THREE, 0, 120, 0);
  assert.ok(near(l.pitch, 30 * DEG, 1e-6), JSON.stringify(l));
  // A landscape iPad (screen turned 90) held upright still looks north.
  l = w.deviceLook(THREE, 90, 0, -90, 90);
  assert.ok(near(l.yaw, 0, 1e-6) && near(l.pitch, 0, 1e-6), JSON.stringify(l));
});

check('GPS wander under half the accuracy (never under 3 m) does not move you', () => {
  assert.equal(w.moveThreshold(2), w.MOVE_MIN_M);
  assert.equal(w.moveThreshold(20), 10);
});

function rig({ inBounds = () => true, search = '', atCurrentPosition = false } = {}) {
  const listeners = {};
  const win = {
    DeviceOrientationEvent: function () {},
    screen: { orientation: { angle: 0 } },
    addEventListener: (k, fn) => { listeners[k] = fn; },
    removeEventListener: (k) => { delete listeners[k]; },
  };
  const watched = [];
  const nav = { geolocation: { watchPosition: (ok) => { watched.push(ok); return 7; }, clearWatch: () => { watched.length = 0; } } };
  const state = { e: 0, n: 0, yaw: 0, pitch: 0, blocked: false };
  const teleports = [];
  const walker = { state, get bearingDeg() { return 0; }, teleport: (t) => { teleports.push(t); state.e = t.local_e; state.n = t.local_n; } };
  const intent = createIntent();
  const backends = createBackendSwitch(intent);
  const page = { name: 'touch' };
  backends.activate(page);
  const said = [];
  const changes = [];
  const surfaceListeners = {};
  const surface = { addEventListener: (k, fn) => { surfaceListeners[k] = fn; }, removeEventListener: (k) => { delete surfaceListeners[k]; },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) };
  const clock = { t: 1000 };
  const mode = w.createWindowMode({ THREE, walker, intent, backends, fallback: () => page, datum, inBounds,
    say: (l) => said.push(l), onChange: (on) => changes.push(on), surface, search, win, nav,
    atCurrentPosition, now: () => clock.t });
  return { mode, walker, intent, backends, page, said, changes, teleports, watched, listeners, surfaceListeners, win, clock };
}

await (async () => {
  const r = rig();
  assert.equal(r.mode.supported(), true);
  assert.equal(await r.mode.start(), true);
  assert.equal(r.backends.name, 'window');
  assert.equal(r.watched.length, 1, 'location is watched');
  // A fix at the river forks sets the visitor down there.
  r.watched[0]({ coords: { latitude: datum.origin_lat, longitude: datum.origin_lon, accuracy: 8 } });
  assert.equal(r.teleports.length, 1);
  assert.ok(Math.hypot(r.walker.state.e, r.walker.state.n) < 1.5);
  assert.match(r.said.at(-1), /GPS, ±8 m/);
  // Wander of a couple of metres does nothing; a real walk does.
  r.watched[0]({ coords: { latitude: datum.origin_lat + 0.00002, longitude: datum.origin_lon, accuracy: 8 } });
  assert.equal(r.teleports.length, 1, 'two metres of wander under ±8 m is not a move');
  assert.equal(r.mode.gliding, false, 'nor a walk');
  r.watched[0]({ coords: { latitude: datum.origin_lat + 0.0002, longitude: datum.origin_lon, accuracy: 8 } });
  assert.equal(r.teleports.length, 1, 'twenty metres is walked, not jumped');
  assert.equal(r.mode.gliding, true, 'twenty metres starts the walk');
  checks.push('a fix sets you down where you stand, wander inside the accuracy does not move you, and a real walk is walked');

  // iOS: facing magnetic east, upright. The view turns to (about) east in the grid.
  r.listeners.deviceorientation({ type: 'deviceorientation', alpha: 200, beta: 90, gamma: 0, webkitCompassHeading: 90 });
  r.mode.backend.update();
  const bearing = (-(r.intent.yawDelta) / DEG + 360) % 360;
  const expected = 90 + w.DECLINATION_DEG - w.gridConvergenceDeg(datum.origin_lat, datum.origin_lon);
  assert.ok(near(bearing, expected, 0.01), `bearing ${bearing} vs ${expected}`);
  checks.push('the compass turns the view, declination and grid convergence taken out');

  // A sideways drag lines the view up: dragging right turns the view left... by the drag.
  r.intent.clearLook();
  r.surfaceListeners.pointerdown({ pointerId: 1, clientX: 100 });
  r.surfaceListeners.pointermove({ pointerId: 1, clientX: 140 });
  r.listeners.pointerup({ pointerId: 1 });
  assert.ok(near(r.mode.offsetDeg, 40 * w.ALIGN_DEG_PER_PX, 1e-9));
  r.listeners.deviceorientation({ type: 'deviceorientation', alpha: 200, beta: 90, gamma: 0, webkitCompassHeading: 90 });
  r.mode.backend.update();
  const lined = (-(r.intent.yawDelta) / DEG + 360) % 360;
  assert.ok(near(degDiffAbs(lined, expected), 40 * w.ALIGN_DEG_PER_PX, 0.2), `lined ${lined}`);
  checks.push('a sideways drag lines the view up with the street');

  r.mode.stop();
  assert.equal(r.backends.active, r.page);
  assert.equal(r.watched.length, 0, 'location watch cleared');
  assert.deepEqual(r.changes, [true, false]);
  checks.push('closing the window hands the page\'s controls back and stops watching the location');
})();

function degDiffAbs(a, b) { return Math.abs(w.degDiff(a, b)); }

await (async () => {
  const r = rig({ inBounds: () => false });
  await r.mode.start();
  r.watched[0]({ coords: { latitude: 41.95, longitude: -87.65, accuracy: 5 } });
  assert.equal(r.teleports.length, 0);
  assert.match(r.said.at(-1), /outside this year's town/);
  checks.push('a fix outside the year\'s ground is said, never walked to');
})();

await (async () => {
  const r = rig({ search: '?window-at=41.8573,-87.6237' });
  await r.mode.start();
  assert.equal(r.watched.length, 0, '?window-at= stands in for the GPS');
  assert.equal(r.teleports.length, 1);
  checks.push('?window-at= places the visitor without the GPS');
})();

await (async () => {
  // T-3674: refused, the window still opens (the on-site tour needs no motion access): the
  // location sets the visitor down, no sensor is listened to, and a sideways drag turns the view.
  const r = rig({ search: '?window-at=41.8573,-87.6237' });
  r.win.DeviceOrientationEvent.requestPermission = async () => 'denied';
  assert.equal(await r.mode.start(), true);
  assert.equal(r.mode.motion, false);
  assert.equal(r.backends.name, 'window');
  assert.equal(r.listeners.deviceorientation, undefined, 'no sensor is listened to');
  assert.ok(r.said.some((l) => /no motion access · drag sideways to turn/.test(l)), r.said.join(' | '));
  assert.equal(r.teleports.length, 1, 'the address still sets the visitor down');
  r.mode.backend.update();
  assert.equal(r.intent.yawDelta, 0, 'nothing turns until the visitor drags');
  r.surfaceListeners.pointerdown({ pointerId: 1, clientX: 100 });
  r.surfaceListeners.pointermove({ pointerId: 1, clientX: 140 });
  r.listeners.pointerup({ pointerId: 1 });
  r.mode.backend.update();
  // Dragging right turns the view right (the bearing grows), as the line-up drag does.
  assert.ok(near(-r.intent.yawDelta / DEG, 40 * w.ALIGN_DEG_PER_PX, 1e-9), `${-r.intent.yawDelta / DEG}`);
  r.mode.stop();
  assert.equal(r.backends.active, r.page);
  checks.push('iOS motion permission refused: the window still opens, says so, and a sideways drag turns the view');
})();

check('smoothing: a lone wild fix moves the estimate only part way; the estimate\'s spread shrinks with agreeing fixes', () => {
  let est = w.smoothFix(null, { e: 0, n: 0 }, 8, 0);
  assert.deepEqual([est.e, est.n, est.v], [0, 0, 64]);
  est = w.smoothFix(est, { e: 0, n: 0 }, 8, 1000);
  const settled = est.v;
  assert.ok(settled < 64, `${settled}`);
  est = w.smoothFix(est, { e: 20, n: 0 }, 8, 2000);
  assert.ok(est.e > 2 && est.e < 12, `a 20 m outlier pulls the estimate ${est.e.toFixed(1)} m, not all the way`);
  // A fix far more precise than the estimate is believed almost whole.
  const sharp = w.smoothFix({ e: 0, n: 0, v: 400, t: 0 }, { e: 10, n: 0 }, 1, 0);
  assert.ok(sharp.e > 9.9, `${sharp.e}`);
});

check('the glide walks toward the estimate in the walker\'s frame, at a person\'s pace, and stops close by', () => {
  // Facing north (yaw 0), an estimate 10 m north is straight ahead.
  let g = w.glideStep({ e: 0, n: 0 }, { e: 0, n: 10 }, 0, 4.47);
  assert.ok(near(g.strafe, 0, 1e-9) && g.forward > 0, JSON.stringify(g));
  assert.ok(near(g.forward * 4.47, w.GLIDE_MAX_MPS, 1e-9), 'ten metres off walks at the top pace');
  // Facing north, an estimate due east is to the right.
  g = w.glideStep({ e: 0, n: 0 }, { e: 10, n: 0 }, 0, 4.47);
  assert.ok(near(g.forward, 0, 1e-9) && g.strafe > 0, JSON.stringify(g));
  // Facing west (yaw +90°, left of north), an estimate due west is straight ahead.
  g = w.glideStep({ e: 0, n: 0 }, { e: -10, n: 0 }, 90 * DEG, 4.47);
  assert.ok(near(g.strafe, 0, 1e-9) && g.forward > 0, JSON.stringify(g));
  // It eases in over the last metres and stops inside GLIDE_STOP_M.
  const slow = w.glideStep({ e: 0, n: 0 }, { e: 0, n: 1.5 }, 0, 4.47);
  assert.ok(slow.pace < w.GLIDE_MAX_MPS && slow.pace > 0, JSON.stringify(slow));
  const done = w.glideStep({ e: 0, n: 0 }, { e: 0, n: w.GLIDE_STOP_M / 2 }, 0, 4.47);
  assert.deepEqual([done.forward, done.strafe, done.pace], [0, 0, 0]);
});

await (async () => {
  // The glide through the backend: a walk of 20 m north is walked by the intent, never set down,
  // and ends close to the estimate; a blocked glide is set down after GLIDE_STUCK_S.
  const r = rig();
  await r.mode.start();
  r.watched[0]({ coords: { latitude: datum.origin_lat, longitude: datum.origin_lon, accuracy: 5 } });
  r.clock.t += 1000;
  r.watched[0]({ coords: { latitude: datum.origin_lat + 0.00018, longitude: datum.origin_lon, accuracy: 5 } });
  assert.equal(r.mode.gliding, true);
  const target = r.mode.estimate;
  let frames = 0;
  while (r.mode.gliding && frames < 2000) {
    r.clock.t += 1000 / 60;
    r.mode.backend.update(1 / 60);
    // The walker as walker.js moves it: camera-relative, at its walk pace.
    const y = r.walker.state.yaw;
    r.walker.state.e += (-Math.sin(y) * r.intent.forward + Math.cos(y) * r.intent.strafe) * 4.47 / 60;
    r.walker.state.n += (Math.cos(y) * r.intent.forward + Math.sin(y) * r.intent.strafe) * 4.47 / 60;
    r.intent.clearLook();
    frames++;
  }
  assert.equal(r.teleports.length, 1, 'the walk was walked');
  assert.ok(Math.hypot(r.walker.state.e - target.e, r.walker.state.n - target.n) < w.GLIDE_STOP_M + 0.05);
  assert.ok(frames / 60 > 3.5, `a ~10 m walk took ${(frames / 60).toFixed(1)} s, a person's pace`);
  assert.equal(r.intent.forward, 0, 'the intent is let go when the walk ends');
  // Blocked: a wall between. The visitor is set down after GLIDE_STUCK_S.
  r.clock.t += 1000;
  r.watched[0]({ coords: { latitude: datum.origin_lat + 0.0004, longitude: datum.origin_lon, accuracy: 5 } });
  assert.equal(r.mode.gliding, true);
  // The walker does not move (a wall, or someone in the way): no headway.
  for (let i = 0; i < 60 * (w.GLIDE_STUCK_S + 0.5); i++) { r.clock.t += 1000 / 60; r.mode.backend.update(1 / 60); }
  assert.equal(r.teleports.length, 2, 'held without headway, the visitor is set down');
  assert.equal(r.mode.gliding, false);
  // A jump past GLIDE_JUMP_M is set down at once.
  r.clock.t += 60_000;
  r.watched[0]({ coords: { latitude: datum.origin_lat + 0.002, longitude: datum.origin_lon, accuracy: 3 } });
  assert.equal(r.teleports.length, 3, 'a jump is set down, not walked');
  checks.push('the glide walks a real walk at a person\'s pace, sets down a walk that makes no headway or a jump, and lets go of the intent');

  // Tap: a quick touch that does not move inspects under the finger; a drag does not.
  r.surfaceListeners.pointerdown({ pointerId: 4, clientX: 600, clientY: 150 });
  r.listeners.pointerup({ pointerId: 4, clientX: 600, clientY: 150 });
  const asked = r.intent.takeInteract();
  assert.ok(asked && asked.source === 'point', 'a tap asks to interact');
  assert.ok(near(asked.point.x, 0.5, 1e-9) && near(asked.point.y, 0.5, 1e-9), JSON.stringify(asked.point));
  r.listeners.deviceorientation({ type: 'deviceorientation', alpha: 200, beta: 90, gamma: 0, webkitCompassHeading: 90 });
  r.surfaceListeners.pointerdown({ pointerId: 5, clientX: 100, clientY: 100 });
  r.surfaceListeners.pointermove({ pointerId: 5, clientX: 160, clientY: 100 });
  r.listeners.pointerup({ pointerId: 5, clientX: 160, clientY: 100 });
  assert.equal(r.intent.takeInteract(), false, 'a drag lines up, it does not tap');
  r.surfaceListeners.pointerdown({ pointerId: 6, clientX: 100, clientY: 100 });
  r.clock.t += w.TAP_MS + 50;
  r.listeners.pointerup({ pointerId: 6, clientX: 100, clientY: 100 });
  assert.equal(r.intent.takeInteract(), false, 'a long press is not a tap');
  checks.push('a tap in the window inspects what is under the finger; a drag or a long press does not');

  // Recenter: the line-up back to the compass, and the visitor set down on the estimate.
  assert.ok(r.mode.offsetDeg !== 0, 'the drag above lined the view up');
  r.walker.state.e += 5;
  const before = r.teleports.length;
  assert.equal(r.mode.recenter(), true);
  assert.equal(r.mode.offsetDeg, 0);
  assert.equal(r.teleports.length, before + 1);
  assert.ok(near(r.walker.state.e, r.mode.estimate.e, 1e-9));
  assert.match(r.said.at(-1), /recentered on the compass and GPS ±3 m/);
  r.mode.stop();
  assert.equal(r.mode.recenter(), false, 'nothing to recenter with the window shut');
  assert.equal(r.mode.estimate, null);
  checks.push('Recenter takes the line-up back to the compass and sets you down on the GPS');
})();

// T-4751. At the 1933 fair a phone held sideways and nearly level
// can cross gamma's +/-90 degree seam with a tiny change of pitch.
// Both triples point north in the motion frame. The compass measures
// the top edge, which still points the same way in both poses.
for (const side of [1, -1]) {
  const r = rig();
  r.win.screen.orientation.angle = side > 0 ? 90 : 270;
  await r.mode.start();
  const lat = 41.866, lon = -87.615;
  r.watched[0]({ coords: { latitude: lat, longitude: lon, accuracy: 6 } });
  const compass = (360 - side*90) % 360;
  const correction = w.DECLINATION_DEG - w.gridConvergenceDeg(lat,lon);
  const read = (over, turn=0, heading=compass) => {
    r.clock.t += 16;
    r.mode.feedOrientation({ type:'deviceorientation', alpha:(360+side*90+(over?180:0)-turn)%360,
      beta:over?180:0, gamma:side*(over?89:-89), webkitCompassHeading:heading, webkitCompassAccuracy:4 });
    r.mode.backend.update();
    r.walker.state.yaw += r.intent.yawDelta;
    r.walker.state.pitch += r.intent.pitchDelta;
    r.intent.clearLook();
    return -r.walker.state.yaw / DEG;
  };
  assert.ok(Math.abs(read(false,0,null))<.01,'no snap to an arbitrary bearing during calibration');
  assert.ok(near(read(false,12,null),12,.01),'motion works even with no compass');
  const start = read(false);
  assert.ok(near(w.degDiff(start,correction),0,.01),'initial landscape direction');
  let swing = 0;
  for (let k=0;k<240;k++) {
    const bearing=read(k%80<40);
    swing=Math.max(swing,Math.abs(w.degDiff(bearing,start)));
  }
  assert.ok(swing<.1,'two degrees of landscape tilt swung the bearing by '+swing);
  assert.ok(near(r.walker.state.pitch/DEG,-1,.01),'pitch still responds');
  for (let k=0;k<120;k++) {
    const bearing=read(false,0,k<60?(compass+115)%360:null);
    assert.ok(near(w.degDiff(bearing,start),0,.01),'compass excursions cannot steer a stationary window');
  }
  for (let turn=1;turn<=360;turn++) {
    assert.ok(near(w.degDiff(read(turn>90,turn),start+turn),0,.01),'follow an actual turn through north');
  }
  r.mode.recenter();
  assert.ok(near(w.degDiff(read(true,0,null),start),0,.01),'hold the view while waiting for north');
  assert.ok(near(w.degDiff(read(true,0,compass+27),start+27),0,.01),'recenter on the other side of level');
  r.surfaceListeners.pointerdown({ pointerId: 1, clientX: 100 });
  r.surfaceListeners.pointermove({ pointerId: 1, clientX: 140 });
  r.listeners.pointerup({ pointerId: 1 });
  r.mode.backend.update();
  assert.ok(near(-r.intent.yawDelta / DEG,40*w.ALIGN_DEG_PER_PX,.01),'align even between sensor events');
  r.mode.recenter();
  r.mode.stop();
  await r.mode.start();
  assert.ok(near(w.degDiff(read(false),start),0,.05),'new session takes a fresh bearing');
  r.mode.stop();
  checks.push('landscape '+side+': hold through level and compass drift, follow a turn, recenter and restart');
}

{
  const r = rig();
  await r.mode.start();
  const read = (type, alpha) => {
    r.mode.feedOrientation({ type, alpha, beta: 90, gamma: 0, absolute: type === 'deviceorientationabsolute' });
    r.mode.backend.update();
    return r.intent.yawDelta / DEG;
  };
  const north = read('deviceorientationabsolute', 0);
  assert.ok(near(read('deviceorientation', 120), north, .01), 'ignore competing relative events');
  assert.ok(near(read('deviceorientationabsolute', null), north, .01), 'ignore a lost sensor sample');
  assert.ok(near(read('deviceorientationabsolute', 45), north+45, .01), 'absolute turns still follow the phone');
  r.mode.stop();
  checks.push('absolute orientation keeps control on browsers with both event streams');
}

check('the key ships hidden, is offered only on a touch device or with ?window-at=, and pausing closes it', () => {
  assert.match(html, /<button[^>]*id="btn-window"[^>]*hidden/);
  assert.match(main, /windowKey\.hidden = !\(\(coarse \|\| windowAt\(location\.search\)\) && windowMode\.supported\(\)\)/);
  assert.match(main, /windowMode\.stop\(\); \/\/ T-3577/);
  assert.match(main, /if \(gateOpen \|\| xrMode\?\.presenting \|\| windowMode\?\.on/);
  assert.match(html, /<button[^>]*id="btn-window-recenter"[^>]*hidden/);
  assert.match(main, /recenterKey\.hidden = !on/);
  assert.match(main, /recenterKey\?\.addEventListener\('click', \(\) => windowMode\.recenter\(\)\)/);
  assert.match(main, /walkSpeed: \(\) => WALK\.speed/);
});

{
  const r = rig({ atCurrentPosition: true, search: '?window-at=41.88,-87.63' });
  Object.assign(r.walker.state, { e: -4, n: 1.7, yaw: 0.4, pitch: 0.1 });
  assert.equal(await r.mode.start(), true);
  assert.equal(r.watched.length, 0, 'indoor Window asks for no location watch');
  assert.equal(r.mode.pinned, false, 'a historical GPS test address cannot relocate an indoor visitor');
  r.mode.feedOrientation({ type: 'deviceorientation', alpha: 30, beta: 90, gamma: 0 });
  r.mode.backend.update();
  assert.ok(near(r.intent.yawDelta, 0, 1e-6), 'opening keeps the current view');
  r.mode.feedOrientation({ type: 'deviceorientation', alpha: 60, beta: 90, gamma: 0 });
  r.mode.backend.update();
  assert.ok(near(r.intent.yawDelta, 30 * DEG, 1e-6), 'the current view follows relative motion');
  assert.equal(r.mode.recenter(), true);
  assert.deepEqual(r.teleports, [], 'neither opening nor recentering teleports');
  r.mode.stop();
  assert.equal(r.backends.active, r.page);
  checks.push('Places Window stays at the visitor’s position and uses relative orientation');
}

for (const name of checks) console.log(`ok - ${name}`);
console.log(`check_window_mode: ${checks.length} checks passed`);
