#!/usr/bin/env node
// T-4286. Inspect the garden and fair prototypes in local coordinates.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { blossom } from '../renderers/web/js/blossom.js';

function rose(rank,spent) {
  const points=[], faces=[];
  blossom('cup',[0,0,0],[0,1,0],1,rank,
    (p,n,k,tissue)=>points.push({p,n,tissue})-1,
    (a,b,c)=>faces.push([a,b,c]),true,spent);
  return {points,faces:faces.filter((_,i)=>i%2===0)};
}

// Opening the bud may bend the blade but cannot rotate the calyx on
// its pedicel. The dried hip must meet that very same pedicel.
const base=rank=>rose(rank,0).points.filter(v=>v.tissue==='sepal'&&v.p[1]===.04).map(v=>v.p);
assert.equal(base(.21).length,10);
assert.deepEqual(base(.21),base(.84));
const dry=rose(1,1);
assert(dry.points.some(v=>v.p[1]===-.12),'hip reaches the neck');
const edges=new Map();
for(const tri of dry.faces) {
  if(tri.some(i=>dry.points[i].tissue==='sepal')) continue;
  for(let i=0;i<3;i++) {
    const key=[tri[i],tri[(i+1)%3]].sort((a,b)=>a-b).join();
    edges.set(key,(edges.get(key)??0)+1);
  }
}
assert(edges.size>=15 && [...edges.values()].every(n=>n===2),'closed receptacle');
assert(dry.faces.length<=15 && rose(1,0).faces.length<=113);

