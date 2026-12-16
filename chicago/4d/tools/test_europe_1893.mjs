#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// French fanlights and relief, the Ottoman hood and Swedish turret faces.
// Distances in metres from the local centre, over level ground.
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import assert from 'node:assert/strict';

const web=new URL('../renderers/web/',import.meta.url);
const vendor=new URL('vendor/three-0.185.1/',web);
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if (s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if (s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const T=await import('three');
const {createFairDistricts}=await import(new URL('js/fair-districts.js',web));
const city=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url)));
const sites=city.fair_districts.flatMap(d=>d.buildings);
const near=(x,y,label)=>assert.ok(Math.abs(x-y)<.004,label+' '+x+' vs '+y);
const full=new Map();
for(const detail of ['full','light']) {
  for(const [country,steps] of [['france',12],['turkey',7],['sweden',38]]) {
    const site=sites.find(b=>b.id==='foreign_'+country);
    const {pieces,decks}=await createFairDistricts([{year:'1893',buildings:[site]}],()=>0,null,detail);
    const [{piece,pick}]=pieces;
    const {normal,position}=piece.geometry.attributes;
    assert.ok(position.array.every(Number.isFinite));
    for(let i=0;i<normal.count;i+=3)
      assert.ok(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.99,country+' face '+i/3);
    if(detail==='full') full.set(country,normal.count);
    else assert.ok(normal.count<full.get(country));
    assert.equal(decks.length,steps);
    const ray=new T.Raycaster();
    const up=new T.Vector3(0,1,0),down=new T.Vector3(0,-1,0);
    for(const {pts,y} of decks) {
      const [e,n]=[0,1].map(i=>pts.reduce((v,p)=>v+p[i]/pts.length,0));
      const eye=new T.Vector3(e,y+.02,-n);
      ray.set(eye,down);
      near(ray.intersectObject(piece)[0].point.y,y,'step');
      ray.set(eye,up);
      assert.ok((ray.intersectObject(piece)[0]?.distance??Infinity)>2.08,'step headroom');
    }
    function elevation(turn,index=0) {
      const pts=site.parts[index].pts,[a,b]=pts;
      const [e,n]=[0,1].map(i=>pts.reduce((v,p)=>v+p[i]/pts.length,0));
      const angle=Math.atan2(b[1]-a[1],b[0]-a[0])+turn*Math.PI/2;
      const u=Math.cos(angle),v=Math.sin(angle);
      return (x,y)=>{
        ray.set(new T.Vector3(e+x*u+22*v,y,-n-x*v+22*u),new T.Vector3(-v,0,-u));
        const [hit]=ray.intersectObject(piece);
        assert.ok(hit,country+' missed '+[x,y]);
        assert.equal(pick(hit.faceIndex).id,site.id);
        return 22-hit.distance;
      };
    }
    if(country==='france') {
      const [a,b,c]=site.parts[0].pts;
      const dist=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
      const width=dist(a,b)/2,depth=dist(b,c)/2;
      const bay=width*.54/3;
      const arcade=elevation(0), end=elevation(1);
      for(const x of [-2*bay,0,2*bay]) {
        near(arcade(x+.34,6.22),depth+.06,'fanlight');
        near(arcade(x,6.22),depth+.125,'iron bar');
        near(arcade(x,5.95+bay-.084),depth+.4,'keystone');
      }
      near(end(0,11.16),width+(detail==='full'?2.191:2.121),'ship prow');
      assert.ok(end(-.8,1.39)>width+.85,'lion');
      assert.ok(end(-.08,4.39)>width+.4,'relief');
    } else if(country==='turkey') {
      const front=elevation(3);
      near(front(0,5.41),9.296,'paired medallion');
      for(const s of [-1,1]) {
        near(front(s*1.57,2.31),10.005,'post');
        near(front(s*1.15,2.31),9.48,'door frame');
        near(front(s*.41,3.96),10.20,'lower cornice');
        near(front(s*.32,4.25),10.12,'hood tympanum');
      }
      near(front(0,2.71),9.243,'recessed door');
    } else {
      const front=elevation(2,1);
      near(front(.88,9.87),15.58,'lower crown');
      near(front(.88,7.41),15.16,'balcony door');
      for(const s of [-1,1]) {
        const x=.88+s*4.32;
        near(front(x,6.52),16.134,'slit');
        near(front(x,8.61),16.215,'upper arcade');
        near(front(x,2.73),16.122,'plaque');
      }
      near(front(.78,22.84),detail==='full'?6.89:6.831,'clock');
    }
    console.log(detail,country,normal.count/3,'triangles,',steps,'stair surfaces and facade depths verified');
    piece.geometry.dispose();
    piece.material.dispose();
  }
}
