#!/usr/bin/env node
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/three.module.js',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}',shortCircuit:true};if(s.startsWith('three/addons/'))return {url:new URL('addons/'+s.slice(13),'${vendor}').href,shortCircuit:true};return next(s,c);
}`),import.meta.url);
const T=await import('three');
const {lagoonBoats}=await import('../renderers/web/js/lagoon-boats-1933.js');
const {createWalker}=await import('../renderers/web/js/walker.js');
const {setMotionChoice}=await import('../renderers/web/js/motion.js');
const field=await loadHeightfield('e1933_burnham_park'), water=field.meta.water_surface_m;
const isWater=(e,n)=>field.sample(e,n)<water-.1;
const terrain={surfaceHeight:field.sample,isWater,walkHeight:(e,n)=>isWater(e,n)?water+4:field.sample(e,n)};
for(const tier of ['full','light']){
  const flags=[];
  const {pieces,decks,rails,update}=lagoonBoats(field.sample,null,tier,{fly(...args){flags.push(args)}});
  assert.equal(flags.length,16);
  assert.equal(flags.find(f=>f[5])?.[5].sheet,1);
  const apron={id:'electrical_court:gate:0',kind:'landing',noFall:true,y:water+.76,
    pts:[[2302,-3142],[2306.4,-3142],[2306.4,-3113],[2302,-3113]]};
  const walker=createWalker({camera:new T.PerspectiveCamera(),terrain,decks:[apron,...decks]});
  walker.setContextFootprints(()=>rails);
  const landings=pieces.filter(p=>p.record.id.startsWith('lagoon_landing_'));
  assert.equal(landings.length,5);
  assert.equal(new Set(pieces.map(p=>p.mesh.material)).size,1);
  let triangles=0;
  for(const {mesh} of pieces){
    mesh.updateMatrixWorld();
    const {position,normal,aFairFinish}=mesh.geometry.attributes;
    assert.equal(position.count,aFairFinish.count);
    assert.ok(position.array.every(Number.isFinite));
    for(let i=0;i<normal.count;i+=3)
      assert.ok(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.99,'normal in '+mesh.name);
    triangles+=position.count/3;
  }
  const accessible=pieces.filter(p=>!p.record.id.startsWith('lagoon_launch_'));
  assert.equal(accessible.length,7);
  for(const {mesh,record} of accessible){
    const ship=record.id==='lagoon_byrd_1933';
    const x=ship?-2:0, start=ship?-27.2:record.id==='lagoon_gate'?-.04:-8, end=ship?3:13.4;

    const a=Math.PI-mesh.rotation.y, yaw_deg=a*180/Math.PI;
    const world=(x,z)=>mesh.localToWorld(new T.Vector3(x,0,z));
    const local=()=>mesh.worldToLocal(new T.Vector3(walker.state.e,walker.state.groundY,-walker.state.n));
    const eye=world(x,start-.75);
    if(ship){
      const p=world(x,start);
      assert.ok(Math.hypot(p.x-2088.41,p.z-3652.32)<.5,'Byrd pier approach gap');
      const stern=world(-23.25,0),bow=world(23.25,0);
      assert.ok(Math.hypot(stern.x-2102.503,stern.z-3621.082)<.02);
      assert.ok(Math.hypot(bow.x-2124.515,bow.z-3662.036)<.02);
    }
    for(const sprint of [true,false]){
      walker.teleport({local_e:eye.x,local_n:-eye.z,yaw_deg});
      for(const forward of [1,-1]){
        for(let i=0;i<195;i++){
          if(forward<0&&local().z<start-.4)break;
          walker.update(.05,{forward,strafe:0,sprint,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}});
        }
        const z=local().z;
        assert.ok(forward>0?z>end-.75&&z<end:z<start-.3,record.id+' blocked at '+z);
      }
    }
    for(let i=0;i<60;i++){
      const p=world(x,start+.05+i*(end-start-.4)/60), y=walker.surfaceAt(p.x,-p.z);
      const hit=new T.Raycaster(new T.Vector3(p.x,y+.12,p.z),new T.Vector3(0,-1,0),0,.2)
        .intersectObject(mesh)[0];
      assert.ok(hit&&Math.abs(y-hit.point.y)<.005,record.id+' height at '+i);
    }
  }
  const moving=pieces.filter(p=>p.record.id.startsWith('lagoon_launch_'));
  assert.equal(moving.length,2);
  assert.equal(moving[0].mesh.geometry,moving[1].mesh.geometry);
  const first=moving[0].mesh.position.clone();
  setMotionChoice('reduce');update(.1);assert.deepEqual(first,moving[0].mesh.position);
  setMotionChoice('full');
  for(let i=0;i<5000;i++){
    update(.1);
    for(const {mesh} of moving){
      for(const x of [-16,0,6])for(const side of [-1,0,1]){
        const p=mesh.localToWorld(new T.Vector3(x,0,side*(x===-16?5:1.4)));
        assert.ok(isWater(p.x,-p.z),mesh.name+' stranded');
        assert.ok(Math.abs(p.z-2932)>15,'Science Bridge');
      }
    }
  }
  assert.ok(first.distanceTo(moving[0].mesh.position)>1);
  for(const g of new Set(pieces.map(p=>p.mesh.geometry)))g.dispose();
  pieces[0].mesh.material.dispose();
  console.log(tier,triangles,'triangles, five shuttle stops, Water Gate, expedition ship, two excursion tracks passed');
}
