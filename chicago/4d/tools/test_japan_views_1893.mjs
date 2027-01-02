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
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url)));
const site=doc.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='foreign_japan');
const ray=new THREE.Raycaster();
for(const detail of ['full','light']) {
  const {pieces,footprints}=await createFairDistricts([{year:'1893',buildings:[site]}],()=>0,null,detail);
  const [{piece,pick}]=pieces;
  const {position,normal,color}=piece.geometry.attributes;
  assert.deepEqual(footprints.map(f=>f.pts),site.parts.map(p=>p.pts));
  assert.ok(position.array.every(Number.isFinite));
  for(let i=0;i<normal.count;i+=3) {
    assert.ok(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.99,"degenerate face "+i/3);
  }
  const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  function frame(index) {
    const [c,d,a,b]=site.parts[index].pts;
    const w=length(a,b)/2, depth=length(a,d)/2;
    function point(x,y,z) {
      const f=.5+.5*x/w, g=.5+.5*z/depth;
      const at=k=>(a[k]*(1-f)+b[k]*f)*(1-g)+(d[k]*(1-f)+c[k]*f)*g;
      return new THREE.Vector3(at(0),y,-at(1));
    }
    function first(start,end) {
      ray.set(start,end.sub(start).normalize());
      const [hit]=ray.intersectObject(piece);
      if(!hit)return null;
      assert.equal(pick(hit.faceIndex).id,site.id);
      return {distance:hit.distance, color:new THREE.Color().fromBufferAttribute(color,hit.face.a).getHexString()};
    }
    return {
      w,depth,
      roof:(x,z)=>first(point(x,12,z),point(x,0,z)),
      east:(x,y,s=1)=>first(point(x,y,s*(depth+1)),point(x,y,0)),
      gable:(z,y)=>first(point(w+1,y,z),point(0,y,z)),
      brace:(z,y)=>first(point(w-.37,y,z),point(0,y,z))
    };
  }
  // Plate 55. The planting turns the corner below the two braced posts.
  const wing=frame(3);
  for(let i=0;i<15;i++) {
    const hit=wing.gable((wing.depth-.64)*(2*i/14-1),.10);
    assert.ok(hit.distance>1 && hit.distance<1.37,'east planting '+hit.distance);
  }
  for(const j of [1,2]){
    const post=(wing.depth-.47)*(2*j/3-1);
    for(const k of [-1,1]){
      const hit=wing.brace(post+k*.245,.44);
      assert.ok(Math.abs(hit.distance-.059)<.003,'brace '+hit.distance);
      assert.equal(hit.color,'5d4a3d'); // weathered, dark grey in plates 54 and 55
    }
  }
  const hall=frame(1);
  const close=(a,b,label,tol=.005)=>assert.ok(Math.abs(a-b)<tol,label+' '+a);
  // Arnold's front shows a projecting gable on the stair axis.
  // Plate 54 shows a continuous slope on the opposite side.
  // T-4953: the roofs now carry plate 54's depths. The gable stands at .6 of the pitch.
  const front=.4*hall.depth+1, rib=.71*hall.w-.425, pitch=rib/13;
  close(hall.east(0,7.68).distance,front-.14,'pendant');
  for(const k of [-1,1]) {
    close(hall.east(k,7).distance,front-.05,'recessed gable',.055);
    assert.ok(hall.east(k,7,-1).distance>4,'gable repeated on west roof');
    assert.ok(hall.east(k*2.2,7).distance>front+.4,'gable too wide');
    close(hall.east(k*.17,2.1).distance,2.424,'door recess');
    close(hall.east(k*.52,2.1).distance,2.384,'divided light');
    close(hall.east(k*1.06,2.1).distance,2.363,'door frame');
    close(hall.east(k*1.44,2.1).distance,2.464,'side screen');
    close(hall.roof(k*(rib+.23),-2.22).distance-hall.roof(k*rib,-2.22).distance,.197,'raised roof rib',.012);
  }
  // Count and measure the raised sheet folds at the west pitch.
  for(let i=-12;i<=12;i++) {
    const x=i*pitch;
    const fold=hall.roof(x,-1.18),sheet=hall.roof(x+.09,-1.18);
    assert.notEqual(fold.color,sheet.color);
    close(sheet.distance-fold.distance,.034,'standing seam '+i,.009);
  }
  for(const i of [0,3]) {
    const wing=frame(i);
    close(wing.gable(.11,6.31).distance-wing.gable(.11,6.76).distance,.118,'wing pendant');
    assert.equal(wing.gable(.11,6.76).color,hall.east(0,7.68).color);
  }
  for(const i of [4,5]) {
    const gallery=frame(i);
    close(gallery.east(0,1.7).distance,1.294,'passage top rail');
    assert.equal(gallery.east(0,2),null,'covered walk must remain open above the rail');
    const x=Math.round(2*gallery.w/.34)%2 ? gallery.w/Math.round(2*gallery.w/.34) : 0;
    close(gallery.roof(x+.104,.6).distance-gallery.roof(x,.6).distance,.024,'passage seam');
  }
  console.log(detail,position.count/3,'triangles, three east gables, paired doors, 25 sheet folds and two open galleries');
  piece.geometry.dispose();
  piece.material.dispose();
}
