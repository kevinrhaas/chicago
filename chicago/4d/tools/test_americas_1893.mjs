#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// North Pond, plates 74, 76 and 78. Inspect actual district meshes in both
// tiers, with relief depths measured from the registered wall of each site.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';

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
const near=(a,b,label)=>assert.ok(Math.abs(a-b)<.004,`${label}: ${a} vs ${b}`);
const mean=pts=>[0,1].map(k=>pts.reduce((sum,p)=>sum+p[k]/pts.length,0));
// T-4576: a sprung profile passes through its stations and stays between them.
{
  const {sprung}=await import(new URL('js/american-pavilions-1893.js',web));
  const stations=[[.85,13.78],[.68,14.88],[.43,15.66],[.17,16.04]];
  const rows=sprung(stations,3,i=>i);
  assert.equal(rows.length,9);
  for(const [i,[k,y]] of stations.slice(1).entries()) {
    near(rows[3*i+2][0],k,'station scale'); near(rows[3*i+2][1],y,'station level');
  }
  for(let i=1;i<rows.length;i++) assert.ok(rows[i][0]<rows[i-1][0] && rows[i][1]>rows[i-1][1],'cap narrows as it rises');
}
const full=new Map();
for(const detail of ['full','light']) {
  for(const [country,edge,steps] of [['brazil',1,9],['guatemala',1,7],['venezuela',4,6]]) {
    const site=sites.find(b=>b.id==='foreign_'+country);
    const {pieces,decks}=await createFairDistricts([{year:'1893',buildings:[site]}],()=>0,null,detail);
    const [{piece,pick}]=pieces;
    const pts=site.parts[0].pts;
    const p=piece.geometry.attributes.position;
    if(detail==='light') assert.ok(p.count<full.get(country));
    else full.set(country,p.count);
    const ray=new T.Raycaster(),up=new T.Vector3(0,1,0),down=new T.Vector3(0,-1,0);
    function hit(origin,dir){
      ray.set(origin,dir);
      const [h]=ray.intersectObject(piece);
      if(h) assert.equal(pick(h.faceIndex).id,site.id);
      return h?.distance??Infinity;
    }
    // Positive values stand proud of a wall. A negative reading means
    // that the ray went into the building or through an opening.
    function depth(i){
      const a=pts[i],b=pts[i+1],[e,n]=mean([a,b]);
      const across=new T.Vector3(b[0]-a[0],0,a[1]-b[1]).normalize();
      const inward=new T.Vector3().crossVectors(up,across);
      return (x,y)=>2-hit(new T.Vector3(e,y,-n).addScaledVector(across,x).addScaledVector(inward,-2),inward);
    }
    const front=depth(edge);
    assert.equal(decks.length,steps);
    for(const {pts,y} of decks) {
      const [e,n]=mean(pts);
      const foot=new T.Vector3(e,y+.02,-n);
      near(hit(foot,down),.02,'tread');
      assert.ok(hit(foot,up)>2.1,'approach clear');
    }
    if(country==='brazil') {
      near(front(0,13.79),.43,'dated escutcheon');
      near(front(.32,7.98),.28,'upper balustrade');
      near(front(0,9.2),.133,'central glazing bar');
      const [e,n]=mean(site.parts[1].pts);
      // Look west through the eastern face of each lantern.
      // The two lobes are open above the spring line on either side
      // of the pendant. A single arch or solid drum obscures this view.
      for(const i of [4,11,16,25]) {
        const [u,v]=pts[i];
        const x=.78*u+.22*e,z=.78*v+.22*n;
        const west=new T.Vector3(-1,0,0);
        const offset=(s,y)=>new T.Vector3(x+2,y,-z+s);
        for(const s of [-.29,.29]) assert.ok(hit(offset(s,17.46),west)>2,'double arch');
        near(hit(offset(0,17.19),west),2-1.53*Math.cos(Math.PI/8)-.08,'pendant');
        near(hit(offset(0,14.06),west),2-1.92*Math.cos(Math.PI/8)-.05,'oculus');
      }
      for(const sign of [-1,1]) {
        const eye=new T.Vector3(e+sign*6,19.04,-n);
        const dir=new T.Vector3(-sign,0,0);
        const rim=hit(eye.clone().addScaledVector(up,.87),dir);
        const glass=hit(eye,dir);
        const expected=5.47*Math.cos(Math.PI/(detail==='full'?20:12));
        near(glass,6-expected*(.95-.2*.03/1.92)-.13,'dome opening');
        assert.ok(Number.isFinite(rim)&&rim>glass,'sloped rim');
      }
    } else if(country==='guatemala') {
      // T-4576: the four caps are turned domes. The brass band at 13.78 m
      // is a ring of 24 points (16 in Light) at one radius about each tower.
      const band=new Map(), [ce,cn]=mean(pts);
      for(let i=0;i<p.count;i++) {
        if(Math.abs(p.getY(i)-13.78)>.001) continue;
        const e=p.getX(i),n=-p.getZ(i), tower=(e>ce?1:0)+(n>cn?2:0);
        if(!band.has(tower)) band.set(tower,new Map());
        band.get(tower).set(e.toFixed(2)+','+n.toFixed(2),[e,n]);
      }
      assert.equal(band.size,4,'four caps');
      for(const ring of band.values()) {
        const at=[...ring.values()], [e,n]=mean(at);
        assert.equal(at.length,detail==='light'?16:24,'cap sides');
        for(const q of at) near(Math.hypot(q[0]-e,q[1]-n),.85*3.78,'cap radius');
      }
      near(front(.06,8.74),1.08,'cornice');
      near(front(1.9,7.15),.82,'lintel');
      near(front(0,7.31),.74,'inscription field');
      for(const s of [-1,1]) {
        near(front(s*3.19,3),.69,'paired pilaster backing');
        near(front(s*6.46,3),.153,'divided wing window');
        near(front(s*5.54,3),.061,'single light at each side');
        near(front(s*6.46,5.82),.19,'blind lunette');
      }
    } else {
      near(front(.33,9.71),.33,'eaves');
      const [e,n]=mean([pts[4],pts[5],pts[10],pts[11]]);
      near(hit(new T.Vector3(e,16,-n),down),16-14.82,'finial');
      near(hit(new T.Vector3(e+.45,16,-n),down),16-13.48,'vault cap');
      for(const x of [-4.18,0,4.18]) {
        const r=x?1.36:1.78;
        near(front(x,6.14+r-.06),.246,'inner ring');
        near(front(x,6.14+r+.123),.19,'outer ring');
      }
      for(const i of [2,6]) {
        const wing=depth(i);
        near(wing(.135,1.91),.29,'central fluted pier');
        assert.ok(wing(.014,3.42)>.38,'pendant');
        const [e,n]=mean([pts[i],pts[i+1]]);
        // Two points along each barrel ridge must be at the same height.
        for(const s of [-1,1]) {
          const distance=hit(new T.Vector3(e+s*2,12,-n-5.04),down);
          near(distance,12-8.21,'barrel ridge');
        }
      }
    }
    console.log(detail,country,p.count/3,'triangles,',steps,'treads and relief checks passed');
    piece.geometry.dispose();
    piece.material.dispose();
  }
}
