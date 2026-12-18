#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { villageMidway } from '../renderers/web/js/village-midway-1893.js';

const context=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url),'utf8'));
const record=context.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='midway_5');
assert.deepEqual(villageMidway.map(([id])=>id),[record.id]);
assert.equal(record.parts.length,1);
const [part]=record.parts;
assert.equal(part.height_m,9.37);
const [,se,ne,nw]=part.pts;
const {cos,sin,hypot}=Math;
const delta=(a,b)=>a.map((v,i)=>v-b[i]);
const det=([x,y],[u,v])=>x*v-y*u;
const front=delta(nw,ne),side=delta(se,ne);
const datum=5.16, bottom=4.56;

// Official Views 110 at 1280 × 1009. Local x west, y above datum, z south,
// then pixels from upper left. Set the camera once for both levels of detail.
// Clipped tablets, roof corners, rail ends, booth sash, eaves, price board.
const controls=[
  [-2.157,4.83,2.75,399,448],
  [2.157,4.83,2.75,751,466],
  [-2.157,5.78,2.75,400,357],
  [2.157,5.78,2.75,752,378],
  [-1.997,6,2.75,416,341],
  [1.997,6,2.75,737,361],
  [-2.476,4.295,1.995,390,484],
  [-0.712,4.295,1.995,527,488],
  [0.85,4.295,1.995,679,498],
  [2.614,4.295,1.995,800,503],
  [-2.476,4.295,4.045,359,497],
  [0.85,4.295,4.045,632,511],
  [-2.384,3.517,2.23,390,551],
  [-0.804,3.517,2.23,528,555],
  [0.942,3.517,2.23,675,562],
  [2.522,3.517,2.23,799,567],
  [-2.384,2.705,2.206,390,625],
  [-0.804,2.705,2.254,528,629],
  [-2.63,1.92,0.339,368,695],
  [-1.75,1.92,0.339,451,696],
  [1.75,1.92,0.339,773,699],
  [2.63,1.92,0.339,848,701],
  [-2.63,1.31,0.339,367,750],
  [-1.75,1.31,0.339,451,753],
  [1.75,1.31,0.339,773,753],
  [2.63,1.31,0.339,848,752],
  [-2.876,2,0.15,338,686],
  [-1.504,2,0.15,466,686],
  [1.504,2,0.15,747,693],
  [2.876,2,0.15,859,694],
  [-0.79,2.72,1.982,533,628],
  [-0.79,2.12,1.982,529,674],
];
const pan=.17909769, tilt=.09214567, roll=.01526494, focal=2309.5735;
function residual([x,y,z,u,v]) {
  const dx=x+4.219797,dy=y-1.68,dz=z+24.463933;
  const forward=sin(pan)*dx+cos(pan)*dz;
  const scale=focal/(cos(tilt)*forward+sin(tilt)*dy);
  const a=scale*(cos(pan)*dx-sin(pan)*dz);
  const b=scale*(sin(tilt)*forward-cos(tilt)*dy);
  return hypot(640+cos(roll)*a-sin(roll)*b-u,504.5+sin(roll)*a+cos(roll)*b-v);
}

for(const light of [false,true]) {
  const points=[], features=new Set(), seams=new Map();
  const key=(x,y,z)=>[x,y,z].map(t=>Math.round(t*1000)).join(',');
  function vertex(en,h,color,u=.94,v=.5,wind) {
    const q=delta(en,ne);
    const x=det(q,side)/det(front,side),z=det(front,q)/det(front,side);
    assert(x>=0 && x<=1 && z>=0 && z<=1,'outside concession');
    assert(h>=bottom && h<=datum+9.37);
    assert(u>=0 && u<=1 && v>=0 && v<=1);
    assert.match(color,/^#[a-f0-9]{6}$/i);
    features.add(key((x-.5)*hypot(...front),h-datum,z*hypot(...side)));
    points.push([en[0],h,-en[1]].map(Math.fround));
    if(wind) {
      const [e,s,run,span]=wind;
      assert(Math.abs(hypot(en[0]-e,en[1]+s)-run)<1e-6);
      assert(run>=0 && run<=span && Math.abs(span-3.02)<1e-6);
      const t=run/span, [l,r]=seams.get(color)??[1,0];
      seams.set(color,[Math.min(l,t),Math.max(r,t)]);
    }
  }
  villageMidway[0][1](record,datum,bottom,{light,vertex});
  assert.equal(seams.size,3);
  for(const [a,b] of seams.values()) assert(Math.abs(b-a-1/3)<1e-6);
  assert(points.length%3===0 && points.length/3<(light?4000:14000));
  for(let i=0;i<points.length;i+=3) {
    const [a,b,c]=delta(points[i+1],points[i]);
    const [d,e,f]=delta(points[i+2],points[i]);
    assert(hypot(b*f-c*e,c*d-a*f,a*e-b*d)>1e-8,'collapsed triangle');
  }
  for(const p of controls) assert(features.has(key(...p)),'missing plate landmark '+p);
  const errors=controls.map(residual);
  const rms=hypot(...errors)/Math.sqrt(errors.length);
  assert(rms<8.3 && Math.max(...errors)<16);
  console.log('midway_5',light?'Light':'Full',points.length/3,'triangles,',
    errors.length,'plate controls,',rms.toFixed(2),'px RMS');
}
