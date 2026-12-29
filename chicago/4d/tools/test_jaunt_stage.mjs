#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-3553 (owner, 2026-11-14: "place all the right people at the right scenes from history so we
 * can witness the events ... you should be able to watch the event unfold"; and for students,
 * "Build-up and aftermath": no blow, shot or blood staged, the fallen lie still after). A jaunt
 * stop's `stage` is played by its people (renderers/web/js/jaunt-stage.js). Node only: the
 * beats by themselves, the controller with a recording adapter, the stage with stand-in figures,
 * and the two staged 1812 jaunts against their people and the ruling.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';
import { createJaunts, stagedIds, crowdKept } from '../renderers/web/js/jaunts.js';
import { createJauntStage, castAt, castFor, stageIds, stageLength, teamsFor, seatAt, POSES } from '../renderers/web/js/jaunt-stage.js';
import { createTransportLoop, routeFor } from '../renderers/web/js/transport-loop.js';
import { createTeamsterAssembly } from '../renderers/web/js/town-transport.js';

const read = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url)));
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} vs ${b}`);

// ---- the beats by themselves.
const stop = { id: 's', stage: { caption: 'x', liberty: 'L-x', cast: [
  { person: 'a', at: [0, 0], heading: 0, beats: [{ t: 2, walk: [[0, 10], [10, 10]], pace: 2 }, { t: 30, hide: true }] },
  { person: 'b', at: [5, 5], pose: 'kneel', tier: 'desktop', beats: [{ t: 4, pose: 'stand' }, { t: 6, place: [50, 50], show: true }] },
  { extra: 'c', dress: 'potawatomi_man_1812', at: [1, 1], hidden: true, beats: [{ t: 1, show: true }, { t: 3, talk: true }] },
  { person: 'bad', at: ['x', 0] },
] } };
assert.deepEqual(stageIds(stop), ['a', 'b', 'bad']);
assert.deepEqual(stagedIds(stop), stageIds(stop), 'the controller and the stage agree on who is staged');
assert.deepEqual(castFor(stop).map((c) => c.person ?? c.extra), ['a', 'b', 'c'], 'a castmate with no mark is left out');
assert.deepEqual(castFor(stop, 'light').map((c) => c.person ?? c.extra), ['a', 'c'], 'Light leaves out the desktop-only crowd');
let s = castAt(stop.stage.cast[0], 0);
assert.deepEqual([s.e, s.n, s.heading, s.hidden], [0, 0, 0, false]);
s = castAt(stop.stage.cast[0], 4);            // 2 s at 2 m/s
near(s.n, 4, 'half way up the first leg'); near(s.heading, 0, 'walking north');
s = castAt(stop.stage.cast[0], 9);            // 14 m along: 4 m into the second leg
near(s.e, 4, 'round the corner'); near(s.n, 10, 'round the corner'); near(s.heading, 90, 'walking east');
s = castAt(stop.stage.cast[0], 40);
assert.deepEqual([s.e, s.n, s.hidden], [10, 10, true], 'at the end of the way, and gone in');
s = castAt(stop.stage.cast[1], 5);
assert.deepEqual([s.pose, s.e], ['stand', 5], 'risen from kneeling');
s = castAt(stop.stage.cast[1], 7);
assert.deepEqual([s.e, s.n, s.hidden], [50, 50, false], 'found across the river');
s = castAt(stop.stage.cast[2], 0.5);
assert.equal(s.hidden, true); assert.equal(castAt(stop.stage.cast[2], 3.5).talk, true);
near(stageLength(stop), 30, 'the stage runs to its last beat');
console.log('PASS a castmate stands, walks its way at its pace, turns, kneels and rises, hides, shows and is found elsewhere by its beats');

// ---- the controller: built on the way, played on arrival, kept out of the crowd, released at the end.
{
  const walk = read('data/jaunts/_fixtures/fixture-walk.json');
  walk.stops[0].stage = { caption: 'c', liberty: 'L-x', cast: [{ person: 'peck_philip', at: [0, 0] }] };
  walk.stops[0].people = ['peck_philip', 'kinzie_juliette'];
  walk.stops[1].stage = { caption: 'c', liberty: 'L-x', cast: [{ person: 'kinzie_juliette', at: [0, 0] }] };
  const calls = [], held = [];
  const stage = { sync: (st, o) => calls.push(['sync', st.id, o.arrived]), replay: () => { calls.push(['replay']); return true; }, release: () => calls.push(['release']) };
  const crowd = { hold: (ids) => held.push([...ids]), restore: () => held.push('restore') };
  const travel = { mode: 'walk', setMode(v) { this.mode = v; }, stop() {}, go() { return true; } };
  const c = createJaunts({ load: async () => walk, resolve: (x) => x, place: () => true, enter: () => true, travel,
    showMenu() {}, render() {}, openDetail() {}, closeDetail() {}, onError(e) { throw e; }, storage: null, stage, crowd });
  await c.start(walk.id);
  assert.deepEqual(calls.at(-1), ['sync', walk.stops[0].id, true], 'at the first stop its stage plays');
  assert.deepEqual(held.at(-1), ['kinzie_juliette'], 'the staged person is not kept in the crowd as well');
  assert.deepEqual(crowdKept(c.state), ['kinzie_juliette']);
  assert.equal(c.replay(), true, 'Watch again at a stop with a stage');
  assert.deepEqual(calls.at(-1), ['replay']);
  c.next();
  assert.deepEqual(calls.at(-1), ['sync', walk.stops[1].id, false], 'on the way, the next stage is built but not played');
  assert.equal(c.replay(), false, 'nothing to watch again on the way');
  const n = calls.length;
  c.straight();
  assert.equal(calls.length, n, 'the same leg again changes nothing');
  c.menu();
  assert.deepEqual(calls.at(-1), ['release'], 'the menu takes the stage away');
  c.resume();
  assert.equal(calls.at(-1)[0], 'sync', 'resuming brings it back');
  c.end();
  assert.deepEqual(calls.at(-1), ['release'], 'End takes it away');
}
console.log('PASS the controller builds a stop\'s stage on the way, plays it on arrival, keeps the staged out of the crowd and takes it away at the end');

// ---- the stage with stand-in figures.
{
  const made = [];
  const actor = (instance) => ({ instance, e: 0, n: 0, heading: 0, posture: null, indoors: false, disposed: false, path: null, walks: [], talking: false, greets: 0,
    root: { visible: true }, lod: 1, updates: 0,
    setState() {}, place() {}, setIndoors(v) { this.indoors = v; }, turnTo(h) { this.heading = h; },
    setPosture(kind, o) { this.posture = kind === 'stand' ? null : { kind, seconds: o.seconds }; },
    walkPath(pts, o) { this.walks.push({ pts, ...o }); this.path = pts; return true; },
    actions: { setTalk(v) { this.owner.talking = v; }, greet() { this.owner.greets++; } },
    update() { this.updates++; }, dispose() { this.disposed = true; } });
  const humans = { shown: true, get: (id) => (id === 'a' ? { instance: { id: 'hi_a', scene: '1812', appearance: { asset_id: 'x' } }, person: { id: 'a' } } : null),
    createActor(instance, o) { const a = actor(instance); a.actions.owner = a; a.identity = o.identity; made.push(a); return a; } };
  const resolve = (id) => (id === 'b' ? { instance: { id: 'in_b', scene: '1812', appearance: { asset_id: 'y' } }, person: { id: 'b' } } : null);
  let tier = 'full';
  const st = createJauntStage({ humans, resolve, tier: () => tier, eye: () => ({ x: 0, y: 1.6, z: 0 }) });
  st.sync(stop, { arrived: false });
  assert.equal(made.length, 3, 'a town figure, an inside-only figure and an unnamed one; no mark, no figure');
  const [a, b, c] = st.cast;
  assert.ok(a.instance.id.startsWith('stage:s:0:a') && a.instance.person_id === 'a', 'a figure of its own, never the town\'s');
  assert.deepEqual([b.e, b.n, b.posture?.kind], [5, 5, 'kneel'], 'in place and posed before the visitor arrives');
  assert.equal(c.indoors, true); assert.equal(c.identity.kind, 'extra'); assert.equal(c.instance.appearance.asset_id, 'potawatomi_man_1812');
  st.update(5);
  assert.equal(a.walks.length, 0, 'nothing plays until the visitor arrives');
  st.sync(stop, { arrived: true });
  st.update(2.5);
  assert.equal(a.walks.length, 1, 'the walk at 2 s'); assert.equal(a.walks[0].speed, 2); assert.equal(c.indoors, false, 'shown at 1 s');
  st.update(2);
  assert.equal(b.posture, null, 'risen at 4 s'); assert.equal(c.talking, true, 'talking at 3 s');
  st.update(2);
  assert.deepEqual([b.e, b.n, b.indoors], [50, 50, false], 'found across the river at 6 s');
  assert.ok(a.updates > 0, 'every figure updated each frame');
  assert.equal(st.replay(), true);
  assert.ok(made.slice(0, 3).every((x) => x.disposed), 'Watch again builds the stage afresh');
  assert.equal(st.clock, 0);
  tier = 'light';
  st.release();
  assert.ok(made.every((x) => x.disposed), 'released, every staged figure goes');
  st.sync(stop, { arrived: true });
  assert.deepEqual(st.cast.map((x) => x.instance.person_id ?? x.instance.appearance.asset_id), ['a', 'potawatomi_man_1812'], 'a phone draws the stage without its desktop-only crowd');
  humans.shown = false;
  st.update(0.1);
  assert.ok(st.cast.every((x) => x.root.visible === false), 'Settings > Show > People still hides them');
  st.sync({ id: 'none' });
  assert.equal(st.cast.length, 0, 'a stop with no stage takes the last one away');
}
console.log('PASS the stage makes its own figures, poses them, plays their beats on arrival, plays again, and drops the desktop crowd on phones');

// ---- T-3553 (the owner, 2026-11-16: "make sure there are interactive people"): a castmate is met.
{
  const fig = (instance) => { const a = { instance, e: 0, n: 0, heading: 0, posture: null, indoors: false, disposed: false, path: null, greets: 0,
    root: { visible: true }, body: {}, person: instance.person_id ? { id: instance.person_id, name: 'Mr. A' } : null, proxy: { name: 'proxy' },
    setState() {}, place() {}, setIndoors(v) { a.indoors = v; }, turnTo(h) { a.heading = h; },
    setPosture(kind) { a.posture = kind === 'stand' ? null : { kind }; }, walkPath(pts) { a.path = pts; return true; },
    actions: { talking: false, setTalk(v) { a.actions.talking = v; }, greet() { a.greets++; } }, update() {}, dispose() { a.disposed = true; } };
    return a; };
  const humans = { shown: true, get: (id) => ({ instance: { id: `hi_${id}`, scene: '1812', appearance: { asset_id: 'x' } }, person: { id, name: 'Mr. A' } }), createActor: (i) => fig(i) };
  const st = createJauntStage({ humans, eye: () => ({ x: 0, y: 1.6, z: 0 }) });
  st.sync({ id: 'm', stage: { cast: [{ person: 'a', at: [0, 10], heading: 90 }, { extra: 'w', dress: 'potawatomi_man_1812', name: 'One of the warriors; name not recorded', at: [3, 10], pose: 'kneel' }] } }, { arrived: true });
  const [a, w] = st.cast;
  const ray = (target) => ({ intersectObjects: (objects) => (objects.includes(target.proxy) ? [{ object: target.proxy, distance: 9, point: null }] : []) });
  const hitA = st.pick(ray(a));
  assert.equal(hitA.personId, 'a'); assert.equal(hitA.name, 'Mr. A'); assert.equal(hitA.distance, 9);
  assert.equal(st.meet(hitA, { e: 0, n: 0 }), true, 'one standing free greets the visitor');
  assert.equal(a.greets, 1); assert.equal(Math.round(a.heading), 180, 'turned to the visitor');
  const hitW = st.pick(ray(w));
  assert.equal(hitW.personId, null); assert.equal(hitW.name, 'One of the warriors; name not recorded', 'an unnamed figure says who it stands for');
  assert.equal(st.meet(hitW, { e: 0, n: 0 }), false, 'one kneeling for the scene keeps their pose');
  assert.equal(w.greets, 0);
  {
    // T-3553: an unnamed figure given a name of ours says it with what they stand for.
    const st2 = createJauntStage({ humans, eye: () => ({ x: 0, y: 1.6, z: 0 }) });
    st2.sync({ id: 'n', stage: { cast: [{ extra: 'v', dress: 'potawatomi_man_1812', name: 'Red Thunder', about: 'One of the warriors; name reconstructed', at: [3, 10] }] } }, { arrived: true });
    const hitV = st2.pick(ray(st2.cast[0]));
    assert.equal(hitV.name, 'Red Thunder'); assert.equal(hitV.about, 'One of the warriors; name reconstructed');
    assert.equal(st2.named[0].grade, 'reconstructed', 'a name of ours on a staged figure reads reconstructed');
    st2.release();
  }
  w.indoors = true;
  assert.equal(st.pick(ray(w)), null, 'one out of sight is not met');
  assert.equal(st.pick(null), null);
  st.release();
}
console.log('PASS a castmate is picked as anyone of the town is, and one standing free turns and greets the visitor');

// ---- T-3553 (the owner, 2026-11-29, at the fire's edge: people "materialize and fade in and out in
// front of me"): a stage let go as its people go: nobody shown again, those out walk on until
// hidden, one in sight stays until out of it, then the stage is gone.
{
  const fig = (instance) => { const a = { instance, e: 0, n: 0, heading: 0, posture: null, indoors: false, disposed: false, path: null,
    root: { visible: true }, body: {}, person: null, proxy: { name: 'proxy' }, onArrive: null,
    setState() {}, place() {}, setIndoors(v) { a.indoors = v; a.root.visible = !v; }, turnTo(h) { a.heading = h; },
    setPosture() {}, walkPath(pts, o) { a.path = pts; a.onArrive = o?.onArrive ?? null; return true; },
    actions: { setTalk() {} }, update() {}, dispose() { a.disposed = true; } };
    return a; };
  const humans = { shown: true, get: () => null, createActor: (i) => fig(i) };
  // Looking north (the camera's forward is -z in its matrix: elements[8..10] = (0, 0, 1)).
  const cam = { matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } };
  const st = createJauntStage({ humans, eye: () => ({ x: 0, y: 1.6, z: 0 }), view: () => cam });
  st.sync({ id: 'roam:1', stage: { cast: [
    { extra: 'walker', dress: 'x', name: 'A man (unnamed)', at: [0, 40], beats: [{ t: 0, place: [0, 40], show: true, walk: [[0, 60]], pace: 1.5 }, { t: 20, hide: true }, { t: 30, place: [0, 40], show: true, walk: [[0, 60]] }] },
    { extra: 'sitter', dress: 'x', name: 'A woman (unnamed)', at: [5, 20], beats: [] },
  ] } }, { arrived: true });
  const [walker, sitter] = st.cast;
  st.update(1);
  assert.ok(!walker.indoors && walker.path, 'the walker is out, walking');
  st.drain();
  assert.ok(st.draining && st.active, 'let go, the stage stays while its people are in sight');
  st.update(19.5); walker.onArrive?.(); st.update(1);
  assert.ok(walker.indoors, 'the walker goes in at the end of their walk');
  st.update(15);
  assert.ok(walker.indoors && !walker.disposed, 'and is not shown again');
  assert.ok(st.active && !sitter.disposed, 'one sitting in sight stays');
  // The visitor turns away (looking south): the sitter is out of sight, and the stage is gone.
  cam.matrixWorld.elements = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1];
  st.update(0.1);
  assert.ok(!st.active && walker.disposed && sitter.disposed, 'once nobody is in sight the stage is gone');
}
console.log('PASS a stage let go keeps its people until they are in or out of sight, and shows nobody again');

// ---- a stage takes a town team: its wagon goes the stage's way, its riders sit in it (T-3553).
{
  // The town's own loop, taken: 'staged' moves only by the stage, turns its wheels by the ground
  // covered, refuses the reins, and goes back on its round where it left it.
  const posed = [];
  let advanced = 0, stopped = 0;
  const assembly = { pose(p) { posed.push(p); }, advance(dt, ds) { advanced += ds; }, stop() { stopped++; }, visible() {} };
  const loop = createTransportLoop({ id: 'fort', name: 'Fort wagon', route: routeFor({ kind: 'circle', center_enu_m: [0, 0], radius_m: 18 }), assembly,
    speed_m_s: 1.3, wheelbase_m: 2.35, track_m: 1.21, root_ahead_of_rear_axle_m: 1.175, driver_local_m: [1.3, 0, 4.4],
    wheel_radii_m: [0.685, 0.685, 0.535, 0.535], heightAt: (e) => e * 0.01, steering_limit_deg: 30 });
  const round = loop.pose;
  assert.equal(loop.stage(), true); assert.equal(loop.mode, 'staged');
  assert.equal(loop.takeReins(), false, 'the visitor cannot take the reins of a team in a scene');
  assert.equal(loop.stageTo({ e: 100, n: 50, heading_deg: 180, dt: 0.1 }), true);
  assert.deepEqual([loop.pose.e, loop.pose.n], [100, 50]);
  assert.ok(Math.abs(loop.heading_deg - 180) < 1e-9, 'it faces the way the stage says');
  loop.stageTo({ e: 100, n: 48.7, heading_deg: 180, dt: 1 });
  assert.ok(Math.abs(advanced - 1.3) < 1e-9, 'its gait goes by the ground it covers');
  const wheels = loop.snapshot().wheel_rotation_rad;
  assert.ok(Math.abs(wheels[0] - 1.3 / 0.685) < 1e-9 && Math.abs(wheels[2] - 1.3 / 0.535) < 1e-9, 'the wheels turn by it');
  assert.ok(loop.pose.height >= 100 * 0.01, 'on uneven ground it rides on its highest wheel, refused nowhere');
  loop.update(5, { drawn: true });
  assert.deepEqual([loop.pose.e, loop.pose.n], [100, 48.7], 'the frame never moves a staged team');
  loop.stageTo({ e: 100, n: 48.7, heading_deg: 180, dt: 1 });
  assert.ok(stopped > 0, 'standing, the team stands');
  assert.equal(loop.unstage(), true); assert.equal(loop.mode, 'route');
  assert.ok(Math.hypot(loop.pose.e - round.e, loop.pose.n - round.n) < 1e-9, 'given back, it is on its round where it left it');

  // The stage drives a stand-in team and seats a rider on it.
  const team = { mode: 'route', disposed: false, pose: null, places: [], released: 0,
    stage() { this.mode = 'staged'; return true; }, unstage() { this.mode = 'route'; this.released++; return true; },
    stageTo(p) { this.places.push(p); this.pose = { e: p.e, n: p.n, height: 2 }; return true; } };
  let loaded = 0, ready = false;
  const made = [];
  const humans = { shown: true, get: () => null,
    createActor(instance) { const a = { instance, e: 0, n: 0, heading: 0, standY: null, root: { visible: true }, path: null,
      setState() {}, place() {}, setIndoors() {}, setPosture(kind) { this.posture = kind; }, turnTo() {}, walkPath() {}, actions: {}, update() {}, dispose() { this.disposed = true; } };
      made.push(a); return a; } };
  const stop = { id: 'col', stage: { caption: 'x', liberty: 'L-x', cast: [
    { extra: 'girl', dress: 'child_girl_1812', name: 'A girl', at: [0, 10], pose: 'sit', ride: { team: 'fort', seat: [0.24, 0.955, 1.05] } }],
  teams: [{ team: 'fort', at: [0, 10], heading: 180, beats: [{ t: 0, walk: [[0, -20]], pace: 1.3 }] }] } };
  assert.equal(teamsFor(stop).length, 1);
  assert.ok(stageLength(stop) > 23, 'a team\'s way counts in how long the scene plays');
  const st = createJauntStage({ humans, eye: () => ({ x: 0, y: 1.6, z: 0 }), teams: { get: (id) => (ready && id === 'fort' ? team : null), load: () => { loaded++; } } });
  st.sync(stop, { arrived: false });
  st.update(0.1);
  assert.equal(loaded, 1, 'a team not yet loaded is asked for');
  ready = true;
  st.update(0.1);
  assert.equal(team.mode, 'staged', 'then taken for the scene');
  assert.deepEqual([team.places.at(-1).e, team.places.at(-1).n], [0, 10], 'standing at its mark until the visitor arrives');
  st.sync(stop, { arrived: true });
  st.update(10);
  assert.ok(Math.abs(team.places.at(-1).n - (10 - 13)) < 1e-6, 'it goes the stage\'s way at its pace');
  const girl = made[0], seat = seatAt({ e: 0, n: -3, heading: 180, height: 2 }, [0.24, 0.955, 1.05]);
  assert.ok(Math.abs(girl.e - seat.e) < 1e-9 && Math.abs(girl.n - seat.n) < 1e-9 && Math.abs(girl.standY - 2.955) < 1e-9, 'the rider sits at her seat on it');
  assert.ok(Math.abs(seat.n - (-3 - 1.05)) < 1e-9 && Math.abs(seat.e - 0.24) < 1e-9, 'a seat ahead is ahead the way the team faces; +x is its left');
  assert.equal(girl.posture, 'sit');
  assert.equal(st.snapshot().teams[0].taken, true);
  st.release();
  assert.equal(team.mode, 'route', 'the scene over, the team goes back to its round');

  // A correct seat coordinate is not enough. A standing shuffle used to pull the pelvis
  // down to reach the road while the actor's root rode smoothly on the 1812 wagon.
  const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
  register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
    if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
    if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
    return next(s, c);
  }`)}`, import.meta.url);
  const THREE = await import('three');
  const { HumanActor } = await import('../renderers/web/js/humans.js');
  const loader = await gltfLoader();
  const bytes = fs.readFileSync(new URL('../assets/humans/web/child_girl_1812.lod0.glb', import.meta.url));
  const gltf = await loader.parseAsync(geometryOnly(bytes), '');
  const eye = new THREE.Vector3(4, 2, -8), hip = new THREE.Vector3();
  const ride = createJauntStage({ eye: () => eye, teams: { get: () => loop }, parent: new THREE.Group(),
    humans: { createActor(instance) {
      return new HumanActor({ instance: { ...instance, lod: { policy: 'fixed', fixed: 0 } }, assets: { release() {} } });
    } } });
  ride.sync(stop, { arrived: true });
  const [child] = ride.cast;
  child.show(child.build(gltf, 0));
  const pelvis = child.body.scene.getObjectByName('pelvis');
  assert.ok(pelvis && child.gait?.bound && child.life?.bound, 'the passenger has a posed skeleton');
  const heights = [];
  for (let i = 0; i < 96; i++) {
    ride.update(1 / 24);
    heights.push(pelvis.getWorldPosition(hip).y - loop.pose.height);
  }
  assert.ok(loop.pose.n < 5, 'the wagon moved at least five metres');
  const bounce = Math.max(...heights) - Math.min(...heights);
  assert.ok(bounce < 0.02, `a seated passenger stays on the moving wagon (hip travel ${bounce} m)`);
  ride.release();
}
console.log('PASS a stage takes a town team for its scene: the wagon goes the stage\'s way, its riders sit in it, and it goes back to its round after');

// ---- the staged 1812 jaunts: their people, their marks, and the ruling.
const people = new Set(read('data/sidecars/1812/people.json').people.map((p) => p.id));
// A wagon's driver is drawn on the wagon all day (data/transport/driven/loops.json): never cast.
const loops = fs.readFileSync(new URL('../data/transport/driven/loops.json', import.meta.url), 'utf8');
const young = /child|infant|_son$|_daughter$|kinzie_(john_h|ellen|maria|robert)/;
for (const name of ['battle-of-fort-dearborn', 'killing-of-jean-lalime']) {
  const jaunt = read(`data/jaunts/${name}.json`);
  const staged = jaunt.stops.filter((st) => st.stage);
  assert.ok(staged.length >= 8, `${name}: its stops are staged`);
  assert.ok(jaunt.liberties.includes('L-1812-staged-jaunts-3553'), `${name}: the staging is a declared liberty`);
  for (const st of staged) {
    const where = `${name}/${st.id}`;
    const ids = stageIds(st);
    assert.equal(new Set(ids).size, ids.length, `${where}: nobody twice in one scene`);
    for (const id of ids) assert.ok(people.has(id), `${where}: ${id} is a person of 1812`);
    for (const id of ids) assert.ok(!loops.includes(`"${id}"`), `${where}: ${id} drives a wagon in town, so would be drawn twice`);
    const cast = st.stage.cast;
    assert.ok(castFor(st, 'light').length >= Math.min(cast.length, 2), `${where}: a phone keeps the scene's people`);
    assert.ok(castFor(st, 'light').length <= 90, `${where}: a phone's stage stays within its people (${castFor(st, 'light').length})`);
    for (const c of cast) {
      const poses = [c.pose, ...(c.beats || []).map((x) => x.pose)].filter(Boolean);
      for (const p of poses) assert.ok(POSES.includes(p), `${where}: ${p} is a pose`);
      if (c.person && young.test(c.person)) assert.ok(!poses.includes('lie'), `${where}: no child is ever shown fallen (${c.person})`);
      for (const b of c.beats || []) assert.deepEqual(Object.keys(b).filter((k) => !['t', 'walk', 'pace', 'heading', 'face', 'pose', 'ease', 'talk', 'greet', 'hide', 'show', 'place', 'torch', 'ignite', 'cross', 'borne', 'dismount', 'carry'].includes(k)), [],
        `${where}: a beat is only a move, a turn, a pose, a word of the hand, a way in or out, a boat crossed in, a bier carried, a torch put to a building, getting down from a horse, or a thing taken up or put down (T-3553, 2026-11-28)`);
      if ((c.beats || []).some((b) => b.torch || b.ignite)) assert.ok(st.stage.fire, `${where}: a torch only where the stop burns`);
    }
    assert.ok(stageLength(st) < 300, `${where}: the scene plays out in minutes`);
  }
}
const battle = read('data/jaunts/battle-of-fort-dearborn.json');
const column = battle.stops.find((x) => x.id === 'river-mouth');
const anchorEN = [1150, -490];
const passed = castFor(column).filter((c) => c.person && (c.beats || []).some((b) => b.walk)).filter((c) => {
  const a = castAt(c, 0), z = castAt(c, 600);
  return a.n > anchorEN[1] && z.n < anchorEN[1];
});
assert.ok(passed.length >= 60, `the column comes down from the north and passes the visitor (${passed.length})`);
const bank = battle.stops.find((x) => x.id === 'the-bank');
const waiting = bank.stage.cast.filter((c) => ['prone', 'kneel', 'kneel2', 'crouch', 'sit'].includes(c.pose));
assert.ok(waiting.length >= 30, 'the warriors wait behind the bank lying, kneeling and crouched');
// The column's wagons (Kevin, 2026-11-14: the women and children in wagons): the town's two
// teams, driven by their own drivers, with the children and some of the women sitting in them.
const rows = JSON.parse(loops).rows;
for (const st of [column, bank]) {
  const taken = teamsFor(st).map((x) => x.team).sort();
  assert.deepEqual(taken, ['fort_wagon_loop_1812', 'shore_road_wagon_haul_1812'], `${st.id}: both of the town's wagons go with the column`);
  for (const id of taken) assert.ok(rows.some((r) => r.id === id && r.scene === '1812' && r.person_id), `${st.id}: ${id} is a team of 1812 with its own driver`);
  const riders = st.stage.cast.filter((c) => c.ride);
  assert.ok(riders.length >= 12, `${st.id}: the children and some women ride (${riders.length})`);
  assert.ok(riders.every((c) => taken.includes(c.ride.team) && c.pose === 'sit' && !c.tier), `${st.id}: every rider sits in a wagon the stage takes, on phones too`);
  assert.ok(riders.filter((c) => young.test(c.person)).length >= 10, `${st.id}: the children are in the wagons`);
  for (const team of taken) {
    const seats = riders.filter((c) => c.ride.team === team).map((c) => c.ride.seat.join());
    assert.equal(new Set(seats).size, seats.length, `${st.id}: one rider a seat in ${team}`);
  }
}
const wagonPassed = teamsFor(column).filter((c) => castAt(c, 0).n > anchorEN[1] && castAt(c, 600).n < anchorEN[1]);
assert.equal(wagonPassed.length, 2, 'the wagons come down from the north and pass the visitor with the column');
console.log('PASS the two 1812 story jaunts stage their own people, keep them on phones, pass the column by, and never show a child fallen');

