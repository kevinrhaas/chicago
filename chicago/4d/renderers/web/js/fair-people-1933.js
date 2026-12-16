// SPDX-License-Identifier: GPL-3.0-or-later
// July 1 outings and shifts. Positions are illustrative, never identities.
// VISITORS.md records the period evidence and the operating assumptions.
import * as T from 'three';
import {reducedMotion} from './motion.js';
import {appearance,readStride,wardrobe} from './fair-wardrobe-1933.js';
import {fairStrollers1933} from './fair-strollers-1933.js';
import {fairUshers1933} from './fair-ushers-1933.js';
import {fairVendors1933} from './fair-vendors-1933.js';

const radians=Math.PI/180;
const body='anonymous_working_driver_1904';
function hash(id){
  let h=2166136261;
  for(const c of id)h=Math.imul(h^c.charCodeAt(0),16777619);
  h^=h>>>16; h=Math.imul(h,0x7feb352d);
  return (h^h>>>15)>>>0;
}

function itinerary(person){
  const {path,speed,phase}=person;
  if(!path)return null;
  let length=0;
  const segments=[];
  for(let i=1;i<path.length;i++){
    const [e,n]=path[i-1],u=path[i][0]-e,v=path[i][1]-n;
    const distance=Math.hypot(u,v);
    if(!distance)continue;
    segments.push({e,n,u,v,start:length,distance,yaw:Math.atan2(u,v)});
    length+=distance;
  }
  const traverse=length/speed,pause=1.8,leg=traverse+pause;
  return (state,t)=>{
    const clock=t+2*leg*phase;
    const back=clock%(2*leg)>=leg,local=clock%leg;
    const d=Math.min(traverse,local)*speed;
    const at=back?length-d:d;
    const s=segments.find(s=>at<=s.start+s.distance)??segments.at(-1);
    const f=(at-s.start)/s.distance;
    state.e=s.e+s.u*f;state.n=s.n+s.v*f;
    state.yaw=s.yaw+(back?Math.PI:0)+Math.PI*T.MathUtils.smoothstep(local,traverse+.15,leg-.15);
    state.walking=local<traverse;
    state.metres=d;
  };
}

function present(person,minutes){
  const {role}=person;
  // Lohr describes overnight litter collection as well as daylight
  // garden work. A smaller crew follows the closing Midway visitors.
  if(role==='grounds')return (minutes>=360 && minutes<870) ||
    ((minutes>=1380 || minutes<360) && hash(person.id)%2===0);
  if(role==='police')return true;
  const midway=/Midway|Carter|Paris|Heidelberg|Odditorium|Cyclone|Bozo|Lindy|Flying Turns/i.test(person.site);
  if(midway && !person.child && (minutes>=1320 || minutes<120)){
    const afterTen=(minutes+120)%1440;
    return afterTen<75+hash(person.site)%165;
  }
  if(role==='visitor')return minutes>=540 && minutes<1320;
  if(role==='guide')return minutes>=540 && minutes<1200;
  if(role==='ticket')return minutes>=525;
  return minutes>=525 && minutes<1320;
}

export function fairPeople1933({gltf,ground,detail='full',reduce=reducedMotion}){
  const outfit=wardrobe(readStride(gltf));
  const records=[...fairStrollers1933(),...fairUshers1933,...fairVendors1933];
  const group=new T.Group();group.name='1933 fair outings and staff';
  const states=records.map(person=>{
    const seed=hash(person.id);
    const height=person.height??((person.child?1.19:person.sex==='f'?1.63:1.73)+((seed>>>21)%17-8)*.01);
    const moving=itinerary(person);
    return {person,seed,height,style:appearance(person,seed),moving,e:person.e,n:person.n,
      yaw:person.yaw*radians,walking:false,metres:0,figure:null};
  });
  let time=0;
  function clear(s){
    s.figure?.dispose();s.figure=null;
  }
  function update(dt,camera,hhmm='09:15',tier=detail){
    if(!camera||!group.visible)return;
    const still=reduce();
    if(!still && Number.isFinite(dt))time+=Math.min(.25,Math.max(0,dt));
    const minutes=Number(hhmm.slice(0,2))*60+Number(hhmm.slice(3,5));
    const eye=camera.position;
    for(const s of states){
      const r=s.person;
      if(!present(r,minutes)){if(s.figure)clear(s);continue;}
      s.moving?.(s,time);
      const distance=Math.hypot(s.e-eye.x,s.n+eye.z);
      if(distance>(s.figure?195:177)){if(s.figure)clear(s);continue;}
      const light=distance>(tier==='light'?13:32)+(s.figure&&!s.light?5:0);
      if(!s.figure||s.light!==light){
        clear(s);
        s.light=light;
        s.figure=outfit.figure(r,s.style,light);
        const mesh=s.figure.mesh;
        mesh.name=r.id;
        mesh.userData.fairRole=r.role;
        mesh.userData.confidence='reconstructed';
        mesh.scale.setScalar(s.height/1.70);
        mesh.scale.x*=.94+((s.seed>>>8)%15)/100;
        group.add(mesh);
      }else if(still && s.staticPose){
        s.figure.mesh.castShadow=distance<54;
        s.figure.feet.visible=distance<25;
        continue;
      }
      const {mesh,pose}=s.figure;
      mesh.castShadow=distance<54;
      s.figure.feet.visible=distance<25;
      mesh.position.set(s.e,ground(s.e,s.n)+r.dy,-s.n);
      mesh.rotation.y=Math.PI-s.yaw;
      pose(time*(.92+(s.seed%17)/100)+(s.seed%71),s.metres/mesh.scale.y,s.walking&&!still);
      s.staticPose=still;
    }
  }
  return {group,records,states,update,dispose(){
    group.removeFromParent();states.forEach(clear);outfit.dispose();
  }};
}

// Share the portable-human cache with the scene. Only the anonymous
// skeleton and walk clip are used. No older clothing comes across.
export async function mountFairPeople1933({humans,ground,detail}){
  const gltf=await humans.assets.acquire(body,3);
  try{
    const layer=fairPeople1933({gltf,ground,detail});
    humans.group.add(layer.group);
    return layer;
  }finally{humans.assets.release(body,3);}
}
