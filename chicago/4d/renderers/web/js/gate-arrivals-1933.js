// SPDX-License-Identifier: GPL-3.0-or-later
// T-4442. Visitors coming and going at the 23rd Street entrance in the fence
// (edges-1933.js, tools/edges_1933.py GATES). Arrivals step off the free
// transfer bus from the Cermak Road "L" at the foot of the 23rd Street
// viaduct's stair, climb it, cross the Illinois Central on the viaduct, come
// down its ramp into the forecourt, cross the Inner Drive, pass the
// turnstiles and walk on through the gate's ticket court to the Walgreen
// luncheonette, where they go in. Those leaving come out of it and go back
// the same way through the exit gate, to the bus. Each walks one way, again
// and again: they come and go only at the two ends, inside the luncheonette's
// door and at the bus stop, dissolving over `ends` metres there (crowd.js
// placeRoute). Who, how many, their pace and every line are reconstructed
// (liberty L-1933-gate-arrivals-4442); the guide gives the entrance, the
// viaduct and the transfer bus (cermak-transfer-1933.js, surroundings-1933.js).
import {fairUshers1933} from './fair-ushers-1933.js';
import {EDGES} from './edges-1933-data.js';
import {chance} from './fair-parties.js';

const r2=v=>Math.round(v*100)/100;
// The fence opening's frame, as edges-1933.js draws it: x along the fence from
// gate.a, y across it, positive inside the fair.
function gateFrame(){
  const gate=(EDGES.gates??[])[0];
  if(!gate)return null;
  const [ae,an]=gate.a,[be,bn]=gate.b,L=Math.hypot(be-ae,bn-an),u=[(be-ae)/L,(bn-an)/L];
  const left=[-u[1],u[0]],out=left[0]<0?-1:1;
  const at=(x,y)=>[ae+u[0]*x+left[0]*y*out,an+u[1]*x+left[1]*y*out];
  const x0=3.2,x1=L-3.2,lanes=Math.max(4,Math.floor((x1-x0)/1.2)),pitch=(x1-x0)/lanes;
  // The clear part of a turnstile lane: past the pedestal, short of the next rail.
  const lane=k=>x0+k*pitch+.42+(pitch-.48)/2;
  return {at,L,x0,x1,lanes,lane};
}

// Fixed stretches (metres east and north). The viaduct deck is 14 m wide at
// n -3909.8 (surroundings-1933.js VIADUCTS); each way keeps to its right.
const BUS_IN=[[1652.5,-3917.35],[1674,-3915.6],[1683.4,-3910.6]];
// T-4886. The 1933 Kaufmann & Fabry panorama (LOC 2007663370) shows
// foot and motor traffic. On this reconstructed span the raised footways
// occupy offsets 4.8 to 6.6 m on each side, from curb to parapet. Fan out
// beyond the stair, and keep to the footway all the way down the east ramp.
function footway(side,offset){
  const n=-3909.8+side*offset;
  return [[1700.4,side<0?-3910.6:-3909.2],[1701.6,-3909.8+side*1.65],
    [1705.5,n-side*.52],[1707.4,n],[1975,n]];
}
const BUS_OUT=[[1683.4,-3909.2],[1672,-3914.8],[1652.5,-3916.15]];
// Across the forecourt, clear of the steel walk's stair, the booths and lamps.
const COURT_IN=[[1968.5,-3898],[1966.2,-3884],[1967.6,-3866],[1977.5,-3849]];
const COURT_OUT=[[1969.6,-3836],[1964.4,-3853],[1963.4,-3884],[1966.4,-3899]];
// Inside: the walk along the fence, the walk to the ticket court, through its
// west gap, across the court, out by its north gap and up to the luncheonette.
const FAIR_IN=[[1997.2,-3826.6],[1997.8,-3818.2],[2003.4,-3816.4],[2016.6,-3822.6],[2024.2,-3824.2],
  [2034.2,-3810.6],[2034.2,-3790.6],[2034,-3784],[2034.6,-3776],[2036.2,-3768],[2040,-3763.6],[2047.3,-3760],[2047.3,-3756.4],[2047.3,-3750.4]];
