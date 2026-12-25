#!/usr/bin/env node
// T-4419: the Pabst Blue Ribbon Casino, Hollywood, the Cactus Pergola and the Seminole village
// stand where their records put them, in both detail tiers, with roofs that face up and a
// triangle count inside their budget; and the visitors resting on the fair's seats sit on real
// seats, facing the way the seat faces, dressed as the fair's visitors.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {register} from 'node:module';
const root=new URL('../',import.meta.url);
const vendor=new URL('renderers/web/vendor/three-0.185.1/',root).href;
register('data:text/javascript,'+encodeURIComponent(`
export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import('three');
const {loadHeightfield}=await import(new URL('tools/measure_anchors.mjs',root));
const {createFairDistricts}=await import(new URL('renderers/web/js/fair-districts.js',root));
const {pergolaPlan,pergolaSeats}=await import(new URL('renderers/web/js/cactus-pergola-1933.js',root));
const {seatsOf,taken,sitterOf,SIT_CAP,SIT_NEAR_M,createFairSitters}=await import(new URL('renderers/web/js/fair-sitters-1933.js',root));
const {POSTURES}=await import(new URL('renderers/web/js/human-life.js',root));
const doc=JSON.parse(fs.readFileSync(new URL('data/context/1933.json',root)));
const sites=doc.fair_districts.flatMap(d=>d.buildings);
const terrain=await loadHeightfield('e1933_burnham_park');
const sources=new Set(fs.readdirSync(new URL('data/sources/',root)).map(f=>f.replace(/\.json$/,'')));
const ids=['pabst_casino_1933','hollywood_1933','leif_eriksen_concession','seminole_village_1933'];
const records=ids.map(id=>sites.find(r=>r.id===id));
for (const [i,r] of records.entries()) {
  assert.ok(r,ids[i]);
  assert.ok(r.source_ids.length && r.source_ids.every(s=>sources.has(s)),r.id+' sources');
}
const [pabst,hollywood,pergola,seminole]=records;
assert.ok(pabst.source_ids.includes('tribune_1933_06_04_pabst_casino_ad'));
// Triangles per record, light then full: the island and the village stay cheap on a phone.
const budget={light:[3000,2200,2800,2200],full:[8000,5500,5600,4500]};
const ground=(e,n)=>terrain.sample(e,n);
for (const tier of ['light','full']) {
  for (const [i,r] of records.entries()) {
    const {pieces,footprints}=await createFairDistricts([{year:'1933',buildings:[r]}],ground,null,tier);
    const meshes=pieces.map(p=>p.piece);
    let tris=0;
    for (const m of meshes) {
      const pos=m.geometry.getAttribute('position');
      assert.equal(pos.count%3,0,r.id);
      assert.ok(pos.array.every(Number.isFinite),r.id+' finite');
      tris+=pos.count/3;
    }
    assert.ok(tris<budget[tier][i],`${tier} ${r.id} ${tris} triangles`);
    assert.equal(footprints.length,r.parts.filter(p=>!p.base_m).length,r.id+' footprints');
    // Seen from straight above, each place reads its own roof, facing up, at its height.
    const top=([e,n])=>{
      const hit=new THREE.Raycaster(new THREE.Vector3(e,300,-n),new THREE.Vector3(0,-1,0)).intersectObjects(meshes,false)[0];
      assert.ok(hit,`${r.id} roof at ${e},${n}`);
      assert.ok(hit.face.normal.y>.5,`${r.id} roof faces up at ${e},${n}`);
      assert.equal(pieces.find(p=>p.piece===hit.object).pick(hit.faceIndex).id,r.id);
      return hit.point.y-ground(e,n);
    };
    if (r===pabst) {
      const es=r.parts[0].pts.map(p=>p[0]), ns=r.parts[0].pts.map(p=>p[1]);
      const c=[(Math.min(...es)+Math.max(...es))/2,(Math.min(...ns)+Math.max(...ns))/2];
      // T-4426: the elevation read from the guide's p.134 photograph: fascia at 9.0 m,
      // terrace on the band's top at 5.95 m, and no awning (the as-built photograph shows none).
      assert.ok(Math.abs(top([c[0]-4,c[1]+6])-9)<.3,'upper storey roof');
      assert.ok(Math.abs(top([c[0]-14.5,c[1]])-5.95)<.3,'terrace floor');
      assert.ok(Math.abs(top([c[0]-12.5,c[1]])-9)<.3,'upper storey, no awning');
      assert.ok(top([c[0]+5,c[1]])>7.8,'pylon');
      assert.ok(Math.abs(top([2389,-3660])-6)<1.3,'dance canopy');
    }
    if (r===hollywood) {
      // T-4423: the View Book's three studios: the Sound Stage drum, the long block, the low block.
      assert.ok(Math.abs(top([2419.5,-3601])-18)<.3,'sound stage drum');
      assert.ok(Math.abs(top([2422,-3625])-14)<.3,'long studio roof');
      assert.ok(Math.abs(top([2421,-3650])-10.5)<.3,'low studio roof');
    }
    if (r===pergola) {
      const {c,inner,outer,from,to}=pergolaPlan(r), mid=(from+to)/2, rr=(inner+outer)/2;
      assert.ok(Math.abs(top([c[0]+rr*Math.cos(mid),c[1]+rr*Math.sin(mid)])-15.24)<.3,'pergola roof');
      assert.ok(top(c)<4,'open sky over the fountain');
    }
    if (r===seminole) {
      for(const hut of r.parts.slice(3)){
        const mid=hut.pts.reduce(([e,n],[x,y])=>[e+x/4,n+y/4],[0,0]);
        assert.ok(top(mid)>4.4,'chickee ridge');
      }
    }
  }
}
// The pergola: a horseshoe opening west, its benches under the roof facing the fountain.
const plan=pergolaPlan(pergola);
assert.ok(plan.outer>10.5&&plan.outer<12&&plan.inner>4.5&&plan.inner<6,'horseshoe radii');
const seats=pergolaSeats(pergola);
assert.equal(seats.length,10);
for (const s of seats) {
  const r=Math.hypot(s.e-plan.c[0],s.n-plan.c[1]);
  assert.ok(r>plan.inner+1&&r<plan.outer-1,'bench under the roof');
  assert.ok(Math.abs(Math.hypot(...s.toward)-r)<1e-6);
}
// The seated visitors: every seat is on a real seat, facing the way it faces.
const rows=doc.fair_furnishings;
// The Belgian Village's café chairs are checked against the drawing in test_city_doors_1933.mjs.
const all=seatsOf(rows,[pergola]).filter(s=>!s.key.startsWith('village:'));
const count=kind=>rows.filter(r=>r[0]===kind).length;
assert.equal(all.length,4*(count('table')+count('lido'))+2*count('bench')+count('chair')+10);
const near=(s,[kind,e,n])=>Math.hypot(s.at[0]-e,s.at[1]-n)<1e-6&&s.key.startsWith(kind);
for (const s of all.filter(s=>!s.key.startsWith('pergola'))) {
  const row=rows.find(r=>near(s,r));
  assert.ok(row,s.key);
  const [kind,,,h,yaw]=row;
  if(kind==='lido') {
    const heading=s.heading*Math.PI/180;
    const d=Math.hypot(s.e-row[1],s.n-row[2]);
    assert.ok(Math.abs(d-.345*row[6])<1e-6 && Math.abs(s.seat-.195*h)<1e-6,s.key);
    assert.ok(Math.hypot(s.e+d*Math.sin(heading)-row[1],s.n+d*Math.cos(heading)-row[2])<1e-6,'face the parasol');
    continue;
  }
  assert.ok(Math.hypot(s.e-row[1],s.n-row[2])<(kind==='table'?.95*h+.5:.6),s.key+' on its seat');
  assert.ok(s.seat>.3&&s.seat<.6,s.key+' seat height');
  const turn=((s.heading-yaw)%360+360)%360, off=a=>Math.abs(((turn-a)%360+540)%360-180);
  assert.ok(off(0)<1e-6||off(180)<1e-6,s.key+' faces as its seat');
}
const busy=taken(all);
assert.ok(busy.length>all.length*.3&&busy.length<all.length*.6,'about two seats in five taken');
assert.deepEqual(taken(all).map(s=>s.key),busy.map(s=>s.key),'the same seats every visit');
for (const s of busy.slice(0,60)) {
  const d=sitterOf(s);
  assert.ok(d.asset_id&&d.look1933?.role==='visitor',s.key);
}
// An occupied picnic table can carry a lunch. Empty tables, tables under
// the Pabst parasols and the benches should have no stray food.
const {furnishFair} = await import(new URL('renderers/web/js/fair-furnishings.js',root));
const tablesOnly=rows.filter(row=>row[0]==='table');
const occupied=new Set(busy.map(s=>s.key));
for(const [e,n,side] of doc.picnic_lunches) {
  const key='table:'+e.toFixed(2)+':'+n.toFixed(2);
  assert(occupied.has(key+':-0.42:'+(side===1?'a':'b')) && occupied.has(key+':0.42:'+(side===1?'b':'a')),key);
}
const lunchTables=[];
for (const detail of ['full','light']) {
  const furniture=furnishFair(tablesOnly,()=>0,null,detail,'1933',null,null,null,[],doc.picnic_lunches);
  const served=new Set();
  for(const mesh of furniture.meshes) {
    if (!mesh.name.endsWith(':table')) continue;
    const attr=mesh.geometry.attributes.position;
    const coords=new THREE.Box3().setFromBufferAttribute(attr);
    assert(coords.max.y>=1 && coords.max.y<1.55);
    if (coords.max.y<=1.001) continue;
    for(let i=0;i<mesh.count;i++) {
      const m=new THREE.Matrix4();
      mesh.getMatrixAt(i,m);
      const pos=new THREE.Vector3().setFromMatrixPosition(m);
      const key='table:'+pos.x.toFixed(2)+':'+(-pos.z).toFixed(2);
      assert(pos.x>2500 && busy.some(s=>s.key.startsWith(key+':')), key+' lunch with a seated visitor');
      served.add(key);
    }
  }
  assert.equal(served.size,12);
  lunchTables.push([...served].sort());
}
assert.deepEqual(...lunchTables);

// T-4506. The two decks are level even when the ground under the tables
// slopes. Check the actual cup instances against the visitors and the chairs.
const terraceRows=rows.filter(r=>r[0]==='lido'||r[0]==='lido_floor');
const visitors=busy.filter(s=>s.deck);
assert.equal(visitors.length,14);
assert.equal(new Set(visitors.map(s=>s.at.join())).size,7);
assert.equal(visitors.filter(s=>s.deck[3]===.76).length,4);
const slope=(e,n)=>175+(e-2035)*.04+(n+3210)*.02;
const deckY=s=>slope(s.deck[1],s.deck[2])+s.deck[3];
for(const tier of ['light','balanced','full']) {
  const guests=taken(seatsOf(terraceRows,[],tier));
  assert.equal(guests.length,SIT_CAP[tier]);
  const f=furnishFair(terraceRows,slope,null,tier,'1933');
  const cups=f.meshes.filter(m=>m.name.endsWith(':lido_refreshment'));
  const served=new Set();
  for(const mesh of cups) {
    const bounds=new THREE.Box3().setFromBufferAttribute(mesh.geometry.attributes.position);
    assert(Math.abs(bounds.min.y)<1e-5 && bounds.max.y>.09,'cup rests on the top');
    for(let i=0;i<mesh.count;i++) {
      const m=new THREE.Matrix4();
      mesh.getMatrixAt(i,m);
      const chair=new THREE.Vector3(0,0,.345*1.92).applyMatrix4(m);
      const guest=guests.find(s=>Math.hypot(s.e-chair.x,s.n+chair.z)<.001);
      assert(guest && !served.has(guest.key),'one cup per occupied chair');
      assert(Math.abs(chair.y-deckY(guest)-2.52*.309)<.001,'cup and table on the same deck');
      served.add(guest.key);
    }
  }
  assert.equal(served.size,guests.length);
  for(const [x,n] of [[2600,0],[2035,guests.length]]) {
    f.update(.1,{position:{x,z:3202}});
    assert.equal(cups.reduce((v,m)=>v+m.count,0),n);
  }
}

assert.ok(POSTURES.bench?.planted==='seat');
for (const tier of ['full','balanced','light']) assert.ok(SIT_CAP[tier]>=4&&SIT_CAP[tier]<=16&&SIT_NEAR_M[tier]>=40,tier);
// T-4425: past the whole figures' ring every other taken seat is the crowd's (crowd.js addSource):
// each once, never one drawn whole, dressed as its whole figure would be, set into the seat to the hip.
{
  const humans={createActor(inst){return {inst,root:{removeFromParent(){}},setState(){},setPosture(){},place(){},update(){},dispose(){}};}};
  let changes=0;
  const {figureGroundHeight}=await import('../renderers/web/js/deck-surface.js');
  const {decks}=furnishFair(terraceRows,slope,null,'full','1933');
  const onTerrace=(e,n)=>figureGroundHeight({surfaceHeight:slope,isWater:()=>false},decks,e,n);
  for(const tier of ['light','balanced','full']) {
    const local=createFairSitters({humans,tier,rows,ground:onTerrace,group:{add(){}}});
    for(const [x,z] of [[1990,3190],[2041.5,3202],[2031,3216]]) {
      local.update(.1,{position:{x,z}});
      if(x<2000) continue;
      assert.equal(local.figures.filter(a=>a.inst.id.startsWith('sitter:lido:')).length,SIT_CAP[tier]);
      assert(!local.outdoors({e:x,n:-z},35).some(o=>o.person.startsWith('sit1933:lido:')));
    }
    local.dispose();
  }
  const terrace=createFairSitters({humans,tier:'full',rows:terraceRows,ground:onTerrace,group:{add(){}}});
  const view={e:2041.5,n:-3202};
  const far=terrace.outdoors(view,80);
  assert.equal(far.length,visitors.length);
  for(const o of far) {
    const s=visitors.find(v=>'sit1933:'+v.key===o.person);
    assert(Math.abs(o.y+.93-deckY(s)-s.seat-.09)<1e-6,'distant hips follow deck '+o.person);
  }
  terrace.update(.1,{position:{x:view.e,z:-view.n}});
  assert.equal(terrace.figures.length,SIT_CAP.full);
  for(const a of terrace.figures) {
    const s=visitors.find(v=>'sitter:'+v.key===a.inst.id);
    assert(Math.abs(a.standY+.12-deckY(s)-s.seat-.09)<1e-6,'near hips follow deck');
  }
  terrace.dispose();
  const ground=()=>176.2;
  const sit=createFairSitters({humans,tier:'light',rows,records:[pergola],ground,group:{add(){}},changed:()=>changes++});
  const grove=busy.filter(s=>s.key.startsWith('table')).sort((a,b)=>a.e-b.e)[0];
  const v={e:grove.e+5,n:grove.n};
  const before=sit.outdoors(v,320,10000);
  sit.update(0.1,{position:{x:v.e,y:2,z:-v.n}});
  assert.ok(sit.figures.length===SIT_CAP.light&&changes===1,'whole figures made, and the crowd told');
  const list=sit.outdoors(v,320,10000);
  assert.equal(list.length,before.length-SIT_CAP.light,'the seats drawn whole are not the crowd\'s');
  const whole=new Set(sit.figures.map(a=>a.inst.id.replace(/^sitter:/,'')));
  assert.equal(new Set(list.map(o=>o.person)).size,list.length,'each seat once');
  for (const o of list) {
    const key=o.person.replace(/^sit1933:/,''), s=busy.find(q=>q.key===key);
    assert.ok(s&&!whole.has(key),o.person);
    assert.ok(o.far===true&&o.d<=320&&Math.abs(o.d-Math.hypot(s.e-v.e,s.n-v.n))<1e-9,o.person+' far, at its seat');
    assert.equal(o.asset_id,sitterOf(s).asset_id,o.person+' dressed as its whole figure');
    const hip=o.asset_id.startsWith('child_')?.62:.93;
    assert.ok(Math.abs(o.y+hip-(176.2-(s.deck?0:.012)+s.seat+.09))<1e-9,o.person+' sunk to the hip at the seat');
    assert.ok(o.at.e===s.e&&o.at.n===s.n&&o.at.heading_deg===s.heading,o.person+' facing as the seat');
  }
  assert.ok(list.every((o,i)=>!i||list[i-1].d<=o.d),'nearest first');
  assert.equal(sit.outdoors(v,320,5).length,5,'within the crowd\'s limit');
  sit.update(0.1,{position:{x:v.e+5000,y:2,z:-v.n}});
  assert.ok(sit.figures.length===0&&changes===2,'walked off: back to the crowd');
  sit.dispose();
}
// The casino's garden tables carry parasols, and palms stand round the village.
const tables=rows.filter(r=>r[0]==='table'&&r[1]>2360&&r[1]<2410&&r[2]<-3640&&r[2]>-3680);
assert.ok(tables.length>=12,'Pabst garden tables');
assert.ok(tables.every(t=>rows.some(r=>r[0]==='parasol'&&r[1]===t[1]&&r[2]===t[2])),'a parasol at each table');
const palms=rows.filter(r=>r[0]==='palm'&&r[1]>2180&&r[1]<2270&&r[2]<-4560&&r[2]>-4640);
assert.ok(palms.length>=10,'palms round the Seminole village');
console.log(`island south 1933: 4 places in both tiers, ${seats.length} pergola seats, ${busy.length} of ${all.length} seats taken, ${tables.length} garden tables, ${palms.length} palms`);

// T-4462: draw both records together. The thatched Florida Show booth
// and the named village previously drew two arenas on top of each other.
const {at,ARENA,TANK}=await import(new URL('renderers/web/js/florida-arena-1933.js',root));
const {createWalker,WALK}=await import(new URL('renderers/web/js/walker.js',root));
const scene=JSON.parse(fs.readFileSync(new URL('data/scenes/1933.json',root)));
const florida=sites.filter(r=>['lincoln_drive_booths','seminole_village_1933','seminole_grounds_1933'].includes(r.id));
assert.equal(florida.length,3);
const {rows:levels,tread,rise,ring}=ARENA;
assert.equal(levels,9);
const seat=seminole.parts[2], huts=seminole.parts.slice(3);
assert.equal(huts.length,10);
assert.equal(seat.pts.length,8,'one U in the map');
// Compare each footprint against the outside of the U in its own axes.
// Clearing the enclosing rectangle also keeps the aisle and the ring open.
const [e0,n0]=at(0,0),[ex,nx]=at(1,0),[ez,nz]=at(0,1);
const projected=(pts,a,b)=>pts.map(([e,n])=>((e-e0)*(a-e0)+(n-n0)*(b-n0)));
const outside=(pts,a,b,margin)=>{
  const edge=projected(seat.pts,a,b),part=projected(pts,a,b);
  return Math.min(...edge)-Math.max(...part)>margin || Math.min(...part)-Math.max(...edge)>margin;
};
for(const pts of [...huts.map(h=>h.pts),...palms.map(([,e,n])=>[[e,n]])]){
  assert.ok(outside(pts,ex,nx,1) || outside(pts,ez,nz,1),'hut or palm intrudes on seating');
}
const datum=Math.max(...seat.pts.map(p=>ground(...p)));
const centroid=pts=>pts.reduce(([x,y],[u,v])=>[x+u/pts.length,y+v/pts.length],[0,0]);
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const close=(x,y)=>Math.abs(x-y)<.001;
// Track both contact points on the actual head instance through the hold.
// Travel and visibility use the service clock, including a spectator arriving
// halfway through a reduced-motion pause.
const {createFloridaShow}=await import(new URL('renderers/web/js/florida-handler-1933.js',root));
const {PERIOD}=await import(new URL('renderers/web/js/florida-show-1933.js',root));
function checkPerformance({service,meshes},tier){
  const head=meshes.find(m=>m.name.endsWith('alligators-head'));
  const camera=new THREE.PerspectiveCamera();
  const [e,n]=at(14,23);
  camera.position.set(e,datum+2,-n);
  let disposed=0,created=0;
  const humans={shown:true,group:new THREE.Group(),createActor(instance){
    assert.equal(instance.appearance.asset_id,'anonymous_working_driver_1904');
    assert.equal(instance.scene,'1933');
    created++;
    return {root:new THREE.Group(),setState(){},place(){},update(){},dispose(){disposed++;},
      setPosture(kind){this.posture=kind==='stand'?null:{kind};}};
  }};
  const show=createFloridaShow({humans,service,tier});
  const matrix=new THREE.Matrix4();
  const world=(actor,[x,y,z])=>{
    const h=actor.heading*Math.PI/180, sin=Math.sin(h), cos=Math.cos(h);
    return new THREE.Vector3(actor.e+z*sin-x*cos,actor.standY+y,-actor.n-z*cos-x*sin);
  };
  const dt=1/20;
  let gripFrames=0;
  for(let i=0;i<PERIOD*20;i++){
    show.update(dt,camera);
    const actor=show.actor;
    if(service.showTime>6.6 && service.showTime<16){
      assert.equal(actor.posture.kind,'crouch');
      head.getMatrixAt(4,matrix);
      for(const [key,d,h] of [['r',.265,.224],['l',.47,.005]]){
        const contact=new THREE.Vector3(0,h,-d).applyMatrix4(matrix);
        assert.ok(world(actor,actor.handsOn[key]).distanceTo(contact)<.002,'hand target tracks moving head');
      }
      gripFrames++;
    }
    service.update(dt);
  }
  assert.ok(gripFrames>180);
  assert.equal(show.actor.posture,null);
  assert.equal(created,1);
  for(let i=0;i<10;i++)service.update(1);
  show.update(dt,camera);
  const paused=show.actor.handsOn;
  show.update(.5,camera);
  assert.deepEqual(show.actor.handsOn,paused,'no clock drift');
  humans.shown=false;
  show.update(dt,camera);
  assert.equal(humans.group.children.length,0);
  humans.shown=true;
  show.update(dt,camera);
  assert.deepEqual(show.actor.handsOn,paused,'return directly to the hold');
  camera.position.x+=140;
  show.update(dt,camera);
  assert.equal(humans.group.children.length,0);
  show.dispose();
  assert.equal(disposed,2);
}
for(const tier of ['light','full']){
  const {pieces,footprints,decks,services}=await createFairDistricts([{year:'1933',buildings:florida}],ground,null,tier);
  const stand=decks.filter(d=>d.id.includes(':florida-stand:'));
  assert.equal(stand.length,3*levels);
  const boundary=footprints.find(f=>f.id===seminole.id+':3');
  assert.equal(boundary.walls.length,7,'three rear rails and the four sides of the animal pen');
  const shows=services.filter(s=>s.meshes.some(m=>m.name.includes('florida-alligators')));
  assert.equal(shows.length,1,'one cast of moving alligators');
  assert.equal(shows[0].meshes[0].count,5);
  checkPerformance(shows[0],tier);
  const meshes=pieces.map(p=>p.piece);
  // The other record's invented banner used to eclipse the photographed
  // two-line board. Sight both lines from the drive view in STALLS.md.
  const [b,a]=florida.find(f=>f.id==='lincoln_drive_booths').parts[0].pts;
  const [u,v]=b.map((n,i)=>(n-a[i])/dist(a,b)), [ce,cn]=centroid([b,a]);
  const eye=new THREE.Vector3(2269.6,datum+1.65,4582.5);
  for(const h of [4.96,5.38])for(const dx of [-1.5,0,1.5]){
    const aim=new THREE.Vector3(ce+u*dx-1.25*v,datum+h,-(cn+v*dx+1.25*u)).sub(eye);
    const [hit]=new THREE.Raycaster(eye,aim.clone().normalize(),0,aim.length()+.1).intersectObjects(meshes,false);
    assert.ok(hit && Math.abs(aim.length()-hit.distance)<.2,'unobstructed Florida Show sign');
    assert.equal(pieces.find(p=>p.piece===hit.object).pick(hit.faceIndex).id,'lincoln_drive_booths');
  }
  const surface=([e,n])=>{
    const ray=new THREE.Raycaster(new THREE.Vector3(e,datum+10,-n),new THREE.Vector3(0,-1,0));
    const [hit]=ray.intersectObjects(meshes,false);
    assert.ok(hit,'surface at '+[e,n]);
    assert.equal(pieces.find(p=>p.piece===hit.object).pick(hit.faceIndex).id,seminole.id);
    return {y:hit.point.y-datum,finish:hit.object.geometry.attributes.aFairFinish.getX(3*hit.faceIndex)};
  };
  // No second water surface above the sand and no static stand over the tank.
  for(let x=ring.x0+.3;x<ring.x1;x+=.5) for(let z=ring.z0+.3;z<ring.z1;z+=.5){
    const {y,finish}=surface(at(x,z));
    const inside=p=>x>TANK.x0-p && x<TANK.x1+p && z>TANK.z0-p && z<TANK.z1+p;
    assert.ok(close(y,inside(0)?TANK.water:inside(.22)?TANK.curb:.035),'clear ring at '+[x,z]);
    if(inside(0))assert.equal(finish,6,'reflective water without window light');
  }
  const walker=createWalker({camera:new THREE.PerspectiveCamera(),
    terrain:{surfaceHeight:ground,walkHeight:ground,isWater:()=>false},decks,spawn:scene.spawn});
  walker.setContextFootprints(()=>footprints);
  const move={forward:1,strafe:0,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}};
  const {state}=walker;
  const position=()=>[state.e,state.n];
  for(const d of stand) {
    const m=centroid(d.pts);
    assert.ok(close(surface(m).y+datum,d.y) && close(walker.surfaceAt(...m),d.y),d.id+' matches a tread');
  }
  // From the drive, enter beside the booth, walk the entire aisle
  // between the pen and the U, then return on the other side of the booth.
  const [driveE,driveN]=at(42,3.9);
  walker.teleport({local_e:driveE,local_n:driveN});
  for(const end of [at(24,3.9),at(24,9.4),at(9.4,9.4),at(9.4,22.1),at(24,22.1),at(24,19.1),at(42,19.1)]){
    state.yaw=-Math.atan2(end[0]-state.e,end[1]-state.n);
    for(let k=0;k<320&&dist(position(),end)>.09;k++)walker.update(.02,move);
    assert.ok(dist(position(),end)<.1,'walk through public aisle to '+end);
  }
  for(const along of [r=>at(15,ring.z0-r),r=>at(ring.x0-r,15.8),r=>at(15,ring.z1+r)]){
    const start=along(-.68),end=along((levels-.5)*tread);
    const yaw_deg=Math.atan2(end[0]-start[0],end[1]-start[1])*180/Math.PI;
    walker.teleport({local_e:start[0],local_n:start[1],yaw_deg});
    for(const forward of [1,-1]){
      const goal=forward===1?end:start,visited=new Set();
      for(let k=0;k<160&&dist(position(),goal)>.09;k++){
        walker.update(.02,{...move,forward});
        visited.add(Math.round((state.groundY-datum)/rise));
      }
      assert.ok(dist(position(),goal)<.1,'finish bank at '+goal+' from '+position());
      for(let i=1;i<=levels;i++)assert.ok(visited.has(i),'walk through row '+i);
      if(forward===1){
        const eye=new THREE.Vector3(state.e,state.groundY+WALK.eyeHeight,-state.n);
        const [e,n]=at(16.4,15.8);
        const target=new THREE.Vector3(e,datum+TANK.water+.1,-n).sub(eye);
        const sightline=new THREE.Raycaster(eye,target.clone().normalize(),0,target.length());
        assert.equal(sightline.intersectObjects(meshes,false).length,0,'clear view into tank');
      }
    }
  }
  // A visitor approaching from the drive stops at the east rail.
  const [e,n]=at(23,15.8),[x,y]=at(ring.x1,15.8);
  walker.teleport({local_e:e,local_n:n,yaw_deg:Math.atan2(x-e,y-n)*180/Math.PI});
  for(let k=0;k<30;k++)walker.update(.02,move);
  assert.ok(Math.abs(dist(position(),[x,y])-WALK.radius)<.03,'ring rail holds visitor out');
}
console.log('Florida Show: one tank and cast, three clear banks climbed both ways in both tiers');

// T-4500. Exercise the drinking fixtures alongside the other lawn furniture
// in this same gate step. The fixture test can also run on its own.
await import('./test_fair_drinking_1933.mjs');
