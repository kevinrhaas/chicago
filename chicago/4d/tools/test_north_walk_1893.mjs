#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Stony Island to North Inlet via the Palace of Fine Arts, the North
// Pond viewpoint and the foreign exhibitions. Follow dry ground around
// the east end of North Pond, with no crossing over the water.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { createContext } = await import('../renderers/web/js/context.js');
const { createWalker } = await import('../renderers/web/js/walker.js');
const dataBase = new URL('../data/', import.meta.url);
const scene = JSON.parse(await readFile(new URL('scenes/1893.json', dataBase), 'utf8'));
const field = await loadHeightfield(scene.terrain_epoch);
const dry = (e, n) => field.contains(e, n) && field.sample(e, n) > field.meta.water_surface_m;
const terrain = { surfaceHeight: field.sample, walkHeight: field.sample, isWater: (e, n) => !dry(e, n) };
const move = { forward: 1, strafe: 0, flying: false, yawDelta: 0, pitchDelta: 0, clearLook() {} };
const start = scene.anchors.find(a => a.id === 'stony_island_entrance');
const pond = scene.anchors.find(a => a.id === 'jaunt_north_pond_fine_arts_view');
const finish = scene.anchors.find(a => a.id === 'jaunt_north_inlet_bank');

// Local metre waypoints pass the Woman’s Building on the west,
// then the Fine Arts portico on the north shore of the pond.
const route = [
  [4220, -11014], [4264, -10944], [4342, -10826], [4378, -10778],
  [4476, -10772], [4484, -10774], [4498, -10774], [4668, -10770],
  [4702, -10782], [4702, -10816], [4656, -10838], [4636, -10840],
  [4614, -10850], [pond.local_e, pond.local_n], [4596, -10900],
  [4606, -10904], [4664, -10916], [4686, -10936], [4836, -10930],
  [finish.local_e, finish.local_n],
];

for (const detail of ['full', 'light']) {
  const originalFetch = globalThis.fetch;
  let city;
  try {
    globalThis.fetch = async url => {
      assert.equal(url.href, new URL('context/1893.json', dataBase).href);
      return new Response(await readFile(url), { headers: { 'content-type': 'application/json' } });
    };
    city = await createContext({ sceneId: '1893', dataBase, terrain, detail });
  } finally {
    globalThis.fetch = originalFetch;
  }
  const { checkIntramural }=await import('./check_intramural_1893.mjs');
  checkIntramural(city,field,detail);
  // A missing district would make the walk deceptively easy.
  const { footprints } = city.routeFeatures({ e0: 4180, e1: 4950, n0: -11120, n1: -10600 });
  for (const id of ['womans_building', 'palace_fine_arts', 'foreign_sweden', 'inlet_soda']) {
    assert.ok(footprints.some(f => f.id.startsWith(id + ':')), 'missing boundary for ' + id);
  }
  // T-4384. Plate 45 has a clear approach between two planted wings.
  const east=city.doc.fair_furnishings.filter(([,e,n])=>
    e>4326 && e<4352 && n>-11160 && n<-11040);
  const trees=east.filter(([k])=>k==='deciduous');
  const bank=east.filter(([k])=>k==='shrub');
  for (const side of [-1,1]) {
    const wing=([,,n])=>side*(n+11097.2)>18;
    assert.ok(trees.filter(wing).length>=4,'trees flank the peaked shelters');
    assert.ok(bank.filter(wing).length>=6,'planting along each bank');
  }
  for (const [kind,e,n,h] of [...trees,...bank]) {
    assert.ok(dry(e,n),'plant root on dry ground');
    const radius=h*(kind==='shrub'?.5:.35);
    assert.ok(Math.abs(n+11097.2)>3+radius,'clear six-metre entrance');
    assert.ok(Math.abs(e-4336.6)>5+radius,'clear ten-metre quay');
    if (kind==='deciduous') assert.ok(h<7,'tree below upper windows');
  }
  const camera = new THREE.PerspectiveCamera(65, 1, .1, 5000);
  const walker = createWalker({ camera, terrain, spawn: start });
  walker.setContextFootprints((e, n) => city.footprintsNear(e, n));
  walker.teleport(start);
  const { state } = walker;
  assert.ok(dry(state.e, state.n));
  let metres = 0;
  for (const [e, n] of route) {
    const distance = () => Math.hypot(e - state.e, n - state.n);
    // Change only the heading at each bend. Never jump past an obstacle.
    walker.teleport({ yaw_deg: Math.atan2(e - state.e, n - state.n) * 180 / Math.PI });
    while (distance() > .2) {
      const before = distance();
      walker.update(.05, move);
      assert.ok(!state.flying && dry(state.e, state.n), `left dry ground near ${state.e}, ${state.n}`);
      assert.ok(before - distance() > .01, `walk blocked before ${e}, ${n}`);
      metres += before - distance();
    }
  }
  assert.ok(metres > 1310 && metres < 1322);
  city.dispose();
  console.log(`1893 ${detail}: ${metres.toFixed(1)} m dry from Stony Island via Fine Arts and North Pond to North Inlet`);
}