// ---- the burning of the fort (the owner, 2026-11-16: "witness and also join the party and help
// light Fort Dearborn on fire"): the morning after the battle, before the gate; the young men of
// the gathering put brands to the buildings, the visitor may too, the magazine stands; and from
// Ouilmette's house an hour later the fort is still burning across the river. In both tellings.
for (const name of ['battle-of-fort-dearborn', 'battle-of-fort-dearborn-adults']) {
  const jaunt = read(`data/jaunts/${name}.json`), ids = jaunt.stops.map((x) => x.id);
  const burn = jaunt.stops.find((x) => x.id === 'the-burning');
  assert.ok(burn && ids.indexOf('the-burning') === ids.indexOf('kinzie-house') + 1 && burn.next === 'war-party', `${name}: the burning comes the morning after the battle, before the war party and the search at Ouilmette's`);
  assert.equal(burn.date, '1812-08-16', `${name}: on the 16th (Heald: 'The next morning')`);
  const fire = burn.stage.fire;
  assert.ok(fire.visitor && fire.open_gates && jaunt.liberties.includes(fire.liberty), `${name}: the visitor holds a brand; the burning is a declared liberty`);
  assert.deepEqual(fire.stands, ['first_fort_dearborn_magazine'], `${name}: the brick magazine 'alone defied the fire' (Quaife)`);
  for (const id of ['first_fort_dearborn_officers_barracks', 'first_fort_dearborn_blockhouse_nw', 'first_fort_dearborn_blockhouse_se', 'first_fort_dearborn_pickets_outer', 'first_fort_dearborn_pickets_inner'])
    assert.ok(fire.burns.includes(id), `${name}: ${id} burns`);
  assert.ok(!fire.burns.some((id) => /outer_(factory|agents|stable|bake|armourers|merchants|interpreters)/.test(id)), `${name}: the outbuildings no account burns are left standing`);
  const lit = burn.stage.cast.flatMap((c) => (c.beats || []).filter((b) => b.ignite).map((b) => ({ c, b })));
  assert.ok(lit.length >= 8 && new Set(lit.map((x) => x.b.ignite)).size >= 8, `${name}: the brands go to the barracks, the blockhouses and the pickets (${lit.length})`);
  for (const { c, b } of lit) {
    assert.ok(fire.burns.includes(b.ignite), `${name}: ${c.extra} lights what burns`);
    assert.ok((c.beats || []).some((x) => x.torch === true && x.t < b.t), `${name}: ${c.extra} carries a brand to it`);
    assert.ok(!c.person, `${name}: who carried which brand is not recorded, so the men are unnamed`);
  }
  assert.ok(Math.min(...lit.map((x) => x.b.t)) < 35, `${name}: the first fire is set within the first half minute`);
  assert.ok(castFor(burn, 'light').length >= 10, `${name}: a phone keeps the men with the brands`);
  const after = jaunt.stops.find((x) => x.id === 'ouilmette').stage.fire;
  assert.ok(after && !after.visitor && after.lit.length >= 9 && after.start_s >= 60, `${name}: from Ouilmette's the fort is still burning`);
}
// The stage hands the fire its buildings and the torches their moment: a castmate's ignite lights
// the building at the brand when the motion reaches the logs; the visitor's kindle only at a stop
// that offers it, once arrived; Watch again starts the fire over; and the stop let go gives it back.
{
  const calls = [];
  const burn = { active: false, start(spec) { this.active = true; calls.push(['start', spec.burns.length]); }, ignite(id, at) { calls.push(['ignite', id, !!at]); return true; },
    kindle(at) { calls.push(['kindle', at.x]); return { lit: 'b', name: 'barracks' }; }, holdTorch(on) { this.held = on; }, update(dt) { this.t = (this.t ?? 0) + dt; },
    clear() { this.active = false; calls.push(['clear']); }, flameNow() {}, snapshot() { return { burns: [] }; } };
  const fig = (instance) => ({ instance, e: 0, n: 0, heading: 0, posture: null, indoors: false, disposed: false, body: {}, root: { visible: true, position: { x: 1, y: 0, z: -2, clone() { return { ...this, set(x, y, z) { return { x, y, z }; } }; } } },
    setState() {}, place() {}, setIndoors() {}, turnTo() {}, setPosture() {}, walkPath() { return true; }, update() {}, dispose() {}, actions: { wield() {}, act(k) { calls.push(['act', k]); } } });
  const humans = { shown: true, get: () => null, createActor: (i) => fig(i) };
  const stopFire = { id: 'b', stage: { caption: 'x', liberty: 'L-x', fire: { burns: ['b'], liberty: 'L-f', visitor: true }, cast: [
    { extra: 'm', dress: 'potawatomi_man_1812', at: [1, 2], beats: [{ t: 0.2, torch: true }, { t: 1, ignite: 'b' }] }] } };
  const st = createJauntStage({ humans, parent: { add() {} }, eye: () => ({ x: 0, y: 1.6, z: 0 }), fire: { create: () => burn }, view: () => null });
  st.sync(stopFire, { arrived: false });
  assert.equal(st.kindle({ x: 5 }), null, 'no torch for the visitor before they arrive');
  st.sync(stopFire, { arrived: true });
  st.update(1.2);
  assert.deepEqual(calls.filter((x) => x[0] !== 'clear'), [['start', 1], ['act', 'kindle']], 'the brand goes to the logs at its beat');
  st.update(0.5);
  assert.ok(calls.some((x) => x[0] === 'ignite' && x[1] === 'b' && x[2]), 'and the building catches at the brand as it reaches them');
  assert.ok(burn.held === true, 'the visitor holds a brand at a stop that offers one');
  assert.deepEqual(st.kindle({ x: 5 }), { lit: 'b', name: 'barracks' }, 'and may put it to a building');
  calls.length = 0;
  st.replay();
  assert.deepEqual(calls.slice(0, 2), [['clear'], ['start', 1]], 'Watch again starts the fire over');
  st.release();
  assert.ok(!burn.active, 'the stop let go gives the buildings back');
}
console.log('PASS the burning of the fort: the brands to the buildings, the visitor\'s torch, the magazine standing, in both tellings');

