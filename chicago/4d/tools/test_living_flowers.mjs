#!/usr/bin/env node
// Inspect the generated flower surfaces in the renderer's own units.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { blossom } from '../renderers/web/js/blossom.js';

function flower(shape, rank, spent, axis = [0,1,0]) {
  const points = [], faces = [];
  blossom(shape, [0,0,0], axis, 1, rank, (p, n, k, tissue) => {
    assert([...p,...n,k].every(Number.isFinite));
    assert(Math.abs(Math.hypot(...n) - 1) < 1e-6);
    return points.push({p,tissue}) - 1;
  }, (a,b,c) => faces.push([a,b,c]), true, spent);
  for (let i=0; i<faces.length; i+=2) {
    const [a,b,c]=faces[i];
    assert.deepEqual(faces[i+1],[c,b,a]);
    assert(new Set([a,b,c]).size===3);
    assert([a,b,c].every(idx=>points[idx]));
  }
  return points;
}
for(const shape of ['cup','umbel','head','single']) {
  for (const axis of [[1,0,0],[-1,0,0],[0,1,0],[0,0,1]]) {
    const points=flower(shape,.91,0,axis);
    assert.deepEqual(points,flower(shape,.91,0,axis));
    assert(points.some(v=>v.tissue===true),'pollen at the open flower');
    const dims=[0,1,2].map(i=>points.map(v=>v.p[i]));
    for(const row of dims) assert(Math.max(...row)-Math.min(...row)>.09);
  }
}
const radius=points=>Math.max(...points.map(({p})=>Math.hypot(p[0],p[2])));
assert(radius(flower('cup',.02,0)) < .6*radius(flower('cup',1,0)));
// As the rose unfurls, its height trades off against spread. The
// folded crown of a bud must still rise above its enclosing sepals.
const height=rank=>Math.max(...flower('cup',rank,0).filter(v=>!v.tissue).map(v=>v.p[1]));
assert(height(0)>1 && height(0)>height(.4) && height(.4)>height(1));
// The Light rose uses twenty faces, including the backs, and follows
// the same pedicel when the shoot tips horizontally.
function coarseRose(rank) {
  const points=[], faces=[];
  blossom('cup',[0,0,0],[1,0,0],1,rank,(p,n,k)=>{
    assert([...p,...n,k].every(Number.isFinite));
    return points.push(p)-1;
  },(a,b,c)=>faces.push([a,b,c]),true,0,true);
  assert.equal(faces.length,20);
  assert.deepEqual(points[0],[0,0,0]);
  for(let i=0;i<faces.length;i+=2) {
    assert.equal(faces[i][0],0);
    assert.deepEqual(faces[i+1],[...faces[i]].reverse());
  }
  return Math.max(...points.map(([,y,z])=>Math.hypot(y,z)));
}
assert(coarseRose(0)<.6*coarseRose(1));
for (const shape of ['cup','head','umbel','single']) {
  const seed=flower(shape,1,1);
  assert(!seed.some(v=>v.tissue===true),'spent '+shape+' has shed its pollen');
  const spread=radius(seed)/radius(flower(shape,1,0));
  assert(shape==='head' ? spread>.86 : spread<.9,'dry hydrangea retains its showy sepals');
}
const pollen=spent=>flower('head',1,spent).filter(v=>v.tissue===true).length;
assert(pollen(.73)>0 && pollen(.73)<pollen(0),'florets mature at different times on one head');
assert(flower('single',1,0).filter(v=>v.tissue===true).length>=6,'raised pollen cone');

