#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import assert from 'node:assert/strict';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import('three');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const {furnishFair}=await import('../renderers/web/js/fair-furnishings.js');
const {createWalker}=await import('../renderers/web/js/walker.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url),'utf8'));
const sites=doc.fair_districts.flatMap(d=>d.buildings);
const {midwayGate}=await import('../renderers/web/js/midway-booths-1893.js');
const terrain={surfaceHeight:()=>0,walkHeight:()=>0,isWater:()=>false};
const camera=new THREE.PerspectiveCamera(55,1,.1,50);
const move={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
const close=(a,b,what)=>assert.ok(Math.abs(a-b)<.003,what+' at '+a+', expected '+b);
const V=THREE.Vector3;

// Probe the three inspected elevations from the public side. Keep the
// four arcades and the route below the globe clear of relief and glass.
for(const detail of ['light','full']) {
  for(const [id,index] of [['midway_30',1],['midway_11',3]]) {
    const site=sites.find(s=>s.id===id);
    const {pieces,footprints}=await createFairDistricts([{year:'1893',buildings:[site]}],()=>0,null,detail);
    const [{piece,pick}]=pieces;
    const pts=site.parts[0].pts.map(([e,n])=>new V(e,0,-n));
    const a=pts[index],across=pts[(index+1)%4].clone().sub(a),mid=across.length()/2;
    const inward=pts[(index+3)%4].clone().sub(a).normalize();
    across.normalize();
    const at=(x,h,z)=>a.clone().addScaledVector(across,x).addScaledVector(inward,z).setY(h);
    function depth(x,h) {
      const [hit]=new THREE.Raycaster(at(x,h,-1),inward,0,18).intersectObject(piece);
      assert.ok(hit,id+' missing at '+[x,h]);
      assert.equal(pick(hit.faceIndex).id,id);
      return hit.distance-1;
    }
    const walker=createWalker({camera,terrain});
    walker.setContextFootprints(()=>footprints);
    function through(x,end) {
      for(const [start,goal] of [[-1,end],[end,-1]]) {
        const from=at(x,1.65,start), dir=inward.clone().multiplyScalar(Math.sign(goal-start));
        const ray=new THREE.Raycaster(from,dir,0,end+1);
        for(const h of [.53,1.65,2.1]) {
          ray.ray.origin.y=h;
          assert.equal(ray.intersectObject(piece).length,0,id+' blocked passage '+[x,h]);
        }
        walker.teleport({local_e:from.x,local_n:-from.z,yaw_deg:Math.atan2(dir.x,-dir.z)*180/Math.PI});
        const {state}=walker;
        const remaining=()=>Math.abs(goal-start)-(state.e-from.x)*dir.x-(-state.n-from.z)*dir.z;
        while(remaining()>.15) {
          const before=remaining();
          walker.update(.04,move);
          assert.ok(remaining()<before-.02,id+' collision at '+[state.e,state.n]);
        }
      }
    }
    if(id==='midway_30') {
      for(const dx of [-4.05,-1.86,1.86,4.05]) through(mid+dx,4.89);
      close(depth(mid,1.65),2.435,'recess below central frame');
      close(depth(mid+.49,2.24),1.428,'central framed image');
      for(const u of [2.2,2*mid-2.2]) {
        close(depth(u,1.27),1.781,'three-light sash');
        close(depth(u,3.625),.94,'projecting balcony');
        close(depth(u,1.805),.08,'striped valance');
      }
    } else {
      through(mid,9.85);
      for(const dx of [-3.13,3.13]) {
        close(depth(mid+dx,1.42),1.671,'lower window');
        close(depth(mid+dx,2.61),1.671,'round window head');
      }
      assert.ok(depth(mid,3.05)<.16,'projecting globe');
      // Keep the globe at about two fifths of the entrance width.
      for(const sign of [-1,1]) {
        assert.ok(depth(mid+sign*.64,2.985)<1,'globe edge');
        assert.ok(depth(mid+sign*.71,2.985)>1,'clear outside globe');
      }
    }
  }

  const wheel=sites.find(s=>s.id==='ferris_wheel');
  const layer=await createFairDistricts([{year:'1893',buildings:[wheel]}],()=>0,null,detail);
  const [{piece:station,pick}]=layer.pieces;
  station.updateMatrixWorld();
  for(const side of [-1,1]) {
    const depth=(x,h)=>{
      const eye=station.position.clone().add(new V(x,h,side*20));
      const [hit]=new THREE.Raycaster(eye,new V(0,0,-side),0,5).intersectObject(station);
      assert.ok(hit,'station at '+[x,h]);
      assert.equal(pick(hit.faceIndex).id,wheel.id);
      return 20-hit.distance;
    };
    // The street photograph (landmark-views/ferris-wheel.json) shows the tower's own arched girder here,
    // with its oval, and no canopy in front of it.
    assert.ok(Math.abs(depth(0,6.26)-18.716)<.03,'arched girder');
    assert.ok(Math.abs(depth(0,6.56)-18.62)<.03,'oval');
    for(const s of [-1,1]) {
      close(depth(s*4.76,1.783),17.6235,'recessed sash');
      close(depth(s*4.76,1.483),18.218,'counter');
      assert.ok(Math.abs(depth(s*5.37,4.683)-19.43)<.35,'outer leg of the tower '+depth(s*5.37,4.683));
    }
  }

  const group=doc.fair_furnishings.filter(([kind,e,n])=>kind==='kiosk'&&midwayGate(e,n)==='rail');
  const stalls=furnishFair(group,()=>0,null,detail,'1893');
  assert.equal(stalls.footprints.length,12);
  const [booth]=stalls.meshes;
  assert.equal(booth.count,12);
  // The identical instanced booths are rotated on site. Read the shared
  // geometry before rotation, with three lights across and one on the end.
  const model=new THREE.Mesh(booth.geometry,booth.material);
  for(const side of [-1,1]) {
    const front=x=>new THREE.Raycaster(new V(x,.54,side),new V(0,0,-side)).intersectObject(model)[0].point.z*side;
    const end=z=>new THREE.Raycaster(new V(side,.54,z),new V(-side,0,0)).intersectObject(model)[0].point.x*side;
    for(const x of [-.31,0,.31]) close(front(x),.249,'open front');
    close(end(0),.406,'open return');
    for(const z of [-.21,.21]) close(end(z),.488,'closed panel');
  }
  console.log(detail,'four dress galleries, Lapland passage, two wheel shelters and twelve east booths');
}
