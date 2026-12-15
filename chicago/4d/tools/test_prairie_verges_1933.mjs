import {register} from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const root=new URL('../',import.meta.url), web=new URL('renderers/web/',root);
const vendor=new URL('vendor/three-0.185.1/three.module.js',web).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}',shortCircuit:true};
  if(s.startsWith('three/addons/')) return {url:new URL(s.slice(6),'${vendor}').href,shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import(vendor);
const {prairie1933}=await import(new URL('js/prairie-1933.js',web));
const {loadHeightfield}=await import(new URL('tools/measure_anchors.mjs',root));
const {createConfidenceView}=await import(new URL('js/confidence.js',web));
const scene=JSON.parse(fs.readFileSync(new URL('data/scenes/1933.json',root)));
const city=JSON.parse(fs.readFileSync(new URL('data/context/1933.json',root)));
const field=await loadHeightfield(scene.terrain_epoch);
const f=field.sample;
const {approach1933,keithApproaches}=await import(new URL('js/prairie-links-1933.js',web));
const street=city.batches.find(b=>b.id==='streets');
const stems=city.fair_furnishings.slice(-city.mainland_tree_count).filter(r=>r[0]==='deciduous');
assert.equal(stems.length,7);
assert.ok(stems.every(row=>row[2]<-3350),'leave open avenue views by Glessner');
const links=[...city.reused_structures,...keithApproaches()].map(row=>approach1933(row,street)).filter(Boolean);
assert.ok(links.length>=39);
function dist(e,n,[x,y,u,v]){
  const a=u-x,b=v-y,t=Math.max(0,Math.min(1,((e-x)*a+(n-y)*b)/(a*a+b*b)));
  return Math.hypot(x+t*a-e,y+t*b-n);
}
function bounds(pts,pad=0){
  const x=pts.map(p=>p[0]),y=pts.map(p=>p[1]);
  return [Math.min(...x)-pad,Math.max(...x)+pad,Math.min(...y)-pad,Math.max(...y)+pad];
}
function inside(e,n,[x,X,y,Y]){return e>=x&&e<=X&&n>=y&&n<=Y;}
const gates=links.map(({pts})=>bounds(pts,.08));
for(const [,e,n,h] of stems){
  assert.ok(street.rows.every(r=>dist(e,n,r)>street.width_m/2+2.9));
  assert.ok(!gates.some(b=>inside(e,n,b)));
  assert.ok(f(e,n)>field.meta.water_surface_m);
  assert.ok(h>=6&&h<14);
}
for(const detail of ['full','light']) {
  const {pieces,footprints,decks}=await prairie1933(city,f,createConfidenceView(),detail);
  const mesh=pieces.find(r=>r.record.id==='prairie_verges').mesh;
  const pos=mesh.geometry.attributes.position;
  const obstacles=[...footprints,...decks,...city.reused_structures].map(r=>bounds(r.pts));
  const streets=street.rows.filter(([x,y,u,v])=>Math.max(x,u)>1320&&Math.min(x,u)<1580&&Math.min(y,v)<-3000&&Math.max(y,v)>-3800);
  let roots=0;
  const matrix=new THREE.Matrix4(),point=new THREE.Vector3();
  for(let j=0;j<mesh.count;j++){
    mesh.getMatrixAt(j,matrix);
    for(let i=0;i<pos.count;i++){
      point.fromBufferAttribute(pos,i).applyMatrix4(matrix);
      const e=point.x,n=-point.z,h=point.y-f(e,n);
      assert.ok(h>-.05&&h<.32,'grass follows terrain');
      if(h<0)roots++;
      assert.ok(streets.every(r=>dist(e,n,r)>street.width_m/2+1.9),'grass in pavement');
      assert.ok(!gates.some(b=>inside(e,n,b)),'grass in garden link');
      assert.ok(!obstacles.some(b=>inside(e,n,b)), 'grass in house, steps or parking at '+[e,n]);
    }
  }
  assert.ok(roots>1200);
  assert.ok(pos.count*mesh.count/3<(detail==='light'?9500:50000));
  console.log(detail,stems.length,'trees,',pos.count*mesh.count/3,'grass triangles,',links.length,'entrances clear');
}
