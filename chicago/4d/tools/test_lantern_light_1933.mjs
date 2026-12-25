#!/usr/bin/env node
// T-4638. The lantern-lit places of 1933 after dark: their lamps are laid down where they are
// drawn and join the fair's one lamplight draw, roofs take no light, rooms do, the drives'
// posts have pools, and the moving cars' lamps are drawn at night alone.
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {readFile} from 'node:fs/promises';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const js='../renderers/web/js/';
const {createFairFlags}=await import(js+'fair-flags-1933.js');
const {createFairDistricts}=await import(js+'fair-districts.js');
const {fairLampGlow,fairLight}=await import(js+'fair-lighting-1933.js');
const {laidLamps,lampRow}=await import(js+'night-lamps-1933.js');
const {spaced,carLamps}=await import(js+'lake-shore-drive-1933.js');
const {gradeAt,publishDaylight}=await import(js+'time-of-day.js');
const {Matrix4}=await import('three');
const doc=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url)));
const relight=el=>publishDaylight({grade:gradeAt(el),elevationDeg:el});
const ground=()=>4;
// id: [least lamps of its own, whether it has lamplit rooms]
const places={belgian_village_1933:[19,true],moroccan_village_1933:[8,true],fort_dearborn_1933:[4,true],
  lincoln_group_cabins:[3,true],rutledge_tavern_1933:[1,true],wigwam_1933:[3,true],travel_rail_exhibit_1933:[16,false],
  air_show:[4,true],sky_ride_1933:[8,null]};
const sites=doc.fair_districts.flatMap(d=>d.buildings).filter(b=>b.id in places);
assert.equal(sites.length,Object.keys(places).length);
const rowsOf=[['standard',2100,-3950,5],['globe',2110,-3960,3]];
for(const tier of ['light','full']) {
  const pack=await createFairDistricts([{year:'1933',buildings:sites}],ground,null,tier,createFairFlags(null,tier));
  const laid=laidLamps(), count={};
  for(const {id,parts} of sites) {
    const pts=parts.flatMap(p=>p.pts), xs=pts.map(p=>p[0]), ys=pts.map(p=>p[1]);
    count[id]=laid.filter(l=>l.e>Math.min(...xs)-9&&l.e<Math.max(...xs)+9&&l.n>Math.min(...ys)-9&&l.n<Math.max(...ys)+9).length;
    assert.ok(count[id]>=places[id][0],`${tier} ${id}: ${count[id]} lamps`);
  }
  assert.ok(laid.every(l=>[l.e,l.n,l.h,l.halo,l.pool,l.s].every(Number.isFinite)));
  assert.ok(laid.every(l=>l.y===null||(l.y>5&&l.y<10)),'every lamp hangs where a visitor sees it');
  // One draw for all of them, beside the walk lamps.
  const glow=fairLampGlow(rowsOf,ground,tier,null);
  assert.equal(glow.count,rowsOf.length+laid.length);
  assert.ok(glow.instanceMatrix.array.every(Number.isFinite));
  glow.material.dispose();
  const seen={};
  for(const {piece,pick} of pack.pieces) {
    const f=piece.geometry.getAttribute('aFairFinish'),p=piece.geometry.getAttribute('position');
    if(!f)continue;
    for(let i=0;i<f.count;i+=3) {
      const id=pick(i/3)?.id, role=f.getX(i)>>4;
      if(!(id in places)||id==='sky_ride_1933')continue;
      const low=Math.min(p.getY(i),p.getY(i+1),p.getY(i+2))-4;
      const e=[1,2].map(k=>[p.getX(i+k)-p.getX(i),p.getY(i+k)-p.getY(i),p.getZ(i+k)-p.getZ(i)]);
      const n=[e[0][1]*e[1][2]-e[0][2]*e[1][1],e[0][2]*e[1][0]-e[0][0]*e[1][2],e[0][0]*e[1][1]-e[0][1]*e[1][0]];
      const up=n[1]/(Math.hypot(...n)||1);
      (seen[id]??=new Set()).add(role);
      if(role===12&&low>6)assert.ok(up<.62,id+': a roof takes no lantern light');
    }
  }
  for(const [id,[,rooms]] of Object.entries(places)) if(rooms!==null) {
    assert.ok(seen[id].has(12),id+' takes the light of its lamps');
    if(rooms)assert.ok(seen[id].has(11),id+' has lamplit rooms');
    else assert.ok(seen[id].has(4),id+': the cars are lit inside');
  }
  console.log(tier,JSON.stringify(count));
  pack.dispose?.();
}
// The drives' posts: drawn again, laid again, never twice.
const before=laidLamps().length, line=[[1000,-3000],[1000,-3400]];
assert.equal(spaced(line,48,7).length,laidLamps().length-before);
spaced(line,48,7);
assert.equal(laidLamps().length-before,8);
lampRow('empty');
// The cars' lamps: nothing by day.
const lamps=carLamps(null,4),at=new Matrix4();
const run=n=>{ lamps.begin(); for(let i=0;i<n;i++)lamps.add('sedan',at); lamps.add('tricycle',at); lamps.end(); };
relight(40); assert.equal(fairLight.value,0); run(3); assert.ok(!lamps.mesh.visible&&lamps.mesh.count===0);
relight(-18); run(3); assert.ok(lamps.mesh.visible&&lamps.mesh.count===3);
run(9); assert.equal(lamps.mesh.count,4,'capped');
run(0); assert.ok(!lamps.mesh.visible);
console.log('lantern light 1933 OK');
