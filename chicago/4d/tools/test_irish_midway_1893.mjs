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
  midway_37:[[3824,-11100],[3824,-11086],[3825.8,-11082],[3825.7,-11053],[3837.6,-11053],[3837.6,-11063],[3836.3,-11065],[3836.3,-11070]],
  midway_34:[[4119,-11103],[4119.21,-11154],[4119.21,-11169],[4142,-11169],[4142,-11155],[4138,-11155],[4119.21,-11154]],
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
    for(const p of id==='midway_37'?[[3822.3,-11080.6],[3824.7,-11045]]:[[4119,-11143],[4132.4,-11161]]) {
      const [hit]=new THREE.Raycaster(en(p,50),down).intersectObject(piece);
      assert.ok(hit&&hit.point.y>11.5&&pick(hit.faceIndex).id===id,id+' roof at '+p);
    }
    const [e0,n0]=path[0];
    const rows=doc.fair_furnishings.filter(([kind,e,n])=>
      ['awning','lantern','bench','kiosk'].includes(kind)&&Math.abs(e-e0)<14&&Math.abs(n-n0)<36);
    const stalls=furnishFair(rows,terrain.walkHeight,null,detail,'1893');
    camera.position.copy(en(path[0],1.65));stalls.update(0,camera);
    const barriers=[...layer.footprints,...stalls.footprints];
    const w=createWalker({terrain,decks:layer.decks,camera});
    w.setContextFootprints(()=>barriers);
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
        : [[4119.06,-11139.51],[4119.11,-11143],[4119.14,-11149],[4119.21,-11154]]){
      const [floor]=new THREE.Raycaster(en(target,1.4),down,0,1.4).intersectObject(piece);
      assert.ok(floor&&floor.point.y>1.8&&floor.point.y<1.87,id+' paving '+target);
    }
    console.log(id,detail,count,'triangles',metres.toFixed(1),'m');
    g.dispose();piece.material.dispose();
  }
}
