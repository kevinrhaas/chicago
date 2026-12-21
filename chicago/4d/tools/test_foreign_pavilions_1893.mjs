#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Plate and directory controls for sixteen foreign elevations in both detail levels.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const base=new URL('../renderers/web/',import.meta.url);
const vendor=new URL('vendor/three-0.185.1/',base);
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if (s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if (s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const T=await import('three');
const {createFairDistricts}=await import(new URL('js/fair-districts.js',base));
const {createWalker}=await import(new URL('js/walker.js',base));
const context=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url),'utf8'));
const field=await loadHeightfield(context.terrain_epoch);
const lake=field.meta.water_surface_m;
const terrain={surfaceHeight:field.sample, walkHeight:field.sample, isWater:(e,n)=>field.sample(e,n)<=lake};
const sites=context.fair_districts.flatMap(d=>d.buildings);
const {halls}=await import(new URL('js/exhibition-halls-1893.js',base));
// Lower bounds include the flags. The registered plots and photographs
// set the scale, with allowances for the inferred finials and roof caps.
const heights={
  great_britain:21,spain:28,france:18,brazil:28,sweden:45.72,haiti:17,
  new_south_wales:12,venezuela:13,turkey:13,guatemala:19.812,ceylon:15,
  east_india:10,canada:20,norway:17,colombia:15,costa_rica:13.8,
};
const ids=Object.keys(heights).map(id=>'foreign_'+id);
for(const id of ids) assert.ok(halls.has(id),id);
assert.equal(context.date.slice(0,10),'1893-07-01');
const xyz=([e,n],y)=>new T.Vector3(e,y,-n);
const down=new T.Vector3(0,-1,0),up=new T.Vector3(0,1,0);
const move={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
let full;
for(const detail of ['full','light']) {
  let triangles=0;
  for(const [key,height] of Object.entries(heights)) {
    const site=sites.find(b=>b.id==='foreign_'+key);
    assert.ok(site.source_ids.includes('official_directory_columbian_1893'),key);
    if(ids.indexOf(site.id)<12) assert.ok(site.source_ids.includes('official_views_columbian_1893'),key);
    const {pieces,decks,footprints}=await createFairDistricts(
      [{year:'1893',buildings:[site]}],field.sample,null,detail);
    const [{piece,pick}]=pieces;
    const positions=piece.geometry.attributes.position;
    assert.ok(positions.array.every(Number.isFinite),key);
    assert.equal(pick(positions.count/3-1).id,site.id);
    triangles+=positions.count/3;
    const datum=Math.max(...site.parts.flatMap(p=>p.pts.map(q=>field.sample(...q))));
    const p=site.parts[0].pts;
    function face(i,j=(i+1)%p.length) {
      const [e,n]=p[i],dx=p[j][0]-e,dn=p[j][1]-n,w=Math.hypot(dx,dn);
      return (x,z)=>[e+(dx*(w/2+x)-dn*z)/w,n+(dn*(w/2+x)+dx*z)/w];
    }
    function ray(at,x,z,y,direction) {
      const origin=xyz(at(x,z),datum+y);
      const dir=direction??xyz(at(x,z+1),datum+y).sub(origin).normalize();
      return new T.Raycaster(origin,dir).intersectObject(piece,false)[0];
    }
    function walk(from,to) {
      const [x,z]=from;
      const walker=createWalker({camera:new T.PerspectiveCamera(),terrain,decks,footprints,
        spawn:{local_e:x,local_n:z,yaw_deg:Math.atan2(to[0]-x,to[1]-z)*180/Math.PI}});
      const s=walker.state;
      const distance=()=>Math.hypot(s.e-to[0],s.n-to[1]);
      while(distance()>.2) {
        const d=distance(), prev=s.groundY;
        walker.update(.05,move);
        assert.ok(distance()<d-.027 && Math.abs(prev-s.groundY)<.2 && !s.flying,key+' walking');
      }
      return s.groundY-datum;
    }
    piece.geometry.computeBoundingBox();
    const top=piece.geometry.boundingBox.max.y-datum;
    assert.ok(top>=height && top<height+2,key+' height '+top);
    if(key==='new_south_wales') {
      // Plate 75 places the six columns along the avenue on the south.
      const at=face(3);
      assert.equal(decks.length,4);
      for(let j=0;j<=10;j++) {
        const hit=ray(at,(j-5)*1.635,-1.2,2.49);
        assert.ok(j%2?hit.distance>4:hit.distance<2.4,'portico '+j);
      }
      assert.ok(ray(at,0,2,2.1,up).distance<4,'portico soffit');
      assert.ok(Math.abs(walk(at(0,-2.19),at(0,2.96))-.64)<.002);
      walk(at(0,2.96),at(0,-2.19));
    }
    if(key==='haiti') {
      const at=face(2);
      assert.ok(Math.abs(ray(at,16.52,-1,.921).distance-.908)<.004,'coffee board');
      // Both diagonal words rise to the right of their own centres.
      for(const x of [16.173,16.867]) {
        for(const sign of [-1,1]) {
          let ink=false;
          for(let i=0;i<11;i++) {
            const u=(.12+.009*i)*sign;
            const distance=y=>ray(at,x+u,-1,.732+y).distance;
            if(distance(.75*u)<.901) ink=true;
            assert.ok(distance(-.75*u)>.903,'clear field');
          }
          assert.ok(ink,'diagonal lettering');
        }
      }
      assert.ok(Math.abs(walk(at(0,-2.26),at(0,2.68))-1.08)<.002,'Haiti steps');
      walk(at(0,2.68),at(0,-2.26));
    }
    if(key==='costa_rica') {
      const at=face(1);
      let runs=0,inside=false;
      for(let x=1.082;x<4.31;x+=.015) {
        const solid=ray(at,x,-1,.833).distance<.72;
        if(solid&&!inside) runs++;
        inside=solid;
      }
      assert.equal(runs,11,'signed bay balusters');
      assert.ok(Math.abs(ray(at,2.69,-1,.402).distance-.63)<.004,'Costa Rica plinth');
      assert.ok(Math.abs(ray(at,1.2,-1,.08).distance-.596)<.004,'letter C');
      const portico=face(3);
      assert.ok(Math.abs(walk(portico(0,-1.94),portico(0,1.81))-.58)<.002,'Costa Rica steps');
      walk(portico(0,1.81),portico(0,-1.94));
    }
    if(key==='canada') {
      // Count distinct shafts at eye height. Each corner appears on two
      // adjacent fronts. Exclude the wall returns behind the colonnade.
      let posts=0;
      for(let i=0;i<4;i++) {
        const at=face(i), span=Math.hypot(...p[i].map((a,k)=>a-p[(i+1)%4][k]));
        let open=true;
        for(let x=-span/2;x<span/2;x+=.09) {
          const blocked=ray(at,x,-1,2.17)?.distance<2;
          if(blocked && open) posts++;
          open=!blocked;
        }
      }
      assert.equal(posts-4,28,'Tuscan veranda shafts');
    }
    if(key==='norway') {
      // Bays stand inside the survey perimeter. A visitor can pass the
      // posts along either side of the timber entrance on the long front.
      const at=face(2);
      for(const sign of [-1,1]) walk(at(sign*8,.55),at(sign*2.7,.55));
    }
    if(key==='great_britain') {
      const at=face(1,6);
      assert.ok(ray(at,-5.3,-2,2.12).distance>5,'recessed porch');
      assert.ok(ray(at,-5.3,2.53,2.18,up).distance<2.8,'porch soffit');
      assert.ok(ray(at,-10.21,-2,2.31).distance<2,'projecting bay');
    }
    if(key==='france') {
      const curve=site.parts[2].pts;
      // Halfway along each cubic boundary, then under the gallery centre.
      const mid=[0,1].map(k=>curve.reduce((s,p,i)=>s+p[k]*[1,3,3,1][i%4]/16,0));
      const roof=ray(()=>mid,0,0,3,up);
      assert.ok(roof && Math.abs(roof.distance-2.51)<.01,'colonnade underside');
    }
    if(key==='guatemala') {
      const at=face(0), mid=Math.hypot(...p[1].map((a,k)=>a-p[2][k]))/2;
      const half=33*.3048/2;
      for(const [a,b] of [[1,0],[0,1],[-1,0],[0,-1]]) {
        const heightAt=r=>ray(at,r*a,mid+r*b,30,down).point.y-datum;
        assert.ok(heightAt(half-.1)<2 && heightAt(half+.1)>10,'33 ft open court');
      }
      const gallery=ray(at,1.3,mid,4);
      assert.ok(gallery.distance>half+1.7 && gallery.distance<half+1.9,'recessed colonnade');
      const ceiling=ray(at,1.3,mid+half+.9,4,up);
      assert.ok(Math.abs(ceiling.point.y-datum-(24*.3048-.31))<.01,'lower gallery soffit');
    }
    if(key==='east_india') assert.equal(site.parts.length,1,'India without Guatemalan dome proxies');
    if(key==='sweden') assert.ok(piece.geometry.attributes.aFairCloth,'union flag');
    piece.geometry.dispose();
    piece.material.dispose();
  }
  if(detail==='full') full=triangles;
  else assert.ok(triangles<full);
  console.log('1893 foreign pavilions',detail,ids.length,'elevations,',triangles,'triangles, Norway apron and NSW approach verified');
}
