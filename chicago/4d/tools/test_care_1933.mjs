#!/usr/bin/env node
// South Side institutions and two dated factories in both detail tiers.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {register} from 'node:module';
const root=new URL('../',import.meta.url);
const vendor=new URL('renderers/web/vendor/three-0.185.1/',root).href;
register('data:text/javascript,'+encodeURIComponent(`
export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import('three');
const {loadHeightfield}=await import(new URL('tools/measure_anchors.mjs',root));
const {createFairDistricts}=await import(new URL('renderers/web/js/fair-districts.js',root));
const {createWalker}=await import(new URL('renderers/web/js/walker.js',root));
const sites=JSON.parse(fs.readFileSync(new URL('data/context/1933.json',root))).fair_districts.flatMap(d=>d.buildings);
const terrain=await loadHeightfield('e1933_burnham_park');
const records=['soldiers_home_1933','mercy_hospital_1933','calumet_factory_1933','cullerton_block_1933']
  .map(id=>sites.find(r=>r.id===id));
assert.deepEqual(records.map(r=>r.parts.length),[6,22,3,1]);
for(const tier of ['light','full']) {
  const indiana=['western_bank_note_1933','indiana_service_1933','indiana_lofts_1933','e18th_flats_1933']
    .map(id=>sites.find(r=>r.id===id));
  const buildings=records.concat(indiana);
  const {pieces,footprints,decks}=await createFairDistricts([{year:'1933',buildings}],terrain.sample,null,tier);
  // T-4623: Mercy's front steps are ground a visitor walks round, beside the wards' own outlines.
  const steps=footprints.filter(f=>f.id==='mercy_hospital_1933:porch');
  assert.equal(steps.length,1,'the porch on Calumet Avenue');
  assert.deepEqual(footprints.filter(f=>!steps.includes(f)).map(f=>f.pts),buildings.flatMap(r=>r.parts.map(p=>p.pts)));
  const meshes=pieces.map(p=>p.piece);
  function roofAt([x,n],record) {
    const ray=new THREE.Raycaster(new THREE.Vector3(x,200,-n),new THREE.Vector3(0,-1,0));
    const hit=ray.intersectObjects(meshes,false)[0];
    assert(hit,record.id);
    assert.equal(pieces.find(p=>p.piece===hit.object).pick(hit.faceIndex).id,record.id);
    return hit.point.y;
  }
  // Ranges A to D of the works, a motor garage, the corner and its
  // extension and the three narrow flats, from the consecutive plans.
  const heights=[[20.12,4.88,12.19,14.63],[15.85],[12.19,14.94],[11.58,11.58,11.58]];
  for (const [i,r] of indiana.entries()) {
    const y=Math.max(...r.parts.flatMap(p=>p.pts.map(([e,n])=>terrain.sample(e,n))));
    assert.deepEqual(r.parts.map(p=>p.height_m),heights[i]);
    for (const [j,part] of r.parts.entries()) {
      const mid=part.pts.reduce(([e,n],[x,z])=>[e+x/4,n+z/4],[0,0]);
      const roof=roofAt(mid,r)-y;
      assert(roof>=part.height_m-.01 && roof<=part.height_m+1.1,r.id+' roof '+j);
      if(!i&&j===1)assert(roof>5.7,'press room roof lights');
    }
  }
  for(const [i,r] of records.entries()) {
    const pts=r.parts[0].pts;
    const center=pts.reduce(([e,n],[x,y])=>[e+x/4,n+y/4],[0,0]);
    const ground=Math.max(...r.parts.flatMap(p=>p.pts.map(([x,y])=>terrain.sample(x,y))));
    assert(ground>terrain.meta.water_surface_m);
    assert(Math.abs(roofAt(center,r)-ground-[19.59,19.5,33.53,30.48][i])<.05,r.id);
    if(i<2) continue;
    const north=i===2 ? r.parts[1].pts : pts;
    const left=north[0], right=north.at(-1);
    const dx=right[0]-left[0], dn=right[1]-left[1], w=Math.hypot(dx,dn);
    const height=(x,v)=>roofAt([left[0]+(x*dx+v*dn)/w,left[1]+(x*dn-v*dx)/w],r)-ground;
    if(i===2) {
      assert(Math.abs(height(3,4)-6.1)<.01);
      for(const u of [.164,.295,.427,.549,.681,.799])
        assert(Math.abs(height(u*w,3.82)-6.69)<.02,'Calumet wire glass');
      assert(Math.abs(height(51,6)-33.53)<.01,'Calumet stair head');
      const dock=decks.find(d=>d.id===r.id+':dock');
      assert(dock && Math.abs(dock.y-ground-.025)<.001);
      // Both covered bays are open at grade. The visitor must stop at
      // their back wall, retreat into the alley and miss the central post.
      const walker=createWalker({camera:new THREE.PerspectiveCamera(),decks,
        spawn:{local_e:1474,local_n:-3569,yaw_deg:90},
        terrain:{surfaceHeight:terrain.sample,walkHeight:terrain.sample,isWater:()=>false}});
      walker.setContextFootprints(()=>footprints);
      const move={forward:1,strafe:0,sprint:true,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}};
      for(const n of [-3568.8,-3574.55,-3571.67]) {
        walker.teleport({local_e:1474,local_n:n,yaw_deg:90});
        for(let j=0;j<21;j++) walker.update(.05,move);
        if(n===-3571.67) assert(walker.state.e<1476,'dock pier');
        else {
          assert(walker.state.e>1482.7 && walker.state.e<1483,'shipping doors');
          assert.equal(walker.state.groundY,dock.y);
        }
        for(let j=0;j<18;j++) walker.update(.05,{...move,forward:-1});
        assert(walker.state.e<1475);
      }
    } else {
      for(const v of [16.1,20.95]) for(const x of [19.05,36.87])
        assert(Math.abs(height(x,v)-31.605)<.04,'Cullerton wire glass');
      assert(Math.abs(height(2,16)-34.14)<.01,'Cullerton lift head');
      assert(height(3.08,27.55)>47,'Cullerton gravity tank');
    }
  }
  // Adjacent factories share a tile, and must remain independently pickable.
  for(const {piece} of pieces) {
    const {position,normal,aFairFinish,aHosp}=piece.geometry.attributes;
    assert.equal((aFairFinish ?? aHosp).count,position.count);
    assert(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite));
    console.log(tier,piece.name,position.count/3,'triangles');
    piece.geometry.dispose();
    piece.material.dispose();
  }
}
