#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4662. Sample the three openings visible in Official Views, plate 38.
import assert from 'node:assert/strict';
import { Ray, Vector3 } from '../renderers/web/vendor/three-0.185.1/three.module.js';
import { lemonadeStand } from '../renderers/web/js/lemonade-1893.js';

function inspect(light) {
  const faces=[];
  function tri(a,b,c) {
    faces.push([a,b,c].map(p=>new Vector3(...p)));
  }
  lemonadeStand({light,tri,quad(a,b,c,d){tri(a,b,c);tri(a,c,d);}});
  const vertices=faces.flat();
  assert(vertices.every(v=>v.toArray().every(Number.isFinite)));
  assert.equal(Math.max(...vertices.map(v=>v.y)),4.22);
  assert(vertices.every(v=>Math.abs(v.x)<3.18 && Math.abs(v.z)<3.18));
  const hit=new Vector3();
  function depth(x,y) {
    const ray=new Ray(new Vector3(x,y,4),new Vector3(0,0,-1));
    let z=-Infinity;
    for(const face of faces)
      if(ray.intersectTriangle(...face,false,hit)) z=Math.max(z,hit.z);
    return z;
  }
  for(const offset of [-.62,-.34,0,.34,.62]) {
    const left=offset-1.76,right=offset+1.76;
    assert(depth(left,.91)>2.8,'popcorn ledge');
    for(const y of [.95,1.06,1.2,1.55,1.86]) {
      assert(depth(left,y)<0,'open popcorn window and empty ledge');
      assert(depth(right,y)>2.55,'lemonade shutter down');
    }
    assert(depth(left,2.04)>2.55,'popcorn transom');
    assert(depth(right,1.0)>depth(right,1.5),'raised shutter foot');
    assert(depth(right,1.92)>depth(right,2.04),'recess above the shutter');
    assert(depth(offset,.57)>2.82,'hem hangs beyond the counter');
    assert(depth(offset,.46)<2.82,'panel visible below the hem');
    assert(depth(offset,1.55)>2.69,'drawn center blind');
  }
  // Preserve the alternating scale of the high points along the cornice.
  const tips=vertices.filter(v=>v.z>3.09 && v.y>2.60);
  assert(tips.some(v=>Math.abs(v.x)<.01) && tips.some(v=>v.x>1.5));
  return faces.length;
}
const full=inspect(false),light=inspect(true);
assert(light<full);
console.log('Terminal stand, plate 38, open serving hatch, blind and closed shutter,',full,'Full triangles,',light,'Light');
