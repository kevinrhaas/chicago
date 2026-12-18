#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const {createFairDistricts} = await import('../renderers/web/js/fair-districts.js');
const {fair_districts} = JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url)));
const adler = fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='adler_planetarium');
const [,attic,dome] = adler.parts;
const [x,z] = dome.pts.reduce(([x,z],[e,n])=>[x+e/dome.pts.length,z+n/dome.pts.length],[0,0]);
const base=1.25;
for(const tier of ['full','light']) {
  const {pieces,decks} = await createFairDistricts(
    [{year:'1933',buildings:[adler]}],()=>base,null,tier);
  const meshes=pieces.map(p=>p.piece);
  const inward=([e,n], [de,dn], y)=>{
    const ray=new THREE.Raycaster(new THREE.Vector3(e,base+y,-n),new THREE.Vector3(de,0,-dn));
    return ray.intersectObjects(meshes,false)[0]?.distance;
  };
  const near=(hit,expect,label)=>assert.ok(Math.abs(hit-expect)<.001,
    tier+' '+label+' expected '+expect+' got '+hit);

  // Use the visitor's actual two landings. The case has feet on the
  // top tread and must leave each of the six leaves unobstructed.
  const doors=decks.filter(d=>d.id.startsWith(adler.id+':porch:'));
  assert.equal(doors.length,2);
  const [a,b,,d]=doors[0].pts;
  const w=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const depth=Math.hypot(d[0]-a[0],d[1]-a[1]);
  const along=b.map((x,i)=>(x-a[i])/w);
  const axis=d.map((x,i)=>(x-a[i])/depth);
  const pier=b.map((x,i)=>(x+doors[1].pts[0][i])/2);
  const entry=(start,s,h)=>inward(start.map((x,i)=>x+along[i]*s-2*axis[i]),axis,1.94+h);
  near(entry(pier,0,.17),2,'gap under display');
  near(entry(pier,.35,.17),1.89,'case support');
  near(entry(pier,0,.92),1.854,'inset panel');
  near(entry(pier,0,1.59),2,'pier above case');
  for(const {pts} of doors) {
    for(let i=0;i<3;i++) {
      const x=(i+.5)*w/3;
      near(entry(pts[0],x+.2,1.01),2+depth,'glass');
      near(entry(pts[0],x+.2,.68),2+depth-(tier==='light'?.044:.04),'raised rail');
      near(entry(pts[0],x,2.39),2+depth-.04,'transom divider');
    }
  }
  // An oblique photograph shows two openings. Repeat that alternating
  // rhythm around the drum and check that they are cut into its faces.
  for(let i=0;i<12;i++) {
    const t=(i+1)*Math.PI/6;
    const radial=[Math.cos(t),Math.sin(t)];
    const eye=[x+16*radial[0],z+16*radial[1]];
    const face=16-12.7*Math.cos(Math.PI/12);
    const ray=h=>inward(eye,radial.map(v=>-v),attic.height_m+h);
    near(ray(.29),face+(i%2 ? 0 : .22),'drum recess '+i);
    near(ray(.51),face+(i%2 ? 0 : tier==='full' ? .14 : .22),'louvre '+i);
    near(ray(1),face,'stone above opening '+i);
  }
  const radius=h=>15-inward([x-15,z],[1,0],attic.height_m+3.19+h);
  for(const h of [.208,.404]) {
    assert.ok(radius(h+.059)>radius(h-.001)+.16,'fold at '+h);
  }
  console.log(tier,'Adler central case, six doors, drum openings and copper folds passed');
}
