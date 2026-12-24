#!/usr/bin/env node
// T-4499. A caption faces both walking directions and returns after a jaunt.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const {createFairDirections,updateFairDirections}=await import('../renderers/web/js/fair-directions-1933.js');

const boards=[{label:'ABCDEFGHIJKLM'},null,{label:'NOPQRSTUVWXYZ',below:'0123456789'},{label:'FIRE ALARM',dark:true}];
const rows=[2001,2022,2901].map(e=>({e,n:-3150,stacks:[{bearing:90,boards}]}));
for (const tier of ['full','light']) {
  const meshes=createFairDirections(rows,()=>2,null,tier);
  assert.equal(meshes.length,2,'nearby standards share a batch');
  const [near,far]=meshes;
  assert.equal(near.material,far.material);
  const visit=x=>updateFairDirections(meshes,{position:{x,z:3150}});
  visit(2000);
  assert(near.visible && !far.visible);
  const g=near.geometry, {position,normal}=g.attributes;
  assert.equal(g.drawRange.count,g.index.count);
  assert(position.array.every(Number.isFinite));
  assert(normal.array.every(Number.isFinite));
  // The reverse uses the same strokes running in the opposite direction.
  const front=[],back=[];
  for(let i=near.userData.bodyCount;i<g.index.count;i++) {
    const k=g.index.getX(i);
    const x=position.getX(k)-rows[0].e;
    if (x>2) continue;
    const z=position.getZ(k)-3150;
    assert(Math.abs(Math.abs(z)-.028)<.001 && normal.getZ(k)*z>0,'ink outside the board, facing outward');
    (z>0?front:back).push([x,position.getY(k)]);
  }
  assert(front.length>100 && front.length===back.length);
  front.forEach(([x,y],i)=>{
    const [u,v]=back[i];
    assert(Math.abs(x+u-1.34)<.001 && y===v,'unmirrored reverse lettering');
    assert(y>4.13 && y<5.75,'ink remains within the sign height');
  });
  visit(2150);
  assert(near.visible && g.drawRange.count===near.userData.bodyCount,'keep distant board silhouettes');
  visit(2901);
  assert(!near.visible && far.visible);
  visit(2000);
  assert(near.visible && g.drawRange.count===g.index.count);
  console.log(tier, '1933 fingerpost faces and distance culling verified');
}

// Check the surveyed directions independently of their labels. Several
// destinations can use one street, but none should point back up it.
const json=async path=>JSON.parse(await readFile(new URL('../data/'+path,import.meta.url)));
const {posts,cans,targets}=await json('traces/fairgrounds/1933/wayfinding.json');
const scene=await json('context/1933.json');
const {places}=await json('goto/1933.json');
const sites=new Map(places.map(p=>[p.id,p]));
const included=new Set();
// T-4606. The plans themselves: a hall can be 200 m long, and its Go to stand is at one front.
const plans=new Map([...scene.fair_districts.flatMap(d=>d.buildings.map(b=>[b.id,b.parts])),
  [scene.fair_landmark.id,scene.fair_landmark.footprints]].map(([id,parts])=>[id,parts.flatMap(p=>p.pts ?? [])]));
