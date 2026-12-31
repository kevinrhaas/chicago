#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`
export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import('three');
const {WALK}=await import('../renderers/web/js/travel-settings.js');
const data=f=>JSON.parse(readFileSync(new URL('../data/'+f+'.json',import.meta.url)));
const scene=data('scenes/1933'),field=await loadHeightfield(scene.terrain_epoch);
const doc=data('context/1933');
const {addChairService,CREW}=await import('../renderers/web/js/roller-chairs-1933.js');
const {pavingData}=await import('../renderers/web/js/paving-data.js');

// Check the finished paving triangles including turns, rather than just
// testing the traced centerline or the two boarding points.
const paving=[];
for(const walk of doc.fair_walks) {
  if(walk.finish==='edging')continue;
  const {coords,indices}=pavingData(walk);
  const pts=Array.from({length:coords.length/2},(_,i)=>new THREE.Vector3(coords[2*i]/100,coords[2*i+1]/100,0));
  for(let i=0;i<indices.length;i+=3) {
    const t=new THREE.Triangle(pts[indices[i]],pts[indices[i+1]],pts[indices[i+2]]);
    const box=new THREE.Box3().setFromPoints([t.a,t.b,t.c]);
    if(box.min.y>-2738||box.max.y< -2794||box.min.x>2500||box.max.x<2394)continue;
    paving.push({t,box});
  }
}
// Under the flags the drive itself supplies the center 12 m of paving.
const drive=doc.batches.find(b=>b.id==='leif_eriksen');
const flags=drive.rows.filter(r=>r[4]==='leif_eriksen_north').map(([a,b,c,d])=>
  new THREE.Line3(new THREE.Vector3(a,b,0),new THREE.Vector3(c,d,0)));
