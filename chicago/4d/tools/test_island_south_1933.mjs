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
const {seatsOf,taken,sitterOf,SIT_CAP,SIT_NEAR_M}=await import(new URL('renderers/web/js/fair-sitters-1933.js',root));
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
const budget={light:[3000,2200,1200,2200],full:[8000,5500,2600,4500]};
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
      assert.ok(Math.abs(top([c[0]-4,c[1]+6])-7.9)<.3,'upper storey roof');
      assert.ok(Math.abs(top([c[0]-14.5,c[1]])-4.4)<.3,'terrace floor');
      assert.ok(Math.abs(top([c[0]-12.5,c[1]])-6.4)<.5,'striped awning');
      assert.ok(top([c[0]+5,c[1]])>7.8,'pylon');
      assert.ok(Math.abs(top([2389,-3660])-6)<1.3,'dance canopy');
    }
    if (r===hollywood) assert.ok(Math.abs(top([2422,-3613])-13.5)<.3,'studio roof');
    if (r===pergola) {
      const {c,inner,outer,from,to}=pergolaPlan(r), mid=(from+to)/2, rr=(inner+outer)/2;
      assert.ok(Math.abs(top([c[0]+rr*Math.cos(mid),c[1]+rr*Math.sin(mid)])-15.24)<.3,'pergola roof');
      assert.ok(top(c)<3,'open sky over the fountain');
    }
    if (r===seminole) {
      const hut=r.parts[5].pts, mid=hut.reduce(([e,n],[x,y])=>[e+x/4,n+y/4],[0,0]);
      assert.ok(top(mid)>3.5,'chickee ridge');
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
const all=seatsOf(rows,[pergola]);
const count=kind=>rows.filter(r=>r[0]===kind).length;
assert.equal(all.length,4*count('table')+2*count('bench')+count('chair')+10);
const near=(s,[kind,e,n])=>Math.hypot(s.at[0]-e,s.at[1]-n)<1e-6&&s.key.startsWith(kind);
for (const s of all.filter(s=>!s.key.startsWith('pergola'))) {
  const row=rows.find(r=>near(s,r));
  assert.ok(row,s.key);
  const [kind,,,h,yaw]=row;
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
assert.ok(POSTURES.bench?.planted==='seat');
for (const tier of ['full','balanced','light']) assert.ok(SIT_CAP[tier]>=4&&SIT_CAP[tier]<=16&&SIT_NEAR_M[tier]>=40,tier);
// The casino's garden tables carry parasols, and palms stand round the village.
const tables=rows.filter(r=>r[0]==='table'&&r[1]>2360&&r[1]<2410&&r[2]<-3640&&r[2]>-3680);
assert.ok(tables.length>=12,'Pabst garden tables');
assert.ok(tables.every(t=>rows.some(r=>r[0]==='parasol'&&r[1]===t[1]&&r[2]===t[2])),'a parasol at each table');
const palms=rows.filter(r=>r[0]==='palm'&&r[1]>2180&&r[1]<2270&&r[2]<-4560&&r[2]>-4640);
assert.ok(palms.length>=10,'palms round the Seminole village');
console.log(`island south 1933: 4 places in both tiers, ${seats.length} pergola seats, ${busy.length} of ${all.length} seats taken, ${tables.length} garden tables, ${palms.length} palms`);