// ---- doors and gates (the owner, 2026-11-16: "people appear outside doors the doors don't open
// and close"; "The fort also they vanish through the door"; "the gate is not possible to cross").
// A castmate whose walk ends at a hung door goes on through it, holding it open while near and
// letting it go once in; one shown at a door comes out of it once it has opened; a stage's
// `open_gates` stand open while it plays and shut again when it is let go.
{
  const made = [];
  const fig = (instance) => {
    const a = { instance, e: 0, n: 0, heading: 0, posture: null, indoors: false, disposed: false, body: {}, path: null, walks: [],
      root: { visible: true, position: { clone() { return { x: a.e, z: -a.n }; } } },
      setState() {}, place() {}, setIndoors(v) { a.indoors = v; }, turnTo() {}, setPosture() {}, update() {}, dispose() {},
      walkPath(pts, o = {}) { a.path = pts; a.walks.push(pts.map((q) => [q.e, q.n])); a.arrive = () => { a.path = null; const q = pts.at(-1); a.e = q.e; a.n = q.n; o.onArrive?.(); }; return true; } };
    made.push(a); return a;
  };
  const humans = { shown: true, get: () => null, createActor: (i) => fig(i) };
  const leaf = { e: 0, n: 0 };
  const passage = { id: 'h:front', held: new Set(), hold(k) { this.held.add(k); }, release(k) { this.held.delete(k); }, isOpen() { return this.held.size > 0; },
    way() { const w = [{ e: 0, n: -2 }, { e: 0, n: -1 }, leaf, { e: 0, n: 0.6 }]; w.door = 1; w.leaf = leaf; return w; } };
  const gateCalls = [];
  const gates = { open(ids) { gateCalls.push(['open', ...ids]); return () => gateCalls.push(['shut', ...ids]); } };
  const stopDoors = { id: 'd', stage: { caption: 'x', liberty: 'L-x', open_gates: ['x_green:s'], cast: [
    { extra: 'in', dress: 'potawatomi_man_1812', at: [6, -6], beats: [{ t: 0.5, walk: [[0, -1.6]], hide: true }] },
    { extra: 'out', dress: 'potawatomi_man_1812', at: [0, -1.4], hidden: true, beats: [{ t: 0.5, show: true }] },
  ] } };
  const st = createJauntStage({ humans, parent: { add() {} }, eye: () => ({ x: 0, y: 1.6, z: 0 }), doors: () => ({ passages: [passage] }), gates });
  st.sync(stopDoors, { arrived: true });
  assert.deepEqual(gateCalls, [['open', 'x_green:s']], 'the stage opens its gates as it begins');
  const [inn, out] = made;
  inn.e = 6; inn.n = -6; out.e = 0; out.n = -1.4; out.indoors = true;
  st.update(0.6);
  assert.deepEqual(inn.walks.at(-1).at(-1), [0, 0.6], 'a walk ending at the door goes on in, past its leaf');
  assert.ok(inn.walks.at(-1).some(([e, n]) => e === 0 && n === -1), '... by the place before it');
  assert.ok(passage.held.size >= 1, 'the door is held for the one coming out');
  st.update(0.05);
  assert.deepEqual(out.walks.at(-1)[0], [0, 0.6], 'the one shown at the door comes out from inside it once it is open');
  assert.ok(!out.indoors, '... and is out of doors');
  out.arrive(); st.update(0.05);
  inn.e = 0; inn.n = -1.5; st.update(0.05);
  assert.ok([...passage.held].some((k) => k.endsWith(':0')), 'the one going in holds the door while near it');
  inn.arrive(); st.update(0.1);
  assert.ok(inn.indoors, 'through it, they are in');
  st.update(0.5);
  assert.equal(passage.held.size, 0, 'and the door is let go behind them');
  st.release();
  assert.deepEqual(gateCalls.at(-1), ['shut', 'x_green:s'], 'the gates shut when the stop is let go');
}
console.log('PASS a staged figure goes in and out by a swinging door, and a stop opens and shuts its gates');

// T-3553 (the owner, 2026-12-04: "people disappearing"): one standing at a hung door who is
// hidden (no walk) goes in through it, the door opening, not out of sight where they stand;
// one hidden away from any door is gone at once, as before.
{
  const made = [];
  const fig = (instance) => {
    const a = { instance, e: 0, n: 0, heading: 0, posture: null, indoors: false, disposed: false, body: {}, path: null, walks: [],
      root: { visible: true, position: { clone() { return { x: a.e, z: -a.n }; } } },
      setState() {}, place() {}, setIndoors(v) { a.indoors = v; }, turnTo() {}, setPosture() {}, update() {}, dispose() {},
      walkPath(pts, o = {}) { a.path = pts; a.walks.push(pts.map((q) => [q.e, q.n])); a.arrive = () => { a.path = null; const q = pts.at(-1); a.e = q.e; a.n = q.n; o.onArrive?.(); }; return true; } };
    made.push(a); return a;
  };
  const humans = { shown: true, get: () => null, createActor: (i) => fig(i) };
  const leaf = { e: 0, n: 0 };
  const passage = { id: 'h:front', held: new Set(), hold(k) { this.held.add(k); }, release(k) { this.held.delete(k); }, isOpen() { return this.held.size > 0; },
    way() { const w = [{ e: 0, n: -2 }, { e: 0, n: -1 }, leaf, { e: 0, n: 0.6 }]; w.door = 1; w.leaf = leaf; return w; } };
  const stop = { id: 'k', stage: { caption: 'x', liberty: 'L-x', cast: [
    { extra: 'doctor', dress: 'potawatomi_man_1812', at: [0, -1.5], beats: [{ t: 0.5, hide: true }] },
    { extra: 'away', dress: 'potawatomi_man_1812', at: [30, 30], beats: [{ t: 0.5, hide: true }] },
  ] } };
  const st = createJauntStage({ humans, parent: { add() {} }, eye: () => ({ x: 0, y: 1.6, z: 0 }), doors: () => ({ passages: [passage] }) });
  st.sync(stop, { arrived: true });
  const [doc, away] = made;
  doc.e = 0; doc.n = -1.5; away.e = 30; away.n = 30;
  st.update(0.6);
  assert.ok(!doc.indoors && doc.walks.length === 1, 'hidden at a door, the doctor is still out, walking in');
  assert.deepEqual(doc.walks[0].at(-1), [0, 0.6], '... through the door, past its leaf');
  assert.ok(passage.held.size >= 1, '... the door held open for him');
  doc.arrive(); st.update(0.1);
  assert.ok(doc.indoors, 'through it, he is in');
  assert.ok(away.indoors && away.walks.length === 0, 'one hidden away from any door is out of sight at once');
  st.release();
}
console.log('PASS a staged figure hidden at a swinging door goes in through it');

