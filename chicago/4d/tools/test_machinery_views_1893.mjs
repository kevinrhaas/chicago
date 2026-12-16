#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4356. Compare the upper gallery with Official Views 25.
// See docs/RESEARCH/worlds-fairs/1893/MACHINERY-VIEWS.md.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if (s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const THREE=await import('three');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const city=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url)));
const hall=city.fair_districts.flatMap(d=>d.buildings).find(site=>site.id==='machinery_hall');
const [a,b,,d]=hall.parts[0].pts;
const grade=2;

for(const detail of ['light','full']) {
  const layer=await createFairDistricts([{year:'1893',buildings:[hall]}],()=>grade,null,detail);
  const [{piece,pick}]=layer.pieces;
  piece.updateMatrixWorld(true);
  // Sight along the two survey axes at the northeast corner. The
  // footprint is slightly skewed, so its axes are not interchangeable.
  const axis=([e,n])=>new THREE.Vector3(e-a[0],0,a[1]-n).normalize();
  for (const [along,inward] of [[axis(b),axis(d)],[axis(d),axis(b)]]) {
    function depth(x,h) {
      const eye=new THREE.Vector3(a[0],grade+h,-a[1]).addScaledVector(along,10+x)
        .addScaledVector(inward,-1);
      const [hit]=new THREE.Raycaster(eye,inward,0,10).intersectObject(piece);
      assert.ok(hit,`missing gallery at ${x}, ${h}`);
      assert.equal(pick(hit.faceIndex).id,hall.id);
      return hit.distance-1;
    }
    for (const s of [-1,1]) {
      for (const x of [2.9,6.92,8.35]) {
        assert.ok(depth(s*x,9)<1.6,'gallery shaft');
        assert.ok(depth(s*x,20.68)<1,'parapet finial');
      }
      // A continuous square pier can otherwise pass the shaft tests.
      assert.ok(depth(s*7.64,9)>3,'daylight between the outer pair');
      assert.ok(depth(s*5.8,9)>5,'recess behind side opening');
      assert.ok(depth(s*5.8,11.98)>5.2,'no hood over the side bay');
    }
    assert.ok(depth(0,11.98)<5,'hood over the centre opening');
    assert.ok(depth(0,13.7)-depth(0,12.54)>.1,'sill under the high light');
    // Bracket the inside jamb. Compare clear width with the spacing
    // between the two central shafts in the oblique scan.
    function transition(a,b,inside) {
      assert.ok(inside(a) && !inside(b),'bracket an edge of the gallery');
      for(let i=0;i<7;i++) {
        const middle=(a+b)/2;
        if (inside(middle)) a=middle;
        else b=middle;
      }
      return (a+b)/2;
    }
    const width=transition(0,1.19,x=>depth(x,9)>5.12)
      -transition(0,-1.19,x=>depth(x,9)>5.12);
    const shaft=x=>(transition(x,x+.85,u=>depth(u,9)<2)+transition(x,x-.85,u=>depth(u,9)<2))/2;
    const fraction=width/(shaft(2.9)-shaft(-2.9));
    assert.ok(Math.abs(fraction-95/277)<.035,'centre opening fraction '+fraction);
    console.log(detail,'Machinery Hall gallery opening fraction',fraction.toFixed(3));
  }
  piece.geometry.dispose();
  piece.material.map?.dispose();
  piece.material.dispose();
}
