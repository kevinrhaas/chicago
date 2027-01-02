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
  dexter_house_1721_prairie_frame_house:[[11.1,11.7],[7,11.7],1.3],
  pullman_house_1729_prairie_conservatory:[[4.4,-22.6],[4.4,-18.2],1.4],
  house_1601_prairie:[[18,4.15],[15.8,4.15],.60],
  house_1609_prairie:[[13.1,1],[10.9,1],.60],
  house_1611_prairie:[[13.1,4.3],[10.9,4.3],.60],
  house_1623_prairie:[[23.6,3.5],[20,3.5],1.85],
  house_1630_prairie:[[16,4.4],[13.7,4.4],.60],
  forsyth_house_1635_prairie:[[19,1.8],[15.5,1.8],1.4],
  coleman_ames_house_1811_prairie:[[11.35,7.9],[7.29,7.9],1.35],
  doane_house_1827_prairie:[[30.2,3.6],[25.12,3.6],1.30],
  house_1918_prairie:[[20,15.6],[20,10.8],1.83],
  sherman_house_2100_prairie:[[32.2,7.6],[26.8,7.6],2.4],
  mark_kimball_house_2108_prairie:[[17.9,5.6],[12.9,5.6],2.2],
  house_2125_prairie:[[14.4,1.3],[11.3,1.3],1.15],
  murdoch_house_2130_prairie:[[25.9,1.6],[20,1.6],1.4],
  shortall_gregory_house_1638_prairie_front:[[5.7,6.6],[.65,6.6],1.55],
};

