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
import {fairUshers1933} from '../renderers/web/js/fair-ushers-1933.js';
import {admissionLanes1933,gateStretches1933,gateArrivals1933,gateQueues1933,queuePlace1933,GATE_BOOTHS_1933,GATE_ENDS_M} from '../renderers/web/js/gate-arrivals-1933.js';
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
  city=await createContext({sceneId:'1933',dataBase,terrain,detail:process.argv.includes('--full')?'full':'light'});
}finally{globalThis.fetch=original;}

// T-4810: from the Rocket Car start, the 75° approach should stop
// outside the booth. Turning toward the opening still lets us through.
{
  const THREE=await import('three');
  const {createWalker}=await import('../renderers/web/js/walker.js');
  const camera=new THREE.PerspectiveCamera(62,.5,.1,5000);
  const visitor=createWalker({camera,terrain,spawn:scene.spawn,decks:city.decks??[]});
  visitor.setContextFootprints((e,n)=>city.footprintsNear(e,n));
  const move={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
  function approach(yaw){
    visitor.teleport({local_e:2040,local_n:-3808,yaw_deg:yaw,pitch_deg:0});
    for(let i=0;i<310;i++)visitor.update(.05,move);
    return visitor.state.e;
  }
  // The same bank has two public telephones on its street face.
  // Approach each straight on, stop at the jambs and back out again.
  for(const offset of [-.362,.362]){
    const yaw=266.11, a=yaw*Math.PI/180;
    const e=2071.335+Math.cos(a)*offset, n=-3810.332-Math.sin(a)*offset;
    visitor.teleport({local_e:e-3.2*Math.sin(a),local_n:n-3.2*Math.cos(a),yaw_deg:yaw,pitch_deg:0});
    for(let i=0;i<45;i++)visitor.update(.05,move);
    const gap=()=>Math.hypot(visitor.state.e-e,visitor.state.n-n);
    assert.ok(gap()>.25 && gap()<.65,'public telephone at arm’s reach, stopped at '+gap());
    for(let i=0;i<24;i++)visitor.update(.05,{...move,forward:-1});
    assert.ok(gap()>2.5,'leave the pay phone');
  }
  const stop=approach(75);
  assert.ok(stop>2060&&stop<2065.5,'leave room before the booth, stopped at '+stop);
  assert.ok(approach(95)>2085,'the open path through the gate stays walkable');
  assert.ok(approach(160)>2055 && visitor.state.n < -3850,'Believe It or Not leaves through the southeast opening');
  // From the thermometer, keep left of Time-Fortune, then pass around
  // the east end of the Hall of Science to enter the court.
  visitor.teleport({local_e:2098,local_n:-3778,yaw_deg:0,pitch_deg:0});
  for(const [x,y,reach] of [[1985,-3170,6],[2105,-3140,6],[2105,-3033,6],[2006,-3033,30]]){
    const distance=()=>Math.hypot(x-visitor.state.e,y-visitor.state.n);
    for(let i=0;i<4000 && distance()>=reach;i++){
      visitor.state.yaw=-Math.atan2(x-visitor.state.e,y-visitor.state.n);
      visitor.update(.05,move);
    }
    assert.ok(distance()<reach,'walk to the court through '+[x,y]);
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
const box={e0:1600,e1:2100,n0:-3960,n1:-3700};
const inBox=pts=>pts.some(([e,n])=>e>box.e0&&e<box.e1&&n>box.n0&&n<box.n1||
  e>1900&&e<1965&&n>-2300&&n< -2220||e>2320&&e<2360&&n>-5340&&n< -5300);
// The made surfaces, as triangles: the fair's walks, the forecourt, the drive,
// the viaduct's deck and stair (its decks) and the South Side's street walks.
const surface=[];
city.group.updateMatrixWorld(true);
city.group.traverse(mesh=>{
  const name=mesh.name??'';
  const walk=name.startsWith('context:fair:walk:')&&!name.endsWith(':edging');
  if(!mesh.isMesh||!(walk||/gate-23rd-forecourt|gate-23rd-transfer|crt_motor_turnaround|inner-drive|south-side-sidewalks|context:fair:streets$/.test(name)))return;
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

// The inside and outside files share most of the approach. Preserve the
// quarter-metre samples while checking only nearby surfaces and footprints.
function nearby(items,r=0){
  const map=new Map(), cell=x=>Math.floor(x/12);
  for(const item of items){
    const pts=item.pts??item, xs=pts.map(p=>p[0]), ys=pts.map(p=>p[1]);
    for(let i=cell(Math.min(...xs)-r);i<=cell(Math.max(...xs)+r);i++)
      for(let j=cell(Math.min(...ys)-r);j<=cell(Math.max(...ys)+r);j++){
        const key=i+':'+j;
        if(!map.has(key))map.set(key,[]);
        map.get(key).push(item);
      }
  }
  return (e,n)=>map.get(cell(e)+':'+cell(n))??[];
}
const pavingAt=nearby(surface), wallsAt=nearby(walls,.3);
const decksAt=nearby(city.decks.filter(d=>String(d.id).startsWith('twentythird_viaduct_1933')));
let checked=0;
const failures=[];
const fail=(ok,why)=>{if(!ok)failures.push(why);};
const insideTracks=gateStretches1933(), outsideTracks=gateStretches1933(6.1);
assert.equal(insideTracks.length,5);
assert.equal(outsideTracks.length,5);
const stretches=[...insideTracks,...outsideTracks];
for(const s of stretches){
  const path=s.path, points=[path[0]];
  for(let i=1;i<path.length;i++){
    const [e,n]=path[i-1],[x,y]=path[i],steps=Math.ceil(Math.hypot(x-e,y-n)/.25);
    for(let k=1;k<=steps;k++)points.push([e+(x-e)*k/steps,n+(y-n)*k/steps]);
  }
  // T-4886. The viaduct decks' reported heights follow the raised edge
  // walks. The former paths were 1.2 m inside the asphalt, 16 cm too high.
  const span=points.filter(([e,n])=>e>1708&&e<1974&&Math.abs(n-via.axis[0][1])<via.width/2);
  assert.ok(span.length>1000,s.id+' missing deck crossing');
  for(const [,n] of span){
    const offset=(n-via.axis[0][1])*(s.way==='in'?-1:1);
    assert.ok(offset>via.width/2-2.2+.3 && offset<via.width/2-.4-.3,
      s.id+' must walk between the curb and parapet');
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
    if(!pavingAt(e,n).some(t=>inside(e,n,t))){
      grass+=.25;
      fail(e>1979||n> -3898,s.id+' break in approach '+at);
      if(process.env.GRASS)console.log('G',s.id,e.toFixed(1),n.toFixed(1));
    }
    // Standing on the viaduct, what is drawn under its deck is not in the way.
    const deck=decksAt(e,n).filter(d=>inside(e,n,d.pts));
    const stand=Math.max(field.sample(e,n),...deck.map(d=>d.y));
    for(const w of wallsAt(e,n))if(!(Number.isFinite(w.top)&&w.top<stand+.2))fail(!near(e,n,w.pts,.3),at+' against '+w.id);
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
  // Short gaps at the fence and the luncheonette's door are outside the
  // viaduct approaches. Keep the original whole-route bound as well.
  fail(grass<=52,s.id+' walks '+grass+' m of grass');
  console.log(s.id,Math.round(total),'m,',grass,'m on grass');
}
if(failures.length)console.log([...new Set(failures)].slice(0,40).join('\n'));
assert.equal(failures.length,0,failures.length+' places too close');
const people=gateArrivals1933();
assert.equal(new Set(people.map(p=>p.id)).size,people.length);
assert.ok(people.filter(p=>p.gate==='in').length>=80&&people.filter(p=>p.gate==='out').length>=35,'a steady stream each way');
for(const p of people){
  assert.ok(p.oneWay&&p.ends===GATE_ENDS_M&&p.phase>=0&&p.phase<1&&p.speed>1&&p.speed<1.5,p.id);
  assert.ok(p.role==='visitor',p.id);
  assert.ok(stretches.some(s=>JSON.stringify(s.path)===JSON.stringify(p.path)),p.id+' follows a checked path');
  if(p.child)assert.equal(p.walkingParty?.order,1,p.id+' needs a companion');
  if(p.walkingParty?.order===1){
    const leader=people.find(r=>r.id===p.walkingParty.id);
    assert.ok(leader&&!leader.child&&leader.gate===p.gate,p.id+' follows an adult');
    assert.equal(leader.speed,p.speed);
    assert.ok(leader.phase>p.phase&&leader.phase-p.phase<.003,p.id+' within a step');
    assert.notDeepEqual(leader.path,p.path,p.id+' has room alongside');
  }
}
// T-4575: the ticket queues and the waiting knots stand on the forecourt's crushed
// stone, 0.3 m off every wall, booth and lamp, a body's width from one another and
// 1 m clear of every line the arrivals and leavers walk; each file starts at its
// booth's window and each buyer faces the one ahead.
const standing=gateQueues1933();
const court=[];
city.group.traverse(mesh=>{
  if(!mesh.isMesh||!/gate-23rd-forecourt/.test(mesh.name??''))return;
  const g=mesh.geometry,p=g.attributes.position,count=g.index?g.index.count:p.count;
  for(let j=0;j<count;j+=3)court.push([0,1,2].map(k=>{const i=g.index?g.index.getX(j+k):j+k;return [p.getX(i),-p.getZ(i)];}));
});
assert.ok(court.length>10,'the forecourt is drawn');
for(const p of standing){
  assert.ok(!new Set(people.map(q=>q.id)).has(p.id),p.id+' twice');
  const paving=p.site==='Twenty-third Street entrance'?court:surface;
  assert.ok(paving.some(t=>inside(p.e,p.n,t)),p.id+' off the forecourt');
  for(const w of walls)assert.ok(!near(p.e,p.n,w.pts,.3),p.id+' against '+w.id);
  for(const s of stretches)for(let i=1;i<s.path.length;i++)
    assert.ok(!near(p.e,p.n,[s.path[i-1],s.path[i]],1),p.id+' in the way of '+s.id);
  for(const q of standing)if(q!==p)assert.ok(Math.hypot(p.e-q.e,p.n-q.n)>.7,p.id+' on '+q.id);
}
for(const booth of ['west','east']){
  // (T-4322: and the one more than the places, away at first, listed where they come up from.)
  const file=standing.filter(p=>p.queue===booth&&p.line.index<p.line.slots.length);
  assert.ok(file.length>=4&&standing.filter(p=>p.queue===booth).length===file.length+1,booth+' queue');
  const fp=walls.find(w=>w.id==='gate_23rd_booth_'+booth);
  assert.ok(fp&&inside(...GATE_BOOTHS_1933[booth],fp.pts),booth+' booth is where the queue thinks');
  assert.ok(Math.hypot(file[0].e-GATE_BOOTHS_1933[booth][0],file[0].n-GATE_BOOTHS_1933[booth][1])<2.2&&file[0].e>GATE_BOOTHS_1933[booth][0]+1.4,booth+' first buyer at the east window');
  for(const [i,p] of file.entries()){
    const [x,y]=i?[file[i-1].e,file[i-1].n]:GATE_BOOTHS_1933[booth];
    const to=(Math.atan2(x-p.e,y-p.n)*180/Math.PI+360)%360;
    assert.ok(Math.abs((p.yaw-to+540)%360-180)<1.5,p.id+' faces away');
    if(i)assert.ok(Math.hypot(x-p.e,y-p.n)<1.1,p.id+' gap');
  }
}
assert.ok(standing.filter(p=>p.waiting!=null).length>=10);
// T-4755. Buyers approach the four staffed windows from the forecourt,
// receive a ticket and walk straight through the collection lane, clear of
// the case, both guide rails and the booths. The public approach remains open.
const lanes=admissionLanes1933();
assert.deepEqual(lanes.map(l=>l.booth),['north_arc','north_drive','31st_north','31st_south']);
for(const {booth,site,slots,window,near:tail,come,leave,stile} of lanes){
  const file=standing.filter(p=>p.queue===booth);
  assert.ok(slots.length>=3&&file.length===slots.length+1,booth+' moving file');
  const cashier=fairUshers1933.find(p=>p.site===site&&p.role==='ticket'&&p.e===window[0]&&p.n===window[1]);
  assert.ok(cashier,booth+' staffed');
  const first=file[0], yaw=cashier.yaw*Math.PI/180;
  assert.ok(Math.hypot(first.e-cashier.e-1.25*Math.sin(yaw),first.n-cashier.n-1.25*Math.cos(yaw))<.01,booth+' at the opening');
  assert.ok(near(...stile,[slots[0],leave],.02),booth+' departure through turnstile');
  const path=[come,tail,...slots.slice().reverse(),leave];
  for(let i=1;i<path.length;i++){
    const [a,b]=path[i-1],[x,y]=path[i], steps=Math.ceil(Math.hypot(x-a,y-b)/.1);
    for(let j=0;j<=steps;j++){
      const e=a+(x-a)*j/steps,n=b+(y-b)*j/steps;
      assert.ok(!terrain.isWater(e,n)&&surface.some(t=>inside(e,n,t)),booth+' off pavement at '+[e,n]);
      for(const w of walls)assert.ok(!near(e,n,w.pts,.34),booth+' intersects '+w.id);
    }
  }
}
// T-4322 (People H37, round 11): the files move (queuePlace1933). Every place a buyer is walked to
// (the file's places, off toward the turnstiles, coming up from the forecourt) is on the forecourt
// and 0.3 m off every wall; coming up they stand 1 m clear of the arrivals' lines, and each walk
// from one place to the next (the crowd walks it straight) keeps 0.3 m off every wall. Over the
// first 60 s each booth serves two buyers at least, and each turn's places stand a body's width
// from one another at every half second.
const moving=standing.filter(p=>p.line);
for(const booth of ['west','east',...lanes.map(p=>p.booth)]){
  const paving=lanes.some(p=>p.booth===booth)?surface:court;
  const line=moving.find(p=>p.queue===booth).line;
  for(const [what,q] of [['leave',line.leave],['near',line.near],['come',line.come]]){
    assert.ok(paving.some(t=>inside(...q,t)),booth+' '+what+' off the forecourt');
    for(const w of walls)assert.ok(!near(...q,w.pts,.3),booth+' '+what+' against '+w.id);
    if(what!=='leave')for(const s of stretches)for(let i=1;i<s.path.length;i++)
      assert.ok(!near(...q,[s.path[i-1],s.path[i]],1),booth+' '+what+' in the way of '+s.id);
  }
  const file=moving.filter(p=>p.queue===booth);
  let served=0, steps=0;
  const was=new Map();
  for(let t=0;t<=60;t+=.5){
    const now=file.map(p=>({p,q:queuePlace1933(p.line,t)}));
    const shown=now.filter(x=>x.q.shown);
    for(const a of shown)for(const b of shown)if(a!==b)assert.ok(Math.hypot(a.q.e-b.q.e,a.q.n-b.q.n)>.7,booth+' '+a.p.id+' on '+b.p.id+' at '+t);
    for(const {p,q} of now){
      const w=was.get(p);
      if(w&&w.shown&&q.shown&&(w.e!==q.e||w.n!==q.n)){
        const k=Math.ceil(Math.hypot(q.e-w.e,q.n-w.n)/.1);
        for(let j=0;j<=k;j++){const e=w.e+(q.e-w.e)*j/k,n=w.n+(q.n-w.n)*j/k;for(const x of walls)assert.ok(!near(e,n,x.pts,.3),p.id+' walks into '+x.id+' at '+t);}
        if(q.slot>=0&&w.slot>q.slot)steps++;
        if(w.slot===0&&q.slot===-1)served++;
      }
      was.set(p,q);
    }
  }
  assert.ok(served>=2,booth+' serves '+served+' in 60 s');
  assert.ok(steps>=served*(file.length-2),booth+' steps up '+steps+' times');
  console.log(booth,'queue:',served,'served and',steps,'steps up in 60 s');
}
console.log(people.length,'people at the 23rd Street gate,',standing.length,'in waiting groups and ticket lines at all gates,',checked,'positions checked');
city.dispose();
