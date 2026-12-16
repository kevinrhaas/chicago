#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Arnold 72, Official Views 47 and Shepp 375. Sample the first surface
// from the terrace, the lawn and the lagoon side in both detail modes.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import('three');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const city=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url)));
const site=city.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='illinois_building');
const [,nw,sw,se]=site.parts[0].pts;
const local=([e,n])=>new THREE.Vector3(e-sw[0],0,sw[1]-n);
const width=local(se).length();
const east=local(se).normalize(), north=local(nw).normalize();
const point=(x,z,h)=>new THREE.Vector3(sw[0],h,-sw[1]).addScaledVector(east,x).addScaledVector(north,z);
const down=new THREE.Vector3(0,-1,0);
function near(v,expect,label,tolerance=.025) {
  assert.ok(Math.abs(v-expect)<tolerance,label+' measured '+v+', expected '+expect);
}

let full;
for(const detail of ['full','light']) {
  const {pieces,footprints}=await createFairDistricts([{year:'1893',buildings:[site]}],()=>0,null,detail);
  assert.deepEqual(footprints.map(f=>f.pts),site.parts.filter(p=>!p.base_m).map(p=>p.pts));
  const [{piece,pick}]=pieces;
  const triangles=piece.geometry.attributes.position.count/3;
  if(detail==='full') full=triangles;
  else assert.ok(triangles<full);
  function hit(origin,dir) {
    const [first]=new THREE.Raycaster(origin,dir).intersectObject(piece);
    assert.ok(first,'miss from '+origin.toArray());
    assert.equal(pick(first.faceIndex).id,site.id);
    return first.distance;
  }
  const south=(x,h)=>hit(point(x,-28,h),north)-28;
  // The stairs rise from the lawn flush to the four-foot terrace.
  for(const x of [62.53,69.39,76.25]) {
    for(let i=0;i<7;i++) {
      const y=3-hit(point(x,-21.13+.277*i,3),down);
      near(y,(i+1)*1.219/7,'south tread '+i);
    }
    near(south(x+.55,3),-19.39,'recessed door');
    near(south(x+2.35,3),-20.33,'jamb');
    for(const offset of [-1.53,0,1.53])near(south(x+offset,10),-19.43,'triple windows');
    near(south(x+.46,16),-19.35,'lunette');
  }
  // Three separate dark words clear of the lintel and jambs.
  const title=[];
  const {position,color}=piece.geometry.attributes;
  for(let i=0;i<position.count;i++) {
    if(position.getY(i)<13.61 || position.getY(i)>13.99 || color.getX(i)>.04)continue;
    const v=new THREE.Vector3().fromBufferAttribute(position,i).sub(point(0,0,0));
    const cross=(a,b)=>a.x*b.z-a.z*b.x;
    if(Math.abs(cross(east,v)/cross(east,north)+19.95)<.005)
      title.push(cross(v,north)/cross(east,north));
  }
  title.sort((a,b)=>a-b);
  near(title[0],64.8,'name begins');
  near(title.at(-1),73.98,'name ends');
  assert.equal(title.filter((x,i)=>i>0 && x-title[i-1]>.35).length,2,'word spaces');
  near(south(59.16,21.2),-19.37,'baluster');
  assert.ok(south(59.35,21.2)>-17,'opening between balusters');
  for(const u of [55.39,83.39]) {
    assert.ok(south(u,27.3)-south(u,28.32)>.29,'narrow stem below urn');
    assert.ok(south(u,25.5)-south(u,23.16)>.8,'bell-shaped cap');
  }
  const west=east.clone().negate();
  const end=(u,h)=>hit(point(width+2,u,h),west)-2;
  near(end(25.93,12.95),.76,'east fanlight clear of the wing cornice');
  for(const [r,depth] of [[7.2,.18],[7.56,.37],[7.84,.23],[8.03,.1]])
    near(end(24.45,8.6+r),depth,'stepped east archivolt');
  for(const u of [5.64,7.9,10.16,12.42])near(end(u,15.36),1.87,'oval light');

  // Each projecting rib sits above a pair of columns. A second ring of
  // eight smaller lights rises above the guide's 175-foot lantern sill.
  const radius=(a,h)=>{
    const dir=east.clone().multiplyScalar(Math.cos(a)).addScaledVector(north,Math.sin(a));
    const observer=point(69.09,24.22,h).addScaledVector(dir,18);
    const scale=dir.length();
    return 18-hit(observer,dir.normalize().negate())/scale;
  };
  for(let i=0;i<16;i++) {
    const a=i*Math.PI/8;
    for(const delta of [-.045,.045])
      assert.ok(radius(a+delta,34)-radius(a+Math.PI/16,34)>.32,'drum columns '+i);
    assert.ok(radius(a,46)-radius(a+Math.PI/16,46)>.12,'raised rib '+i);
    if(i%2===0) {
      const light=radius(a+Math.PI/8+.07,55.85);
      assert.ok(light>1.68 && radius(a,55.85)>light+.06,'lantern opening '+i/2);
    }
  }
  console.log(detail,triangles,'triangles, south flight, three bays, two urns, east fanlight, 16 ribs and eight lantern lights');
  piece.geometry.dispose();
  piece.material.dispose();
}
