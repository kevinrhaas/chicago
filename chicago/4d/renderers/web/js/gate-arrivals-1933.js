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
import {EDGES} from './edges-1933-data.js';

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
const BUS_IN=[[1652.5,-3916.6],[1674,-3915.6],[1683.4,-3910.6]];
const DECK_IN=[[1700.4,-3910.6],[1704.5,-3913.4],[1972,-3913.4],[1977.5,-3911.5]];
const DECK_OUT=[[1977.5,-3905.6],[1971,-3906.2],[1704.5,-3906.2],[1700.4,-3909.2]];
const BUS_OUT=[[1683.4,-3909.2],[1672,-3915.2],[1652.5,-3917.8]];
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
export function gateStretches1933(){
  const g=gateFrame();
  if(!g)return [];
  const stretches=[];
  // Arrivals take the turnstile lanes nearest the walk inside; those leaving
  // the exit gate at the fence opening's north end (x 0.45 to x0).
  // T-4575: four lanes in use (were three).
  for(const k of [1,3,5,7]){
    const x=g.lane(k);
    const cross=[g.at(x,-5.5),g.at(x,-2.2),g.at(x,2.2),g.at(x,3.6)];
    stretches.push({id:'in_'+k,way:'in',path:[...BUS_IN,...DECK_IN,...COURT_IN,...cross,...FAIR_IN]});
  }
  const x=(.45+g.x0)/2;
  const exit=[g.at(x,3.2),g.at(x,2.2),g.at(x,-2.2),g.at(x,-5.5)];
  stretches.push({id:'out',way:'out',path:[...FAIR_OUT,...exit,...COURT_OUT,...DECK_OUT,...BUS_OUT]});
  for(const s of stretches){s.path=s.path.map(([e,n])=>[r2(e),r2(n)]);s.length=measure(s.path);}
  return stretches;
}

// T-4575 (round-7 audit: "the 23rd St entrance has no arrival"): a steady
// stream, about one arrival every 5 s through the four lanes together and one
// leaving every 10 s, at a stroll of 1.15 to 1.4 m/s (was one every 11 s and 17 s).
export function gateArrivals1933(){
  const people=[];
  for(const s of gateStretches1933()){
    const every=s.way==='in'?20:10, count=Math.max(1,Math.round(s.length/(1.25*every)));
    for(let j=0;j<count;j++){
      const id='gate_1933_'+s.id+'_'+j, speed=1.15+((j*7+s.id.length*3)%11)*.025;
      people.push({id,site:'Twenty-third Street entrance',role:'visitor',action:'walk',oneWay:true,
        ends:GATE_ENDS_M,
        sex:(j+s.id.length)%3?'m':'f',child:j%9===4,dy:.082,path:s.path,phase:((j+.5)/count+(s.way==='in'?.13*s.id.charCodeAt(3):0))%1,speed,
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
const QUEUES=[
  ['west',[[1976.15,-3845.1],[1976.55,-3844.25],[1976.85,-3843.4],[1977.05,-3842.55],[1977.15,-3841.7],[1977.15,-3840.85],[1977.05,-3840.0]]],
  ['east',[[1980.15,-3862.7],[1980.55,-3861.85],[1980.85,-3861.0],[1981.05,-3860.15],[1981.15,-3859.3]]],
];
const WAITING=[[1957.2,-3858.4,3],[1972.6,-3871.6,2],[1958.4,-3877.2,4],[1973.6,-3831.6,3]];
export const GATE_BOOTHS_1933={west:[1974.18,-3845.25],east:[1978.2,-3862.8]};
export function gateQueues1933(){
  const people=[], site='Twenty-third Street entrance';
  const face=(e,n,x,y)=>Math.round(Math.atan2(x-e,y-n)*180/Math.PI+360)%360;
  for(const [booth,file] of QUEUES)for(const [i,[e,n]] of file.entries()){
    const [x,y]=i?file[i-1]:GATE_BOOTHS_1933[booth];
    people.push({id:'gate_1933_queue_'+booth+'_'+i,site,role:'visitor',action:'idle',queue:booth,
      sex:(i+booth.length)%3?'m':'f',dy:.05,e,n,yaw:face(e,n,x,y)});
  }
  for(const [k,[e,n,size]] of WAITING.entries())for(let i=0;i<size;i++){
    const t=k*1.3+i*2*Math.PI/size, x=r2(e+.66*Math.cos(t)), y=r2(n+.66*Math.sin(t));
    people.push({id:'gate_1933_wait_'+k+'_'+i,site,role:'visitor',action:'idle',waiting:k,
      sex:(i+k)%2?'f':'m',dy:.05,e:x,n:y,yaw:face(x,y,e,n)});
  }
  return people;
}
