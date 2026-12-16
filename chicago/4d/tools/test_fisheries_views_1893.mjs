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
const sites=doc.fair_districts.flatMap(d=>d.buildings);
const site=sites.find(s=>s.id==='fisheries');
const [hall,crossing]=site.parts;
const point=([e,n],y)=>new THREE.Vector3(e,y,-n);
const down=new THREE.Vector3(0,-1,0);
function edge(points,i) {
  const [a,b]=[points[i],points[(i+1)%points.length]];
  const span=Math.hypot(a[0]-b[0],a[1]-b[1]);
  const u=(b[0]-a[0])/span,v=(b[1]-a[1])/span;
  const at=(x,z)=>[a[0]+x*u-z*v,a[1]+x*v+z*u];
  return {span,at,into:new THREE.Vector3(-v,0,-u)};
}
const near=(v,t,label)=>assert.ok(Math.abs(v-t)<.01,label+' '+v);
for(const detail of ['full','light']) {
  const {pieces:[{piece,pick}],footprints}=await createFairDistricts([{year:'1893',buildings:[site]}],()=>0,null,detail);
  assert.deepEqual(footprints.map(f=>f.pts),site.parts.filter(p=>!p.base_m&&!p.walkable).map(p=>p.pts));
  const ray=new THREE.Raycaster();
  function cast(origin,dir) {
    ray.set(origin,dir);
    const [hit]=ray.intersectObject(piece);
    if(hit) assert.equal(pick(hit.faceIndex).id,site.id);
    return hit;
  }
  function depth(edge,x,y) {
    const hit=cast(point(edge.at(x,-.25),y),edge.into);
    return hit?hit.distance-.25:Infinity;
  }
  // Plate 46. The lower roof wraps round the short ends. The clerestory
  // is set back and the upper roof slopes down at the ends as well.
  for(const i of [1,3]) {
    const side=edge(hall.pts,i);
    const roof=z=>cast(point(side.at(side.span*.5,z),20),down).point.y;
    near(roof(1),8.2,'aisle eave');
    near(roof(8),9.45,'aisle hip');
    near(roof(11),12.70,'upper eave');
    near(roof(20),14.26,'upper hip');
    // Count the clerestory lights by their bottom edges. A heavier
    // intervening pier separates each quintet from the next one.
    const v=piece.geometry.attributes.position;
    const starts=[];
    for(let k=0;k<v.count;k+=3) {
      if(Math.abs(v.getY(k)-10.02)>.001||Math.abs(v.getY(k+1)-10.02)>.001) continue;
      const offset=new THREE.Vector3().fromBufferAttribute(v,k).sub(point(side.at(0,0),0));
      if(Math.abs(offset.dot(side.into)-10)>.14) continue;
      const width=new THREE.Vector3().fromBufferAttribute(v,k+1).sub(new THREE.Vector3().fromBufferAttribute(v,k));
      if(width.length()<.6||Math.abs(width.dot(side.into))>.01) continue;
      starts.push(-offset.x*side.into.z+offset.z*side.into.x);
    }
    starts.sort((a,b)=>a-b);
    assert.equal(starts.length,20,'end clerestory');
    for(let n=1;n<20;n++) assert.equal(starts[n]-starts[n-1]>1.65,n%5===0,'five-light group');
  }
  const south=edge(crossing.pts,3);
  // Shepp p. 293. Two pairs surround the central arch. At the
  // ends of the porch a pilaster accompanies each single shaft.
  for(const sign of [-1,1]) {
    const portal=x=>depth(south,south.span/2+sign*x,1.55);
    for(const x of [1.62,2.06,4.37]) near(portal(x),.414,'round shaft');
    near(portal(1.84),.76,'space between shafts');
    const panel=y=>depth(south,south.span/2+sign*4.87,y);
    near(panel(4.10),.56,'framed outer panel');
    for(let k=0;k<7;k++) assert.ok(panel(1.24+.425*k)<.48,'fish relief');
  }
  // Plate 53. Glazed triplets return around the polygonal end halls.
  for(const part of site.parts.slice(12,14)) {
    for(const i of [0,3,7,10,12]) {
      const side=edge(part.pts,i);
      const dx=side.span/3;
      for(let j=0;j<3;j++) {
        const x=dx*(j+.5);
        const bay=depth(side,x+.16,3.2);
        assert.ok(bay>.76&&bay<.98,'annex glazing '+[i,j,bay]);
        near(depth(side,x,1.75),0,'annex sill wall');
        near(depth(side,x,5.78),0,'annex spandrel');
        const pier=depth(side,x-.412*dx,3);
        assert.ok(Math.abs(pier)<.17,'annex pier '+[i,j,pier]);
      }
    }
  }
  for(const gallery of site.parts.slice(14)) {
    for(const i of [0,2,3,4,6,7]) {
      const side=edge(gallery.pts,i);
      const count=gallery===site.parts[14] ? [5,0,5,4,5,0,6,5][i] : [5,0,4,4,4,0,5,5][i];
      const dx=side.span/count,x=(Math.floor(count/2)+.5)*dx;
      near(depth(side,x,1.25),0,'gallery rail');
      near(depth(side,x,.87),.125,'fish baluster');
      assert.ok(depth(side,x,2.2)>5,'open gallery');
      near(depth(side,x,5.99),0,'arch over gallery');
      assert.ok(Math.abs(depth(side,x+.46*dx,3.5))<.1,'shaft below arch');
      const under=cast(point(side.at(x,1.1),2.4),new THREE.Vector3(0,1,0));
      near(under?.point.y,6.09,'gallery soffit');
    }
  }
  console.log(detail,piece.geometry.attributes.position.count/3,'triangles, two hipped ends, six south shafts, both annexes and both open galleries');
}
