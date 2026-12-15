// SPDX-License-Identifier: GPL-3.0-or-later
// T-4262. Exercise the generated tile boundaries and actual triangle ownership.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import('three');
const {createDowntownFronts}=await import('../renderers/web/js/downtown-fronts-1893.js');
const read=async file=>JSON.parse(await readFile(new URL('../data/'+file+'.json',import.meta.url)));
const {downtown_fronts:fronts}=await read('context/1893_downtown');
assert.equal(fronts.length,445);
const keyed=fronts.filter(r=>r.confidence==='reconstructed');
assert.equal(keyed.length,64);
assert.equal(fronts.filter(s=>!s.id.startsWith('downtown_1893_front_')).length,124);
assert.equal(new Set(fronts.map(s=>s.id)).size,fronts.length);
const byId=id=>fronts.find(r=>r.id==='downtown_1893_'+id);
assert.equal(byId('masonic').height_m,92.659);
assert.equal(byId('central_music').stories,6);
assert.equal(byId('palmer').stories,9);
assert.equal(byId('leiter').stories,8);
assert.equal(byId('great_northern').stories,16);
assert.equal(byId('cyclorama').style,'cyclorama');
assert.equal(byId('monadnock').stories,16);
assert.equal(byId('hartford').stories,14);
assert.ok(byId('auditorium_extension').n<-1235);
assert.ok(byId('auditorium_wing').n<byId('auditorium_extension').n);
assert.ok(fronts.every(r=>r.pts.every(([e])=>e>650)));
assert.ok(byId('mandel').source_ids.includes('chicago_telephone_1892_downtown'));
assert.ok(byId('reeves').source_ids.includes('blue_book_1893_downtown_addresses'));
assert.deepEqual(byId('leiter').faces,[0,2,3]);
for(const id of new Set(fronts.flatMap(s=>s.source_ids))) {
  const source=await read('sources/'+id);
  assert.ok(source.verified&&source.asset_use==='geometry',id);
}
const down=new THREE.Vector3(0,-1,0);
let full;
for(const detail of ['full','light']) {
  const {pieces,footprints,buildings}=createDowntownFronts(fronts,()=>3,null,detail);
  assert.equal(buildings,fronts.length);
  assert.deepEqual(footprints.map(fp=>fp.pts),fronts.map(b=>b.pts));
  assert.ok(pieces.length<fronts.length/2);
  let total=0;
  for(const {piece} of pieces) {
    const attributes=piece.geometry.attributes;
    for(const attr of Object.values(attributes)) {
      assert.equal(attr.count,attributes.position.count);
      assert.ok(attr.array.every(Number.isFinite));
    }
    assert.ok(attributes._confidence.array.every(g=>g===1));
    total+=attributes.position.count/3;
  }
  const meshes=pieces.map(({piece})=>piece);
  const pick=(e,n)=>new THREE.Raycaster(new THREE.Vector3(e,150,-n),down).intersectObjects(meshes,false)[0];
  for(const record of fronts) {
    const hit=pick(record.e,record.n);
    assert.ok(hit,record.label);
    const tile=pieces.find(({piece})=>piece===hit.object);
    assert.equal(tile.pick(hit.faceIndex).id,record.id);
    assert.ok(Math.abs(hit.point.y-record.height_m-3)<.01,record.label);
  }
  // Preserve the Alley Elevated approach, State/Randolph and State/Monroe.
  for(const [e,n] of [[874.88,-1235.04],[903,-1212],[821,-255],[826,-668]])assert.ok(!pick(e,n));
  // Preserve the Dearborn library reserve and the public alleys each side of State.
  for(const [e,n] of [[1091,-351],[777,-47],[901,-48]])assert.ok(!pick(e,n),'closed open space at '+[e,n]);
  if(detail==='full') full=total;
  else assert.ok(total<full);
  console.log('1893 downtown',detail,buildings,'buildings',pieces.length,'tiles',total,'triangles');
}
