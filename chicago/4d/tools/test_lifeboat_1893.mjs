#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4664. A single duty boat lies inside the float and below the stair.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';
const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url);
register('data:text/javascript,'+encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const T=await import('three');
const {inlandBoats}=await import('../renderers/web/js/water-transport-1893.js');
const {createFairBoatsHelm1893}=await import('../renderers/web/js/fair-boats-helm-1893.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url)));
const field=await loadHeightfield(doc.terrain_epoch);
const lake=doc.fair_basin.water_m;
for(const mode of ['light','full']) {
  const {pieces,landings,decks}=inlandBoats(doc.fair_boats,lake,mode);
  const floats=decks.filter(d=>d.moored);
  assert.equal(floats.length,1);
  const {id,moored:h}=floats[0];
  assert.equal(id,'womans_landing:float');
  assert.equal(pieces.length,10,'no new passenger service');
  const {site,mesh}=landings.find(l=>l.site.id==='womans_landing');
  assert.ok(site.source_ids.includes('higinbotham_1898_fair_report'));
  const helm=createFairBoatsHelm1893({decks:()=>decks});
  assert.deepEqual(helm.rules.hulls(),[h],'moored hull blocks navigation');
  assert.ok(h.e+h.beam/2<site.e-5.2,'inside the float');
  assert.ok(h.n-h.length/2>site.n+3.18 && h.n+h.length/2<site.n+8.73,'between stair and end rail');
  for(let x=-.8;x<=.8;x+=.2)for(let z=-2.6;z<=2.6;z+=.2)
    assert.ok(field.sample(h.e+x,h.n-z)<lake-.23,'keel above lagoon bed');
  function top(x,z) {
    const ray=new T.Raycaster(new T.Vector3(h.e+x,lake+2,z-h.n),new T.Vector3(0,-1,0));
    return ray.intersectObject(mesh)[0]?.point.y-lake;
  }
  for(const z of [-1.68,-.56,.56,1.68])assert.ok(Math.abs(top(0,z)-.365)<.01,'open thwart');
  assert.ok(Math.abs(top(0,0)-.11)<.01,'floorboards');
  for(const x of [-.43,.43])assert.ok(top(x,0)>.4,'shipped oars');
  for(const x of [-.79,.79])assert.ok(top(x,0)>.48,'gunwale');
  console.log('Woman’s Landing',mode,'one lifeboat clear of stair, float and bed');
}
