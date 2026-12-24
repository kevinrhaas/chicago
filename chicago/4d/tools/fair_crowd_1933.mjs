#!/usr/bin/env node
// T-4403: lay the extra July-Saturday circuits on the 1933 walks.
// Writes renderers/web/js/fair-crowd-1933.js; --check compares instead.
// Every candidate is held to the clearances tools/test_fair_strollers_1933.mjs
// asks of the hand-surveyed circuits: on the rendered paving every quarter
// metre, clear of walls, furniture, transit, stops, staff and earlier paths.
// The routes are reconstructions (liberty L-1933-saturday-crowd); see
// docs/RESEARCH/worlds-fairs/1933/VISITORS.md, "A July Saturday".
import {readFile,writeFile} from 'node:fs/promises';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';
import {fairUshers1933} from '../renderers/web/js/fair-ushers-1933.js';
import {fairVendors1933} from '../renderers/web/js/fair-vendors-1933.js';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const OUT=new URL('../renderers/web/js/fair-crowd-1933.js',import.meta.url);
const check=process.argv.includes('--check');
const {createContext}=await import('../renderers/web/js/context.js');
const {midwayStringPoles1933}=await import('../renderers/web/js/show-fronts-1933.js');
// Read the hand-surveyed outings without the extra circuits this tool writes.
const {fairStrollers1933}=await import('../renderers/web/js/fair-strollers-1933.js');
// T-4435: and the bridge, playground and camp people (fair-circuits-1933.js).
const {fairExtras1933,rowDistance1933,DRIVE_1933}=await import('../renderers/web/js/fair-circuits-1933.js');
const dataBase=new URL('../data/',import.meta.url);
const read=async name=>JSON.parse(await readFile(new URL(name,dataBase)));
const scene=await read('scenes/1933.json'), doc=await read('context/1933.json');
const field=await loadHeightfield(scene.terrain_epoch);
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,
  isWater:(e,n)=>!field.contains(e,n)||field.sample(e,n)<=field.meta.water_surface_m};
const original=globalThis.fetch;
let city;
try{
  globalThis.fetch=async url=>new Response(await readFile(url));
  city=await createContext({sceneId:'1933',dataBase,terrain,detail:'light'});
}finally{globalThis.fetch=original;}

// The same 12 m tile index as the stroller test.
const tiles=new Map();
function bucket(x,y){
  const key=x*10000+y;
  if(!tiles.has(key))tiles.set(key,{paving:[],avoid:[]});
  return tiles.get(key);
}
function index(pts,r,id){
  const xx=pts.map(p=>p[0]), yy=pts.map(p=>p[1]);
  const x0=Math.floor((Math.min(...xx)-r)/12),x1=Math.floor((Math.max(...xx)+r)/12);
  const y0=Math.floor((Math.min(...yy)-r)/12),y1=Math.floor((Math.max(...yy)+r)/12);
  for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){
    const tile=bucket(x,y);
    if(id)tile.avoid.push({pts,r,id});
    else tile.paving.push(pts);
  }
}
function inside(e,n,pts){
  let yes=false;
  for(let i=0;i<pts.length;i++){
    const [a,b]=pts[i], [x,y]=pts[(i+1)%pts.length];
    if((b>n)!==(y>n)&&e<a+(x-a)*(n-b)/(y-b))yes=!yes;
  }
  return yes;
}
function near(e,n,pts,r){
  if(pts.length>2&&inside(e,n,pts))return true;
  for(let i=0;i<pts.length;i++){
    const [a,b]=pts[i], [x,y]=pts[(i+1)%pts.length],u=x-a,v=y-b;
    const t=Math.max(0,Math.min(1,((e-a)*u+(n-b)*v)/(u*u+v*v||1)));
    if((e-a-u*t)**2+(n-b-v*t)**2<r*r)return true;
  }
  return false;
}
city.group.traverse(mesh=>{
  if(!mesh.name.startsWith('context:fair:walk:')||mesh.name.endsWith(':edging'))return;
  const g=mesh.geometry,p=g.attributes.position;
  const point=i=>[p.getX(i),-p.getZ(i),p.getY(i)];
  for(let j=0;j<g.index.count;j+=3){
    const tri=[0,1,2].map(k=>point(g.index.getX(j+k)));
    if(tri.every(p=>Math.abs(p[2]-field.meta.max_m-.082)<.001))index(tri,0);
  }
});
const box={e0:1400,e1:3400,n0:-7000,n1:-1900};
for(const r of [...city.routeFeatures(box).footprints,...city.decks])
  if(!r.moving&&r.pts?.length>=3)index(r.pts,1.8,r.id);