// A castmate crosses in a drawn boat, sitting in it, and steps ashore on the far bank; the boat
// is laid back when the stop is let go. The dead are carried on a bier at the bearers' hands, head
// first, and set down (the owner, 2026-11-16: "he just disappears in front of your eyes"; "they
// should be carrying the body by hand").
{
  const made = [];
  const fig = (instance) => {
    const a = { instance, e: 0, n: 0, heading: 0, posture: null, indoors: false, disposed: false, body: {}, path: null, standY: null,
      root: { visible: true, position: { clone() { return { x: a.e, z: -a.n }; } } }, heightAt: () => 2,
      state: 'standing', setState(v) { a.state = v; }, place() {}, setIndoors(v) { a.indoors = v; }, turnTo() {}, setPosture(k) { a.posture = { kind: k }; }, update() {}, dispose() {},
      walkPath(pts) { a.path = pts; return true; } };
    made.push(a); return a;
  };
  const humans = { shown: true, get: () => null, createActor: (i) => fig(i) };
  let restored = 0, settled = 0, t = 0, asked = null;
  const handle = { get done() { return t >= 3; }, seat: () => ({ e: 10, n: 20 + t, y: 3, bearing: 0 }), stand: () => [10, 40], restore() { restored++; }, settle() { settled++; } };
  const boats = { carry: (id, o) => { asked = o; return id === 'p' ? handle : null; } };
  const props = [];
  const bier = () => { const o = { position: { set(x, y, z) { o.at = [x, y, z]; } }, rotation: { set() {} }, removeFromParent() { o.gone = true; } }; props.push(o); return o; };
  const stopBoat = { id: 'b', stage: { caption: 'x', liberty: 'L-x', cast: [
    { extra: 'k', dress: 'trader_1812', at: [10, 18], beats: [{ t: 0.1, cross: 'p' }, { t: 5, place: [10, 40], walk: [[10, 44]] }] },
    { extra: 'dead', dress: 'trader_1812', at: [0, 0], pose: 'lie', beats: [{ t: 0.1, borne: ['f1', 'f2', 'r1', 'r2'] }, { t: 4, borne: false }] },
    { extra: 'f1', dress: 'trader_1812', at: [-0.45, 1.15] }, { extra: 'f2', dress: 'trader_1812', at: [0.45, 1.15] },
    { extra: 'r1', dress: 'trader_1812', at: [-0.45, -1.15] }, { extra: 'r2', dress: 'trader_1812', at: [0.45, -1.15] },
  ] } };
  const st = createJauntStage({ humans, parent: { add() {} }, eye: () => ({ x: 0, y: 1.6, z: 0 }), boats, bier });
  st.sync(stopBoat, { arrived: true });
  const [k, dead, f1, f2, r1, r2] = made;
  [[f1, -0.45, 1.15], [f2, 0.45, 1.15], [r1, -0.45, -1.15], [r2, 0.45, -1.15]].forEach(([x, e, n]) => { x.e = e; x.n = n; });
  k.state = 'walking';   // T-3754: still on the walk down to the boat when it sets out
  st.update(0.2);
  assert.ok(k.posture?.kind === 'sit' && !k.indoors && k.e === 10 && k.n === 20, 'in the boat, sitting on its seat, in sight');
  assert.equal(k.state, 'standing', 'T-3754: the walk ends as they sit (no walk clip under the seat)');
  assert.deepEqual(asked?.near, [10, 18], 'the boat sets out from the bank they stand on');
  assert.equal(k.standY, 3 - 0.92, 'feet below the seat\'s eye');
  t = 1.5; st.update(0.1);
  assert.equal(k.n, 21.5, 'carried across with it');
  t = 3; st.update(0.1);
  assert.deepEqual([k.e, k.n, k.posture.kind], [10, 40, 'stand'], 'over, they stand up on the far bank');
  assert.ok(props.length === 1 && Math.abs(dead.heading - 0) < 1e-9, 'a bier is made, the body lying head forward');
  assert.ok(Math.abs(dead.n - (0 - 0.86)) < 1e-9 && Math.abs(dead.standY - (2 + 0.8)) < 0.05, `the body lies on the bier at the bearers' hands (${dead.n}, ${dead.standY})`);
  [f1, f2, r1, r2].forEach((x) => { x.n += 5; });
  st.update(0.1);
  assert.ok(Math.abs(dead.n - (5 - 0.86)) < 1e-9 && Math.abs(props[0].at[2] + 5) < 1e-9, 'it goes where they go');
  for (let i = 0; i < 60; i++) st.update(0.1);
  assert.ok(dead.standY < 2 + 0.15, `set down, it comes to the ground (${dead.standY.toFixed(2)})`);
  st.replay();
  assert.ok(restored === 1 && props[0].gone, 'watched again, the boat is laid back where it set out and the bier taken away');
  st.update(0.2);
  st.release();
  assert.ok(settled === 1 && restored === 1, 'left, the boat stays on the bank it went to');
}
console.log('PASS a castmate crosses the river in a drawn boat, and the dead are carried on a bier');

// The 1812 story jaunts' people walk through gates, never through pickets (the owner, 2026-11-16:
// "they currently walk through the pickets"; "in the murder jaunt stop 2 people walk through the
// pickets of the house in front of the house"): every staged walk crosses the fort's two rows and
// the Kinzies' green only at a gate, and only one its stop opens (or the burning's, which opens all).
{
  // T-3553 (the owner, 2026-11-26: "They can walk through doors"): the covered way's four runs too,
  // whose passages stand open at both ends (fort-gates.js OPEN_PASSAGES), so a walk down it goes
  // through each run's gateway, never through its returns.
  const passages = ['first_fort_covered_way_terrace', 'first_fort_covered_way_bank_upper', 'first_fort_covered_way_bank_middle', 'first_fort_covered_way_bank_lower'];
  const fences = ['first_fort_dearborn_pickets_outer', 'first_fort_dearborn_pickets_inner', 'kinzie_house_1812_green', ...passages].map((id) => {
    const sc = read(`data/sidecars/1812/${id}.json`), a = sc.attributes, pl = sc.placement;
    assert.equal(pl.rotation_deg ?? 0, 0, `${id} is square to the grid`);
    const xs = sc.footprint.polygon.map((p) => p[0]), ys = sc.footprint.polygon.map((p) => p[1]);
    const r = { e0: pl.local_e + Math.min(...xs), e1: pl.local_e + Math.max(...xs), n0: pl.local_n + Math.min(...ys), n1: pl.local_n + Math.max(...ys) };
    const over = a.gate_overrides?.value ?? {}, gates = {};
    for (const side of a.gate_sides.value) {
      const o = over[side], along = side === 'n' || side === 's';
      const mid = along ? (r.e0 + r.e1) / 2 : (r.n0 + r.n1) / 2;
      const off = o ? o.offset_m : (a.gate_offset_m?.value ?? 0);
      gates[side] = { at: mid + off, half: (o ? o.width_m : a.gate_width_m.value) / 2 };
    }
    return { id, r, gates, open: passages.includes(id) };
  });
  const crossings = (p, q, { r }) => {
    const out = [];
    for (const [side, v, axis] of [['s', r.n0, 1], ['n', r.n1, 1], ['w', r.e0, 0], ['e', r.e1, 0]]) {
      if ((p[axis] - v) * (q[axis] - v) >= 0) continue;
      const t = (v - p[axis]) / (q[axis] - p[axis]), x = p[1 - axis] + t * (q[1 - axis] - p[1 - axis]);
      if (axis ? x >= r.e0 && x <= r.e1 : x >= r.n0 && x <= r.n1) out.push([side, x]);
    }
    return out;
  };
  let walks = 0;
  for (const name of ['battle-of-fort-dearborn', 'battle-of-fort-dearborn-adults', 'killing-of-jean-lalime', 'killing-of-jean-lalime-adults']) {
    for (const st of read(`data/jaunts/${name}.json`).stops) {
      const g = st.stage; if (!g) continue;
      const open = new Set(g.open_gates ?? []), all = !!g.fire?.open_gates;
      for (const id of open) assert.ok(fences.some((f) => id.startsWith(`${f.id}:`)) || /^[a-z0-9_]+:[nesw]$/.test(id), `${name}/${st.id}: ${id} names a gate`);
      for (const c of g.cast) {
        let p = c.at;
        for (const b of [...(c.beats ?? [])].sort((x, y) => x.t - y.t)) {
          if (Array.isArray(b.place)) p = b.place;
          for (const q of b.walk ?? []) {
            walks++;
            for (const f of fences) for (const [side, x] of crossings(p, q, f)) {
              const gate = f.gates[side];
              assert.ok(gate && Math.abs(x - gate.at) <= gate.half - 0.05, `${name}/${st.id}: ${c.person ?? c.extra} at ${b.t} s walks through ${f.id}'s ${side} pickets at ${x.toFixed(2)}, not its gate`);
              assert.ok(f.open || all || open.has(`${f.id}:${side}`), `${name}/${st.id}: ${c.person ?? c.extra} at ${b.t} s goes through ${f.id}'s ${side} gate, which the stop leaves shut`);
            }
            p = q;
          }
        }
      }
    }
  }
  assert.ok(walks > 500, `the walks were read (${walks})`);
}
console.log('PASS the 1812 story jaunts walk through gates, never through pickets');

// ---- the adults tellings (owner, 2026-11-15: "targeted at adults and shows everything incredibly
// graphically"): each a version of its students' jaunt for the adults audience, behind its
// warning, staging the fighting with weapons in the hand; and still no child struck or fallen,
// and no blow ever aimed at one. The students' jaunts above keep their beats to moves and words.
const schema = read('data/jaunts/schema.json');
const castSchema = schema.$defs.stop.properties.stage.properties.cast.items;
const ARMS = castSchema.properties.arm.enum, ACTS = castSchema.properties.beats.items.properties.act.enum;
const WOUNDS = castSchema.properties.beats.items.properties.wound.enum;
for (const [name, base] of [['battle-of-fort-dearborn-adults', 'battle-of-fort-dearborn'], ['killing-of-jean-lalime-adults', 'killing-of-jean-lalime']]) {
  const jaunt = read(`data/jaunts/${name}.json`), student = read(`data/jaunts/${base}.json`);
  assert.equal(jaunt.version_of, base, `${name}: a version of the students' ${base}`);
  assert.equal(jaunt.audience, 'adults', `${name}: for adults`);
  assert.ok(jaunt.content_warning?.length > 0 && !/18\+|no child|told, not|staged as/i.test(`${jaunt.premise}\n${jaunt.opening.text}`) && !jaunt.featured, `${name}: a short warning for the 18+ tag, no warning text in its telling (owner, 2026-11-16), and never featured`);
  assert.ok(student.audience !== 'adults' && !('content_warning' in student), `${base}: the students' telling stays theirs`);
  assert.ok(jaunt.liberties.includes('L-1812-adult-jaunts') && jaunt.liberties.includes('L-1812-staged-jaunts-3553'), `${name}: both stagings declared`);
  assert.deepEqual(jaunt.stops.map((s) => s.id), student.stops.map((s) => s.id), `${name}: the same stops as the students'`);
  let acts = 0, shots = 0, blows = 0, wounds = 0;
  for (const st of jaunt.stops.filter((s) => s.stage)) {
    const where = `${name}/${st.id}`;
    const ids = stageIds(st);
    assert.equal(new Set(ids).size, ids.length, `${where}: nobody twice in one scene`);
    for (const id of ids) assert.ok(people.has(id), `${where}: ${id} is a person of 1812`);
    assert.ok(castFor(st, 'light').length <= 90, `${where}: a phone's stage stays within its people (${castFor(st, 'light').length})`);
    assert.ok(stageLength(st) < 300, `${where}: the scene plays out in minutes`);
    const childIds = new Set(st.stage.cast.filter((c) => c.person && young.test(c.person)).map((c) => c.person));
    for (const c of st.stage.cast) {
      const beats = c.beats || [];
      if (c.arm) assert.ok(ARMS.includes(c.arm), `${where}: ${c.arm} is a weapon`);
      for (const b of beats) {
        if (b.arm) assert.ok(ARMS.includes(b.arm), `${where}: ${b.arm} is a weapon`);
        if (b.act) { assert.ok(ACTS.includes(b.act), `${where}: ${b.act} is a motion`); acts++; }
        if (b.act === 'fire') shots++;
        if (b.act === 'strike' || b.act === 'stab') blows++;
        if (['strike', 'stab', 'fire', 'aim'].includes(b.act) && typeof b.face === 'string') assert.ok(!childIds.has(b.face), `${where}: no blow or shot is aimed at a child (${b.face})`);
        if (b.wound) { assert.ok(WOUNDS.includes(b.wound), `${where}: ${b.wound} is a wound`); wounds++; }
      }
      // Whoever is struck bleeds where it lands (human-blood.js); and only someone struck, fallen or scalped does.
      const who = c.person ?? c.extra;
      if (beats.some((x) => x.act === 'struck')) assert.ok(beats.some((x) => x.wound), `${where}: ${who} is struck and bleeds`);
      if (beats.some((x) => x.wound)) {
        const down = [c.pose, ...beats.map((x) => x.pose)].some((p) => p === 'fallen' || p === 'lie');
        assert.ok(down || beats.some((x) => x.act === 'struck'), `${where}: ${who} bleeds only where struck or fallen`);
      }
      if (beats.some((x) => x.wound === 'scalp')) assert.ok(beats.some((x) => x.pose === 'fallen' || x.pose === 'lie'), `${where}: only the fallen are scalped (${who})`);
      if (c.person && young.test(c.person)) {
        const poses = [c.pose, ...beats.map((x) => x.pose)].filter(Boolean);
        assert.ok(!poses.includes('lie') && !poses.includes('fallen'), `${where}: no child is shown fallen (${c.person})`);
        assert.ok(!beats.some((x) => x.act || x.arm || x.wound), `${where}: no child is struck, armed or wounded (${c.person})`);
      }
    }
  }
  assert.ok(acts >= 5 && shots >= 1 && blows >= 1, `${name}: the fighting is staged (${acts} motions, ${shots} shots, ${blows} blows)`);
  assert.ok(wounds >= 4, `${name}: and its blood (${wounds} wounds)`);
}
const gate = read('data/jaunts/killing-of-jean-lalime-adults.json').stops.find((s) => s.id === 'the-gate').stage.cast;
const lalime = gate.find((c) => c.person === 'lalime_john'), kinzie = gate.find((c) => c.person === 'kinzie_john_elder');
assert.ok(lalime.beats.some((b) => b.act === 'fire') && lalime.beats.some((b) => b.arm === 'knife'), 'at the gate Lalime fires his pistol and draws his dirk (Porthier)');
assert.ok(kinzie.beats.some((b) => b.act === 'struck') && kinzie.beats.some((b) => b.act === 'stab'), 'Kinzie is hit, closes and stabs (Hubbard; Porthier)');
assert.ok(lalime.beats.some((b) => b.pose === 'lie') && castAt(kinzie, 600).hidden, 'Lalime lies where he fell; Kinzie goes');
assert.ok(lalime.beats.filter((b) => b.wound === 'body').length >= 3 && kinzie.beats.some((b) => b.wound === 'neck'), 'Lalime stabbed with his own knife; the ball cut the side of Kinzie\'s neck (Hubbard)');
console.log('PASS the adults tellings stage the fighting behind their warning, and still never strike or fell a child');

