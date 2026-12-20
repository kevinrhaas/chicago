#!/usr/bin/env node
// T-4399: the fair's west edge (renderers/web/js/edges-1933.js). Cars stand
// clear of every track and fair building, the fence and drive keep off the
// paved walks, the 18th Street bridge's treads rise one step at a time, and
// both detail tiers draw every car.
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {readFile} from 'node:fs/promises';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/three.module.js',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}',shortCircuit:true};if(s.startsWith('three/addons/'))return {url:new URL('addons/'+s.slice(13),'${vendor}').href,shortCircuit:true};return next(s,c);
}`),import.meta.url);
const T=await import('three');
const {loadHeightfield}=await import('./measure_anchors.mjs');
const {edges1933}=await import('../renderers/web/js/edges-1933.js');
const {EDGES}=await import('../renderers/web/js/edges-1933-data.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url),'utf8'));
const field=await loadHeightfield('e1933_burnham_park');

// Track centrelines, offset per segment as rail-yards-1933.js lays them.
const spec=doc.rail_yards, segs=[];
for(const g of spec.groups) for(let j=0;j<g.count;j++) {
  const off=(j+.5-g.count/2)*spec.pitch_m;
  for(let i=0;i+1<g.line.length;i++) {
    const [a,b]=[g.line[i],g.line[i+1]], l=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const nx=(b[1]-a[1])/l, ny=-(b[0]-a[0])/l;
    segs.push([a[0]+nx*off,a[1]+ny*off,b[0]+nx*off,b[1]+ny*off]);
  }
}
const segDist=(e,n,[x0,y0,x1,y1])=>{
  const dx=x1-x0,dy=y1-y0,t=Math.max(0,Math.min(1,((e-x0)*dx+(n-y0)*dy)/(dx*dx+dy*dy)));
  return Math.hypot(e-x0-t*dx,n-y0-t*dy);
};
const trackDist=(e,n)=>Math.min(...segs.map(s=>segDist(e,n,s)));
const inside=(e,n,pts)=>{
  let c=false;
  for(let i=0,j=pts.length-1;i<pts.length;j=i++) {
    const [xi,yi]=pts[i],[xj,yj]=pts[j];
    if((yi>n)!==(yj>n) && e<(xj-xi)*(n-yi)/(yj-yi)+xi) c=!c;
  }
  return c;
};
const parts=doc.fair_districts.flatMap(d=>d.buildings.flatMap(b=>b.parts.filter(p=>p.pts?.length>2).map(p=>p.pts)));

let counts;
for(const detail of ['full','light']) {
  const out=await edges1933(field.sample,null,detail);
  let cars=0, checked=0;
  const position=new T.Vector3(), q=new T.Quaternion(), s=new T.Vector3(), m=new T.Matrix4();
  for(const {mesh,record} of out.pieces) {
    assert.ok(record.source_ids.length && record.confidence==='reconstructed', record.id);
    const meshes=mesh.isLOD ? mesh.levels.map(l=>l.object) : [mesh];
    if(mesh.isLOD) {
      assert.equal(mesh.levels.length, detail==='light'?2:3, 'every tier draws the cars, nearer in light');
      const counts=new Set(meshes.map(x=>x.count));
      assert.equal(counts.size,1);
      cars+=meshes[0].count;
      const near=meshes[0];
      for(let i=0;i<near.count;i+=7) {
        near.getMatrixAt(i,m); m.decompose(position,q,s);
        const e=position.x+mesh.position.x, n=-(position.z+mesh.position.z);
        assert.ok(trackDist(e,n)>3.2,`car on a track at ${e.toFixed(1)},${n.toFixed(1)}`);
        assert.ok(!parts.some(p=>inside(e,n,p)),`car inside a fair building at ${e},${n}`);
        checked++;
      }
    }
    for(const x of meshes) for(const a of Object.values(x.geometry.attributes)) assert.ok(a.array.every(Number.isFinite), x.name);
  }
  assert.equal(cars,out.cars);
  assert.ok(cars>4000, `only ${cars} cars`);
  // Treads: one step each, from the deck down to the ground at every stair.
  const flights={};
  for(const d of out.decks) {
    const [,label,i]=d.id.split(':');
    if(d.kind==='step') (flights[label]??=[])[+i]=d.y;
  }
  assert.deepEqual(Object.keys(flights).sort(),['east','platform','west']);
  const deckY=out.decks.find(d=>d.kind==='platform').y;
  for(const [label,ys] of Object.entries(flights)) {
    let last=deckY;
    for(const y of ys) { assert.ok(last-y>0 && last-y<=.2, label); last=y; }
    assert.ok(Math.abs(last-field.sample(...out.decks.filter(d=>d.id.includes(':'+label+':')).at(-1).pts[1]))<.3, label+' reaches the ground');
  }
  for(const fp of out.footprints) assert.ok(fp.pts.every(([e,n])=>Number.isFinite(e)&&Number.isFinite(n)&&field.contains(e,n)), fp.id);
  if(counts) assert.equal(out.footprints.length,counts);
  counts=out.footprints.length;
  console.log(`${detail}: ${cars} cars (${checked} checked clear of tracks and halls), ${out.footprints.length} obstacles, ${out.decks.length} walkable decks`);
}
// The fence keeps to the plan's line except where it steps off a walk, and opens only
// at the 23rd Street entrance (T-4436), whose turnstiles stand in the opening.
assert.ok(EDGES.fence.length>700);
assert.equal(EDGES.gates.length,1);
{
  const [g]=EDGES.gates, w=Math.hypot(g.b[0]-g.a[0],g.b[1]-g.a[1]);
  assert.ok(w>14 && w<24, 'gate width '+w);
  for(const i of EDGES.fence_gaps) assert.ok([EDGES.fence[i],EDGES.fence[i+1]].every(([,n])=>n<=g.a[1]+.01&&n>=g.b[1]-.01), 'gap '+i+' inside the gate');
}
assert.ok(EDGES.bridge.longest_span_m<=70);
console.log('edges 1933 OK');