const vendor=new URL('../renderers/web/vendor/three-0.185.1/three.module.js',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  return s==='three'?{url:'${vendor}',shortCircuit:true}:next(s,c);
}`),import.meta.url);
const { fairFlowers }=await import('../renderers/web/js/fair-flowers-1893.js');
const { createFairFlowers }=await import('../renderers/web/js/fair-flowers-1933.js');

// 1893. Two upper petals carry the blotch. Every vertex of a given
// triangle decodes into the same band, including on the shallow tier.
for(const kind of ['planter','flowerbed']) for(const light of [true,false]) {
  const {body,petals}=fairFlowers(kind,null,light,true);
  const uv=(petals??body).attributes.gardenLeaf;
  let upper=0,lower=0;
  for(let i=0;i<uv.count;i+=3) {
    if(uv.getY(i)>-3 || uv.getY(i)<-7) continue;
    const flag=uv.getX(i)>6;
    for(let k=i;k<i+3;k++) {
      assert.equal(uv.getX(k)>6,flag);
      assert(Math.abs(uv.getX(k)-(flag?8:4))<2);
    }
    if(flag) upper++; else lower++;
  }
  if(kind==='planter') {
    assert(upper>0 && 3*upper===2*lower,'two guides on each five-petalled flower');
  } else {
    // Both triangles at a petal's base meet the same stem. Group by
    // position so a guide on a rose cannot mask a missing one elsewhere.
    const p=petals.attributes.position, heads=new Map();
    for(let i=0;i<uv.count;i++) {
      if(uv.getY(i)!==-5) continue;
      const key=[p.getX(i),p.getY(i),p.getZ(i)].join();
      if(!heads.has(key)) heads.set(key,{bases:0,guides:0});
      const head=heads.get(key);
      head.bases++;
      if(uv.getX(i)>6) head.guides++;
    }
    let single=0, double=0;
    for(const {bases,guides} of heads.values()) {
      if(bases===10) {
        assert.equal(guides,4,'two upper petals on a single bloom');
        single++;
      } else {
        assert.equal(bases,light?18:20,'a second whorl of four or five petals');
        assert.equal(guides,0,'no geranium markings on double roses');
        double++;
      }
    }
    assert(single>0 && double>0,'both forms in the bed');
    const faces=light?2:6;
    assert.equal(upper,2*faces*single);
    assert.equal(lower,3*faces*single+(5*faces+(light?8:10))*double);
  }
  body.dispose(); petals?.dispose();
}

// T-4381. The radial origin of every geranium must touch a shoot,
// including the long runners below the lip. A leaf whose limbus hides
// a gap between petiole and veins would fail when it droops in heat.
function geraniumJoints(g) {
  const {position:p,fairPlant:part,gardenLeaf:uv}=g.attributes;
  const sockets=new Map(), stems=[];
  for (let i=0;i<p.count;i++) {
    if (part.getX(i)!==1) continue;
    if (uv.getY(i)===-1) stems.push(i);
    if (uv.getX(i)===4 && uv.getY(i)===3) {
      const point=[p.getX(i),p.getY(i),p.getZ(i)];
      sockets.set(point.join(),point);
    }
  }
  assert(sockets.size>120);
  for (const [x,y,z] of sockets.values()) {
    assert(stems.some(i=>Math.hypot(p.getX(i)-x,p.getY(i)-y,p.getZ(i)-z)<.0042),
      'geranium has an attached leaf stalk');
  }
}

// A dropped petal must follow its actual soil triangle, never a flat
// plane through the bowl. Measure every vertex above that support.
function petalsOnSoil(g,isPetal) {
  const {position:p,fairPlant:part}=g.attributes;
  const petals=[], soil=[];
  for(let i=0;i<p.count;i+=3) {
    if (part.getX(i)!==0) continue;
    const tri=[i,i+1,i+2].map(j=>[p.getX(j),p.getY(j),p.getZ(j)]);
    if (isPetal(i)) petals.push(...tri);
    else soil.push(tri);
  }
  assert(petals.length>=72);
  for(const [x,y,z] of petals) assert(soil.some(([[a,b,c],[d,e,f],[h,k,l]])=>{
    const det=(f-l)*(a-h)+(h-d)*(c-l);
    if (Math.abs(det)<1e-9) return false;
    const u=((f-l)*(x-h)+(h-d)*(z-l))/det;
    const v=((l-c)*(x-h)+(a-h)*(z-l))/det;
    const w=1-u-v, gap=y-(u*b+v*e+w*k);
    return Math.min(u,v,w)>-1e-5 && gap>.0008 && gap<.0041;
  }),'fallen petal intersects or floats over its soil');
}

// The soil surface is inset in the 1893 urn and survives bedding removal.
// Sample only points inside the rim above its last, inward-facing course.
for (const light of [true,false]) {
  const {body}=fairFlowers('urn',null,light,true);
  const {position:p,fairPlant:part}=body.attributes;
  geraniumJoints(body);
  if (!light) petalsOnSoil(body,i=>body.attributes.gardenLeaf.getY(i)<-15);
  const relief=new Set();
  for(let i=0;i<p.count;i++) {
    if(part.getX(i)!==0 || p.getY(i)<.598 || Math.hypot(p.getX(i),p.getZ(i))>.29) continue;
    assert(p.getY(i)<.637);
    relief.add(p.getY(i));
  }
  assert(relief.size>20,'broken bare soil below the lip');
  body.dispose();
}

// 1933. The trumpet, calyx and ovary use different material coordinates.
// At the throat their ten-sided rings must coincide in world space.
const pots=createFairFlowers([['planter',0,0,1,0,'#c94647'],
  ['flowerbed',1900,-3380,.4,0,'#ddb8aa',1,.5]],()=>0,null,'full');
const pot=pots.meshes.find(m=>m.name.endsWith(':clay')).geometry;
const {position,uv,garden}=pot.attributes;
petalsOnSoil(pot,i=>garden.getY(i)===6);
const rims=new Map(),plain=new Map(), wear=new Set();
let ephemera=0, pollen=0;
for (let i=0;i<position.count;i+=3) {
  if (garden.getZ(i)>0) {
    if (garden.getY(i)===5) ephemera++;
    if (garden.getY(i)===4) pollen++;
    for (let j=i;j<i+3;j++) {
      assert.equal(Math.floor(garden.getW(j)/262144),63,'spent capsule and trumpet age together');
    }
  } else if (garden.getZ(i)<0) {
    const w=garden.getY(i);
    assert(w>=1 && w<1.5);
    assert.equal(w,garden.getY(i+1)); assert.equal(w,garden.getY(i+2));
    wear.add(w);
  }
}
assert(pollen>0 && 5*ephemera===8*pollen,
  'the five filaments and three style faces shed with the five anthers');
assert(wear.size>100,'age varies between petunia leaves');
for(let i=0;i<position.count;i++) {
  const key=[position.getX(i),position.getY(i),position.getZ(i)].join();
  if(garden.getY(i)===3) {
    const r=Math.hypot((uv.getX(i)-.25)/.121,(uv.getY(i)-.5)/.21);
    if(r<.25) rims.set(key,(rims.get(key)??0)+1);
  } else if(garden.getZ(i)>0) plain.set(key,(plain.get(key)??0)+1);
}
assert(rims.size>0 && rims.size%10===0);
for(const key of rims.keys()) assert.equal(plain.get(key),4,'calyx and ovary meet tube');
const spike=pots.meshes.find(m=>m.name.endsWith(':gladiolus')).geometry;
const a=spike.attributes, tepalBases=new Map();
for(let i=0;i<a.position.count;i++) {
  if(a.garden.getY(i)!==2 || a.uv.getX(i)!==.25 || a.uv.getY(i)!==.5) continue;
  const key=[a.position.getX(i),a.position.getY(i),a.position.getZ(i)].join();
  tepalBases.set(key,(tepalBases.get(key)??0)+1);
}
assert(tepalBases.size>0 && [...tepalBases.values()].every(n=>n===12),
  'six tepals with two faces at the base of each');
for (const mesh of pots.meshes) { mesh.geometry.dispose(); mesh.dispose(); }
pots.meshes[0].material.dispose();
console.log('PASS rose calyx, hip, attached geranium leaves, soil petals, geranium guides, spent petunias and gladiolus tepals');