// Additional placed approaches read from the GLB entrances, in metres.
// ground u,v; landing u,v; height over the model datum.
const approaches = {
  hanford_house_2008_calumet: [29.6, 7.9, 24.6, 7.9, 1.4],
  house_209_e16th: [13.5, 1.8, 10.05, 1.8, 1.4],
  house_213_e18th: [21.0, 1.8, 17.55, 1.8, 1.4],
  house_1819_indiana: [28.5, 1.8, 25.05, 1.8, 1.4],
  house_1821_indiana: [-3.9, 4.4, -.55, 4.4, 1.4],
  house_1901_indiana: [14.25, 1.8, 10.8, 1.8, 1.4],
  house_1909_indiana: [15.0, 1.8, 11.55, 1.8, 1.4],
  house_1601_indiana: [26.25, 1.796, 22.8, 1.796, 1.4],
  house_1615_indiana: [20.5, 2.44, 17.05, 2.44, 1.4],
  house_1619_indiana: [30.25, 1.883, 26.8, 1.883, 1.4],
  house_1623_indiana: [29.6, 1.45, 26.12, 1.45, 1.4],
  house_1637_indiana: [17.75, 1.735, 14.3, 1.735, 1.4],
  house_1641_indiana: [19.0, 1.854, 15.55, 1.854, 1.4],
  house_1713_indiana: [31.0, 1.712, 27.55, 1.712, 1.4],
  house_1727_indiana: [25.5, 1.913, 22.05, 1.913, 1.4],
  house_1735_indiana: [22.75, 1.675, 19.3, 1.675, 1.4],
  house_1801_indiana: [13.0, 1.725, 9.55, 1.725, 1.4],
  house_1803_indiana: [14.75, 1.725, 11.3, 1.725, 1.4],
  house_1805_indiana: [14.75, 1.725, 11.3, 1.725, 1.4],
  house_1807_indiana: [12.5, 1.788, 9.05, 1.788, 1.4],
  house_1809_indiana: [29.5, 1.725, 26.05, 1.725, 1.4],
  house_1813_indiana: [19.25, 1.758, 15.8, 1.758, 1.4],
  house_1815_indiana: [19.0, 1.842, 15.55, 1.842, 1.4],
  house_1825_indiana: [-5, 2.75, -1, 2.75, 1.4],
  house_1829_indiana: [16.5, 1.838, 13.05, 1.838, 1.4],
  house_1830_calumet: [25.75, 7.033, 22.3, 7.033, 1.4],
  house_1832_calumet: [27.0, 6.408, 23.55, 6.408, 1.4],
  house_1833_indiana: [20.25, 1.725, 16.8, 1.725, 1.4],
  house_1837_indiana: [15.0, 1.975, 11.55, 1.975, 1.4],
  house_1839_indiana: [33, 3.1, 28.8, 3.1, 1.4],
  house_1840_calumet: [19.75, 8.881, 16.3, 8.881, 1.4],
  house_1900_calumet: [17.75, 13.396, 14.3, 13.396, 1.4],
  house_1913_indiana: [17.25, 1.633, 13.8, 1.633, 1.4],
  house_1915_indiana: [22.25, 1.675, 18.8, 1.675, 1.4],
  house_1921_indiana: [26.75, 1.725, 23.3, 1.725, 1.4],
  house_1922_calumet: [29.25, 7.787, 25.8, 7.787, 1.4],
  house_1928_calumet: [24.0, 5.783, 20.55, 5.783, 1.4],
  house_1931_indiana: [25.0, 1.725, 21.55, 1.725, 1.4],
  house_1932_calumet: [27.5, 6.825, 24.05, 6.825, 1.4],
  house_2000_calumet: [26.0, 5.367, 22.55, 5.367, 1.4],
  house_2004_calumet: [29.0, 6.617, 25.55, 6.617, 1.4],
  house_2007_indiana: [15.0, 1.975, 11.55, 1.975, 1.4],
  house_2011_indiana: [16.75, 1.725, 13.3, 1.725, 1.4],
  house_2013_indiana: [24.75, 1.725, 21.3, 1.725, 1.4],
  house_2016_calumet: [16.0, 3.775, 12.55, 3.775, 1.4],
  house_2017_indiana: [26.25, 1.913, 22.8, 1.913, 1.4],
  house_2019_indiana: [26.5, 1.975, 23.05, 1.975, 1.4],
  house_2021_indiana: [16.0, 1.633, 12.55, 1.633, 1.4],
  house_2023_indiana: [26.75, 1.913, 23.3, 1.913, 1.4],
  house_2027_indiana: [25.75, 1.85, 22.3, 1.85, 1.4],
  house_2032_calumet: [15.9, 8.5, 13.35, 8.5, 1.4],
  house_2100_calumet: [22.55, 4.37, 19.65, 4.37, 1.4],
  house_2106_calumet: [22.5, 4.338, 19.05, 4.338, 1.4],
  house_2107_indiana: [18.0, 1.913, 14.55, 1.913, 1.4],
  house_2111_indiana: [22.25, 1.633, 18.8, 1.633, 1.4],
  house_2115_indiana: [-6.0, 5.63, -0.8, 5.63, 1.4],
  house_2119_indiana: [20.5, 1.85, 17.05, 1.85, 1.4],
  house_2124_calumet: [12.25, 4.525, 8.8, 4.525, 1.4],
  house_2128_calumet: [13.75, 7.033, 10.3, 7.033, 1.4],
  house_212_e22nd: [13.99, 14.442, 10.54, 14.442, 0.9],
  house_213_e20th: [18, 3.7, 16.13, 3.7, 0.18],
  house_2140_calumet: [15.0, 5.992, 11.55, 5.992, 1.4],
  house_215_e20th: [16.5, 6, 11.56, 6, 0.9],
  house_217_e20th: [16.5, 5.6, 14.78, 5.6, 0.55],
  ic_16th_street_station_1605_prairie: [-1.4, 13.25, -1.4, 8, 0.3],
  wheeler_kohn_house_2018_calumet: [20.5, 2.12, 16, 2.12, 1.4],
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
  const decks = [...city.decks, ...stairSurface(floorDecks(loaded.stairRows,id => buildings.matrixOf(id).elements))];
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
  // The lawn and drive share the glasshouse asset. Walk through the
  // stone gate from Eighteenth and back between the freestanding piers.
  const garden = 'pullman_glasshouse_1800_calumet_pavilion';
  const gates = footprints.filter(f => f.id === garden);
  assert.equal(gates.length,6);
  const matrix = buildings.matrixOf(garden);
  const drive = [[-22.1,7.29],[-13,6.8],[-3.2,6.35],[.5,6.18]].map(([u,v]) => {
    const p = new THREE.Vector3(u,0,-v).applyMatrix4(matrix);
    return [p.x,-p.z];
  });
  roundTrip(garden,drive,terrain.surfaceHeight(...drive.at(-1)),.12);
  const climbed = new Set();
  function placedTrip(id, way, sill, limit) {
    const matrix = buildings.matrixOf(id);
    const base = matrix.elements[13];
    const at = (u,v) => {
      const p = new THREE.Vector3(u,0,-v).applyMatrix4(matrix);
      return [p.x,-p.z];
    };
    roundTrip(id,way.map(([u,v]) => at(u,v)),base+sill,limit);
    climbed.add(id);
  }
  for (const row of rows) {
    const id = row.structure;
    const door = row.doors?.find(d => d.passage && d.plan?.way?.length>=2 && d.id.endsWith(':front'));
    const manual = flight[id];
    assert.ok(manual || door,id+' needs a measured approach');
    const way = door ? [[door.plan.way[0][0]+1,door.plan.way[0][1]],...door.plan.way] : manual.slice(0,2);
    const sill = door ? door.plan.sill : manual[2];
    placedTrip(id,way,sill,.65);
  }
  assert.equal(climbed.size,72,'measured entrance grids in the downtown district');
  for (const [id,[u,v,x,y,h]] of Object.entries(approaches)) {
    assert.ok(!climbed.has(id),id+' already has a 1904 flight');
    placedTrip(id,[[u,v],[x,y]],h,.12);
  }
  assert.equal(climbed.size,138);
  assert.equal(loaded.stairRows.length,climbed.size);
  assert.deepEqual(new Set(loaded.stairRows.map(r=>r.structure)),climbed);
  // Verify the exclusions against the register, not the generated grid list.
  assert.deepEqual(new Set([...registry.keys()].filter(id => !climbed.has(id))),new Set([
    'spalding_house_1637_prairie_coach_house','hibbard_house_1701_prairie_coach_house',
    'kellogg_house_1709_prairie_coach_house','dexter_house_1721_prairie_coach_house',
    'pullman_house_1729_prairie_ranges','pullman_lodge_1800_calumet',
    ...['pavilion','north','east','east_end'].map(k => 'pullman_glasshouse_1800_calumet_'+k),
    'doane_house_1827_prairie_coach_house','house_1836_calumet_coach_house','shed_1834_1900_prairie',
    'house_1931_indiana_rear_dwelling','first_presbyterian_church_2029_indiana_dwelling',
    'livery_2129_indiana','tucker_smith_house_2140_prairie_coach_house',
    'house_1703_indiana','house_1836_calumet','house_1910_calumet','house_1917_indiana',
    'house_2009_indiana','house_2114_calumet','first_presbyterian_church_2029_indiana',
    'corner_block_2133_indiana','glessner_house','marshall_field_house_1905_prairie_conservatory',
  ]));
  // The houses with no loan keep their own stair geometry.
  // Walk from a metre off the lowest tread to the porch and back.
  assert.equal(city.doc.prairie_houses.length,11);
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
  console.log(registry.size,'models checked,',climbed.size,'exterior grids and',city.doc.prairie_houses.length,'other stoops walked both ways');
}

if (import.meta.url===pathToFileURL(process.argv[1]).href) {
  const { loadPrairie, makeDistrict } = await import('./test_prairie_loans.mjs');
  const loaded = await loadPrairie();
  const city = await makeDistrict(loaded,'light');
  await walkStairs(loaded,city);
  city.dispose();
}
