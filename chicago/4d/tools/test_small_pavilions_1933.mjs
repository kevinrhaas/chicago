#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4624: nothing on the lagoon bank hangs over it. The Edison Memorial's terrace has a wall
// that reaches the ground all the way round, stands on land, and carries a floor level with the
// building; Egypt's temple has a back, and its walks reach the steps and the bazaar.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {register} from 'node:module';
const root=new URL('../',import.meta.url);
const vendor=new URL('renderers/web/vendor/three-0.185.1/',root).href;
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import('three');
const {loadHeightfield}=await import(new URL('tools/measure_anchors.mjs',root));
const {createFairDistricts}=await import(new URL('renderers/web/js/fair-districts.js',root));
const {EDISON_TERRACE}=await import(new URL('renderers/web/js/egypt-edison-1933.js',root));
const doc=JSON.parse(fs.readFileSync(new URL('data/context/1933.json',root)));
const sites=doc.fair_districts.flatMap(d=>d.buildings), field=await loadHeightfield('e1933_burnham_park');
const ground=field.sample, water=field.meta.water_surface_m;
const find=id=>sites.find(b=>b.id===id);
const ray=(meshes,from,dir)=>new THREE.Raycaster(new THREE.Vector3(...from),new THREE.Vector3(...dir).normalize()).intersectObjects(meshes,false)[0];
for (const tier of ['light','full']) {
  const edison=find('edison_memorial'), out=await createFairDistricts([{year:'1933',buildings:[edison]}],ground,null,tier,[],[]);
  const meshes=out.pieces.map(p=>p.piece), datum=Math.max(...edison.parts[0].pts.map(p=>ground(...p)));
  const [deck]=out.decks;
  assert.equal(deck.id,'edison_memorial:terrace');
  assert.ok(Math.abs(deck.y-datum-.1)<1e-6,'the terrace floor is level with the building');
  // The skirt under every length of the outline reaches the bank, and the bank there is dry.
  for (let i=1;i<EDISON_TERRACE.length;i++) for (const t of [.05,.5,.95]) {
    const a=EDISON_TERRACE[i-1], b=EDISON_TERRACE[i], w=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const o=[(b[1]-a[1])/w,-(b[0]-a[0])/w], p=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t], y=ground(...p);
    assert.ok(y>water+.1,'terrace stands on land at '+p);
    const hit=ray(meshes,[p[0]+o[0]*.6,y-.06,-(p[1]+o[1]*.6)],[-o[0],0,o[1]]);
    assert.ok(hit&&hit.distance<.75,`${tier}: daylight under the terrace at ${p}`);
  }
  const egypt=find('egyptian_temple_1933'), e=await createFairDistricts([{year:'1933',buildings:[egypt]}],ground,null,tier,[],[]);
  // The back: awnings stand out from the hall's wall on both sides of the staff door.
  const temple=e.pieces.map(p=>p.piece), [e1,n1]=[2429.5,-3561], g=ground(2434,-3568);
  const at=n=>e1-ray(temple,[2440,g+2.2,-n],[-1,0,0])?.point.x;
  assert.ok(at(n1-4)<-1.5&&at(n1-11)<-1.5,'awnings at the back');
  assert.ok(at(n1-7.5)>-.4&&at(n1-7.5)<.4,'the staff door between them');
  assert.equal(e.decks.filter(d=>d.kind==='step').length,4,'four steps to the porch');
}
console.log('small pavilions 1933: the terrace wall meets the bank all round, the temple has its back');
