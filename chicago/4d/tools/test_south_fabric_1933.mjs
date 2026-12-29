#!/usr/bin/env node
// T-4400. The South Side lot fabric: data sanity and both detail tiers.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';

const root=new URL('../',import.meta.url);
const web=new URL('renderers/web/',root).href;
const three=web+'vendor/three-0.185.1/three.module.js';
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three') return {url:'${three}',shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const {southFabric}=await import(web+'js/south-fabric-1933.js');
const doc=JSON.parse(readFileSync(new URL('data/context/1933.json',root)));
const fabric=doc.south_fabric;
const kit=doc.background_massing.masses.filter(m=>m.kit);
assert.ok(kit.length>1500 && fabric.alleys.length>80 && fabric.walk_rows.length>20);
assert.ok(kit.filter(m=>m.style===2).length>120,'shops on the main streets');
for (const m of kit) {
  assert.ok([0,1,2].includes(m.style) && m.height_m>3 && m.height_m<18, 'kit size '+m.e+','+m.n);
  if (m.roof) assert.ok(m.roof==='gable' && m.rise_m>0 && m.rise_m<8);
}
// No lot building on a landmark reservation.
const sites=JSON.parse(readFileSync(new URL('data/traces/century_progress_1933/south_landmark_sites.json',root))).sites;
for (const s of sites) for (const m of kit)
  assert.ok(Math.hypot(m.e-s.e,m.n-s.n)>Math.min(s.w,s.d)/2, 'on '+s.id);
// T-4573. The blocks' ground, the vacant lots, the compact rows and the street lamps.
assert.ok(kit.length>2900,'the blocks are filled to the 1938 aerial\'s one lot in seven vacant: '+kit.length);
assert.ok(fabric.yards.length>200 && fabric.vacant.length>300,'yard ground and drawn vacant lots');
for (const rings of fabric.yards) for (const r of rings) assert.ok(r.length>=6 && r.length%2===0 && r.every(Number.isFinite));
// T-4596: a row house's stoop also says where its lot's middle is (8 columns); 4 and 5 are kept houses' stoops.
for (const p of fabric.porches) assert.ok((p.length===7 || p.length===6 || (p.length===8 && p[4]===0)) && [0,1,2,3,4,5].includes(p[4]) && p[5]>=1 && p[5]<=3,'porch row '+p);
for (const s of fabric.sheds) assert.ok(s.length===5 && s[4]>=0 && s[4]<=3,'shed row '+s);
for (const f of fabric.fences) assert.ok(f.length===4,'fence row '+f);
const inside=(m,e,n)=>{const t=m.bearing_deg*Math.PI/180,de=e-m.e,dn=n-m.n;
  return Math.abs(de*Math.cos(t)-dn*Math.sin(t))<m.w/2 && Math.abs(de*Math.sin(t)+dn*Math.cos(t))<m.d/2;};
