#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Test the visitor's sampled field independently of the mask compiler.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadHeightfield } from './measure_anchors.mjs';

const read=async file=>JSON.parse(await readFile(new URL('../'+file,import.meta.url),'utf8'));
const doc=await read('data/context/1893.json');
const datum=await read('data/datum.json');
const notes=await read('docs/RESEARCH/worlds-fairs/1893/terrain/field-notes.json');
const field=await loadHeightfield(doc.terrain_epoch);
assert.equal(doc.date.slice(0,10),'1893-07-01');
const level=field.meta.water_surface_m;
const [u,v,t]=notes.registration.union.pixel_to_projected_xy;
function union(x,y) {
  return [x*u[0]+y*v[0]+t[0]-datum.origin_utm_e,x*u[1]+y*v[1]+t[1]-datum.origin_utm_n];
}
const sites=doc.fair_districts.flatMap(d=>d.buildings);
const corners={
  exposition_music_hall:[4782,2495],exposition_casino:[4953.75,2886.5],
  agriculture_hall:[4841,3182],illinois_building:[3502,1139],
  agriculture_fire_guard:[4814,2997],la_rabida_convent:[4996,3030],
};
let samples=0;
for(const id of [...Object.keys(corners),'peristyle']) {
  const site=sites.find(b=>b.id===id);
  assert.ok(site,id);
  if(corners[id]) {
    const [e,n]=union(...corners[id]);
    assert.ok(site.parts[0].pts.some(([x,y])=>Math.hypot(e-x,n-y)<.005),id+' clipped');
    assert.ok(site.source_ids.includes('raymond_whitcomb_jackson_park_1893'),id+' missing survey');
  }
  for(const {pts,base_m} of site.parts) {
    if(base_m) continue;
    for(const [i,[a,b]] of pts.entries()) {
      const [e,n]=pts[(i+1)%pts.length];
      const steps=Math.ceil(Math.hypot(e-a,n-b)*2);
      for(let j=0;j<steps;j++) {
        const y=field.sample(a+(e-a)*j/steps,b+(n-b)*j/steps);
        assert.ok(y>level+.08,id+' wet wall at edge '+i);
        samples++;
      }
    }
  }
}
// The tip under the bridge and headland should be dry, with an open
// channel between the new banks at each side of the fair.
for(const [x,y] of [[3546,1540],[4742,2504],[4702,2512],[4800,2991],[4821,3100],[5000,3020]]) {
  assert.ok(field.sample(...union(x,y))>level+.3,'missing land '+[x,y]);
}
for(const [x,y] of [[3572,1521],[3519,1498],[3520,1110],[4813,3027],[4855,3024],
    [4857,3110],[4875,3182],[4869,3210],[4933,2940],[4743,2480]]) {
  assert.ok(field.sample(...union(x,y))<level-.1,'channel filled '+[x,y]);
}
for(const [name,{east_north_m,wet}] of Object.entries(notes.samples)) {
  assert.equal(field.sample(...east_north_m)<level,wet,name);
}
console.log('1893 shorelines',samples,'dry wall samples, headland, Japanese point and two inlet channels verified');
