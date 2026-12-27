#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4661. The Oriental Village, moved to where the 1933 pictures show it (SOUTH-MIDWAY.md):
// its parts keep their order, its gates and lanes are open, its stalls are open bays, and its two
// domed towers fall on the strips they fill in the Koss panorama.
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import assert from 'node:assert/strict';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE=await import('three');
const { createFairDistricts } = await import('../renderers/web/js/fair-districts.js');
const { orientalParts } = await import('../renderers/web/js/oriental-village-1933.js');
const read=async path=>JSON.parse(await readFile(new URL('../data/'+path,import.meta.url)));
const trace=(await read('traces/fairgrounds/1933/midway-south.json')).buildings.find(b=>b.id==='oriental_village_1933');
const doc=await read('context/1933.json');
const site=doc.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='oriental_village_1933');
assert.deepEqual(trace.parts.map(p=>p.name),orientalParts);
assert.equal(site.parts.length,orientalParts.length);
const part=name=>site.parts[orientalParts.indexOf(name)];
const middle=pts=>pts.reduce(([x,y],[e,n])=>[x+e/pts.length,y+n/pts.length],[0,0]);
for(const tier of ['light','full']) {
  const layer=await createFairDistricts([{year:'1933',buildings:[site]}],()=>0,null,tier);
  const [{piece,pick}]=layer.pieces;
  piece.material.side=THREE.DoubleSide;
  const cast=(p,q,y)=>{
    const from=new THREE.Vector3(p[0],y,-p[1]), to=new THREE.Vector3(q[0],y,-q[1]), way=to.clone().sub(from);
    const [hit]=new THREE.Raycaster(from,way.clone().normalize(),0,way.length()).intersectObject(piece);
    if(hit)assert.equal(pick(hit.faceIndex).id,site.id);
    return hit;
  };
  // A visitor walks through the middle of every gate, a metre and a half either side of it.
  let gates=0;
  for(const name of ['middle gate','south gate','lane gate','lakeside gate','tent gate']) {
    const {pts}=part(name), [e,n]=middle(pts);
    const s=[0,1].map(i=>[pts[i+1][0]-pts[i][0],pts[i+1][1]-pts[i][1]]).sort((a,b)=>Math.hypot(...a)-Math.hypot(...b))[0];
    const l=Math.hypot(...s), u=s[0]/l*(l/2+1.5), v=s[1]/l*(l/2+1.5);
    for(const y of [.6,1.65]) assert.ok(!cast([e-u,n-v],[e+u,n+v],y),`${name} is open at ${y} m`);
    assert.ok([.7,.4,.2,-.1].some(d=>cast([e-u,n-v],[e+u,n+v],part(name).height_m-d)),`${name} has a head`);
    gates++;
  }
  // The walls between them are solid to the same ray.
  for(const name of ['south front','north front','south theatre','north hall']) {
    const [e,n]=middle(part(name).pts);
    assert.ok(cast([e-60,n-30],[e,n],1.65),`${name} has a wall`);
  }
  piece.geometry.computeBoundingBox();
  const top=piece.geometry.boundingBox.max.y, dome=part('north dome tower').height_m;
  assert.ok(top>dome+6 && top<dome+14,`the domes stand ${top.toFixed(1)} m high`);
  console.log(tier,gates,'open gates,',(piece.geometry.attributes.position.count/3),'triangles, domes to',top.toFixed(1),'m');
}
// The panorama's camera and scale (ROTUNDAS.md). Both towers' middles were read off the full scan.
const seen=([e,n])=>1393+6542.4*Math.atan2(e-1654.8,n+3725.9);
const towers=['north dome tower','south dome tower'].map(n=>seen(middle(part(n).pts)));
[17096,17241].forEach((x,i)=>assert.ok(Math.abs(towers[i]-x)<12,'dome '+i+' at '+towers[i].toFixed(0)+' px, photographed at '+x));
console.log('PASS both domes stand where the Koss panorama shows them');
