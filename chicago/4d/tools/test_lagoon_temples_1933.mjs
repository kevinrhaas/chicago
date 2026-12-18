#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Hall of Religion, 1933. See RELIGION-VIEWS.md for the two photographed elevations.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`
export function resolve(s,c,next) {
  if (s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if (s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const {Vector3,Raycaster}=await import('three');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const read=async file=>JSON.parse(await readFile(new URL('../data/'+file+'.json',import.meta.url)));
const field=await loadHeightfield((await read('scenes/1933')).terrain_epoch);
const doc=await read('context/1933');
const sites=doc.fair_districts.flatMap(d=>d.buildings);
const hall=sites.find(b=>b.id==='hall_of_religion');
const {facadeFrame}=await import('../renderers/web/js/exhibition-facades-1933.js');
const frame=facadeFrame(0,{});
const base=Math.max(...hall.parts.flatMap(p=>p.pts).map(p=>field.sample(...p)));
const gate=frame(hall.parts[0].pts[6],hall.parts[0].pts[5]);
const garden=frame(...hall.parts[2].pts.slice(0,2));
const tower=frame(...hall.parts[3].pts.slice(1,3));
for (const tier of ['light','full']) {
  const layer=await createFairDistricts([{year:'1933',buildings:[hall]}],field.sample,null,tier);
  const {piece}=layer.pieces[0];
  assert.equal(layer.footprints.length,4);
  const check=(face,dx,height,expected)=>{
    const x=face.w/2+dx;
    const [e,n]=face.xy(x,4), [a,b]=face.xy(x);
    const ray=new Raycaster(new Vector3(e,base+height,-n),new Vector3(a-e,0,n-b).normalize());
    const hit=ray.intersectObject(piece)[0];
    const label=tier+' at '+[dx,height];
    assert.ok(hit,label);
    const actual=4-hit.distance;
    assert.ok(Math.abs(expected-actual)<.003,label+' expected '+expected+' got '+actual);
  };
  check(gate,.37,1.47,-.81); // recessed doors
  check(gate,.67,2.11,.1); // inscription panel
  check(gate,.69,4.29,-.82); // high glazing
  check(gate,2.23,7.54,.37); // fluted pier above roof
  for (let step=0;step<6;step++) {
    const x=1.825-step*.15, z=4.33+step*.245;
    for (const side of [-1,1]) {
      check(gate,x*side,z+.09,0);
      check(gate,x*side,z-.08,-.82);
    }
  }
  check(garden,.32,1.2,tier==='light'?-.38:-.35);
  check(garden,.32,5.19,0);
  check(tower,.24,2.2,0);
  check(tower,.24,3.8,.055);
  check(tower,.24,5,.23);
  const count=piece.geometry.attributes.position.count/3;
  piece.geometry.dispose();
  piece.material.dispose();
  console.log(tier,'Hall of Religion stepped arch, east glazing and shade passed,',count,'triangles');
}
