// SPDX-License-Identifier: GPL-3.0-or-later
// T-4568. Seat membership is a function of the performance and the clock.
// Camera and detail are deliberately absent. Points here are world [x,y,z].
import { wildWestBents, WILD_WEST_ORIGIN, STAND } from './west-grounds-1893.js';
import { houseAt, minutes, WILD_WEST_SHOWS } from './wild-west-audience-1893.js';
import { gameOn, placer, tierDecks } from './ball-crowd-1871.js';
import { at, ARENA } from './florida-arena-1933.js';

const point = ([e,n],y) => [e,y,-n];
const mix = (a,b,t) => a.map((v,i) => v+(b[i]-v)*t);
const length = (a,b) => Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
const bearing = (a,b) => Math.atan2(b[0]-a[0],b[2]-a[2]);
const ahead = ([x,y,z],yaw,d,h=0) => [x+d*Math.sin(yaw),y+h,z+d*Math.cos(yaw)];
const clamp = x => Math.max(0,Math.min(1,x));
const ease = x => clamp(x)**2*(3-2*clamp(x));
const SPEED = 1.19;

// A row block shares its route up to the last turn. Order each party
// farthest seat first so the followers don't cross their companions.
function seating(name,seed) {
  const seats = [];
  const random = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  function row(a,b,yaw,path,spacing=.60) {
    const n = Math.floor(length(a,b)/spacing);
    const steps = [...path], times = [0];
    for (let i=1;i<steps.length;i++) {
      times.push(times[i-1]+length(steps[i-1],steps[i])/SPEED);
    }
    const route = {steps,times};
    const from = steps.at(-1);
    const [start,end] = length(from,a)<length(from,b) ? [a,b] : [b,a];
    for (let k=n;k>0;) {
      const size = Math.min(k,[1,1,2,2,2,3,4][Math.floor(random()*7)]);
      const phase = random(), rank = random(), party = seats.length;
      for(let j=0;j<size;j++) {
        const pos = mix(start,end,(--k+.5)/n);
        const foot = ahead(pos,yaw,.40,-.42);
        const right = Math.cos(yaw)*(start[0]-end[0])-Math.sin(yaw)*(start[2]-end[2])>0;
        const side = size===1 ? 0 : (j%2===0 && j+1<size)===right ? 1 : -1;
        const id = seats.length;
        seats.push({id,pos,yaw,route,foot,party,side,phase,rank,delay:j*.90,
          duration:times.at(-1)+length(from,foot)/SPEED,
          dress:Math.floor(random()*4),palette:Math.floor(random()*12),
          scale:.96+.08*random(),seed:random(),snack:random()});
      }
    }
  }
  // Ingress and egress use the same prefix in opposite directions.
  function finish() {
    // Reserve time between parties sharing an entrance. Otherwise two
    // unrelated groups with similar arrival times walk inside one another.
    // The shortest exit window is 30 min, including the longest route.
    const lanes=new Map();
    for(const p of seats) {
      const lane=p.route.steps[0].join('/');
      if(!lanes.has(lane)) lanes.set(lane,[]);
      lanes.get(lane).push(p);
    }
    const byArrival=(a,b)=>a.rank-b.rank || a.delay-b.delay;
    for(const lane of lanes.values()) {
      const gap=Math.min(.81/1550,.94/lane.length);
      let head=0;
      lane.sort(byArrival);
      for(let i=0;i<lane.length;i++) {
        const p=lane[i];
        if(!p.delay) head=i;
        p.rank=p.rank*(1-gap*lane.length)+head*gap;
      }
    }
    seats.sort(byArrival);
    let travel=0;
    for (const p of seats) travel=Math.max(travel,p.duration+p.delay+3);
    return {name,seats,travel};
  }
  return {row,finish};
}