// The adults' bank. castAt follows the authored pace. The
// actors on screen also accelerate, brake and give way before the facing cue
// ends their run. Check those roots over time, including the length of each
// fallen figure, not just the space occupied by the original standing marks.
{
  const THREE = await import('three');
  const { HumanActor } = await import('../renderers/web/js/humans.js');
  const { createHumanSpacing, BODY_R_M } = await import('../renderers/web/js/human-spacing.js');
  const stop = read('data/sidecars/1812/jaunts/battle-of-fort-dearborn-adults.json').stops.find(s => s.id === 'the-bank');
  const ids = ['hays_otho', 'naunongee', 'gathering_1812_head_west_051', 'gathering_1812_head_west_022',
    'crozier_john', 'griffith_william', 'forth_thomas', 'allin_john', 'gathering_1812_mouth_037', 'bowen_joseph'];
  const cast = stop.stage.cast.filter(c => ids.includes(c.person));
  assert.equal(cast.length, ids.length);
  const humans = { actors: [], get: () => ({ instance: { scene: '1812', appearance: { asset_id: 'none' } } }),
    createActor(instance) {
      const a = new HumanActor({ instance, assets: {} });
      // Only the route, posture and spacing are needed. No body or loading.
      a.walkSpeed = 1.3; a.inRange = true;
      a.update = dt => { a.clock += dt; a.walk(dt); a.stepPosture(dt); a.place(); a.root.visible = true; };
      return a;
    } };
  const stage = createJauntStage({ humans, eye: () => new THREE.Vector3(1524, 2, 3255) });
  stage.sync({ id: stop.id, stage: { cast } }, { arrived: true });
  const spacing = createHumanSpacing({ humans, more: () => stage.cast });
  const actors = ids.map(id => stage.cast.find(a => a.personId === id));
  const [hays, first, second] = actors;
  const checkReach = (a, b) => {
    const towards = b.root.position.clone().sub(a.root.position).setY(0);
    const d = towards.length();
    assert.ok(d > 0.8 && d < 1.36, `${a.personId} reaches the exchange (${d.toFixed(2)} m)`);
    assert.ok(a.root.getWorldDirection(new THREE.Vector3()).dot(towards.normalize()) > 0.97, `${a.personId} faces ${b.personId}`);
  };
  // Project each actor's length onto the ground. Use the spacing layer's
  // shoulder radius, tapering to the shins and the head at either end.
  const profile = [[0.1, 0.17], [0.4, 0.18], [0.7, 0.23], [1, 0.27], [1.3, BODY_R_M], [1.6, 0.16], [1.75, 0.12]];
  for (let i = 1; i <= 65 * 24; i++) {
    stage.update(1 / 24);
    spacing.update(1 / 24);
    if (i < 58 * 24) continue;
    if (i === 60 * 24) { checkReach(first, hays); checkReach(hays, first); }
    if (i === 63 * 24) checkReach(second, hays);
    const lines = actors.map(a => profile.map(([y]) =>
      a.root.localToWorld(new THREE.Vector3(0, y, 0)).setY(0)));
    for (let j = 0; j < 3; j++) for (let k = j + 1; k < lines.length; k++) {
      const clearance = Math.min(...lines[j].flatMap((p, u) => lines[k].map((q, v) =>
        p.distanceTo(q) - profile[u][1] - profile[v][1])));
      assert.ok(clearance > 0, `${ids[j]} and ${ids[k]} clear at ${(i / 24).toFixed(2)} s (${clearance.toFixed(2)} m)`);
    }
  }
  assert.equal(first.posture.kind, 'fallen');
  assert.equal(hays.posture.kind, 'fallen');
  stage.release();
  console.log('PASS the two approaches to Hays leave room for both falls');
}

// ---- a wound beat bleeds the one hit (human-blood.js), from the side of the castmate armed nearest
// him, and waits for a figure still loading; Watch again washes it away.
{
  const calls = [];
  const blood = { createBloodFx: () => ({ wound: (actor, kind, o) => { calls.push([actor.instance.person_id ?? 'x', kind, o.from && [o.from.x, o.from.z]]); return true; },
    update() {}, clear() { calls.push(['clear']); }, visible: true, counts: { wounded: 0 } }) };
  const made = [];
  const fig = (instance) => {
    const a = { instance, e: 0, n: 0, heading: 0, posture: null, indoors: false, disposed: false, body: instance.person_id === 'v' ? null : {},
      root: { visible: true, position: { clone() { return { x: a.e, z: -a.n }; } } },
      setState() {}, place() {}, setIndoors() {}, turnTo() {}, setPosture() {}, walkPath() { return true; }, update() {}, dispose() { this.disposed = true; } };
    made.push(a); return a;
  };
  const humans = { shown: true, get: (id) => ({ instance: { id: `hi_${id}`, scene: '1812', appearance: { asset_id: 'x' } }, person: { id } }), createActor: (i) => fig(i) };
  const fights = { id: 'f', stage: { caption: 'x', liberty: 'L-x', cast: [
    { person: 'w', at: [3, 4], arm: 'tomahawk', beats: [{ t: 1, act: 'strike', face: 'u' }] },
    { person: 'u', at: [3, 5], beats: [{ t: 1.6, act: 'struck' }, { t: 1.6, wound: 'head' }] },
    { person: 'v', at: [40, 40], beats: [{ t: 2, wound: 'body' }] },
  ] } };
  const st = createJauntStage({ humans, parent: { add() {} }, eye: () => ({ x: 0, y: 1.6, z: 0 }), blood });
  st.sync(fights, { arrived: true });
  calls.length = 0;
  const [w, u, v] = made;
  w.e = 3; w.n = 4; u.e = 3; u.n = 5; v.e = 40; v.n = 40;
  st.update(1.7);
  assert.deepEqual(calls, [['u', 'head', [3, -4]]], 'struck at 1.6 s, the blood comes from the side of the man with the tomahawk');
  st.update(0.5);
  assert.equal(calls.length, 1, 'a figure still loading bleeds once it is drawn, not before');
  v.body = {};
  st.update(0.1);
  assert.deepEqual(calls.at(-1), ['v', 'body', [3, -4]], '... and then');
  st.replay();
  assert.ok(calls.some((c) => c[0] === 'clear'), 'Watch again washes the blood away');
}
console.log('PASS a wound beat bleeds the one hit, from the armed side, once the figure is drawn');

// ---- T-3560 (Kevin, 2026-11-17: "maybe during the battle of fort Dearborn they would have had
// horses"): a castmate who mounts rides a horse their own way, and gets down beside it.
{
  const c = { person: 'w', at: [0, 0], heading: 0, mount: { horse: 'wells' }, beats: [{ t: 1, walk: [[0, 20]], pace: 8 }, { t: 2, talk: true }, { t: 5, dismount: true }, { t: 6, walk: [[-5, 20]] }] };
  let s = castAt(c, 0);
  assert.ok(s.mounted && s.speed === 0, 'up from the start');
  s = castAt(c, 2.5);
  near(s.n, 12, 'galloping their way'); assert.equal(s.speed, 8, 'at their pace, a talk beat on the way does not stop it');
  s = castAt(c, 5.5);
  assert.ok(!s.mounted && s.horse && s.horse.n === 20, 'down where the horse stands');
  near(s.e, -1, 'on its near side'); near(s.n, 20, 'beside it');
  s = castAt(c, 20);
  near(s.e, -5, 'walking on from there'); assert.deepEqual([s.horse.e, s.horse.n], [0, 20], 'the horse stays');
  const fig = (instance) => { const a = { instance, e: 0, n: 0, heading: 0, posture: null, indoors: false, disposed: false, path: null, updates: 0,
    root: { visible: true }, body: {}, person: { id: 'w', name: 'Wells' }, proxy: { name: 'proxy' },
    setState() {}, place() {}, setIndoors(v) { a.indoors = v; }, turnTo(h) { a.heading = h; },
    setPosture(kind) { a.posture = kind === 'stand' ? null : { kind }; }, walkPath(pts) { a.path = pts; return true; },
    actions: { talking: false, setTalk(v) { a.actions.talking = v; }, greet() {} }, update() { a.updates++; }, dispose() { a.disposed = true; } };
    return a; };
  const moves = [], events = [];
  const horse = { seated: false, visible: true, move(p) { moves.push(p); }, async seat(a) { horse.seated = true; events.push(['seat', a.instance.id]); return true; },
    unseat(parent) { horse.seated = false; events.push(['unseat', !!parent]); }, dispose() { events.push(['dispose']); } };
  const humans = { shown: true, get: (id) => ({ instance: { id: `hi_${id}`, scene: '1812', appearance: { asset_id: 'engage_1812' } }, person: { id, name: 'Wells' } }), createActor: (i) => fig(i) };
  const asked = [];
  const st = createJauntStage({ humans, parent: { add() {} }, eye: () => ({ x: 0, y: 1.6, z: 0 }), horses: { create: (spec) => { asked.push(spec); return horse; } } });
  st.sync({ id: 'ride', stage: { cast: [c] } }, { arrived: true });
  const [a] = st.cast;
  st.update(0.1); await new Promise((r) => setTimeout(r, 0)); st.update(0.1); await new Promise((r) => setTimeout(r, 0));
  assert.equal(asked.length, 1, 'the horse asked for once'); assert.equal(asked[0].coat_row, 'wells');
  assert.ok(horse.seated && events[0][0] === 'seat', 'seated in the saddle');
  for (let i = 0; i < 20; i++) st.update(0.1);
  const u = a.updates;
  st.update(0.1);
  assert.equal(a.updates, u, 'up, the figure is the horse\'s, not walked by the people layer');
  near(a.n, castAt(c, st.clock).n, 'the figure where the beats have them'); assert.ok(moves.at(-1).speed === 8, 'the horse at their gallop');
  assert.equal(st.snapshot().cast[0].mount, 'up');
  assert.equal(st.meet({ actor: a }, { e: 0, n: 0 }), false, 'a rider does not stop to greet');
  for (let i = 0; i < 40; i++) st.update(0.1);
  assert.ok(!horse.seated && events.some((x) => x[0] === 'unseat'), 'down at the dismount');
  near(a.e, -1, 'stood beside the horse (this stand-in walks nowhere after)'); assert.ok(a.updates > u, 'and walked by the people layer again');
  assert.equal(moves.at(-1).speed, 0); near(moves.at(-1).n, 20, 'the horse standing where they got down');
  st.release();
  assert.ok(events.some((x) => x[0] === 'dispose'), 'the horse let go with the stage');
  // No horses handed in: they walk it.
  const foot = createJauntStage({ humans, parent: { add() {} }, eye: () => ({ x: 0, y: 1.6, z: 0 }) });
  foot.sync({ id: 'ride', stage: { cast: [c] } }, { arrived: true });
  foot.update(0.1); foot.update(1.5);
  assert.ok(foot.cast[0].updates >= 2 && !foot.snapshot().cast[0].mount, 'with no horses, on foot');
  foot.release();
}
console.log('PASS a castmate on a horse rides their own way at their pace, seated, and gets down beside it, where it stands');

