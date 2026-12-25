#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import assert from 'node:assert/strict';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import('three');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const {furnishFair}=await import('../renderers/web/js/fair-furnishings.js');
const {createWalker}=await import('../renderers/web/js/walker.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url),'utf8'));
const sites=doc.fair_districts.flatMap(d=>d.buildings);
// The actual heightfield is flat at 1.718 m on both sites.
const terrain={surfaceHeight:()=>1.718,walkHeight:()=>1.718,isWater:()=>false};
const camera=new THREE.PerspectiveCamera(65,1,.1,5000);
const move={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
const down=new THREE.Vector3(0,-1,0);
const en=([e,n],height)=>new THREE.Vector3(e,height+1.718,-n);
const routes={
  midway_37:[[3824,-11100],[3824,-11086],[3825.8,-11082],[3825.81,-11068.92],[3831.51,-11068.88],[3825.81,-11068.92],[3825.74,-11053.02],[3837.36,-11052.94],[3837.4,-11063.24]],
  midway_34:[[4141.1,-11103],[4141.23,-11159.79],[4141.27,-11168.79],[4118,-11168.95],[4117.94,-11154.95]],
};
for(const [id,path] of Object.entries(routes)) {
  const b=sites.find(s=>s.id===id);
  let count=Infinity;
  for(const detail of ['full','light']){
    const layer=await createFairDistricts([{year:'1893',buildings:[b]}],terrain.walkHeight,null,detail);
    assert.deepEqual(layer.footprints.map(f=>f.pts),b.parts.map(p=>p.pts));
    assert.ok(layer.footprints.every(f=>f.walls?.length>4));
    const [{piece,pick}]=layer.pieces;
    const g=piece.geometry;
    const {position,normal,color,uv,aFairCloth}=g.attributes;
    assert.ok(aFairCloth?.array.some(v=>v!==0));
    assert.ok(position.count/3<count);count=position.count/3;
    for(const a of [position,normal,color,uv])assert.ok(a.array.every(Number.isFinite),id);
    for(let i=0;i<normal.count;i+=3)
      assert.ok(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.98,id+' degenerate '+i/3);
    for(const p of id==='midway_37'?[[3822.3,-11080.6],[3824.7,-11045]]:[[4141.05,-11148.79],[4127.87,-11161.68]]) {
      const [hit]=new THREE.Raycaster(en(p,50),down).intersectObject(piece);
      assert.ok(hit&&hit.point.y>11.5&&pick(hit.faceIndex).id===id,id+' roof at '+p);
    }
    if(id==='midway_34'){
      // T-4576: each Cashel turret carries its own crown. The merlons' tops
      // ring a turret cap; one turret's used to stand 1.19 m west, in the air.
      const caps=[],teeth=[];
      for(let i=0;i<position.count;i++){
        const h=position.getY(i)-1.718,n=-position.getZ(i);
        if(n<-11150)continue;
        if(Math.abs(h-15.53)<.005)caps.push([position.getX(i),n]);
        else if(Math.abs(h-15.21)<.005)teeth.push([position.getX(i),n]);
      }
      assert.ok(caps.length&&teeth.length>=64,'Cashel turret crowns '+[caps.length,teeth.length]);
      for(const [e,n] of teeth)
        assert.ok(caps.some(c=>Math.hypot(c[0]-e,c[1]-n)<1.3),'merlon off its turret at '+[e,n]);
    }
    const [e0,n0]=path[0];
    const rows=doc.fair_furnishings.filter(([kind,e,n])=>
      ['awning','lantern','bench','kiosk'].includes(kind)&&Math.abs(e-e0)<14&&Math.abs(n-n0)<36);
    const stalls=furnishFair(rows,terrain.walkHeight,null,detail,'1893');
    camera.position.copy(en(path[0],1.65));stalls.update(0,camera);
    const barriers=[...layer.footprints,...stalls.footprints];
    const w=createWalker({terrain,decks:layer.decks,camera});
    w.setContextFootprints(()=>barriers);
    // Probe from the Midway. The Donegal shelters have a roof, an open
    // serving space above a solid counter and a matching walking barrier.
    if(id==='midway_37'){
      // Plate 94. Freestanding nameboard with daylight below the field
      // and between two posts, wholly inside the restaurant lawn.
      const boardHit=(e,y)=>new THREE.Raycaster(en([e,-11074],y),new THREE.Vector3(0,0,-1),0,1.45)
        .intersectObject(piece)[0];
      for(const east of [3837.694,3840.254])
        assert.ok(boardHit(east,.14),'Donegal board post '+east);
      const panel=boardHit(3838.974,.74);
      assert.ok(panel&&panel.distance>1.31&&panel.distance<1.36,'Donegal board face');
      assert.ok(!boardHit(3838.974,.32)&&!boardHit(3838.974,1.28),'clear above and below board');
      w.teleport({local_e:3838.974,local_n:-11074,yaw_deg:0});
      for(let j=0;j<32;j++)w.update(.04,move);
      assert.ok(w.state.n>-11073.2&&w.state.n<-11072.75,'blocked by panel between posts '+w.state.n);
      // Plate 95. A rail above and below the field, directly beneath
      // the second window. The former location between windows is clear.
      const notice=(e,y)=>new THREE.Raycaster(en([e,-11072.3],y),new THREE.Vector3(0,0,-1))
        .intersectObject(piece)[0].distance;
      const field=notice(3837.42,1.15);
      assert.ok(field>1.46&&field<1.48,'Irish Village notice');
      for(const y of [.818,1.48])assert.ok(notice(3837.42,y)<field-.006,'projecting notice rail');
      assert.ok(notice(3835.8,1.15)>field+.02,'single notice beneath window');
      // The Donegal garden has two raised borders flanking an open lawn.
      // Check their profiles from the walk, independently of leaf count.
      const surface=(e,n)=>{
        const [hit]=new THREE.Raycaster(en([e,n],1.4),down,0,1.4).intersectObject(piece);
        assert.ok(hit && pick(hit.faceIndex).id===id,'garden surface '+[e,n]);
        return hit.point.y-1.718;
      };
      for(const east of [3829.5,3834]){
        let plants=0, highest=0;
        for(let i=0;i<40;i++){
          const north=-11066+i*.25;
          const height=surface(east,north);
          if(height>.3)plants++;
          highest=Math.max(highest,height);
          assert.ok(height<1,'low garden border');
          assert.ok(Math.abs(surface(3831.7,north)-.2)<.01,'lawn between borders');
        }
        assert.ok(plants>=20 && highest>.7,'continuous planting at '+east+' in '+detail);
      }
      for(const e of [3823.52,3828.14]){
        const cast=(y,dir=down)=>new THREE.Raycaster(en([e,-11082.32],y),dir)
          .intersectObject(piece)[0];
        const roof=cast(3.5),counter=cast(1.65);
        assert.equal(pick(roof.faceIndex).id,id);
        assert.ok(roof.point.y-1.718>2.8&&roof.point.y-1.718<3.1);
        assert.ok(Math.abs(counter.point.y-1.718-1.09)<.01);
        const opening=cast(1.65,new THREE.Vector3(0,0,-1));
        assert.ok(opening.distance>.3&&opening.distance<.46,'recess behind counter '+e);
        w.teleport({local_e:e,local_n:-11085,yaw_deg:0});
        for(let j=0;j<32;j++)w.update(.04,move);
        assert.ok(w.state.n>-11084&&w.state.n<-11082.8,'blocked at booth '+e);
      }
    }else{
      // The broad hood projects beyond the field both at its spring
      // and above the pointed head of the opening.
      const south=new THREE.Vector3(0,0,1);
      const depth=(e,y)=>new THREE.Raycaster(en([e,-11144.77],y),south)
        .intersectObject(piece)[0].distance;
      for(const [hood,field] of [
        [depth(4145.5,3),depth(4145.13,3)],
        [depth(4141.13,9.54),depth(4141.13,9.22)]
      ])assert.ok(hood>1.2&&hood<1.37&&field-hood>.15,'raised Cashel hood');
    }
    w.teleport({local_e:path[0][0],local_n:path[0][1]});
    let metres=0;
    for(const [e,n] of [...path.slice(1),...path.slice(0,-1).reverse()]){
      const s=w.state, dist=()=>Math.hypot(e-s.e,n-s.n);
      for(const y of [.59,1.65,2.04]){
        const from=en([s.e,s.n],y),dir=en([e,n],y).sub(from);
        const ray=new THREE.Raycaster(from,dir.normalize(),0,dist());
        assert.equal(ray.intersectObjects([piece,...stalls.meshes],false).length,0,id+' clearance to '+[e,n,y]);
      }
      w.teleport({yaw_deg:Math.atan2(e-s.e,n-s.n)*180/Math.PI});
      while(dist()>.14){
        const before=dist();w.update(.04,move);const step=before-dist();
        assert.ok(step>.01,id+' blocked at '+[s.e,s.n]);metres+=step;
      }
    }
    // The district paving meets the exterior court across the 45 cm
    // setback left by the walk compiler. Probe the gate and the court.
    for(const target of id==='midway_37'
        ? [[3825.82,-11083.54],[3825.77,-11078],[3825.71,-11073.31],[3825.64,-11061]]
        : [[4141.17,-11145.49],[4141.18,-11148.79],[4141.2,-11153.79],[4141.23,-11159.79]]){
      const [floor]=new THREE.Raycaster(en(target,1.4),down,0,1.4).intersectObject(piece);
      assert.ok(floor&&floor.point.y>1.8&&floor.point.y<1.87,id+' paving '+target);
    }
    console.log(id,detail,count,'triangles',metres.toFixed(1),'m');
    g.dispose();piece.material.dispose();
  }
}
