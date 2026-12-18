// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWalker } from '../renderers/web/js/walker.js';
import { motionChoice, setMotionChoice } from '../renderers/web/js/motion.js';

export function checkWheel(city, scene, terrain) {
  const name='context:fair:ferris-wheel-1893';
  const frame=city.group.getObjectByName(name);
  const cars=city.group.getObjectByName(name+':cars');
  const rim=city.group.getObjectByName(name+':rim');
  assert.ok(frame && rim && cars?.isInstancedMesh && cars.count===36);
  const camera=new THREE.PerspectiveCamera(60,1,.1,5000);
  const walker=createWalker({camera,terrain,decks:city.decks});
  walker.setContextFootprints((e,n)=>city.footprintsNear(e,n));

  const aerial=scene.anchors.find(a=>a.id==='ferris_wheel_from_above');
  walker.teleport(aerial);
  camera.updateMatrixWorld();
  assert.ok(walker.state.flying && !terrain.isWater(aerial.local_e,aerial.local_n));
  assert.equal(city.pickAt({x:0,y:0},camera)?.id,'ferris_wheel');
  const matrix=new THREE.Matrix4();
  const p=new THREE.Vector3();
  const poses=()=>Array.from({length:cars.count},(_,i)=>{
    cars.getMatrixAt(i,matrix);
    assert.deepEqual(new THREE.Vector3(0,1,0).transformDirection(matrix).toArray(),[0,1,0]);
    const v=p.setFromMatrixPosition(matrix).clone();
    assert.ok(Math.abs(v.length()-38.1)<.001);
    return v;
  });
  const start=poses();
  // Keep every car inside the frame, including at the two vertical
  // field-of-view limits used by the viewport resize handler.
  cars.geometry.computeBoundingBox();
  const {min,max}=cars.geometry.boundingBox;
  for(const [aspect,fov] of [[1,60],[390/844,94],[16/9,55]]) {
    camera.aspect=aspect;
    camera.fov=fov;
    camera.updateProjectionMatrix();
    for(const center of start) for(const x of [min.x,max.x])
      for(const y of [min.y,max.y]) for(const z of [min.z,max.z]) {
        p.set(x,y,z).add(center).applyMatrix4(cars.matrixWorld).project(camera);
        assert.ok(Math.abs(p.x)<.95 && Math.abs(p.y)<.95 && Math.abs(p.z)<1,
          'cropped coach at '+aspect+' aspect ratio, '+p.toArray());
      }
  }

  const decks=city.decks.filter(d=>d.id.startsWith('ferris_wheel:platform:') && !d.id.includes(':tread:'));
  assert.equal(decks.length,12);
  const move={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
  // The six lowest cabin floors align with six north and six south
  // platforms. Walk straight up every stair, stop at its gate and return.
  const low=start.slice().sort((a,b)=>a.y-b.y).slice(0,6);
  for(const car of low) for(const sign of [-1,1]) {
    const e=frame.position.x+car.x, n=-frame.position.z;
    const toward=sign<0 ? 180 : 0;
    const deck=decks.find(d=>d.pts[0][0]<e && e<d.pts[1][0] && (n-d.pts[0][1])*sign>0);
    // The underframe runners extend below the nine-foot cabin floor.
    assert.ok(deck && Math.abs(deck.y-(cars.position.y+car.y-9*.3048))<.002);
    walker.teleport({local_e:e,local_n:n-sign*22.5,yaw_deg:toward});
    const s=walker.state;
    const walk=forward=>{
      move.forward=forward;
      for(let i=0;i<116;i++) {
        const y=s.groundY;
        walker.update(.04,move);
        assert.ok(!s.flying && Math.abs(s.groundY-y)<.25,'unreachable step at '+deck.id);
      }
    };
    walk(1);
    assert.ok(Math.abs(s.groundY-deck.y)<.01 && Math.abs(s.n-n)>5 && Math.abs(s.n-n)<6.8,deck.id+' gate at '+[s.e,s.n,s.groundY,deck.y,Math.abs(s.n-n)]);
    walk(-1);
    assert.ok(Math.abs(s.n-n)>16 && Math.abs(s.groundY-terrain.walkHeight(e,s.n))<.01,deck.id+' return');
  }

  const old=motionChoice();
  const visible=frame.parent.visible;
  frame.parent.visible=true;
  try {
    setMotionChoice('reduce');
    city.updateRide(60,40,false);
    setMotionChoice('full');
    city.updateRide(60,40,true);
    city.updateRide(60,-3,false);
    frame.visible=false;
    city.updateRide(60,40,false);
    frame.visible=true;
    assert.deepEqual(poses(),start);
    city.updateRide(65,40,false);
    assert.ok(Math.abs(rim.rotation.z+Math.PI/6)<1e-8);
    for(const [i,center] of poses().entries()) assert.ok(center.distanceTo(start[(i+3)%36])<.001);
    city.updateRide(65,40,false);
    const stopped=poses();
    city.updateRide(20,40,false);
    assert.deepEqual(poses(),stopped);
    city.updateRide(1050,40,false);
    assert.ok(Math.abs(rim.rotation.z+Math.PI)<1e-8);
    city.updateRide(300,40,false);
    assert.deepEqual(poses(),start);
  } finally {
    setMotionChoice(old);
    frame.parent.visible=visible;
  }
}
