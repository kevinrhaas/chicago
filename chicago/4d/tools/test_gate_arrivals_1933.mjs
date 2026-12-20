#!/usr/bin/env node
// T-4442: the visitors coming and going at the 23rd Street fence gate
// (renderers/web/js/gate-arrivals-1933.js). Every stretch keeps 0.3 m off
// every wall, pylon, rail, booth, lamp and post the scene draws, stays dry,
// walks on a made surface (the fair's walks, the forecourt, the Inner Drive,
// the 23rd Street viaduct and its stair, the street walks) but for the grass
// between the bus stop and the stair and a few metres more, passes the fence only through a
// turnstile lane or the exit gate, and comes and goes only at its ends: in
// the luncheonette past its door, and at the transfer bus's stop.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';
import {gateStretches1933,gateArrivals1933,GATE_ENDS_M} from '../renderers/web/js/gate-arrivals-1933.js';
import {EDGES} from '../renderers/web/js/edges-1933-data.js';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const {createContext}=await import('../renderers/web/js/context.js');
const {VIADUCTS}=await import('../renderers/web/js/surroundings-1933.js');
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
const box={e0:1600,e1:2100,n0:-3960,n1:-3700};
const inBox=pts=>pts.some(([e,n])=>e>box.e0&&e<box.e1&&n>box.n0&&n<box.n1);
// The made surfaces, as triangles: the fair's walks, the forecourt, the drive,
// the viaduct's deck and stair (its decks) and the South Side's street walks.
const surface=[];
city.group.updateMatrixWorld(true);
city.group.traverse(mesh=>{
  const name=mesh.name??'';
  const walk=name.startsWith('context:fair:walk:')&&!name.endsWith(':edging');
  if(!mesh.isMesh||!(walk||/gate-23rd-forecourt|inner-drive|south-side-sidewalks|context:fair:streets$/.test(name)))return;
  const g=mesh.geometry,p=g.attributes.position,count=g.index?g.index.count:p.count;
  for(let j=0;j<count;j+=3){
    const tri=[0,1,2].map(k=>{const i=g.index?g.index.getX(j+k):j+k;return [p.getX(i),-p.getZ(i)];});
    if(inBox(tri))surface.push(tri);
  }
});
for(const d of city.decks)if(d.pts?.length>=3&&String(d.id).startsWith('twentythird_viaduct_1933'))surface.push(d.pts);
assert.ok(surface.length>100,'surfaces read');
const walls=[...city.routeFeatures({e0:1400,e1:3400,n0:-7000,n1:-1900}).footprints]
  .filter(r=>!r.moving&&r.pts?.length>=3&&inBox(r.pts));
assert.ok(walls.some(w=>String(w.id).startsWith('gate_23rd_fence_1933:stile')),'the turnstiles are drawn');
const luncheonette=doc.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='walgreen_luncheonette').parts[0].pts;
// The viaduct this module walks is the one surroundings-1933.js draws.
const via=VIADUCTS.find(v=>v.id==='twentythird_viaduct_1933');
assert.deepEqual([via.axis[0][1],via.axis[1][0],via.width],[-3909.8,1975,14]);
const stop=city.fairTransit.places.find(p=>p.id==='stop:1933:crt_motor_23rd');
assert.ok(stop,'the transfer bus stop');
// The fence opening's frame (edges-1933.js).
const gate=EDGES.gates[0], [ae,an]=gate.a,[be,bn]=gate.b, L=Math.hypot(be-ae,bn-an);
const u=[(be-ae)/L,(bn-an)/L];
const frame=(e,n)=>{const x=(e-ae)*u[0]+(n-an)*u[1], y=(e-ae)*u[1]-(n-an)*u[0];return [x,-y];};
// The fence line, except at the opening.
const fence=EDGES.fence, gaps=new Set(EDGES.fence_gaps);

