#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

// The 1904 file stores these stoops as floor grids with no swinging
// leaf. Read the line of the measured flight in GLB metres and its top.
// The 1609/1611 pair and 1630 have one additional 8–9 cm lip on
// the threshold itself. Stop on the porch before the closed leaf.
const flight = {
  house_1609_prairie:[[13.1,1],[10.9,1],.60],
  house_1611_prairie:[[13.1,4.3],[10.9,4.3],.60],
  house_1623_prairie:[[23.6,3.5],[20,3.5],1.85],
  house_1630_prairie:[[16,4.4],[13.7,4.4],.60],
  forsyth_house_1635_prairie:[[19,1.8],[15.5,1.8],1.4],
  coleman_ames_house_1811_prairie:[[11.35,7.9],[7.29,7.9],1.35],
  doane_house_1827_prairie:[[30.2,3.6],[25.12,3.6],1.30],
  house_1918_prairie:[[20,15.6],[20,10.8],1.83],
  sherman_house_2100_prairie:[[32.2,7.6],[26.8,7.6],1.8],
  mark_kimball_house_2108_prairie:[[17.9,5.6],[12.9,5.6],2.2],
  house_2125_prairie:[[14.4,1.3],[11.3,1.3],1.15],
  murdoch_house_2130_prairie:[[25.9,1.6],[20,1.6],1.4],
  shortall_gregory_house_1638_prairie_front:[[5.7,6.6],[.65,6.6],1.55],
};

export async function walkStairs(loaded,city) {
  const THREE = await import('three');
  const { createWalker } = await import('../renderers/web/js/walker.js');
  const { floorDecks, stairSurface } = await import('../renderers/web/js/house-floors.js');
  const { bearingToYaw } = await import('../renderers/web/js/angles.js');
  const { terrain, registry, buildings, footprints } = loaded;
  const doc = JSON.parse(await readFile(new URL('../data/humans/doors_1904.json',import.meta.url)));
  const move = {forward:1,strafe:0,flying:false,yawDelta:0,pitchDelta:0,clearLook(){}};
  // Use the same merged deck grid as the scene and the renderer's own
  // as-placed matrices. A 1904 floor outside the July district has no matrix.
  const rows = [...doc.structures,...doc.barriers].filter(r => registry.has(r.structure) && r.floor);
  const decks = [...city.decks, ...stairSurface(floorDecks(rows,id => buildings.matrixOf(id).elements))];
  function roundTrip(id, steps, landing, reachLimit) {
    assert.ok(steps.every(p => !terrain.isWater(...p)),id+' wet approach');
    const w = createWalker({camera:new THREE.PerspectiveCamera(),terrain,decks,footprints});
    w.setContextFootprints(city.footprintsNear);
    w.teleport({local_e:steps[0][0],local_n:steps[0][1]});
    const state = w.state;
    const start = state.groundY;
    const distance = ([e,n]) => Math.hypot(state.e-e,state.n-n);
    function trip(goals) {
      for (const goal of goals) {
        for (let i=0; i<260 && distance(goal)>.055; i++) {
          const {e,n,groundY} = state;
          state.yaw = bearingToYaw(Math.atan2(goal[0]-e,goal[1]-n)*180/Math.PI);
          w.update(1/60,move);
          assert.ok(!state.flying && Math.abs(groundY-state.groundY)<.351,id+' exceeds one step');
          if (Math.hypot(state.e-e,state.n-n)<.00001) break;
        }
      }
    }
    trip(steps.slice(1));
    assert.ok(Math.abs(state.groundY-landing)<.035,id+' failed to climb to the landing: '+[state.groundY,landing]);
    assert.ok(distance(steps.at(-1))<reachLimit,id+' blocked on approach');
    trip(steps.slice(0,-1).reverse());
    assert.ok(distance(steps[0])<.15 && Math.abs(state.groundY-start)<.035,id+' blocked descending');
  }
  const climbed = new Set();
  for (const row of rows) {
    const id = row.structure;
    const matrix = buildings.matrixOf(id);
    const base = matrix.elements[13];
    const at = (u,v) => {
      const p = new THREE.Vector3(u,0,-v).applyMatrix4(matrix);
      return [p.x,-p.z];
    };
    const door = row.doors?.find(d => d.passage && d.plan?.way?.length>=2 && d.id.endsWith(':front'));
    const manual = flight[id];
    assert.ok(manual || door,id+' needs a measured approach');
    const way = door ? [[door.plan.way[0][0]+1,door.plan.way[0][1]],...door.plan.way] : manual.slice(0,2);
    const sill = door ? door.plan.sill : manual[2];
    roundTrip(id,way.map(([u,v]) => at(u,v)),base+sill,.65);
    climbed.add(id);
  }
  assert.equal(climbed.size,68,'measured entrance grids in the downtown district');
  // The six houses with no loan keep their own timber stair geometry.
  // Walk from a metre off the lowest tread to the porch and back.
  assert.equal(city.doc.prairie_houses.length,6);
  for (const house of city.doc.prairie_houses) {
    const stair = city.decks.find(d => d.id===house.id+':stoop');
    assert.equal(stair?.kind,'step',house.id);
    const [a,b,c,d] = stair.pts;
    const mid = (p,q) => new THREE.Vector2(...p).lerp(new THREE.Vector2(...q),.5);
    const wall = mid(a,d), foot = mid(b,c);
    const outward = foot.clone().sub(wall).normalize();
    const start = foot.addScaledVector(outward,1).toArray();
    const top = wall.addScaledVector(outward,.46).toArray();
    const grade = Math.min(...house.pts.map(p => terrain.surfaceHeight(...p)));
    roundTrip(house.id,[start,top],grade+house.base,.1);
  }
  console.log(registry.size,'models checked,',climbed.size,'entrance grids and 6 timber stoops walked both ways');
}

if (import.meta.url===pathToFileURL(process.argv[1]).href) {
  const { loadPrairie, makeDistrict } = await import('./test_prairie_loans.mjs');
  const loaded = await loadPrairie();
  const city = await makeDistrict(loaded,'light');
  await walkStairs(loaded,city);
  city.dispose();
}
