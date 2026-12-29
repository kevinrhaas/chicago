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
import {admissionPaths1933} from '../renderers/web/js/fair-lines-1933.js';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const OUT=new URL('../renderers/web/js/fair-crowd-1933.js',import.meta.url);
const check=process.argv.includes('--check');
const {createContext}=await import('../renderers/web/js/context.js');
// Read the hand-surveyed outings without the extra circuits this tool writes.
const {fairStrollers1933}=await import('../renderers/web/js/fair-strollers-1933.js');
// T-4435: and the bridge, playground and camp people (fair-circuits-1933.js).
const {fairExtras1933,rowDistance1933,DRIVE_1933,loop1933,CHAIR_TOUR_1933}=await import('../renderers/web/js/fair-circuits-1933.js');
// T-4636: read the drawn courts and the buses' lanes.
const {Matrix4,Vector3,Box3}=await import('three');
const {circuit:busCircuit}=await import('../renderers/web/js/bus-service-1933.js');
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
// T-4636: a village court's floor (kind 'court') is ground to stand on, not an obstacle.
for(const r of [...city.routeFeatures(box).footprints,...city.decks])
  if(!r.moving&&r.kind!=='court'&&r.pts?.length>=3)index(r.pts,1.8,r.id);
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
for(const p of scene.anchors.concat(scene.spawn))index([[p.local_e,p.local_n]],3.4,p.id??'arrival');
for(const r of [...fairUshers1933,...fairVendors1933])index([[r.e,r.n]],2.7,r.id);
// T-4755. Keep a visitor-width gap from the entire swept file, including entry and exit.
for(const {booth,path} of admissionPaths1933())
  for(let i=1;i<path.length;i++)index([path[i-1],path[i]],2.05,booth);
// T-4597: a hand-surveyed walk is withdrawn when the ground under it has been rebuilt
// (a court laid out as lawn, a new stand on its line). Each surveyed walker is put to
// the same test tools/test_fair_strollers_1933.mjs makes, in its order; one that fails
// is left out of the fair (fair-strollers-1933.js reads `saturdayWithdrawn1933`) and
// out of this index, so the circuits laid below take the new ground instead.
const surveyed=fairStrollers1933({saturday:false});
const partyOf=id=>/^(stroll|circuit)_1933_\d+_\d+$/.test(id)?id.replace(/\d+$/,''):id;
const withdrawn=new Set();
{
  const first=new Map();
  for(const p of surveyed)if(p.circuit&&!first.has(p.path))first.set(p.path,p);
  for(const p of surveyed){
    if(p.stop||(p.circuit&&first.get(p.path)!==p))continue;
    const path=p.path??[[p.e,p.n]], margin=p.action==='sweep'?0:1.2;
    const ok=(e,n)=>{
      if(terrain.isWater(e,n)||Math.abs(field.sample(e,n)+p.dy-field.meta.max_m-.082)>=.01)return false;
      const tile=tiles.get(Math.floor(e/12)*10000+Math.floor(n/12));
      return !!tile?.paving.some(tri=>inside(e,n,tri))&&!tile.avoid.some(({pts,r,id})=>id!==p.id&&near(e,n,pts,r-margin));
    };
    let good=ok(...path[0]);
    for(let i=1;good&&i<path.length;i++){
      const [e,n]=path[i-1],[x,y]=path[i],steps=Math.ceil(Math.hypot(x-e,y-n)/.25);
      for(let k=1;good&&k<=steps;k++)good=ok(e+(x-e)*k/steps,n+(y-n)*k/steps);
    }
    if(!good){withdrawn.add(partyOf(p.id));continue;}
    if(p.path)for(let i=1;i<path.length;i++)index([path[i-1],path[i]],1.95,p.id);
    else index(path,p.action==='sweep'?3.15:1.95,p.id);
  }
}
const standing=p=>!withdrawn.has(partyOf(p.id));
for(const p of fairExtras1933({saturday:false})){
  const path=p.path??[[p.e,p.n]];
  if(p.path)for(let i=1;i<path.length;i++)index([path[i-1],path[i]],1.95,p.id);
  else index(path,p.action==='sweep'?3.15:1.95,p.id);
}
// T-4597: nobody is laid on a Go to stand either (data/goto/1933.json, tools/build_goto_places.mjs).
const goto=await read('goto/1933.json');
for(const p of goto.places)index([[p.e,p.n]],3.4,'goto:'+p.id);
// T-4597: where everyone laid so far is, for the landings' counts below.
const heads=[];
for(const p of [...surveyed.filter(standing),...fairExtras1933({saturday:false})])
  heads.push(p.path?p.path[Math.floor((p.phase??0)*(p.path.length-1))]:[p.e,p.n]);