const FAIR_OUT=[[2048.3,-3750.4],[2048.3,-3756.4],[2048.3,-3759.6],[2041,-3764.6],[2037.4,-3768.6],
  [2035.8,-3776],[2035.3,-3784],[2035.6,-3790.4],[2035.6,-3811.2],[2025,-3826.2],[2016.2,-3824.6],[2003.2,-3818.6],[1996.2,-3820.4]];
// Inside the luncheonette's south door (fair-districts.js puts it at the
// middle bay, x 5.64 m along the 11.28 m wall): the stretch ends 6 m in, and
// at the bus stop each dissolves over the same 6 m (crowd.js `ends_m`).
export const GATE_ENDS_M=6;

function measure(path){
  let s=0;
  for(let i=1;i<path.length;i++)s+=Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]);
  return s;
}

/** The two stretches, each one way: `in` from the bus to the door, `out` back. */
export function gateStretches1933(offset=5.3){
  const g=gateFrame();
  if(!g)return [];
  const stretches=[];
  // Arrivals take the turnstile lanes nearest the walk inside; those leaving
  // the exit gate at the fence opening's north end (x 0.45 to x0).
  // T-4575: four lanes in use (were three).
  for(const k of [1,3,5,7]){
    const x=g.lane(k);
    const cross=[g.at(x,-5.5),g.at(x,-2.2),g.at(x,2.2),g.at(x,3.6)];
    stretches.push({id:'in_'+k,way:'in',path:[...BUS_IN,...footway(-1,offset),[1977,-3914.7],[1979,-3912.3],[1979,-3905],[1977,-3901.4],...COURT_IN,...cross,...FAIR_IN]});
  }
  const x=(.45+g.x0)/2;
  const exit=[g.at(x,3.2),g.at(x,2.2),g.at(x,-2.2),g.at(x,-5.5)];
  stretches.push({id:'out',way:'out',path:[...FAIR_OUT,...exit,...COURT_OUT,[1974.7,-3901.3],[1976.2,-3902.4],[1976.2,-3903.5],...footway(1,offset).reverse(),...BUS_OUT]});
  for(const s of stretches){s.path=s.path.map(([e,n])=>[r2(e),r2(n)]);s.length=measure(s.path);}
  return stretches;
}

// T-4575 (round-7 audit: "the 23rd St entrance has no arrival"): a steady
// stream, about one arrival every 5 s through the four lanes together and one
// leaving every 10 s, at a stroll of 1.15 to 1.4 m/s (was one every 11 s and 17 s).
export function gateArrivals1933(){
  const people=[];
  const inner=gateStretches1933(), outer=gateStretches1933(6.1);
  const incoming=inner.filter(s=>s.way==='in').length;
  for(const [lane,s] of inner.entries()){
    const every=s.way==='in'?20:10, count=Math.max(1,Math.round(s.length/(1.25*every)));
    // A pair, then a lone visitor. Every child follows an adult on the
    // parapet side. Interleave the four incoming streams and vary the gap
    // between parties. Equal lap times prevent overtaking in the stair.
    const files=s.way==='in'?incoming:1, slots=Math.ceil(2*count/3)*files;
    for(let j=0;j<count;j++){
      const id='gate_1933_'+s.id+'_'+j, order=j%3===1?1:0;
      const leader='gate_1933_'+s.id+'_'+(j-order);
      const pair=order===1 || (j%3===0 && j+1<count);
      const track=order ? outer[lane] : s;
      const slot=Math.floor(2*j/3)*files+lane%files;
      const lag=order*1.1;
      const phase=((slot+.35+.3*chance(leader))/slots-lag/s.length+1)%1;
      people.push({id,site:'Twenty-third Street entrance',role:'visitor',action:'walk',oneWay:true,
        ends:GATE_ENDS_M,
        ...(pair?{walkingParty:{id:leader,order,behind:lag,file:lag}}:{}),
        sex:(j+s.id.length)%3?'m':'f',child:j%9===4,dy:.082,path:track.path,phase,speed:s.length/(count*every),
        e:s.path[0][0],n:s.path[0][1],yaw:0,gate:s.way});
    }
  }
  return people;
}

