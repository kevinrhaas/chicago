// SPDX-License-Identifier: GPL-3.0-or-later
// July 1 outings and shifts. Positions are illustrative, never identities.
// VISITORS.md records the period evidence and the operating assumptions.
import * as T from 'three';
import {reducedMotion} from './motion.js';
import {appearance,readStride,wardrobe,studyLook} from './fair-wardrobe-1933.js';
import {fairOutings1933} from './fair-parties-1933.js';
import {VISITOR_SHARE} from './fair-parties.js';
import {fairStrollers1933} from './fair-strollers-1933.js';
import {fairExtras1933} from './fair-circuits-1933.js'; // T-4435: bridges, play pieces, scouts
import {fairUshers1933} from './fair-ushers-1933.js';
import {gameStations1933,gameOperatorGesture1933,gameOperatorsOpen1933} from './game-stations-1933.js';
import {fairVendors1933} from './fair-vendors-1933.js';
import {gateArrivals1933,gateQueues1933,queuePlace1933} from './gate-arrivals-1933.js'; // T-4442: at the 23rd Street fence gate; T-4575: its ticket queues (T-4322: moving)
import {fairLines1933} from './fair-lines-1933.js';
import {lab,gapE,ALIKE_BODY_E} from './crowd-glance.js';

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
  ['Cyclone', 2116, -4118, 9], ['Bozo', 2195, -4373, 5],
  ['Flying Turns entrance', 2220, -4379, 6], ['Odditorium', 2232, -4527, 7],
  ['Flying Turns', 2266, -4361, 10], ['House of Tomorrow', 2364, -4851, 7],
  ['Maya Temple', 2344, -5297, 9], ['General Motors', 2507, -5343, 29],
  ['Travel and Transport', 2515, -5735, 20],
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
  if(person.open && !person.open(minutes))return false;
  const {role}=person;
  if(person.gesture)return gameOperatorsOpen1933(minutes/60);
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
  const records=[...fairStrollers1933(),...fairExtras1933(),...fairUshers1933,...fairVendors1933];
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

// Kevin, 2026-12-17 ("1933 people are a different blocky model, move to the
// main real people model"): the same July outings and posts, walked and
// stood by the shared crowd (crowd.js) on the portable people the 1893 fair
// uses. The bodies are the 1904 summer wardrobe's, as 1893 borrows them, and
// are dressed for 1933 at load (2026-12-18: skirts to the calf, lounge suits,
// felts and boaters, the women's own colours and small hats: human-hem.js,
// human-menswear.js, human-wear-1933.js); no resident's name or story travels
// with a dress. LIBERTIES.md L-1933-fair-people-dress.
const suit1933='glessner_john_j_1904', frock1933='ryan_kate_1904_cook';
const blouse1933='nelson_christine_1904_errand', worker1933='anonymous_working_driver_1904';
const men1933=[[suit1933,'corwith_charles_r'],[suit1933,'jones_fernando'],[suit1933,'mcbean_a_j_f'],
  [suit1933,'meyer_carl'],[suit1933,'bellas_t_h'],[suit1933,'borland_bruce'],[worker1933]];
// T-4607: a woman's body follows her hat in the study, because the crowd's shared body cannot change
// a hat's shape: a straw on the body that has one; a cloche or none on the body whose head is close.
// The 1904 lady's body (a short jacket, a wide picture hat) is no visitor's now.
const straws1933=[[blouse1933,'rothschild_mrs_m_m_c1900_may_dick'],[blouse1933,'shortall_john_l_c1900_ellen_downey']];
const aprons1933=[['ryan_kate_1904_cook','mcbirney_hugh_j_c1900_mary_cainey'],
  ['reynolds_mary_1904_maid','buckingham_e_c1900_anna_anderson']];
