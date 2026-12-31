#!/usr/bin/env node
// T-4608. Where a hall's drawn front stands out of its plan (porches, steps, bowed bays,
// planters), the borders of tools/fair_grounds_1933.py would run through it, because that
// module sees only the plan. This slices the drawn fronts at 0.45 and 1.1 m over the ground,
// lists every length of border they cross, and with --write adds those places to `clear` in
// data/traces/fairgrounds/1933/grounds-details.json; then regenerate the context and run it
// again. Posts and fins under 0.6 m wide are left: shrubs stand round a post. About two minutes.
import fs from 'node:fs';
import { register } from 'node:module';
const root=new URL('../',import.meta.url);
const vendor=new URL('renderers/web/vendor/three-0.185.1/',root).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const THREE=await import('three');
const {createContext}=await import(new URL('renderers/web/js/context.js',root));
const terrain={surfaceHeight:()=>2,walkHeight:()=>2,isWater:()=>false};
globalThis.window={location:new URL('https://fixture.invalid/1933/')};
globalThis.createImageBitmap=async()=>({width:4,height:4,close(){}});
globalThis.fetch=async url=>String(url).startsWith('file:') && String(url).endsWith('.json')
  ? new Response(fs.readFileSync(url)) : new Response(new Uint8Array([1]));
const city=await createContext({dataBase:new URL('data/',root),sceneId:'1933',terrain,detail:'light',problems:[]});
const rows=city.doc.fair_furnishings.filter(r=>r[0]==='border');
const cells=new Map(),key=(e,n)=>Math.floor(e/8)+','+Math.floor(n/8);
rows.forEach((r,i)=>{const R=r[6]/2+1;for(let e=r[1]-R;e<r[1]+R+8;e+=8)for(let n=r[2]-R;n<r[2]+R+8;n+=8){const k=key(e,n);(cells.get(k)??cells.set(k,new Set()).get(k)).add(i);}});
const hits=new Map(); const Y=[2.45,3.1]; // the fixture ground is at 2 m
city.group.updateMatrixWorld(true);
const v=[0,1,2].map(()=>new THREE.Vector3()),m=new THREE.Matrix4();
city.group.traverse(o=>{
  if(!o.isMesh||/walk|furnishing|contact|petal|glow|water|ground/.test(o.name))return;
  const g=o.geometry,p=g.attributes.position,ix=g.index,n=ix?ix.count:p.count,col=g.attributes.color;
  const reps=o.isInstancedMesh?Math.min(o.count,20000):1;
  if(reps*n>2e7)return;
  for(let r=0;r<reps;r++){
    m.copy(o.matrixWorld); if(o.isInstancedMesh){const q=new THREE.Matrix4();o.getMatrixAt(r,q);m.multiply(q);}
    for(let j=0;j<n;j+=3){
      const id=[0,1,2].map(k=>ix?ix.getX(j+k):j+k);
      id.forEach((a,k)=>v[k].fromBufferAttribute(p,a).applyMatrix4(m));
      const lo=Math.min(v[0].y,v[1].y,v[2].y),hi=Math.max(v[0].y,v[1].y,v[2].y);
      for(const y of Y){ if(lo>y||hi<y)continue;
        const pts=[];for(let k=0;k<3;k++){const a=v[k],b=v[(k+1)%3];if((a.y>y)!==(b.y>y)){const t=(y-a.y)/(b.y-a.y);pts.push([a.x+(b.x-a.x)*t,-(a.z+(b.z-a.z)*t)]);}}
        if(pts.length<2)continue;
        const L=Math.hypot(pts[0][0]-pts[1][0],pts[0][1]-pts[1][1]),S=Math.max(1,Math.ceil(L/.12));
        for(let s=0;s<=S;s++){const e=pts[0][0]+(pts[1][0]-pts[0][0])*s/S,N=pts[0][1]+(pts[1][1]-pts[0][1])*s/S;
          for(const i of cells.get(key(e,N))??[]){const R=rows[i],a=R[4]*Math.PI/180,x=(e-R[1])*Math.cos(a)-(N-R[2])*Math.sin(a),z=-(e-R[1])*Math.sin(a)-(N-R[2])*Math.cos(a);
            if(Math.abs(x)<R[6]/2&&z<R[7]/2-.12&&z>-R[7]/2){const h=hits.get(i)??{min:9,bins:new Set()};h.min=Math.min(h.min,z);h.bins.add(Math.floor(x/.2));hits.set(i,h);}
          }}
      }
    }
  }
});
const bid=(e,n)=>{let best=[1e9];for(const d of city.doc.fair_districts)for(const b of d.buildings)for(const p of b.parts)for(const [x,y] of p.pts.flatMap((q,i)=>{const w=p.pts[(i+1)%p.pts.length];return Array.from({length:21},(_,t)=>[q[0]+(w[0]-q[0])*t/20,q[1]+(w[1]-q[1])*t/20]);})){const D=Math.hypot(x-e,y-n);if(D<best[0])best=[D,b.id];}return best[1];};
const clear=[];
for(const [i,h] of hits){
  const r=rows[i],a=r[4]*Math.PI/180,bins=[...h.bins].sort((p,q)=>p-q);
  for(let j=0;j<bins.length;){
    let k=j;while(k+1<bins.length&&bins[k+1]-bins[k]<=2)k++;
    const x0=bins[j]*.2,x1=bins[k]*.2+.2;j=k+1;
    if(x1-x0<.6||r[7]/2-h.min<.35)continue;
    console.log(bid(r[1],r[2]),r[1],r[2],`${(x1-x0).toFixed(1)} m wide, ${(r[7]/2-h.min).toFixed(2)} m into the border`);
    const count=Math.max(1,Math.ceil((x1-x0)/1.5));
    for(let s=0;s<count;s++){const x=x0+(s+.5)*(x1-x0)/count,R=+((x1-x0)/count/2+.35).toFixed(2);
      clear.push([+(r[1]+x*Math.cos(a)).toFixed(2),+(r[2]-x*Math.sin(a)).toFixed(2),R]);}
  }
}
console.log(clear.length,'places to clear');
if(process.argv.includes('--write')&&clear.length){
  const file=new URL('data/traces/fairgrounds/1933/grounds-details.json',root),doc=JSON.parse(fs.readFileSync(file));
  doc.clear=[...(doc.clear??[]),...clear];
  fs.writeFileSync(file,JSON.stringify(doc,null,1).replace(/\[\s+(-?[\d.]+),\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]/g,'[$1, $2, $3]')+'\n');
}
process.exit(0);
