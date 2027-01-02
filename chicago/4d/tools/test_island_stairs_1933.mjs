#!/usr/bin/env node
/** Approaches to the 1933 temples, exhibits and houses in both detail tiers. */
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const THREE=await import(root+'renderers/web/vendor/three-0.185.1/three.module.js');
import {register} from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const {createWalker}=await import(root+'renderers/web/js/walker.js');
const d=JSON.parse(fs.readFileSync(root+'data/context/1933.json'));
const {loadHeightfield}=await import(root+'tools/measure_anchors.mjs');
const scene=JSON.parse(fs.readFileSync(root+'data/scenes/1933.json'));
const f=await loadHeightfield(scene.terrain_epoch);
const {createFairDistricts}=await import(root+'renderers/web/js/fair-districts.js');
const camera=new THREE.PerspectiveCamera(60,1,.1,5000);
const terrain={surfaceHeight:f.sample,walkHeight:f.sample,isWater:(e,n)=>!f.contains(e,n)||f.sample(e,n)<=f.meta.water_surface_m};
const records=d.fair_districts.flatMap(b=>b.buildings);
const cases=[
  ['florida_tropical_house',2,1,0,0],
  ['maya_temple',1,20,3.658,2],
  ['chinese_lama_temple',4,7,1.2192,.67],
  ['house_of_tomorrow',1,16,3.048,1.1],
  ['states_building',6,18,3.42,.85],
  ['dairy_exhibit',1,16,2.72,.85],
  ['foods_agriculture',2,20,3.658,.45],
  ['italian_pavilion',1,9,1.44,.58],
  ['swedish_pavilion',1,4,.64,.62],
  ['home_planning_hall',1,4,.5,.75],
];
const blend=(a,b,t=.5)=>a.map((v,k)=>v+t*(b[k]-v));
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const mid=pts=>pts.reduce(([x,y],[u,v])=>[x+u/pts.length,y+v/pts.length],[0,0]);
const move={forward:1,strafe:0,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}};
const close=(x,y,tol=.001)=>Math.abs(x-y)<tol;
for(const tier of ['full','light']) for(const [id,flights,count,height,extra] of cases) {
 const rec=records.find(b=>b.id===id);
 const datum=(rec.custom ? Math.min : Math.max)(...rec.parts.flatMap(b=>b.pts.map(([x,y])=>f.sample(x,y))));
 const {footprints,decks,pieces}=await createFairDistricts([{year:'1933',buildings:[rec]}],f.sample,null,tier);
 assert.deepEqual(footprints.map(fp=>fp.pts),rec.parts.filter(p=>!p.base_m && !p.walkable).map(p=>p.pts));
 // Match the fair context layer when constructing districts in isolation.
 for(const deck of decks) if(deck.kind==='step') deck.noFall=true;
 const walker=createWalker({camera,terrain,decks,spawn:scene.spawn});
 walker.setContextFootprints(()=>footprints);
 const {state}=walker, here=()=>[state.e,state.n];
 const stair=decks.filter(d=>d.kind==='step' && !d.id.endsWith(':return') &&
   (id!=='states_building'||!d.id.includes(':terrace:')));
 assert.equal(stair.length,flights*count,id);
 for (const {pts,y,id} of decks) {
  const [e,n]=mid(pts);
  const hit=new THREE.Raycaster(new THREE.Vector3(e,y+.05,-n),new THREE.Vector3(0,-1,0))
    .intersectObjects(pieces.map(p=>p.piece),false)[0];
  assert(!terrain.isWater(e,n),id);
  assert(hit && close(hit.point.y,y),id+' rendered surface '+hit?.point.y+' vs '+y);
  assert(close(walker.surfaceAt(e,n),y),id+' surface');
 }
 if(id==='italian_pavilion') {
  // Guide p. 93 and R-9339. Check visible faces from the west, north
  // and south, not glass hidden behind an opaque wall or a mullion.
  function glass(e,n,h,x=1,z=0) {
   const hit=new THREE.Raycaster(new THREE.Vector3(e,datum+h,-n),new THREE.Vector3(x,0,z),0,6)
    .intersectObjects(pieces.map(p=>p.piece),false)[0];
   assert(hit,tier+' Italian pavilion face '+[e,n,h]);
   return (hit.object.geometry.attributes.aFairFinish.getX(hit.face.a)&15)===6;
  }
  // Two columns per face, four tall lights divided by fine transoms.
  for(let i=0;i<8;i++) {
   const y=12.85+i*1.02;
   for(const side of [-1,1]) {
    assert(glass(2007,-2788.22+side*.5,y),tier+' Italian west pane '+i);
    assert(glass(2010.23+side*.55,-2785,y,0,1),tier+' Italian north pane '+i);
    assert(glass(2010.23+side*.55,-2791,y,0,-1),tier+' Italian south pane '+i);
   }
  }
  // The clerestory ends over the third port at the north and
  // leaves the first port clear of its southern return.
  assert(glass(2013,-2768.8,4.5) && !glass(2013,-2772.1,4.5),tier+' Italian north strip');
  assert(glass(2013,-2805.4,4.5) && !glass(2013,-2800.8,4.5),tier+' Italian south strip');
 }
 for(let j=0;j<flights;j++) {
  const treads=stair.slice(j*count,(j+1)*count);
  if (id==='florida_tropical_house') {
   // The roof covers both outside landings. Cross the open edge,
   // stop before the glass wall, then back out onto the ground.
   const [a,b,c,d]=treads[0].pts;
   const front=blend(a,b), rear=blend(c,d);
   const u=front.map((v,i)=>(rear[i]-v)/dist(front,rear));
   const start=front.map((v,i)=>v-.85*u[i]);
   const deck=treads[0];
   assert(close(deck.y-datum,j ? .1 : .09),deck.id);
   for(const sprint of [false,true]) {
    walker.teleport({local_e:start[0],local_n:start[1],yaw_deg:Math.atan2(u[0],u[1])*180/Math.PI});
    assert(dist(here(),start)<.01 && state.groundY<deck.y-.05,deck.id+' clear approach');
    const size=sprint ? .05 : .032;
    const along=()=>(state.e-start[0])*u[0]+(state.n-start[1])*u[1];
    const limit=dist(start,rear);
    let visited=false;
    for (let i=0;i<34;i++) {
     walker.update(size,{...move,sprint});
     if (close(state.groundY,deck.y)) visited=true;
     if (along()>limit-.36) {
      walker.update(size,{...move,sprint});
      break;
     }
    }
    assert(visited && close(state.groundY,deck.y),deck.id+' accessible');
    assert(close(limit-along(),.34,.06),deck.id+' rear wall');
    for(let i=0;i<34 && along()>.28;i++) walker.update(size,{...move,sprint,forward:-1});
    assert(along()<=.28 && state.groundY<deck.y-.05,deck.id+' exit');
   }
   continue;
  }
  const lanes=id==='maya_temple'?8:id==='states_building'?5:1;
  for(let lane=0;lane<lanes;lane++) for(const sprint of [false,true]) {
   const q=id==='house_of_tomorrow' ? .32 : (lane+.5)/lanes;
   const [a,b,c,d]=treads[0].pts;
   const front=id==='dairy_exhibit'?blend(a,d):blend(a,b,q);
   const back=id==='dairy_exhibit'?blend(b,c):blend(d,c,q);
   const u=front.map((x,i)=>(back[i]-x)/dist(front,back));
   const start=front.map((x,i)=>x-.8*u[i]);
   const last=treads.at(-1).pts;
   const target=dist(front,id==='dairy_exhibit'?blend(last[0],last[3]):blend(last[0],last[1],q))+extra+.8;
   const label=tier+(sprint?' sprint ':' walk ')+id+' flight '+j+' lane '+lane;
   walker.teleport({local_e:start[0],local_n:start[1],yaw_deg:Math.atan2(u[0],u[1])*180/Math.PI});
   assert(close(state.groundY,datum,.02),label+' ground '+state.groundY+' vs '+datum);
   assert(dist(here(),start)<.01,label+' approach obstructed');
   const limit=id==='states_building'?175:100; // Allow for eighteen treads.
   for(const forward of [1,-1]) {
    let i=0;
    while ((forward>0?dist(here(),start)<target:dist(here(),start)>(sprint ? .57 : .075)) && i++<limit) {
     const z=state.groundY;
     walker.update(sprint ? .05 : .022,{...move,sprint,forward});
     const delta=(state.groundY-z)*forward;
     assert(delta>=-.031&&delta<=(sprint ? .75 : .20),label+' height jump '+delta+' '+here());
    }
    assert(i<limit,label+' blocked '+here()+' z '+(state.groundY-datum)+' target '+target+' reached '+dist(here(),start));
    assert(close(state.groundY-datum,forward>0?height:0,.035),label+' height '+(state.groundY-datum));
    if(forward===1 && id==='house_of_tomorrow') {
     for(const dir of [1,-1]) for(let i=0;i<70;i++) {
      walker.update(.022,{...move,forward:dir});
      assert(close(state.groundY-datum,height,.035),'hangar crossing');
     }
    }
   }
  }
 }
 // A terrace is open only at its actual stairs. Walk into the wall
 // at a sprint to catch tunnelling or a fall off a high edge.
 function guard(a,b,limit,expected) {
  walker.teleport({local_e:a[0],local_n:a[1],yaw_deg:Math.atan2(b[0]-a[0],b[1]-a[1])*180/Math.PI});
  assert(dist(here(),a)<.01,id+' guard start');
  for(let i=0;i<30;i++) {
   walker.update(.05,{...move,sprint:true});
   assert(close(state.groundY-datum,expected,.03),id+' high edge '+here());
  }
  assert(dist(here(),a)>.25 && dist(here(),a)<limit,id+' guard at '+dist(here(),a));
 }
 if (id==='home_planning_hall'||id==='swedish_pavilion') {
  // Challenge the piers at their centres, where a planar wall would
  // allow the camera to enter the piers before meeting the door.
  const sweden=id==='swedish_pavilion', [a,b,c,d]=stair.at(-1).pts;
  const centre=blend(c,d), span=dist(c,d), depth=dist(a,d);
  const offset=sweden ? 1.73 : span*.157/.55;
  for (const side of [-1,1]) {
   const normal=a.map((x,i)=>(x-d[i])/depth);
   const face=centre.map((x,i)=>x+side*offset*(c[i]-d[i])/span+(sweden ? 1.68 : .42)*normal[i]);
   const start=face.map((x,i)=>x+1.25*normal[i]);
   for(const sprint of [false,true]) {
    walker.teleport({local_e:start[0],local_n:start[1],yaw_deg:Math.atan2(-normal[0],-normal[1])*180/Math.PI});
    for(let i=0;i<7;i++) walker.update(.04,{...move,sprint});
    assert(close(dist(here(),face),.34,.04),id+' canopy pier '+dist(here(),face));
   }
  }
 }
 if (id==='maya_temple') {
  // West parapet and the north wall of the upper hall.
  guard([2321,-5290],[2318,-5290],1.5,height);
  guard([2346,-5292],[2346,-5296],1.5,height);
 }
 if (id==='house_of_tomorrow') {
  // The roof is accessible only from the return, never from the yard.
  const [a,b]=rec.parts[2].pts, outside=blend(a,b);
  const start=[outside[0]-(b[1]-a[1])/dist(a,b),outside[1]+(b[0]-a[0])/dist(a,b)];
  guard(start,outside,dist(start,outside),height);
 }
 if (id==='chinese_lama_temple') {
  // The gate and booth are outside the traced roof. As in the live
  // context, supply them through the router's extra footprint index.
  const {createRouter}=await import(root+'renderers/web/js/route.js');
  const router=createRouter({terrain,decks,surfaceAt:walker.surfaceAt,
   extra:()=>({footprints}),cell:1,inflate:.1});
  const street={e:1873,n:-2945}, court={e:1866.32,n:-2955.96};
  const route=router.plan(street,court,{mode:'walk'});
  assert(route && route.length_m<15 && router.clearSegment(street.e,street.n,court.e,court.n),
   tier+' Jehol gate');
  assert(!router.clearSegment(1877,-2954.4,1876.29,-2955.31),tier+' Jehol fretwork');
  assert(!router.clearSegment(1876.4,-2951.4,1874.65,-2951.6),tier+' Jehol booth');
  // Approach from the street along the stair axis, climb and return.
  const [l,r,p,q]=stair[0].pts, foot=blend(l,r), rear=blend(p,q);
  const u=foot.map((v,i)=>(rear[i]-v)/dist(foot,rear));
  const streetStart=foot.map((v,i)=>v-27*u[i]);
  for (const sprint of [false,true]) {
   walker.teleport({local_e:streetStart[0],local_n:streetStart[1],yaw_deg:Math.atan2(...u)*180/Math.PI});
   const advance=forward=>walker.update(sprint ? .04:.024,{...move,sprint,forward});
   let steps=0;
   while (dist(streetStart,here())<28.48 && steps++<600) advance(1);
   assert(steps<600 && close(state.groundY-datum,height,.035),tier+' Jehol entry');
   while (dist(streetStart,here())>.27 && steps++<1200) advance(-1);
   assert(steps<1200,tier+' Jehol exit');
  }
  const porch=decks.find(d=>d.kind==='terrace').pts;
  const [a,b]=porch, edge=blend(a,b,.22);
  const start=[edge[0]+(b[1]-a[1])/dist(a,b),edge[1]-(b[0]-a[0])/dist(a,b)];
  guard(start,edge,dist(start,edge),height);
  // A one-metre inset path rounds the plinth behind the colonnade.
  const inward=(a,b)=>[(b[1]-a[1])/dist(a,b),(a[0]-b[0])/dist(a,b)];
  const path=porch.map((pt,i)=>{
   const u=inward(porch[(i+3)%4],pt),v=inward(pt,porch[(i+1)%4]);
   return pt.map((x,k)=>x+(u[k]+v[k])/(1+u[0]*v[0]+u[1]*v[1]));
  });
  walker.teleport({local_e:path[0][0],local_n:path[0][1],yaw_deg:0});
  for(const target of [...path.slice(1),path[0]]) {
   let i=0;
   while (dist(here(),target)>.053 && i++<220) {
    const length=dist(here(),target);
    walker.update(.022,{...move,strafe:(target[0]-state.e)/length,forward:(target[1]-state.n)/length});
    assert(close(state.groundY-datum,height),'Jehol veranda');
   }
   assert(i<220,'blocked veranda at '+here()+' going to '+target);
  }
 }
 console.log(tier,id,stair.length,'treads verified');
}
