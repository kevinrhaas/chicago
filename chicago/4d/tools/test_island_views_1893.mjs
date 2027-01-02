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
const full=new Map();
const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const point=([e,n],y)=>new THREE.Vector3(e,y,-n);
const near=(v,expected,msg)=>assert.ok(Math.abs(v-expected)<.004,msg+' '+v);

for(const detail of ['full','light']) {
  for(const id of ['fisheries','foreign_japan','marine_cafe']) {
    const site=sites.find(b=>b.id===id);
    const {pieces,footprints}=await createFairDistricts([{year:'1893',buildings:[site]}],()=>0,null,detail);
    const [{piece,pick}]=pieces;
    assert.deepEqual(footprints.map(f=>f.pts),site.parts.filter(p=>!p.base_m&&!p.walkable).map(p=>p.pts));
    const {position,normal}=piece.geometry.attributes;
    assert.ok(position.array.every(Number.isFinite));
    for(let i=0;i<normal.count;i+=3) {
      assert.ok(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.99,id+' degenerate face '+i/3);
    }
    const count=position.count/3;
    if(detail==='full') full.set(id,count);
    else assert.ok(count<full.get(id));
    const ray=new THREE.Raycaster();
    function depth(at,x,height,z=-1) {
      const origin=point(at(x,z),height);
      const direction=point(at(x,z+1),height).sub(origin).normalize();
      ray.set(origin,direction);
      const [hit]=ray.intersectObject(piece);
      assert.ok(hit,id+' open at '+[x,height]);
      assert.equal(pick(hit.faceIndex).id,id);
      return hit.distance+z;
    }
    if(id==='fisheries') {
      const pts=site.parts[1].pts;
      for(const i of [1,3]) {
        const a=pts[i],b=pts[(i+1)%4],c=pts[(i+3)%4];
        const face=(x,z)=>a.map((v,j)=>v+(b[j]-v)*(.5+x/length(a,b))+(c[j]-v)*z/length(a,c));
        // The central aperture occupies roughly 80/94 of the spacing
        // between centres at the spring. Side apertures span 44/94.
        for(const [x,wide] of [[0,80],[-3.16,44],[3.16,44]]) {
          const r=3.16*wide/188;
          assert.ok(depth(face,x+r-.075,4.63)>1.9,'narrow arch');
          assert.ok(depth(face,x+r+.075,4.63)<.8,'wide arch');
          near(depth(face,x,4.59+r*.26),2.11,'oculus');
          near(depth(face,x,4.59+r*.53),2.035,'round frame');
          near(depth(face,x+.23*r,2.52),2.065,'glass');
          near(depth(face,x,2.52),2.023,'stile');
        }
        for(const s of [-1,1]) for(let i=1;i<=6;i++) {
          near(depth(face,s*5.33*(1-i/7),7.82+4.73*i/7-.68),.32,'gable bracket');
        }
      }
    }
    if(id==='foreign_japan') {
      const [c,d,a,b]=site.parts[3].pts;
      const w=length(a,b),h=length(a,d);
      const face=(x,z)=>a.map((v,j)=>(v+(.5+x/w)*(b[j]-v))*(1-z/h)+(d[j]+(.5+x/w)*(c[j]-d[j]))*z/h);
      // T-4953: plate 55 shows five two-metre bays. Their posts stand 2.12 m inside the eave.
      const step=(w-4.24)/5;
      for(let i=0;i<5;i++) {
        const x=step*(i-2);
        // Looking up from the veranda, the eave returns to the
        // beam before the flared roof rises above the screen.
        ray.set(point(face(x,.57),2.1),new THREE.Vector3(0,1,0));
        const [soffit]=ray.intersectObject(piece);
        assert.ok(soffit && soffit.point.y>4.26 && soffit.point.y<4.48,'detached eave');
        const blank=i===2||i===3;
        near(depth(face,x,2),blank?2.096:2.027,'south screen');
        near(depth(face,x,.968),blank?2.084:1.996,'screen track');
      }
      // The planting is behind the surveyed edge and below the deck.
      for(const i of [2,8,10,16,23]) {
        const x=(w/2-.64)*(2*i/25-1);
        const z=depth(face,x,.1);
        assert.ok(z>0&&z<.41,'planting '+z);
      }
    }
    if(id==='marine_cafe') {
      const [,a,b,c]=site.parts[0].pts;
      // Facing inland from the lagoon, x runs along the dining terrace.
      const face=(x,z)=>a.map((v,j)=>v+(1-z/21.87)*(b[j]-v)+(11+x)/38.11*(c[j]-b[j]));
      for(const h of [2.935,5.436]) {
        const middle=h<3 ? [0] : [-.685,.685];
        for(const x of [-2.05,...middle,2.05]) {
          const z=depth(face,x,h);
          assert.ok(z>.085&&z<.13,'suspended fitting '+z);
        }
      }
      for(const x of [-.685,.685]) near(depth(face,x,3.98),.019,'diamond');
    }
    console.log(detail,id,count,'triangles and walking-height sightlines OK');
    piece.geometry.dispose();
    piece.material.dispose();
  }
}