// No vacant lot's marker stands inside a building.
for (const [e,n] of fabric.vacant) assert.ok(!doc.background_massing.masses.some(m=>Math.abs(m.e-e)<60 && Math.abs(m.n-n)<60 && inside(m,e,n)),'vacant lot in a building '+e+','+n);
const {lampSites,LAMP_STREETS,SPACING_M}=await import(web+'js/south-lamps-1933.js');
const lamps=lampSites(doc), streets=doc.batches.find(b=>b.id==='streets').rows;
// T-4750. Test whole panels, including a fence with *both* ends on private
// ground. Each reservation is a flat-ended strip, like the rendered ribbons.
const half = doc.batches.find(b=>b.id==='streets').width_m/2;
const strips = [];
function strip([a,b,x,y], radius, de=0, dn=0) {
  const len = Math.hypot(x-a,y-b);
  if (len) strips.push({e:(a+x)/2+de, n:(b+y)/2+dn, u:(x-a)/len, v:(y-b)/len, l:len/2, r:radius});
}
for (const row of streets) strip(row, half + (/^(south_side_|prairie_|michigan_)/.test(row[4]) ? 1.9 : 0));
for (const row of fabric.walk_rows) strip(row, half+1.9);
const kerbs=strips.filter(s=>s.r>half);
assert.equal(fabric.parkway_turns.length,fabric.parkway.length);
let turns=0;
for (const [i,row] of fabric.parkway.entries()) {
  const [a,b,x,y]=row, len=Math.hypot(x-a,y-b);
  if (len<7.64) {
    // Isolated grass plats on Cottage Grove once cut off the kerb walk.
    assert.ok(kerbs.some(s=>{
      const e=(a+x)/2-s.e, n=(b+y)/2-s.n;
      return Math.hypot(Math.max(0,Math.abs(e*s.u+n*s.v)-s.l),
                        Math.max(0,Math.abs(e*s.v-n*s.u)-s.r))<.93;
    }), 'detached grass plat '+row);
  }
  for (const [flag,start] of [[1,0],[2,len-1.83]]) {
    if (!(fabric.parkway_turns[i]&flag)) continue;
    turns++;
    const link=[start,start+1.83].flatMap(d=>[a+(x-a)*d/len,b+(y-b)*d/len]);
    const angle=row[4]*Math.PI/180;
    strip(link,.985,.745*Math.sin(angle),.745*Math.cos(angle));
  }
  const t = row[4]*Math.PI/180, back = .24+1.83/2;
  strip(row, 1.83/2, -back*Math.sin(t), -back*Math.cos(t));
}
assert.ok(turns>1100);
// Separating axes of the object and the strip. Zero depth tests a line.
function clear(e,n,u,v,w,d) {
  for (const s of strips) {
    const x=e-s.e, y=n-s.n;
    if (Math.abs(x)>s.l+s.r+w+d || Math.abs(y)>s.l+s.r+w+d) continue;
    const c=Math.abs(u*s.u+v*s.v), h=Math.abs(v*s.u-u*s.v);
    if (Math.abs(x*s.u+y*s.v)>s.l+w*c+d*h || Math.abs(x*s.v-y*s.u)>s.r+w*h+d*c) continue;
    if (Math.abs(x*u+y*v)>w+s.l*c+s.r*h || Math.abs(x*v-y*u)>d+s.l*h+s.r*c) continue;
    assert.fail('private structure in public way at '+e+','+n);
  }
}
assert.ok(fabric.fences.length>8000 && fabric.sheds.length>2500);
for (const [a,b,x,y] of fabric.fences) {
  const len=Math.hypot(x-a,y-b);
  if (len<.5) continue;  // Short returns are omitted by southFabric.
  clear((a+x)/2,(b+y)/2,(x-a)/len,(y-b)/len,len/2,0);
}
const omit=new Set(fabric.no_ash_pit);
for (const [i,[e,n,face,w]] of fabric.sheds.entries()) {
  const t=face*Math.PI/180, u=Math.cos(t), v=-Math.sin(t);
  clear(e,n,u,v,w/2,3);
  if (!omit.has(i)) clear(e+u*(w/2+.95),n+v*(w/2+.95),u,v,.625,.625);
}
for (const [i,limit] of Object.entries(fabric.step_room)) {
  assert.ok(fabric.porches[i] && limit>0 && Number.isFinite(limit));
}
assert.ok(lamps.length>400 && lamps.length<700 && SPACING_M>=30,'street lamps on the main streets: '+lamps.length);
const off=(r,e,n)=>{const L2=(r[2]-r[0])**2+(r[3]-r[1])**2||1,t=Math.max(0,Math.min(1,((e-r[0])*(r[2]-r[0])+(n-r[1])*(r[3]-r[1]))/L2));
  return Math.hypot(e-r[0]-t*(r[2]-r[0]),n-r[1]-t*(r[3]-r[1]));};
for (const [e,n] of lamps) {
  // Behind the kerb of its own street, out of every roadway and clear of every building.
  const d=Math.min(...streets.map(r=>off(r,e,n)));
  assert.ok(d>5.3 && d<5.7,'lamp '+e+','+n+' is '+d.toFixed(2)+' m from a centreline');
  assert.ok(!doc.background_massing.masses.some(m=>Math.abs(m.e-e)<60 && Math.abs(m.n-n)<60 && inside(m,e,n)),'lamp in a building');
}
assert.ok([...LAMP_STREETS].every(name=>streets.some(r=>r[5]===name)),'every lamp street is in the street layer');
const ground=()=>1;
for (const detail of ['full','light']) {
  const {pieces}=southFabric(doc,ground,null,detail);
  let tris=0;
  for (const {mesh,record} of pieces) {
    assert.equal(record.confidence,'reconstructed');
    const pos=mesh.geometry.attributes.position;
    assert.ok(pos.array.every(Number.isFinite));
    tris+=(mesh.geometry.index?.count ?? pos.count)/3*(mesh.isInstancedMesh?mesh.count:1);
    if (mesh.isInstancedMesh) assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
  }
  // T-4596: Light draws fences, weeds, plats and (inside the sheds' and brickwork's batches) porches too.
  if (detail==='light') assert.ok(!pieces.some(p=>/porch/.test(p.mesh.name)) && ['fences','weeds'].every(part=>pieces.some(p=>p.mesh.name.includes(part))));
  for (const part of ['plats','posters']) assert.ok(pieces.some(p=>p.mesh.name.includes(part)),detail+' has '+part);
  // Light still shows the round's work: the ground, the roofs' furniture, the hoardings and the lamps.
  for (const part of ['yards','parapets','brickwork','water-tanks','hoardings','south-lamps:posts'])
    assert.ok(pieces.some(p=>p.mesh.name.includes(part)),detail+' has '+part);
  assert.ok(tris<(detail==='light'?310000:660000),detail+' triangle ceiling: '+tris);
  console.log(detail,pieces.length,'draws',Math.round(tris),'triangles',kit.length,'lot buildings',fabric.alleys.length,'alleys');
}
