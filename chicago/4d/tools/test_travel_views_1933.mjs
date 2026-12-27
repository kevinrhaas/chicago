#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`
export function resolve(s,c,next) {
  if (s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if (s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const {Vector3,Raycaster}=await import('three');
const {WALK}=await import('../renderers/web/js/walker.js');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const read=async file=>JSON.parse(await readFile(new URL('../data/'+file+'.json',import.meta.url)));
const field=await loadHeightfield((await read('scenes/1933')).terrain_epoch);
const doc=await read('context/1933');
const site=doc.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='travel_and_transport');
const datum=Math.min(...site.parts.flatMap(p=>p.pts.map(([e,n])=>field.sample(e,n))));
const [low,north,south,,,dome]=site.parts;
const {DOME,DOME_PAINT}=await import('../renderers/web/js/travel-dome-1933.js');
const up=new Vector3(0,1,0);
for(const tier of ['light','full']){
  const layer=await createFairDistricts([{year:'1933',buildings:[site]}],field.sample,null,tier);
  assert.deepEqual(layer.footprints.map(f=>f.pts),site.parts.map(p=>p.pts));
  assert.equal(layer.pieces.length,1);
  const [{piece,pick}]=layer.pieces;
  const {position,normal,aFairFinish}=piece.geometry.attributes;
  assert.ok(position.array.every(Number.isFinite));
  for(let i=0;i<position.count;i+=3){
    assert.ok(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.99,'collapsed face '+i/3);
  }
  function first(from,dir){
    const [hit]=new Raycaster(from,dir).intersectObject(piece);
    assert.ok(hit,'missed building from '+from.toArray());
    assert.equal(pick(hit.faceIndex).id,site.id);
    return {distance:hit.distance,finish:aFairFinish.getX(3*hit.faceIndex)&15};
  }
  function bay(part,i){
    const [a,b]=part.pts.slice(i,i+2).map(([e,n])=>new Vector3(e,datum,-n));
    const across=b.clone().sub(a).normalize(),out=new Vector3(-across.z,0,across.x);
    const width=a.distanceTo(b);
    const eye=(x,y,d)=>a.clone().addScaledVector(across,width/2+x).addScaledVector(out,d).addScaledVector(up,y);
    const face=(x,y)=>first(eye(x,y,3),out.clone().negate());
    return {width,eye,face};
  }

  // T-4661. The plan's folded wall stands well inside the low base. Its twelve ridges are the
  // first, third and fifth corners of each quarter; the east entrance faces between the ends.
  const ridges=[0,7,14,21].flatMap(k=>[0,2,4].map(j=>dome.pts[k+j]));
  const c=[0,1].map(j=>ridges.reduce((s,p)=>s+p[j],0)/12);
  const reach=pts=>pts.map(p=>Math.hypot(p[0]-c[0],p[1]-c[1]));
  assert.ok(ridges.every(p=>Math.abs(Math.hypot(p[0]-c[0],p[1]-c[1])-31.9)<.02),'ridge radius');
  assert.ok(Math.min(...dome.pts.map((p,i)=>reach([p])[0]))>25&&Math.max(...reach(low.pts))<52,'dome inside its base');
  assert.ok(Math.max(...reach(low.pts))/31.9>1.55,'wide base');
  const axis=Math.atan2(ridges[0][0]-c[0],ridges[0][1]-c[1])-DOME.towers[0]*Math.PI/180;
  const point=(deg,r,y,side=0)=>{
    const t=axis+deg*Math.PI/180;
    return new Vector3(c[0]+r*Math.sin(t)+side*Math.cos(t),datum+y,-(c[1]+r*Math.cos(t)-side*Math.sin(t)));
  };
  const rgb=piece.geometry.attributes.color,paints=new Map(Object.entries(DOME_PAINT));
  const {Color}=await import('three');
  // What the visitor's ray meets coming in level at a height, its radius and its paint.
  function meets(deg,y,side=0,from=75){
    const o=point(deg,from,y,side),d=point(deg,0,y,side).sub(o).normalize();
    const [hit]=new Raycaster(o,d).intersectObject(piece);
    if(!hit)return {r:0,paint:null};
    const k=3*hit.faceIndex,seen=new Color(rgb.getX(k),rgb.getY(k),rgb.getZ(k)).getHex();
    return {r:from-hit.distance,paint:[...paints].find(([,v])=>v===seen)?.[0]};
  }
  for(const deg of [0,90,270]){
    const span=DOME.fanHalf;
    // Glass between the blades, steel on the axis blade, dark fascia over the head.
    const glass=[.55,.8,1.05,1.7,2.1,2.4,2.75,3.4].map(x=>meets(deg,25.5,x).paint);
    assert.ok(glass.filter(p=>p==='pane').length>1&&glass.some(p=>p!=='pane'),'fan glass '+glass);
    assert.ok(['navy','blade'].includes(meets(deg,24.6).paint),'axis blade');
    assert.equal(meets(deg,35.4,1.2).paint,'navy');
    assert.equal(meets(deg,24,span+.9).paint,'green');
    // Three blue courses on the orange front, doors behind a canopy a visitor clears.
    for(const y of [5.15,6.25,7.35])assert.equal(meets(deg,y,4).paint,'stripe');
    assert.equal(meets(deg,6.65,4).paint,'tan');
    assert.ok(Math.abs(meets(deg,1.2,3.4).r-43.45)<.3,'door plane');
    const over=new Raycaster(point(deg,46,1.65,4),up).intersectObject(piece)[0];
    assert.ok(over&&Math.abs(over.distance-2.47)<.03,'canopy soffit '+over?.distance);
    // The fin on the axis: blue, green, yellow, orange upward.
    assert.deepEqual([2,6.4,10,12.6].map(y=>meets(deg,y).paint),['stripe','leaf','yellow','orange']);
  }
  for(const deg of [23,45,67,113,293,315,337]){
    assert.ok(Math.abs(meets(deg,2).r-52)<1.3,'buttress '+deg);
    assert.equal(meets(deg,28).paint,'blade');
    // The mast tops stand over the ridges, in all their number.
    const down=new Raycaster(point(deg,31.6,60),up.clone().negate()).intersectObject(piece)[0];
    assert.ok(Math.abs(60-down.distance-DOME.mast)<.3,'mast '+deg);
  }
  assert.equal(meets(39,30).paint==='green'&&meets(35,4).paint==='gold',true,'green over gold');

  for(const wing of [north,south]){
    const {width,face}=bay(wing,0);
    const bays=Math.ceil(width/7);
    const x=width*((Math.floor(.74*bays)+.5)/bays-.5);
    // Guide p. 46. Count distinct dark courses from the walking side.
    for(const [y,stripes] of [[2.65,2],[7.27,3]]){
      let count=0,raised=false;
      for(let j=0;j<110;j++){
        const depth=3-face(x,y+j*.01).distance;
        const now=depth>(stripes===2 ? .8 : 1.20);
        if(now && !raised)count++;
        raised=now;
      }
      assert.equal(count,stripes);
    }
    const t=width*(Math.floor(.74*bays)/bays-.5);
    for(const y of [.4,.86,WALK.eyeHeight]){
      assert.ok(3-face(t,y).distance<WALK.radius,'clear walking edge');
    }
    assert.ok(face(t,1.5).distance-face(t,6.5).distance>.4,'raked support');
  }
  // The colour plate's own viewpoint, solved from its twelve masts: 138.6 m out on the north
  // entrance's axis (TRAVEL-VIEWS.md). Each mast head falls where the plate shows it.
  const eye=point(270,138.6,0);eye.y=field.sample(eye.x,-eye.z)+1.7;
  assert.ok(field.sample(eye.x,-eye.z)>field.meta.water_surface_m);
  const ahead=point(270,0,0).sub(eye).setY(0).normalize(),right=new Vector3(-ahead.z,0,ahead.x);
  const plate=[[168,41],[195.6,25.6],[248,13],[415,12],[467,23.6],[494.4,38.4]];
  const at=[-67,-45,-23,23,45,67].map(a=>{
    const p=point(270-a,31.55,DOME.mast).sub(eye),depth=p.dot(ahead);
    return [331.6+699*p.dot(right)/depth,298-699*p.y/depth];
  });
  plate.forEach(([x,y],i)=>assert.ok(Math.hypot(at[i][0]-x,at[i][1]-y)<10.5,'mast '+i+' at '+at[i].map(v=>v.toFixed(1))+' not '+[x,y]));
  console.log(tier,position.count/3,'triangles, three fans, twelve masts on the plate, two wings');
  piece.geometry.dispose();
  piece.material.dispose();
}
