#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4662. Plate 102. Check the individual heights and depths of the
// Turkish bazaar goods from the court side of the registered shop.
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
const { createFairDistricts } = await import('../renderers/web/js/fair-districts.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url),'utf8'));
const site=doc.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='midway_20');
const [c,d,a,b]=site.parts[1].pts;
const width=Math.hypot(b[0]-a[0],b[1]-a[1]);
const center=1.5*width/Math.floor(width/5.43);
for(const tier of ['full','light']){
  const layer=await createFairDistricts([{year:'1893',buildings:[site]}],()=>1.718,null,tier);
  const [{piece,pick}]=layer.pieces;
  function at(dx,h,min,max,label){
    const w=(center+dx)/width;
    const pos=(p,q)=>new THREE.Vector3(p[0]*(1-w)+q[0]*w,1.718+h,-p[1]*(1-w)-q[1]*w);
    const eye=pos(a,b),ray=new THREE.Raycaster(eye,pos(d,c).sub(eye).normalize());
    const [hit]=ray.intersectObject(piece);
    assert.ok(hit && hit.distance>min && hit.distance<max,tier+' '+label+' at '+hit?.distance);
    assert.equal(pick(hit.faceIndex).id,site.id);
  }
  for(const [u,h] of [[-.864,.607],[.96,.55]])at(u,h,1.275,1.305,'table apron');
  at(-.864,.793,1.4,1.51,'vessel');
  at(.03,.523,1.28,1.36,'middle rug');
  at(-1.37,.852,1.76,1.85,'rear rug');
  at(.54,1.675,3.93,4.02,'clear work area');
  at(0,2.03,3.7,3.85,'shelf stock');
  at(0,2.355,1.69,1.73,'tassel');
  for(let i=-5;i<=5;i++)at(i*.236,2.64,1.65,1.71,'crescent');
  at(.12,3.34,1.82,1.86,'pane');
  at(.28,3.34,1.77,1.81,'upright');
  at(.41,4.02,1.66,1.72,'seller board');
  console.log(tier+' plate 102 counter, display, transom and eleven roundels picked');
}
