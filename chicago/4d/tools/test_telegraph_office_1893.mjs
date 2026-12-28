// SPDX-License-Identifier: GPL-3.0-or-later
// T-4711. Enter Pavilion A from the east recess and file at all four counters.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url);
register('data:text/javascript,'+encodeURIComponent(`
export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const T=await import('three');
const {createAdministrationBuilding}=await import('../renderers/web/js/administration-building-1893.js');
const {createWalker}=await import('../renderers/web/js/walker.js');
const dataBase=new URL('../data/',import.meta.url);
const {fair_landmark:spec}=JSON.parse(await readFile(new URL('context/1893.json',dataBase),'utf8'));
const field=await loadHeightfield('e1893_jackson_park');
const terrain={surfaceHeight:field.sample,walkHeight:field.sample,isWater:()=>false};

for(const detail of ['full','light']){
  const nav={walls:new Map(),decks:[]};
  const [mesh]=createAdministrationBuilding(spec,field.sample,null,detail,nav);
  const part=spec.footprints[0],walls=nav.walls.get(part);
  assert.ok(walls?.length && nav.decks.length===1);
  mesh.updateMatrixWorld(true);
  const [a,b]=part.pts.slice(14,16);
  const span=Math.hypot(a[0]-b[0],a[1]-b[1]);
  const dx=(a[0]-b[0])/span,dn=(a[1]-b[1])/span;
  const datum=field.sample(...a)-.04;
  const point=(x,d,y)=>new T.Vector3((a[0]+b[0])/2+dx*x-dn*d,datum+y,-(a[1]+b[1])/2-dn*x-dx*d);
  function ray(from,to) {
    const p=point(...from), q=point(...to);
    return new T.Raycaster(p,q.clone().sub(p).normalize(),0,p.distanceTo(q)).intersectObject(mesh,false)[0];
  }
  function top(x,d,from,y){
    const h=ray([x,d,from],[x,d,0])?.point.y-datum;
    assert.ok(Math.abs(h-y)<.003,'height at '+[x,d]+' was '+h+' expected '+y);
  }
  for(const x of [-3.45,-1.15,1.15,3.45]){
    top(x,3.80,1.6,1.108);
    top(x-.61,3.88,1.6,1.152);
    top(x+.49,3.97,1.6,1.2285);
  }
  for(let i=0;i<9;i++)for(const s of [-1,1])for(let j=0;j<4;j++){
    const x=s*2.82+(j-1.5)*1.045, d=6.12+1.725*i;
    top(x-.1,d,1.3,.972);
    top(x,d+.71,1.4,1.2055);
    if(i===0){
      top(x-.29,d+.035,1.3,1.092);
      top(x+.21,d+.01,1.3,1.146);
    }
  }
  // Approach from the court, then look over the desk at a key.
  for (const [eye,target] of [
    [[-.32,-2,1.68],[-1.64,3.91,1.152]],
    [[1.05,3.12,1.82],[.9625,6.155,1.092]]
  ]){
    assert.ok(!ray(eye,target.map((q,i)=>q+.012*(eye[i]-q))),'blocked '+target);
    assert.ok(ray(eye,target.map((q,i)=>q-.012*(eye[i]-q))),'missing '+target);
  }
  const walker=createWalker({camera:new T.PerspectiveCamera(),terrain,decks:nav.decks});
  walker.setContextFootprints(()=>[{id:spec.id+':1',pts:part.pts,top:datum+part.height_m,walls}]);
  function start(x,d){
    const p=point(x,d,0);
    walker.teleport({local_e:p.x,local_n:-p.z});
  }
  function walk(x,d){
    const p=point(x,d,0);
    for(let i=0;i<190;i++){
      const de=p.x-walker.state.e,dn=-p.z-walker.state.n;
      if(Math.hypot(de,dn)<.067)return true;
      walker.update(1/60,{forward:1,strafe:0,flying:false,pitchDelta:0,clearLook(){},
        yawDelta:-Math.atan2(de,dn)-walker.state.yaw});
    }
    return false;
  }
  const path=[[0,-3],[0,2.9],[-3.45,2.9],[-1.15,2.9],[1.15,2.9],[3.45,2.9]];
  start(...path[0]);
  for(const p of [...path,...path.slice().reverse()]){
    assert.ok(walk(...p),'blocked at '+p);
    if(p[1]>0) assert.ok(Math.abs(walker.state.groundY-datum-.14)<.003);
  }
  for(const x of [-4.89,-3.45,0,1.15,4.89]){
    start(x,2.96);
    assert.ok(!walk(x,5.43),'passed into staff space at '+x);
  }
  console.log('Western Union',detail,'four counters, 72 positions, staff boundary and return walk');
}
