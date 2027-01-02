#!/usr/bin/env node
// Inspect the 1933 shopfronts, roof letters and canvas in both tiers.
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
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const doc=JSON.parse(fs.readFileSync(new URL('data/context/1933.json',root)));
const lookup=id=>doc.fair_districts.flatMap(d=>d.buildings).find(b=>b.id===id);
const [paris,mills,gate]=['streets_paris','midway_funhouse','midway_miniature_village'].map(lookup);
const buildings=[paris,mills,gate];
for(const tier of ['light','full']){
  const {pieces,footprints}=await createFairDistricts([{year:'1933',buildings}],()=>0,null,tier);
  assert.deepEqual(footprints.map(q=>q.pts),buildings.flatMap(r=>r.parts.map(p=>p.pts)));
  const walls=new Map();
  for(const {piece,pick} of pieces){
    const v=piece.geometry.getAttribute('position');
    assert(v.array.every(Number.isFinite));
    for(let i=0;i<v.count;i+=3){
      const key=pick(i/3).id;
      if(!walls.has(key))walls.set(key,[]);
      walls.get(key).push([0,1,2].map(t=>[v.getX(i+t),-v.getZ(i+t),v.getY(i+t)]));
    }
  }
  function check(record,index,j,depth,y,h,count) {
    const p=record.parts[index].pts;
    const next=k=>p[(k+1)%p.length];
    let [a,b]=[p[j],next(j)];
    if(p.reduce((v,[x,z],i)=>v+x*next(i)[1]-z*next(i)[0],0)<0)[a,b]=[b,a];
    const dx=b[0]-a[0],dz=b[1]-a[1],w=Math.hypot(dx,dz);
    const spans=[];
    for(const tri of walls.get(record.id)){
      if(!tri.every(([e,n,z])=>z>=y && z<=h &&
        Math.abs(((e-a[0])*dz-(n-a[1])*dx)/w-depth-.008)<.009))continue;
      const u=tri.map(([e,n])=>((e-a[0])*dx+(n-a[1])*dz)/w);
      if(Math.min(...u)>0&&Math.max(...u)<w)spans.push([Math.min(...u),Math.max(...u)]);
    }
    const boxes=[];
    for(const [l,r] of spans.sort((a,b)=>a[0]-b[0])) {
      if(!boxes.length||l>boxes.at(-1)[1]+.002)boxes.push([l,r]);
      else boxes.at(-1)[1]=Math.max(boxes.at(-1)[1],r);
    }
    assert.equal(boxes.length,count,record.id+' letters at '+y);
    return boxes;
  }
  const sign=check(paris,3,3,.222,7.1,9.02,5);
  for(let k=1;k<5;k++)assert(Math.abs(sign[k][0]-sign[k-1][1]-.236)<.002);
  check(paris,2,5,.112,1.63,2.23,8);
  check(mills,0,0,.246,1.191,1.41,30);
  check(mills,0,0,.246,1.42,1.63,26);
  check(gate,5,4,.191,3.42,3.97,16);
  // T-4885. Count horizontal enamel tops, folding seats and the two
  // sloping awnings in the local frame of the south row of the court.
  const south=footprints.find(q=>q.id===gate.id+':3');
  const [,,b,a]=south.pts;
  const dx=b[0]-a[0],dn=b[1]-a[1],w=Math.hypot(dx,dn);
  const local=([e,n,h])=>[((e-a[0])*dx+(n-a[1])*dn)/w,((e-a[0])*dn-(n-a[1])*dx)/w,h];
  const cafe=walls.get(gate.id).map(t=>t.map(local)).filter(t=>
    t.every(([x,z])=>x>-1.3&&x<10.8&&z>.01&&z<1.8));
  const level=y=>cafe.filter(t=>t.every(([,z,h])=>z>.45&&Math.abs(h-y)<.001));
  assert.equal(level(.826).length,3*(tier==='light'?6:10),'three café tables');
  assert.equal(level(.531).length,12,'six folding chairs');
  assert.equal(cafe.filter(t=>t.every(([,z,h])=>Math.abs(z-.83)<.001&&h>=1.76&&h<=1.811)).length,
    24*(tier==='light'?2:4),'twelve scallops on each awning');
  for(const [p,q] of south.pts.map((p,i)=>[p,south.pts[(i+1)%south.pts.length]]))
    assert(south.walls.some(({a,b})=>a===p&&b===q),'original south wall retained');
  const guards=south.walls.map(({a,b})=>[local(a),local(b)]).filter(t=>t.some(([,z])=>z>.01));
  assert(guards.some(t=>t.every(([x,z])=>x<2&&z>1.45))&&
    guards.some(t=>t.every(([x,z])=>x>6&&z>1.42)),'table groups have collision boundaries');
  assert(guards.every(t=>t.every(([x,z])=>z<1.8&&(x<1.6||x>6.7))),'five metres clear at the counter');
  for (const {piece} of pieces) {
    const normals=piece.geometry.getAttribute('normal');
    for(let i=0;i<normals.count;i++)
      assert(Math.hypot(normals.getX(i),normals.getY(i),normals.getZ(i))>.99,'degenerate face');
  }
  console.log(tier,'Paris, Duke Mills, the village gate and Tavern café verified');
}
