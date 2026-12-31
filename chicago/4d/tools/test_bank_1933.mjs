#!/usr/bin/env node
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { createFairDistricts } = await import('../renderers/web/js/fair-districts.js');
const read = async p => JSON.parse(await readFile(new URL('../data/'+p, import.meta.url), 'utf8'));
const data = await read('context/1933.json'), scene = await read('scenes/1933.json');
const field = await loadHeightfield(scene.terrain_epoch);

for (const tier of ['full','light']) {
  const record = data.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='administration_1933');
  const {pieces,footprints,decks} = await createFairDistricts([{year:'1933',buildings:[record]}],field.sample,null,tier);
  const meshes=pieces.map(p=>p.piece), glass=meshes.find(m=>m.name.endsWith('showroom-glass'));
  assert.equal(glass.geometry.attributes.position.count,12,'two panes');
  assert.ok(glass.material.transparent && glass.material.opacity<.3);
  assert.ok(footprints.some(fp=>fp.id===record.id+':5' && !fp.walls),
    'the public cannot walk through the west front');
  const datum=decks.find(d=>d.id===record.id+':stoop').y-.19;
  const [,a,b]=record.parts[4].pts, w=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const t=[(b[0]-a[0])/w,(b[1]-a[1])/w], o=[t[1],-t[0]];
  function cast(i,u,h,fall=0) {
    const x=w*(.165+.67*(i+.5)/7)+u;
    const eye=new THREE.Vector3(a[0]+x*t[0]+.35*o[0],datum+h,-(a[1]+x*t[1]+.35*o[1]));
    const look=new THREE.Vector3(-o[0],-fall,o[1]).normalize();
    const hits=new THREE.Raycaster(eye,look).intersectObjects(meshes,false);
    return hits.map(hit=>[hit.object,hit.distance/Math.hypot(1,fall)-.35]);
  }
  const near=(x,y)=>assert.ok(Math.abs(x-y)<.003,'depth '+x+' expected '+y);
  function through(i,u,h,depth,fall=0) {
    const [[pane,d],[item,d2]]=cast(i,u,h,fall);
    assert.equal(pane,glass);
    assert.ok(item!==glass);
    near(d,1.23);near(d2,depth);
  }
  through(0,-.11,1.83,1.48,(1.83-1.183)/1.83); // open book
  through(0,.158,1.21,1.533);                  // coin roll
  through(0,.24,1.65,1.81);                   // hood of the desk lamp
  through(1,.09,1.765,1.629);                 // dial
  through(1,.09,1.478,1.627);                 // handle
  for (const i of [0,1,5,6]) {
    for(const h of [.48,.78,1.08]) near(cast(i,-.11,h)[0][1],tier==='full'?-.10338:-.107);
    assert.ok(cast(i,-.11,.61)[0][1]>.25,'open between bars');
  }
  for (const i of [2,3,4]) {
    for (let k=0;k<4;k++) near(cast(i,(k-1.5)*.435,2.84)[0][1],-.127);
    near(cast(i,0,2.84)[0][1],-.12);
    const [[leaf,d]]=cast(i,.26,1.63);
    assert.ok(leaf!==glass && d>.55 && d<.64,'three closed doors');
  }
  console.log(tier,'two glazed bays, ledger, change, lamp, safe, four guards and closed entrances');
}