export async function wildStand(ground,pause) {
  const {e,n}=WILD_WEST_ORIGIN, y=ground(e,n);
  const {steps,rise,first,depth}=STAND, edges=wildWestBents();
  const stand=seating('wild',1893);
  const edge=(i,r,h)=>{const b=edges[i]; return [e+b.x+b.dx*r,y+h,-n+b.z+b.dz*r];};
  for(let i=0;i<edges.length-1;i++) {
    if(pause && i%6===0) await pause();
    const northWest=i<(edges.length-1)/2, dir=northWest?1:-1;
    // Walk round the open arena edge from its north entrance. Offset
    // lanes prevent the entire incoming house from sharing a single line.
    const lane=-1-(i%4)*.77, path=[];
    for(let k=northWest?0:edges.length-1;k!==i+(northWest?1:0);k+=dir) {
      const p=edge(k,lane,.04);
      if(!path.length) path.push([p[0],p[1],p[2]-8]);
      path.push(p);
    }
    for(let j=0;j<steps;j++) {
      const r=(j+.18)*depth/steps, h=first+rise*j/steps;
      const a=edge(i,r,h), b=edge(i+1,r,h), width=length(a,b);
      const yaw=bearing(mix(a,b,.5),mix(edge(i,r-1,h),edge(i+1,r-1,h),.5));
      const aisle=mix(a,b,.84/width);
      path.push(ahead(aisle,yaw,.40,-.42));
      if(j) stand.row(mix(a,b,1.46/width),mix(a,b,1-.12/width),yaw,path,.54);
    }
  }
  return stand.finish();
}

export function ballStand(doc,ground) {
  const stand=seating('ball',1871), P=placer(doc.placement);
  const decks=tierDecks(doc,ground);
  let deck=0;
  doc.tiers.forEach((t,ti)=>{
    const [[ax,ay],[bx,by]]=t.line;
    const w=Math.hypot(bx-ax,by-ay), u=(bx-ax)/w, v=(by-ay)/w;
    const xy=(s,d,h)=>point(P.at(ax+u*s+v*d,ay+v*s-u*d),h);
    const yaw=bearing(xy(0,0,0),xy(0,1,0)), base=decks[deck].y-t.z0;
    const ends=[0,...t.aisles,w], paths=t.aisles.map(s=>{
      // Enter beside the end of the stand, then along its field side.
      const gate=doc.gates[[1,0,0,2][ti]];
      const end=ti===1 ? -.7 : w+.7;
      return [point(P.at(...gate),base),xy(end,.94,base),xy(s,.94,base)];
    });
    for(let j=0;j<t.n;j++) {
      const y=decks[deck++].y, d=-(j+1)*t.tread+.20;
      paths.forEach((p,i)=>p.push(xy(t.aisles[i],d+.4,y)));
      for(let i=1;i<ends.length;i++) {
        stand.row(xy(ends[i-1]+.75,d,y+.45),xy(ends[i]-.75,d,y+.45),yaw,paths[Math.max(0,i-2)]);
      }
    }
  });
  return stand.finish();
}

export function floridaStand(y) {
  const stand=seating('florida',1933);
  const {rows,tread,rise,ring:{x0,z0,z1},outer}=ARENA;
  const p=(x,z,h=0)=>point(at(x,z),y+h);
  for(const side of [-1,1,0]) {
    const z=side===1?z1:z0;
    const path=[p(outer.x1+2,z-(side||-1)*.7),p(outer.x1-.65,z-(side||-1)*.7)];
    if(!side) path.push(p(x0+.65,z0+.7));
    for(let j=0;j<rows;j++) {
      const r=j*tread+.15, h=rise*(j+1);
      const seat=(s,d=r)=>side ? p(s,z+side*d,h) : p(x0-d,s,h);
      const start=side?outer.x1-.65:z0+.7;
      const yaw=bearing(seat(start),seat(start,r-1));
      path.push(ahead(seat(start),yaw,.4,-.42));
      stand.row(seat(start+(side?-.64:.64)),seat(side?x0-r+.16:z1+r-.24),yaw,path);
    }
  }
  return stand.finish();
}