for(const r of [...fairUshers1933,...fairVendors1933])heads.push([r.e,r.n]);
// So many points spread evenly round a closed path.
function headsOn(path,count){
  const cum=[0];
  for(let i=1;i<path.length;i++)cum.push(cum[i-1]+Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]));
  for(let j=0;j<count;j++){
    const at=(j+.5)/count*cum.at(-1);
    let i=1;while(i<cum.length-1&&cum[i]<at)i++;
    const f=(at-cum[i-1])/((cum[i]-cum[i-1])||1);
    heads.push([path[i-1][0]+(path[i][0]-path[i-1][0])*f,path[i-1][1]+(path[i][1]-path[i-1][1])*f]);
  }
}

// A quarter-metre walk of a candidate loop, with a little more margin than the test.
function clear(path,margin=1.05){
  const ok=(e,n)=>{
    if(terrain.isWater(e,n))return false;
    if(Math.abs(field.sample(e,n)+.082-field.meta.max_m-.082)>=.01)return false;
    const tile=tiles.get(Math.floor(e/12)*10000+Math.floor(n/12));
    if(!tile||!tile.paving.some(tri=>inside(e,n,tri)))return false;
    return !tile.avoid.some(({pts,r})=>near(e,n,pts,r-margin));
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
  // T-4661: the rides' own ground between the fence and the stands, crowded in the Koss panorama.
  [2112,-4140,85,'Midway rides and stands',44],
  [1977,-2228,46,'North Entrance plaza',16],
  [2349,-3140,60,'Electrical Group court',14],
];
// A standing place on the walks' paving, and one on open ground, each 0.9 m clear
// of every wall, lane, path and person indexed so far.
const spot=(e,n)=>{
  if(terrain.isWater(e,n)||Math.abs(field.sample(e,n)-field.meta.max_m)>=.01)return false;
  const tile=tiles.get(Math.floor(e/12)*10000+Math.floor(n/12));
  return !!tile?.paving.some(tri=>inside(e,n,tri))&&!tile.avoid.some(({pts,r})=>near(e,n,pts,r-1.05));
};
const driveRows=doc.batches.find(b=>b.id==='leif_eriksen').rows;
const driveOff=(e,n)=>rowDistance1933(driveRows,e,n);
const free=(e,n)=>{
  if(terrain.isWater(e,n)||Math.abs(field.sample(e,n)-field.meta.max_m)>=.01)return false;
  const tile=tiles.get(Math.floor(e/12)*10000+Math.floor(n/12));
  return !tile?.avoid.some(({pts,r})=>near(e,n,pts,r-1.05));
};
const r2=v=>Math.round(v*100)/100;
const SHOWS={e0:2160,e1:2340,n0:-4640,n1:-4380};
// T-4597. Each new piece draws from its own seeded sequence, so a change to one
// cannot shuffle another.
const sequence=seed=>()=>((seed=Math.imul(seed^seed>>>15,2246822507)+0x9e3779b9>>>0)/4294967296);
const hashOf=id=>{let h=2166136261;for(const c of String(id))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
const tileAt=(e,n)=>tiles.get(Math.floor(e/12)*10000+Math.floor(n/12));
// Where one person may stand: 'walk' on the paving, or 'drive' on the outer strip
// of Leif Eriksen Drive where visitors use it (L-1933-drive-strollers-4575).
const standKind=(e,n)=>{
  const d=driveOff(e,n);
  if(d<=6)return n<-3180&&n>-5710&&d>=DRIVE_1933.inner+.05&&free(e,n)?'drive':null;
  return spot(e,n)?'walk':null;
};
// Single standing people: site, ground, east, north and yaw.
const stands=[];
const stand=(site,kind,e,n,yaw)=>{
  index([[e,n]],1.95,'stand:'+stands.length);
  stands.push([site,kind,e,n,(Math.round(yaw)%360+360)%360]);
  heads.push([e,n]);
};
// The Midway as photographed (MIDWAY.md, "The crowd in the street photograph"):
// a packed crowd standing before Carter's entrance and ticket booth and the
// Two-Headed Baby, fewer before the Gulf monsters and the Odditorium. Each
// footprint's front is its long edge nearest the drive; the people stand in
// staggered rows a metre apart from the wall out to the vehicles' lanes, the
// rows nearest the front filled first (L-1933-midway-photo-crowd-4597).
// Footprint, then [people, where along the front from its south end they centre].
const SHOW_CROWD=[
  ['carters_mystery_show:1',[[42,.36],[10,.84]]],
  ['midway_show_fronts:1',[[25,.5]]],
  ['midway_show_fronts:2',[[10,.5]]],
  ['midway_show_fronts:3',[[18,.42]]],
];
for(const [id,groups] of SHOW_CROWD){
  const f=city.routeFeatures(box).footprints.find(r=>r.id===id);
  if(!f){console.warn('no footprint',id);continue;}
  const R=sequence(hashOf(id));
  let front=null;
  for(let k=0;k<f.pts.length;k++){
    const a=f.pts[k],b=f.pts[(k+1)%f.pts.length],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const off=driveOff((a[0]+b[0])/2,(a[1]+b[1])/2);
    if(len>6&&(!front||off<front.off))front={a,b,len,off};
  }
  let {a,b,len}=front;
  if(a[1]>b[1])[a,b]=[b,a];
  const u=[(b[0]-a[0])/len,(b[1]-a[1])/len], mid=[(a[0]+b[0])/2,(a[1]+b[1])/2];
  const o=driveOff(mid[0]+u[1]*2,mid[1]-u[0]*2)<front.off?[u[1],-u[0]]:[-u[1],u[0]];
  const places=[];
  for(let j=0;j<9;j++)for(let along=j%2?.9:.4;along<len-.3;along+=1){
    const out=.85+j*.87;
    const e=r2(a[0]+u[0]*along+o[0]*out+(R()-.5)*.08), n=r2(a[1]+u[1]*along+o[1]*out+(R()-.5)*.08);
    const kind=standKind(e,n);
    if(kind)places.push({e,n,kind,out,along,luck:R()});
  }
  const toWall=Math.atan2(-o[0],-o[1])*180/Math.PI;
  for(const [count,centre] of groups){
    const score=p=>p.out+Math.abs(p.along-centre*len)*.22+p.luck*1.4;
    for(const p of places.filter(p=>!p.taken).sort((p,q)=>score(p)-score(q)).slice(0,count)){
      p.taken=true;
      // Most look at the front; about one in six has turned to the street or a neighbour.
      const turn=R()<.17?(R()<.5?90:-90)+(R()-.5)*60:(R()-.5)*50;
      stand('Midway show fronts',p.kind,p.e,p.n,toWall+turn);
    }
  }
}
// Roller chairs in use (ROLLER-CHAIRS.md, "Chairs in use"): one long there-and-back
// loop on each main walk, kept for one pushed chair. Its two lanes lie
// CHAIR_TOUR_1933.radius either side of the axis; the chair is wider than a
// walker, so it keeps 0.2 m more from everything (L-1933-roller-chairs-in-use-4597).
const tourZones=[
  [1977,-2250,70,'North Entrance plaza'],
  [1965,-2620,170,'Avenue of Flags'],
  [2040,-3010,85,'Hall of Science court'],
  [1975,-3350,170,'General Exhibits boulevard'],
  [2350,-3140,100,'Electrical Group court'],
  [2420,-2750,160,'Court of States'],
  [2400,-2400,150,'Agricultural Building and Adler approach'],
  [2130,-4050,150,'Midway'],
  [2250,-4520,120,'Midway show fronts'],
  [2330,-4820,130,'Model homes walks'],
  [2470,-5450,160,'General Motors and Chrysler forecourts'],
  [2570,-5790,160,'Travel and Transport grounds'],
];
const tours=[];
{
  const R=sequence(4597), reach=CHAIR_TOUR_1933.radius, margin=1.05-.2;
  // The centre line alone, cheaply: both lanes and their bends are checked after.
  const lineClear=(e,n,x,y)=>{
    const steps=Math.max(1,Math.ceil(Math.hypot(x-e,y-n)/.5));
    for(let k=0;k<=steps;k++){
      const a=e+(x-e)*k/steps,b=n+(y-n)*k/steps,tile=tileAt(a,b);
      if(!tile?.paving.some(tri=>inside(a,b,tri))||tile.avoid.some(({pts,r})=>near(a,b,pts,r-margin+reach)))return false;
    }
    return true;
  };
  for(const [ze,zn,radius,site] of tourZones){
    let best=null;
    for(let attempt=0,found=0;attempt<900&&found<40;attempt++){
      const t=R()*2*Math.PI,r=radius*Math.sqrt(R()),e=ze+r*Math.cos(t),n=zn+r*Math.sin(t);
      if(!lineClear(e,n,e,n))continue;
      for(let k=0;k<12;k++){
        const h=k*Math.PI/12+R()*.05,u=Math.cos(h),v=Math.sin(h);
        let lo=0,hi=0;
        while(hi<48&&lineClear(e+u*hi,n+v*hi,e+u*(hi+3),n+v*(hi+3)))hi+=3;
        while(lo>-48&&lineClear(e+u*(lo-3),n+v*(lo-3),e+u*lo,n+v*lo))lo-=3;
        if(hi-lo<30||(best&&hi-lo<=best.length))continue;
        const axis=[e+u*(lo+reach),n+v*(lo+reach),e+u*(hi-reach),n+v*(hi-reach)].map(r2);
        if(!clear(loop1933(...axis,reach),margin))continue;
        best={length:hi-lo,axis};found++;
      }
    }
    if(process.env.CROWD_DEBUG)console.log('tour',site,best?.length);
    if(!best){console.warn('no chair tour at',site);continue;}
    const path=loop1933(...best.axis,reach);
    for(let i=1;i<path.length;i++)index([path[i-1],path[i]],1.95+.2,'tour:'+tours.length);
    tours.push([site,...best.axis]);
  }
}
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
    headsOn(path,Math.min(14,Math.round((2*best.length+5.65)/9)));
    made++;
  }
}
// T-4435: onlookers before the Midway's shows, where the bus and the rickshaws
// leave no room for a loop. Facing each front over 6 m long whose ground 3 m
// out is paving, three people stand 2.2 to 4.4 m out, clear as a loop's points
// are and 1.95 m from every path and each other (L-1933-saturday-crowd).
const watchers=[];
const fronts=city.routeFeatures(box).footprints.filter(r=>!r.moving&&r.pts?.length>=3&&r.pts.every(([e,n])=>e>SHOWS.e0&&e<SHOWS.e1&&n>SHOWS.n0&&n<SHOWS.n1));
fronts.sort((a,b)=>String(a.id).localeCompare(String(b.id))||a.pts[0][0]-b.pts[0][0]);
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
      heads.push([e,n]);
    }
  }
}
// T-4575 (round-7 audit: "the Midway is a broad empty concrete street"). Leif
// Eriksen Drive carries only the fair's own service vehicles, 2.4 m either side
// of its centreline (city-traffic-1933.js OFFICIAL_LANE), so visitors walk its
// two outer strips: loops whose lanes lie 4.1 and 5.9 m from the centreline,
// clear of the same walls, furniture, transit lanes and paths as a walk's loop
// (L-1933-drive-strollers-4575).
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
        headsOn(path,Math.max(2,Math.round((2*length+5.65)/11)));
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
  [2112,-4140,90,'Midway rides and stands',40,'walk'],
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
    for(const [x,y] of members){index([[x,y]],1.95,'knot:'+knots.length);heads.push([x,y]);}
    knots.push([site,kind,members]);
    made++;
  }
}
// T-4597, the phone. A phone in portrait sees a cone about 56 degrees wide, and
// the Light tier draws only its 60 nearest people as bodies, the ones in view
// first (crowd.js). Round 7 measured 15 to 29 bodies in view where a visitor
// lands, because the crowd lay evenly all round. So where a visitor is set
// down (the arrival, the scene's anchors and every Go to stand) parties are
// laid in the cone ahead, 3.6 to 30 m out and in sight of the stand, until it
// holds `want` people: knots, onlookers turned to what the stand looks at, and
// short loops across the view. The first 10 m straight ahead stay open
// (L-1933-landing-parties-4597).
const landings=[
  {id:'arrival',label:'North Entrance',e:scene.spawn.local_e,n:scene.spawn.local_n,yaw:scene.spawn.yaw_deg,want:50},
  ...scene.anchors.map(a=>({id:a.id,label:a.short??a.label??a.id,e:a.local_e,n:a.local_n,yaw:a.yaw_deg??0,want:42})),
  // The round-7 audit's stand on the Midway's east walk, looking at the show fronts.
  {id:'midway_street_view',label:'Midway show fronts',e:2238,n:-4480,yaw:214,want:42},
  ...goto.places.map(p=>({id:p.id,label:p.label,e:p.e,n:p.n,yaw:p.yaw_deg,of:p.of,want:26})),
].filter(l=>l.e>box.e0&&l.e<box.e1&&l.n>box.n0&&l.n<box.n1);
const CONE={half:26*Math.PI/180,near:3.6,far:30,count:30};
// No wall between two points (a footprint, a deck or a kiosk, sampled every 0.8 m).
const inSight=(e,n,x,y)=>{
  const steps=Math.ceil(Math.hypot(x-e,y-n)/.8);
  for(let k=1;k<steps;k++){
    const a=e+(x-e)*k/steps,b=n+(y-n)*k/steps;
    if(tileAt(a,b)?.avoid.some(({pts})=>pts.length>2&&inside(a,b,pts)))return false;
  }
  return true;
};
let landed=0;
for(const l of landings){
  const R=sequence(hashOf(l.id)), yaw=l.yaw*Math.PI/180;
  const inCone=([x,y])=>{
    const d=Math.hypot(x-l.e,y-l.n);
    if(d>CONE.count||d<1)return false;
    const t=Math.atan2(x-l.e,y-l.n)-yaw;
    return Math.abs(Math.atan2(Math.sin(t),Math.cos(t)))<CONE.half+.04;
  };
  let have=heads.filter(inCone).length;
  // A stand whose cone is mostly lawn, water or wall (the Hall of Science
  // court's north lawn) is tried again over a wider fan, 62 degrees each way,
  // so the walks beside the visitor carry the parties the view ahead cannot
  // (a Go to stand only when its cone holds under a third of its count).
  const fan=n=>n<320?CONE.half:62*Math.PI/180;
  for(let attempt=0;attempt<520&&have<(l.wide&&l.of?16:l.want);attempt++){
    if(attempt===320){
      if(have>=l.want*(l.of?.35:.6))break;
      const wide=([x,y])=>{
        const d=Math.hypot(x-l.e,y-l.n), t=Math.atan2(x-l.e,y-l.n)-yaw;
        return d>=1&&d<=CONE.count&&Math.abs(Math.atan2(Math.sin(t),Math.cos(t)))<fan(attempt)+.04;
      };
      have=Math.max(have,Math.round(heads.filter(wide).length*.6));
      l.wide=true;
    }
    const d=CONE.near+(CONE.far-CONE.near)*R()**1.35, t=(R()*2-1)*fan(attempt), h=yaw+t;
    const e=r2(l.e+d*Math.sin(h)), n=r2(l.n+d*Math.cos(h)), roll=R(), turn=R()*2*Math.PI, pick=R();
    if(d<10&&Math.abs(d*Math.sin(t))<1.3)continue;
    const kind=standKind(e,n);
    if(process.env.CROWD_DEBUG){l.why??={ground:0,sight:0,ok:0};if(!kind)l.why.ground++;else if(!inSight(l.e,l.n,e,n))l.why.sight++;else l.why.ok++;}
    if(!kind||!inSight(l.e,l.n,e,n))continue;
    if(roll<.2&&kind==='walk'){
      // A short loop across the view, 9 to 21 m long.
      const across=h+Math.PI/2+(pick-.5)*1.2, u=Math.sin(across), v=Math.cos(across);
      let lo=0,hi=0;
      while(hi<10.5&&clear(circuit(e+u*lo,n+v*lo,e+u*(hi+1.5),n+v*(hi+1.5))))hi+=1.5;
      while(lo>-10.5&&clear(circuit(e+u*(lo-1.5),n+v*(lo-1.5),e+u*hi,n+v*hi)))lo-=1.5;
      if(hi-lo<9)continue;
      const [x0,y0,x1,y1]=[e+u*lo,n+v*lo,e+u*hi,n+v*hi].map(r2), path=circuit(x0,y0,x1,y1);
      if(!clear(path))continue;
      for(let i=1;i<path.length;i++)index([path[i-1],path[i]],1.95,'landing:'+axes.length);
      axes.push([l.label,x0,y0,x1,y1]);
      const before=heads.length;
      headsOn(path,Math.min(14,Math.round((2*(hi-lo)+5.65)/9)));
      have+=l.wide?heads.length-before:heads.slice(before).filter(inCone).length;
    }else if(roll<.68){
      const size=pick<.45?2:pick<.82?3:4, rho=size===4?.72:.62, members=[];
      for(let k=0;k<size;k++){
        const a=turn+k*2*Math.PI/size, x=r2(e+rho*Math.cos(a)), y=r2(n+rho*Math.sin(a));
        if(standKind(x,y)!==kind)break;
        members.push([x,y,Math.round(Math.atan2(e-x,n-y)*180/Math.PI+360)%360]);
      }
      if(members.length<size)continue;
      for(const [x,y] of members){index([[x,y]],1.95,'knot:'+knots.length);heads.push([x,y]);}
      knots.push([l.label,kind,members]);
      have+=size;
    }else{
      // One or two onlookers side by side, turned to what the stand looks at.
      const to=l.of?Math.atan2(l.of[0]-e,l.of[1]-n):yaw, pair=pick<.6;
      const x=r2(e+.95*Math.cos(to)), y=r2(n-.95*Math.sin(to));
      if(pair&&standKind(x,y)!==kind)continue;
      stand(l.label,kind,e,n,to*180/Math.PI+(turn-Math.PI)*6);
      if(pair)stand(l.label,kind,x,y,to*180/Math.PI-(turn-Math.PI)*6);
      have+=pair?2:1;
    }
  }
  if(have>=l.want)landed++;
  if(process.env.CROWD_DEBUG)console.log('landing',l.id.padEnd(38),l.wide?'wide':'    ','have',have,'of',l.want,JSON.stringify(l.why??{}),Math.round(l.e),Math.round(l.n));
}
// T-4636 (round 10): the places round 9 built and left empty. The village courts, Jantzen's
// Beach and the North Bridge's two foot strips are not fair paving, so nobody above could be laid
// there. Each piece draws from its own seeded sequence and is laid after everyone else, so nothing
// above moves. What stands in a court or on the beach (tables, poles, tubs, kiosks, umbrellas) is
// read from the drawn mesh itself, 0.3 to 1.9 m over the ground (L-1933-places-peopled-4636).
const places=[];      // standing: site, ground, east, north, yaw, 'm' | 'f' | 'b' | 'g', party
const placeLoops=[];  // walking: site, ground, two turn centres, lane radius, walkers
const drawnThings=(e0,e1,n0,n1,floor)=>{
  const cells=new Map(), m=new Matrix4(), v=[0,1,2].map(()=>new Vector3());
  const put=(k,s)=>{if(!cells.has(k))cells.set(k,[]);cells.get(k).push(s);};
  const box3=new Box3(), want=new Box3(new Vector3(e0,floor-3,-n1),new Vector3(e1,floor+2.5,-n0));
  city.group.updateMatrixWorld(true);
  city.group.traverse(mesh=>{
    if(!mesh.isMesh||mesh.isSkinnedMesh||/:walk:|lake_shore_1933:sand|:lawn|ground|water|auto-liner/.test(mesh.name))return;
    const g=mesh.geometry,p=g.attributes.position;
    if(!g.boundingBox)g.computeBoundingBox();
    for(let i=0;i<(mesh.isInstancedMesh?mesh.count:1);i++){
      if(mesh.isInstancedMesh){mesh.getMatrixAt(i,m);m.premultiply(mesh.matrixWorld);}else m.copy(mesh.matrixWorld);
      if(!box3.copy(g.boundingBox).applyMatrix4(m).intersectsBox(want))continue;
      for(let j=0;j<(g.index?.count??p.count);j+=3){
        for(let k=0;k<3;k++)v[k].fromBufferAttribute(p,g.index?g.index.getX(j+k):j+k).applyMatrix4(m);
        const ce=(v[0].x+v[1].x+v[2].x)/3,cn=-(v[0].z+v[1].z+v[2].z)/3;
        if(ce<e0-12||ce>e1+12||cn<n0-12||cn>n1+12)continue;
        const y=field.sample(ce,cn)+.1,lo=Math.min(v[0].y,v[1].y,v[2].y),hi=Math.max(v[0].y,v[1].y,v[2].y);
        if(hi<y+.3||lo>y+1.9)continue;
        const tri=v.map(q=>[q.x,-q.z]);
        const xx=tri.map(q=>q[0]),yy=tri.map(q=>q[1]);
        if(Math.max(...xx)-Math.min(...xx)>60||Math.max(...yy)-Math.min(...yy)>60)continue;
        for(let x=Math.floor((Math.min(...xx)-1)/3);x<=Math.floor((Math.max(...xx)+1)/3);x++)
          for(let z=Math.floor((Math.min(...yy)-1)/3);z<=Math.floor((Math.max(...yy)+1)/3);z++)put(x*100000+z,tri);
      }
    }
  });
  return (e,n,r)=>!(cells.get(Math.floor(e/3)*100000+Math.floor(n/3))??[]).some(t=>near(e,n,t,r));
};
const peopleClear=(e,n)=>!tileAt(e,n)?.avoid.some(({pts,r})=>near(e,n,pts,r-1.05));
const buildings=doc.fair_districts.flatMap(d=>d.buildings);
{
  const bounds=pts=>[Math.min(...pts.map(p=>p[0])),Math.max(...pts.map(p=>p[0])),Math.min(...pts.map(p=>p[1])),Math.max(...pts.map(p=>p[1]))];
  const addStand=(site,ground,e,n,yaw,who,party)=>{
    index([[e,n]],1.95,'place:'+places.length);
    places.push([site,ground,e,n,(Math.round(yaw)%360+360)%360,who,party]);
  };
  const addLoop=(site,ground,axis,r,gap)=>{
    const path=loop1933(...axis,r), length=2*Math.hypot(axis[2]-axis[0],axis[3]-axis[1])+2*Math.PI*r;
    for(let i=1;i<path.length;i++)index([path[i-1],path[i]],1.95,'place loop:'+placeLoops.length);
    placeLoops.push([site,ground,...axis,r,Math.max(2,Math.round(length/gap))]);
  };
  // The longest straight run through a point, tried along the headings given.
  const longest=(ok,e,n,headings,most,least,r)=>{
    let best=null;
    for(const h of headings){
      const u=Math.cos(h),v=Math.sin(h);let lo=0,hi=0;
      const good=(a,b)=>along(loop1933(e+u*a,n+v*a,e+u*b,n+v*b,r),ok);
      if(!good(-.5,.5))continue;
      while(hi-lo<most&&good(lo,hi+1))hi++;
      while(hi-lo<most&&good(lo-1,hi))lo--;
      if(hi-lo>=least&&(!best||hi-lo>best.length))best={length:hi-lo,axis:[e+u*lo,n+v*lo,e+u*hi,n+v*hi].map(r2)};
    }
    return best&&along(loop1933(...best.axis,r),ok)?best:null;
  };
  const scatter=({site,ground,seed,point,ok,loops,knots:wantKnots,singles,facing,headings,most=22,least=7,gap=6,gates=[]})=>{
    const R=sequence(hashOf(seed)), r=.9;
    // Through each gate first: the way in and out is where a visitor sees them.
    for(const [e,n,hh] of gates){
      // Two abreast each way where the arch is wide, closer where it is narrow.
      const narrow=[r,.55].find(w=>longest(ok,e,n,hh,18,6,w));
      if(narrow)addLoop(site,ground,longest(ok,e,n,hh,18,6,narrow).axis,narrow,narrow<r?8:gap-1);
      else console.warn('no way through a gate of',site,e.toFixed(1),n.toFixed(1));
    }
    for(let made=0,t=0;made<loops&&t<1500;t++){
      const [e,n]=point(R);
      if(!ok(e,n))continue;
      const best=longest(ok,e,n,headings??Array.from({length:12},(_,k)=>k*Math.PI/12),most,least,r);
      if(best){addLoop(site,ground,best.axis,r,gap);made++;}
    }
    let party=0;
    for(let made=0,t=0;made<wantKnots&&t<6000;t++){
      const [e,n]=point(R),roll=R(),turn=R()*2*Math.PI,child=R();
      const size=roll<.4?2:roll<.8?3:4, rho=size===4?.72:.62, members=[];
      if(!ok(e,n))continue;
      for(let k=0;k<size;k++){
        const a=turn+k*2*Math.PI/size,x=r2(e+rho*Math.cos(a)),y=r2(n+rho*Math.sin(a));
        if(!ok(x,y))break;
        members.push([x,y,Math.atan2(e-x,n-y)*180/Math.PI]);
      }
      if(members.length<size)continue;
      members.forEach(([x,y,yaw],k)=>addStand(site,ground,x,y,yaw,k===2&&child<.5?(child<.25?'b':'g'):(k+made)%2?'m':'f',seed+':'+party));
      made++;party++;
    }
    for(let made=0,t=0;made<singles&&t<6000;t++){
      const [e,n]=point(R).map(r2),pair=R()<.45,turn=(R()-.5)*50;
      if(!ok(e,n))continue;
      const yaw=facing(e,n,R),a=yaw*Math.PI/180,x=r2(e+.9*Math.cos(a)),y=r2(n-.9*Math.sin(a));
      if(yaw==null)continue;
      const two=pair&&ok(x,y);
      addStand(site,ground,e,n,yaw+turn,made%2?'m':'f',null);made++;
      if(two){addStand(site,ground,x,y,yaw-turn,made%2?'m':'f',null);made++;}
    }
  };
  for(const [id,site,loops,wantKnots,singles] of [
    ['belgian_village_1933','Belgian Village',6,13,18],
    ['moroccan_village_1933','Moroccan Village',4,8,13]]){
    const record=buildings.find(b=>b.id===id), [e0,e1,n0,n1]=bounds(record.floor), floor=field.meta.max_m+.1;
    const things=drawnThings(e0-10,e1+10,n0-10,n1+10,floor);
    // On the court's own floor 0.5 m from anything drawn; past a gate, on the fair's walk.
    const ok=(e,n)=>inside(e,n,record.floor)?!terrain.isWater(e,n)&&things(e,n,.5)&&peopleClear(e,n)
      :spot(e,n)&&things(e,n,.5);
    const court=(e,n)=>inside(e,n,record.floor)&&ok(e,n);
    const solids=record.parts.filter(p=>!p.base_m&&p.height_m>2);
    // An onlooker turns to the nearest front between 1.6 and 5 m off.
    const facing=(e,n)=>{
      let best=null,d=5;
      for(const p of solids)p.pts.forEach(([a,b],i)=>{
        const [x,y]=p.pts[(i+1)%p.pts.length],u=x-a,v=y-b,t=Math.max(0,Math.min(1,((e-a)*u+(n-b)*v)/(u*u+v*v||1)));
        const q=Math.hypot(e-a-u*t,n-b-v*t);
        if(q>1.4&&q<d){d=q;best=Math.atan2(a+u*t-e,b+v*t-n)*180/Math.PI;}
      });
      return best;
    };
    const gates=record.parts.filter(p=>p.base_m).map(({pts})=>{
      const c=[0,1].map(k=>pts.reduce((s,p)=>s+p[k],0)/pts.length);
      return [...c,[0,1].map(k=>Math.atan2(pts[k+1][1]-pts[k][1],pts[k+1][0]-pts[k][0]))];
    });
    scatter({site,ground:id,seed:id,ok,loops,knots:wantKnots,singles,facing,gates,most:24,gap:5.5,
      point:R=>{for(;;){const q=[e0+(e1-e0)*R(),n0+(n1-n0)*R()];if(inside(...q,record.floor))return q;}}});
    if(process.env.CROWD_DEBUG){
      for(let n=n1;n>n0;n-=1.5){let row='';for(let e=e0;e<e1;e+=1)row+=!inside(e,n,record.floor)?' ':places.some(p=>Math.hypot(p[2]-e,p[3]-n)<.7)?'o':court(e,n)?'.':'#';console.log(row);}
    }
  }
  // Jantzen's Beach: along the sand and on the grass behind it, in summer clothes (no bathing
  // dress is in the wardrobe). Dry ground a metre over the lake, 0.6 m from anything drawn.
  {
    const e0=2552,e1=2624,n0=-2456,n1=-2322,things=drawnThings(e0,e1,n0,n1,field.meta.max_m);
    const level=field.meta.water_surface_m;
    const ok=(e,n)=>!terrain.isWater(e,n)&&field.sample(e,n)>level+1&&things(e,n,.6)&&peopleClear(e,n);
    // How far lakeward (east) the water is; the beach is what lies within 24 m of it.
    const shore=(e,n)=>{for(let d=0;d<=24;d+=1.5)if(field.sample(e+d*.94,n-d*.34)<level+.4)return d;return null;};
    scatter({site:'Jantzen’s Beach',ground:'jantzen_beach',seed:'jantzen_beach_1933',ok,loops:6,knots:16,singles:16,most:34,least:12,gap:6.5,
      point:R=>{for(let t=0;t<60;t++){const q=[e0+(e1-e0)*R(),n0+(n1-n0)*R()];if(shore(...q)!=null)return q;}return [e0,n0];},
      facing:(e,n,R)=>85+(R()-.5)*50});
  }
  // The North Bridge: the island buses keep the middle (each lane 1.83 m from the centre line, a
  // coach 1.34 m either side of that), and visitors the 3 m strip along each rail, as the guide
  // sends them (p. 208). Loops of two lanes, with people at the rail in the gaps between them.
  {
    const b=doc.north_bridge,[a,c]=b.axis,L=Math.hypot(c[0]-a[0],c[1]-a[1]),u=[(c[0]-a[0])/L,(c[1]-a[1])/L];
    const at=(s,z)=>[r2(a[0]+u[0]*s+u[1]*z),r2(a[1]+u[1]*s-u[0]*z)];
    const bus=busCircuit(true).map(([e,y])=>[e,-y]);
    const clearOfBus=(e,n)=>{for(let i=1;i<bus.length;i++)if(near(e,n,[bus[i-1],bus[i]],2.15))return false;return true;};
    for(const side of [1,-1]){
      let k=0;
      for(let s=side>0?-13:-9;s<L+8;k++){
        const run=[23,17,28,20][(k+(side>0?0:2))%4],axis=[...at(s,side*4.95),...at(Math.min(s+run,L+12),side*4.95)];
        if(loop1933(...axis,.5).every(p=>clearOfBus(...p))&&Math.hypot(axis[2]-axis[0],axis[3]-axis[1])>8){
          // Heading east on one strip and west on the other for those nearest the rail.
          placeLoops.push(['North Bridge','north_bridge_1933',...axis,.5,Math.round((2*run+3.1)/6.4)]);
        }
        const g=s+run+2.1;
        for(const [j,z,ds] of [[0,5.5,0],[1,5.5,.95]]){
          if(j&&(k+(side>0?0:1))%3===2)continue;
          const [e,n]=at(g+ds,side*z);
          if(g+ds<L+10)places.push(['North Bridge','north_bridge_1933',e,n,Math.round(Math.atan2(u[1]*side,-u[0]*side)*180/Math.PI+360+(j?12:-10))%360,(k+j)%2?'m':'f',null]);
        }
        s=g+3.2;
      }
    }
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
// T-4597: single standing people (the Midway's photographed crowd, onlookers
// where a visitor lands): site, ground, east, north and yaw.
export const saturdayStands1933 = [
${stands.map(a=>'  '+JSON.stringify(a)).join(',\n')},
];
// T-4597: hand-surveyed walkers withdrawn because their ground was rebuilt: an id,
// or a party's ids up to its last underscore (fair-strollers-1933.js).
export const saturdayWithdrawn1933 = ${JSON.stringify([...withdrawn])};
// T-4597: loops kept for one pushed roller chair each, as the axes above
// (fair-circuits-1933.js loop1933, CHAIR_TOUR_1933.radius).
export const saturdayChairTours1933 = [
${tours.map(a=>'  '+JSON.stringify(a)).join(',\n')},
];
// T-4636: the village courts, Jantzen's Beach and the North Bridge. Loops: site, ground, two
// turn centres, the lanes' radius and how many walk it. Standing: site, ground, east, north,
// yaw, who (m, f, or a child b, g) and their party.
export const placeLoops1933 = [
${placeLoops.map(a=>'  '+JSON.stringify(a)).join(',\n')},
];
export const placeStands1933 = [
${places.map(a=>'  '+JSON.stringify(a)).join(',\n')},
];
`;
if(check){
  const now=await readFile(OUT,'utf8').catch(()=>'');
  if(now!==text){console.error('fair-crowd-1933.js is stale: run node tools/fair_crowd_1933.mjs');process.exit(1);}
  console.log('fair-crowd-1933.js is current:',axes.length,'circuits,',watchers.length,'onlookers,',driveAxes.length,'drive circuits,',knots.length,'knots,',stands.length,'standing,',tours.length,'chair tours,',placeLoops.length,'court, beach and bridge walks,',places.length,'standing there');
}else{
  await writeFile(OUT,text);
  console.log('wrote',axes.length,'circuits over',zones.length,'zones,',watchers.length,'onlookers,',driveAxes.length,'drive circuits,',knots.length,'knots of',knots.reduce((s,k)=>s+k[2].length,0),'people,',stands.length,'standing,',tours.length,'chair tours;',placeLoops.length,'court, beach and bridge walks and',places.length,'standing there;',landed,'of',landings.length,'landings full;',withdrawn.size,'surveyed walks withdrawn');
}
city.dispose();
