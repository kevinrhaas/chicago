// T-4795. Check the close flower tubs on both render tiers.
import assert from 'node:assert/strict';
import { register } from 'node:module';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/three.module.js',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  return s==='three'?{url:'${vendor}',shortCircuit:true}:next(s,c);
}`),import.meta.url);
const {fairFlowers}=await import('../renderers/web/js/fair-flowers-1893.js');
const {createFairFlowers}=await import('../renderers/web/js/fair-flowers-1933.js');

const near=(a,b)=>Math.abs(a-b)<1e-6;
for (const light of [false,true]) {
  const {body}=fairFlowers('planter',null,light,true);
  const {position:p,fairPlant}=body.attributes;
  assert(p.count/3<=(light?4500:18732));
  // Count paired bevels at the foot of each face. Each board must
  // return to the dark backing instead of floating in front of it.
  for (let side=0;side<4;side++) {
    const offsets=new Set();
    for(let i=0;i<p.count;i++) {
      if(fairPlant.getX(i)!==0 || !near(p.getY(i),0)) continue;
      const x=p.getX(i), z=p.getZ(i);
      const depth=[x,z,-x,-z][side], u=[z,-x,-z,x][side]/depth;
      if(near(depth,.243) && Math.abs(u)<.839) offsets.add(u);
    }
    assert.equal(offsets.size,14,'two fitted edges per board');
  }
  body.dispose();

  const {meshes}=createFairFlowers([['planter',0,0,1,0,'#fec700']],()=>0,null,light?'light':'full');
  const clay=meshes.find(m=>m.name.endsWith(':clay'));
  const {position:q,fairPlant:parts}=clay.geometry.attributes;
  assert(q.count/3<=(light?3056:10178));
  // A relief integrated with the clay shares every edge between
  // the foot and collar. Only the two boundary rings have free edges.
  const seams=new Map(), grooves=new Set();
  const key=i=>[q.getX(i),q.getY(i),q.getZ(i)].join();
  for(let i=0;i<q.count;i+=3) {
    const ids=[i,i+1,i+2];
    if(!ids.every(j=>parts.getX(j)===0 && q.getY(j)>.133 && q.getY(j)<.461)) continue;
    for(const [k,j] of ids.entries()) {
      const other=ids[(k+1)%3];
      if(near(q.getY(j),.349) && Math.hypot(q.getX(j),q.getZ(j))<.25) grooves.add(key(j));
      if(near(q.getY(j),q.getY(other)) && !near(q.getY(j),.349)) continue;
      const edge=[key(j),key(other)].sort().join('|');
      seams.set(edge,(seams.get(edge)??0)+1);
    }
  }
  assert.equal(grooves.size,16);
  assert(seams.size>0 && [...seams.values()].every(n=>n===2),'continuous fluted wall');
  for(const m of meshes) { m.geometry.dispose(); m.dispose(); }
  clay.material.dispose();
}
console.log('PASS fitted timber and continuous clay planter walls on both tiers');
