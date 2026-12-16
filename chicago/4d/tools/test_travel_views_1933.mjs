#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`
export function resolve(s,c,next) {
  if (s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if (s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const {Vector3,Raycaster}=await import('three');
const {WALK}=await import('../renderers/web/js/walker.js');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const read=async file=>JSON.parse(await readFile(new URL('../data/'+file+'.json',import.meta.url)));
const field=await loadHeightfield((await read('scenes/1933')).terrain_epoch);
const doc=await read('context/1933');
const site=doc.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='travel_and_transport');
const datum=Math.min(...site.parts.flatMap(p=>p.pts.map(([e,n])=>field.sample(e,n))));
const [drum,north,south]=site.parts;
const up=new Vector3(0,1,0);
for(const tier of ['light','full']){
  const layer=await createFairDistricts([{year:'1933',buildings:[site]}],field.sample,null,tier);
  assert.deepEqual(layer.footprints.map(f=>f.pts),site.parts.map(p=>p.pts));
  assert.equal(layer.pieces.length,1);
  const [{piece,pick}]=layer.pieces;
  const {position,normal,aFairFinish}=piece.geometry.attributes;
  assert.ok(position.array.every(Number.isFinite));
  for(let i=0;i<position.count;i+=3){
    assert.ok(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.99,'collapsed face '+i/3);
  }
  function first(from,dir){
    const [hit]=new Raycaster(from,dir).intersectObject(piece);
    assert.ok(hit,'missed building from '+from.toArray());
    assert.equal(pick(hit.faceIndex).id,site.id);
    return {distance:hit.distance,finish:aFairFinish.getX(3*hit.faceIndex)&15};
  }
  function bay(part,i){
    const [a,b]=part.pts.slice(i,i+2).map(([e,n])=>new Vector3(e,datum,-n));
    const across=b.clone().sub(a).normalize(),out=new Vector3(-across.z,0,across.x);
    const width=a.distanceTo(b);
    const eye=(x,y,d)=>a.clone().addScaledVector(across,width/2+x).addScaledVector(out,d).addScaledVector(up,y);
    const face=(x,y)=>first(eye(x,y,3),out.clone().negate());
    return {width,eye,face};
  }

  // At each portal the outer rays strike the jambs. The fan spaces
  // must show glass and the crossed lattice must sit proud of its frame.
  for(const i of [0,9,18]){
    const {width,eye,face}=bay(drum,i);
    const span=width/2-1.55;
    for(const side of [-1,1]){
      assert.equal(face(side*.75*span,10.1+.75*(16-10.1)).finish,7,'outer blade');
      assert.equal(face(side*.75*span,15.45).finish,6,'fan glazing');
      assert.equal(face(side*.75*span,drum.height_m*.705).finish,7,'cross brace');
      const x=side*(width/2-.96);
      assert.ok(face(x,8.1).distance<face(x,11.8).distance-.72,'folded return');
    }
    assert.ok(face(.07,10.8).distance<3,'projecting hub');
    assert.ok(face(0,8.8).distance<face(.18,8.8).distance-.04,'transom bars');
    assert.ok(Math.abs(first(eye(.18,1.65,.63),up).distance-2.43)<.01,'canopy soffit');
  }
  for(const wing of [north,south]){
    const {width,face}=bay(wing,0);
    const bays=Math.ceil(width/7);
    const x=width*((Math.floor(.74*bays)+.5)/bays-.5);
    // Guide p. 46. Count distinct dark courses from the walking side.
    for(const [y,stripes] of [[2.65,2],[7.27,3]]){
      let count=0,raised=false;
      for(let j=0;j<110;j++){
        const depth=3-face(x,y+j*.01).distance;
        const now=depth>(stripes===2 ? .8 : 1.20);
        if(now && !raised)count++;
        raised=now;
      }
      assert.equal(count,stripes);
    }
    const t=width*(Math.floor(.74*bays)/bays-.5);
    for(const y of [.4,.86,WALK.eyeHeight]){
      assert.ok(3-face(t,y).distance<WALK.radius,'clear walking edge');
    }
    assert.ok(face(t,1.5).distance-face(t,6.5).distance>.4,'raked support');
  }
  const [e,n]=[2591.5,-5718.75],yaw=260.8*Math.PI/180;
  assert.ok(field.sample(e,n)>field.meta.water_surface_m);
  const view=first(new Vector3(e,field.sample(e,n)+WALK.eyeHeight,-n),
    new Vector3(Math.sin(yaw),Math.tan(27*Math.PI/180),-Math.cos(yaw)).normalize());
  assert.ok(view.distance>24 && view.distance<34,'east approach');
  console.log(tier,position.count/3,'triangles, three fans, two wings, dry east view');
  piece.geometry.dispose();
  piece.material.dispose();
}
