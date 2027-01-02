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
const {laidLamps}=await import('../renderers/web/js/night-lamps-1933.js');
const {applyFairFinish}=await import('../renderers/web/js/fair-materials-1933.js');
const ground=()=>4;
const rows=doc.fair_furnishings.filter(([k])=>['standard','globe','speaker'].includes(k));
const required={
  electrical_court:[4,10,15], electrical_radio:[10], gate_23rd_1933:[2,9,10], north_entrance_booths:[2,9,10],
  time_fortune_1933:[3,4], firestone_1933:[8,13,14], sky_ride_1933:[12],
  federal_building:[1,2,9,10], bozo_1933:[7], lindy_loop_1933:[7], dance_ship_1933:[],
  midway_show_fronts:[1,4,7,11], carters_mystery_show:[4,7],
  oriental_village_1933:[2], flying_turns_entrance:[2], pabst_casino_1933:[2,9],
  general_motors:[4,9,10,11], havoline_thermometer:[6,10,11], hall_of_religion:[10],
};
const sites=doc.fair_districts.flatMap(d=>d.buildings).filter(b=>b.id in required);
const relight=el=>publishDaylight({grade:gradeAt(el),elevationDeg:el});
// T-4595: the shared grade, read before the fair hands in its own (nightSurfaces below).
const ELS=[-30,-18,-12,-9.7,-6,-3.2,-1,0,1,3,6.5,10,13.9,14,21,56,70,90];
const TOD=await import('../renderers/web/js/time-of-day.js');
const sharedGrade=el=>JSON.stringify([0,.5,1].map(share=>TOD.moonlitGrade(TOD.gradeAt(el),share)));
const shared=ELS.map(sharedGrade);
assert.equal(sites.length,Object.keys(required).length);
assert.equal(fairSearchlights([],ground),null);
assert.equal(fairSpray([],ground,'light'),null);