// T-4575: the forecourt's two ticket booths (edges-1933.js, their windows on
// the east face) each have a file of buyers, the first at the window and the
// rest trailing north clear of the arrivals' lines; and four knots of people
// wait on the crushed stone for the rest of their party. Each is [east, north,
// yaw] with yaw clockwise from north. Reconstructed (L-1933-gate-queues-4575).
//
// T-4322 (People H37, round 11; the Mac check of 2026-12-27: "in 60 s nobody is
// served, steps up, leaves or joins"): the files move. The one at the window is
// served for a while (SERVE_S, a sale and the change counted out), turns away
// and goes off toward the turnstiles (`leave`, where they pass out of the
// picture into the arrivals' stream); the rest step up one place each, the
// nearest the window first and each a moment after the one ahead (STEP_S); and
// one more comes up from the forecourt (`come`, then `near`) to the tail. Each
// file has one buyer more than it has places, who is the one going off or
// coming up. queuePlace1933 says where each stands at a moment (seconds), as a
// place for the crowd to walk them to (crowd.js walks a stander from the place
// they had to the new one). Who, how long and every place are reconstructed
// (L-1933-gate-queues-4575); nothing is said.
const QUEUES=[
  ['west',[[1976.15,-3845.1],[1976.55,-3844.25],[1976.85,-3843.4],[1977.05,-3842.55],[1977.15,-3841.7],[1977.15,-3840.85],[1977.05,-3840.0]],
    {leave:[1978.9,-3846.6],near:[1976.55,-3838.95],come:[1974.6,-3838.6]}],
  ['east',[[1980.15,-3862.7],[1980.55,-3861.85],[1980.85,-3861.0],[1981.05,-3860.15],[1981.15,-3859.3]],
    {leave:[1982.6,-3861.9],near:[1981.25,-3858.2],come:[1979.65,-3856.8]}],
];
const WAITING=[[1957.2,-3858.4,3],[1972.6,-3871.6,2],[1958.4,-3877.2,4],[1973.6,-3831.6,3]];
export const GATE_BOOTHS_1933={west:[1974.18,-3845.25],east:[1978.2,-3862.8]};
/** T-4322: seconds at the window, in turn (each booth starts at its own place in the list). */
export const SERVE_S=Object.freeze([18,24,15,27,20,22,16,25]);
/** T-4322: one stepping up waits STEP_S.first_s, and each further back STEP_S.each_s more. */
export const STEP_S=Object.freeze({first_s:1.4,each_s:.55});
/** T-4322: the one served is at `leave` for leave_s, then gone; the one coming is at `come` for
 *  come_s, then at `near`, and takes the tail once the one there has stepped up (tail_s after). */
export const QUEUE_MOVES=Object.freeze({leave_s:5,come_s:2.5,tail_s:2.2,min_tail_s:5.5});
const face=(e,n,x,y)=>Math.round(Math.atan2(x-e,y-n)*180/Math.PI+360)%360;
// T-4755. Use the staffed sashes themselves as the control points. x is
// along the booth towards the paid side, y outward into the forecourt.
// Sanborn images 1 and 4 locate the booths, not the rail ends or queues.
// Keep the North approach and the middle of the viaduct passage for
// through traffic. The other three North windows stay open to walk-ups.
export function admissionLanes1933(){
  return [
    ['north_arc','north_entrance_booths_cash_1',1,4,1],
    ['north_drive','north_entrance_booths_cash_2',1,3,2],
    ['31st_north','entrance_31st_north_cash_0',1,3,4],
    ['31st_south','entrance_31st_south_cash_0',-1,4,6],
  ].map(([booth,key,side,size,offset])=>{
    const seller=fairUshers1933.find(p=>p.id==='post_'+key);
    const {e,n,yaw,site}=seller, a=yaw*Math.PI/180;
    const u=-side*Math.cos(a), v=side*Math.sin(a);
    const at=(x,y)=>[r2(e+x*u+y*Math.sin(a)),r2(n+x*v+y*Math.cos(a))];
    // At 31st Street the buyers wait alongside the booths instead of
    // trailing across the public walk. The two North files trail outward.
    const beside=booth.startsWith('31st');
    const place=i=>beside?at(-.93*i,1.25+.13*i):at(-.15*i,1.25+.93*i);
    const slots=Array.from({length:size},(_,i)=>place(i));
    const come=beside?at(-.93*size-.95,2.45):at(-1.55,1.25+.93*size+.5);
    return {booth,site,window:[e,n],offset,slots,leave:at(4.3,1.32),near:place(size),come,
      dy:.082,stile:at(2.48,1.29),u,v,side};
  });
}

