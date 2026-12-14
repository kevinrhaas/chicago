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
  const barriers=city.routeFeatures({e0:2000,e1:2400,n0:-3900,n1:-2200}).footprints
    .filter(f=>f.id.includes('_bridge_1933:'));
  assert.deepEqual(barriers.map(f=>f.id.split(':')[0]),[
    'north_bridge_1933','north_bridge_1933','science_bridge_1933','science_bridge_1933',
    ...Array(6).fill('venetian_bridge_1933')]);
  const inland=city.routeFeatures({e0:-1e5,e1:1e5,n0:-1e5,n1:1e5}).footprints
    .filter(f=>f.id.startsWith('south_side_1933:'));
  assert.equal(inland.length,city.doc.background_massing.masses.length);
  assert.deepEqual(city.mapFootprints(), [...inland.map(f=>f.pts), ...parts, ...barriers.map(f=>f.pts), ...districtPlans, ...booths]);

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
  for (const spec of city.doc.lagoon_bridges) {
    const [start,finish]=spec.ends_m;
    const points=[start,...spec.axis,finish];
    const surface=city.decks.find(d=>d.id===spec.id);
    const rows=city.streetRows().filter(row=>row.name===spec.label);
    assert.deepEqual(rows.map(row=>row.a),points.slice(0,-1));
    assert.deepEqual(rows.map(row=>row.b),points.slice(1));
    const length=rows.reduce((sum,{a,b})=>sum+Math.hypot(a[0]-b[0],a[1]-b[1]),0);
    const planner=createRouter({terrain,decks:city.decks,surfaceAt:walker.surfaceAt,
      ...city.routeFeatures({e0:start[0]-30,e1:finish[0]+30,n0:start[1]-50,n1:finish[1]+50})});
    for (const path of [points,points.slice().reverse()]) {
      const [[local_e,local_n]]=path;
      const [e,n]=path.at(-1);
      assert.ok(dry(local_e,local_n));
      const down=new THREE.Raycaster(new THREE.Vector3(local_e,100,-local_n),new THREE.Vector3(0,-1,0));
      assert.ok(down.intersectObjects(paving,false).length,spec.label+' meets paving');
      const plan=planner.plan({e:local_e,n:local_n},{e,n},{mode:'walk'});
      assert.ok(plan && plan.length_m<1.3*length,spec.label+' direct route');
      walker.teleport({local_e,local_n});
      let overWater=0;
      for (const [nextE,nextN] of path.slice(1)) {
        const distance=()=>Math.hypot(nextE-state.e,nextN-state.n);
        walker.teleport({yaw_deg:Math.atan2(nextE-state.e,nextN-state.n)*180/Math.PI});
        while (distance()>.2) {
          const before=distance();
          walker.update(.05,move);
          assert.ok(before-distance()>.01,spec.label+' blocked at '+state.e+', '+state.n);
          if (!dry(state.e,state.n)) {
            assert.equal(state.groundY,surface.y);
            overWater+=before-distance();
          }
        }
      }
      assert.ok(overWater>80,spec.label+' crosses the lagoon');
    }
    const [p,q]=spec.axis;
    const e=(p[0]+q[0])/2, n=(p[1]+q[1])/2;
    camera.position.set(e,30,-n);
    camera.lookAt(e,0,-n);
    camera.updateMatrixWorld();
    const pick=city.pickAt({x:0,y:0},camera);
    assert.equal(pick?.id,spec.id);
    assert.ok(Math.abs(pick.point.y-surface.y)<.1);
    for (const side of [-1,1]) {
      const yaw_deg=Math.atan2(q[0]-p[0],q[1]-p[1])*180/Math.PI+side*90;
      walker.teleport({local_e:e,local_n:n,yaw_deg});
      for (let i=0;i<140;i++) walker.update(.05,move);
      const offset=Math.hypot(state.e-e,state.n-n);
      assert.ok(spec.shop_runs ? offset>3 && offset<5 : offset>6 && offset<8,
        spec.label+' stops at '+offset);
      if (spec.shop_runs) {
        camera.position.set(e,surface.y+1.6,-n);
        camera.lookAt(state.e,surface.y+1.6,-state.n);
        camera.updateMatrixWorld();
        assert.equal(city.pickAt({x:0,y:0},camera)?.id,spec.id);
      }
    }
  }
  // The upper platform and the drawn Sears incline must match the walk at
  // every course. Start outside the ramp and walk continuously to the doors.
  const ramp=city.decks.filter(d=>d.id.startsWith('sears_roebuck:approach:'));
  assert.equal(ramp.length,21);
  const door=city.group.children.filter(m=>m.name.startsWith('context:fair:district:'));
  const treads=city.decks.filter(d=>d.kind==='step');
  for (const id of ['field_museum_natural_history','john_g_shedd_aquarium','adler_planetarium',
    'home_planning_hall','italian_pavilion','swedish_pavilion']) {
    assert.ok(treads.some(step=>step.id.startsWith(id+':')),id+' approach');
  }
  for (const step of treads) {
    const [e,n]=step.pts.reduce(([x,y],[a,b])=>[x+a/4,y+b/4],[0,0]);
    const ray=new THREE.Raycaster(new THREE.Vector3(e,step.y+.05,-n),new THREE.Vector3(0,-1,0));
    assert.ok(dry(e,n),step.id);
    const tread=ray.intersectObjects(door,false)[0];
    assert.ok(tread && Math.abs(tread.point.y-step.y)<.01,step.id);
    assert.equal(walker.surfaceAt(e,n),step.y);
  }
  walker.teleport({local_e:1948,local_n:-2516.5,yaw_deg:270});
  let previous=state.groundY;
  for (let i=0;i<160;i++) {
    walker.update(.05,move);
    assert.ok(state.groundY>=previous && state.groundY-previous<.05);
    previous=state.groundY;
  }
  assert.ok(state.e>1935 && state.e<1936);
  assert.equal(state.groundY,ramp.at(-1).y);
  // T-4202. Preserve the measured Prairie Avenue subset in both tiers,
  // including the ability to distinguish it from approximate block infill.
  const masses=city.doc.background_massing.masses;
  assert.ok(masses.length>3000 && city.doc.mainland_tree_count>0);
  assert.deepEqual([...new Set(masses.map(m=>m.sheet).filter(Boolean))].sort(),['20','28','35']);
  const blockMesh=city.group.getObjectByName('context:fair:background-massing');
  assert.equal(blockMesh.count,masses.length);
  assert.equal(blockMesh.geometry.getAttribute('aStyle').count,masses.length);
  assert.ok(blockMesh.instanceMatrix.array.every(Number.isFinite));
  assert.ok(!city.group.getObjectByName('context:fair:illinois_central'));
  for (const name of ['streets','south-side-sidewalks','railway:cinders']) {
    const geo=city.group.getObjectByName('context:fair:'+name).geometry;
    assert.equal(geo.getAttribute('uv').count,geo.getAttribute('position').count);
  }
  const transit=city.transitMap().lines;
  for (const {line} of city.doc.rail_yards.groups.slice(1)) {
    assert.ok(transit.some(r=>r.pts===line));
  }
  for (const kind of ['cinders','ties','steel']) {
    const geo=city.group.getObjectByName('context:fair:railway:'+kind).geometry;
    const position=geo.getAttribute('position');
    assert.ok(position.array.every(Number.isFinite));
    for (let i=0;i<position.count;i++) {
      assert.ok(dry(position.getX(i),-position.getZ(i)),'rail bed inside dry terrain');
    }
  }
  for (const sheet of ['20','28','35',undefined]) {
    const m=masses.find(m=>m.sheet===sheet);
    camera.position.set(m.e,100,-m.n);
    camera.lookAt(m.e,0,-m.n);
    camera.updateMatrixWorld();
    const hit=city.pickAt({x:0,y:0},camera);
    assert.equal(hit?.id,'south_side_1933');
    if (sheet) assert.ok(hit.record.sidecar.placement.position_sources.includes('sanborn_1911_chicago_v3_sheet_'+sheet));
  }
  const [ra,rb]=city.doc.rail_yards.groups[0].line;
  const re=(ra[0]+rb[0])/2, rn=(ra[1]+rb[1])/2;
  camera.position.set(re,100,-rn);
  camera.lookAt(re,0,-rn);
  camera.updateMatrixWorld();
  assert.equal(city.pickAt({x:0,y:0},camera)?.id,'illinois_central_1933');
  city.dispose();
  console.log(`1933 ${detail}: ${triangles} triangles, ${metres.toFixed(1)} m dry, both wings solid, all three lagoon bridges walked and routed both ways`);
}
