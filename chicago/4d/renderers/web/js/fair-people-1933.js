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
const retainDistance=195;
const body='anonymous_working_driver_1904';
function hash(id){
  let h=2166136261;
  for(const c of id)h=Math.imul(h^c.charCodeAt(0),16777619);
  h^=h>>>16; h=Math.imul(h,0x7feb352d);
  return (h^h>>>15)>>>0;
}

// East, north and height to look toward, relative to the path. Positions
// rounded from the corresponding plans in data/context/1933.json.
const sights = [
  ['Adler', 2570, -2279, 13], ['Sears', 1925, -2517, 25],
  ['Federal', 2371, -2726, 28], ['Sky Ride west', 1861, -2908, 54],
  ['Sky Ride east', 2421, -2902, 54], ['Jehol', 1855, -2975, 12],
  ['Electrical', 2359, -3035, 19], ['Carillon', 1952, -3088, 36],
  ['Sinclair', 1951, -3641, 8], ['Havoline', 2142, -3753, 37],
  ['Cyclone', 2114, -4087, 9], ['Bozo', 2195, -4373, 5],
  ['Flying Turns entrance', 2220, -4379, 6], ['Odditorium', 2232, -4527, 7],
  ['Flying Turns', 2266, -4361, 10], ['House of Tomorrow', 2364, -4851, 7],
  ['Maya Temple', 2344, -5297, 9], ['General Motors', 2507, -5343, 29],
  ['Travel and Transport', 2516, -5731, 20],
].map(([front,e,n,height]) => ({ front,e,n,height }));

const smooth=T.MathUtils.smoothstep;
const turn=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));
function lookout(e,n,yaw){
  let best=null, range=135;
  for(const q of sights){
    const x=q.e-e,y=q.n-n,d=Math.hypot(x,y);
    if(d<5||d>=range||d>32+3*q.height)continue;
    const angle=turn(Math.atan2(x,y)-yaw);
    if(Math.abs(angle)>1.6)continue;
    range=d;
    best={angle, pitch:-Math.min(.44,Math.atan2(q.height,d))};
  }
  return best;
}

function itinerary(person){
  const {path,speed,phase,circuit,companion}=person;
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
  // Blend headings across each joint without cutting the checked corners.
  for(const [i,s] of segments.entries()){
    const prev=segments[i-1],next=segments[i+1];
    s.enter=prev?turn(prev.yaw-s.yaw)/2:0;
    s.exit=next?turn(next.yaw-s.yaw)/2:0;
  }
  const sight=circuit && lookout(...path[0],segments[0].yaw);
  // Visitors sharing a circuit use the same clock offset by phase.
  // A pair on an out-and-back walk shares both the clock and phase.
  const pause=circuit?(sight?2.4+speed:0):3+phase*2;
  const ramp=pause ? .52 : 0;
  const traverse=length/speed+ramp,leg=traverse+pause;
  return (state,t)=>{
    const clock=t+(circuit?leg:2*leg)*phase;
    const lap=Math.floor(clock/leg),local=clock%leg;
    const back=!circuit && lap%2===1;
    // Integrate a linear speed ramp on either side of each stop.
    const left=traverse-local;
    const d=left<=0?length:local<ramp?speed*local*local/(2*ramp):
      left<ramp?length-speed*left*left/(2*ramp):speed*(local-ramp/2);
    const at=back?length-d:d;
    const s=segments.find(s=>at<=s.start+s.distance)??segments.at(-1);
    const along=at-s.start,f=along/s.distance;
    state.e=s.e+s.u*f;state.n=s.n+s.v*f;
    const blend=Math.min(.22,s.distance/2);
    state.yaw=s.yaw+(back?Math.PI:0)+s.enter*(1-smooth(along,0,blend))+
      s.exit*(1-smooth(s.distance-along,0,blend));
    state.walking=left>0;
    state.stride=ramp?smooth(Math.min(local,left),0,ramp):1;
    state.metres=lap*length+d;
    state.glance=state.pitch=state.gesture=0;
    if(sight){
      const look=smooth(-left,-.6,.85)*smooth(leg-local,0,.94);
      state.yaw+=sight.angle*.68*look;
      state.glance=sight.angle*.32*look;
      state.pitch=sight.pitch*look;
    }else if(!circuit){
      const side=(back?-1:1)*companion;
      if(companion){
        // Facing each other halfway through the turn, one speaks and
        // the other nods. Swap roles on the way back.
        const progress=Math.max(0,-left/pause);
        state.yaw+=side*Math.PI*.5*(smooth(progress,0,.31)+smooth(progress,.69,1));
        const chat=smooth(progress,.29,.44)*smooth(1-progress,.31,.48);
        if(side>0)state.gesture=.76*chat;
        else state.pitch=.16*chat*Math.sin(progress*22);
        const passing=(local+phase*9)%11;
        const glance=smooth(passing,0,.76)*smooth(2.5-passing,0,.9)*smooth(left,0,1)*smooth(local,0,1);
        state.glance=.68*side*glance;
        if(person.child)state.pitch-=.32*(glance+chat);
      }else{
        state.yaw+=(phase<.5?-1:1)*Math.PI*smooth(-left,.1,pause-.1);
      }
    }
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
      // Whole circuits are small compared to the fair. Skip distant ones
      // before evaluating their clock, heading, gaze or articulated pose.
      if(r.circuit && (Math.abs(eye.x-r.centerE)>retainDistance+r.radius || Math.abs(eye.z+r.centerN)>retainDistance+r.radius)){
        if(s.figure)clear(s);
        continue;
      }
      if(!present(r,minutes)){if(s.figure)clear(s);continue;}
      s.moving?.(s,time);
      const distance=Math.hypot(s.e-eye.x,s.n+eye.z);
      if(distance>(s.figure?retainDistance:177)){if(s.figure)clear(s);continue;}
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
      pose(time*(.92+(s.seed%17)/100)+(s.seed%71),s.metres/mesh.scale.y,s.walking&&!still,s.moving&&!still?s:null);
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
