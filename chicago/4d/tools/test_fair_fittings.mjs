// SPDX-License-Identifier: GPL-3.0-or-later
// T-4768. Inspect the actual instanced models at the fairs' two detail levels.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
register('./horse_support_vendor_loader.mjs', import.meta.url);
const { Mesh, Raycaster, Vector3 }=await import('three');
const { furnishFair }=await import('../renderers/web/js/fair-furnishings.js');

function probe({geometry,material}) {
  const local=new Mesh(geometry,material);
  return (origin,dir)=>new Raycaster(new Vector3(...origin),new Vector3(...dir)).intersectObject(local);
}
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,`${a} differs from ${b}`);
for (const year of ['1893','1933']) {
  const historic=year==='1893', lamp=historic?'lantern':'globe';
  const doc=JSON.parse(readFileSync(new URL('../data/context/'+year+'.json',import.meta.url)));
  const rows=doc.fair_furnishings.filter(([kind])=>kind==='bench'||kind===lamp);
  for (const detail of ['full','light']) {
    const light=detail==='light';
    const {meshes}=furnishFair(rows,()=>0,null,detail,year);
    const group=k=>meshes.filter(m=>m.name==='context:fair:furnishing:'+k && m.visible);
    const seats=group('bench'), lights=group(lamp);
    assert.deepEqual(seats.map(m=>m.count).sort((a,b)=>a-b),historic?[3,235]:[386]);
    const count=lights.reduce((total,m)=>total+m.count,0);
    // T-4953: 507 with the lamp that plate 103 shows beside the lecture hall on the Midway.
    // Three fewer lamps and eight fewer benches than in 2026: their ground beside the fountain and the
    // North Canal is water on plates 3, 5, 24 and 115 (photographed_banks in terrain-pixels.json).
    assert.equal(count,historic?504:84);
    const seat=seats.find(m=>m.count>3), cast=probe(seat);
    assert(seat.geometry.attributes.position.count/3<=(light?110:142));
    for (const s of [-1,1]) {
      // The sitter anchors in fair-sitters-1933.js stay on the seat.
      near(cast([s*.45,1,.03],[0,-1,0])[0].point.y,.534);
      assert.equal(cast([0,.2,0],[s,0,0]).length,0,'daylight between legs');
      for (const z of [-.17,.17]) assert(cast([0,.2,z],[s,0,0]).length,'splayed legs');
      for (const y of [.65,.775,.90]) {
        const mid=cast([0,y,-1],[0,0,1]);
        const end=cast([s*.76,y,-1],[0,0,1]);
        near(mid[0].point.z,end[0].point.z); // No post cutting through a board.
        near(end.at(-1).point.z-mid.at(-1).point.z,.038);
      }
    }
    for (const mesh of meshes.filter(m=>m.name.endsWith(':'+lamp))) {
      const {position,normal,color}=mesh.geometry.attributes;
      assert(position.count/3<=(historic?(light?131:532):(light?75:325)));
      let glass=0;
      for(let i=0;i<position.count;i++) {
        const p=new Vector3().fromBufferAttribute(position,i);
        const n=new Vector3().fromBufferAttribute(normal,i);
        near(n.length(),1);
        if (color.getX(i)<.85) continue;
        glass++;
        if (historic) {
          near(n.x*p.z-n.z*p.x,0); // Radial around the turned bowl.
        } else {
          p.y-=.942;
          near(p.length(),.058);
          near(n.dot(p.normalize()),1);
        }
      }
      assert(glass>0);
      if(historic){
        const across=probe(mesh);
        for(const s of [-1,1]) for(const y of [.845,.868]) {
          const hits=across([0,y,0],[s,0,0]);
          const depths=new Set(hits.map(hit=>hit.distance.toFixed(6)));
          assert.equal(depths.size,3,'bowl and both walls of fork');
          assert(hits[0].distance<.02901 && hits.at(-2).distance>hits[0].distance);
        }
      }
    }
    console.log(year, detail, seat.count, 'open benches and', count, lamp, 'lights');
  }
}
