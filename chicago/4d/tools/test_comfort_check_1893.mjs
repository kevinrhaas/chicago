#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4664. Measure the check-room furniture in the registered serving bay.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { drawComfortStation } from '../renderers/web/js/comfort-station-1893.js';

const scene=JSON.parse(readFileSync(new URL('../data/context/1893.json',import.meta.url)));
const station=scene.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='comfort_bicycle');
const [a,b]=station.parts[0].pts.slice(6,8);
const length=Math.hypot(a[0]-b[0],a[1]-b[1]);
const u=(b[0]-a[0])/length, v=(b[1]-a[1])/length;
function local([e,n]) {
  const de=e-a[0], dn=n-a[1];
  return [de*u+dn*v-length/2,de*v-dn*u];
}
function inspect(light) {
  const strips=[];
  function strip(p,q,y,h,color) {
    const [l,z]=local(p), [r,back]=local(q);
    strips.push({l,r,z,back,y,h,color});
  }
  drawComfortStation(station,0,-.1,{light,strip,vertex(){},slab(){},peak(){}});
  const near=(x,y)=>Math.abs(x-y)<1e-6;
  const uprights=strips.filter(s=>s.l>1.8 && s.r<4.5 && near(s.z,-1.64) && s.h>2 && s.y<.1 && s.r>s.l);
  const shelves=strips.filter(s=>near(s.z,-1.636) && s.r-s.l>2);
  for (const boards of [uprights,shelves]) assert.equal(boards.length,6);
  for (let i=1;i<6;i++) {
    assert(near(uprights[i].l-uprights[i-1].r,.4572),'18 inches wide');
    assert(near(shelves[i].y-shelves[i-1].h,.4572),'18 inches high');
  }
  assert(strips.some(s=>near(uprights[0].z-s.z,.4572) && s.r-s.l>2 && s.h>2),'18 inches deep');
  assert(strips.some(s=>near(s.y,1.06) && near(s.h,1.216) && s.l>2 && s.r<3),'intake check');
  assert(strips.some(s=>near(s.y,1.21) && near(s.h,1.262) && s.l>4),'collection stub');
  assert.equal(strips.filter(s=>near(s.y,1.065) && near(s.r-s.l,.33) && s.l<0).length,2,'open register');
  assert(!strips.some(s=>s.l<3.85 && s.r>2.6 && s.z>-.6 && s.z<1 && s.h>1.04 && s.y<1.8),
    'central handover area clear above the counter');
}
inspect(false);
inspect(true);
console.log('Public Comfort, Full and Light. Open register, parcel checks, clear sill and 18-inch cubes.');
