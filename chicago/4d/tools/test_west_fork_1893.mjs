#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// The forks, flights and roof profiles are checked in both detail tiers.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const web=new URL('../renderers/web/',import.meta.url);
const vendor=new URL('vendor/three-0.185.1/',web);
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`), import.meta.url);
const T=await import('three');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const {createWalker}=await import('../renderers/web/js/walker.js');
const read=async file=>JSON.parse(await readFile(new URL('../data/traces/fairgrounds/1893/'+file+'.json',import.meta.url)));
const {buildings}=await read('midway');
const cafe=buildings.find(x=>x.id==='midway_41');
const panorama=buildings.find(x=>x.id==='midway_10');
const [north,south]=await read('midway-fork');
const routes=[north.geometry.coordinates.slice(2,8),south.geometry.coordinates];
// The Tribune of 18 June promised 55 ft passages. Plate 91 shows the café's open south galleries,
// the fire station and the cider press standing into them, so hold a clear 24 ft walk instead.
// Sample each traced boundary as well as walking its centerline.
const paths=routes.map(path=>path.map(([e,n])=>new T.Vector2(e,n)));
for(const route of paths) for(let i=1;i<route.length;i++) {
  const length=route[i-1].distanceTo(route[i]),samples=Math.ceil(length/.25);
  for(let j=0;j<=samples;j++) {
    const p=route[i-1].clone().lerp(route[i],j/samples);
    for(const part of cafe.parts) {
      const pts=part.pts.map(([e,n])=>new T.Vector2(e,n));
      for(let k=0;k<pts.length;k++) {
        const start=pts[k], u=pts[(k+1)%pts.length].clone().sub(start);
        const v=p.clone().sub(start);
        const fraction=Math.max(0,Math.min(1,u.dot(v)/u.lengthSq()));
        assert.ok(v.addScaledVector(u,-fraction).length()>24*.3048/2,'cafe encroaches on fork');
      }
    }
  }
}
const field=await loadHeightfield('e1893_jackson_park');
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,isWater:(e,n)=>field.sample(e,n)<=field.meta.water_surface_m};
const datum=site=>Math.max(...site.parts.flatMap(p=>p.pts.map(([e,n])=>field.sample(e,n))));
const move={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
const totals=new Map();
const down=new T.Vector3(0,-1,0);
const [a,b,d]=cafe.parts[0].pts;
const axis=([e,n],[u,v])=>new T.Vector3(u-e,0,n-v).normalize();
const along=axis(a,b),inward=axis(b,d);
function local(x,z) {
  const p=new T.Vector3((a[0]+b[0])/2,0,-(a[1]+b[1])/2);
  p.addScaledVector(along,x).addScaledVector(inward,z);
  return [p.x,-p.z];
}
for(const detail of ['full','light']) {
  const layers=[];
  for(const site of [panorama,cafe]) {
    const layer=await createFairDistricts([{year:'1893',buildings:[site]}],field.sample,null,detail);
    layers.push(layer);
    assert.deepEqual(layer.footprints.map(f=>f.pts),site.parts.map(p=>p.pts));
    const [{piece,pick}]=layer.pieces;
    const {position,normal,aFairCloth}=piece.geometry.attributes;
    assert.equal(pick(0).id,site.id);
    assert.equal(pick(position.count/3-1).id,site.id);
    if(detail==='light') assert.ok(totals.get(site.id)>position.count);
    totals.set(site.id,position.count);
    assert.ok(position.array.every(Number.isFinite));
    if(site===panorama) {
      // The two Kilauea panels face different parts of the approach.
      const ink=new T.Color('#44302b'), tint=piece.geometry.attributes.color;
      for(const [e,n] of [[3076.23,-11069.1],[3080.95,-11064.3]]) {
        let strokes=0;
        for(let j=0;j<position.count;j++) {
          if(Math.hypot(position.getX(j)-e,position.getZ(j)+n)<3 &&
             position.getY(j)>datum(site)+9 && Math.abs(tint.getX(j)-ink.r)<1e-4) strokes++;
        }
        assert.ok(strokes>200,'missing Kilauea sign on facet at '+e);
      }
    }
    const maxY=site.parts.map(()=>0);
    for(let i=0;i<position.count;i++) {
      assert.ok(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.99,site.id+' collapsed face '+i/3);
      if(aFairCloth?.getW(i)) continue; // Kilauea flies no flag from its base (plate 105)
      const x=position.getX(i),y=-position.getZ(i);
      // plate 91: the café's south gallery roof and the eaves of the low house behind overhang their walls
      const rise=position.getY(i)-datum(site), eave=site!==cafe ? .003 : rise>9 ? 1.3 : rise>3.6 ? .75 : .003;
      const index=site.parts.findIndex(({pts})=>pts.every(([e,n],j)=>{
        const [u,v]=pts[(j+1)%pts.length];
        return (u-e)*(y-n)-(v-n)*(x-e)>=-eave*Math.hypot(u-e,v-n);
      }));
      assert.ok(index>=0,site.id+' outside footprint at '+[x,y]);
      maxY[index]=Math.max(maxY[index],position.getY(i)-datum(site));
    }
    if(site===cafe) {
      // T-4953: plate 105 sets the lantern towers at the ends of a front about 33 m long
      for(const x of [-13.35,13.35]) {
        const [e,n]=local(x,5.67);
        const [hit]=new T.Raycaster(new T.Vector3(e,datum(site)+20,-n),down).intersectObject(piece);
        assert.ok(hit.point.y-datum(site)>14,'corner lantern '+(hit.point.y-datum(site)));
      }
    }
    for(const [i,h] of maxY.entries()) assert.ok(Math.abs(h-site.parts[i].height_m)<.01,site.id+' height '+h);
    for(const deck of layer.decks) {
      const [e,n]=[0,1].map(j=>deck.pts.reduce((s,p)=>s+p[j]/4,0));
      const [hit]=new T.Raycaster(new T.Vector3(e,deck.y+.2,-n),down).intersectObject(piece);
      assert.ok(hit&&Math.abs(hit.point.y-deck.y)<.001,deck.id+' mesh/deck mismatch');
    }
  }
  const decks=layers.flatMap(l=>l.decks), footprints=layers.flatMap(l=>l.footprints);
  const visitor=createWalker({camera:new T.PerspectiveCamera(),terrain,decks});
  visitor.setContextFootprints(()=>footprints);
  const s=visitor.state;
  function walk(path) {
    const [[e,n],...rest]=path;
    visitor.teleport({local_e:e,local_n:n});
    const levels=new Set();
    for(const [u,v] of rest) {
      visitor.teleport({yaw_deg:Math.atan2(u-s.e,v-s.n)*180/Math.PI});
      const distance=()=>Math.hypot(s.e-u,s.n-v);
      while(distance()>.095) {
        const y=s.groundY,before=distance();
        visitor.update(1/45,move);
        assert.ok(distance()<before-.01&&!s.flying&&Math.abs(s.groundY-y)<.2,'blocked '+[s.e,s.n]);
        levels.add(s.groundY.toFixed(3));
      }
    }
    assert.ok(Math.abs(s.groundY-field.sample(s.e,s.n))<.01);
    return levels;
  }
  // Enter at one end of the open flight, visit the gallery, and
  // descend the other side without teleporting between the risers.
  for(const dir of [-1,1]) {
    const levels=walk([local(10*dir,-1),local(10*dir,2.2),local(0,2.2),
      local(0,4.5),local(8*dir,4.5),local(0,4.5),local(0,2.2),local(-10*dir,2.2),local(-10*dir,-1)]);
    for(let i=1;i<=28;i++) assert.ok(levels.has((datum(cafe)+i*.18).toFixed(3)),'missed tread '+i);
  }
  for(const line of routes) {
    walk(line); walk([...line].reverse());
  }
  for(const {pieces} of layers) for(const {piece} of pieces) {
    piece.geometry.dispose(); piece.material.dispose();
  }
  console.log(detail,'west fork, both routes and both cafe stairs, '+decks.length+' decks, '+[...totals.values()].reduce((a,b)=>a+b)/3+' triangles');
}
