#!/usr/bin/env node
// T-4423: the rest of the Midway and the island south of the Sky Ride. The Hey Dey, the Rapids
// (the April map's Barrels), the Seminole show's archery ground and high-dive ladder, the
// Egyptian Temple, the Pabst Casino's revolving stage and boardwalk, and the Boy Scouts' camp
// stand where their records put them, in both detail tiers, with roofs that face up, a triangle
// count inside their budget, sources that resolve, and moving parts that move.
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
const doc=JSON.parse(fs.readFileSync(new URL('data/context/1933.json',root)));
const sites=doc.fair_districts.flatMap(d=>d.buildings);
const terrain=await loadHeightfield('e1933_burnham_park');
const ground=(e,n)=>terrain.sample(e,n);
const sources=new Set(fs.readdirSync(new URL('data/sources/',root)).map(f=>f.replace(/\.json$/,'')));
// Triangles per record [light, full], whether it moves, and the flags it flies.
const plan={
  heydey_1933:{budget:[1300,2700],moves:true,flags:2}, // T-4593: fence and rail, steps, name board, kiosk (was 900, 1500)
  rapids_1933:{budget:[900,1500],moves:true,flags:0},
  seminole_grounds_1933:{budget:[1800,3200],moves:false,flags:0},
  egyptian_temple_1933:{budget:[2000,3500],moves:false,flags:0},
  pabst_garden_1933:{budget:[800,1200],moves:true,flags:0},
  scout_camp_1933:{budget:[700,1100],moves:false,flags:1},
};
const centre=pts=>pts.reduce(([x,y],[e,n])=>[x+e/pts.length,y+n/pts.length],[0,0]);
let moved=0;
for (const [id,{budget,moves,flags}] of Object.entries(plan)) {
  const r=sites.find(x=>x.id===id);
  assert.ok(r,id+' in the 1933 context');
  assert.ok(r.source_ids.length && r.source_ids.every(s=>sources.has(s)),id+' sources');
  assert.ok(r.note && r.confidence==='reconstructed',id+' says it is reconstructed');
  for (const [t,tier] of ['light','full'].entries()) {
    const flown=[];
    const out=await createFairDistricts([{year:'1933',buildings:[r]}],ground,null,tier,{fly:(...a)=>flown.push(a)});
    const meshes=out.pieces.map(p=>p.piece);
    let tris=0;
    for (const m of meshes) {
      const pos=m.geometry.getAttribute('position');
      assert.equal(pos.count%3,0,id);
      assert.ok(pos.array.every(Number.isFinite),id+' finite');
      tris+=pos.count/3;
    }
    assert.ok(tris<budget[t],`${tier} ${id} ${tris} triangles`);
    assert.equal(out.footprints.length,r.parts.filter(p=>!p.base_m).length,id+' footprints');
    assert.equal(flown.length,flags,id+' flags');
    // The moving part: a clock that turns its instances, and stands still at dt 0.
    const services=out.services.filter(s=>s.record===r);
    assert.equal(services.length,moves?1:0,id+' services');
    for (const {service,meshes:moving} of services) {
      assert.ok(moving.length && moving.every(m=>m.isInstancedMesh),id+' instanced');
      const snap=()=>moving.flatMap(m=>Array.from(m.instanceMatrix.array));
      const before=snap();
      service.update(0);
      assert.deepEqual(snap(),before,id+' still at dt 0');
      for (let i=0;i<40;i++) service.update(.5);
      const after=snap();
      assert.ok(after.every(Number.isFinite),id+' moving finite');
      assert.notDeepEqual(after,before,id+' moves');
      moved++;
    }
    // Seen from straight above, each place reads its own roof, facing up, at its height.
    const top=([e,n])=>{
      const hit=new THREE.Raycaster(new THREE.Vector3(e,300,-n),new THREE.Vector3(0,-1,0)).intersectObjects(meshes,false)[0];
      assert.ok(hit,`${id} roof at ${e},${n}`);
      assert.ok(hit.face.normal.y>.5,`${id} roof faces up at ${e},${n}`);
      assert.equal(out.pieces.find(p=>p.piece===hit.object).pick(hit.faceIndex).id,id);
      return hit.point.y-ground(e,n);
    };
    if (id==='egyptian_temple_1933') {
      const [e,n]=centre(r.parts[0].pts);
      assert.ok(Math.abs(top([e-6,n])-r.parts[0].height_m)<.1,'temple cornice over the front block');
      assert.ok(Math.abs(top([e+3,n])-5.97)<.1,'the plain hall behind is lower (View Book)');
    }
    if (id==='scout_camp_1933') for (const p of r.parts) {
      const [e,n]=centre(p.pts);
      assert.ok(Math.abs(top([e,n])-p.height_m)<.25,'tent ridge');
    }
    if (id==='seminole_grounds_1933') {
      const [e,n]=centre(r.parts[0].pts);
      assert.ok(top([e,n])>3,'shelter roof');
    }
    if (id==='pabst_garden_1933') {
      // The boardwalk is walkable along the shore, a little above the ground.
      const walk=r.parts[1], decks=out.decks.filter(d=>d.id.startsWith(id+':walk:'));
      assert.ok(walk.base_m>0 && decks.length>=4,'boardwalk decks');
      for (const d of decks) {
        const [e,n]=centre(d.pts);
        assert.ok(d.noFall && d.y-ground(e,n)>.1 && d.y-ground(e,n)<1,'boardwalk height');
      }
    }
  }
}
assert.equal(moved,6,'the Hey Dey, the Rapids barrel and the Pabst stage move in both tiers');
console.log(`midway three 1933: ${Object.keys(plan).length} places in both tiers, ${moved/2} moving parts`);
