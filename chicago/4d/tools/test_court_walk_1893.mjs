#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Walk from the South Side Elevated approach around the Terminal Station,
// between the Administration and Electricity buildings, then along the
// southern arm of the lagoon to the Water Gate. No bridge is assumed.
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
const start = scene.anchors.find(a => a.id === 'south_side_elevated_fair_approach');
const finish = scene.anchors.find(a => a.id === 'jaunt_peristyle_water_gate_bank');
const basin = scene.anchors.find(a => a.id === 'grand_basin_west_bank');
for (const key of ['local_e', 'local_n']) assert.equal(scene.spawn[key], basin[key]);

// Bends in local metres. The route follows dry land west of the canal,
// rounds its southern tip north of the assembly hall, then heads back up.
const route = [
  [4413.125, -11987.571], [4454.772, -11977.243], [4500.649, -11981.064],
  [4522.185, -12002.775], [4581.814, -12018.909], [4642.036, -12034.448],
  [4674.639, -11998.777], [4745.436, -11980.568], [basin.local_e, basin.local_n],
  [4800.204, -11974.285], [4832.697, -12050.865], [4879.825, -12068.266],
  [4937.486, -12180.121], [4950.151, -12216.663], [4968.693, -12234.850],
  [4997.843, -12226.970], [5019.202, -12207.919], [4998.171, -12164.935],
  [4954.768, -12044.712], [4957.040, -12019.292], [5179.315, -11909.065],
  [5219.175, -11898.748], [finish.local_e, finish.local_n],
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
  // A missing district would make the walk deceptively easy.
  const { footprints } = city.routeFeatures({ e0: 4350, e1: 5350, n0: -12450, n1: -11500 });
  for (const id of ['fair_railway_terminal', 'electricity_building', 'agriculture_hall', 'machinery_hall']) {
    assert.ok(footprints.some(f => f.id.startsWith(id + ':')), 'missing boundary for ' + id);
  }
  assert.equal(footprints.filter(f => f.id.startsWith('peristyle:')).length, 2);

  // Plate 13 and the Union News plan put about 13 m between jambs.
  // Project the rendered gate and the height field onto the same line.
  const gate = city.group.getObjectByName('context:fair:peristyle-1893');
  assert.ok(gate);
  const point = (along, depth = 0, y = 3.4) => new THREE.Vector3(
    5267.9085 + .394989252 * along - .918685741 * depth, y,
    11813.07225 + .918685741 * along + .394989252 * depth
  );
  const towardLake = point(0).sub(point(0, 1)).normalize();
  const up = new THREE.Vector3(0, 1, 0);
  gate.updateMatrixWorld();
  const hits = (from, direction) => new THREE.Raycaster(from, direction).intersectObject(gate).length;
  for (const offset of [-6.6, 0, 6.6]) {
    for (const along of [-7, 0, 7]) {
      const p = point(along, offset);
      assert.equal(dry(p.x, -p.z), along !== 0, 'channel and bank at ' + [along, offset]);
    }
  }
  for (const along of [-8, -6.25, 0, 6.25, 8]) {
    assert.equal(hits(point(along, 12), towardLake) > 0, Math.abs(along) > 6.5, 'jamb at ' + along);
    assert.ok(hits(point(along), up), 'vault or pier over ' + along);
  }
  gate.geometry.computeBoundingBox();
  const summit = gate.geometry.boundingBox.max.y - field.meta.water_surface_m;
  assert.ok(Math.abs(summit - 150 * .3048) < .02, 'Quadriga summit above the lake');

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
  assert.ok(metres > 1450 && metres < 1490);
  city.dispose();
  console.log(`1893 ${detail}: ${metres.toFixed(1)} m dry from the Elevated through the Court to the Water Gate`);
}
