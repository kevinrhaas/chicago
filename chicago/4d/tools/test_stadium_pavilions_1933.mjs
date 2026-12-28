#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Roofs and stadium-facing glazing east of Soldier Field, against the actual district meshes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {register} from 'node:module';
const root=new URL('../',import.meta.url);
const vendor=new URL('renderers/web/vendor/three-0.185.1/',root).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import('three');
const {createFairDistricts}=await import(new URL('renderers/web/js/fair-districts.js',root));
const records=JSON.parse(fs.readFileSync(new URL('data/context/1933.json',root))).fair_districts.flatMap(d=>d.buildings);
const [swedish,czech]=['swedish_pavilion','czechoslovak_pavilion'].map(id=>records.find(b=>b.id===id));
const [gallery,hall]=swedish.parts,[cafe,exhibit]=czech.parts;
function along([x,y],[e,n],t,out=0) {
  const u=e-x,v=n-y,length=Math.hypot(u,v);
  return [x+t*u+v*out/length,y+t*v-u*out/length];
}

for(const detail of ['full','light']) {
  const datum=2.5;
  const {pieces,footprints}=await createFairDistricts([{year:'1933',buildings:[swedish,czech]}],()=>datum,null,detail);
  const meshes=pieces.map(p=>p.piece);
  assert.deepEqual(footprints.map(fp=>fp.pts),[gallery,hall,cafe,exhibit].map(p=>p.pts));
  const hit=([e,n])=>new THREE.Raycaster(new THREE.Vector3(e,25,-n),new THREE.Vector3(0,-1,0))
    .intersectObjects(meshes,false)[0];
  const down=pt=>hit(pt).point.y-datum;
  // Every pane sheds toward its corresponding eave. Keep the ridge below
  // a quarter metre over the thin silhouette in the 1933 guide.
  for(let i=0;i<8;i++) {
    const station=d=>down(along(hall.pts[3],hall.pts[0],.12+i*.11,-d))-hall.height_m;
    for(let j=0;j<8;j++) {
      const {face,object}=hit(along(hall.pts[3],hall.pts[0],.12+i*.11,-1-14.75*(j+.5)/8));
      assert.equal(object.geometry.getAttribute('aFairFinish').getX(face.a)&15,6,'reflective glass');
    }
    const near=station(1.3),ridge=station(8.375),far=station(15.5);
    assert.ok(near>.07 && far>.07 && ridge<.25 && ridge>Math.max(near,far)+.15);
  }
  // Check the curved room's pale coping right round its turn and both
  // long sides of the lower Swedish roof. Avoid the adjoined hall.
  for(const [part,edges] of [[cafe,[0,1,2,3,4,5,6,7,8]],[gallery,[0,1,2]]]) {
    for(const i of edges) {
      const pt=along(part.pts[i],part.pts[i+1],.5,-.1);
      assert.ok(Math.abs(down(pt)-part.height_m-.11)<.002,detail+' coping at edge '+i);
    }
  }
  // A horizontal ray from the stadium side meets a mullion before a pane.
  const [,a,b]=exhibit.pts;
  const distance=t=>{
    const [x,n]=along(a,b,t,2),[u,v]=along(a,b,t,0);
    return new THREE.Raycaster(new THREE.Vector3(x,datum+6,-n),new THREE.Vector3(u-x,0,n-v).normalize())
      .intersectObjects(meshes,false)[0].distance;
  };
  for(let i=1;i<8;i++) assert.ok(distance((i+.5)/8)-distance(i/8)>.1);
  for(const mesh of meshes) mesh.geometry.dispose();
  console.log(detail,'Swedish roof falls, gallery and café coping, Czech west grille verified');
}
