// SPDX-License-Identifier: GPL-3.0-or-later
// T-4462. One anonymous performer, on the shared human skeleton used by
// the boat crews. The guide describes the act, not a particular performer,
// costume or routine. See L-1933-florida-arena-4411.
import * as THREE from 'three';
import { at, TANK } from './florida-arena-1933.js';
import { heldPose, PERIOD } from './florida-show-1933.js';
import { studyLook } from './fair-wardrobe-1933.js';

const X = 17.60, Z = 15.30, FLOOR = .035;
const [east,north] = at(X,Z);
const [frontE,frontN] = at(X,Z+1);
const heading = Math.atan2(frontE-east,frontN-north)*180/Math.PI;
const mix = (a,b,k) => a+(b-a)*k;

// Face across the tank, so the actor's left is arena +x. Transform a
// point on the snout through exactly the head pitch used by the animal.
// The shared hand solver expects metres from the feet, in the body frame.
export function handlerPose(time) {
  const a = heldPose(time);
  const c = Math.cos(a.lift), s = Math.sin(a.lift);
  const bend = a.grip*(1-.37*a.raise);
  function hand(side,along,height) {
    return [mix(side*.24,a.x+1.15+along*c-height*s-X,a.grip),
      mix(.92,a.y+.17+along*s+height*c-FLOOR,a.grip),
      mix(.19,a.z-Z,a.grip)];
  }
  const [e,n] = at(a.x+1.15+.1*c-.23*s,a.z);
  return {bend,lean:a.grip*(3+4*a.raise), gaze:[e,a.y+.17+.1*s+.23*c,-n], hands:{
    r:hand(-1,.265,.224), l:hand(1,.47,.005), axis:[c,s,0]
  }};
}

function makeHandler(humans,datum) {
  const id='florida-show-handler-1933';
  const look1933={...studyLook({id,role:'grounds',sex:'m'},1933),
    cap:null,shirt:0xe6d4ad,trousers:0x344657};
  const actor=humans.createActor({
    id, contract_version:1, scene:'1933', display:'shown', review_required:false,
    appearance:{asset_id:'anonymous_working_driver_1904',look1933},
    placement:{local_e:east,local_n:north,heading_deg:heading,anchor:'terrain'},
    behaviour:{state:'standing'},animation:{clip:'idle',loop:true,phase:.37},lod:{policy:'auto'},
    interaction:{opens:'none',selectable:false,radius_m:0},
    provenance:{grade:'reconstructed',liberty:'L-1933-florida-arena-4411',
      basis:'Anonymous performer in the Florida Show tank, Official Guide p. 123. Dress and movements inferred.'}
  },{identity:{kind:'extra',personId:null,person:null,profile:null,role:null}});
  actor.e=east; actor.n=north; actor.heading=heading;
  actor.standY=datum+FLOOR;
  actor.heightAt=()=>datum+FLOOR;
  actor.setState('standing');
  actor.place();
  humans.group.add(actor.root);
  return actor;
}

// Little crests from the tail strokes. One draw and no per-frame geometry
// changes. The second crest follows the first before the water settles.
function wake(datum) {
  const material=new THREE.MeshBasicMaterial({color:0xc0dbcc,transparent:true,depthWrite:false,side:THREE.DoubleSide});
  const mesh=new THREE.InstancedMesh(new THREE.RingGeometry(.934,1,32),material,4);
  mesh.name='florida-show:tail-ripples';
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const p=new THREE.Object3D();
  const [e,n]=at(15.43,15.8);
  mesh.position.set(e,datum+TANK.water+.009,-n);
  mesh.boundingSphere=new THREE.Sphere(new THREE.Vector3(),1.12);
  p.rotation.x=-Math.PI/2;
  return {mesh,update(time){
    const t=time%PERIOD;
    const elapsed=t-(t<11?6.6:11);
    let count=0;
    for(let i=0;i<4;i++){
      const u=(elapsed-i*.45)/2.15;
      if(u<0 || u>=1)continue;
      p.position.x=.04*i;
      p.scale.setScalar(.23+.81*u);
      p.updateMatrix();
      mesh.setMatrixAt(count++,p.matrix);
    }
    mesh.visible=count>0;
    mesh.count=count;
    material.opacity=.34*Math.max(0,Math.min(1,(3.5-elapsed)*1.7,elapsed*4));
    if(count)mesh.instanceMatrix.needsUpdate=true;
  },dispose(){mesh.removeFromParent();mesh.geometry.dispose();material.dispose();mesh.dispose();}};
}

export function createFloridaShow({humans,service,tier}) {
  const near=tier==='light'?50:80;
  let actor=null, water=null;
  function dispose(){
    actor?.root.removeFromParent();
    actor?.dispose(); actor=null;
    water?.dispose(); water=null;
  }
  function update(dt,camera) {
    const d=Math.hypot(east-camera.position.x,north+camera.position.z);
    if(!humans.shown || d>near+(actor?8:0)){if(actor)dispose();return;}
    if(!actor){
      actor=makeHandler(humans,service.showDatum);
      water=wake(service.showDatum);
      humans.group.add(water.mesh);
    }
    const time=service.showTime;
    const {bend,lean,gaze,hands}=handlerPose(time);
    // Scrub the shared crouch from the animal clock. A spectator arriving
    // midway through the act sees the grip immediately, even when paused.
    if(bend>0){
      if(!actor.posture)actor.setPosture('crouch',{seconds:0});
      actor.posture.w=actor.posture.to=bend;
    }else if(actor.posture)actor.setPosture('stand',{seconds:0});
    actor.lean=lean;
    actor.handsOn=hands;
    actor.life?.attend(new THREE.Vector3(gaze[0],service.showDatum+gaze[1],gaze[2]),.5);
    actor.update(dt,camera.position);
    water.update(time);
  }
  return {update,dispose,get actor(){return actor;}};
}