// Kevin 2026-12-18 ("there was a whole clothing study"): the body follows the clothing study (fair-wardrobe-1933.js studyLook): a
// man with a jacket (a suit, a uniform's tunic, a waiter's white coat) walks
// on the suit's body, a man in his shirtsleeves on the working man's.
function outfit1933(r,seed,look){
  if(r.child)return r.sex==='f'?['child_girl_1904','glessner_elizabeth']:['child_boy_1904','field_henry'];
  if(r.sex==='f'){
    if(r.role==='vendor'||r.role==='waiter')return aprons1933[seed%2];
    if(r.role==='visitor')return look.cap==='straw'?straws1933[(seed>>>7)%2]:[frock1933];
    return [blouse1933,'nelson_christine'];
  }
  if(!look.jacket)return [worker1933];
  const suits=men1933.filter(([a])=>a===suit1933);
  return r.role==='visitor'?suits[(seed>>>7)%suits.length]:[suit1933];
}

// T-4419: a visitor resting on a seat dresses as one strolling (fair-sitters-1933.js).
export function visitorDress1933(id,sex,child=false){
  const r={id,role:'visitor',sex,child}, seed=hash(id), look1933=studyLook(r,seed);
  const [asset_id,dress]=outfit1933(r,seed,look1933);
  return {asset_id,...(dress?{dress_of:'pa1904_'+dress}:{}),look1933};
}

// T-4390: what each post does with the hands (human-tasks.js), and the counter it is done at. A
// cleaner has a cloth on the worktop, a sweeper the broom; tickets go through a booth's window and
// a stand's packet over its counter to the customer opposite (both on one beat, `pair`); an
// operator sends off the cars, an usher or a guide shows visitors in, an officer stands his post.
export function staffTask1933(r,selling=new Map()){
  const counter=Number.isFinite(r.counter)?{counter:r.counter}:null;
  if(r.action==='sweep')return {task:'sweep'};
  if(r.action==='wipe')return {task:'wipe',site:counter};
  if(r.action==='sell')return r.role==='ticket'?{task:'sell_ticket',site:{...counter,window:true}}:
    {task:'serve',site:{...counter,...(selling.has(r.id)?{pair:r.id}:{})}};
  if(r.action==='guide')return {task:r.role==='operator'?'dispatch':r.role==='police'?'patrol':'usher'};
  const seller=r.role==='visitor'&&r.id.endsWith('_buyer')?selling.get(r.id.slice(0,-6)):null;
  return seller?{task:'buy',site:{counter:seller.counter+seller.dy-r.dy,pair:seller.id}}:null;
}

// T-4667. These are illustrative concession staff, not the uniformed
// dispatchers on the rides. Stand on the boards between the two shelves,
// turned towards the playing position in front of each counter.
function operators(games,ground) {
  if(!games)return [];
  const floor=ground && Math.max(...games.parts.flatMap(p=>p.pts.map(q=>ground(...q))))+.025;
  return gameStations1933(games).map(({id,xy})=>{
    const [e,n]=xy(-.715,-.974), [a,b]=xy(0,2.05);
    return {id,site:'Midway games',role:'vendor',sex:hash(id)%2?'m':'f',e,n,
      yaw:Math.atan2(a-e,b-n)/radians,action:'guide',floor,
      gesture:gameOperatorGesture1933(games,id)};
  });
}

// T-4322 (People H37, round 11): seconds since the first reading, the clock a ticket queue moves by
// (gate-arrivals-1933.js queuePlace1933): real time, as the crowd walks, whatever the scene's hour does.
function watchClock(){
  let t0=null;
  return ()=>{const s=(globalThis.performance?.now?.()??Date.now())/1000;t0??=s;return s-t0;};
}
// T-4740: what a glance takes in of one in the study's dress: a woman's or a child's frock, a man's
// coat or shirt, his trousers and his hat. A small number each, and for each the numbers of those
// it would be taken for (crowd-glance.js `alike`, near colours as one).
const glances=new Map(),glanceParts=[],likes=[];
const toneOf=new Map();
function tone(hex){
  let c=toneOf.get(hex);
  if(!c){const k=new T.Color(hex);toneOf.set(hex,c=lab([k.r,k.g,k.b]));}
  return c;
}
function glance1933(look){
  const frock=look.sex==='f'||look.child, top=frock||look.jacket?look.cloth:look.shirt;
  const kind=frock?look.sex+(look.child?'c':''):look.cap, low=frock?look.cloth:look.trousers;
  const key=`${kind}|${top}|${low}`;
  let k=glances.get(key);
  if(k===undefined){
    glances.set(key,k=glances.size);
    const mine=glanceParts[k]={kind,top:tone(top),low:tone(low)};
    likes[k]=[k];
    for(let o=0;o<k;o++){
      const q=glanceParts[o];
      if(q.kind===kind&&gapE(q.top,mine.top)<ALIKE_BODY_E&&gapE(q.low,mine.low)<ALIKE_BODY_E){likes[k].push(o);likes[o].push(k);}
    }
  }
  return k;
}
/**
 * T-4740: each one's seed for the clothing study. Theirs is their id's, as before, but a visitor whose
 * dress a glance would take for somebody's near them (standing in reach, or on the same stretch of
 * walk) is dealt again, up to REDEAL times, and then keeps the draw with the fewest doubles. Staff
 * keep their uniforms. Nobody is moved or left out. In the records' order, so always the same.
 */