/** A staffed window's file and the next buyer approaching its tail.
 * T-4755. Shared by the admission gates and the shorter show queues. */
export function queueVisitors1933({site,booth,window,slots,come,near,leave,offset=0,dy=.05}){
  const people=[], queue={booth,window,slots,come,near,leave,offset};
  for(let i=0;i<=slots.length;i++){
    // The one more than the places is away at first: listed where they come from.
    const [e,n]=i<slots.length?slots[i]:come;
    const [x,y]=i<slots.length?(i?slots[i-1]:window):slots.at(-1);
    people.push({id:'gate_1933_queue_'+booth+'_'+i,site,role:'visitor',action:'idle',queue:booth,
      sex:(i+booth.length)%3?'m':'f',dy,e,n,yaw:face(e,n,x,y),line:{...queue,index:i}});
  }
  return people;
}

export function gateQueues1933(){
  const people=[], site='Twenty-third Street entrance';
  for(const [b,[booth,slots,moves]] of QUEUES.entries()){
    people.push(...queueVisitors1933({site,booth,window:GATE_BOOTHS_1933[booth],slots,...moves,offset:b*3}));
  }
  for(const [k,[e,n,size]] of WAITING.entries())for(let i=0;i<size;i++){
    const t=k*1.3+i*2*Math.PI/size, x=r2(e+.66*Math.cos(t)), y=r2(n+.66*Math.sin(t));
    people.push({id:'gate_1933_wait_'+k+'_'+i,site,role:'visitor',action:'idle',waiting:k,
      sex:(i+k)%2?'f':'m',dy:.05,e:x,n:y,yaw:face(x,y,e,n)});
  }
  for(const lane of admissionLanes1933())people.push(...queueVisitors1933(lane));
  return people;
}

/**
 * T-4322: where one of a ticket queue (gateQueues1933's `line`) stands `t` seconds into the
 * watch: { e, n, yaw, shown, slot } (slot: their place in the file, 0 at the window; -1 going
 * off, -2 coming up; shown false while away). At t = 0 each stands where gateQueues1933 lists
 * them. Seeded by the booth only: the same on every load.
 */
export function queuePlace1933(line,t){
  const N=line.slots.length, M=N+1;
  const serve=k=>SERVE_S[((k+line.offset)%SERVE_S.length+SERVE_S.length)%SERVE_S.length];
  const tail=Math.max(QUEUE_MOVES.min_tail_s,STEP_S.first_s+STEP_S.each_s*(N-2)+QUEUE_MOVES.tail_s);
  // The watch starts with everyone in place: past the steps and the coming up of the turn under way.
  let u=Math.max(0,t)+tail+.1, k=0;
  const cycle=SERVE_S.reduce((a,b)=>a+b,0);
  k=Math.floor(u/cycle)*SERVE_S.length; u-=Math.floor(u/cycle)*cycle;
  while(u>=serve(k)){u-=serve(k);k++;}
  const c=((k+(N-line.index))%M+M)%M;
  const place=(q,yaw,slot,shown=true)=>({e:q[0],n:q[1],yaw,shown,slot});
  if(c===0){
    // Served: off toward the turnstiles, then out of the picture.
    const from=line.slots[0];
    return place(line.leave,face(from[0],from[1],line.leave[0],line.leave[1]),-1,u<QUEUE_MOVES.leave_s);
  }
  if(c===1&&u<tail){
    const q=u<QUEUE_MOVES.come_s?line.come:line.near, to=line.slots[N-1];
    return place(q,face(q[0],q[1],to[0],to[1]),-2);
  }
  // In the file: at slot s, come up from s + 1 once their moment in this turn has come.
  const s=N-c, moved=c===1||u>=STEP_S.first_s+STEP_S.each_s*s;
  const slot=moved?s:s+1, [e,n]=line.slots[slot];
  const [x,y]=slot?line.slots[slot-1]:line.window;
  return place([e,n],face(e,n,x,y),slot);
}