const vendor = new URL('../renderers/web/vendor/three-0.185.1/three.module.js',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  return s==='three'?{url:'${vendor}',shortCircuit:true}:next(s,c);
}`),import.meta.url);
const { fairFlowers }=await import('../renderers/web/js/fair-flowers-1893.js');
const { createFairFlowers }=await import('../renderers/web/js/fair-flowers-1933.js');
const { fairPlantSeason }=await import('../renderers/web/js/fair-plant-season.js');
const { seasonUniforms }=await import('../renderers/web/js/season.js');
const { ShaderLib }=await import('three');
for (const blades of [false,true]) {
  for (const lib of ['standard','depth','distance']) {
    const shader={...ShaderLib[lib],uniforms:{}};
    fairPlantSeason(shader,{blades,shadow:lib!=='standard'});
    assert(shader.uniforms.fairDay && shader.uniforms.fairDay===seasonUniforms.uChiPlantDay);
    assert.equal(shader.uniforms.fairHeat,seasonUniforms.uChiWilt);
    assert.equal(shader.uniforms.fairDew,seasonUniforms.uChiDew);
    assert(shader.vertexShader.includes('-headLag;'),'flower inertia reaches shadows');
    assert(shader.fragmentShader.includes('p.x*p.x+y*y>width*width'),'petal silhouettes reach shadows');
    assert(shader.vertexShader.includes('float bud =') && shader.vertexShader.includes('float seed ='));
    assert(shader.fragmentShader.includes('abs(fairUv.x)>outline'));
    if (lib==='standard') assert(shader.fragmentShader.includes('through*membrane'));
  }
}
// The two fairs pack the same surface information into different UV
// layouts. A triangle must never straddle two atlas regions, especially
// at shared stem joins and the bases of overlapping petals.
function surfaces(g) {
  const {gardenLeaf,garden,position}=g.attributes;
  const types=new Set();
  const type=i=>{
    if(garden) {
      const marker=garden.getY(i);
      return marker===4 ? 'anther' : marker===3 ? 'trumpet' : marker===2 ? 'petal' : 'other';
    }
    const v=gardenLeaf.getY(i);
    return v < -7 ? 'anther' : v < -3 ? 'petal' : v>1.5 ? 'palmate' : 'other';
  };
  for(let i=0;i<position.count;i+=3) {
    types.add(type(i));
    assert.equal(type(i),type(i+1));
    assert.equal(type(i),type(i+2));
  }
  return types;
}
const xyz=(attr,i)=>[attr.getX(i),attr.getY(i),attr.getZ(i)];
// Each corner of a shared ring appears on six faces (three per
// internode). Both ends of a bend must agree on position and normal.
function joinedShoots(g) {
  const {position,normal,garden,gardenLeaf,fairPlant}=g.attributes;
  const joints=new Map();
  for(let i=0;i<position.count;i++) {
    if(fairPlant.getX(i)!==1 || (garden ? garden.getY(i)!==0 : gardenLeaf.getY(i)!==-1)) continue;
    // Below the 1893 urn's bowl, only the trailing shoots remain.
    // Its erect blades also have six faces meeting at a folded rib.
    if(gardenLeaf && position.getY(i)>.59) continue;
    const p=xyz(position,i).join();
    if(!joints.has(p)) joints.set(p,[]);
    joints.get(p).push(i);
  }
  let shared=0;
  for(const indices of joints.values()) {
    if(indices.length!==6) continue;
    const n=xyz(normal,indices[0]);
    assert(Math.abs(Math.hypot(...n)-1)<1e-6);
    for(const i of indices) assert.deepEqual(xyz(normal,i),n,'joint normals meet');
    shared++;
  }
  assert(shared>=(gardenLeaf?30:100),'shared cross-sections through trailing stems');
}
// Each trumpet opens only at the throat and outer rim. A gap between
// lobes, or a colour jump across a blade diagonal, fails on either tier.
function petuniaSurfaces(g) {
  const {position,color,garden,uv}=g.attributes;
  const pigment=new Map(), edges=new Map();
  const radius=i=>Math.hypot((uv.getX(i)-.25)/.121,(uv.getY(i)-.5)/.21);
  for(let i=0;i<position.count;i++) {
    const tube=garden.getY(i)===3;
    if(!tube && garden.getZ(i)>=0) continue;
    const p=xyz(position,i).join();
    if(pigment.has(p)) assert.deepEqual(xyz(color,i),pigment.get(p),'pigment at a shared point');
    else pigment.set(p,xyz(color,i));
    if(!tube) continue;
    const j=i%3===2?i-2:i+1;
    const key=[p,xyz(position,j).join()].sort().join('|');
    if(!edges.has(key)) edges.set(key,{a:radius(i),b:radius(j),count:0});
    edges.get(key).count++;
  }
  assert(edges.size>100);
  for(const {a,b,count} of edges.values()) {
    const boundary=(a<.2 && b<.2) || (a>.94 && b>.94);
    assert.equal(count,boundary?1:2,'unbroken trumpet');
  }
}
function inspect(g,hasSoil=false) {
  const {position,normal,fairPlant}=g.attributes;
  const offset=g.attributes.gardenLeaf??g.attributes.garden;
  assert.equal(offset.itemSize,4);
  const cohorts=new Set();
  let soil=0;
  // All vertices of a moving triangle must resolve to the same bloom
  // centre (± half a quantisation step on each vertex), including pollen.
  for(let i=0;i<position.count;i+=3) {
    let centre=null, timing=null;
    for(let j=i;j<i+3;j++) {
      const xz=offset.getZ(j), yDay=offset.getW(j);
      assert.equal(xz>0,offset.getZ(i)>0,'consistent corolla assignment');
      assert.equal(yDay<0,offset.getW(i)<0,'soil ends at the inner rim');
      if(yDay<0) {
        assert.equal(fairPlant.getX(j),0,'the mound stays after the bedding is removed');
        assert(normal.getY(j)>.98,'snow follows the mound across triangle seams');
        soil++;
      }
      if(xz<=0) continue;
      assert(fairPlant.getX(j)>1,'never animate the pot as a petal');
      assert(yDay>=0 && yDay<2**24 && xz<2**20);
      const packed=Math.floor(yDay/1024);
      timing??=packed;
      assert.equal(packed,timing);
      cohorts.add(packed);
      const anchor=[xz%1024,yDay%1024,Math.floor(xz/1024)]
        .map((v,k)=>position.array[3*j+k]-(v-512)/1024);
      centre??=anchor;
      assert(anchor.every((v,k)=>Math.abs(v-centre[k])<.001));
    }
  }
  if(cohorts.size) assert(cohorts.size>3,'flowers vary within a planter');
  assert.equal(soil>0,hasSoil);
  assert.equal(position.count,normal.count);
  assert.equal(position.count,fairPlant.count);
  for(const attr of Object.values(g.attributes)) assert(attr.array.every(Number.isFinite));
  for(let i=0;i<position.count;i+=3) {
    assert.equal(fairPlant.getX(i),fairPlant.getX(i+1));
    assert.equal(fairPlant.getX(i),fairPlant.getX(i+2));
  }
  return position.count/3;
}
for(const kind of ['flowerbed','urn','planter']) {
  const costs=[];
  for(const [light,close] of [[false,false],[true,true],[false,true]]) {
    const {body,petals}=fairFlowers(kind,null,light,close);
    costs.push(inspect(body,kind==='urn')+(petals?inspect(petals):0));
    if (close && !light) {
      const types=surfaces(body);
      assert(types.has('palmate'));
      if (kind!=='flowerbed') joinedShoots(body);
      if (petals) assert(surfaces(petals).has('petal'));
      else assert(types.has('petal') && types.has('anther'));
    }
    body.dispose(); petals?.dispose();
  }
  assert(costs[0]<costs[1] && costs[1]<costs[2]);
  assert(costs[2]<={flowerbed:14946,urn:22279,planter:18732}[kind],'1893 full triangle budget');
  console.log('1893',kind,'far, light, full',costs);
}
const costs=[];
for(const detail of ['light','full']) {
  const {meshes}=createFairFlowers([['planter',0,0,1,0,'#fec700']],()=>0,null,detail);
  const pot=meshes.find(m=>m.name.endsWith(':clay'));
  costs.push(inspect(pot.geometry,true));
  joinedShoots(pot.geometry);
  petuniaSurfaces(pot.geometry);
  if(detail==='full') {
    const types=surfaces(pot.geometry);
    assert(types.has('trumpet') && types.has('anther'));
    assert(costs.at(-1)<=10178,'1933 full planter triangle budget');
  } else assert(costs.at(-1)<=3056,'1933 light planter triangle budget');
  const colors=pot.geometry.attributes.garden;
  assert(colors.array.includes(1));
  for(const m of meshes) { m.dispose(); m.geometry.dispose(); }
  pot.material.dispose();
}
assert(costs[0]<costs[1]);
console.log('1933 planter light, full',costs);
console.log('PASS stable blossoms, seasonal tissue and intact fair plant surfaces');
