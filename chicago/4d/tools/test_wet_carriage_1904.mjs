// SPDX-License-Identifier: GPL-3.0-or-later
// T-4841, T-4957. Walk and trot a team over wet, dry and dusty streets, and read what it throws.
import assert from 'node:assert/strict';
import { register } from 'node:module';
const three = new URL('../renderers/web/vendor/three-0.185.1/three.module.js',import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s,c,next) {
  return s==='three' ? {url:'${three}',shortCircuit:true} : next(s,c);
}`),import.meta.url);
const T = await import('three');
const { wheelInPool } = await import('../renderers/web/js/wet-carriage-1904.js');
const { createStreetTraces, streetMovers, sunAmong } = await import('../renderers/web/js/street-traces.js');
const { DUST, dryness, paceLift } = await import('../renderers/web/js/street-dust.js');
const { createStreetEarth } = await import('../renderers/web/js/street-earth.js');
const { WET_UNIFORMS } = await import('../renderers/web/js/rain-wet.js');
const water = WET_UNIFORMS.chiWetP.value;
assert(wheelInPool(-4,-21,1)); assert(!wheelInPool(-4,-21,0)); assert(!wheelInPool(0,0,1));

// What each year's ground is.
{
  const road = { path_local_enu_m:[[0,0],[200,0]], track_width_m:10, surface:'graded_earth' };
  const early = createStreetEarth({ streets:[road, { ...road, path_local_enu_m:[[0,50],[200,50]], surface:'unworn_prairie' }],
    yards:{ treatmentAt:(e,n) => n < -90 ? 'dooryard_garden' : n < -60 ? 'trodden_earth' : null, trailCover:(e,n) => n > 90 ? .8 : 0 }, decked:e => e > 150,
    walks:() => [{ kind:'board_crossing', centreline_local_enu_m:[[70,-5],[70,5]], width_m:1.5 }, { kind:'walk', centreline_local_enu_m:[[0,0],[30,0]] }] });
  assert(early(70.5,2).dust === 0 && !early(70.5,2).pool && early(70.5,2).film && early(71.5,2).dust === 1, 'the boards of a street crossing');
  assert(early(20,0).dust === 1 && early(20,0).pool);
  assert(early(20,20).dust === 0 && !early(20,20).film, 'grass');
  assert(early(20,50).dust === 0 && early(20,-95).dust === 0, 'unworn prairie and gardens');
  assert(early(20,-70).dust > .5 && early(20,95).dust === 1, 'a trodden yard and the fort road');
  assert(early(160,0).dust === 0, 'bridge planks');
  const city = createStreetEarth({ cityRows:() => [{ a:[0,0], b:[3000,0], width_m:12, surface:'dirt' }, { a:[50,-80], b:[50,80], width_m:12, surface:'woodblock' }] });
  assert(city(2500,3).dust === 1 && city(2500,3).pool); assert(city(50,40).film && city(50,40).dust === 0);
  assert(city(50,0).dust === 0, 'the laid paving over the crossing');
  const q = [[0,0],[10,0],[10,10],[0,10]];
  const avenue = createStreetEarth({ grid:{ carriageways:[{ id:'a', quads_local_m:[q] }, { id:'m', quads_local_m:[q.map(([e,n]) => [e+20,n])] }], alleys:[] },
    surfaces:{ carriageways:{ a:{ material:'sheet_asphalt' }, m:{ material:'macadam' } } } });
  assert(avenue(5,5).pool && avenue(5,5).dust === 0); assert(avenue(25,5).dust > .3); assert(!avenue(15,5).film);
}
assert(dryness({}) === 1); assert(dryness({ wet:.2 }) === 0 && dryness({ puddles:.1 }) === 0 && dryness({ snow:.3 }) === 0 && dryness({ rain:.1 }) === 0);
assert(paceLift(3) > 1.3*paceLift(1.3), 'more at a trot');
{
  const wall = { e:0, n:-10, w:40, d:4, h:12, cos:1, sin:0 }, near = () => [wall];
  const low = { x:0, y:.5, z:.866 }; // from the south
  assert(sunAmong(near, () => low)(0,0) === 0, 'a wall to the south'); assert(sunAmong(near, () => low)(0,30) === 1);
}

// A team whose stance hooves stand still and whose others overtake it.
const feet = ['fore_l','hind_r','fore_r','hind_l'];
function team(id, speed) {
  // As the town builds one: the assembly stays at the origin and its wagon goes about inside it.
  const whole = new T.Group(), root = new T.Group(); root.name = 'vehicle_root'; whole.add(root); root.position.set(-4,0,-23);
  ['rear_left','rear_right','front_left','front_right'].forEach((side,i) => {
    const w = new T.Group(); w.name = 'vehicle_wheel_' + side; w.position.set(i%2 ? -.67 : .67,.6,i<2 ? -1.15 : 1.15); root.add(w); });
  const bones = feet.map((name,i) => { const b = new T.Bone(); b.name = name+'_hoof'; b.position.set(i%2 ? -.2 : .2,.08,3); root.add(b); return b; });
  let gone = 0;
  return { id, visible:true, assembly:{ root:whole, body:root }, speed, step(dt) {
    gone += this.speed*dt; root.position.z += this.speed*dt;
    bones.forEach((b,i) => { const p = (gone + i*.25) % 1; b.position.z = 3 + (p < .6 ? .3-p : -.3 + (p-.6)*1.5); });
    whole.updateMatrixWorld(true);
  } };
}
const sunLight = new T.DirectionalLight(0xffffff,3); sunLight.position.set(1,2,1);
const world = { light:sunLight, skyFill:[1,1.4,1.9] };
const dt = 1/30;
function setup({ year = '1835', coarse = false, tier = 'full', dust = 1, pool = true } = {}) {
  const scene = new T.Scene(), eye = new T.Vector3(-1,1,-21), a = team('a',1.3);
  const traces = createStreetTraces({ year, scene, world, tier, coarse, heightAt:(e,n) => { assert(e < 0 && n > -80,'local E and N'); return 0; },
    ground:{ yards:{ treatmentAt:() => dust || pool ? 'road_earth' : null, trailCover:() => 0 }, grid:null }, movers:streetMovers({ teams:() => [a] }) });
  const go = (frames, state = {}, step = dt) => { for (let k = 0; k < frames; k++) { if (step > 0 && !state.paused) a.step(step); traces.update(step, eye, { wet:water.x, puddles:water.y, ...state }); } };
  return { scene, a, traces, go, eye };
}
for (const coarse of [false,true]) {
  const { scene, a, traces, go } = setup({ coarse });
  water.set(0,0,0,0); go(2);
  assert.equal(scene.children.length,0,'nothing made before a hoof comes down');
  go(30);
  assert.deepEqual(scene.children.map(c => c.name),['street-dust'],'dry earth raises dust, one batch');
  const m = traces.dust.mesh, at = m.geometry.attributes.aAt, how = m.geometry.attributes.aHow;
  assert.equal(at.count, coarse ? DUST.coarse.cap : DUST.full.cap);
  const first = Array.from(at.array.slice(0,4)), life = how.getZ(0);
  go(20); assert.deepEqual(Array.from(at.array.slice(0,4)),first,'a puff is born once and never cut short');
  const walked = traces.dust.stats.raised; a.speed = 3.2; go(50); const trotted = traces.dust.stats.raised - walked;
  assert(trotted + traces.dust.stats.refused > walked,'more puffs at a trot');
  const now = m.material.uniforms.uNow.value, version = at.version, was = a.speed;
  go(10,{ paused:true }); assert.equal(m.material.uniforms.uNow.value, now,'held with the town');
  a.speed = 0; go(3); const still = at.version; go(40); assert.equal(at.version,still,'a standing team raises none and uploads nothing');
  assert(still >= version); go(Math.ceil((life+6)/dt)); assert(!m.visible,'and the air clears');
  // Rain: the dust goes, marks and spray come, only in a pool.
  a.assembly.body.position.z = -24; a.speed = 1.3; water.set(1,0,0,0); go(20);
  assert(!traces.dust.active,'no dust on a wet road');
  const wet = scene.children.find(c => c.name === 'wet-carriage'), g = wet.geometry, c = g.attributes.centre;
  const live = () => Array.from({length:g.instanceCount},(_,i) => c.getW(i));
  assert.equal(c.count,coarse ? 70 : 156);
  assert(wet.visible && live().every(v => v < 0),'a wet road is marked without spray');
  a.assembly.body.position.z = -24; water.y = 1; go(40);
  assert(live().some((v,i) => v > 0 && c.getY(i) > .02),'water in the air over a pool');
  a.speed = 0; go(30); assert(live().every(v => v < 0)); go(60); assert(!wet.visible);
  a.speed = 1.3; go(20); assert(wet.visible); water.set(0,0,0,0); go(1); assert(!wet.visible,'dry clears it');
  go(20); assert(traces.dust.active);
  go(1,{ reducedMotion:true }); assert(!m.visible); go(10); assert(traces.dust.active);
  go(1,{},.3); go(1); assert.equal(traces.contacts.tracked,1,'a long frame starts again');
  traces.dispose(); assert.equal(scene.children.length,0);
  void was;
}
for (const why of ['grass','light']) {
  const { scene, go } = setup(why === 'grass' ? { dust:0, pool:false } : { tier:'light', coarse:true });
  water.set(0,0,0,0); go(40); assert.equal(scene.children.length,0,why);
}
{ // 1904 keeps its marks in the pools; the others throw water there.
  water.set(1,1,0,0);
  const count = year => { const { go, scene } = setup({ year }); go(20); const g = scene.children[0].geometry; let marks = 0; for (let i = 0; i < g.instanceCount; i++) marks += g.attributes.centre.getW(i) < 0; return marks; };
  assert(count('1904') >= count('1835'));
}
{ // A team in the tunnel under the street raises nothing on the street.
  water.set(0,0,0,0);
  const { go, a, scene } = setup(); a.assembly.body.position.y = -6; go(40); assert.equal(scene.children.length,0);
}
{ // A 1933 car: four tyres and no hooves, at its own height.
  water.set(1,1,0,0);
  const scene = new T.Scene(), eye = new T.Vector3(-1,1,-21), v = { id:1, lod:'near', kind:'sedan', y:.4, half:.9, length:4.1, drawn:{ e:-4, n:26, u:0, v:-1 } };
  const traces = createStreetTraces({ year:'1933', scene, world, heightAt:() => NaN, ground:{}, movers:streetMovers({ cars:() => [v] }) });
  for (let k = 0; k < 30; k++) { v.drawn.n -= 10/60; traces.update(1/60, eye, { wet:1, puddles:1 }); }
  const g = scene.children[0].geometry; assert(g.instanceCount > 8);
  assert(Array.from({length:g.instanceCount},(_,i) => g.attributes.centre.getY(i)).every(y => y >= .39));
}
console.log('PASS T-4841 T-4957 dust and spray. Grounds of each year, gait contacts, pools, paces, tiers, pause, drying and disposal.');
