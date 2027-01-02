#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4261. Isolated draw contract and physical treads, without WebGL.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { showsMidway } from '../renderers/web/js/shows-midway-1893.js';
import { exteriorStairs } from '../renderers/web/js/fair-stairs-1893.js';

const file=new URL('../data/context/1893.json',import.meta.url);
const records=JSON.parse(readFileSync(file)).fair_districts.flatMap(d=>d.buildings);
const delta=(a,b)=>a.map((x,i)=>x-b[i]);
const centre=q=>[0,1].map(i=>q.reduce((s,p)=>s+p[i],0)/q.length);
// Project onto the horizontal plane for roofs and stairs. Swap north
// and height for the visitor's view south towards the arena entrance.
function intersections(points,rays,front=false){
  const project=front?([e,n,h])=>[e,h,n]:p=>p;
  const hits=rays.map(()=>[]);
  for(let i=0;i<points.length;i+=3){
    const a=project(points[i]), [x,y,z]=delta(project(points[i+1]),a),
      [u,v,w]=delta(project(points[i+2]),a);
    const det=x*v-y*u;
    assert.ok(Math.hypot(det,y*w-z*v,z*u-x*w)>1e-8,'collapsed face');
    if(Math.abs(det)<1e-8)continue;
    rays.forEach((p,j)=>{
      const [e,n]=delta(p,a),s=(e*v-n*u)/det,t=(x*n-y*e)/det;
      if(s>=-1e-7 && t>=-1e-7 && s+t<=1.0000001)hits[j].push(a[2]+s*z+t*w);
    });
  }
  return hits;
}
assert.deepEqual(showsMidway.map(([id])=>id),['midway_26','midway_38']);
for(const [id,draw] of showsMidway) {
  const rec=records.find(b=>b.id===id),plan=structuredClone(rec);
  const arena=id==='midway_26',datum=3.45;
  let previous;
  for(const light of [false,true]) {
    const points=[],poles=new Set(),decks=[];
    const fp={id:id+':1',pts:rec.parts[0].pts};
    const vertex=([x,z],y,t,u=.94,v=.5,wind=[])=>{
      assert.ok([x,y,z,u,v,...wind].every(Number.isFinite),id+' finite');
      assert.match(t,/^#[a-f0-9]{6}$/i);
      if(wind.length)poles.add(wind.slice(0,2).join(','));
      points.push([x,z,y]);
    };
    const strip=(a,b,y,h,t,c=b,d=a)=>{
      vertex(a,y,t);vertex(b,y,t);vertex(c,h,t);
      vertex(a,y,t);vertex(c,h,t);vertex(d,h,t);
    };
    // All slab rings in these two models are convex.
    const slab=(q,h,t)=>{
      for(let i=1;i<q.length-1;i++)for(const p of [q[0],q[i],q[i+1]])vertex(p,h,t);
    };
    const stair=(xy,flight)=>exteriorStairs(decks,fp,datum,xy,flight);
    draw(rec,datum,datum-.35,{light,vertex,strip,slab,stair});
    assert.deepEqual(rec,plan);
    assert.equal(poles.size,arena?6:3);
    assert.equal(points.length%3,0);
    const count=points.length/3;
    // T-4576: the belvederes' caps are drawn as curved domes on Full (+848).
    assert.ok(count<(light?6000:11400),id+' triangle budget');
    const peak=Math.max(...points.map(p=>p[2]))-datum;
    assert.ok(Math.abs(peak-(arena?23.23:14.92))<.01,id+' skyline');
    const rays=[centre(fp.pts),...decks.map(deck=>centre(deck.pts))];
    const hits=intersections(points,rays);
    if(arena){
      const [e,n]=centre(fp.pts.slice(2));
      for(const s of [-1,1]){
        const probes=[[0,1.65],[3.93,3.35],[7.44,2.62],[.78,10.235]]
          .map(([x,h])=>[e+s*x,datum+h]);
        const [door,bill,notice,scroll]=intersections(points,probes,true)
          .map(depths=>n-Math.max(...depths));
        assert.ok(door>3.9&&door<4.1,'clear arena approach');
        assert.ok(bill>2.85&&bill<2.96,'programme board projects from column');
        assert.ok(notice>3.8&&notice<3.93,'first bay window notice');
        assert.ok(scroll>2.5&&scroll<2.56,'attic scroll projects from pediment');
      }
    }
    // T-4953: plate 103 puts the hall's cornice at about 7 m, not the 9.7 m first guessed.
    const roof=Math.max(...hits[0])-datum;
    assert.ok(arena?roof>9:roof>6.5&&roof<7.5,id+' roof '+roof);
    assert.equal(decks.length,arena?0:7);
    decks.forEach((deck,j)=>{
      const tread=hits[j+1];
      assert.ok(tread.some(y=>Math.abs(deck.y-y)<1e-5),'walk surface meets step');
      assert.ok(!tread.some(y=>y>deck.y+.001&&y<deck.y+2.1),'clear stair');
      assert.ok(Math.abs(deck.y-datum-.16*(j+1))<.001);
    });
    if(previous) {
      assert.deepEqual(decks,previous.decks);
      assert.ok(count<previous.count);
    }
    previous={count,decks};
    console.log(id,light?'Light':'Full',count,'triangles',decks.length,'treads');
  }
}