function paved(e,n){
  const p=new THREE.Vector3(e,n,0);
  const onDrive=flags.some(l=>l.closestPointToPoint(p,true,new THREE.Vector3()).distanceTo(p)<drive.width_m/2);
  assert.ok(onDrive||paving.some(({box,t})=>box.containsPoint(p)&&t.containsPoint(p)), 'off path '+[e,n]);
  assert.ok(field.sample(e,n)>field.meta.water_surface_m);
}
for(const tier of ['full','light']){
  const result={pieces:[]};
  const records=addChairService(result,field.sample,null,tier);
  assert.equal(records.length,2);
  // T-4712. The waiting chairs stay separate from the occupied tours
  // and the boardable hires. Check the wheels against the drive itself.
  const rank=result.pieces.find(p=>p.piece.name==='daggett_chair_rank_1933');
  assert.ok(rank && !rank.piece.fairService);
  assert.match(rank.pick().note,/75 cents a day/);
  assert.match(rank.pick().note,/operator or pickup point/);
  assert.equal(result.footprints.length,3);
  for(const fp of result.footprints) {
    for(const [e,n] of fp.pts)paved(e,n);
    const [[e0,n0],[e1],[,n1]]=fp.pts;
    const g=rank.piece.geometry.attributes.position;
    let top=-Infinity,low=Infinity;
    for(let i=0;i<g.count;i++) {
      if(g.getX(i)<e0||g.getX(i)>e1||-g.getZ(i)<n0||-g.getZ(i)>n1)continue;
      low=Math.min(low,g.getY(i));
      top=Math.max(top,g.getY(i));
    }
    assert.ok(Math.abs(field.sample(e0,n0)+drive.lift_m-low)<.004,'tyres on paving');
    assert.ok(top<=fp.top+.002 && top-low>1.5,'shade within footprint height');
  }
  // T-4597: the chairs in use. Each tours with a seated rider in the seat and
  // a student one push-bar's length behind, and both move with it.
  {
    const tour=result.pieces.map(p=>p.piece).find(p=>p.name==='daggett_chair_tours_1933');
    assert.ok(tour?.isInstancedMesh,'chairs on tour');
    const service=tour.fairService, chairs=service.chairs;
    assert.ok(chairs.length>=8,'chairs on tour '+chairs.length);
    assert.equal(result.chairHires.filter(h=>h.tour).length,chairs.length);
    assert.equal(result.pieces.filter(p=>p.piece===tour)[0].pick().confidence,'reconstructed');
    for(const attr of Object.values(tour.geometry.attributes))assert.ok(attr.array.every(Number.isFinite));
    const was=chairs.map(c=>[c.e,c.n]);
    for(let k=0;k<240;k++){
      service.update(.5);
      for(const c of chairs){
        // (tools/test_fair_strollers_1933.mjs holds each tour to the rendered paving)
        assert.ok(field.sample(c.e,c.n)>field.meta.water_surface_m,c.site+' on dry ground');
        const back=Math.hypot(c.crew.e-c.e,c.crew.n-c.n);
        assert.ok(Math.abs(back-Math.abs(CREW.chair.at))<.02,c.site+' student '+back.toFixed(2)+' m from the chair');
        assert.ok(c.crew.step>=0&&c.crew.step<CREW.steps);
        const seat=new THREE.Vector3().setFromMatrixPosition(c.rider.m), body=new THREE.Vector3().setFromMatrixPosition(c.m);
        assert.ok(Math.hypot(seat.x-body.x,seat.z-body.z)<.2&&seat.y-body.y>.4&&seat.y-body.y<.7,c.site+' rider in the seat');
      }
    }
    assert.ok(chairs.every((c,i)=>Math.hypot(c.e-was[i][0],c.n-was[i][1])>1||c.length<130),'chairs move');
    const at={e:chairs[0].e,n:chairs[0].n};
    assert.ok(service.riders(at,30).length>=1&&service.riders(at,30).length<chairs.length,'only riders in reach');
    service.update(.5);
    assert.ok(tour.count>=1&&tour.count<chairs.length,'only chairs in reach are drawn: '+tour.count);
    assert.equal(result.chairHires.filter(h=>h.tour&&h.attendant(at,30)).length,service.riders(at,30).length);
    console.log(tier,chairs.length,'chairs on tour for two minutes, each with its rider and student;',tour.geometry.index.count/3,'triangles each');
  }
  for(const record of records){
    const meshes=result.pieces.filter(p=>p.pick()===record).map(p=>p.piece);
    const [body,...wheels]=meshes,service=body.fairService,[car]=service.cars();
    assert.equal(wheels.length,car.word==='rickshaw'?2:4);
    assert.equal(car.seated,true);
    assert.match(record.note,/\$1\.40/);
    if(car.word==='rickshaw'){
      // Arched and raised toward the leading bow. The moving sightline
      // probe below also checks the passenger can see out under it.
      body.updateMatrixWorld();
      const roof=(x,z)=>{
        const ray=new THREE.Raycaster(body.localToWorld(new THREE.Vector3(x,1.28,z)),new THREE.Vector3(0,1,0));
        const hit=ray.intersectObject(body)[0];
        assert.ok(hit,'canopy overhead');
        return hit.point.y-body.position.y;
      };
      const crown=roof(0,-.49);
      assert.ok(crown>1.75 && crown<=car.height);
      assert.ok(crown-roof(0,.31)>.11 && crown-roof(.44,-.49)>.08);
    }else{
      assert.match(record.note,/\$1 per hour/);
      const stop=service.stops[0];
      for(const {pts} of result.footprints)
        for(const [e,n] of pts)assert.ok(e<stop.e-.8 && Math.hypot(e-stop.e,n-stop.n)>1.6,'north halt clear');
    }
    for(const mesh of meshes)
      for(const [key,attr] of Object.entries(mesh.geometry.attributes))
        assert.ok(attr.array.every(Number.isFinite),mesh.name+' '+key);
    const [a,b]=service.stops;
    for(const p of [a,b])paved(p.e,p.n);
    assert.ok(Math.hypot(a.e-b.e,a.n-b.n)>90);
    service.update(200);
    assert.equal(car.stop,a);
    service.waitFor(b.id);
    assert.equal(car.stop,b);
    service.hold(car.id,true);
    service.riding(car.id,true);
    service.update(60);
    assert.equal(car.stop,b);
    service.hold(car.id,false);
    for(const end of [a,b]) {
      let moved=false;
      const far=new THREE.Raycaster();
      for(let i=0;i<1100&&car.stop!==end;i++){
        const {e,n,heading}=car;
        const spin=wheels.map(w=>w.rotation.x);
        service.update(.25);
        assert.ok(Math.hypot(e-car.e,n-car.n)<.28,'position jumped');
        const turn=(car.heading-heading+540)%360-180;
        assert.ok(Math.abs(turn)<10,'yaw jumped');
        if(!car.stop){
          assert.ok(car.speed>0);
          assert.equal(car.nextStop,end);
          for(const [j,wheel] of wheels.entries()){
            assert.notEqual(wheel.rotation.x,spin[j]);
            const r=car.word==='rickshaw'?.464:j%2?.105:.195;
            assert.ok(Math.abs(wheel.position.y-car.y-r)<.001);
          }
          moved=true;
        }
        assert.ok(body.position.distanceTo(new THREE.Vector3(car.e,car.y,-car.n))<.001);
        if(i%3===0){
          for(const mesh of meshes){
            paved(mesh.position.x,-mesh.position.z);
            mesh.updateMatrixWorld();
          }
          if(i%33!==0)continue;
          far.set(new THREE.Vector3(car.e,car.y+.75*WALK.eyeHeight,-car.n),
            new THREE.Vector3(0,0,-1).applyQuaternion(body.quaternion));
          assert.equal(far.intersectObjects(meshes).length,0,'seat view blocked');
        }
      }
      assert.ok(moved);
      assert.equal(car.stop,end);
      assert.equal(car.speed,0);
      assert.ok(Math.hypot(car.e-end.e,car.n-end.n)<2);
    }
    service.riding(car.id,false);
    service.update(50);
    assert.equal(car.stop,b);
    console.log(tier,car.word,'returns to',car.stop.id,'on dry pavement');
    // T-4430: the student at the handle (the runner in the shafts), on dry paving, standing while
    // the hire stands; beside it, hands free, while the visitor pushes or pulls
    {
      const crewAt=(it)=>[it.m.elements[12],-it.m.elements[14]];
      const k=car.word==='rickshaw'?CREW.rickshaw.at:CREW.chair.at, fe=Math.sin(car.heading*Math.PI/180), fn=Math.cos(car.heading*Math.PI/180);
      let it=service.attendant();
      assert.ok(it&&it.bar&&it.step===-1&&it.kind===(car.word==='rickshaw'?'rickshaw':'chair'),'attendant standing at the handle');
      let [ce,cn]=crewAt(it);
      const body0=[body.position.x,-body.position.z];
      assert.ok(Math.hypot(ce-(body0[0]+fe*k),cn-(body0[1]+fn*k))<.05,`attendant at his place: ${[ce,cn]}`);
      paved(ce,cn);
      assert.ok(service.driver.take(car.id));
      for(let i=0;i<40;i++)service.driver.drive(car.id,{throttle:1,steer:0},.1);
      it=service.attendant();
      assert.ok(it&&!it.bar&&it.step>=0,'walking beside, hands free, while the visitor pushes');
      [ce,cn]=crewAt(it);
      const side=Math.hypot(ce-body.position.x,cn+body.position.z);
      assert.ok(side>.6&&side<1.2,`beside the chair: ${side.toFixed(2)} m`);
      service.driver.give(car.id);
      // Mid-route release hands the hire back to its attendant, who
      // completes the outing and then waits instead of setting out empty.
      service.riding(car.id,false);
      assert.ok(service.attendant().bar);
      service.update(200);
      assert.equal(car.stop,a);
      service.update(200);
      assert.equal(car.stop,a);
      assert.equal(car.speed,0);
      assert.equal(service.attendant(null,0)===null || service.attendant({e:1e6,n:1e6},10)===null,true,'out of reach: none');
      console.log(tier,car.word,'has its',car.word==='rickshaw'?'runner':'student','walking beside',side.toFixed(2),'m while the visitor pushes');
    }
  }
}
