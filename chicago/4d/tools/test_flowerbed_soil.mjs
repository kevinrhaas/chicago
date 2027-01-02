#!/usr/bin/env node
// T-4898. Inspect what stays when the seasonal shader takes the plants out.
import assert from 'node:assert/strict';
import { register } from 'node:module';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/three.module.js',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  return s==='three'?{url:'${vendor}',shortCircuit:true}:next(s,c);
}`),import.meta.url);
const {fairFlowers}=await import('../renderers/web/js/fair-flowers-1893.js');
const {createFairFlowers}=await import('../renderers/web/js/fair-flowers-1933.js');

// A bare bed covers the whole planting rectangle once. The only free
// edges should be at ground level, including on the inside of a curb.
function fixed(g) {
  const {position:p,color,fairPlant:parts,gardenLeaf}=g.attributes;
  const vertices=[], edges=new Map();
  let area=0;
  for (let i=0;i<p.count;i+=3) {
    const fixed=parts.getX(i)===0;
    const tri=[];
    for(let j=i;j<i+3;j++) {
      assert.equal(parts.getX(j)===0,fixed,'whole faces come out together');
      if(gardenLeaf) assert.equal(gardenLeaf.getX(j)>2,!fixed,'only the shoots are tender');
      if(!fixed) continue;
      const point=[p.getX(j),p.getY(j),p.getZ(j)];
      assert(color.getX(j)>color.getY(j),'no permanent green foliage');
      if(gardenLeaf) assert(point[1]*.71-.012<.101,'below contact shade at maximum bed height');
      vertices.push([...point,color.getX(j),color.getY(j),color.getZ(j)]);
      tri.push(point);
    }
    if(!fixed) continue;
    for(let k=0;k<3;k++) {
      const a=tri[k], b=tri[(k+1)%3];
      area+=(a[2]*b[0]-a[0]*b[2])/2;
      if(!a[1]&&!b[1]) continue;
      const key=[a.join(),b.join()].sort().join('|');
      edges.set(key,(edges.get(key)??0)+1);
    }
  }
  assert.ok(edges.size>0 && [...edges.values()].every(n=>n===2),'no open lips or cracks');
  assert.ok(Math.abs(area-(gardenLeaf?1:1.019*1.09))<1e-6,'soil spans the rectangle');
  return vertices;
}

function heads(g) {
  const {position:p,gardenLeaf:uv}=g.attributes, centres=new Set();
  // Zero local displacement puts all three packed fields at 512.
  for(let i=0;i<p.count;i++) {
    if(uv.getZ(i)===512+1024*512 && uv.getW(i)%1024===512)
      centres.add([p.getX(i),p.getY(i),p.getZ(i)].join());
  }
  return [...centres];
}

for (const light of [true,false]) {
  const far=fairFlowers('flowerbed',null,light,false);
  const near=fairFlowers('flowerbed',null,light,true);
  assert.deepEqual(fixed(near.body),fixed(far.body));
  assert.equal(heads(far.petals).length,40);
  assert.deepEqual(heads(near.petals).slice(0,40),heads(far.petals));
  for(const {body,petals} of [far,near]) {
    const cost=(body.attributes.position.count+petals.attributes.position.count)/3;
    assert(cost<=(body===far.body?700:light?3839:14946));
    body.dispose(); petals.dispose();
  }

  const row=['flowerbed',0,0,.42,0,'#d9704f',3.4,1.5];
  const {meshes,update}=createFairFlowers([row],()=>0,null,light?'light':'full');
  const bed=meshes.find(m=>m.name.endsWith(':flowerbed'));
  const soil=meshes.find(m=>m.name.endsWith(':flowerbed:soil'));
  assert.deepEqual(fixed(bed.geometry),fixed(soil.geometry));
  const {position:p,garden,fairPlant}=bed.geometry.attributes;
  assert(p.count/3<=364 && soil.geometry.attributes.position.count/3<=36);
  let roots=0, flowers=0, cover=0;
  for(let i=0;i<p.count;i++) {
    if(garden.getX(i)) {
      assert(fairPlant.getX(i)>1,'accent tint follows the flowers');
      flowers++;
    }
    if(fairPlant.getX(i)!==1) continue;
    if(i%3===0) {
      for(let j=i;j<i+3;j++) {
        const k=j===i+2?i:j+1;
        cover+=(p.getZ(j)*p.getX(k)-p.getX(j)*p.getZ(k))/2;
      }
    }
    if(p.getY(i)<.12) {
      assert(Math.abs(p.getX(i))<.5 && Math.abs(p.getZ(i))<.5,'root inside coping');
      roots++;
    }
  }
  assert(cover>.8 && cover<=1,'the summer canopy fills the bed inside the coping');
  assert(roots && flowers===42*4*3);
  const pose=bed.instanceMatrix.array.slice();
  for(const x of [24,2,24]) {
    update(0,{position:{x,y:1,z:0}});
    assert.equal(bed.count,+(x>2));
    assert.equal(soil.count,+(x===2));
    assert.deepEqual((x===2?soil:bed).instanceMatrix.array,pose);
  }
  for(const mesh of meshes) { mesh.dispose(); mesh.geometry.dispose(); }
  bed.material.dispose();
}
console.log('PASS both fair beds retain fitted soil and seasonal planting at both distances');
