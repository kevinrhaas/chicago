#!/usr/bin/env node
/** T-4623. The South Side's hospitals: every wall in brick or stone with real openings on all
 * sides, nothing standing loose of its building, and each footprint's own outline kept. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {register} from 'node:module';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if (s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if (s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import('three');
const {createCustom}=await import('../renderers/web/js/south-hospitals-1933.js');
const sites=JSON.parse(fs.readFileSync(new URL('../data/context/1933.json',import.meta.url))).fair_districts.flatMap(d=>d.buildings);
// Triangle ceilings, Light and Full.
const wards={michael_reese_hospital_1933:[3300,8000],reese_surgical_building_1933:[900,1500],reese_nurses_school_1933:[2700,6900],
  reese_dispensary_1933:[700,1100],reese_hahnemann_home_1933:[900,1700],reese_power_house_1933:[1100,2200],
  sarah_morris_hospital_1933:[2200,4300],meyer_house_1933:[1000,2200],mercy_hospital_1933:[9500,20000],soldiers_home_1933:[1500,5200]};
const within=(r,x,n)=>r.reduce((odd,[ax,ay],j)=>{ const [bx,by]=r[(j+r.length-1)%r.length]; return (ay>n)!==(by>n)&&x<(ax-bx)*(n-by)/(ay-by)+bx ? !odd : odd; },false);
const WINDOW=new Set([3,4]), WALL=new Set([1,2,3,4]);
for (const [id,ceiling] of Object.entries(wards)) for (const [i,tier] of ['light','full'].entries()) {
  const record=sites.find(b=>b.id===id), meshes=createCustom(record,()=>0,null,tier,{footprints:[]});
  assert.equal(meshes.length,1,id+' is one draw');
  const {position,normal,aHosp,aWin}=meshes[0].geometry.attributes, count=position.count/3;
  assert.ok(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite),id);
  assert.ok(count<=ceiling[i],`${id} ${tier}: ${count} triangles`);
  const mesh=meshes[0]; mesh.updateMatrixWorld();
  const ray=new THREE.Raycaster();
  const kindAt=(x,n,y,dx,dn)=>{ ray.set(new THREE.Vector3(x,y,-n),new THREE.Vector3(dx,0,-dn)); const h=ray.intersectObject(mesh,false)[0]; return h ? {kind:aHosp.getX(h.face.a),d:h.distance} : null; };
  for (const part of record.parts) {
    if (part.chimney) continue;
    part.pts.forEach((a,k)=>{
      const b=part.pts[(k+1)%part.pts.length], len=Math.hypot(b[0]-a[0],b[1]-a[1]);
      if (len<4) return;
      const u=[(b[0]-a[0])/len,(b[1]-a[1])/len], out=[u[1],-u[0]];
      let windows=0, hidden=0, tries=0;
      for (let t=.4;t<len-.3;t+=.31) for (const y of [.36,.44,.52,.6,.68].map(f=>f*part.height_m)) {
        const h=kindAt(a[0]+u[0]*t+out[0]*2.5,a[1]+u[1]*t+out[1]*2.5,y,-out[0],-out[1]);
        tries++;
        assert.ok(h,`${id} side ${k}: a gap in the wall`);
        if (h.d<1 || record.parts.some(q=>q!==part && q.height_m>y && within(q.pts,a[0]+u[0]*t+out[0]*.4,a[1]+u[1]*t+out[1]*.4))) hidden++;
        if (WINDOW.has(h.kind)) windows++;
      }
      // A side another wing stands against has its windows above that wing, or none.
      if (hidden<tries*.2) assert.ok(windows>0,`${id} part ${record.parts.indexOf(part)} side ${k} has windows (${hidden}/${tries} hidden)`);
    });
  }
  // The dashes over Michael Reese were the backs of its sills, seen from inside a block through
  // walls that were drawn from outside only. The walls are drawn from both sides now.
  assert.equal(mesh.material.side,THREE.DoubleSide,id);
  for (let j=0;j<aHosp.count;j++) if (WINDOW.has(aHosp.getX(j))) assert.ok(aWin.getZ(j)>.1&&aWin.getW(j)>.1,id+' opening has a size');
  // Nothing hangs loose: every piece is over the outline or within a porch's reach of it.
  const near=record.parts.map(p=>p.pts);
  const away=(x,n)=>Math.min(...near.map(r=>{ let in_=false,d=1e9; for (let j=0,m=r.length-1;j<r.length;m=j++) { const [ax,ay]=r[m],[bx,by]=r[j];
    if ((ay>n)!==(by>n)&&x<(ax-bx)*(n-by)/(ay-by)+bx) in_=!in_;
    const s=Math.max(0,Math.min(1,((x-ax)*(bx-ax)+(n-ay)*(by-ay))/((bx-ax)**2+(by-ay)**2))); d=Math.min(d,Math.hypot(x-ax-s*(bx-ax),n-ay-s*(by-ay))); } return in_?0:d; }));
  for (let j=0;j<position.count;j+=3) assert.ok(away(position.getX(j),-position.getZ(j))<4.6,id+' stands loose');
  console.log(tier.padEnd(5),id,count,'triangles, one draw');
}
