#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Check the two sign faces and the open serving bays in both detail settings.
import assert from 'node:assert/strict';
import { orangeCiderStand } from '../renderers/web/js/orange-cider-1893.js';

function inspect(light) {
  const triangles=[];
  function tri(a,b,c) {
    triangles.push([a,b,c]);
  }
  orangeCiderStand({light,tri,quad(a,b,c,d){tri(a,b,c);tri(a,c,d);}});
  const vertices=triangles.flat();
  assert(vertices.every(p=>p.length===3 && p.every(Number.isFinite)));
  assert.equal(Math.max(...vertices.map(p=>p[1])),4.1);
  assert(vertices.every(([x,y,z])=>y>=2.46 || Math.max(Math.abs(x),Math.abs(z))<=1.56001),
    'the low joinery stays inside the placement envelope');
  assert(vertices.some(([x,y,z])=>y>2.6 && Math.hypot(x,z)>2.6),'upturned corners');
  assert(vertices.every(([x,,z])=>Math.hypot(x,z)<2.70),'roof extent');

  function view(side) {
    const s=Math.sin(side*Math.PI/4),c=Math.cos(side*Math.PI/4);
    return triangles.map(t=>t.map(([x,y,z])=>[c*x-s*z,y,c*z+s*x]));
  }
  function letters(side,b,t,n) {
    const spans=view(side).filter(face=>face.every(([,y,z])=>
      y>=b && y<=t && Math.abs(z-1.45)<.0001))
      .map(face=>face.map(([x])=>x)).map(xs=>[Math.min(...xs),Math.max(...xs)]);
    const ranges=[];
    for(const [l,r] of spans.sort((a,b)=>a[0]-b[0])) {
      if(!ranges.length || ranges.at(-1)[1]+.001<l)ranges.push([l,r]);
      else ranges.at(-1)[1]=Math.max(ranges.at(-1)[1],r);
    }
    assert.equal(ranges.length,n,'letters on face '+side+' at '+b);
    assert(ranges.every(([l,r])=>l>-.444 && r<.444),'paint within the recessed panel');
  }
  letters(0,.57,.67,6);
  letters(0,.32,.54,5);
  letters(1,.36,.65,8);

  for(let side=0;side<8;side++) {
    const faces=view(side);
    // A rear opening allows replenishment. All seven sales bays have a shelf
    // and leave the middle of the hatch open below the two rows of lights.
    const shelf=faces.some(t=>t.every(([,y,z])=>y===.95 && z>=1.15)
      && Math.min(...t.map(p=>p[0]))<0 && Math.max(...t.map(p=>p[0]))>0);
    assert.equal(shelf,side!==4,'counter at '+side);
    assert(!faces.some(t=>t.every(([, ,z])=>z>1.3)
      && Math.min(...t.map(p=>p[1]))<1.86 && Math.max(...t.map(p=>p[1]))>1.1
      && Math.min(...t.map(p=>p[0]))<.33 && Math.max(...t.map(p=>p[0]))>-.33),'open hatch');
  }
  return triangles.length;
}
const full=inspect(false),light=inspect(true);
assert(light<full);
console.log('1893 orange cider and lemonade kiosk,',full,'Full triangles,',light,'Light');
