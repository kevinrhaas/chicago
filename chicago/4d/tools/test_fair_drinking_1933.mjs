#!/usr/bin/env node
// T-4500. Lohr, Fair Management p. 249, counts thirty round fountains with fifteen fixtures each.
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {readFile} from 'node:fs/promises';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const THREE=await import('three');
const {furnishFair}=await import('../renderers/web/js/fair-furnishings.js');
const data=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url)));
const rows=data.fair_furnishings.filter(([kind])=>kind==='drinking');
assert.equal(rows.length,30);
const ground=(e,n)=>2+e/1000+n/5000;

function checkBasin(geometry) {
  const {position}=geometry.attributes;
  assert(position.array.every(Number.isFinite));
  // Count separate clusters above the lip around the unit model. The
  // air between adjacent taps matters as much as their total number.
  const turn=2*Math.PI, pitch=turn/15, angles=[];
  for (let i=0;i<position.count;i++) {
    if (position.getY(i)>.92) {
      const x=position.getX(i), z=position.getZ(i);
      assert(Math.hypot(x,z)>.65,'taps sit on the outer ring');
      angles.push(Math.atan2(z,x));
    }
  }
  angles.sort((a,b)=>a-b);
  const gaps=angles.filter((a,i)=>(angles[i+1]??angles[0]+turn)-a>pitch/2);
  assert.equal(gaps.length,15,'fifteen distinct raised fittings');
  const basin=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
  const ray=new THREE.Raycaster();
  for (let i=0;i<15;i++) {
    const a=pitch*(i+.5);
    const top=r=>{
      ray.set(new THREE.Vector3(r*Math.cos(a),2,r*Math.sin(a)),new THREE.Vector3(0,-1,0));
      return ray.intersectObject(basin,false)[0]?.point.y;
    };
    const rim=top(.85), bowl=top(.5);
    assert(rim>.80 && rim<.90 && bowl<rim-.05 && top(.3)<bowl,'recessed trough slopes inward');
  }
}

for (const detail of ['light','full']) {
  const fair=furnishFair(rows,ground,null,detail,'1933');
  const batches=fair.meshes.filter(m=>m.name.startsWith('context:fair:furnishing:drinking'));
  const checked=new Set(), matrix=new THREE.Matrix4();
  assert.equal(fair.footprints.length,rows.length);
  for (const [i,[,e,n,h]] of rows.entries()) {
    const {pts,top}=fair.footprints[i];
    assert(pts.length===15 && Math.abs(top-ground(e,n)-h)<.001,'solid at the surveyed height');
    for (let j=0;j<pts.length;j++) {
      const [x,z]=pts[j], [u,v]=pts[(j+1)%pts.length];
      const clearance=((u-x)*(n-z)-(v-z)*(e-x))/Math.hypot(u-x,v-z);
      assert(Math.abs(clearance)>.86*h && Math.abs(clearance)<.92*h,'collision follows the drum');
    }
    fair.update(0,{position:{x:e+2,z:-n}});
    let seen=0;
    for (const mesh of batches) {
      if (!mesh.visible) continue;
      for (let j=0;j<mesh.count;j++) {
        mesh.getMatrixAt(j,matrix);
        const center=new THREE.Vector3().setFromMatrixPosition(matrix);
        if (Math.hypot(center.x-e,center.z+n)>.001) continue;
        seen++;
        if (!checked.has(mesh.geometry)) {
          checkBasin(mesh.geometry);
          checked.add(mesh.geometry);
        }
        const box=new THREE.Box3().setFromBufferAttribute(mesh.geometry.attributes.position).applyMatrix4(matrix);
        assert(Math.abs(box.min.y-ground(e,n))<.02,'base touches the ground');
        assert(box.max.y<=top+.001 && box.max.y>top-.09,'fixtures at the collision height');
      }
    }
    assert.equal(seen,1,'one fountain per site at '+e+', '+n);
  }
  console.log(detail,'30 drinking fountains, 450 fixtures, ground contact and bowl profiles verified');
}
