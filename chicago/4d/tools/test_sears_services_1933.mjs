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
const dataBase = new URL('../data/', import.meta.url);
const scene = JSON.parse(await readFile(new URL('scenes/1933.json', dataBase), 'utf8'));
const {createFairDistricts} = await import('../renderers/web/js/fair-districts.js');
const data = JSON.parse(await readFile(new URL('context/1933.json', dataBase), 'utf8'));
const field = await loadHeightfield(scene.terrain_epoch);
const building=data.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='sears_roebuck');

// Sightlines through both leaves, normal to the threshold. The original
// door paint stopped every ray at 1.92 m. Retain the rails and kickplates.
const a=building.parts[2].pts[7], b=building.parts[2].pts[0];
const across=new THREE.Vector3(b[0]-a[0],0,a[1]-b[1]).normalize();
const inward=new THREE.Vector3(across.z,0,-across.x);
for (const tier of ['full','light']) {
  const {pieces,decks}=await createFairDistricts([{year:'1933',buildings:[building]}],
    field.sample,null,tier);
  const doors=decks.filter(d=>d.id.includes(':entry:'));
  assert.equal(doors.length,3);
  for (const door of doors) {
    const [l,r]=door.pts;
    const origin=new THREE.Vector3((l[0]+r[0])/2,door.y,-(l[1]+r[1])/2);
    function check(x,y,expected) {
      const eye=origin.clone().addScaledVector(across,x);
      eye.y+=y;
      const [hit]=new THREE.Raycaster(eye,inward,0,4).intersectObject(pieces[0].piece,false);
      assert.ok(hit && Math.abs(hit.distance-expected)<.008,
        tier+' '+door.id+' x '+x+' h '+y+' hit '+hit?.distance+' expected '+expected);
    }
    for (const s of [-.65,.65]) {
      check(s,.16,1.92-(tier==='light' ? .026 : .07));
      check(s,1.04,1.874);
      check(s,1.92,2.90);
    }
    // Package shelf, room list or telephone speaking cup.
    if (door.id.endsWith(':-3.7')) check(-.45,1.29,2.91);
    if (door.id.endsWith(':0')) check(-.46,1.36,3.155);
    if (door.id.endsWith(':3.7')) check(-.52,1.46,2.91);
  }
  console.log(tier,'Sears visitor services behind the six closed door leaves');
}