const separation=(a,b)=>Math.abs((a-b+540)%360-180);
assert.equal(scene.fair_directions.length,posts.length);
assert(posts.length>=75 && posts.length<=115);
const bins=scene.fair_furnishings.filter(([kind])=>kind==='can');
assert(bins.length>=250 && bins.length<=400);
for(const [e,n] of cans) {
  assert.equal(bins.filter(([,x,y])=>x===e && y===n).length,1);
  for(const p of posts) assert(Math.hypot(e-p.e,n-p.n)>4);
}
let boardsSeen=0;
for(const [i,{e,n,stacks}] of posts.entries()) {
  const baked=scene.fair_directions[i];
  assert.deepEqual([baked.e,baked.n,baked.stacks.length],[e,n,stacks.length]);
  const used=new Set();
  for(const [j,{bearing,targets:ids}] of stacks.entries()) {
    assert(bearing>=0 && bearing<360);
    assert(stacks.slice(0,j).every(arm=>separation(arm.bearing,bearing)>=40));
    assert(ids.length>=1 && ids.length<=4);
    const rendered=baked.stacks[j];
    assert.equal(rendered.bearing,bearing);
    assert.equal(rendered.boards.length,ids.length);
    for(const [k,id] of ids.entries()) {
      const dest=targets[id].e!==undefined?targets[id]:sites.get(id);
      const caption=targets[id].label+' '+(targets[id].below??'');
      assert(dest && !used.has(caption),id);
      used.add(caption);
      included.add(id);
      // An arm points at the place. A Go to stand can be set to one side of its place for the
      // view (T-4575, Hollywood), so an arm may agree with the stand or with what it looks at.
      const toward=([de,dn])=>(Math.atan2(de-e,dn-n)*180/Math.PI+360)%360;
      const ends=[[dest.e,dest.n],...(dest.of?[dest.of]:[])];
      // Or, to a closer 20 degrees, with a corner of the place's own plan: a post beside a long
      // hall points at the part of it that is ahead, not round it to the front.
      assert(ends.some(end=>separation(toward(end),bearing)<=47) ||
        (dest.of && (plans.get(id) ?? []).some(end=>separation(toward(end),bearing)<=20)),'wrong approach to '+id+' at '+e+', '+n);
      const {label,below,dark}=rendered.boards[k];
      assert.equal(label,targets[id].label);
      assert.equal(below,targets[id].below);
      assert.equal(Boolean(dark),label==='TOILETS');
      for(const line of [label,below].filter(Boolean)) assert.match(line,/^[A-Z0-9 -]{1,16}$/);
      boardsSeen++;
    }
  }
}
assert.deepEqual(included,new Set(Object.keys(targets)));
for(const bridge of [scene.north_bridge,...scene.lagoon_bridges]) {
  for(const [x,y] of bridge.ends_m??bridge.axis)
    assert(posts.some(p=>Math.hypot(x-p.e,y-p.n)<55),bridge.id+' landing');
}
console.log(posts.length,'additional posts,',boardsSeen,'arrows,',included.size,'destinations,',bins.length,'total cans');

// A dark arrow should lead to a signed front. Midway already has its own
// lettering in stalls-1933. The North Entrance has two separate buildings.
const {comfortSigns}=await import('../renderers/web/js/entrances-1933.js');
const rooms=scene.fair_districts.flatMap(d=>d.buildings).filter(b=>b.comfort_front!=null);
assert.deepEqual(rooms.map(b=>b.id).sort(),Object.keys(targets).filter(k=>
  targets[k].label==='TOILETS' && k!=='midway_washrooms').sort());
assert.equal(rooms.flatMap(b=>b.parts).length,9);
for(const b of rooms) {
  const spot=sites.get(b.id);
  const pts=b.parts[0].pts, a=pts[b.comfort_front], end=pts[(b.comfort_front+1)%pts.length];
  const dx=end[0]-a[0], dy=end[1]-a[1];
  const side=([x,y])=>Math.sign((x-a[0])*dy-(y-a[1])*dx);
  for(const light of [true,false]) {
    const letters=[];
    comfortSigns({...b,parts:[b.parts[0]]},0,{light,strip(){},slab(){},vertex(p,y,tint){
      if(tint==='#fff4dd') letters.push([p,y]);
    }});
    const width=Math.hypot(dx,dy);
    const offsets=letters.map(([[x,y]])=>((x-spot.of[0])*dx+(y-spot.of[1])*dy)/width);
    assert(Math.abs(Math.min(...offsets)+Math.max(...offsets))<.04,b.id+' visitor faces the sign');
    assert(letters.length>60 && letters.every(([p,y])=>
      side(p)===side([spot.e,spot.n]) && y>2.5 && y<b.parts[0].height_m),b.id+' faces the approach');
  }
}