// T-3814 (the owner, 2026-11-27: "crowds running around existing buildings carrying things or
// dumping things into wagons"): a castmate carries a thing, in the hand, on the shoulder or
// dragged on a cord, takes it up and puts it down by a beat; the sick are carried on a mattress;
// the ground props stand where the stage says, and a team carries its load on its bed.
{
  const c = { extra: 'x', at: [0, 0], carry: 'bundle', beats: [{ t: 2, carry: null }, { t: 4, carry: 'trunk' }] };
  assert.deepEqual([castAt(c, 0).carry, castAt(c, 3).carry, castAt(c, 5).carry], ['bundle', null, 'trunk'], 'what they carry follows the beats');
  const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z, set(a, b, d) { this.x = a; this.y = b; this.z = d; return this; }, copy(o) { return this.set(o.x, o.y, o.z); } });
  const made = [], goodsMade = [], cords = [], beds = [];
  const thing = (kind, o = {}) => { const g = { kind, still: !!o.still, visible: true, userData: {}, position: v3(), rotation: v3(), scale: v3(1, 1, 1),
    quaternion: { set() { return this; }, normalize() { return this; } }, removeFromParent() { g.gone = true; } }; return g; };
  const shoulder = { getWorldPosition(t) { return t.set(1, 1.45, -2); } };
  const fig = (instance) => {
    const a = { instance, e: 0, n: 0, heading: 0, posture: null, indoors: false, body: { scene: { getObjectByName: (n) => (n.startsWith('upperarm_') || n === 'spine_03' ? shoulder : null) } },
      root: { visible: true }, heightAt: () => 0.5, held: [], state: 'standing', setState() {}, place() {}, setIndoors(v) { a.indoors = v; }, turnTo() {},
      setPosture(k) { a.posture = k === 'stand' ? null : { kind: k }; }, update() {}, dispose() {}, walkPath() { return true; },
      actions: { setCarry(s) { a.held.push(s); }, gripFrame: () => ({ pos: v3(a.e + 0.3, 0.9, -a.n) }) } };
    made.push(a); return a;
  };
  const specs = { bundle: { mode: 'shoulder', hold: { side: 'r' } }, birdcage: { mode: 'hand', hold: { side: 'l' } }, trunk: { mode: 'drag', hold: { side: 'r' } }, featherbed: { mode: 'back', hold: null } };
  const goods = { create: (k, o) => { const g = thing(k, o); goodsMade.push(g); return g; }, cord: () => { const g = thing('cord'); cords.push(g); return g; },
    mattress: () => { const g = thing('mattress'); beds.push(g); return g; }, spec: (k) => specs[k] ?? null };
  const humans = { shown: true, get: () => null, createActor: (i) => fig(i) };
  const stopG = { id: 'g', stage: { caption: 'x', liberty: 'L-x', props: [{ kind: 'chair', at: [5, 6], heading: 90 }, { kind: 'trunk', at: [7, 8], y: 0.1 }], cast: [
    { extra: 'porter', dress: 'x', at: [0, 0], carry: 'bundle', beats: [{ t: 1, carry: null }, { t: 2, carry: 'trunk' }] },
    { extra: 'girl', dress: 'x', at: [3, 0], carry: 'birdcage' },
    { extra: 'sick', dress: 'x', at: [10, 0], pose: 'lie', bier: 'mattress', beats: [{ t: 0, borne: ['b1', 'b2'] }] },
    { extra: 'b1', dress: 'x', at: [10, 0.98] }, { extra: 'b2', dress: 'x', at: [10, -0.98] },
  ] } };
  const st = createJauntStage({ humans, parent: { add() {} }, eye: () => ({ x: 0, y: 1.6, z: 0 }), goods });
  st.sync(stopG, { arrived: true });
  const [porter, girl] = made;
  const props = goodsMade.filter((g) => g.still);
  assert.deepEqual(props.map((g) => g.kind), ['chair', 'trunk'], 'the ground props are made, still');
  assert.deepEqual([props[0].position.x, props[0].position.y, props[0].position.z], [5, 0.5, -6], 'a prop stands on the ground at its mark');
  near(props[1].position.y, 0.6, 'raised by its y'); near(props[0].rotation.y, Math.PI / 2, 'turned to its heading');
  st.update(0.1);
  const bundle = goodsMade.find((g) => g.kind === 'bundle'), cage = goodsMade.find((g) => g.kind === 'birdcage');
  assert.ok(bundle.visible && bundle.position.y === 1.5, `the bundle on the shoulder, over the joint (${bundle.position.y})`);
  assert.equal(porter.held.at(-1), specs.bundle.hold, 'the hands told how it is held');
  assert.ok(cage.visible && near(cage.position.x, 3.3, 'the cage in the hand') === undefined);
  assert.equal(st.snapshot().cast[1].carry, 'birdcage');
  assert.ok(beds.length === 1, 'the sick are carried on a mattress, not the dead\'s bier');
  assert.equal(st.snapshot().props, 2);
  for (let i = 0; i < 12; i++) st.update(0.1);
  assert.ok(bundle.gone && porter.held.at(-1) === null, 'put down: the bundle taken away, the hand let go');
  for (let i = 0; i < 10; i++) st.update(0.1);
  const trunk = goodsMade.filter((g) => g.kind === 'trunk' && !g.still).at(-1);
  assert.ok(trunk && trunk.visible && cords.length === 1 && cords[0].visible, 'then a trunk dragged on its cord');
  near(trunk.position.y, 0.5, 'the trunk on the ground');
  const d = Math.hypot(trunk.position.x - (porter.e + 0.3), trunk.position.z + porter.n);
  assert.ok(d <= 1.3 + 1e-6, `the trunk within its cord of the hand (${d.toFixed(2)})`);
  porter.posture = { kind: 'lie' }; st.update(0.1);
  assert.equal(trunk.visible, true, 'dragged things stay on the ground');
  girl.posture = { kind: 'lie' }; st.update(0.1);
  assert.equal(cage.visible, false, 'nothing held aloft by someone lying down');
  st.release();
  assert.ok(goodsMade.every((g) => g.gone || g.kind === 'bundle') && cords[0].gone && beds[0].gone, 'left, every thing taken away with the stage');
  // No goods handed in: the same stage plays, carrying nothing.
  const bare = createJauntStage({ humans, parent: { add() {} }, eye: () => ({ x: 0, y: 1.6, z: 0 }) });
  bare.sync(stopG, { arrived: true }); bare.update(0.1);
  assert.equal(bare.snapshot().props, 0); bare.release();
}
console.log('PASS the fire night\'s people carry their things in hand, on the shoulder or on a cord, the sick on a mattress, among the things set down');