let checked=0;
const failures=[];
const fail=(ok,why)=>{if(!ok)failures.push(why);};
const stretches=gateStretches1933();
assert.equal(stretches.length,4);
for(const s of stretches){
  const path=s.path, points=[path[0]];
  for(let i=1;i<path.length;i++){
    const [e,n]=path[i-1],[x,y]=path[i],steps=Math.ceil(Math.hypot(x-e,y-n)/.25);
    for(let k=1;k<=steps;k++)points.push([e+(x-e)*k/steps,n+(y-n)*k/steps]);
  }
  // Each end: the bus stop, or 6 m inside the luncheonette past its door.
  const [bus,door]=s.way==='in'?[path[0],path.at(-1)]:[path.at(-1),path[0]];
  assert.ok(Math.hypot(bus[0]-stop.e,bus[1]-stop.n)<3,s.id+' ends at the stop');
  assert.ok(inside(...door,luncheonette),s.id+' ends inside the luncheonette');
  let grass=0, along=0, through=0;
  const total=s.length;
  for(const [i,[e,n]] of points.entries()){
    checked++;
    if(i)along+=Math.hypot(e-points[i-1][0],n-points[i-1][1]);
    const at=s.id+' at '+e.toFixed(2)+', '+n.toFixed(2);
    assert.ok(!terrain.isWater(e,n),at+' in the water');
    const fromDoor=s.way==='in'?total-along:along;
    if(fromDoor<GATE_ENDS_M+.5)continue;   // going in at the luncheonette's door
    if(!surface.some(t=>inside(e,n,t))){grass+=.25;if(process.env.GRASS)console.log('G',s.id,e.toFixed(1),n.toFixed(1));}
    // Standing on the viaduct, what is drawn under its deck is not in the way.
    const deck=city.decks.filter(d=>String(d.id).startsWith('twentythird_viaduct_1933')&&inside(e,n,d.pts));
    const stand=Math.max(field.sample(e,n),...deck.map(d=>d.y));
    for(const w of walls)if(!(Number.isFinite(w.top)&&w.top<stand+.2))fail(!near(e,n,w.pts,.3),at+' against '+w.id);
  }
  // The fence is passed once, inside the opening: a lane or the exit gate.
  for(let i=1;i<path.length;i++){
    for(let f=0;f+1<fence.length;f++){
      const [p,q]=[path[i-1],path[i]],[c,d]=[fence[f],fence[f+1]];
      const den=(q[0]-p[0])*(d[1]-c[1])-(q[1]-p[1])*(d[0]-c[0]);
      if(!den)continue;
      const t=((c[0]-p[0])*(d[1]-c[1])-(c[1]-p[1])*(d[0]-c[0]))/den, v=((c[0]-p[0])*(q[1]-p[1])-(c[1]-p[1])*(q[0]-p[0]))/den;
      if(t<0||t>1||v<0||v>1)continue;
      through++;
      fail(gaps.has(f),s.id+' crosses the fence at panel '+f);
      const [x]=frame(p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t);
      fail(x>.45&&x<L-.45,s.id+' passes outside the opening at x '+x.toFixed(2));
    }
  }
  fail(through===1,s.id+' passes the fence '+through+' times');
  // The 32 m from the stop to the stair's foot is grass in the model, and a few
  // metres at the ramp's foot, the fence and the luncheonette's door.
  fail(grass<=52,s.id+' walks '+grass+' m of grass');
  console.log(s.id,Math.round(total),'m,',grass,'m on grass');
}
if(failures.length)console.log([...new Set(failures)].slice(0,40).join('\n'));
assert.equal(failures.length,0,failures.length+' places too close');
const people=gateArrivals1933();
assert.equal(new Set(people.map(p=>p.id)).size,people.length);
assert.ok(people.filter(p=>p.gate==='in').length>=30&&people.filter(p=>p.gate==='out').length>=15,'a small stream each way');
for(const p of people){
  assert.ok(p.oneWay&&p.ends===GATE_ENDS_M&&p.phase>=0&&p.phase<1&&p.speed>1&&p.speed<1.5,p.id);
  assert.ok(p.role==='visitor',p.id);
}
console.log(people.length,'people at the 23rd Street gate,',checked,'positions checked');
city.dispose();