export const REDEAL=12, NEAR_CELL_M=5, WALK_CELL_M=8;
export function dealSeeds1933(records){
  // How many of a glance are about a cell, in a small table thrown away after (a clash only costs a redraw).
  const here=new Uint8Array(1<<20), slot=(c,g)=>(Math.imul(c,0x9e3779b1)^Math.imul(g+1,0x85ebca6b))>>>12;
  const at=(e,n)=>(Math.round(e/NEAR_CELL_M)+8192)*16384+Math.round(n/NEAR_CELL_M)+8192;
  const cells=[];
  return records.map(r=>{
    cells.length=0;
    if(r.path?.length>1){
      let last=-1;
      for(let i=1;i<r.path.length;i++){
        const [a,b]=r.path[i-1],[c,d]=r.path[i],k=Math.max(1,Math.ceil(Math.hypot(c-a,d-b)/WALK_CELL_M));
        for(let j=0;j<k;j++){const q=at(a+(c-a)*j/k,b+(d-b)*j/k);if(q!==last)cells.push(last=q);}
      }
    }else for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)cells.push(at(r.e+i*NEAR_CELL_M,r.n+j*NEAR_CELL_M));
    let best=0,least=Infinity,mine=0;
    for(let t=0;t<=(r.role==='visitor'?REDEAL:0);t++){
      const seed=t?hash(r.id+'~'+t):hash(r.id),g=glance1933(studyLook(r,seed));
      let n=0;
      for(const like of likes[g]){for(let q=0;q<cells.length;q++)n+=here[slot(cells[q],like)];if(n>=least)break;}
      if(n<least){least=n;best=seed;mine=g;}
      if(!n)break;
    }
    // (One standing is in their own cell; those round them look into it.)
    if(r.path?.length>1)for(const c of cells)here[slot(c,mine)]++;
    else here[slot(cells[4],mine)]++;
    return best;
  });
}
export function createFairPeople1933(hour,records,ground=null,{now=watchClock(),games=null}={}){
  // The South Side and explicitly supplied casts have their own numbers.
  const fair=records===undefined;
  if(fair)records=fairOutings1933([...fairStrollers1933(),...fairExtras1933(),...fairUshers1933,...fairVendors1933,...gateArrivals1933(),...gateQueues1933(),...fairLines1933()]);
  if(games)records=records.concat(operators(games,ground));
  const selling=new Map(records.filter(r=>r.action==='sell'&&r.role==='vendor').map(r=>[r.id,r]));
  const seeds=dealSeeds1933(records);
  const people=records.map((r,i)=>{
    const seed=seeds[i];
    const look1933=studyLook(r,seed);
    const [asset_id,dress]=outfit1933(r,seed,look1933);
    const row={person:'fair1933-'+r.id,asset_id,role:r.role,site:r.site,far:true,
      at:{e:r.e,n:r.n,heading_deg:r.yaw},...(dress?{dress_of:'pa1904_'+dress}:{}),look1933,record:r};
    if(r.path?.length>1){
      // A circuit is closed, so it is its own way back; an out-and-back
      // walk returns on the same stretch reversed. Parties keep one phase.
      // T-4442: a one-way stretch has no way back; it is walked again from its
      // start, dissolving in and out over `ends` metres at either end (crowd.js).
      Object.assign(row,{activity:'walk',kind:'stroll',path:r.path,
        returnPath:r.oneWay?null:r.circuit?r.path:[...r.path].reverse(),pace:r.speed??1,phase:r.phase,
        ...(r.walkingParty?{party:r.walkingParty}:{}),...(r.oneWay?{ends_m:r.ends}:{})});
      const es=r.path.map(p=>p[0]),ns=r.path.map(p=>p[1]);
      row.box=[Math.min(...es),Math.min(...ns),Math.max(...es),Math.max(...ns)];
    }else{
      const work=staffTask1933(r,selling);
      row.task=work?.task??null;
      if(work?.site)row.taskSite=work.site;
      if(r.gesture){row.taskSite={gesture:r.gesture};row.floor=r.floor;}
      // T-4390: one on a ride's stage stands on its boards, which the ground's reading leaves out
      // (the Flying Turns dispatcher stood in his platform to the knee).
      if(ground && r.dy>.15){let y;Object.defineProperty(row,'floor',{enumerable:true,get:()=>y??=ground(r.e,r.n)+r.dy});}
    }
    return row;
  });
  const near=(p,v)=>{
    if(!p.path)return Math.hypot(v.e-p.at.e,v.n-p.at.n);
    const [x0,y0,x1,y1]=p.box;
    const dx=Math.max(x0-v.e,0,v.e-x1),dy=Math.max(y0-v.n,0,v.n-y1);
    let best=Infinity;
    if(dx*dx+dy*dy>=best)return best;
    for(let i=1;i<p.path.length;i++){
      const [e,n]=p.path[i-1],u=p.path[i][0]-e,w=p.path[i][1]-n;
      const t=Math.max(0,Math.min(1,((v.e-e)*u+(v.n-n)*w)/(u*u+w*w||1)));
      best=Math.min(best,Math.hypot(v.e-e-u*t,v.n-n-w*t));
    }
    return best;
  };
  // T-4442: each dress's sex and age, so crowd.js can stand one in for another before the
  // variation kit has loaded (a dress worn across two bands says none).
  const bands={};
  for(const p of people){const b=(p.record.sex==='f'?'female':'male')+(p.record.child?':young':'');bands[p.asset_id]=p.asset_id in bands&&bands[p.asset_id]!==b?null:b;}
  return {
    assetIds:[...new Set(people.map(p=>p.asset_id))],
    bands,
    people,
    outdoors(v,within,limit){
      const h=hour()??9.25, minutes=Math.round(h*60)%1440;
      const found=[];
      let t=null;
      for(let p of people){
        if(p.box && (p.box[0]-v.e>within||v.e-p.box[2]>within||p.box[1]-v.n>within||v.n-p.box[3]>within))continue;
        if(!present(p.record,minutes))continue;
        // T-4322: one of a ticket queue stands where its turn has them now, or is away.
        if(p.record.line){
          const q=queuePlace1933(p.record.line,t??=now());
          if(!q.shown)continue;
          p={...p,at:{e:q.e,n:q.n,heading_deg:q.yaw},slot:q.slot};
        }
        const d=near(p,v);
        if(d<=within)found.push({...p,d,minute:minutes});
      }
      found.sort((a,b)=>a.d-b.d);
      // At the device ceiling leave the spare visitor slots free. Keep
      // each worker within the original reach and preserve nearest order.
      // Small nearest-person queries are already bounded.
      if(!fair || !(limit>=32))return found.slice(0,limit);
      let visitors=Math.floor(limit*VISITOR_SHARE);
      const out=[], omitted=new Set();
      for(let i=0;i<Math.min(limit,found.length);i++){
        const p=found[i];
        if(p.role==='visitor'){
          if(!visitors){
            if(p.party)omitted.add(p.party.id);
            continue;
          }
          visitors--;
        }
        out.push(p);
      }
      // A bent inside line can put one member a little further from
      // the eye. Drop the entire walking party at the visitor cutoff.
      return omitted.size ? out.filter(p=>!p.party || !omitted.has(p.party.id)) : out;
    },
  };
}
