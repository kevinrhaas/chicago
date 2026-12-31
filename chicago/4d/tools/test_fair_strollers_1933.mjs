#!/usr/bin/env node
// Keep the entire walking envelope clear, including the broom reach and
// unoccupied transit lanes. The 1933 crowd shares the routes in both tiers.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';
import {fairUshers1933} from '../renderers/web/js/fair-ushers-1933.js';
import {fairVendors1933} from '../renderers/web/js/fair-vendors-1933.js';
import {admissionPaths1933,showLines1933} from '../renderers/web/js/fair-lines-1933.js';
import {fairOutings1933} from '../renderers/web/js/fair-parties-1933.js';
import {fairStrollers1933} from '../renderers/web/js/fair-strollers-1933.js';
import {fairExtras1933,rowDistance1933,DRIVE_1933,loop1933,CHAIR_TOUR_1933} from '../renderers/web/js/fair-circuits-1933.js';
import {saturdayChairTours1933,saturdayStands1933,saturdayWithdrawn1933} from '../renderers/web/js/fair-crowd-1933.js';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const {createContext}=await import('../renderers/web/js/context.js');
const dataBase=new URL('../data/',import.meta.url);
const read=async name=>JSON.parse(await readFile(new URL(name,dataBase)));
const scene=await read('scenes/1933.json'), doc=await read('context/1933.json');
const field=await loadHeightfield(scene.terrain_epoch);
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,
  isWater:(e,n)=>!field.contains(e,n)||field.sample(e,n)<=field.meta.water_surface_m};
const original=globalThis.fetch;
const detail=process.argv.includes('--full')?'full':'light';
let city;
try{
  globalThis.fetch=async url=>new Response(await readFile(url));
  city=await createContext({sceneId:'1933',dataBase,terrain,detail});
}finally{globalThis.fetch=original;}