export function wingsStand(record,ground) {
  const stand=seating('wings',19331);
  const datum=Math.max(...record.parts.flatMap(p=>p.pts).map(([e,n])=>ground(e,n)));
  const paths=[[],[],[]];
  let previous=.43;
  for (const [tier,{pts:[a,b,c,d],height_m:h}] of record.parts.entries()) {
    const rows=tier===3?6:8;
    for(let j=0;j<rows;j++) {
      const y=datum+previous+(h-previous)*(j+1)/rows;
      const t=(j+1-(tier===3 && j===rows-1 ? .50 : .23))/rows;
      const l=point(mix(a,d,t),y), r=point(mix(b,c,t),y), w=length(l,r);
      const yaw=bearing(l,point(mix(a,d,t-.1),y));
      paths.forEach((path,i)=>{
        const aisle=ahead(mix(l,r,(i+1)/4),yaw,.4,-.42);
        if(!path.length) path.push(ahead(aisle,yaw,4,datum-aisle[1]));
        path.push(aisle);
      });
      for(let bank=0;bank<4;bank++) {
        stand.row(mix(l,r,bank/4+.65/w),mix(l,r,(bank+1)/4-.65/w),yaw,paths[Math.max(0,bank-1)]);
      }
    }
    previous=h;
  }
  return stand.finish();
}

// Illustrative fair hours. The ballpark and Buffalo Bill's use the existing
// game and performance calendars, including the fire override.
export function performanceAt(name,date,hhmm,ball) {
  const m=minutes(hhmm);
  if(m==null) return null;
  let share, hours;
  if(name==='wild') {
    hours=m<WILD_WEST_SHOWS.evening[0]?WILD_WEST_SHOWS.afternoon:WILD_WEST_SHOWS.evening;
    share=houseAt(hours===WILD_WEST_SHOWS.afternoon?'15:00':'21:00',date);
  } else if(name==='ball') {
    const game=gameOn(ball.doc,date);
    if(!game || ball.off()) return null;
    const [lo,hi]=ball.doc.tier_fill;
    share=clamp((game.share-lo)/(hi-lo));
    hours=[...ball.doc.hours.come,...ball.doc.hours.go].map(minutes);
  } else {
    if(!(date>='1933-05-27' && date<'1933-11-13')) return null;
    hours=name==='florida'?[540,570,1275,1305]:[600,650,1290,1320];
    share=name==='florida'?.71:.63;
  }
  if(!(share>0 && m>=hours[0] && m<hours[3])) return null;
  const [a,b,c,z]=hours, exiting=m>=c;
  return {share,exiting,seconds:(exiting?z-m:m-a)*60,window:(exiting?z-c:b-a)*60};
}

export function journey(p,age,exiting) {
  const {steps,times}=p.route;
  let j=1;
  while(j<times.length && times[j]<age) j++;
  const a=steps[j-1], b=steps[j]??p.foot, end=times[j]??p.duration;
  const t=clamp((age-times[j-1])/Math.max(.001,end-times[j-1]));
  const foot=mix(a,b,t);
  let yaw=bearing(a,b)+(exiting?Math.PI:0);
  const turn=target=>yaw+=Math.atan2(Math.sin(target-yaw),Math.cos(target-yaw))*ease((age-end+.30)/.55);
  if(j===times.length) turn(p.yaw);
  else if(t>.5) turn(bearing(b,steps[j+1]??p.foot)+(exiting?Math.PI:0));
  if(j>1 && t<=.5) {
    const prev=bearing(steps[j-2],a)+(exiting?Math.PI:0);
    yaw+=Math.atan2(Math.sin(prev-yaw),Math.cos(prev-yaw))*(1-ease((age-times[j-1]+.30)/.55));
  }
  const still=age-p.duration;
  return {pos:ahead(foot,yaw,-.40,.42),yaw,walk:1-ease((still+.16)/.50),
    cycle:(exiting?-1:1)*age/.98+p.seed,rise:1-ease((still-.38)/1.12),opacity:ease(age/1.4)};
}
