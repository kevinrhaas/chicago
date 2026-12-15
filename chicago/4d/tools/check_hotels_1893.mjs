// SPDX-License-Identifier: GPL-3.0-or-later
// Called in both detail tiers by test_fair_districts.mjs.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWalker } from '../renderers/web/js/walker.js';

export function checkHotels(city,footprints,terrain) {
  const {hotel,epworth,ingram,thomas}=city.doc.neighborhood;
  const [front,west,inner,hall,service,east]=hotel.parts;
  const close=(a,b)=>assert.ok(Math.abs(a-b)<.002,a+' expected '+b);
  const right=p=>p.e+p.w/2,left=p=>p.e-p.w/2;
  const north=p=>p.n+p.d/2,south=p=>p.n-p.d/2;
  const foot=.3048;
  close(front.w,300*foot);
  close(north(east)-south(front),250*foot);
  close(north(west)-south(front),100*foot);
  close(left(inner)-right(west),45*foot);
  close(left(hall)-right(inner),45*foot);
  close(ingram.w,106*foot);
  close(ingram.d,156*foot);

  const mesh=site=>city.group.getObjectByName('context:fair:'+site.id);
  const stairs=site=>footprints.filter(f=>f.id===site.id||f.id.startsWith(site.id+':'))
    .flatMap(f=>f.passages??[]).filter(l=>l.kind==='stairs');
  for(const site of [hotel,epworth]) {
    const cloth=mesh(site).geometry.getAttribute('aFairCloth');
    assert.ok(cloth.array.some(v=>v!==0),site.label);
  }
  assert.equal(stairs(hotel).length,5);
  assert.equal(stairs(ingram).length,2);
  assert.equal(stairs(thomas).length,2);
  const grand=mesh(hotel), level=grand.position.y+.9;
  const camera=new THREE.PerspectiveCamera(65,1,.1,5000);
  const walker=createWalker({camera,terrain,decks:city.decks});
  walker.setContextFootprints((x,y)=>city.footprintsNear(x,y));
  const {state}=walker;
  const move={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
  function walk(x,n,landing=false) {
    const distance=()=>Math.hypot(x-state.e,n-state.n);
    walker.teleport({yaw_deg:Math.atan2(x-state.e,n-state.n)*180/Math.PI});
    while(distance()>.11) {
      const before=distance(),y=state.groundY;
      walker.update(.032,move);
      assert.ok(before-distance()>.01,'obstruction at '+[state.e,state.n]);
      assert.ok(Math.abs(state.groundY-y)<.25,'step at '+[state.e,state.n]);
      if(landing)close(state.groundY,level);
    }
  }
  function clear(e,n,x,N,h,building=grand) {
    const dir=new THREE.Vector3(x-e,0,n-N), eye=new THREE.Vector3(e,h,-n);
    const ray=new THREE.Raycaster(eye,dir.clone().normalize(),0,dir.length());
    assert.equal(ray.intersectObject(building,false).length,0,'visible obstruction along '+[e,n,x,N]);
  }
  // The two Ingram stoops lie within the eastern limit and remain open
  // to walkers approaching across Washington Avenue.
  const ingramMesh=mesh(ingram), bounds=new THREE.Box3().setFromObject(ingramMesh);
  assert.ok(bounds.max.x<=right(ingram)+.10 && bounds.min.x>=left(ingram)-.30);
  assert.ok(-bounds.min.z<=north(ingram)+.10 && -bounds.max.z>=south(ingram)-.30);
  for(const {centre:[x,n]} of stairs(ingram)) {
    const road=right(ingram)+7;
    clear(road,n,x-.4,n,ingramMesh.position.y+1.65,ingramMesh);
    walker.teleport({local_e:road,local_n:n});
    walk(x-.4,n);
    close(state.groundY,ingramMesh.position.y+.90);
    walk(road,n);
  }
  // Both first-floor drives, including the court between them.
  const a=left(west)-2, b=right(inner)+2, c=north(west)-1.75;
  clear(a,c,b,c,level+1);
  walker.teleport({local_e:a,local_n:c});
  walk(b,c);walk(a,c);

  // Climb the westernmost flight, turn the southeast corner on the
  // raised walk, then descend onto Washington Avenue and return.
  const start=left(front)+front.w*1.5/20, end=right(front)-2.5;
  const row=south(front)+2.5, side=north(service)-3.27;
  clear(start,row,end,row,level+1.62);
  clear(end,row,end,side,level+1.62);
  walker.teleport({local_e:start,local_n:south(front)-1});
  walk(start,row);
  walk(end,row,true);
  walk(end,side,true);
  walk(right(front)+1,side);
  close(state.groundY,terrain.walkHeight(state.e,state.n));
  walk(end,side);
  walk(end,row,true);
  walk(start,row,true);
  walk(start,south(front)-1);
  close(state.groundY,terrain.walkHeight(state.e,state.n));
}