// Index the actual pavement triangles and obstacles together. Distances
// from the complete polylines are checked every quarter metre.
const tiles=new Map();
function bucket(x,y){
  const key=x*10000+y;
  if(!tiles.has(key))tiles.set(key,{paving:[],avoid:[]});
  return tiles.get(key);
}
function index(pts,r,id){
  const xx=pts.map(p=>p[0]), yy=pts.map(p=>p[1]);
  const entry={pts,r,id,e0:Math.min(...xx)-r,e1:Math.max(...xx)+r,n0:Math.min(...yy)-r,n1:Math.max(...yy)+r};
  const x0=Math.floor(entry.e0/12),x1=Math.floor(entry.e1/12);
  const y0=Math.floor(entry.n0/12),y1=Math.floor(entry.n1/12);
  for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){
    const tile=bucket(x,y);
    if(id)tile.avoid.push(entry);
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
// Half a million positions are checked against everything near them, and nearly all of it
// is clear. So a point outside an obstacle's own box (grown by its reach) is clear of it
// without measuring, and a failure's words are only put together for a failure.
const boxed=(a,e,n)=>e>=a.e0&&e<=a.e1&&n>=a.n0&&n<=a.n1;
const must=(held,say)=>{if(!held)assert.fail(say());};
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
for(const [t,x,y,h,yaw,,w,d] of doc.fair_furnishings){
  if(w){
    const a=yaw*Math.PI/180, c=Math.cos(a),s=Math.sin(a);
    const pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>
      [x+(u*w*c+v*d*s)/2,y+(v*d*c-u*w*s)/2]);
    index(pts,1.8,t);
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

const all=fairStrollers1933(doc);
const live=fairOutings1933(all);
const visitors=a=>a.filter(p=>p.role==='visitor').length;
assert.ok(Math.abs(visitors(live)/visitors(all)-.5)<.04,'half of the promenade visitors');
const walking=live.filter(p=>p.circuit);
assert.ok(walking.filter(p=>p.walkingParty).length>walking.length*.65);
assert.ok(walking.filter(p=>p.path.length>16).length>walking.length*.65);
assert.deepEqual(live,fairOutings1933(all),'stable across reads');
assert.equal(new Set(all.map(r=>r.id)).size,all.length);
const children=all.filter(r=>r.child);
assert.ok(children.length>=5);
for(const child of children){
  const adult=all.find(r=>!r.child&&r.site===child.site&&r.phase===child.phase&&r.speed===child.speed);
  assert.ok(adult,child.id);
  for(const [i,[e,n]] of child.path.entries()){
    const [a,b]=adult.path[i];
    assert.ok(Math.abs(Math.hypot(a-e,b-n)-.92)<.001,child.id);
  }
}
const circuits=new Map();
for(const p of all.filter(p=>p.circuit)){
  if(!circuits.has(p.path))circuits.set(p.path,[]);
  circuits.get(p.path).push(p);
}
assert.ok(circuits.size>=230);
for(const [path,group] of circuits){
  assert.deepEqual(path[0],path.at(-1));
  for(const [i,p] of group.entries()){
    assert.equal(p.speed,group[0].speed);
    assert.ok(Math.abs(p.phase-group[0].phase-i/group.length)<1e-8);
  }
}
for(const r of [...fairUshers1933,...fairVendors1933])index([[r.e,r.n]],2.7,r.id);
// The three show files use unimpeded paving beside the doors. Check every
// approach and exit, not only occupied slots. The admission and bus tests
// separately check the narrow paid lanes against the rails and turnstiles.
for(const {booth,slots,leave,near:tail,come} of showLines1933) {
  const path=[leave,...slots,tail,come];
  for(let i=1;i<path.length;i++) {
    const [x,y]=path[i-1], [u,v]=path[i];
    const steps=Math.ceil(Math.hypot(u-x,v-y)/.1);
    for(let j=0;j<=steps;j++){
      const e=x+(u-x)*j/steps,n=y+(v-y)*j/steps;
      const tile=bucket(Math.floor(e/12),Math.floor(n/12));
      const where=()=>booth+' at '+e.toFixed(2)+','+n.toFixed(2);
      must(tile.paving.some(tri=>inside(e,n,tri)),where);
      for(const a of tile.avoid)
        must(!boxed(a,e,n)||!near(e,n,a.pts,a.r-1.2),()=>where()+' near '+a.id);
    }
  }
}
// T-4755. Walkers must clear the whole line, including a served visitor's departure.
for(const {booth,path} of admissionPaths1933())
  for(let i=1;i<path.length;i++)index([path[i-1],path[i]],2.05,booth);
let count=0,metres=0,onDrive=0;
const failed=[];
// T-4597: each roller chair in use has a loop to itself, on the paving all the way
// round and 0.8 m clear of walls, furniture and lanes; indexed 0.2 m broader than a
// walker's path, so nobody below walks or stands within 0.95 m of its line.
assert.ok(saturdayChairTours1933.length>=8,'chair tours '+saturdayChairTours1933.length);
for(const [i,[site,e0,n0,e1,n1]] of saturdayChairTours1933.entries()){
  const path=loop1933(e0,n0,e1,n1,CHAIR_TOUR_1933.radius);
  assert.ok(Math.hypot(e1-e0,n1-n0)>=24,site+' tour length');
  const check=(e,n)=>{
    const tile=bucket(Math.floor(e/12),Math.floor(n/12)), at=()=>site+' chair tour '+i+' at '+e.toFixed(2)+', '+n.toFixed(2);
    must(!terrain.isWater(e,n)&&Math.abs(field.sample(e,n)-field.meta.max_m)<.01,at);
    must(tile.paving.some(tri=>inside(e,n,tri)),at);
    for(const a of tile.avoid)must(!boxed(a,e,n)||!near(e,n,a.pts,a.r-1),()=>at()+' near '+a.id);
  };
  for(let k=1;k<path.length;k++){
    const [e,n]=path[k-1],[x,y]=path[k],steps=Math.ceil(Math.hypot(x-e,y-n)/.25);
    for(let j=0;j<=steps;j++)check(e+(x-e)*j/steps,n+(y-n)*j/steps);
  }
  for(let k=1;k<path.length;k++)index([path[k-1],path[k]],1.95+CHAIR_TOUR_1933.wider,'chair tour '+i);
}
// T-4597: a withdrawn surveyed walker is out of the list, and the standing crowd is in it.
for(const id of saturdayWithdrawn1933)assert.ok(!all.some(p=>p.id===id||(id.endsWith('_')&&p.id.startsWith(id)&&/^\d+$/.test(p.id.slice(id.length)))),id+' still walks');
assert.equal(all.filter(p=>p.id.startsWith('stand_1933_')).length,saturdayStands1933.length);
assert.ok(saturdayStands1933.filter(r=>r[0]==='Midway show fronts').length>=90,'the Midway crowd of the street photograph');
const drive=doc.batches.find(b=>b.id==='leif_eriksen');
assert.equal(drive.lift_m,DRIVE_1933.lift);
assert.ok(DRIVE_1933.axis+.9<=drive.width_m/2&&DRIVE_1933.axis-.9>=3.9);
// Validate the bent paths against the same pavement, drive, staff and
// swept envelopes as the original routes. Members share their own loop.
const loopOf=p=>p.id.replace(/_\d+$/,'');
const drawn=new Set(walking);
for(const p of [...all,...walking]){
  if(p.stop)continue;
  // A shared circuit has a single swept envelope. The motion test checks
  // spacing between its occupants through the bends and stops.
  if(p.circuit && !drawn.has(p) && circuits.get(p.path)[0]!==p)continue;
  const path=p.path??[[p.e,p.n]];
  if(p.path)assert.ok(p.speed>.7&&p.speed<1.5&&p.phase>=0&&p.phase<1&&path.length>1);
  const check=(e,n)=>{
    count++;
    const tile=bucket(Math.floor(e/12),Math.floor(n/12));
    const at=()=>p.site+' '+p.id+' at '+e.toFixed(2)+', '+n.toFixed(2);
    must(!terrain.isWater(e,n),at);
    if(p.drive){
      // T-4575: on Leif Eriksen Drive's asphalt, in its outer strip: outside the
      // service vehicles' lanes (2.4 m from the centreline, 1 m half-width) and on the road.
      must(Math.abs(field.sample(e,n)+p.dy-field.meta.max_m-drive.lift_m)<.01,at);
      const off=rowDistance1933(drive.rows,e,n);
      must(off>=3.9&&off<=drive.width_m/2+.06,()=>at()+' off the drive strip ('+off.toFixed(2)+' m)');
      onDrive++;
    }else{
      must(Math.abs(field.sample(e,n)+p.dy-field.meta.max_m-.082)<.01,at);
      must(tile.paving.some(tri=>inside(e,n,tri)),at);
    }
    for(const a of tile.avoid){
      if(a.id===p.id||!boxed(a,e,n))continue;
      if(drawn.has(p) && loopOf(p)===loopOf(a))continue;
      const margin=p.action==='sweep'?0:1.2;
      must(!near(e,n,a.pts,a.r-margin),()=>at()+' near '+a.id);
    }
  };
  // STROLLERS_LIST=1 names everyone who fails instead of stopping at the first (after a
  // court or a footprint changes under the surveyed walks).
  const walk=()=>{
    check(...path[0]);
    for(let i=1;i<path.length;i++){
      const [e,n]=path[i-1],[x,y]=path[i],len=Math.hypot(x-e,y-n);
      metres+=len;
      const steps=Math.ceil(len/.25);
      for(let k=1;k<=steps;k++)check(e+(x-e)*k/steps,n+(y-n)*k/steps);
    }
  };
  if(process.env.STROLLERS_LIST){
    try{walk();}catch(error){failed.push(error.message);continue;}
  }else walk();
  if(drawn.has(p))continue;
  // Two people retain a body clearance of .75 m from any other path.
  if(p.path){
    for(let i=1;i<path.length;i++)index([path[i-1],path[i]],1.95,p.id);
  }else index(path,p.action==='sweep'?3.15:1.95,p.id);
}
if(failed.length){console.log(failed.join('\n'));console.log(failed.length,'fail');process.exit(1);}
// T-4575: knots stand in twos to fours, each within 1.6 m of the rest and facing the middle.
const knots=new Map();
for(const p of [...all,...fairExtras1933()].filter(p=>p.knot!=null)){
  if(!knots.has(p.knot))knots.set(p.knot,[]);
  knots.get(p.knot).push(p);
}
assert.ok(knots.size>=120,'knots '+knots.size);
for(const [k,g] of knots){
  assert.ok(g.length>=2&&g.length<=4,'knot '+k);
  const ce=g.reduce((s,p)=>s+p.e,0)/g.length, cn=g.reduce((s,p)=>s+p.n,0)/g.length;
  for(const p of g){
    assert.ok(Math.hypot(p.e-ce,p.n-cn)<.8,p.id);
    const to=(Math.atan2(ce-p.e,cn-p.n)*180/Math.PI+360)%360;
    assert.ok(Math.abs((p.yaw-to+540)%360-180)<2,p.id+' faces away');
    for(const q of g)if(q!==p)assert.ok(Math.hypot(p.e-q.e,p.n-q.n)>.8,p.id+' on '+q.id);
  }
}
assert.ok(onDrive>2000,'drive positions '+onDrive);
console.log(all.length,'people,',children.length,'accompanied children,',Math.round(metres),'m,',count,'positions checked,',onDrive,'on the drive,',knots.size,'knots,',saturdayStands1933.length,'standing,',saturdayChairTours1933.length,'chair tours,',saturdayWithdrawn1933.length,'surveyed walks withdrawn');
// Check every waiting visitor against the walkable ground, overhead
// shelter, columns and railings. Keep the entire boarding area clear.
const T=await import('three');
const seats=all.filter(p=>p.stop);
const stations=city.fairTransit.places.filter(p=>/:(ic_|crt_\d|lagoon_)/.test(p.id));
const deckGroups=new Map();
for(const p of seats){
  const y=field.sample(p.e,p.n)+p.dy;
  const at=p.id+' at '+p.site;
  const key=p.stop==='ic_18th_1933'?'ic_platform_1933':p.stop;
  const deck=city.decks.find(d=>d.id?.startsWith(key)&&['platform','float'].includes(d.kind)
    && Math.abs(d.y-y)<.001&&inside(p.e,p.n,d.pts));
  assert.ok(deck,at+' deck');
  const stop=stations.find(s=>s.id==='stop:1933:'+p.stop);
  assert.ok(Math.hypot(stop.e-p.e,stop.n-p.n)>4.5,at+' near boarding');
  // The map traces the centre of the three elevated tracks. Allow
  // 3.63 m to the local track and another 1.33 m to the car side.
  for(const {name,pts} of city.fairTransit.map.lines){
    const gap=name==='South Side Elevated'?6.2:name==='Illinois Central'?3.1:
      name==='North and South Lagoons'||name==='Water Gate gondola'?6.7:0;
    if(gap)for(let j=1;j<pts.length;j++)
      assert.ok(!near(p.e,p.n,[pts[j-1],pts[j]],gap),at+' near '+name);
  }
  for(let j=0;j<12;j++){
    const t=j*Math.PI/6;
    assert.ok(inside(p.e+.61*Math.cos(t),p.n+.61*Math.sin(t),deck.pts),at+' edge');
  }
  const box=new T.Box3(new T.Vector3(p.e-.45,y+.028,-p.n-.45),new T.Vector3(p.e+.45,y+2.01,-p.n+.45));
  for(const [,other] of deckGroups)assert.ok(!other.intersectsBox(box),at+' waiting room');
  deckGroups.set(at,box);
}
for(const stop of stations){
  const waiting=seats.filter(p=>stop.id==='stop:1933:'+p.stop);
  assert.ok(waiting.length>=2&&waiting.length<=3,stop.label+' waiting party');
}
const tri=new T.Triangle();
city.group.updateMatrixWorld(true);
city.group.traverse(mesh=>{
  if(!mesh.isMesh||mesh.isSkinnedMesh)return;
  const g=mesh.geometry,p=g.attributes.position,m=new T.Matrix4();
  if(!g.boundingBox)g.computeBoundingBox();
  for(let i=0;i<(mesh.isInstancedMesh?mesh.count:1);i++){
    if(mesh.isInstancedMesh){
      mesh.getMatrixAt(i,m);m.premultiply(mesh.matrixWorld);
    }else m.copy(mesh.matrixWorld);
    const local=g.boundingBox.clone().applyMatrix4(m);
    const nearby=[...deckGroups].filter(([,box])=>box.intersectsBox(local));
    if(!nearby.length)continue;
    const point=(v,k)=>v.fromBufferAttribute(p,g.index?g.index.getX(k):k).applyMatrix4(m);
    for(let j=0;j<(g.index?.count??p.count);j+=3){
      point(tri.a,j);point(tri.b,j+1);point(tri.c,j+2);
      for(const [at,box] of nearby)if(box.intersectsTriangle(tri))assert.fail(at+' inside '+mesh.name);
    }
  }
});
console.log(stations.length,'stations and landings,',seats.length,'waiting passengers');
// T-4435: the people on the lagoon bridges stay half a metre inside their deck;
// the playground and camp people stand clear of walls, water and furniture,
// and every child there has a grown-up within 12 m.
const extras=fairExtras1933(), ids=new Set(all.map(r=>r.id));
const walls=city.routeFeatures(box).footprints.filter(r=>!r.moving&&r.pts?.length>=3).map(w=>{
  const xx=w.pts.map(p=>p[0]), yy=w.pts.map(p=>p[1]);   // grown by the widest reach below
  return {id:w.id,pts:w.pts,e0:Math.min(...xx)-.5,e1:Math.max(...xx)+.5,n0:Math.min(...yy)-.5,n1:Math.max(...yy)+.5};
});
let onDecks=0;
const bends=fairOutings1933(extras).filter(p=>p.circuit&&/^(place|bridge)_/.test(p.id));
for(const r of [...extras,...bends]){
  if(!bends.includes(r)) {assert.ok(!ids.has(r.id),r.id+' twice');ids.add(r.id);}
  const path=r.path??[[r.e,r.n]], at=e=>r.id+' at '+e.map(v=>v.toFixed(2)).join(', ');
  const points=[path[0]];
  for(let i=1;i<path.length;i++){
    const [e,n]=path[i-1],[x,y]=path[i],steps=Math.ceil(Math.hypot(x-e,y-n)/.25);
    for(let k=1;k<=steps;k++)points.push([e+(x-e)*k/steps,n+(y-n)*k/steps]);
  }
  if(r.deck){
    const deck=city.decks.find(d=>d.id===r.deck&&d.kind==='bridge');
    assert.ok(deck,r.id+' deck');
    for(const [e,n] of points){
      onDecks++;
      for(let j=0;j<8;j++)must(inside(e+.5*Math.cos(j*Math.PI/4),n+.5*Math.sin(j*Math.PI/4),deck.pts),()=>at([e,n])+' deck edge');
    }
    continue;
  }
  // T-4636: in a village court, on its own floor or through a gate onto the fair's walk, and
  // clear of every wall there (what is drawn in the court is checked below, from the meshes).
  if(r.court){
    const court=city.decks.find(d=>d.id===r.court+':floor'&&d.kind==='court');
    assert.ok(court,r.id+' court');
    for(const [e,n] of points){
      must(!terrain.isWater(e,n),()=>at([e,n]));
      assert.ok(inside(e,n,court.pts)||bucket(Math.floor(e/12),Math.floor(n/12)).paving.some(t=>inside(e,n,t)),at([e,n])+' off the court');
      for(const w of walls)must(!boxed(w,e,n)||!near(e,n,w.pts,.5),()=>at([e,n])+' in '+w.id);
    }
    if(r.child)assert.ok(extras.some(a=>!a.child&&a.party===r.party&&Math.hypot(a.e-r.e,a.n-r.n)<2),r.id+' alone');
    continue;
  }
  assert.ok(r.lawn,r.id+' lawn');
  for(const [e,n] of points){
    must(!terrain.isWater(e,n),()=>at([e,n]));
    for(const w of walls)must(!boxed(w,e,n)||!near(e,n,w.pts,.35),()=>at([e,n])+' in '+w.id);
    for(const [t,x,y,,yaw,,w,d] of doc.fair_furnishings){
      if(Math.abs(x-e)>12||Math.abs(y-n)>12)continue;
      if(w){ // T-4608: a long hedge or border is its own strip, not a circle round it.
        const a=yaw*Math.PI/180,c=Math.cos(a),q=Math.sin(a);
        const strip=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>[x+(u*w*c+v*d*q)/2,y+(v*d*c-u*w*q)/2]);
        assert.ok(!near(e,n,strip,.3),at([e,n])+' on '+t);
        continue;
      }
      const reach=({bench:1.0,kiosk:2.0,awning:2.0,shrub:.8}[t]??.4);
      assert.ok(Math.hypot(x-e,y-n)>reach+.3,at([e,n])+' on '+t);
    }
  }
  if(r.child)assert.ok(extras.some(a=>!a.child&&a.lawn===r.lawn&&Math.hypot(a.e-path[0][0],a.n-path[0][1])<12),r.id+' alone');
}
// T-4636: nobody in the courts, on the beach or on the North Bridge stands within 0.3 m of
// anything drawn there between the knee and the crown (tables, poles, tubs, umbrellas, rails).
{
  const people=extras.filter(r=>r.id.startsWith('place_1933_')), by=new Map(), seen=new Set();
  for(const [k,want] of Object.entries({belgian_village_1933:60,moroccan_village_1933:35,jantzen_beach:60,north_bridge_1933:70})){
    const have=people.filter(r=>(r.court??r.lawn??r.deck)===k).length;
    assert.ok(have>=want,k+' has '+have+' people');
  }
  for(const r of people){
    if(r.path&&seen.has(r.path[0].join()))continue;
    if(r.path)seen.add(r.path[0].join());
    const path=r.path??[[r.e,r.n]];
    for(let i=0;i<path.length;i++){
      const [e,n]=path[Math.max(0,i-1)],[x,y]=path[i],steps=i?Math.ceil(Math.hypot(x-e,y-n)/.5):1;
      for(let j=1;j<=steps;j++){
        const p=[e+(x-e)*j/steps,n+(y-n)*j/steps,r.id],k=Math.floor(p[0]/4)*100000+Math.floor(p[1]/4);
        if(!by.has(k))by.set(k,[]);by.get(k).push(p);
      }
    }
  }
  const v=[0,1,2].map(()=>new T.Vector3()),m=new T.Matrix4(),hits=new Set();
  city.group.traverse(mesh=>{
    if(!mesh.isMesh||mesh.isSkinnedMesh||/:walk:|lake_shore_1933:sand|:lawn|ground|water|auto-liner/.test(mesh.name))return;
    const g=mesh.geometry,p=g.attributes.position;
    for(let i=0;i<(mesh.isInstancedMesh?mesh.count:1);i++){
      if(mesh.isInstancedMesh){mesh.getMatrixAt(i,m);m.premultiply(mesh.matrixWorld);}else m.copy(mesh.matrixWorld);
      const box=g.boundingBox.clone().applyMatrix4(m);
      if(box.max.x<2030||box.min.x>2630||-box.min.z<-4000||-box.max.z>-2270)continue;
      for(let j=0;j<(g.index?.count??p.count);j+=3){
        for(let k=0;k<3;k++)v[k].fromBufferAttribute(p,g.index?g.index.getX(j+k):j+k).applyMatrix4(m);
        const lo=Math.min(v[0].y,v[1].y,v[2].y),hi=Math.max(v[0].y,v[1].y,v[2].y);
        if(hi<.5||lo>4.4)continue;
        const tri=v.map(q=>[q.x,-q.z]),xx=tri.map(q=>q[0]),yy=tri.map(q=>q[1]);
        const x0=Math.min(...xx),x1=Math.max(...xx),y0=Math.min(...yy),y1=Math.max(...yy);
        if(x1-x0>60||y1-y0>60)continue;
        for(let x=Math.floor((x0-.3)/4);x<=Math.floor((x1+.3)/4);x++)for(let z=Math.floor((y0-.3)/4);z<=Math.floor((y1+.3)/4);z++)
          for(const [e,n,id] of by.get(x*100000+z)??[]){
            const y=(id.startsWith('place')?field.sample(e,n):0)+.1;
            // The bridge's deck is over the water: its people are measured from the planks.
            const foot=n>-2295&&n<-2270?2.5:y;
            if(hi<foot+.35||lo>foot+1.85||!near(e,n,tri,.3))continue;
            hits.add(id+' at '+e.toFixed(1)+', '+n.toFixed(1)+' in '+mesh.name);
          }
      }
    }
  });
  assert.equal(hits.size,0,[...hits].slice(0,12).join('\n'));
  console.log(people.length,'people in the village courts, on the beach and on the North Bridge');
}
assert.ok(extras.filter(r=>r.deck).length>=20&&extras.filter(r=>r.lawn).length>=20);
console.log(extras.length,'bridge, playground and camp people,',onDecks,'deck positions checked');
city.dispose();
