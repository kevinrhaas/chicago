#!/usr/bin/env node
/** Fairground map, movement and renderer checks in both published detail tiers. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { turkishMidway }=await import('../renderers/web/js/turkish-midway-1893.js');
const { createFairDistricts }=await import('../renderers/web/js/fair-districts.js');
const { createWalker }=await import('../renderers/web/js/walker.js');
const { furnishFair }=await import('../renderers/web/js/fair-furnishings.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url),'utf8'));
const sites=doc.fair_districts.flatMap(d=>d.buildings);
const selected=new Map(turkishMidway);
assert.deepEqual([...selected.keys()].sort(),['barre_sliding_railway','midway_20','midway_22','midway_39']);
const terrain={walkHeight:()=>1.718,surfaceHeight:()=>1.718,isWater:()=>false};
const move={forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
function contains(poly,e,n) {
  return poly.every(([x,z],i)=>{
    const [u,v]=poly[(i+1)%poly.length];
    return (u-x)*(n-z)-(v-z)*(e-x)>-.00001;
  });
}
// Pick through the counter openings in the actual single-sided draw
// batch. Check the sight line as well as its obstruction at sill level.
async function checkShops(site,light) {
  const layer=await createFairDistricts([{year:'1893',buildings:[site]}],
    terrain.surfaceHeight,null,light?'light':'full');
  const [{piece,pick}]=layer.pieces;
  for(const index of [1,3]){
    const [c,d,a,b]=site.parts[index].pts;
    const width=Math.hypot(b[0]-a[0],b[1]-a[1]);
    function sight(x,h,min,max) {
      const u=x/width;
      const line=(p,q)=>new THREE.Vector3(p[0]*(1-u)+q[0]*u,h+1.718,-p[1]*(1-u)-q[1]*u);
      const origin=line(a,b),dir=line(d,c).sub(origin).normalize();
      const [hit]=new THREE.Raycaster(origin,dir).intersectObject(piece);
      assert.ok(hit&&hit.distance>min&&hit.distance<max,
        'part '+index+' at '+[x,h]+' first surface at '+hit?.distance);
      assert.equal(pick(hit.faceIndex).id,site.id);
    }
    if(index===3) {
      // Plate 171. Recessed panes, projecting sills and the crescent on the sign.
      for(const x of [18.2,20.7,23.3,25.58]){
        sight(x+.28,6.1,1.29,1.31);
        sight(x,6.1,1.21,1.23);
        sight(x+.28,5.55,1.06,1.09);
      }
      sight(11.55,4.71,.49,.516);
      for(const x of [12.46,15.32,24.67,27.52]){
        sight(x,1.13,.53,.58);
        sight(x,1.64,2.1,2.16);
        sight(x,2.24,.134,.145); // valance point
        sight(x,2.35,.12,.13);   // batten facing the street
      }
      continue;
    }
    const n=Math.floor(width/5.43);
    for(let j=0;j<n;j++){
      const x=(j+.5)*width/n;
      sight(x+.48,.91,1.25,1.32);
      sight(x+.48,1.64,3.94,4.04);
    }
    if(index===1) {
      const x=1.5*width/n;
      sight(x,2.64,1.64,1.71); // roundel
      sight(x+.13,3.45,1.79,1.87); // transom glass
    }
  }
  piece.geometry.dispose();
  piece.material.dispose();
}
const summary=new Map();
let measured;
for(const light of [false,true]) {
  const outlines=[],parts=new Map();
  for(const b of sites)for(const p of b.parts)if(!p.base_m && !p.walkable && p.pts.some(([x,y])=>x>3200&&x<3600&&y>-11180&&y< -11060)){
    const row={id:b.id,pts:p.pts,top:p.height_m+1.718};
    parts.set(p,row);outlines.push(row);
  }
  const rows=doc.fair_furnishings.filter(([,x,n])=>x>3250&&x<3570&&n>-11180&&n< -11070);
  const furniture=furnishFair(rows,terrain.surfaceHeight,null,light?'light':'full','1893');
  outlines.push(...furniture.footprints);
  function walkEdges(part,...paths){
    const walls=parts.get(part).walls??=[];
    for(const path of paths)for(let i=1;i<path.length;i++)walls.push({a:path[i-1],b:path[i]});
  }
  for(const [id,draw] of selected) {
    const site=sites.find(b=>b.id===id);
    if(id==='midway_20')await checkShops(site,light);
    let count=0,cloth=0,h=0,flat=0,escapes=0;
    const tri=[],colors=new Set();
    function vertex([x,z],y,color,u,v,wind){
      assert.ok([x,y,z].every(Number.isFinite));
      assert.match(color,/^#[a-f0-9]{6}$/i);
      colors.add(color);
      if(!site.parts.some(p=>contains(p.pts,x,z)))escapes++;
      if(wind){
        const [a,b,run,len]=wind;
        assert.ok(Math.abs(Math.hypot(x-a,-z-b)-run)<1e-4 && run<=len+.001 && len>0);
        cloth++;
      }
      tri.push(new THREE.Vector3(Math.fround(x),Math.fround(y),Math.fround(z)));
      h=Math.max(y,h);
      if(tri.length===3){
        const [a,b,c]=tri;
        if(b.sub(a).cross(c.sub(a)).length()<1e-8)flat++;
        count++;
        tri.length=0;
      }
    }
    function strip(a,b,y,h,t,c=b,d=a){
      vertex(a,y,t);vertex(b,y,t);vertex(c,h,t);
      vertex(a,y,t);vertex(c,h,t);vertex(d,h,t);
    }
    draw(site,1.718,1.568,{light,walkEdges,vertex,strip});
    console.log(light?'Light':'Full',id,count,'triangles',colors.size,'colors',cloth,'cloth vertices',flat,'degenerate',escapes,'outside');
    assert.equal(tri.length,0);
    assert.equal(flat,0,id);
    assert.equal(escapes,0,id);
    if(id==='barre_sliding_railway')assert.ok(h<9 && count>350 && colors.size>=6);
    else assert.ok(cloth>0 && h>20 && count>350 && colors.size>=6);
    if(light)assert.ok(count<summary.get(id));
    else summary.set(id,count);
  }
  if(light)assert.deepEqual(outlines,measured);
  measured=outlines;
  const camera=new THREE.PerspectiveCamera(),w=createWalker({camera,terrain});
  w.setContextFootprints(()=>outlines);
  for(const [e,from,to] of [[3498.72,-11121.55,-11154.72],[3484.72,-11116,-11151.42],[3440,-11121.55,-11149],[3285.41,-11096,-11089.26]]){
    w.teleport({local_e:e,local_n:from});
    for(const goal of [to,from]){
      w.teleport({yaw_deg:w.state.n<goal?0:180});
      for(let i=0;i<700 && Math.abs(goal-w.state.n)>.095;i++){
        const before=w.state.n;
        w.update(.04,move);
        assert.ok(Math.abs(w.state.n-before)>.01,'blocked at '+[w.state.e,w.state.n]);
      }
      assert.ok(Math.abs(w.state.n-goal)<.1 && Math.abs(w.state.e-e)<.1);
    }
  }
}