// T-3553 (the owner, 2026-11-28): the schema names exactly the kinds stage-props.js makes, carried
// and still, so a jaunt can stage the 1812 factory's goods and the kegs and muskets of the sally port.
{
  const src = fs.readFileSync(new URL('../renderers/web/js/stage-props.js', import.meta.url), 'utf8');
  const keysOf = (name) => {
    const body = src.slice(src.indexOf(`const ${name} = Object.freeze({`)).split('\n});')[0];
    return [...body.matchAll(/^  ([a-z_]+): /gm)].map((m) => m[1]).sort();
  };
  const st = schema.$defs.stop.properties.stage.properties;
  const carried = keysOf('GOODS'), still = keysOf('STILL');
  assert.deepEqual([...st.cast.items.properties.carry.enum].sort(), carried, 'a castmate carries what is made to be carried');
  assert.deepEqual([...st.cast.items.properties.beats.items.properties.carry.anyOf[0].enum].sort(), carried, 'a beat takes up what is made to be carried');
  assert.deepEqual([...st.props.items.properties.kind.enum].sort(), still, 'a ground prop is a still kind');
  for (const k of ['keg', 'muskets', 'blanket_bale']) assert.ok(carried.includes(k), `1812 carries ${k}`);
  const fort = read('data/jaunts/battle-of-fort-dearborn.json').stops;
  const factory = fort.find((s) => s.id === 'factory').stage, cw = fort.find((s) => s.id === 'covered-way').stage;
  const takes = (stage, kinds) => stage.cast.filter((c) => (c.beats || []).some((b) => kinds.includes(b.carry))).length;
  assert.ok(takes(factory, ['blanket_bale', 'bolt', 'bolt_blue']) >= 8, 'the factory\'s goods carried out, and taken away by the gathering');
  assert.ok(factory.props.length >= 6, 'and piled on the grass');
  assert.ok(takes(cw, ['keg']) >= 4 && takes(cw, ['muskets']) >= 2, 'kegs and muskets carried out by the sally port');
  assert.ok(cw.props.some((p) => p.kind === 'well') && cw.props.some((p) => p.kind === 'keg_staved'), 'to the well and to the river, the barrels staved in');
}
console.log('PASS the 1812 fort\'s goods are carried out and piled, its kegs and muskets carried out by the sally port and dumped');
// T-3815 (the owner, 2026-11-27: "a runaway horse with a wagon on fire"): one runaway, the team got
// away from its teamster at a gallop, and loads alight going by (White, Andreas II p. 730; Frear,
// p. 736), with everyone in the street out of the way (no one struck, in any telling).
{
  // The teamster lets go: the loop hands it to its assembly while staged, and takes it back when
  // given back to its round; the teamster stands where the team got away, holding no lead.
  const calls = [];
  const assembly = { pose() {}, advance() {}, stop() {}, visible() {}, loose(v) { calls.push(v); } };
  const loop = createTransportLoop({ id: 'truck', name: 'Truck', route: routeFor({ kind: 'circle', center_enu_m: [0, 0], radius_m: 18 }), assembly,
    speed_m_s: 1.3, wheelbase_m: 2.35, track_m: 1.21, root_ahead_of_rear_axle_m: 1.175, driver_local_m: [1.3, 0, 4.4],
    wheel_radii_m: [0.685, 0.685, 0.535, 0.535], heightAt: () => 0, steering_limit_deg: 30 });
  loop.loose(true);
  assert.deepEqual(calls, [], 'a team on its round is never loose');
  loop.stage(); loop.loose(true); loop.unstage();
  assert.deepEqual(calls, [true, false], 'staged it may get away; given back, it is its teamster\'s again');
  const node = () => ({ rotation: { x: 0, y: 0 }, position: { set() {} } });
  const vehicle = { getObjectByName: () => node(), add() {}, traverse() {}, position: { set() {} }, rotation: { y: 0 }, updateMatrixWorld() {} };
  const walker = { root: {}, state: 'standing', setState(s) { this.state = s; }, update() {} };
  let leadless = null;
  const hitch = { root: {}, setLoose(v) { leadless = v; }, update: () => ({ valid: true }) };
  const asm = createTeamsterAssembly({ root: { add() {}, updateMatrixWorld() {}, visible: true }, vehicle, walker, hitch,
    horse: { root: { position: { set() {} } }, poseVehicle() {}, stop() {} }, walkerLocal_m: [1.3, 0, 4.4], horseOffset_m: [0, 0, 3.5], disposeVehicle() {} });
  const pose = (n) => ({ e: 0, n, yaw: 0, height: 0, steering: 0, wheelRotation: [0, 0, 0, 0] });
  asm.pose(pose(0)); const there = walker.tow();
  asm.loose(true); asm.pose(pose(-40)); asm.advance(0.1); asm.updateVisual(0.1, {});
  assert.deepEqual(walker.tow(), there, 'the teamster stays where his team got away from him');
  assert.equal(walker.state, 'standing', 'not walking beside a team he has lost');
  assert.equal(leadless, true, 'and holds no lead to it');
  asm.loose(false);
  assert.ok(walker.tow().n !== there.n && leadless === false, 'his again: he walks at its side, leading it');
  const hitchSrc = fs.readFileSync(new URL('../renderers/web/js/draft-hitch.js', import.meta.url), 'utf8');
  assert.match(hitchSrc, /if \(!loose\) \{\s*const palm/, 'the hitch draws no lead from a teamster who has lost his team');

  // The stage: the team is let go at its `loose` second; a burning load is drawn alight over its bed.
  const team = { mode: 'route', disposed: false, pose: null, places: [], lets: [],
    stage() { this.mode = 'staged'; return true; }, unstage() { this.mode = 'route'; return true; },
    stageTo(p) { this.places.push(p); this.pose = { e: p.e, n: p.n, height: 2 }; return true; }, loose(v) { this.lets.push(v); } };
  const lit = new Set();
  const humans = { shown: true, get: () => null,
    createActor(instance) { return { instance, e: 0, n: 0, heading: 0, standY: null, root: { visible: true }, path: null,
      setState() {}, place() {}, setIndoors() {}, setPosture() {}, turnTo() {}, walkPath() {}, actions: {}, update() {}, dispose() {} }; } };
  const stop = { id: 'run', stage: { caption: 'x', liberty: 'L-x', cast: [{ extra: 'onlooker', dress: 'x', at: [0, 30] }], teams: [
    { team: 'truck', at: [0, 0], heading: 270, loose: 2, burning: true, load: 'load_household', beats: [{ t: 2, walk: [[-95, 0]], pace: 9.5 }] }] } };
  const st = createJauntStage({ humans, eye: () => ({ x: 0, y: 1.6, z: 0 }), teams: { get: () => team, load() {}, release() {} },
    burning: { add: (fn) => { lit.add(fn); return () => lit.delete(fn); } } });
  st.sync(stop, { arrived: true }); st.update(0.1);
  assert.equal(team.lets.at(-1), false, 'before its second, the teamster has it');
  assert.equal(lit.size, 1, 'the load is put alight');
  const [fn] = lit, fire = fn();
  assert.ok(fire.flames.length >= 3 && fire.flames.every((f) => f.y >= 2 + 0.955 + 0.6), `its flames stand over the goods on the bed (${fire.flames.map((f) => f.y.toFixed(2))})`);
  assert.ok(fire.flames.every((f) => Math.hypot(f.x - team.pose.e, -f.z - team.pose.n) < 1.2), 'over its bed, where the bed is');
  st.update(3);
  assert.equal(team.lets.at(-1), true, 'from it, the team has got away');
  assert.ok(team.places.at(-1).e < -5, 'and goes its way at its pace');
  assert.equal(st.snapshot().teams[0].burning, true);
  st.release();
  assert.equal(lit.size, 0, 'the stage let go, the fire on it is put out');

  // The Great Fire: one runaway at the Court House at a gallop, loads alight there and at the Sherman
  // House, and in every telling nobody stands within reach of a moving team.
  const rows = new Map(read('data/transport/driven/loops.json').rows.map((r) => [r.id, r]));
  const GALLOP = 6.8, REACH = 2.0;
  const boxGap = (p, pose, [x0, z0, x1, z1]) => {
    const yaw = Math.PI - (pose.heading * Math.PI) / 180, de = p.e - pose.e, dn = p.n - pose.n;
    const x = Math.cos(yaw) * de + Math.sin(yaw) * dn, z = Math.sin(yaw) * de - Math.cos(yaw) * dn;
    return Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
  };
  let tellings = 0;
  for (const f of fs.readdirSync(new URL('../data/jaunts/', import.meta.url)).filter((x) => /^the-great-fire(-.*)?\.json$/.test(x))) {
    const j = read(`data/jaunts/${f}`), stops = new Map(j.stops.map((s) => [s.id, s]));
    const ch = stops.get('court-house').stage, sh = stops.get('sherman-house').stage;
    const runaways = (ch.teams ?? []).filter((w) => Number.isFinite(w.loose) && (w.beats ?? []).some((b) => (Number.isFinite(b.pace) ? b.pace : 0) >= GALLOP));
    assert.equal(runaways.length, 1, `${f}: one runaway at the Court House, at a gallop ("the only runaway I saw")`);
    assert.ok([...(ch.teams ?? []), ...(sh.teams ?? [])].filter((w) => w.burning && w.load).length >= 2, `${f}: loads alight going by`);
    assert.ok(stops.get('court-house').evidence.includes('runaway') && stops.get('sherman-house').evidence.includes('runaway'), `${f}: the accounts are the stops' evidence`);
    for (const s of j.stops) {
      const teams = s.stage?.teams ?? [];
      if (!teams.length) continue;
      const end = stageLength(s) + 5;
      for (const w of teams) {
        const box = rows.get(w.team)?.envelope_local_xz_m;
        assert.ok(box, `${f}/${s.id}: ${w.team} is a town team`);
        for (let t = 0; t < end; t += 0.1) {
          const a = castAt(w, t), b = castAt(w, t + 0.2);
          if (Math.hypot(b.e - a.e, b.n - a.n) < 0.05) continue;
          for (const c of s.stage.cast) {
            // (T-3830: one riding a team is aboard it, not in another's way on foot.)
            if (c.ride && !(t >= (c.ride.until ?? Infinity))) continue;
            const p = castAt(c, t);
            if (p.hidden) continue;
            const g = boxGap(p, a, box);
            assert.ok(g >= REACH - 1e-6, `${f}/${s.id}: ${c.extra ?? c.person} is in ${w.team}'s way at ${t.toFixed(1)} s (${g.toFixed(2)} m)`);
          }
        }
      }
      if (/grades-(3-5|6-8)/.test(f)) assert.ok(s.stage.cast.every((c) => !['fallen', 'lie'].includes(c.pose) || c.bier), `${f}/${s.id}: no one struck down in a student telling`);
    }
    tellings++;
  }
  assert.ok(tellings >= 4, `every telling of the Great Fire (${tellings})`);
}
console.log('PASS the fire night\'s one runaway gets away from its teamster at a gallop, loads go by alight, and nobody is in their way');

// T-3553 (the owner, 2026-11-30, on the battle jaunt: "you talk about how cannons are pointed and I
// don't see cannons and at the end and during the march you talk about how people blackened their
// faces and they don't show with blackened faces"): the council's guns run out of their blockhouse
// ports and are laid on the assembly, and the faces the stops' words call blackened are painted.
{
  const three = new URL('../renderers/web/vendor/three-0.185.1/three.core.js', import.meta.url).href;
  const THREE = await import(three);
  const src = fs.readFileSync(new URL('../renderers/web/js/fort-guns.js', import.meta.url), 'utf8').replace("from 'three'", `from '${three}'`);
  const G = await import(`data:text/javascript;base64,${Buffer.from(src).toString('base64')}`);
  const nw = read('data/sidecars/1812/first_fort_dearborn_blockhouse_nw.json');
  const se = read('data/sidecars/1812/first_fort_dearborn_blockhouse_se.json');
  const floor = 5.2 / 2 + 0.18;
  const p = G.gunPlan(nw, 'w', 2.1);
  near(p.x, -0.45, 'on the jettied storey\'s west face'); assert.deepEqual(p.out, [-1, 0], 'looking west');
  near(p.z, -(2.1 - 0.45), 'along it from its south end');
  assert.ok(p.y - G.PORT.height_m / 2 > floor && p.y + G.PORT.height_m / 2 < floor + (5.2 / 2) * 0.48, 'the port low in the upper storey, under its loopholes');
  assert.deepEqual(G.gunPlan(nw, 's', 1).out, [0, 1], 'a south face looks south (+z)');
  assert.equal(G.gunPlan(nw, 'w', 0.1), null, 'no port past the corner');
  assert.equal(G.gunPlan({ ...nw, attributes: { ...nw.attributes, stories: { value: 1 } } }, 'w', 2), null, 'no gun where there is no upper storey');
  const k0 = G.gunPose(3, { t: 3 }), k1 = G.gunPose(3 + G.GUN_TIMING.lid + 0.1, { t: 3 }), k2 = G.gunPose(20, { t: 3 });
  assert.deepEqual([k0.lid, k0.run, k0.lay], [0, 0, 0], 'shut and in until its moment');
  assert.ok(k1.lid === 1 && k1.run === 0, 'the lid is up before the gun runs out');
  assert.deepEqual([k2.lid, k2.run, k2.lay], [1, 1, 1], 'then out and laid');
  // Placed as the blockhouses are drawn (identity frames here, the ground at 0), each laid within its port's reach.
  const registry = new Map([[nw.id, { sidecar: nw }], [se.id, { sidecar: se }]]);
  const at = { [nw.id]: [nw.placement.local_e, nw.placement.local_n], [se.id]: [se.placement.local_e, se.placement.local_n] };
  const buildings = { matrixOf: (id) => (at[id] ? new THREE.Matrix4().makeTranslation(at[id][0], 0, -at[id][1]) : null) };
  const parent = new THREE.Group();
  const guns = G.createFortGuns({ parent, registry, buildings, groundAt: () => 0 });
  for (const name of ['battle-of-fort-dearborn', 'battle-of-fort-dearborn-adults', 'battle-of-fort-dearborn-grades-3-5', 'battle-of-fort-dearborn-grades-9-10', 'battle-of-fort-dearborn-grades-11-12']) {
    const j = read(`data/jaunts/${name}.json`);
    const council = j.stops.find((s) => s.id === 'council');
    assert.match(council.text, /cannon/i, `${name}: the council's words point the cannon`);
    const specs = council.stage.guns ?? [];
    assert.deepEqual(specs.map((g) => g.structure).sort(), [nw.id, nw.id, se.id], `${name}: two small cannon in the north-west blockhouse and one in the south-east (Quaife)`);
    assert.ok(j.liberties.includes('L-1812-fort-guns'), `${name}: the guns' reconstruction is declared`);
    const play = guns.show(specs);
    assert.equal(play.count, 3, `${name}: every gun stands at a port`);
    const st = play.state(30);
    assert.ok(st.every((g) => g.lid === 1 && g.run === 1 && g.lay === 1), `${name}: run out and laid by the stop's 30th second`);
    assert.ok(st.every((g) => Math.abs(g.yaw_deg) <= G.PORT.max_traverse_deg && g.pitch_deg < 0 && g.pitch_deg >= -G.PORT.max_depress_deg), `${name}: each laid down onto the ground below, within its port`);
    assert.ok(Math.max(...specs.map((g) => g.t)) < 10, `${name}: run out early in the stop (the officers took the blockhouses as Heald went out)`);
    play.update(30);
    let muzzles = 0;
    parent.traverse((o) => { if (o.isMesh && o.geometry?.type === 'LatheGeometry') muzzles++; });
    assert.equal(muzzles, 3, `${name}: three brass barrels drawn`);
    play.clear();
    assert.equal(parent.children[0].children.length, 0, `${name}: taken in when the stop is let go`);
    // Blackened faces: Wells through the 15th, the war party from the Wabash (and its searchers)
    // on the 16th, never two of the party alike side by side, and nobody painted before the march.
    const paints = Object.fromEntries(j.stops.map((s) => [s.id, (s.stage?.cast ?? []).filter((c) => c.paint).map((c) => [c.person ?? c.extra, c.paint])]));
    for (const sid of ['river-mouth', 'the-bank', 'cottonwoods']) assert.ok(paints[sid].some(([w, k]) => w === 'wells_william' && k === 'black'), `${name}: Wells's face blackened at ${sid}`);
    for (const sid of ['the-fort', 'hardscrabble', 'the-haystacks', 'burns', 'the-order', 'council', 'factory', 'covered-way', 'the-gate', 'the-medal']) assert.deepEqual(paints[sid], [], `${name}: nobody painted at ${sid}, before the march`);
    const party = paints['war-party'].filter(([w]) => w.startsWith('wabash_party_'));
    assert.equal(party.length, 7, `${name}: the whole war party at the Kinzies' blackened`);
    assert.ok(new Set(party.map(([, k]) => k)).size >= 4 && party.every(([, k], i) => i === 0 || k !== party[i - 1][1]), `${name}: no two of the party alike side by side`);
    assert.ok(paints['ouilmette'].filter(([w]) => w.startsWith('wabash_searcher_')).length === 6, `${name}: the searchers are the same party, blackened`);
    assert.ok(!paints['war-party'].some(([w]) => w === 'billy_caldwell' || w.startsWith('porch_sentinel')), `${name}: Caldwell and the sentinels are not painted`);
    assert.ok(j.liberties.includes('L-1812-face-paint'), `${name}: the paint's reconstruction is declared`);
  }
  // The schema's paints are the ones the skin draws (human-skin.js FACE_PAINT), and a staged figure
  // wears its castmate's paint.
  const kinds = /kinds: Object\.freeze\(\[([^\]]+)\]\)/.exec(fs.readFileSync(new URL('../renderers/web/js/human-skin.js', import.meta.url), 'utf8'))[1].match(/'([a-z_]+)'/g).map((x) => x.slice(1, -1));
  assert.deepEqual(read('data/jaunts/schema.json').$defs.stop.properties.stage.properties.cast.items.properties.paint.enum, kinds, 'the schema names the paints the skin draws');
  const made = [];
  const fig = (instance) => { const a = { instance, e: 0, n: 0, heading: 0, posture: null, indoors: false, disposed: false, root: { visible: true }, body: {},
    setState() {}, place() {}, setIndoors(v) { a.indoors = v; }, turnTo() {}, setPosture() {}, walkPath() { return true; }, actions: { setTalk() {}, greet() {} },
    update() {}, dispose() { a.disposed = true; } }; made.push(a); return a; };
  const humans = { shown: true, get: (id) => ({ instance: { id: `hi_${id}`, scene: '1812', appearance: { asset_id: 'x' } }, person: { id } }), createActor: (i) => fig(i) };
  let shown = null, cleared = 0;
  const st = createJauntStage({ humans, eye: () => ({ x: 0, y: 1.6, z: 0 }),
    guns: { show: (specs) => { shown = specs; return { update() {}, state: () => [], clear() { cleared++; } }; } } });
  st.sync({ id: 'p', stage: { guns: [{ structure: 'b', face: 'w', along: 1, aim: [0, 0], t: 1 }], cast: [
    { person: 'wells_william', at: [0, 10], paint: 'black' }, { extra: 'w1', dress: 'potawatomi_man_1812', at: [3, 10], paint: 'black_red_eyes' }, { extra: 'w2', dress: 'potawatomi_man_1812', at: [4, 10] }] } }, { arrived: true });
  assert.deepEqual(made.map((a) => a.instance.appearance.paint ?? null), ['black', 'black_red_eyes', null], 'each staged figure wears its own paint, and no paint where none is written');
  assert.equal(shown?.length, 1, 'the stage runs its guns out');
  st.release();
  assert.equal(cleared, 1, 'and takes them in when it is let go');
}
console.log('PASS the council\'s guns run out of the blockhouse ports and are laid on the assembly; Wells and the war party wear their faces blackened');

