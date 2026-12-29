#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Test against the same portable skeleton, clips and meshopt asset as the app.
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {readFile} from 'node:fs/promises';
const here=new URL('../',import.meta.url);
const vendor=new URL('renderers/web/vendor/three-0.185.1/',here);
register('data:text/javascript,'+encodeURIComponent(`export async function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import(new URL('three.module.js',vendor));
const {GLTFLoader}=await import(new URL('addons/loaders/GLTFLoader.js',vendor));
const {MeshoptDecoder}=await import(new URL('addons/libs/meshopt_decoder.module.js',vendor));
const {fairPeople1933,createFairPeople1933}=await import(new URL('renderers/web/js/fair-people-1933.js',here));
const {placeLoops1933}=await import(new URL('renderers/web/js/fair-crowd-1933.js',here));
globalThis.self??=globalThis;
function geometryOnly(bytes) {
  const n = bytes.readUInt32LE(12), doc = JSON.parse(bytes.subarray(20, 20 + n));
  for (const m of doc.materials ?? []) {
    delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture;
    if (m.pbrMetallicRoughness) { delete m.pbrMetallicRoughness.baseColorTexture; delete m.pbrMetallicRoughness.metallicRoughnessTexture; }
  }
  const json0 = Buffer.from(JSON.stringify(doc)), json = Buffer.concat([json0, Buffer.alloc(-json0.length & 3, 32)]);
  const bin = bytes.subarray(28 + n), out = Buffer.alloc(28 + json.length + bin.length);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(json.length, 12); out.writeUInt32LE(0x4e4f534a, 16); json.copy(out, 20);
  out.writeUInt32LE(bin.length, 20 + json.length); out.writeUInt32LE(0x004e4942, 24 + json.length); bin.copy(out, 28 + json.length);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}
// Follow complete journeys rather than just the initial, staggered poses.
// Every circuit must remain continuous, including across its clock wrap.
function checkOutings(states){
  const groups=new Map();
  for(const s of states.filter(s=>s.person.circuit)){
    const {path}=s.person;
    if(!groups.has(path))groups.set(path,[]);
    groups.get(path).push(s);
  }
  let stops=0,through=0;
  for(const [path,group] of groups){
    const length=path.slice(1).reduce((sum,[x,y],i)=>sum+Math.hypot(x-path[i][0],y-path[i][1]),0);
    const duration=length/group[0].person.speed+10;
    // T-4636: through a village gate and on the North Bridge's 3 m foot strips the two lanes of a
    // walk are 1 to 1.1 m apart, so people pass at arm's length there and nowhere else.
    const id=group[0].person.id,tight=id.startsWith('place_1933_')&&placeLoops1933[+id.split('_')[2]][6]<.85;
    const apart=tight?.95:1.7;
    let paused=false,resumed=false;
    for(let t=0;t<duration;t+=.2){
      for(const [i,a] of group.entries()){
        const {e,n,yaw,metres,person}=a;
        a.moving(a,t);
        if(t>0){
          assert.ok(Math.hypot(a.e-e,a.n-n)<=person.speed*.2+.0001,person.id);
          assert.ok(Math.cos(a.yaw-yaw)>.8,person.id+' turn');
          assert.ok(a.metres>=metres && a.metres-metres<.27,person.id+' stride');
        }
        if(i===0 && !a.walking && a.pitch<-.03)paused=true;
        if(i===0 && paused && a.walking && !a.pitch)resumed=true;
        for(let j=0;j<i;j++){
          const b=group[j];
          assert.ok(Math.hypot(a.e-b.e,a.n-b.n)>apart,person.id+' circuit spacing');
        }
      }
    }
    if(paused){assert.ok(resumed);stops++;}
    else through++;
  }
  assert.ok(stops>10 && through>10);
  const [a,b]=states.slice(0,2);
  assert.ok(a.person.companion && b.person.companion);
  let spoke=false,replied=false,glanced=false;
  for(let t=0;t<60;t+=.1){
    a.moving(a,t);b.moving(b,t);
    assert.equal(a.walking,b.walking);
    assert.ok(Math.abs(Math.hypot(a.e-b.e,a.n-b.n)-.92)<.001);
    if(a.walking && Math.abs(a.glance)>.35 && a.glance*b.glance<0)glanced=true;
    if(a.gesture>.6 || b.gesture>.6){
      const yaw=Math.atan2(b.e-a.e,b.n-a.n);
      assert.ok(Math.cos(a.yaw-yaw)>.98 && Math.cos(b.yaw-yaw)<-.98);
      if(a.gesture>.6 && Math.abs(b.pitch)>.06)spoke=true;
      if(b.gesture>.6 && Math.abs(a.pitch)>.06)replied=true;
    }
  }
  assert.ok(spoke && replied && glanced);
  console.log(groups.size,'circuits,',stops,'lookouts,',through,'continuous walks');
}

const bytes=geometryOnly(await readFile(new URL('assets/humans/web/anonymous_working_driver_1904.lod3.glb',here)));
const gltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes,'');
const ground=(e,n)=>4+e*.0001+n*.0002;
for(const detail of ['full','light']){
  let quiet=false;
  const layer=fairPeople1933({gltf,ground,detail,reduce:()=>quiet});
  const {records,states,group}=layer;
  assert.equal(new Set(records.map(r=>r.id)).size,records.length);
  const eye=new THREE.PerspectiveCamera();
  const show=s=>{eye.position.set(s.e,6,-s.n);layer.update(0,eye,'09:15');};
  show(states[0]);
  const roles=new Set();
  let count=0;
  for(const s of states){
    const r=s.person;
    assert.ok([s.e,s.n,s.yaw,s.height,r.dy].every(Number.isFinite),r.id);
    assert.ok(s.height>=1 && s.height<2,r.id);
    roles.add(r.role);
    if(r.child){
      assert.ok(states.some(t=>!t.person.child && t.person.site===r.site &&
        Math.hypot(t.e-s.e,t.n-s.n)<2.1),r.id);
    }
  }
  for(const role of ['ticket','guide','grounds','waiter','police','operator','usher','vendor','visitor']){
    const s=states.find(v=>v.person.role===role);
    assert.ok(s,role);
    show(s);
    const {mesh}=s.figure;
    assert.ok(mesh.isSkinnedMesh && mesh.parent===group);
    const g=mesh.geometry;
    const {position,normal,color,skinIndex,skinWeight}=g.attributes;
    assert.ok(g.index.count/3<11000);
    for(const a of [normal,color,skinIndex,skinWeight,position]){
      assert.equal(a.count,position.count);
      assert.ok(a.array.every(Number.isFinite));
    }
    for(let i=0;i<position.count;i++){
      assert.ok(Math.abs(skinWeight.getX(i)+skinWeight.getY(i)+skinWeight.getZ(i)-1)<.0001);
      assert.ok(skinIndex.getX(i)<mesh.skeleton.bones.length);
    }
    const pose=()=>mesh.skeleton.bones.map(b=>b.rotation.toArray().slice(0,3));
    const a=pose();
    for(let i=0;i<5;i++)layer.update(.16,eye,'09:15');
    assert.notDeepEqual(pose(),a);
    assert.equal(mesh.position.y,ground(s.e,s.n)+s.person.dy);
    quiet=true;
    layer.update(.1,eye,'09:15');
    const frozen=pose(),p=mesh.position.clone();
    layer.update(.1,eye,'09:15');
    assert.deepEqual(pose(),frozen);
    assert.ok(p.equals(mesh.position));
    quiet=false;
    count++;
  }
  const s=states.find(v=>v.moving);
  show(s);
  const start=s.figure.mesh.position.clone();
  for(let i=0;i<25;i++)layer.update(.2,eye,'12:45');
  assert.ok(start.distanceTo(s.figure.mesh.position)>.1);
  layer.update(.1,eye,'03:30');
  assert.ok(states.every(s=>!s.figure||['police','grounds'].includes(s.person.role)));
  const sweeper=states.find(v=>v.person.action==='sweep');
  show(sweeper);
  assert.ok(sweeper.figure);
  layer.update(.1,eye,'15:00');
  assert.ok(!sweeper.figure);
  const wiping=states.find(v=>v.person.action==='wipe' && v.person.counter<.8);
  show(wiping);
  const rag=wiping.figure.mesh.children.find(c=>c.isMesh);
  assert.ok(rag);
  const x=rag.position.x;
  layer.update(.24,eye,'12:45');
  assert.notEqual(rag.position.x,x);
  assert.ok(Math.abs(rag.position.y*wiping.figure.mesh.scale.y-wiping.person.counter)<.02);
  // A cloth travels over the café table or the narrow service ledge.
  // Test all four corners and the palm across a complete wiping stroke.
  for(const s of states.filter(s=>s.person.action==='wipe')){
    show(s);
    const {mesh,pose}=s.figure;
    const rag=mesh.children.find(c=>c.isMesh && !c.isInstancedMesh);
    const forearm=mesh.skeleton.getBoneByName('forearmR');
    for(let step=0;step<24;step++){
      pose(step*.16,0,false);
      mesh.updateMatrixWorld(true);
      const grip=forearm.localToWorld(new THREE.Vector3(-.017,-.312,.03));
      const center=rag.getWorldPosition(new THREE.Vector3());
      assert.ok(grip.distanceTo(center)<.065,s.person.id+' cloth out of reach '+grip.distanceTo(center));
      for(const x of [-.074,.074])for(const z of [-.0525,.0525]){
        const pt=mesh.worldToLocal(rag.localToWorld(new THREE.Vector3(x,0,z)));
        const across=pt.x*mesh.scale.x,reach=pt.z*mesh.scale.z;
        if(s.person.counter<.8){
          assert.ok(Math.hypot(across,.8-reach)<.36,s.person.id+' beyond octagonal café table');
        }else assert.ok(reach>.39&&reach<.71,s.person.id+' off the worktop');
      }
    }
  }
  eye.position.set(0,2,0);
  layer.update(.1,eye,'12:45');
  assert.equal(group.children.length,0);
  checkOutings(states);
  layer.dispose();
  console.log(detail,records.length,'positions,',count,'roles, walking, shifts, motion settings and disposal');
}

// Kevin 2026-12-17: the same outings and posts on the shared people, walked by crowd.js.
{
  let hour=12;
  let seconds=0;
  const source=createFairPeople1933(()=>hour,undefined,null,{now:()=>seconds});
  // T-4755. Read through the same moving source as crowd.js. The clock
  // selects an admission period, while real seconds advance the file.
  const lineAt=(booth,minute,t=0)=>{
    hour=minute/60; seconds=t;
    const line=source.people.find(p=>p.record.queue===booth)?.record.line;
    assert.ok(line,booth);
    const [e,n]=line.slots[0];
    return source.outdoors({e,n},15,200).filter(p=>p.record.queue===booth);
  };
  for(const [booth,start,end] of [
    ['adler_show',570,603], ['wings_show',1115,1143], ['ge_magic',540,1320],
    ['stadium',540,1320], ['stadium_back',540,1320],
  ]) {
    assert.equal(lineAt(booth,start-1).length,0,booth);
    assert.equal(lineAt(booth,end).length,0,booth);
    const heads=new Set();
    for(let t=0;t<64;t+=2.5){
      const file=lineAt(booth,start,t);
      assert.ok(file.length>=2,booth);
      for(const [i,p] of file.entries()){
        if(p.slot===0)heads.add(p.person);
        for(const q of file.slice(i+1))
          assert.ok(Math.hypot(p.at.e-q.at.e,p.at.n-q.at.n)>.75,booth+' spacing');
      }
    }
    assert.ok(heads.size>=3,booth+' advances');
  }
  for(const h of [19,20,21]){
    assert.ok(lineAt('wings_show',h*60-10).length>=5);
    assert.equal(lineAt('wings_show',h*60+10).length,0);
  }
  assert.ok(lineAt('adler_show',630).length>=6);
  assert.equal(lineAt('adler_show',1110).length,0);
  hour=12; seconds=0;
  assert.equal(source.people.length,new Set(source.people.map(p=>p.person)).size);
  for(const asset of source.assetIds)assert.match(asset,/_1904(_|$)/,'a portable person, not the primitive wardrobe');
  const visitors=source.people.filter(p=>p.role==='visitor');
  assert.ok(visitors.length>4500 && visitors.length<5300,'about half of the July visitor register');
  const busiest=source.outdoors({e:2200,n:-4400},600,1560);
  const publicRows=busiest.filter(p=>p.role==='visitor');
  assert.ok(publicRows.length>=770 && publicRows.length<=780,'leave the saved visitor slots free');
  const partyIds=new Set(busiest.filter(p=>p.party).map(p=>p.party.id));
  assert.ok(partyIds.size>75);
  const visibleIds=new Set(busiest.map(p=>p.person));
  for(const p of visitors)if(p.party && partyIds.has(p.party.id))assert.ok(visibleIds.has(p.person),'keep party at visitor cutoff');
  const walks=source.people.filter(p=>p.path);
  assert.ok(walks.length>500,'the outings walk');
  for(const p of walks){
    assert.ok(Number.isFinite(p.phase)&&p.pace>0,p.person);
    if(p.record.circuit)assert.equal(p.returnPath,p.path,'a closed circuit is its own way back');
    else if(p.record.oneWay)assert.equal(p.returnPath,null,'a gate arrival walks one way and fades at its ends (T-4442)');
    else assert.deepEqual(p.returnPath,[...p.path].reverse());
  }
  assert.ok(source.people.filter(p=>p.record.child).every(p=>p.asset_id.startsWith('child_')));
  const eye={e:2200,n:-4400};
  const near=source.outdoors(eye,150,300);
  assert.ok(near.length>20&&near.every((p,i)=>!i||near[i-1].d<=p.d),'nearest first');
  assert.ok(source.outdoors(eye,150,5).length===5);
  hour=3;
  assert.ok(source.outdoors(eye,10000,2000).every(p=>p.role!=='visitor'||/Midway|Carter|Paris|Heidelberg|Odditorium|Cyclone|Bozo|Lindy|Flying Turns/i.test(p.site)),
    'visitors gone at 3 a.m. but the Midway stragglers');
  console.log('1933 crowd source',source.people.length,'people,',walks.length,'walking');
}
// T-4390: every man of the fair's staff wears what the clothing study gives his work (the peaked cap, the
// police helmet), never the 1904 body's own derby; every task they have is one a figure can do; and
// one posted on a ride's stage stands on its boards.
{
  const {wornDress}=await import(new URL('renderers/web/js/human-wear.js',here));
  const {TASKS}=await import(new URL('renderers/web/js/human-tasks.js',here));
  const {people:staff}=createFairPeople1933(()=>14,undefined,()=>2);
  const uniform=new Set(['usher','ticket','operator','police','guide']);
  let men=0,tasks=new Set();
  for(const p of staff){
    if(p.task){tasks.add(p.task);assert.ok(TASKS[p.task],p.person+': '+p.task);}
    if(p.path||!uniform.has(p.role)||p.record.sex!=='m')continue;
    const d=wornDress(null,{id:p.person,personId:null,instance:{scene:'1933',appearance:{asset_id:p.asset_id,dress_key:p.person,look1933:p.look1933}}});
    men++;assert.ok(d?.hat && d.hide.some(h=>h.startsWith('headwear_derby')),p.person+' in a derby');
  }
  assert.ok(men>30,'the staff in uniform');
  for(const t of ['sell_ticket','serve','buy','wipe','sweep','dispatch','usher'])assert.ok(tasks.has(t),t+' at work');
  const stage=staff.find(p=>p.record.id==='post_turns_platform');
  assert.ok(Math.abs(stage.floor-2.69)<1e-9,'the dispatcher on his platform');
}

// T-4390: a driver's hands stay on the rim as the coach's wheel turns under them, the riders differ
// from one another, and Light seats fewer whole figures than Full but never none.
{
  const R=await import(new URL('renderers/web/js/fair-riders-1933.js',here));
  const {BUS_WHEEL}=await import(new URL('renderers/web/js/bus-wheel-1933.js',here));
  const [sx,sy,sz]=BUS_WHEEL.seat,hub=[BUS_WHEEL.hub[1]-sy,BUS_WHEEL.hub[2]-(sz-R.SPOT_UNDER_SEAT),BUS_WHEEL.hub[0]-sx];
  for(const steer of [-.6,0,.6]) {
    const {l,r}=R.driverGrip(steer);
    for(const h of [l,r])assert.ok(Math.abs(Math.hypot(...h.at.map((v,i)=>v-hub[i]))-BUS_WHEEL.r)<1e-3,'a fist on the rim at '+steer);
    assert.ok(Math.hypot(...l.at.map((v,i)=>v-r.at[i]))>.2,'one hand to each side of the wheel');
  }
  const riders=[...R.RIDER_LOOKS.m,...R.RIDER_LOOKS.f];
  assert.equal(new Set(riders.map(x=>JSON.stringify([x.look1933,x.complexion,x.asset_id]))).size,riders.length,'six different riders');
  assert.ok(R.RIDER_CAP.full>R.RIDER_CAP.light&&R.RIDER_CAP.light>=2,'whole riders at every detail');
}