for(const tier of ['light','full']){
  relight(60);
  const pack=await createFairDistricts([{year:'1933',buildings:sites}],ground,null,tier,createFairFlags(null,tier));
  const seen=new Map(),court=new Set(),louvers=new Map();
  let thermometerTop=0,mercury=0;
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
    // T-4571: the grain's frame is the face's own, one value at all three
    // corners however the normals were smoothed, and a wall's is plumb.
    const frame=mesh.geometry.getAttribute('aFairFrame'),at=mesh.geometry.getAttribute('position');
    assert.equal(frame?.count,attr.count,mesh.name+' frame');
    for(let i=0;i<attr.count;i+=3){
      const id=idAt(i/3);
      const byte=attr.getX(i);
      assert.equal(byte,attr.getX(i+1));
      assert.equal(byte,attr.getX(i+2));
      for(const k of [1,2]){
        assert.equal(frame.getX(i),frame.getX(i+k),'one facing a face');
        assert.equal(frame.getY(i),frame.getY(i+k),'one tilt a face');
      }
      const e=[1,2].map(k=>[at.getX(i+k)-at.getX(i),at.getY(i+k)-at.getY(i),at.getZ(i+k)-at.getZ(i)]);
      const n=[e[0][1]*e[1][2]-e[0][2]*e[1][1],e[0][2]*e[1][0]-e[0][0]*e[1][2],e[0][0]*e[1][1]-e[0][1]*e[1][0]];
      const area=Math.hypot(...n);
      if(area>1e-4){
        const tilt=frame.getY(i)&127;
        if(Math.abs(n[1])<1e-5*area)assert.equal(tilt,63,'a wall keeps a plumb second axis');
        if(Math.abs(n[1])>.985*area)assert.ok(tilt===0||tilt===126,'a level face takes the plan');
        seen.frames=(seen.frames??0)+1;
        if(id==='pabst_casino_1933'&&(byte&15)===6)seen.casinoGlass=true;
      }
      assert.ok((byte&15)<16); // T-4451: sixteen finishes
      if(!seen.has(id))seen.set(id,new Set());
      seen.get(id).add(byte>>4);
      if(id==='havoline_thermometer'){
        // The three neon columns stop below the hoods. In the Guide,
        // p.103, the numerals are dark and only the upper slots shine.
        const y=[0,1,2].map(k=>at.getY(i+k)-4);
        const low=Math.min(...y),high=Math.max(...y);
        thermometerTop=Math.max(thermometerTop,high);
        if((byte>>4)===11){
          assert.ok(low>52 && high<57,'no glowing scale numerals');
          const level=low.toFixed(2);
          louvers.set(level,(louvers.get(level)??0)+1);
        }
        if((byte>>4)===6 && high>50 && low<7)mercury++;
      }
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
    // T-4571: no frame from the vertex normal; lit glass is this module's own
    // step, eased along the wall, never rolled per square of the plan.
    assert.ok(!/fairN\b/.test(shader.vertexShader)&&/aFairFrame/.test(shader.vertexShader),'grain frame from the face');
    assert.match(shader.vertexShader,/fairRole==9\. \? 25\./);
    assert.match(shader.fragmentShader,/abs\(vFairT\.w-25\.\)<\.5/);
    assert.match(shader.fragmentShader,/fairSheen\*fairMirror/,'the sky in the glass');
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
  assert.equal(louvers.size,4,'four banks of light above the thermometer scales');
  for(const n of louvers.values())assert.equal(n,6,'one slot in each of three faces');
  assert.equal(mercury,6,'three tall neon columns');
  assert.ok(Math.abs(thermometerTop-200*.3048)<.001,'the crown is included in the Guide height');
  assert.equal(pylons.length,3);
  for(const tower of pylons)assert.deepEqual(tower.faces,new Set(['gold','white']));
  assert.deepEqual(court,new Set(['stairs','water','jets','canopy']));
  assert.ok(!seen.get('electrical_radio').has(15),'radio pool has no lit jets');
  for(const [id,roles] of Object.entries(required))for(const role of roles)
    assert.ok(seen.get(id).has(role),id+' missing '+role+' in '+[...seen.get(id)]);
  if(tier==='full')assert.ok(seen.get('dance_ship_1933').has(7),'pendants under the Dance Ship canopy');
  assert.ok(seen.frames>1000&&seen.casinoGlass,'faces framed, and the Casino windows are glass by day');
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
  // T-4638: the lamps that the places lay down themselves (here the Sky Ride's canopies) join the walk lamps' draw.
  const laid=laidLamps().length;
  // T-4661: the Oriental Village lays seven of its own.
  assert.equal(laid,8+7,'four lights under each Sky Ride canopy and seven in the Oriental Village');
  assert.equal(pools.count,rows.filter(([kind])=>kind!=='speaker').length+laid);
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

// T-4571. A rounded wall: smoothed normals differ at a facet's corners, the
// frame does not, and every facet of an upright drum keeps a plumb axis.
{
  const {BufferGeometry,Float32BufferAttribute,MeshStandardMaterial}=await import('three');
  const {smoothRuns}=await import('../renderers/web/js/smooth-normals.js');
  const xyz=[],sides=24,r=9,cx=2380,cz=3634;
  for(let i=0;i<sides;i++){
    const a=i/sides*Math.PI,b=(i+1)/sides*Math.PI;
    const p=[cx+r*Math.cos(a),cz+r*Math.sin(a)],q=[cx+r*Math.cos(b),cz+r*Math.sin(b)];
    xyz.push(p[0],4,p[1],p[0],12,p[1],q[0],4,q[1], q[0],4,q[1],p[0],12,p[1],q[0],12,q[1]);
  }
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new Float32BufferAttribute(new Float32Array(xyz.length).fill(.8),3));
  g.computeVertexNormals();
  smoothRuns(g,[[0,xyz.length/3,32]]);
  const normal=g.getAttribute('normal');
  assert.ok(Math.hypot(normal.getX(0)-normal.getX(2),normal.getZ(0)-normal.getZ(2))>.01,'the test wall is smoothed');
  const m=new MeshStandardMaterial();
  applyFairFinish(g,m,'pabst_casino_1933');
  const frame=g.getAttribute('aFairFrame'),facings=new Set();
  for(let i=0;i<frame.count;i+=6){
    for(let k=1;k<6;k++){assert.equal(frame.getX(i+k),frame.getX(i));assert.equal(frame.getY(i+k),63);}
    facings.add(frame.getX(i));
  }
  assert.equal(facings.size,sides,'each facet its own facing');
  g.dispose();m.dispose();
}
// T-4571. Ground: cement shows tooled joints (on Light too) and asphalt short
// hairlines; the wandering contour line is gone. The track bed is seeded
// stone, a different roll in every row, at half the size on Light.
{
  const {MeshStandardMaterial}=await import('three');
  const {applySurface1933,CONCRETE}=await import('../renderers/web/js/ground-materials-1933.js');
  for(const light of [false,true]){
    const m=applySurface1933(new MeshStandardMaterial(),{layer:CONCRETE,light,wear:true});
    const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>'};
    m.onBeforeCompile(shader);
    assert.ok(!/s33C - \.75/.test(shader.fragmentShader),'no contour cracks');
    const joints=shader.fragmentShader.indexOf('s33Flag'),hair=shader.fragmentShader.indexOf('s33Gap');
    assert.ok(joints>0&&hair>joints);
    const guard=shader.fragmentShader.lastIndexOf('#ifndef S33_LIGHT',hair);
    assert.ok(guard>joints,'joints on every tier, hairlines off on Light');
    m.dispose();
  }
  const {railYards}=await import('../renderers/web/js/rail-yards-1933.js');
  for(const tier of ['light','full']){
    const ties=railYards(doc.rail_yards,ground,null,tier).find(p=>p.name.endsWith(':ties'));
    const {data,width,height}=ties.material.map.image;
    assert.deepEqual([width,height],tier==='light'?[256,128]:[512,256]);
    // Ballast columns clear of the ties: no row repeats another, and no
    // short period runs along a row (the old bed's lattice had both).
    const span=Math.floor(width*.18),row=y=>Array.from({length:span},(_,x)=>data[4*(y*width+x)+1]);
    const differ=(a,b)=>a.reduce((s,v,i)=>s+Math.abs(v-b[i]),0)/a.length;
    const first=row(3);
    for(let y=4;y<height;y++)assert.ok(differ(first,row(y))>6,'ballast row '+y+' repeats row 3');
    for(let lag=2;lag<span-16;lag++)assert.ok(differ(first.slice(lag),first)>5,'ballast repeats every '+lag+' px');
  }
  console.log('1933 surfaces: face frames, lit glass, cement joints and seeded ballast passed');
}
// T-4595. The fair's own evening and night, and the gate that keeps it to 1933.
{
  const {fairLook,fairGrade,fairClockAheadMin,FAIR_HAZE,DAY_DEG}=await import('../renderers/web/js/fair-air-1933.js');
  const {setYearLight,setYearClock,clockAheadHours,gradeAt:g,moonlitGrade}=TOD;
  // nightSurfaces (called above, as context.js calls it for 1933 alone) handed the look in.
  const fair=ELS.map(sharedGrade);
  for(const [i,el] of ELS.entries()){
    if(el>=DAY_DEG)assert.equal(JSON.stringify(JSON.parse(fair[i]).map(({moonKey,moonSky,...day})=>day)),
      JSON.stringify(JSON.parse(shared[i]).map(({moonKey,moonSky,...day})=>day)),'the day is the shared day at '+el);
  }
  // With no look, which is every other year, every number is the shared one again.
  setYearLight(null);
  assert.deepEqual(ELS.map(sharedGrade),shared,'no look: the shared grade to the bit');
  const base=el=>{setYearLight(null);const m=moonlitGrade(g(el),.52);setYearLight(fairLook);return m;};
  const day=g(40);
  assert.equal(fairGrade(day,40),day,'from 14° up the very same object');
  setYearLight(fairLook);
  const at=el=>moonlitGrade(g(el),.52);
  // The golden hour: a weaker, warmer sun than the shared grade's noon-strength one.
  assert.ok(at(6.5).sunK<base(6.5).sunK*.8&&at(6.5).sunK>base(6.5).sunK*.6&&at(6.5).warm>.85,'19:45 on the fair clock is a low gold sun');
  // The golden hour keeps the sky's whole fill (it is still a lit afternoon); the ground
  // falls dark through the half hour either side of sunset.
  assert.ok(Math.abs(at(6.5).envBoost-base(6.5).envBoost)<1e-9,'the golden hour keeps the sky fill');
  assert.ok(at(0).envBoost*at(0).adapt<base(0).envBoost*base(0).adapt*.8,'and at sunset a dimmer sky fill');
  // The lamps' schedule is the shared one until they are all lit.
  for(const el of [10,6.5,3,0,-3,-5.5]){
    setYearLight(null);const want=windowGlowFor(g(el));setYearLight(fairLook);
    assert.equal(windowGlowFor(g(el)),want,'the lamp schedule at '+el);
  }
  // Dusk and night: the sky's fill and the Moon's key fall to a faint fill; the exposure
  // (and so every lamp, lit window and floodlit front) is the shared night's.
  assert.equal(at(-12).adapt,base(-12).adapt);
  assert.ok(at(-3.2).envBoost<base(-3.2).envBoost*.35,'dusk is dim');
  // T-4639: the fair's shares are of the walkable night its look is handed (time-of-day.js
  // moonlitGrade), which the other years no longer draw; so the key is held to that, as it
  // was, and to the darker night the other years draw now.
  const walk=el=>{setYearLight({moonlit:m=>m});const m=moonlitGrade(g(el),.52);setYearLight(fairLook);return m;};
  assert.ok(at(-12).moonKey<walk(-12).moonKey*.2&&at(-12).moonKey>0,'the Moon is a faint key');
  assert.ok(at(-12).moonKey<base(-12).moonKey*.5,'and fainter than the night the other years draw');
  assert.ok(at(-12).fillK<base(-12).fillK*.35&&at(-12).moonSky<walk(-12).moonSky*.6&&at(-12).moonSky<base(-12).moonSky,'unlit ground and the sky fall dark');
  for(const el of ELS.filter(e=>e<DAY_DEG)){
    const m=at(el),b=base(el);
    for(const k of ['sunK','fillK','envBoost','moonKey','moonSky'])assert.ok(m[k]<=b[k]+1e-12&&m[k]>=0,k+' never above the shared grade at '+el);
    for(const k of ['nightK','adapt','glow','night','dusk','skyFloor','lowSunSky'])assert.equal(m[k],b[k],k+' is the shared one at '+el);
  }
  for(let el=-20;el<16;el+=.25){
    const a=at(el),b=at(el+.25);
    assert.ok(Math.abs(a.sunK-b.sunK)<.06&&Math.abs(a.envBoost-b.envBoost)<.45,'no step in the grade near '+el);
  }
  // The clock: nothing sets one here (world.js does, for 1933 alone), so it is 0.
  assert.equal(clockAheadHours('1933-07-01'),0);
  setYearClock(fairClockAheadMin);
  assert.ok(Math.abs(clockAheadHours('1933-07-01')*60-50.55)<1e-9,'daylight time on 1 July');
  assert.ok(Math.abs(clockAheadHours('1933-11-12')*60+9.45)<1e-9&&Math.abs(clockAheadHours('1933-04-29')*60+9.45)<1e-9,'standard time out of season');
  assert.equal(clockAheadHours('1933-04-30')*60,50.55);assert.equal(clockAheadHours('1933-09-24')*60,-9.45);
  // Sunset on 1 July at about 20:29 by that clock: the sun 6-7° up at 19:45, under by 20:45.
  const E=await import('../renderers/web/js/sky-ephemeris.js');
  const lat=41.886721,lon=-87.637951;
  const sunAt=hhmm=>{const jd=E.julianDay('1933-07-01',hhmm,lon)-clockAheadHours('1933-07-01')/24,s=E.sunEcliptic(jd),
    q=E.eclipticToEquatorial(s.lonDeg,0,E.obliquityDeg(jd));return E.horizontal(E.gmstDeg(jd)+lon-q.raDeg,q.decDeg,lat).elevationDeg;};
  assert.ok(sunAt('19:45')>5.5&&sunAt('19:45')<7.5,'19:45 is the golden hour');
  assert.ok(Math.abs(sunAt('20:29')+.83)<.5,'sunset at about 20:29 daylight time');
  assert.ok(sunAt('20:45')<-2&&sunAt('20:45')>-5&&sunAt('21:30')<-9,'20:45 is dusk and 21:30 night');
  setYearClock(null);
  assert.equal(clockAheadHours('1933-07-01'),0);
  // The air stays inside the 1933 ground's apron (tools/check_haze_reach.mjs gates it too).
  const hf=JSON.parse(await readFile(new URL('../data/terrain/epochs/e1933_burnham_park/heightfield.json',import.meta.url)).catch(()=>'null'));
  if(hf?.skirt?.margin_m)assert.ok(Math.sqrt(Math.log(255))/FAIR_HAZE.density<hf.skirt.margin_m,'the haze is total inside the apron');
  assert.ok(FAIR_HAZE.density<.00089&&FAIR_HAZE.altitudeGain>=0);
  console.log('1933 evening and night: day untouched, shared grade restored with no look, gold hour, dark night, fair clock passed');
}
