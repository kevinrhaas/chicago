#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import assert from 'node:assert/strict';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE=await import('three');
const { createWalker } = await import('../renderers/web/js/walker.js');
const { createFairDistricts } = await import('../renderers/web/js/fair-districts.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url)));
const sites=doc.fair_districts.flatMap(d=>d.buildings);
const camera={position:{copy(){}},quaternion:{setFromEuler(){}}};
const drive={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
const terrain={surfaceHeight:()=>0,walkHeight:()=>0,isWater:()=>false};
for(const id of ['midway_25','midway_42']) {
  const site=sites.find(s=>s.id===id),japan=id==='midway_25';
  const pts=site.parts[0].pts;
  const [a,b,d]=[0,1,3].map(i=>pts[(i+(japan?1:0))%4]);
  const w=Math.hypot(b[0]-a[0],b[1]-a[1]),depth=Math.hypot(d[0]-a[0],d[1]-a[1]);
  const at=(x,z)=>[0,1].map(i=>a[i]+(b[i]-a[i])*(.5+x/w)+(d[i]-a[i])*z/depth);
  const yaw=Math.atan2(d[0]-a[0],d[1]-a[1])*180/Math.PI;
  let full;
  for(const detail of ['full','light']) {
    const layer=await createFairDistricts([{year:'1893',buildings:[site]}],()=>0,null,detail);
    assert.deepEqual(layer.footprints.map(f=>f.pts),[pts]);
    assert.equal(layer.pieces.length,1);
    const [{piece,pick}]=layer.pieces,g=piece.geometry;
    const {position,normal,aFairCloth}=g.attributes;
    if(full)assert.ok(position.count<full);
    full=position.count;
    for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite));
    assert.ok(aFairCloth.array.some(v=>v!==0));
    for(let i=0;i<position.count;i+=3) {
      assert.ok(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.98,id+' degenerate face '+i/3);
    }
    if(japan) {
      // T-4576: the display vessels are turned ware. The tall centre vase of the
      // west range shows at least sixteen sides on Full and eight on Light.
      const [e,n]=at(-9.48,.87),turns=new Set();
      for(let i=0;i<position.count;i++) {
        const dx=position.getX(i)-e,dn=-position.getZ(i)-n,r=Math.hypot(dx,dn),y=position.getY(i);
        if(r>.3&&r<.56&&y>1&&y<2)turns.add(Math.round(Math.atan2(dn,dx)*90/Math.PI));
      }
      assert.ok(turns.size>=(detail==='full'?16:8),id+' vase sides '+turns.size);
    }
    const down=new THREE.Vector3(0,-1,0);
    for(const [x,z,h] of japan?[[0,1.8,8],[-9.48,3.23,7],[9.48,3.23,7],[0,35.8,5]]:[[0,7,7.6],[-4,1,4]]) {
      const [e,n]=at(x,z);
      const [hit]=new THREE.Raycaster(new THREE.Vector3(e,30,-n),down).intersectObject(piece);
      assert.ok(hit&&hit.point.y>h,id+' roof '+x+' '+z);
      assert.equal(pick(hit.faceIndex).id,id);
    }
    // Cast through the sales windows from the public walk. A flat wall
    // behind the sill would leave the roof and collision probes green.
    function sight(x,h,min,max) {
      const [e,n]=at(x,-2),[u,v]=at(x,0);
      const ray=new THREE.Raycaster(new THREE.Vector3(e,h,-n),new THREE.Vector3(u-e,0,n-v).normalize());
      const [hit]=ray.intersectObject(piece);
      assert.ok(hit&&hit.distance-2>min&&hit.distance-2<max,
        id+' sight '+[x,h]+' first surface at '+(hit?.distance-2));
      assert.equal(pick(hit.faceIndex).id,id);
    }
    if(japan) {
      for(const wing of [-9.48,9.48])for(const bay of [-2.58,0,2.58]){
        sight(wing+bay,.3,.1,.23);       // paneled sill
        sight(wing+bay,1.14,.29,.86);   // porcelain
        sight(wing+bay,2.55,1.8,1.9);   // rear wall above the ware
      }
    } else {
      sight(.46,.34,3.44,3.48);        // raised threshold
      sight(.46,1.83,4.15,4.22);       // recessed leaf
      sight(.46,3.51,3.41,3.51);       // transom
    }
    const walker=createWalker({terrain,decks:layer.decks,camera});
    walker.setContextFootprints(()=>layer.footprints);
    function walk(x,stop) {
      const [e,n]=at(x,-2),target=at(x,stop);
      walker.teleport({local_e:e,local_n:n,yaw_deg:yaw});
      const state=walker.state,levels=new Set();
      const count=Math.ceil((stop+3)*20);
      for(let i=0;i<count;i++) {walker.update(.03,drive);levels.add(state.groundY);}
      const delta=Math.hypot(state.e-target[0],state.n-target[1]);
      assert.ok(delta>.31&&delta<.41,id+' obstruction at '+[state.e,state.n]+' delta '+delta);
      for(const step of layer.decks)assert.ok(levels.has(step.y),step.id);
      for(let i=0;i<count;i++)walker.update(.03,{...drive,forward:-1});
      assert.ok(state.n<n+.1&&state.groundY===0,id+' return');
    }
    assert.equal(layer.decks.length,japan?0:2);
    if(japan) {
      for(const x of [-4.87,0,4.87]) {
        const [e,n]=at(x,-2),[u,v]=at(x,32);
        const eye=new THREE.Vector3(e,1.65,-n),dir=new THREE.Vector3(u,1.65,-v).sub(eye);
        const sight=new THREE.Raycaster(eye,dir.clone().normalize(),0,dir.length());
        assert.equal(sight.intersectObject(piece).length,0,id+' open gate');
        walk(x,32.44);
      }
      walk(3.14,0);
    } else walk(0,3.46);
    console.log(id,detail,position.count/3,'triangles,',layer.decks.length,'steps, roof, displays and walk OK');
    g.dispose();
    piece.material.dispose();
  }
}
