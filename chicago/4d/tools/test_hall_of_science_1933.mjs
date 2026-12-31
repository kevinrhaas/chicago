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
const { WALK } = await import('../renderers/web/js/travel-settings.js');
const { createContext } = await import('../renderers/web/js/context.js');
const { createWalker } = await import('../renderers/web/js/walker.js');

const { createRouter } = await import('../renderers/web/js/route.js');
const dataBase = new URL('../data/', import.meta.url);
const scene = JSON.parse(await readFile(new URL('scenes/1933.json', dataBase), 'utf8'));
const stop = scene.anchors.find(a => a.id === 'jaunt_hall_of_science_court');
// The scene opens at the North Entrance since the entrance start (T-4413); this test begins at the court stand.
assert.ok(stop);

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
  // T-4445 dressed the west face and the apron: 21,446 triangles in Full, 10,982 in Light.
  assert.ok(triangles > 0 && triangles < (detail === 'light' ? 11500 : 22500), detail + ' ' + triangles);
  const tower = city.doc.fair_landmark.footprints.find(part => part.id === 'tower');
  const ground = Math.min(...tower.pts.map(([e, n]) => field.sample(e, n)));
  hall.geometry.computeBoundingBox();
  assert.ok(Math.abs(hall.geometry.boundingBox.max.y - ground - 176 * .3048) < .01);
  const routes = city.routeFeatures({ e0: 1900, e1: 2100, n0: -3150, n1: -2850 });
  const parts = city.doc.fair_landmark.footprints.map(part => part.pts);
  assert.deepEqual(routes.footprints.filter(part => part.id.startsWith('hall_of_science_1933:')).map(part => part.pts), parts);
  const districtPlans = city.doc.fair_districts.flatMap(d => d.buildings.flatMap(
    b => b.parts.filter(part => !part.base_m).map(part => part.pts)));
  const buses=city.routeFeatures({e0:-1e5,e1:1e5,n0:-1e5,n1:1e5}).footprints
    .filter(f=>f.id.startsWith('greyhound_'));
  assert.ok(buses.length>=26);
  assert.ok(city.fairRecord('greyhound_terminal').fairSite);
  const booths = city.routeFeatures({e0:-1e5,e1:1e5,n0:-1e5,n1:1e5}).footprints
    .filter(f=>f.id.startsWith('furnishing:')).map(f=>f.pts);
  const rails = city.routeFeatures({e0:2165,e1:2175,n0:-2295,n1:-2275}).footprints;
  assert.deepEqual(rails.map(f=>f.id), ['north_bridge_1933:rail:-1','north_bridge_1933:rail:1']);
  const southern=city.routeFeatures({e0:2000,e1:3200,n0:-7000,n1:-5250}).footprints
    .filter(f=>f.id.startsWith('south_access_'));
  assert.equal(new Set(southern.map(f=>f.id.split(':')[0])).size,3);
  const barriers=city.routeFeatures({e0:2000,e1:2400,n0:-3900,n1:-2200}).footprints
    .filter(f=>f.id.includes('_bridge_1933:'));
  assert.deepEqual(barriers.map(f=>f.id.split(':')[0]),[
    'north_bridge_1933','north_bridge_1933','science_bridge_1933','science_bridge_1933',
    ...Array(6).fill('venetian_bridge_1933')]);
  const inland=city.routeFeatures({e0:-1e5,e1:1e5,n0:-1e5,n1:1e5}).footprints
    .filter(f=>f.id.startsWith('south_side_1933:'));
  assert.equal(inland.length,city.doc.background_massing.masses.length);
  const prairie=city.routeFeatures({e0:1100,e1:1600,n0:-3800,n1:-2900}).footprints
    .filter(f=>f.id.startsWith('prairie_'));
  assert.ok(prairie.some(f=>f.id.startsWith('prairie_1729')));
  assert.ok(city.fairRecord('prairie_1729')?.fairSite);
  const all=city.routeFeatures({e0:-1e5,e1:1e5,n0:-1e5,n1:1e5}).footprints;
  const approaches=all.filter(f=>f.id.startsWith('ic_') ||
    (f.id.startsWith('crt_') && !f.id.startsWith('crt_motor_')));
  const cyclone=all.filter(f=>f.id.startsWith('cyclone_1933:'));
  const transfer=all.filter(f=>f.id.startsWith('crt_motor_'));
  assert.equal(transfer.length,1);
  assert.ok(cyclone.length>0 && approaches.some(f=>f.id.startsWith('crt_bent_')));
  assert.ok(approaches.some(f=>f.id.startsWith('ic_coaches_1933')));
  assert.ok(city.fairRecord('loop_1933')?.fairSite);
  const landingRails=city.routeFeatures({e0:2000,e1:2450,n0:-3900,n1:-2200}).footprints
    .filter(f=>f.id.startsWith('lagoon_') && f.id.includes(':rail:'));
  assert.equal(new Set(landingRails.map(f=>f.id.split(':')[0])).size,7);
  const nash=city.footprintsNear(2600,-5901).filter(f=>f.id==='whiting_nash_1933');
  assert.equal(nash.length,1);
  assert.ok(city.fairRecord('whiting_nash_1933')?.fairSite);
  const expected=[...inland.map(f=>f.pts), ...approaches.map(f=>f.pts), ...prairie.map(f=>f.pts), ...parts, ...barriers.map(f=>f.pts), ...southern.map(f=>f.pts),
    ...districtPlans, ...buses.map(f=>f.pts), ...cyclone.map(f=>f.pts), transfer[0].pts,
    nash[0].pts, ...booths, ...landingRails.map(f=>f.pts)];
  // Compare one outline at a time. Dumping the whole city for a single
  // difference exhausts the test runner before it can report the mismatch.
  // T-4591: the map has gained a thousand outlines this test never listed (the
  // South Side's kept volumes, kiosks, fences). This is the Hall's test: its own
  // parts must be on the map, once each, and every listed outline still drawn.
  const drawn = new Map();
  for (const pts of city.mapFootprints()) {
    const key = JSON.stringify(pts);
    drawn.set(key, (drawn.get(key) ?? 0) + 1);
  }
  for (const pts of parts) assert.equal(drawn.get(JSON.stringify(pts)), 1, 'hall part on the map');
  const missing = expected.filter(pts => !drawn.has(JSON.stringify(pts))).length;
  assert.equal(missing, 0, missing + ' listed outlines are not on the map');

  const camera = new THREE.PerspectiveCamera(65, 1, .1, 5000);
  const walker = createWalker({ camera, terrain, decks: city.decks, spawn: stop });
  walker.setContextFootprints((e, n) => city.footprintsNear(e, n));
  walker.teleport(stop);
  camera.updateMatrixWorld();
  assert.equal(city.pickAt({ x: 0, y: 0 }, camera)?.id, 'hall_of_science_1933');

  // The four Hall wedges remain on the map. Only the well and rail edges
  // bar entry. The incline, each tread and the landing are actual mesh tops.
  {
    const decks=city.decks.filter(d=>d.kind==='hall-step'||d.kind==='hall-terrace');
    assert.equal(decks.length,4*(1+12+1));
    assert.equal(decks.filter(d=>d.kind==='hall-step').length,48);
    for (const d of decks) {
      assert.ok(d.noFall);
      const [e,n]=d.pts.reduce(([x,y],[a,b])=>[x+a/4,y+b/4],[0,0]);
      const y=walker.surfaceAt(e,n);
      const ray=new THREE.Raycaster(new THREE.Vector3(e,y+.12,-n),new THREE.Vector3(0,-1,0));
      const top=ray.intersectObject(hall,false)[0];
      assert.ok(top && Math.abs(top.point.y-y)<.002,d.id+' surface');
    }
    const hallWalls=routes.footprints.filter(f=>f.id.startsWith('hall_of_science_1933:') && f.walls);
    const walls=hallWalls.filter(f=>f.id!=='hall_of_science_1933:2');
    const annex=hallWalls.find(f=>f.id==='hall_of_science_1933:2');
    assert.equal(annex.walls.length,8);
    assert.deepEqual(walls.map(f=>f.walls.length),[2,1,1,2]);
    const centre=([x,y],[e,n])=>[(x+e)/2,(y+n)/2];
    // Include the central seam between two wedges and long sprint frames.
    const axes=walls.map(({pts:[a,b,c,d]})=>[centre(a,b),centre(c,d)]);
    axes.push([walls[1].pts[1],walls[1].pts[2]]);
    for (const [a,b] of axes) {
      const point=t=>a.map((v,i)=>v+(b[i]-v)*t);
      const foot=point(-.09), high=point(.91);
      for (const [start,end] of [[foot,high],[high,foot]]) {
        const [e,n]=end;
        walker.teleport({local_e:start[0],local_n:start[1],
          yaw_deg:Math.atan2(e-start[0],n-start[1])*180/Math.PI});
        const remaining=()=>Math.hypot(walker.state.e-e,walker.state.n-n);
        const sign=end===high ? 1 : -1;
        let rises=0;
        while (remaining()>.2) {
          const y=walker.state.groundY, before=remaining();
          walker.update(.05,move);
          const rise=(walker.state.groundY-y)*sign;
          if (rise>.15) rises++;
          assert.ok(before-remaining()>.01 && rise>=-.001 && rise<.21,'Hall entrance at '+walker.state.e+', '+walker.state.n);
        }
        assert.equal(rises,12);
      }
    }
    // Walk across all radial joins and out towards each flank.
    for (const sign of [-1,1]) {
      walker.teleport({local_e:1970.899,local_n:-2918,yaw_deg:sign*90});
      for (let i=0;i<8;i++) walker.update(.1,{...move,sprint:true});
      const distance=(walker.state.e-1970.899)*sign;
      assert.ok(distance>5.8 && distance<6.7,'Hall landing edge '+distance);
      assert.equal(walker.state.groundY,decks.at(-1).y);
    }
    walker.teleport({local_e:1970.899,local_n:-2894,yaw_deg:180});
    for (let i=0;i<60;i++) walker.update(.1,{...move,sprint:true});
    assert.ok(walker.state.n>-2919.7 && walker.state.n<-2919,'stopped at Hall well');
    assert.equal(walker.state.groundY,decks.at(-1).y);
    walker.teleport({yaw_deg:0});
    for (let i=0;i<60;i++) walker.update(.1,{...move,sprint:true});
    assert.ok(walker.state.n>-2896,'back down to ground');
  }

  // Science Bridge booths, Official Guide p. 198. Both access grades
  // and the public strip are physically continuous at walking height.
  {
    const shop=city.group.getObjectByName('context:fair:north-terrace-1933');
    const v=shop.geometry.attributes.position;
    assert.ok(v.array.every(Number.isFinite));
    assert.ok(v.count/3 < (detail==='light' ? 2700 : 5500));
    console.log(detail,'North Terrace',v.count/3,'triangles');
    const decks=city.decks.filter(d=>d.kind==='shop-terrace');
    assert.equal(decks.length,27);
    for (const d of decks) {
      assert.ok(d.noFall);
      const [e,n]=d.pts.reduce(([x,y],[a,b])=>[x+a/4,y+b/4],[0,0]);
      const y=walker.surfaceAt(e,n);
      const ray=new THREE.Raycaster(new THREE.Vector3(e,y+.11,-n),new THREE.Vector3(0,-1,0));
      const top=ray.intersectObject(shop,false)[0];
      assert.ok(top && Math.abs(top.point.y-y)<.002,d.id+' surface');
    }
    const p=city.doc.fair_landmark.footprints.find(p=>p.id==='annex').pts;
    const [e,n]=p[6],length=Math.hypot(e-p[0][0],n-p[0][1]);
    const u=(p[0][0]-e)/length,w=(p[0][1]-n)/length;
    const at=(x,z)=>[e+x*u+z*w,n+x*w-z*u];
    for (const sign of [-1,1]){
      // A sprint into the shop window or the outer parapet must stop.
      const [se,sn]=at(33,2.15);
      walker.teleport({local_e:se,local_n:sn,yaw_deg:Math.atan2(w*sign,-u*sign)*180/Math.PI});
      for(let i=0;i<6;i++) walker.update(.1,{...move,sprint:true});
      const travel=Math.hypot(walker.state.e-se,walker.state.n-sn);
      assert.ok(travel>1 && travel<2 && walker.state.groundY===decks[1].y);
      const [x,y]=at(sign>0?-1:length+1,2.15);
      const [tx,ty]=at(sign>0?length+1:-1,2.15);
      walker.teleport({local_e:x,local_n:y,yaw_deg:Math.atan2(tx-x,ty-y)*180/Math.PI});
      const dist=()=>Math.hypot(tx-walker.state.e,ty-walker.state.n);
      let steps=0;
      while (dist()>.2){
        const old=walker.state.groundY, before=dist();
        walker.update(.05,move);
        const rise=Math.abs(walker.state.groundY-old);
        assert.ok(rise<.21 && before-dist()>.01,'North Terrace '+walker.state.e+','+walker.state.n);
        if (rise>.12) steps++;
      }
      assert.equal(steps,24);
    }
  }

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
  // Between the benches under each wing, 4 to 5 m from its wall.
  for (const [local_n, yaw_deg] of [[-2973, 0], [-3104, 180]]) {
    walker.teleport({ local_e: 2051.5, local_n, yaw_deg });
    for (let i = 0; i < 120; i++) walker.update(.05, move);
    const travelled = Math.hypot(2051.5 - state.e, state.n - local_n);
    assert.ok(travelled > 1 && travelled < 6, `missing or misplaced wall near ${local_n}: ${travelled} ${state.e} ${state.n}`);
  }
  const crossing = city.streetRows().find(row => row.name === 'North Bridge');
  assert.ok(crossing && crossing.width_m > 12 && crossing.width_m < 13);
  const deck = city.decks.find(d=>d.id===city.doc.north_bridge.id);
  assert.ok(deck,'north bridge deck');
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
  // Time–Fortune, 1933. Cross the two levels in both directions, including
  // the short flights beside the lagoon windows. Check the actual tread tops.
  {
    const floors=city.group.children.filter(m=>m.name==='context:fair:furnishing:lido_floor');
    const terraces=city.decks.filter(d=>d.kind==='terrace' && d.id.startsWith('furnishing:'));
    assert.ok(terraces.length>=9);
    for (const deck of terraces) {
      const [e,n]=deck.pts.reduce(([x,y],[a,b])=>[x+a/4,y+b/4],[0,0]);
      const ray=new THREE.Raycaster(new THREE.Vector3(e,deck.y+.05,-n),new THREE.Vector3(0,-1,0));
      const hit=ray.intersectObjects(floors,false)[0];
      assert.ok(hit && Math.abs(hit.point.y-deck.y)<.001,deck.id);
      assert.equal(walker.surfaceAt(e,n),deck.y);
    }
    const south=[2030.889,-3222.838], north=[2030.142,-3191.847];
    for(const [[local_e,local_n],[e,n]] of [[south,north],[north,south]]) {
      walker.teleport({local_e,local_n,yaw_deg:Math.atan2(e-local_e,n-local_n)*180/Math.PI});
      const distance=()=>Math.hypot(state.e-e,state.n-n);
      while(distance()>.2) {
        const before=distance(), y=state.groundY;
        walker.update(.05,move);
        assert.ok(dry(state.e,state.n) && before-distance()>.01,'blocked Time–Fortune aisle');
        assert.ok(Math.abs(y-state.groundY)<.161,'Time–Fortune step too high');
      }
    }
  }
  // The upper platform and the drawn Sears incline must match the walk at
  // every course. Start outside the ramp and walk continuously to the doors.
  const ramp=city.decks.filter(d=>d.id.startsWith('sears_roebuck:approach:'));
  assert.equal(ramp.length,21);
  const door=city.group.children.filter(m=>m.name.startsWith('context:fair:district:') ||
    m.name.startsWith('context:fair:prairie') || m.name==='context:fair:keith_house_1808_prairie' ||
    m.name.startsWith('context:fair:south_access_') || m.name==='context:fair:house_of_tomorrow' ||
    m.name==='context:fair:railway:ic-platforms' || m.name==='context:fair:cyclone');
  const elevated=city.group.children.filter(m=>m.name.startsWith('context:fair:railway:crt-station-'));
  assert.equal(elevated.length,9);
  // T-4591: only the flights this test has always walked. Later flights (the 18th Street
  // footbridge, the Roosevelt viaduct, the 23rd Street steel walk) are drawn in meshes this
  // test does not gather, some of them instanced; their own modules' tests hold them.
  const walked=/^(field_museum_natural_history|john_g_shedd_aquarium|adler_planetarium|home_planning_hall|italian_pavilion|swedish_pavilion|sears_roebuck|keith_house_1808_prairie|prairie_|crt_)/;
  city.group.updateMatrixWorld(true);
  const treads=city.decks.filter(d=>d.kind==='step');
  for (const id of ['field_museum_natural_history','john_g_shedd_aquarium','adler_planetarium',
    'home_planning_hall','italian_pavilion','swedish_pavilion']) {
    assert.ok(treads.some(step=>step.id.startsWith(id+':')),id+' approach');
  }
  // These two staircases belong to named structure GLBs, outside city.group.
  // test_keith_1933 and test_shortall_1933 compare the two meshes directly.
  const namedTreads = new Set([
    ...Array.from({length:14},(_,i)=>'keith_house_1808_prairie:'+i),
    ...Array.from({length:10},(_,i)=>'prairie_shortall:'+(i+3)),
  ]);
  let flights=0;
  for (const step of treads) {
    if (!walked.test(step.id)) continue;
    flights++;
    const [e,n]=step.pts.reduce(([x,y],[a,b])=>[x+a/4,y+b/4],[0,0]);
    const ray=new THREE.Raycaster(new THREE.Vector3(e,step.y+.05,-n),new THREE.Vector3(0,-1,0));
    assert.ok(dry(e,n),step.id);
    if (!namedTreads.delete(step.id)) {
      const tread=ray.intersectObjects(step.allowUnder?elevated:door,false)[0];
      assert.ok(tread && Math.abs(tread.point.y-step.y)<.01,step.id);
    }
    if (step.allowUnder) walker.teleport({local_e:e,local_n:n,platformY:step.y});
    assert.ok(Math.abs(walker.surfaceAt(e,n)-step.y)<1e-9,step.id);
  }
  assert.deepEqual([...namedTreads],[]);
  assert.ok(flights>150,'treads walked: '+flights);
  // The door bays under each pediment are open from the top landing.
  // Sprint at the bronze doors and at every stone column base, checking
  // the stop against a forward ray just above the visible portico floor.
  const porches=city.decks.filter(d=>/^(field_museum_natural_history|john_g_shedd_aquarium):.*:portico$/.test(d.id));
  assert.equal(porches.length,3);
  for (const porch of porches) {
    const [a,b,,d]=porch.pts;
    const depth=Math.hypot(d[0]-a[0],d[1]-a[1]);
    const de=(d[0]-a[0])/depth, dn=(d[1]-a[1])/depth;
    const width=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const field=porch.id.startsWith('field_museum');
    const limit=field ? 3 : 5;
    // Field's four shafts span the open middle 65% of its front.
    const pitch=field ? width*.141/.65 : width/6.35;
    for (let j=-limit;j<=limit;j++) {
      const column=j%2!==0, label=porch.id+' bay '+j;
      // In the door bays, aim at the bronze leaf beside the narrow mullion.
      const u=.5+(j*pitch/2+(column ? 0 : .2))/width;
      const e=a[0]+u*(b[0]-a[0])-.8*de, n=a[1]+u*(b[1]-a[1])-.8*dn;
      walker.teleport({local_e:e,local_n:n,yaw_deg:Math.atan2(de,dn)*180/Math.PI});
      const ray=new THREE.Raycaster(new THREE.Vector3(e,porch.y+.1,-n),new THREE.Vector3(de,0,-dn),0,4);
      const hit=ray.intersectObjects(door,false)[0];
      assert.ok(hit && Math.abs(hit.distance-.8-(column ? -.11*depth/2.45 : depth-.06))<.005,label);
      const advanced=()=>de*(state.e-e)+dn*(state.n-n);
      for(let i=0;i<8;i++) walker.update(.05,{...move,sprint:true});
      assert.ok(Math.abs(advanced()+WALK.radius-hit.distance)<.02,label);
      assert.equal(state.groundY,porch.y,label);
      if (column) continue;
      for(let i=0;i<8 && advanced()>.4;i++) walker.update(.05,{...move,sprint:true,forward:-1});
      assert.ok(advanced()<=.4 && state.groundY===porch.y,label+' return to landing');
    }
  }
  // The far side of the Field Museum remains closed, even on a long
  // sprint stride away from any stair or portico.
  {
    const [,a,b]=city.doc.fair_districts.flatMap(d=>d.buildings)
      .find(b=>b.id==='field_museum_natural_history').parts[0].pts;
    const e=(a[0]+b[0])/2, n=(a[1]+b[1])/2;
    const w=Math.hypot(b[0]-a[0],b[1]-a[1]), de=(a[1]-b[1])/w,dn=(b[0]-a[0])/w;
    walker.teleport({local_e:e-1.4*de,local_n:n-1.4*dn,yaw_deg:Math.atan2(de,dn)*180/Math.PI});
    for(let i=0;i<8;i++) walker.update(.05,{...move,sprint:true});
    assert.ok((state.e-e)*de+(state.n-n)*dn<=-WALK.radius+.001);
  }
  // The three museum stairs must connect to the pavement all the way to
  // the landing, including the long stride taken on a slow frame.
  const museumFlights=new Map();
  for (const step of treads) {
    if (!/^(adler_planetarium|field_museum_natural_history|john_g_shedd_aquarium):/.test(step.id)) continue;
    const name=step.id.slice(0,step.id.lastIndexOf(':'));
    if (!museumFlights.has(name)) museumFlights.set(name,[]);
    museumFlights.get(name).push(step);
  }
  const centerOf=d=>d.pts.reduce(([x,y],[e,n])=>[x+e/d.pts.length,y+n/d.pts.length],[0,0]);
  for (const [name,flight] of museumFlights) {
    const [footE,footN]=centerOf(flight[0]), [topE,topN]=centerOf(flight.at(-1));
    const len=Math.hypot(topE-footE,topN-footN);
    const de=(topE-footE)/len,dn=(topN-footN)/len;
    for (const sprint of [false,true]) for (const ascent of [true,false]) {
      const start=ascent ? -1 : len;
      const end=ascent ? len : -1;
      walker.teleport({local_e:footE+start*de,local_n:footN+start*dn,
        yaw_deg:Math.atan2(de,dn)*180/Math.PI+(ascent?0:180)});
      const left=()=>Math.hypot(footE+end*de-state.e,footN+end*dn-state.n);
      const intent={...move,sprint};
      const maxFrame=sprint ? .05 : .022;
      for(let ticks=0;left()>.065 && ticks<500;ticks++) {
        const before=left();
        walker.update(Math.min(maxFrame,before/(sprint?WALK.sprintSpeed:WALK.speed)),intent);
        assert.ok(left()<before-.005,name+' blocked at '+state.e+', '+state.n);
      }
      assert.ok(left()<.07 && dry(state.e,state.n),name);
      if(ascent) assert.equal(state.groundY,flight.at(-1).y,name);
      else assert.ok(state.groundY<flight[0].y,name);
    }
  }
  const searsDoors=treads.filter(d=>d.id.startsWith('sears_roebuck:entry:'));
  assert.equal(searsDoors.length,3);
  for (const entrance of searsDoors) for (const sprint of [false,true]) {
    const [a,b,c,d]=entrance.pts;
    const back=[(c[0]+d[0])/2,(c[1]+d[1])/2];
    const de=(a[0]-d[0])/1.92,dn=(a[1]-d[1])/1.92;
    walker.teleport({local_e:back[0]+14*de,local_n:back[1]+14*dn,
      yaw_deg:Math.atan2(-de,-dn)*180/Math.PI});
    const left=()=>Math.hypot(back[0]-state.e,back[1]-state.n);
    for (const forward of [1,-1]) {
      const intent={...move,sprint,forward};
      for (let i=0;i<160;i++) {
        const previous=state.groundY;
        walker.update(.05,intent);
        const rise=forward*(state.groundY-previous);
        assert.ok(rise>=-1e-6 && rise<(sprint ? .09 : .05),'continuous Sears incline');
        if (forward<0 && left()>=14) break;
      }
      if (forward>0) {
        assert.ok(left()>.2 && left()<.6,entrance.id+' stops at its recessed door');
        assert.equal(state.groundY,ramp.at(-1).y);
      } else {
        assert.ok(left()>=14 && state.groundY<ramp[0].y,'return to street');
      }
    }
  }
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
  // Suburban catenary stays inside the six-track Illinois Central bundle.
  // Support feet belong between tracks. Keep the crossing sites clear.
  {
    const geo=city.group.getObjectByName('context:fair:railway:catenary').geometry;
    const v=geo.getAttribute('position');
    assert.ok(v.count/3<(detail==='light'?6500:13000));
    const ic=city.doc.rail_yards.groups[0].line;
    const distance=(e,n,x,y,u,w)=>{
      const a=u-x,b=w-y,t=Math.max(0,Math.min(1,((e-x)*a+(n-y)*b)/(a*a+b*b)));
      return Math.hypot(e-x-a*t,n-y-b*t);
    };
    const roads=city.doc.batches.filter(b=>b.id!=='illinois_central');
    const feet=new Set();
    let contact=false, beam=false;
    for (let i=0;i<v.count;i++) {
      const e=v.getX(i),n=-v.getZ(i),h=v.getY(i)-field.sample(e,n);
      assert.ok(dry(e,n) && h>-.01 && h<8.6);
      if (h>5.7 && h<5.9) contact=true;
      if (h>8.2) beam=true;
      // The eased bed is up to 2.75 m away from the mapped polyline.
      assert.ok(ic.some(([x,y],j)=>j && distance(e,n,...ic[j-1],x,y)<11.7));
      if (h>.01) continue;
      const key=e+','+n;
      if (feet.has(key)) continue;
      feet.add(key);
      for (const b of roads) for (const [x,y,u,w] of b.rows)
        assert.ok(distance(e,n,x,y,u,w)>b.width_m/2+5,'portal in street');
    }
    assert.ok(contact && beam && feet.size>100);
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