for(const [t,x,y,,yaw,,w,d] of doc.fair_furnishings){
  if(w){
    const a=yaw*Math.PI/180, c=Math.cos(a),s=Math.sin(a);
    index([[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>[x+(u*w*c+v*d*s)/2,y+(v*d*c-u*w*s)/2]),1.8,t);
  }else{
    const extra={bench:1.35,kiosk:2.2,awning:2.2,planter:.75,parasol:1.8,shrub:1.1}[t]??.45;
    index([[x,y]],extra+1.8,t);
  }
}
for(const p of city.fairTransit.places)index([[p.e,p.n]],5,p.id);
for(const {name,pts} of city.fairTransit.map.lines){
  if(name==='Sky Ride')continue;
  const r=name.startsWith('Rickshaw')?5.7:name.startsWith('Roller chair')?4.5:4.9;
  for(let i=1;i<pts.length;i++)index([pts[i-1],pts[i]],r,name);
}
index([[2360,-3277]],15,'miniature railroad');
// T-4575: the Midway's string-light poles (show-fronts-1933.js), as a wall is.
for(const [k,pair] of midwayStringPoles1933.entries())for(const [e,n] of pair)index([[e,n]],1.9,'string pole '+k);
for(const p of scene.anchors.concat(scene.spawn))index([[p.local_e,p.local_n]],3.4,p.id??'arrival');
for(const r of [...fairUshers1933,...fairVendors1933])index([[r.e,r.n]],2.7,r.id);
for(const p of [...fairStrollers1933({saturday:false}),...fairExtras1933({saturday:false})]){
  if(p.stop)continue;
  const path=p.path??[[p.e,p.n]];
  if(p.path)for(let i=1;i<path.length;i++)index([path[i-1],path[i]],1.95,p.id);
  else index(path,p.action==='sweep'?3.15:1.95,p.id);
}

// A quarter-metre walk of a candidate loop, with a little more margin than the test.
function clear(path){
  const ok=(e,n)=>{
    if(terrain.isWater(e,n))return false;
    if(Math.abs(field.sample(e,n)+.082-field.meta.max_m-.082)>=.01)return false;
    const tile=tiles.get(Math.floor(e/12)*10000+Math.floor(n/12));
    if(!tile||!tile.paving.some(tri=>inside(e,n,tri)))return false;
    return !tile.avoid.some(({pts,r})=>near(e,n,pts,r-1.05));
  };
  if(!ok(...path[0]))return false;
  for(let i=1;i<path.length;i++){
    const [e,n]=path[i-1],[x,y]=path[i],steps=Math.ceil(Math.hypot(x-e,y-n)/.25);
    for(let k=1;k<=steps;k++)if(!ok(e+(x-e)*k/steps,n+(y-n)*k/steps))return false;
  }
  return true;
}
// Identical to fair-circuits-1933.js circuit().
function circuit(e,n,x,y){
  const h=Math.atan2(y-n,x-e), path=[];
  const bend=(a,b,angle)=>{for(let i=0;i<=6;i++){const t=angle+i*Math.PI/6;path.push([a+.9*Math.cos(t),b+.9*Math.sin(t)]);}};
  bend(x,y,h-Math.PI/2); bend(e,n,h+Math.PI/2);
  const start=[(path[0][0]+path.at(-1)[0])/2,(path[0][1]+path.at(-1)[1])/2];
  path.unshift(start); path.push(start);
  return path;
}

// Where the July crowd was thinnest in the model (east, north, radius, name).
const zones=[
  [2380,-5100,170,'South lawns, model homes to General Motors'],
  [2470,-5480,140,'General Motors and Chrysler forecourts'],
  [2560,-5800,150,'Travel and Transport grounds'],
  [2780,-6200,170,'South Entrance avenue'],
  [2150,-4050,140,'Midway and the amusement court'],
  [2240,-4500,120,'Midway show fronts'],
  [2330,-4780,110,'Model homes walks'],
  [2050,-3550,150,'Hall of Religion and Firestone'],
  [2000,-3300,130,'General Exhibits boulevard'],
  [2400,-2750,170,'Court of States and Federal Building'],
  [2420,-3150,150,'Electrical Group and Enchanted Island'],
  [2420,-2400,140,'Agricultural Building and Adler approach'],
  [1960,-2550,130,'Avenue of Flags'],
  [2040,-2950,120,'Hall of Science court'],
  // T-4435: the front doors and the Midway street (audit, round 4).
  [1958,-2282,58,'North Entrance plaza'],
  [1960,-2195,45,'North Entrance forecourt'],
  [1968,-2370,45,'Avenue of Flags at the North Entrance'],
  [1730,-2170,95,'Roosevelt Road to the Field Museum'],
  [2035,-3807,30,'Twenty-third Street gate court'],
  [2240,-4480,95,'Midway street before the shows'],
  [2140,-4080,70,'Midway north lawns'],
  [2250,-4660,45,'Midway south end'],
  // T-4445: the Midway's north end by the India parcel, still empty at eye level (audit, round 5).
  [2140,-3925,40,'Midway north end'],
  // T-4575: the round-7 audit's bare courts (a fifth entry is the zone's own limit of circuits).
  [2040,-3010,78,'Hall of Science court',40],
  [2238,-4480,62,'Midway street before the shows',30],
  [1977,-2228,46,'North Entrance plaza',16],
  [2349,-3140,60,'Electrical Group court',14],
];
let seed=4403;
const random=()=>((seed=Math.imul(seed^seed>>>15,2246822507)+0x9e3779b9>>>0)/4294967296);
const axes=[];
for(const [ze,zn,radius,site,limit=22] of zones){
  let made=0;
  for(let attempt=0;attempt<2600 && made<limit;attempt++){
    const a=random()*2*Math.PI, r=radius*Math.sqrt(random());
    const e=ze+r*Math.cos(a), n=zn+r*Math.sin(a);
    const tile=tiles.get(Math.floor(e/12)*10000+Math.floor(n/12));
    if(!tile?.paving.some(tri=>inside(e,n,tri)))continue;
    // Take the longest clear straight run through this point, 14 to 70 m.
    let best=null;
    for(let k=0;k<18;k++){
      const h=k*Math.PI/18+random()*.05, u=Math.cos(h), v=Math.sin(h);
      let lo=0, hi=0;
      while(hi<35 && clear(circuit(e+u*lo,n+v*lo,e+u*(hi+2),n+v*(hi+2))))hi+=2;
      while(lo>-35 && clear(circuit(e+u*(lo-2),n+v*(lo-2),e+u*hi,n+v*hi)))lo-=2;
      const length=hi-lo;
      if(length>=14 && (!best||length>best.length))best={length,axis:[e+u*lo,n+v*lo,e+u*hi,n+v*hi]};
    }
    if(!best)continue;
    const [x0,y0,x1,y1]=best.axis.map(v=>Math.round(v*100)/100);
    const path=circuit(x0,y0,x1,y1);
    if(!clear(path))continue;
    for(let i=1;i<path.length;i++)index([path[i-1],path[i]],1.95,'crowd:'+axes.length);
    axes.push([site,x0,y0,x1,y1]);
    made++;
  }
}
// T-4435: onlookers before the Midway's shows, where the bus and the rickshaws
// leave no room for a loop. Facing each front over 6 m long whose ground 3 m
// out is paving, three people stand 2.2 to 4.4 m out, clear as a loop's points
// are and 1.95 m from every path and each other (L-1933-saturday-crowd).
const watchers=[];
const SHOWS={e0:2160,e1:2340,n0:-4640,n1:-4380};
const fronts=city.routeFeatures(box).footprints.filter(r=>!r.moving&&r.pts?.length>=3&&r.pts.every(([e,n])=>e>SHOWS.e0&&e<SHOWS.e1&&n>SHOWS.n0&&n<SHOWS.n1));
fronts.sort((a,b)=>String(a.id).localeCompare(String(b.id))||a.pts[0][0]-b.pts[0][0]);
const spot=(e,n)=>{
  if(terrain.isWater(e,n)||Math.abs(field.sample(e,n)-field.meta.max_m)>=.01)return false;
  const tile=tiles.get(Math.floor(e/12)*10000+Math.floor(n/12));
  return !!tile?.paving.some(tri=>inside(e,n,tri))&&!tile.avoid.some(({pts,r})=>near(e,n,pts,r-1.05));
};
for(const f of fronts){
  let pts=f.pts.map(([e,n])=>[e,n]);
  const area=pts.reduce((s,[e,n],i)=>{const [x,y]=pts[(i+1)%pts.length];return s+e*y-x*n;},0);
  if(area<0)pts=pts.reverse();
  for(let k=0;k<pts.length;k++){
    const [a,b]=pts[k],[c,d]=pts[(k+1)%pts.length],len=Math.hypot(c-a,d-b);
    if(len<=6)continue;
    const u=[(c-a)/len,(d-b)/len],o=[u[1],-u[0]],mid=[(a+c)/2,(b+d)/2];
    const probe=[mid[0]+o[0]*3,mid[1]+o[1]*3], ptile=tiles.get(Math.floor(probe[0]/12)*10000+Math.floor(probe[1]/12));
    if(!ptile?.paving.some(tri=>inside(...probe,tri)))continue;
    for(const [along,far,close] of [[-1.3,3.6,2.4],[0,4.4,3.0],[1.3,3.4,2.2]]){
      // Nearer the front where the bus lane leaves only a narrow strip.
      const at=out=>[mid[0]+u[0]*along+o[0]*out,mid[1]+u[1]*along+o[1]*out].map(v=>Math.round(v*100)/100);
      const [e,n]=spot(...at(far))?at(far):at(close);
      if(!spot(e,n))continue;
      const yaw=Math.round(Math.atan2(-o[0],-o[1])*180/Math.PI+360)%360;
      index([[e,n]],1.95,'watch:'+watchers.length);
      watchers.push(['Midway show fronts',e,n,yaw]);
    }
  }
}
// T-4575 (round-7 audit: "the Midway is a broad empty concrete street"). Leif
// Eriksen Drive carries only the fair's own service vehicles, 2.4 m either side
// of its centreline (city-traffic-1933.js OFFICIAL_LANE), so visitors walk its
// two outer strips: loops whose lanes lie 4.1 and 5.9 m from the centreline,
// clear of the same walls, furniture, transit lanes and paths as a walk's loop
// (L-1933-drive-strollers-4575).
const driveRows=doc.batches.find(b=>b.id==='leif_eriksen').rows;
const driveOff=(e,n)=>rowDistance1933(driveRows,e,n);
const free=(e,n)=>{
  if(terrain.isWater(e,n)||Math.abs(field.sample(e,n)-field.meta.max_m)>=.01)return false;
  const tile=tiles.get(Math.floor(e/12)*10000+Math.floor(n/12));
  return !tile?.avoid.some(({pts,r})=>near(e,n,pts,r-1.05));
};
const onDrive=(e,n)=>{const d=driveOff(e,n);return d>=DRIVE_1933.inner&&d<=DRIVE_1933.outer&&free(e,n);};
function along(path,ok){
  if(!ok(...path[0]))return false;
  for(let i=1;i<path.length;i++){
    const [e,n]=path[i-1],[x,y]=path[i],steps=Math.ceil(Math.hypot(x-e,y-n)/.25);
    for(let k=1;k<=steps;k++)if(!ok(e+(x-e)*k/steps,n+(y-n)*k/steps))return false;
  }
  return true;
}
const driveAxes=[];
const r2=v=>Math.round(v*100)/100;
for(const [e0,n0,e1,n1] of driveRows){
  // From the General Exhibits group south to Travel and Transport; the Avenue
  // of Flags stretch is the roller chair's.
  if(Math.max(n0,n1)>-3180||Math.min(n0,n1)<-5710)continue;
  const L=Math.hypot(e1-e0,n1-n0),u=[(e1-e0)/L,(n1-n0)/L];
  const midway=(n0+n1)/2<-3800&&(n0+n1)/2>-4800;
  for(const side of [1,-1]){
    const at=s=>[e0+u[0]*s+side*DRIVE_1933.axis*u[1],n0+u[1]*s-side*DRIVE_1933.axis*u[0]];
    let s=1.5+random()*5;
    while(s+16<L-1.5){
      const length=Math.min(18+random()*24,L-1.5-s);
      const [a,b]=at(s).map(r2),[c,d]=at(s+length).map(r2);
      const path=circuit(a,b,c,d);
      if(along(path,onDrive)){
        for(let i=1;i<path.length;i++)index([path[i-1],path[i]],1.95,'drive:'+driveAxes.length);
        driveAxes.push(['Leif Eriksen Drive',a,b,c,d]);
        s+=length+(midway?3+random()*6:10+random()*22);
      }else s+=5;
    }
  }
}
// T-4575: knots of two to four people standing together, facing one another:
// on the walks of the courts the audit found bare, on the drive's outer strips
// before the Midway shows, and on the Field Museum's lawns (where the crowd
// "walks in one single-file line"). Each stands as an onlooker does: on its
// paving, strip or grass, 0.9 m from every wall, lane, path and other knot
// (L-1933-standing-knots-4575).
const roads=doc.batches.filter(b=>b.id!=='illinois_central').map(b=>({half:b.width_m/2,rows:b.rows}));
const paved=(e,n)=>!!tiles.get(Math.floor(e/12)*10000+Math.floor(n/12))?.paving.some(tri=>inside(e,n,tri));
const ground={
  walk:spot,
  drive:(e,n)=>{const d=driveOff(e,n);return d>=DRIVE_1933.inner+.25&&d<=DRIVE_1933.outer-.2&&free(e,n);},
  lawn:(e,n)=>free(e,n)&&!paved(e,n)&&!roads.some(r=>rowDistance1933(r.rows,e,n)<r.half+2)
    &&[0,1,2,3,4,5,6,7].every(k=>!paved(e+1.3*Math.cos(k*Math.PI/4),n+1.3*Math.sin(k*Math.PI/4))),
};
const knotZones=[
  [2238,-4480,75,'Midway street before the shows',30,'walk'],
  [2238,-4490,85,'Midway street before the shows',22,'drive'],
  [2140,-4060,80,'Midway north lawns',12,'walk'],
  [2040,-3010,80,'Hall of Science court',34,'walk'],
  [2349,-3140,60,'Electrical Group court',12,'walk'],
  [1975,-2240,55,'North Entrance plaza',18,'walk'],
  [1968,-2560,150,'Avenue of Flags',14,'walk'],
  [2035,-3807,30,'Twenty-third Street gate court',6,'walk'],
  [2480,-5420,90,'General Motors and Chrysler forecourts',10,'walk'],
  [1715,-2195,34,'Field Museum north portico',10,'walk'],
  [1718,-2118,62,'Field Museum north lawn',10,'lawn'],
  [1770,-2195,24,'Field Museum east lawn',5,'lawn'],
  [1655,-2200,24,'Field Museum west lawn',5,'lawn'],
  // More on the lawn between Roosevelt Road and the museum walk, at every depth, so the
  // front no longer reads as one file of people along one walk.
  [1718,-2130,48,'Field Museum north lawn',18,'lawn'],
];
const knots=[];
for(const [ze,zn,radius,site,want,kind] of knotZones){
  const ok=ground[kind];
  let made=0;
  for(let attempt=0;attempt<3000 && made<want;attempt++){
    const a=random()*2*Math.PI, r=radius*Math.sqrt(random());
    const e=ze+r*Math.cos(a), n=zn+r*Math.sin(a), roll=random(), turn=random()*2*Math.PI;
    const size=roll<.45?2:roll<.82?3:4, rho=size===4?.72:.62;
    if(!ok(e,n))continue;
    const members=[];
    for(let k=0;k<size;k++){
      const t=turn+k*2*Math.PI/size, x=r2(e+rho*Math.cos(t)), y=r2(n+rho*Math.sin(t));
      if(!ok(x,y))break;
      // Facing the middle of the knot, clockwise degrees from north.
      members.push([x,y,Math.round(Math.atan2(e-x,n-y)*180/Math.PI+360)%360]);
    }
    if(members.length<size)continue;
    for(const [x,y] of members)index([[x,y]],1.95,'knot:'+knots.length);
    knots.push([site,kind,members]);
    made++;
  }
}
const text=`// SPDX-License-Identifier: GPL-3.0-or-later
// GENERATED by tools/fair_crowd_1933.mjs (T-4403). Do not edit by hand.
// Extra July-Saturday circuits on the 1933 walks, in metres east and north,
// each a site name and two turn centres as in fair-circuits-1933.js. The
// routes are reconstructions (L-1933-saturday-crowd).
export const saturdayAxes1933 = [
${axes.map(a=>'  '+JSON.stringify(a)).join(',\n')},
];
// T-4435: onlookers standing before the Midway's shows (site, east, north, yaw).
export const saturdayWatchers1933 = [
${watchers.map(a=>'  '+JSON.stringify(a)).join(',\n')},
];
// T-4575: circuits on the outer strips of Leif Eriksen Drive, as the axes above.
export const saturdayDrive1933 = [
${driveAxes.map(a=>'  '+JSON.stringify(a)).join(',\n')},
];
// T-4575: knots of people standing together: site, ground ('walk', 'drive' or
// 'lawn') and each member's east, north and yaw.
export const saturdayKnots1933 = [
${knots.map(a=>'  '+JSON.stringify(a)).join(',\n')},
];
`;
if(check){
  const now=await readFile(OUT,'utf8').catch(()=>'');
  if(now!==text){console.error('fair-crowd-1933.js is stale: run node tools/fair_crowd_1933.mjs');process.exit(1);}
  console.log('fair-crowd-1933.js is current:',axes.length,'circuits,',watchers.length,'onlookers,',driveAxes.length,'drive circuits,',knots.length,'knots');
}else{
  await writeFile(OUT,text);
  console.log('wrote',axes.length,'circuits over',zones.length,'zones,',watchers.length,'onlookers,',driveAxes.length,'drive circuits and',knots.length,'knots of',knots.reduce((s,k)=>s+k[2].length,0),'people');
}
city.dispose();
