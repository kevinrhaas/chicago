#!/usr/bin/env node
// Relight actual fair geometry in each graphics tier and check its life cycle.
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {readFile} from 'node:fs/promises';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const {createFairFlags}=await import('../renderers/web/js/fair-flags-1933.js');
const {furnishFair}=await import('../renderers/web/js/fair-furnishings.js');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const {setMotionChoice}=await import('../renderers/web/js/motion.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url)));
const {gradeAt,publishDaylight}=await import('../renderers/web/js/time-of-day.js');
const {windowGlowFor}=await import('../renderers/web/js/night-lights.js');
const {createHallOfScience}=await import('../renderers/web/js/hall-of-science-1933.js');
const {nightSurfaces,fairSearchlights,fairSpray,fairLight,fountainPhase,stepFountain,fairDusk,searchlightBattery}=
  await import('../renderers/web/js/fair-lighting-1933.js');
const {applyFairFinish}=await import('../renderers/web/js/fair-materials-1933.js');
const ground=()=>4;
const rows=doc.fair_furnishings.filter(([k])=>['standard','globe','speaker'].includes(k));
const required={
  electrical_court:[4,10,15], electrical_radio:[10], gate_23rd_1933:[2,9,10], north_entrance_booths:[2,9,10],
  time_fortune_1933:[3,4], firestone_1933:[8,13,14], sky_ride_1933:[12],
  federal_building:[1,2,9,10], bozo_1933:[7], lindy_loop_1933:[7], dance_ship_1933:[],
  midway_show_fronts:[1,7,11], carters_mystery_show:[4,7],
  oriental_village_1933:[2], flying_turns_entrance:[2], pabst_casino_1933:[2,9],
  general_motors:[4,9,10,11], havoline_thermometer:[6,10,11], hall_of_religion:[10],
};
const sites=doc.fair_districts.flatMap(d=>d.buildings).filter(b=>b.id in required);
const relight=el=>publishDaylight({grade:gradeAt(el),elevationDeg:el});
assert.equal(sites.length,Object.keys(required).length);
assert.equal(fairSearchlights([],ground),null);
assert.equal(fairSpray([],ground,'light'),null);

for(const tier of ['light','full']){
  relight(60);
  const pack=await createFairDistricts([{year:'1933',buildings:sites}],ground,null,tier,createFairFlags(null,tier));
  const seen=new Map(),court=new Set();
  const pylons=sites.find(b=>b.id==='federal_building').parts.filter(p=>p.style==='tower')
    .map(({pts})=>({x:pts.reduce((s,p)=>s+p[0]/pts.length,0),
                   z:pts.reduce((s,p)=>s-p[1]/pts.length,0),faces:new Set()}));
  const {MeshStandardMaterial,Vector3}=await import('three');
  const path=new MeshStandardMaterial(),water=new MeshStandardMaterial();
  const terrain=await readFile(new URL('../renderers/web/js/terrain.js',import.meta.url),'utf8');
  const bank={uniforms:{uHideLevel:{value:new Vector3()}}};
  water.onBeforeCompile=s=>{s.fragmentShader=terrain.slice(terrain.indexOf('float chiUltraW = 1.0;'))};
  for(let i=0;i<2;i++)nightSurfaces([{name:'context:fair:walk:path',material:path}],water,sites,ground,bank);
  const paving={uniforms:{},fragmentShader:'#include <emissivemap_fragment>'};
  path.onBeforeCompile(paving);
  assert.equal(paving.uniforms.uFountain,fountainPhase);
  assert.equal(paving.uniforms.uFairLight,fairLight);
  assert.equal(paving.fragmentShader.split('totalEmissiveRadiance+=').length,2);
  const lagoon={uniforms:{}};
  water.onBeforeCompile(lagoon);
  assert.equal(lagoon.uniforms.uFairHidden,bank.uniforms.uHideLevel);
  assert.equal(lagoon.uniforms.uFairLight,fairLight);
  const spans=lagoon.uniforms.uFairSpan.value;
  assert.equal(spans.length,6);
  assert.ok(spans.every(s=>s.w>s.z&&s.z>4&&s.y>2850&&s.y<3800));
  assert.ok(spans.some(s=>Math.abs(s.w-4-19.81)<.001));
  assert.equal(lagoon.fragmentShader.split('outgoingLight+=sum*uFairLight').length,2);
  path.dispose();water.dispose();
  function inspect(mesh,idAt){
    const attr=mesh.geometry.getAttribute('aFairFinish');
    assert.ok(attr,mesh.name);
    for(let i=0;i<attr.count;i+=3){
      const id=idAt(i/3);
      const byte=attr.getX(i);
      assert.equal(byte,attr.getX(i+1));
      assert.equal(byte,attr.getX(i+2));
      assert.ok((byte&15)<16); // T-4451: sixteen finishes
      if(!seen.has(id))seen.set(id,new Set());
      seen.get(id).add(byte>>4);
      if(id==='federal_building'){
        const {position:p,color}=mesh.geometry.attributes;
        const y=[0,1,2].map(k=>p.getY(i+k)-4);
        const shaft=Math.min(...y)<7 && Math.max(...y)>43;
        assert.equal((byte>>4)===1,shaft,'Federal wash limited to the three shafts');
        if(shaft){
          const tower=pylons.find(t=>Math.hypot(t.x-p.getX(i),t.z-p.getZ(i))<7);
          assert.ok(tower,'mapped pylon');
          const gold=color.getZ(i)<.1;
          assert.equal(byte&15,gold?1:0,'red on gold flutes, white on pale outer faces');
          tower.faces.add(gold?'gold':'white');
        }
      }else if((byte>>4)===1)assert.equal(byte&15,3,'vertical wood retains its grain flag');
      if(id==='hall_of_religion'&&attr.getY(i)>=80)assert.equal(byte>>4,0,'pinnacle stays dark');
      if(id==='sky_ride_1933'&&(byte>>4)===12){
        // T-4444: no rope, stay or lattice member glows, only broad tower faces.
        const p=mesh.geometry.attributes.position, v=[0,1,2].map(k=>[p.getX(i+k),p.getY(i+k),p.getZ(i+k)]);
        const edge=Math.min(...[0,1,2].map(k=>Math.hypot(...v[k].map((x,j)=>x-v[(k+1)%3][j]))));
        assert.ok(edge>=2,'Sky Ride glow on a member '+edge.toFixed(2)+' m across');
      }
      if((byte>>4)===15){
        assert.equal(id,'electrical_court');
        const p=mesh.geometry.attributes.position;
        const h=Math.max(...[0,1,2].map(k=>p.getY(i+k)))-4;
        court.add(p.getX(i)<2320?'stairs':h<.3?'water':h<10?'jets':'canopy');
      }
    }
    const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <emissivemap_fragment>'};
    mesh.material.onBeforeCompile(shader);
    assert.equal(shader.uniforms.uFairLight,fairLight);
    assert.equal(shader.uniforms.uFountain,fountainPhase);
    assert.match(shader.fragmentShader,/totalEmissiveRadiance/);
  }
  for(const {piece,pick} of pack.pieces){
    // T-4446: the showroom panes are one clear mesh, unlit and unfinished.
    if(piece.name==='context:fair:showroom-glass'){
      assert.ok(piece.material.transparent&&!piece.material.depthWrite&&!piece.geometry.getAttribute('aFairFinish'));
      assert.equal(pick(0).id,'general_motors');
      continue;
    }
    inspect(piece,i=>pick(i).id);
  }
  assert.equal(pack.pieces.filter(p=>p.piece.name==='context:fair:showroom-glass').length,1);
  assert.equal(pylons.length,3);
  for(const tower of pylons)assert.deepEqual(tower.faces,new Set(['gold','white']));
  assert.deepEqual(court,new Set(['stairs','water','jets','canopy']));
  assert.ok(!seen.get('electrical_radio').has(15),'radio pool has no lit jets');
  for(const [id,roles] of Object.entries(required))for(const role of roles)
    assert.ok(seen.get(id).has(role),id+' missing '+role+' in '+[...seen.get(id)]);
  if(tier==='full')assert.ok(seen.get('dance_ship_1933').has(7),'pendants under the Dance Ship canopy');
  const [science]=createHallOfScience(doc.fair_landmark,ground,null,tier);
  inspect(science,()=>doc.fair_landmark.id);
  assert.ok(seen.get(doc.fair_landmark.id).has(5));
  const {meshes}=furnishFair(rows,ground,null,tier,'1933');
  for(const lamp of meshes.filter(m=>m.name.startsWith('context:fair:furnishing:'))){
    const kind=lamp.name.split(':').pop();
    applyFairFinish(lamp.geometry,lamp.material,kind);
    inspect(lamp,()=>kind);
    assert.equal(seen.get(kind).has(7),kind!=='speaker');
    assert.ok(seen.get(kind).has(0),'metal must stay dark');
  }
  const pools=meshes.find(m=>m.name==='context:fair:lamplight');
  const search=fairSearchlights(sites,ground),spray=fairSpray(sites,ground,tier);
  assert.equal(pools.count,rows.filter(([kind])=>kind!=='speaker').length);
  const lamps=rows.filter(([kind,e,n,h])=>kind==='standard' && e>2320 && e<2499 &&
    n>-2290 && n<-2270 && h<2);
  assert.equal(lamps.length,24,'paired low lamps at the Adler basins');
  assert.equal(search.count,28+24,'five fans and the southern battery of 24');
  const battery=Array.from({length:24},(_,i)=>search.instanceMatrix.array.slice(16*(28+i)+12,16*(28+i)+15));
  assert.ok(battery.every(([x,,z])=>Math.hypot(x-searchlightBattery.e,-z-searchlightBattery.n)<20),'battery in one row');
  assert.equal(Array.from({length:search.count},(_,i)=>search.instanceMatrix.array[16*i+13])
    .filter(y=>y===4+13.5).length,6,'rays below the dark Religion pinnacle');
  assert.equal(new Set(Array.from({length:spray.count},(_,i)=>spray.instanceMatrix.array[i*16+14])).size,7);
  for(const m of [search,pools,spray]){
    assert.ok(m.instanceMatrix.array.every(Number.isFinite));
    assert.equal(m.material.depthWrite,false);
    assert.equal(m.material.uniforms.uFairLight,fairLight);
    assert.equal(m.visible,m===spray);
    assert.doesNotThrow(()=>m.raycast());
  }
  relight(3.5);
  assert.equal(fairLight.value,windowGlowFor(gradeAt(3.5)),'the dusk ramp adds nothing while the sun is 3° up');
  relight(0);
  assert.ok(fairLight.value>0&&fairLight.value<1);
  assert.equal(fairLight.value,Math.max(windowGlowFor(gradeAt(0)),fairDusk(0)));
  assert.ok(fairDusk(0)>windowGlowFor(gradeAt(0)),'the fair lights before the windows');
  relight(-3);
  assert.ok(fairLight.value>.8,'lit by twenty minutes after sunset');
  assert.ok(search.visible&&pools.visible);
  relight(-18);
  assert.equal(fairLight.value,1);
  const held=fountainPhase.value;
  setMotionChoice('reduce');stepFountain(.05);
  assert.equal(fountainPhase.value,held);
  setMotionChoice('full');stepFountain(.05);
  assert.ok(fountainPhase.value>held);
  relight(60);
  assert.equal(fairLight.value,0);
  assert.ok(!search.visible&&!pools.visible);
  for(const m of new Set([...meshes,...pack.pieces.map(p=>p.piece),science,search,spray])){
    m.geometry.dispose();m.material.dispose();m.dispose?.();
  }
  relight(-18);
  assert.ok(!search.visible&&!pools.visible,'disposed effects are detached');
  console.log(tier,'1933 lighting: fixture assignments, daylight, twilight, night, motion and disposal passed');
}
