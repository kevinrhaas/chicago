#!/usr/bin/env node
// T-4712. Street alarm approaches, FIRE plate, pumper and hose caps.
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
const rows=data.fair_furnishings.filter(([k])=>k==='street_alarm'||k==='hydrant');
assert.equal(rows.length,4);
const arrows=[[2127.42,-3806.50,264],[2233.90,-4450.20,171]];
const alarms=rows.filter(([k])=>k==='street_alarm');
assert.equal(alarms.length,2);
for(const [x,y,bearing] of arrows){
  const ang=bearing*Math.PI/180;
  assert(alarms.some(([,e,n])=>{
    const along=(e-x)*Math.sin(ang)+(n-y)*Math.cos(ang);
    const cross=(e-x)*Math.cos(ang)-(n-y)*Math.sin(ang);
    return along>5&&along<20&&Math.abs(cross)<.6;
  }),'nearby street alarm in the direction of the photographed arrow');
}
const ground=(e,n)=>.002*e+.003*n;
for(const detail of ['full','light']){
  const fair=furnishFair(rows,ground,null,detail,'1933');
  assert.equal(fair.footprints.length,4);
  for(const [i,[kind,e,n,h,yaw]] of rows.entries()){
    const mesh=fair.meshes.find(m=>m.name==='context:fair:furnishing:'+kind);
    assert.equal(mesh.count,2);
    const matrix=new THREE.Matrix4();
    mesh.getMatrixAt(rows.slice(0,i).filter(([k])=>k===kind).length,matrix);
    const box=new THREE.Box3().setFromBufferAttribute(mesh.geometry.attributes.position).applyMatrix4(matrix);
    assert(Math.abs(box.min.y-ground(e,n))<.02 && Math.abs(box.max.y-fair.footprints[i].top)<.02);
    const ray=new THREE.Raycaster();
    function reach(angle,y,offset=0){
      const a=angle*Math.PI/180;
      const origin=new THREE.Vector3(e+Math.sin(a)-offset*Math.cos(a),box.min.y+y,-n-Math.cos(a)-offset*Math.sin(a));
      ray.set(origin,new THREE.Vector3(-Math.sin(a),0,Math.cos(a)));
      return 1-ray.intersectObject(mesh,false)[0].distance;
    }
    if(kind==='street_alarm'){
      // The upright of F is on the visitor's left. Its lower right is white.
      const ink=reach(yaw,.860*h,-.0585*h),paper=reach(yaw,.860*h,-.0405*h);
      assert(ink-paper>.003,'F reads from the public approach');
      assert(reach(yaw,.813*h)>.21,'the pull projects past its door');
    }else{
      for(const side of [0,-90,90]){
        const a=yaw+side;
        assert(Math.abs(reach(a,.565)-.287)<.002,'projecting cap nut');
        // At this radius only the large pumper cap is present.
        assert.equal(reach(a,.565+.069)>.20,side===0);
      }
      assert(reach(yaw+180,.565)<.16,'no rear outlet');
    }
  }
  console.log(detail,'two physical alarm boxes and two Chicago hydrants');
}
