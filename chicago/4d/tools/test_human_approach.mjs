// SPDX-License-Identifier: GPL-3.0-or-later
// T-4293 (People H07): the camera's track and who it is about to meet (human-approach.js), on
// scripted cameras: velocity from frames, a teleport, the view, a route round a corner, a host,
// and the planner's asks for levels prepared ahead (tiers, the busy queue, the limit, a turn away).
import assert from 'node:assert/strict';
import {
  createApproach, createApproachPlanner, APPROACH_BEHIND_M, APPROACH_HOST_M, APPROACH_HOST_PREPARE_M, APPROACH_NEAR_M, APPROACH_HORIZON_S,
} from '../renderers/web/js/human-approach.js';

const DT = 1 / 60;
const close = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} vs ${b}`);
// Walk a camera along -z (north) at `speed` for `s` seconds, facing north.
function walked(speed, s = 1, from = 0) {
  const c = createApproach();
  for (let t = 0; t <= s + 1e-9; t += DT) c.sample(DT, 0, from - speed * t, { x: 0, z: -1 }, 45);
  return c;
}

{ // Standing: the distance now is the rank, for anyone in view.
  const c = walked(0, 0.5);
  const r = c.read(2, -15);
  close(r.closest, r.now, 1e-9, 'standing: closest is now');
  assert.equal(r.when, 0); assert.equal(r.inView, true); assert.equal(r.closing, false);
  close(r.rank, r.now, 1e-9, 'standing: rank is the distance');
}
{ // Walking at 1.4 m/s: smoothed to the pace, and a figure ahead ranks as nearer than it stands.
  const c = walked(1.4, 2);
  close(c.speed, 1.4, 0.02, 'the velocity settles on the pace');
  const r = c.read(2, c.position.z - 15);
  close(r.closest, Math.hypot(2, 15 - 1.4 * APPROACH_HORIZON_S), 0.1, 'closest along the path ahead');
  close(r.when, APPROACH_HORIZON_S, 1e-6, 'met at the end of the horizon');
  assert.ok(r.rank < r.now && r.closing, 'about to be met: ranked nearer');
  // One passed already ranks as it stands.
  const back = c.read(2, c.position.z + 10);
  assert.equal(back.closing, false);
}
{ // Out of view goes behind every visible figure; close by counts as in view whichever way.
  const c = walked(1.4, 2);
  const behind = c.read(0.5, c.position.z + 12);
  assert.equal(behind.inView, false);
  close(behind.rank, behind.now + APPROACH_BEHIND_M, 1e-9, 'behind: rank pushed back');
  const beside = c.read(0.5, c.position.z + APPROACH_NEAR_M - 1);
  assert.equal(beside.inView, true, 'within the near radius counts as in view');
  const host = c.read(0.5, c.position.z - 25, { host: true }), plain = c.read(0.5, c.position.z - 25);
  close(host.rank, Math.max(0, plain.rank - APPROACH_HOST_M), 1e-9, 'a selected host is brought forward in the order');
  assert.ok(host.rank >= 0, 'never past the front');
}
{ // A teleport (a jump of more than APPROACH_JUMP_M) starts the track again: no false velocity.
  const c = walked(1.4, 1);
  c.sample(DT, 500, 500, { x: 0, z: -1 });
  assert.equal(c.speed, 0, 'a teleport is not a velocity');
}
{ // On a route round a corner, the figure round it is met sooner than a straight line says.
  const route = [{ x: 0, z: 0 }, { x: 0, z: -3 }, { x: 8, z: -3 }];
  const straight = walked(2.6, 0.5, 0), routed = walked(2.6, 0.5, 0);
  routed.setRoute(route);
  const p = { x: 5, z: -4 };
  const a = straight.read(p.x, p.z), b = routed.read(p.x, p.z);
  assert.ok(b.closest < a.closest - 1, `the route round the corner meets it nearer (${b.closest.toFixed(2)} vs ${a.closest.toFixed(2)})`);
  assert.ok(b.rank < a.rank, 'and ranks it sooner');
  routed.sample(DT, 200, 200);
  assert.equal(routed.route, null, 'a camera that leaves its route forgets it');
}

// ---- The planner: asks levels prepared ahead of a figure about to be met, a few at a time.
const choose = (d) => (d < 12 ? 0 : d < 30 ? 1 : d < 60 ? 2 : 3);   // full's bands
function figure(id, x, z, lod) {
  return { id, inRange: true, indoors: false, disposed: false, root: { position: { x, z } }, lod, wanted: lod, tier: 'full', instance: {},
    parked: new Map(), prefetching: null, asked: [], prefetch(l) { this.asked.push(l); (this.prefetching ??= new Map()).set(l, true); return true; } };
}
function frames(planner, figures, n, { speed = 2.6, tier = 'full', yaw = 0, from = 0 } = {}) {
  const camera = { matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, -Math.sin(yaw), 0, Math.cos(yaw), 0, 0, 0, 0, 1] }, isPerspectiveCamera: true, fov: 60, aspect: 16 / 9 };
  for (let k = 0; k < n; k++) {
    const eye = { x: 0, z: from - speed * k * DT };
    planner.frame(DT, camera, eye, tier);
    for (const f of figures) { f.distance = Math.hypot(f.root.position.x - eye.x, f.root.position.z - eye.z); planner.actor(f); }
    planner.flush();
  }
}
{
  const ahead = [1, 2, 3, 4, 5].map((i) => figure(`a${i}`, 2, -12 - i, 1));
  const p = createApproachPlanner({ choose, max: 3 });
  frames(p, ahead, 60);
  const asked = ahead.filter((f) => f.asked.length);
  assert.equal(asked.length, 3, 'at most `max` levels prepared ahead at once');
  assert.deepEqual(asked.map((f) => f.id), ['a1', 'a2', 'a3'], 'nearest-ranked first');
  assert.ok(asked.every((f) => f.asked[0] === 0), 'the level the predicted distance asks for');
  assert.ok(ahead.every((f) => f.prefetchKeep), 'kept while in view');
  // Turned away: every one asked is no longer kept (its build is let go if not started).
  frames(p, ahead, 1, { speed: 0, yaw: Math.PI, from: -2.6 * 60 * DT });
  assert.ok(ahead.every((f) => f.prefetchKeep === false), 'turned away, nothing prepared ahead is kept');
  assert.ok(ahead.every((f) => f.approach.rank > APPROACH_BEHIND_M), 'and every one ranks behind');
}
{
  const fig = [figure('b1', 2, -14, 1)];
  const light = createApproachPlanner({ choose, tiers: ['full', 'balanced'] });
  frames(light, fig, 60, { tier: 'light' });
  assert.equal(fig[0].asked.length, 0, 'Light prepares nothing ahead');
  assert.ok(Number.isFinite(fig[0].approach.rank), 'but still ranks its figures');
  const busy = createApproachPlanner({ choose, busy: () => true });
  const fig2 = [figure('b2', 2, -14, 1)];
  frames(busy, fig2, 60);
  assert.equal(fig2[0].asked.length, 0, 'nothing prepared ahead while the queue is busy with what is asked for now');
  const still = createApproachPlanner({ choose });
  const fig3 = [figure('b3', 2, -14, 1)];
  frames(still, fig3, 60, { speed: 0 });
  assert.equal(fig3[0].asked.length, 0, 'a camera standing still prepares nothing ahead');
  const host = createApproachPlanner({ choose });
  host.approach.setHosts(['h1']);
  const fig4 = [figure('h1', 2, -25, 1)];
  frames(host, fig4, 2, { speed: 0 });
  assert.deepEqual(fig4[0].asked, [0], 'a selected host near enough is prepared at the nearest level at once');
  const far = createApproachPlanner({ choose });
  far.approach.setHosts(['h2']);
  const fig6 = [figure('h2', 2, -(APPROACH_HOST_PREPARE_M + 30), 2)];
  frames(far, fig6, 2, { speed: 0 });
  assert.equal(fig6[0].asked.length, 0, 'a host far off waits until the camera comes near');
  const off = createApproachPlanner({ choose });
  off.setPrefetch(false);
  const fig5 = [figure('b5', 2, -14, 1)];
  frames(off, fig5, 60);
  assert.equal(fig5[0].asked.length, 0, 'switched off, nothing prepared ahead');
}
console.log('human approach (T-4293): velocity, teleport, view, route, host; planner limit, order, turn away, tiers, busy queue, standing, host, off: PASS');