// ---- T-3553 (the owner, 2026-12-04: "some guys in the column in solid white"): the men of the
// company drawn at their chores in fatigue linen march out with it in its coats. A person may stand
// in another man's dress for a stop (`dress` the body, `dress_of` whose dress); he is still himself.
{
  const made = [];
  const fig = (instance) => { const a = { instance, cast: null, setState() {}, place() {}, setIndoors() {}, turnTo() {}, setPosture() {}, walkPath() { return true; },
    actions: { setTalk() {}, greet() {} }, update() {}, dispose() {} }; made.push(a); return a; };
  const humans = { shown: true, get: (id) => ({ instance: { id: `hi_${id}`, scene: '1812', appearance: { asset_id: 'settler_1812' } }, person: { id } }), createActor: (i) => fig(i) };
  const st = createJauntStage({ humans, eye: () => ({ x: 0, y: 1.6, z: 0 }) });
  st.sync({ id: 'm', stage: { cast: [{ person: 'latta_james', dress: 'private_first_infantry_1812', dress_of: 'adams_george', at: [0, 10] },
    { person: 'smith_john_sr', at: [2, 10] }, { person: 'starr_james', dress: 'private_first_infantry_1812', at: [4, 10] }] } }, { arrived: true });
  const [lat, smith, starr] = made.map((a) => a.instance);
  assert.deepEqual([lat.person_id, lat.appearance.asset_id, lat.appearance.dress_of], ['latta_james', 'private_first_infantry_1812', 'adams_george'], 'in the company\'s coat, still himself');
  assert.deepEqual([smith.appearance.asset_id, smith.appearance.dress_of], ['settler_1812', undefined], 'a person given no dress stands in his own');
  assert.deepEqual([starr.appearance.asset_id, starr.appearance.dress_of], ['settler_1812', undefined], 'a body without whose dress it is is not taken');
  // His card describes the dress he is shown in, while the stop plays (main.js personFace).
  assert.deepEqual([st.dressOf('latta_james'), st.dressOf('smith_john_sr'), st.dressOf('starr_james'), st.dressOf(null)], ['adams_george', null, null, null], 'whose dress each stands in');
  const main = fs.readFileSync(new URL('../renderers/web/js/main.js', import.meta.url), 'utf8');
  assert.match(main, /const shown = api\.jauntStage\?\.dressOf\?\.\(id\), dr = shown \? d\?\.persons\?\.\[shown\]\?\.dress/, 'the card reads the dress he stands in');
  st.release?.();
  assert.equal(st.dressOf('latta_james'), null, 'and his own again once the stop is let go');
  // In the staged jaunts, every man of the company in the column is in its coat.
  const garrison = read('data/humans/variation/dress_1812_garrison.json').persons;
  const fatigue = new Set(Object.entries(garrison).filter(([, d]) => d.asset === 'settler_1812').map(([id]) => id));
  for (const f of fs.readdirSync(new URL('../data/jaunts/', import.meta.url)).filter((n) => /^battle-of-fort-dearborn.*\.json$/.test(n))) {
    for (const s of read(`data/jaunts/${f}`).stops.filter((s) => ['river-mouth', 'the-bank', 'cottonwoods'].includes(s.id))) {
      for (const c of s.stage.cast.filter((c) => fatigue.has(c.person))) {
        assert.equal(c.dress, 'private_first_infantry_1812', `${f} ${s.id}: ${c.person} marches in the company's coat`);
        assert.equal(garrison[c.dress_of]?.asset, 'private_first_infantry_1812', `${f} ${s.id}: ${c.person} wears a private's dress`);
      }
    }
  }
}
console.log('PASS the men at their chores march out of the fort in the company\'s coats, still themselves');

// T-3917: the Great Fire's people in the lake and the powder at Harrison Street. A castmate and a team
// stand `wade` metres down in the water; a pile is alight; the kegs are taken away at their `until`,
// the second the stage blows the house up (city-fire.js blastNow, through `burning.blast`).
{
  const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z, set(a, b, d) { this.x = a; this.y = b; this.z = d; return this; }, copy(o) { return this.set(o.x, o.y, o.z); } });
  const made = [];
  const thing = (kind, o = {}) => { const g = { kind, still: !!o.still, visible: true, userData: {}, position: v3(), rotation: v3(), scale: v3(1, 1, 1),
    quaternion: { set() { return this; }, normalize() { return this; } }, removeFromParent() { g.gone = true; } }; made.push(g); return g; };
  const actors = [];
  const humans = { shown: true, get: () => null,
    createActor(instance) { const a = { instance, e: 0, n: 0, heading: 0, standY: null, placed: 0, root: { visible: true }, path: null, heightAt: () => 3.2,
      setState() {}, place() { a.placed++; }, setIndoors() {}, setPosture() {}, turnTo() {}, walkPath() {}, actions: {}, update() {}, dispose() {} }; actors.push(a); return a; } };
  const team = { mode: 'route', places: [], stage() { this.mode = 'staged'; return true; }, unstage() { this.mode = 'route'; return true; },
    stageTo(p) { this.places.push(p); this.pose = { e: p.e, n: p.n, height: p.height ?? 3.2 }; return true; }, loose() {} };
  const lit = new Set(), blown = [];
  const stop = { id: 'lake', stage: { caption: 'x', liberty: 'L-x',
    cast: [{ extra: 'wader', dress: 'x', at: [10, 0], heading: 64.8, wade: 0.9 }, { extra: 'onlooker', dress: 'x', at: [-20, 0] }],
    teams: [{ team: 'wagon', at: [12, 4], heading: 64.8, wade: 0.8 }],
    props: [{ kind: 'featherbed', at: [-5, 2], burning: true }, { kind: 'keg', at: [-8, 2], until: 3 }],
    blasts: [{ t: 3, building: 'context1871_core_0088_001_n_01' }] } };
  const st = createJauntStage({ humans, eye: () => ({ x: 0, y: 1.6, z: 0 }), teams: { get: () => team, load() {}, release() {} },
    goods: { create: (k, o) => thing(k, o), spec: () => null },
    burning: { add: (fn) => { lit.add(fn); return () => lit.delete(fn); }, blast: (id) => { blown.push(id); return true; } } });
  st.sync(stop, { arrived: true }); st.update(0.1);
  const wader = actors.find((a) => a.instance?.extra === 'wader' || a.instance?.id === 'wader') ?? actors[0];
  assert.equal(wader.standY, -0.9, `standing in the lake to her waist, on the depth and not the bed (${wader.standY})`);
  assert.equal(team.places.at(-1).height, -0.8, 'the team driven into the lake stands in it');
  assert.equal(lit.size, 1, 'the pile on the sand is alight');
  const [pile] = lit, f = pile();
  assert.ok(f && f.flames.length >= 2 && f.flames.every((x) => x.y >= 0), 'its flames over the pile');
  const keg = made.find((g) => g.kind === 'keg');
  assert.ok(keg.visible && blown.length === 0, 'before its second the kegs stand and the house stands');
  st.update(1.5); st.update(1.5);
  assert.deepEqual(blown, ['context1871_core_0088_001_n_01'], 'at its second the house is blown up, once');
  assert.equal(keg.visible, false, 'and the kegs go with it');
  st.update(2);
  assert.equal(blown.length, 1, 'only once');
  const snap = st.snapshot();
  assert.ok(snap.cast.find((c) => c.extra === 'wader').wade === 0.9 && snap.gone === 1 && snap.alight === 1 && snap.blasts[0].done, 'the snapshot says so');
  st.release();
  assert.equal(lit.size, 0, 'the stage let go, the pile is put out');
  // In the jaunt, every telling: the sands stop's people stand in the lake, and Harrison Street blows the frame house up.
  for (const fn of fs.readdirSync(new URL('../data/jaunts/', import.meta.url)).filter((x) => /^the-great-fire(-.*)?\.json$/.test(x))) {
    const j = read(`data/jaunts/${fn}`), stops = new Map(j.stops.map((s) => [s.id, s]));
    const sands = stops.get('the-sands')?.stage, harrison = stops.get('harrison-street')?.stage;
    assert.ok(sands && sands.cast.filter((c) => Number.isFinite(c.wade)).length >= 8 && sands.teams.some((w) => Number.isFinite(w.wade)), `${fn}: people and a team in the lake`);
    assert.ok(sands.cast.filter((c) => c.ride?.team === sands.teams[0].team).length >= 1, `${fn}: people up on the wagon in the water`);
    assert.ok(harrison && harrison.blasts?.length === 1 && harrison.props.every((p) => p.until === harrison.blasts[0].t), `${fn}: the kegs go when the house goes`);
  }
}
console.log('PASS the Great Fire\'s people stand in the lake, a team in it with them, the piles alight, and the house at Harrison Street goes up at its second');

// T-3830: the Little Giant at the O'Leary barn, in every telling of the Great Fire: the engine at
// the plug, its suction on it, two lines through the lot each run out by its pipeman and held,
// their streams on the fire, Musham and Campion riding up and getting down to run them.
{
  for (const f of fs.readdirSync(new URL('../data/jaunts/', import.meta.url)).filter((x) => /^the-great-fire(-.*)?\.json$/.test(x))) {
    const s = read(`data/jaunts/${f}`).stops.find((x) => x.id === 'oleary-barn').stage;
    const engine = s.teams.find((t) => t.body === 'steamer'), cart = s.teams.find((t) => t.body === 'hose_carriage');
    assert.ok(engine && cart && Number.isFinite(engine.working), `${f}: the steamer and its hose carriage, the steamer set to work`);
    const at = castAt(engine, engine.working);
    assert.ok(Math.hypot(at.e - engine.beats.at(-1).walk.at(-1)[0], at.n - engine.beats.at(-1).walk.at(-1)[1]) < 0.05, `${f}: at work where it stopped`);
    const plug = s.props.find((p) => p.kind === 'hydrant');
    assert.ok(plug && s.suction?.length === 1 && s.suction[0].team === engine.team && Math.hypot(s.suction[0].to.e - plug.at[0], s.suction[0].to.n - plug.at[1]) < 1.0, `${f}: its suction on the plug`);
    assert.equal(s.hoses?.length, 2, `${f}: two lines`);
    for (const h of s.hoses) {
      const pipe = s.cast.find((c) => c.extra === h.pipe);
      assert.ok(pipe && pipe.beats.some((b) => b.hands === 'pipe'), `${f}: ${h.pipe} takes the pipe`);
      assert.ok(pipe.ride?.until > 0 && pipe.ride.team && s.teams.some((t) => t.team === pipe.ride.team), `${f}: ${h.pipe} rides up and gets down`);
      assert.ok(h.team === engine.team && h.stream > engine.working && h.aim && h.path.length >= 4, `${f}: a line from the engine, its stream on the fire once at work`);
      for (const id of h.holders ?? []) assert.ok(s.cast.find((c) => c.extra === id)?.beats.some((b) => b.hands === 'line'), `${f}: ${id} holds the line`);
    }
  }
}
console.log('PASS the Little Giant at the barn: at the plug, two lines run through the lot and held, streams on the fire');

// T-3830 (the owner, 2026-12-04, on Forquer Street): the "Chicago" No. 5 at its plug at Forquer and
// Jefferson in free roam: at work, one line to Taylor held by Kenyon with Conway behind him, broken
// down, sidewalk boards carried to it, going again (Andreas II p. 712).
{
  const sc = read('data/fire/1871_scenes.json').scenes.find((x) => x.id === 'chicago-no5'), s = sc.stage;
  const engine = s.teams.find((t) => t.body === 'steamer');
  assert.ok(Array.isArray(engine.working) && engine.working.length === 2 && engine.working[0][1] < engine.working[1][0], 'No. 5 works, breaks down and goes again');
  const at = castAt(engine, engine.working[0][0]);
  const plug = s.props.find((p) => p.kind === 'hydrant');
  const ctx = read('data/context/1871.json');
  const corner = ctx.junctions.find((j) => j.includes('Forquer Street') && j.includes('South Jefferson Street'));
  assert.ok(corner && Math.hypot(plug.at[0] - corner[0], plug.at[1] - corner[1]) < 12, 'the plug at the corner of Forquer and Jefferson');
  assert.ok(Math.hypot(at.e - plug.at[0], at.n - plug.at[1]) < 6 && s.suction[0].team === engine.team, 'the engine at the plug, its suction on it');
  const [h] = s.hoses;
  assert.ok(s.hoses.length === 1 && h.pipe === 'fire_no5_kenyon' && h.holders.includes('fire_no5_conway') && h.stream > engine.working[0][0] && h.stream < engine.working[0][1], 'Kenyon\'s line, Conway behind him, the stream on while it works');
  const taylor = ctx.streets.filter((r) => /Taylor/.test(r.name ?? '') && Math.min(r.a[0], r.b[0]) < h.path.at(-1)[0] && Math.max(r.a[0], r.b[0]) > h.path.at(-1)[0]);
  assert.ok(taylor.some((r) => h.path.at(-1)[1] < r.a[1] && r.a[1] - h.path.at(-1)[1] < 8) && h.path.at(-1)[0] - corner[0] > 25, 'the pipe about a hundred feet east of Jefferson on Taylor\'s south side');
  const carriers = s.cast.filter((c) => (c.beats ?? []).some((b) => b.carry === 'boards'));
  assert.ok(carriers.length === 2 && carriers.every((c) => c.beats.filter((b) => b.carry === 'boards').every((b) => b.t > engine.working[0][1] && b.t < engine.working[1][0])), 'two men carry boards while the engine is down');
  for (const name of ['Christian Schimmels', 'Henry V. Coleman', 'David B. Kenyon', 'Michael W. Conway']) assert.ok(s.cast.some((c) => c.name === name), `${name} of No. 5`);
  assert.ok(sc.evidence.some((e) => e.id === 'chicago-no5' && /p\. 712/.test(e.locator)), 'cited to Andreas p. 712');
}
console.log('PASS No. 5 at Forquer and Jefferson: at the plug, a line to Taylor, broken down, boards for fuel, going again');
