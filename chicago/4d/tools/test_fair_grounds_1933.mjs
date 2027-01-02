#!/usr/bin/env node
// T-4608. The planting between the halls: borders at the walls, hedges and shrub groups on the
// lawns. Checks the compiled rows against the plan and the drawn meshes in both detail modes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const THREE=await import('three');
const {createHedges}=await import('../renderers/web/js/hedges-1933.js');
const read=p=>JSON.parse(fs.readFileSync(new URL('../data/'+p,import.meta.url)));
const doc=read('context/1933.json'), survey=read('traces/fairgrounds/1933/grounds-details.json');
const rows=doc.fair_furnishings, beds=rows.filter(r=>r[0]==='border');

// T-4885. Check the important part of each plate from the registered
// camera, independently of the chosen positions of individual plantings.
// Across is signed distance right of the camera axis. The angular interval
// protects the subject only in the foreground, not beyond its facade.
const views=[
  // name, east, north, bearing, subject distance, left/right angles, objects
  ['ITALIA',1984.87,-2709,153.23,37,-11,11,['poplar','deciduous']],
  ['Sears entrance',1949,-2601,339.7,34,-13,13,['poplar','deciduous']],
  ['Adler doors',2405.03,-2314.82,77.57,108,-3.8,3.8,['deciduous','fingerpost']],
  ['Burlington nose',2536.6,-5812.4,192.86,10,-16,16,['shrub']],
  ['BUICK',2492,-5422.9,35.4,38,-31,-26,['standard']],
];
const street=[...rows,...doc.fair_directions.map(({e,n})=>['fingerpost',e,n])];
for(const [name,x,y,yaw,limit,left,right,kinds] of views){
  const a=yaw*Math.PI/180, u=Math.sin(a), v=Math.cos(a);
  for(const [kind,e,n,h] of street){
    if(!kinds.includes(kind))continue;
    const along=(e-x)*u+(n-y)*v, across=(e-x)*v-(n-y)*u;
    if(along<=0||along>=limit)continue;
    const radius=kind==='fingerpost'?1.4:kind==='standard' ? .45 : kind==='shrub' ? .7 :
      h*(kind==='poplar' ? .145 : .35);
    assert.ok(across+radius<along*Math.tan(left*Math.PI/180) ||
      across-radius>along*Math.tan(right*Math.PI/180),
      `${name} blocked by ${kind} at ${e}, ${n}`);
  }
}

const parts=new Map(doc.fair_districts.flatMap(d=>d.buildings).map(b=>[b.id,b.parts.filter(p=>!p.base_m)]));

const inside=(e,n,pts)=>{let yes=false;for(let i=0,j=pts.length-1;i<pts.length;j=i++){
  const [a,b]=pts[i],[x,y]=pts[j];if((b>n)!==(y>n)&&e<a+(x-a)*(n-b)/(y-b))yes=!yes;}return yes;};
const reach=(e,n,pts)=>Math.min(...pts.map(([a,b],i)=>{const [x,y]=pts[(i+1)%pts.length],u=x-a,v=y-b;
  const t=Math.max(0,Math.min(1,((e-a)*u+(n-b)*v)/(u*u+v*v||1)));return Math.hypot(e-a-u*t,n-b-v*t);}));
const corners=([,e,n,,yaw,,w,d],k=1)=>{const a=yaw*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>[e+k*(u*w*c-v*d*s)/2,n-k*(u*w*s+v*d*c)/2]);};

// A source for every reading, and a building behind every named front.
for(const id of survey.source_ids)read('sources/'+id+'.json');
for(const item of [...survey.fronts,...survey.lawns])assert.ok(survey.references[item.ref]?.reading,JSON.stringify(item));
for(const f of survey.fronts)assert.ok(parts.has(f.id),f.id);
assert.ok(beds.length>400&&beds.length<1100,beds.length+' borders');

// Each border stands at a named front's wall, its back to it, and in no wall.
const walls=[...doc.fair_landmark.footprints.map(p=>p.pts),...[...parts.values()].flat().map(p=>p.pts)];
const fronts=survey.fronts.filter(f=>f.style!=='clipped').flatMap(f=>parts.get(f.id).map(p=>p.pts));
for(const r of beds){
  const at=`border ${r[1]}, ${r[2]}`,a=r[4]*Math.PI/180;
  assert.ok(Math.min(...fronts.map(p=>reach(r[1],r[2],p)))<1.0,at+' is off the wall');
  assert.ok(Math.min(...fronts.map(p=>reach(r[1]-.6*Math.sin(a),r[2]-.6*Math.cos(a),p)))<.4,at+' has its back to the lawn');
  for(const p of walls)for(const [e,n] of [[r[1],r[2]],...corners(r,.9)])assert.ok(!inside(e,n,p),at+' runs into a wall');
}
// Nobody is set down in a border or a hedge.
const scene=read('scenes/1933.json');
const stops=[scene.spawn,...scene.anchors].map(p=>[p.local_e,p.local_n]).concat(read('goto/1933.json').places.map(p=>[p.e,p.n]));
for(const [e,n] of stops)for(const r of beds)
  if(Math.hypot(r[1]-e,r[2]-n)<9)assert.ok(!inside(e,n,corners(r))&&reach(e,n,corners(r))>.5,`stand ${e}, ${n} in a border`);

for(const detail of ['light','full']){
  const {meshes,update}=createHedges(rows,()=>2,null,detail);
  const find=name=>meshes.find(m=>m.name==='context:fair:furnishing:border'+name);
  const [near,far,leaves]=['',':distant',':shoots'].map(find);
  const tris=m=>m.geometry.index.count/3;
  assert.equal(tris(near),192);assert.equal(tris(far),36);assert.ok(tris(leaves)<=(detail==='light'?380:1040));
  for(const m of [near,far,leaves])for(const [k,a] of Object.entries(m.geometry.attributes))
    assert.ok([...a.array].every(Number.isFinite),`${m.name} ${k}`);
  // The mass is taller at the wall (local +Z) than at the lip, and faces up.
  const box=near.geometry.attributes.position; let back=0,lip=0;
  for(let i=0;i<box.count;i++){if(box.getZ(i)>.2)back=Math.max(back,box.getY(i));if(box.getZ(i)<-.25)lip=Math.max(lip,box.getY(i));}
  assert.ok(back>.8&&lip<.7&&lip>.2,`crown ${back} over lip ${lip}`);
  const nrm=near.geometry.attributes.normal;let up=0;for(let i=0;i<nrm.count;i++)up+=nrm.getY(i);
  assert.ok(up/nrm.count>.35);
  let most=0;
  for(const [e,n] of stops.filter(p=>p[0]>1800)){
    update(.016,{position:new THREE.Vector3(e,3.65,-n)});
    const seen=[near,far,leaves].reduce((s,m)=>s+(m.visible?m.count*tris(m):0),0);
    most=Math.max(most,seen);
  }
  assert.ok(most<(detail==='light'?60000:170000),`${detail} draws ${most} border triangles`);
  console.log(`${detail}: ${near.instanceMatrix.count} lengths of border, at most ${most} triangles from a stand`);
}
