#!/usr/bin/env node
/** T-4111. Check the shipped scene, context, walker and epoch on both detail tiers.
 * The probe follows a route around the north wing. It never steps through a wall
 * or jumps over the narrow strip between the wing and the lagoon. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { createContext } = await import('../renderers/web/js/context.js');
const { createWalker } = await import('../renderers/web/js/walker.js');

const { createRouter } = await import('../renderers/web/js/route.js');
const dataBase = new URL('../data/', import.meta.url);
const scene = JSON.parse(await readFile(new URL('scenes/1933.json', dataBase), 'utf8'));
const stop = scene.anchors.find(a => a.id === 'jaunt_hall_of_science_court');
for (const key of ['local_e', 'local_n', 'yaw_deg']) assert.equal(scene.spawn[key], stop[key]);

const field = await loadHeightfield(scene.terrain_epoch);
const dry = (e, n) => field.contains(e, n) && field.sample(e, n) > field.meta.water_surface_m;
const terrain = { surfaceHeight: field.sample, walkHeight: field.sample, isWater: (e, n) => !dry(e, n) };
const move = { forward: 1, strafe: 0, yawDelta: 0, pitchDelta: 0, flying: false, clearLook() {} };

for (const detail of ['full', 'light']) {
  const originalFetch = globalThis.fetch;
  let city;
  try {
    globalThis.fetch = async url => {
      assert.equal(url.href, new URL('context/1933.json', dataBase).href);
      return new Response(await readFile(url), { headers: { 'content-type': 'application/json' } });
    };
    city = await createContext({ sceneId: '1933', dataBase, terrain, detail });
  } finally {
    globalThis.fetch = originalFetch;
  }

  const hall = city.group.getObjectByName('context:fair:hall-of-science-1933');
  assert.ok(hall?.isMesh);
  const positions = hall.geometry.getAttribute('position');
  assert.ok(positions.array.every(Number.isFinite));
  assert.equal(positions.count, hall.geometry.getAttribute('_confidence').count);
  const triangles = (hall.geometry.index ?? positions).count / 3;
  assert.ok(triangles > 0 && triangles < (detail === 'light' ? 10000 : 20000), detail);
  const tower = city.doc.fair_landmark.footprints.find(part => part.id === 'tower');
  const ground = Math.min(...tower.pts.map(([e, n]) => field.sample(e, n)));
  hall.geometry.computeBoundingBox();
  assert.ok(Math.abs(hall.geometry.boundingBox.max.y - ground - 176 * .3048) < .01);
  const routes = city.routeFeatures({ e0: 1900, e1: 2100, n0: -3150, n1: -2850 });
  const parts = city.doc.fair_landmark.footprints.map(part => part.pts);
  assert.deepEqual(routes.footprints.filter(part => part.id.startsWith('hall_of_science_1933:')).map(part => part.pts), parts);
  const districtPlans = city.doc.fair_districts.flatMap(d => d.buildings.flatMap(
    b => b.parts.filter(part => !part.base_m).map(part => part.pts)));
  const booths = city.routeFeatures({e0:-1e5,e1:1e5,n0:-1e5,n1:1e5}).footprints
    .filter(f=>f.id.startsWith('furnishing:')).map(f=>f.pts);
  const rails = city.routeFeatures({e0:2165,e1:2175,n0:-2295,n1:-2275}).footprints;
  assert.deepEqual(rails.map(f=>f.id), ['north_bridge_1933:rail:-1','north_bridge_1933:rail:1']);
  assert.deepEqual(city.mapFootprints(), [...parts, ...rails.map(f=>f.pts), ...districtPlans, ...booths]);

  const camera = new THREE.PerspectiveCamera(65, 1, .1, 5000);
  const walker = createWalker({ camera, terrain, decks: city.decks, spawn: scene.spawn });
  walker.setContextFootprints((e, n) => city.footprintsNear(e, n));
  walker.teleport(scene.spawn);
  camera.updateMatrixWorld();
  assert.equal(city.pickAt({ x: 0, y: 0 }, camera)?.id, 'hall_of_science_1933');

  // Turn in place at each bend, continuing from the last step.
  const { state } = walker;
  const route = [[2050, -2910], [2100, -2929], [2100, -2950], [2093, -2954],
    [2088, -2967], [2085, -2973], [stop.local_e, stop.local_n], [2000, -3030]];
  walker.teleport({ local_e: 1970, local_n: -2840 });
  let metres = 0;
  for (const [e, n] of route) {
    const distance = () => Math.hypot(state.e - e, state.n - n);
    walker.teleport({ yaw_deg: Math.atan2(e - state.e, n - state.n) * 180 / Math.PI });
    while (distance() > .2) {
      const before = distance();
      walker.update(.05, move);
      assert.ok(dry(state.e, state.n), 'wet step on approach');
      assert.ok(before - distance() > .01, `approach blocked before ${e}, ${n}`);
      metres += before - distance();
    }
  }

  // Walk straight at the walls from inside the court. Both must stop us.
  for (const [local_n, yaw_deg] of [[-2972, 0], [-3106, 180]]) {
    walker.teleport({ local_e: 2048, local_n, yaw_deg });
    for (let i = 0; i < 120; i++) walker.update(.05, move);
    const travelled = Math.hypot(2048 - state.e, state.n - local_n);
    assert.ok(travelled > 1 && travelled < 6, `missing or misplaced wall near ${local_n}`);
  }
  const crossing = city.streetRows().find(row => row.name === 'North Bridge');
  assert.ok(crossing && crossing.width_m > 12 && crossing.width_m < 13);
  const [deck] = city.decks;
  const [a,b] = [crossing.a,crossing.b];
  const paving = city.group.children.filter(m => m.name.startsWith('context:fair:walk:'));
  city.group.updateMatrixWorld(true);
  for (const [e,n] of [a,b]) {
    assert.ok(dry(e,n));
    const down = new THREE.Raycaster(new THREE.Vector3(e,100,-n), new THREE.Vector3(0,-1,0));
    assert.ok(down.intersectObjects(paving,false).length,'deck meets paving');
  }
  // Existing lamp pairs must stand outside the rails, including on the aprons.
  const direction = Math.atan2(b[1]-a[1], b[0]-a[0]);
  for (const [kind,e,n] of city.doc.fair_furnishings) {
    if (kind !== 'standard' || e < a[0] || e > b[0]) continue;
    const lateral = (n-a[1])*Math.cos(direction) - (e-a[0])*Math.sin(direction);
    assert.ok(Math.abs(lateral) > crossing.width_m/2 + .2, 'lamp on the bridge');
  }
  const midE = (a[0]+b[0])/2, midN = (a[1]+b[1])/2;
  assert.ok(!dry(midE,midN) && deck.y > field.meta.water_surface_m);
  camera.position.set(midE,30,-midN);
  camera.lookAt(midE,0,-midN);
  camera.updateMatrixWorld();
  const hit = city.pickAt({x:0,y:0},camera);
  assert.equal(hit?.id,deck.id);
  assert.ok(Math.abs(hit.point.y-deck.y)<.01);
  const router = createRouter({terrain, decks:city.decks, surfaceAt:walker.surfaceAt,
    ...city.routeFeatures({e0:2060,e1:2280,n0:-2310,n1:-2250})});
  const west = {e:a[0]-8,n:a[1]}, east = {e:b[0]+8,n:b[1]};
  for (const [from,to] of [[west,east],[east,west]]) {
    const path = router.plan(from,to,{mode:'walk'});
    assert.ok(path && path.length_m < 182, 'direct walking route across lagoon');
    walker.teleport({local_e:from.e,local_n:from.n,
      yaw_deg:Math.atan2(to.e-from.e,to.n-from.n)*180/Math.PI});
    const remaining = () => Math.hypot(state.e-to.e,state.n-to.n);
    while (remaining()>.2) {
      const before = remaining();
      walker.update(.05,move);
      assert.ok(before-remaining()>.01, 'blocked at '+state.e+', '+state.n);
      if (!dry(state.e,state.n)) assert.equal(state.groundY,deck.y);
    }
  }
  for (const yaw_deg of [0,180]) {
    walker.teleport({local_e:midE,local_n:midN,yaw_deg});
    for (let i=0;i<140;i++) walker.update(.05,move);
    const offset = Math.abs(state.n-midN);
    assert.ok(offset>5 && offset<crossing.width_m/2,'rail stops the walker');
  }
  city.dispose();
  console.log(`1933 ${detail}: ${triangles} triangles, ${metres.toFixed(1)} m dry, both wings solid, North Bridge walked and routed both ways`);
}
